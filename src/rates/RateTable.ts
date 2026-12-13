import { addDays } from '../core/dates';
import type { RateQuote, RateRegime, RateSeries } from './types';

const MAX_LOOK_BACK_DAYS = 10;

/** date < '2026-01-01' ? 'BGN' : 'EUR' */
export function regimeFor(date: string): RateRegime {
  return date < '2026-01-01' ? 'BGN' : 'EUR';
}

export class RateTable {
  private readonly byCurrency = new Map<
    string,
    Map<string, { rate: string; unit: number; regime: RateRegime }>
  >();

  constructor(series: RateSeries[]) {
    for (const s of series) {
      let days = this.byCurrency.get(s.currency);
      if (!days) {
        days = new Map();
        this.byCurrency.set(s.currency, days);
      }
      for (const [date, rate] of Object.entries(s.rates)) {
        days.set(date, { rate, unit: s.unit, regime: s.regime });
      }
    }
  }

  /** Exact date or look-back (max 10 days, same regime). undefined when none. */
  // OPEN QUESTION: no-rate-day
  quote(currency: string, date: string): RateQuote | undefined {
    const days = this.byCurrency.get(currency);
    if (!days) return undefined;
    const regime = regimeFor(date);
    for (let back = 0; back <= MAX_LOOK_BACK_DAYS; back++) {
      const day = back === 0 ? date : addDays(date, -back);
      if (regimeFor(day) !== regime) return undefined;
      const hit = days.get(day);
      if (hit) {
        return {
          currency,
          requestedDate: date,
          rateDate: day,
          rate: hit.rate,
          unit: hit.unit,
          regime: hit.regime,
          noRateDay: day !== date,
        };
      }
    }
    return undefined;
  }
}
