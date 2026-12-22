import { Dec, dec } from './decimal';
import { instrumentKey } from './events';
import type { BrokerEvent } from './events';
import type { DatedEvent } from './order';

/** Brokers may book the same split a few days apart, and a date typed by hand may differ a little. */
const SAME_SPLIT_DAYS = 10;
/** Brokers round fractional shares, so two reports of one split may give very slightly different ratios. */
const RATIO_TOLERANCE = '0.0001';

/** `from` old shares become `to` new shares. */
export interface Ratio {
  from: Dec;
  to: Dec;
}

export interface SplitGroup {
  /** The reports of one split, at most one per broker (manual entry counts as a broker). */
  reports: BrokerEvent[];
  date: string; // Sofia date of the report the split is applied at
  ratio: Ratio;
  conflict: boolean; // the reports give different ratios
}

/** The ratio a SPLIT event states, or the one its share counts give. The event has been validated. */
export function splitRatioOf(e: BrokerEvent): Ratio {
  return e.splitRatio !== undefined
    ? { from: dec(e.splitRatio.from), to: dec(e.splitRatio.to) }
    : { from: dec(e.quantityBefore as string), to: dec(e.quantityAfter as string) };
}

function sameRatio(a: Ratio, b: Ratio): boolean {
  const x = a.to.div(a.from);
  return x.minus(b.to.div(b.from)).abs().lessThanOrEqualTo(x.times(RATIO_TOLERANCE));
}

const daysBetween = (a: string, b: string): number => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/**
 * Finds the SPLIT events that report the same split (same instrument, different sources, a few days apart), so that
 * it is applied once. `sorted` is in event order. The result has every SPLIT event: the one the split is applied at
 * maps to its group, the other reports of it map to null. A broker's own report is preferred over a manual one.
 */
export function planSplits(sorted: DatedEvent[]): Map<BrokerEvent, SplitGroup | null> {
  const groups = new Map<string, DatedEvent[][]>();
  for (const p of sorted) {
    const { event } = p;
    if (event.type !== 'SPLIT' || !event.instrument) continue;
    const key = instrumentKey(event.instrument);
    const list = groups.get(key) ?? [];
    groups.set(key, list);
    const group = list.find(
      (g) =>
        daysBetween(g[0]!.date, p.date) <= SAME_SPLIT_DAYS &&
        g.every((other) => other.event.source.broker !== event.source.broker),
    );
    if (group) group.push(p);
    else list.push([p]);
  }
  const plan = new Map<BrokerEvent, SplitGroup | null>();
  for (const group of [...groups.values()].flat()) {
    const anchor = group.find((p) => p.event.source.broker !== 'manual') ?? group[0]!;
    const reports = group.map((p) => p.event);
    // A stated ratio is exact; one derived from share counts may carry the broker's rounding.
    const ratio = splitRatioOf(reports.find((e) => e.splitRatio !== undefined) ?? anchor.event);
    for (const e of reports) plan.set(e, null);
    plan.set(anchor.event, {
      reports,
      date: anchor.date,
      ratio,
      conflict: reports.some((e) => !sameRatio(ratio, splitRatioOf(e))),
    });
  }
  return plan;
}
