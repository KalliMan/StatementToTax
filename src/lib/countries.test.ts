import { describe, expect, it } from 'vitest';
import { COMMON_COUNTRY_CODES, countryCodes, countryOptionGroups } from './countries';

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
