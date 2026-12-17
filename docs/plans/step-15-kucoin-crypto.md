# Step 15: Crypto from KuCoin

Status: **draft for the maintainer's review** (17 Dec 2026). No code yet. **Depends on step 14**
(`step-14-binance-crypto.md`): the trade model, coin-to-coin valuation, fee and network-fee rules, transfer
matching and crypto opening balances are built there. This plan adds only the KuCoin readers and what is specific
to KuCoin. The formats must be checked against the maintainer's own exports first (marked **VERIFY**).

## Goal

A user who traded crypto on KuCoin (alone, or next to Revolut and Binance) uploads KuCoin's exports and sees the same
results as for the other crypto files: **Appendix 5, Table 2, code 5082**, the combined tax base with code 508,
crypto holdings on 31 December as information, every number traced to file, row, date and BNB rate.

What is different from Binance:

1. **Several files**, one per data type, instead of one combined file.
2. **The time zone is chosen by the user at export** and written in the header.
3. **Orders have ids and a pair column**, so no grouping by time is needed and overlaps de-duplicate exactly.
4. **History is limited:** one year per export, and some types reportedly only two years back.

## Context (checked 17 Dec 2026)

- **KuCoin EU** holds a MiCA licence from Austria (Nov 2025), but the Austrian FMA barred it from new business in
  February 2026 (cointelegraph 23 Feb 2026). Existing users may have accounts on KuCoin global or KuCoin EU; the
  export screens may differ (**VERIFY**). A MiCA-licensed KuCoin EU reports under DAC8, so NAP may later compare.
- Tax rules: exactly step 13 and step 14 (swap = sale at the value received, weighted average across all files,
  rewards at cost 0, `crypto-trade-value` with stablecoins at par and the user's value for the rest).

## The files

From kucoin.com support ("How to Export Trade History") and tax-tool vendor guides; none from a real file yet.

- **Route:** website only (not the app): Orders → Export → choose data type, market, time range, **time zone** →
  Confirm; download later under Recent Exports. Formats xlsx, CSV or PDF. **Max 1 year per export**, 20 exports per
  month, download links valid 30 days. Earn history reportedly goes back only 2 years.
- **Files the reader takes (CSV):** Spot Orders → Filled Orders; Convert Orders; Deposit History; Withdrawal History;
  Earn → Profit History. Margin and futures exports are refused with a message (out of scope).
- **Columns (VERIFY, from guides):** spot filled orders carry an order id, order and filled time, symbol
  (`BTC-USDT`), side, average filled price, filled amount (base), filled volume (quote), a USDT-valued volume, fee
  and fee currency, and status.
- **Time:** the header names the chosen zone, e.g. `Order Time(UTC+08:00)`.

## Decisions

1. **Readers.** `src/brokers/kucoin/`, file kinds `spot-orders`, `convert-orders`, `deposits`, `withdrawals`,
   `earn-profit`. Detection by exact header (with the time zone part matched as a pattern). CSV only; PDF refused
   (rule 10); xlsx refused with "export as CSV" unless step 0 shows CSV is missing for a type. A margin or futures
   export is recognised and refused by name.

2. **Trades.** Each filled spot order and each convert order becomes the step 14 SELL + BUY pair with a `tradeId`
   (the order id). Base and quote come from the `Symbol` column split on `-`; side `buy` gives the quote and
   receives the base, `sell` the other way. Filled amount and filled volume are taken as written; price is never
   recomputed. Valuation is step 14 decision 4. **KuCoin's USDT-valued volume column is not used**, not even as a
   suggestion (decided 17 Dec 2026).

3. **Fees.** `Fee` with `Fee Currency`: in the base or quote coin, as step 14 decision 5; in KCS (KuCoin's fee
   discount coin) it is the third-coin case (`crypto-fee-coin`), exactly like BNB on Binance.

4. **Time zone.** The reader takes the offset from each time column's header and stops if a time column has none.
   Files exported with different zones are fine: each is read with its own offset. Each event gets its Sofia date. The export help tells users to pick UTC+02:00 or UTC; any offset works.

5. **Deposits and withdrawals.** `TRANSFER_IN` and `TRANSFER_OUT` events for step 14 transfer matching. A
   withdrawal's fee column, if present, is the network fee (`crypto-network-fee`). An unmatched deposit stops until
   the user gives the cost (step 14 decision 9). KuCoin's internal transfers between Main, Trading and other
   accounts are ignored if they appear (**VERIFY** whether they are in these files at all).

6. **Rewards.** Earn profit rows are `REWARD`, cost 0 (`crypto-rewards`). Subscriptions and redemptions are not
   events.

7. **History limits.** Because one export spans at most a year and Earn only two years, the help text asks for every
   year back to the first purchase and, where KuCoin no longer has the oldest years, a crypto opening balance through
   manual entry (step 14 decision 9) on the first day of the files. A sale larger than the pool stops the run with
   that hint.

8. **Overlapping files.** Orders de-duplicate by order id; deposits and withdrawals by their id or tx hash
   (**VERIFY** which column). Two rows with the same id and different content stop the run.

## Files

- `src/brokers/kucoin/` (new): `index.ts`, `headers.ts` (time zone from header), `spotOrders.ts`,
  `convertOrders.ts`, `transfers.ts`, `earnProfit.ts`, `fixtures/`, `kucoin.test.ts`.
- `src/brokers/registry.ts`: register KuCoin.
- `src/features/brokerPick/`: KuCoin card with export help (website only, one file per type, pick a time zone).
- `src/i18n/bg.ts`, `en.ts`: labels, export help, issues.
- `nasoki/kucoin-kripto/` (guide page, published with the reader), linked from `nasoki/index.html`.
- `CHANGELOG.md` entry.
- No engine changes. If one is needed, stop and ask (step 14 should have covered it).

## Patterns to copy

- Step 14's Binance reader for crypto events, `src/brokers/shared/crypto.ts` for instruments.
- Several files of one broker: the E\*Trade two-file reader and IBKR sections (`src/brokers/ibkr/sections.ts`).

## Edge cases & don'ts

- Never use KuCoin's own euro, USDT or P&L figures as the tax value.
- Partially filled orders: only the filled part counts; a cancelled order with zero fill is skipped only if its status
  says so, any other status stops.
- A symbol not split by exactly one `-` stops.
- Quantities keep every decimal; scientific notation parsed with decimal.js.
- Fixtures: made-up coins, quantities, ids and dates.

## Steps

0. **Maintainer:** export the five CSVs for every available year, check them locally, and record only the structure
   here (headers with the time zone part, side and status values, number style, the deposit and withdrawal id
   column, whether a KuCoin EU account exports the same way).
1. KuCoin readers + fixtures + tests (time zone from header, order-id de-duplication, KCS fee, unknown status stops).
2. UI: KuCoin card, export help, guide page; 375 px check.
3. Maintainer checks real files locally against their own spreadsheet.

## Verification

- `npm run lint`, `npm run typecheck`, `npm test`.
- Cross-exchange example (made-up numbers, all in 2026, BNB rate 1 EUR = 1.0800 USD on the trade day):
  1. KuCoin: buy 2,000 USDT for €1,850.00 on USDT-EUR, no fee. USDT cost €1,850.00.
  2. KuCoin withdraws 2,000 USDT; Binance deposit of 2,000 USDT an hour later: paired (step 14 decision 6), no tax.
  3. Binance: spend 2,000 USDT, receive 1 ETH, fee 0.001 ETH. Value €1,851.85; USDT gain €1.85; 0.999 ETH at
     €1,851.85.
  4. Binance withdraws 0.999 ETH, KuCoin deposit 0.998 ETH 2 hours later: paired, network fee 0.001 ETH: pool
     0.998 ETH, cost still €1,851.85.
  5. KuCoin sells 0.5 ETH on ETH-EUR for €1,100.00, fee €1.10: cost €1,851.85 × 0.5 ÷ 0.998 = €927.78, price
     €1,098.90, gain €171.12.

  Code 5082: sale prices €2,950.75, costs €2,777.78, gains €172.97, losses €0.00.

- Time zone: a sale at 23:30 on 31 December in a `UTC+00:00` file falls on 1 January (Sofia) and in the next tax year.
- The maintainer loads their real files locally; no real values in the repo, PR or commits.
