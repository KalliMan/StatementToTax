import { useMemo, useReducer, type ReactNode } from 'react';
import { initialWizardState, wizardReducer } from './WizardReducer';
import { WizardContext } from './useWizardContext';

export function WizardContextProvider(props: { children: ReactNode }) {
  const [state, dispatch] = useReducer(wizardReducer, initialWizardState);
  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <WizardContext.Provider value={value}>{props.children}</WizardContext.Provider>;
}
