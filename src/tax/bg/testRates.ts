import { RateTable } from '../../rates/RateTable';
import type { RateSeries } from '../../rates/types';

/** In-memory rates for tests (values from BNB, December 2025 and January 2026). */
export const usd2025: RateSeries = {
  source: 'BNB',
  currency: 'USD',
  year: 2025,
  regime: 'BGN',
  unit: 1,
  rates: { '2025-12-01': '1.6794', '2025-12-02': '1.68403', '2025-12-03': '1.67623' },
};

export const usd2026: RateSeries = {
  source: 'BNB',
  currency: 'USD',
  year: 2026,
  regime: 'EUR',
  unit: 1,
  rates: {
    '2026-01-01': '1.1750',
    '2026-01-05': '1.1664',
    '2026-01-06': '1.1707',
    '2026-01-07': '1.1684',
    '2026-01-08': '1.1675',
    '2026-01-09': '1.1642',
    '2026-01-12': '1.1692',
    '2026-01-13': '1.1654',
    '2026-01-14': '1.1651',
    '2026-01-15': '1.1624',
  },
};

export function testRateTable(): RateTable {
  return new RateTable([usd2025, usd2026]);
}
