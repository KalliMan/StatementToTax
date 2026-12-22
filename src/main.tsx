import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/global.css';
import App from './app/App';
import { AppProviders } from './app/AppProviders';
import { Root } from './app/Root';
import { registerServiceWorker } from './lib/serviceWorker';

// /en/ is the same app in English (en/index.html); its <html lang> says so.
const pageLang = document.documentElement.lang === 'en' ? 'en' : 'bg';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders initialLang={pageLang}>
      <Root>
        <App />
      </Root>
    </AppProviders>
  </StrictMode>,
);

registerServiceWorker();
