import type { MigrationCandidate } from '../brokers/types';
import type { BrokerEvent, Instrument } from '../core/events';
import type { Issue } from '../core/issues';
import type { CalcResult, OpenQuestionUse } from '../tax/bg/results';
import type { CryptoValueQuestion } from '../tax/bg/valueCrypto';
import type { TransferCandidate } from './transfers';

export interface FileReport {
  name: string;
  status: 'recognized' | 'duplicate' | 'pdf' | 'unrecognized';
  brokerId?: string;
  kind?: string;
  rows?: number; // filled after reading
}

export interface PreparedInput {
  taxYear: number;
  files: FileReport[];
  events: BrokerEvent[]; // merged, not yet enriched with the user's answers
  instruments: Instrument[];
  issues: Issue[]; // detection, reader and enrichment issues
  openQuestionUses: OpenQuestionUse[];
  migrationCandidates?: MigrationCandidate[]; // crypto: possible token renames the user must answer
  transferCandidates?: TransferCandidate[]; // crypto: withdrawals and deposits that look like the same coins
}

export interface MissingCountry {
  symbol: string;
  isin?: string;
  name?: string;
  /** Offered to the user, who must accept it: it is never applied by itself. */
  suggestion?: { country: string; source: 'sec' | 'list' | 'isin' };
}

/** rename: the old coin became the new one, no sale. swap: the old coin was sold, a taxable sale. */
export type MigrationAnswer = 'rename' | 'swap';

/** same-coins: a move between the user's own accounts, no tax. separate: a withdrawal and an unrelated deposit. */
export type TransferAnswer = 'same-coins' | 'separate';

export interface UserAnswers {
  countries: Record<string, string>; // upper-case symbol -> ISO alpha-2
  migrations?: Record<string, MigrationAnswer>; // MigrationCandidate id -> the user's answer
  transfers?: Record<string, TransferAnswer>; // TransferCandidate id -> the user's answer
  cryptoValues?: Record<string, string>; // CryptoValueQuestion id -> euro amount typed by the user
}

/** The crypto questions of the check step; each list stays on screen with its answers. */
export interface CryptoQuestions {
  migrationQuestions?: MigrationCandidate[];
  transferQuestions?: TransferCandidate[];
  valueQuestions?: CryptoValueQuestion[];
}

export type ComputeOutcome =
  | { status: 'blocked'; issues: Issue[] }
  | ({ status: 'needs-input'; countryQuestions: MissingCountry[] } & CryptoQuestions)
  | ({
      status: 'ok';
      result: Extract<CalcResult, { status: 'ok' }>;
      issues: Issue[];
      /** The securities the user was asked a country for (may be empty); they stay editable. */
      countryQuestions: MissingCountry[];
    } & CryptoQuestions);
