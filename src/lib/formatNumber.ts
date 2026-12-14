import type { Language } from '../contexts/language/LanguageActionTypes';
import { Dec, dec } from '../core/decimal';

const NBSP = ' ';

interface Separators {
  group: string;
  decimal: string;
}

const separators: Record<Language, Separators> = {
  bg: { group: NBSP, decimal: ',' },
  en: { group: ',', decimal: '.' },
};

function groupDigits(digits: string, group: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, group);
}

/** Splits a plain decimal string ('-1234.50') into sign, integer digits and fraction digits. */
function parts(plain: string): { negative: boolean; int: string; fraction: string } {
  const negative = plain.startsWith('-');
  const unsigned = negative ? plain.slice(1) : plain;
  const [int = '0', fraction = ''] = unsigned.split('.');
  return { negative, int, fraction };
}

function localise(plain: string, lang: Language): string {
  const { group, decimal } = separators[lang];
  const { negative, int, fraction } = parts(plain);
  const text = groupDigits(int, group) + (fraction === '' ? '' : decimal + fraction);
  return negative ? '-' + text : text;
}

/** '1616.68' -> '1 616,68' (bg, no-break space) / '1,616.68' (en); always 2 decimals; negative with an ASCII minus. */
export function formatAmount(value: string, lang: Language): string {
  return formatPrecise(value, lang, 2, 2);
}

/**
 * Rounds half up to `maxDecimals`, then drops trailing zeros down to `minDecimals`.
 * Used for intermediate numbers in the explanations (rates, averages, unrounded euro amounts).
 */
export function formatPrecise(value: string, lang: Language, maxDecimals = 4, minDecimals = 2): string {
  const rounded = dec(value).toDecimalPlaces(maxDecimals, Dec.ROUND_HALF_UP);
  let plain = rounded.isZero() ? new Dec(0).toFixed(maxDecimals) : rounded.toFixed(maxDecimals);
  const { int, fraction, negative } = parts(plain);
  let trimmed = fraction;
  while (trimmed.length > minDecimals && trimmed.endsWith('0')) trimmed = trimmed.slice(0, -1);
  plain = (negative ? '-' : '') + int + (trimmed === '' ? '' : '.' + trimmed);
  return localise(plain, lang);
}

/** No fixed decimals: '0.5' -> '0,5' / '0.5'; '2' -> '2'. */
export function formatQuantity(value: string, lang: Language): string {
  dec(value); // throws for anything that is not a decimal string
  return localise(value, lang);
}

/** Like formatAmount, but positive numbers get a '+': '0.01' -> '+0,01'. */
export function formatSignedAmount(value: string, lang: Language): string {
  const text = formatAmount(value, lang);
  return text.startsWith('-') || dec(value).isZero() ? text : '+' + text;
}
