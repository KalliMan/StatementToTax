import { useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { config } from '../../config';
import { loadAnswers, saveAnswers } from './savedAnswers';
import { initialWizardState, wizardReducer, type WizardState } from './WizardReducer';
import { WizardContext } from './useWizardContext';

function startState(): WizardState {
  const saved = loadAnswers(config.taxYear);
  return saved ? { ...initialWizardState, ...saved, restored: true } : initialWizardState;
}

export function WizardContextProvider(props: { children: ReactNode }) {
  const [state, dispatch] = useReducer(wizardReducer, undefined, startState);
  const { answers, fileDigests, example } = state;
  useEffect(() => {
    // Answers given in the made-up example are not the user's.
    saveAnswers({ answers: example ? { countries: {} } : answers, fileDigests }, config.taxYear);
  }, [answers, fileDigests, example]);
  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <WizardContext.Provider value={value}>{props.children}</WizardContext.Provider>;
}
