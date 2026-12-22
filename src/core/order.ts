import { instrumentKey } from './events';
import type { BrokerEvent, EventType } from './events';

/** An event with its Sofia calendar date. */
export interface DatedEvent {
  event: BrokerEvent;
  date: string;
}

const ACQUIRES = new Set<EventType>(['BUY', 'VEST', 'ESPP_PURCHASE', 'REWARD', 'TRANSFER_IN']);
const DISPOSES = new Set<EventType>(['SELL', 'TRANSFER_OUT', 'NETWORK_FEE', 'TOKEN_MIGRATION']);

const hasClockTime = (e: BrokerEvent): boolean => e.time.includes('T');
const dayOf = (p: DatedEvent): string => `${p.date}|${instrumentKey(p.event.instrument!)}`;

/**
 * The days (`date|instrument key`) on which a purchase or a sale of the instrument has no time of day, so the files
 * do not say which of the day's trades came first.
 */
function untimedDays(items: DatedEvent[]): Set<string> {
  const days = new Set<string>();
  for (const p of items) {
    const { type, instrument } = p.event;
    if (instrument && !hasClockTime(p.event) && (ACQUIRES.has(type) || DISPOSES.has(type)))
      days.add(dayOf(p));
  }
  return days;
}

/**
 * The untimed days that have both a purchase and a sale: the order assumed there (purchases first) can change the
 * average cost (OPEN QUESTION: same-day-order). Returns the ids of the sales concerned.
 */
export function assumedOrderSales(items: DatedEvent[]): Set<string> {
  const untimed = untimedDays(items);
  const acquired = new Set<string>();
  for (const p of items) {
    if (p.event.instrument && ACQUIRES.has(p.event.type)) acquired.add(dayOf(p));
  }
  const ids = new Set<string>();
  for (const p of items) {
    if (!p.event.instrument || !DISPOSES.has(p.event.type)) continue;
    const day = dayOf(p);
    if (untimed.has(day) && acquired.has(day)) ids.add(p.event.id);
  }
  return ids;
}

function compare<T extends string | number>(a: T, b: T): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The order in which events happen, the same for the engine and the country questions:
 * 1. the Sofia date;
 * 2. a split takes effect at the start of its day, before every other event of that date;
 * 3. when a trade of the instrument has no time of day on that date, purchases come before sales;
 * 4. the moment in time (a date without a time counts as the start of the day), never the text, so that times
 *    written with different UTC offsets compare correctly;
 * 5. broker, file and row, only to keep the order stable.
 */
export function sortEvents<T extends DatedEvent>(items: T[]): T[] {
  const untimed = untimedDays(items);
  const side = (p: T): number => {
    if (!p.event.instrument || !untimed.has(dayOf(p))) return 1;
    return ACQUIRES.has(p.event.type) ? 0 : DISPOSES.has(p.event.type) ? 2 : 1;
  };
  const instant = (p: T): number => (hasClockTime(p.event) ? Date.parse(p.event.time) : -Infinity);
  const notSplit = (p: T): number => (p.event.type === 'SPLIT' ? 0 : 1);
  return [...items].sort(
    (a, b) =>
      compare(a.date, b.date) ||
      compare(notSplit(a), notSplit(b)) ||
      compare(side(a), side(b)) ||
      compare(instant(a), instant(b)) ||
      compare(a.event.source.broker, b.event.source.broker) ||
      compare(a.event.source.file, b.event.source.file) ||
      a.event.source.row - b.event.source.row,
  );
}
