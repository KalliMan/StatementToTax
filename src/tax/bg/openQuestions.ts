export type OpenQuestionId =
  | 'leva-cost-rounding'
  | 'no-rate-day'
  | 'vmware-broadcom-exchange'
  | 'app8-part1-grouping'
  | 'etf-in-appendix8'
  | 'sale-fees'
  | 'fee-other-currency'
  | 'employee-share-cost'
  | 'revolut-dividend-gross'
  | 'broker-interest-taxable'
  | 'lending-interest-code'
  | 'interest-credit-cap'
  | 'crypto-rewards'
  | 'crypto-holdings-declaration'
  | 'crypto-cost-method'
  | 'crypto-transfer-out'
  | 'crypto-token-migration'
  | 'crypto-trade-value'
  | 'crypto-stablecoin-par'
  | 'crypto-fee-coin'
  | 'crypto-network-fee'
  | 'crypto-transfer-match'
  | 'same-day-order';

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
  {
    id: 'fee-other-currency',
    defaultOption: 'converted-at-bnb-rate',
    options: ['converted-at-bnb-rate', 'left-out-of-original'],
  },
  { id: 'employee-share-cost', defaultOption: 'fmv-on-acquisition', options: ['fmv-on-acquisition'] },
  {
    id: 'revolut-dividend-gross',
    defaultOption: 'derive-from-withholding-ratio',
    options: ['derive-from-withholding-ratio'],
  },
  {
    id: 'broker-interest-taxable',
    defaultOption: 'taxable-603',
    options: ['taxable-603', 'exempt-eu-bank-deposit'],
  },
  { id: 'lending-interest-code', defaultOption: 'code-603', options: ['code-603', 'code-606'] },
  { id: 'interest-credit-cap', defaultOption: 'bulgarian-tax', options: ['bulgarian-tax', 'treaty-rate'] },
  // Crypto (step 13)
  {
    id: 'crypto-rewards',
    defaultOption: 'zero-cost-taxed-on-sale',
    options: ['zero-cost-taxed-on-sale', 'income-on-receipt'],
  },
  { id: 'crypto-holdings-declaration', defaultOption: 'not-declared', options: ['not-declared'] },
  {
    id: 'crypto-cost-method',
    defaultOption: 'weighted-average-by-analogy',
    options: ['weighted-average-by-analogy'],
  },
  { id: 'crypto-transfer-out', defaultOption: 'own-wallet-no-sale', options: ['own-wallet-no-sale'] },
  { id: 'crypto-token-migration', defaultOption: 'rename', options: ['rename', 'swap'] },
  // Crypto from exchanges (step 14)
  { id: 'crypto-trade-value', defaultOption: 'value-given-by-user', options: ['value-given-by-user'] },
  { id: 'crypto-stablecoin-par', defaultOption: 'par-value', options: ['par-value', 'value-given-by-user'] },
  {
    id: 'crypto-fee-coin',
    defaultOption: 'average-cost-added-to-fee',
    options: ['average-cost-added-to-fee', 'sold-at-market-value'],
  },
  {
    id: 'crypto-network-fee',
    defaultOption: 'cost-stays-with-holding',
    options: ['cost-stays-with-holding', 'cost-lost'],
  },
  { id: 'crypto-transfer-match', defaultOption: 'same-coins', options: ['same-coins', 'separate'] },
  { id: 'same-day-order', defaultOption: 'purchases-first', options: ['purchases-first', 'sales-first'] },
];

export type LevaCostRounding = 'bgn-per-lot' | 'eur-per-lot' | 'none';
