import type { BrokerEvent, Instrument } from '../core/events';
import type { Issue } from '../core/issues';
import type { OpenQuestionUse } from '../core/openQuestionUse';

export interface DecodedFile {
  name: string;
  bytes: Uint8Array;
  text: string | null; // null if not valid UTF-8
}

export interface DetectedFile extends DecodedFile {
  brokerId: string;
  kind: string;
}

export interface ReadContext {
  taxYear: number;
  startDate?: string; // YYYY-MM-DD; only given to modules with `supportsStartDate`
}

/**
 * Two events that may be one token renamed by its project (a Buy of one coin and a Sell of another in the same
 * second, no fee, about equal value). The reader cannot tell; the user answers in the check step.
 */
export interface MigrationCandidate {
  id: string;
  time: string; // ISO time of both events
  sellEventId: string; // the old coin, sold
  buyEventId: string; // the new coin, bought
  from: Instrument;
  fromQuantity: string;
  to: Instrument;
  toQuantity: string;
}

export interface ReaderOutput {
  events: BrokerEvent[];
  issues: Issue[];
  instruments: Instrument[]; // info learned from the files (ISIN, country, name)
  openQuestionUses: OpenQuestionUse[];
  rowCounts: Record<string, number>; // file name -> data rows read
  migrationCandidates?: MigrationCandidate[];
}

export interface BrokerModule {
  id: string; // 'revolut'
  fileKinds: readonly string[]; // ['account-statement', 'pnl-statement']
  supportsStartDate?: boolean; // the user may set a date before which the broker's rows are ignored
  detect(file: DecodedFile): string | null; // kind or null
  read(files: DetectedFile[], ctx: ReadContext): ReaderOutput;
}
