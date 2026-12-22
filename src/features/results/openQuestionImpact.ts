import { dec } from '../../core/decimal';
import type { Messages } from '../../i18n/bg';
import type { LevaCostRounding } from '../../tax/bg/openQuestions';
import type { FieldLabelKey, OkCalcResult } from '../../lib/resultSections';

export interface ImpactLine {
  policy: LevaCostRounding;
  fieldKey: FieldLabelKey;
  amount: string; // signed, 2 decimals
}

const impactFields = ['salePrice', 'acquisitionCost', 'profit', 'loss'] as const;

/** What the other leva rounding choices would change in the Appendix 5 fields (only the fields that would change). */
// OPEN QUESTION: leva-cost-rounding
export function impactLines(result: OkCalcResult): ImpactLine[] {
  return result.levaRoundingImpact.flatMap((impact) =>
    impactFields
      .filter((field) => !dec(impact[field]).isZero())
      .map((field) => ({ policy: impact.policy, fieldKey: field, amount: impact[field] })),
  );
}

/** The short name of an option of an open question; the id itself if the dictionary has no name for it. */
export function optionLabel(option: string, m: Messages): string {
  return option in m.openQuestionOptions
    ? m.openQuestionOptions[option as keyof Messages['openQuestionOptions']]
    : option;
}
