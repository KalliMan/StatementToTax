// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { bg } from '../i18n/bg';
import { renderStartPage } from './prerender';

describe('renderStartPage', () => {
  it('renders the Bulgarian start page as static HTML, without a browser', () => {
    const html = renderStartPage();
    expect(html).toContain(`<h1 class="hero-title">${bg.home.title}</h1>`);
    expect(html).toContain(bg.home.lead);
    expect(html).toContain('Revolut');
    expect(html).toContain('E*Trade');
  });
});
