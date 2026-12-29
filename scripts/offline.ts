// The service worker (src/sw) as part of a build: /sw.js, with the list of that build's files in it.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PluginOption } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export interface OfflineOptions {
  /** False (VITE_OFFLINE=0): a worker that removes itself and all it stored. */
  on: boolean;
  /** The oldest browser, as esbuild writes it. */
  target: string;
}

export function offline({ on, target }: OfflineOptions): PluginOption[] {
  let out = '';
  /** The browser compares it with what it downloads. */
  const checksum = (file: string) =>
    `sha256-${createHash('sha256')
      .update(readFileSync(resolve(out, file)))
      .digest('base64')}`;
  return [
    {
      name: 'offline:out-dir',
      configResolved(config) {
        out = resolve(config.root, config.build.outDir);
      },
    },
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src/sw',
      filename: 'sw.ts',
      // src/app/offline puts it on the phone once the page is idle, and there is no "install" banner.
      injectRegister: false,
      manifest: false,
      injectManifest: {
        rollupFormat: 'iife', // Chrome 84 knows no workers made of modules
        target,
        sourcemap: false,
        injectionPoint: on ? 'self.__WB_MANIFEST' : undefined,
        globPatterns: ['index.html', 'assets/**/*.{js,css}', 'fonts/*.woff2', 'geo/*.json'],
        // Without a limit of its own the plugin leaves big files out and only warns.
        maximumFileSizeToCacheInBytes: 16 * 1024 * 1024,
        manifestTransforms: [
          (files) => ({
            // Sorted: the same files make the same worker, and nobody gets an "update" without a change.
            manifest: files
              .sort((a, b) => (a.url < b.url ? -1 : 1))
              .map((f) => ({
                ...f,
                // In assets/ the name carries a hash already.
                revision: f.url.startsWith('assets/') ? null : checksum(f.url),
              })),
            warnings: [],
          }),
        ],
      },
    }),
  ];
}
