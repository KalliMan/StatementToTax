import { countryCodes } from '../lib/countries';

/** Ticker -> ISO alpha-2 country of incorporation, built from public SEC EDGAR data by `npm run countries:fetch`. */
export interface IssuerTable {
  source: string;
  fetched: string;
  countries: Record<string, string>;
  /** Ticker -> country for a hand-checked list of well-known companies and funds (`knownIssuers.json`). */
  known: Record<string, string>;
}

export interface CountrySuggestion {
  country: string;
  source: 'sec' | 'list' | 'isin';
}

const validCountries = new Set(countryCodes);

interface KnownIssuersFile {
  updated: string;
  issuers: Record<string, { country: string; name: string }>;
}

/** Loads the shipped tables as one separate chunk, so they are only downloaded when the Check step needs them. */
export async function loadIssuerCountries(): Promise<IssuerTable> {
  const [sec, list] = await Promise.all([import('./issuerCountries.json'), import('./knownIssuers.json')]);
  const file = list.default as KnownIssuersFile;
  const known: Record<string, string> = {};
  for (const [ticker, issuer] of Object.entries(file.issuers)) known[ticker] = issuer.country;
  return { ...(sec.default as Omit<IssuerTable, 'known'>), known };
}

/** The ticker as written, then with "." and "/" replaced by "-" (BRK.B is BRK-B at the SEC). */
function lookupKeys(symbol: string): string[] {
  const upper = symbol.trim().toUpperCase();
  return [...new Set([upper, upper.replace(/[./]/g, '-')])];
}

/**
 * A country to offer the user, never to apply by itself. The SEC table comes first (for an ADR it gives the
 * issuer's country, where the ISIN gives the US); then the list of well-known companies; then the ISIN's first
 * two letters when they are a country.
 */
export function suggestCountry(
  instrument: { symbol: string; isin?: string },
  table: IssuerTable | undefined,
): CountrySuggestion | undefined {
  if (table !== undefined) {
    const keys = lookupKeys(instrument.symbol);
    for (const [source, countries] of [
      ['sec', table.countries],
      ['list', table.known],
    ] as const) {
      for (const key of keys) {
        const country = Object.hasOwn(countries, key) ? countries[key] : undefined;
        if (country !== undefined && validCountries.has(country)) return { country, source };
      }
    }
  }
  const prefix = instrument.isin?.trim().slice(0, 2).toUpperCase();
  if (prefix !== undefined && validCountries.has(prefix)) return { country: prefix, source: 'isin' };
  return undefined;
}
