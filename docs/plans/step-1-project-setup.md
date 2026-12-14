# Step 1 — Project setup, tests, CI and GitHub Pages deployment

## 1. Goal

Turn the empty repository into a working Vite + React + TypeScript app with linting, type checking, unit
tests, CI on every pull request, and automatic deployment of `main` to GitHub Pages (custom domain
`statementtotax.com`). The app shows only a Bulgarian landing shell with an English switch. Implements
delivery step 1 in `CLAUDE.md`.

## 2. Decisions

- **Scaffold with `create-vite` (template `react-ts`)** into the repository root. Keep the template's
  dependency versions. If `npm install` reports a peer-dependency conflict between `typescript` and
  `typescript-eslint`, pin `typescript` to the newest version that `typescript-eslint`'s peer range accepts
  (check with `npm view typescript-eslint peerDependencies`). Do not use `--force` or `--legacy-peer-deps`.
- **Node 24** everywhere (`.nvmrc` = `24`, `engines.node` = `>=24`, CI uses `actions/setup-node` with
  `node-version-file: .nvmrc`).
- **Vitest + Testing Library + jsdom** for tests, configured inside `vite.config.ts`.
- **Prettier** for formatting (`printWidth: 110`, `singleQuote: true`, `semi: true`, `trailingComma: 'all'`).
  ESLint stays the flat config from the template, plus `eslint-config-prettier` last.
- **Fonts are self-hosted** with `@fontsource/inter` (weights 400, 500, 600, 700) and
  `@fontsource/ibm-plex-mono` (400, 500). No Google Fonts or any other third-party request: the privacy promise
  is that the page talks to no server but its own.
- **Content-Security-Policy** is injected into `index.html` **only in production builds** (a tiny Vite plugin
  with `apply: 'build'`), because the dev server needs inline scripts for hot reload. Policy:
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'`
  (`frame-ancestors` is ignored in a meta tag by browsers; keep it anyway for documentation). `connect-src
'self'` guarantees the app cannot send file contents anywhere.
- **i18n without a library:** Bulgarian dictionary is the source of truth; English is typed to the same shape,
  so a missing key is a compile error. A React context provides the current language. Default language `bg`;
  the choice is not persisted yet.
- **`src/config.ts`** holds `freeTierBrokerLimit: null` and `taxYear: 2026` now, so later steps read them.
- **GitHub Pages via Actions** (`actions/upload-pages-artifact` + `actions/deploy-pages`). Vite `base` is
  `'/'` because the site is served from the domain root. No `CNAME` file: with an Actions workflow the custom
  domain is set in the repository's Pages settings (the maintainer does this; see Verification).
- **`.gitattributes`** with `* text=auto eol=lf` so Windows checkouts do not produce CRLF diffs.
- The design's plan chip, upsell box and paid badges are **not** built.

## 3. Files (in implementation order)

Create or replace:

1. Scaffold output from `create-vite` (moved into the repo root): `package.json`, `package-lock.json`,
   `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`,
   `eslint.config.js`, `.gitignore`, `src/main.tsx`, `src/App.tsx`, `src/vite-env.d.ts` (if generated),
   `public/` (replace the Vite logo with `public/favicon.svg`, see Contracts).
   Delete the template's `src/App.css`, `src/index.css` content you do not use, `src/assets/react.svg`,
   `public/vite.svg`, and the template `README.md` (replaced below).
2. `.gitattributes`
3. `.nvmrc`
4. `.prettierrc.json`, `.prettierignore`
5. `src/config.ts`
6. `src/i18n/bg.ts`
7. `src/i18n/en.ts`
8. `src/i18n/format.ts`
9. `src/i18n/I18nProvider.tsx` (context, provider and `useI18n` hook)
10. `src/styles/global.css`
11. `src/ui/Header.tsx`
12. `src/App.tsx` (rewrite)
13. `src/main.tsx` (rewrite: fonts, CSS, provider)
14. `vite.config.ts` (rewrite: React plugin, CSP plugin, Vitest config)
15. `src/test/setup.ts`
16. `src/i18n/i18n.test.ts`
17. `src/App.test.tsx`
18. `.github/workflows/ci.yml`
19. `.github/workflows/deploy.yml`
20. `README.md`
21. `index.html` (edit: `lang="bg"`, title, description, favicon)

## 4. Patterns to copy

There is no existing code. Use the `create-vite` `react-ts` template's files as the pattern for config files,
and the UI design's "Mix" artboard (colours and header layout described in `CLAUDE.md`) for the header.

## 5. Contracts

### `package.json`

- `"name": "statementtotax"`, `"private": true`, `"type": "module"`, `"license": "Apache-2.0"`,
  `"engines": { "node": ">=24" }`.
- Scripts (exact names):
  - `"dev": "vite"`
  - `"build": "tsc -b && vite build"` (keep whatever type-check-then-build form the template uses)
  - `"preview": "vite preview"`
  - `"typecheck": "tsc -b --noEmit"` (if `-b` with `--noEmit` is rejected by the installed TypeScript, use
    `"tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.node.json --noEmit"`)
  - `"lint": "eslint ."`
  - `"format": "prettier --write ."`, `"format:check": "prettier --check ."`
  - `"test": "vitest run"`, `"test:watch": "vitest"`
- Added dev dependencies: `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`,
  `@testing-library/user-event`, `prettier`, `eslint-config-prettier`.
- Added dependencies: `@fontsource/inter`, `@fontsource/ibm-plex-mono`.

### `src/config.ts`

```ts
export interface AppConfig {
  /** Maximum number of brokers (manual entry excluded) a user may load. null = no limit (current setting). */
  freeTierBrokerLimit: number | null;
  /** The tax year the app calculates. The return for it is filed in the following year. */
  taxYear: number;
}

export const config: AppConfig = {
  freeTierBrokerLimit: null,
  taxYear: 2026,
};
```

### i18n

`src/i18n/bg.ts`:

```ts
export const bg = {
  app: {
    name: 'StatementToTax',
    taxYearLabel: 'Данъчна година {year} · България',
    privacyBadge: 'Файловете не напускат устройството ви',
    languageSwitchLabel: 'Език',
  },
  home: {
    title: 'От брокерското извлечение до годишната данъчна декларация',
    lead: 'Качете файловете от брокера си и вижте точно какво да попълните в Приложение 5 и Приложение 8 на портала на НАП, поле по поле.',
    comingSoon: 'В процес на разработка. Първата версия ще поддържа Revolut и E*Trade.',
    disclaimer: 'Инструментът не е данъчна консултация. Вие отговаряте за подадената декларация.',
  },
};

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type Messages = Widen<typeof bg>;
```

`src/i18n/en.ts`:

```ts
import type { Messages } from './bg';

export const en: Messages = {
  app: {
    name: 'StatementToTax',
    taxYearLabel: 'Tax year {year} · Bulgaria',
    privacyBadge: 'Your files never leave your device',
    languageSwitchLabel: 'Language',
  },
  home: {
    title: 'From broker statement to the annual tax return',
    lead: 'Upload your broker files and see exactly what to fill in Appendix 5 and Appendix 8 on the NAP portal, field by field.',
    comingSoon: 'Work in progress. The first version will support Revolut and E*Trade.',
    disclaimer: 'This tool is not tax advice. You are responsible for the return you file.',
  },
};
```

`src/i18n/format.ts`:

```ts
/** Replaces {name} placeholders. Throws if a placeholder has no value, so a missing value is never shown as "{name}". */
export function format(template: string, values: Record<string, string | number>): string;
```

`src/i18n/I18nProvider.tsx`:

```ts
export type Language = 'bg' | 'en';
export const languages: readonly Language[] = ['bg', 'en'];
export interface I18nValue {
  lang: Language;
  setLang(lang: Language): void;
  m: Messages;
}
export function I18nProvider(props: { children: React.ReactNode; initialLang?: Language }): JSX.Element;
export function useI18n(): I18nValue; // throws Error('useI18n must be used inside I18nProvider') outside the provider
```

The provider also sets `document.documentElement.lang` to the current language (in an effect).
If the react-refresh ESLint rule complains about exporting non-components from this file, move `useI18n`,
`Language`, `languages` and the context object into `src/i18n/context.ts` and keep only the provider
component in `I18nProvider.tsx`.

### UI

`src/ui/Header.tsx` renders a `<header>` with:

- a 32×32 rounded square, background `#0F5C5A`, white bold text `S→T` (`aria-hidden="true"`),
- `m.app.name` in bold 18px,
- `format(m.app.taxYearLabel, { year: config.taxYear })` in 13px `#5B5F66`,
- the privacy badge: lock icon (inline stroke SVG, `aria-hidden="true"`) + `m.app.privacyBadge`, pill with
  background `#E6F2EF`, text `#0B4B49`,
- a language switch: a `<div role="group" aria-label={m.app.languageSwitchLabel}>` with two `<button>`s
  `БГ` and `EN`, `aria-pressed` true on the current one.

`src/App.tsx` renders `<Header />` and a `<main>` with a white card (border `#E2E2DC`, radius 14px,
padding 32px, max-width 960px, centred): `<h1>` = `m.home.title`, `<p>` = `m.home.lead`, `<p>` =
`m.home.comingSoon`, and a small `<p>` = `m.home.disclaimer` in `#5B5F66`.

All styling in `src/styles/global.css` with class names (no inline styles except none needed). CSS
variables on `:root`: `--color-primary: #0F5C5A; --color-primary-dark: #0B4B49; --color-ink: #16181D;
--color-muted: #5B5F66; --color-page: #F6F6F3; --color-border: #E2E2DC; --color-form-header: #1F3B63;
--font-sans: 'Inter', system-ui, sans-serif; --font-mono: 'IBM Plex Mono', ui-monospace, monospace;`.
Body: margin 0, background `--color-page`, colour `--color-ink`, font `--font-sans`. The header wraps on
narrow screens (flex-wrap) and the page works at 375px width. Visible focus outline on buttons.

`public/favicon.svg`: a 32×32 SVG rounded square `#0F5C5A` with white `S→T` text.

`src/main.tsx` imports `@fontsource/inter/400.css`, `500.css`, `600.css`, `700.css`,
`@fontsource/ibm-plex-mono/400.css`, `500.css`, then `./styles/global.css`, and renders
`<StrictMode><I18nProvider><App /></I18nProvider></StrictMode>`.

### `index.html`

`<html lang="bg">`, `<title>StatementToTax — от брокерското извлечение до данъчната декларация</title>`,
`<meta name="description" content="Безплатен инструмент с отворен код: качете извлеченията от брокера си и вижте какво да попълните в Приложение 5 и 8 на ГДД. Файловете не напускат устройството ви.">`,
favicon link to `/favicon.svg`.

### `vite.config.ts`

```ts
/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'";

function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig({
  base: '/',
  plugins: [react(), contentSecurityPolicy()],
  test: { environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], css: false },
});
```

(If the installed Vitest version requires `import { defineConfig } from 'vitest/config'` instead, use that;
behaviour must stay the same.)

`src/test/setup.ts`: `import '@testing-library/jest-dom/vitest';` and an `afterEach(cleanup)` from
Testing Library if the installed version does not clean up automatically.

### Tests

`src/i18n/i18n.test.ts`:

- `en` and `bg` have exactly the same nested key paths (recursive key listing, compared sorted).
- Every leaf in both is a non-empty string.
- The set of `{placeholder}` names in each English string equals the set in the Bulgarian string.
- `format('Година {year}', { year: 2026 })` returns `'Година 2026'`; `format('{a}', {})` throws.

`src/App.test.tsx`:

- Renders `<I18nProvider><App /></I18nProvider>`; finds the heading with the Bulgarian title, the privacy
  badge text, and `Данъчна година 2026 · България`.
- Clicking the `EN` button shows the English title, sets `aria-pressed="true"` on `EN`, and sets
  `document.documentElement.lang` to `en`.
- Rendering `App` without the provider throws the `useI18n` error (wrap in `expect(() => render(<App />)).toThrow(...)`;
  silence the expected console error with `vi.spyOn(console, 'error').mockImplementation(() => {})`).

### `.github/workflows/ci.yml`

```yaml
name: CI
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm run format:check
      - run: npm run typecheck
      - run: npm test
      - run: npm run build
```

### `.github/workflows/deploy.yml`

```yaml
name: Deploy to GitHub Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: false
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - run: npm test
      - run: npm run build
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

If newer major versions of these actions exist and are documented as drop-in, the implementer may keep
these versions; do not change behaviour.

### `README.md`

Sections: title and one-line description (Bulgarian, then English); "Поверителност / Privacy" (files are
read only in the browser, the site's Content-Security-Policy blocks any outgoing connection); "Статус /
Status" (work in progress, v1 = Revolut and E*Trade for tax year 2026); "Development" (Node 24, `npm ci`,
`npm run dev`, `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`); "Disclaimer" (not tax
advice); "License" (Apache-2.0, see LICENSE). Point contributors to `CLAUDE.md` for project rules.

## 6. Edge cases & don'ts

- Do not add any runtime network request, analytics, external font, CDN script or image.
- Do not hard-code UI text in components; every visible string comes from `m`.
- Do not use `--force`/`--legacy-peer-deps`; resolve peers as described in Decisions.
- Do not commit `dist/` or `node_modules/` (template `.gitignore` covers them; check).
- Do not add a router, state library, CSS framework or UI kit.
- `format()` must throw on a missing placeholder value; never render `{year}` to the user.
- Keep `tsconfig` strict settings from the template (`strict: true`); add `"noUncheckedIndexedAccess": true`
  to `tsconfig.app.json`.
- Line endings: after adding `.gitattributes`, run `git add --renormalize .` before committing.

## 7. Steps

1. On branch `step-1-setup` (created from `add-claude-md`), scaffold:
   `npm create vite@latest scaffold-tmp -- --template react-ts` in a temporary folder **outside** the
   repository (in the scratchpad), then copy its files into the repo root (do not copy its `README.md`, or
   overwrite `LICENSE`/`CLAUDE.md`). Run `npm install`. Build passes: `npm run build`.
2. Add `.gitattributes`, `.nvmrc`, `engines`, `license`, `name` in `package.json`. Build passes.
3. Install Prettier and `eslint-config-prettier`; add `.prettierrc.json`, `.prettierignore` (ignore `dist`,
   `coverage`, `package-lock.json`); add it to `eslint.config.js`; add the `format` scripts. `npm run lint`
   passes.
4. Add `src/config.ts`, the i18n files and `format`. `npm run typecheck` passes.
5. Install the fontsource packages; add `global.css`, `Header.tsx`, rewrite `App.tsx`, `main.tsx`,
   `index.html`, favicon; delete unused template assets. `npm run build` passes; `npm run dev` shows the page.
6. Install test dependencies; rewrite `vite.config.ts` (CSP plugin + test config); add the setup file and both
   test files; add `test` and `typecheck` scripts. `npm test` passes.
7. Add the two workflows and `README.md`.
8. Run `npm run format`, then the full Verification list. Commit (message:
   `Set up Vite, React, TypeScript, tests, CI and GitHub Pages deployment`) and push.

## 8. Verification

Run in the repo root; all must succeed with no errors:

```
npm ci
npm run lint
npm run format:check
npm run typecheck
npm test            # all tests pass (at least the 7 cases above)
npm run build       # creates dist/
```

Then check:

- `dist/index.html` contains `<meta http-equiv="Content-Security-Policy"` with `connect-src 'self'`, and
  `lang="bg"`.
- `grep -r "fonts.googleapis" dist` finds nothing; `dist/assets` contains `.woff2` font files.
- `npm run preview`, open the printed URL: the Bulgarian page renders with Inter, the EN button switches to
  English, the browser console shows no CSP errors.

After merge, the maintainer (not the implementer) sets up hosting once:

- Repository Settings → Pages → Build and deployment → Source: **GitHub Actions**.
- Settings → Pages → Custom domain: `statementtotax.com`, then **Enforce HTTPS** once the certificate is
  issued.
- DNS at the domain registrar: `A` records for `@` to `185.199.108.153`, `185.199.109.153`,
  `185.199.110.153`, `185.199.111.153` (and optionally `AAAA` `2606:50c0:8000::153`, `…8001::153`,
  `…8002::153`, `…8003::153`), and `CNAME` `www` → `kalliman.github.io`.
