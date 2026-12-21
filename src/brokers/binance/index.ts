import type { BrokerEvent } from '../../core/events';
import type { Issue } from '../../core/issues';
import { parseCsv } from '../shared/csv';
import type { BrokerModule, DecodedFile, DetectedFile, ReaderOutput } from '../types';
import {
  buildEvents,
  looksLikeTransactionHistory,
  mergeOverlap,
  parseTransactionHistory,
} from './transactionHistory';
import type { ParsedRow } from './transactionHistory';

const BROKER = 'binance';
const TRANSACTION_HISTORY = 'transaction-history';

function detect(file: DecodedFile): string | null {
  if (file.text === null) return null;
  return looksLikeTransactionHistory(parseCsv(file.text)) ? TRANSACTION_HISTORY : null;
}

function read(files: DetectedFile[]): ReaderOutput {
  const issues: Issue[] = [];
  const rowCounts: Record<string, number> = {};
  const perFile: ParsedRow[][] = [];
  for (const file of files.filter((f) => f.kind === TRANSACTION_HISTORY)) {
    const parsed = parseTransactionHistory(file);
    issues.push(...parsed.issues);
    rowCounts[file.name] = parsed.rowCount;
    perFile.push(parsed.rows);
  }
  const { rows, dropped } = mergeOverlap(perFile);
  const built = buildEvents(rows);
  const events: BrokerEvent[] = built.events;
  issues.push(...built.issues);
  if (dropped > 0) {
    const first = files[0];
    issues.push({
      severity: 'warning',
      code: 'binance-duplicate-rows',
      source: { broker: BROKER, file: first?.name ?? '', row: 0 },
      params: { count: String(dropped) },
    });
  }
  return { events, issues, instruments: [], openQuestionUses: [], rowCounts };
}

export const binance: BrokerModule = {
  id: BROKER,
  fileKinds: [TRANSACTION_HISTORY],
  detect,
  read,
};
