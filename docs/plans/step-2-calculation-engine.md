# Step 2 — Calculation engine (Bulgaria, tax year 2026)

## 1. Goal

Build the broker-neutral calculation engine: the common event model, exact decimals, Sofia-date handling, the
BNB exchange-rate data shipped with the app (plus the script that fetches it), conversion to euro, the
weighted-average cost of holdings across all brokers, and the results for **Appendix 5 Table 2 (code 508)**,
**Appendix 8 Part I** and **Appendix 8 Part III**, each value with a machine-readable explanation. Tested
against hand-worked examples. No UI in this step. Implements delivery step 2 in `CLAUDE.md`.

## 2. Decisions

- **Decimal library:** `decimal.js`. One configured clone, `Dec`, in `src/core/decimal.ts`
  (`precision: 40`, `rounding: ROUND_HALF_UP`). Amounts, quantities and rates are passed as **strings** in
  public types and converted to `Dec` inside functions. `number` is never used for money, quantities or rates.
- **Rate source: BNB**, fetched at build time into JSON files committed to the repo
  (`src/rates/data/<CUR>/<year>.json`) and lazy-loaded by the app (`import.meta.glob`), so the app works
  offline and never calls bnb.bg from the browser.
  - Up to 2025-12-31 BNB publishes **leva per unit(s) of currency** (`regime: 'BGN'`, with a `unit` of 1, 100
    or 1000). From 2026-01-01 BNB publishes **units of currency per 1 euro** (`regime: 'EUR'`).
  - 2026 conversion: `eur = amount ÷ rate` (the law says "reference rate of the euro against the currency";
    we divide by BNB's "currency per 1 euro" figure, not multiply by its rounded inverse).
  - Pre-2026 conversion: `bgn = amount × rate ÷ unit`, then `eur = bgn ÷ 1.95583` (fixed rate, never
    rounded). Intermediate rounding follows the `leva-cost-rounding` policy (below).
  - `EUR` amounts: 2026 → as is; pre-2026 → `bgn = amount × 1.95583`, then back to euro under the same policy
    (with `bgn-per-lot` this can move a cent, which is correct for the policy).
  - `BGN` amounts: pre-2026 → `bgn = amount`; 2026 → `eur = amount ÷ 1.95583`.
  - Currencies shipped: USD, GBP, CHF, CAD, AUD, JPY, SEK, NOK, DKK, PLN, CZK, HUF, RON, TRY, HKD; years
    2007–2026.
- **Days with no rate (open question `no-rate-day`):** use the last rate published **before** that day,
  looking back at most 10 calendar days, never crossing from the EUR regime into the BGN regime. Found by
  look-back → the conversion is marked `noRateDay: true` and the open question is reported as used. Not found
  → blocking issue `missing-rate`.
- **Event date = Sofia local date.** An event `time` with a time part is converted to the `Europe/Sofia`
  calendar date with `Intl.DateTimeFormat`. A date-only `time` (`YYYY-MM-DD`) is used as is.
- **Leva cost rounding (open question `leva-cost-rounding`)**, a calculation option with three values:
  - `bgn-per-lot` (**default**): each pre-2026 amount converted to leva is rounded to 2 decimals (stotinki),
    then divided by 1.95583 at full precision.
  - `eur-per-lot`: as `bgn-per-lot`, and the euro result of each amount is also rounded to 2 decimals.
  - `none`: no intermediate rounding.
    The engine always also computes Appendix 5 under the two other policies and reports the difference for
    each Appendix 5 field (`levaRoundingImpact`), so the UI can show "the other readings would change this
    field by X".
- **Weighted average cost** per instrument across all brokers, in euro, at full precision. A purchase adds
  its euro cost and quantity; a sale removes `quantity × (total euro cost ÷ total quantity)`. Alongside, the
  same average is kept in the **original currency** (for Appendix 8 Part I). When the holding reaches zero,
  both totals reset, and the next purchase starts a new holding with a new acquisition date.
- **Instrument key:** `instrument.isin` if present, else `'SYMBOL:' + symbol.toUpperCase()`. Merging the same
  share bought under ISIN at one broker and only a ticker at another is the enrichment step's job (step 3),
  not the engine's.
- **Rounding of results:** each sale's sale price and acquisition cost are rounded to 2 decimals (half up);
  its gain is the difference of the rounded values. Appendix 5 totals are sums of those rounded per-sale
  values, so `col3 − col4 = col5 − col6` always holds exactly. Appendix 8 Part I costs and Part III
  amounts are rounded to 2 decimals at the row level (rules below).
- **Sale price = gross proceeds − sale fees** (open question `sale-fees`). **Purchase cost = gross + fees.**
  `gross` defaults to `quantity × price` when a reader leaves it out.
- **VEST and ESPP_PURCHASE** are acquisitions with cost = `fmv × quantity` on the event date (open question
  `employee-share-cost`). E*Trade's US cost basis is never used.
- **SPLIT:** quantity of the holding is multiplied by `quantityAfter ÷ quantityBefore`; costs unchanged.
  `quantityBefore` must equal the current holding quantity, otherwise blocking issue `split-mismatch`.
- **Dividends (Appendix 8 Part III):** one row per payer (instrument key) per tax year. Each dividend's gross
  and withheld tax are converted to euro at the dividend date at full precision and summed per payer; the
  row's gross and foreign tax are then rounded to 2 decimals. `bgTax = round2(gross × 0.05)`;
  `allowedCredit = min(foreignTax, bgTax)`; `taxDue = bgTax − allowedCredit`. Income code `8141`, method
  code `1`.
- **Appendix 8 Part I (open question `app8-part1-grouping`):** one row per instrument still held on 31
  December of the tax year, with the date of the **first purchase of the current holding**, the quantity,
  and the weighted-average cost of the remaining shares in the original currency and in euro (both rounded to
  2 decimals). ETFs are included (open question `etf-in-appendix8`). `kind` `fund` is excluded (contractual
  funds are not declared).
- **Scope of tax years:** only `2026` is supported; any other `taxYear` → blocking issue
  `unsupported-tax-year`. Events before the tax year build up holdings (earlier sales reduce holdings but
  produce no output; their proceeds are not converted). Events after 31 December of the tax year are ignored
  with a warning `event-after-tax-year`.
- **Event types the engine does not calculate in v1** stop or warn, never silently disappear:
  `CORPORATE_ACTION`, `TRANSFER_IN`, `TRANSFER_OUT`, `TAX_ADJUSTMENT` → blocking; `INTEREST` in the tax year →
  blocking `interest-not-supported` (interest is taxable and v1 cannot compute it; the user must know);
  `FEE`, `CASH`, `INTERNAL_TRANSFER` → ignored (account fees are not deductible; cash moves are not income).
  Any event with `needsReview` set → blocking `event-needs-review`.
- **Engine output contains no UI text.** Issues and explanations are codes plus parameters; step 3 renders
  them through i18n. This step adds the Bulgarian and English texts for issue codes and open questions.
- **Open-questions registry** (`src/tax/bg/openQuestions.ts`) is data: id, the default, the alternatives.
  Titles and explanations live in i18n under `openQuestions.<id>`.
- **Rates fetch script** runs on Node 24 directly (`node scripts/fetch-bnb-rates.ts`), which strips
  TypeScript types natively; so the script and its imports use only erasable syntax (no `enum`, no
  `namespace`, no parameter properties) and import with explicit `.ts` extensions.

## 3. Files (in implementation order)

1. `.prettierignore` — add `src/rates/data` (generated files).
2. `package.json` — add dependency `decimal.js`; add script `"rates:fetch": "node scripts/fetch-bnb-rates.ts"`.
3. `src/core/decimal.ts`
4. `src/core/dates.ts`
5. `src/core/events.ts`
6. `src/core/issues.ts`
7. `src/rates/types.ts`
8. `src/rates/RateTable.ts`
9. `src/rates/loadRates.ts`
10. `scripts/lib/parseBnbCsv.ts`
11. `scripts/fetch-bnb-rates.ts`
12. `src/rates/data/<CUR>/<year>.json` — generated by running the script (committed).
13. `src/tax/bg/openQuestions.ts`
14. `src/tax/bg/rules.ts`
15. `src/tax/bg/conversion.ts`
16. `src/tax/bg/holdings.ts`
17. `src/tax/bg/results.ts` (result types)
18. `src/tax/bg/calculate.ts`
19. `src/tax/bg/index.ts` (public exports)
20. `src/i18n/bg.ts`, `src/i18n/en.ts` — add `issues` and `openQuestions` sections.
21. Tests: `src/core/dates.test.ts`, `src/rates/RateTable.test.ts`, `src/rates/data.test.ts`,
    `scripts/lib/parseBnbCsv.test.ts`, `src/tax/bg/conversion.test.ts`, `src/tax/bg/calculate.test.ts`,
    `src/tax/bg/testRates.ts` (shared fixture, not a test file).
22. `vite.config.ts` — only if needed so Vitest includes `scripts/**/*.test.ts`.
23. `tsconfig.node.json` (or a new `tsconfig.scripts.json` referenced from `tsconfig.json`) so `scripts/` is
    type-checked by `npm run typecheck` with `allowImportingTsExtensions` and `noEmit`.

## 4. Patterns to copy

- Module and test layout: mirror `src/i18n/format.ts` and `src/i18n/i18n.test.ts` from step 1 (named exports,
  no default exports, `describe`/`it` from `vitest`).
- i18n additions follow the existing `bg.ts` / `en.ts` structure; `en` stays typed as `Messages`, and the
  step 1 i18n test (same keys, same placeholders) must keep passing.

## 5. Contracts

### `src/core/decimal.ts`

```ts
import Decimal from 'decimal.js';
export const Dec = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = InstanceType<typeof Dec>;
/** Rounds half up to 2 decimals. */
export function round2(x: Dec): Dec;
/** Parses a decimal string; throws Error(`Not a decimal: ${s}`) for anything that is not /^-?\d+(\.\d+)?$/. */
export function dec(s: string): Dec;
/** Formats with exactly 2 decimals, '.' as separator, no grouping: '1234.50'. */
export function fmt2(x: Dec): string;
```

### `src/core/dates.ts`

```ts
/** 'YYYY-MM-DD' Sofia calendar date of an ISO time. Date-only input is returned unchanged. Throws on invalid input. */
export function sofiaDate(time: string): string;
/** Adds days to a 'YYYY-MM-DD' date (negative to go back). */
export function addDays(date: string, days: number): string;
export function yearOf(date: string): number;
```

### `src/core/events.ts` (broker-neutral event model)

```ts
export interface Money {
  amount: string;
  currency: string;
} // amount: decimal string, ISO 4217 currency
export type InstrumentKind = 'share' | 'etf' | 'fund' | 'bond' | 'crypto' | 'other';
export interface Instrument {
  symbol: string;
  isin?: string;
  name?: string;
  country?: string; // ISO 3166-1 alpha-2 of the issuer
  kind?: InstrumentKind; // undefined is treated as 'share'
}
export type EventType =
  | 'BUY'
  | 'SELL'
  | 'DIVIDEND'
  | 'TAX_ADJUSTMENT'
  | 'INTEREST'
  | 'FEE'
  | 'SPLIT'
  | 'VEST'
  | 'ESPP_PURCHASE'
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'INTERNAL_TRANSFER'
  | 'CASH'
  | 'CORPORATE_ACTION';
export interface SourceRef {
  broker: string;
  file: string;
  row: number;
} // row: 1-based line/row in the user's file
export interface BrokerEvent {
  id: string;
  source: SourceRef;
  type: EventType;
  time: string; // ISO 8601 with offset/Z, or 'YYYY-MM-DD'
  instrument?: Instrument;
  quantity?: string; // positive
  price?: Money; // per share
  gross?: Money; // BUY/SELL: quantity × price before fees; DIVIDEND: before tax
  net?: Money;
  taxWithheld?: Money; // positive; required ('0' allowed) on DIVIDEND
  fees?: Money;
  fmv?: Money; // VEST, ESPP_PURCHASE: market value per share that day
  acquiredOn?: string;
  venue?: string;
  quantityBefore?: string; // SPLIT
  quantityAfter?: string; // SPLIT
  needsReview?: string; // reason code; any value blocks the calculation
}
export function instrumentKey(i: Instrument): string; // isin ?? 'SYMBOL:' + symbol.toUpperCase()
```

(The research called this type `Event`; it is `BrokerEvent` to avoid clashing with the DOM `Event`.)

### `src/core/issues.ts`

```ts
export type IssueSeverity = 'blocking' | 'warning';
export type IssueCode =
  | 'unsupported-tax-year'
  | 'unsupported-event-type'
  | 'event-needs-review'
  | 'interest-not-supported'
  | 'holding-negative'
  | 'split-mismatch'
  | 'missing-rate'
  | 'missing-field'
  | 'missing-country'
  | 'mixed-currency-holding'
  | 'event-after-tax-year';
export interface Issue {
  severity: IssueSeverity;
  code: IssueCode;
  source?: SourceRef;
  params: Record<string, string>; // values inserted into the i18n text, e.g. { field: 'quantity' }
}
```

Exact `params` per code (the i18n texts must use exactly these placeholders):

- `unsupported-tax-year`: `{ year }`
- `unsupported-event-type`: `{ type }`
- `event-needs-review`: `{ reason }`
- `interest-not-supported`: `{}`
- `holding-negative`: `{ instrument, date, quantity }` (quantity = the holding before the sale)
- `split-mismatch`: `{ instrument, expected, actual }`
- `missing-rate`: `{ currency, date }`
- `missing-field`: `{ field }` (e.g. `quantity`, `price`, `taxWithheld`, `fmv`, `instrument`)
- `missing-country`: `{ instrument }`
- `mixed-currency-holding`: `{ instrument, currencies }` (comma-separated)
- `event-after-tax-year`: `{ date }`

`instrument` params are `symbol` (and ` (ISIN)` appended when known), e.g. `AAPL (US0378331005)`.

### `src/rates/types.ts` and data files

```ts
export type RateRegime = 'BGN' | 'EUR';
export interface RateSeries {
  source: 'BNB';
  currency: string; // ISO code
  year: number;
  regime: RateRegime; // 'BGN' for years <= 2025, 'EUR' for >= 2026
  unit: number; // BGN regime: how many currency units the rate is for (1, 100, 1000); EUR regime: 1
  rates: Record<string, string>; // 'YYYY-MM-DD' -> rate as published, e.g. '1.6794'
}
export interface RateQuote {
  currency: string;
  requestedDate: string;
  rateDate: string; // date of the published rate actually used
  rate: string;
  unit: number;
  regime: RateRegime;
  noRateDay: boolean; // rateDate !== requestedDate
}
```

Each data file is one `RateSeries` as JSON, keys sorted by date, e.g. `src/rates/data/USD/2025.json`.
If BNB changes `unit` within a year (rare), the script stores the rate already divided to the file's
`unit`, and logs it; if that cannot be done exactly, the script fails.

### `src/rates/RateTable.ts`

```ts
export class RateTable {
  constructor(series: RateSeries[]);
  /** Exact date or look-back (max 10 days, same regime). undefined when none. */
  quote(currency: string, date: string): RateQuote | undefined;
}
export function regimeFor(date: string): RateRegime; // date < '2026-01-01' ? 'BGN' : 'EUR'
```

Look-back crosses year files within the same regime (2025-01-01 may use 2024-12-31).

### `src/rates/loadRates.ts`

```ts
export interface RateNeed {
  currency: string;
  year: number;
}
/** Loads the shipped series for the needs, plus the previous year of each BGN-regime need (for look-back). Missing files are skipped. */
export function loadRateTable(needs: RateNeed[]): Promise<RateTable>;
```

Implementation uses `import.meta.glob('./data/*/*.json', { import: 'default' })`.

### `scripts/lib/parseBnbCsv.ts`

```ts
export function parseBnbCsv(text: string, expectedCurrency: string, year: number): RateSeries;
```

Input formats (UTF-8 with BOM; first line a title; second line headers; then data lines with a trailing comma):

- years ≤ 2025: `01.12.2025, USD, 1,1.6794, 0.595451, ` → date, code, unit, leva per unit, inverse.
- year 2026: `05.01.2026, USD, 1.1664, 0.8573, ` → date, code, currency per 1 euro, inverse.
  Throws on: a code other than `expectedCurrency`, a date outside `year`, a non-decimal rate, a duplicate date,
  or zero data lines. Ignores blank lines.

### `scripts/fetch-bnb-rates.ts`

CLI: `node scripts/fetch-bnb-rates.ts [--from 2007] [--to 2026] [--currency USD]` (defaults: 2007, current
year, all shipped currencies). For each currency and year, sequentially, with 300 ms between requests, GET:

```
https://www.bnb.bg/Statistics/StExternalSector/StExchangeRates/StERForeignCurrencies/index.htm?downloadOper=true&group1=second&periodStartDays=01&periodStartMonths=01&periodStartYear=<Y>&periodEndDays=31&periodEndMonths=12&periodEndYear=<Y>&valutes=<CUR>&search=true&showChart=false&showChartButton=false&type=CSV
```

with header `User-Agent: StatementToTax rates script`. Parse with `parseBnbCsv`, write
`src/rates/data/<CUR>/<Y>.json` (2-space JSON, trailing newline). A currency/year with no data lines (e.g. a
currency BNB did not quote that year) is skipped with a console warning; any other failure exits with code 1.
Prints a summary (files written, last date per currency for the newest year).

### `src/tax/bg/openQuestions.ts`

```ts
export type OpenQuestionId =
  | 'leva-cost-rounding'
  | 'no-rate-day'
  | 'vmware-broadcom-exchange'
  | 'app8-part1-grouping'
  | 'etf-in-appendix8'
  | 'sale-fees'
  | 'employee-share-cost';
export interface OpenQuestion {
  id: OpenQuestionId;
  defaultOption: string;
  options: readonly string[];
}
export const openQuestions: readonly OpenQuestion[] = [
  { id: 'leva-cost-rounding', defaultOption: 'bgn-per-lot', options: ['bgn-per-lot', 'eur-per-lot', 'none'] },
  { id: 'no-rate-day', defaultOption: 'previous-published', options: ['previous-published'] },
  { id: 'vmware-broadcom-exchange', defaultOption: 'manual-cost', options: ['manual-cost'] },
  { id: 'app8-part1-grouping', defaultOption: 'one-row-per-instrument', options: ['one-row-per-instrument'] },
  { id: 'etf-in-appendix8', defaultOption: 'include', options: ['include'] },
  { id: 'sale-fees', defaultOption: 'reduce-sale-price', options: ['reduce-sale-price'] },
  { id: 'employee-share-cost', defaultOption: 'fmv-on-acquisition', options: ['fmv-on-acquisition'] },
];
export type LevaCostRounding = 'bgn-per-lot' | 'eur-per-lot' | 'none';
```

Every function that applies one of these choices has a comment `// OPEN QUESTION: <id>` on the line above.

### `src/tax/bg/rules.ts`

```ts
export const EUR_BGN = '1.95583';
export const EURO_START = '2026-01-01';
export interface TaxYearRules {
  year: number;
  capitalGainsCode: '508';
  dividendIncomeCode: '8141';
  dividendMethodCode: '1';
  dividendTaxRate: string; /* '0.05' */
}
export const supportedTaxYears: Record<number, TaxYearRules>; // only 2026
```

### `src/tax/bg/conversion.ts`

```ts
export interface Conversion {
  original: Money;
  date: string; // Sofia date of the event
  quote?: RateQuote; // absent for EUR in 2026 and BGN in 2026
  bgn?: string; // pre-2026 only: leva amount as used (rounded or not per policy)
  eur: string; // full precision decimal string
}
/** Returns undefined when no rate is available (caller raises missing-rate). */
export function toEur(
  m: Money,
  date: string,
  rates: RateTable,
  policy: LevaCostRounding,
): Conversion | undefined;
```

### `src/tax/bg/results.ts`

```ts
export interface SaleDetail {
  eventId: string;
  source: SourceRef;
  date: string;
  instrumentKey: string;
  instrument: Instrument;
  quantity: string;
  salePrice: { conversions: Conversion[]; eur: string }; // eur rounded to 2 decimals; conversions: gross, and fees (negative)
  cost: { averageEurPerShareBefore: string; holdingQuantityBefore: string; eur: string }; // eur rounded to 2 decimals
  gain: string; // salePrice.eur − cost.eur, 2 decimals, may be negative
}
export interface FieldValue {
  value: string;
  contributors: string[];
} // value: 2 decimals; contributors: event ids
export interface Appendix5Table2 {
  code: '508';
  salePrice: FieldValue; // column 3
  acquisitionCost: FieldValue; // column 4
  profit: FieldValue; // column 5: sum of positive gains
  loss: FieldValue; // column 6: sum of |negative gains|
}
export interface LotDetail {
  eventId: string;
  source: SourceRef;
  date: string;
  quantity: string;
  costOriginal: Money;
  conversions: Conversion[];
}
export interface HoldingRow {
  // Appendix 8 Part I
  instrumentKey: string;
  instrument: Instrument;
  country: string;
  quantity: string;
  acquisitionDate: string;
  costOriginal: Money; // 2 decimals
  costEur: string; // 2 decimals
  lots: LotDetail[]; // purchases of the current holding, for the explanation panel
}
export interface DividendItem {
  eventId: string;
  source: SourceRef;
  date: string;
  gross: Conversion;
  tax: Conversion;
}
export interface DividendRow {
  // Appendix 8 Part III
  instrumentKey: string;
  instrument: Instrument;
  country: string;
  incomeCode: '8141';
  methodCode: '1';
  gross: string;
  foreignTax: string;
  bgTax: string;
  allowedCredit: string;
  taxDue: string; // all 2 decimals
  items: DividendItem[];
}
export interface OpenQuestionUse {
  id: OpenQuestionId;
  option: string;
  eventIds: string[];
}
export interface LevaRoundingImpact {
  policy: LevaCostRounding;
  salePrice: string;
  acquisitionCost: string;
  profit: string;
  loss: string;
} // difference vs the chosen policy, signed, 2 decimals
export type CalcResult =
  | { status: 'blocked'; issues: Issue[] }
  | {
      status: 'ok';
      taxYear: number;
      options: CalcOptions;
      issues: Issue[]; // warnings only
      appendix5: Appendix5Table2;
      sales: SaleDetail[];
      appendix8Part1: HoldingRow[];
      appendix8Part3: DividendRow[];
      openQuestionsUsed: OpenQuestionUse[];
      levaRoundingImpact: LevaRoundingImpact[]; // the two other policies
    };
export interface CalcOptions {
  levaCostRounding: LevaCostRounding;
}
export const defaultCalcOptions: CalcOptions; // { levaCostRounding: 'bgn-per-lot' }
```

Row order: `sales` by date then event order; `appendix8Part1` and `appendix8Part3` by `instrument.symbol`
(locale-independent comparison).

### `src/tax/bg/calculate.ts`

```ts
export interface CalcInput {
  events: BrokerEvent[];
  taxYear: number;
  rates: RateTable;
  options?: CalcOptions;
}
export function calculate(input: CalcInput): CalcResult;
/** Which rate series the events need: every non-EUR, non-BGN currency, for every year from the earliest event to taxYear. */
export function requiredRates(events: BrokerEvent[], taxYear: number): RateNeed[];
```

Algorithm:

1. If `taxYear` not in `supportedTaxYears` → blocked.
2. Compute each event's Sofia date. Sort stably by (date, time string, source.broker, source.file,
   source.row).
3. Validate every event; collect **all** blocking issues (do not stop at the first): `needsReview`;
   unsupported types (above); required fields per type (`BUY`/`SELL`: instrument, quantity, and `gross` or
   `price`; `DIVIDEND`: instrument, gross, taxWithheld; `VEST`/`ESPP_PURCHASE`: instrument, quantity, fmv;
   `SPLIT`: instrument, quantityBefore, quantityAfter); events after 31 December → warning and skipped.
4. Walk events in order maintaining `Map<instrumentKey, Holding>` (`quantity`, `costEur`, `costOriginal`,
   `currency`, `openedOn`, `lots`). Acquisitions (`BUY`, `VEST`, `ESPP_PURCHASE`) convert each money part on
   the event date (missing rate → blocking `missing-rate`). A purchase in a different currency from the
   current holding → blocking `mixed-currency-holding`. `SELL` with quantity > holding → blocking
   `holding-negative`. `SELL` in the tax year produces a `SaleDetail`.
5. For dividends in the tax year: convert, group by instrument key.
6. Countries: every Part I and Part III row needs `instrument.country` → else blocking `missing-country`.
7. If any blocking issue → `{ status: 'blocked', issues }` (blocking first, then warnings).
8. Build results; record `openQuestionsUsed`:
   - `leva-cost-rounding` when any acquisition that feeds a tax-year sale or a 31 December holding has a
     pre-2026 date;
   - `no-rate-day` when any conversion used look-back;
   - `app8-part1-grouping` when any holding row has more than one lot;
   - `etf-in-appendix8` when any holding row has kind `etf`;
   - `sale-fees` when any tax-year sale has fees;
   - `employee-share-cost` when any `VEST`/`ESPP_PURCHASE` feeds the results.
9. Run steps 4 and 8 again for the two other `levaCostRounding` policies (Appendix 5 only) and record
   `levaRoundingImpact` (other − chosen, per field).

### i18n additions

`bg.ts` gets `issues: { <code>: string }` for every `IssueCode` (placeholders exactly as listed in
`issues.ts` contracts), and `openQuestions: { <id>: { title: string; explanation: string; defaultChoice: string } }`
for every `OpenQuestionId`. Write clear, plain Bulgarian; English equivalents in `en.ts`. Content to convey:

- `leva-cost-rounding`: pre-2026 purchases are converted to leva at the BNB rate of the purchase day and then
  to euro at 1.95583; no source settles whether rounding is per purchase or on the total. Default: each
  purchase's leva amount is rounded to stotinki, the euro amount is kept exact until the final figure.
- `no-rate-day`: no rule for days BNB publishes no rate. Default: the last rate published before that day.
- `vmware-broadcom-exchange`: how the November 2023 VMware → Broadcom exchange sets the cost of Broadcom
  shares is a question for an accountant. Default: you enter that cost yourself.
- `app8-part1-grouping`: a holding bought in several purchases can be one row or one row per purchase.
  Default: one row with the date of the first purchase and the total weighted-average cost.
- `etf-in-appendix8`: NAP has not ruled whether every ETF is declared in Part I; it depends on the fund's
  legal form. Default: ETFs are listed.
- `sale-fees`: sale fees reduce the sale price. Default: sale price is after fees.
- `employee-share-cost`: the cost of RSU and ESPP shares is their market value on the day you received them,
  per secondary sources; no NAP opinion confirms it.

Issue texts must name what the user can do (e.g. for `holding-negative`: the files probably do not cover the
whole history since the first purchase; upload the full "All time" statement).

### Tests (hand-worked values; all must match exactly)

`src/tax/bg/testRates.ts` builds a `RateTable` from in-memory series:

- USD 2025, regime BGN, unit 1: `2025-12-01: 1.6794`, `2025-12-02: 1.68403`, `2025-12-03: 1.67623`.
- USD 2026, regime EUR: `2026-01-01: 1.1750`, `2026-01-05: 1.1664`, `2026-01-06: 1.1707`,
  `2026-01-07: 1.1684`, `2026-01-08: 1.1675`, `2026-01-09: 1.1642`, `2026-01-12: 1.1692`,
  `2026-01-13: 1.1654`, `2026-01-14: 1.1651`, `2026-01-15: 1.1624`.

Instruments: X = `{ symbol:'XXX', isin:'US0000000001', country:'US', name:'X Corp' }`,
Y = `{ symbol:'YYY', isin:'US0000000002', country:'US', kind:'etf' }`,
Z = `{ symbol:'ZZZ', isin:'US0000000003', country:'US' }`,
S = `{ symbol:'SSS', isin:'US0000000004', country:'US', name:'S Inc' }`. All amounts USD.

Scenario events (times as date-only strings unless stated):

- A1 BUY X 10 @ 100, gross 1000, fees 1, 2026-01-05 → euro cost 1001 ÷ 1.1664.
- A2 BUY X 5 @ 120, gross 600, 2026-01-06 → 600 ÷ 1.1707.
- A3 SELL X 6 @ 130, gross 780, 2026-01-12 → sale price **667.12**, cost **548.28**, gain **118.84**.
- A4 DIVIDEND X gross 10, taxWithheld 1, 2026-01-15 → gross **8.60**, foreign tax **0.86**, bgTax **0.43**,
  allowed credit **0.43**, tax due **0.00**.
- B1 BUY Y 3 @ 111.11, gross 333.33, 2025-12-01; B2 BUY Y 1 @ 127.77, gross 127.77, 2025-12-02;
  B3 BUY Y 3 @ 83.35, gross 250.05, 2025-12-03; B4 SELL Y 7 @ 100, gross 700, 2026-01-07 →
  sale price **599.11**; cost **610.53** under `bgn-per-lot` and `eur-per-lot`, **610.54** under `none`;
  gain **−11.42** (default). Leva amounts per lot (default policy): 559.79, 215.17, 419.14.
- C1 BUY Z 4 @ 25, gross 100, 2026-01-08; C2 SELL Z 4 @ 20, gross 80, fees 1, 2026-01-13 → sale price
  **67.79**, cost **85.65**, gain **−17.86**.
- D1 BUY S 2 @ 300, gross 600, 2026-01-05; D2 SPLIT S before 2 after 6, 2026-01-06; D3 SELL S 3 @ 110,
  gross 330, 2026-01-08 → sale price **282.66**, cost **257.20**, gain **25.46**.
- D4 DIVIDEND S gross 20, taxWithheld 0, 2026-01-15 → gross **17.21**, foreign tax **0.00**, bgTax **0.86**,
  allowed credit **0.00**, tax due **0.86**.

`calculate.test.ts` cases:

1. All scenario events together, default options → Appendix 5: sale price **1616.68**, cost **1501.66**,
   profit **144.30**, loss **29.28**. Part I: X qty **9**, date **2026-01-05**, cost USD **960.60**, EUR
   **822.43**, 2 lots; S qty **3**, date **2026-01-05**, cost USD **300.00**, EUR **257.20**. Part III rows
   for X and S as above. `openQuestionsUsed` contains `leva-cost-rounding` (with B1–B3 ids),
   `app8-part1-grouping` (X), `sale-fees` (C2); not `no-rate-day`, not `etf-in-appendix8` (Y fully sold).
   `levaRoundingImpact` for `none`: acquisitionCost **0.01**, loss **0.01**, others **0.00**; for
   `eur-per-lot`: all **0.00**.
2. Same events with `levaCostRounding: 'none'` → Appendix 5 cost **1501.67**, loss **29.29**.
3. Sofia date and no-rate day: BUY X 1 @ 100 gross 100 at `2026-01-09T23:30:00Z` (Sofia date 2026-01-10,
   a Saturday) → conversion uses rate date **2026-01-09** (1.1642), `noRateDay: true`, and
   `no-rate-day` is in `openQuestionsUsed`.
4. Holding negative: SELL X 1 with no purchases → blocked, issue `holding-negative` with the SELL's source.
5. Unknown corporate action: a `CORPORATE_ACTION` event plus a valid BUY → blocked with
   `unsupported-event-type` `{ type: 'CORPORATE_ACTION' }`; a second invalid event in the same input is also
   reported (all issues collected).
6. Missing rate: BUY X on 2026-02-02 (no rate within 10 days in the fixture) → blocked, `missing-rate`
   `{ currency: 'USD', date: '2026-02-02' }`.
7. Missing country on a held instrument → blocked, `missing-country`.
8. `needsReview: 'split-same-day'` on any event → blocked, `event-needs-review` `{ reason: 'split-same-day' }`.
9. Interest in the tax year → blocked, `interest-not-supported`. `CASH` and `FEE` events → ignored, no issue.
10. Event dated 2027-01-02 → warning `event-after-tax-year`, result `ok`.
11. Unsupported tax year 2025 → blocked, `unsupported-tax-year`.
12. Split mismatch: SPLIT S before 3 after 9 while holding 2 → blocked, `split-mismatch`.
13. Holding reset: BUY X 1 (01-05), SELL X 1 (01-06), BUY X 2 (01-07) → Part I date **2026-01-07**, 1 lot.
14. Identity: for case 1, `salePrice − acquisitionCost === profit − loss`.

`conversion.test.ts`: USD 2026 divide (`100 USD` on 2026-01-05 → `eur` equals `100 ÷ 1.1664` at 40
digits); USD 2025 under each policy (`333.33` on 2025-12-01 → `bgn` **559.79** for `bgn-per-lot`, **559.794402**
for `none`); EUR in 2026 unchanged; EUR in 2025 round trip; BGN in 2026 ÷ 1.95583; unit 100 (JPY-like
fixture series: `rate 1.2345` for 100 units → 1000 units = 12.345 BGN).

`RateTable.test.ts`: exact quote; Saturday look-back; 11-day gap → undefined; no crossing from 2026-01-01
back into 2025; BGN look-back across 2025-01-01 → 2024-12-31.

`dates.test.ts`: `2026-01-09T23:30:00Z` → `2026-01-10`; `2026-07-01T21:30:00Z` (summer, UTC+3) →
`2026-07-02`; `2026-03-29T00:30:00Z` → `2026-03-29`; date-only passthrough; invalid input throws.

`parseBnbCsv.test.ts`: the two formats above (use the sample lines in this plan, with BOM), unit 100 line,
wrong currency throws, empty data throws, duplicate date throws.

`src/rates/data.test.ts` (reads the real committed files via `loadRateTable`): USD 2025-12-01 rate
`1.6794` unit 1 regime BGN; USD 2026-01-05 rate `1.1664` regime EUR; every shipped currency has a 2026 file
and a 2025 file.

## 6. Edge cases & don'ts

- Never use `parseFloat`, `Number()` or arithmetic operators on amounts, quantities or rates.
- Never use broker FX rates, broker P&L or broker cost basis, even when present in an event.
- Do not round anywhere except where this plan says.
- Do not stop at the first blocking issue; report all.
- Do not let a sale in a year before the tax year require a rate (only acquisitions need conversion before
  the tax year).
- `requiredRates` must not request EUR or BGN series.
- The engine must be pure (no I/O, no `Date.now()`), so tests are deterministic.
- Do not add UI. Do not change step 1 components except i18n dictionaries.
- Do not hand-edit generated rate files.
- The BNB server may be slow; the script must not run requests in parallel.

## 7. Steps

1. Branch `step-2-engine` from `step-1-setup`. Add `decimal.js`; write `decimal.ts`, `dates.ts` + tests.
   `npm test` passes.
2. `events.ts`, `issues.ts`, rates `types.ts`, `RateTable.ts` + tests. Passes.
3. `parseBnbCsv.ts` + test; `fetch-bnb-rates.ts`; typecheck config for `scripts/`. Run
   `npm run rates:fetch` (takes several minutes); commit the data files in a separate commit
   (`Add BNB exchange rates 2007–2026`). Then `loadRates.ts` + `data.test.ts`. Passes.
4. `openQuestions.ts`, `rules.ts`, `conversion.ts` + tests. Passes.
5. `holdings.ts`, `results.ts`, `calculate.ts`, `index.ts` + `testRates.ts` + `calculate.test.ts`. Passes.
6. i18n texts for issues and open questions (bg and en). Step 1 i18n tests still pass.
7. Full verification; commit (`Add Bulgarian tax calculation engine for tax year 2026`) and push.

## 8. Verification

```
npm run lint
npm run format:check
npm run typecheck
npm test        # every case above passes; report the count
npm run build   # rate data is split into lazy chunks, not in the main bundle
```

Then:

- `grep -rn "OPEN QUESTION:" src` lists at least `leva-cost-rounding`, `no-rate-day`, `app8-part1-grouping`,
  `etf-in-appendix8`, `sale-fees`, `employee-share-cost`.
- `ls src/rates/data` shows the 15 currencies; `src/rates/data/USD/2026.json` has dates up to the latest BNB
  publication (report the last date — the 2026 files must be re-fetched in January 2027 for the full year).
- The main JS chunk in `dist/assets` is under 300 kB (rate JSON is not inlined into it).

## 9. Notes from implementation

- bnb.bg rejects periods longer than 3 months, so the script fetches each currency-year in four quarterly
  requests and joins them; it also rejects some user agents, so it sends `StatementToTax rates fetcher`.
  Network errors and HTTP 5xx are retried up to 3 times.
- The 2026 rate files end on 2026-12-11; re-run `npm run rates:fetch -- --from 2026 --to 2026` in January
  2027 so the whole tax year is covered.
