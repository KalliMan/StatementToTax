# Fix: a purchase fee in another currency than the price

## Goal

A Trading 212 euro account buys a US share: price in USD, conversion fee in EUR. The engine stopped with
`mixed-currency-holding`. It must calculate.

## Decisions

- Euro cost = gross converted + fee converted, each from its own original amount (unchanged mechanism).
- Cost in original currency (Appendix 8 Part I) stays in the currency of the price. A fee in another currency is
  converted with the BNB rates of the purchase day, 2 decimals. Open question `fee-other-currency`.
- Purchases priced in different currencies still block.

## Files

`src/tax/bg/{calculate,conversion,results,openQuestions}.ts`, `src/features/results/{explain,renderExplain}.ts`,
`src/i18n/{bg,en}.ts`, `CHANGELOG.md`, `CLAUDE.md`.

## Patterns to copy

The `feeCoin` detail on a lot and its explanation line.

## Contracts

`LotDetail.convertedFee?: { fee: Money; amount: string }`; `toCurrency(money, currency, date, rates)`.

## Edge cases & don'ts

Never derive a euro amount from the converted fee. Never use the broker's exchange rate. Crypto is unchanged.

## Steps

Engine, explanation and texts, tests.

## Verification

Engine tests for 2026 and pre-2026 purchases, a reader-to-result test, lint, typecheck, `npm test`.
