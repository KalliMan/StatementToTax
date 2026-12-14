# Step 4: E*Trade reader (Benefit History and Gains & Losses Expanded)

## 1. Goal

Read the two E*Trade (Morgan Stanley at Work) Excel exports: **Benefit History** (`BenefitHistory.xlsx`) and
**Gains & Losses Expanded** (`G&L_Expanded.xlsx`). Turn them into broker-neutral events, so an E*Trade user gets
Appendix 5 (sales) and Appendix 8 Part I (holdings), like a Revolut user. CLAUDE.md, delivery step 4.

**Privacy (hard rule in CLAUDE.md).** the maintainer's sample files live only in
a local folder outside the repo. Never copy them, or any value, date, grant number or quantity from
them, into the repo, tests, comments, commits or the PR. All tests build their own made-up workbooks
(section 5.6). The implementer does not open the samples. Only the reviewer (Opus) runs the reader on them,
locally.

## 2. Decisions

1. **xlsx reading.** Use `fflate` **0.8.4** (`unzipSync`) and our own small XML reader in
   `src/brokers/shared/xlsx.ts`. No SheetJS: the npm copy is outdated. There is no DOMParser in the engine,
   because the engine must run in Node.
   - The reader handles the parts of an .xlsx we need: `xl/workbook.xml`, `xl/_rels/workbook.xml.rels`,
     `xl/sharedStrings.xml` and `xl/worksheets/*.xml`.
   - Cell types: `t="s"`, `t="inlineStr"`, `t="str"`, `t="b"`, and numeric (no `t` or `t="n"`).
   - **Numbers.** A numeric cell keeps its text, normalised with `new Dec(text).toSignificantDigits(15).toFixed()`.
     Excel stores doubles, so `0.30000000000000004` becomes `0.3`, the same 15 digits Excel shows.
   - Never use `Number()` or `parseFloat`.
2. **Detection on bytes.** `.xlsx` files are not UTF-8 text.
   - `DetectedFile.text` becomes `string | null`.
   - `detectFiles` asks every module's `detect` even when `text` is `null`. The file is recognised when some
     module returns a kind.
   - Revolut's `detect` already returns null when `text === null`. Its `read` uses `file.text ?? ''` or a guard,
     with no behaviour change.
3. **File kinds** (module id `etrade`). Columns are matched by header name, not by sheet name.
   - `benefit-history`: the workbook has a sheet whose row 1 contains `Record Type` and `Purchase Date FMV`
     (ESPP), and/or a sheet with `Record Type`, `Vest Date` and `Taxable Gain` (Restricted Stock).
   - `gains-losses`: a sheet whose row 1 contains `Record Type`, `Date Sold`, `Total Proceeds` and
     `Vest Date FMV`.
   - **Collapsed G&L refused.** A sheet with `Record Type`, `Date Sold` and `Total Proceeds` but no
     `Vest Date FMV` is the Collapsed export. Detect it as kind `gains-losses-collapsed`; `read` then returns a
     blocking file issue `etrade-gl-collapsed` ("download Expanded").
4. **Header matching.** E*Trade repeats some names in the Restricted Stock sheet (`Vested Qty.`,
   `Granted Qty.` and others appear twice: once for the grant, once for the vest schedule).
   - Columns are found by `(name, occurrence)`, so `['Vested Qty.', 2]` is the second one.
   - Extra or unknown columns are allowed, so E*Trade can add columns.
   - A missing required column gives `header-mismatch`, listing the missing names.
5. **What each file gives.**
   - **Benefit History** gives every acquisition ever and the dates and quantities of every past sale.
   - **G&L Expanded** of the tax year gives the proceeds of that year's sales.
   - A G&L file of another year is used only as a source of vest-day prices (decision 8); its rows are not
     events.
6. **Events from Benefit History.**
   - **ESPP sheet**, `Purchase` row → `ESPP_PURCHASE`:
     - time = `Purchase Date` (`DD-MON-YYYY`).
     - quantity = `Purchased Qty.` − `Tax Collection Shares`. This must equal `Net Shares`, else a blocking
       `invalid-value` on that row.
     - fmv = `Purchase Date FMV` in USD. The text may have a `$` prefix; use `parseAmount(text, 'USD')`.
     - instrument `{ symbol, kind: 'share' }`.
     - The engine prices it at FMV (OPEN QUESTION employee-share-cost, unchanged).
   - **ESPP sheet**, `Event` rows belong to the nearest `Purchase` row above.
     - `PURCHASE`: ignored, it repeats the Purchase row.
     - `SELL`: a sale of `Qty`, dated `Date` (`MM/DD/YYYY`).
     - Any other event type: blocking `unknown-row-type`.
   - **Restricted Stock sheet**, `Vest Schedule` row → `VEST`:
     - It belongs to the grant with the same `Grant Number`, which gives the symbol from the `Grant` row.
     - time = `Vest Date` (`MM/DD/YYYY`). quantity = `Released Qty` (the second-occurrence columns are the vest
       schedule ones). `Released Qty` must not be greater than `Vested Qty.` (2nd occurrence), else
       `invalid-value`.
     - A vest whose released quantity is 0 (for example cancelled) gives no event.
     - fmv: see decision 8.
   - **Restricted Stock sheet**, `Event` rows:
     - `Shares sold` is a sale of `Qty. or Amount`, dated `Date`, symbol of its grant.
     - `Shares vested`, `Shares released`, `Shares granted` and `Shares canceled` are ignored; the vest schedule
       has them.
     - Other types: `unknown-row-type`.
   - **Other rows.** `Tax Withholding` rows are read only for decision 8. `Grant` and `Purchase` rows set the
     context. `Totals` rows and empty rows are skipped. Any other `Record Type`: `unknown-row-type`.
   - **Other sheets.** The OSPS sheet ("other stock plan shares", `Acquisition` rows) is **not** turned into
     events. Each such row gives a **warning** `etrade-other-shares` with symbol, date and quantity, telling the
     user to enter those shares by hand (manual entry, "lot") with their cost. This is the share-exchange
     case (OPEN QUESTION vmware-broadcom-exchange: the tool never derives that cost). Any other sheet whose
     header is not recognised gives a warning `etrade-sheet-ignored` naming the sheet.
7. **Sales.**
   - **Sales before the tax year** come from the Benefit History sale events. They are emitted as `SELL` with
     quantity and date only (no price).
     - Engine change (broker-neutral): a `SELL` dated before 1 January of the tax year no longer needs
       price or gross, because the engine only uses its quantity.
   - **Sales in the tax year** come from G&L rows (`Record Type` = `Sell`, `Date Sold` in the tax year):
     - `SELL`, time = `Date Sold`, quantity = `Quantity` (or `Qty.`, whichever header exists).
     - gross = `Total Proceeds` USD, with no fees field (OPEN QUESTION sale-fees, unchanged).
     - Benefit History sale events in the tax year are **not** emitted; they are checked instead.
     - For each symbol, the Benefit History quantity sold in the tax year must equal the summed quantity of the
       tax year's G&L rows whose `Plan Type` is `RS` or `ESPP`. Otherwise a blocking `etrade-sales-mismatch`
       with symbol and both quantities.
     - G&L rows with another or empty Plan Type (shares from outside the plans) are emitted, but not checked.
   - **Missing files.**
     - Benefit History has tax-year sales but no G&L file was given: blocking `etrade-gl-missing`.
     - A G&L file was given without a Benefit History: blocking `etrade-benefit-history-missing`.
     - Two Benefit History files: blocking `etrade-multiple-benefit-histories`.
   - **Duplicate G&L rows.** Identical G&L rows in several files count once, using the multiset rule of
     `addIncomeRows` in the Revolut reader. The key is symbol, date sold, quantity, proceeds and date acquired.
   - G&L `Summary` and empty rows are skipped. Any other Record Type: `unknown-row-type`.
8. **Vest-day price (fmv) of a `VEST`**, first source that exists:
   1. A G&L row of any uploaded year with `Plan Type` `RS`, the same `Grant Number` and the same `Vest Date`.
      Its `Vest Date FMV` is used exactly. If two such rows disagree: blocking `invalid-value`.
   2. The vest's `Tax Withholding` rows (same Grant Number and `Vest Period`) whose `Taxable Gain` is > 0. They
      must all agree, else `invalid-value`. fmv = Taxable Gain ÷ `Vested Qty.` (2nd occurrence), rounded half
      up to 4 decimals. The taxable gain is the vest value and is rounded to cents by E*Trade. Add a comment
      saying so.
   3. Neither source: blocking `etrade-vest-price-missing` with grant number, vest date and row. The text says
      to add the G&L Expanded file of a year in which shares from that vest were sold.
9. **Dates.**
   - `MM/DD/YYYY` and `DD-MON-YYYY` (English month, any case) are parsed to `YYYY-MM-DD`.
   - A date cell that is numeric (an Excel date serial) or in another form gives a blocking `invalid-value`.
     Never guess day/month order.
   - Times are absent, so the date is the Sofia date.
10. **Splits are not invented.** Benefit History may show pre-split quantities after a stock split. The
    reader emits quantities as in the file. If holdings do not add up, the engine's `holding-negative` stops
    the run. Whether to add split events is decided once the maintainer checks their real file. This is a PR question,
    not part of this step.
11. **Dividends are not in these files.** E*Trade gives dividends only in PDF statements and the yearly
    1042-S PDF, and PDFs are refused (product rule 10). The E*Trade instructions tell the user to enter each
    dividend through manual entry (kind "dividend": gross, US tax withheld, date).
    - The `file-is-pdf` text is made broker-neutral: "download the CSV or Excel export; see the instructions of
      your broker on step 1".
12. **Instrument.** `{ symbol, kind: 'share' }` with no ISIN and no country. The country question on step 3
    asks for it, as it already does for unknown instruments. Manual lots with the same label (for example ACME)
    join the same holding, because the instrument key is `SYMBOL:ACME`.
13. **Source reference.** `source.file` = `` `${fileName} · ${sheetName}` `` and `row` = the sheet row number
    (Excel's `r`). `rowCounts[fileName]` = the number of data rows read in all sheets.
14. **UI.**
    - E*Trade becomes available on step 1, with `files` and `howTo` texts (5.5) shown like Revolut's.
    - Upload accepts `.csv,.xlsx`.
    - New i18n `fileKinds` for the three kinds.
    - New issue texts for the new codes.

## 3. Files

Create:

1. `src/brokers/shared/xlsx.ts`: `readXlsx(bytes)`.
2. `src/brokers/shared/xlsx.test.ts`
3. `src/brokers/shared/xlsxBuilder.ts`: **test-only** helper `buildXlsx(sheets)`, using fflate `zipSync`.
   Import it only from tests.
4. `src/brokers/shared/dates.ts`: `parseUsDate`, `parseDayMonYear`; `dates.test.ts`.
5. `src/brokers/shared/headers.ts`: `findColumns(header, required)`; tests in `headers.test.ts`.
6. `src/brokers/etrade/index.ts`: the module (detect, read, cross-checks).
7. `src/brokers/etrade/benefitHistory.ts`: parses ESPP, Restricted Stock and OSPS into rows and issues.
8. `src/brokers/etrade/gainsLosses.ts`: parses G&L Expanded rows.
9. `src/brokers/etrade/vestPrice.ts`: decision 8.
10. `src/brokers/etrade/fixtures.ts`: made-up workbooks built with `buildXlsx` (5.6).
11. `src/brokers/etrade/etrade.test.ts`

Change: 12. `package.json`: dependency `fflate` `^0.8.4`. 13. `src/brokers/types.ts`: `DetectedFile.text: string | null`. 14. `src/pipeline/detectFiles.ts`: detect on bytes (decision 2). 15. `src/brokers/revolut/index.ts`: guard `text` (no behaviour change). 16. `src/brokers/registry.ts`: `[revolut, etrade]`. 17. `src/core/issues.ts`: new codes. 18. `src/tax/bg/calculate.ts`: `SELL` before the tax year needs no price (decision 7), and a test in the
engine's test file. 19. `src/features/brokerPick/BrokerPickStep.tsx`: E*Trade available; show the how-to of every chosen broker
that has one (today only Revolut's is shown). 20. `src/features/upload/UploadStep.tsx`: `accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"`. 21. `src/i18n/bg.ts`, `src/i18n/en.ts`. 22. `src/pipeline/pipeline.test.ts`: one end-to-end E*Trade run. 23. `src/app/App.test.tsx`: the E*Trade card is selectable and shows its how-to.

## 4. Patterns to copy

- Broker module, multiset de-duplication, file issues: `src/brokers/revolut/index.ts`.
- Row parsing with issues and row numbers: `src/brokers/revolut/accountStatement.ts`.
- Amount parsing: `src/brokers/shared/amounts.ts` (`parseAmount`, `parseQuantity`).
- Issue helpers: `src/brokers/shared/issues.ts` (`rowIssue`, `fileIssue`).
- Tests: `src/brokers/revolut/revolut.test.ts`; end-to-end: `src/pipeline/pipeline.test.ts`.

## 5. Contracts

### 5.1 xlsx

```ts
export interface XlsxSheet {
  name: string;
  rows: { row: number; cells: string[] }[]; // cells by column index (A=0), '' where empty; trimmed; empty rows left out
}
/** Returns null if the bytes are not a readable xlsx (not a zip, or no workbook.xml). Never throws. */
export function readXlsx(bytes: Uint8Array): XlsxSheet[] | null;
```

- Column letters become indexes; a gap gives `''`.
- XML entities are decoded: `&amp; &lt; &gt; &quot; &apos; &#NN; &#xNN;`.
- Rich text in shared strings is the concatenation of every `<t>`.
- Booleans become `'TRUE'`/`'FALSE'`.
- `detect` for E*Trade first checks the zip magic `PK\x03\x04`.

```ts
// headers.ts
export type ColumnSpec = readonly [name: string, occurrence?: number]; // occurrence 1-based, default 1
export function findColumns<K extends string>(
  header: readonly string[],
  required: Record<K, ColumnSpec>,
): { columns: Record<K, number> } | { missing: string[] };
```

```ts
// dates.ts — return 'YYYY-MM-DD' or null; check that the day exists
export function parseUsDate(text: string): string | null; // '03/17/2022'
export function parseDayMonYear(text: string): string | null; // '14-OCT-2019'
```

### 5.2 Module

```ts
export const etrade: BrokerModule = {
  id: 'etrade',
  fileKinds: ['benefit-history', 'gains-losses', 'gains-losses-collapsed'],
  detect,
  read,
};
```

### 5.3 Issue codes (core/issues.ts)

`'etrade-gl-collapsed' | 'etrade-gl-missing' | 'etrade-benefit-history-missing' |
'etrade-multiple-benefit-histories' | 'etrade-sales-mismatch' | 'etrade-vest-price-missing' |
'etrade-other-shares' | 'etrade-sheet-ignored'`.

- `etrade-other-shares` and `etrade-sheet-ignored` are warnings; the rest are blocking.
- Params:

| Code               | Params                       |
| ------------------ | ---------------------------- |
| sales-mismatch     | `{ symbol, history, gains }` |
| vest-price-missing | `{ grant, date }`            |
| other-shares       | `{ symbol, date, quantity }` |
| sheet-ignored      | `{ sheet }`                  |
| the others         | `{ file }`                   |

### 5.4 Engine change

In `src/tax/bg/calculate.ts` validation:

- The `SELL` case adds `missing.push('price')` only when the event's Sofia date is on or after 1 January of the
  tax year. Pass the date into `missingFields`.
- `walk` already skips pricing for sales before `firstDay`.
- Test: a pre-year SELL without price reduces the holding and gives no issue; a tax-year SELL without price is
  still `missing-field`.

### 5.5 i18n (bg; en mirrors the keys)

```ts
etrade: {
  name: 'E*Trade',
  files: 'Benefit History и Gains & Losses, разширен (Excel)',
  howTo: [
    'Влезте в E*Trade (Morgan Stanley at Work) → Stock Plan → My Account → Benefit History → Download → Download Expanded.',
    'После My Account → Gains & Losses → изберете данъчната година → Download → Download Expanded. Ако имате продажби в предишни години, изтеглете и техните файлове: от тях вземаме цената в деня на придобиване на акциите (vest).',
    'Дивидентите от E*Trade не са в тези файлове. Въведете ги на ръка (Ръчно въвеждане → дивидент) по месечните извлечения или формуляр 1042-S.',
    'Акции, получени извън плановете (например при сливане или замяна на акции), въведете на ръка с тяхната цена на придобиване.',
    'Не отваряйте и не редактирайте файловете преди качване.',
  ],
},
```

- `fileKinds`:
  - `'benefit-history': 'Benefit History'`
  - `'gains-losses': 'Gains & Losses (разширен)'`
  - `'gains-losses-collapsed': 'Gains & Losses (съкратен)'`
- Issue texts (bg), naming file and row like the existing ones:
  - `etrade-gl-collapsed`: „Файлът {file} е съкратеният Gains & Losses. Изтеглете Download Expanded.“
  - `etrade-gl-missing`: „В Benefit History има продажби през данъчната година, но липсва Gains & Losses
    (разширен) за годината. От него вземаме сумата от продажбите.“
  - `etrade-benefit-history-missing`: „Качен е Gains & Losses без Benefit History. Нужен е и Benefit History:
    от него са всички придобивания на акции.“
  - `etrade-multiple-benefit-histories`: „Качени са два файла Benefit History. Оставете само най-новия.“
  - `etrade-sales-mismatch`: „За {symbol} Benefit History показва {history} продадени акции през годината, а
    Gains & Losses {gains}. Проверете дали файловете са за една и съща сметка и година.“
  - `etrade-vest-price-missing`: „Липсва цената в деня на придобиване (vest) за грант {grant} от {date}. Качете
    и Gains & Losses (разширен) за годината, в която са продадени акции от този vest.“
  - `etrade-other-shares` (warning): „{quantity} акции {symbol} от {date} не са от план (ESPP или RSU) и не се
    четат от файла. Въведете ги на ръка с цената им на придобиване.“
  - `etrade-sheet-ignored` (warning): „Листът „{sheet}“ във файла не е разпознат и не е прочетен.“
- `file-is-pdf` becomes: „Файлът {file} е PDF. PDF файлове не могат да се четат. Изтеглете CSV или Excel
  файла, описан в стъпка 1 за вашия брокер.“

### 5.6 Test workbooks (made up; never values from a real file)

Build them in `fixtures.ts` with `buildXlsx`. Symbol `ACME`; all dates and amounts invented. Tax year 2026.

**Benefit History:**

- ESPP: purchase 31-JAN-2025, price 80.00, FMV `$100.00`, 10 purchased, 0 tax collection, 10 net. A SELL event
  of 4 on 03/02/2026.
- Restricted Stock: grant `G-100` (ACME):
  - Vest period 1: 06/01/2024, vested 20, released 20, Bulgaria Taxable Gain 1800.00, so fmv 90.0000.
  - Vest period 2: 12/01/2024, vested 20, released 20, no gain (US rows 0), and a matching RS row in a 2025
    G&L file with Vest Date FMV 95.5.
  - A `Shares sold` 5 on 09/15/2025 (before the tax year) and 6 on 05/04/2026.
- OSPS: one Acquisition row, 3 ACME on 01-MAR-2024 (gives the warning).

**G&L 2026:** two Sell rows: ESPP 4 sold 03/02/2026, proceeds 520.00; RS 6 sold 05/04/2026, proceeds 690.00
(vest date 06/01/2024, grant G-100).

**G&L 2025:** one RS row: 5 sold 09/15/2025, vest date 12/01/2024, Vest Date FMV 95.5, grant G-100.

Expected: holding on 31 Dec 2026 = 10 + 20 + 20 − 5 − 4 − 6 = 35. Two 2026 sales. No blocking issue (the
country question aside). One warning `etrade-other-shares`.

## 6. Edge cases & don'ts

- No real data (section 1). Do not open `StatementToTax-samples`.
- No floating point: cell text → `Dec`. No `Number()`, no `parseFloat`, no `xlsx` npm package.
- `readXlsx` never throws on bad input: it returns null, and `detect` then returns null.
- No silent skip. Every row type is either used, explicitly ignored (listed in decision 6) or an issue.
- Do not emit Benefit History sales in the tax year (that would double them with G&L).
- Do not use E*Trade's cost basis, `Adjusted Cost Basis` or `Gain/Loss` anywhere.
- A quantity or amount that does not parse gives `invalid-value` with the column name.
- The engine change is generic (no broker names in `tax/`).
- 375px: the longer how-to list wraps.

## 7. Steps

1. Add fflate; write `xlsx.ts` with `xlsxBuilder.ts` and tests (round trip: shared strings, inline strings,
   numbers with float noise, gaps, entities). Green.
2. `dates.ts` and `headers.ts` with tests. Green.
3. Detection on bytes (`types.ts`, `detectFiles.ts`, the Revolut guard); all existing tests green.
4. Engine: pre-year SELL without price, with tests. Green.
5. `gainsLosses.ts`, `benefitHistory.ts`, `vestPrice.ts`, `index.ts`, `fixtures.ts` and `etrade.test.ts`.
   Cover every decision, including each new issue code. Green.
6. Registry, issue codes, i18n, UI (card, how-to, accept), App and pipeline tests. Green.
7. Prettier, lint, `format:check`, typecheck, test, build. Browser: choose E*Trade on step 1 and see the
   how-to; upload the generated fixture files (write them to the scratchpad from a test helper, never into the
   repo); reach the results; check 375px.

## 8. Verification

- `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build` are clean.
- `etrade.test.ts`, on the 5.6 fixtures:
  - Events: 1 ESPP_PURCHASE (fmv 100.00).
  - 2 VEST: fmv 90.0000 from the gain; 95.5 from the 2025 G&L.
  - 1 pre-year SELL (5, no price).
  - 2 tax-year SELL with gross 520.00 and 690.00.
  - The 2026 Benefit History sales are not emitted.
  - One `etrade-other-shares` warning.
- Each blocking code has a test: collapsed file, G&L missing, Benefit History missing, two Benefit Histories,
  sales mismatch, vest price missing, unknown row type, bad date, Net Shares mismatch.
- `pipeline.test.ts`: the fixtures plus the country `US` give 2 sales in Appendix 5 and one ACME holding of 35
  in Appendix 8 Part I.
- The reviewer (Opus) then runs the reader locally on the maintainer's samples and reports only issue codes and counts,
  never values.
