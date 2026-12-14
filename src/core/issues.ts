import type { SourceRef } from './events';

export type IssueSeverity = 'blocking' | 'warning';

export type IssueCode =
  | 'unsupported-tax-year'
  | 'unsupported-event-type'
  | 'event-needs-review'
  | 'interest-not-supported'
  | 'holding-negative'
  | 'split-mismatch'
  | 'missing-rate'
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
