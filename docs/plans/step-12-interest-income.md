# Step 12: Interest income from brokers

## Goal

Today any interest in the tax year stops the calculation (`interest-not-supported`). The maintainer asked
(14 Dec 2026) that interest be read, calculated and explained like dividends. After this step:

- Trading 212 (`Interest on cash`, `Lending interest`) and IBKR (`Interest` section, credit interest, and the
  tax IBKR withholds on it) produce INTEREST events with the gross amount and the foreign tax withheld.
- The engine converts each payment to euro and fills **Appendix 6, Part I, code 603** (taxable interest,
  gross) and, where foreign tax was withheld, **Appendix 9, Part II** (tax credit per country).
- The results page shows both appendices (field view and declaration view), explains every number down to
  the file row, date and BNB rate, and lists the open questions involved.
- E*Trade: neither Gains & Losses nor Benefit History contains interest. The maintainer chose (14 Dec 2026) a
  new reader for the E*Trade file that has it; that reader waits for the maintainer to provide the file's
  layout and is **not part of this plan** (step 12b).
- Revolut: the account statement and P&L files the tool reads contain no interest (savings and Flexible Cash
  Funds are separate products with their own statements). No change; an unknown row type still stops the run.

## Tax rules (sources)

- Interest is income under чл. 35 ЗДДФЛ. Interest from a foreign payer is not taxed at source in Bulgaria; it
  is declared in the annual return, **Appendix 6, Part I, code 603**, at its gross amount, no expenses, tax 10%
  (чл. 48). Sources: finoro.bg/help/obligacii-danaci, finoro.bg/help/ibkr-danachna-deklaracia, taxmonkey.bg
  "taxes-financial-assets", NAP opinion summary on kik-info.com ("Облагаеми и за деклариране в приложение 6,
  код 603, са лихвите от банки извън ЕС/ЕИП и други лихви").
- **Exempt:** interest on deposits in banks established in the EU/EEA (чл. 13, ал. 1, т. 8 ЗДДФЛ) and interest
  on Bulgarian or EU/EEA bonds (т. 9). Brokers are not banks, so broker cash interest is taxable (open
  question `broker-interest-taxable`). No reader in this step produces bank-deposit or bond interest, so the
  engine needs no exemption branch yet (it comes with manual entry or a savings reader).
- **Foreign tax withheld** on interest is credited in **Appendix 9, Part II** (чл. 76): per country and
  income code, credit = min(foreign tax, Bulgarian tax on that income), Bulgarian tax = 10% of the gross.
  Columns (finoro): 8 = tax paid abroad, 9 = Bulgarian tax, 10 = allowed credit.
- **Conversion:** each payment at the BNB rate of its Sofia date (чл. 10, ал. 3), exactly like a dividend
  (`toEur`, `no-rate-day` applies).
- Income arises when interest is paid (credited), not accrued: IBKR's "Interest Accruals" section stays
  ignored.

## Decisions

1. INTEREST events carry `gross` (required, > 0, before foreign tax), `taxWithheld` (optional, ≥ 0, same
   currency as gross), an `instrument` that names the **payer** (not a security), and a new optional field
   `interestKind: 'broker-cash' | 'securities-lending'` (required on INTEREST in the tax year).
2. Payer instruments: Trading 212 `{ symbol: 'TRADING 212', name: 'Trading 212', kind: 'other' }`; IBKR
   `{ symbol: 'INTERACTIVE BROKERS', name: 'Interactive Brokers', kind: 'other' }`. Readers do not set a
   country (the legal entity depends on the user's account and is not in the file).
3. A payer country is needed only when foreign tax was withheld (Appendix 9 is per country). Then the existing
   country question flow asks for it (`instrumentsNeedingCountry`). Interest without withholding needs no
   country (Appendix 6 has none).
4. Appendix 6 shows **one** code-603 amount: the sum of all taxable interest in euro. Appendix 9 shows one row
   per payer country, only for interest with foreign tax > 0; its gross is the gross of those payments.
5. Rounding: each payment converted with `toEur` (as dividends); totals summed then `round2`. Bulgarian tax
   `round2(gross × 0.10)`.
6. Appendix 9 method code: `'1'` (ordinary tax credit), as in Appendix 8 Part III. Mark it
   `// CHECK WITH NAP PORTAL (Jan 2027)`: the form layout of Appendices 6 and 9 was taken from secondary
   sources, not the official template.
7. New open questions (registry + i18n, id-commented in code):
   - `broker-interest-taxable`: broker cash interest is taxable code 603 even when the broker places the cash
     in bank deposits or money-market funds. Default `taxable-603`. Alternatives: `exempt-eu-bank-deposit`
     (only where the user can show the money was an EU/EEA bank deposit in their name). Marked for every
     `broker-cash` item.
   - `lending-interest-code`: income from lending shares (T212 `Lending interest`, IBKR SYEP) declared as
     interest, code 603. Default `code-603`; alternative `code-606` (other income). Marked for every
     `securities-lending` item.
   - `interest-credit-cap`: the credit is capped only at the Bulgarian 10%, not at the treaty rate of the
     source country (IBKR may withhold 20% while a treaty allows less). Default `bulgarian-tax`; alternative
     `treaty-rate`. Marked for every item in an Appendix 9 row.
8. Remove `interest-not-supported` (issue code, i18n texts, test). INTEREST before the tax year stays ignored.

## Files

- `src/core/events.ts`: `interestKind` on BrokerEvent, `InterestKind` type.
- `src/core/issues.ts`: remove `interest-not-supported`; add `ibkr-interest-tax-unmatched` if needed (or
  reuse `ibkr-tax-unmatched` with params `{ symbol: '', date, amount }`; prefer a new code with clear text).
- `src/tax/bg/rules.ts`: `interestIncomeCode: '603'`, `interestTaxRate: '0.10'`, `interestCreditMethodCode: '1'`.
- `src/tax/bg/openQuestions.ts` (+ test): the three ids above.
- `src/tax/bg/results.ts`: `InterestItem`, `Appendix6Interest`, `InterestCreditRow`; on the ok result
  `appendix6: Appendix6Interest` and `appendix9Part2: InterestCreditRow[]`.
- `src/tax/bg/calculate.ts`: validation (`missingFields` case 'INTEREST': instrument, gross > 0 valid money,
  taxWithheld valid if present and same currency, interestKind present) for tax-year events only; walk:
  convert and collect; build both outputs; mark open questions; `requiredRates` already covers gross and
  taxWithheld.
- `src/pipeline/enrich.ts`: `instrumentsNeedingCountry` adds INTEREST in the tax year with taxWithheld > 0.
- `src/brokers/trading212/history.ts` (+ fixtures, tests): interest rows → INTEREST with gross from
  `Total`/`Currency (Total)` (or fixed header currency), withholding from `Withholding tax` columns when
  present and non-zero. Negative or unparsable total → `invalid-value`. Kind from the action.
- `src/brokers/ibkr/other.ts`, `dividends.ts`, `index.ts` (+ fixtures, tests): see "Patterns" below.
- `src/features/results/resultSections.ts`: section ids `'app6' | 'app9p2'` added in form order
  `app5, app6, app8p1, app8p3, app9p2`; field label keys `interestGross`, reuse `country`, `incomeCode`,
  `methodCode`, `gross`, `foreignTax`, `bgTax`, `allowedCredit`. `visibleSections`: app6 when there is at least
  one taxable interest item, app9p2 when it has rows.
- `src/features/results/declaration/declarationLayout.ts` (+ tests): page `app6` (form `2061`, appendix `6`,
  table "Part I", one row: code 603 and the amount) and page `app9` (form `2091`, appendix `9`, table
  "Part II", columns 1–10: №, country, income code, method code, gross, expenses (blank), taxable (computed =
  gross), tax abroad, Bulgarian tax, credit; total row of column 10). Widen the `id` unions. Page order 5, 6,
  8, 9.
- `src/features/results/explain.ts` (+ test): explanations for `app6.*` and `app9p2.*` fields, following the
  dividend explanation (each item: file, row, date, amount, rate, euro; then the sum, the 10%, the min).
- `src/features/results/beforeStartItems.ts` (+ test): Appendix 6 and 9 in the lists of appendices and main
  form Part III rows (`'6' | '9'` added to `illustrationRows`). If the main-form illustration cannot show rows 6
  and 9 without a redesign, list them in text only and say so in the PR.
- `src/features/results/FormMirror.tsx`, `fieldText.ts`, `exportCsv.ts`: headings for the new sections.
- `src/i18n/bg.ts`, `src/i18n/en.ts`: every new string (headings, field labels, declaration texts, open
  questions, explanation templates, new issue codes); delete `interest-not-supported`. Bulgarian first.
- Upload hints that mention interest (T212 hint) stay correct; check `brokerCards.ts` and the guide pages for
  any "interest is not supported" text and update it.

## Patterns to copy

- Dividend handling in `calculate.ts` (`dividendGroups`, `DividendItem`, `DividendRow`) for conversion,
  grouping and the credit; `app8Part3Table` for the Appendix 9 table; dividend explanation in `explain.ts`.
- IBKR: `readInterest` already splits credit (INTEREST) and debit (FEE). Change it to emit `gross` instead of
  `net`, and `interestKind` `'securities-lending'` when the description contains `SYEP` or
  `Securities Lent` (case-insensitive), else `'broker-cash'`. Withholding: `parseRows` in `dividends.ts` treats
  every Withholding Tax row as a dividend tax and fails on descriptions without an ISIN. Split the withholding
  rows first: a row whose description matches `/credit interest/i` (for example
  `Withholding @ 20% on Credit Interest for Mar-2026`) is interest tax; the rest go to `readDividends` as
  today. Sum interest tax per (currency, date); attach it to the INTEREST event(s) of the same currency and
  date (sum interest per (currency, date) too, one event per group, source = first row). Tax with no interest
  of that currency and date → blocking issue naming row, date, amount. Tax that sums positive → `invalid-value`.
- Country question: the `DIVIDEND && yearOf(date) === taxYear` branch in `instrumentsNeedingCountry`.

## Contracts

```ts
export type InterestKind = 'broker-cash' | 'securities-lending';

export interface InterestItem {
  eventId: string;
  source: SourceRef;
  date: string;
  payer: Instrument;
  kind: InterestKind;
  gross: Conversion;
  tax?: Conversion; // only when taxWithheld > 0
}

/** Appendix 6, Part I, code 603. */
export interface Appendix6Interest {
  code: '603';
  gross: FieldValue; // sum of taxable items' euro, 2 dp; contributors = event ids
  items: InterestItem[];
}

/** Appendix 9, Part II: one row per payer country, interest with foreign tax only. */
export interface InterestCreditRow {
  country: string;
  incomeCode: '603';
  methodCode: '1';
  gross: string;
  foreignTax: string;
  bgTax: string;
  allowedCredit: string; // all 2 dp
  items: InterestItem[];
}
```

Field ids: `app6.603.gross`; `app9p2.<country>.<field>`.

## Edge cases & don'ts

- Never use broker FX rates. T212's interest row has only `Total` in its own currency (the currency the
  interest was paid in); that is the interest as paid, converted at the BNB rate of its date (EUR stays EUR).
- Zero interest rows: skip silently only if exactly zero; negative credit interest → `invalid-value`.
- Interest after the tax year: existing `event-after-tax-year` warning.
- Interest tax in a different currency from the interest (T212) → blocking `invalid-value` on the withholding
  currency column.
- No floating point; decimals as strings.
- No real data in fixtures, tests, comments, commit messages or the PR (CLAUDE.md hard rule). Use made-up
  amounts like 0.12, 1.50.
- Keep the T212/IBKR "demo" labels.
- Do not touch Revolut or E*Trade readers.

## Steps

1. Core + rules + open questions + results types.
2. Engine (`calculate.ts`) with tests: taxable sum, conversion per payment date, Appendix 9 row with credit
   capped at 10% (withheld 20% case and withheld 5% case), country required with tax, interest before the tax
   year ignored, missing fields block, open questions marked.
3. Pipeline `instrumentsNeedingCountry` + test.
4. Trading 212 reader + fixture rows + tests.
5. IBKR reader + fixture rows (credit interest, withholding on credit interest, SYEP interest) + tests.
6. Results sections, declaration pages, explanations, before-you-start, CSV export, i18n bg/en + tests.
7. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Verification

- All checks green.
- Run the app (`npm run dev`) with the T212 and IBKR fixtures: results show Appendix 6 code 603 and, for IBKR
  with withholding, Appendix 9 Part II after the country question; the explanation panel lists each row.
- Screenshots at 1280 and 375 px with fixture data only.
