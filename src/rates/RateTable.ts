import { addDays, yearOf } from '../core/dates';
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
  /** currency -> year -> last day the shipped file covers */
  private readonly coverage = new Map<string, Map<number, string>>();

  constructor(series: RateSeries[]) {
    for (const s of series) {
      let days = this.byCurrency.get(s.currency);
      if (!days) {
        days = new Map();
        this.byCurrency.set(s.currency, days);
      }
      let years = this.coverage.get(s.currency);
      if (!years) {
        years = new Map();
        this.coverage.set(s.currency, years);
      }
      years.set(s.year, s.through ?? `${s.year}-12-31`);
      for (const [date, rate] of Object.entries(s.rates)) {
        days.set(date, { rate, unit: s.unit, regime: s.regime });
      }
    }
  }

  /**
   * Last day the loaded data of `currency` covers in the year of `date`, or undefined when that year is not
   * loaded. Days after it are not known yet: BNB may still publish a rate for them.
   */
  coveredThrough(currency: string, date: string): string | undefined {
    return this.coverage.get(currency)?.get(yearOf(date));
  }

  /** Exact date or look-back (max 10 days, same regime). undefined when none, or when `date` is past the data. */
  // OPEN QUESTION: no-rate-day
  quote(currency: string, date: string): RateQuote | undefined {
    const days = this.byCurrency.get(currency);
    if (!days) return undefined;
    // A day the data does not reach yet is not a day without a rate: never fill it from an earlier rate.
    const through = this.coveredThrough(currency, date);
    if (through === undefined || date > through) return undefined;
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
