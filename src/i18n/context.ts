import { createContext, useContext } from 'react';
import type { Messages } from './bg';

export type Language = 'bg' | 'en';
export const languages: readonly Language[] = ['bg', 'en'];

export interface I18nValue {
  lang: Language;
  setLang(lang: Language): void;
  m: Messages;
}

export const I18nContext = createContext<I18nValue | null>(null);

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (value === null) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return value;
}
