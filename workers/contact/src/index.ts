// Entry point of the contact Worker (deployed separately from the site, see workers/contact/README.md).
// The handling is in handler.ts; this file only connects it to Cloudflare's email and rate-limit bindings.
import { EmailMessage } from 'cloudflare:email';
import { handleRequest, type HandlerEnv } from './handler';
import { buildMime } from './mime';

interface Env extends HandlerEnv {
  /** Email Routing send binding. Sends only to verified destination addresses of the account. */
  SEND_EMAIL: SendEmailBinding;
  /** Optional rate limit (see wrangler.toml). Without it, every valid message is sent. */
  LIMITER?: RateLimitBinding;
  /** Sender on the site's domain, e.g. formular@statementtotax.com (wrangler.toml). */
  CONTACT_FROM: string;
  /** The maintainer's inbox. A secret (`npx wrangler secret put CONTACT_TO`), never committed. */
  CONTACT_TO: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env, {
      async send(contact) {
        const domain = env.CONTACT_FROM.split('@')[1] ?? 'statementtotax.com';
        const raw = buildMime(
          contact,
          { from: env.CONTACT_FROM, to: env.CONTACT_TO },
          `${crypto.randomUUID()}@${domain}`,
          new Date(),
        );
        await env.SEND_EMAIL.send(new EmailMessage(env.CONTACT_FROM, env.CONTACT_TO, raw));
      },
      async allow(key) {
        if (env.LIMITER === undefined) return true;
        return (await env.LIMITER.limit({ key })).success;
      },
    });
  },
};
