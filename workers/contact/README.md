# Contact Worker

A small Cloudflare Worker that receives the contact form of `statementtotax.com/contact/` and emails it to the
maintainer through Cloudflare Email Routing. It is the only server code in the project. The plan is in
[`docs/plans/step-16-contact-form.md`](../../docs/plans/step-16-contact-form.md).

- `POST https://api.statementtotax.com/contact` with JSON `{ name, email, message, lang, website }`
  (see `src/contract.ts`). Answers `{ "ok": true }` or `{ "ok": false, "error": "<code>" }`.
- Accepts requests only from the origins in `ALLOWED_ORIGINS`, at most 16 KB, at most 5 a minute per IP.
- Stores nothing, logs no message text, has no file upload. `website` is a honeypot: when filled, the Worker
  answers ok and sends nothing.

The site's build and tests do not deploy the Worker. The tests (`src/*.test.ts`) run with the rest of the project
(`npm test`).

## One-time setup (Cloudflare dashboard)

1. **Email Routing** is already on for `statementtotax.com` (it forwards `contact@`). Under Email Routing →
   Destination addresses, make sure the inbox that should receive the form is **verified**. The Worker can only
   send to verified destination addresses.
2. Nothing else: the deploy below creates the `api.statementtotax.com` DNS record and certificate.

## Deploy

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
