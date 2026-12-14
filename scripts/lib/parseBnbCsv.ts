import { Dec } from '../../src/core/decimal.ts';
import type { RateSeries } from '../../src/rates/types.ts';

const DECIMAL = /^\d+(\.\d+)?$/;

/**
 * Parses a BNB "foreign currencies" CSV export for one currency and one year.
 * Years <= 2025: `01.12.2025, USD, 1,1.6794, 0.595451, ` (date, code, unit, leva per unit, inverse).
 * Year 2026:     `05.01.2026, USD, 1.1664, 0.8573, ` (date, code, currency per 1 euro, inverse).
 */
export function parseBnbCsv(text: string, expectedCurrency: string, year: number): RateSeries {
  const regime = year >= 2026 ? 'EUR' : 'BGN';
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
  // The first line is a title, the second the column headers.
  const dataLines = lines.slice(2).filter((line) => /^\d{2}\.\d{2}\.\d{4}\s*,/.test(line));
  if (dataLines.length === 0) {
    throw new Error(`No data lines for ${expectedCurrency} ${year}`);
  }

  let unit = 1;
  let unitSet = false;
  const rates: Record<string, string> = {};
  for (const line of dataLines) {
    const parts = line.split(',').map((part) => part.trim());
    // Drop the empty trailing field left by the trailing comma.
    while (parts.length > 0 && parts[parts.length - 1] === '') parts.pop();
    const expectedParts = regime === 'BGN' ? 5 : 4;
    if (parts.length !== expectedParts) {
      throw new Error(`Unexpected number of fields in line: ${line}`);
    }
    const [dateText, code, ...rest] = parts as [string, string, ...string[]];
    if (code !== expectedCurrency) {
      throw new Error(`Expected currency ${expectedCurrency} but found ${code} in line: ${line}`);
    }
    const dateMatch = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(dateText);
    if (!dateMatch) throw new Error(`Invalid date in line: ${line}`);
    if (Number(dateMatch[3]) !== year) {
      throw new Error(`Date ${dateText} is outside year ${year}`);
    }
    const date = `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`;
    let rate: string;
    let lineUnit: number;
    if (regime === 'BGN') {
      const unitText = rest[0] as string;
      if (!/^\d+$/.test(unitText) || Number(unitText) < 1) throw new Error(`Invalid unit in line: ${line}`);
      lineUnit = Number(unitText);
      rate = rest[1] as string;
    } else {
      lineUnit = 1;
      rate = rest[0] as string;
    }
    if (!DECIMAL.test(rate)) throw new Error(`Rate is not a decimal in line: ${line}`);
    if (rates[date] !== undefined) throw new Error(`Duplicate date ${date}`);
    if (!unitSet) {
      unit = lineUnit;
      unitSet = true;
    } else if (lineUnit !== unit) {
      // Store the rate for the file's unit, exactly; fail if that is not exact.
      const scaled = new Dec(rate).times(unit).dividedBy(lineUnit);
      if (!scaled.times(lineUnit).dividedBy(unit).equals(new Dec(rate))) {
        throw new Error(
          `Unit changes within ${expectedCurrency} ${year} (${unit} to ${lineUnit}) and cannot be scaled exactly: ${line}`,
        );
      }
      console.warn(
        `${expectedCurrency} ${year}: unit changed from ${unit} to ${lineUnit} at ${dateText}; rate scaled to ${unit}`,
      );
      rate = scaled.toFixed();
    }
    rates[date] = rate;
  }

  const sorted: Record<string, string> = {};
  for (const date of Object.keys(rates).sort()) sorted[date] = rates[date] as string;
  return { source: 'BNB', currency: expectedCurrency, year, regime, unit, rates: sorted };
}
