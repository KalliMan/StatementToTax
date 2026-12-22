import { renderToString } from 'react-dom/server';
import type { Language } from '../contexts/language/LanguageActionTypes';
import App from './App';
import { AppProviders } from './AppProviders';

/**
 * The first screen of the app as static HTML, written into dist/index.html (Bulgarian) and
 * dist/en/index.html (English) at build time by scripts/prerender.ts.
 * Search engines and link previews that do not run JavaScript then see the real start page instead of an empty
 * <div id="root">. In the browser, main.tsx still mounts with createRoot, which replaces this markup with the
 * same screen, so nothing changes for the user.
 */
export function renderStartPage(lang: Language): string {
  return renderToString(
    <AppProviders initialLang={lang}>
      <App />
    </AppProviders>,
  );
}
