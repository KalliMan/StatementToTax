import { describe, expect, it } from 'vitest';
import { parseDayMonYear, parseUsDate } from './dates';

describe('parseUsDate', () => {
  it('reads month/day/year', () => {
    expect(parseUsDate('03/17/2022')).toBe('2022-03-17');
    expect(parseUsDate('1/5/2024')).toBe('2024-01-05');
    expect(parseUsDate(' 02/29/2024 ')).toBe('2024-02-29');
  });

  it('never guesses the day/month order', () => {
    expect(parseUsDate('24/11/2023')).toBeNull();
  });

  it('refuses days that do not exist and other forms', () => {
    expect(parseUsDate('02/29/2023')).toBeNull();
    expect(parseUsDate('13/01/2023')).toBeNull();
    expect(parseUsDate('2022-03-17')).toBeNull();
    expect(parseUsDate('45000')).toBeNull();
    expect(parseUsDate('')).toBeNull();
  });
});

describe('parseDayMonYear', () => {
  it('reads day-month-year with an English month in any case', () => {
    expect(parseDayMonYear('14-OCT-2019')).toBe('2019-10-14');
    expect(parseDayMonYear('01-Mar-2024')).toBe('2024-03-01');
    expect(parseDayMonYear('5-dec-2025')).toBe('2025-12-05');
  });

  it('refuses unknown months, days that do not exist and other forms', () => {
    expect(parseDayMonYear('14-XXX-2019')).toBeNull();
    expect(parseDayMonYear('30-FEB-2024')).toBeNull();
    expect(parseDayMonYear('14/10/2019')).toBeNull();
    expect(parseDayMonYear('')).toBeNull();
  });
});
