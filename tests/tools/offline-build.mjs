#!/usr/bin/env node
// Builds for tests/tools/offline.py, one per call:
//   node tests/tools/offline-build.mjs <folder> [--demo] [--next] [--off]
// --demo answers inside the page (as `pnpm build:demo`), otherwise the API is asked over the network.
// --next is "a new version": the same app with one changed file. --off is VITE_OFFLINE=0.
import { parseArgs } from 'node:util';
import { build } from 'vite';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    demo: { type: 'boolean', default: false },
    next: { type: 'boolean', default: false },
    off: { type: 'boolean', default: false },
  },
});
Object.assign(process.env, {
  VITE_AUTH_ADAPTER: 'mock',
  VITE_API_MODE: values.demo ? 'mock' : '',
  VITE_GUEST: values.demo ? '1' : '',
  VITE_OFFLINE: values.off ? '0' : '',
});

const WAS = '<Title>আজ কোথায় যাবেন?</Title>';
let changed = false;
await build({
  logLevel: 'warn',
  build: { outDir: positionals[0], emptyOutDir: true, sourcemap: false },
  plugins: [
    {
      name: 'next-version',
      enforce: 'pre',
      transform(code, id) {
        if (!values.next || !id.endsWith('/home/HomePage.tsx') || !code.includes(WAS)) return null;
        changed = true;
        return code.replace(WAS, '<Title>আজ কোথায় যাবেন? নতুন</Title>');
      },
    },
  ],
});
if (values.next && !changed) throw new Error('The line to change is not in HomePage.tsx any more');
