# Step 11: Trading 212 and Interactive Brokers (IBKR) readers

## 1. Goal

The maintainer (14 Dec 2026) chose to add Trading 212 and Interactive Brokers, the two brokers the start page
already lists as "coming soon". Each becomes a broker plug-in in `src/brokers/<broker>/` that turns the broker's
standard export into broker-neutral events, exactly like Revolut and E*Trade. Nothing in `src/tax/` changes
(CLAUDE.md product rule 4).

What the user gets from these files, through the existing engine:

- Appendix 5, Table 2: sales of shares and ETFs (weighted average across all loaded brokers).
- Appendix 8, Part I: holdings on 31 December, from the full history.
- Appendix 8, Part III: dividends with the foreign tax withheld.
- ISIN on every instrument, so the existing country suggestion (`suggestCountry`, ISIN prefix as the last
  resort) works without new code.

**Privacy (hard rule in CLAUDE.md).** No real Trading 212 or IBKR file has been seen while writing this plan.
All fixtures are invented (tickers `ACME`, `BETA`, `GAMMA`, made-up ISINs with a valid shape such as
`US0000000001`, round prices). The reader must be checked against real exports by the maintainer, locally,
before merge (section 9).

## 2. Sources for the formats

Neither broker documents its CSV byte for byte. The formats below come from the IBKR Reporting Guide
(ibkrguides.com, "Trades – Default Activity Statement", "Financial Instrument Information – Default Activity
Statement") and from open-source converters that read real Trading 212 exports (Export-To-Ghostfolio's
`trading212Converter.ts` and its sample). Where a detail is not documented, the reader **refuses** the row
instead of guessing (product rule 1), and the plan lists it under "To verify with a real file" (section 9).

## 3. Trading 212 (module id `trading212`)

### 3.1 The file

History → Export (download icon) → choose a period (Trading 212 limits one export to 12 months) → all
checkboxes on (orders, dividends, transactions, interest) → CSV. A user with a longer history uploads one file
per year. File kind: `history`.

Example of the current layout (invented values):

```
Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Exchange rate,Result,Currency (Result),Total,Currency (Total),Withholding tax,Currency (Withholding tax),Notes,ID,Currency conversion fee,Currency (Currency conversion fee)
Deposit,2025-03-03 09:00:00.000,,,,,,,,,,1000.00,"EUR",,,"Bank Transfer",dep-1,,
Market buy,2025-03-04 14:30:01.123,US0000000001,ACME,"Acme Corp",2.0000000000,100.00,USD,1.05,,"EUR",191.24,"EUR",,,,EOF0000000001,0.29,"EUR"
Dividend (Dividend),2026-02-10 10:00:00,US0000000001,ACME,"Acme Corp",2.0000000000,0.50,USD,Not available,,,0.81,"EUR",0.15,USD,,,,
```

Older exports name the account currency in the header instead of a currency column: `Result (EUR)`,
`Total (EUR)`, `Currency conversion fee (EUR)`, `Charge amount (EUR)`.

### 3.2 Detection

Text CSV whose header row contains all of `Action`, `Time`, `ISIN`, `Ticker`, `No. of shares`,
`Price / share`, `Currency (Price / share)`. Kind `history`.

### 3.3 Columns

Use `findColumns` (extra columns are allowed, any order).

- **Required:** `Action`, `Time`, `ISIN`, `Ticker`, `Name`, `No. of shares`, `Price / share`,
  `Currency (Price / share)`, `ID`, and the total as either `Total` + `Currency (Total)` or `Total (XXX)`.
  `Withholding tax` + `Currency (Withholding tax)` are required only when a dividend row exists; when missing
  and a dividend row exists → `header-mismatch` listing them.
- **Fee columns** (cost of a buy, reduction of a sale price; each is optional and each has either a
  `Currency (<name>)` column or a `<name> (XXX)` header):
  `Currency conversion fee`, `Transaction fee`, `Finra fee`, `French transaction tax`,
  `Stamp duty reserve tax`, `Stamp duty`.
- **Ignored on purpose** (informational, never used for tax): `Exchange rate`, `Result`, `Currency (Result)`,
  `Result (XXX)`, `Notes`, `Merchant name`, `Merchant category`, `Currency conversion from amount`,
  `Currency (Currency conversion from amount)`, `Currency conversion to amount`,
  `Currency (Currency conversion to amount)`, `Charge amount (XXX)`, `Deposit fee`, `Currency (Deposit fee)`.
- **Any other column** that has a non-empty value in any data row → blocking `t212-unknown-column`
  (`{ file, column }`): it might be a fee or a tax we would otherwise drop. An unknown column that is empty in
  every row is ignored.

### 3.4 Values

- **Time**: `YYYY-MM-DD HH:MM:SS` with optional `.fff`, in **UTC** (the samples show US market opens at 14:30).
  Convert to `YYYY-MM-DDTHH:MM:SS(.fff)Z` and pass it as the event time; the engine takes the Sofia date. Any
  other form → `invalid-value`.
- **Numbers**: plain decimals with a dot (`2.0000000000`, `0.29`). Use `parseQuantity` for shares and a strict
  `^-?\d+(\.\d+)?$` for prices and amounts. Never `Number()`.
- **GBX (pence)**: when a currency column says `GBX` (or `GBp`), divide the amount by 100 with `Dec` and use
  `GBP`. Applies to price, withholding tax and fees.
- **Instrument**: `{ symbol: Ticker, isin: ISIN (if it has the ISIN shape), name: Name }`. Also add it to
  `instruments` once. No `kind` (Trading 212 does not say whether it is an ETF).

### 3.5 Row types (`Action`)

| Action                                                                                                                                             | Event                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `Market buy`, `Limit buy`, `Stop buy`, `Stop limit buy`                                                                                            | `BUY`: quantity = shares; gross = shares × price (exact, not rounded) in the price currency; fees as 3.6 |
| `Market sell`, `Limit sell`, `Stop sell`, `Stop limit sell`                                                                                        | `SELL`, same fields                                                                                      |
| `Dividend (…)` where the bracket is `Dividend`, `Ordinary`, `Dividends paid by us corporations`, `Dividends paid by foreign corporations`, `Bonus` | `DIVIDEND` (3.7)                                                                                         |
| any other `Dividend (…)` (for example `Return of capital`, `Property income`, `Tax exempted`, `Demerger`)                                          | blocking `t212-dividend-not-supported` (`{ kind }`): not decided whether it is a dividend for Appendix 8 |
| `Deposit`, `Withdrawal`, `Currency conversion`, `Card debit`, `Card credit`                                                                        | `CASH` (no tax effect, no instrument)                                                                    |
| `Interest on cash`, `Lending interest`                                                                                                             | `INTEREST` (the engine stops when it is in the tax year, existing behaviour)                             |
| `Stock split open` / `Stock split close`                                                                                                           | `SPLIT` (3.8)                                                                                            |
| `Transfer in`, `Transfer out`, `Stock distribution`, `Spending cashback`, `Custody fee` and anything else                                          | blocking `unknown-row-type` (`{ type }`)                                                                 |

Order types are matched case-insensitively on the whole text, not with `includes('buy')`.

### 3.6 Fees on buys and sells

Sum the fee columns that have a value on the row. All non-zero fees must share one currency, else blocking
`t212-mixed-fee-currencies` (`{ currencies }`) on that row: the event model has one fee amount and broker FX
rates are never used. Fee in a different currency than the price is fine (the engine converts each at its own
BNB rate, as it already does).

### 3.7 Dividends

- gross = shares × `Price / share` in the price currency, rounded to 2 decimals half up.
- taxWithheld = `Withholding tax` in its own currency; empty means `0`. If the tax currency differs from the
  price currency (after GBX → GBP), blocking `t212-dividend-tax-currency` (`{ symbol }`): the engine needs both
  in one currency and broker rates are never used.
- **Consistency check** when `Currency (Total)` (or the `Total (XXX)` currency) equals the price currency:
  `Total` must equal gross − tax within 0.02. Otherwise blocking `t212-dividend-mismatch`
  (`{ symbol, gross, tax, total }`). This catches a wrong reading of `Price / share` on real files.
- Dividends outside the tax year are skipped (as Revolut does).

### 3.8 Splits

A `Stock split close` row (old quantity) and a `Stock split open` row (new quantity) for the same ISIN within
the same minute make one `SPLIT` with `quantityBefore` = close quantity and `quantityAfter` = open quantity.
The engine's `split-mismatch` check then verifies `quantityBefore` against the holding.

Real exports were seen with the split rows shifted one column to the right: `No. of shares` empty, the order
id (`EOF…`) in `Price / share` and the quantity in `Currency (Price / share)`. Accept exactly two layouts:

1. normal: quantity in `No. of shares`;
2. shifted: `No. of shares` empty, `Price / share` matches `^EOF\d+$`, quantity in `Currency (Price / share)`.

Anything else, or a close without an open (or the reverse) → blocking `t212-split-unpaired` (`{ symbol }`).

### 3.9 Several files and partial history

- **Overlap**: one row may be in two exports. Remove repeats with a row key
  `[Action, Time, ISIN, No. of shares, Price / share, Total, ID]` and the nth-occurrence rule already used in
  `addIncomeRows` (Revolut) and `addGainRows` (E*Trade): a row seen twice in one file counts twice.
- **Partial history warning** `t212-history-may-be-partial` (`{ date }`, warning): the earliest row (by time,
  over all files) is not a `Deposit`. Not raised when the user set a history start date. Text in 7.
- `supportsStartDate: true`: rows before the start date are skipped (as E*Trade does); `history-start-applied`
  is raised by the existing code path (copy how E*Trade reports it).
- Event ids: `trading212:<file>:<line>`.

## 4. Interactive Brokers (module id `ibkr`)

### 4.1 The file

Portal → Performance & Reports → Statements → **Activity** → period **Annual** (or a custom range) →
format **CSV** → Download. One file per year since the account was opened. File kind: `activity-statement`.
Flex Query CSVs are not supported in this step (the how-to says to use the Activity statement).

### 4.2 Shape

Every line is `Section,RowKind,…`. RowKind is `Header`, `Data`, `SubTotal`, `Total` or `Notes`. A section can
have **several Header rows** (for example Trades has one per asset category, with different columns): each
Data row uses the latest Header of its section. Only `Data` rows are read. Write a small
`parseActivityStatement(rows)` in `src/brokers/ibkr/sections.ts` that returns
`Map<section, { line, cells: Record<column, string> }[]>`.

### 4.3 Detection

First non-empty row is `Statement,Header,Field Name,Field Value`. Kind `activity-statement`.

### 4.4 Sections

| Section                                                                                                                                                                                                                                                                                                                                             | Use                                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Statement`                                                                                                                                                                                                                                                                                                                                         | `Period` field: `"January 1, 2026 - December 31, 2026"` (English month names). Required; unparseable → `invalid-value`                                                                                                     |
| `Account Information`                                                                                                                                                                                                                                                                                                                               | read nothing; if `Base Currency` is there, ignore                                                                                                                                                                          |
| `Financial Instrument Information`                                                                                                                                                                                                                                                                                                                  | per row with `Asset Category` = `Stocks`: symbol → ISIN (`Security ID`, only when it has the ISIN shape), name (`Description`), kind (`Type` `ETF` → `'etf'`, `COMMON`/`ADR`/`REIT`/`PREFERRED` → `'share'`, else no kind) |
| `Trades`                                                                                                                                                                                                                                                                                                                                            | 4.5                                                                                                                                                                                                                        |
| `Dividends`                                                                                                                                                                                                                                                                                                                                         | 4.6                                                                                                                                                                                                                        |
| `Withholding Tax`                                                                                                                                                                                                                                                                                                                                   | 4.6                                                                                                                                                                                                                        |
| `Corporate Actions`                                                                                                                                                                                                                                                                                                                                 | 4.7                                                                                                                                                                                                                        |
| `Open Positions`                                                                                                                                                                                                                                                                                                                                    | 4.8                                                                                                                                                                                                                        |
| `Interest`                                                                                                                                                                                                                                                                                                                                          | positive Amount → `INTEREST`; negative (debit interest) → `FEE`                                                                                                                                                            |
| `Deposits & Withdrawals`, `Fees`                                                                                                                                                                                                                                                                                                                    | `CASH` / `FEE` events (no tax effect), no instrument                                                                                                                                                                       |
| Informational, ignored: `Net Asset Value`, `Change in NAV`, `Mark-to-Market Performance Summary`, `Realized & Unrealized Performance Summary`, `Cash Report`, `Forex Balances`, `Change in Dividend Accruals`, `Interest Accruals`, `Codes`, `Notes/Legal Notes`, `Base Currency Exchange Rate`, `Location of Customer Assets, Positions and Money` | none                                                                                                                                                                                                                       |
| `Transfers`, `Payment In Lieu Of Dividends`, any other section with Data rows                                                                                                                                                                                                                                                                       | blocking `ibkr-section-not-supported` (`{ section }`), once per section and file                                                                                                                                           |

Rows whose first data column (`Currency` or `Asset Category`) starts with `Total` are skipped (they are sums).

### 4.5 Trades

Columns (by name): `DataDiscriminator`, `Asset Category`, `Currency`, `Symbol`, `Date/Time`, `Quantity`,
`T. Price`, `Proceeds`, `Comm/Fee`, `Code`. Missing → `header-mismatch`.

- `DataDiscriminator`: use `Order` rows. If the section has no `Order` rows but has `Trade` rows, use those.
  `ClosedLot` rows are skipped (IBKR's own lot matching, never used).
- `Asset Category`: `Stocks` → event; `Forex` → `CASH` (currency exchange, no tax effect);
  anything else (`Equity and Index Options`, `Futures`, `Bonds`, `CFDs`, `Crypto`, …) → blocking
  `ibkr-asset-not-supported` (`{ category }`) on the row.
- `Quantity` > 0 → `BUY`, < 0 → `SELL` with its absolute value. 0 → `invalid-value`.
- gross = |`Proceeds`| in `Currency`. fees = |`Comm/Fee`| in `Currency` when non-zero.
- `Date/Time`: `YYYY-MM-DD, HH:MM:SS` (also accept `YYYY-MM-DD HH:MM:SS`). IBKR statements show US Eastern
  time: convert from `America/New_York` to an ISO instant with offset (use `Intl.DateTimeFormat` to find the
  offset for that wall time; put the helper in `src/core/dates.ts` as `zonedTimeToIso(date, time, zone)` with
  tests across both DST changes). See 9.
- `Code` is a `;`-separated list. Accepted codes: `O`, `C`, `P`, `R` (dividend reinvestment), `FP`, `FPA`
  (fractional), `IA`, `MEx`. Any other code (for example `A` assignment, `Ex` exercise, `L` liquidation,
  `Ca` cancelled, `Co` correction) → blocking `ibkr-trade-code` (`{ code }`).
- Numbers: IBKR uses a dot decimal and may use comma thousands (`1,234.5`). Accept `^-?\d{1,3}(,\d{3})*(\.\d+)?$`
  and `^-?\d+(\.\d+)?$`; commas are always thousands here.
- Instrument: `{ symbol }` plus ISIN, name and kind from Financial Instrument Information.

### 4.6 Dividends and withholding tax

- Dividends columns: `Currency`, `Date`, `Description`, `Amount`. Withholding Tax: the same plus `Code`.
- The description starts with `SYMBOL(ISIN)`: parse `^(.+?)\s*\(([A-Z]{2}[A-Z0-9]{9}\d)\)\s*(.*)$`. No match →
  `invalid-value` on `Description`.
- A dividend row is accepted only if the rest contains `Cash Dividend` and contains neither `Lieu` nor
  `Return of Capital` (case-insensitive). Else blocking `ibkr-dividend-not-supported` (`{ description }`).
- **Grouping**: sum dividend amounts per `(ISIN, Currency, Date)`; sum withholding amounts per the same key.
  This nets IBKR's reversal-and-repost pairs. One `DIVIDEND` event per dividend group in the tax year:
  gross = dividend sum, taxWithheld = −(withholding sum) (it must be ≥ 0, else `invalid-value`), source row =
  first dividend row of the group.
- A dividend group that sums to 0 gives no event. One that sums below 0 → blocking `ibkr-dividend-negative`.
- A withholding group with no dividend group and a non-zero sum → blocking `ibkr-tax-unmatched`
  (`{ symbol, date, amount }`). (A correction dated on another day than its dividend lands here: the user gets a
  clear stop rather than a silently wrong credit.)
- Dividends outside the tax year are skipped; so are their tax rows.

### 4.7 Corporate actions

Columns: `Asset Category`, `Currency`, `Report Date`, `Date/Time`, `Description`, `Quantity`.
Accept only stock splits: description matching `^(.+?)\s*\(([A-Z0-9]{12})\)\s+Split\s+(\d+)\s+for\s+(\d+)\b`
(case-insensitive) → `SPLIT` with `splitRatio: { from: <second number>, to: <first number> }` (4 for 1 → 1 old
share becomes 4). Every other corporate action (mergers, spin-offs, symbol changes, rights) → blocking
`ibkr-corporate-action` (`{ description }`): product rule "unknown corporate actions stop the run".

### 4.8 Open positions cross-check

The statement whose period ends last lists the positions at its end date (`Open Positions`, `Summary` rows,
`Asset Category` `Stocks`, columns `Symbol`, `Quantity`). Compare with the quantity per symbol that the IBKR
events of all files give up to that date (buys − sells, splits applied by ratio). Any difference, in either
direction → blocking `ibkr-positions-mismatch` (`{ symbol, expected, statement }`): almost always a missing
earlier statement, which would make Appendix 8 Part I wrong. Skipped for symbols before a start date when one
is set (then the user enters them by hand).

### 4.9 Several files

- Each file has one period. Sort files by period start. Two periods that overlap → blocking
  `ibkr-overlapping-statements` (`{ first, second }`). A gap of one day or more between consecutive periods →
  blocking `ibkr-statement-gap` (`{ from, to }`): trades in the gap would be missing.
- The last period ends before 31 December of the tax year → warning `ibkr-statement-ends-early` (`{ date }`).
- `supportsStartDate: true`, same behaviour as Trading 212.
- Event ids: `ibkr:<file>:<line>`.

## 5. Contracts

- `BrokerModule` objects `trading212` and `ibkr`, registered in `src/brokers/registry.ts` after `etrade`.
- New `IssueCode`s (in `src/core/issues.ts`), each with Bulgarian and English text:
  `t212-unknown-column`, `t212-dividend-not-supported`, `t212-mixed-fee-currencies`,
  `t212-dividend-tax-currency`, `t212-dividend-mismatch`, `t212-split-unpaired`,
  `t212-history-may-be-partial` (warning), `ibkr-section-not-supported`, `ibkr-asset-not-supported`,
  `ibkr-trade-code`, `ibkr-dividend-not-supported`, `ibkr-dividend-negative`, `ibkr-tax-unmatched`,
  `ibkr-corporate-action`, `ibkr-positions-mismatch`, `ibkr-overlapping-statements`, `ibkr-statement-gap`,
  `ibkr-statement-ends-early` (warning).
- Decimals stay strings or `Dec`. No `number` for money, quantities or rates.

## 6. Files

1. `src/brokers/trading212/{index.ts,history.ts,trading212.test.ts,fixtures/*.csv}`.
2. `src/brokers/ibkr/{index.ts,sections.ts,trades.ts,dividends.ts,ibkr.test.ts,fixtures/*.csv}`.
3. `src/core/dates.ts` (+ test): `zonedTimeToIso`.
4. `src/brokers/registry.ts`, `src/core/issues.ts`.
5. `src/i18n/bg.ts`, `src/i18n/en.ts`: `brokers.trading212`, `brokers.ibkr` (name, files, howTo), issue texts,
   `brokerPick.comingBrokers` removed or emptied (both brokers now exist).
6. `src/features/brokerPick/BrokerPickStep.tsx` (cards), `src/features/upload/UploadStep.tsx`
   (`fileBrokerIds`), and any `Record<brokerId, …>` that must stay exhaustive (wizard reducer, tests).
7. Guide pages: `nasoki/trading-212-aktsii-dividenti/index.html`, `nasoki/interactive-brokers-ibkr/index.html`
   (copy the Revolut page's structure, JSON-LD and footer), links from `nasoki/index.html`, `public/sitemap.xml`,
   and the start page if it lists brokers (`index.html`, `scripts/prerender.ts`).
8. `README.md` (Brokers row), `CLAUDE.md` (delivery steps: add step 11).

## 7. Texts (Bulgarian is the source; English mirrors it)

- `brokers.trading212`: name `Trading 212`, files `История на сметката (CSV)`. howTo:
  1. „В приложението или на сайта на Trading 212 отворете История (History) → бутона за изтегляне (Export).“
  2. „Изберете всички видове операции (поръчки, дивиденти, транзакции, лихви) и период до 12 месеца. Trading 212
     не позволява по-дълъг период, затова изтеглете по един файл за всяка година от отварянето на сметката.“
  3. „Качете всички файлове наведнъж. Повтарящите се редове се броят веднъж.“
  4. „Не отваряйте и не редактирайте файловете преди качване.“
- `brokers.ibkr`: name `Interactive Brokers`, files `Activity Statement (CSV), по един за година`. howTo:
  1. „Влезте в портала на IBKR → Performance & Reports → Statements → Activity.“
  2. „Изберете период Annual (годишен) и формат CSV. Изтеглете по един файл за всяка година от отварянето на
     сметката, включително данъчната.“
  3. „Flex Query и PDF файлове не се четат. Нужен е Activity Statement във формат CSV.“
  4. „Не отваряйте и не редактирайте файловете преди качване.“
- `t212-history-may-be-partial`: „Файловете от Trading 212 започват на {date} с операция, различна от
  захранване на сметката. Вероятно липсва по-ранна история. Изтеглете и файловете за предишните години, иначе
  Приложение 8, Част I може да пропусне акции, купени по-рано.“
- `ibkr-positions-mismatch`: „Според извлечението {statement} държите различен брой {symbol}, отколкото
  излиза от сделките във файловете ({expected}). Вероятно липсва извлечение за по-ранна година. Качете
  извлеченията за всички години от отварянето на сметката.“
- The other codes: one or two plain sentences each, naming the file and row (the issue list already shows
  them), saying why the calculation stopped and what to do (usually: "enter this case by hand" or "download
  the missing file"). Keep the tone of the existing Revolut and E*Trade texts.

## 8. Edge cases & don'ts

- Never use the broker's FX rate, `Total` in account currency (except the 3.7 check), `Result`, `Basis`,
  `Realized P/L`, `Cost Price` or `ClosedLot` rows for any number.
- Fractional shares are normal at Trading 212 (10 decimals): keep every digit.
- The same ISIN under two tickers (for example an ETF on two exchanges) is one holding: the engine keys on ISIN.
- Only invented data in fixtures, tests, comments and commit messages.
- Do not change `src/tax/`.

## 9. To verify with a real file (maintainer, locally, before merge)

1. Trading 212: `Time` is UTC; dividend `Price / share` is the **gross** amount per share (the 3.7 check must
   pass on EUR-currency ETFs); the shifted split layout; GBX rows; which `Dividend (…)` brackets appear.
2. IBKR: `Date/Time` is US Eastern; `Comm/Fee` is in the trade currency; withholding corrections carry the
   dividend's date; the exact Financial Instrument Information columns; the section names in a real annual
   statement (any unknown one stops the run and names itself).

## 10. Steps

1. `zonedTimeToIso` with tests. Green.
2. Trading 212 reader, fixtures and tests (every row type, GBX, fees, splits both layouts, overlap of two
   files, partial-history warning, unknown column, dividend check). Green.
3. IBKR section parser, reader, fixtures and tests (two consecutive annual files, overlap, gap, positions
   mismatch, WHT reversal netting, unmatched tax, options row, corporate action, ET to Sofia date across
   midnight). Green.
4. Registry, i18n, broker cards, how-to boxes; App test that both cards are selectable and the how-to shows.
5. A pipeline test: Revolut + Trading 212 + IBKR files of the same ISIN give one weighted-average holding.
6. Guide pages, sitemap, README, CLAUDE.md.
7. `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run build`.

## 11. Verification

- Upload the invented fixtures in the browser at 1280 and 375 px: the Files page shows the how-to for each
  broker, the files are recognised, and the results show sales, holdings and dividends.
- All checks in step 10.7 are clean.

## 12. Demo label until checked on real files

The maintainer (14 Dec 2026): "we need to test this before merge. at least write "demo"".

- `config.demoBrokers` (`['trading212', 'ibkr']`) lists the brokers whose reader has only seen invented files.
- Their start-page cards carry a „Демо“ badge, and the Files page shows a notice per chosen demo broker
  (`m.upload.demoTitle`, `m.upload.demoText`) asking the user to compare the result with the broker's statement.
- Remove an id from the list once its reader has been checked against real exports (section 9).
- Public sample files used for a structural check (not committed): the demo Activity Statements of the
  open-source `chrisudf/ibkr-tax-report`, the Trades extracts in `oittaa/ibkr-report-parser`'s tests, and the
  Trading 212 sample of `dickwolff/Export-To-Ghostfolio`. Found and fixed: a Withholding Tax section without a
  `Code` column stopped the run; the column is unused, so it is no longer required.
