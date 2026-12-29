// Vitest entry point: the mock API intercepting fetch in the test process (msw/node).
//
//   import { useMockApi } from '../../mocks/node.ts';
//   useMockApi();                     // listen before all, reset after each, close after all
//   const res = await fetch('https://app.test/api/v1/me', { headers: { Authorization: … } });
//
// Use `// @vitest-environment node` in the test file: jsdom's AbortSignal does not mix with
// Node's fetch. Each test file has its own db; useMockApi() resets it (and the injection
// config) after every test.
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { resetMockState } from './core/index.ts';
import { handlers } from './handlers.ts';

export { authorizationFor, db, PERSONA_IDS, PERSONAS, type PersonaId } from './db/index.ts';
export { resetMockState } from './core/index.ts';

export const server = setupServer(...handlers);

export interface UseMockApiOptions {
  /** What to do with a request no handler matches (outside /api/v1). Default "error". */
  onUnhandledFrame?: 'error' | 'warn' | 'bypass';
}

export function useMockApi(opts: UseMockApiOptions = {}): typeof server {
  beforeAll(() => server.listen({ onUnhandledFrame: opts.onUnhandledFrame ?? 'error' }));
  afterEach(() => {
    server.resetHandlers();
    resetMockState();
  });
  afterAll(() => server.close());
  return server;
}
