export const REPOSITORY_URL = 'https://github.com/KalliMan/StatementToTax';

/**
 * NAP's own brochure for influencers (social security, taxes and VAT), linked next to the question about the kind of
 * income of platform payouts. An external PDF; opened in a new tab.
 */
export const NAP_INFLUENCERS_URL =
  'https://nra.bg/wps/wcm/connect/nra.bg25863/03e99b31-6d1d-487a-b659-dd177c17da4b/%D0%98%D0%BD%D1%84%D0%BB%D1%83%D0%B5%D0%BD%D1%81%D1%8A%D1%80%D0%B8_%D0%B4%D0%B0%D0%BD%D1%8A%D1%86%D0%B8+%D0%B8+%D0%BE%D1%81%D0%B8%D0%B3%D1%83%D1%80%D1%8F%D0%B2%D0%B0%D0%BD%D0%B5+%D0%95%D0%92%D0%A0%D0%9E.pdf?MOD=AJPERES';

/** The static page that explains what happens to the user's files (nasoki/sigurnost/). */
export const SAFETY_PAGE_URL = '/nasoki/sigurnost/';

/** The index of the static Bulgarian guide pages (nasoki/). */
export const GUIDES_PAGE_URL = '/nasoki/';

/** The contact page with the contact form (contact/index.html). See docs/plans/step-16-contact-form.md. */
export const CONTACT_PAGE_URL = '/contact/';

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
