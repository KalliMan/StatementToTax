import { Dec } from '../../core/decimal';
import type { EventType, Instrument } from '../../core/events';
import type { Ratio } from '../../core/splits';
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
  /**
   * The shares each source bought less those it sold, to check a broker's split against its own shares. A source can
   * be negative when it sells shares entered by hand; the sum over sources is `quantity`.
   */
  byBroker: Map<string, Dec>;
}

function adjust(h: HoldingState, broker: string, by: Dec): void {
  h.byBroker.set(broker, (h.byBroker.get(broker) ?? new Dec(0)).plus(by));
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
    byBroker: new Map(),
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
    h.byBroker = new Map();
    h.currency = currency;
    h.openedOn = lot.date;
  }
  h.quantity = h.quantity.plus(quantity);
  h.costEur = h.costEur.plus(costEur);
  h.costOriginal = h.costOriginal.plus(costOriginal);
  h.lots.push(lot);
  adjust(h, lot.source.broker, quantity);
}

export interface RemovedShares {
  quantityBefore: Dec;
  averageEurPerShare: Dec;
  costEur: Dec;
}

/** Removes shares at the weighted-average cost. The caller has checked that quantity <= h.quantity. */
export function removeShares(h: HoldingState, quantity: Dec, broker: string): RemovedShares {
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
    h.byBroker = new Map();
    return { quantityBefore, averageEurPerShare, costEur };
  }
  const costEur = quantity.times(averageEurPerShare);
  const costOriginal = quantity.times(h.costOriginal.div(quantityBefore));
  h.quantity = quantityBefore.minus(quantity);
  h.costEur = h.costEur.minus(costEur);
  h.costOriginal = h.costOriginal.minus(costOriginal);
  adjust(h, broker, quantity.negated());
  return { quantityBefore, averageEurPerShare, costEur };
}

/** A broker's split given as its share counts before and after. */
export interface SplitCount {
  broker: string;
  before: Dec;
  after: Dec;
}

/**
 * Applies one split to the whole holding; costs are unchanged. A broker that reports share counts gets exactly its
 * count after; all other shares are multiplied by `ratio`. `confirmed`: more than one source reports the split.
 * Returns the report that does not match the holding (and nothing is changed), or undefined.
 *
 * A broker's count before must be its own shares, those plus the ones entered by hand, or the whole holding. Its own
 * shares alone, next to hand-entered ones, are accepted only when confirmed: the count may be derived from a file
 * that misses earlier history (Revolut), and then the ratio it gives would be wrong.
 */
export function applySplit(
  h: HoldingState,
  ratio: Ratio,
  counts: SplitCount[],
  confirmed: boolean,
): { count: SplitCount; own: Dec } | undefined {
  const scale = (q: Dec): Dec => q.times(ratio.to).div(ratio.from);
  let manual = h.byBroker.get('manual') ?? new Dec(0);
  let covered = new Dec(0);
  const after = new Map<string, Dec>();
  for (const count of counts) {
    const own = h.byBroker.get(count.broker) ?? new Dec(0);
    if (count.before.equals(own) && (manual.isZero() || confirmed)) {
      after.set(count.broker, count.after);
    } else if (!manual.isZero() && count.before.equals(own.plus(manual))) {
      after.set(count.broker, count.after.minus(scale(manual)));
      after.set('manual', scale(manual));
      manual = new Dec(0);
    } else if (count.before.equals(h.quantity)) {
      for (const broker of h.byBroker.keys()) after.set(broker, new Dec(0));
      after.set(count.broker, count.after);
    } else {
      return { count, own };
    }
    covered = covered.plus(count.before);
    if (covered.greaterThan(h.quantity)) return { count, own };
  }
  const total = counts.reduce((sum, c) => sum.plus(c.after), scale(h.quantity.minus(covered)));
  for (const [broker, q] of h.byBroker) h.byBroker.set(broker, after.get(broker) ?? scale(q));
  for (const [broker, q] of after) h.byBroker.set(broker, q);
  h.quantity = total;
  return undefined;
}

/**
 * Removes coins spent on a network fee: the quantity goes down and the cost stays with the coins that remain
 * (OPEN QUESTION: crypto-network-fee). The caller has checked that quantity <= h.quantity. When the fee takes every
 * coin, nothing remains to carry the cost and the holding is emptied.
 */
export function removeQuantityKeepCost(h: HoldingState, quantity: Dec, broker: string): void {
  if (quantity.equals(h.quantity)) {
    removeShares(h, quantity, broker);
    return;
  }
  h.quantity = h.quantity.minus(quantity);
  adjust(h, broker, quantity.negated());
}
