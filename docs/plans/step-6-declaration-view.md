# Step 6: results as the filled-in tax return

## 1. Goal

On the results page, show the pages of the annual return that the user actually needs, filled in and laid out
like the official NAP form (same titles, tables, column numbers and headings). The user copies each value
straight across. The current field-by-field list stays as a second view.

the maintainer's request (14 Dec 2026): "it will be more helpful if users actually see the annual tax return filled and
just copy/paste … I mean just the pages he needs".

Source of the layout: the official 2025 form archive from nra.bg ("Годишна данъчна декларация по чл. 50 от
ЗДДФЛ за 2025 г. … с приложения към нея"), files `образец 2051.doc` (Приложение № 5) and `образец 2081.doc`
(Приложение № 8). The 2026 form is not published yet; labels are checked again in January 2027
(`// CHECK WITH NAP FORM 2026 (Jan 2027)`).

## 2. Decisions

1. **Two views**, switched by a segmented control at the top of the results page:
   "Като в декларацията" (new, default) and "Поле по поле" (the existing `FormMirror` + `SectionNav`).
   The choice is feature-local UI state (`useState` in `ResultsStep`), not in the wizard context.
2. **Only the pages the user needs** (both views):
   - Приложение № 5 only when the year has at least one sale (`result.sales.length > 0`).
   - Приложение № 8 when Part I or Part III has at least one row. Inside it, Part I and Part III are shown
     only when they have rows. Part II (property abroad) is never shown.
   - Inside Приложение № 5 only **Част I, Таблица 2** is shown. Table 1 and Part II are not shown.
   - When nothing is needed: one message, `m.results.nothingToDeclare`, and no pages.
   - Above the pages, one line names the appendices to tick in the main form: `m.declaration.mainFormNote`
     with the list of shown appendix numbers (e.g. "№ 5 и № 8").
3. **Part III columns follow the form exactly.** Column 10 "Допустим размер на данъчния кредит" is the
   Bulgarian tax (engine `bgTax`, 5% of gross), column 11 "Размер на признатия данъчен кредит" is the engine's
   `allowedCredit` (min of foreign tax and Bulgarian tax), column 12 is `taxDue`. Columns 7 and 8 are blank
   for code 8141. This **fixes the field view too**: it gains a `bgTax` field and the labels change (see
   Contracts). This is a label fix, not a change to any number.
4. **Totals the portal works out itself** are shown as _computed_ cells (grey, no Copy button, title text
   `m.declaration.portalComputes`):
   - Приложение № 5, Таблица 2, rows 4 to 7 (sum, positive difference, 10% expenses, taxable income).
   - Приложение № 8, Част III, the row "Обща сума на окончателния данък по чл. 38, ал. 1 …" (sum of column 12).
     They are computed in a pure function with `Dec` (never `number`); row 6 = 10% of row 5 rounded to 2 decimals
     half up; row 7 = row 5 − row 6.
5. **Amounts are in euro.** The 2025 form says "В лева" in Part I column 6 and nothing in Приложение № 5. For
   tax year 2026 the heading is shown as "В евро" with a footnote `m.declaration.euroNote`. No other wording
   of the form is changed.
6. **Same field ids as `buildSections`.** Every copyable cell points to a `ResultField` id, so the "entered"
   ticks, the explanation panel and the CSV export are shared by both views. Ticking in one view shows in the
   other.
7. **Part I column 1 ("Вид")**: each row's cell is the existing `kind` field ("Акции"). Rows are numbered 1..n
   in a leading "№" cell. No "Дялове" rows are produced (funds are excluded already).
8. **Wide tables**: each table sits in a horizontally scrollable container (`overflow-x: auto`); the page
   itself never scrolls sideways at 375px. In the declaration view the left `SectionNav` is not shown; the
   layout is pages + explanation panel (the panel stacks below on narrow screens, as today).
9. No change to the engine (`src/tax`, `src/pipeline`, `src/brokers`) and no new dependency.

## 3. Files

Change:

1. `src/features/results/resultSections.ts` — add the `bgTax` field to Part III blocks; add `visibleSections()`.
2. `src/features/results/explain.ts` — handle `bgTax` like `allowedCredit`.
3. `src/i18n/bg.ts`, `src/i18n/en.ts` — relabel Part III fields, add `bgTax`, `nothingToDeclare`, and the new
   `declaration` block.
4. `src/features/results/ResultsStep.tsx` — view switch; use `visibleSections`; nothing-to-declare message.
5. `src/features/results/results.css` — view switch styles only.
6. `src/features/results/resultSections.test.ts`, `explain.test.ts` — updated for `bgTax` and visibility.

Create (sub-folder of the results feature): 7. `src/features/results/declaration/declarationLayout.ts` — pure builder of the pages, tables and computed
cells. 8. `src/features/results/declaration/declarationLayout.test.ts` 9. `src/features/results/declaration/DeclarationView.tsx` — renders all pages. 10. `src/features/results/declaration/DeclarationTable.tsx` — renders one table and its cells. 11. `src/features/results/declaration/declaration.css` 12. `src/features/results/declaration/DeclarationView.test.tsx`

## 4. Patterns to copy

- Pure builder + tests: `src/features/results/resultSections.ts` and `resultSections.test.ts` (use
  `fixtureResult()` from `fixtureResult.ts`).
- Cell actions: reuse `useFieldActions()` (`toggleCopy`, `copyFailed`, `selectField`, `showExplanation`)
  exactly as `FormMirror.tsx` does; values through `displayValue(field, m, lang)` from `fieldText.ts`.
- Component tests: the existing results component tests (search `src` for `*.test.tsx` that render
  `ResultsStep` or `App`) for providers and setup.
- Form header look: `.form-header` in `results.css` (navy `#1F3B63`).

## 5. Contracts

### 5.1 `resultSections.ts`

```ts
// Part III block fields, in this order (ids `${base}.<name>`):
// payer, country, incomeCode, methodCode, gross, foreignTax, bgTax, allowedCredit, taxDue
amount(`${base}.bgTax`, 'bgTax', d.bgTax),

/** The sections the user needs: app5 only with sales, app8p1/app8p3 only with rows. Order kept. */
export function visibleSections(result: OkCalcResult, sections: ResultSection[]): ResultSection[];
```

`ResultsStep` uses `visibleSections(result, buildSections(result))` for both views, `SectionNav`, the explain
lookup and the CSV export.

### 5.2 i18n (`bg.ts`; `en.ts` mirrors keys with English text)

`results.fields` changes (Bulgarian, verbatim from the 2025 form where it has a heading):

| key             | text                                                                      |
| --------------- | ------------------------------------------------------------------------- |
| salePrice       | Общ размер на продажните цени при продажба или замяна на финансови активи |
| acquisitionCost | Общ размер на цените на придобиване на финансовите активи от к. 3         |
| profit          | Реализирани през годината печалби                                         |
| loss            | Реализирани през годината загуби                                          |
| acquisitionDate | Дата и година на придобиване                                              |
| costOriginal    | Обща цена на придобиване в съответната валута                             |
| costEur         | Обща цена на придобиване в евро                                           |
| gross           | Брутен размер на дохода, включително платения данък                       |
| bgTax (new)     | Допустим размер на данъчния кредит                                        |
| allowedCredit   | Размер на признатия данъчен кредит                                        |
| taxDue          | Дължим данък, подлежащ на внасяне по реда на чл. 67, ал. 4 от ЗДДФЛ       |

Other `results.fields` keys stay. New `results.nothingToDeclare`: "От тези файлове няма нищо за деклариране
за {year} г.".

New block `declaration` (keys exactly as below; text Bulgarian verbatim from the form unless marked _ours_):

```ts
declaration: {
  viewLabel: 'Изглед',                                   // ours, aria-label of the switch
  viewForm: 'Като в декларацията',                       // ours
  viewFields: 'Поле по поле',                            // ours
  mainFormNote: 'В основната декларация (образец 2001) отбележете, че прилагате Приложение {list}.', // ours
  listJoin: ' и ',                                       // ours, joins "№ 5" and "№ 8"
  appendixNo: '№ {n}',                                   // ours
  portalComputes: 'Порталът на НАП изчислява този ред сам. Показваме го, за да можете да сверите.', // ours
  euroNote: '* Във формуляра за 2025 г. колоната е „В лева“. За {year} г. сумите са в евро.', // ours
  copyCell: 'Копирай: {label}',                          // ours, aria-label of a cell's copy button
  formNumber: 'Образец {n}',
  attachedNote: '(Приложението е неразделна част от годишната данъчна декларация по чл. 50 от ЗДДФЛ и се подава заедно с образец 2001)',
  app5: {
    title: 'Приложение № 5',
    subtitle: 'доходи от прехвърляне на права или имущество',
    part1: 'Част І - Формиране на облагаемия доход',
    table2: 'Таблица 2',
    cols: {
      n: '№', code: 'Код',
      c3: 'Общ размер на продажните цени при продажба или замяна на финансови активи',
      c4: 'Общ размер на цените на придобиване на финансовите активи от к. 3',
      c5: 'Реализирани през годината печалби (сумата в тази колона не е резултативна величина от к. 3 и 4)',
      c6: 'Реализирани през годината загуби (сумата в тази колона не е резултативна величина от к. 3 и 4)',
    },
    row4: 'Обща сума за годината (сбор от сумите от ред 1 до ред 3)',
    row5: 'Разлика между сумата на ред 4 в колона 5 и колона 6 (ако сумата е отрицателна величина, се вписва нула)',
    row6: 'Разходи за дейността (10 на сто от ред 5)',
    row7: 'Облагаем доход за имуществото по Таблица 2 (ред 5 – ред 6)',
  },
  app8: {
    title: 'Приложение № 8',
    subtitle: 'притежавани акции, дялови участия в дружества, място на стопанска дейност, определена база и недвижима собственост в чужбина; дължим данък по чл. 67, ал. 4 от ЗДДФЛ за доходи от дивиденти, ликвидационни дялове и доходи по чл. 38, ал. 5, т. 2, ал. 8 и ал. 14 от ЗДДФЛ от източници в чужбина',
    notInBase: 'Данните от това приложение не участват при формирането на общата годишна данъчна основа и на годишната данъчна основа по чл. 28 от ЗДДФЛ',
    part1: 'Част І – Информация за притежаваните към 31 декември на данъчната година акции и дялови участия в дружества в чужбина',
    part1Cols: {
      n: '№', c1: 'Вид', c2: 'Държава', c3: 'Брой',
      c4: 'Дата и година на придобиване (ддммгггг)',
      cost: 'Обща цена на придобиване',
      c5: 'В съответната валута', c6: 'В евро *',
    },
    part3: 'Част ІII – Определяне на дължимия окончателен данък по чл. 38 от ЗДДФЛ за доходи от източници в чужбина на местни физически лица',
    part3Cols: {
      c1: '№',
      c2: 'Наименование на лицето, изплатило дохода',
      c3: 'Държава',
      c4: 'Код вид доход',
      c5: 'Код за прилагане на метод за избягване на двойното данъчно облагане',
      c6: 'Брутен размер на дохода, включително платения данък (за доходи с код 8141; 816; 817, 8171 и 822)',
      c7: 'Документално доказана цена на придобиване (за доходи с код 8142) / Цена на придобиване на акциите или дяловете (за доходи с код 815)',
      c8: 'Положителна разлика между колона 6 и колона 7 (само за доходи с код 8142 или 815)',
      c9: 'Платен данък в чужбина',
      c10: 'Допустим размер на данъчния кредит',
      c11: 'Размер на признатия данъчен кредит',
      c12: 'Дължим данък, подлежащ на внасяне по реда на чл. 67, ал. 4 от ЗДДФЛ',
    },
    part3Total: 'Обща сума на окончателния данък по чл. 38, ал. 1 от ЗДДФЛ за доходи от дивиденти и ликвидационни дялове от източници в чужбина:',
    proofNote: 'Към годишната данъчна декларация е необходимо да се приложат доказателства за размера на внесения в чужбина данък, посочен в колона 9 на Част ІII.',
  },
},
```

English (`en.ts`): plain translations of the same keys (e.g. `viewForm: 'As in the return'`,
`viewFields: 'Field by field'`, `app5.title: 'Appendix No. 5'`); the column numbers are the same.

### 5.3 `declarationLayout.ts`

```ts
import type { Messages } from '../../../i18n/bg';

export type DeclTextKey = string; // a dotted path into m.declaration, e.g. 'app5.row4' (resolved by a helper)

export type DeclCell =
  | { kind: 'field'; fieldId: string } // copyable; id from buildSections
  | { kind: 'computed'; value: string } // decimal string, 2 dp; shown, not copied
  | { kind: 'fixed'; text: string } // printed on the form: row numbers, '508', '5082', '509'
  | { kind: 'label'; textKey: DeclTextKey; span: number } // row text that spans `span` columns
  | { kind: 'blank' }; // empty on the form

export interface DeclColumn {
  number: string; // the form's column number shown under the heading: '1'..'12', or '' for №
  labelKey: DeclTextKey;
}

export interface DeclRow {
  id: string;
  cells: DeclCell[]; // cells' spans add up to columns.length
  variant?: 'total'; // bold row (app5 rows 4–7, app8 Part III total)
}

export interface DeclTable {
  id: 'app5t2' | 'app8p1' | 'app8p3';
  titleKeys: DeclTextKey[]; // e.g. ['app5.part1', 'app5.table2']
  groupHeader?: { labelKey: DeclTextKey; fromColumn: number; span: number }; // app8p1 'Обща цена…' over c5–c6
  columns: DeclColumn[];
  rows: DeclRow[];
  footnoteKeys: DeclTextKey[]; // e.g. ['euroNote'] or ['app8.proofNote']
}

export interface DeclPage {
  id: 'app5' | 'app8';
  formNumber: '2051' | '2081';
  appendixNumber: '5' | '8';
  titleKey: DeclTextKey;
  subtitleKey: DeclTextKey;
  noteKey?: DeclTextKey; // app8: 'app8.notInBase'
  tables: DeclTable[];
}

/** The pages of the return the user needs, built from the visible sections. Pure. */
export function buildDeclaration(result: OkCalcResult, sections: ResultSection[]): DeclPage[];

/** Resolves a dotted key such as 'app5.cols.c3' in m.declaration; throws on an unknown key (a test catches it). */
export function declText(m: Messages, key: DeclTextKey): string;
```

Tables:

- **app5t2** — columns: `n('1')`, `code('2')`, `c3('3')`, `c4('4')`, `c5('5')`, `c6('6')` (6 columns).
  Rows:
  1. `[fixed '1', fixed '508', field app5.salePrice, field app5.acquisitionCost, field app5.profit, field app5.loss]`
  2. `[fixed '2', fixed '5082', blank, blank, blank, blank]`
  3. `[fixed '3', fixed '509', blank, blank, blank, blank]`
  4. total: `[fixed '4', label app5.row4 span 3, computed profit, computed loss]` (the paper form has boxes
     only in columns 5 and 6 on this row; values equal row 1, since rows 2 and 3 are empty)
  5. total: `[fixed '5', label app5.row5 span 4, computed max(profit − loss, 0)]`
  6. total: `[fixed '6', label app5.row6 span 4, computed round2(row5 × 0.10)]`
  7. total: `[fixed '7', label app5.row7 span 4, computed row5 − row6]`
- **app8p1** — columns: `n('')`, `c1('1')`, `c2('2')`, `c3('3')`, `c4('4')`, `c5('5')`, `c6('6')`;
  `groupHeader { labelKey 'app8.part1Cols.cost', fromColumn 5, span 2 }` (0-based index of c5).
  One row per Part I block: `[fixed n, field kind, field country, field quantity, field acquisitionDate,
field costOriginal, field costEur]`. Footnote `euroNote`.
- **app8p3** — columns `c1('1')`…`c12('12')`. One row per Part III block: `[fixed n, field payer, field
country, field incomeCode, field methodCode, field gross, blank, blank, field foreignTax, field bgTax,
field allowedCredit, field taxDue]`. Then total: `[label app8.part3Total span 11, computed Σ taxDue]`.
  Footnote `app8.proofNote`.

Pages: `app5` with table app5t2 (only if app5 is visible); `app8` with app8p1 and/or app8p3 (only those
visible). Computed values use `Dec`/`round2`/`fmt2` from `src/core/decimal.ts` and are 2-dp strings.

### 5.4 Components

- `DeclarationView({ sections, result })`: renders `mainFormNote` once, then each page: a header box like the
  paper form (left: big title, subtitle, `attachedNote`; right: `formNumber`), the optional note, then each
  table via `DeclarationTable`. Below all pages: `formNotice` (existing text).
- `DeclarationTable({ table, sections })`: a real `<table>` with `<caption>` (titles), a header row of
  column labels, a row of column numbers, then the rows. Cell rendering:
  - `field`: a `<td>` with a button showing `displayValue(field)` (click → `selectField(id)`; on narrow
    screens `showExplanation(id)`), and a small copy button (`aria-label = format(copyCell, {label})`,
    label = `m.results.fields[field.labelKey]`) calling `toggleCopy(field)`. Entered cells get class
    `is-entered` and a ✓; the selected cell gets `is-selected`. Show `m.results.copyFailed` under the table
    when any of its cells failed.
  - `computed`: `<td class="decl-computed" title={portalComputes}>` with the value formatted like an amount.
  - `fixed` / `label` (with `colSpan`) / `blank` (empty `<td>`).
- `ResultsStep`: switch (two buttons, `role="radiogroup"` with `aria-checked`, or two `aria-pressed`
  buttons) above the layout. Form view: `.results-layout.is-declaration` with `DeclarationView` + the
  existing `OpenQuestionsPanel` below it + `ExplainPanel`. Field view: as today.

## 6. Edge cases & don'ts

- Never use `number` for the computed cells. Never compute anything that is not listed in 5.3.
- Do not show Приложение № 5 for a year with no sales even though its totals are zeros.
- Zero sections visible → only `nothingToDeclare` (with the year) and the open-questions panel; the CSV button
  still works (empty export is fine) — keep the footer.
- `selectedFieldId`/`sectionId` from the wizard may point to a hidden section: fall back to the first visible
  one (as `ResultsStep` already does with `?? sections[0]`).
- A Part I instrument name containing dots must not break ids (ids come from `buildSections`; do not parse).
- Keep every user-visible string in `bg.ts`/`en.ts`. Form wording is copied verbatim; do not "improve" it.
- Do not change the copy format (`copyValue` in `fieldText.ts`) or `COPY_DECIMAL_SEPARATOR`.
- No horizontal page scroll at 375px: only `.decl-table-scroll` scrolls.
- Do not remove or rename the existing field ids (`entered` state and CSV rely on them).

## 7. Steps

1. `resultSections.ts`: add `bgTax`, `visibleSections`; i18n `bgTax` + relabels + `nothingToDeclare`;
   `explain.ts` `case 'bgTax'`; update tests. `npm test` green.
2. i18n `declaration` block in `bg.ts` and `en.ts`. Typecheck green.
3. `declarationLayout.ts` + tests (5.3; see 8). Green.
4. `DeclarationTable.tsx`, `DeclarationView.tsx`, `declaration.css`. Typecheck green.
5. `ResultsStep.tsx` switch and nothing-to-declare; `results.css` switch styles. Component test. Green.
6. Lint, typecheck, test, build; check in the browser at 1280 and 375 px.

## 8. Verification

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` all clean.
- `declarationLayout.test.ts` (with `fixtureResult()`; its numbers are in `resultSections.test.ts`):
  - pages are `['app5','app8']`; app8 has tables `['app8p1','app8p3']`.
  - app5t2 row 1 cells are the four `app5.*` field ids; row 4 computed values equal profit and loss; row 5 =
    max(profit − loss, 0); row 6 = round2(row 5 × 0.1); row 7 = row 5 − row 6 (all as strings).
  - app8p3 total = sum of the rows' `taxDue`; columns 7 and 8 are `blank`; column 10 cell is `…bgTax`.
  - every row's spans add up to its table's column count; every `labelKey`/`titleKey` resolves via
    `declText` for both `bg` and `en`.
  - With a result that has no sales: no app5 page. With no dividends: app8 has only app8p1. With nothing:
    `[]`.
- `DeclarationView.test.tsx`: renders column numbers 1–12 for Part III; clicking a field cell selects it
  (explain panel shows its label); its copy button marks it entered (✓) and the field view shows it entered.
- Browser (dev server): load the Revolut fixtures; default view is the form; Part III shows 12 numbered
  columns; at 375px only the table scrolls sideways.
