# Step 9b: Bulgarian guide pages for search

## Goal

Answer the questions Bulgarian investors type into Google ("как да декларирам акции от Revolut", "Приложение 8
дивиденти", "RSU E*Trade данъци", "курс на БНБ за акции") with short static pages that link to the tool. The
maintainer picked six pages plus a hub (14 Dec 2026).

## Decisions

- **Plain HTML pages under `nasoki/<slug>/index.html`**, built as extra Vite inputs (`vite.config.ts` reads the
  folders). No React and no JavaScript of their own, so every crawler reads them as they are. They get the same CSP
  and Cloudflare beacon as the app through `transformIndexHtml`.
- **Bulgarian only.** They are content pages, not app UI, so they do not go through `src/i18n/`. An English version
  would need its own URLs and hreflang; not now.
- **Content follows the rules in CLAUDE.md and the open-questions registry**, nothing more. Every open question a page
  touches is shown as „Отворен въпрос“ with the tool's default, as on the results page. Examples use made-up numbers.
  No claims about treaty rates or W-8BEN, which the engine does not model.
- **Visible FAQ plus `FAQPage` and `BreadcrumbList` JSON-LD.** Every question in the JSON-LD is shown on the page
  (a test checks this).
- **One link from the app:** „Ръководства за декларацията“ in the footer (i18n key `footer.guides`), so crawlers
  find the hub from the start page.
- Each page ends with the disclaimer and „Последна проверка: декември 2026 г.“; recheck the pages against the 2026
  form in January 2027.

## Files

- `nasoki/index.html` (hub), `nasoki/<slug>/index.html` × 6, `nasoki/guide.css`.
- `vite.config.ts` (build inputs), `public/sitemap.xml`, `src/app/layout/Footer.tsx`, `src/i18n/bg.ts`, `en.ts`.
- `src/app/guidePages.test.ts`: title, description, canonical, one h1, sitemap entry, FAQ visible, internal links
  exist.

## Adding a page

Create `nasoki/<slug>/index.html` by copying an existing guide (head, header, CTA, FAQ, footer), add its JSON-LD,
link it from the hub and the „Още ръководства“ lists, and add it to `public/sitemap.xml`. The test fails until the
sitemap and the hub have it.

## Verification

`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`; pages at 375 px and 1280 px have no sideways
scroll; the app footer links to the hub.
