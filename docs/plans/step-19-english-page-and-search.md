# Step 19: English page and search wording

## Goal

Let people find the site in Google with Bulgarian and with English searches. The domain was registered on
13 December 2026, so the site is new to search engines; step 9 already made the Bulgarian pages readable to them. What
was missing: the English version had no address of its own, and the start page never said "дивиденти" or "помощ" in its
visible text and did not mention crypto in its title and description.

## Decisions

- **`/en/` is the same app, opened in English** (`en/index.html`, prerendered like `/`). `main.tsx` reads the language
  from `<html lang>`. This replaces the "one URL only" decision of step 9.
- **The language buttons stay buttons.** They do not change the address: loading `/en/` would discard the files the
  user has already added.
- **`hreflang` on both pages** (`bg`, `en`, `x-default` = `/`), each with its own canonical address.
- **The guides and the contact page stay Bulgarian only.** The hub's footer links to `/en/`, so crawlers reach it by a
  link and not only through the sitemap.
- **`WebSite` structured data on `/` only**, for the site name Google shows. Google reads it from the home page.
- **Search Console is verified by a DNS record**, not by a file or tag in the repo: it covers `www`, `http` and every
  page, and nothing has to stay in the code.

## Files

- `index.html`, `en/index.html`, `vite.config.ts`, `scripts/prerender.ts`, `src/app/prerender.tsx`, `src/main.tsx`.
- `src/i18n/bg.ts`, `en.ts` (`home`), `public/sitemap.xml`, `nasoki/index.html`.
- `src/app/startPages.test.ts`, `src/app/prerender.test.tsx`, `e2e/site.spec.ts`.

## Edge cases & don'ts

- Change the head of both start pages together; the test checks that they name each other.
- Do not add `/en/` guides without `hreflang` pairs on the Bulgarian ones.

## Verification

`npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run build`, `npm run e2e`; both
`dist/index.html` and `dist/en/index.html` contain their start page.
