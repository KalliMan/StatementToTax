import type { Instrument, InterestKind, Money, SourceRef } from '../../core/events';
import type { Issue } from '../../core/issues';
import type { Conversion } from './conversion';
import type { OpenQuestionUse } from '../../core/openQuestionUse';
import type { LevaCostRounding } from './openQuestions';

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
  /** Crypto: a fee paid in a third coin; its cost (full precision) is taken off the sale price (`crypto-fee-coin`). */
  feeCoin?: FeeCoinDetail;
}

/** Coins of a third coin spent on a trade's fee, at their average cost. */
export interface FeeCoinDetail {
  coin: string;
  quantity: string;
  costEur: string; // full precision
}

export interface FieldValue {
  value: string; // 2 decimals
  contributors: string[]; // event ids
}

export interface Appendix5Table2 {
  code: '508' | '5082'; // 508: shares and ETFs; 5082: crypto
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
  /** A fee in another currency than the price, and what it adds to `costOriginal` (`fee-other-currency`). */
  convertedFee?: { fee: Money; amount: string };
  /** The whole purchase in the holding's currency, when it was paid in another one (`mixed-currency-cost`). */
  convertedCost?: Money;
  feeCoin?: FeeCoinDetail; // crypto: a fee in a third coin, its cost added to this purchase (`crypto-fee-coin`)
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

/** A crypto coin held on 31 December. Information only: the return has no place for it (`crypto-holdings-declaration`). */
export interface CryptoHoldingRow {
  instrumentKey: string;
  coin: string; // e.g. 'BTC'
  quantity: string; // exact, never rounded
  costEur: string; // 2 decimals
  averageEur: string; // cost per coin, up to 8 decimals
  lots: LotDetail[];
}

/** Crypto that left the holding for a wallet outside the statement. Not a sale (`crypto-transfer-out`). */
export interface CryptoTransferOut {
  eventId: string;
  source: SourceRef;
  date: string;
  coin: string;
  quantity: string;
  costEur: string; // the cost that left with the coins, 2 decimals
}

/** Crypto received for nothing (staking, learn rewards): enters the holding at cost 0 (`crypto-rewards`). */
export interface CryptoReward {
  eventId: string;
  source: SourceRef;
  date: string;
  coin: string;
  quantity: string;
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

export interface InterestItem {
  eventId: string;
  source: SourceRef;
  date: string;
  payer: Instrument;
  kind: InterestKind;
  gross: Conversion;
  tax?: Conversion; // only when taxWithheld > 0
}

/** Appendix 6, Part I, code 603. */
export interface Appendix6Interest {
  code: '603';
  gross: FieldValue; // sum of taxable items' euro, 2 dp; contributors = event ids
  items: InterestItem[];
}

/** Appendix 9, Part II: one row per payer country, interest with foreign tax only. */
export interface InterestCreditRow {
  country: string;
  incomeCode: '603';
  methodCode: '1';
  gross: string;
  foreignTax: string;
  bgTax: string;
  allowedCredit: string; // all 2 dp
  items: InterestItem[];
}

export type { OpenQuestionUse };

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
      appendix5: Appendix5Table2; // code 508: sales of shares and ETFs
      appendix5Crypto: Appendix5Table2; // code 5082: sales of crypto
      sales: SaleDetail[];
      appendix8Part1: HoldingRow[];
      cryptoHoldings: CryptoHoldingRow[];
      cryptoTransfersOut: CryptoTransferOut[]; // in the tax year
      cryptoRewards: CryptoReward[]; // in the tax year
      appendix8Part3: DividendRow[];
      appendix6: Appendix6Interest;
      appendix9Part2: InterestCreditRow[];
      openQuestionsUsed: OpenQuestionUse[];
      levaRoundingImpact: LevaRoundingImpact[]; // the two other policies
    };
