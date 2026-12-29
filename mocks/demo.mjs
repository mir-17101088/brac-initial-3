#!/usr/bin/env node
// `pnpm demo [--port 8090] [--rebuild] [--open]`
//
// The whole demo from one address: builds the app with the mock sign-in, then serves it together
// with the mock API on every network interface, so that a phone on the same Wi-Fi can open it too.
// Everyone who opens it shares one demo user: visits and today's game live in this process and
// are gone when it stops.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = 'dist/demo';
/** Written after a good demo build, so that another kind of build in the same folder isn't mistaken for one. */
const MARK = 'built-for-demo.txt';
const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '8090' },
    rebuild: { type: 'boolean', default: false },
    open: { type: 'boolean', default: false },
  },
});

const run = (args, env = {}) =>
  spawn(process.execPath, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });

/** Newest change under a file or folder. */
function newest(path) {
  const s = statSync(path);
  if (!s.isDirectory()) return s.mtimeMs;
  return Math.max(s.mtimeMs, ...readdirSync(path).map((f) => newest(join(path, f))));
}
function stale() {
  const built = join(ROOT, OUT, MARK);
  if (values.rebuild || !existsSync(built)) return true;
  const at = statSync(built).mtimeMs;
  return ['src', 'public', 'index.html', 'vite.config.ts', 'package.json'].some(
    (p) => newest(join(ROOT, p)) > at,
  );
}

if (stale()) {
  console.log('Building the demo. This takes a minute or two the first time.');
  const code = await new Promise((done) =>
    run(['node_modules/vite/bin/vite.js', 'build', '--outDir', OUT, '--logLevel', 'warn'], {
      VITE_AUTH_ADAPTER: 'mock',
      VITE_API_MODE: '',
    }).on('exit', done),
  );
  if (code) process.exit(code);
  writeFileSync(join(ROOT, OUT, MARK), new Date().toISOString());
}

const server = run(['mocks/serve.mjs', '--app', OUT, '--host', '0.0.0.0', '--port', values.port]);
server.on('exit', (code) => process.exit(code ?? 0));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => server.kill());

// Say where it is once it answers.
const here = `http://localhost:${values.port}/`;
for (let i = 0; i < 120; i++) {
  await new Promise((r) => setTimeout(r, 500));
  if (
    await fetch(`${here}api/v1/atlas`, { headers: { Authorization: 'Bearer mock.staff' } }).then(
      (r) => r.ok,
      () => false,
    )
  )
    break;
}
const lan = Object.values(networkInterfaces())
  .flat()
  .filter((n) => n && n.family === 'IPv4' && !n.internal)
  .map((n) => `http://${n.address}:${values.port}/`);
console.log(
  `\nThe demo is ready.\n  On this computer:        ${here}\n  On a phone, same Wi-Fi:  ${lan.join('  or  ') || 'no network found'}\n  To stop it: press Ctrl+C or close this window.\n`,
);
if (values.open)
  spawn('cmd', ['/c', 'start', '', here], { stdio: 'ignore', detached: true }).unref();
