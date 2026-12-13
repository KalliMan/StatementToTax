export type OpenQuestionId =
  | 'leva-cost-rounding'
  | 'no-rate-day'
  | 'vmware-broadcom-exchange'
  | 'app8-part1-grouping'
  | 'etf-in-appendix8'
  | 'sale-fees'
  | 'employee-share-cost'
  | 'revolut-dividend-gross';

export interface OpenQuestion {
  id: OpenQuestionId;
  defaultOption: string;
  options: readonly string[];
}

export const openQuestions: readonly OpenQuestion[] = [
  { id: 'leva-cost-rounding', defaultOption: 'bgn-per-lot', options: ['bgn-per-lot', 'eur-per-lot', 'none'] },
  { id: 'no-rate-day', defaultOption: 'previous-published', options: ['previous-published'] },
  { id: 'vmware-broadcom-exchange', defaultOption: 'manual-cost', options: ['manual-cost'] },
  { id: 'app8-part1-grouping', defaultOption: 'one-row-per-instrument', options: ['one-row-per-instrument'] },
  { id: 'etf-in-appendix8', defaultOption: 'include', options: ['include'] },
  { id: 'sale-fees', defaultOption: 'reduce-sale-price', options: ['reduce-sale-price'] },
  { id: 'employee-share-cost', defaultOption: 'fmv-on-acquisition', options: ['fmv-on-acquisition'] },
  {
    id: 'revolut-dividend-gross',
    defaultOption: 'derive-from-withholding-ratio',
    options: ['derive-from-withholding-ratio'],
  },
];

export type LevaCostRounding = 'bgn-per-lot' | 'eur-per-lot' | 'none';
