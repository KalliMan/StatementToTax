import type { BrokerModule, DecodedFile, DetectedFile, ReaderOutput } from '../types';
import { BROKER, Dedupe, emptyResult, issueAt } from './common';
import type { FileResult } from './common';
import { readConvertOrders, looksLikeConvertOrders } from './convertOrders';
import { looksLikeEarnProfit, readEarnProfit } from './earnProfit';
import { readTable } from './headers';
import { looksLikeSpotOrders, readSpotOrders } from './spotOrders';
import { looksLikeTransfers, readTransfers } from './transfers';

const SPOT = 'spot-orders';
const CONVERT = 'convert-orders';
const DEPOSITS = 'deposits';
const WITHDRAWALS = 'withdrawals';
const EARN = 'earn-profit';
const UNSUPPORTED = 'unsupported';

/** Futures and margin exports: recognised only to be refused by name. */
function looksUnsupported(header: readonly string[]): boolean {
  return header.some(
    (c) => c === 'Realized PNL' || c.startsWith('Position Opening Time(') || c.includes('Margin'),
  );
}

// VERIFY: detection is by column names taken from open-source parsers and vendor guides, not from a real export.
function detect(file: DecodedFile): string | null {
  if (file.text === null) return null;
  const table = readTable(file.text);
  if (!table) return null;
  const { header } = table;
  if (!header.includes('UID')) return null;
  if (looksUnsupported(header)) return UNSUPPORTED;
  if (looksLikeSpotOrders(header)) return SPOT;
  if (looksLikeConvertOrders(header)) return CONVERT;
  if (looksLikeEarnProfit(header)) return EARN;
  return looksLikeTransfers(header);
}

function read(files: DetectedFile[]): ReaderOutput {
  const output: ReaderOutput = {
    events: [],
    issues: [],
    instruments: [],
    openQuestionUses: [],
    rowCounts: {},
  };
  const dedupe = new Dedupe();
  for (const file of files) {
    let result: FileResult = emptyResult();
    switch (file.kind) {
      case SPOT:
        result = readSpotOrders(file, dedupe);
        break;
      case CONVERT:
        result = readConvertOrders(file, dedupe);
        break;
      case DEPOSITS:
      case WITHDRAWALS:
        result = readTransfers(file, file.kind, dedupe);
        break;
      case EARN:
        result = readEarnProfit(file, dedupe);
        break;
      default:
        result.issues.push(issueAt(file, 0, 'kucoin-file-not-supported', { file: file.name }));
    }
    output.events.push(...result.events);
    output.issues.push(...result.issues);
    output.rowCounts[file.name] = result.rowCount;
  }
  return output;
}

export const kucoin: BrokerModule = {
  id: BROKER,
  fileKinds: [SPOT, CONVERT, DEPOSITS, WITHDRAWALS, EARN, UNSUPPORTED],
  detect,
  read,
};
