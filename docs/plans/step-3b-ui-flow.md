# Step 3b — The wizard UI: broker, files, check, results

## 1. Goal

Build the screens from the approved "Recommended mix" design: a four-step wizard (Брокер → Файлове →
Проверка → Резултат) that runs the step 3a pipeline in the browser and shows the results as a mirror of the
NAP form, with a Copy button and an "въведено" tick per field, a panel explaining each number, the open
questions that affected the numbers, and a CSV download. Also move step 1's header and language context into
the feature-per-folder layout from `CLAUDE.md`. Implements the UI half of delivery step 3.

## 2. Decisions

- **Layout per `CLAUDE.md`:** `src/app/` (App, providers, layout chrome), `src/contexts/` (shared state,
  4-file pattern), `src/features/<feature>/` (each step owns its components, hooks and CSS),
  `src/components/` (shared pieces), `src/lib/` (UI helpers). Step 1's `src/ui/Header.tsx`,
  `src/i18n/I18nProvider.tsx` and `src/i18n/context.ts` are replaced and deleted.
- **Two contexts**, both in the 4-file pattern (`<X>ActionTypes.ts`, `<X>Reducer.ts` pure,
  `<X>ContextProvider.tsx`, `use<X>Context.ts` exposing named actions and throwing outside the provider):
  - `contexts/language/`: `lang`, `m` (messages), `setLanguage(lang)`. Sets `document.documentElement.lang`.
  - `contexts/wizard/`: the whole flow's state (Contracts). It is shared by all four step features, which is
    why it is a context and not feature state.
- **Async work stays out of reducers:** `features/check/useCalculation.ts` calls `prepare`/`compute` and
  dispatches results. `prepare` runs when files change (in `features/upload/useUploadedFiles.ts`); `compute`
  runs when the user enters the Check step or changes a country answer.
- **Brokers offered:** Revolut (available). E*Trade and Ръчно въвеждане are shown as disabled cards with
  "Скоро" (they arrive in steps 4 and 5). A line "Скоро: Trading 212, Interactive Brokers" and a link
  "Друг брокер? Кажете ни" to `https://github.com/KalliMan/StatementToTax/issues/new`. The selected broker
  shows its download steps. With `config.freeTierBrokerLimit === null` nothing is limited. If it is a
  number, cards beyond the limit are disabled with the text `brokerPick.limitReached` (no paid-plan upsell,
  no badges: paid plans are not part of this build).
- **Results mirror the NAP form** with three sections in a side list:
  1. "Приложение 5 · Таблица 2" — one block, code 508, four fields.
  2. "Приложение 8 · Част I" — one block per holding row.
  3. "Приложение 8 · Част III" — one block per payer row.
     Fields show their **label, not a column number**: the 2026 form is not published yet, so a notice
     `results.formNotice` says the labels will be checked against it. (Do not invent column numbers.)
- **Number display:** Bulgarian `1 616,68` (no-break space U+00A0 as thousands separator, comma decimal);
  English `1,616.68`. Done on decimal **strings** (no `Number()`), in `lib/formatNumber.ts`.
- **Copy:** copies the plain value with a dot and no grouping (`1616.68`), text values as shown. The
  format the NAP portal accepts must be checked in January; the choice lives in one constant
  `COPY_DECIMAL_SEPARATOR = '.'` in `lib/clipboard.ts` with a comment `// CHECK WITH NAP PORTAL (Jan 2027)`.
  Pressing Copy copies and marks the field "въведено"; pressing it again on a marked field un-marks it
  (as in the design). Clipboard failure → the field is still marked and a small inline message
  `results.copyFailed` shows.
- **Explanation panel:** clicking a value selects that field; the panel shows lines built by a pure
  function `features/results/explain.ts` from the `CalcResult` (no text in the function: it returns
  `{ key, params }` items rendered through i18n). Each conversion line shows date, amount, currency, BNB
  rate and its date (marked when it is an earlier day's rate), leva step for pre-2026 amounts, euro result,
  and the source file and line.
- **Open questions** used by the calculation appear under the form on the Results step, each with title,
  explanation and the choice made; `leva-cost-rounding` also lists `levaRoundingImpact` ("Друг прочит би
  променил: Цена на придобиване с +0,01 €").
- **CSV download** of all result rows (section, row, field label, value) through a `Blob` and an `<a
download>`; nothing leaves the device. Filename `statementtotax-<taxYear>.csv`, UTF-8 with BOM so Excel
  shows Cyrillic.
- **Country answers** (Check step, `needs-input`): one `<select>` per symbol listing countries from
  `lib/countries.ts` (ISO alpha-2 codes) with names from `Intl.DisplayNames([lang], { type: 'region' })`,
  sorted by name. Next is disabled until every symbol has a country.
- **Reading files** uses `FileReader.readAsArrayBuffer` in `lib/readFile.ts` (works in browsers and jsdom).
  Only `.csv` is offered in the picker (`accept=".csv,text/csv"`), but any dropped file goes through
  `prepare`, so PDFs and others get their clear message.
- **Styling:** plain CSS, one file per feature imported by its main component, plus `src/styles/global.css`
  tokens. Colours from `CLAUDE.md` (form header navy `#1F3B63`). Mobile: the three result columns stack
  below 900px. No new dependencies.
- **No router.** The step is wizard state. Reloading the page starts over (nothing is stored; privacy).

## 3. Files (in implementation order)

Create:

1. `src/contexts/language/LanguageActionTypes.ts`, `LanguageReducer.ts`, `LanguageContextProvider.tsx`,
   `useLanguageContext.ts`
2. `src/app/layout/Header.tsx` (moved from `src/ui/Header.tsx`, using `useLanguageContext`)
3. `src/app/layout/Footer.tsx`, `src/app/layout/layout.css`
4. `src/lib/formatNumber.ts`, `src/lib/formatDate.ts`, `src/lib/clipboard.ts`, `src/lib/readFile.ts`,
   `src/lib/countries.ts`, `src/lib/download.ts`
5. `src/contexts/wizard/WizardActionTypes.ts`, `WizardReducer.ts`, `WizardContextProvider.tsx`,
   `useWizardContext.ts`
6. `src/components/StepNav.tsx`, `src/components/WizardFooter.tsx` (Back / Next buttons),
   `src/components/IssueList.tsx`, `src/components/components.css`
7. `src/features/brokerPick/BrokerPickStep.tsx`, `brokerPick.css`
8. `src/features/upload/UploadStep.tsx`, `useUploadedFiles.ts`, `upload.css`
9. `src/features/check/CheckStep.tsx`, `CountryForm.tsx`, `useCalculation.ts`, `check.css`
10. `src/features/results/resultSections.ts` (pure: `CalcResult` → sections/rows/fields),
    `explain.ts` (pure), `exportCsv.ts` (pure), `ResultsStep.tsx`, `SectionNav.tsx`, `FormMirror.tsx`,
    `ExplainPanel.tsx`, `OpenQuestionsPanel.tsx`, `results.css`
11. `src/app/AppProviders.tsx`, `src/app/App.tsx`
12. `src/main.tsx` (render `<AppProviders><App/></AppProviders>` from `src/app/`)
13. `src/i18n/bg.ts`, `src/i18n/en.ts` (new sections below; remove `home.comingSoon`)
14. Tests (Contracts)

Delete: `src/App.tsx`, `src/App.test.tsx` (replaced by `src/app/App.test.tsx`), `src/ui/Header.tsx`,
`src/i18n/I18nProvider.tsx`, `src/i18n/context.ts`.

## 4. Patterns to copy

- 4-file context: mirror Kalin's What2Eat example `C:\Projects\Pro\What2Eat\frontend\src\contexts\theme\`
  (read only — never modify that project): same file names and roles, named actions in the hook, throw
  outside the provider.
- Feature folder: mirror `C:\Projects\Pro\What2Eat\frontend\src\features\saved\` (page component +
  `use<X>.ts` hooks in the same folder).
- Pure helpers and tests: mirror `src/tax/bg/conversion.ts` / `.test.ts`.
- Existing header markup and CSS classes: keep step 1's `Header` markup and `global.css` classes as they are.

## 5. Contracts

### Language context

```ts
// LanguageActionTypes.ts
export type Language = 'bg' | 'en';
export const languages: readonly Language[] = ['bg', 'en'];
export type LanguageAction = { type: 'SET_LANGUAGE'; lang: Language };
// LanguageReducer.ts
export interface LanguageState {
  lang: Language;
}
export function languageReducer(state: LanguageState, action: LanguageAction): LanguageState;
// useLanguageContext.ts
export interface LanguageContextValue {
  lang: Language;
  m: Messages;
  setLanguage(lang: Language): void;
}
export function useLanguageContext(): LanguageContextValue; // throws 'useLanguageContext must be used inside LanguageContextProvider'
// LanguageContextProvider.tsx
export function LanguageContextProvider(props: { children: ReactNode; initialLang?: Language }): ReactNode;
```

### Wizard context

```ts
// WizardActionTypes.ts
export type WizardStep = 1 | 2 | 3 | 4;
export interface UploadedFile {
  id: string;
  name: string;
  bytes: Uint8Array;
} // id: crypto.randomUUID()
export type WizardAction =
  | { type: 'GO_TO_STEP'; step: WizardStep }
  | { type: 'TOGGLE_BROKER'; brokerId: string }
  | { type: 'ADD_FILES'; files: UploadedFile[] }
  | { type: 'REMOVE_FILE'; id: string }
  | { type: 'SET_PREPARED'; prepared: PreparedInput | null }
  | { type: 'SET_COUNTRY'; symbol: string; country: string }
  | { type: 'CALCULATION_STARTED' }
  | { type: 'CALCULATION_FINISHED'; outcome: ComputeOutcome }
  | { type: 'TOGGLE_ENTERED'; fieldId: string }
  | { type: 'SELECT_FIELD'; fieldId: string }
  | { type: 'SELECT_SECTION'; sectionId: ResultSectionId }
  | { type: 'RESET' };
// WizardReducer.ts
export interface WizardState {
  step: WizardStep;
  maxReachedStep: WizardStep;
  brokers: string[]; // selected broker ids
  files: UploadedFile[];
  prepared: PreparedInput | null;
  answers: UserAnswers; // { countries: {} }
  calculating: boolean;
  outcome: ComputeOutcome | null;
  entered: Record<string, boolean>; // fieldId -> marked
  selectedFieldId: string | null;
  sectionId: ResultSectionId; // 'app5' | 'app8p1' | 'app8p3'
}
export const initialWizardState: WizardState;
export function wizardReducer(state: WizardState, action: WizardAction): WizardState;
```

Reducer rules:

- `GO_TO_STEP` only to a step ≤ `maxReachedStep + 1`; moving forward raises `maxReachedStep`.
- `TOGGLE_BROKER` respects `config.freeTierBrokerLimit` (ignore adding beyond the limit).
- `ADD_FILES` / `REMOVE_FILE` / `SET_COUNTRY` clear `outcome`, `entered`, `selectedFieldId` and cap
  `maxReachedStep` at the current step (results are stale).
- `CALCULATION_FINISHED` with `ok` selects the first field of the first section.
- `RESET` → `initialWizardState`.
- `useWizardContext()` exposes state plus named actions: `goToStep`, `toggleBroker`, `addFiles`,
  `removeFile`, `setPrepared`, `setCountry`, `calculationStarted`, `calculationFinished`, `toggleEntered`,
  `selectField`, `selectSection`, `reset`.

Next button enabled when: step 1 → at least one broker; step 2 → `prepared` exists, has at least one
recognized file and no blocking issue from detection/reading; step 3 → `outcome.status === 'ok'`; step 4 →
Next is replaced by "Изтегли CSV".

### `src/features/results/resultSections.ts`

```ts
export type ResultSectionId = 'app5' | 'app8p1' | 'app8p3';
export interface ResultField {
  id: string; // stable, e.g. 'app5.salePrice', 'app8p1.US0378331005.costEur'
  labelKey: FieldLabelKey; // key into m.results.fields
  value: string; // engine string (decimal with '.', ISO date, ISO country, code)
  kind: 'amount' | 'quantity' | 'date' | 'country' | 'text';
}
export interface ResultBlock {
  id: string;
  titleParams: Record<string, string>;
  fields: ResultField[];
}
export interface ResultSection {
  id: ResultSectionId;
  blocks: ResultBlock[];
}
export function buildSections(result: OkCalcResult): ResultSection[];
```

Fields per block:

- `app5` (one block, title "Код 508"): `salePrice`, `acquisitionCost`, `profit`, `loss` (amount).
- `app8p1` (block per `HoldingRow`, title = symbol and name): `kind` (text, value = `m.results.values.shares`),
  `country`, `quantity`, `acquisitionDate`, `costOriginal` (amount; shown with its currency code),
  `costEur` (amount).
- `app8p3` (block per `DividendRow`, title = payer name or symbol): `payer` (text: name ?? symbol),
  `country`, `incomeCode` (`8141`), `methodCode` (`1`), `gross`, `foreignTax`, `allowedCredit`, `taxDue`.
  An empty section shows `results.emptySection`.

### `src/features/results/explain.ts`

```ts
export interface ExplainLine {
  key: ExplainKey;
  params: Record<string, string>;
} // key into m.explain
export function explainField(result: OkCalcResult, fieldId: string): ExplainLine[];
```

Lines (params are engine strings; the component formats amounts/dates by `lang` before inserting):

- `app5.salePrice`: `salesCount {count}`, then per sale `saleProceeds` and its conversion line(s).
- `app5.acquisitionCost`: per sale `saleCost {symbol, quantity, average, cost}` (average = euro per share
  before the sale).
- `app5.profit` / `app5.loss`: `gainsCount {count}` / `lossesCount {count}`, then per sale `saleGain {symbol, date, gain}`.
- `app8p1.*.costEur`, `.costOriginal`, `.quantity`, `.acquisitionDate`: per lot `lot {date, quantity, amount, currency}` and its conversion line; plus `averageNote`.
- `app8p1.*.country` / `app8p3.*.country`: `countrySource` (from the broker file or from the user).
  (`fromUser` is known by comparing with `PreparedInput.instruments`; pass it in as an argument if needed.)
- `app8p3.*.gross`/`foreignTax`: per dividend `dividend {date, gross, tax, currency}` and conversion lines;
  `bgTax {gross, bgTax}`; `credit {foreignTax, bgTax, credit}`; `due {bgTax, credit, due}`.
- Conversion lines: `convertEur {amount, currency, rate, rateDate, eur}` (2026),
  `convertBgn {amount, currency, rate, unit, rateDate, bgn, eur}` (pre-2026), plus `noRateDay {date, rateDate}`
  when the rate is from an earlier day, and `source {file, row}` for each event.

### `src/features/results/exportCsv.ts`

```ts
export function resultsToCsv(sections: ResultSection[], m: Messages): string; // header: Раздел;Ред;Поле;Стойност — ';' separated, CRLF, values with '.' decimal
```

### `src/lib/*`

```ts
export function formatAmount(value: string, lang: Language): string; // '1616.68' -> '1 616,68' / '1,616.68'; '-11.42' -> '-11,42' (ASCII minus); always 2 decimals
export function formatQuantity(value: string, lang: Language): string; // no fixed decimals: '0.5' -> '0,5' / '0.5'
export function formatDate(iso: string): string; // '2026-01-05' -> '05.01.2026' (both languages)
export const COPY_DECIMAL_SEPARATOR = '.';
export function copyText(text: string): Promise<boolean>; // navigator.clipboard.writeText; false on failure
export function readFileBytes(file: File): Promise<Uint8Array>;
export const countryCodes: readonly string[]; // all ISO 3166-1 alpha-2 codes
export function countryName(code: string, lang: Language): string; // Intl.DisplayNames; falls back to the code
export function downloadText(filename: string, text: string, mime: string): void;
```

### i18n (Bulgarian is the source; English to match)

Add these sections to `bg.ts` (exact Bulgarian below) and translate to English in `en.ts`:

```ts
steps: { broker: 'Брокер', files: 'Файлове', check: 'Проверка', results: 'Резултат', navLabel: 'Стъпки' },
nav: { back: 'Назад', next: 'Напред', downloadCsv: 'Изтегли CSV', startOver: 'Започни отначало' },
brokerPick: {
  title: 'От кой брокер са извлеченията ви?',
  lead: 'Изберете брокера. Ще ви покажем точно кои файлове да изтеглите.',
  selected: '✓ Избран', select: 'Избери', soon: 'Скоро',
  comingBrokers: 'Скоро: Trading 212, Interactive Brokers',
  otherBroker: 'Друг брокер?', tellUs: 'Кажете ни',
  limitReached: 'Достигнахте ограничението от {limit} брокер(а).',
  howToTitle: 'Как да изтеглите файловете от {broker}',
},
brokers: {  // extends the step 3a section
  revolut: {
    name: 'Revolut',
    files: 'Извлечение по сметка (CSV) и Печалба и загуба (CSV)',
    howTo: [
      'В приложението Revolut отворете Invest → Още → Документи → Акции.',
      'Изберете сметката си и „Извлечение по сметка“, формат CSV, период „За целия период“.',
      'Отново в Документи → Акции изберете „Печалба и загуба“, формат CSV, за данъчната година.',
      'Не отваряйте и не редактирайте файловете преди качване.',
    ],
  },
  etrade: { name: 'E*Trade', files: 'Gains & Losses, разширен (Excel)' },
  manual: { name: 'Ръчно въвеждане', files: 'Фондове на ДСК и други активи без файл' },
},
upload: {
  title: 'Качете файловете',
  lead: 'Файловете се четат само в този браузър. Нищо не се изпраща; можете да изключите интернета и да проверите.',
  dropHere: 'Пуснете файловете тук', or: 'или', choose: 'изберете от компютъра', formats: 'CSV',
  remove: 'Премахни', rows: '{count} реда',
  status: { recognized: 'Разпознат', duplicate: 'Повторен файл · пропуснат', pdf: 'PDF · не се чете', unrecognized: 'Неразпознат' },
},
check: {
  title: 'Проверка преди изчислението',
  lead: 'Не изчисляваме нищо, докато всеки ред не е разбран.',
  calculating: 'Изчисляване…',
  blockedTitle: 'Изчислението е спряно: {count} проблем(а)',
  where: '{file}, ред {row}',
  countriesTitle: 'В коя държава е издателят?',
  countriesLead: 'Файловете не съдържат държавата за тези ценни книжа. Тя е нужна за Приложение 8.',
  chooseCountry: 'Изберете държава',
  allGood: 'Всички редове са разбрани. Можете да продължите към резултата.',
  warningsTitle: 'Забележки',
},
results: {
  sectionsTitle: 'Попълнете в портала на НАП',
  sections: { app5: 'Приложение 5 · Таблица 2', app8p1: 'Приложение 8 · Част I', app8p3: 'Приложение 8 · Част III' },
  headings: {
    app5: 'ПРИЛОЖЕНИЕ № 5 · ТАБЛИЦА 2', app5Sub: 'Доходи от продажба на финансови активи · код {code}',
    app8p1: 'ПРИЛОЖЕНИЕ № 8 · ЧАСТ I', app8p1Sub: 'Акции и дялови участия в чужбина към 31.12.{year}',
    app8p3: 'ПРИЛОЖЕНИЕ № 8 · ЧАСТ III', app8p3Sub: 'Доходи от източници в чужбина (дивиденти)',
  },
  blockTitle: { app5: 'Код {code}', row: 'Ред {n} · {name}' },
  fields: {
    salePrice: 'Продажна цена', acquisitionCost: 'Цена на придобиване', profit: 'Реализирана печалба', loss: 'Реализирана загуба',
    kind: 'Вид', country: 'Държава', quantity: 'Брой', acquisitionDate: 'Дата на придобиване',
    costOriginal: 'Обща цена на придобиване в съответната валута', costEur: 'Обща цена на придобиване в евро',
    payer: 'Наименование на лицето, изплатило дохода', incomeCode: 'Код вид доход',
    methodCode: 'Код за прилагане на метод за избягване на двойното данъчно облагане',
    gross: 'Брутен размер на дохода', foreignTax: 'Платен данък в чужбина', allowedCredit: 'Допустим данъчен кредит', taxDue: 'Дължим данък',
  },
  values: { shares: 'Акции' },
  copy: 'Копирай', entered: '✓ Въведено', copyFailed: 'Копирането не успя. Въведете числото ръчно.',
  showHow: 'Покажи изчислението', progress: '{done} от {total} въведени', allEntered: '✓ Всички въведени',
  explainTitle: 'Откъде идва', emptySection: 'Няма какво да се попълва в този раздел.',
  formNotice: 'Етикетите на полетата следват формуляра за 2025 г. Ще ги сверим с формуляра за {year} г., когато НАП го публикува.',
  openQuestionsTitle: 'Неуредени въпроси, които засягат числата ви',
  choiceMade: 'Използвано: {choice}',
  impactLine: 'Друг прочит ({policy}) би променил „{field}“ с {amount} €',
  disclaimer: 'Инструментът не е данъчна консултация. Вие отговаряте за подадената декларация.',
},
explain: {
  salesCount: '{count} продажби през годината', saleProceeds: '{date} · {symbol} · {quantity} бр. продадени',
  saleCost: '{symbol}: средна цена {average} € × {quantity} бр. = {cost} €',
  gainsCount: 'Сбор на печалбите от {count} продажби', lossesCount: 'Сбор на загубите от {count} продажби',
  saleGain: '{date} · {symbol}: {gain} €',
  lot: 'Покупка {date}: {quantity} бр. за {amount} {currency}',
  averageNote: 'Цената е средно претеглена за всички покупки, останали след продажбите.',
  countrySource: 'Държава: {source}', countryFromFile: 'от файла на брокера', countryFromUser: 'въведена от вас',
  dividend: 'Дивидент {date}: бруто {gross} {currency}, удържан данък {tax} {currency}',
  bgTax: '5% от {gross} € = {bgTax} €', credit: 'Кредит = по-малкото от {foreignTax} € и {bgTax} € = {credit} €',
  due: '{bgTax} € − {credit} € = {due} €',
  convertEur: '{amount} {currency} ÷ {rate} (курс на БНБ от {rateDate}) = {eur} €',
  convertBgn: '{amount} {currency} × {rate} лв за {unit} (курс на БНБ от {rateDate}) = {bgn} лв ÷ 1,95583 = {eur} €',
  noRateDay: 'За {date} няма курс; използван е последният преди това ({rateDate}).',
  source: 'Файл {file}, ред {row}',
},
footer: { source: 'Отворен код в GitHub', license: 'Лиценз Apache-2.0' },
```

`openQuestions` option names for `choiceMade`/`impactLine`: add `openQuestionOptions: { 'bgn-per-lot': …,
'eur-per-lot': …, none: …, … }` in Bulgarian for every option id in the registry (short phrases, e.g.
`'bgn-per-lot': 'закръгляне в левове за всяка покупка'`, `'eur-per-lot': 'закръгляне в евро за всяка покупка'`,
`none: 'без междинно закръгляне'`). `brokers.<id>.howTo` is an array of strings; extend the `Widen` type in
`bg.ts` so `readonly string[]` widens to `string[]` and the i18n tests compare arrays by length.

### Tests

- `src/lib/formatNumber.test.ts`: `1616.68` → bg `1 616,68` (U+00A0), en `1,616.68`; `0.00` → `0,00`;
  `-11.42` → `-11,42`; `1234567.5` amount → `1 234 567,50`; quantity `0.5` → `0,5`; `2` → `2`.
- `src/lib/formatDate.test.ts`: `2026-01-05` → `05.01.2026`.
- `src/contexts/wizard/WizardReducer.test.ts`: step gating, limit with an explicit limit, stale results
  cleared on `ADD_FILES`, `TOGGLE_ENTERED` toggles.
- `src/contexts/language/LanguageReducer.test.ts`.
- `src/features/results/resultSections.test.ts` and `explain.test.ts`: run `prepare` + `compute` on the
  step 3a Revolut fixtures (`src/brokers/revolut/fixtures/account-statement.csv` + `pnl-usd.csv`), then:
  `app5.salePrice` value `213.91`; Part I has AAPL and MSFT blocks; `explainField(result, 'app5.salePrice')`
  starts with `salesCount {count: '1'}` and includes a `convertEur` line with `rate '1.1664'`,
  `rateDate '2026-01-05'`, and a `source` line with row `6`; the AAPL `costEur` explanation includes a
  `convertBgn` line with `rate '1.6794'` and `bgn '671.76'`.
- `src/features/results/exportCsv.test.ts`: header line and one known line
  (`Приложение 5 · Таблица 2;Код 508;Продажна цена;213.91`).
- `src/app/App.test.tsx` (replaces step 1's App test; keep its three cases, adapted): full flow — choose
  Revolut, upload the two fixture files (`userEvent.upload` with `File` objects), Next to Check (shows
  `check.allGood` after calculating), Next to Results: the value `213,91` is visible; clicking Copy (mock
  `navigator.clipboard.writeText`) changes the button to `✓ Въведено` and was called with `213.91`; the
  explanation panel shows "ред 6"; switching to "Приложение 8 · Част I" shows `AAPL`. A PDF upload shows the
  `file-is-pdf` text and Next is disabled.

## 6. Edge cases & don'ts

- No business logic in JSX: building rows, explanations, CSV and gating live in the pure modules/reducer.
- No hard-coded UI text; every string from `m`. Country names via `Intl.DisplayNames` only.
- No `Number()`/`parseFloat` on amounts, also not for display.
- No network requests, no `localStorage`/`sessionStorage` of files or results (privacy). Language choice is
  not persisted either.
- Do not build the plan chip, upsell box, paid badges, PDF download, or the "Разширен изглед" link.
- Keyboard and screen reader: real `<button>`s, `aria-pressed` on Copy/tick, `aria-current="step"` on the
  current step, labels on selects, visible focus. Text contrast ≥ 4.5:1.
- The page must work at 375px width (results columns stack; form rows wrap).
- Do not change engine, reader or pipeline behaviour. If the UI needs data the pipeline does not return,
  stop and ask.

## 7. Steps

1. Language context + move Header + AppProviders/App skeleton; delete old files; adapt the step 1 test.
   All tests pass.
2. `lib/` helpers + tests.
3. Wizard context + reducer tests; StepNav, WizardFooter.
4. Broker step, Upload step (+ `useUploadedFiles`), Check step (+ `useCalculation`, CountryForm, IssueList).
5. `resultSections`, `explain`, `exportCsv` + tests; Results step components and CSS.
6. App flow test; i18n texts complete in both languages.
7. Full verification; manual check in the browser at desktop width and 375px with the fixture files;
   commit `Add wizard UI for Revolut: broker, files, check, results` and push.

## 8. Verification

```
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
npm run preview   # then load the two fixture files in a browser
```

In the browser (`npm run preview`): the four steps work with the fixture files; values match the tests;
Copy marks a field; the explanation panel shows rates and file lines; the open-questions panel shows
"leva-cost-rounding"; EN switch translates every visible text; at 375px nothing overflows horizontally;
the network panel shows only same-origin requests (rate chunks load from the site itself).
