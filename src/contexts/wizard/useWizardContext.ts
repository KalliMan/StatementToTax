import { createContext, useCallback, useContext, useMemo, type Dispatch } from 'react';
import type { ManualEntry } from '../../brokers/manual';
import type { PayoutKind, PayoutTool } from '../../core/events';
import type { ComputeOutcome, MigrationAnswer, PreparedInput, TransferAnswer } from '../../pipeline';
import type { ResultSectionId } from '../../lib/resultSections';
import type { UploadedFile, WizardAction, WizardStep } from './WizardActionTypes';
import type { WizardState } from './WizardReducer';

export interface WizardContextType {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
}

export const WizardContext = createContext<WizardContextType | null>(null);

export function useWizardContext() {
  const context = useContext(WizardContext);
  if (context === null) {
    throw new Error('useWizardContext must be used inside WizardContextProvider');
  }
  const { state, dispatch } = context;

  const goToStep = useCallback((step: WizardStep) => dispatch({ type: 'GO_TO_STEP', step }), [dispatch]);
  const toggleBroker = useCallback(
    (brokerId: string) => dispatch({ type: 'TOGGLE_BROKER', brokerId }),
    [dispatch],
  );
  const addFiles = useCallback((files: UploadedFile[]) => dispatch({ type: 'ADD_FILES', files }), [dispatch]);
  const loadExample = useCallback(
    (files: UploadedFile[]) => dispatch({ type: 'LOAD_EXAMPLE', files }),
    [dispatch],
  );
  const removeFile = useCallback((id: string) => dispatch({ type: 'REMOVE_FILE', id }), [dispatch]);
  const addManualEntry = useCallback(
    (entry: ManualEntry) => dispatch({ type: 'ADD_MANUAL_ENTRY', entry }),
    [dispatch],
  );
  const updateManualEntry = useCallback(
    (entry: ManualEntry) => dispatch({ type: 'UPDATE_MANUAL_ENTRY', entry }),
    [dispatch],
  );
  const removeManualEntry = useCallback(
    (id: string) => dispatch({ type: 'REMOVE_MANUAL_ENTRY', id }),
    [dispatch],
  );
  const setManualEntries = useCallback(
    (entries: ManualEntry[]) => dispatch({ type: 'SET_MANUAL_ENTRIES', entries }),
    [dispatch],
  );
  const setPrepared = useCallback(
    (prepared: PreparedInput | null) => dispatch({ type: 'SET_PREPARED', prepared }),
    [dispatch],
  );
  const setCountry = useCallback(
    (symbol: string, country: string) => dispatch({ type: 'SET_COUNTRY', symbol, country }),
    [dispatch],
  );
  const setMigrations = useCallback(
    (answers: Record<string, MigrationAnswer>) => dispatch({ type: 'SET_MIGRATION', answers }),
    [dispatch],
  );
  const setTransfers = useCallback(
    (answers: Record<string, TransferAnswer>) => dispatch({ type: 'SET_TRANSFERS', answers }),
    [dispatch],
  );
  const setCryptoValue = useCallback(
    (id: string, value: string | null) => dispatch({ type: 'SET_CRYPTO_VALUE', id, value }),
    [dispatch],
  );
  const setSecurities = useCallback(
    (answers: Record<string, string>) => dispatch({ type: 'SET_SECURITIES', answers }),
    [dispatch],
  );
  const joinSecurities = useCallback(
    (pair: [string, string]) => dispatch({ type: 'JOIN_SECURITIES', pair }),
    [dispatch],
  );
  const unjoinSecurities = useCallback(
    (pair: [string, string]) => dispatch({ type: 'UNJOIN_SECURITIES', pair }),
    [dispatch],
  );
  const setPayoutKind = useCallback(
    (tool: PayoutTool, kind: PayoutKind) => dispatch({ type: 'SET_PAYOUT_KIND', tool, kind }),
    [dispatch],
  );
  const clearAnswers = useCallback(() => dispatch({ type: 'CLEAR_ANSWERS' }), [dispatch]);
  const setHistoryStart = useCallback(
    (brokerId: string, date: string | null) => dispatch({ type: 'SET_HISTORY_START', brokerId, date }),
    [dispatch],
  );
  const calculationStarted = useCallback(() => dispatch({ type: 'CALCULATION_STARTED' }), [dispatch]);
  const calculationFinished = useCallback(
    (outcome: ComputeOutcome) => dispatch({ type: 'CALCULATION_FINISHED', outcome }),
    [dispatch],
  );
  const toggleEntered = useCallback(
    (fieldId: string) => dispatch({ type: 'TOGGLE_ENTERED', fieldId }),
    [dispatch],
  );
  const selectField = useCallback(
    (fieldId: string | null) => dispatch({ type: 'SELECT_FIELD', fieldId }),
    [dispatch],
  );
  const selectSection = useCallback(
    (sectionId: ResultSectionId) => dispatch({ type: 'SELECT_SECTION', sectionId }),
    [dispatch],
  );
  const reset = useCallback(() => dispatch({ type: 'RESET' }), [dispatch]);

  return useMemo(
    () => ({
      state,
      goToStep,
      toggleBroker,
      addFiles,
      loadExample,
      removeFile,
      addManualEntry,
      updateManualEntry,
      removeManualEntry,
      setManualEntries,
      setPrepared,
      setCountry,
      setMigrations,
      setTransfers,
      setCryptoValue,
      setSecurities,
      joinSecurities,
      unjoinSecurities,
      setPayoutKind,
      clearAnswers,
      setHistoryStart,
      calculationStarted,
      calculationFinished,
      toggleEntered,
      selectField,
      selectSection,
      reset,
    }),
    [
      state,
      goToStep,
      toggleBroker,
      addFiles,
      loadExample,
      removeFile,
      addManualEntry,
      updateManualEntry,
      removeManualEntry,
      setManualEntries,
      setPrepared,
      setCountry,
      setMigrations,
      setTransfers,
      setCryptoValue,
      setSecurities,
      joinSecurities,
      unjoinSecurities,
      setPayoutKind,
      clearAnswers,
      setHistoryStart,
      calculationStarted,
      calculationFinished,
      toggleEntered,
      selectField,
      selectSection,
      reset,
    ],
  );
}
