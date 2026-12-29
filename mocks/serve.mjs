#!/usr/bin/env node
// `pnpm mock:serve [--port 9090] [--host 127.0.0.1] [--app dist] [--log]`
//
// Runs mocks/server.ts as a real HTTP server. The mock code uses Vite features
// (import.meta.glob, JSON imports), so it is loaded through Vite's SSR module loader with no
// project config (no React or legacy plugins needed for server code). Env at start, in the
// mocks/core/inject.ts syntax: MOCK_DELAY, MOCK_FAIL, MOCK_FAIL_RATE; MOCK_PORT, MOCK_HOST.
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createServer as createViteServer } from 'vite';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const { values } = parseArgs({
  options: {
    port: { type: 'string', default: process.env.MOCK_PORT ?? '9090' },
    host: { type: 'string', default: process.env.MOCK_HOST ?? '127.0.0.1' },
    app: { type: 'string' },
    log: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (values.help) {
  console.log(
    'Usage: pnpm mock:serve [--port 9090] [--host 127.0.0.1] [--app dist] [--log]\n' +
      'Env: MOCK_DELAY (800 | 300-1500 | real), MOCK_FAIL ("GET /me=503x2; /atlas=network"),\n' +
      '     MOCK_FAIL_RATE (0-1), MOCK_PORT, MOCK_HOST. More: mocks/README.md.',
  );
  process.exit(0);
}

const port = Number(values.port);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error(`mock:serve: bad --port ${values.port}`);
  process.exit(1);
}

const vite = await createViteServer({
  root: ROOT,
  configFile: false,
  envFile: false,
  logLevel: 'warn',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});

let started;
try {
  const { startMockHttpServer } = await vite.ssrLoadModule('/mocks/server.ts');
  const { FEATURES } = await vite.ssrLoadModule('/mocks/handlers.ts');
  const inject = {
    ...(process.env.MOCK_DELAY !== undefined ? { delay: process.env.MOCK_DELAY } : {}),
    ...(process.env.MOCK_FAIL !== undefined ? { fail: process.env.MOCK_FAIL } : {}),
    ...(process.env.MOCK_FAIL_RATE !== undefined ? { failRate: process.env.MOCK_FAIL_RATE } : {}),
  };
  started = await startMockHttpServer({
    port,
    host: values.host,
    app: values.app ?? null,
    inject,
    log: values.log,
  });
  console.log(
    `Mock API on ${started.origin}/api/v1` +
      (values.app ? ` with the app from ${values.app} at ${started.origin}/` : '') +
      `\n  feature handlers: ${FEATURES.length ? FEATURES.join(', ') : 'none yet'}` +
      `\n  personas: curl -H "Authorization: Bearer mock.staff" ${started.origin}/api/v1/me` +
      `\n  controls: ${started.origin}/__mock`,
  );
} catch (e) {
  console.error(`mock:serve: ${e instanceof Error ? e.message : String(e)}`);
  await vite.close();
  process.exit(1);
}

const stop = async () => {
  await started.close();
  await vite.close();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
