import { sofiaDate } from '../core/dates';

/** Today's date in Sofia ('YYYY-MM-DD'), by the user's clock. */
export function sofiaToday(now: Date = new Date()): string {
  return sofiaDate(now.toISOString());
}

/** True when the Sofia date is after 31 December of the tax year, so no more trades can fall in it. */
export function taxYearOver(taxYear: number, now: Date = new Date()): boolean {
  return sofiaToday(now) > `${taxYear}-12-31`;
}
