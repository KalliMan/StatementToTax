# Step 7d: change any share's country directly in the year-end holdings table

## 1. Goal

The maintainer (14 Dec 2026), after step 7b went live: "still does not work as expected". They expect to change a
country right where they see it, in the "Акции към 31.12" table on the check page, for every row. Today only the
shares the files give no country for are editable, and only in a separate form above the table.

## 2. Decisions

1. **The Държава cell of every row in `YearEndHoldings` is a `CountryPicker`**, including rows whose country came
   from the files. Its value is the effective country, which is the user's override if there is one, otherwise
   the country used in the result. Changing it calls `setCountry(symbol, code)`.
   - The source line under the picker shows one of:
     - `m.check.countryFromFiles` „от файловете“;
     - `m.check.countryChosen` „избрана от вас“;
     - the suggestion source, when the user accepted a suggestion. If tracking this is not trivial, show
       „избрана от вас“ instead.
2. **A user answer now overrides a file country.** This is an explicit, visible user choice, so product rule 1
   still holds.
   - `enrich` applies a valid answer even when a file gives a country.
   - The "never overrides" comment changes accordingly.
   - The `country-conflict` check stays about files disagreeing with each other. A user answer is not part of
     that check.
3. **Clearing the picker** (× or an empty value) on a row whose country came from the files removes the override
   (`setCountry(symbol, '')`) and goes back to the file's country. On an asked row it makes the row unanswered
   again. The calculation then returns `needs-input`, and the form shows as today.
4. **The separate `CountryForm`** stays for the `needs-input` state, while some asked shares have no country yet,
   because there is no holdings table without a result. Under `ok` it shows only questions whose symbol is
   _not_ in the holdings table, for example dividend-only payers. If none are left, it is hidden. This removes
   the duplicate.
5. **Results page:** `ChosenCountries` lists overrides of file countries too.
6. Check how `answers.countries` and `SET_COUNTRY` in the wizard reducer handle `''`. Make sure an empty value
   deletes the key.

## 3. Files

- `src/pipeline/enrich.ts`, `pipeline.test.ts`
- `src/features/check/YearEndHoldings.tsx`, `CheckStep.tsx`, `CountryForm.tsx` (filter), `check.css`
- `src/contexts/wizard/WizardReducer.ts` (if needed for `''`)
- `src/features/results/ChosenCountries.tsx`
- `src/i18n/bg.ts`, `en.ts`: shorten `countryChosen` to „избрана от вас“ / "chosen by you", since the "change it
  above" hint no longer applies.
- Tests: `App.test.tsx` or `AppSuggestions.test.tsx`.

## 4. Edge cases & don'ts

- The picker in a table cell must fit at 375px. The table already scrolls inside its box, so give the cell a
  minimum width of about 200px.
- The same symbol held through two brokers is one row with one picker.
- Made-up data only; never open StatementToTax-samples.

## 5. Verification

Tests:

- Changing a file-provided country in the table changes the result's country and the source line.
- Clearing it restores the file country.
- An asked row changed in the table updates.
- Under `ok`, no `CountryForm` duplicates a row of the table.

Then `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build`.

Browser check on `npm run build && npx vite preview --port 5186`, with the example data, at 1280 and 375px:
change a country in the table and see it stick. Save two screenshots of the table (1280 and 375, example data
only) to `C:\Users\kalli\AppData\Local\Temp\claude\s\025251257416\scratchpad\edit-1280.png` and `edit-375.png`.
