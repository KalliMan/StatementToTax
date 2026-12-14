# Step 9: Search visibility (SEO and link previews)

## Goal

Make statementtotax.com easy to find in Google and Bing and give it a good preview when the link is shared, without
changing what users see or adding anything that reads their files.

## Decisions

- **Prerender the start page at build time** (`scripts/prerender.ts`, after `vite build`). Crawlers that do not run
  JavaScript (Bing in part, link previews, AI search) saw only an empty `<div id="root">`. The start page needs no
  user data, so the HTML is the same for everyone. `main.tsx` keeps `createRoot`, which replaces the markup with the
  identical screen; no hydration, so no risk of a hydration mismatch.
- **One URL only.** The app is a single page with no routes, so the sitemap lists `/` and there is no hreflang (the
  English version has no URL of its own).
- **Structured data: `WebApplication` only.** No `FAQPage`: Google requires FAQ content to be visible on the page,
  and it is not.
- **Title and description** use the words people search for ("данъчна декларация", "акции", "дивиденти",
  "Приложение 5 и 8", "Revolut", "E*Trade") and stay within what Google shows (title ≤ 60 characters, description
  ≤ 160).
- **Preview image** made from `scripts/og-image.html` with made-up numbers only.

## Files

- `index.html`: title, description, canonical, theme colour, Open Graph and Twitter tags, JSON-LD, `<noscript>`.
- `public/robots.txt`, `public/sitemap.xml`, `public/og-image.png`, `public/apple-touch-icon.png`.
- `src/app/prerender.tsx` (+ test), `scripts/prerender.ts`, `scripts/og-image.html`, `package.json` build script.

## Edge cases & don'ts

- The JSON-LD block is a data block (`type="application/ld+json"`), so the CSP `script-src 'self'` does not apply.
- The prerender must not depend on `window` or `document` during render (effects do not run in `renderToString`).
- Analytics: the maintainer picked Cloudflare Web Analytics (cookie-free). It is on only when its site token is set in
  `vite.config.ts`; the CSP then allows exactly its two hosts. It must never see file
  content.

## Verification

`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`; `dist/index.html` contains the start page; the
built site still works in a browser (`npm run preview`).
