# Step 8: make the full-history requirement clear, and show year-end holdings

## 1. Goal

The maintainer (14 Dec 2026) learned that Appendix 8 Part I lists every foreign share still held on 31
December, including shares bought in earlier years. They asked how older holdings get into the return.

Three things make this clear and catch gaps:

1. The Files page says why the full history is needed.
2. The check page shows the year-end holdings with their purchase years.
3. A warning appears when a Revolut account statement looks cut short.

## 2. Decisions

1. **Files page notice.** A short box above the how-to boxes, shown for every broker choice:
   - title `m.upload.historyTitle`: „Нужна е цялата история“
   - text `m.upload.historyText`: „В Приложение 8, Част I се декларират всички акции, които държите към 31.12,
     и тези, купени в предишни години. Затова качете извлеченията за целия период, от първата покупка. Акции от
     закрити сметки или от брокери без файл добавете с „Ръчно въвеждане → Покупка“.“
   - The Revolut how-to step 2 gains the words „(от отварянето на сметката)“ after „За целия период“.
   - The E*Trade how-to step 1 gains „Този файл съдържа цялата история.“
2. **Holdings on the check page.**
   - When the outcome is `ok`, show a section „Акции към 31.12.{year}“ under the "all good" line.
   - It is one row per instrument held at year end: symbol, name if known, total quantity, the purchase years as
     a range (for example „2019–2024“ or „2023“), and the country.
   - Take the data from the existing Part I result rows (`result.app8Part1` or the equivalent in
     `src/tax/bg/results.ts`; read it and use what is there). Group by instrument. If the result rows do not carry
     the acquisition date per row, stop and ask.
   - Under the table: „Липсва нещо? Добавете покупката от „Ръчно въвеждане“ на стъпка „Файлове“.“ plus a button
     `m.check.addMissing` („Към файловете“) that goes to step 2.
   - With no holdings at year end, show `m.check.noHoldings`: „Към 31.12.{year} не държите акции според
     файловете.“ This is shown in the same section, because an empty Part I is also worth checking.
3. **Cut-short statement warning (Revolut account statement).**
   - New issue code `revolut-statement-may-be-partial`, severity `warning`, params `{ date }`.
   - Raise it when the first dated row of the account statement is not a cash top-up (`CASH TOP-UP`) but is a
     trade, dividend or other movement.
   - Reasoning: a statement for the whole period starts with the first top-up, since you need cash before you
     can buy.
   - Text: „Извлечението от Revolut започва на {date} с операция, различна от захранване на сметката. Възможно
     е да не е за целия период. Ако сметката ви е по-стара, изтеглете го „За целия период“, иначе Приложение 8,
     Част I може да пропусне акции, купени по-рано.“
   - Not raised when a history start date is set for Revolut, because then the user cut the history on purpose.
4. **`holding-negative` text** gains, at the end: „Или добавете липсващата покупка от „Ръчно въвеждане“.“
5. English mirrors every new text.

## 3. Files

1. `src/i18n/bg.ts` and `en.ts`: the new keys and the changed texts.
2. `src/features/upload/UploadStep.tsx` and `upload.css`: the notice.
3. `src/core/issues.ts`: the code. Also `src/brokers/revolut/accountStatement.ts` and its test.
4. `src/features/check/CheckStep.tsx`, the new `src/features/check/YearEndHoldings.tsx`, and `check.css`.
5. Tests: `App.test.tsx` (notice on step 2; holdings section with the example data), plus a unit test for the
   grouping helper (put it in `src/features/check/yearEndHoldings.ts`).
6. If the open-questions or issue-explanation tables list every issue code (for example
   `src/tax/bg/openQuestions.ts` or an issue-text record that must be exhaustive), add the code there too.

## 4. Patterns to copy

- The notice: the how-to box markup in `UploadStep.tsx`.
- The table: `ChosenCountries.tsx` in `src/features/results/` if present on main, otherwise `ManualEntryTable.tsx`.
- The issue: an existing `etrade-*` warning in `src/brokers/etrade`.

## 5. Edge cases & don'ts

- Quantities are shown with the existing quantity formatter; no `number` maths.
- Instruments with a quantity of 0 at year end are not shown.
- Only made-up data in tests (`ACME`, `BETA`). Never open StatementToTax-samples.
- 375px: the table scrolls horizontally inside its box or wraps; the page itself must not overflow.

## 6. Steps

1. i18n texts and the Files-page notice, with a test. Green.
2. Revolut warning with tests: first row is a top-up, so no warning; first row is a buy, so a warning; a history
   start date is set, so no warning. Green.
3. Year-end holdings helper and section, with tests. Green.
4. Prettier, lint, format:check, typecheck, test and build. Browser check with the example at 1280 and 375 px.

## 7. Verification

- The Files page shows the notice for Revolut, E*Trade and manual.
- The example run shows „Акции към 31.12.…“ with the example's held shares and purchase-year ranges, and the
  „Към файловете“ button goes to step 2.
- A made-up Revolut statement that starts with a BUY gives the warning on the check page.
- `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build` are clean.

## 8. The same for E*Trade

The maintainer (14 Dec 2026): "the same for e-trade".

- The year-end holdings section (decision 2) already covers E*Trade, because it is built from the Part I result.
- E*Trade how-to: replace the E*Trade addition in decision 1 with two sentences. Step 1 gains „Benefit History
  съдържа цялата история на плановете ви (RSU и ESPP) от началото.“ Step 2 gains „Gains & Losses съдържа само
  продадените акции, затова Benefit History е задължителен.“
- **History start date** (step 4b): when a start date is set for any broker, the `history-start-applied` warning
  text gains „Акции, придобити преди тази дата и все още държани, добавете от „Ръчно въвеждане → Покупка“, иначе
  няма да са в Приложение 8, Част I.“ Read the current text and append it. If the warning has params, keep them.
- **E\*Trade gap warning:** new code `etrade-history-may-be-partial`, severity `warning`, params `{ date }`.
  - Raise it when Gains & Losses has a sale whose acquisition date is before the earliest Benefit History event,
    and no history start date is set for E*Trade.
  - Text: „Gains & Losses има продажба на акции, придобити на {date}, но Benefit History започва по-късно.
    Вероятно файлът Benefit History не е пълен. Изтеглете го отново („Download Expanded“), иначе Приложение 8,
    Част I може да е непълна.“
  - If the reader has no natural place to compare these (read `src/brokers/etrade`), stop and ask.
- Tests: one with the gap (made-up dates), and one with no gap.
