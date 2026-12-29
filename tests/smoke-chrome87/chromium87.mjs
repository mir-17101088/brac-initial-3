// Where the Chromium 87 smoke browser comes from. Shared by install.mjs and run.mjs.
import { Browser, computeExecutablePath, detectBrowserPlatform } from '@puppeteer/browsers';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** r809590 = Chromium 87.0.4272.0, the revision Puppeteer 5.4.x was built against. */
export const BUILD_ID = '809590';
export const EXPECTED_MAJOR = 87;
export const CACHE_DIR = fileURLToPath(new URL('../../.cache/smoke-chrome87', import.meta.url));

export function platform() {
  const p = detectBrowserPlatform();
  if (!p) throw new Error('smoke87: unsupported OS/CPU for Chromium snapshots.');
  return p;
}

/** CHROME87_PATH overrides the download (README.md). */
export function executablePath() {
  const manual = process.env['CHROME87_PATH'];
  if (manual) return manual;
  const path = computeExecutablePath({
    browser: Browser.CHROMIUM,
    buildId: BUILD_ID,
    cacheDir: CACHE_DIR,
    platform: platform(),
  });
  if (!existsSync(path)) {
    throw new Error(
      `smoke87: Chromium ${EXPECTED_MAJOR} not found at ${path}.\n` +
        'Run `pnpm smoke87:install`, or set CHROME87_PATH (tests/smoke-chrome87/README.md).',
    );
  }
  return path;
}
