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
  | 'event-after-tax-year';

export interface Issue {
  severity: IssueSeverity;
  code: IssueCode;
  source?: SourceRef;
  params: Record<string, string>; // values inserted into the i18n text, e.g. { field: 'quantity' }
}
