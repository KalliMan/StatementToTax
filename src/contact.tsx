// Entry of the contact page (contact/index.html). Shares the header, footer, styles and language switch with the
// tool, but not the tool itself: this bundle never loads the readers or the tax engine.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/global.css';
import './components/components.css';
import { ContactPage } from './app/ContactPage';
import { Root } from './app/Root';
import { LanguageContextProvider } from './contexts/language/LanguageContextProvider';
import { registerServiceWorker } from './lib/serviceWorker';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageContextProvider>
      <Root>
        <ContactPage />
      </Root>
    </LanguageContextProvider>
  </StrictMode>,
);

registerServiceWorker();
