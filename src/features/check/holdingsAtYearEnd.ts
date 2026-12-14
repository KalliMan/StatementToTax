import { Dec, dec } from '../../core/decimal';
import { yearOf } from '../../core/dates';
import type { HoldingRow } from '../../tax/bg/results';

export interface YearEndHolding {
  key: string;
  symbol: string;
  name?: string;
  quantity: string; // exact decimal text
  firstYear: number; // first purchase year of the current holding
  lastYear: number;
  country: string;
}

/**
 * One entry per instrument held at year end, from the Appendix 8 Part I rows: the total quantity, the range of
 * purchase years and the country. Instruments with nothing left are left out. Sorted by symbol.
 */
export function holdingsAtYearEnd(rows: readonly HoldingRow[]): YearEndHolding[] {
  const byInstrument = new Map<string, Omit<YearEndHolding, 'quantity'> & { total: Dec }>();
  for (const row of rows) {
    const years = (row.lots.length > 0 ? row.lots.map((lot) => lot.date) : [row.acquisitionDate]).map(yearOf);
    const first = Math.min(...years);
    const last = Math.max(...years);
    const known = byInstrument.get(row.instrumentKey);
    if (known === undefined) {
      byInstrument.set(row.instrumentKey, {
        key: row.instrumentKey,
        symbol: row.instrument.symbol,
        ...(row.instrument.name !== undefined ? { name: row.instrument.name } : {}),
        total: dec(row.quantity),
        firstYear: first,
        lastYear: last,
        country: row.country,
      });
    } else {
      known.total = known.total.plus(dec(row.quantity));
      known.firstYear = Math.min(known.firstYear, first);
      known.lastYear = Math.max(known.lastYear, last);
    }
  }
  return [...byInstrument.values()]
    .filter((holding) => holding.total.greaterThan(0))
    .map((holding) => ({
      key: holding.key,
      symbol: holding.symbol,
      ...(holding.name !== undefined ? { name: holding.name } : {}),
      quantity: holding.total.toFixed(),
      firstYear: holding.firstYear,
      lastYear: holding.lastYear,
      country: holding.country,
    }))
    .sort((a, b) => (a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0));
}

/** '2019–2024', or '2023' when it is one year. */
export function yearsText(holding: Pick<YearEndHolding, 'firstYear' | 'lastYear'>): string {
  return holding.firstYear === holding.lastYear
    ? String(holding.firstYear)
    : `${holding.firstYear}–${holding.lastYear}`;
}
