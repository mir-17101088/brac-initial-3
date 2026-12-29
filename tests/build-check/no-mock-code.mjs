#!/usr/bin/env node
// Production-build check, run by `pnpm build` after `vite build`:
// no mock code in dist/.
//
// - The mock API (MSW, mocks/): src/app/mock-api.ts imports it only when VITE_API_MODE=mock,
//   and vite.config.ts emits MSW's worker only then. Otherwise no MSW runtime, no worker
//   script and no mock handler code may reach dist/.
// - The mock auth adapter (src/auth/adapters/mock.ts): only with VITE_AUTH_ADAPTER=mock.
//
// Demo builds set those variables on purpose; each part of the check is skipped then. Setting
// one in .env.production instead fails the build, as it should.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DIST = 'dist';

const CHECKS = [
  {
    what: 'the mock API (MSW)',
    skip: process.env.VITE_API_MODE === 'mock',
    files: ['mockServiceWorker.js'],
    // MSW's browser runtime and worker protocol, and our handlers and control endpoints.
    strings: [
      'mockServiceWorker',
      'MOCK_ACTIVATE',
      'INTEGRITY_CHECK_REQUEST',
      'X-Mock-Fail',
      '__mock/',
      'no mock handler yet',
    ],
  },
  {
    what: 'the mock auth adapter',
    skip: process.env.VITE_AUTH_ADAPTER === 'mock',
    files: [],
    strings: ['bd.mock.session'],
  },
];

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('no-mock-code: dist/index.html not found. Run `vite build` first.');
  process.exit(1);
}

/** Every .js and .html file under dist/, recursively. */
function textFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return textFiles(p);
    return /\.(?:js|mjs|html)$/.test(e.name) ? [p] : [];
  });
}

const files = textFiles(DIST);
const texts = files.map((f) => [f, readFileSync(f, 'utf8')]);
const leaks = [];
for (const check of CHECKS) {
  if (check.skip) {
    console.log(`no-mock-code: demo build, ${check.what} allowed`);
    continue;
  }
  for (const f of check.files) {
    if (existsSync(join(DIST, f))) leaks.push(`${check.what}: ${join(DIST, f)} exists`);
  }
  for (const [file, text] of texts) {
    for (const s of check.strings)
      if (text.includes(s)) leaks.push(`${check.what}: ${file}: "${s}"`);
  }
}
if (leaks.length) {
  console.error(
    `no-mock-code: mock code reached the production build:\n  ${leaks.join('\n  ')}\n` +
      'Keep mocks behind VITE_API_MODE=mock (src/app/mock-api.ts) and the mock auth adapter ' +
      'behind VITE_AUTH_ADAPTER=mock (src/auth/load.ts).',
  );
  process.exit(1);
}
console.log(`no-mock-code: ${files.length} files clean`);
