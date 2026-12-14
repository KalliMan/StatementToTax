import { Dec, dec } from '../../core/decimal';
import type { Issue } from '../../core/issues';
import { rowIssue } from '../shared/issues';
import type { TaxGain, Vest } from './benefitHistory';
import { BROKER } from './common';
import type { GainRow } from './gainsLosses';

export type VestPrice = { fmv: string } | { issue: Issue };

/** True when every text is the same number. */
function allEqual(values: string[]): boolean {
  const [first, ...rest] = values;
  return first !== undefined && rest.every((v) => dec(v).equals(dec(first)));
}

/**
 * The price of one share on the vest day, from the first source that has it:
 * 1. a Gains & Losses row (any uploaded year) of the same grant and vest date: its Vest Date FMV, exactly;
 * 2. the taxable gain of the vest's Tax Withholding rows divided by the vested quantity;
 * 3. neither: a `etrade-vest-price-missing` issue.
 * Sources that disagree give `invalid-value`.
 */
export function vestPrice(vest: Vest, gains: GainRow[], taxGains: TaxGain[]): VestPrice {
  const conflict = (column: string, values: string[]): VestPrice => ({
    issue: rowIssue(BROKER, 'invalid-value', vest.source, vest.row, { column, value: values.join(' / ') }),
  });

  const fromGains = gains
    .filter(
      (g) =>
        g.planType === 'RS' && g.vest !== null && g.vest.grant === vest.grant && g.vest.date === vest.date,
    )
    .map((g) => (g.vest as { fmv: string }).fmv);
  if (fromGains.length > 0) {
    if (!allEqual(fromGains)) return conflict('Vest Date FMV', [...new Set(fromGains)]);
    return { fmv: fromGains[0] as string };
  }

  const fromTax = taxGains
    .filter((t) => t.grant === vest.grant && t.period === vest.period)
    .map((t) => t.gain);
  if (fromTax.length > 0) {
    if (!allEqual(fromTax)) return conflict('Taxable Gain', [...new Set(fromTax)]);
    // The taxable gain is the vest value of all vested shares, rounded to cents by E*Trade, so this price is
    // accurate to the cent of the total, not exact. Rounded half up to 4 decimals.
    const perShare = dec(fromTax[0] as string)
      .div(dec(vest.vested))
      .toDecimalPlaces(4, Dec.ROUND_HALF_UP);
    return { fmv: perShare.toFixed(4) };
  }

  return {
    issue: rowIssue(BROKER, 'etrade-vest-price-missing', vest.source, vest.row, {
      grant: vest.grant,
      date: vest.date,
    }),
  };
}
