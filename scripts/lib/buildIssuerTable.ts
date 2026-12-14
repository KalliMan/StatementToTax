import { edgarCodeToIso } from './edgarCountryCodes.ts';

export interface TickerCik {
  ticker: string;
  cik: number | string;
}

/** Normalises a CIK so that 320193, "320193" and "0000320193" are the same key. */
export function cikKey(cik: number | string): string {
  return String(cik)
    .trim()
    .replace(/^0+(?=\d)/, '');
}

/**
 * Ticker -> ISO alpha-2 country of incorporation.
 * `incorporation` holds the EDGAR stateOfIncorporation code of each CIK; a ticker whose CIK is missing, or whose
 * code is empty or unknown, is left out. Tickers are upper-cased; the first listing of a ticker wins.
 */
export function buildIssuerTable(
  tickers: readonly TickerCik[],
  incorporation: ReadonlyMap<string, string>,
): Record<string, string> {
  const result = new Map<string, string>();
  for (const { ticker, cik } of tickers) {
    const symbol = ticker.trim().toUpperCase();
    if (symbol === '' || result.has(symbol)) continue;
    const country = edgarCodeToIso(incorporation.get(cikKey(cik)));
    if (country !== undefined) result.set(symbol, country);
  }
  return Object.fromEntries([...result.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}
