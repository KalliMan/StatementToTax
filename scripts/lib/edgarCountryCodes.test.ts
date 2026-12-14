import { describe, expect, it } from 'vitest';
import { edgarCodeToIso } from './edgarCountryCodes.ts';

describe('edgarCodeToIso', () => {
  it('maps every US state, DC and the generic United States code to US', () => {
    for (const code of ['DE', 'CA', 'NY', 'TX', 'DC', 'X1']) expect(edgarCodeToIso(code)).toBe('US');
  });

  it('maps the Canadian provinces and the federal level to CA', () => {
    for (const code of ['A1', 'A6', 'A8', 'Z4']) expect(edgarCodeToIso(code)).toBe('CA');
  });

  it('maps foreign EDGAR codes to ISO alpha-2', () => {
    expect(edgarCodeToIso('X0')).toBe('GB');
    expect(edgarCodeToIso('2M')).toBe('DE');
    expect(edgarCodeToIso('K3')).toBe('HK');
    expect(edgarCodeToIso('E9')).toBe('KY');
    expect(edgarCodeToIso('L2')).toBe('IE');
    expect(edgarCodeToIso('V8')).toBe('CH');
    expect(edgarCodeToIso('E0')).toBe('BG');
  });

  it('ignores case and surrounding spaces', () => {
    expect(edgarCodeToIso(' de ')).toBe('US');
    expect(edgarCodeToIso('x0')).toBe('GB');
  });

  it('gives nothing for empty, unknown or non-country codes', () => {
    expect(edgarCodeToIso('')).toBeUndefined();
    expect(edgarCodeToIso(null)).toBeUndefined();
    expect(edgarCodeToIso(undefined)).toBeUndefined();
    expect(edgarCodeToIso('XX')).toBeUndefined();
    expect(edgarCodeToIso('P8')).toBeUndefined();
    expect(edgarCodeToIso('ZZ')).toBeUndefined();
  });

  it('only returns two-letter upper-case codes', () => {
    const all = [
      ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
        .split('')
        .flatMap((a) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').map((b) => a + b)),
    ];
    for (const code of all) {
      const iso = edgarCodeToIso(code);
      if (iso !== undefined) expect(iso, code).toMatch(/^[A-Z]{2}$/);
    }
  });
});
