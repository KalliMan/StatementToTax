# Step 17: browser tests and multi-broker tests

## Goal

The unit and component tests passed while a review of the app still found bugs: nothing tested the built site in a
real browser, and almost nothing loaded several brokers together.

## Decisions

- Playwright with Chromium only, run against `vite preview` of the production build (bundle, CSP, service worker).
- Every browser test also fails on a request that is not a `GET` to the site itself (the page-view counter is answered
  locally) and on any console error. The one exception is Chromium's note that `frame-ancestors` has no effect in a
  `<meta>` policy.
- Numbers are read from the downloaded CSV file, which holds every field of the results.
- Multi-broker numbers are worked out by hand, in euro only, so that no exchange rate is involved.

## Files

- `playwright.config.ts`, `e2e/` (`helpers.ts`, `brokers.spec.ts`, `site.spec.ts`, `tsconfig.json`)
- `src/pipeline/multiBroker.test.ts`, `src/test/multiBrokerFiles.ts` (made-up files, shared by both kinds of test)
- `.github/workflows/ci.yml`: install Chromium and run `npm run e2e` on every pull request

## Edge cases and don'ts

- Made-up data only.
- `@playwright/test` is pinned to an exact version, because each version needs its own browser build.

## Verification

`npm test`, `npm run e2e`, `npm run lint`, `npm run typecheck`, `npm run format:check`.

## Not covered

Other browser engines (Firefox, Safari), the contact form and the guide pages.
