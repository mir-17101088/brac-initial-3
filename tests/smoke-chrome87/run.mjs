// Chromium 87 smoke test. Serves the production build, opens every
// route in routes.json in Chromium 87 driven by puppeteer-core 5.4.x, and exits 1 on any
// console error, uncaught exception (a SyntaxError from unsupported syntax lands here),
// failed request, HTTP error or missing expected element.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import puppeteer from 'puppeteer-core';
import { EXPECTED_MAJOR, executablePath } from './chromium87.mjs';

const distArg = process.argv.indexOf('--dist');
const DIST = resolve(distArg > -1 ? process.argv[distArg + 1] : 'dist');
const ROUTES = JSON.parse(readFileSync(new URL('./routes.json', import.meta.url), 'utf8'));
const NAV_TIMEOUT_MS = 30_000;

if (!existsSync(join(DIST, 'index.html'))) {
  console.error(`smoke87: ${DIST}${sep}index.html not found. Run \`pnpm build\` first.`);
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

// Static server with SPA fallback: unknown extension-less paths get index.html.
const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let file = resolve(DIST, `.${decodeURIComponent(url.pathname)}`);
  if (file !== DIST && !file.startsWith(DIST + sep)) {
    res.writeHead(403).end();
    return;
  }
  if (!existsSync(file) || statSync(file).isDirectory()) {
    if (extname(url.pathname)) {
      res.writeHead(404).end();
      return;
    }
    file = join(DIST, 'index.html');
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({
  executablePath: executablePath(),
  headless: true,
  // Ubuntu 24.04 CI blocks the unprivileged user namespaces Chromium's sandbox needs.
  // Only our own build on 127.0.0.1 is loaded.
  args: process.platform === 'linux' ? ['--no-sandbox'] : [],
});

let failures = 0;
try {
  const version = await browser.version();
  const major = Number(/\/(\d+)\./.exec(version)?.[1]);
  console.log(`smoke87: ${version}, serving ${DIST}`);
  if (major !== EXPECTED_MAJOR) {
    throw new Error(`expected Chromium ${EXPECTED_MAJOR}, got ${version}`);
  }

  for (const route of ROUTES) {
    const problems = [];
    const page = await browser.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') problems.push(`console.error: ${msg.text()}`);
    });
    page.on('pageerror', (err) => problems.push(`uncaught: ${err.message}`));
    page.on('requestfailed', (req) =>
      problems.push(`request failed: ${req.url()} (${req.failure()?.errorText ?? '?'})`),
    );
    page.on('response', (r) => {
      if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`);
    });

    try {
      await page.goto(origin + route.path, { waitUntil: 'networkidle0', timeout: NAV_TIMEOUT_MS });
      if (route.expect && !(await page.$(route.expect))) {
        problems.push(`expected element "${route.expect}" not rendered`);
      }
    } catch (err) {
      problems.push(`navigation: ${err instanceof Error ? err.message : String(err)}`);
    }
    await page.close();

    if (problems.length) {
      failures += 1;
      console.error(`FAIL ${route.path}\n  ${problems.join('\n  ')}`);
    } else {
      console.log(`ok   ${route.path}`);
    }
  }
} catch (err) {
  failures += 1;
  console.error(`smoke87: ${err instanceof Error ? err.message : String(err)}`);
} finally {
  await browser.close();
  server.close();
}

if (failures) {
  console.error(`smoke87: ${failures} failing route(s).`);
  process.exit(1);
}
console.log(`smoke87: all ${ROUTES.length} route(s) clean in Chromium ${EXPECTED_MAJOR}.`);
