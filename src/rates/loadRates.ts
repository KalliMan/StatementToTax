import { RateTable } from './RateTable';
import type { RateSeries } from './types';

export interface RateNeed {
  currency: string;
  year: number;
}

const loaders = import.meta.glob<RateSeries>('./data/*/*.json', { import: 'default' });

function pathFor(currency: string, year: number): string {
  return `./data/${currency}/${year}.json`;
}

/** Loads the shipped series for the needs, plus the previous year of each BGN-regime need (for look-back). Missing files are skipped. */
export async function loadRateTable(needs: RateNeed[]): Promise<RateTable> {
  const wanted = new Set<string>();
  for (const need of needs) {
    wanted.add(pathFor(need.currency, need.year));
    if (need.year <= 2025) wanted.add(pathFor(need.currency, need.year - 1));
  }
  const series: RateSeries[] = [];
  for (const path of wanted) {
    const loader = loaders[path];
    if (loader) series.push(await loader());
  }
  return new RateTable(series);
}
