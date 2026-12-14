import { describe, expect, it } from 'vitest';
import { RateTable, regimeFor } from './RateTable';
import type { RateSeries } from './types';

const usd2026: RateSeries = {
  source: 'BNB',
  currency: 'USD',
  year: 2026,
  regime: 'EUR',
  unit: 1,
  rates: { '2026-01-01': '1.1750', '2026-01-09': '1.1642', '2026-01-12': '1.1692' },
};
const usd2025: RateSeries = {
  source: 'BNB',
  currency: 'USD',
  year: 2025,
  regime: 'BGN',
  unit: 1,
  rates: { '2025-12-31': '1.6000' },
};
const usd2024: RateSeries = {
  source: 'BNB',
  currency: 'USD',
  year: 2024,
  regime: 'BGN',
  unit: 1,
  rates: { '2024-12-31': '1.7000' },
};

describe('RateTable', () => {
  const table = new RateTable([usd2024, usd2025, usd2026]);

  it('returns the exact quote', () => {
    expect(table.quote('USD', '2026-01-09')).toEqual({
      currency: 'USD',
      requestedDate: '2026-01-09',
      rateDate: '2026-01-09',
      rate: '1.1642',
      unit: 1,
      regime: 'EUR',
      noRateDay: false,
    });
  });

  it('looks back from a Saturday to the previous published day', () => {
    const q = table.quote('USD', '2026-01-10');
    expect(q?.rateDate).toBe('2026-01-09');
    expect(q?.noRateDay).toBe(true);
    expect(q?.rate).toBe('1.1642');
  });

  it('returns undefined for a gap longer than 10 days', () => {
    expect(table.quote('USD', '2026-01-23')).toBeUndefined(); // the last rate (01-12) is 11 days back
    expect(table.quote('USD', '2026-01-22')?.rateDate).toBe('2026-01-12');
  });

  it('does not look back from the EUR regime into the BGN regime', () => {
    const only = new RateTable([usd2025]);
    expect(only.quote('USD', '2026-01-02')).toBeUndefined();
  });

  it('looks back across a year boundary within the BGN regime', () => {
    const q = table.quote('USD', '2025-01-01');
    expect(q?.rateDate).toBe('2024-12-31');
    expect(q?.rate).toBe('1.7000');
  });

  it('never fills a day after the data from an earlier rate', () => {
    const partial = new RateTable([{ ...usd2026, through: '2026-01-12' }]);
    expect(partial.coveredThrough('USD', '2026-01-20')).toBe('2026-01-12');
    expect(partial.quote('USD', '2026-01-12')?.rate).toBe('1.1692');
    expect(partial.quote('USD', '2026-01-13')).toBeUndefined();
  });

  it('still looks back over a weekend inside the data', () => {
    const partial = new RateTable([{ ...usd2026, through: '2026-01-11' }]);
    expect(partial.quote('USD', '2026-01-11')?.rateDate).toBe('2026-01-09');
  });

  it('treats a series without `through` as covering its whole year', () => {
    expect(table.coveredThrough('USD', '2026-06-30')).toBe('2026-12-31');
    expect(table.coveredThrough('USD', '2027-01-04')).toBeUndefined();
  });

  it('returns undefined for an unknown currency', () => {
    expect(table.quote('XXX', '2026-01-09')).toBeUndefined();
  });
});

describe('regimeFor', () => {
  it('switches at 2026-01-01', () => {
    expect(regimeFor('2025-12-31')).toBe('BGN');
    expect(regimeFor('2026-01-01')).toBe('EUR');
  });
});
