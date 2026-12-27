import type { ManualEntry } from '../../brokers/manual';
import { MANUAL_BROKER } from '../../brokers/manual';
import { config } from '../../config';
import {
  buildSections,
  firstFieldId,
  sectionFieldIds,
  visibleSections,
  type ResultSectionId,
} from '../../lib/resultSections';
import type { ComputeOutcome, PreparedInput, UserAnswers } from '../../pipeline';
import { digestOf, dropAnswersOfChangedFiles } from './savedAnswers';
import type { UploadedFile, WizardAction, WizardStep } from './WizardActionTypes';

export interface WizardState {
  step: WizardStep;
  maxReachedStep: WizardStep;
  brokers: string[]; // selected broker ids
  files: UploadedFile[];
  manualEntries: ManualEntry[]; // typed by the user; never stored anywhere
  historyStart: Record<string, string>; // broker id -> YYYY-MM-DD: the broker's rows before it are not read
  prepared: PreparedInput | null;
  answers: UserAnswers;
  fileDigests: Record<string, string>; // file name -> digest of the last file added under that name
  restored: boolean; // the answers come from before a reload of the page
  calculating: boolean;
  outcome: ComputeOutcome | null;
  entered: Record<string, boolean>; // fieldId -> marked
  selectedFieldId: string | null;
  sectionId: ResultSectionId;
  example: boolean; // the results come from the bundled made-up example
}

export const initialWizardState: WizardState = {
  step: 1,
  maxReachedStep: 1,
  brokers: [],
  files: [],
  manualEntries: [],
  historyStart: {},
  prepared: null,
  answers: { countries: {} },
  fileDigests: {},
  restored: false,
  calculating: false,
  outcome: null,
  entered: {},
  selectedFieldId: null,
  sectionId: 'app5',
  example: false,
};

/**
 * Appends the files, renaming a repeated name to 'name (2)', 'name (3)'… Rows, trades and the user's answers are
 * identified by file name, so two files must never share one. A file keeps its name when another is removed.
 */
function withUniqueNames(current: UploadedFile[], added: UploadedFile[]): UploadedFile[] {
  const files = [...current];
  const taken = new Set(files.map((f) => f.name));
  for (const file of added) {
    let name = file.name;
    for (let n = 2; taken.has(name); n++) name = `${file.name} (${n})`;
    taken.add(name);
    files.push({ ...file, name });
  }
  return files;
}

/** The results are out of date: forget them and do not let the user jump ahead to them. */
function staleResults(
  state: WizardState,
): Pick<WizardState, 'outcome' | 'entered' | 'selectedFieldId' | 'maxReachedStep'> {
  return {
    outcome: null,
    entered: {},
    selectedFieldId: null,
    maxReachedStep: state.step,
  };
}

const countFileBrokers = (brokers: string[]): number => brokers.filter((id) => id !== MANUAL_BROKER).length;

export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case 'GO_TO_STEP': {
      if (action.step > state.maxReachedStep + 1) return state;
      return {
        ...state,
        step: action.step,
        maxReachedStep: action.step > state.maxReachedStep ? action.step : state.maxReachedStep,
      };
    }

    case 'TOGGLE_BROKER': {
      if (state.brokers.includes(action.brokerId)) {
        return { ...state, brokers: state.brokers.filter((id) => id !== action.brokerId) };
      }
      // Manual entry is not a broker file: it never counts toward the limit.
      const limit = config.freeTierBrokerLimit;
      if (action.brokerId !== MANUAL_BROKER && limit !== null && countFileBrokers(state.brokers) >= limit) {
        return state;
      }
      return { ...state, brokers: [...state.brokers, action.brokerId] };
    }

    case 'ADD_FILES': {
      // The user is now using their own files: the made-up example files must never be mixed with them.
      const current = state.example ? [] : state.files;
      const files = withUniqueNames(current, action.files);
      const digests = Object.fromEntries(files.slice(current.length).map((f) => [f.name, digestOf(f.bytes)]));
      const changed = Object.keys(digests).filter(
        (name) => name in state.fileDigests && state.fileDigests[name] !== digests[name],
      );
      return {
        ...state,
        files,
        fileDigests: { ...state.fileDigests, ...digests },
        answers: dropAnswersOfChangedFiles(state.answers, changed),
        example: false,
        ...staleResults(state),
      };
    }

    case 'LOAD_EXAMPLE':
      return {
        ...initialWizardState,
        brokers: ['revolut'],
        files: action.files,
        example: true,
        step: 3,
        maxReachedStep: 3,
      };

    case 'REMOVE_FILE':
      return { ...state, files: state.files.filter((f) => f.id !== action.id), ...staleResults(state) };

    case 'ADD_MANUAL_ENTRY':
      return { ...state, manualEntries: [...state.manualEntries, action.entry], ...staleResults(state) };

    case 'UPDATE_MANUAL_ENTRY':
      return {
        ...state,
        manualEntries: state.manualEntries.map((e) => (e.id === action.entry.id ? action.entry : e)),
        ...staleResults(state),
      };

    case 'REMOVE_MANUAL_ENTRY':
      return {
        ...state,
        manualEntries: state.manualEntries.filter((e) => e.id !== action.id),
        ...staleResults(state),
      };

    case 'SET_MANUAL_ENTRIES':
      return { ...state, manualEntries: action.entries, ...staleResults(state) };

    case 'SET_PREPARED':
      return { ...state, prepared: action.prepared };

    case 'SET_COUNTRY': {
      const symbol = action.symbol.toUpperCase();
      const countries = { ...state.answers.countries };
      if (action.country === '') delete countries[symbol];
      else countries[symbol] = action.country;
      return { ...state, answers: { ...state.answers, countries }, ...staleResults(state) };
    }

    case 'SET_MIGRATION':
      return {
        ...state,
        answers: { ...state.answers, migrations: { ...state.answers.migrations, ...action.answers } },
        ...staleResults(state),
      };

    case 'SET_TRANSFERS':
      return {
        ...state,
        answers: { ...state.answers, transfers: { ...state.answers.transfers, ...action.answers } },
        ...staleResults(state),
      };

    case 'SET_CRYPTO_VALUE': {
      const cryptoValues = { ...state.answers.cryptoValues };
      if (action.value === null) delete cryptoValues[action.id];
      else cryptoValues[action.id] = action.value;
      return { ...state, answers: { ...state.answers, cryptoValues }, ...staleResults(state) };
    }

    case 'SET_SECURITIES':
      return {
        ...state,
        answers: { ...state.answers, securities: { ...state.answers.securities, ...action.answers } },
        ...staleResults(state),
      };

    case 'JOIN_SECURITIES':
    case 'UNJOIN_SECURITIES': {
      const [a, b] = action.pair;
      const others = (state.answers.sameSecurity ?? []).filter(
        ([x, y]) => !((x === a && y === b) || (x === b && y === a)),
      );
      const sameSecurity = action.type === 'JOIN_SECURITIES' ? [...others, action.pair] : others;
      return { ...state, answers: { ...state.answers, sameSecurity }, ...staleResults(state) };
    }

    case 'SET_PAYOUT_KIND':
      return {
        ...state,
        answers: {
          ...state.answers,
          payoutKinds: { ...state.answers.payoutKinds, [action.tool]: action.kind },
        },
        ...staleResults(state),
      };

    case 'CLEAR_ANSWERS':
      return { ...state, answers: { countries: {} }, restored: false, ...staleResults(state) };

    case 'SET_HISTORY_START': {
      const historyStart = { ...state.historyStart };
      if (action.date === null) delete historyStart[action.brokerId];
      else historyStart[action.brokerId] = action.date;
      return { ...state, historyStart, ...staleResults(state) };
    }

    case 'CALCULATION_STARTED':
      return { ...state, calculating: true };

    case 'CALCULATION_FINISHED': {
      const finished = { ...state, calculating: false, outcome: action.outcome };
      if (action.outcome.status !== 'ok') return finished;
      const { result } = action.outcome;
      const sections = visibleSections(result, buildSections(result));
      return { ...finished, selectedFieldId: firstFieldId(sections), sectionId: sections[0]?.id ?? 'app5' };
    }

    case 'TOGGLE_ENTERED':
      return { ...state, entered: { ...state.entered, [action.fieldId]: !state.entered[action.fieldId] } };

    case 'SELECT_FIELD':
      return { ...state, selectedFieldId: action.fieldId };

    case 'SELECT_SECTION': {
      if (state.outcome?.status !== 'ok') return { ...state, sectionId: action.sectionId };
      const section = buildSections(state.outcome.result).find((s) => s.id === action.sectionId);
      const [first] = sectionFieldIds(section);
      return { ...state, sectionId: action.sectionId, selectedFieldId: first ?? state.selectedFieldId };
    }

    case 'RESET':
      return initialWizardState;
  }
}

/** Whether the Next button of the current step is enabled. Step 4 has no Next button. */
export function canAdvance(state: WizardState): boolean {
  switch (state.step) {
    case 1:
      return state.brokers.length > 0;
    case 2: {
      const prepared = state.prepared;
      if (prepared === null) return false;
      const hasInput =
        prepared.files.some((f) => f.status === 'recognized') || state.manualEntries.length > 0;
      const blocking = prepared.issues.some((i) => i.severity === 'blocking');
      return hasInput && !blocking;
    }
    case 3:
      return state.outcome?.status === 'ok';
    case 4:
      return false;
  }
}
