// Browser entry point: the mock API inside the browser, for `pnpm dev` and demo builds with
// VITE_API_MODE=mock. In dev it is a service worker (msw/browser), so the calls show up in the
// Network panel. A demo build (`pnpm build:demo`, what Vercel serves) answers inside the page
// instead: the first visit doesn't wait for a worker, and in-app browsers without one work too. src/app/mock-api.ts imports this file lazily and only in such
// builds, so none of it reaches a production bundle (`pnpm build` checks).
//
// Latency and failures at start (syntax: mocks/core/inject.ts), page URL first, then env:
//   ?mock_delay=300-1500&mock_fail=GET%20/me=503x2&mock_fail_rate=0.1
//   VITE_MOCK_DELAY, VITE_MOCK_FAIL, VITE_MOCK_FAIL_RATE (.env.local)
// At run time, from the console: __bdMock.config({ delay: 'real' }), __bdMock.reset(),
// or fetch('/__mock/config', { method: 'PUT', body: … }) like the HTTP server.
import { getResponse } from 'msw';
import { resetMockState } from './core/index.ts';
import {
  describeInjectConfig,
  InjectSyntaxError,
  parseInjectSettings,
  setInjectConfig,
} from './core/inject.ts';
import { authorizationFor, PERSONA_IDS } from './db/index.ts';
import { FEATURES, handlers } from './handlers.ts';

export interface MockConsole {
  /** Change the injection config ({delay, fail, failRate} in the inject.ts syntax). */
  config(next?: {
    delay?: string;
    fail?: string;
    failRate?: number;
  }): ReturnType<typeof describeInjectConfig>;
  /** db back to the fixtures, injection off. */
  reset(): void;
  /** `Authorization` values per persona, for fetch() from the console. */
  personas: Record<string, string>;
  features: readonly string[];
}

declare global {
  interface Window {
    __bdMock?: MockConsole;
  }
}

function startConfig(): void {
  const url = new URLSearchParams(window.location.search);
  const pick = (param: string, env: string | undefined) => url.get(param) ?? env ?? undefined;
  const delay = pick('mock_delay', import.meta.env.VITE_MOCK_DELAY);
  const fail = pick('mock_fail', import.meta.env.VITE_MOCK_FAIL);
  const failRate = pick('mock_fail_rate', import.meta.env.VITE_MOCK_FAIL_RATE);
  try {
    setInjectConfig(
      parseInjectSettings({
        ...(delay !== undefined ? { delay } : {}),
        ...(fail !== undefined ? { fail } : {}),
        ...(failRate !== undefined ? { failRate } : {}),
      }),
    );
  } catch (e) {
    if (!(e instanceof InjectSyntaxError)) throw e;
    console.error(`[mock api] ignoring the start config: ${e.message}`);
  }
}

/** Dev: registers the mock service worker and resolves once it answers requests. */
async function inWorker(): Promise<void> {
  const { setupWorker } = await import('msw/browser');
  await setupWorker(...handlers).start({
    onUnhandledFrame: 'bypass',
    quiet: true,
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
  });
}

/** Demo builds: `fetch` asks the handlers first; map files and anything else go to the network. */
function inPage(): void {
  const network = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const request = new Request(input, init);
    const { pathname, origin } = new URL(request.url);
    if (origin !== window.location.origin || !/^\/(api|__mock)\//.test(pathname))
      return network(request);
    if (request.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    return (await getResponse(handlers, request)) ?? network(request);
  };
}

/** Starts the mock API; resolves once it answers requests. */
export async function startWorker(): Promise<void> {
  startConfig();
  if (import.meta.env.DEV) await inWorker();
  else inPage();
  window.__bdMock = {
    config(next) {
      if (next) {
        setInjectConfig(
          parseInjectSettings({
            ...(next.delay !== undefined ? { delay: next.delay } : {}),
            ...(next.fail !== undefined ? { fail: next.fail } : {}),
            ...(next.failRate !== undefined ? { failRate: next.failRate } : {}),
          }),
        );
      }
      return describeInjectConfig();
    },
    reset: resetMockState,
    personas: Object.fromEntries(PERSONA_IDS.map((id) => [id, authorizationFor(id)])),
    features: FEATURES,
  };
  const c = describeInjectConfig();
  console.info(
    `[mock api] on (feature handlers: ${FEATURES.join(', ') || 'none'}; delay ${c.delay}` +
      `${c.fail ? `; fail ${c.fail}` : ''}${c.fail_rate ? `; fail rate ${c.fail_rate}` : ''}). ` +
      'window.__bdMock has the controls.',
  );
}
