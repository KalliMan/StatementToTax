import type { Language } from '../contexts/language/LanguageActionTypes';

/** All ISO 3166-1 alpha-2 codes (officially assigned). */
// prettier-ignore
export const countryCodes: readonly string[] = [
  'AD', 'AE', 'AF', 'AG', 'AI', 'AL', 'AM', 'AO', 'AQ', 'AR', 'AS', 'AT', 'AU', 'AW', 'AX', 'AZ',
  'BA', 'BB', 'BD', 'BE', 'BF', 'BG', 'BH', 'BI', 'BJ', 'BL', 'BM', 'BN', 'BO', 'BQ', 'BR', 'BS',
  'BT', 'BV', 'BW', 'BY', 'BZ', 'CA', 'CC', 'CD', 'CF', 'CG', 'CH', 'CI', 'CK', 'CL', 'CM', 'CN',
  'CO', 'CR', 'CU', 'CV', 'CW', 'CX', 'CY', 'CZ', 'DE', 'DJ', 'DK', 'DM', 'DO', 'DZ', 'EC', 'EE',
  'EG', 'EH', 'ER', 'ES', 'ET', 'FI', 'FJ', 'FK', 'FM', 'FO', 'FR', 'GA', 'GB', 'GD', 'GE', 'GF',
  'GG', 'GH', 'GI', 'GL', 'GM', 'GN', 'GP', 'GQ', 'GR', 'GS', 'GT', 'GU', 'GW', 'GY', 'HK', 'HM',
  'HN', 'HR', 'HT', 'HU', 'ID', 'IE', 'IL', 'IM', 'IN', 'IO', 'IQ', 'IR', 'IS', 'IT', 'JE', 'JM',
  'JO', 'JP', 'KE', 'KG', 'KH', 'KI', 'KM', 'KN', 'KP', 'KR', 'KW', 'KY', 'KZ', 'LA', 'LB', 'LC',
  'LI', 'LK', 'LR', 'LS', 'LT', 'LU', 'LV', 'LY', 'MA', 'MC', 'MD', 'ME', 'MF', 'MG', 'MH', 'MK',
  'ML', 'MM', 'MN', 'MO', 'MP', 'MQ', 'MR', 'MS', 'MT', 'MU', 'MV', 'MW', 'MX', 'MY', 'MZ', 'NA',
  'NC', 'NE', 'NF', 'NG', 'NI', 'NL', 'NO', 'NP', 'NR', 'NU', 'NZ', 'OM', 'PA', 'PE', 'PF', 'PG',
  'PH', 'PK', 'PL', 'PM', 'PN', 'PR', 'PS', 'PT', 'PW', 'PY', 'QA', 'RE', 'RO', 'RS', 'RU', 'RW',
  'SA', 'SB', 'SC', 'SD', 'SE', 'SG', 'SH', 'SI', 'SJ', 'SK', 'SL', 'SM', 'SN', 'SO', 'SR', 'SS',
  'ST', 'SV', 'SX', 'SY', 'SZ', 'TC', 'TD', 'TF', 'TG', 'TH', 'TJ', 'TK', 'TL', 'TM', 'TN', 'TO',
  'TR', 'TT', 'TV', 'TW', 'TZ', 'UA', 'UG', 'UM', 'US', 'UY', 'UZ', 'VA', 'VC', 'VE', 'VG', 'VI',
  'VN', 'VU', 'WF', 'WS', 'YE', 'YT', 'ZA', 'ZM', 'ZW',
];

/** The country's name in the interface language; the code itself when the browser has no name for it. */
export function countryName(code: string, lang: Language): string {
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Codes sorted by their name in the interface language. */
export function countriesSortedByName(lang: Language): { code: string; name: string }[] {
  const collator = new Intl.Collator(lang);
  return countryCodes
    .map((code) => ({ code, name: countryName(code, lang) }))
    .sort((a, b) => collator.compare(a.name, b.name));
}

/** Shown first in the country selects, in this order. */
export const COMMON_COUNTRY_CODES: readonly string[] = [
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
];

export interface CountryOption {
  code: string;
  name: string;
}

/** The options of a country select: the common countries in their fixed order, then every country by name (the common ones appear in both). */
export function countryOptionGroups(lang: Language): { common: CountryOption[]; all: CountryOption[] } {
  return {
    common: COMMON_COUNTRY_CODES.map((code) => ({ code, name: countryName(code, lang) })),
    all: countriesSortedByName(lang),
  };
}

/** Lower case, accents removed, for matching what the user types (Cyrillic letters are kept as they are). */
export function normalizeForSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim();
}

const searchKeyCache = new Map<string, string[]>();

/** What a country is found by: its Bulgarian name, its English name and its ISO code, normalised. */
export function countrySearchKeys(code: string): string[] {
  let keys = searchKeyCache.get(code);
  if (keys === undefined) {
    keys = [countryName(code, 'bg'), countryName(code, 'en'), code].map(normalizeForSearch);
    searchKeyCache.set(code, keys);
  }
  return keys;
}

/**
 * The countries that match what the user typed (a substring of the Bulgarian name, the English name or the ISO
 * code), best first: an exact ISO code, then the common countries in their fixed order, then the rest by name.
 * An empty query matches nothing here: the picker shows its groups instead.
 */
export function searchCountries(query: string, lang: Language): CountryOption[] {
  const needle = normalizeForSearch(query);
  if (needle === '') return [];
  const common = COMMON_COUNTRY_CODES;
  const rank = (code: string): number => (code.toLowerCase() === needle ? 0 : common.includes(code) ? 1 : 2);
  return countriesSortedByName(lang)
    .filter((country) => countrySearchKeys(country.code).some((key) => key.includes(needle)))
    .map((country, index) => ({ country, index }))
    .sort(
      (a, b) =>
        rank(a.country.code) - rank(b.country.code) ||
        (rank(a.country.code) === 1
          ? common.indexOf(a.country.code) - common.indexOf(b.country.code)
          : a.index - b.index),
    )
    .map(({ country }) => country);
}
