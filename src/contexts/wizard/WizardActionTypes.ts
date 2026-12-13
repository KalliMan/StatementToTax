import type { ResultSectionId } from '../../features/results/resultSections';
import type { ComputeOutcome, PreparedInput } from '../../pipeline';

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
  | { type: 'REMOVE_FILE'; id: string }
  | { type: 'SET_PREPARED'; prepared: PreparedInput | null }
  | { type: 'SET_COUNTRY'; symbol: string; country: string }
  | { type: 'CALCULATION_STARTED' }
  | { type: 'CALCULATION_FINISHED'; outcome: ComputeOutcome }
  | { type: 'TOGGLE_ENTERED'; fieldId: string }
  | { type: 'SELECT_FIELD'; fieldId: string }
  | { type: 'SELECT_SECTION'; sectionId: ResultSectionId }
  | { type: 'RESET' };
