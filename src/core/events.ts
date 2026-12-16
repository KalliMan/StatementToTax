export interface Money {
  amount: string; // decimal string
  currency: string; // ISO 4217
}

export type InstrumentKind = 'share' | 'etf' | 'fund' | 'bond' | 'crypto' | 'other';

export interface Instrument {
  symbol: string;
  isin?: string;
  name?: string;
  country?: string; // ISO 3166-1 alpha-2 of the issuer
  kind?: InstrumentKind; // undefined is treated as 'share'
}

/** INTEREST: interest on broker cash, or income from lending shares (declared as interest). */
export type InterestKind = 'broker-cash' | 'securities-lending';

export type EventType =
  | 'BUY'
  | 'SELL'
  | 'DIVIDEND'
  | 'TAX_ADJUSTMENT'
  | 'INTEREST'
  | 'FEE'
  | 'SPLIT'
  | 'VEST'
  | 'ESPP_PURCHASE'
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'INTERNAL_TRANSFER'
  | 'CASH'
  | 'CORPORATE_ACTION'
  | 'REWARD' // crypto received for nothing (staking, learn): quantity only, enters the holding at cost 0
  | 'TOKEN_MIGRATION'; // crypto: the holding of `instrument` moves to `migrateTo` with its cost, no sale

export interface SourceRef {
  broker: string;
  file: string;
  row: number; // 1-based line/row in the user's file
}

export interface BrokerEvent {
  id: string;
  source: SourceRef;
  type: EventType;
  time: string; // ISO 8601 with offset/Z, or 'YYYY-MM-DD'
  instrument?: Instrument;
  quantity?: string; // positive
  price?: Money; // per share
  gross?: Money; // BUY/SELL: quantity × price before fees; DIVIDEND and INTEREST: before tax
  net?: Money;
  taxWithheld?: Money; // positive; required ('0' allowed) on DIVIDEND; optional on INTEREST (same currency as gross)
  fees?: Money;
  fmv?: Money; // VEST, ESPP_PURCHASE: market value per share that day
  acquiredOn?: string;
  venue?: string;
  quantityBefore?: string; // SPLIT
  quantityAfter?: string; // SPLIT
  splitRatio?: { from: string; to: string }; // SPLIT: `from` old shares become `to` new shares
  interestKind?: InterestKind; // INTEREST: required in the tax year; `instrument` names the payer, not a security
  migrateTo?: { instrument: Instrument; quantity: string }; // TOKEN_MIGRATION: the new coin and how much of it
  needsReview?: string; // reason code; any value blocks the calculation
}

/** isin ?? 'SYMBOL:' + symbol.toUpperCase() */
export function instrumentKey(i: Instrument): string {
  return i.isin ?? 'SYMBOL:' + i.symbol.toUpperCase();
}
