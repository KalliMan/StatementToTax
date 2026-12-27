import type { OpenQuestionId } from '../../core/openQuestionUse';

export type { OpenQuestionId };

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
  {
    id: 'mixed-currency-cost',
    defaultOption: 'first-purchase-currency',
    options: ['first-purchase-currency', 'one-row-per-currency'],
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
  // Payouts to creators (step 21)
  { id: 'creator-income-kind', defaultOption: 'chosen-by-user', options: ['chosen-by-user'] },
  { id: 'payout-amount', defaultOption: 'payer-amount', options: ['payer-amount', 'amount-received'] },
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
