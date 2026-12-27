# StatementToTax — guide for Claude and contributors

StatementToTax is a free, open-source, browser-only web app. A Bulgarian tax resident uploads exports from
their broker and sees exactly what to type into the annual tax return (ГДД по чл. 50 ЗДДФЛ) on the NAP portal,
field by field, for **Appendix 5 (Table 2)** and **Appendix 8 (Parts I and III)**, with an explanation of how
every number was worked out. It also fills in Appendix 6 (interest, code 603) with Appendix 9 (Part II), and,
for payouts Meta made to a creator, **Appendix 3 (Part I, up to row 6)** or Appendix 6, code 606.

**No file ever leaves the user's device.** No backend, no accounts, no payments, no analytics on file content.

Stack: TypeScript, React, Vite, Vitest. Hosted on GitHub Pages at `statementtotax.com`.

## Working rules for Claude sessions

- **Opus plans, Sonnet implements, both at high effort.** Every non-trivial step gets a plan in
  `docs/plans/<step>-<topic>.md` (format: Goal, Decisions, Files, Patterns to copy, Contracts, Edge cases &
  don'ts, Steps, Verification). The implementer follows the plan and **stops and asks** when something is
  missing or would force a design decision.
- **One step = one pull request** for the maintainer to review. Branch names: `step-<n>-<topic>`.
- Do not run two Claude sessions (for example this repo in VS Code and a cloud/desktop session) on the same
  folder at the same time. Pull `main` before starting.
- Run `npm run lint`, `npm run typecheck` and `npm test` before every commit (available from step 1).
- **Never submit real user data (hard rule, the maintainer, 14 Dec 2026).** No real broker file, row, ticker of a real
  holding, amount, date, ISIN, account detail or screenshot of real results may be committed, pushed, or put in
  a PR title, description, comment, commit message or code comment. Real exports live only outside the repo
  (the maintainer keeps them in a local folder next to the repo) and are read locally to check a reader. Tests, fixtures,
  examples and PR screenshots use made-up data only. Before each push, check the diff and the PR text for
  anything taken from a real file; if something slipped through, replace it and tell the maintainer. On the
  maintainer's PC, local git hooks (not in the repo) block any commit or push that contains a value from the
  real sample files.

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
   - Also in the registry (`src/tax/bg/openQuestions.ts`): `app8-part1-grouping`, `etf-in-appendix8`,
     `same-day-order` (a purchase and a sale on one day with no time of day: purchases first), `sale-fees`,
     `fee-other-currency` (a fee in another currency than the price), `mixed-currency-cost` (one security bought in
     different currencies), `employee-share-cost`, `creator-income-kind` (which kind of income a creator's payouts
     are: only the user chooses), `payout-amount` (what Meta paid, not what arrived), and `crypto-rewards`,
     `crypto-holdings-declaration`, `crypto-cost-method`, `crypto-transfer-out`,
     `crypto-token-migration` (step 13), `revolut-dividend-gross` (when Revolut's P&L is in a different
     currency, the dividend's gross is derived from the net amount and the P&L withholding ratio).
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
- **Payouts to creators** (Facebook, Instagram) → the user chooses the kind of income for each monetization
  tool, the tool never does: codes 306 and 307 (25% flat expenses) and 304 (40%) in Appendix 3, Part I, up to
  row 6; ads → Appendix 6, code 606, no expenses; a trader's activity → listed only (Appendix 2 is not filled in).
  Social security, VAT, advance tax and tax withheld on a payout are not calculated; withheld tax is refused.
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

The code has two halves: a **framework-free engine** (no React, no browser APIs beyond what tests can run in
Node) and a **React front end organised by feature**, in the style of the What2Eat front end,
a separate project of the maintainer's.

```
src/
  # Engine (pure TypeScript, unit-tested, never imports from app/, features/, contexts/ or components/)
  core/         broker-neutral event model, Decimal helpers, dates, Issue type
  brokers/      one folder per broker; registry.ts lists available readers
  rates/        loading of the static BNB rate files shipped with the app (offline)
  tax/bg/       Bulgarian rules: conversion, weighted average, appendices, openQuestions.ts
  pipeline/     files → readers → merge → enrich → calculate, called by the front end

  # Front end (feature per folder)
  app/          App.tsx, AppProviders.tsx, layout/ (page chrome: header, footer) — chrome lives only here
  features/     one folder per feature, owning its components, hooks, reducer and UI types:
                brokerPick/, upload/, check/, results/, manualEntry/ (step 5)
  contexts/     state shared across features only; one folder per context with 4 files:
                <X>ActionTypes.ts, <X>Reducer.ts (pure), <X>ContextProvider.tsx,
                use<X>Context.ts (named actions; throws outside the provider). Example: contexts/language/
  components/   shared presentational pieces used by more than one feature
  lib/          small shared helpers for the UI (number and date formatting, clipboard, the form's sections)
  i18n/         bg.ts (default), en.ts (typed to the same keys)
  config.ts     app settings, including freeTierBrokerLimit
scripts/        build-time tools (e.g. fetching BNB rates into data files, prerendering the start page)
en/             the HTML head of the English start page, /en/ (same app; see docs/plans/step-19-english-page-and-search.md)
nasoki/         static Bulgarian guide pages for search (plain HTML, see docs/plans/step-9b-guide-pages.md)
docs/plans/     implementation plans, one per step
```

ESLint enforces the direction of imports: the engine never imports the front end, readers and `core/` never
import `tax/` or `pipeline/`, and `contexts/`, `components/` and `lib/` never import a feature.

Front-end conventions (from What2Eat): state private to one feature lives inside that feature (same 4-file
pattern when it needs a reducer); no business logic in JSX (it goes in hooks, reducers or the engine);
components `PascalCase.tsx`, other files `camelCase.ts`; `.ts` unless the file has JSX; no TS `enum` (use
union types or `as const`); every page works at 375px width. Step 1 put the header in `src/ui/` and the
language context in `src/i18n/`; step 3 moves them to `app/layout/` and `contexts/language/`.

**If a backend is ever added, it is C# with Clean Architecture** (as in What2Eat: Domain and Application in
Core, Infrastructure separate, dependencies pointing inward). v1 has no backend.

Pipeline: readers → merge and de-duplicate → validate (holdings never negative, unknown corporate actions
stop the run) → enrich (ISIN, country, Sofia date) → tax module → results with explanations.

## Delivery steps

1. Project setup, tests, CI, GitHub Pages deployment.
2. Calculation engine on the common event format (rates, conversion, weighted average, Appendix 5 and 8),
   tested against hand-worked examples.
3. Revolut reader (account statement CSV + P&L statement CSV) and the UI flow. Target mid-February 2027.
4. E*Trade reader (Gains & Losses Expanded xlsx; Benefit History), checked against the maintainer's files. Target
   early March 2027.
5. Manual entry form for holdings without a file (for example DSK funds).
6. Trading 212 reader (history CSV) and Interactive Brokers reader (Activity Statement CSV), see
   `docs/plans/step-11-trading212-ibkr-readers.md`. To be checked against real exports locally by the maintainer.
7. Revolut crypto account statement (CSV) → Appendix 5, Table 2, code 5082; crypto held on 31 December shown
   as information; see `docs/plans/step-13-revolut-crypto.md`.
8. Binance crypto (Transaction History CSV): coin-to-coin trades, fees in another coin, transfers between
   exchanges, same code 5082; see `docs/plans/step-14-binance-crypto.md` (draft; step 0 pending).
9. KuCoin crypto exports, on top of step 14's engine work; see `docs/plans/step-15-kucoin-crypto.md` (draft).
10. Facebook and Instagram payouts to creators → Appendix 3 or Appendix 6, by the kind of income the user chooses;
    see `docs/plans/step-21-facebook-payouts.md` (21a, payouts typed in by hand, is built; 21b, a reader for Meta's
    files, is a draft).

## Reference material (the maintainer's private Claude artifacts)

- Viability research (tax rules, sources, competition, risks): https://claude.ai/artifact/KsasAQq3LWjTEWLKZ6Y8xf
- Broker export formats and common data model: https://claude.ai/artifact/KrhBvq6ka7ovBCZgmVfGfz
- UI design, "Recommended mix" (wizard, results mirroring the NAP form with Copy buttons, a "въведено" tick
  per field, and a side panel explaining each number): https://claude.ai/artifact/KdKDzuDSj84ai46CJ7AJL3#play-Mix

The UI design colours (December 2026 refresh, tuned to the NAP portal so it no longer resembles other Bulgarian
tax sites): NAP blue `#0054A4` (primary), ink `#1A1F29`, page `#F3F5F8`, NAP-form header navy `#1F3B63`; fonts
Fira Sans and IBM Plex Mono for numbers. Colours are CSS variables in `src/styles/global.css` (mirrored in
`nasoki/guide.css`); never copy NAP's crest or logo. The design's plan chip, upsell box and "Платен план"
badges are mock-ups of a future option and are not built in v1 (only the `freeTierBrokerLimit` setting).

## Disclaimer

The tool is not tax advice; the user is responsible for their return. The UI shows this on the results page.
