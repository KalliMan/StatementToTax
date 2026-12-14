import { Decimal } from 'decimal.js';

/** The one configured Decimal clone used for all money, quantity and rate arithmetic. */
export const Dec = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = InstanceType<typeof Dec>;

/** Rounds half up to 2 decimals. */
export function round2(x: Dec): Dec {
  return x.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/** Parses a decimal string; throws for anything that is not /^-?\d+(\.\d+)?$/. */
export function dec(s: string): Dec {
  if (!/^-?\d+(\.\d+)?$/.test(s)) {
    throw new Error(`Not a decimal: ${s}`);
  }
  return new Dec(s);
}

/** Formats with exactly 2 decimals, '.' as separator, no grouping: '1234.50'. */
export function fmt2(x: Dec): string {
  const r = round2(x);
  return (r.isZero() ? new Dec(0) : r).toFixed(2);
}
