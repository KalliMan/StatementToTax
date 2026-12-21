// The two Cloudflare runtime APIs the Worker uses, typed by hand so the repository needs no extra type package.
// See https://developers.cloudflare.com/email-routing/email-workers/send-email-workers/ and
// https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/.
declare module 'cloudflare:email' {
  export class EmailMessage {
    constructor(from: string, to: string, raw: string);
    readonly from: string;
    readonly to: string;
  }
}

interface SendEmailBinding {
  send(message: import('cloudflare:email').EmailMessage): Promise<void>;
}

interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}
