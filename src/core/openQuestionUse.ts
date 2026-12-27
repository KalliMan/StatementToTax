/**
 * The ids of the unsettled legal points (their registry is in src/tax/bg/openQuestions.ts) and the record of one
 * being applied. They live here because a reader can apply one too, and readers do not import the tax module.
 */
export type OpenQuestionId =
  | 'leva-cost-rounding'
  | 'no-rate-day'
  | 'vmware-broadcom-exchange'
  | 'app8-part1-grouping'
  | 'etf-in-appendix8'
  | 'sale-fees'
  | 'fee-other-currency'
  | 'mixed-currency-cost'
  | 'employee-share-cost'
  | 'revolut-dividend-gross'
  | 'broker-interest-taxable'
  | 'lending-interest-code'
  | 'interest-credit-cap'
  | 'creator-income-kind'
  | 'payout-amount'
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

export interface OpenQuestionUse {
  id: OpenQuestionId;
  option: string;
  eventIds: string[];
}
