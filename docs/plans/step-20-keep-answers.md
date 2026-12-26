# Step 20: keep the answers after a reload

## Goal

A reload of the page no longer loses the answers of the check step: countries, euro values of crypto trades and
deposits, token renames, transfers, and which rows are the same security.

## Decisions

- **The answers are kept in `sessionStorage`** (the maintainer's choice, 26 Dec 2026, over a save file). It belongs to
  one tab, survives a reload, and the browser deletes it when the tab is closed.
- **Files, rows, manual entries and results are still never stored** (steps 3b and 5). After a reload the user adds
  the files again and the answers apply to them. Manual entries keep their own save file.
- **An answer never reaches another trade.** Crypto answers are identified by file name and row number, so a digest
  of each file they name is stored with them. When a file with the same name and other content is added, the answers
  that name its rows are forgotten and asked again. This also holds without a reload.
- **The user is told.** A note on steps 1 and 2 says that answers were kept, with a button that deletes them. In the
  check step every answer stays visible and can be changed, as before.
- The stored data carries a version and the tax year. Anything not exactly as expected is ignored as a whole.
- "Start over" and the example delete the stored answers. Answers given in the example are never stored.

## Files

- `src/contexts/wizard/savedAnswers.ts` (+ test): storage, validation, digests.
- `src/contexts/wizard/`: `fileDigests` and `restored` in the state, `CLEAR_ANSWERS`, load and save in the provider.
- `src/components/RestoredNotice.tsx`, `src/app/App.tsx`, `src/i18n/{bg,en}.ts`.
- `nasoki/sigurnost/index.html`, `README.md`, `CHANGELOG.md`, `e2e/site.spec.ts`.

## Patterns to copy

`ExampleBanner` for the note; the wizard context's four files.

## Contracts

`loadAnswers(taxYear): SavedAnswers | null`, `saveAnswers(saved, taxYear)`,
`dropAnswersOfChangedFiles(answers, changedFileNames)`.

## Edge cases & don'ts

- Storage switched off or full: the tool works as before, without keeping the answers.
- Never use `localStorage`: the answers must not outlive the tab.
- The safety page must say exactly what is stored, including file names and that reopening a closed tab can bring
  the answers back.

## Verification

Lint, format check, typecheck, `npm test`, `npm run e2e` (reload with the same files, with a changed file, and
deleting the answers).
