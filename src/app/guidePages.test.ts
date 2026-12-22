// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The static guide pages under nasoki/ (see docs/plans/step-9b-guide-pages.md).
const ROOT = resolve(import.meta.dirname, '../..');
const BASE = 'https://statementtotax.com';
const slugs = readdirSync(resolve(ROOT, 'nasoki'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
const sitemap = readFileSync(resolve(ROOT, 'public/sitemap.xml'), 'utf8');

function read(slug: string): string {
  return readFileSync(resolve(ROOT, 'nasoki', slug, 'index.html'), 'utf8');
}

function jsonLd(html: string): unknown {
  const match = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
  if (!match?.[1]) throw new Error('no JSON-LD block');
  return JSON.parse(match[1]);
}

interface FaqEntry {
  '@type': string;
  name: string;
}

describe('guide pages', () => {
  it('there are guide pages, and the hub and the start page are in the sitemap', () => {
    expect(slugs.length).toBeGreaterThan(0);
    expect(sitemap).toContain(`<loc>${BASE}/</loc>`);
    expect(sitemap).toContain(`<loc>${BASE}/nasoki/</loc>`);
  });

  it('the hub links to every guide page', () => {
    const hub = readFileSync(resolve(ROOT, 'nasoki/index.html'), 'utf8');
    for (const slug of slugs) expect(hub).toContain(`href="/nasoki/${slug}/"`);
  });

  it.each(slugs)('%s has its title, description, canonical URL, one h1 and a sitemap entry', (slug) => {
    const html = read(slug);
    const url = `${BASE}/nasoki/${slug}/`;
    expect(html).toMatch(/<html lang="bg">/);
    expect(html).toMatch(/<title>[^<]+<\/title>/);
    expect(html).toMatch(/<meta\s+name="description"\s+content="[^"]{50,170}"/);
    expect(html).toContain(`<link rel="canonical" href="${url}" />`);
    expect(html.match(/<h1>/g)).toHaveLength(1);
    expect(sitemap).toContain(`<loc>${url}</loc>`);
  });

  it.each(slugs)('%s: every FAQ question in the structured data is visible on the page', (slug) => {
    const html = read(slug);
    const data = jsonLd(html) as { '@graph': { '@type': string; mainEntity?: FaqEntry[] }[] };
    const faq = data['@graph'].find((node) => node['@type'] === 'FAQPage');
    expect(faq?.mainEntity?.length).toBeGreaterThan(0);
    for (const question of faq?.mainEntity ?? []) expect(html).toContain(`<h3>${question.name}</h3>`);
  });

  // Google finds a page sooner, and trusts it more, when other pages link to it. The safety page is linked by the app.
  it.each(slugs.filter((slug) => slug !== 'sigurnost'))('%s is linked from other guides', (slug) => {
    const others = slugs.filter((other) => other !== slug && read(other).includes(`href="/nasoki/${slug}/"`));
    expect(others.length).toBeGreaterThanOrEqual(2);
  });

  it.each(slugs)('%s links only to pages that exist', (slug) => {
    const links = [...read(slug).matchAll(/href="\/nasoki\/([^"/]*)\/"/g)].map((match) => match[1]);
    for (const link of links) if (link) expect(slugs).toContain(link);
  });
});
