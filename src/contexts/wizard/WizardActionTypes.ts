import type { ManualEntry } from '../../brokers/manual';
import type { PayoutKind, PayoutTool } from '../../core/events';
import type { ResultSectionId } from '../../lib/resultSections';
import type { ComputeOutcome, MigrationAnswer, PreparedInput, TransferAnswer } from '../../pipeline';

export type WizardStep = 1 | 2 | 3 | 4;

export interface UploadedFile {
  id: string; // crypto.randomUUID()
  name: string;
  bytes: Uint8Array;
}

export type WizardAction =
  | { type: 'GO_TO_STEP'; step: WizardStep }
  | { type: 'TOGGLE_BROKER'; brokerId: string }
  | { type: 'ADD_FILES'; files: UploadedFile[] }
  | { type: 'LOAD_EXAMPLE'; files: UploadedFile[] } // the bundled made-up files; goes to step 3
  | { type: 'REMOVE_FILE'; id: string }
  | { type: 'ADD_MANUAL_ENTRY'; entry: ManualEntry }
  | { type: 'UPDATE_MANUAL_ENTRY'; entry: ManualEntry }
  | { type: 'REMOVE_MANUAL_ENTRY'; id: string }
  | { type: 'SET_MANUAL_ENTRIES'; entries: ManualEntry[] } // after loading a JSON file
  | { type: 'SET_PREPARED'; prepared: PreparedInput | null }
  | { type: 'SET_COUNTRY'; symbol: string; country: string }
  | { type: 'SET_MIGRATION'; answers: Record<string, MigrationAnswer> } // candidate id -> answer
  | { type: 'SET_TRANSFERS'; answers: Record<string, TransferAnswer> } // transfer candidate id -> answer
  | { type: 'SET_CRYPTO_VALUE'; id: string; value: string | null } // euro amount; null removes the answer
  | { type: 'SET_SECURITIES'; answers: Record<string, string> } // security question id -> target key or 'separate'
  | { type: 'JOIN_SECURITIES'; pair: [string, string] } // node keys
  | { type: 'UNJOIN_SECURITIES'; pair: [string, string] }
  | { type: 'SET_PAYOUT_KIND'; tool: PayoutTool; kind: PayoutKind }
  | { type: 'CLEAR_ANSWERS' } // the answers of the check step, for example those kept from before a reload
  | { type: 'SET_HISTORY_START'; brokerId: string; date: string | null } // null removes the start date
  | { type: 'CALCULATION_STARTED' }
  | { type: 'CALCULATION_FINISHED'; outcome: ComputeOutcome }
  | { type: 'TOGGLE_ENTERED'; fieldId: string }
  | { type: 'SELECT_FIELD'; fieldId: string | null } // null clears the selection
  | { type: 'SELECT_SECTION'; sectionId: ResultSectionId }
  | { type: 'RESET' };
