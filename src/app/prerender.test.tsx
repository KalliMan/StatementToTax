// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { bg } from '../i18n/bg';
import { en } from '../i18n/en';
import { renderStartPage } from './prerender';

describe('renderStartPage', () => {
  it('renders the Bulgarian start page as static HTML, without a browser', () => {
    const html = renderStartPage('bg');
    expect(html).toContain(`<h1 class="hero-title">${bg.home.title}</h1>`);
    expect(html).toContain(bg.home.lead);
    expect(html).toContain(bg.home.free);
    expect(html).toContain('Revolut');
    expect(html).toContain('E*Trade');
  });

  it('renders the English start page for /en/', () => {
    const html = renderStartPage('en');
    expect(html).toContain(`<h1 class="hero-title">${en.home.title}</h1>`);
    expect(html).toContain(en.home.lead);
    expect(html).toContain(en.home.free);
  });
});
