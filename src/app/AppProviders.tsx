import type { ReactNode } from 'react';
import { LanguageContextProvider } from '../contexts/language/LanguageContextProvider';
import type { Language } from '../contexts/language/LanguageActionTypes';
import { WizardContextProvider } from '../contexts/wizard/WizardContextProvider';

export function AppProviders(props: { children: ReactNode; initialLang?: Language }) {
  return (
    <LanguageContextProvider initialLang={props.initialLang}>
      <WizardContextProvider>{props.children}</WizardContextProvider>
    </LanguageContextProvider>
  );
}
