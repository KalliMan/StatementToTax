import { describe, expect, it } from 'vitest';
import { sofiaToday, taxYearOver } from './taxYear';

describe('taxYearOver', () => {
  it('is not over on 22 December of the tax year', () => {
    expect(taxYearOver(2026, new Date('2026-12-22T12:00:00Z'))).toBe(false);
  });

  it('is over from midnight in Sofia, two hours before midnight in UTC', () => {
    expect(taxYearOver(2026, new Date('2026-12-31T21:59:00Z'))).toBe(false);
    expect(taxYearOver(2026, new Date('2026-12-31T22:00:00Z'))).toBe(true);
    expect(sofiaToday(new Date('2026-12-31T22:00:00Z'))).toBe('2027-01-01');
  });

  it('uses the clock of the user by default', () => {
    // The unit tests run with a date after the tax year (src/test/setup.ts).
    expect(taxYearOver(2026)).toBe(true);
  });
});
