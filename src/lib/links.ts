export const REPOSITORY_URL = 'https://github.com/KalliMan/StatementToTax';

/** The static page that explains what happens to the user's files (nasoki/sigurnost/). */
export const SAFETY_PAGE_URL = '/nasoki/sigurnost/';

/** The index of the static Bulgarian guide pages (nasoki/). */
export const GUIDES_PAGE_URL = '/nasoki/';

/** The contact page with the contact form (kontakt/index.html). See docs/plans/step-16-contact-form.md. */
export const CONTACT_PAGE_URL = '/kontakt/';

/**
 * Where the contact form posts: the contact Worker (workers/contact/), on its own subdomain. Only the contact
 * page's Content-Security-Policy allows a connection to this origin (vite.config.ts); the tool page's does not.
 */
export const CONTACT_API_URL = 'https://api.statementtotax.com/contact';

/**
 * The public contact address. It is a Cloudflare Email Routing alias of statementtotax.com that forwards to the
 * maintainer's inbox, so no personal address is published. Shown on the contact page as an alternative to the form.
 */
export const CONTACT_EMAIL = 'contact@statementtotax.com';

/** A mailto link to CONTACT_EMAIL with a subject and a body that asks the user not to attach their files. */
export function contactMailto(subject: string, body: string): string {
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
