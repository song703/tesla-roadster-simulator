import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { host } from './app/host';
import { useApp } from './state/store';
import { director } from './scene/cameras/director';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { installFatalHandlers } from './ui/fatal';

// Handle for the Playwright smoke tests and the media script (no tracking).
(window as unknown as { __trs: unknown }).__trs = { host, app: useApp, director };

// Never leave a student on a blank page: uncaught errors get a readable panel.
installFatalHandlers();

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}
