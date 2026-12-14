import { addDays, sofiaDate } from '../../core/dates';
import { Dec } from '../../core/decimal';
import type { BrokerEvent, Instrument } from '../../core/events';
import type { Issue } from '../../core/issues';
import { parseCsv } from '../shared/csv';
import { fileIssue, rowIssue } from '../shared/issues';
import type { BrokerModule, DecodedFile, DetectedFile, ReadContext, ReaderOutput } from '../types';
import { readDividends } from './dividends';
import {
  readCorporateActions,
  readDeposits,
  isInterestTaxRow,
  readFees,
  readInstrumentInfo,
  readInterest,
  readOpenPositions,
} from './other';
import { BROKER, isActivityStatement, parseActivityStatement, parsePeriod } from './sections';
import type { SectionRow } from './sections';
import { readTrades } from './trades';
import type { PositionMove } from './trades';

const ACTIVITY_STATEMENT = 'activity-statement';

/** Sections that carry nothing the tax calculation uses. */
const IGNORED_SECTIONS: ReadonlySet<string> = new Set([
  'Account Information',
  'Net Asset Value',
  'Change in NAV',
  'Mark-to-Market Performance Summary',
  'Realized & Unrealized Performance Summary',
  'Cash Report',
  'Forex Balances',
  'Change in Dividend Accruals',
  'Interest Accruals',
  'Codes',
  'Notes/Legal Notes',
  'Base Currency Exchange Rate',
  'Location of Customer Assets, Positions and Money',
]);

const READ_SECTIONS: ReadonlySet<string> = new Set([
  'Statement',
  'Financial Instrument Information',
  'Trades',
  'Dividends',
  'Withholding Tax',
  'Corporate Actions',
  'Open Positions',
  'Interest',
  'Deposits & Withdrawals',
  'Fees',
]);

function detect(file: DecodedFile): string | null {
  if (file.text === null) return null;
  return isActivityStatement(parseCsv(file.text)) ? ACTIVITY_STATEMENT : null;
}

interface FileData {
  file: DetectedFile;
  period: { start: string; end: string } | null;
  moves: PositionMove[];
  positions: { symbol: string; quantity: Dec }[] | null;
  positionLine: Map<string, number>;
}

function warning(code: Issue['code'], file: string, params: Record<string, string>): Issue {
  return { severity: 'warning', code, source: { broker: BROKER, file, row: 0 }, params };
}

/** The quantity per symbol that the moves up to `end` give, splits applied by ratio (a split first on its day). */
function expectedQuantities(moves: PositionMove[], end: string): Map<string, Dec> {
  const sorted = moves
    .filter((m) => m.wallDate <= end)
    .sort(
      (a, b) =>
        (a.wallDate < b.wallDate ? -1 : a.wallDate > b.wallDate ? 1 : 0) ||
        Number(b.ratio !== undefined) - Number(a.ratio !== undefined) ||
        (a.wallTime < b.wallTime ? -1 : a.wallTime > b.wallTime ? 1 : 0) ||
        a.line - b.line,
    );
  const quantities = new Map<string, Dec>();
  for (const m of sorted) {
    const before = quantities.get(m.symbol) ?? new Dec(0);
    if (m.delta !== undefined) quantities.set(m.symbol, before.plus(m.delta));
    else if (m.ratio !== undefined) quantities.set(m.symbol, before.times(m.ratio.to).div(m.ratio.from));
  }
  return quantities;
}

function read(files: DetectedFile[], ctx: ReadContext): ReaderOutput {
  const issues: Issue[] = [];
  const events: BrokerEvent[] = [];
  const rowCounts: Record<string, number> = {};
  const datas: FileData[] = [];

  for (const file of files) {
    const csv = parseCsv(file.text ?? '');
    const parsed = parseActivityStatement(csv, file.name, IGNORED_SECTIONS);
    issues.push(...parsed.issues);
    rowCounts[file.name] = parsed.rowCount;
    const section = (name: string): SectionRow[] => parsed.sections.get(name) ?? [];

    for (const [name, rows] of parsed.sections) {
      if (!READ_SECTIONS.has(name) && rows[0]) {
        issues.push(
          rowIssue(BROKER, 'ibkr-section-not-supported', file.name, rows[0].line, { section: name }),
        );
      }
    }

    const periodRow = section('Statement').find((r) => r.cells['Field Name'] === 'Period');
    const period = periodRow ? parsePeriod(periodRow.cells['Field Value'] ?? '') : null;
    if (period === null) {
      issues.push(
        rowIssue(BROKER, 'invalid-value', file.name, periodRow?.line ?? 1, {
          column: 'Period',
          value: periodRow?.cells['Field Value'] ?? '',
        }),
      );
    }

    const lookup = readInstrumentInfo(section('Financial Instrument Information'));
    const trades = readTrades(file.name, section('Trades'), lookup);
    // Withholding on credit interest has no ISIN in its description: it goes with the interest, the rest with dividends.
    const withholding = section('Withholding Tax');
    const interestTax = withholding.filter(isInterestTaxRow);
    const dividends = readDividends(
      file.name,
      section('Dividends'),
      withholding.filter((r) => !isInterestTaxRow(r)),
      ctx.taxYear,
      lookup,
    );
    const actions = readCorporateActions(file.name, section('Corporate Actions'), lookup);
    const interest = readInterest(file.name, section('Interest'), interestTax);
    const deposits = readDeposits(file.name, section('Deposits & Withdrawals'));
    const fees = readFees(file.name, section('Fees'));
    for (const part of [trades, dividends, actions, interest, deposits, fees]) {
      issues.push(...part.issues);
      events.push(...part.events);
    }

    const positionRows = section('Open Positions');
    const positions = readOpenPositions(file.name, positionRows, issues);
    const positionLine = new Map<string, number>();
    for (const r of positionRows) {
      if (r.cells['Symbol'] !== undefined && !positionLine.has(r.cells['Symbol'])) {
        positionLine.set(r.cells['Symbol'], r.line);
      }
    }
    datas.push({
      file,
      period,
      moves: [...trades.moves, ...actions.moves],
      positions: [...positions].map(([symbol, quantity]) => ({ symbol, quantity })),
      positionLine,
    });
  }

  // The periods must follow each other: an overlap would count trades twice, a gap would lose them.
  const dated = datas
    .filter((d): d is FileData & { period: { start: string; end: string } } => d.period !== null)
    .sort((a, b) => (a.period.start < b.period.start ? -1 : a.period.start > b.period.start ? 1 : 0));
  for (let i = 1; i < dated.length; i++) {
    const previous = dated[i - 1];
    const next = dated[i];
    if (!previous || !next) continue;
    if (next.period.start <= previous.period.end) {
      issues.push(
        fileIssue(BROKER, 'ibkr-overlapping-statements', next.file.name, {
          first: previous.file.name,
          second: next.file.name,
        }),
      );
    } else if (next.period.start > addDays(previous.period.end, 1)) {
      issues.push(
        fileIssue(BROKER, 'ibkr-statement-gap', next.file.name, {
          from: addDays(previous.period.end, 1),
          to: addDays(next.period.start, -1),
        }),
      );
    }
  }
  const last = dated.at(-1);
  if (last && last.period.end < `${ctx.taxYear}-12-31`) {
    issues.push(warning('ibkr-statement-ends-early', last.file.name, { date: last.period.end }));
  }

  // Start date: events before it are left out (the user enters those shares by hand).
  const startDate = ctx.startDate;
  let kept = events;
  if (startDate !== undefined) {
    kept = events.filter((e) => sofiaDate(e.time) >= startDate);
    const skipped = events.length - kept.length;
    if (skipped > 0) {
      issues.push({
        severity: 'warning',
        code: 'history-start-applied',
        source: { broker: BROKER, file: '', row: 0 },
        params: { broker: 'Interactive Brokers', date: startDate, count: String(skipped) },
      });
    }
  }

  // The statement that ends last lists what is held at its end: a difference means a statement is missing.
  if (last && last.positions !== null && !issues.some((i) => i.severity === 'blocking')) {
    const allMoves = datas.flatMap((d) => d.moves);
    const beforeStart = new Set(
      startDate === undefined ? [] : allMoves.filter((m) => m.wallDate < startDate).map((m) => m.symbol),
    );
    const moves = startDate === undefined ? allMoves : allMoves.filter((m) => m.wallDate >= startDate);
    const expected = expectedQuantities(moves, last.period.end);
    const statement = new Map(last.positions.map((p) => [p.symbol, p.quantity]));
    const traded = new Set(moves.map((m) => m.symbol));
    for (const symbol of [...new Set([...expected.keys(), ...statement.keys()])].sort()) {
      // With a start date, shares held from before it are the user's to enter: only symbols seen fully are compared.
      if (startDate !== undefined && (beforeStart.has(symbol) || !traded.has(symbol))) continue;
      const want = expected.get(symbol) ?? new Dec(0);
      const have = statement.get(symbol) ?? new Dec(0);
      if (!want.equals(have)) {
        issues.push(
          rowIssue(BROKER, 'ibkr-positions-mismatch', last.file.name, last.positionLine.get(symbol) ?? 0, {
            symbol,
            expected: want.toFixed(),
            statement: last.file.name,
          }),
        );
      }
    }
  }

  const instruments: Instrument[] = [];
  const seen = new Set<string>();
  for (const event of kept) {
    const instrument = event.instrument;
    if (!instrument) continue;
    const key = JSON.stringify([instrument.symbol, instrument.isin, instrument.name, instrument.kind]);
    if (seen.has(key)) continue;
    seen.add(key);
    instruments.push(instrument);
  }

  return { events: kept, issues, instruments, openQuestionUses: [], rowCounts };
}

export const ibkr: BrokerModule = {
  id: BROKER,
  fileKinds: [ACTIVITY_STATEMENT],
  supportsStartDate: true,
  detect,
  read,
};
