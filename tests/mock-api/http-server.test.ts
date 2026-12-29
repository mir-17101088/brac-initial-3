// @vitest-environment node
// The mock API as a real HTTP server (mocks/server.ts, what `pnpm mock:serve` runs), with real
// sockets and fetch: the API, the control endpoints, the static app with
// its SPA fallback and cache headers, CORS for a localhost dev server, and a "network" failure
// that really drops the connection.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { resetMockState } from '../../mocks/core/index.ts';
import { startMockHttpServer } from '../../mocks/server.ts';

let app: string;
let origin: string;
let close: () => Promise<void>;
let bare: { origin: string; close: () => Promise<void> };

const staff = { Authorization: 'Bearer mock.staff' };

beforeAll(async () => {
  app = mkdtempSync(join(tmpdir(), 'brac-mock-app-'));
  mkdirSync(join(app, 'assets'));
  writeFileSync(join(app, 'index.html'), '<!doctype html><title>app</title>');
  writeFileSync(join(app, 'assets', 'index-abc123.js'), 'console.log(1)');
  writeFileSync(join(app, 'sw.js'), 'self.skipWaiting()');
  ({ origin, close } = await startMockHttpServer({ port: 0, app }));
  bare = await startMockHttpServer({ port: 0 });
});

afterAll(async () => {
  await close();
  await bare.close();
  rmSync(app, { recursive: true, force: true });
});

afterEach(() => resetMockState());

/** A raw request (fetch would normalise the path). */
function raw(path: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(`${origin}${path}`, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on('error', reject);
    req.end();
  });
}

describe('API', () => {
  it('answers the contract endpoints with the usual headers', async () => {
    const res = await fetch(`${origin}/api/v1/districts/82/guide`, {
      headers: { ...staff, 'X-Request-Id': 'req-1' },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/json');
    expect(res.headers.get('X-Request-Id')).toBe('req-1');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(((await res.json()) as { district_id: string }).district_id).toBe('82');
  });

  it('401 without a token, 404 problem for an unhandled route', async () => {
    const res = await fetch(`${origin}/api/v1/me`);
    expect(res.status).toBe(401);
    expect(res.headers.get('Content-Type')).toMatch(/^application\/problem\+json/);
    const missing = await fetch(`${origin}/api/v1/review/items`, { headers: staff });
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as { detail: string }).detail).toMatch(/No mock handler yet/);
  });

  it('PATCH with a JSON body', async () => {
    const res = await fetch(`${origin}/api/v1/me/prefs`, {
      method: 'PATCH',
      headers: { ...staff, 'Content-Type': 'application/json' },
      body: JSON.stringify({ data_saver: true }),
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { data_saver: boolean }).data_saver).toBe(true);
  });

  it('a "network" failure drops the connection', async () => {
    await expect(
      fetch(`${origin}/api/v1/atlas?__fail=network`, { headers: staff }),
    ).rejects.toThrow();
    expect((await fetch(`${origin}/api/v1/atlas`, { headers: staff })).status).toBe(200);
  });

  it('control endpoints', async () => {
    const put = await fetch(`${origin}/__mock/config`, {
      method: 'PUT',
      body: JSON.stringify({ fail: 'GET /atlas=503x1' }),
    });
    expect(put.status).toBe(200);
    const failed = await fetch(`${origin}/api/v1/atlas`, { headers: staff });
    expect(failed.status).toBe(503);
    expect(failed.headers.get('Retry-After')).toBe('1');
    expect((await fetch(`${origin}/api/v1/atlas`, { headers: staff })).status).toBe(200);
  });

  it('CORS for a localhost dev server only', async () => {
    const pre = await fetch(`${origin}/api/v1/me`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'authorization,x-request-id',
      },
    });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    expect(pre.headers.get('Access-Control-Allow-Headers')).toMatch(/Authorization/);
    const res = await fetch(`${origin}/api/v1/me`, {
      headers: { ...staff, Origin: 'http://localhost:5173' },
    });
    expect(res.headers.get('Access-Control-Expose-Headers')).toMatch(/X-Request-Id/);
    const other = await fetch(`${origin}/api/v1/me`, {
      headers: { ...staff, Origin: 'https://evil.example' },
    });
    expect(other.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});

describe('static app', () => {
  it('serves files with cache headers and the SPA fallback', async () => {
    const index = await fetch(`${origin}/`);
    expect(index.status).toBe(200);
    expect(index.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(index.headers.get('Cache-Control')).toBe('no-cache');
    const route = await fetch(`${origin}/districts/rajbari`, { headers: { Accept: 'text/html' } });
    expect(route.status).toBe(200);
    expect(await route.text()).toContain('<title>app</title>');
    const asset = await fetch(`${origin}/assets/index-abc123.js`);
    expect(asset.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(asset.headers.get('Content-Type')).toBe('text/javascript; charset=utf-8');
    const sw = await fetch(`${origin}/sw.js`);
    expect(sw.headers.get('Cache-Control')).toBe('no-cache');
    const etag = sw.headers.get('ETag') ?? '';
    expect((await fetch(`${origin}/sw.js`, { headers: { 'If-None-Match': etag } })).status).toBe(
      304,
    );
    expect((await fetch(`${origin}/missing.png`)).status).toBe(404);
    expect((await fetch(`${origin}/`, { method: 'POST' })).status).toBe(405);
  });

  it('never serves files outside the app directory', async () => {
    expect(await raw('/..%2fpackage.json')).toBe(404);
    expect(await raw('/%2e%2e/%2e%2e/package.json')).not.toBe(200);
  });

  it('without --app, only the mock API', async () => {
    expect((await fetch(`${bare.origin}/`)).status).toBe(404);
    expect((await fetch(`${bare.origin}/api/v1/atlas`, { headers: staff })).status).toBe(200);
  });
});
