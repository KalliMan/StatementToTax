import type { PayoutTool } from '../../core/events';

export type ManualKind = 'lot' | 'sale' | 'dividend' | 'split' | 'payout';
/** 'crypto': a coin held before the files start (an opening balance) or bought outside them; no country or ISIN. */
export type ManualInstrumentKind = 'share' | 'etf' | 'fund' | 'crypto';

export interface ManualEntryBase {
  id: string; // crypto.randomUUID()
  kind: ManualKind;
  label: string; // trimmed, upper-cased when used as symbol
  name?: string;
  isin?: string;
  country: string; // ISO alpha-2; '' for crypto
  instrumentKind: ManualInstrumentKind;
  date: string; // YYYY-MM-DD
  currency: string;
}

export interface ManualLot extends ManualEntryBase {
  kind: 'lot';
  quantity: string;
  totalCost: string;
}

export interface ManualSale extends ManualEntryBase {
  kind: 'sale';
  quantity: string;
  proceeds: string;
}

export interface ManualDividend extends ManualEntryBase {
  kind: 'dividend';
  gross: string;
  taxWithheld: string;
}

/** A share split: `from` old shares become `to` new ones. It applies to the holding of the same ticker, without ISIN. */
export interface ManualSplit {
  id: string;
  kind: 'split';
  label: string; // trimmed, upper-cased when used as symbol
  date: string; // YYYY-MM-DD
  from: string; // positive decimal
  to: string; // positive decimal
}

/** Money a platform (Meta) paid a creator. No security, so none of the common fields. */
export interface ManualPayout {
  id: string;
  kind: 'payout';
  tool: PayoutTool;
  date: string; // YYYY-MM-DD: the day the money reached the bank or PayPal account
  currency: string;
  amount: string; // what Meta paid, before any fee or currency exchange
  taxWithheld: '0'; // any tax withheld is refused: it cannot be credited yet
}

/** Code that reads the fields of ManualEntryBase (country, currency, ...) must narrow on `kind` first. */
export type ManualEntry = ManualLot | ManualSale | ManualDividend | ManualSplit | ManualPayout;
