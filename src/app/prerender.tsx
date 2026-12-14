import { renderToString } from 'react-dom/server';
import App from './App';
import { AppProviders } from './AppProviders';

/**
 * The first screen of the app as static HTML, written into dist/index.html at build time by scripts/prerender.ts.
 * Search engines and link previews that do not run JavaScript then see the real start page instead of an empty
 * <div id="root">. In the browser, main.tsx still mounts with createRoot, which replaces this markup with the
 * same screen, so nothing changes for the user.
 */
export function renderStartPage(): string {
  return renderToString(
    <AppProviders initialLang="bg">
      <App />
    </AppProviders>,
  );
}
