export type RateRegime = 'BGN' | 'EUR';

export interface RateSeries {
  source: 'BNB';
  currency: string; // ISO code
  year: number;
  regime: RateRegime; // 'BGN' for years <= 2025, 'EUR' for >= 2026
  unit: number; // BGN regime: how many currency units the rate is for (1, 100, 1000); EUR regime: 1
  rates: Record<string, string>; // 'YYYY-MM-DD' -> rate as published, e.g. '1.6794'
  // Last day the file covers. A later day of the same year is not known yet (not fetched), so it is never filled
  // from an earlier rate. Absent means the whole year (test fixtures); the fetch script always writes it.
  through?: string;
}

export interface RateQuote {
  currency: string;
  requestedDate: string;
  rateDate: string; // date of the published rate actually used
  rate: string;
  unit: number;
  regime: RateRegime;
  noRateDay: boolean; // rateDate !== requestedDate
}
