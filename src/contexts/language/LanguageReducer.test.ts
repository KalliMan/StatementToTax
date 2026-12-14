import { describe, expect, it } from 'vitest';
import { languageReducer } from './LanguageReducer';

describe('languageReducer', () => {
  it('sets the language', () => {
    expect(languageReducer({ lang: 'bg' }, { type: 'SET_LANGUAGE', lang: 'en' })).toEqual({ lang: 'en' });
  });

  it('keeps the same state object when the language does not change', () => {
    const state = { lang: 'bg' as const };
    expect(languageReducer(state, { type: 'SET_LANGUAGE', lang: 'bg' })).toBe(state);
  });
});
