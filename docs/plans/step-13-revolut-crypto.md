# Step 13: Crypto from Revolut (sales, swaps, rewards, holdings)

Status: **decisions settled by the maintainer** (16 Dec 2026). The file format was checked against the maintainer's
export (structure only, see "Format"). Still to confirm in the app: the Bulgarian menu labels and the time zone.

## Goal

A user who buys and sells crypto in the Revolut app uploads Revolut's **crypto account statement** next to
their stock files and sees:

- **Appendix 5, Table 2, code 5082** filled for the tax year: totals of sale prices, acquisition costs, gains
  and losses from crypto sales and swaps, explained down to the file row, date and BNB rate.
- The shared taxable result: code 508 (shares, ETFs) and code 5082 (crypto) are one tax base, 10% on
  (all gains − all losses) × 90%, so a crypto loss reduces tax on share gains and the other way round.
- A **crypto holdings on 31 December** summary (quantity and average cost in euro per coin), shown as
  information, not as a form field, because the return has no place for it today (see "Holdings" below).
- A clear stop for anything the tool cannot decide alone (transfers to or from outside wallets, rewards
  without a decided treatment, unknown row types).

## Tax rules (sources)

All sources are secondary (advisers and tax-tool vendors). No NAP opinion on Revolut crypto specifically was
found. Re-check against the official 2026 return template when NAP publishes it (January 2027).

- **Where:** sales and swaps of crypto are declared in **Appendix 5, Table 2, code 5082**, same columns as
  code 508 (sale price, acquisition cost, profit, loss). Legal basis чл. 33, ал. 3 ЗДДФЛ ("други финансови
  активи"; since 4 July 2025 the law says "криптоактиви" instead of "виртуални валути", treatment unchanged).
  Sources: finoro.bg/help/kripto-danaci, finoro.bg/help/prilozhenie-5, taxmonkey.bg/crypto-taxes.
- **Rate:** 10% on 90% of the net positive result of code 508 + code 5082 together (чл. 33, ал. 3, чл. 48).
  Losses are not carried to other years. Same as the existing engine.
- **Cost method:** weighted average per coin (чл. 33, ал. 4), across every wallet and exchange the user holds
  the coin in. The statute speaks of assets "issued by one person"; crypto mostly has no issuer, so advisers
  apply the rule by analogy. Not FIFO. Same engine as shares.
- **Crypto to crypto swap:** taxable. The coin given up is sold for the euro value of the coin received on
  that date; that value becomes the cost of the coin received (чл. 33, ал. 5 and 6). Both advisers agree.
- **Stablecoins (USDC, USDT, EURC...):** crypto like any other. Selling BTC for USDC is a BTC sale; selling
  USDC for euro is a USDC sale (usually a small gain or loss from the USD/EUR move).
- **Fees:** the law is silent. Common practice, and the tool's existing rule: purchase fees add to cost, sale
  fees reduce the sale price (open question `sale-fees`, already in the registry).
- **Conversion:** each amount at the BNB rate of the euro against the statement's fiat currency on the Sofia
  date of the row; pre-2026 rows via leva and 1.95583. Exactly the existing `toEur`. The tool never uses a
  crypto price from anywhere except the user's file.
- **Staking, "Earn", "Learn" rewards, airdrops:** **unsettled.** Two published views:
  - (a) income when received, 10% of the gross euro value, Appendix 6 (code 606 "other income" for staking and
    airdrops); that value becomes the coin's cost (FinOro).
  - (b) not income when received; the coins enter with cost 0 and are taxed only when sold (Tax Monkey).
    → new open question `crypto-rewards`.
- **Holdings on 31 December:** both advisers say crypto holdings are **not declared** in the annual return
  today. Appendix 8 Part I is for shares and units in foreign entities, and crypto is not that. What changes in
  2026 is the **reporting by the provider**: under DAC8 (Directive (EU) 2023/2226), from 1 January 2026
  crypto providers such as Revolut report each user's sales, swaps, transfers and year-end balances; first
  reports are due 31 January 2027 and the first exchange between EU tax authorities is 30 September 2027
  (innovires.com DAC8 guide). So NAP will be able to compare the user's code 5082 with Revolut's data.
  → new open question `crypto-holdings-declaration` (default: not declared, shown as information only).
- **Business activity risk:** very frequent trading could be treated as business income (чл. 26, ал. 7). NAP
  no longer uses a fixed trade count (DOPOP Plovdiv opinion 54-30-540/26.01.2026, via taxmonkey.bg). The tool
  does not decide this; the results page mentions it in the disclaimer area when crypto is present.

## The Revolut file

### How to export it (draft user instructions, to confirm in the app)

Revolut's own help page (help.revolut.com, "Download a cryptocurrency statement") gives only the app route and
names no menu labels beyond these: Crypto (bottom menu) → More → Documents → choose the document type, choose a
timeframe, Generate. It says nothing about formats or the web app. Guides from tax-tool vendors (Koinly,
CryptoImpuestos, Blockpit, 2026) add the rest and agree on: document **Account statement**, format **Excel**
(not PDF), period **all time**. CryptoImpuestos also describes a second route, through the profile:
Documents and statements → Crypto → Account statement.

Draft text for the app's Revolut help (`brokers.revolut.howTo`) and the guide page, Bulgarian first:

1. В приложението Revolut отворете **Крипто** (долното меню) → **Още** (…) → **Документи**.
   (Друг път: профилът ви горе вляво → Документи и извлечения → Крипто.)
2. Изберете **Извлечение по сметка** (Account statement), формат **CSV** (не PDF).
3. За период изберете **За целия период** (от първата ви покупка на крипто), не само данъчната година:
   средната цена на всяка монета зависи от всички покупки досега.
4. Натиснете **Генериране**, изтеглете файла и го качете тук, без да го отваряте и редактирате.

The maintainer's export (16 Dec 2026) is a CSV, so the reader reads CSV only. **MAINTAINER, still to confirm
in your app:** the exact Bulgarian menu labels (the bold labels above are translations), the name of the "all
time" period, and whether the web app (app.revolut.com) has the same option.

**When the instructions go live:** together with the reader, in the Revolut upload help and in a new guide page
`nasoki/revolut-kripto/` (linked from `nasoki/index.html` and the existing Revolut guide). Publishing them
before the tool can read the file would send users to download a file it refuses.

### Format, checked against the maintainer's export (16 Dec 2026)

The maintainer exported a real statement (values edited by them) and it was read outside the repo. Only its
structure is recorded here; fixtures are made up.

- **CSV**, UTF-8, comma-separated, header exactly `Symbol,Type,Quantity,Price,Value,Fees,Date`. One row per
  event. (The Excel option was not checked; the reader takes the CSV.)
- **`Type` values seen:** `Buy`, `Sell`, `Staking reward`. No transfer rows in this export, so their spelling is
  still unknown; any other `Type` stops the run.
- **Amounts** carry the currency of the user's Revolut base currency **at the time of the row**, in two styles:
  ISO code after the number with comma thousands separators (`1,234.56 BGN`) and symbol before it (`€12.34`).
  Older rows are in leva, newer ones in euro, in the same file. Leva rows feed the existing leva path (1.95583,
  `leva-cost-rounding`); no BNB rate is needed for them. Any other currency or style stops the run.
- **`Quantity`** has up to 8 decimals, no thousands separators seen. `Quantity × Price` matches `Value` only to
  rounding, so the reader uses **`Value`** as the gross and never recomputes it.
- **`Fees`** is a separate amount in the same currency as `Value`; it can be `0`. **The fee is on top of
  `Value`** (checked 16 Dec 2026 on an unedited row: `Quantity × Price` matches `Value` to the rounding of
  `Price`, and `Fees` is a percentage of `Value`, not part of it). So a buy costs `Value` + `Fees` and a sell
  brings `Value` − `Fees`, which is exactly BUY/SELL `gross` = `Value`, `fees` = `Fees`.
- **`Date`** looks like `May 3, 2024, 4:05:06 PM`, with a narrow no-break space (U+202F) before AM/PM and **no
  time zone**. Parse with an explicit month-name table, never `Date.parse`.
- **Rows are not in date order** (they appear grouped by type). The reader sorts by date, keeping file order for
  equal times, and every event keeps its file row number.
- **`Staking reward` rows have no `Price`, `Value` or `Fees`.** The file gives only the quantity received, so
  the tool cannot know the euro value on receipt (and never fetches a price). See decision 6.
- **Token migration:** a `Buy` of a new ticker and a `Sell` of the old one at the **same second**, with zero fees
  and roughly equal values, appear where a coin was renamed and migrated by its project. The file does not mark
  it. See decision 10.

## Decisions

1. **New reader** `src/brokers/revolut/cryptoStatement.ts`, registered as a third Revolut file type. Detection by
   exact header. Readers never apply tax rules (product rule 4).
2. **Instrument:** `{ symbol: 'CRYPTO:<coin>', name: <coin>, kind: 'crypto' }`. The `CRYPTO:` prefix keeps a coin
   apart from a share with the same ticker (e.g. a `BTC` trust). No country (crypto has none; Appendix 5
   needs none). The same coin from another future reader (Binance, Kraken) uses the same key so the weighted
   average spans all of them.
3. **Row mapping:**
   | Revolut `Type`                                | Event                                             | Notes                                                                          |
   | --------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------ |
   | `Buy`                                         | BUY                                               | gross = `Value`, fees = `Fees`                                                 |
   | `Sell`                                        | SELL                                              | gross = `Value`, fees = `Fees`                                                 |
   | swap/exchange (if the file has it as one row) | SELL of the coin given + BUY of the coin received | both valued at the fiat `Value` of the row; if the file has two rows, map each |
   | `Send`                                        | TRANSFER_OUT                                      | no tax; listed on the results page, see 5                                      |
   | receive / deposit                             | stop until the user enters the cost               | see 5                                                                          |
   | staking, reward, Learn                        | `REWARD` (new event type)                         | see 6                                                                          |
   | anything else                                 | stop the run                                      | row number and the `Type` text                                                 |
4. **Engine:** `kind: 'crypto'` sales go to a **second Appendix 5 row, code 5082**; everything else stays on 508.
   `Appendix5Table2` becomes a list of rows (`code: '508' | '5082'`). The taxable base sums both rows. Weighted
   average, conversion and explanations are reused unchanged.
5. **Transfers to or from outside wallets** (`crypto-transfer-out`, decided by the maintainer 16 Dec 2026):
   - **Sent out:** no tax event. The coins leave the holding at their average cost (TRANSFER_OUT), nothing is
     declared, and the results page lists each transfer out with the open question: if the coins were a
     payment or a gift rather than a move to the user's own wallet, that is a sale the user must add
     themselves.
   - **Received:** the run stops on each incoming row (file, row, coin, quantity) until the user gives the
     acquisition cost of those coins through manual entry (step 5). The tool never assumes cost 0 for coins it
     did not see bought.
6. **Rewards** (`crypto-rewards`, default **(b)**, chosen by the maintainer 16 Dec 2026): new event `REWARD`, quantity only. Revolut's
   file has no value for staking rewards, so view (a) (income on receipt, Appendix 6 code 606) needs the user
   to type the euro value of every reward, which the file cannot back up. Default: **(b)**, the
   reward enters the holding at cost 0 and is taxed in full when sold (nothing hidden: the whole value is
   taxed later as gain). The results page shows the question, the alternative, and the reward rows. Option (a)
   later, through manual entry, if the maintainer prefers it.
7. **Holdings:** a "Crypto on 31 December" table under the results, marked "for your records, not entered in the
   return" (`crypto-holdings-declaration`). Not part of Appendix 8 Part I.
8. **Open questions** added to the registry and i18n: `crypto-rewards`, `crypto-holdings-declaration`,
   `crypto-cost-method` (weighted average by analogy, alternative none published), `crypto-transfer-out`, `crypto-token-migration`.
9. **Token migration** (`crypto-token-migration`, decided by the maintainer 16 Dec 2026): the reader marks a
   same-second `Buy` of one ticker and `Sell` of another, both with zero fees, as a possible migration. The
   check step asks once per pair, with **Rename** pre-selected: the old holding's quantity and cost move to the
   new ticker, no sale, no gain or loss. The alternative, **Swap**, treats it as a taxable sale at the row's
   value. The run does not continue until each pair is answered, and the results page shows the question and
   the answer.
10. **Revolut "Crypto P&L" or tax report:** like the stock P&L, its figures are never used for tax. Not read.

## Files

- `src/brokers/revolut/cryptoStatement.ts` (new), `src/brokers/revolut/index.ts` (register),
  `src/brokers/revolut/fixtures/crypto-statement.csv` (made-up), `revolut.test.ts`.
- `src/core/events.ts`: `REWARD` event type.
- `src/tax/bg/results.ts`, `calculate.ts`, `rules.ts`: Appendix 5 rows by code; 5082; rewards; crypto holdings.
- `src/tax/bg/openQuestions.ts` + `src/i18n/bg.ts`, `en.ts`: four new questions, labels, file help text.
- `src/features/results/`: second Appendix 5 row, crypto holdings table, rewards in Appendix 6 if (a).
- `src/features/check/`: transfer questions (if decision 5 is accepted).
- `nasoki/revolut-kripto/index.html` (new guide page with the export steps and code 5082), `nasoki/index.html`
  (link and JSON-LD entry), `nasoki/revolut-aktsii-dividenti/index.html` (link to it).

## Patterns to copy

- Reader structure, header detection and issues: `src/brokers/revolut/accountStatement.ts`, `shared/headers.ts`.
- Currency-sign amounts: `src/brokers/shared/amounts.ts`.
- Appendix 6 wiring: step 12 (`docs/plans/step-12-interest-income.md`).
- User answers in the check step: the country questions (`step-7b-editable-country-answers.md`).

## Edge cases & don'ts

- Never use a crypto price from the internet; the only prices are the user's rows.
- A sale with more coins than the holding (missing history) stops the run (existing "holdings never negative").
  The help text tells the user to export the **full period**, because the average needs every purchase since the
  first one.
- Quantities can have 8+ decimals: keep them as decimal strings, never round quantities.
- The statement has no time zone: **MAINTAINER/verify** whether times are UTC or local; until known, a row
  within 3 hours of midnight is flagged in the explanation (Sofia date rule).
- Fiat other than EUR, USD, GBP: stop the run (BNB rate must exist).
- Euro-to-crypto and crypto-to-euro only touch the crypto statement; the matching cash movement in the current
  account is ignored.

## Steps

0. Done 16 Dec 2026: format checked (see above). All decisions settled.
1. Engine: Appendix 5 rows by code, 5082, combined tax base, tests with hand-worked examples (one gain in shares,
   one loss in crypto, netted).
2. Reader + made-up fixtures + tests (Buy, Sell, swap, fee on top, unknown type stops, Send stops).
3. Rewards and transfers (per the decisions), open questions, i18n.
4. Results UI: 5082 row, explanations, crypto holdings table; 375 px check.
5. Maintainer checks a real export locally.

## Verification

- `npm run lint`, `npm run typecheck`, `npm test`.
- Hand-worked example in tests: buy 0.5 coin for €10,000 + €15 fee, buy 0.5 for €20,000 + €30 fee, sell 0.4
  for €18,000 − €20 fee: average cost €30,045 per coin, cost of the sale €12,018.00, sale price €17,980.00,
  gain €5,962.00, code 5082.
- The maintainer loads their real file locally and compares code 5082 with their own spreadsheet. No real
  values in the repo, PR or commits.
