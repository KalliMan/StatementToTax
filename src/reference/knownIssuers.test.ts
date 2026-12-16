import { describe, expect, it } from 'vitest';
import { countryCodes } from '../lib/countries';
import knownIssuers from './knownIssuers.json';

const issuers: Record<string, { country: string; name: string }> = knownIssuers.issuers;

describe('knownIssuers.json', () => {
  it('has a date and enough entries', () => {
    expect(knownIssuers.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Object.keys(issuers).length).toBeGreaterThanOrEqual(550);
  });

  it('uses upper-case tickers without dots or slashes, a real country code and a name', () => {
    for (const [ticker, issuer] of Object.entries(issuers)) {
      expect(ticker).toBe(ticker.toUpperCase());
      expect(ticker).toMatch(/^[A-Z0-9-]+$/);
      expect(countryCodes).toContain(issuer.country);
      expect(issuer.name.trim().length).toBeGreaterThan(0);
    }
  });

  it.each([
    ['MSFT', 'US'],
    ['AAPL', 'US'],
    ['BRK-B', 'US'],
    ['ACN', 'IE'],
    ['MDT', 'IE'],
    ['TSM', 'TW'],
    ['HMC', 'JP'],
    ['NTDOY', 'JP'],
    ['ASML', 'NL'],
    ['BABA', 'KY'],
    ['SPY', 'US'],
  ])('lists %s as %s', (ticker, country) => {
    expect(issuers[ticker]?.country).toBe(country);
  });
});
