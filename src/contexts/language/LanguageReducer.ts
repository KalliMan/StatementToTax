import type { Language, LanguageAction } from './LanguageActionTypes';

export interface LanguageState {
  lang: Language;
}

export function languageReducer(state: LanguageState, action: LanguageAction): LanguageState {
  switch (action.type) {
    case 'SET_LANGUAGE':
      return state.lang === action.lang ? state : { lang: action.lang };
  }
}
