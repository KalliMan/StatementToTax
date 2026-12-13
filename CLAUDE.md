# StatementToTax — guide for Claude and contributors

StatementToTax is a free, open-source, browser-only web app. A Bulgarian tax resident uploads exports from
their broker and sees exactly what to type into the annual tax return (ГДД по чл. 50 ЗДДФЛ) on the NAP portal,
field by field, for **Appendix 5 (Table 2)** and **Appendix 8 (Parts I and III)**, with an explanation of how
every number was worked out.

**No file ever leaves the user's device.** No backend, no accounts, no payments, no analytics on file content.

Stack: TypeScript, React, Vite, Vitest. Hosted on GitHub Pages at `statementtotax.com`.

## Working rules for Claude sessions

- **Opus plans, Sonnet implements, both at high effort.** Every non-trivial step gets a plan in
  `docs/plans/<step>-<topic>.md` (format: Goal, Decisions, Files, Patterns to copy, Contracts, Edge cases &
  don'ts, Steps, Verification). The implementer follows the plan and **stops and asks** when something is
  missing or would force a design decision.
- **One step = one pull request** for Kalin to review. Branch names: `step-<n>-<topic>`.
- Do not run two Claude sessions (for example this repo in VS Code and a cloud/desktop session) on the same
  folder at the same time. Pull `main` before starting.
- Run `npm run lint`, `npm run typecheck` and `npm test` before every commit (available from step 1).

## Product rules (do not break)

1. **Never guess.** Any row, file or situation the tool does not fully understand **stops the calculation**
   with a clear message naming the file, the row number and the reason. No silent skipping, no defaults that
   change a number without telling the user.
2. **Unsettled legal points are visible, not decided silently.** Each one lives in the open-questions registry
   (`src/tax/bg/openQuestions.ts`, from step 2) with an id, a plain explanation, the default the tool uses,
   and the alternatives. Code that depends on one references its id in a comment
   (`// OPEN QUESTION: <id>`), and the results screen lists every open question that affected the user's
   numbers. Current open questions:
   - `leva-cost-rounding`: pre-2026 costs are converted to leva at the BNB rate of the purchase day and then to
     euro at 1.95583. Whether rounding to 2 decimals happens per lot or only on the total is not settled.
   - `no-rate-day`: no published rule for weekends and holidays. Default: the last rate published before
     that day.
   - `vmware-broadcom-exchange`: how the November 2023 VMware → Broadcom exchange (shares plus cash) sets the
     cost of the Broadcom shares. The user enters that cost by hand; the tool never derives it.
   - Also flagged in the research: Revolut Flexible Cash Funds, staking, whether some ETFs go in Appendix 8
     Part I, whether a Luxembourg SICAV fund held through a Bulgarian bank goes in Appendix 8 Part I.
3. **Bulgarian interface first, English-ready.** Every user-visible string comes from the i18n dictionaries
   in `src/i18n/` (Bulgarian is the default and the source of truth). No hard-coded UI text in components.
4. **Brokers are plug-ins.** Each broker (and each file type of a broker) is a separate reader in
   `src/brokers/<broker>/` that turns a file into broker-neutral events. Readers never apply tax rules; the
   tax module never knows which broker an event came from, except for display. Adding Trading 212, IBKR or
   an international broker must not touch the engine.
5. **Tax rules are versioned per country and tax year** (`src/tax/bg/...`). The v1 target is **tax year 2026**
   (return filed 10 January – 30 April 2027, amounts in euro).
6. **Exact decimal arithmetic** (decimal.js). Never use JavaScript floating point for money, quantities or
   rates. Decimals cross module boundaries as strings or `Decimal`, never `number`.
7. **Every number is traceable** to the rows of the user's files it came from (file name and row number) and
   to the dates and rates used.
8. **Free-tier limit:** a single setting, `freeTierBrokerLimit` in `src/config.ts`, `null` (off) for now.
   Paid plans, accounts and admin access are **not** part of this build.
9. **Sales are taxable by default.** Execution-venue exemptions are not detected in v1.
10. **PDF files are refused** with a clear message saying which export to download instead.

## Tax rules the engine implements (Bulgaria, tax year 2026)

- **Sales of shares and ETFs** → Appendix 5, Table 2, code 508: totals of sale prices, acquisition costs,
  realised gains and realised losses. Gain per sale = sale price − cost. Taxable: 10% on (gains − losses) ×
  90%; losses are not carried to other years.
- **Cost method: weighted average** price of the holding at the date of each sale, across all brokers the
  user loads. Fees add to cost. Not FIFO.
- **Foreign dividends** → Appendix 8, Part III, code 8141, credit method: Bulgarian tax 5% of gross, minus
  foreign tax withheld, capped at the Bulgarian tax.
- **Holdings on 31 December** → Appendix 8, Part I: country, quantity, acquisition date, cost in original
  currency and in euro, one row per holding.
- **Currency conversion:** from 1 January 2026 each amount is converted to euro at the BNB reference rate of
  the euro against that currency on the date of the event; each side of a sale uses its own date. Amounts from
  before 2026 are converted to leva at the BNB rate of their date, then to euro by dividing by **1.95583**
  (never rounded), result rounded to 2 decimals half up (see open question `leva-cost-rounding`).
  Broker FX rates, broker P&L and broker cost basis are **never** used.
- Dates are the **Sofia local date** of the event (a late-evening UTC trade can fall on the next Bulgarian day).
- **E\*Trade RSU** cost = Vest Date FMV on the vest date at that day's BNB rate; ESPP cost = price paid plus
  the discount taxed as employment income. E*Trade's US cost basis is not used. Vest income itself is out of
  scope; the user confirms it was taxed through payroll.

## Architecture (target)

```
src/
  core/         broker-neutral event model, Decimal helpers, Issue type
  brokers/      one folder per broker; registry.ts lists available readers
  rates/        loading of the static BNB rate files shipped with the app (offline)
  tax/bg/       Bulgarian rules: conversion, weighted average, appendices, openQuestions.ts
  i18n/         bg.ts (default), en.ts (typed to the same keys)
  ui/           wizard: Broker → Files → Check → Results (mirrors the NAP form)
  config.ts     app settings, including freeTierBrokerLimit
scripts/        build-time tools (e.g. fetching BNB rates into data files)
docs/plans/     implementation plans, one per step
```

Pipeline: readers → merge and de-duplicate → validate (holdings never negative, unknown corporate actions
stop the run) → enrich (ISIN, country, Sofia date) → tax module → results with explanations.

## Delivery steps

1. Project setup, tests, CI, GitHub Pages deployment.
2. Calculation engine on the common event format (rates, conversion, weighted average, Appendix 5 and 8),
   tested against hand-worked examples.
3. Revolut reader (account statement CSV + P&L statement CSV) and the UI flow. Target mid-February 2027.
4. E*Trade reader (Gains & Losses Expanded xlsx; Benefit History), checked against Kalin's files. Target
   early March 2027.
5. Manual entry form for holdings without a file (for example DSK funds).

## Reference material (Kalin's private Claude artifacts)

- Viability research (tax rules, sources, competition, risks): https://claude.ai/artifact/KsasAQq3LWjTEWLKZ6Y8xf
- Broker export formats and common data model: https://claude.ai/artifact/KrhBvq6ka7ovBCZgmVfGfz
- UI design, "Recommended mix" (wizard, results mirroring the NAP form with Copy buttons, a "въведено" tick
  per field, and a side panel explaining each number): https://claude.ai/artifact/KdKDzuDSj84ai46CJ7AJL3#play-Mix

The UI design colours: teal `#0F5C5A` (primary), ink `#16181D`, page `#F6F6F3`, NAP-form header navy
`#1F3B63`; fonts Inter and IBM Plex Mono for numbers. The design's plan chip, upsell box and "Платен план"
badges are mock-ups of a future option and are not built in v1 (only the `freeTierBrokerLimit` setting).

## Disclaimer

The tool is not tax advice; the user is responsible for their return. The UI shows this on the results page.
