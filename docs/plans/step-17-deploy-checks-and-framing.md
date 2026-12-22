# Step 17: deployment checks and embedding protection

## Goal

Nothing goes live unless every CI check passes, and other sites cannot use the tool inside a frame.

## Decisions

- `deploy.yml` calls `ci.yml` as a reusable workflow and builds only after it passes. `ci.yml` no longer runs on
  its own for a push to `main`, so the checks are not run twice. The README badge shows `deploy.yml`.
- GitHub Pages cannot send response headers, and browsers ignore `frame-ancestors` in a meta tag. The React
  entry points (the tool and the contact page) check for a frame and mount only a notice with a link.
- No automatic redirect of the top window: a sandboxed frame can block it, and refusing to run works either way.
  A sandbox without scripts shows only static HTML, where nothing can be used.
- The guide pages are static text and links, so they are left as they are.
- Branch rules are the maintainer's setting and are not changed here (see below).

## Files

- `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`
- `src/lib/frame.ts`, `src/app/Root.tsx`, `src/app/FramedNotice.tsx`, their tests, `src/main.tsx`,
  `src/contact.tsx`, `src/i18n/`
- `README.md`, `CHANGELOG.md`, `scripts/lib/csp.ts` (comment only)

## Branch rules (for the maintainer)

The ruleset "Do not Delete" targets no branch today. Recommended: add the default branch as its target and turn on
"Restrict deletions" and "Block force pushes". Requiring pull requests or status checks would reject the direct
push of `refresh-rates.yml`; that needs the job to push with a key that is allowed to bypass the rule first.

## Optional later

The domain's DNS is on Cloudflare. Proxying the site through Cloudflare would allow a response header rule with
`frame-ancestors 'none'`.

## Verification

`npm run lint`, `format:check`, `typecheck`, `test`, `build`; then the built site in a browser, on its own and in
a frame from another origin.
