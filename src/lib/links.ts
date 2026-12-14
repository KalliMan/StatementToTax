export const REPOSITORY_URL = 'https://github.com/KalliMan/StatementToTax';

/** The static page that explains what happens to the user's files (nasoki/sigurnost/). */
export const SAFETY_PAGE_URL = '/nasoki/sigurnost/';

/** The index of the static Bulgarian guide pages (nasoki/). */
export const GUIDES_PAGE_URL = '/nasoki/';

/**
 * The public contact address. It is a Cloudflare Email Routing alias of statementtotax.com that forwards to the
 * maintainer's inbox, so no personal address is published. A plain mailto link: no form, no third-party service,
 * nothing that changes the CSP (form-action stays 'none').
 */
export const CONTACT_EMAIL = 'contact@statementtotax.com';

/** A mailto link to CONTACT_EMAIL with a subject and a body that asks the user not to attach their files. */
export function contactMailto(subject: string, body: string): string {
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
