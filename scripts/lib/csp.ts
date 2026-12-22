// The Content-Security-Policy of each built page, injected by vite.config.ts. See docs/plans/step-1-project-setup.md
// and docs/plans/step-16-contact-form.md.
import { CONTACT_API_URL } from '../../src/lib/links.ts';

export const CLOUDFLARE_SCRIPT = 'https://static.cloudflareinsights.com';
export const CLOUDFLARE_REPORT = 'https://cloudflareinsights.com';

/** The contact page is the only page that may connect to the contact Worker. */
export const CONTACT_PAGE = '/contact/index.html';

/**
 * The CSP of the page at `pagePath` (as Vite gives it, e.g. "/index.html"). Every page may connect only to the site
 * itself, plus Cloudflare's beacon when analytics is on. The contact page alone may also connect to the contact
 * Worker's origin. No page may submit a form (form-action 'none'): the contact form sends with fetch.
 * Browsers ignore frame-ancestors in a meta tag, so the app and the contact page also refuse to run in a frame
 * (src/lib/frame.ts); the directive states the intent for a host that sends the policy as a header.
 */
export function csp(pagePath: string, analytics: boolean): string {
  const scripts = analytics ? `'self' ${CLOUDFLARE_SCRIPT}` : "'self'";
  const connect = [
    "'self'",
    ...(analytics ? [CLOUDFLARE_REPORT] : []),
    ...(pagePath === CONTACT_PAGE ? [new URL(CONTACT_API_URL).origin] : []),
  ].join(' ');
  return `default-src 'self'; script-src ${scripts}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src ${connect}; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'`;
}
