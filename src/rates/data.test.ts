import { describe, expect, it } from 'vitest';
import { loadRateTable } from './loadRates';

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
});
