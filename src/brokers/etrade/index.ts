import { yearOf } from '../../core/dates';
import { Dec } from '../../core/decimal';
import type { BrokerEvent, Instrument } from '../../core/events';
import type { Issue } from '../../core/issues';
import { parseUsDate } from '../shared/dates';
import { fileIssue } from '../shared/issues';
import { readXlsx } from '../shared/xlsx';
import type { XlsxSheet } from '../shared/xlsx';
import type { BrokerModule, DecodedFile, DetectedFile, ReadContext, ReaderOutput } from '../types';
import { isEsppHeader, isRestrictedStockHeader, parseBenefitHistory } from './benefitHistory';
import type { BenefitHistoryData, HistorySale } from './benefitHistory';
import { BROKER, headerOf } from './common';
import { isCollapsedGainsLossesHeader, isGainsLossesHeader, parseGainsLosses } from './gainsLosses';
import type { GainRow } from './gainsLosses';
import { vestPrice } from './vestPrice';

const BENEFIT_HISTORY = 'benefit-history';
const GAINS_LOSSES = 'gains-losses';
const GAINS_LOSSES_COLLAPSED = 'gains-losses-collapsed';

const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04];

// detect and read both need the sheets of a file: parse each file's bytes once.
const sheetCache = new WeakMap<Uint8Array, XlsxSheet[] | null>();

function sheetsOf(bytes: Uint8Array): XlsxSheet[] | null {
  if (!ZIP_MAGIC.every((b, i) => bytes[i] === b)) return null;
  if (!sheetCache.has(bytes)) sheetCache.set(bytes, readXlsx(bytes));
  return sheetCache.get(bytes) ?? null;
}

function detect(file: DecodedFile): string | null {
  const sheets = sheetsOf(file.bytes);
  if (sheets === null) return null;
  const headers = sheets.map((s) => headerOf(s)?.cells ?? []);
  if (headers.some(isGainsLossesHeader)) return GAINS_LOSSES;
  if (headers.some(isCollapsedGainsLossesHeader)) return GAINS_LOSSES_COLLAPSED;
  if (headers.some((h) => isEsppHeader(h) || isRestrictedStockHeader(h))) return BENEFIT_HISTORY;
  return null;
}

function warning(code: Issue['code'], file: string, row: number, params: Record<string, string>): Issue {
  return { severity: 'warning', code, source: { broker: BROKER, file, row }, params };
}

function instrumentOf(symbol: string): Instrument {
  return { symbol, kind: 'share' };
}

/** Identical Gains & Losses rows in several files (for example one file per year) count once. */
function addGainRows(all: GainRow[], fromFile: GainRow[]): void {
  const rowKey = (r: GainRow): string =>
    JSON.stringify([r.symbol, r.dateSold, r.quantity, r.proceeds, r.dateAcquired]);
  const have = new Map<string, number>();
  for (const r of all) have.set(rowKey(r), (have.get(rowKey(r)) ?? 0) + 1);
  const seenInFile = new Map<string, number>();
  for (const r of fromFile) {
    const key = rowKey(r);
    const nth = (seenInFile.get(key) ?? 0) + 1;
    seenInFile.set(key, nth);
    if (nth > (have.get(key) ?? 0)) all.push(r);
  }
}

function sumBySymbol(items: { symbol: string; quantity: string | null }[]): Map<string, Dec> {
  const sums = new Map<string, Dec>();
  for (const item of items) {
    const key = item.symbol.toUpperCase();
    sums.set(key, (sums.get(key) ?? new Dec(0)).plus(item.quantity ?? '0'));
  }
  return sums;
}

function read(files: DetectedFile[], ctx: ReadContext): ReaderOutput {
  const events: BrokerEvent[] = [];
  const issues: Issue[] = [];
  const rowCounts: Record<string, number> = {};
  const taxYear = ctx.taxYear;
  const firstDay = `${taxYear}-01-01`;
  const lastDay = `${taxYear}-12-31`;
  const result = (): ReaderOutput => ({ events, issues, instruments: [], openQuestionUses: [], rowCounts });

  const histories = files.filter((f) => f.kind === BENEFIT_HISTORY);
  const glFiles = files.filter((f) => f.kind === GAINS_LOSSES);
  for (const file of files.filter((f) => f.kind === GAINS_LOSSES_COLLAPSED)) {
    issues.push(fileIssue(BROKER, 'etrade-gl-collapsed', file.name, { file: file.name }));
  }

  // Gains & Losses files: the sales of the tax year, and vest-day prices from any year.
  const gains: GainRow[] = [];
  for (const file of glFiles) {
    const data = parseGainsLosses(file.name, sheetsOf(file.bytes) ?? [], taxYear);
    issues.push(...data.issues);
    for (const sheet of data.ignoredSheets) {
      issues.push(warning('etrade-sheet-ignored', file.name, 0, { sheet }));
    }
    rowCounts[file.name] = data.rowCount;
    addGainRows(gains, data.rows);
  }

  const [history] = histories;
  if (histories.length > 1) {
    // Two histories cannot be merged safely: the newer one has everything the older has.
    const second = histories[1] as DetectedFile;
    issues.push(fileIssue(BROKER, 'etrade-multiple-benefit-histories', second.name, { file: second.name }));
    return result();
  }
  if (!history) {
    // Sales alone cannot give the holdings: never return an empty result as if it were complete.
    const [first] = glFiles;
    if (first) {
      issues.push(fileIssue(BROKER, 'etrade-benefit-history-missing', first.name, { file: first.name }));
    }
    return result();
  }

  const data: BenefitHistoryData = parseBenefitHistory(
    history.name,
    sheetsOf(history.bytes) ?? [],
    ctx.startDate,
  );
  issues.push(...data.issues);
  for (const sheet of data.ignoredSheets) {
    issues.push(warning('etrade-sheet-ignored', history.name, 0, { sheet }));
  }
  for (const other of data.otherShares) {
    // OPEN QUESTION: vmware-broadcom-exchange (the cost of these shares is entered by hand, never derived)
    issues.push(
      warning('etrade-other-shares', other.source, other.row, {
        symbol: other.symbol,
        date: other.date,
        quantity: other.quantity,
      }),
    );
  }
  rowCounts[history.name] = data.rowCount;
  if (ctx.startDate !== undefined && data.skipped > 0) {
    issues.push({
      severity: 'warning',
      code: 'history-start-applied',
      source: { broker: BROKER, file: '', row: 0 },
      params: { broker: 'E*Trade', date: ctx.startDate, count: String(data.skipped) },
    });
  }
  // A sale of plan shares acquired before the first event of the Benefit History: the file does not go back far
  // enough. Not checked when the user chose a start date, because then the older rows were cut on purpose.
  if (ctx.startDate === undefined) {
    const firstEvent = [...data.purchases, ...data.vests, ...data.sales]
      .map((e) => e.date)
      .sort()
      .at(0);
    const earlier = gains
      .filter((g) => g.planType === 'RS' || g.planType === 'ESPP')
      .flatMap((g) => {
        const acquired = parseUsDate(g.dateAcquired);
        return acquired !== null && firstEvent !== undefined && acquired < firstEvent
          ? [{ g, acquired }]
          : [];
      })
      .sort((a, b) => (a.acquired < b.acquired ? -1 : a.acquired > b.acquired ? 1 : 0));
    const [oldest] = earlier;
    if (oldest) {
      issues.push(
        warning('etrade-history-may-be-partial', oldest.g.source, oldest.g.row, { date: oldest.acquired }),
      );
    }
  }
  // A file that could not be read would only add a misleading mismatch to its own issues.
  const readable = !issues.some((i) => i.severity === 'blocking');

  const idOf = (w: { fileName: string; sheet: string; row: number }): string =>
    `${BROKER}:${w.fileName}:${w.sheet}:${w.row}`;
  const sourceOf = (w: { source: string; row: number }) => ({ broker: BROKER, file: w.source, row: w.row });

  for (const p of data.purchases) {
    events.push({
      id: idOf(p),
      source: sourceOf(p),
      type: 'ESPP_PURCHASE',
      time: p.date,
      instrument: instrumentOf(p.symbol),
      quantity: p.quantity,
      fmv: { amount: p.fmv, currency: 'USD' },
    });
  }

  for (const v of data.vests) {
    const event: BrokerEvent = {
      id: idOf(v),
      source: sourceOf(v),
      type: 'VEST',
      time: v.date,
      instrument: instrumentOf(v.symbol),
      quantity: v.released,
    };
    const price = vestPrice(v, gains, data.taxGains);
    if ('fmv' in price) {
      event.fmv = { amount: price.fmv, currency: 'USD' };
    } else if (price.issue.code === 'etrade-vest-price-missing' && v.date > lastDay) {
      // A vest after the tax year does not affect the return; the engine reports it as skipped.
    } else {
      issues.push(price.issue);
      continue;
    }
    events.push(event);
  }

  // Sales before the tax year only reduce the holding. Sales in the tax year come from Gains & Losses (for the
  // amounts) and are checked against the history. Later sales are passed on, so that the engine reports them.
  const salesInYear: HistorySale[] = [];
  for (const s of data.sales) {
    if (yearOf(s.date) === taxYear) {
      salesInYear.push(s);
    } else {
      events.push({
        id: idOf(s),
        source: sourceOf(s),
        type: 'SELL',
        time: s.date,
        instrument: instrumentOf(s.symbol),
        quantity: s.quantity,
      });
    }
  }

  if (!readable) {
    // The reasons were reported above.
  } else if (glFiles.length === 0) {
    // A collapsed file has already been reported; do not add a second message about the same missing file.
    const hasCollapsed = files.some((f) => f.kind === GAINS_LOSSES_COLLAPSED);
    if (salesInYear.length > 0 && !hasCollapsed) {
      issues.push(fileIssue(BROKER, 'etrade-gl-missing', history.name, { file: history.name }));
    }
  } else {
    const planGains = gains.filter(
      (g) =>
        g.dateSold >= firstDay && g.dateSold <= lastDay && (g.planType === 'RS' || g.planType === 'ESPP'),
    );
    const fromHistory = sumBySymbol(salesInYear);
    const fromGains = sumBySymbol(planGains);
    for (const symbol of [...new Set([...fromHistory.keys(), ...fromGains.keys()])].sort()) {
      const inHistory = fromHistory.get(symbol) ?? new Dec(0);
      const inGains = fromGains.get(symbol) ?? new Dec(0);
      if (!inHistory.equals(inGains)) {
        issues.push(
          fileIssue(BROKER, 'etrade-sales-mismatch', history.name, {
            symbol,
            history: inHistory.toFixed(),
            gains: inGains.toFixed(),
          }),
        );
      }
    }
  }

  for (const g of gains) {
    if (g.dateSold < firstDay) continue;
    events.push({
      id: idOf(g),
      source: sourceOf(g),
      type: 'SELL',
      time: g.dateSold,
      instrument: instrumentOf(g.symbol),
      quantity: g.quantity as string,
      gross: { amount: g.proceeds as string, currency: 'USD' },
    });
  }

  return result();
}

export const etrade: BrokerModule = {
  id: BROKER,
  fileKinds: [BENEFIT_HISTORY, GAINS_LOSSES, GAINS_LOSSES_COLLAPSED],
  supportsStartDate: true,
  detect,
  read,
};
