const SYMBOL_MARKS: Record<string, string> = { $: 'USD', '€': 'EUR', '£': 'GBP' };

const PLAIN_NUMBER = /^\d+(\.\d+)?$/;
const GROUPED_NUMBER = /^\d{1,3}(,\d{3})+\.\d+$/; // comma thousands need a dot decimal: '1,234' is refused

function parseNumber(text: string): string | null {
  if (PLAIN_NUMBER.test(text)) return text;
  if (GROUPED_NUMBER.test(text)) return text.replaceAll(',', '');
  return null;
}

/**
 * Parses an amount such as 'USD 551.32', '$52.07', '€88.94', '-$30.93', 'USD -0.12', '1,234.56' or '0.07 USD'.
 * Returns the decimal string (a leading '-' is kept), or null when the text is not an accepted form or its currency
 * mark disagrees with `currency`. A zero amount may carry any mark.
 */
export function parseAmount(text: string, currency: string): string | null {
  const m = /^(-)?\s*(?:([$€£])|([A-Z]{3})\s+)?(-)?\s*([\d.,]+)(?:\s+([A-Z]{3}))?$/.exec(text.trim());
  if (!m) return null;
  const [, minusBefore, symbolMark, codeMark, minusAfter, numberText, suffixMark] = m;
  if (minusBefore && minusAfter) return null;
  if ((symbolMark || codeMark) && suffixMark) return null;
  const digits = parseNumber(numberText ?? '');
  if (digits === null) return null;
  const mark = symbolMark ? SYMBOL_MARKS[symbolMark] : (codeMark ?? suffixMark);
  const isZero = /^[0.]+$/.test(digits);
  if (mark !== undefined && mark !== currency && !isZero) return null;
  const negative = minusBefore !== undefined || minusAfter !== undefined;
  return negative && !isZero ? `-${digits}` : digits;
}

/** Accepts '0.5' and '2'; a decimal comma only when there is no dot and exactly one comma ('0,76672417'). */
export function parseQuantity(text: string): string | null {
  const t = text.trim();
  if (PLAIN_NUMBER.test(t)) return t;
  if (/^\d+,\d+$/.test(t)) return t.replace(',', '.');
  return null;
}
