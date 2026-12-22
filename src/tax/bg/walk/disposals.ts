import { Dec, dec, fmt2, round2 } from '../../../core/decimal';
import { instrumentKey } from '../../../core/events';
import type { BrokerEvent, Instrument, Money } from '../../../core/events';
import type { Conversion } from '../conversion';
import { addPurchase, emptyHolding, removeQuantityKeepCost, removeShares } from '../holdings';
import { grossOf, instrumentLabel, isCrypto, isNonZero } from './common';
import type { Walk } from './context';
import { takeFeeCoin } from './feeCoin';

export function sale(walk: Walk, e: BrokerEvent, date: string): void {
  const key = instrumentKey(e.instrument as Instrument);
  const quantity = dec(e.quantity as string);
  const h = walk.holdingCovering(e, date, e.instrument as Instrument, quantity);
  if (!h) return;
  const lotsBefore = [...h.lots];
  const removed = removeShares(h, quantity, e.source.broker);
  const feeCoin = e.feeCoin !== undefined ? takeFeeCoin(walk, e, date) : undefined;
  if (date < walk.firstDay) return;
  if (e.feeCoin !== undefined && !feeCoin) return;
  // OPEN QUESTION: sale-fees
  const parts: Money[] = [grossOf(e)];
  if (isNonZero(e.fees)) {
    parts.push({ amount: dec(e.fees.amount).negated().toFixed(), currency: e.fees.currency });
  }
  const conversions = parts.map((m) => walk.convert(m, date, e));
  if (conversions.some((c) => c === undefined)) return;
  const done = conversions as Conversion[];
  const salePriceEur = round2(
    done.reduce((sum, c) => sum.plus(dec(c.eur)), new Dec(0)).minus(dec(feeCoin?.costEur ?? '0')),
  );
  const costEur = round2(removed.costEur);
  walk.sales.push({
    ...(feeCoin ? { feeCoin } : {}),
    eventId: e.id,
    source: e.source,
    date,
    instrumentKey: key,
    instrument: walk.instruments.get(key) as Instrument,
    quantity: quantity.toFixed(),
    salePrice: { conversions: done, eur: fmt2(salePriceEur) },
    cost: {
      averageEurPerShareBefore: removed.averageEurPerShare.toFixed(),
      holdingQuantityBefore: removed.quantityBefore.toFixed(),
      eur: fmt2(costEur),
    },
    gain: fmt2(salePriceEur.minus(costEur)),
  });
  walk.markLots(lotsBefore);
  if (done.some((c) => c.quote?.noRateDay)) walk.markUse('no-rate-day', e.id);
  if (isNonZero(e.fees)) walk.markUse('sale-fees', e.id);
  if (isCrypto(walk.instruments.get(key))) walk.markUse('crypto-cost-method', e.id); // OPEN QUESTION: crypto-cost-method
}

export function transferOut(walk: Walk, e: BrokerEvent, date: string): void {
  // OPEN QUESTION: crypto-transfer-out (default: a move to the user's own wallet, not a sale)
  const quantity = dec(e.quantity as string);
  const h = walk.holdingCovering(e, date, e.instrument as Instrument, quantity);
  if (!h) return;
  const lotsBefore = [...h.lots];
  const removed = removeShares(h, quantity, e.source.broker);
  if (date < walk.firstDay) return;
  walk.markLots(lotsBefore);
  walk.markUse('crypto-transfer-out', e.id);
  walk.cryptoTransfersOut.push({
    eventId: e.id,
    source: e.source,
    date,
    coin: instrumentLabel(e.instrument as Instrument),
    quantity: quantity.toFixed(),
    costEur: fmt2(removed.costEur),
  });
}

export function networkFee(walk: Walk, e: BrokerEvent, date: string): void {
  // OPEN QUESTION: crypto-network-fee (default: the cost stays with the coins that remain)
  const quantity = dec(e.quantity as string);
  const h = walk.holdingCovering(e, date, e.instrument as Instrument, quantity);
  if (!h) return;
  removeQuantityKeepCost(h, quantity, e.source.broker);
  if (date >= walk.firstDay) walk.markUse('crypto-network-fee', e.id);
}

export function tokenMigration(walk: Walk, e: BrokerEvent, date: string): void {
  // OPEN QUESTION: crypto-token-migration (answer "rename": the holding and its cost move to the new ticker)
  const migrateTo = e.migrateTo as NonNullable<BrokerEvent['migrateTo']>;
  const toKey = instrumentKey(migrateTo.instrument);
  walk.learn(migrateTo.instrument);
  const quantity = dec(e.quantity as string);
  const h = walk.holdingCovering(e, date, e.instrument as Instrument, quantity);
  if (!h) return;
  const lotsBefore = [...h.lots];
  const removed = removeShares(h, quantity, e.source.broker);
  const target = walk.holdings.get(toKey) ?? emptyHolding(walk.instruments.get(toKey) as Instrument);
  walk.holdings.set(toKey, target);
  const newQuantity = dec(migrateTo.quantity);
  addPurchase(
    target,
    {
      eventId: e.id,
      source: e.source,
      date,
      quantity: newQuantity.toFixed(),
      costOriginal: { amount: removed.costEur.toFixed(), currency: 'EUR' },
      conversions: [],
      eventType: e.type,
    },
    newQuantity,
    removed.costEur,
    removed.costEur,
    'EUR',
  );
  walk.markLots(lotsBefore);
  walk.markUse('crypto-token-migration', e.id);
}
