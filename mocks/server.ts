// HTTP entry point: the mock API as a real server, for e2e and offline tests, the BRAC demo
// (the built app and the API on one origin, so the app's own service worker works) and the
// backend team (curl the reference behaviour). Run it with `pnpm mock:serve` (mocks/serve.mjs
// loads this file through Vite, like every other mock entry point). Node only: the one file in
// mocks/ that may use node:* (type-checked by tsconfig.node.json).
//
// Routing: /api/* and /__mock* go to the MSW handlers (msw's getResponse, the
// same handlers the browser worker and Vitest use). With `app`, everything else is a static
// file from that directory with the SPA fallback to index.html. A forced "network" failure
// drops the connection, as a real network would.
import { readFile, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { getResponse } from 'msw';
import { parseInjectSettings, setInjectConfig } from './core/inject.ts';
import { handlers } from './handlers.ts';

export interface MockHttpServerOptions {
  /** A built app directory (dist/) to serve next to the API, with the SPA fallback. */
  app?: string | null;
  /** Injection at start, in the mocks/core/inject.ts syntax (env MOCK_DELAY, MOCK_FAIL, MOCK_FAIL_RATE). */
  inject?: { delay?: string; fail?: string; failRate?: string };
  /** One log line per request. */
  log?: boolean;
}

const MOCK_PATH = /^\/(?:api\/|__mock(?:\/|$))/;

/** On every response: this is never a public site. */
const COMMON: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

const TYPES: Record<string, string> = {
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
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.pdf': 'application/pdf',
};

const EXPOSE = 'X-Request-Id, ETag, Retry-After';

/**
 * CORS for a dev server on another localhost port calling this one directly
 * (VITE_API_BASE_URL=http://localhost:9090/api/v1). Other origins get no CORS headers.
 */
function corsHeaders(origin: string | undefined): Record<string, string> | null {
  if (!origin || !/^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin)) {
    return null;
  }
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Expose-Headers': EXPOSE,
    Vary: 'Origin',
  };
}

async function toRequest(req: IncomingMessage): Promise<Request> {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const headers = new Headers();
  for (const [name, values] of Object.entries(req.headersDistinct)) {
    for (const v of values ?? []) headers.append(name, v);
  }
  const method = (req.method ?? 'GET').toUpperCase();
  let body: Uint8Array<ArrayBuffer> | null = null;
  if (method !== 'GET' && method !== 'HEAD') {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    body = Uint8Array.from(Buffer.concat(chunks));
  }
  return new Request(url, { method, headers, body: body && body.length ? body : null });
}

async function send(
  res: ServerResponse,
  response: Response,
  extra: Record<string, string>,
  head: boolean,
): Promise<void> {
  res.statusCode = response.status;
  response.headers.forEach((value, name) => res.appendHeader(name, value));
  for (const [name, value] of Object.entries(extra)) {
    if (!res.hasHeader(name)) res.setHeader(name, value);
  }
  const body = response.body ? Buffer.from(await response.arrayBuffer()) : null;
  if (body && !res.hasHeader('Content-Length')) res.setHeader('Content-Length', body.length);
  res.end(head ? undefined : body);
}

function plain(status: number, text: string, extra: Record<string, string> = {}): Response {
  return new Response(text, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

/** A static file from `root`, the SPA fallback, or a 404/405. */
async function staticResponse(root: string, request: Request): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return plain(405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
  }
  const url = new URL(request.url);
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return plain(400, 'Bad Request');
  }
  let file = resolve(root, `.${path}`);
  if (file !== root && !file.startsWith(root + sep)) return plain(404, 'Not Found');

  const isFile = async (p: string) => {
    try {
      return (await stat(p)).isFile() ? p : null;
    } catch {
      return null;
    }
  };
  let found = (await isFile(file)) ?? (await isFile(join(file, 'index.html')));
  // SPA fallback: an app route (no file extension, or a page navigation) gets index.html.
  const accept = request.headers.get('Accept') ?? '';
  if (!found && (extname(path) === '' || accept.includes('text/html'))) {
    found = await isFile(join(root, 'index.html'));
  }
  if (!found) return plain(404, 'Not Found');
  file = found;

  const info = await stat(file);
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  const rel = file.slice(root.length).split(sep).join('/');
  const headers: Record<string, string> = {
    'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    // Hashed build output never changes; everything else (index.html, the service workers,
    // the manifest, fonts) revalidates.
    'Cache-Control': rel.startsWith('/assets/')
      ? 'public, max-age=31536000, immutable'
      : 'no-cache',
    ETag: etag,
  };
  if (request.headers.get('If-None-Match') === etag)
    return new Response(null, { status: 304, headers });
  return new Response(await readFile(file), { headers });
}

/** The mock API (and optionally the built app) as a Node HTTP server. Call listen() on it. */
export function createMockHttpServer(opts: MockHttpServerOptions = {}): Server {
  if (opts.inject) setInjectConfig(parseInjectSettings(opts.inject));
  const root = opts.app ? resolve(opts.app) : null;

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    const request = await toRequest(req);
    const url = new URL(request.url);
    const cors = corsHeaders(req.headers.origin);
    const extra = { ...COMMON, ...cors };
    const head = request.method === 'HEAD';

    if (request.method === 'OPTIONS' && cors) {
      res.writeHead(204, {
        ...extra,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE',
        'Access-Control-Allow-Headers':
          'Authorization, Content-Type, Accept-Language, X-Request-Id, Idempotency-Key, X-CSRF-Token, If-None-Match, X-Mock-Delay, X-Mock-Fail',
        'Access-Control-Max-Age': '600',
      });
      res.end();
      return;
    }

    let response: Response | undefined;
    if (MOCK_PATH.test(url.pathname) || !root) {
      response = await getResponse(handlers, request, { baseUrl: url.origin });
      if (response?.type === 'error') {
        // Injected "network" failure: no response at all.
        req.socket.destroy();
        if (opts.log) console.log(`${request.method} ${url.pathname}${url.search} → (dropped)`);
        return;
      }
    }
    response ??= root ? await staticResponse(root, request) : plain(404, 'Not Found');
    if (opts.log)
      console.log(`${request.method} ${url.pathname}${url.search} → ${response.status}`);
    await send(res, response, extra, head);
  };

  return createServer((req, res) => {
    handle(req, res).catch((e: unknown) => {
      console.error('[mock api] server error:', e);
      if (res.headersSent) res.destroy();
      else {
        res.statusCode = 500;
        res.end('Internal Server Error');
      }
    });
  });
}

/** Starts a server and resolves with its base URL (port 0 picks a free port). */
export function startMockHttpServer(
  opts: MockHttpServerOptions & { port?: number; host?: string } = {},
): Promise<{ server: Server; origin: string; close: () => Promise<void> }> {
  const server = createMockHttpServer(opts);
  return new Promise((resolveStart, reject) => {
    server.once('error', reject);
    server.listen(opts.port ?? 9090, opts.host ?? '127.0.0.1', () => {
      const { address, port } = server.address() as AddressInfo;
      const host = address.includes(':') ? `[${address}]` : address;
      resolveStart({
        server,
        origin: `http://${host}:${port}`,
        close: () =>
          new Promise<void>((done) => {
            server.closeAllConnections();
            server.close(() => done());
          }),
      });
    });
  });
}
