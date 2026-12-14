import type { SourceRef } from './events';

export type IssueSeverity = 'blocking' | 'warning';

export type IssueCode =
  | 'unsupported-tax-year'
  | 'unsupported-event-type'
  | 'event-needs-review'
  | 'holding-negative'
  | 'split-mismatch'
  | 'missing-rate'
  | 'rates-not-yet-loaded'
  | 'missing-field'
  | 'missing-country'
  | 'mixed-currency-holding'
  | 'event-after-tax-year'
  | 'file-is-pdf'
  | 'file-not-recognized'
  | 'file-duplicate'
  | 'header-mismatch'
  | 'unknown-row-type'
  | 'invalid-value'
  | 'revolut-multiple-statements'
  | 'revolut-pnl-missing'
  | 'revolut-statement-missing'
  | 'revolut-dividend-unmatched'
  | 'revolut-dividend-mismatch'
  | 'revolut-tax-correction'
  | 'revolut-statement-may-be-partial'
  | 'etrade-gl-collapsed'
  | 'etrade-gl-missing'
  | 'etrade-benefit-history-missing'
  | 'etrade-multiple-benefit-histories'
  | 'etrade-sales-mismatch'
  | 'etrade-vest-price-missing'
  | 'etrade-other-shares'
  | 'etrade-sheet-ignored'
  | 'etrade-history-may-be-partial'
  | 't212-unknown-column'
  | 't212-dividend-not-supported'
  | 't212-mixed-fee-currencies'
  | 't212-dividend-tax-currency'
  | 't212-dividend-mismatch'
  | 't212-split-unpaired'
  | 't212-history-may-be-partial'
  | 'ibkr-section-not-supported'
  | 'ibkr-asset-not-supported'
  | 'ibkr-trade-code'
  | 'ibkr-dividend-not-supported'
  | 'ibkr-dividend-negative'
  | 'ibkr-tax-unmatched'
  | 'ibkr-interest-tax-unmatched'
  | 'ibkr-corporate-action'
  | 'ibkr-positions-mismatch'
  | 'ibkr-overlapping-statements'
  | 'ibkr-statement-gap'
  | 'ibkr-statement-ends-early'
  | 'history-start-applied'
  | 'instrument-conflict'
  | 'country-conflict'
  | 'broker-limit';

export interface Issue {
  severity: IssueSeverity;
  code: IssueCode;
  source?: SourceRef;
  params: Record<string, string>; // values inserted into the i18n text, e.g. { field: 'quantity' }
}
