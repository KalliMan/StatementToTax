# Step 14: Crypto from Binance

Status: **draft for the maintainer's review** (17 Dec 2026). No code yet. Decision 4 settled by the maintainer
(17 Dec 2026); the format must be checked against the maintainer's own export before the reader is written (marked
**VERIFY**), exactly as step 13 did for Revolut. KuCoin is a separate plan, `step-15-kucoin-crypto.md`, which reuses
the engine work done here.

## Goal

A user who traded crypto on Binance (alone, or next to Revolut) uploads Binance's Transaction History and sees the
same results as for Revolut crypto (step 13): **Appendix 5, Table 2, code 5082**, the combined tax base with code
508, crypto holdings on 31 December as information, every number traced to file, row, date and BNB rate.

What is new compared with Revolut, and what this plan is mostly about:

1. **Coin-to-coin trades.** Revolut prices every row in fiat. On Binance most trades are against another coin
   (BTC/USDT, ETH/BTC). The file gives quantities, not a euro value.
2. **Fees in a third coin** (Binance takes fees in BNB when the user opts in) and **network fees** on withdrawals.
3. **Transfers to other exchanges and wallets.** Users moved coins out of Binance in 2026 (see context). With
   several files loaded, a withdrawal on one side and a deposit on the other are the same coins, not a disposal and
   a mystery arrival.
4. **Rows without a trade id**, grouped only by time, in several files per account that may overlap.

The engine pieces (decisions 3–6, 9, 13) are written so that KuCoin (step 15) and later exchanges only add a reader.

## Context the plan relies on (checked 17 Dec 2026)

- **Binance left the EU market on 1 July 2026.** It withdrew its MiCA application in Greece (21 June 2026) and from
  1 July suspended new spot orders, deposits, sign-ups, staking and Earn for EU residents; withdrawals and a limited
  convert-to-sell stayed open (crypto.news 27 Jun 2026, cointelegraph 24 Jun 2026). So for tax year 2026 a Bulgarian
  Binance user typically has January–June trading, then sells or withdraws to another exchange. That makes
  **transfer matching** (decision 6) central, and the export must still work for wound-down accounts (**VERIFY**).
  Binance is not MiCA-licensed, so it will not file DAC8 reports to NAP; the user's own figures are all NAP gets.
- **Tax rules are unchanged from step 13**: chosen there and settled by the maintainer. Swap = sale of the coin given
  at the euro value of the coin received; weighted average per coin across all files (`crypto-cost-method`);
  rewards at cost 0 (`crypto-rewards`); transfer out not a sale (`crypto-transfer-out`); holdings not declared
  (`crypto-holdings-declaration`); purchase fees add to cost, sale fees reduce the price (`sale-fees`).

## The file: Transaction History (one combined CSV)

All format details below come from tax-tool vendor guides and one open-source description of the export. None comes
from a real file yet. **Step 0 is the maintainer exporting and checking the structure** (header, operation names,
number and date styles), as for Revolut. Only the structure goes in this plan; fixtures stay made up.

- **Route (VERIFY in the app):** Wallet → Overview (or Assets) → Transaction History → Export / Generate all
  statements → type **Transaction History** (all accounts), period, format **CSV**. Binance caps each statement
  (sources say about 12 months and 10,000 rows); a long history needs several files.
- **Columns (from guides):** `User_ID,UTC_Time,Account,Operation,Coin,Change,Remark`. `Change` is signed
  (negative = coins left the account). `Account` is `Spot`, `Earn`, `Funding`, `Cross Margin`, `Isolated Margin`…
- **Time:** `UTC_Time`, read as UTC, then the Sofia date (core rule). No guesswork, no near-midnight warning.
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

## Decisions

1. **Reader.** `src/brokers/binance/`, file kind `transaction-history`. Detection by exact header, as Revolut. The
   reader never values anything in euro and never decides a tax question (product rule 4). CSV only; PDF refused
   (rule 10); xlsx refused with "export as CSV" unless step 0 shows CSV is not offered.

2. **Instrument key shared with Revolut:** `{ symbol: 'CRYPTO:<coin>', kind: 'crypto' }`, so the weighted average
   spans Revolut, Binance and later exchanges. The builder moves to `src/brokers/shared/crypto.ts`, with an alias
   table for coins an exchange spells differently (empty until a real file needs one).

3. **One event model for a trade (shared engine work).** Every trade (spot, convert, dust) becomes a **SELL of the
   coin given** and a **BUY of the coin received**, linked by a new field `tradeId`, with `gross` in the **counter
   asset**:
   - counter asset is fiat (EUR, USD…): `gross` in that currency, as today;
   - counter asset is a coin: `gross: { amount, currency: 'USDT' }` with a new `Money.asset: 'crypto'` marker,
     because `currency` is no longer always ISO 4217.

   A crypto-priced amount is turned into euro by a new engine step `valueCryptoAmounts` in `src/tax/bg/`, before
   the weighted average, following decision 4. The engine refuses a crypto-priced amount it cannot value (blocking
   issue naming file and row), so nothing reaches Appendix 5 without a euro value.

4. **Euro value of a coin-to-coin trade** (decided by the maintainer 17 Dec 2026). The law says the value of the
   coin received (чл. 33, ал. 5–6); the file only gives quantities. Step 13's rule stays: never use a crypto price
   from anywhere except the user's file. New open question `crypto-trade-value`:
   - **(a) One side is a fiat currency:** use it, BNB rate of the Sofia date. No question.
   - **(b) One side is a USD stablecoin (USDT, USDC, FDUSD) or a euro stablecoin (EURC, EURI):** value 1 coin =
     1 USD (or 1 EUR), then the BNB rate. A visible open question, `crypto-stablecoin-par`, because the market
     price drifts a little from 1. Covers almost every Binance trade.
   - **(c) Neither side is fiat or a stablecoin** (ETH/BTC, dust to BNB, coin-to-coin convert): the run stops on the
     trade and the check step asks the user for its euro value, one answer per trade, with the file rows shown.
     Answers are saved like the country answers (`step-7b`).

   Rejected: a shipped daily price file (breaks the "only the user's file" rule, adds a non-official source).
   Revisit only if users report many (c) questions.

5. **Fees (shared engine work).**
   - Fee in the coin received (buy BTC, fee in BTC): the user received less; quantity is net, cost is the full
     amount given. No question.
   - Fee in the coin given or the counter coin: added to the purchase cost and taken off the sale price, per
     `sale-fees`, valued with the same rate as the trade.
   - **Fee in a third coin (BNB):** the BNB leaves the holding at its **average cost**, and that euro cost is added
     to the trade's fee (split between the SELL and BUY legs as `sale-fees` already does). No gain or loss on the
     BNB itself, and no price is needed. New open question `crypto-fee-coin`; alternative: treat the BNB as sold at
     market value (needs a value, decision 4c). `BNB Fee Deduction` rows are this case.
   - **Network fee on a withdrawal:** the coins leave the holding; their cost stays with the coins that remain
     (quantity down, total cost unchanged). New open question `crypto-network-fee`; alternative: the cost of the
     fee coins is lost and not deductible.

6. **Transfers between loaded files (shared engine work, `crypto-transfer-match`, new).** Because the pool is one
   per coin across all files, a move from Binance to another loaded exchange changes nothing for tax. The pipeline
   (not a reader) pairs a `TRANSFER_OUT` with a `TRANSFER_IN` when: same coin, deposit quantity ≤ withdrawal
   quantity and ≥ withdrawal quantity minus a stated network fee (or within 1% when the fee is not in the file),
   deposit within 72 hours after the withdrawal, and only one candidate on either side. The check step shows each
   proposed pair, pre-selected **Same coins, my own move**, as with token migrations; the user can unpair. A pair
   becomes one `INTERNAL_TRANSFER` plus the network fee (decision 5).
   - Readers emit deposits as `TRANSFER_IN` events (crypto) instead of a row issue, so they can be matched; an
     unmatched crypto `TRANSFER_IN` still stops the run, exactly as step 13, until the user gives the cost
     (decision 9). The Revolut reader changes to emit `TRANSFER_IN` for its receive rows the same way.
   - Unmatched withdrawal: `TRANSFER_OUT`, exactly step 13 (`crypto-transfer-out`).
   - Two Binance accounts (different `User_ID`) moving coins between them are matched the same way.

7. **Rewards** (Earn interest, staking, airdrops, distributions, launchpool, vault, cashback, commission rebate):
   `REWARD`, cost 0, per `crypto-rewards` (step 13). Subscriptions and redemptions between Spot, Funding and Earn,
   and `transfer_in`/`transfer_out`, are `INTERNAL_TRANSFER` (ignored); the reader checks they net to zero per coin
   per second and stops if not.

8. **Out of scope, stop the run with a clear message:** margin, futures, loans, liquidations, P2P trading (the fiat
   side is not in the file), `Token Swap - Redenomination/Rebranding` until step 0 shows what it looks like (it may
   reuse `crypto-token-migration`), and any operation not in the reader's table.

9. **Opening balances (shared prerequisite).** Received coins and history older than the export both need a cost
   the files do not have. Step 13 already says "the user gives the cost through manual entry", but manual entry
   (step 5) has no crypto form today. Add one: coin, quantity, acquisition date, total cost in a currency, optional
   note. It becomes a `BUY` with `source.broker = 'manual'`, and an unmatched deposit can be resolved by pointing
   at one.

10. **Grouping rows into trades.** Group by `UTC_Time` and `Account`. A group is one trade when, fees aside,
    exactly one coin goes down and exactly one goes up. If a second holds fills of more than one pair, the reader
    stops with "several trades in one second at row N" rather than guess a split. Fills of the same pair in the
    same second are summed into one trade. Dust conversion (`Small Assets Exchange BNB`: several coins → BNB) is
    the exception: each coin given is its own SELL, valued via decision 4c (one question for the whole conversion,
    split by the BNB received per coin if the file states it, **VERIFY**).

11. **Overlapping files.** Rows have no id. Across files of the same `User_ID`, identical rows (all columns) in the
    overlap are counted per file and the larger count wins; rows outside the overlap are kept. Files from different
    `User_ID`s are two accounts, never de-duplicated.

12. **BNB rates and naming.** Fiat and stablecoin amounts use the existing `toEur` with the rate of the Sofia date;
    `no-rate-day` applies on weekends (crypto trades every day, so this hits far more rows than for shares: the
    explanation names the rate day used). A fiat currency or stablecoin peg with no shipped BNB series stops the
    run. The coin BNB and the bank БНБ appear in the same explanations: in Bulgarian the bank is always "БНБ" and
    the coin always "монета BNB"; in English "BNB (coin)" vs "BNB rate". A test checks that no explanation string
    uses bare "BNB" for the bank.

## Files

- `src/brokers/binance/` (new): `index.ts`, `transactionHistory.ts`, `operations.ts` (operation → event table),
  `grouping.ts` (decision 10), `fixtures/`, `binance.test.ts`.
- `src/brokers/shared/crypto.ts` (new): instrument builder, alias table. The Revolut reader imports it and emits
  `TRANSFER_IN` for receive rows (decision 6); nothing else in Revolut changes.
- `src/brokers/registry.ts`: register Binance.
- `src/core/events.ts`: `tradeId`, `Money.asset`, `networkFee` on `TRANSFER_OUT`.
- `src/pipeline/`: transfer matching (decision 6), overlap de-duplication hook (decision 11).
- `src/tax/bg/`: `valueCrypto.ts` (decision 4), fee-coin and network-fee handling in `calculate.ts`,
  `openQuestions.ts` (`crypto-trade-value`, `crypto-stablecoin-par`, `crypto-fee-coin`, `crypto-network-fee`,
  `crypto-transfer-match`).
- `src/brokers/manual/` + `src/features/manualEntry/`: crypto opening balance form (decision 9).
- `src/features/check/`: trade value questions, transfer pairs.
- `src/features/brokerPick/`: Binance card with export help.
- `src/i18n/bg.ts`, `en.ts`: labels, export help, issues, open questions.
- `nasoki/binance-kripto/` (guide page, published with the reader, not before), linked from `nasoki/index.html`.
- `CHANGELOG.md` entry with each user-visible PR.

## Patterns to copy

- Reader layout, header detection, row issues: `src/brokers/revolut/cryptoStatement.ts`, `shared/headers.ts`,
  `shared/issues.ts`.
- User answers that block until given: token migration (`MigrationCandidate`, step 13) and country answers
  (`step-7b-editable-country-answers.md`).
- Manual entry form and validation: `src/brokers/manual/validate.ts`.

## Edge cases & don'ts

- Never fetch a price. Never use Binance's own euro or P&L figures as the tax value.
- Never split an ambiguous same-second group by guessing (decision 10).
- A sale with more coins than the pool holds stops the run, with the hint to load every exchange and wallet file
  and the full history (average cost needs all of it).
- Quantities keep every decimal the file has; no rounding of quantities.
- Scientific notation (`1E-8`) in `Change`: parse it exactly with decimal.js, never `Number`.
- A coin given and received in the same trade (BTC → BTC) is not a trade: stop.
- Stablecoin depegs (USDC March 2023): par value is the open question's default, shown; the user can type a value
  instead in the check step.
- `User_ID` is account data: never show it in the UI beyond "account 1 / account 2", never log it.
- Fixtures: made-up coins, quantities and dates; never the maintainer's tickers or amounts.

## Steps

0. **Maintainer:** export Transaction History (CSV) for every available period, check it locally, and record only
   the structure here (header, operation names seen, number style, whether card purchases and dust rows carry a
   fiat or BNB amount, whether a wound-down EU account can still export).
1. Engine: `tradeId`, `Money.asset`, `valueCryptoAmounts` with (a) and (b), fee-coin and network-fee rules, new open
   questions; hand-worked tests (below).
2. Crypto opening balances in manual entry (decision 9).
3. Binance reader + fixtures + tests (grouping, old and new operation names, unknown operation stops, overlap).
4. Transfer matching in the pipeline + check step pairs; Revolut receive rows become `TRANSFER_IN`.
5. Check step: euro value questions for (c) trades.
6. UI: Binance card, export help, explanations (coin BNB vs БНБ wording), guide page; 375 px check.
7. Maintainer checks a real file locally against their own spreadsheet.

Each step is its own PR (CLAUDE.md "one step = one pull request").

## Verification

- `npm run lint`, `npm run typecheck`, `npm test`.
- Hand-worked example (made-up numbers, all in 2026, BNB rate 1 EUR = 1.0800 USD on the trade day):
  1. Manual opening balance: 2,000 USDT, cost €1,850.00.
  2. Spend 2,000 USDT, receive 1 ETH, fee 0.001 ETH. Value 2,000 USD ÷ 1.0800 = €1,851.85
     (`crypto-stablecoin-par`). USDT sale: price €1,851.85, cost €1,850.00, gain €1.85. ETH bought: 0.999 ETH,
     cost €1,851.85.
  3. Sell 0.5 ETH on ETH/EUR for €1,100.00, fee €1.10: cost €1,851.85 × 0.5 ÷ 0.999 = €926.85, price €1,098.90,
     gain €172.05.

  Code 5082: sale prices €2,950.75, costs €2,776.85, gains €173.90, losses €0.00.

- Fee in a third coin: holding 1 BNB at cost €500.00, a trade with fee 0.01 BNB adds €5.00 to the trade's fee and
  leaves 0.99 BNB at €495.00; no gain or loss on the BNB.
- Grouping: a second with BTC/USDT and ETH/USDT fills stops with the row number; two fills of one pair in one second
  become one trade.
- Overlap: the same row in two files counts once; two identical rows in one file count twice.
- The maintainer loads their real file locally; no real values in the repo, PR or commits.
