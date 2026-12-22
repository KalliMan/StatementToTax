import { Dec, dec } from '../../../core/decimal';
import { instrumentKey } from '../../../core/events';
import type { BrokerEvent, Instrument, Money } from '../../../core/events';
import { yearOf } from '../../../core/dates';
import { toCurrency } from '../conversion';
import type { Conversion } from '../conversion';
import { addPurchase, emptyHolding } from '../holdings';
import type { LotRecord } from '../holdings';
import { grossOf, instrumentLabel, isCrypto, isNonZero, issue } from './common';
import type { Walk } from './context';
import { takeFeeCoin } from './feeCoin';

/** BUY, VEST and ESPP_PURCHASE. */
export function purchase(walk: Walk, e: BrokerEvent, date: string): void {
  const key = instrumentKey(e.instrument as Instrument);
  const h = walk.holdings.get(key) ?? emptyHolding(walk.instruments.get(key) as Instrument);
  walk.holdings.set(key, h);
  const quantity = dec(e.quantity as string);
  const gross = grossOf(e);
  const parts: Money[] = [gross];
  if (e.type === 'BUY' && isNonZero(e.fees)) parts.push(e.fees);
  const label = instrumentLabel(e.instrument as Instrument);
  const lot: LotRecord = {
    eventId: e.id,
    source: e.source,
    date,
    quantity: quantity.toFixed(),
    costOriginal: { amount: '0', currency: gross.currency },
    conversions: [],
    eventType: e.type,
  };
  let mixed = false;
  const crypto = isCrypto(walk.instruments.get(key));
  // A coin is held in euro whatever the statement's currency was (leva before 2026): its cost is not shown in a
  // foreign currency anywhere, so mixed currencies are harmless.
  if (!crypto && !h.quantity.isZero() && h.currency !== gross.currency) {
    mixed = true;
    walk.issues.push(
      issue(
        'blocking',
        'mixed-currency-holding',
        { instrument: label, currencies: `${h.currency},${gross.currency}` },
        e.source,
      ),
    );
  }
  const conversions = parts.map((m) => walk.convert(m, date, e));
  const feeCoin = e.feeCoin !== undefined ? takeFeeCoin(walk, e, date) : undefined;
  if (mixed || conversions.some((c) => c === undefined) || (e.feeCoin !== undefined && !feeCoin)) {
    // The run is blocked; keep the quantity so that later events do not cascade into false issues.
    addPurchase(h, lot, quantity, new Dec(0), new Dec(0), crypto ? 'EUR' : gross.currency);
    return;
  }
  const done = conversions as Conversion[];
  lot.conversions = done;
  let costEur = done.reduce((sum, c) => sum.plus(dec(c.eur)), new Dec(0));
  if (feeCoin) {
    costEur = costEur.plus(dec(feeCoin.costEur));
    lot.feeCoin = feeCoin;
  }
  if (crypto) {
    lot.costOriginal = { amount: costEur.toFixed(), currency: 'EUR' };
    addPurchase(h, lot, quantity, costEur, costEur, 'EUR');
    return;
  }
  // OPEN QUESTION: fee-other-currency (a fee in another currency is shown in the currency of the price)
  let costOriginal = dec(gross.amount);
  const fee = parts[1];
  if (fee) {
    let amount = fee.amount;
    if (fee.currency !== gross.currency) {
      // Both rates exist: the conversions to euro above needed them.
      amount = toCurrency(fee, gross.currency, date, walk.rates) as string;
      lot.convertedFee = { fee, amount };
    }
    costOriginal = costOriginal.plus(dec(amount));
  }
  lot.costOriginal = { amount: costOriginal.toFixed(), currency: gross.currency };
  addPurchase(h, lot, quantity, costEur, costOriginal, gross.currency);
}

export function reward(walk: Walk, e: BrokerEvent, date: string): void {
  // OPEN QUESTION: crypto-rewards (default: the coins enter at cost 0 and are taxed in full when sold)
  const key = instrumentKey(e.instrument as Instrument);
  const h = walk.holdings.get(key) ?? emptyHolding(walk.instruments.get(key) as Instrument);
  walk.holdings.set(key, h);
  const quantity = dec(e.quantity as string);
  const lot: LotRecord = {
    eventId: e.id,
    source: e.source,
    date,
    quantity: quantity.toFixed(),
    costOriginal: { amount: '0', currency: 'EUR' },
    conversions: [],
    eventType: e.type,
  };
  addPurchase(h, lot, quantity, new Dec(0), new Dec(0), 'EUR');
  if (yearOf(date) === walk.taxYear) {
    walk.cryptoRewards.push({
      eventId: e.id,
      source: e.source,
      date,
      coin: instrumentLabel(e.instrument as Instrument),
      quantity: quantity.toFixed(),
    });
    walk.markUse('crypto-rewards', e.id);
  }
}
