import { dec } from '../../../core/decimal';
import { instrumentKey } from '../../../core/events';
import type { BrokerEvent, Instrument, InterestKind, Money } from '../../../core/events';
import type { InterestItem } from '../results';
import type { Walk } from './context';

export function dividend(walk: Walk, e: BrokerEvent, date: string): void {
  if (date < walk.firstDay) return;
  const gross = walk.convert(e.gross as Money, date, e);
  const tax = walk.convert(e.taxWithheld as Money, date, e);
  if (!gross || !tax) return;
  const key = instrumentKey(e.instrument as Instrument);
  const items = walk.dividendGroups.get(key) ?? [];
  items.push({ eventId: e.id, source: e.source, date, gross, tax });
  walk.dividendGroups.set(key, items);
  if (gross.quote?.noRateDay || tax.quote?.noRateDay) walk.markUse('no-rate-day', e.id);
}

export function interest(walk: Walk, e: BrokerEvent, date: string): void {
  if (date < walk.firstDay) return;
  const gross = walk.convert(e.gross as Money, date, e);
  const taxMoney = e.taxWithheld && dec(e.taxWithheld.amount).greaterThan(0) ? e.taxWithheld : undefined;
  const tax = taxMoney ? walk.convert(taxMoney, date, e) : undefined;
  if (!gross || (taxMoney && !tax)) return;
  const kind = e.interestKind as InterestKind;
  const item: InterestItem = {
    eventId: e.id,
    source: e.source,
    date,
    payer: walk.instruments.get(instrumentKey(e.instrument as Instrument)) as Instrument,
    kind,
    gross,
  };
  if (tax) item.tax = tax;
  walk.interestItems.push(item);
  if (gross.quote?.noRateDay || tax?.quote?.noRateDay) walk.markUse('no-rate-day', e.id);
  // OPEN QUESTION: broker-interest-taxable
  if (kind === 'broker-cash') walk.markUse('broker-interest-taxable', e.id);
  // OPEN QUESTION: lending-interest-code
  if (kind === 'securities-lending') walk.markUse('lending-interest-code', e.id);
}

export function payout(walk: Walk, e: BrokerEvent, date: string): void {
  if (date < walk.firstDay) return;
  const gross = walk.convert(e.gross as Money, date, e);
  if (!gross) return;
  const { payer, tool, kind } = e.payout as Required<NonNullable<BrokerEvent['payout']>>;
  walk.payoutItems.push({
    kind,
    item: { eventId: e.id, source: e.source, date, payer, tool, gross },
  });
  if (gross.quote?.noRateDay) walk.markUse('no-rate-day', e.id);
  // OPEN QUESTION: creator-income-kind
  walk.markUse('creator-income-kind', e.id);
  // OPEN QUESTION: payout-amount
  if (gross.original.currency !== 'EUR') walk.markUse('payout-amount', e.id);
}
