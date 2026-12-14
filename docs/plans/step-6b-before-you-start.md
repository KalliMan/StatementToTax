# Step 6b: "Before you start" checklist on the results page

## 1. Goal

At the top of the results page, show a short checklist of what the user must check or select when they start the
return in the NAP portal, built from their own results. The maintainer (14 Dec 2026): "We also need instructions what to
check at the beginning". Added to the step 6 pull request (branch `step-6-declaration-view`).

Source: the official 2025 main form (образец 2001, Част III "Приложения към декларацията" and its указания),
Приложение № 5 and № 8 указания. Wording to be checked against the 2026 form in January 2027.

## 2. Decisions

1. One collapsible panel "Преди да започнете" (`<details open>`) above the content in **both** views (declaration
   and field by field). It **replaces** the one-line `mainFormNote` in `DeclarationView` (that line becomes a
   checklist item).
2. Each item has a checkbox the user can tick. The ticks are feature-local `useState` in the panel (not saved,
   not in the wizard context).
3. Items are built by a pure function from the result and the visible sections; the component only renders.
   Only items that apply are shown, in the order of section 5.
4. No legal advice beyond what the NAP form and its указания say. The only computed number is the total
   Part III tax (sum of the rows' `taxDue`, with `Dec`), already shown in the declaration view.
5. When nothing is visible (`nothingToDeclare`), the panel is not shown.

## 3. Files

Create:

1. `src/features/results/beforeYouStart.ts` — pure builder.
2. `src/features/results/beforeYouStart.test.ts`
3. `src/features/results/BeforeYouStart.tsx` — the panel.

Change: 4. `src/i18n/bg.ts`, `src/i18n/en.ts` — new `beforeStart` block; remove `declaration.mainFormNote`,
`declaration.listJoin` and `declaration.appendixNo` only if nothing else uses them (move `listJoin` and
`appendixNo` into `beforeStart` if needed). 5. `src/features/results/declaration/DeclarationView.tsx` — drop the main-form note line. 6. `src/features/results/ResultsStep.tsx` — render `<BeforeYouStart>` above both views (not when nothing is
visible). 7. `src/features/results/results.css` — panel styles (reuse existing tokens; checkbox rows; works at 375px). 8. Tests that looked for `mainFormNote` (`DeclarationView.test.tsx`) — look for the checklist item instead.

## 4. Patterns to copy

- Pure builder and its test: `src/features/results/declaration/declarationLayout.ts` and its test, with
  `fixtureResult()`.
- Amount formatting: `formatAmount(value, lang)` from `src/lib/formatNumber.ts`; templates with `format()` from
  `src/i18n/format.ts`.

## 5. Contracts

```ts
export type BeforeStartKey = keyof Messages['beforeStart']['items'];

export interface BeforeStartItem {
  id: BeforeStartKey;
  params: Record<string, string>; // template parameters; 'amount' is a 2-dp decimal string, formatted by the component
}

/** The checklist for these results, in display order. Pure. */
export function buildBeforeStart(
  result: OkCalcResult,
  sections: ResultSection[], // the visible sections
  taxYear: number,
): BeforeStartItem[];
```

Items, in this order, with their condition (A5 = section `app5` visible; P1 = `app8p1` visible; P3 = `app8p3`
visible; A8 = P1 or P3):

| id               | when                               | params                                                           |
| ---------------- | ---------------------------------- | ---------------------------------------------------------------- |
| `period`         | always                             | `year` = taxYear, `next` = taxYear + 1                           |
| `markAppendices` | always                             | `list`: "№ 5" if A5, "№ 8" if A8, joined with `listJoin` (" и ") |
| `rowsPart3`      | always                             | `rows`: "ред 5" if A5, "ред 8" if A8, joined with `listJoin`     |
| `otherIncome`    | always                             | —                                                                |
| `app5Part2`      | A5                                 | —                                                                |
| `noApp9`         | P3                                 | —                                                                |
| `proof`          | P3 and some row's `foreignTax` > 0 | —                                                                |
| `app8Tax`        | P3 and total `taxDue` > 0          | `amount` = Σ taxDue (2 dp), `next`                               |
| `app8NoTax`      | P3 and total `taxDue` = 0          | —                                                                |
| `euro`           | always                             | `year`                                                           |

i18n (`bg.ts`; `en.ts` with the same keys in English):

```ts
beforeStart: {
  title: 'Преди да започнете',
  lead: 'Проверете тези неща, когато отворите годишната данъчна декларация в портала на НАП.',
  listJoin: ' и ',
  items: {
    period: 'Декларацията за {year} г. се подава от 10 януари до 30 април {next} г.',
    markAppendices: 'Ще попълвате Приложение {list}.',
    rowsPart3: 'В основната декларация (образец 2001), Част III „Приложения към декларацията“, поставете „Х“ на {rows}.',
    otherIncome: 'Ако имате и други доходи (заплата, наем, хонорари), отбележете и техните приложения. Този инструмент попълва само Приложение № 5 (Таблица 2) и Приложение № 8 за ценните ви книжа.',
    app5Part2: 'В Приложение № 5 попълнете и Част II: на ред 1 се вписва сборът от ред 7 на Таблица 1 (ако имате и други продажби) и ред 7 на Таблица 2. Редове 2 и 3 се попълват само ако внасяте здравни вноски по чл. 40, ал. 5 от ЗЗО.',
    noApp9: 'За дивидентите не е нужно Приложение № 9: данъчният кредит се изчислява в Приложение № 8, Част III.',
    proof: 'Към декларацията се прилагат доказателства за удържания в чужбина данък (колона 9 на Част III), например годишното извлечение от брокера. Посочете броя на приложените документи на ред 18 в Част III на образец 2001.',
    app8Tax: 'Данъкът за внасяне по Приложение № 8, Част III е {amount} €. Внесете го до 30 април {next} г.',
    app8NoTax: 'По Приложение № 8, Част III няма данък за внасяне: удържаният в чужбина данък го покрива.',
    euro: 'Всички суми за {year} г. са в евро.',
  },
},
```

Component `BeforeYouStart({ result, sections })`: `<details className="before-start" open>` with
`<summary>` = title, the lead, then a `<ul>` of items, each `<li><label><input type="checkbox"> text</label></li>`
(text = `format(m.beforeStart.items[id], params)`, with `params.amount` passed through `formatAmount`).

## 6. Edge cases & don'ts

- Compute Σ taxDue with `Dec` (`dec`, `fmt2`), never `number`. "> 0" with `Dec` comparison.
- Do not mention any discount, bank account, login method or portal menu name (not in the form).
- `markAppendices`/`rowsPart3` must list only appendices that are shown.
- All text from i18n; English mirrors the keys.

## 7. Steps

1. i18n `beforeStart` (bg, en). Typecheck.
2. `beforeYouStart.ts` + tests. Green.
3. `BeforeYouStart.tsx`, styles, wire into `ResultsStep`, remove `mainFormNote` line, fix tests. Green.
4. Lint, typecheck, test, build; browser check at 1280 and 375.

## 8. Verification

- `beforeYouStart.test.ts` with `fixtureResult()` (has a sale, holdings and one dividend with foreign tax
  covering the Bulgarian tax): ids are `period, markAppendices, rowsPart3, otherIncome, app5Part2, noApp9,
proof, app8NoTax, euro`; `markAppendices.params.list` is "№ 5 и № 8"; `rowsPart3.params.rows` is
  "ред 5 и ред 8". With sections lacking `app5`: no `app5Part2`, list "№ 8". With a result whose total
  `taxDue` is "1.23": `app8Tax` with amount "1.23" instead of `app8NoTax`. With no `app8p3`: none of
  `noApp9`, `proof`, `app8Tax`, `app8NoTax`.
- Component test: the panel shows the title and the items; a checkbox toggles; the panel is shown in the field
  view too.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` clean.
