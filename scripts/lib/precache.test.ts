import { describe, expect, it } from 'vitest';
import { buildVersion, precacheUrls, renderServiceWorker } from './precache.ts';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('precacheUrls', () => {
  it('turns dist paths into sorted site URLs', () => {
    expect(precacheUrls(['index.html', 'assets/app-1.js', 'nasoki/kurs-bnb/index.html'])).toEqual([
      '/assets/app-1.js',
      '/index.html',
      '/nasoki/kurs-bnb/index.html',
    ]);
  });

  it('leaves out the worker itself, source maps and files never shown on a page', () => {
    expect(
      precacheUrls([
        'sw.js',
        'assets/app.js.map',
        'CNAME',
        '.nojekyll',
        'robots.txt',
        'sitemap.xml',
        'og-image.png',
      ]),
    ).toEqual([]);
  });
});

describe('buildVersion', () => {
  it('is the same for the same files in any order', () => {
    const a = { path: 'a.js', content: bytes('1') };
    const b = { path: 'b.js', content: bytes('2') };
    expect(buildVersion([a, b])).toBe(buildVersion([b, a]));
    expect(buildVersion([a, b])).toMatch(/^[0-9a-f]{16}$/);
  });

  it('changes when a file changes or is renamed', () => {
    const base = buildVersion([{ path: 'a.js', content: bytes('1') }]);
    expect(buildVersion([{ path: 'a.js', content: bytes('2') }])).not.toBe(base);
    expect(buildVersion([{ path: 'b.js', content: bytes('1') }])).not.toBe(base);
  });
});

describe('renderServiceWorker', () => {
  it('fills the version and the URL list', () => {
    const out = renderServiceWorker("const V = '__VERSION__';\nconst U = __PRECACHE_URLS__;", 'abc', [
      '/x.js',
    ]);
    expect(out).toContain("const V = 'abc';");
    expect(out).toContain('"/x.js"');
  });

  it('refuses a template without the placeholders', () => {
    expect(() => renderServiceWorker('nothing here', 'abc', [])).toThrow(/__VERSION__/);
  });
});
