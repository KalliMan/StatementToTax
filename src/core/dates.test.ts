import { describe, expect, it } from 'vitest';
import { addDays, sofiaDate, yearOf, zonedTimeToIso } from './dates';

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

describe('zonedTimeToIso', () => {
  const ny = 'America/New_York';

  it('uses the winter and summer offsets', () => {
    expect(zonedTimeToIso('2026-01-15', '09:30:00', ny)).toBe('2026-01-15T09:30:00-05:00');
    expect(zonedTimeToIso('2026-07-01', '09:30', ny)).toBe('2026-07-01T09:30:00-04:00');
  });

  it('switches at the spring change (8 March 2026, 02:00 becomes 03:00)', () => {
    expect(zonedTimeToIso('2026-03-08', '01:59:59', ny)).toBe('2026-03-08T01:59:59-05:00');
    expect(zonedTimeToIso('2026-03-08', '03:00:00', ny)).toBe('2026-03-08T03:00:00-04:00');
    expect(() => zonedTimeToIso('2026-03-08', '02:30:00', ny)).toThrow();
  });

  it('switches at the autumn change (1 November 2026, 02:00 becomes 01:00)', () => {
    expect(zonedTimeToIso('2026-11-01', '00:59:59', ny)).toBe('2026-11-01T00:59:59-04:00');
    expect(zonedTimeToIso('2026-11-01', '02:00:00', ny)).toBe('2026-11-01T02:00:00-05:00');
    expect(() => zonedTimeToIso('2026-11-01', '01:30:00', ny)).toThrow();
  });

  it('gives the Sofia date of the instant, across midnight', () => {
    expect(sofiaDate(zonedTimeToIso('2026-06-10', '18:30:00', ny))).toBe('2026-06-11');
    expect(sofiaDate(zonedTimeToIso('2026-12-10', '16:59:59', ny))).toBe('2026-12-10');
    expect(sofiaDate(zonedTimeToIso('2026-12-10', '17:00:00', ny))).toBe('2026-12-11');
  });

  it('works for a zone east of UTC', () => {
    expect(zonedTimeToIso('2026-07-01', '12:00:00', 'Europe/Sofia')).toBe('2026-07-01T12:00:00+03:00');
  });

  it('refuses invalid dates and times', () => {
    expect(() => zonedTimeToIso('2026-02-30', '10:00:00', ny)).toThrow();
    expect(() => zonedTimeToIso('2026-02-10', '25:00:00', ny)).toThrow();
    expect(() => zonedTimeToIso('2026-02-10', '10:00 PM', ny)).toThrow();
  });
});
