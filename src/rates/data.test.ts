import { describe, expect, it } from 'vitest';
import { loadRateTable } from './loadRates';
import type { RateSeries } from './types';

const CURRENCIES = [
  'USD',
  'GBP',
  'CHF',
  'CAD',
  'AUD',
  'JPY',
  'SEK',
  'NOK',
  'DKK',
  'PLN',
  'CZK',
  'HUF',
  'RON',
  'TRY',
  'HKD',
];

describe('shipped BNB rate data', () => {
  it('has the USD rate of 2025-12-01 in the leva regime', async () => {
    const table = await loadRateTable([{ currency: 'USD', year: 2025 }]);
    const q = table.quote('USD', '2025-12-01');
    expect(q?.rate).toBe('1.6794');
    expect(q?.unit).toBe(1);
    expect(q?.regime).toBe('BGN');
  });

  it('has the USD rate of 2026-01-05 in the euro regime', async () => {
    const table = await loadRateTable([{ currency: 'USD', year: 2026 }]);
    const q = table.quote('USD', '2026-01-05');
    expect(q?.rate).toBe('1.1664');
    expect(q?.regime).toBe('EUR');
  });

  it('has a 2025 and a 2026 file for every shipped currency', async () => {
    const needs = CURRENCIES.flatMap((currency) => [
      { currency, year: 2025 },
      { currency, year: 2026 },
    ]);
    const table = await loadRateTable(needs);
    for (const currency of CURRENCIES) {
      expect(table.quote(currency, '2025-12-31'), `${currency} 2025`).toBeDefined();
      expect(table.quote(currency, '2026-01-05'), `${currency} 2026`).toBeDefined();
    }
  });

  it('says how far every shipped file reaches, and a past year reaches 31 December', async () => {
    const files = import.meta.glob<RateSeries>('./data/*/*.json', { import: 'default', eager: true });
    for (const [path, series] of Object.entries(files)) {
      expect(series.through, path).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(series.through?.slice(0, 4), path).toBe(String(series.year));
      if (series.year <= 2025) expect(series.through, path).toBe(`${series.year}-12-31`);
      const dates = Object.keys(series.rates);
      expect(dates[dates.length - 1]! <= series.through!, path).toBe(true);
    }
  });
});
