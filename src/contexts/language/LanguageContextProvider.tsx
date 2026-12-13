import { useEffect, useMemo, useReducer, type ReactNode } from 'react';
import type { Language } from './LanguageActionTypes';
import { languageReducer } from './LanguageReducer';
import { LanguageContext } from './useLanguageContext';

export function LanguageContextProvider(props: { children: ReactNode; initialLang?: Language }) {
  const [state, dispatch] = useReducer(languageReducer, { lang: props.initialLang ?? 'bg' });

  useEffect(() => {
    document.documentElement.lang = state.lang;
  }, [state.lang]);

  const value = useMemo(() => ({ state, dispatch }), [state]);

  return <LanguageContext.Provider value={value}>{props.children}</LanguageContext.Provider>;
}
