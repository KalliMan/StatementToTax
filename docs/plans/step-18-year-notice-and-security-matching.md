# Step 18: year notice, matching a share across brokers, and two dead ends

## Goal

Three findings of the app review of 22 December 2026, all reproduced with made-up files:

1. Before 31 December the app shows a full return for the year as if it were final.
2. A file without ISIN (Revolut statement, E\*Trade) takes the ISIN of the same ticker at another broker, without a
   word. Two companies with one ticker are merged; one company under two tickers stays split. Both are guesses
   (product rule 1).
3. Two runs stop with "check your files" although the user did nothing wrong: one security bought in two currencies
   (`mixed-currency-holding`), and a ticker whose ISIN changed (`instrument-conflict`, and before it
   `t212-split-unpaired` or `ibkr-positions-mismatch` when the change came with a reverse split).

## Decisions

### A. The year is not over

1. The year is over when today's **Sofia date** is after 31 December of `config.taxYear`. The user's clock is used.
2. Until then the Check step (when the calculation succeeds) and the Results step show a notice: the numbers are
   preliminary, trades and dividends until 31 December will change them, download the files again after that day.
3. Until then the two holdings titles and the "no holdings" text say "to date (22.12.2026)", not "on 31.12.2026".
   The titles copied from the NAP form (Results) stay as in the form.
4. Until then the CSV is called `statementtotax-2026-preliminary.csv`, because a saved file outlives the notice.
5. The made-up example behaves as if the year is over: its data is not the user's.

### B. Which rows are the same security

1. New pure module `src/pipeline/securities.ts`, run in `compute` after the crypto steps and before `enrich`.
2. **Nodes.** `isin:<ISIN>` (one per ISIN, whatever the ticker), and `broker:<broker>|<SYMBOL>` for a broker whose own
   files give no ISIN for that ticker. Crypto and interest payers (kind `other`, INTEREST events) take no part.
3. **Within one broker** a ticker is one security: rows without ISIN take the ISIN that the same broker's files give
   (Revolut statement and P&L), as today, without a question.
4. **Across brokers** nothing is assumed. For each ticker, its nodes are ordered: ISIN nodes by their first event
   time then ISIN; then broker nodes by broker id, `manual` last. Every node after the first is a question: the same
   as one of the securities before it, or a separate one. A question whose ticker has an earlier unanswered question
   waits for it. Files that all give the same ISIN raise no question.
5. **Manual entries without ISIN** join the only security with that ticker without a question: the user typed that
   ticker, and the form says it must be the one in the file. With two or more securities they are asked about.
6. A question about a file without ISIN and one candidate has "the same" preselected; the user still confirms it with
   the button. A question about two ISINs has nothing preselected: a changed ISIN and two companies are both common.
7. **One company under two tickers** cannot be seen in the data. The Check step has a closed block "One company under
   two tickers?" where the user joins two securities, and can undo it. It is shown also when the run is blocked,
   because a split company often ends in `holding-negative`.
8. A joined security takes the ticker and ISIN of its latest event. When one ticker ends up as two or more
   securities, each symbol gets a suffix, `VOD (GB00BH4HKS39)` or `ACME (revolut)`, so that everything keyed by symbol
   (country answers, holding keys, labels) keeps them apart.
9. `instrument-conflict` stays only for what cannot be resolved: a broker with rows without ISIN and two ISINs for
   that ticker which the user says are different securities. Its text says what to do.
10. Questions stay on screen with their answers, as the crypto ones do. The country questions come after them.

### C. An ISIN that changed with a reverse split

1. Trading 212: a close and an open row that found no partner by ISIN are paired by ticker and minute, when exactly one
   of each is left. The SPLIT event carries the ISIN of the open row. The question of B then joins the two ISINs.
2. Interactive Brokers: two split rows of one file with the same symbol, time and ratio, one with a negative and one
   with a positive quantity, are the two halves of one split. One event, one position move. The Open Positions check
   still guards it.

### D. One security bought in two currencies

1. New open question `mixed-currency-cost`, default `first-purchase-currency`, alternative `one-row-per-currency`. No
   published rule was found (searched 22 December 2026).
2. The euro cost is the sum of each purchase converted at its own date, exactly as before; Appendix 5 does not
   depend on the question. Only "cost in the original currency" (Appendix 8, Part I) does: a purchase in another
   currency than the holding's first one is converted with `toCurrency` at the BNB rates of its day, as
   `fee-other-currency` does for fees.
3. `mixed-currency-holding` is removed (code, texts, tests).

## Contracts

```ts
// src/core/events.ts or src/pipeline/types.ts
export interface SourcedInstrument { broker: string; instrument: Instrument }   // PreparedInput.instruments

// src/pipeline/securities.ts
export interface SecurityRef { key: string; symbol: string; isin?: string; name?: string; brokers: string[] }
export interface SecurityQuestion {
  id: string;                    // `${SYMBOL}|${node key}`
  reason: 'no-isin' | 'other-isin';
  subject: SecurityRef;
  targets: SecurityRef[];        // one per distinct security before it
  suggested?: string;            // key of a target
}
export const SEPARATE = 'separate';
export function resolveSecurities(events, instruments: SourcedInstrument[], answers: UserAnswers): {
  events: BrokerEvent[]; instruments: Instrument[]; issues: Issue[];
  questions: SecurityQuestion[]; unanswered: SecurityQuestion[];
  securities: SecurityRef[];               // what the join block offers
  joins: [SecurityRef, SecurityRef][];     // the user's joins that apply
};

// UserAnswers
securities?: Record<string, string>;       // question id -> target key or 'separate'
sameSecurity?: [string, string][];         // node keys joined by the user

// ComputeOutcome: every status after the first blocking check also carries
interface SecurityInfo { securityQuestions?: SecurityQuestion[]; securities?: SecurityRef[]; joins?: [SecurityRef, SecurityRef][] }

// LotDetail
convertedCost?: Money;   // the purchase in the holding's currency when it was paid in another
```

An answer counts when its key is `separate` or an earlier node of that ticker; otherwise the question is open again.
Joins whose keys no longer exist are ignored.

## Files

- A: `src/lib/taxYear.ts`, `src/contexts/wizard/useYearOver.ts`, `src/components/YearNotice.tsx`, `CheckStep`,
  `YearEndHoldings`, `CryptoHoldingsTable`, `ResultsStep`, `exportCsv.ts`.
- B: `src/pipeline/{securities,types,prepare,compute,enrich,index}.ts`, wizard actions, `src/features/check/`
  (`SecurityForm.tsx`, `SameSecurityForm.tsx`, `CheckStep`, `useCalculation`).
- C: `src/brokers/trading212/history.ts`, `src/brokers/ibkr/other.ts`.
- D: `src/tax/bg/walk/{acquisitions,yearEnd}.ts`, `results.ts`, `openQuestions.ts`, `src/core/openQuestionUse.ts`,
  `src/features/results/explain.ts`.
- All: `src/i18n/{bg,en}.ts`, `CHANGELOG.md`, `CLAUDE.md` (open questions list).

## Patterns to copy

`TransferForm.tsx` and `MigrationForm.tsx` (radio questions with a confirm button), `src/pipeline/transfers.ts`,
`convertedFee` (end to end, for `convertedCost`), `src/test/multiBrokerFiles.ts` (made-up files).

## Edge cases and don'ts

- No number may change for input that raised no question and did not stop before. No existing expected value is edited.
- The result must not depend on the order in which files were added.
- A question never appears for one broker alone with one ISIN per ticker, or for brokers that all give the same ISIN.
- The user's country answers are keyed by symbol; a separated security must be asked for its own country.
- Tests must not depend on the day they run: the unit test setup and the browser tests fix the date after the tax
  year; the notice's own tests set another date.
- Made-up data only.

## Verification

`npm run lint`, `typecheck`, `format:check`, `test`, `build`, `e2e`. Screenshots of the new blocks at 1280 and 375 px.
