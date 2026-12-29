import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { initLang } from '../i18n/index.ts';
import { forgetSeen } from '../lib/offline/forget.ts';
import { initLite, initTheme } from '../lib/prefs/index.ts';
import '../styles/atlas.css';
import { App } from './App.tsx';
import { openDemo } from './demo.ts';
import { startMockApi } from './mock-api.ts';
import { startOffline } from './offline/start.ts';
import { createRoutes } from './routes.tsx';
import { createServices } from './services.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('#root missing from index.html');

// The boot script already painted the stored theme and data-saver state; adopt them.
initTheme();
initLite();

async function boot(el: HTMLElement): Promise<void> {
  // VITE_API_MODE=mock only: the mock worker must answer before the first API request. A
  // constant no-op in every other build.
  await startMockApi();
  // English strings load before the first render when English is the stored language.
  await initLang();
  openDemo();
  const services = createServices({ purge: [forgetSeen] });
  const router = createBrowserRouter(createRoutes());
  createRoot(el).render(
    <StrictMode>
      <App services={services} router={router} />
    </StrictMode>,
  );
  startOffline(services.queryClient);
}

void boot(root);
