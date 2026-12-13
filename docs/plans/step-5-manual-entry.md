# Step 5 — Manual entry for holdings without a broker file

## 1. Goal

Let the user type in what no file covers: a purchase lot (e.g. a DSK-held Luxembourg fund, or Broadcom shares
whose cost came from the VMware exchange), a sale, or a foreign dividend. Manual entries become ordinary
broker-neutral events, so the engine treats them exactly like file rows. Implements delivery step 5 in
`CLAUDE.md`.

## 2. Decisions

- **A manual "broker" in the engine layer:** `src/brokers/manual/` turns entries into `BrokerEvent`s
  (`source.broker = 'manual'`). It is not a file reader and is not in the file registry. Manual entry never
  counts toward `freeTierBrokerLimit`.
- **Three entry kinds:**
  - `lot` → `BUY` (date, quantity, total cost incl. fees, currency). Used for funds without a file and for a
    cost the user decided with an accountant (open question `vmware-broadcom-exchange`).
  - `sale` → `SELL` (date, quantity, proceeds after fees, currency).
  - `dividend` → `DIVIDEND` (date, gross, tax withheld, currency).
- **Instrument fields on every entry:** `label` (ticker or short name, required, used as the symbol), `name`
  (optional), `isin` (optional, validated `^[A-Z]{2}[A-Z0-9]{9}[0-9]$`), `country` (required, ISO alpha-2 from
  the country list), `kind`: `share` | `etf` | `fund` (contractual fund — not declared in Appendix 8 Part I;
  the form explains this next to the choice).
- **Validation is pure** (`validateManualEntry`) and returns field errors as i18n keys; the form shows them
  inline and does not add an invalid entry. Amount and quantity inputs accept `123`, `123.45` or `123,45`
  (normalised to a dot); no thousands separators. Dates: `<input type="date">`, must be on or before 31
  December of the tax year. Quantity and amounts > 0; tax withheld ≥ 0 and ≤ gross.
- **Currencies offered:** EUR, BGN and the 15 currencies shipped in `src/rates/data` (read the folder names
  at build time via `import.meta.glob` keys, so the list follows the data).
- **Pipeline:** `prepare(files, taxYear, manualEntries = [])` adds the manual events and instruments (with
  their countries) to `PreparedInput`. Nothing else in the pipeline changes.
- **State:** manual entries live in the wizard context (`manualEntries`), not persisted (privacy). So typing is
  not lost, the user can **save entries to a JSON file and load them back** (local file download/upload,
  format version 1). Loading validates every entry; any invalid entry rejects the whole file with a message.
- **UI:**
  - Broker step: the "Ръчно въвеждане" card becomes selectable (no "Скоро").
  - Files step: the button "+ Ръчно въвеждане на актив без файл" (from the design) opens the manual entry
    panel below the file list; it is also shown open when "Ръчно въвеждане" was selected in step 1. A user may
    continue with only manual entries and no files.
  - The panel: a kind switch (Покупка / Продажба / Дивидент), the form, and a table of entries with Edit and
    Remove. Buttons "Запази въведените данни" / "Зареди от файл".
  - Results: explanation `source` lines for manual events read "Ръчно въведено, запис {n}".
- **Step gating:** step 2 → Next is enabled when there is at least one recognized file **or** at least one
  manual entry, and no blocking issue.

## 3. Files (in implementation order)

1. `src/brokers/manual/types.ts`
2. `src/brokers/manual/validate.ts`
3. `src/brokers/manual/toEvents.ts`
4. `src/brokers/manual/serialize.ts` (JSON save/load)
5. `src/brokers/manual/index.ts`
6. `src/rates/currencies.ts` (`shippedCurrencies` from the data folder names)
7. `src/pipeline/prepare.ts` (accept `manualEntries`), `src/pipeline/types.ts` if needed
8. `src/contexts/wizard/WizardActionTypes.ts`, `WizardReducer.ts`, `useWizardContext.ts` (manual entries)
9. `src/features/upload/useUploadedFiles.ts` (pass entries to `prepare`)
10. `src/features/manualEntry/ManualEntryPanel.tsx`, `ManualEntryForm.tsx`, `ManualEntryTable.tsx`,
    `useManualEntryForm.ts`, `manualEntry.css`
11. `src/features/upload/UploadStep.tsx`, `src/features/brokerPick/BrokerPickStep.tsx`
12. `src/features/results/explain.ts` (`manualSource` line)
13. `src/i18n/bg.ts`, `src/i18n/en.ts`
14. Tests (Contracts)

## 4. Patterns to copy

- Pure module + test: `src/brokers/revolut/accountStatement.ts` / `revolut.test.ts`.
- Feature folder and hook: `src/features/upload/` (`UploadStep.tsx` + `useUploadedFiles.ts`).
- Reducer actions and tests: `src/contexts/wizard/WizardReducer.ts` / `.test.ts`.
- File download: `src/lib/download.ts`; file reading: `src/lib/readFile.ts`.

## 5. Contracts

```ts
// src/brokers/manual/types.ts
export type ManualKind = 'lot' | 'sale' | 'dividend';
export type ManualInstrumentKind = 'share' | 'etf' | 'fund';
export interface ManualEntryBase {
  id: string;                    // crypto.randomUUID()
  kind: ManualKind;
  label: string;                 // trimmed, upper-cased when used as symbol
  name?: string;
  isin?: string;
  country: string;               // ISO alpha-2
  instrumentKind: ManualInstrumentKind;
  date: string;                  // YYYY-MM-DD
  currency: string;
}
export interface ManualLot extends ManualEntryBase { kind: 'lot'; quantity: string; totalCost: string }
export interface ManualSale extends ManualEntryBase { kind: 'sale'; quantity: string; proceeds: string }
export interface ManualDividend extends ManualEntryBase { kind: 'dividend'; gross: string; taxWithheld: string }
export type ManualEntry = ManualLot | ManualSale | ManualDividend;

// validate.ts — draft values come straight from the form inputs (strings)
export type ManualDraft = Partial<Record<keyof ManualLot | keyof ManualSale | keyof ManualDividend, string>> & { kind: ManualKind };
export type ManualFieldError = { field: string; key: 'required' | 'invalidNumber' | 'mustBePositive' | 'taxAboveGross' | 'invalidIsin' | 'invalidDate' | 'afterTaxYear' | 'unknownCurrency' | 'unknownCountry' };
export function validateManualEntry(draft: ManualDraft, taxYear: number, id: string): { entry: ManualEntry } | { errors: ManualFieldError[] };

// toEvents.ts
export function manualToEvents(entries: ManualEntry[]): { events: BrokerEvent[]; instruments: Instrument[] };
// event id `manual:<entry.id>`, source { broker: 'manual', file: '', row: <1-based index in entries> }
// instrument { symbol: label.toUpperCase(), name, isin, country, kind: instrumentKind }
// lot → BUY { quantity, gross: { amount: totalCost, currency } }
// sale → SELL { quantity, gross: { amount: proceeds, currency } }
// dividend → DIVIDEND { gross, taxWithheld, net: gross − tax }
// time = date (date-only)

// serialize.ts
export function entriesToJson(entries: ManualEntry[]): string;            // { "format": "statementtotax-manual", "version": 1, "entries": [...] }, 2-space
export function entriesFromJson(text: string, taxYear: number): { entries: ManualEntry[] } | { error: 'invalidFile' | 'unsupportedVersion' | 'invalidEntry'; index?: number };
// re-validates each entry with validateManualEntry (new ids are generated)

// src/rates/currencies.ts
export const shippedCurrencies: readonly string[]; // e.g. ['AUD', 'CAD', …, 'USD'] sorted
export const manualCurrencies: readonly string[];  // ['EUR', 'BGN', ...shippedCurrencies]

// pipeline
export function prepare(files: InputFile[], taxYear: number, manualEntries?: ManualEntry[]): PreparedInput;

// wizard
| { type: 'ADD_MANUAL_ENTRY'; entry: ManualEntry }
| { type: 'UPDATE_MANUAL_ENTRY'; entry: ManualEntry }
| { type: 'REMOVE_MANUAL_ENTRY'; id: string }
| { type: 'SET_MANUAL_ENTRIES'; entries: ManualEntry[] }   // after loading a JSON file
// state.manualEntries: ManualEntry[]; each action clears stale results like ADD_FILES does.
// named actions: addManualEntry, updateManualEntry, removeManualEntry, setManualEntries
```

### i18n (Bulgarian; translate to English)

```ts
manualEntry: {
  open: '+ Ръчно въвеждане на актив без файл',
  title: 'Ръчно въвеждане',
  lead: 'За активи, за които нямате файл от брокер: например фондове, държани чрез ДСК, или акции, чиято цена на придобиване сте определили с данъчен консултант.',
  kinds: { lot: 'Покупка', sale: 'Продажба', dividend: 'Дивидент' },
  fields: {
    label: 'Тикер или кратко име', name: 'Пълно наименование (по желание)', isin: 'ISIN (по желание)',
    country: 'Държава на издателя', instrumentKind: 'Вид', date: 'Дата', currency: 'Валута',
    quantity: 'Брой', totalCost: 'Обща цена на придобиване, вкл. такси', proceeds: 'Сума от продажбата, след такси',
    gross: 'Брутен дивидент', taxWithheld: 'Удържан данък в чужбина',
  },
  instrumentKinds: { share: 'Акции (вкл. фондове SICAV)', etf: 'Борсово търгуван фонд (ETF)', fund: 'Договорен фонд (не се декларира в Приложение 8, Част I)' },
  add: 'Добави', save: 'Запази промените', cancel: 'Откажи', edit: 'Редактирай', remove: 'Премахни',
  empty: 'Още няма въведени записи.',
  saveFile: 'Запази въведените данни във файл', loadFile: 'Зареди от файл',
  loadErrors: { invalidFile: 'Файлът не е запис от StatementToTax.', unsupportedVersion: 'Файлът е от по-нова версия на инструмента.', invalidEntry: 'Запис {index} във файла е невалиден.' },
  errors: {
    required: 'Задължително поле.', invalidNumber: 'Въведете число, напр. 123,45.', mustBePositive: 'Трябва да е по-голямо от нула.',
    taxAboveGross: 'Данъкът не може да е по-голям от брутния дивидент.', invalidIsin: 'Невалиден ISIN (12 знака, напр. US0378331005).',
    invalidDate: 'Невалидна дата.', afterTaxYear: 'Датата е след края на данъчната година.',
    unknownCurrency: 'Изберете валута от списъка.', unknownCountry: 'Изберете държава от списъка.',
  },
  vmwareHint: 'Акции на Broadcom от замяната с VMware: въведете ги като покупка с датата и цената, които сте определили с данъчен консултант.',
},
explain: { manualSource: 'Ръчно въведено, запис {row}' },
```

The broker card for manual entry uses the existing `brokers.manual` texts.

### Tests (expected values are the specification)

- `validate.test.ts`: a valid lot (`label ' dsk1 '`, country `LU`, `quantity '10'`, `totalCost '1234,50'`, EUR,
  2025-03-14) → entry with `totalCost '1234.50'`, label `'dsk1'` kept as typed (trimmed); missing country →
  `unknownCountry`; `quantity '0'` → `mustBePositive`; `'1.234,50'` → `invalidNumber`; date `2027-01-02`
  (taxYear 2026) → `afterTaxYear`; ISIN `US037833100` → `invalidIsin`; dividend tax 3 > gross 2 →
  `taxAboveGross`; currency `XYZ` → `unknownCurrency`.
- `toEvents.test.ts`: lot → BUY `manual:<id>` symbol `DSK1`, gross `1234.50 EUR`, time `2025-03-14`,
  source row 1; dividend gross 10 tax 1.5 → net `8.5`.
- `serialize.test.ts`: round trip keeps all values (new ids); wrong `format` → `invalidFile`; `version 2` →
  `unsupportedVersion`; second entry invalid → `invalidEntry` index 2.
- `pipeline.test.ts` (extend): manual only — lot `ACME` (US, share) 10 @ total 1000 USD on 2026-01-05 and sale
  4 for 480 USD on 2026-01-12 → `compute` ok; Appendix 5 sale price **410.54** (480 ÷ 1.1692), cost
  **342.94** (1000 ÷ 1.1664 × 4 ÷ 10), profit **67.60**; Part I ACME qty **6**, cost USD **600.00**, EUR
  **514.40**; no `needs-input` (country known).
- Manual `fund` lot held on 31 December → not in Part I.
- `WizardReducer.test.ts` (extend): add/update/remove/set entries clear stale results; step 2 Next enabled
  with only a manual entry.
- `App.test.tsx` (extend): choose "Ръчно въвеждане", add the ACME lot and sale through the form, go to Results,
  see `410,54`; the explanation panel shows "Ръчно въведено, запис 2".

## 6. Edge cases & don'ts

- Do not persist entries in `localStorage`/`sessionStorage`; only the explicit JSON file.
- Do not derive a country from the ISIN or currency.
- A manual SELL with no prior holding still goes through the engine's `holding-negative` check (do not
  bypass it).
- Never use `Number()` for amounts; validate with regex and pass strings.
- Do not change engine behaviour.
- The form must be usable by keyboard, every input has a `<label>`, errors are linked with
  `aria-describedby`, and it works at 375px.

## 7. Steps

1. `types`, `validate`, `toEvents`, `serialize`, `currencies` + tests. Passes.
2. Pipeline `prepare` with manual entries + extended pipeline test. Passes.
3. Wizard actions + reducer tests.
4. Manual entry feature UI; Upload and Broker step changes; explain `manualSource`.
5. i18n both languages; App flow test.
6. Verification; browser check at 1280px and 375px (screenshots to
   `C:\Users\kalli\AppData\Local\Temp\claude\s\025251257416\scratchpad\shots\step5-*`); commit
   `Add manual entry for holdings without a broker file`; push.

## 8. Verification

```
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
```

Browser (`npm run preview`): add the ACME lot and sale by hand, check the Results values and explanation,
save entries to a file, reload the page, load the file back, and get the same results.
