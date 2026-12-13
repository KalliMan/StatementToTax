import { describe, expect, it } from 'vitest';
import { formatAmount, formatPrecise, formatQuantity, formatSignedAmount } from './formatNumber';

describe('formatAmount', () => {
  it('groups thousands with a no-break space in Bulgarian and a comma in English', () => {
    expect(formatAmount('1616.68', 'bg')).toBe('1 616,68');
    expect(formatAmount('1616.68', 'en')).toBe('1,616.68');
  });

  it('always shows 2 decimals', () => {
    expect(formatAmount('0.00', 'bg')).toBe('0,00');
    expect(formatAmount('5', 'bg')).toBe('5,00');
    expect(formatAmount('1234567.5', 'bg')).toBe('1 234 567,50');
  });

  it('rounds half up and keeps an ASCII minus', () => {
    expect(formatAmount('-11.42', 'bg')).toBe('-11,42');
    expect(formatAmount('2.345', 'en')).toBe('2.35');
    expect(formatAmount('-0.001', 'bg')).toBe('0,00');
  });

  it('refuses text that is not a decimal', () => {
    expect(() => formatAmount('abc', 'bg')).toThrow();
  });
});

describe('formatQuantity', () => {
  it('has no fixed decimals', () => {
    expect(formatQuantity('0.5', 'bg')).toBe('0,5');
    expect(formatQuantity('0.5', 'en')).toBe('0.5');
    expect(formatQuantity('2', 'bg')).toBe('2');
    expect(formatQuantity('1234.25', 'bg')).toBe('1 234,25');
  });
});

describe('formatPrecise', () => {
  it('shows up to 4 decimals and at least 2', () => {
    expect(formatPrecise('1.1664', 'bg')).toBe('1,1664');
    expect(formatPrecise('671.76', 'bg')).toBe('671,76');
    expect(formatPrecise('85.8630000', 'en')).toBe('85.863');
    expect(formatPrecise('171.730004', 'en')).toBe('171.73');
  });
});

describe('formatSignedAmount', () => {
  it('adds a plus to positive numbers only', () => {
    expect(formatSignedAmount('0.01', 'bg')).toBe('+0,01');
    expect(formatSignedAmount('-0.01', 'bg')).toBe('-0,01');
    expect(formatSignedAmount('0.00', 'bg')).toBe('0,00');
  });
});
