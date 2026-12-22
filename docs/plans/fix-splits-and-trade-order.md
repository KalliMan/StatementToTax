# Fix: splits and the order of trades

## Goal

Four findings of the app review, reproduced with made-up data in `src/tax/bg/splitsOrder.test.ts`.

## Decisions

1. **A broker's split counts its own shares.** The holding keeps the shares per source. A count before must be that
   broker's shares, those plus the ones entered by hand, or the whole holding. The split multiplies every share.
2. **One split, several reports.** Reports of the same instrument from different sources within 10 days are one
   split, applied at the first broker report, with the warning `split-counted-once`. Ratios that differ stop the
   run (`split-conflict`). Two reports from one source stay two splits.
3. **Hand-entered shares** beside a count that is only the broker's own need a second report: Revolut's count is
   derived from its file, so missing history would give a wrong ratio.
4. **Order** (`src/core/order.ts`, shared by the engine and the country questions): Sofia date, split first, then
   the moment in time.
5. **No time of day:** purchases before sales of the same instrument and date (open question `same-day-order`).

## Don'ts

No change to any number where the old order and split handling were already right. No real data.

## Verification

`npm run lint`, `typecheck`, `format:check`, `test`, `build`.

## After this: cleanup (separate pull request, no behaviour change)

Split `calculate.ts` into one handler per event type, one "not enough shares" check, one duplicate-row check, and
move the types that the wizard state and Revolut's reader import from the wrong layer, with a lint rule.
