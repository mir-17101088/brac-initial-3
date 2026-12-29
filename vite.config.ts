import legacy from '@vitejs/plugin-legacy';
import react from '@vitejs/plugin-react';
import { msw } from 'msw/vite';
import { loadEnv, type ProxyOptions } from 'vite';
import { defineConfig } from 'vitest/config';
import { offline } from './scripts/offline.ts';

// One browser floor for JS, CSS and lint (ARCHITECTURE §1). Keep in step with
// "browserslist" in package.json, which ESLint compat, Stylelint and the legacy
// plugin's polyfill detection read.
const FLOOR = 84;

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // VITE_API_MODE=mock in dev: serve MSW's worker script for the in-browser mock API
  // (mocks/browser.ts). A demo build answers inside the page and needs no worker.
  const mockApi = env.VITE_API_MODE === 'mock' && command === 'serve';
  // API_PROXY=http://localhost:9090: send /api and /__mock to another server (the
  // mock HTTP server from `pnpm mock:serve`, or a staging API) from `pnpm dev` and `pnpm preview`.
  const proxyTarget = env.API_PROXY?.trim();
  const proxy: Record<string, ProxyOptions> | undefined = proxyTarget
    ? Object.fromEntries(
        ['/api', '/__mock'].map((p) => [p, { target: proxyTarget, changeOrigin: true }]),
      )
    : undefined;

  return {
    plugins: [
      react(),
      // Modern-only mode: no SystemJS legacy build, just a usage-based core-js
      // polyfill chunk for APIs the bundle (dependencies included) uses but
      // Chrome 84 lacks.
      legacy({
        renderLegacyChunks: false,
        modernTargets: `chrome >= ${FLOOR}, and_chr >= ${FLOOR}`,
        modernPolyfills: true,
      }),
      ...(mockApi ? [msw({ mode: 'worker-only' })] : []),
      // No worker in dev: it would answer with yesterday's files.
      ...(command === 'build'
        ? offline({ on: env.VITE_OFFLINE !== '0', target: `chrome${FLOOR}` })
        : []),
    ],
    css: {
      // Lightning CSS lowers nesting, inset, media-range syntax and prefixes to the floor.
      transformer: 'lightningcss',
      lightningcss: {
        targets: { chrome: FLOOR << 16 },
      },
    },
    build: {
      // build.target is not set here: plugin-legacy derives it from modernTargets
      // (= ['chrome84']) and warns if both are set.
      cssTarget: `chrome${FLOOR}`,
      cssMinify: 'lightningcss',
      // Maps are written, for reading an error report, but not linked from the bundle.
      sourcemap: 'hidden',
      rollupOptions: {
        output: {
          // The sample answers of a demo build lie apart, so that the worker (src/sw) doesn't fetch
          // all 64 districts ahead.
          chunkFileNames: ({ moduleIds }) =>
            moduleIds.length && moduleIds.every((id) => id.includes('/mocks/'))
              ? 'assets/sample/[name]-[hash].js'
              : 'assets/[name]-[hash].js',
        },
      },
    },
    server: proxy ? { proxy } : {},
    preview: proxy ? { proxy } : {},
    test: {
      environment: 'jsdom',
      include: [
        'src/**/*.test.{ts,tsx}',
        'mocks/**/*.test.ts',
        'tests/contract/**/*.test.ts',
        'tests/mock-api/**/*.test.ts',
        'data-pipeline/**/*.test.ts',
      ],
      restoreMocks: true,
    },
  };
});
