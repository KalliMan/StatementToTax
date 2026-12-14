# Step 7b: country answers stay visible and editable

## 1. Goal

The maintainer (14 Dec 2026), on the check page: "I want to be able to edit my choice and to see what was
selected." Today a share disappears from the country form as soon as it has an answer, because the pipeline
only lists instruments that still lack a country. Every share the user was asked about must stay in the form,
show the chosen country, and stay editable. The results page shows the chosen countries with a way back to
change them.

## 2. Decisions

1. **The list of country questions does not depend on the answers.** `compute` works out the questions from the
   events enriched with no answers (`enrich(events, instruments, { countries: {} })`), using
   `instrumentsNeedingCountry` with the issuer table as today. A question is a share that needs a country and
   whose files give none. Answers never remove a question.
2. **`ComputeOutcome` carries the questions in every non-blocked state.**
   - `needs-input`: `{ status: 'needs-input'; countryQuestions: MissingCountry[] }`. It is used while at least
     one question has no valid answer. Rename `missingCountries` to `countryQuestions` everywhere.
   - `ok`: it gains `countryQuestions: MissingCountry[]`, which may be empty.
   - The calculation itself still uses the enriched events with the answers, as today.
3. **Check page.**
   - `CountryForm` is shown when the outcome is `needs-input` or `ok` and the list is not empty, in the same
     place.
   - Each row shows its select with the current answer, the suggestion line (as today), and stays editable.
   - "Приеми предложенията" fills only empty suggested rows (unchanged). It is hidden when no row is both empty
     and suggested.
   - Under `ok`, the form shows above the "all good" line.
4. **Results page.**
   - When `countryQuestions` is not empty, show a small box above the view switch with the title
     `m.results.countriesChosen`.
   - It lists "SYMBOL · Country name" for each answered question, in the language's country names.
   - It has a button `m.results.changeCountries` that goes to step 3 (`goToStep(3)`).
5. Changing an answer recomputes as today: the wizard's `SET_COUNTRY` already clears stale results.

## 3. Files

1. `src/pipeline/types.ts`, `compute.ts`, `index.ts` exports, and `pipeline.test.ts`.
2. `src/features/check/CheckStep.tsx`, `CountryForm.tsx` and `check.css`.
3. `src/features/results/ResultsStep.tsx`, plus a new `ChosenCountries.tsx` in `src/features/results/`.
4. `src/i18n/bg.ts`, `en.ts`:
   - `results.countriesChosen: 'Държави, избрани от вас'`
   - `results.changeCountries: 'Промени'`
   - en: 'Countries you chose', 'Change'
5. Tests: `src/app/AppSuggestions.test.tsx` or `App.test.tsx`, and the wizard or check tests that use
   `missingCountries`.

## 4. Patterns to copy

`CountryForm.tsx` (rows), and the example banner in `src/features/example/ExampleBanner.tsx` (small box with a
button).

## 5. Edge cases & don'ts

- A country from a file is never a question and never shown as chosen.
- An answer for a share that is no longer in the files (for example after removing a file) is not shown.
- No real data in tests (made-up tickers such as `ACME`, `BETA`).
- 375px: rows and the results box wrap.

## 6. Steps

1. Pipeline: questions independent of answers; outcome shape; tests. Green.
2. Check page and results box; i18n; tests. Green.
3. Prettier, lint, format:check, typecheck, test and build. Browser check with the example plus a manual entry
   that needs a country, or a test fixture. Check at 1280 and 375 px.

## 7. Verification

- Pipeline test: two held made-up shares without a country.
  - With no answers: `needs-input` with 2 questions.
  - With one answer: still `needs-input` with 2 questions.
  - With both answers: `ok` with 2 questions.
- UI test:
  - After choosing a country, the row stays and shows that country.
  - After both are chosen, the form is still visible and the "all good" line shows.
  - Changing one answer works.
  - On the results page, the box lists both, and "Промени" goes to step 3.
- `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build` are clean.

## 8. Also: a search box in the country picker

The maintainer (14 Dec 2026): "we also want search box".

- New `src/components/CountryPicker.tsx` replaces the native `<select>` in `CountryForm` and the manual-entry
  form (and retires `CountryOptions.tsx` if nothing else uses it). Props:
  `{ id: string; value: string; onChange(code: string): void; ariaLabel?: string; invalid?: boolean }`.
- It is an ARIA combobox (`role="combobox"` input + `role="listbox"` popup, `aria-activedescendant`), no new
  dependency.
  - The input shows the chosen country's name; focusing or typing opens the list.
  - Filtering: a case- and accent-insensitive substring match on the Bulgarian name, the English name and the
    ISO code, so "герм", "germ" and "DE" all find Germany. Both names come from `src/lib/countries`.
  - With an empty query the list shows the "Най-често" group, then "Всички държави" (section 10 of step 7
    order). With a query it shows one flat list of matches (common ones first), or `m.countries.noMatch`
    ('Няма съвпадение' / 'No match').
  - Keys: ArrowUp and ArrowDown move, Enter picks, Escape closes and restores the previous value, Tab closes.
    Clicking an option picks it. Blur without picking restores the shown name. A clear button (×,
    `aria-label` = `m.countries.clear`: 'Изчисти' / 'Clear') sets ''.
  - The list is capped in height and scrolls; it must fit at 375px.
- Tests in `src/components/CountryPicker.test.tsx`:
  - Typing "germ" and pressing Enter picks DE.
  - "герм" finds Germany.
  - Escape restores the previous value.
  - The empty query shows the common group first.
- Update the existing tests that used `selectOptions` on the country selects.
