import { Dec, dec, round2 } from '../../core/decimal';
import type { Money } from '../../core/events';
import type { RateTable } from '../../rates/RateTable';
import type { RateQuote } from '../../rates/types';
import type { LevaCostRounding } from './openQuestions';
import { EURO_START, EUR_BGN } from './rules';

export interface Conversion {
  original: Money;
  date: string; // Sofia date of the event
  quote?: RateQuote; // absent for EUR in 2026 and BGN in 2026
  bgn?: string; // pre-2026 only: leva amount as used (rounded or not per policy)
  eur: string; // full precision decimal string
}

/** Applies the leva rounding choice to an amount in leva. */
// OPEN QUESTION: leva-cost-rounding
function roundLeva(bgn: Dec, policy: LevaCostRounding): Dec {
  return policy === 'none' ? bgn : round2(bgn);
}

/** Finishes a pre-2026 conversion: leva amount (already rounded per policy) to euro. */
// OPEN QUESTION: leva-cost-rounding
function bgnToEur(bgn: Dec, policy: LevaCostRounding): Dec {
  const eur = bgn.div(EUR_BGN);
  return policy === 'eur-per-lot' ? round2(eur) : eur;
}

/** Returns undefined when no rate is available (caller raises missing-rate). */
// OPEN QUESTION: leva-cost-rounding
// OPEN QUESTION: no-rate-day
export function toEur(
  m: Money,
  date: string,
  rates: RateTable,
  policy: LevaCostRounding,
): Conversion | undefined {
  const amount = dec(m.amount);
  const preEuro = date < EURO_START;

  if (m.currency === 'EUR') {
    if (!preEuro) return { original: m, date, eur: amount.toFixed() };
    const bgn = roundLeva(amount.times(EUR_BGN), policy);
    return { original: m, date, bgn: bgn.toFixed(), eur: bgnToEur(bgn, policy).toFixed() };
  }

  if (m.currency === 'BGN') {
    if (!preEuro) return { original: m, date, eur: amount.div(EUR_BGN).toFixed() };
    const bgn = roundLeva(amount, policy);
    return { original: m, date, bgn: bgn.toFixed(), eur: bgnToEur(bgn, policy).toFixed() };
  }

  const quote = rates.quote(m.currency, date);
  if (!quote) return undefined;
  if (!preEuro) {
    // From 2026 BNB publishes units of currency per 1 euro.
    return { original: m, date, quote, eur: amount.div(quote.rate).toFixed() };
  }
  // Until 2025 BNB publishes leva per `unit` units of currency.
  const bgn = roundLeva(amount.times(quote.rate).div(quote.unit), policy);
  return { original: m, date, quote, bgn: bgn.toFixed(), eur: bgnToEur(bgn, policy).toFixed() };
}

/** Units of a currency per 1 euro on a date, unrounded. Before 2026 it goes through the leva. */
function unitsPerEur(currency: string, date: string, rates: RateTable): Dec | undefined {
  if (currency === 'EUR') return new Dec(1);
  if (currency === 'BGN') return new Dec(EUR_BGN);
  const quote = rates.quote(currency, date);
  if (!quote) return undefined;
  if (date >= EURO_START) return new Dec(quote.rate);
  return new Dec(EUR_BGN).times(quote.unit).div(quote.rate);
}

/**
 * An amount in another currency at the BNB rates of the date, to 2 decimals. Only for showing a cost in one original
 * currency: euro amounts are always converted from the original amount, never from this.
 */
// OPEN QUESTION: fee-other-currency
// OPEN QUESTION: mixed-currency-cost
export function toCurrency(m: Money, currency: string, date: string, rates: RateTable): string | undefined {
  const from = unitsPerEur(m.currency, date, rates);
  const to = unitsPerEur(currency, date, rates);
  if (!from || !to) return undefined;
  return round2(dec(m.amount).times(to).div(from)).toFixed();
}
