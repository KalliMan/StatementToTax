import { createContext, useCallback, useContext, useMemo, type Dispatch } from 'react';
import { bg, type Messages } from '../../i18n/bg';
import { en } from '../../i18n/en';
import type { Language, LanguageAction } from './LanguageActionTypes';
import type { LanguageState } from './LanguageReducer';

const dictionaries: Record<Language, Messages> = { bg, en };

export interface LanguageContextType {
  state: LanguageState;
  dispatch: Dispatch<LanguageAction>;
}

export const LanguageContext = createContext<LanguageContextType | null>(null);

export interface LanguageContextValue {
  lang: Language;
  m: Messages;
  setLanguage(lang: Language): void;
}

export function useLanguageContext(): LanguageContextValue {
  const context = useContext(LanguageContext);
  if (context === null) {
    throw new Error('useLanguageContext must be used inside LanguageContextProvider');
  }
  const { state, dispatch } = context;

  const setLanguage = useCallback((lang: Language) => dispatch({ type: 'SET_LANGUAGE', lang }), [dispatch]);

  return useMemo(
    () => ({ lang: state.lang, m: dictionaries[state.lang], setLanguage }),
    [state.lang, setLanguage],
  );
}
