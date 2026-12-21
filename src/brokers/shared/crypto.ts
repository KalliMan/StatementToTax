import { dec } from '../../core/decimal';
import type { BrokerEvent, Instrument, Money } from '../../core/events';
import { stablecoinPeg } from '../../core/stablecoins';

/**
 * Coins an exchange spells differently from the others, mapped to one spelling, so that the weighted average spans
 * every file. Empty until a real file needs an entry.
 */
const COIN_ALIASES: Record<string, string> = {};

/** The coin symbol as every reader uses it: upper case, aliases applied. */
export function normalizeCoin(symbol: string): string {
  const upper = symbol.trim().toUpperCase();
  return COIN_ALIASES[upper] ?? upper;
}

/** The instrument of a coin, shared by every crypto reader: `{ symbol: 'CRYPTO:<coin>', kind: 'crypto' }`. */
export function cryptoInstrument(symbol: string): Instrument {
  const coin = normalizeCoin(symbol);
  return { symbol: `CRYPTO:${coin}`, name: coin, kind: 'crypto' };
}

/** The coin of a crypto instrument ('CRYPTO:BTC' → 'BTC'). */
export function coinOf(instrument: Instrument): string {
  return instrument.symbol.replace(/^CRYPTO:/, '');
}

/**
 * Fiat currencies an exchange may show next to coins (ISO 4217). Anything not listed is a coin. Whether the BNB
 * publishes a rate for it is the engine's business: a fiat currency without a shipped series stops the run there.
 */
const FIAT = new Set([
  'EUR',
  'BGN',
  'USD',
  'GBP',
  'CHF',
  'JPY',
  'AUD',
  'CAD',
  'NZD',
  'SEK',
  'NOK',
  'DKK',
  'PLN',
  'CZK',
  'HUF',
  'RON',
  'TRY',
  'HKD',
  'SGD',
  'BRL',
  'MXN',
  'ZAR',
  'INR',
  'KRW',
  'CNY',
  'ILS',
  'IDR',
  'MYR',
  'PHP',
  'THB',
  'ISK',
  'UAH',
  'RUB',
  'ARS',
  'NGN',
  'KZT',
  'AED',
  'SAR',
  'VND',
  'COP',
  'CLP',
  'PEN',
]);

export function isFiat(symbol: string): boolean {
  return FIAT.has(symbol.trim().toUpperCase());
}

/**
 * An amount on the counter side of a trade: plain money for a fiat currency, else a number of coins marked
 * `asset: 'crypto'` (valued later by the engine, never by a reader).
 */
export function counterAmount(amount: string, symbol: string): Money {
  return isFiat(symbol)
    ? { amount, currency: symbol.trim().toUpperCase() }
    : { amount, currency: normalizeCoin(symbol), asset: 'crypto' };
}

/** A number of units of a coin or a fiat currency. */
export interface Leg {
  coin: string; // coin symbol or ISO fiat code, as written (normalised here)
  amount: string; // positive decimal string
}

export interface CryptoTrade {
  given: Leg; // what left the account for the trade, fees excluded
  received: Leg; // what arrived, fees not yet taken off
  fees: Leg[]; // every fee of the trade, in any coin or currency
}

export type TradeBuildResult =
  | { ok: true; events: Omit<BrokerEvent, 'id' | 'source' | 'time'>[] }
  | {
      ok: false;
      reason: 'same-coin' | 'fiat-only' | 'mixed-fiat-fees' | 'mixed-fee-coins' | 'fee-too-large';
    };

/**
 * The counter side of a trade, the one its value is expressed in: a fiat side first, then a stablecoin side, then
 * the coin received. The choice only says in which unit the value is written; the engine decides what it is worth.
 */
export function counterSide(trade: Pick<CryptoTrade, 'given' | 'received'>): 'given' | 'received' {
  const g = trade.given.coin;
  const r = trade.received.coin;
  if (isFiat(g)) return 'given';
  if (isFiat(r)) return 'received';
  if (stablecoinPeg(normalizeCoin(g)) !== undefined) return 'given';
  if (stablecoinPeg(normalizeCoin(r)) !== undefined) return 'received';
  return 'received';
}

/**
 * The broker-neutral events of one trade (step 14, decisions 3 and 5), without id, source and time:
 * - a SELL of the coin given (unless it is fiat): quantity = every coin of it that left, fees in it included;
 * - a BUY of the coin received (unless it is fiat): quantity = what arrived after fees in that coin;
 * - both with `gross` = the counter side's amount before fees (fiat money, or coins marked `asset: 'crypto'`);
 * - a fee in fiat is `fees` on the crypto leg (sale-fees); a fee in a third coin is `feeCoin` on the SELL, or on the
 *   BUY when only a BUY exists (crypto-fee-coin).
 * The caller adds id, source, time and `tradeId` (set when there are two legs).
 */
export function buildTradeEvents(trade: CryptoTrade): TradeBuildResult {
  const given = { coin: normalizeCoin(trade.given.coin), amount: dec(trade.given.amount) };
  const received = { coin: normalizeCoin(trade.received.coin), amount: dec(trade.received.amount) };
  if (given.coin === received.coin) return { ok: false, reason: 'same-coin' };
  const givenFiat = isFiat(given.coin);
  const receivedFiat = isFiat(received.coin);
  if (givenFiat && receivedFiat) return { ok: false, reason: 'fiat-only' };

  let givenTotal = given.amount;
  let receivedNet = received.amount;
  let fiatFee: Money | undefined;
  let feeCoin: { instrument: Instrument; quantity: string } | undefined;
  for (const fee of trade.fees) {
    const coin = normalizeCoin(fee.coin);
    const amount = dec(fee.amount);
    if (amount.isZero()) continue;
    if (coin === received.coin && !receivedFiat) receivedNet = receivedNet.minus(amount);
    else if (coin === given.coin && !givenFiat) givenTotal = givenTotal.plus(amount);
    else if (isFiat(coin)) {
      if (fiatFee && fiatFee.currency !== coin) return { ok: false, reason: 'mixed-fiat-fees' };
      fiatFee = {
        amount: dec(fiatFee?.amount ?? '0')
          .plus(amount)
          .toFixed(),
        currency: coin,
      };
    } else {
      if (feeCoin && feeCoin.instrument.symbol !== cryptoInstrument(coin).symbol)
        return { ok: false, reason: 'mixed-fee-coins' };
      feeCoin = {
        instrument: cryptoInstrument(coin),
        quantity: dec(feeCoin?.quantity ?? '0')
          .plus(amount)
          .toFixed(),
      };
    }
  }
  if (!receivedNet.greaterThan(0)) return { ok: false, reason: 'fee-too-large' };
  const side = counterSide({ given: trade.given, received: trade.received });
  const counter = side === 'given' ? given : received;
  const gross = counterAmount(counter.amount.toFixed(), counter.coin);
  const events: Omit<BrokerEvent, 'id' | 'source' | 'time'>[] = [];
  if (!givenFiat) {
    events.push({
      type: 'SELL',
      instrument: cryptoInstrument(given.coin),
      quantity: givenTotal.toFixed(),
      gross,
      ...(fiatFee ? { fees: fiatFee } : {}),
      ...(feeCoin ? { feeCoin } : {}),
    });
  }
  if (!receivedFiat) {
    events.push({
      type: 'BUY',
      instrument: cryptoInstrument(received.coin),
      quantity: receivedNet.toFixed(),
      gross,
      ...(fiatFee && givenFiat ? { fees: fiatFee } : {}),
      ...(feeCoin && givenFiat ? { feeCoin } : {}),
    });
  }
  return { ok: true, events };
}
