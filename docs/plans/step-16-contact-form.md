# Step 16: Contact form page

## Goal

A page at `/kontakt/` where a user writes to the maintainer through a form (name and email optional, message
required), in Bulgarian and English, without weakening the promise that the user's files never leave the device.
The plain email address stays on the page as an alternative.

## Decisions

An earlier thread chose a mailto link instead of a form, for three reasons. Each is handled here:

1. **The CSP blocks form submission** (`form-action 'none'`, `connect-src 'self'`). The form does not submit; it
   sends with `fetch`, so `form-action 'none'` stays on every page. `connect-src` gains one origin,
   `https://api.statementtotax.com`, **on the contact page only**. The tool page's policy is unchanged, so even
   a bug in the tool cannot reach the Worker. The policy per page is in `scripts/lib/csp.ts`, with a test.
2. **A third-party form service would read the messages.** No form service. The receiver is our own Cloudflare
   Worker (`workers/contact/`), in the Cloudflare account that already holds the domain, Email Routing and Web
   Analytics. It emails the text to the maintainer through Email Routing's `send_email` binding and keeps no copy:
   no storage binding, Workers Logs off, and the code logs only that sending failed, never the text or the address.
3. **People might attach tax files.** The form has no file field, the contact page is a separate bundle that never
   loads the tool (so it cannot see loaded files), the message is capped at 4000 characters and the request at
   16 KB, and a notice above the message box asks not to paste rows, account numbers or amounts.

Other decisions:

- **Separate HTML entry** (`kontakt/index.html` → `src/contact.tsx`), not a route inside the wizard: the app has no
  router, and a separate page is what lets it have its own CSP. It reuses `Header`, `Footer`, the language context
  and the styles.
- **Worker on its own subdomain** (`api.statementtotax.com`, a Workers custom domain), so it works whether or not
  the apex is proxied through Cloudflare. CORS allows only `ALLOWED_ORIGINS`; a request without an allowed `Origin`
  gets 403.
- **The inbox is a Worker secret** (`CONTACT_TO`), never in the repository. The sender is
  `formular@statementtotax.com`; the user's email, when given, becomes `Reply-To`.
- **Spam:** a honeypot field (a filled one gets a fake "ok" and nothing is sent) and Cloudflare's rate-limit
  binding (5 a minute per IP). Turnstile was left out: it needs a third-party script and frame on the page. Add it
  only if spam gets through.
- **One contract file** (`workers/contact/src/contract.ts`: limits, request and response types, validation) is
  imported by both the page and the Worker, so they cannot disagree.
- Footer links ("Пишете ни") in the app and the guide pages now point to `/kontakt/`. The safety page explains the
  one exception to "the browser talks only to two places".
- The Worker is deployed by hand (`workers/contact/README.md`); the GitHub Pages deploy does not touch it.

## Files

- `workers/contact/`: `wrangler.toml`, `tsconfig.json`, `README.md`, `src/contract.ts`, `src/handler.ts`,
  `src/mime.ts`, `src/index.ts`, `src/cloudflare.d.ts`, tests for contract, handler and MIME.
- `kontakt/index.html`, `src/contact.tsx`, `src/app/ContactPage.tsx`.
- `src/features/contact/`: `ContactCard.tsx`, `ContactForm.tsx`, `useContactForm.ts`, `sendContactMessage.ts`,
  `contactForm.css`, `ContactForm.test.tsx`.
- `scripts/lib/csp.ts` (+ test), `vite.config.ts`, `tsconfig.json` (reference to the Worker's tsconfig).
- `src/lib/links.ts` (`CONTACT_PAGE_URL`, `CONTACT_API_URL`), `src/i18n/bg.ts`, `src/i18n/en.ts`,
  `src/app/layout/Footer.tsx`, `nasoki/**/index.html` footers, `nasoki/sigurnost/index.html`,
  `public/sitemap.xml`, `README.md`, `CHANGELOG.md`.

## Contracts

`POST https://api.statementtotax.com/contact`, `Content-Type: application/json`:

```ts
{
  name: string;
  email: string;
  message: string;
  lang: 'bg' | 'en';
  website: string;
}
```

Answers `{ ok: true }` (200) or `{ ok: false, error }` with `invalid` (400/405/415), `too-large` (413),
`forbidden` (403), `rate-limited` (429), `server` (502). The page adds `offline` when `fetch` itself fails.

## Edge cases & don'ts

- Never add a file input, and never import the wizard, readers or engine into the contact bundle.
- Never log the message, the name or the email in the Worker.
- Line breaks in the name and header characters in the email are refused, and stripped again before building
  headers, so a message cannot add mail headers.
- When sending fails, the text stays in the box.
- Offline: the page itself is in the service worker's cache; sending shows the `offline` message.

## Steps

1. Contract, MIME builder and handler with tests; Worker entry and `wrangler.toml`.
2. Per-page CSP in `scripts/lib/csp.ts` with tests; new HTML entry in `vite.config.ts`.
3. Contact page, form, hook and i18n (bg, en), with component tests.
4. Footer links, safety page, sitemap, README, changelog.
5. Maintainer: verify the destination address in Email Routing, `wrangler secret put CONTACT_TO`,
   `wrangler deploy`, then the curl check in `workers/contact/README.md`.

## Verification

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
- `dist/kontakt/index.html` has `connect-src ... https://api.statementtotax.com`; `dist/index.html` does not.
- Page checked at 375px and 1280px.
- After deploy: the curl check, then one real message from the live page.
