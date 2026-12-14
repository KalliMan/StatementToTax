import { countryCodes } from '../lib/countries';

/** Ticker -> ISO alpha-2 country of incorporation, built from public SEC EDGAR data by `npm run countries:fetch`. */
export interface IssuerTable {
  source: string;
  fetched: string;
  countries: Record<string, string>;
}

export interface CountrySuggestion {
  country: string;
  source: 'sec' | 'isin';
}

const known = new Set(countryCodes);

/** Loads the shipped table as a separate chunk, so it is only downloaded when the Check step needs it. */
export async function loadIssuerCountries(): Promise<IssuerTable> {
  const module = await import('./issuerCountries.json');
  return module.default as IssuerTable;
}

/** The ticker as written, then with "." and "/" replaced by "-" (BRK.B is BRK-B at the SEC). */
function lookupKeys(symbol: string): string[] {
  const upper = symbol.trim().toUpperCase();
  return [...new Set([upper, upper.replace(/[./]/g, '-')])];
}

/**
 * A country to offer the user, never to apply by itself. The SEC table comes first (for an ADR it gives the
 * issuer's country, where the ISIN gives the US); then the ISIN's first two letters when they are a country.
 */
export function suggestCountry(
  instrument: { symbol: string; isin?: string },
  table: IssuerTable | undefined,
): CountrySuggestion | undefined {
  if (table !== undefined) {
    for (const key of lookupKeys(instrument.symbol)) {
      const country = Object.hasOwn(table.countries, key) ? table.countries[key] : undefined;
      if (country !== undefined && known.has(country)) return { country, source: 'sec' };
    }
  }
  const prefix = instrument.isin?.trim().slice(0, 2).toUpperCase();
  if (prefix !== undefined && known.has(prefix)) return { country: prefix, source: 'isin' };
  return undefined;
}
