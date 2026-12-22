// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The two start pages, / and /en/ (see docs/plans/step-19-english-page-and-search.md).
const ROOT = resolve(import.meta.dirname, '../..');
const BASE = 'https://statementtotax.com';
const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8');
const pages = [
  { lang: 'bg', path: 'index.html', url: `${BASE}/` },
  { lang: 'en', path: 'en/index.html', url: `${BASE}/en/` },
];

describe('start pages', () => {
  it.each(pages)('$path has its language, title, description, address and sitemap entry', (page) => {
    const html = read(page.path);
    expect(html).toContain(`<html lang="${page.lang}">`);
    expect(html).toMatch(/<title>[^<]{20,65}<\/title>/);
    expect(html).toMatch(/<meta\s+name="description"\s+content="[^"]{50,160}"/);
    expect(html).toContain(`<link rel="canonical" href="${page.url}" />`);
    expect(html).toContain(`<meta property="og:url" content="${page.url}" />`);
    expect(read('public/sitemap.xml')).toContain(`<loc>${page.url}</loc>`);
  });

  // Search engines ignore hreflang unless both pages name each other.
  it.each(pages)('$path names both languages', ({ path }) => {
    const html = read(path);
    for (const { lang, url } of [...pages, { lang: 'x-default', url: `${BASE}/` }])
      expect(html).toContain(`<link rel="alternate" hreflang="${lang}" href="${url}" />`);
  });

  it.each(pages)('$path has valid structured data for its own address', ({ path, url }) => {
    const block = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(read(path))?.[1];
    const data = JSON.parse(block ?? '') as { '@graph': { '@type': string; url: string }[] };
    expect(data['@graph'].find((node) => node['@type'] === 'WebApplication')?.url).toBe(url);
  });
});
