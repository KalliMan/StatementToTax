import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/global.css';
import App from './app/App';
import { AppProviders } from './app/AppProviders';
import { Root } from './app/Root';
import { registerServiceWorker } from './lib/serviceWorker';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <Root>
        <App />
      </Root>
    </AppProviders>
  </StrictMode>,
);

registerServiceWorker();
