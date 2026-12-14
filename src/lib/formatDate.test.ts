import { describe, expect, it } from 'vitest';
import { formatDate } from './formatDate';

describe('formatDate', () => {
  it('writes day.month.year', () => {
    expect(formatDate('2026-01-05')).toBe('05.01.2026');
  });
});
