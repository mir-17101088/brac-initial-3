// Starts the in-browser mock API (mocks/browser.ts, MSW) before the app renders, in dev and
// demo builds with VITE_API_MODE=mock only. In any other build the condition is a constant, the
// import is dropped, and no MSW code or worker reaches dist/ (`pnpm build` checks).
// The real backend: leave VITE_API_MODE unset and set VITE_API_BASE_URL (docs/WIRE-UP.md, 4).
export function startMockApi(): Promise<void> {
  return import.meta.env.VITE_API_MODE === 'mock'
    ? import('../../mocks/browser.ts').then(
        (m) => m.startWorker(),
        (e: unknown) => console.error('[mock api] could not start', e),
      )
    : Promise.resolve();
}
