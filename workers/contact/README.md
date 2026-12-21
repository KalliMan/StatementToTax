# Contact Worker

A small Cloudflare Worker that receives the contact form of `statementtotax.com/contact/` and emails it to the
maintainer through Cloudflare Email Routing. It is the only server code in the project. The plan is in
[`docs/plans/step-16-contact-form.md`](../../docs/plans/step-16-contact-form.md).

- `POST https://api.statementtotax.com/contact` with JSON `{ name, email, message, lang, website }`
  (see `src/contract.ts`). Answers `{ "ok": true }` or `{ "ok": false, "error": "<code>" }`.
- Accepts requests only from the origins in `ALLOWED_ORIGINS`, at most 16 KB, at most 5 a minute per IP.
- Stores nothing, logs no message text, has no file upload. `website` is a honeypot: when filled, the Worker
  answers ok and sends nothing.

The site's deploy (`deploy.yml`) does not deploy the Worker; `deploy-contact-worker.yml` does. The tests (`src/*.test.ts`) run with the rest of the project
(`npm test`).

## Deploy from GitHub (usual way)

`.github/workflows/deploy-contact-worker.yml` deploys the Worker whenever files under `workers/contact/` change on
`main`, and can be started by hand (Actions → Deploy contact Worker → Run workflow). One-time setup:

1. **Email Routing:** under Email Routing → Destination addresses, the inbox that should receive the form must be
   **verified**. The Worker can only send to verified destination addresses.
2. **API token:** Cloudflare → My Profile → API Tokens → Create Token → template **Edit Cloudflare Workers**.
   Under Zone Resources pick `statementtotax.com`. Copy the token.
3. **Repository secrets** (GitHub → Settings → Secrets and variables → Actions → New repository secret):
   - `CLOUDFLARE_API_TOKEN`: the token from step 2.
   - `CLOUDFLARE_ACCOUNT_ID`: the Account ID shown on the domain's Overview page in Cloudflare (right column).
   - `CONTACT_TO`: the verified inbox from step 1. Kept as a secret so it never appears in the repository.
4. Run the workflow once by hand. The deploy creates the `api.statementtotax.com` DNS record and certificate.

## Deploy by hand (alternative)

From this folder, with a Cloudflare account that owns the `statementtotax.com` zone:

```
npx wrangler@latest login
npx wrangler@latest secret put CONTACT_TO      # the verified inbox; never commit it
npx wrangler@latest deploy
```

Wrangler 4.36 or later is needed for the rate-limit binding.

## Check it

```
curl -i -X POST https://api.statementtotax.com/contact \
  -H 'Origin: https://statementtotax.com' -H 'Content-Type: application/json' \
  --data '{"name":"Test","email":"","message":"Test message from curl.","lang":"bg","website":""}'
```

Expect `200 {"ok":true}` and an email in the inbox. Without the `Origin` header the answer is `403`.

To try the form from `npm run dev`, add `http://localhost:5173` to `ALLOWED_ORIGINS` for a while (and redeploy),
then remove it again.
