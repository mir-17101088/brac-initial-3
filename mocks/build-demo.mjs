#!/usr/bin/env node
// `pnpm build:demo`: the demo as plain files in dist/web, with the sample answers built in, for a
// static host such as Vercel (vercel.json runs this). Each visitor's visits and games stay in
// their own browser. Not for the real app: that is `pnpm build`.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const { status } = spawnSync(
  process.execPath,
  [
    'node_modules/vite/bin/vite.js',
    'build',
    '--outDir',
    'dist/web',
    '--sourcemap',
    'false',
    '--logLevel',
    'warn',
  ],
  {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    stdio: 'inherit',
    env: { ...process.env, VITE_API_MODE: 'mock', VITE_AUTH_ADAPTER: 'mock', VITE_GUEST: '1' },
  },
);
process.exit(status ?? 1);
