# Step 21: Facebook and Instagram payouts

Status: **21a built** (27 Dec 2026), for the maintainer's review. 21b is a draft. Two pull requests:

- **21a**: payouts typed in by hand, Appendix 3 and Appendix 6 code 606. Can start now.
- **21b**: a reader for Meta's payout download. **Waits for step 0** (the structure of a real download).

## Goal

A Bulgarian tax resident whom Meta pays for content (Content Monetization, Stars, Subscriptions, bonuses) enters the
payouts, says which kind of income they are, and sees what to type in the return: **Appendix 3, Part I** or
**Appendix 6, code 606**. Every number is traced to the payout, its date and the BNB rate.

The tool does **not** calculate social security, advance tax, VAT or Appendix 2. It tells the user that they exist.

## Tax rules (checked 27 Dec 2026)

### There is no single answer to "which appendix"

NAP says the treatment depends on the facts of each case, and its published answers differ:

| Kind of income                                       | Law (ЗДДФЛ)                 | Where                | Flat expenses            | Rate          |
| ---------------------------------------------------- | --------------------------- | -------------------- | ------------------------ | ------------- |
| Service, registered freelancer                       | чл. 29, ал. 1, т. 3         | Appendix 3, code 306 | 25%                      | 10%           |
| Service, one-off, no registration                    | чл. 29, ал. 1, т. 3         | Appendix 3, code 307 | 25%                      | 10%           |
| Copyright or licence fee                             | чл. 29, ал. 1, т. 2, б. "б" | Appendix 3, code 304 | 40%                      | 10%           |
| Income from ads shown on the profile                 | чл. 35, т. 6                | Appendix 6, code 606 | none                     | 10%           |
| Organised like a business, even without registration | чл. 26, ал. 7               | Appendix 2           | none, real expenses only | 15% of profit |

On 1,000 € received, before contributions, the tax is 75 €, 75 €, 60 € and 100 €; for the last row it depends on the
real expenses.

What NAP has said:

- **January 2026, about exactly this case** (an employee with a Facebook profile and a self-billing invoice from Meta
  Platforms Ireland) [1]. It lists all three treatments: Appendix 3 when the activity is not organised commercially,
  with 40% if the income is a copyright fee; Appendix 2 when it is; Appendix 6 for income from ads shown on the
  profile. It also says that income from the monetization program is "undoubtedly" tied to services for the platform,
  which points to Appendix 3. It does not say how to separate that from "income from ads".
- **22 March 2026, a YouTube channel** [2]: systematic, organised activity for profit is a trader's income, Appendix
  2, 15%, with contributions.
- **9 November 2022, YouTube ads paid by Google Ireland** [3]: чл. 35, т. 6, Appendix 6, no expenses, no
  contributions, when not tied to a business.
- **NAP brochure for influencers, 31 January 2025** [4]: ad income is чл. 35, т. 6 when irregular and a trader's income
  when regular; memberships and fan payments are usually copyright fees.

[2] and [3] were read as public summaries only; the full texts are behind a subscription. [1] was read in full, as
republished by an accounting firm without its reference number.

### Other rules

- **Date:** the income is acquired on the day the money is credited to the account (чл. 11), not on the invoice date
  [1]. Meta pays around the 21st for the month before [5], so December's earnings belong to the next tax year.
- **Euro amount:** BNB rate of that day (чл. 10, ал. 3), as for dividends.
- **Social security** [1]: a freelancer or a trader is self-insured: registration within 7 days of starting, monthly
  contributions by the 25th, and a final yearly settlement, also when the person has a job (up to the common monthly
  maximum). The minimum is about 172 € a month from 1 August 2026 (27.8% of 620.20 €; secondary source [6]).
- **VAT** [1]: the service to Meta Ireland is supplied in Ireland, so no Bulgarian VAT is charged, but registration
  under чл. 97а, ал. 2 ЗДДС is required **before** the first service, whatever the amount, with a sales ledger and a
  VIES declaration. From 1 January 2026 it is not required from someone registered for the EU small-business scheme
  in the other country (чл. 97а, ал. 6). The rule is about companies in another **member state**: some creators report
  invoices from Meta Platforms, Inc. (USA) [7], so the user must look at who issued theirs.
- **Advance tax:** 10% each quarter for the first three quarters, declared by чл. 55 (Appendix 3 income) [6][8].
- **Filing:** Appendices 3 and 6 by 30 April; Appendix 2 by 30 June [1].

## What Meta gives the creator

- **Payouts → Transactions → Earnings or Payouts → Download**, with a date range. It gives a **.zip** of reports [9].
  Meta does not document the format, the columns or the currency of the files inside.
- By email each month: an invoice for the period and, when money is paid, a **remittance statement** [5]. At least one
  creator describes them as PDF, in US dollars [7]. The tool refuses PDF (product rule 10).
- The "approximate earnings" in Insights are estimates [5] and must never be used.

That is why 21a does not need a file: a creator has at most about 12 payouts a year.

## Decisions

1. **The user chooses the kind of income; the tool never does.** The check step asks, with nothing preselected, and
   the calculation waits for the answer (`needs-input`). Each option says in one sentence when it fits, and the form
   links to the NAP brochure. New open question `creator-income-kind`, default `chosen-by-user` (as
   `crypto-trade-value`).
2. **One answer per monetization tool** (Content Monetization, Stars, Subscriptions, other), because NAP treats ads and
   fan payments differently.
3. **The business option gets no form fields.** The tool lists the payouts and says that Appendix 2 needs accounting
   and an accountant. A trader's income follows the accounting rules (ЗКПО), not the day of payment, so a total from
   this list must not look like something to type in. The rest of the results are shown as usual.
4. **Appendix 3 stops at row 6** (total taxable income). Rows 7 to 10 (contributions and the tax base) are left blank
   with a note: contributions depend on what the user paid and on their other income. The same goes for advance tax in
   Part II.
5. **Amount:** what Meta paid, in Meta's currency, before any fee of the bank or PayPal and before their currency
   exchange. New open question `payout-amount`, default `payer-amount`, alternative `amount-received`.
6. **Date:** the day the money reached the bank or PayPal account. The form says so next to the field.
7. **Foreign tax withheld is not supported.** The form has the required field "tax withheld, 0 if none"; a value above
   zero is refused with a message (`payoutTaxNotSupported`), and the entry stores `taxWithheld: '0'`. Nothing public confirms that Meta withholds tax from Bulgarian creators, and the credit (Appendix 9) for
   income with flat expenses needs its own research.
8. **The event has no `instrument`.** A payer called `META` would be mixed with Meta Platforms shares, which are matched
   by ticker. `PAYOUT` gets its own `payout` field.
9. **Only Meta for now**, but nothing in the engine names it, so YouTube or TikTok can follow as other payers.
10. **No new broker card in 21a.** The text of the manual entry card mentions Facebook payouts.
11. **Outside the tax year:** a payout dated before 1 January (`beforeTaxYear`) or after 31 December
    (`afterTaxYear`) of the tax year is refused in the form. The engine backstop ignores an earlier one (like
    interest), warns about a later one, and blocks a tax-year payout without a kind, without a positive amount or with
    tax withheld.
12. **The payer is the text `Meta`.** The answers are put on the events by the pipeline; while a tool with payouts has
    no answer the outcome is `needs-input`. The question stays on screen and can be changed.
13. **Rounding:** the euro amounts are added in full and the total is rounded; row 4 = rounded row 3 × rate, row 5 =
    row 3 − row 4, row 6 = sum of row 5.
14. **Only payouts:** when everything is `business` there is no form section, no view switch and no CSV download; the
    list, the checklist and the open questions remain.
15. **Appendix 3 per group, as on the form:** row 1 is per code; rows 3 to 5 add the codes with the same flat expenses
    (306 and 307) before the 25% is taken. Row 2 is left blank with a note that the tool does not fill it in. The row
    descriptions are our own short words.

## Files (21a, in implementation order)

- `src/core/events.ts`: event type `PAYOUT`, field `payout`.
- `src/core/openQuestionUse.ts`, `src/tax/bg/openQuestions.ts` (+ test): the two ids.
- `src/tax/bg/rules.ts`: codes and expense rates.
- `src/tax/bg/results.ts`, `validate.ts`, `walk/income.ts`, `walk/context.ts`, `appendices.ts`, `calculate.ts` (+ tests).
- `src/brokers/manual/`: `types.ts`, `validate.ts`, `toEvents.ts`, `serialize.ts` (+ test): entry kind `payout`.
- `src/pipeline/payouts.ts` (+ test), `types.ts`, `compute.ts`: questions, answers, uses.
- `src/contexts/wizard/`: action and reducer case for the answer; `savedAnswers.ts` accepts `payoutKinds`.
- `src/features/check/PayoutKindForm.tsx`, `CheckStep.tsx`, `useCalculation.ts`.
- `src/features/manualEntry/`: form and table for the new kind.
- `src/lib/resultSections.ts`: section `app3` before `app5`; a 606 block in `app6`.
- `src/features/results/`: `declaration/declarationLayout.ts` (form 2031, Appendix 3), `explain.ts`,
  `beforeStartItems.ts`, and `PayoutSummary.tsx` for decision 3.
- `src/i18n/bg.ts`, `src/i18n/en.ts`; `CHANGELOG.md`; `README.md`; `CLAUDE.md` (appendices, open questions).

## Patterns to copy

- Entry without the common security fields: `ManualSplit`.
- Question that must be answered: `src/pipeline/transfers.ts` and `src/features/check/TransferForm.tsx`, but with no
  preselected option.
- Income conversion and total: `interest()` in `walk/income.ts` and `buildAppendix6`.
- Information block without form fields: `src/features/results/CryptoSummary.tsx`.

## Contracts

```ts
// core/events.ts
export type PayoutTool = 'content-monetization' | 'stars' | 'subscriptions' | 'other';
export type PayoutKind = 'freelance' | 'contract' | 'copyright' | 'ads' | 'business';
// on BrokerEvent; `gross` is what the payer paid
payout?: { payer: string; tool: PayoutTool; kind?: PayoutKind }; // kind: set by the pipeline from the user's answer

// brokers/manual/types.ts
export interface ManualPayout {
  id: string;
  kind: 'payout';
  tool: PayoutTool;
  date: string; // the day the money was credited
  currency: string;
  amount: string;
  taxWithheld: '0'; // anything else is refused
}

// pipeline/types.ts: UserAnswers
payoutKinds?: Record<string, PayoutKind>; // PayoutTool -> answer

// tax/bg/results.ts
export interface PayoutItem {
  eventId: string;
  source: SourceRef;
  date: string;
  payer: string;
  tool: PayoutTool;
  gross: Conversion;
}
export interface Appendix3Code {
  code: '304' | '306' | '307';
  gross: FieldValue; // row 1
  items: PayoutItem[];
}
export interface Appendix3Group {
  id: '40' | '25';
  expenseRate: string; // '0.40' or '0.25'
  codes: Appendix3Code[]; // only codes with payouts, in code order
  gross: string; // row 3 = the sum of row 1
  expenses: string; // row 4 = round2(row 3 × rate)
  taxable: string; // row 5 = row 3 − row 4
}
// on the ok result
appendix3: Appendix3Group[]; // only groups with payouts, 40% first
appendix3Total: string; // row 6
appendix6Other: { code: '606'; gross: FieldValue; items: PayoutItem[] };
businessPayouts: PayoutItem[]; // decision 3
```

Field ids: `app3.<code>.gross`, `app3.<40|25>.gross`, `app3.<40|25>.expenses`, `app3.<40|25>.taxable`, `app3.total`,
`app6.606.gross`.

The layout of Appendix 3 comes from the form for 2019 [10]: Part I has three pairs of columns, code and amount: 3 and 4
(60%), 5 and 6 (40%), 7 and 8 (25%). Row 1 has a line per code; rows 2 to 5 have **one amount per pair**. It has rows 1 to 10; Part III lists the payers for codes 304 and 307. Mark it
`// CHECK WITH NAP PORTAL (Jan 2027)`, as Appendices 6 and 9. **Open until then:** where Part III puts a foreign payer
without a Bulgarian company number.

## Tests (expected values are the specification)

Made-up payouts: 500.00 USD on 2026-01-12 (rate 1.1692 → 427.64 €) and 300.00 USD on 2026-01-09 (1.1642 → 257.69 €).
Total **685.33 €**.

| Kind                                | Expenses                                     | Taxable |
| ----------------------------------- | -------------------------------------------- | ------- |
| `freelance` (306), `contract` (307) | 171.33                                       | 514.00  |
| `copyright` (304)                   | 274.13                                       | 411.20  |
| `ads` (606)                         | none                                         | 685.33  |
| `business`                          | no fields; both payouts in `businessPayouts` |         |

Also: no answer → `needs-input`; codes 304 and 306 → two groups and row 6 as their sum; 306 and 307 → one group;
interest (603) and payouts (606) together → two rows in Appendix 6; Meta shares and Meta payouts together → the holding
is unchanged; tax withheld → entry refused; a date before or after the tax year → entry refused; an entry file saved
before this step still loads.

## Edge cases & don'ts

- Never suggest a kind of income from the amount or the number of payouts.
- Never say "no contributions are due" or "no VAT registration is needed", for any option.
- A payout dated outside the tax year is refused with a message, not dropped.
- If the user has other Appendix 3 income (a civil contract), the amounts must be added together in the return. Say so
  in "Before you start", next to the existing note about other income.
- "Before you start" also gets the social security, VAT and advance tax notes, each marked as not calculated.
- `business` changes the filing deadline (30 June) and is mentioned there.
- No real payout, page name or invoice number in tests, screenshots or PR text.

## Steps

**21a**

1. Event, rules, open questions, engine and its tests.
2. Manual entry kind and its tests.
3. Pipeline question, saved answer, check step form.
4. Results: sections, declaration page, explanations, "before you start", business summary, CSV.
5. Texts in both languages, changelog, README, CLAUDE.md.

**21b**

0. The maintainer (or a creator who agrees to help) downloads Payouts and Earnings from Meta. Only the structure is
   read, locally: file names in the zip, format, headers, date format and zone, currency, statuses. This plan is then
   updated.
1. Reader `src/brokers/meta/` for the payouts file. The zip is opened with `fflate`, already a dependency.
2. Meta's file has the day of payment, not the day the money arrived. Payouts near 31 December ask the user for the
   date.
3. The same payout both typed in and in the file stops the calculation.
4. A card "Facebook / Instagram" on the first step, marked "Демо".

**Later:** a guide page `nasoki/facebook-dohodi/`, once 21a is live.

## Verification

`npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run e2e`, `npm run build`. In the app: enter
the two payouts, go through every kind of income, and check the results at 1280 and 375 px.

## Sources

1. NAP opinion, January 2026, republished in full: https://alhathaway.net/2026/11/05/facebook-meta-content-income-vat-bulgaria/
2. NAP opinion, 22.03.2026 (summary): https://kik-info.com/stanovishta-na-nap/494394f1cbd335cc4c29000d2e64fd69
3. NAP opinion, 09.11.2022 (summary): https://kik-info.com/stanovishta-na-nap/722cfa7d45bb84285f4860042d19946c
4. NAP brochure "Професия инфлуенсър", 31.01.2025, copy at https://lukovit-news.com/wp-content/uploads/2025/02/influensari_danaczi-i-osiguryavane_31.01.2025.pdf
   (NAP's site has a newer version with euro amounts that could not be read automatically; compare before 21a ships)
5. Meta, About payouts on Facebook: https://www.facebook.com/business/help/194187525195870
6. Contributions, codes 306 and чл. 55 (secondary): https://www.taxmonkey.bg/freelancing-bulgaria/ ; codes 304, 306 and
   307 (secondary): https://blog.nula.bg/danuci-ot-avtorski-prava/
7. A creator's record of Meta statements: https://alper.ae/meta-payout-record/
8. Advance tax: https://kik-info.com/danatsi/naruchnik-zddfl/v/2026/FISH-IV.2.php
9. Meta, Download payout and earnings reports: https://www.facebook.com/business/help/312591017230505
10. Appendix 3, form 2031 for 2019: https://www.24chasa.bg/Media/2022/08/01/a7402a5f-35cf-496a-b907-0c3eb9df5f4f.pdf
