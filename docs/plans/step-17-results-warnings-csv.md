# Step 17: results, warnings and CSV export

## Goal

Five improvements from the app review of 21 December 2026: the ticker on Appendix 8 Part I rows, a warning before
the page is left, grouped warnings, a CSV that Bulgarian Excel reads correctly, and a way to fill the SEC country
table.

## Decisions

- **Ticker:** shown under the row number in the form view. It is not a column of the official form and cannot be
  copied.
- **Leaving the page:** the browser's own confirmation, once the user has loaded their own files or typed an entry.
  Not for the made-up example. Its text cannot be changed by a site.
- **Warnings:** more than 3 warnings with the same code show the first one, the number of others, and a closed
  list with every one of them (file and row). Nothing is dropped. Blocking issues are never grouped.
- **CSV:** `,` as the decimal separator in both languages. The file already uses `;`, which is what a spreadsheet
  with a decimal comma expects, and a Bulgarian spreadsheet reads `10.12` as a date or as text.
- **SEC table:** sec.gov requires a contact email in the User-Agent, so the table is built by a workflow started by
  hand, with the address in the repository secret `SEC_USER_AGENT`. It pushes a branch to review, never `main`.

## Files

- `src/features/results/declaration/` (ticker)
- `src/app/useWarnBeforeLeave.ts`, `src/app/App.tsx`
- `src/components/IssueList.tsx`, `src/i18n/`
- `src/features/results/exportCsv.ts`
- `.github/workflows/issuer-countries.yml`

## Verification

`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. The CSV is opened once in real Bulgarian Excel by
the maintainer.
