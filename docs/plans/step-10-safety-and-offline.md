# Step 10: safety page and offline mode

## Goal

1. Explain, in Bulgarian, what the tool does with the user's files and why it is safe, in a way the user can check
   themselves (DevTools Network tab, the source code, airplane mode).
2. Make the site work without internet once it has been opened: every page, the BNB rate files, fonts and the
   example all come from a cache kept by the browser. The site can also be installed as an app.

## Decisions

- **The safety page is a static page, `nasoki/sigurnost/`,** built like the guide pages (step 9b): plain HTML, no
  JavaScript of its own, Bulgarian only, FAQ with `FAQPage` JSON-LD, listed in the hub and the sitemap. It covers:
  what the tool does, where the files go (nowhere), what the network carries (the site's own static files and the
  analytics beacon), what Cloudflare Web Analytics sends and does not send, the Content-Security-Policy, how to
  check it (Network tab, offline test, source code), and what we cannot promise (the user's own device, browser
  extensions).
- **Links from the app:** the header badge „Файловете не напускат устройството ви“ becomes a link to the page, and
  the footer gets „Сигурност и поверителност“ (i18n key `footer.safety`, English text too).
- **Hand-written service worker, no new dependency.** `scripts/build-service-worker.ts` runs last in `npm run build`,
  lists every file in `dist/`, and writes `dist/sw.js` from `scripts/service-worker.js` with that list and a version
  (a hash of all file contents). A plugin such as `vite-plugin-pwa` would pull in Workbox; for a safety-minded
  open-source tool a 60-line worker anyone can read is the better trade.
- **Caching:** on install the worker downloads every file into a cache named after the version (all-or-nothing). Page
  loads (navigations) go to the network first and fall back to the cache when offline, so online users always get
  the latest pages. Every other same-origin GET is served from the cache first, then the network. Requests to other
  origins (the analytics beacon) are not touched: offline they fail silently, which the beacon already tolerates.
- **No `skipWaiting`.** A new version waits until every tab of the old one is closed, so an open page never loses a
  rate file chunk it still needs. On activate the worker deletes caches of older versions.
- **Registered only in production builds** (`import.meta.env.PROD`), from `src/lib/serviceWorker.ts`, after the
  page has loaded. Registration errors are ignored: the site works without the worker.
- **Web app manifest** `public/manifest.webmanifest` (name, colours, start URL `/`, `display: standalone`, icons
  192 and 512 px generated from `favicon.svg`). Linked from `index.html`. The CSP needs no change: the worker and
  the manifest are `'self'`.

## Files

- `nasoki/sigurnost/index.html`, `nasoki/index.html` (hub), other guides' „Още ръководства“ untouched,
  `public/sitemap.xml`.
- `src/app/layout/Header.tsx`, `Footer.tsx`, `layout.css`, `src/i18n/bg.ts`, `en.ts`.
- `scripts/service-worker.js` (template), `scripts/build-service-worker.ts`, `scripts/lib/precache.ts` (pure helpers)
  with `src/app/precache.test.ts`; `package.json` build script.
- `src/lib/serviceWorker.ts`, `src/main.tsx`.
- `public/manifest.webmanifest`, `public/icon-192.png`, `public/icon-512.png`, `index.html`.
- `README.md` privacy section.

## Edge cases & don'ts

- `sw.js` itself must not be precached, and GitHub Pages serves it with a short cache time, so updates are found.
- `index.html` files are cached under their folder URL (`/nasoki/kurs-bnb/`) as well as the file name.
- The 2.5 MB of rate data is precached; that is fine for one download, and it is what makes offline work.
- Never cache cross-origin requests or anything that is not a GET.
- Never claim more than is true about Cloudflare: we list what its documentation says the beacon sends and tell the
  user how to look at the request themselves.

## Verification

`npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run build`. Then in Chromium against
`vite preview`: load the site, wait for the worker, go offline, reload, open the example and get to the results,
open a guide page. Safety page at 375 px and 1280 px without sideways scroll.
