import { instrumentKey } from '../../../core/events';
import type { BrokerEvent, Instrument } from '../../../core/events';
import { splitRatioOf } from '../../../core/splits';
import type { SplitGroup } from '../../../core/splits';
import { applySplit } from '../holdings';
import { instrumentLabel, issue } from './common';
import type { Walk } from './context';

export function split(walk: Walk, e: BrokerEvent, group: SplitGroup): void {
  const h = walk.holdings.get(instrumentKey(e.instrument as Instrument));
  const label = instrumentLabel(e.instrument as Instrument);
  const mismatch = (report: BrokerEvent, expected: string, actual: string): void => {
    walk.issues.push(
      issue('blocking', 'split-mismatch', { instrument: label, expected, actual }, report.source),
    );
  };
  if (group.conflict) {
    walk.issues.push(issue('blocking', 'split-conflict', { instrument: label, date: group.date }, e.source));
    return;
  }
  // A split applies to whatever is held on that day (it is at the start of its day).
  if (!h || !h.quantity.greaterThan(0)) {
    const expected = e.splitRatio !== undefined ? '> 0' : splitRatioOf(e).from.toFixed();
    mismatch(e, expected, '0');
    return;
  }
  const counts = group.reports
    .filter((r) => r.splitRatio === undefined)
    .map((r) => ({
      report: r,
      broker: r.source.broker,
      before: splitRatioOf(r).from,
      after: splitRatioOf(r).to,
    }));
  const failed = applySplit(h, group.ratio, counts, group.reports.length > 1);
  if (failed) {
    const { report } = failed.count as (typeof counts)[number];
    const actual = failed.own.greaterThan(0) ? failed.own : h.quantity;
    mismatch(report, failed.count.before.toFixed(), actual.toFixed());
    return;
  }
  if (group.reports.length > 1) {
    const params = { instrument: label, date: group.date, count: String(group.reports.length) };
    walk.issues.push(issue('warning', 'split-counted-once', params, e.source));
  }
}
