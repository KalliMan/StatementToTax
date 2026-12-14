import type { BrokerEvent, Instrument } from '../core/events';
import type { Issue } from '../core/issues';
import type { OpenQuestionUse } from '../tax/bg/results';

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

export interface ReaderOutput {
  events: BrokerEvent[];
  issues: Issue[];
  instruments: Instrument[]; // info learned from the files (ISIN, country, name)
  openQuestionUses: OpenQuestionUse[];
  rowCounts: Record<string, number>; // file name -> data rows read
}

export interface BrokerModule {
  id: string; // 'revolut'
  fileKinds: readonly string[]; // ['account-statement', 'pnl-statement']
  supportsStartDate?: boolean; // the user may set a date before which the broker's rows are ignored
  detect(file: DecodedFile): string | null; // kind or null
  read(files: DetectedFile[], ctx: ReadContext): ReaderOutput;
}
