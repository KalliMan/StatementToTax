import { describe, expect, it } from 'vitest';
import type { HoldingRow } from '../../tax/bg/results';
import { holdingsAtYearEnd, yearsText } from './holdingsAtYearEnd';

const lot = (date: string, quantity: string) => ({
  eventId: `e-${date}`,
  source: { broker: 'test', file: 't.csv', row: 1 },
  date,
  quantity,
  costOriginal: { amount: '1.00', currency: 'USD' },
  conversions: [],
});

const row = (
  symbol: string,
  quantity: string,
  dates: string[],
  over: Partial<HoldingRow> = {},
): HoldingRow => ({
  instrumentKey: symbol,
  instrument: { symbol },
  country: 'US',
  quantity,
  acquisitionDate: dates[0] ?? '2026-01-01',
  costOriginal: { amount: '1.00', currency: 'USD' },
  costEur: '1.00',
  lots: dates.map((date) => lot(date, '1')),
  ...over,
});

describe('holdingsAtYearEnd', () => {
  it('gives one entry per instrument with the range of purchase years, sorted by symbol', () => {
    const result = holdingsAtYearEnd([
      row('BETA', '3', ['2023-05-01'], { country: 'IE', instrument: { symbol: 'BETA', name: 'Beta plc' } }),
      row('ACME', '12.5', ['2019-02-01', '2024-11-30', '2021-06-15']),
    ]);
    expect(result).toEqual([
      { key: 'ACME', symbol: 'ACME', quantity: '12.5', firstYear: 2019, lastYear: 2024, country: 'US' },
      {
        key: 'BETA',
        symbol: 'BETA',
        name: 'Beta plc',
        quantity: '3',
        firstYear: 2023,
        lastYear: 2023,
        country: 'IE',
      },
    ]);
  });

  it('adds the quantities of several rows of the same instrument exactly', () => {
    const result = holdingsAtYearEnd([
      row('ACME', '0.1', ['2022-01-01']),
      row('ACME', '0.2', ['2025-03-03']),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ quantity: '0.3', firstYear: 2022, lastYear: 2025 });
  });

  it('uses the acquisition date when a row has no lots, and skips an instrument with nothing left', () => {
    const result = holdingsAtYearEnd([
      row('ACME', '2', [], { acquisitionDate: '2020-07-07' }),
      row('GONE', '0', ['2021-01-01']),
    ]);
    expect(result.map((h) => [h.symbol, h.firstYear, h.lastYear])).toEqual([['ACME', 2020, 2020]]);
  });

  it('is empty without rows', () => {
    expect(holdingsAtYearEnd([])).toEqual([]);
  });
});

describe('yearsText', () => {
  it('shows a range or a single year', () => {
    expect(yearsText({ firstYear: 2019, lastYear: 2024 })).toBe('2019–2024');
    expect(yearsText({ firstYear: 2023, lastYear: 2023 })).toBe('2023');
  });
});
