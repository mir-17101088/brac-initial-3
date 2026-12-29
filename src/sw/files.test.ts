import { describe, expect, it } from 'vitest';
import { CONTENT, PHOTOS } from '../lib/offline/stores.ts';
import { fingerprint, isFile, isStorable, stem } from './files.ts';

const answer = (type: string, more: Partial<Response> = {}, headers: Record<string, string> = {}) =>
  ({
    status: 200,
    type: 'basic',
    redirected: false,
    headers: new Headers({ 'Content-Type': type, ...headers }),
    ...more,
  }) as Response;

it('knows the same file in another build', () => {
  expect(stem('/assets/MapPage-7f0-ts3w.js')).toBe('/assets/MapPage.js');
  expect(stem('/assets/index-DWAgfnG6.css')).toBe('/assets/index.css');
  expect(stem('/fonts/anek-bangla.woff2')).toBe('/fonts/anek-bangla.woff2');
  expect(stem('/geo/travel.json')).toBe('/geo/travel.json');
});

it('tells two builds apart', () => {
  expect(fingerprint('a-1.js b-1.js')).toBe(fingerprint('a-1.js b-1.js'));
  expect(fingerprint('a-1.js b-1.js')).not.toBe(fingerprint('a-1.js b-2.js'));
});

describe('what may be stored', () => {
  it('takes a good answer of the right kind', () => {
    expect(isStorable(answer('application/json'), CONTENT)).toBe(true);
    expect(isStorable(answer('application/json', { type: 'cors' }), CONTENT)).toBe(true);
    expect(isStorable(answer('image/webp'), PHOTOS)).toBe(true);
  });

  it('refuses errors, answers it cannot look into, and a sign-in page in place of data', () => {
    for (const status of [0, 206, 304, 401, 404, 500, 503])
      expect(isStorable(answer('application/json', { status }), CONTENT), `${status}`).toBe(false);
    expect(isStorable(answer('image/webp', { type: 'opaque', status: 0 }), PHOTOS)).toBe(false);
    expect(isStorable(answer('application/json', { redirected: true }), CONTENT)).toBe(false);
    expect(isStorable(answer('text/html'), CONTENT)).toBe(false);
    expect(isStorable(answer('text/html'), PHOTOS)).toBe(false);
  });

  it('respects a server that says no', () => {
    const no = answer('application/json', {}, { 'Cache-Control': 'private, no-store' });
    expect(isStorable(no, CONTENT)).toBe(false);
  });

  it('does not take index.html for a script', () => {
    expect(isFile(answer('text/javascript; charset=utf-8'), '/assets/a.js')).toBe(true);
    expect(isFile(answer('text/html'), '/assets/a.js')).toBe(false);
    expect(isFile(answer('text/html'), '/assets/a.css')).toBe(false);
    expect(isFile(answer('font/woff2'), '/fonts/a.woff2')).toBe(true);
  });
});
