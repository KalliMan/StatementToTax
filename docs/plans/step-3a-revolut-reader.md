# Step 3a — Revolut reader and the file pipeline

## 1. Goal

Read Revolut's two CSV exports (account statement, P&L statement) into broker-neutral events, and build
the pipeline the UI will call: recognise files, run the broker readers, merge, enrich instruments (ISIN,
country), and run the engine with the shipped BNB rates. No UI in this step (step 3b builds the screens).
Implements the reader half of delivery step 3 in `CLAUDE.md`.

## 2. Decisions

- **Broker plug-in contract** (`src/brokers/types.ts`): a broker module recognises its own files and reads
  **all** of its files together, because Revolut needs both files to know a dividend's gross amount and tax.
  The registry (`src/brokers/registry.ts`) lists the modules; adding a broker = a new folder + one registry
  line. The pipeline never contains broker-specific code.
- **CSV parsing with `papaparse`** (MIT), `header: false`, so the reader sees raw rows and their line
  numbers. Files are decoded as UTF-8 (`TextDecoder('utf-8', { fatal: true })`), BOM removed.
- **Row numbers** in `SourceRef.row` are 1-based lines of the file as the user sees it in a spreadsheet:
  the header is line 1, the first data row line 2.
- **Revolut account statement** (`kind: 'account-statement'`) is recognised by its header row containing
  exactly the 8 columns `Date, Ticker, Type, Quantity, Price per share, Total Amount, Currency, FX Rate`
  (any order, matched by name after trimming). A header with some but not all of them → blocking
  `header-mismatch` (so a renamed or edited export is never half-read).
- **Revolut P&L statement** (`kind: 'pnl-statement'`) is recognised by its first non-empty line being
  `Income from Sells`. It has two sections: `Income from Sells` (header `Date acquired, Date sold, Symbol,
Security name, ISIN, Country, Quantity, Cost basis, Gross proceeds, Gross PnL, Currency`) and
  `Other income & fees` (header `Date, Symbol, Security name, ISIN, Country, Gross amount, Withholding tax,
Net Amount, Currency`). From sells only `Symbol, Security name, ISIN, Country` are used (never cost or P&L,
  which follow Revolut's own method). From other income: dividends' gross, withholding, ISIN, country.
- **Type mapping** (account statement `Type` column, exact strings):

  | Type                                                                                                                                    | Event                                                                        |
  | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
  | `BUY - MARKET`, `BUY - LIMIT`                                                                                                           | `BUY`, `gross` = Total Amount (Revolut includes any fee in it), no `price`   |
  | `SELL - MARKET`, `SELL - LIMIT`                                                                                                         | `SELL`, `gross` = Total Amount                                               |
  | `DIVIDEND`                                                                                                                              | `DIVIDEND`, `net` = Total Amount; `gross`/`taxWithheld` from the P&L (below) |
  | `DIVIDEND TAX (CORRECTION)`                                                                                                             | no event when cancelled by an opposite row (below), else blocking            |
  | `STOCK SPLIT`                                                                                                                           | `SPLIT` (Quantity = shares **added**)                                        |
  | `CUSTODY FEE`                                                                                                                           | `FEE`                                                                        |
  | `CASH TOP-UP`, `CASH WITHDRAWAL`                                                                                                        | `CASH`                                                                       |
  | `TRANSFER FROM REVOLUT TRADING LTD TO REVOLUT SECURITIES EUROPE UAB`, `TRANSFER FROM REVOLUT BANK UAB TO REVOLUT SECURITIES EUROPE UAB` | `INTERNAL_TRANSFER`                                                          |
  | anything else                                                                                                                           | blocking `unknown-row-type` with file and line                               |

- **Amounts** carry a currency mark that varies (`USD 551.32`, `$52.07`, `€88.94`, `£1.20`, `-$30.93`,
  `USD -0.12`). The mark must agree with the `Currency` column (`$`→USD, `€`→EUR, `£`→GBP, or the same
  ISO code); a zero amount may carry any mark (Revolut writes `$0` in other currencies). Accepted number
  forms: `123`, `123.45`, `1,234.56` (comma thousands with a dot decimal, groups of 3). Anything else
  (including `1,234` with no dot) → blocking `invalid-value`. **Quantity** accepts `0.5`, and a decimal
  comma only when there is no dot and exactly one comma (`"0,76672417"`, seen in real exports).
- BUY/SELL/DIVIDEND amounts are stored as **absolute values**; a negative BUY/SELL/DIVIDEND total or a
  zero/negative quantity → `invalid-value`.
- **Splits:** the reader keeps a running Revolut-only quantity per ticker (BUY +, SELL −, SPLIT +, in time
  order) and emits `SPLIT` with `quantityBefore` = running quantity and `quantityAfter` = running + added.
  Running quantity 0 at a split → `invalid-value`. If any other row of the same ticker has the same Sofia
  date as the split → the SPLIT gets `needsReview: 'split-same-day'` (the export does not say whether
  that trade was before or after the split). The engine already checks `quantityBefore` against the
  holding across all brokers (`split-mismatch`).
- **Dividends and the P&L** (open question `revolut-dividend-gross`, new):
  - Only dividends whose Sofia date is in the tax year are emitted; earlier/later dividends do not affect
    the return and are skipped without an event.
  - Each tax-year `DIVIDEND` is matched to exactly one P&L dividend row with the same symbol and the same
    date, where the P&L `Date` is compared with the **UTC date** of the statement's `Date`. No match or
    more than one → blocking `revolut-dividend-unmatched`.
  - If the P&L row's `Currency` equals the statement row's currency: `gross` = Gross amount, `taxWithheld`
    = Withholding tax; the P&L `Net Amount` must equal the statement's net within 0.01, else blocking
    `revolut-dividend-mismatch`.
  - If the currencies differ (P&L in the account's currency, e.g. EUR): the withholding **ratio**
    `r = withholding ÷ gross` from the P&L is applied to the statement's net in the original currency:
    `gross = round2(net ÷ (1 − r))`, `taxWithheld = gross − net`. This uses the original currency and BNB
    rates, never Revolut's conversion. The reader reports the open question `revolut-dividend-gross` as
    used, with the event ids. P&L gross 0 → blocking `invalid-value`.
  - Tax-year dividends present and no P&L file → one blocking `revolut-pnl-missing`.
- **Tax corrections:** tax-year `DIVIDEND TAX (CORRECTION)` rows are grouped by ticker; within a group, a
  row cancels an unused row with the exact opposite amount. Rows left over → one blocking
  `revolut-tax-correction` per row. Corrections outside the tax year are ignored.
- **Instrument info:** the reader returns `instruments` from the P&L (symbol, ISIN, country, name). The
  statement itself has only tickers. Events carry `instrument: { symbol }`; the pipeline's enrichment adds
  the rest.
- **More than one account statement** → blocking `revolut-multiple-statements` (Revolut statements have no
  transaction ids, so overlaps cannot be removed safely; the user must upload one "All time" file). Several
  P&L files are allowed (e.g. one per year); identical dividend rows across them count once.
- **Event ids:** `revolut:<file name>:<line>`.
- **Pipeline** (`src/pipeline/`): pure functions plus one async step for rates.
  - `detectFiles`: identical byte content uploaded twice → the second is reported `duplicate` (warning
    `file-duplicate`) and ignored. PDF (`%PDF` at the start) → blocking `file-is-pdf`. Not UTF-8, or no
    module recognises it → blocking `file-not-recognized`.
  - Free-tier limit: if `config.freeTierBrokerLimit` is a number and more distinct broker ids than that are
    recognised → blocking `broker-limit` (setting is `null` now, so this never triggers in production; it is
    tested with an explicit limit).
  - **Enrichment:** build a map from upper-case symbol to the instrument info known from any reader. Two
    different ISINs for one symbol → blocking `instrument-conflict`. Every event with an instrument without
    ISIN gets the known ISIN, name and country of its symbol. Then the user's answers (country per symbol)
    fill countries still missing. The user's answer never overrides a country from a file.
  - `instrumentsNeedingCountry`: instruments without country that the engine will need it for: a non-zero
    quantity at 31 December of the tax year (BUY/VEST/ESPP_PURCHASE add, SELL subtracts, SPLIT sets to
    `quantityAfter`, all with Decimal) or a tax-year DIVIDEND.
- **New open question** `revolut-dividend-gross` is added to `OpenQuestionId`, the registry
  (`defaultOption: 'derive-from-withholding-ratio'`, `options: ['derive-from-withholding-ratio']`) and both
  dictionaries. The engine's `openQuestionsUsed` and the reader's are merged by the pipeline (same id →
  event ids concatenated).

## 3. Files (in implementation order)

1. `package.json` — add `papaparse` and dev `@types/papaparse`.
2. `src/core/issues.ts` — add the issue codes below.
3. `src/tax/bg/openQuestions.ts` — add `revolut-dividend-gross`.
4. `src/i18n/bg.ts`, `src/i18n/en.ts` — texts for the new issue codes and the open question; broker and file
   texts (Contracts).
5. `src/brokers/types.ts`
6. `src/brokers/shared/csv.ts` (papaparse wrapper returning rows with line numbers)
7. `src/brokers/shared/amounts.ts` (amount and quantity parsing)
8. `src/brokers/revolut/accountStatement.ts`
9. `src/brokers/revolut/pnlStatement.ts`
10. `src/brokers/revolut/index.ts` (the module: `detect` + `read` combining both files)
11. `src/brokers/registry.ts`
12. `src/pipeline/types.ts`
13. `src/pipeline/detectFiles.ts`
14. `src/pipeline/enrich.ts`
15. `src/pipeline/prepare.ts`
16. `src/pipeline/compute.ts`
17. `src/pipeline/index.ts`
18. Fixtures: `src/brokers/revolut/fixtures/account-statement.csv`, `pnl-usd.csv`, `pnl-eur.csv` (exact
    content in Contracts).
19. Tests: `src/brokers/shared/amounts.test.ts`, `src/brokers/revolut/revolut.test.ts`,
    `src/pipeline/pipeline.test.ts`.

## 4. Patterns to copy

- Pure modules and tests: mirror `src/tax/bg/conversion.ts` / `conversion.test.ts` (named exports, Decimal via
  `src/core/decimal.ts`, `describe`/`it` from vitest).
- Issue construction: mirror how `src/tax/bg/calculate.ts` builds `Issue` objects with `source` and `params`.
- i18n additions and the i18n/open-question tests: follow `src/i18n/bg.ts` and
  `src/tax/bg/openQuestions.test.ts` (it must keep passing with the new codes).
- Loading fixtures in tests: `import text from './fixtures/account-statement.csv?raw'` (Vite raw import), and
  `new TextEncoder().encode(text)` to make bytes.

## 5. Contracts

### New issue codes (`src/core/issues.ts`) and their params

- `file-is-pdf` `{ file }` · `file-not-recognized` `{ file }` · `file-duplicate` `{ file }` (warning)
- `header-mismatch` `{ file, missing, unexpected }` (comma-separated column names; empty string if none)
- `unknown-row-type` `{ type }` · `invalid-value` `{ column, value }`
- `revolut-multiple-statements` `{}` · `revolut-pnl-missing` `{}`
- `revolut-dividend-unmatched` `{ symbol, date }` · `revolut-dividend-mismatch` `{ symbol, date, statementNet, pnlNet }`
- `revolut-tax-correction` `{ symbol, amount }`
- `instrument-conflict` `{ symbol, isins }` · `broker-limit` `{ limit }`

Row-level issues carry `source: { broker: 'revolut', file, row }`; file-level issues carry
`source: { broker: '<id or empty>', file, row: 0 }`.

Texts must tell the user what to do, e.g. `file-is-pdf`: "Файлът {file} е PDF. Изтеглете извлечението във
формат CSV (Revolut: Invest → Още → Документи → Акции → Извлечение по сметка → CSV, период „За целия
период“)." `revolut-pnl-missing`: ask for the P&L statement (Профит и загуба) CSV for the tax year.

### `src/brokers/types.ts`

```ts
import type { BrokerEvent, Instrument } from '../core/events';
import type { Issue } from '../core/issues';
import type { OpenQuestionUse } from '../tax/bg/results';

export interface DecodedFile {
  name: string;
  bytes: Uint8Array;
  text: string | null;
} // text: null if not valid UTF-8
export interface DetectedFile extends DecodedFile {
  brokerId: string;
  kind: string;
  text: string;
}
export interface ReadContext {
  taxYear: number;
}
export interface ReaderOutput {
  events: BrokerEvent[];
  issues: Issue[];
  instruments: Instrument[]; // info learned from the files (ISIN, country, name)
  openQuestionUses: OpenQuestionUse[];
  rowCounts: Record<string, number>; // file name -> data rows read
}
export interface BrokerModule {
  id: string; // 'revolut'
  fileKinds: readonly string[]; // ['account-statement', 'pnl-statement']
  detect(file: DecodedFile): string | null; // kind or null
  read(files: DetectedFile[], ctx: ReadContext): ReaderOutput;
}
```

### `src/brokers/shared/csv.ts`

```ts
export interface CsvRow {
  line: number;
  cells: string[];
} // cells trimmed
export function parseCsv(text: string): CsvRow[]; // skips fully empty lines but keeps true line numbers
```

### `src/brokers/shared/amounts.ts`

```ts
/** Returns the decimal string (no sign handling beyond a leading '-'), or null when the text is not an accepted form or its mark disagrees with `currency`. */
export function parseAmount(text: string, currency: string): string | null;
export function parseQuantity(text: string): string | null;
```

### `src/brokers/revolut/index.ts`

```ts
export const revolut: BrokerModule;
```

`read` order: parse P&L files first (instrument info, dividend rows), then the account statement, sort the
statement rows by `Date` (stable on line number) before computing running quantities, then dividends and
corrections.

### `src/brokers/registry.ts`

```ts
export const brokerModules: readonly BrokerModule[] = [revolut];
export function brokerById(id: string): BrokerModule | undefined;
```

### `src/pipeline/types.ts` and functions

```ts
export interface FileReport {
  name: string;
  status: 'recognized' | 'duplicate' | 'pdf' | 'unrecognized';
  brokerId?: string;
  kind?: string;
  rows?: number; // filled after reading
}
export interface PreparedInput {
  taxYear: number;
  files: FileReport[];
  events: BrokerEvent[]; // merged, not yet enriched with the user's answers
  instruments: Instrument[];
  issues: Issue[]; // detection, reader and enrichment issues
  openQuestionUses: OpenQuestionUse[];
}
export interface MissingCountry {
  symbol: string;
  isin?: string;
  name?: string;
}
export interface UserAnswers {
  countries: Record<string, string>;
} // upper-case symbol -> ISO alpha-2
export type ComputeOutcome =
  | { status: 'blocked'; issues: Issue[] }
  | { status: 'needs-input'; missingCountries: MissingCountry[] }
  | { status: 'ok'; result: Extract<CalcResult, { status: 'ok' }>; issues: Issue[] };

export function detectFiles(files: { name: string; bytes: Uint8Array }[]): {
  detected: DetectedFile[];
  reports: FileReport[];
  issues: Issue[];
};
export function prepare(files: { name: string; bytes: Uint8Array }[], taxYear: number): PreparedInput;
export function enrich(
  events: BrokerEvent[],
  instruments: Instrument[],
  answers: UserAnswers,
): { events: BrokerEvent[]; issues: Issue[] };
export function instrumentsNeedingCountry(events: BrokerEvent[], taxYear: number): MissingCountry[];
export function compute(
  prepared: PreparedInput,
  answers: UserAnswers,
  options?: CalcOptions,
): Promise<ComputeOutcome>;
```

`compute`: if `prepared.issues` has a blocking issue → `blocked` (all of them). Else enrich; blocking →
`blocked`. Else if `instrumentsNeedingCountry` is non-empty → `needs-input`. Else
`loadRateTable(requiredRates(events, taxYear))`, `calculate`, merge `openQuestionUses` into
`result.openQuestionsUsed`, and merge warnings from `prepared.issues` into `issues`. Engine `blocked` →
`blocked`.

Country codes from the user are validated: `/^[A-Z]{2}$/` else the answer is ignored (the UI only offers a
list, so this is a guard).

### i18n additions (both dictionaries, same keys)

```
brokers: {
  revolut: { name: 'Revolut', files: '…' /* "Извлечение по сметка (CSV) и Печалба и загуба (CSV)" */ },
},
fileKinds: { 'account-statement': '…', 'pnl-statement': '…' },
```

(The UI texts for download instructions come in step 3b.)

### Fixtures (exact content; synthetic, no real data)

`account-statement.csv`:

```
Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate
2023-06-25T12:51:29.456748Z,MSFT,TRANSFER FROM REVOLUT TRADING LTD TO REVOLUT SECURITIES EUROPE UAB,0.5,,USD 0,USD,1.0899
2025-12-01T15:00:00.000Z,,CASH TOP-UP,,,USD 1000,USD,1.16
2025-12-01T15:30:00.000Z,AAPL,BUY - MARKET,2,USD 200.00,USD 400.00,USD,1.16
2025-12-02T15:30:00.000Z,MSFT,BUY - LIMIT,"0,5",$400.00,$200.00,USD,1.16
2026-01-05T15:30:00.000Z,AAPL,SELL - MARKET,1,USD 250.00,USD 249.50,USD,1.16
2026-01-06T10:00:00.000Z,,CUSTODY FEE,,,USD -0.12,USD,1.16
2026-01-12T14:00:00.000Z,MSFT,DIVIDEND,,,USD 0.38,USD,1.16
2026-01-13T09:00:00.000Z,AAPL,STOCK SPLIT,1,,USD 0,USD,1.16
2026-01-14T09:00:00.000Z,MSFT,DIVIDEND TAX (CORRECTION),,,USD -0.05,USD,1.16
2026-01-14T09:00:01.000Z,MSFT,DIVIDEND TAX (CORRECTION),,,USD 0.05,USD,1.16
```

`pnl-usd.csv`:

```
Income from Sells
Date acquired,Date sold,Symbol,Security name,ISIN,Country,Quantity,Cost basis,Gross proceeds,Gross PnL,Currency
2025-12-01,2026-01-05,AAPL,Apple Inc,US0378331005,US,1,200.00,249.50,49.50,USD

Other income & fees
Date,Symbol,Security name,ISIN,Country,Gross amount,Withholding tax,Net Amount,Currency
2026-01-12,MSFT,Microsoft Corp,US5949181045,US,0.45,0.07 USD,0.38 USD,USD
```

`pnl-eur.csv`: identical except the dividend line is
`2026-01-12,MSFT,Microsoft Corp,US5949181045,US,0.39,0.06 EUR,0.33 EUR,EUR`.

### Tests (expected values are the specification)

`amounts.test.ts`: `USD 551.32`→`551.32`; `$52.07`→`52.07`; `€88.94` with EUR→`88.94`; `-$30.93`→`-30.93`;
`USD -0.12`→`-0.12`; `$1,234.56`→`1234.56`; `$0` with PLN→`0`; `$5` with EUR→null; `1,234`→null; `12.3.4`→null.
Quantity: `"0,76672417"`→`0.76672417`; `2`→`2`; `1,234.5`→null; `abc`→null.

`revolut.test.ts` (statement + `pnl-usd.csv`, taxYear 2026):

- Events, in time order: INTERNAL_TRANSFER; CASH; BUY AAPL qty 2 gross USD 400.00; BUY MSFT qty 0.5
  gross USD 200.00; SELL AAPL qty 1 gross USD 249.50; FEE; DIVIDEND MSFT net USD 0.38, gross USD 0.45,
  taxWithheld USD 0.07; SPLIT AAPL before 1 after 2. No event for the two cancelling corrections.
- Ids `revolut:account-statement.csv:<line>` with the true line numbers (AAPL BUY = line 4).
- `instruments` contains AAPL (US0378331005, US) and MSFT (US5949181045, US, Microsoft Corp).
- No issues; `rowCounts['account-statement.csv'] === 10`.
- With `pnl-eur.csv` instead: MSFT dividend gross USD 0.45, tax USD 0.07, and `openQuestionUses` has
  `revolut-dividend-gross` with that event id.
- Without any P&L file: one blocking `revolut-pnl-missing`.
- A row with Type `SPINOFF` → blocking `unknown-row-type` `{ type: 'SPINOFF' }` with its line.
- Header with `Ticker` renamed `Symbol` → blocking `header-mismatch` `{ missing: 'Ticker', unexpected: 'Symbol' }`.
- An extra BUY AAPL on 2026-01-13T08:00:00Z → the SPLIT has `needsReview: 'split-same-day'`.
- Only one correction row (`USD -0.05`) → blocking `revolut-tax-correction`.
- Two account statements → blocking `revolut-multiple-statements`.
- P&L net 0.40 vs statement 0.38 (same currency) → blocking `revolut-dividend-mismatch`.

`pipeline.test.ts` (uses the real shipped rates through `compute`):

- `prepare` with the statement and `pnl-usd.csv` → both `recognized`; no blocking issues.
- `compute` → `ok`. Appendix 5: sale price **213.91**, cost **171.73**, profit **42.18**, loss **0.00**.
  Part I: AAPL qty **2**, date **2025-12-01**, cost USD **200.00**, EUR **171.73**; MSFT qty **0.5**, date
  **2025-12-02**, cost USD **200.00**, EUR **172.21**. Part III MSFT: gross **0.38**, foreign tax **0.06**,
  bgTax **0.02**, credit **0.02**, due **0.00**. `openQuestionsUsed` includes `leva-cost-rounding`.
- Statement only, with the MSFT dividend line removed: `compute` with empty answers → `needs-input` listing
  AAPL and MSFT (no country known); with `{ countries: { AAPL: 'US', MSFT: 'US' } }` → `ok`.
- The same file twice → second report `duplicate`, warning `file-duplicate`.
- Bytes starting with `%PDF-1.7` → `pdf`, blocking `file-is-pdf`.
- A random text file → `unrecognized`, blocking `file-not-recognized`.
- `instrument-conflict`: two instruments `{symbol:'X', isin:'US1'}` and `{symbol:'X', isin:'US2'}` passed to
  `enrich` → blocking.
- Broker limit: `detectFiles`/`prepare` take the limit from `config`; test it by calling an exported
  `checkBrokerLimit(reports, limit)` with limit 0 → blocking `broker-limit` `{ limit: '0' }`; with `null` → none.

## 6. Edge cases & don'ts

- Never use Revolut's `FX Rate`, the P&L cost basis or Gross PnL.
- Never silently skip an unknown row type, a malformed amount, or an unmatched tax-year dividend.
- Do not emit DIVIDEND events outside the tax year (they would fail the engine's gross/tax check for no
  benefit) — skip them.
- Do not depend on the order of rows in the file; sort by `Date`.
- Do not guess a country from the ISIN prefix or the currency.
- Keep `src/brokers/**` and `src/pipeline/**` free of React and DOM APIs (TextDecoder/TextEncoder are fine).
- Do not change engine behaviour in `src/tax/bg/calculate.ts` other than accepting the new open-question id
  type.
- Do not commit any real user file.

## 7. Steps

1. Dependencies; issue codes; open question; i18n texts. `npm run typecheck` and existing tests pass.
2. `types.ts`, `csv.ts`, `amounts.ts` + `amounts.test.ts`. Passes.
3. Revolut P&L reader, statement reader, module + fixtures + `revolut.test.ts`. Passes.
4. Registry and pipeline + `pipeline.test.ts`. Passes.
5. Full verification; commit `Add Revolut reader and file pipeline`, push.

## 8. Verification

```
npm run lint
npm run format:check
npm run typecheck
npm test     # all previous 69 plus the new tests pass; report the count
npm run build
```

`grep -rn "OPEN QUESTION: revolut-dividend-gross" src/brokers` finds the derivation.
