import { describe, expect, it } from 'vitest';
import { addDays, sofiaDate, yearOf } from './dates';

describe('sofiaDate', () => {
  it('converts a winter late-evening UTC time to the next Sofia day', () => {
    expect(sofiaDate('2026-01-09T23:30:00Z')).toBe('2026-01-10');
  });

  it('uses summer time (UTC+3)', () => {
    expect(sofiaDate('2026-07-01T21:30:00Z')).toBe('2026-07-02');
  });

  it('keeps a time after midnight UTC on the same day around the clock change', () => {
    expect(sofiaDate('2026-03-29T00:30:00Z')).toBe('2026-03-29');
  });

  it('honours an explicit offset', () => {
    expect(sofiaDate('2026-01-09T23:30:00-05:00')).toBe('2026-01-10');
  });

  it('returns date-only input unchanged', () => {
    expect(sofiaDate('2026-01-09')).toBe('2026-01-09');
  });

  it('throws on invalid input', () => {
    expect(() => sofiaDate('nonsense')).toThrow();
    expect(() => sofiaDate('2026-02-30')).toThrow();
    expect(() => sofiaDate('2026-01-09T10:00:00')).toThrow();
  });
});

describe('addDays and yearOf', () => {
  it('adds and subtracts days across month and year boundaries', () => {
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2026-02-27', 3)).toBe('2026-03-02');
  });

  it('returns the year', () => {
    expect(yearOf('2026-01-09')).toBe(2026);
  });
});
