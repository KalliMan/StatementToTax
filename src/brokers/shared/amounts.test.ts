import { describe, expect, it } from 'vitest';
import { parseAmount, parseQuantity } from './amounts';

describe('parseAmount', () => {
  it('accepts the currency marks seen in Revolut files', () => {
    expect(parseAmount('USD 551.32', 'USD')).toBe('551.32');
    expect(parseAmount('$52.07', 'USD')).toBe('52.07');
    expect(parseAmount('€88.94', 'EUR')).toBe('88.94');
    expect(parseAmount('£1.20', 'GBP')).toBe('1.20');
    expect(parseAmount('-$30.93', 'USD')).toBe('-30.93');
    expect(parseAmount('USD -0.12', 'USD')).toBe('-0.12');
  });

  it('accepts comma thousands with a dot decimal', () => {
    expect(parseAmount('$1,234.56', 'USD')).toBe('1234.56');
    expect(parseAmount('USD 1,234,567.89', 'USD')).toBe('1234567.89');
  });

  it('accepts a plain number and a trailing currency code', () => {
    expect(parseAmount('0.45', 'USD')).toBe('0.45');
    expect(parseAmount('0.07 USD', 'USD')).toBe('0.07');
    expect(parseAmount('0.07 EUR', 'USD')).toBeNull();
  });

  it('lets a zero amount carry any mark', () => {
    expect(parseAmount('$0', 'PLN')).toBe('0');
    expect(parseAmount('USD 0', 'EUR')).toBe('0');
  });

  it('refuses a mark that disagrees with the currency column', () => {
    expect(parseAmount('$5', 'EUR')).toBeNull();
    expect(parseAmount('USD 5', 'EUR')).toBeNull();
  });

  it('refuses malformed numbers', () => {
    expect(parseAmount('1,234', 'USD')).toBeNull();
    expect(parseAmount('12.3.4', 'USD')).toBeNull();
    expect(parseAmount('', 'USD')).toBeNull();
    expect(parseAmount('--5', 'USD')).toBeNull();
    expect(parseAmount('-$-5', 'USD')).toBeNull();
    expect(parseAmount('abc', 'USD')).toBeNull();
  });
});

describe('parseQuantity', () => {
  it('accepts dot decimals, integers and a single decimal comma', () => {
    expect(parseQuantity('0,76672417')).toBe('0.76672417');
    expect(parseQuantity('0.5')).toBe('0.5');
    expect(parseQuantity('2')).toBe('2');
  });

  it('refuses everything else', () => {
    expect(parseQuantity('1,234.5')).toBeNull();
    expect(parseQuantity('1,2,3')).toBeNull();
    expect(parseQuantity('abc')).toBeNull();
    expect(parseQuantity('')).toBeNull();
    expect(parseQuantity('-1')).toBeNull();
  });
});
