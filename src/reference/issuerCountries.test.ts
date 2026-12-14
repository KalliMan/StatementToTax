import { describe, expect, it } from 'vitest';
import { loadIssuerCountries, suggestCountry, type IssuerTable } from './issuerCountries';

const table: IssuerTable = {
  source: 'SEC EDGAR',
  fetched: '2026-01-01',
  countries: { ACME: 'IE', 'ACME-B': 'NL', BADC: 'ZZ', ADRX: 'CH' },
  known: { ACME: 'GB', LISTED: 'DE', 'LISTED-B': 'FR', BADL: 'ZZ' },
};

describe('suggestCountry', () => {
  it('prefers the table over the ISIN', () => {
    expect(suggestCountry({ symbol: 'ADRX', isin: 'US0000000001' }, table)).toEqual({
      country: 'CH',
      source: 'sec',
    });
  });

  it('falls back to the ISIN country prefix', () => {
    expect(suggestCountry({ symbol: 'NOPE', isin: 'US0000000001' }, table)).toEqual({
      country: 'US',
      source: 'isin',
    });
    expect(suggestCountry({ symbol: 'NOPE', isin: 'ie0000000001' }, table)).toEqual({
      country: 'IE',
      source: 'isin',
    });
  });

  it('gives nothing for an ISIN prefix that is not a country', () => {
    expect(suggestCountry({ symbol: 'NOPE', isin: 'XS0000000001' }, table)).toBeUndefined();
    expect(suggestCountry({ symbol: 'NOPE', isin: 'EU0000000001' }, table)).toBeUndefined();
  });

  it('gives nothing with no ISIN and no table hit', () => {
    expect(suggestCountry({ symbol: 'NOPE' }, table)).toBeUndefined();
  });

  it('finds a share class written with a dot or a slash', () => {
    expect(suggestCountry({ symbol: 'ACME.B' }, table)).toEqual({ country: 'NL', source: 'sec' });
    expect(suggestCountry({ symbol: 'acme/b' }, table)).toEqual({ country: 'NL', source: 'sec' });
  });

  it('ignores a table entry that is not a known country, and uses the ISIN instead', () => {
    expect(suggestCountry({ symbol: 'BADC' }, table)).toBeUndefined();
    expect(suggestCountry({ symbol: 'BADC', isin: 'DE0000000001' }, table)).toEqual({
      country: 'DE',
      source: 'isin',
    });
  });

  it('does not take inherited object keys for tickers', () => {
    expect(suggestCountry({ symbol: 'constructor' }, table)).toBeUndefined();
  });

  it('uses the table only when one is given', () => {
    expect(suggestCountry({ symbol: 'ACME' }, undefined)).toBeUndefined();
    expect(suggestCountry({ symbol: 'ACME' }, table)).toEqual({ country: 'IE', source: 'sec' });
  });

  it('uses the list of well-known companies after the SEC table and before the ISIN', () => {
    // ACME is in both tables: the SEC table wins.
    expect(suggestCountry({ symbol: 'ACME' }, table)).toEqual({ country: 'IE', source: 'sec' });
    expect(suggestCountry({ symbol: 'LISTED', isin: 'US0000000001' }, table)).toEqual({
      country: 'DE',
      source: 'list',
    });
    expect(suggestCountry({ symbol: 'listed.b' }, table)).toEqual({ country: 'FR', source: 'list' });
    expect(suggestCountry({ symbol: 'BADL', isin: 'IT0000000001' }, table)).toEqual({
      country: 'IT',
      source: 'isin',
    });
  });
});

describe('loadIssuerCountries', () => {
  it('loads the shipped table with the expected shape', async () => {
    const loaded = await loadIssuerCountries();
    expect(loaded.source).toBe('SEC EDGAR');
    expect(typeof loaded.fetched).toBe('string');
    expect(Object.keys(loaded.known).length).toBeGreaterThan(550);
    for (const [ticker, country] of Object.entries(loaded.countries)) {
      expect(ticker).toBe(ticker.toUpperCase());
      expect(country).toMatch(/^[A-Z]{2}$/);
    }
  });
});
