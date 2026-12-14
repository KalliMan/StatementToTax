export { calculate, requiredRates } from './calculate';
export type { CalcInput } from './calculate';
export { toEur } from './conversion';
export type { Conversion } from './conversion';
export { openQuestions } from './openQuestions';
export type { LevaCostRounding, OpenQuestion, OpenQuestionId } from './openQuestions';
export { defaultCalcOptions } from './results';
export type {
  Appendix5Table2,
  CalcOptions,
  CalcResult,
  DividendItem,
  DividendRow,
  FieldValue,
  HoldingRow,
  LevaRoundingImpact,
  LotDetail,
  OpenQuestionUse,
  SaleDetail,
} from './results';
export { EURO_START, EUR_BGN, supportedTaxYears } from './rules';
export type { TaxYearRules } from './rules';
