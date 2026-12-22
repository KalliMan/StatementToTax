# Fix the daily BNB rate refresh

## Goal

The `Refresh BNB rates` workflow runs again, and the shipped rates reach the latest published day.

## Cause

BNB's firewall answers many requests with HTTP 200 and an HTML page ("This page can't be displayed") instead of
the CSV. The script made about 120 requests per run and stopped at the first such page. Requests made with
Node's `fetch` were rejected about half of the time, requests made with `node:https` far less often.

## Decisions

- Download with `node:https`, a new connection each time, sending only the user agent.
- Retry anything that is not a CSV, with pauses from 3 seconds to 5 minutes.
- Download only the quarters a file does not cover yet (15 requests on a normal day). `--full` downloads all.
- A download that lost a day the shipped file has is an error.
- One failed file does not stop the others; three in a row stop the run. The workflow commits what did download
  and then marks the run failed. A second cron run later in the evening tries again.
- BNB stays the only source.

## Files

`scripts/fetch-bnb-rates.ts`, `scripts/lib/bnbDownload.ts`, `scripts/lib/rateRefresh.ts` (both with tests),
`.github/workflows/refresh-rates.yml`, `src/rates/data/*/2026.json`, `CHANGELOG.md`.

## Verification

`npm run lint`, `npm run typecheck`, `npm test`, a real `npm run rates:fetch`, and one download from a GitHub
runner.
