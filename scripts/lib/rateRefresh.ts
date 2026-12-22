// Which quarters of a rate file still have to be downloaded, and how they are merged into the shipped file.
import type { RateSeries } from '../../src/rates/types.ts';

// BNB rejects periods longer than 3 months ("Избран е твърде голям период"), so rates are fetched by quarter.
const QUARTERS = [
  { startMonth: '01', endMonth: '03', endDay: '31' },
  { startMonth: '04', endMonth: '06', endDay: '30' },
  { startMonth: '07', endMonth: '09', endDay: '30' },
  { startMonth: '10', endMonth: '12', endDay: '31' },
];

export type Quarter = (typeof QUARTERS)[number];

export function quarterStart(year: number, quarter: Quarter): string {
  return `${year}-${quarter.startMonth}-01`;
}

/**
 * The quarters of `year` to download for a file that covers it through `through` (undefined: no file, or a full
 * refetch): from the quarter `through` is in up to the last one that has started by `today`. Empty when the file
 * covers the whole year already, or today already (a second run on the same day has nothing to add).
 */
export function quartersToFetch(through: string | undefined, year: number, today: string): Quarter[] {
  if (through !== undefined && (through === `${year}-12-31` || through >= today)) return [];
  return QUARTERS.filter((quarter) => {
    const started = quarterStart(year, quarter) <= today;
    const notCovered = through === undefined || `${year}-${quarter.endMonth}-${quarter.endDay}` >= through;
    return started && notCovered;
  });
}

/**
 * The shipped series with every day from `from` on replaced by the fetched ones. Never loses a day: a shipped
 * date missing from the download is an error.
 */
export function mergeSeries(existing: RateSeries | undefined, fetched: RateSeries, from: string): RateSeries {
  if (!existing) return fetched;
  const label = `${fetched.currency} ${fetched.year}`;
  if (existing.unit !== fetched.unit) {
    throw new Error(`${label}: unit changed from ${existing.unit} to ${fetched.unit}; run again with --full`);
  }
  const kept: Record<string, string> = {};
  for (const [date, rate] of Object.entries(existing.rates)) {
    if (date < from) kept[date] = rate;
    else if (fetched.rates[date] === undefined) {
      throw new Error(`${label}: BNB's download has no rate for ${date}, which the shipped file has`);
    }
  }
  return { ...fetched, rates: { ...kept, ...fetched.rates } };
}
