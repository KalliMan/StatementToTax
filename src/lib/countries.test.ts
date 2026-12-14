import { describe, expect, it } from 'vitest';
import { COMMON_COUNTRY_CODES, countryCodes, countryOptionGroups, searchCountries } from './countries';

describe('countryOptionGroups', () => {
  it('puts the common countries first, in the fixed order', () => {
    const { common } = countryOptionGroups('en');
    expect(common.map((country) => country.code)).toEqual([
      'US',
      'IE',
      'NL',
      'DE',
      'GB',
      'LU',
      'FR',
      'KY',
      'BG',
      'CH',
      'JP',
    ]);
    expect(common[0]?.name).toBe('United States');
  });

  it('lists every country alphabetically, the common ones included', () => {
    const { common, all } = countryOptionGroups('en');
    expect(all).toHaveLength(countryCodes.length);
    for (const country of common) expect(all.map((option) => option.code)).toContain(country.code);
    const names = all.map((option) => option.name);
    expect(names).toEqual([...names].sort(new Intl.Collator('en').compare));
  });

  it('only names countries the app knows', () => {
    for (const code of COMMON_COUNTRY_CODES) expect(countryCodes).toContain(code);
  });

  it('names the countries in the interface language', () => {
    expect(countryOptionGroups('bg').common[0]?.name).toBe('Съединени щати');
  });
});

describe('searchCountries', () => {
  const codes = (query: string, lang: 'bg' | 'en' = 'bg') => searchCountries(query, lang).map((c) => c.code);

  it('finds a country by its English name, Bulgarian name or ISO code', () => {
    expect(codes('germ')).toContain('DE');
    expect(codes('герм')).toContain('DE');
    expect(codes('ГЕРМ')).toContain('DE');
    expect(codes('DE')[0]).toBe('DE');
    expect(codes('de', 'en')[0]).toBe('DE');
  });

  it('ignores accents', () => {
    expect(codes('cote d')).toContain('CI');
    expect(codes('curacao')).toContain('CW');
  });

  it('puts an exact code first, then the common countries in their order, then the rest by name', () => {
    const found = codes('an', 'en');
    const commonFound = found.filter((code) => COMMON_COUNTRY_CODES.includes(code));
    expect(found.slice(0, commonFound.length)).toEqual(commonFound);
    expect(commonFound).toEqual(COMMON_COUNTRY_CODES.filter((code) => commonFound.includes(code)));
    expect(codes('ie')[0]).toBe('IE');
  });

  it('matches nothing for an empty query or for nonsense', () => {
    expect(codes('')).toEqual([]);
    expect(codes('zzzzqq')).toEqual([]);
  });
});
