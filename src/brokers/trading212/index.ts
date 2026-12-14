import type { BrokerEvent, Instrument } from '../../core/events';
import type { Issue } from '../../core/issues';
import { parseCsv } from '../shared/csv';
import type { BrokerModule, DecodedFile, DetectedFile, ReadContext, ReaderOutput } from '../types';
import { BROKER, historyEvents, isHistoryHeader, parseHistory, rowKey } from './history';
import type { T212Row } from './history';

const HISTORY = 'history';

function detect(file: DecodedFile): string | null {
  if (file.text === null) return null;
  const header = parseCsv(file.text)[0];
  return header !== undefined && isHistoryHeader(header.cells) ? HISTORY : null;
}

/** Identical rows in several files (for example one export per year) count once; a row twice in one file counts twice. */
function addRows(all: T212Row[], fromFile: T212Row[]): void {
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

function read(files: DetectedFile[], ctx: ReadContext): ReaderOutput {
  const issues: Issue[] = [];
  const rowCounts: Record<string, number> = {};
  const all: T212Row[] = [];
  for (const file of files) {
    const parsed = parseHistory(file);
    issues.push(...parsed.issues);
    rowCounts[file.name] = parsed.rowCount;
    addRows(all, parsed.rows);
  }

  // Earliest row over all files: a complete history starts with a deposit. A start date means the user cut it.
  if (ctx.startDate === undefined && all.length > 0) {
    const sorted = [...all].sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
    const first = sorted[0] as T212Row;
    const startsWithDeposit = sorted.some(
      (r) => r.time === first.time && r.action.toLowerCase() === 'deposit',
    );
    if (!startsWithDeposit) {
      issues.push({
        severity: 'warning',
        code: 't212-history-may-be-partial',
        source: { broker: BROKER, file: first.file, row: first.line },
        params: { date: first.date },
      });
    }
  }

  const startDate = ctx.startDate;
  const rows = startDate === undefined ? all : all.filter((r) => r.date >= startDate);
  const skipped = all.length - rows.length;
  if (startDate !== undefined && skipped > 0) {
    issues.push({
      severity: 'warning',
      code: 'history-start-applied',
      source: { broker: BROKER, file: '', row: 0 },
      params: { broker: 'Trading 212', date: startDate, count: String(skipped) },
    });
  }

  const converted = historyEvents(rows, ctx.taxYear);
  issues.push(...converted.issues);
  const events: BrokerEvent[] = converted.events;

  const instruments: Instrument[] = [];
  const seen = new Set<string>();
  for (const event of events) {
    const instrument = event.instrument;
    if (!instrument) continue;
    const key = JSON.stringify([instrument.symbol, instrument.isin, instrument.name]);
    if (seen.has(key)) continue;
    seen.add(key);
    instruments.push(instrument);
  }

  return { events, issues, instruments, openQuestionUses: [], rowCounts };
}

export const trading212: BrokerModule = {
  id: BROKER,
  fileKinds: [HISTORY],
  supportsStartDate: true,
  detect,
  read,
};
