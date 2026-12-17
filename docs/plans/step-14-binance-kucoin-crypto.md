# Step 14: Crypto from Binance and KuCoin

Status: **draft for the maintainer's review** (17 Dec 2026). No code yet. Two decisions are the maintainer's (marked
**DECIDE**); the formats must be checked against the maintainer's own exports before the readers are written
(marked **VERIFY**), exactly as step 13 did for Revolut.

## Goal

A user who traded crypto on Binance or KuCoin (alone, or next to Revolut) uploads the exchange's exports and sees
the same results as for Revolut crypto (step 13): **Appendix 5, Table 2, code 5082**, the combined tax base with
code 508, crypto holdings on 31 December as information, every number traced to file, row, date and BNB rate.

What is new compared with Revolut, and what this plan is mostly about:

1. **Coin-to-coin trades.** Revolut prices every row in fiat. On an exchange most trades are against another coin
   (BTC/USDT, ETH/BTC). The file gives quantities, not a euro value.
2. **Fees in a third coin** (Binance takes fees in BNB when the user opts in) and **network fees** on withdrawals.
3. **Transfers between exchanges and wallets.** Users move coins Binance → KuCoin → Revolut. With several files
   loaded, a withdrawal on one side and a deposit on the other are the same coins, not a disposal and a mystery
   arrival.
4. **Time zones.** Binance writes UTC; KuCoin writes the zone the user picked at export.
5. **Several files per exchange** (period limits per export) that may overlap.

## Context the plan relies on (checked 17 Dec 2026)

- **Binance left the EU market on 1 July 2026.** It withdrew its MiCA application in Greece (21 June 2026) and from
  1 July suspended new spot orders, deposits, sign-ups, staking and Earn for EU residents; withdrawals and a limited
  convert-to-sell stayed open (crypto.news 27 Jun 2026, cointelegraph 24 Jun 2026). So for tax year 2026 a Bulgarian
  Binance user typically has January–June trading, then sells or withdraws to another exchange. That makes
  **transfer matching** (decision 6) central, and the export must still work for wound-down accounts (**VERIFY**).
  Binance is not MiCA-licensed, so it will not file DAC8 reports to NAP; the user's own figures are all NAP gets.
- **KuCoin EU** holds a MiCA licence from Austria (Nov 2025), but the Austrian FMA barred it from new business in
  February 2026 (cointelegraph 23 Feb 2026). Existing users may have accounts on KuCoin global or KuCoin EU; the
  export screens may differ (**VERIFY**).
- **Tax rules are unchanged from step 13**: chosen there and settled by the maintainer. Swap = sale of the coin given
  at the euro value of the coin received; weighted average per coin across all files (`crypto-cost-method`);
  rewards at cost 0 (`crypto-rewards`); transfer out not a sale (`crypto-transfer-out`); holdings not declared
  (`crypto-holdings-declaration`); purchase fees add to cost, sale fees reduce the price (`sale-fees`).

## The files

All format details below come from tax-tool vendor guides and one open-source description of the Binance export.
None comes from a real file yet. **Step 0 is the maintainer exporting from both exchanges and checking the
structure** (header, operation names, number and date styles, time zone), as for Revolut. Only the structure goes in
this plan; fixtures stay made up.

### Binance: Transaction History (one combined file)

- **Route (VERIFY in the app):** Wallet → Overview (or Assets) → Transaction History → Export / Generate all
  statements → type **Transaction History** (all accounts), period, format **CSV**. Binance caps each statement
  (sources say about 12 months and 10,000 rows); a long history needs several files.
- **Columns (from guides):** `User_ID,UTC_Time,Account,Operation,Coin,Change,Remark`. `Change` is signed
  (negative = coins left the account). `Account` is `Spot`, `Earn`, `Funding`, `Cross Margin`, `Isolated Margin`…
- **Time:** `UTC_Time`, read as UTC, then the Sofia date (core rule). No guesswork.
- **No trade id, no pair, no price.** One trade is several rows with the **same `UTC_Time`**: `Transaction Spend`
  (or `Transaction Sold`), `Transaction Buy` (or `Transaction Revenue`), `Transaction Fee`. Older files use `Buy`,
  `Sell`, `Fee`. Binance says rows can be out of order by under a second and the export has no milliseconds.
- **Operations seen in guides** (Binance adds new ones; anything not in the reader's table stops the run):
  trades (`Transaction Buy/Spend/Sold/Revenue/Fee`, `Buy`, `Sell`, `Fee`, `Binance Convert`,
  `Small Assets Exchange BNB`), transfers (`Deposit`, `Withdraw`), fiat (`Fiat Deposit`, `Fiat Withdraw`,
  card purchases, `P2P Trading`), internal moves (`transfer_in`, `transfer_out`,
  `Simple Earn Flexible Subscription/Redemption`, `Simple Earn Locked Subscription/Redemption`,
  `Staking Purchase/Redemption`), rewards (`Simple Earn Flexible Interest`, `Simple Earn Locked Rewards`,
  `Staking Rewards`, `ETH 2.0 Staking Rewards`, `Distribution`, `Airdrop Assets`, `BNB Vault Rewards`,
  `Launchpool`, `Commission Rebate`, `Cashback Voucher`), margin, futures and loans (`Isolated Margin Loan`,
  `Crypto Loan - …`, `Flexible Loan - …`), `BNB Fee Deduction`, `Token Swap - Redenomination/Rebranding`.

### KuCoin: several exports, one per data type

- **Route:** website only (not the app): Orders → Export → choose data type, market, time range, **time zone** →
  Confirm; download later under Recent Exports. Formats xlsx, CSV or PDF. **Max 1 year per export**, 20 exports per
  month, download links valid 30 days (kucoin.com support "How to Export Trade History"). Some types (Earn) reportedly
  go back only 2 years: older history needs opening balances (decision 9).
- **Files the reader takes (CSV):** Spot Orders → Filled Orders; Convert Orders; Deposit History; Withdrawal History;
  Earn → Profit History. Margin and futures exports are refused with a message (out of scope).
- **Columns (VERIFY, from guides):** spot filled orders carry order time, symbol (`BTC-USDT`), side, average filled
  price, filled amount (base), filled volume (quote), a USDT-valued volume, fee and fee currency, and status.
- **Time:** the header names the chosen zone, e.g. `Order Time(UTC+08:00)`. The reader takes the offset from the
  header and stops if a time column has none. The help text tells users to pick UTC.
- **Ids:** orders carry an order id, so overlapping files de-duplicate exactly.

## Decisions

1. **Readers.** `src/brokers/binance/` (file kind `transaction-history`) and `src/brokers/kucoin/` (file kinds
   `spot-orders`, `convert-orders`, `deposits`, `withdrawals`, `earn-profit`). Detection by exact header, as
   Revolut. Readers never value anything in euro and never decide a tax question (product rule 4). CSV only; PDF
   refused (rule 10); xlsx refused with "export as CSV" unless step 0 shows CSV is not offered.

2. **Instrument key shared with Revolut:** `{ symbol: 'CRYPTO:<coin>', kind: 'crypto' }`, so the weighted average
   spans Revolut, Binance and KuCoin. Ticker aliases only where an exchange spells a coin differently (none known;
   an alias table in `src/brokers/shared/crypto.ts`, empty until a real file needs one).

3. **One event model for a trade.** Every trade (spot, convert, dust) becomes a **SELL of the coin given** and a
   **BUY of the coin received**, linked by a new field `tradeId`, with `gross` in the **counter asset**:
   - quote is fiat (EUR, USD…): `gross` in that currency, as today;
   - quote is a coin: `gross: { amount, currency: 'USDT' }` with a new `Money.asset: 'crypto'` marker, because
     `currency` is no longer always ISO 4217.

   A crypto-priced amount is turned into euro by a new engine step `valueCryptoAmounts` in `src/tax/bg/`, before
   the weighted average, following decision 4. The engine refuses a crypto-priced amount it cannot value (blocking
   issue naming file and row), so nothing reaches Appendix 5 without a euro value.

4. **DECIDE: euro value of a coin-to-coin trade.** The law says the value of the coin received (чл. 33, ал. 5–6); the
   file only gives quantities. Step 13's rule is "never use a crypto price from anywhere except the user's file".
   Proposed default (`crypto-trade-value`, new open question):
   - **(a) Quote is a fiat currency:** use it, BNB rate of the Sofia date. No question.
   - **(b) Quote is a USD stablecoin (USDT, USDC, FDUSD) or a euro stablecoin (EURC, EURI):** value 1 coin =
     1 USD (or 1 EUR), then the BNB rate. A visible open question, `crypto-stablecoin-par`, because the market
     price drifts a little from 1. Covers almost every Binance and KuCoin trade.
   - **(c) Neither side is fiat or a stablecoin** (ETH/BTC, dust to BNB, coin-to-coin convert): the run stops on the
     trade and the check step asks the user for its euro value, one answer per trade, with the file rows shown.
     Answers are saved like the country answers (`step-7b`).

   Alternatives for (c), for the maintainer:
   - **Ship a daily price file** for the top coins, built at build time like the BNB rates, with the source named
     in the explanation. Removes most questions but breaks the "only the user's file" rule and adds a non-official
     source.
   - **Use the exchange's own USDT valuation** where the file has one (KuCoin's USDT volume column, if step 0
     confirms it). Still the user's file, still a broker figure. Binance has no such column.

   **Recommendation:** (a) + (b) + (c) for v1, and add the KuCoin USDT column as a pre-filled suggestion in (c) if
   it exists. Revisit a price file only if users report many (c) questions.

5. **Fees.**
   - Fee in the coin received (buy BTC, fee in BTC): the user received less; quantity is net, cost is the full
     amount given. No question.
   - Fee in the coin given or the quote coin: added to the purchase cost and taken off the sale price, per
     `sale-fees`, valued with the same rate as the trade.
   - **Fee in a third coin (BNB on Binance):** the BNB leaves the holding at its **average cost**, and that euro
     cost is added to the trade's fee (split between the SELL and BUY legs as `sale-fees` already does). No gain or
     loss on the BNB itself, and no price is needed. New open question `crypto-fee-coin`; alternative: treat the
     BNB as sold at market value (needs a price, decision 4c).
   - **Network fee on a withdrawal:** the coins leave the holding; their cost stays with the coins that remain
     (quantity down, total cost unchanged). New open question `crypto-network-fee`; alternative: the cost of the
     fee coins is lost and not deductible.
   - `BNB Fee Deduction` rows are the third-coin fee case.

6. **Transfers between loaded files (`crypto-transfer-match`, new).** Because the pool is one per coin across all
   files, a move from Binance to KuCoin changes nothing for tax. The pipeline (not a reader) pairs a
   `TRANSFER_OUT` with a deposit when: same coin, deposit quantity ≤ withdrawal quantity and ≥ withdrawal quantity
   minus a stated network fee (or within 1% when the fee is not in the file), deposit within 72 hours after the
   withdrawal, and only one candidate on either side. The check step shows each proposed pair, pre-selected
   **Same coins, my own move**, as with token migrations; the user can unpair. A pair becomes one
   `INTERNAL_TRANSFER` plus the network fee (decision 5). This also covers Revolut `Send`/`Receive`.
   - Unmatched withdrawal: `TRANSFER_OUT`, exactly step 13 (`crypto-transfer-out`).
   - Unmatched deposit: stops, exactly step 13, until the user gives the cost (decision 9).

7. **Rewards** (Binance Earn interest, staking, airdrops, launchpool, vault, cashback, commission rebate; KuCoin Earn
   profit): `REWARD`, cost 0, per `crypto-rewards` (step 13). Subscriptions and redemptions between Spot, Funding
   and Earn are `INTERNAL_TRANSFER` (ignored), and the reader checks they net to zero per coin per second.

8. **Out of scope, stop the run with a clear message:** margin, futures, loans, liquidations, P2P trading (the fiat
   side is not in the file), `Token Swap - Redenomination/Rebranding` until step 0 shows what it looks like (it may
   reuse `crypto-token-migration`), and any operation not in the reader's table.

9. **Opening balances (prerequisite).** Received coins and history older than the exchange keeps both need a cost the
   files do not have. Step 13 already says "the user gives the cost through manual entry", but manual entry
   (step 5) has no crypto form today. Add one: coin, quantity, acquisition date, total cost in a currency, optional
   note. It becomes a `BUY` with `source.broker = 'manual'`, and an unmatched deposit can be resolved by pointing
   at one.

10. **Grouping Binance rows into trades.** Group by `UTC_Time` and `Account`. A group is one trade when, fees aside,
    exactly one coin goes down and exactly one goes up. If a second holds fills of more than one pair, the reader
    stops with "several trades in one second at row N" rather than guess a split. Dust conversion
    (`Small Assets Exchange BNB`: several coins → BNB) is the exception: each coin given is its own SELL, valued
    via decision 4c (one question for the whole conversion, split by the user or by BNB received, **VERIFY**
    whether the file states the BNB per coin).

11. **Overlapping files.** Binance rows have no id. Across files of the same `User_ID`, identical rows (all columns)
    in the overlap are counted per file and the larger count wins; rows outside the overlap are kept. Two files from
    different `User_ID`s are two accounts, never de-duplicated. KuCoin de-duplicates by order id (deposit and
    withdrawal by tx hash or id, **VERIFY**).

12. **Time zone and dates.** Binance: UTC, no warning needed. KuCoin: offset from the header; a file with no offset
    stops. Each event gets its Sofia date (core rule), and both legs of a trade share it.

13. **BNB rates.** Fiat and stablecoin amounts use the existing `toEur` with the rate of the Sofia date; `no-rate-day`
    applies on weekends (crypto trades every day, so this hits far more rows than for shares: the explanation names
    the rate day used). A fiat or stablecoin peg currency with no shipped BNB series stops the run.
    **Naming:** the coin BNB and the bank БНБ appear in the same explanations. In Bulgarian text the bank is always
    "БНБ" and the coin always "монета BNB"; in English "the BNB (coin)" vs "BNB rate". Add an i18n check that no
    explanation string uses bare "BNB" for the bank.

## Files

- `src/brokers/binance/` (new): `index.ts`, `transactionHistory.ts`, `operations.ts` (operation → event table),
  `fixtures/`, `binance.test.ts`.
- `src/brokers/kucoin/` (new): `index.ts`, `spotOrders.ts`, `convertOrders.ts`, `transfers.ts`, `earnProfit.ts`,
  `fixtures/`, `kucoin.test.ts`.
- `src/brokers/shared/crypto.ts` (new): instrument builder, alias table, stablecoin list used only for display.
  (Moving the Revolut `CRYPTO:` builder here is the only change to the Revolut reader.)
- `src/brokers/registry.ts`: register both.
- `src/core/events.ts`: `tradeId`, `Money.asset`, `networkFee` on `TRANSFER_OUT`.
- `src/pipeline/`: transfer matching (decision 6), overlap de-duplication hook.
- `src/tax/bg/`: `valueCrypto.ts` (decision 4), fee-coin and network-fee handling in `calculate.ts`,
  `openQuestions.ts` (`crypto-trade-value`, `crypto-stablecoin-par`, `crypto-fee-coin`, `crypto-network-fee`,
  `crypto-transfer-match`).
- `src/brokers/manual/` + `src/features/manualEntry/`: crypto opening balance form (decision 9).
- `src/features/check/`: trade value questions, transfer pairs.
- `src/features/brokerPick/`: Binance and KuCoin cards with export help.
- `src/i18n/bg.ts`, `en.ts`: labels, export help, issues, open questions.
- `nasoki/binance-kripto/`, `nasoki/kucoin-kripto/` (guide pages, published with the readers, not before).
- `CHANGELOG.md` entry with each user-visible PR.

## Patterns to copy

- Reader layout, header detection, row issues: `src/brokers/revolut/cryptoStatement.ts`, `shared/headers.ts`,
  `shared/issues.ts`.
- User answers that block until given: token migration (`MigrationCandidate`, step 13) and country answers
  (`step-7b-editable-country-answers.md`).
- Several files of one broker: IBKR sections (`src/brokers/ibkr/sections.ts`) and the E\*Trade two-file reader.
- Manual entry form and validation: `src/brokers/manual/validate.ts`.

## Edge cases & don'ts

- Never fetch a price. Never use Binance's or KuCoin's own euro or P&L figures as the tax value (decision 4 allows a
  KuCoin USDT column only as a pre-filled suggestion the user confirms).
- Never split an ambiguous same-second group by guessing (decision 10).
- A sale with more coins than the pool holds stops the run, with the hint to load every exchange and wallet file
  and the full history (average cost needs all of it).
- Quantities keep every decimal the file has (Binance writes up to 8+); no rounding of quantities.
- Scientific notation (`1E-8`) in `Change`: parse it exactly with decimal.js, never `Number`.
- A coin given and received in the same trade (BTC → BTC) is not a trade: stop.
- Stablecoin depegs (USDC March 2023): par value is the open question's default, shown; the user can type a value
  instead in the check step.
- Binance `User_ID` is account data: never show it in the UI beyond "account 1 / account 2", never log it.
- Fixtures: made-up coins quantities and dates; never the maintainer's tickers or amounts.

## Steps

0. **Maintainer:** export Binance Transaction History (CSV) and the five KuCoin CSVs for all available periods,
   check them locally, and record only the structure here (headers, operation names seen, number and date style,
   time zone line, whether Binance card purchases and dust rows carry a fiat or BNB amount). Confirm decision 4.
1. Engine: `tradeId`, `Money.asset`, `valueCryptoAmounts` with (a) and (b), fee-coin and network-fee rules, new open
   questions; hand-worked tests (below).
2. Crypto opening balances in manual entry (decision 9).
3. Binance reader + fixtures + tests (grouping, old and new operation names, unknown operation stops, overlap).
4. KuCoin readers + fixtures + tests (time zone from header, order-id de-duplication).
5. Transfer matching in the pipeline + check step pairs (covers Revolut too).
6. Check step: euro value questions for (c) trades.
7. UI: broker cards, export help, explanations (BNB coin vs БНБ wording), guide pages; 375 px check.
8. Maintainer checks real files locally against their own spreadsheet.

Each step is its own PR (CLAUDE.md "one step = one pull request").

## Verification

- `npm run lint`, `npm run typecheck`, `npm test`.
- Hand-worked example (made-up numbers, all in 2026, BNB rate 1 EUR = 1.0800 USD on the trade day):
  1. KuCoin: buy 2,000 USDT for €1,850.00, no fee. USDT cost €1,850.00.
  2. Binance: spend 2,000 USDT, receive 1 ETH, fee 0.001 ETH. Value 2,000 USD ÷ 1.0800 = €1,851.85
     (`crypto-stablecoin-par`). USDT sale: price €1,851.85, cost €1,850.00, gain €1.85. ETH bought: 0.999 ETH,
     cost €1,851.85.
  3. Binance withdraw 0.999 ETH, KuCoin deposit 0.998 ETH 2 hours later: paired (decision 6), network fee
     0.001 ETH (decision 5): pool 0.998 ETH, cost still €1,851.85.
  4. KuCoin sell 0.5 ETH for €1,100.00, fee €1.10: cost €1,851.85 × 0.5 ÷ 0.998 = €927.78, price €1,098.90,
     gain €171.12.
     Code 5082: sale prices €2,950.75, costs €2,777.78, gains €172.97, losses €0.00.
- Grouping test: a second with BTC/USDT and ETH/USDT fills stops with the row number.
- The maintainer loads their real files locally; no real values in the repo, PR or commits.
