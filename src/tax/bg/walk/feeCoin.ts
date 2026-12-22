import { dec } from '../../../core/decimal';
import type { BrokerEvent } from '../../../core/events';
import { removeShares } from '../holdings';
import type { FeeCoinDetail } from '../results';
import { instrumentLabel } from './common';
import type { Walk } from './context';

/**
 * A fee paid in a third coin: those coins leave their holding at its average cost, and that cost is returned to be
 * added to the trade (OPEN QUESTION: crypto-fee-coin). No gain or loss on the fee coin. Undefined after an issue.
 */
export function takeFeeCoin(walk: Walk, e: BrokerEvent, date: string): FeeCoinDetail | undefined {
  const fee = e.feeCoin as NonNullable<BrokerEvent['feeCoin']>;
  walk.learn(fee.instrument);
  const label = instrumentLabel(fee.instrument);
  const quantity = dec(fee.quantity);
  const h = walk.holdingCovering(e, date, fee.instrument, quantity);
  if (!h) return undefined;
  const lotsBefore = [...h.lots];
  const removed = removeShares(h, quantity, e.source.broker);
  if (date >= walk.firstDay) {
    walk.markLots(lotsBefore);
    walk.markUse('crypto-fee-coin', e.id);
  }
  return { coin: label, quantity: quantity.toFixed(), costEur: removed.costEur.toFixed() };
}
