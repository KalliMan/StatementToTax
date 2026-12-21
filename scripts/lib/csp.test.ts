// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { csp } from './csp.ts';

function connectSrc(policy: string): string[] {
  return (/connect-src ([^;]*)/.exec(policy)?.[1] ?? '').split(' ');
}

describe('csp', () => {
  it('lets the tool page and the guide pages connect only to the site and the beacon', () => {
    for (const page of ['/index.html', '/nasoki/index.html', '/nasoki/sigurnost/index.html']) {
      expect(connectSrc(csp(page, true))).toEqual(["'self'", 'https://cloudflareinsights.com']);
      expect(connectSrc(csp(page, false))).toEqual(["'self'"]);
    }
  });

  it('lets only the contact page connect to the contact Worker', () => {
    expect(connectSrc(csp('/contact/index.html', true))).toEqual([
      "'self'",
      'https://cloudflareinsights.com',
      'https://api.statementtotax.com',
    ]);
  });

  it('forbids form submission on every page', () => {
    for (const page of ['/index.html', '/contact/index.html'])
      expect(csp(page, true)).toContain("form-action 'none'");
  });
});
