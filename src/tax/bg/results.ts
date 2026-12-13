import type { Instrument, Money, SourceRef } from '../../core/events';
import type { Issue } from '../../core/issues';
import type { Conversion } from './conversion';
import type { LevaCostRounding, OpenQuestionId } from './openQuestions';

export interface SaleDetail {
  eventId: string;
  source: SourceRef;
  date: string;
  instrumentKey: string;
  instrument: Instrument;
  quantity: string;
  salePrice: { conversions: Conversion[]; eur: string }; // eur rounded to 2 decimals; conversions: gross, and fees (negative)
  cost: { averageEurPerShareBefore: string; holdingQuantityBefore: string; eur: string }; // eur rounded to 2 decimals
  gain: string; // salePrice.eur − cost.eur, 2 decimals, may be negative
}

export interface FieldValue {
  value: string; // 2 decimals
  contributors: string[]; // event ids
}

export interface Appendix5Table2 {
  code: '508';
  salePrice: FieldValue; // column 3
  acquisitionCost: FieldValue; // column 4
  profit: FieldValue; // column 5: sum of positive gains
  loss: FieldValue; // column 6: sum of |negative gains|
}

export interface LotDetail {
  eventId: string;
  source: SourceRef;
  date: string;
  quantity: string;
  costOriginal: Money;
  conversions: Conversion[];
}

/** Appendix 8 Part I */
export interface HoldingRow {
  instrumentKey: string;
  instrument: Instrument;
  country: string;
  quantity: string;
  acquisitionDate: string;
  costOriginal: Money; // 2 decimals
  costEur: string; // 2 decimals
  lots: LotDetail[]; // purchases of the current holding, for the explanation panel
}

export interface DividendItem {
  eventId: string;
  source: SourceRef;
  date: string;
  gross: Conversion;
  tax: Conversion;
}

/** Appendix 8 Part III */
export interface DividendRow {
  instrumentKey: string;
  instrument: Instrument;
  country: string;
  incomeCode: '8141';
  methodCode: '1';
  gross: string;
  foreignTax: string;
  bgTax: string;
  allowedCredit: string;
  taxDue: string; // all 2 decimals
  items: DividendItem[];
}

export interface OpenQuestionUse {
  id: OpenQuestionId;
  option: string;
  eventIds: string[];
}

/** Difference vs the chosen policy, signed, 2 decimals. */
export interface LevaRoundingImpact {
  policy: LevaCostRounding;
  salePrice: string;
  acquisitionCost: string;
  profit: string;
  loss: string;
}

export interface CalcOptions {
  levaCostRounding: LevaCostRounding;
}

export const defaultCalcOptions: CalcOptions = { levaCostRounding: 'bgn-per-lot' };

export type CalcResult =
  | { status: 'blocked'; issues: Issue[] }
  | {
      status: 'ok';
      taxYear: number;
      options: CalcOptions;
      issues: Issue[]; // warnings only
      appendix5: Appendix5Table2;
      sales: SaleDetail[];
      appendix8Part1: HoldingRow[];
      appendix8Part3: DividendRow[];
      openQuestionsUsed: OpenQuestionUse[];
      levaRoundingImpact: LevaRoundingImpact[]; // the two other policies
    };
