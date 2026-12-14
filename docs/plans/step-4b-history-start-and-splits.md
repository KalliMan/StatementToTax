# Step 4b: E*Trade history start date, and splits in manual entry

## 1. Goal

The maintainer (14 Dec 2026) approved two additions to the E*Trade pull request (PR 10):

1. **A start date for E\*Trade history.** Benefit History shows old rows as they were then, under today's
   ticker, even when a merger or share exchange happened since. The user can set a date: E*Trade rows before
   it are ignored, and the check page says so. The holding on that date is entered by hand (manual entry,
   "lot") with its agreed cost.
2. **A "split" entry in manual entry**, with a date and a ratio, so a split after the start date is applied.
   The tool never needs to know any company's history.

**Privacy (hard rule in CLAUDE.md):** all examples and test values are invented. Never use anything from
the maintainer's local samples folder, and do not open it.

## 2. Decisions

1. The start date is a **per-broker option**.
   - `BrokerModule` gains `supportsStartDate?: boolean`; only E*Trade sets it to `true`.
   - The wizard keeps `historyStart: Record<string, string>` (broker id → `YYYY-MM-DD`).
   - `prepare` passes `startDate` in the `ReadContext` of that broker's `read` call.
   - Modules that do not support it never receive it.
2. **E\*Trade with a start date.** Every row whose own date is before the start date is skipped before any
   other check, so it gives no event and no issue, not even `etrade-vest-price-missing` or `invalid-value`.
   The rows concerned:
   - ESPP `Purchase` rows (Purchase Date)
   - ESPP `SELL` events (Date)
   - RS `Vest Schedule` rows (Vest Date)
   - RS `Shares sold` events (Date)
   - OSPS rows (their date)
   - A row whose date cannot be parsed still gives `invalid-value`.
   - G&L rows are unchanged: only tax-year rows are events, and vest prices are looked up in every row.
   - If any rows were skipped, the reader adds **one warning** `history-start-applied`
     `{ broker: 'E*Trade', date, count }`. It is shown on the check page with the other warnings.
3. **Valid start date.** It must be a real date before 1 January of the tax year. Otherwise the upload step
   shows the field error `m.historyStart.errorTooLate` and the value is not stored. An empty field removes the
   start date.
4. **UI.** On the upload step, for each chosen broker with `supportsStartDate`, show a small optional section
   under that broker's files:
   - a title and a hint (5.5)
   - a `<input type="date">` and a "Премахни" button when a date is set
5. **Manual split entry.** New kind `'split'` with `label`, `date`, `from` and `to` (positive decimals, "from
   old shares, to new shares"). It does not have the country, kind, currency or ISIN fields.
   - Its event is `SPLIT` with instrument `{ symbol: label.toUpperCase() }` and `splitRatio: { from, to }`.
   - It applies to the holding with the same ticker and no ISIN, the key `SYMBOL:<LABEL>`. That is the key of
     E*Trade events and of manual lots entered without an ISIN.
   - The form says to use the same ticker as in the broker file, and to leave the ISIN empty on the lot.
6. **Engine, broker-neutral.**
   - `BrokerEvent` gains `splitRatio?: { from: string; to: string }`. A `SPLIT` needs either
     `quantityBefore` and `quantityAfter`, or a `splitRatio` with both parts positive. Otherwise
     `missing-field`.
   - With a ratio:
     - before = the holding's quantity on that day.
     - The holding must be > 0, else `split-mismatch` with expected `'> 0'`, actual `'0'`.
     - after = before × to ÷ from, as exact `Dec`.
     - Apply with the existing `applySplit(h, before, after)`.
   - **A split takes effect at the start of its day.** Both sorts (`calculate.ts` and `compareEvents` in
     `enrich.ts`) put `SPLIT` events before other events of the same Sofia date. Add a comment there.
7. Saved manual files keep `VERSION` unchanged. The new kind only adds a value, and older files still load.
   An older app version loading a newer file with a split would refuse it as an unknown kind, which is
   acceptable. Keep `KINDS` in `serialize.ts` in sync.

## 3. Files

Change (in this order):

1. `src/core/events.ts`: `splitRatio`.
2. `src/tax/bg/calculate.ts`: validation, sort and walk for the ratio (decision 6), plus tests in its test file.
3. `src/pipeline/enrich.ts`: `compareEvents` puts SPLIT first on a date; test.
4. `src/brokers/types.ts`: `ReadContext.startDate?: string`, `BrokerModule.supportsStartDate?: boolean`.
5. `src/pipeline/prepare.ts`: new 4th parameter `historyStart: Record<string, string> = {}`. Pass
   `startDate` only to modules with `supportsStartDate`.
6. `src/brokers/etrade/*`: the skipping and the warning; tests in `etrade.test.ts`.
7. `src/core/issues.ts`: `'history-start-applied'`.
8. `src/brokers/manual/types.ts`, `toEvents.ts`, `validate.ts`, `serialize.ts` and `manual.test.ts`: the
   split kind.
9. `src/features/manualEntry/*`: kind switch adds "Сплит"; the form shows only label, date, from and to; the
   table shows "from → to".
10. `src/contexts/wizard/*`: `historyStart` state, action `SET_HISTORY_START { brokerId; date: string | null }`,
    and reducer tests. `RESET` and `LOAD_EXAMPLE` clear it. Changing it clears stale results, as `ADD_FILES`
    does.
11. `src/features/upload/useUploadedFiles.ts`: pass `historyStart` to `prepare`, and add it to the effect's
    dependencies. `src/features/example/useExample.ts` passes `{}`.
12. `src/features/upload/HistoryStartField.tsx` (new) and `UploadStep.tsx`: decision 4.
13. `src/i18n/bg.ts`, `en.ts`.
14. `src/pipeline/pipeline.test.ts`: end to end (section 8).
15. `src/app/App.test.tsx`: the field appears for E*Trade, not for Revolut.

## 4. Patterns to copy

- Wizard action and reducer test: the `SET_COUNTRY` action in `src/contexts/wizard/`.
- Manual kinds: how `dividend` is handled in `src/brokers/manual/*` and `src/features/manualEntry/*`.
- Field errors: `useManualEntryForm.ts`.
- E*Trade fixtures: `src/brokers/etrade/fixtures.ts` (made up, `ACME`).

## 5. Contracts

### 5.1 Types

```ts
// core/events.ts
splitRatio?: { from: string; to: string }; // SPLIT: `from` old shares become `to` new shares

// brokers/types.ts
export interface ReadContext { taxYear: number; startDate?: string }
export interface BrokerModule { /* … */ supportsStartDate?: boolean }

// manual/types.ts
export interface ManualSplit {
  id: string;
  kind: 'split';
  label: string;
  date: string;
  from: string;
  to: string;
}
export type ManualEntry = ManualLot | ManualSale | ManualDividend | ManualSplit;
// ManualKind gains 'split'. Code that reads base fields (country, currency, …) must narrow on kind first.
```

### 5.2 Wizard

```ts
historyStart: Record<string, string>;
| { type: 'SET_HISTORY_START'; brokerId: string; date: string | null } // null removes
// context: setHistoryStart(brokerId, date)
```

### 5.3 Issue

`history-start-applied`, warning, source `{ broker: 'etrade', file: '', row: 0 }`, params
`{ broker, date, count }`. `date` is shown as DD.MM.YYYY with the existing date formatter, if the issue
renderer has one for params; otherwise as `YYYY-MM-DD`.

### 5.4 Manual split validation

- `label`: required.
- `date`: a valid date, not after 31 December of the tax year.
- `from` and `to`: positive decimals (`parseQuantity`), and not equal to each other.

### 5.5 i18n (bg; en mirrors the keys)

```ts
historyStart: {
  title: 'Начало на историята (по желание)',
  hint: 'Ако акциите ви са сменили името или компанията си (сливане, замяна на акции), старите редове във файла са с днешния тикер, но със старите бройки и цени. Изберете датата на промяната: по-старите редове няма да се четат, а акциите, които сте имали тогава, въведете на ръка като покупка с договорената цена.',
  label: 'Чети редовете от дата',
  remove: 'Премахни',
  errorTooLate: 'Датата трябва да е преди 1 януари {year} г.',
},
// issues:
'history-start-applied': 'Редовете на {broker} преди {date} не са прочетени ({count} реда), защото сте избрали начало на историята. Проверете дали сте въвели на ръка акциите, които сте имали тогава.',
// manualEntry:
kinds: { lot: 'Покупка', sale: 'Продажба', dividend: 'Дивидент', split: 'Сплит' },
fields: { /* … */ splitFrom: 'Стари акции', splitTo: 'Нови акции' },
splitHint: 'Пример: при сплит 1 към 10 въведете 1 и 10. Тикерът трябва да е същият като във файла от брокера, а покупките на тези акции, въведени на ръка, да са без ISIN.',
errors: { /* … */ splitSame: 'Броят на старите и новите акции не може да е еднакъв.' },
```

## 6. Edge cases & don'ts

- No real data. Invent everything (ticker `ACME`, dates and ratios of your choosing).
- Do not filter E*Trade rows after reading (skipped rows must not raise issues): skip them while reading.
- The start date never changes Revolut or manual events.
- `Dec` only; no `number` for quantities or ratios.
- A split on a day when the holding is 0 is `split-mismatch`, never ignored.
- A manual split with an ISIN is not possible (no field), so it never joins a holding keyed by ISIN. The form
  hint says so.
- 375px: the date field and hint wrap.

## 7. Steps

1. Engine: `splitRatio`, validation, walk, same-day order; tests. Green.
2. `ReadContext`, `prepare` and the E*Trade skipping with its warning; tests. Green.
3. Manual split kind (engine side: types, toEvents, validate, serialize); tests. Green.
4. Wizard `historyStart`, upload field, manual-entry form and table, i18n; App tests. Green.
5. Pipeline end-to-end test (section 8). Prettier, lint, format:check, typecheck, test and build. Browser check
   at 1280 and 375 with generated made-up fixtures written only to the scratchpad.

## 8. Verification

- **Engine.**
  - A holding of 30, a ratio split 1 → 10, then a SELL of 50 leaves 250. The average per share is divided
    by 10.
  - A ratio split with no holding gives `split-mismatch`.
  - On the same date, a split and a SELL are ordered split first.
- **E\*Trade** with start date `2025-01-01` on the existing fixtures:
  - The 2024 vests and the 2024 OSPS row are skipped. The 2025 ESPP purchase is kept.
  - The warning count equals the number of skipped rows.
  - No `etrade-vest-price-missing`, even after removing the G&L 2025 file.
- **Pipeline.**
  - Inputs: the E*Trade fixtures with start `2025-01-01`, plus a manual lot of ACME 40 on 2024-12-31 (no ISIN,
    country US), plus a manual split ACME 1 → 2 on 2025-06-30.
  - The holding on 31 Dec is correct: compute it in the test from the fixture rows, with no magic numbers
    unexplained.
  - The Appendix 5 rows use the split-adjusted average.
- **App.** The history field shows for E*Trade only. Setting a date after the tax year start shows the error.
- `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build` are clean.
