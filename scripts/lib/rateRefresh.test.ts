import { describe, expect, it } from 'vitest';
import type { RateSeries } from '../../src/rates/types.ts';
import { mergeSeries, quarterStart, quartersToFetch } from './rateRefresh.ts';

const starts = (through: string | undefined, year: number, today: string) =>
  quartersToFetch(through, year, today).map((quarter) => quarterStart(year, quarter));

const series = (rates: Record<string, string>, unit = 1): RateSeries => ({
  source: 'BNB',
  currency: 'USD',
  year: 2026,
  regime: 'EUR',
  unit,
  rates,
});

describe('quartersToFetch', () => {
  it('downloads only the quarter a nightly run can still change', () => {
    expect(starts('2026-12-11', 2026, '2026-12-22')).toEqual(['2026-10-01']);
  });

  it('has nothing to add once the file reaches today', () => {
    expect(starts('2026-12-22', 2026, '2026-12-22')).toEqual([]);
  });

  it('downloads every started quarter it has missed', () => {
    expect(starts('2026-03-31', 2026, '2026-08-01')).toEqual(['2026-01-01', '2026-04-01', '2026-07-01']);
    expect(starts(undefined, 2026, '2026-05-01')).toEqual(['2026-01-01', '2026-04-01']);
  });

  it('closes the old year in January and leaves complete and future years alone', () => {
    expect(starts('2026-12-30', 2026, '2027-01-04')).toEqual(['2026-10-01']);
    expect(starts('2025-12-31', 2025, '2026-12-22')).toEqual([]);
    expect(starts(undefined, 2027, '2026-12-22')).toEqual([]);
  });
});

describe('mergeSeries', () => {
  const existing = series({ '2026-09-30': '1.1', '2026-10-01': '1.2' });

  it('keeps earlier days and takes the fetched ones from the start of the download', () => {
    const fetched = series({ '2026-10-01': '1.3', '2026-10-02': '1.4' });
    expect(mergeSeries(existing, fetched, '2026-10-01').rates).toEqual({
      '2026-09-30': '1.1',
      '2026-10-01': '1.3',
      '2026-10-02': '1.4',
    });
  });

  it('refuses a download that lost a shipped day or changed the unit', () => {
    expect(() => mergeSeries(existing, series({ '2026-10-02': '1.4' }), '2026-10-01')).toThrow('2026-10-01');
    expect(() => mergeSeries(existing, series({ '2026-10-01': '1.2' }, 100), '2026-10-01')).toThrow('--full');
  });
});
