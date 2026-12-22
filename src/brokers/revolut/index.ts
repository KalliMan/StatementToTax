import type { BrokerEvent, Instrument } from '../../core/events';
import type { Issue } from '../../core/issues';
import type { OpenQuestionUse } from '../../core/openQuestionUse';
import { parseCsv } from '../shared/csv';
import { fileIssue } from '../shared/issues';
import type {
  BrokerModule,
  DecodedFile,
  DetectedFile,
  MigrationCandidate,
  ReadContext,
  ReaderOutput,
} from '../types';
import { looksLikeAccountStatement, readAccountStatement } from './accountStatement';
import { looksLikeCryptoStatement, readCryptoStatement } from './cryptoStatement';
import { isPnlStatement, parsePnlStatement } from './pnlStatement';
import type { PnlIncomeRow } from './pnlStatement';

const BROKER = 'revolut';
const ACCOUNT_STATEMENT = 'account-statement';
const PNL_STATEMENT = 'pnl-statement';
const CRYPTO_STATEMENT = 'crypto-statement';

function detect(file: DecodedFile): string | null {
  if (file.text === null) return null;
  const rows = parseCsv(file.text);
  if (looksLikeCryptoStatement(rows)) return CRYPTO_STATEMENT;
  if (isPnlStatement(rows)) return PNL_STATEMENT;
  if (looksLikeAccountStatement(rows)) return ACCOUNT_STATEMENT;
  return null;
}

function instrumentKey(i: Instrument): string {
  return JSON.stringify([i.symbol, i.isin, i.name, i.country]);
}

/** Identical P&L rows in several files (for example one file per year) count once. */
function addIncomeRows(all: PnlIncomeRow[], fromFile: PnlIncomeRow[]): void {
  const rowKey = (r: PnlIncomeRow): string =>
    JSON.stringify([r.date, r.symbol, r.currency, r.gross, r.withholding, r.net]);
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
  const events: BrokerEvent[] = [];
  const issues: Issue[] = [];
  const instruments: Instrument[] = [];
  const openQuestionUses: OpenQuestionUse[] = [];
  const rowCounts: Record<string, number> = {};

  const migrationCandidates: MigrationCandidate[] = [];

  // The crypto statement is separate from the share statements: it never touches the P&L or dividends.
  const cryptoFiles = files.filter((f) => f.kind === CRYPTO_STATEMENT);
  const [crypto] = cryptoFiles;
  if (cryptoFiles.length > 1) {
    // Like the account statement, it has no transaction ids: overlapping periods cannot be merged safely.
    const second = cryptoFiles[1] as DetectedFile;
    issues.push(fileIssue(BROKER, 'revolut-multiple-statements', second.name));
  } else if (crypto) {
    const result = readCryptoStatement(crypto);
    events.push(...result.events);
    issues.push(...result.issues);
    migrationCandidates.push(...result.migrationCandidates);
    rowCounts[crypto.name] = result.rowCount;
  }

  // P&L files first: instrument info and the gross amount and tax of dividends.
  const pnlFiles = files.filter((f) => f.kind === PNL_STATEMENT);
  const incomeRows: PnlIncomeRow[] = [];
  const seenInstruments = new Set<string>();
  for (const file of pnlFiles) {
    const result = parsePnlStatement(file);
    issues.push(...result.issues);
    rowCounts[file.name] = result.rowCount;
    for (const instrument of result.instruments) {
      const key = instrumentKey(instrument);
      if (seenInstruments.has(key)) continue;
      seenInstruments.add(key);
      instruments.push(instrument);
    }
    addIncomeRows(incomeRows, result.incomeRows);
  }

  const statements = files.filter((f) => f.kind === ACCOUNT_STATEMENT);
  const [statement] = statements;
  if (statements.length > 1) {
    // Statements carry no transaction ids, so overlapping periods cannot be merged safely.
    const second = statements[1] as DetectedFile;
    issues.push(fileIssue(BROKER, 'revolut-multiple-statements', second.name));
  } else if (statement) {
    const result = readAccountStatement(
      statement,
      ctx.taxYear,
      { present: pnlFiles.length > 0, incomeRows },
      ctx.startDate,
    );
    events.push(...result.events);
    issues.push(...result.issues);
    openQuestionUses.push(...result.openQuestionUses);
    rowCounts[statement.name] = result.rowCount;
  } else if (pnlFiles[0]) {
    // A P&L alone cannot give sales or holdings: never return an empty result as if it were complete.
    issues.push(fileIssue(BROKER, 'revolut-statement-missing', pnlFiles[0].name, { file: pnlFiles[0].name }));
  }

  return { events, issues, instruments, openQuestionUses, rowCounts, migrationCandidates };
}

export const revolut: BrokerModule = {
  id: BROKER,
  fileKinds: [ACCOUNT_STATEMENT, PNL_STATEMENT, CRYPTO_STATEMENT],
  detect,
  read,
};
