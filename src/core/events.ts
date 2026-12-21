export interface Money {
  amount: string; // decimal string
  currency: string; // ISO 4217, or a coin symbol ('USDT') when `asset` is 'crypto'
  /**
   * 'crypto': the amount is a number of coins of `currency` (the counter coin of a coin-to-coin trade). The engine
   * never converts it: `valueCryptoAmounts` (src/tax/bg/valueCrypto.ts) turns it into a fiat amount first.
   */
  asset?: 'crypto';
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
  | 'TOKEN_MIGRATION' // crypto: the holding of `instrument` moves to `migrateTo` with its cost, no sale
  | 'NETWORK_FEE'; // crypto: coins spent on a network fee leave the holding, their cost stays (`crypto-network-fee`)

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
  /** Crypto: the SELL of the coin given and the BUY of the coin received in one trade share this id. */
  tradeId?: string;
  /**
   * Crypto BUY or SELL: a fee paid in a third coin (BNB on Binance, KCS on KuCoin). Those coins leave their holding
   * at its average cost and that cost is added to the trade's fee (`crypto-fee-coin`).
   */
  feeCoin?: { instrument: Instrument; quantity: string };
  /** Crypto TRANSFER_OUT: the part of `quantity` the file says was a network fee, used to pair transfers. */
  networkFee?: string;
  needsReview?: string; // reason code; any value blocks the calculation
}

/** isin ?? 'SYMBOL:' + symbol.toUpperCase() */
export function instrumentKey(i: Instrument): string {
  return i.isin ?? 'SYMBOL:' + i.symbol.toUpperCase();
}
