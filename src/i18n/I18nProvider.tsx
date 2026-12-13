import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { bg, type Messages } from './bg';
import { en } from './en';
import { I18nContext, type I18nValue, type Language } from './context';

const dictionaries: Record<Language, Messages> = { bg, en };

export function I18nProvider(props: { children: ReactNode; initialLang?: Language }) {
  const [lang, setLang] = useState<Language>(props.initialLang ?? 'bg');

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<I18nValue>(() => ({ lang, setLang, m: dictionaries[lang] }), [lang]);

  return <I18nContext.Provider value={value}>{props.children}</I18nContext.Provider>;
}
