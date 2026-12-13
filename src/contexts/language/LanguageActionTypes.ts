export type Language = 'bg' | 'en';
export const languages: readonly Language[] = ['bg', 'en'];

export type LanguageAction = { type: 'SET_LANGUAGE'; lang: Language };
