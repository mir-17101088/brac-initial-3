// Downloads Chromium 87 (r809590) through @puppeteer/browsers, which fetches only from
// Google's official Chromium snapshot storage:
//   https://storage.googleapis.com/chromium-browser-snapshots/<Platform>/809590/
// (~161 MB zip on Windows, ~136 MB on Linux). Chrome for Testing starts at 113, so the
// snapshot bucket is the only official source for 87.
import { Browser, install } from '@puppeteer/browsers';
import { BUILD_ID, CACHE_DIR, platform } from './chromium87.mjs';

const installed = await install({
  browser: Browser.CHROMIUM,
  buildId: BUILD_ID,
  cacheDir: CACHE_DIR,
  platform: platform(),
  downloadProgressCallback: 'default',
});
console.log(`smoke87: Chromium ${BUILD_ID} ready at ${installed.executablePath}`);
