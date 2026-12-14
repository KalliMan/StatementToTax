# Step 6c: form illustrations in the checklist, and a worked example with made-up data

## 1. Goal

The maintainer (14 Dec 2026): "Can we explain it better? E.g. with more images from the declaration? And probably we can
show an example (with fake data of course)". Two additions to the step 6 pull request:

1. The "Преди да започнете" items that point at a place in the form get a small **picture of that part of the
   form** (drawn in HTML like the declaration view), with the user's boxes marked.
2. A **"Разгледайте пример"** button that runs the whole tool on a bundled, made-up portfolio and shows the
   results, clearly labelled as an example.

**Privacy rule (from the maintainer): no real user data anywhere in the repo, the site or PRs.** The example uses only the
made-up files described here. Do not copy anything from the maintainer's local samples folder.

## 2. Decisions

1. Illustrations are HTML snippets in the style of `declaration.css` (navy borders, grey headings), not images.
   They copy the official 2025 wording (shortened with "…" where marked below) and carry the caption
   `m.illustrations.caption` ("Така изглежда в хартиения формуляр за 2025 г.").
2. Three illustrations, each attached to one checklist item and shown under it, collapsed behind a small toggle
   button `m.illustrations.show` / `m.illustrations.hide` (closed by default):
   - `mainPart3` → item `rowsPart3`: образец 2001, Част III rows 1–13 with an "Х" box column; the user's rows (5
     and/or 8) show "Х" and are highlighted; the other rows are dimmed and empty.
   - `mainRow18` → item `proof`: образец 2001, Част III row 18 with the "Брой" box highlighted and empty (the user
     counts their own documents).
   - `app5Part2` → item `app5Part2`: Приложение № 5, Част II rows 1–4; row 1 highlighted and showing the user's
     row 7 of Table 2 (the same computed value as the declaration view); rows 2–4 empty.
3. Example mode:
   - Button "Разгледайте пример" on step 1 (broker pick), secondary style, under the broker cards.
   - It resets the wizard, selects Revolut, adds the two example files, marks the wizard as example
     (`example: true`), and goes to step 3, where the calculation runs as for real files.
   - While `example` is true, steps 2–4 show a banner `m.example.banner` with a button `m.example.leave` that
     resets the wizard (back to step 1, `example: false`).
   - `RESET` clears `example`. Removing all files or adding a real file does not need special handling beyond:
     `ADD_FILES` sets `example: false` (the user is now using their own files) — but only when the action is not
     part of loading the example (see 5.2).
4. The example files are ordinary Revolut CSVs bundled with `?raw` (like the test fixtures), so the example also
   exercises the real reader. Every held instrument appears in the P&L (sells or dividends), so the tool never asks
   for a country in the example.

## 3. Files

Create:

1. `src/features/example/exampleFiles.ts` — builds the two `UploadedFile`s from the bundled CSVs.
2. `src/features/example/data/example-account-statement.csv`
3. `src/features/example/data/example-pnl.csv`
4. `src/features/example/ExampleBanner.tsx`
5. `src/features/example/useExample.ts` — `start()` and `leave()`.
6. `src/features/example/example.css`
7. `src/features/example/example.test.ts` — the example runs to an `ok` result with the expected shape.
8. `src/features/results/illustrations/FormIllustration.tsx` — renders one of the three illustrations.
9. `src/features/results/illustrations/illustrations.css`
10. `src/features/results/illustrations/FormIllustration.test.tsx`

Change: 11. `src/contexts/wizard/WizardActionTypes.ts`, `WizardReducer.ts`, `WizardContextProvider.tsx`,
`useWizardContext.ts`, `WizardReducer.test.ts` — `example` flag and `LOAD_EXAMPLE` action. 12. `src/features/brokerPick/BrokerPickStep.tsx` — the example button. 13. `src/app/App.tsx` (or wherever steps 2–4 are rendered) — `ExampleBanner` above steps 2–4 when `example`. 14. `src/features/results/beforeStartItems.ts` — items get an optional `illustration` and, for `app5Part2`, the
row-7 value as a param; tests updated. 15. `src/features/results/BeforeYouStart.tsx` — toggle and illustration under an item. 16. `src/features/results/declaration/declarationLayout.ts` — export the Table 2 totals helper used for row 7
(if it is not exported already) so the illustration and the table use one computation. 17. `src/i18n/bg.ts`, `src/i18n/en.ts` — `illustrations` and `example` blocks.

## 4. Patterns to copy

- Wizard context changes: the existing 4-file pattern in `src/contexts/wizard/` and its reducer tests.
- Bundled CSVs with `?raw`: `src/features/results/fixtureResult.ts`.
- Running the example in a test: `fixtureResult.ts` (`prepare` + `compute`).
- Table look: `src/features/results/declaration/declaration.css` and `DeclarationTable.tsx`.

## 5. Contracts

### 5.1 Example data (made up; real public tickers and ISINs, invented trades)

`example-account-statement.csv` (same header as `src/brokers/revolut/fixtures/account-statement.csv`):

| Date (UTC)               | Ticker | Type          | Quantity | Price per share | Total Amount | Currency | FX Rate |
| ------------------------ | ------ | ------------- | -------- | --------------- | ------------ | -------- | ------- |
| 2025-03-10T15:00:00.000Z |        | CASH TOP-UP   |          |                 | USD 7000     | USD      | 1.08    |
| 2025-03-10T15:30:00.000Z | AAPL   | BUY - MARKET  | 10       | USD 170.00      | USD 1700.00  | USD      | 1.08    |
| 2025-05-05T15:30:00.000Z | MSFT   | BUY - MARKET  | 4        | USD 400.00      | USD 1600.00  | USD      | 1.12    |
| 2025-06-02T15:30:00.000Z | KO     | BUY - MARKET  | 20       | USD 60.00       | USD 1200.00  | USD      | 1.14    |
| 2025-08-04T15:30:00.000Z | UL     | BUY - MARKET  | 25       | USD 60.00       | USD 1500.00  | USD      | 1.16    |
| 2026-02-16T15:30:00.000Z | AAPL   | SELL - MARKET | 4        | USD 230.00      | USD 920.00   | USD      | 1.18    |
| 2026-03-10T15:30:00.000Z | KO     | SELL - MARKET | 5        | USD 55.00       | USD 275.00   | USD      | 1.17    |
| 2026-06-11T14:00:00.000Z | MSFT   | DIVIDEND      |          |                 | USD 3.28     | USD      | 1.16    |
| 2026-09-03T14:00:00.000Z | UL     | DIVIDEND      |          |                 | USD 12.40    | USD      | 1.17    |

`example-pnl.csv` (same layout as `pnl-usd.csv`, USD):

- Income from Sells: `2025-03-10,2026-02-16,AAPL,Apple Inc,US0378331005,US,4,680.00,920.00,240.00,USD` and
  `2025-06-02,2026-03-10,KO,Coca-Cola Co,US1912161007,US,5,300.00,275.00,-25.00,USD`.
- Other income & fees: `2026-06-11,MSFT,Microsoft Corp dividend,US5949181045,US,3.64,0.36 USD,3.28 USD,USD` and
  `2026-09-03,UL,Unilever plc dividend,US9047677045,GB,12.40,0.00 USD,12.40 USD,USD`.

(The P&L cost column is Revolut's and is never used.) Expected: Appendix 5 with one gain and one loss; Part I with
AAPL 6, MSFT 4, KO 15, UL 25; Part III with MSFT (foreign tax covers the 5%) and UL (GB, no tax withheld, so
5% is due). If the reader or the engine blocks on this data, stop and report; do not change the engine.

### 5.2 Wizard

```ts
// WizardState gains:
example: boolean; // the results come from the bundled made-up example

// WizardAction gains:
| { type: 'LOAD_EXAMPLE'; files: UploadedFile[] }
// Reducer: start from the initial state, then selected brokers = ['revolut'], files = action.files,
// example = true, step = 3. ADD_FILES sets example = false. RESET returns the initial state (example false).
```

Context exposes `loadExample(files: UploadedFile[])`. Preparation of the files must follow the same path as
`useUploadedFiles` (if `SET_PREPARED` is dispatched from there after `ADD_FILES`, do the same after
`LOAD_EXAMPLE`, e.g. inside `useExample.start`).

`useExample()` returns `{ start(): void; leave(): void }`; `start` builds the files with `exampleFiles()` and calls
`loadExample`; `leave` calls `reset`.

### 5.3 Checklist items

```ts
export interface BeforeStartItem {
  id: BeforeStartKey;
  params: Record<string, string>;
  illustration?: 'mainPart3' | 'mainRow18' | 'app5Part2';
}
```

`rowsPart3` → `mainPart3`; `proof` → `mainRow18`; `app5Part2` → `app5Part2` with `params.row7` = the row-7
value (2-dp decimal string). `FormIllustration` props: `{ kind; rows?: ('5' | '8')[]; row7?: string }`.

### 5.4 i18n (bg; en mirrors keys)

```ts
illustrations: {
  show: 'Покажи във формуляра',
  hide: 'Скрий',
  caption: 'Така изглежда в хартиения формуляр за 2025 г.',
  mainTitle: 'Образец 2001 · Част ІІІ - Приложения към декларацията',
  mainNote: 'Поставя се знак „Х“ срещу наименованието на съответния образец, ако се прилага към декларацията',
  mainRows: {
    r1: 'Образец 2011: Приложение № 1 доходи от трудови правоотношения',
    r2: 'Образец 2021: Приложение № 2 доходи от стопанска дейност като едноличен търговец и доходи от друга стопанска дейност по чл. 29а от ЗДДФЛ',
    r3: 'Образец 2031: Приложение № 3 доходи от друга стопанска дейност',
    r4: 'Образец 2041: Приложение № 4 доходи от наем или от друго възмездно предоставяне за ползване на права или имущество',
    r5: 'Образец 2051: Приложение № 5 доходи от прехвърляне на права или имущество',
    r6: 'Образец 2061: Приложение № 6 доходи от други източници по чл. 35 от ЗДДФЛ',
    r7: 'Образец 2071: Приложение № 7 доходи от дейности, подлежащи на облагане с патентен данък …',
    r8: 'Образец 2081: Приложение № 8 притежавани акции, дялови участия в дружества … в чужбина; дължим данък по чл. 67, ал. 4 от ЗДДФЛ …',
    r9: 'Образец 2091: Приложение № 9 прилагане на методи за избягване на двойното данъчно облагане …',
    r10: 'Образец 2010: Приложение № 10 ползване на данъчни облекчения',
    r11: 'Образец 2020: Приложение № 11 предоставени/получени парични заеми',
    r12: 'Образец 2030: Приложение № 12 преизчисляване на окончателния данък …',
    r13: 'Образец 2013: Приложение № 13 необлагаеми доходи …',
  },
  row18: 'Други документи или копия от тях, които съгласно ЗДДФЛ се прилагат към декларацията (попълва се общият брой на документите, които се прилагат към декларацията)',
  row18Box: 'Брой',
  app5Title: 'Приложение № 5 · Част ІІ – Формиране на годишната данъчна основа',
  app5Rows: {
    r1: 'Облагаем доход (ред 7 в колона 9 на Таблица 1 + ред 7 на Таблица 2)',
    r2: 'Задължителни осигурителни вноски по чл. 40, ал. 5 от ЗЗО, внесени авансово през годината',
    r3: 'Окончателни осигурителни вноски по чл. 40, ал. 5 от ЗЗО, включително за минали години',
    r4: 'Годишна данъчна основа за доходите от прехвърляне на права или имущество (ред 1 – ред 2 – ред 3)',
  },
  app5Row1Note: 'Ред 7 на Таблица 2 от вашите файлове: {amount} €. Добавете ред 7 на Таблица 1, ако имате и други продажби.',
},
example: {
  start: 'Разгледайте пример',
  startHint: 'С измислени данни, без да качвате файлове',
  banner: 'Това е пример с измислени данни. Нищо от него не е ваше.',
  leave: 'Започнете със своите файлове',
},
```

## 6. Edge cases & don'ts

- No real user data anywhere (repo, tests, screenshots in the PR). Only the data in 5.1.
- The illustration's row-7 value comes from the same helper as the declaration table; never recompute with
  `number`.
- `mainPart3` marks only rows that the results need (5 and/or 8).
- The example must not bypass the reader or the engine (no precomputed results).
- Keyboard: the toggle is a `<button aria-expanded>`; the banner button is a normal button.
- 375px: illustrations wrap; no page-wide horizontal scroll.

## 7. Steps

1. Example CSVs + `example.test.ts` (prepare + compute → ok, shapes as in 5.1). Green. If it blocks, stop and
   report.
2. Wizard `example` flag + `LOAD_EXAMPLE` + reducer tests. Green.
3. `useExample`, button on step 1, `ExampleBanner` on steps 2–4, i18n `example`. Green.
4. `FormIllustration` + i18n `illustrations` + tests. Green.
5. Checklist items with illustrations + toggle; update tests. Green.
6. Lint, typecheck, test, build; browser check: start the example from step 1, reach results with no questions,
   banner visible, illustrations open and close, 1280 and 375 px.

## 8. Verification

- `example.test.ts`: outcome `ok`; 2 sales; 4 Part I rows (AAPL 6, MSFT 4, KO 15, UL 25); 2 Part III rows;
  Part III total `taxDue` > 0 (UL); no `needs-input`.
- Reducer: `LOAD_EXAMPLE` gives step 3, broker revolut, the files, `example: true`; `ADD_FILES` and `RESET`
  clear it.
- `FormIllustration.test.tsx`: `mainPart3` with rows ['5','8'] shows two "Х" and 13 rows; `app5Part2` shows the
  formatted row-7 amount.
- Component: clicking "Разгледайте пример" ends on the results page with the banner; "Започнете със своите
  файлове" returns to step 1 without the banner.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` clean.
