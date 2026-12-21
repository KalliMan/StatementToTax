import { Dec } from '../../core/decimal';
import type { EventType, Instrument } from '../../core/events';
import type { LotDetail } from './results';

/** A purchase of the current holding, with the event type kept for open-question bookkeeping. */
export interface LotRecord extends LotDetail {
  eventType: EventType;
}

/** Weighted-average holding of one instrument across all brokers. Costs are kept in euro and in the original currency. */
export interface HoldingState {
  instrument: Instrument;
  quantity: Dec;
  costEur: Dec;
  costOriginal: Dec;
  currency: string;
  openedOn: string;
  lots: LotRecord[];
}

export function emptyHolding(instrument: Instrument): HoldingState {
  return {
    instrument,
    quantity: new Dec(0),
    costEur: new Dec(0),
    costOriginal: new Dec(0),
    currency: '',
    openedOn: '',
    lots: [],
  };
}

/** Adds a purchase. A purchase into an empty holding starts a new holding with a new acquisition date. */
export function addPurchase(
  h: HoldingState,
  lot: LotRecord,
  quantity: Dec,
  costEur: Dec,
  costOriginal: Dec,
  currency: string,
): void {
  if (h.quantity.isZero()) {
    h.costEur = new Dec(0);
    h.costOriginal = new Dec(0);
    h.lots = [];
    h.currency = currency;
    h.openedOn = lot.date;
  }
  h.quantity = h.quantity.plus(quantity);
  h.costEur = h.costEur.plus(costEur);
  h.costOriginal = h.costOriginal.plus(costOriginal);
  h.lots.push(lot);
}

export interface RemovedShares {
  quantityBefore: Dec;
  averageEurPerShare: Dec;
  costEur: Dec;
}

/** Removes shares at the weighted-average cost. The caller has checked that quantity <= h.quantity. */
export function removeShares(h: HoldingState, quantity: Dec): RemovedShares {
  const quantityBefore = h.quantity;
  const averageEurPerShare = h.costEur.div(quantityBefore);
  if (quantity.equals(quantityBefore)) {
    const costEur = h.costEur;
    h.quantity = new Dec(0);
    h.costEur = new Dec(0);
    h.costOriginal = new Dec(0);
    h.lots = [];
    h.currency = '';
    h.openedOn = '';
    return { quantityBefore, averageEurPerShare, costEur };
  }
  const costEur = quantity.times(averageEurPerShare);
  const costOriginal = quantity.times(h.costOriginal.div(quantityBefore));
  h.quantity = quantityBefore.minus(quantity);
  h.costEur = h.costEur.minus(costEur);
  h.costOriginal = h.costOriginal.minus(costOriginal);
  return { quantityBefore, averageEurPerShare, costEur };
}

/** Multiplies the quantity by after / before; costs are unchanged. */
export function applySplit(h: HoldingState, before: Dec, after: Dec): void {
  h.quantity = h.quantity.times(after).div(before);
}

/**
 * Removes coins spent on a network fee: the quantity goes down and the cost stays with the coins that remain
 * (OPEN QUESTION: crypto-network-fee). The caller has checked that quantity <= h.quantity. When the fee takes every
 * coin, nothing remains to carry the cost and the holding is emptied.
 */
export function removeQuantityKeepCost(h: HoldingState, quantity: Dec): void {
  if (quantity.equals(h.quantity)) {
    removeShares(h, quantity);
    return;
  }
  h.quantity = h.quantity.minus(quantity);
}
