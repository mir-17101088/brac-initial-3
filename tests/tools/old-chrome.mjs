#!/usr/bin/env node
// Opens the main screens in Chromium 87, about as old as our colleagues' phones get, and prints
// script errors. The demo must be running (`pnpm demo`).
//
//   node tests/tools/old-chrome.mjs <path to chrome.exe 87> [--base http://localhost:8090] [--shots folder]
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const args = process.argv.slice(2);
const flag = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const base = flag('--base') ?? 'http://localhost:8090';
const shots = flag('--shots');
const browser = await puppeteer.launch({ executablePath: args[0], headless: true });
console.log(await browser.version());
const page = await browser.newPage();
await page.setViewport({
  width: 360,
  height: 640,
  deviceScaleFactor: 1.5,
  isMobile: true,
  hasTouch: true,
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const SCREENS = {
  home: '/',
  game: '/play/today',
  dash: '/play/dash',
  far: '/play/far',
  journey: '/route/rajbari/dhaka',
  district: '/d/rajbari',
  offices: '/d/dhaka/offices',
  map: '/map',
  find: '/find',
  me: '/me',
  contribute: '/contribute',
  hub: '/play',
  quiz: '/play/quiz',
  week: '/play/week',
  upazila: '/d/tangail/u/basail',
  centre: '/o/1000',
  brac: '/brac',
  topic: '/brac/health',
  stories: '/stories/rajbari',
  share: '/share/rajbari',
  visit: '/me/rajbari',
  signup: '/signup',
  signin: '/signin',
  account: '/account',
  unknown: '/no-such-page',
};
let bad = 0;
for (const [name, path] of Object.entries(SCREENS)) {
  errors.length = 0;
  await page.goto(base + path, { waitUntil: 'load' });
  await page.waitForSelector('main h1', { timeout: 30000 }).catch(() => errors.push('no heading'));
  await new Promise((r) => setTimeout(r, 4000));
  const wide = await page.evaluate(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );
  if (wide > 0) errors.push(`${wide}px too wide`);
  if (shots) await page.screenshot({ path: join(shots, `old-${name}.png`) });
  console.log(
    errors.length ? `  FAIL  ${name}: ${errors.join(' | ').slice(0, 300)}` : `  ok    ${name}`,
  );
  bad += errors.length ? 1 : 0;
}
await browser.close();
process.exit(bad ? 1 : 0);
