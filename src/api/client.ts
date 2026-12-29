// The ApiClient: the only `fetch` caller in the app. openapi-fetch gives the
// typed paths; the fetch layer below adds headers, timeouts, retries and the 401 renew.
import createClient, {
  type Client,
  type ClientPathsWithMethod,
  type FetchResponse,
  type MaybeOptionalInit,
  type Middleware,
} from 'openapi-fetch';
import { getLang as i18nGetLang, type Lang } from '../i18n/index.ts';
import type { ApiAuth } from './auth.ts';
import { ApiError, errorFromResponse, errorFromThrown, parseRetryAfter } from './errors.ts';
import type { paths } from './generated/schema.d.ts';
import { uuidv4 } from './uuid.ts';

export interface ApiClientOptions {
  /** VITE_API_BASE_URL; default "/api/v1" (same origin). */
  baseUrl?: string;
  auth?: ApiAuth;
  /** UI language for Accept-Language; default F6's getLang(). */
  getLang?: () => Lang;
  /** Default: navigator.onLine. Retries are never spent while offline. */
  isOnline?: () => boolean;
  /** Per attempt, response body included. Default 15 s for reads, 60 s for writes. */
  timeouts?: { readMs?: number; writeMs?: number };
  /** Backoff before each retry; its length is the retry count. Default [1000, 3000]. */
  retryDelaysMs?: readonly number[];
  /** ± share of each delay. Default 0.3. */
  jitter?: number;
  /** Retry-After is honoured up to this many seconds. Default 30. */
  maxRetryAfterS?: number;
  /** Test seams. */
  fetch?: (request: Request) => Promise<Response>;
  random?: () => number;
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
}

// ---- Types for the throwing methods (mirrors openapi-fetch's ClientMethod) -------------------
type HttpMethod = 'get' | 'put' | 'post' | 'delete' | 'patch';
type RequiredKeysOfHelper<T> = { [K in keyof T]: object extends Pick<T, K> ? never : K }[keyof T];
type RequiredKeysOf<T> =
  RequiredKeysOfHelper<T> extends undefined ? never : RequiredKeysOfHelper<T>;
type InitParam<I> =
  RequiredKeysOf<I> extends never
    ? [(I & { [key: string]: unknown })?]
    : [I & { [key: string]: unknown }];
type Media = `${string}/${string}`;
type DataOf<T> = [T] extends [never] ? undefined : Exclude<T, undefined>;
export type ApiPath<M extends HttpMethod> = ClientPathsWithMethod<Client<paths>, M>;
type DataMethod<M extends HttpMethod> = <
  P extends ApiPath<M>,
  I extends MaybeOptionalInit<paths[P], M>,
>(
  path: P,
  ...init: InitParam<I>
) => Promise<DataOf<FetchResponse<NonNullable<paths[P][M]>, I, Media>['data']>>;

/** The 2xx body of an operation, e.g. `ApiData<'get', '/me'>`. */
export type ApiData<M extends HttpMethod, P extends ApiPath<M>> = DataOf<
  FetchResponse<NonNullable<paths[P][M]>, object, Media>['data']
>;

export interface ApiClient {
  /** Resolve with the 2xx body (undefined for 204); reject with ApiError. Use these. */
  get: DataMethod<'get'>;
  post: DataMethod<'post'>;
  put: DataMethod<'put'>;
  patch: DataMethod<'patch'>;
  delete: DataMethod<'delete'>;
  /**
   * The openapi-fetch client on the same fetch layer, for the rare call that needs the raw
   * Response. It returns `{error}` for HTTP errors instead of throwing (network failures,
   * timeouts and aborts still throw ApiError).
   */
  raw: Client<paths>;
}

const READS = new Set(['GET', 'HEAD', 'OPTIONS']);
const IDEMPOTENT = new Set(['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE']);
const RETRY_STATUS = new Set([429, 502, 503, 504]);
const NULL_BODY_STATUS = new Set([101, 204, 205, 304]);

function defaultSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
  });
}

const defaultOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

export function createApiClient(opts: ApiClientOptions = {}): ApiClient {
  const auth = opts.auth;
  const getLang = opts.getLang ?? i18nGetLang;
  const isOnline = opts.isOnline ?? defaultOnline;
  const readMs = opts.timeouts?.readMs ?? 15_000;
  const writeMs = opts.timeouts?.writeMs ?? 60_000;
  const delays = opts.retryDelaysMs ?? [1000, 3000];
  const jitter = opts.jitter ?? 0.3;
  const maxRetryAfterS = opts.maxRetryAfterS ?? 30;
  const doFetch = opts.fetch ?? ((r: Request) => fetch(r));
  const random = opts.random ?? Math.random;
  const sleep = opts.sleep ?? defaultSleep;

  /** "GET /districts/{district_id}/guide" per request (set by the middleware below). */
  const operations = new WeakMap<Request, string>();
  /** The X-Request-Id sent for the attempt that produced a response. */
  const sentIds = new WeakMap<Response, string>();

  let renewing: Promise<boolean> | null = null;
  const renewOnce = (renew: () => Promise<boolean>): Promise<boolean> => {
    if (!renewing) {
      renewing = renew()
        .catch(() => false)
        .finally(() => {
          renewing = null;
        });
    }
    return renewing;
  };

  const backoff = (attempt: number, retryAfterS: number | null): number => {
    if (retryAfterS !== null) return Math.min(retryAfterS, maxRetryAfterS) * 1000;
    const base = delays[attempt] ?? 0;
    return Math.max(0, Math.round(base * (1 + (random() * 2 - 1) * jitter)));
  };

  async function send(original: Request): Promise<Response> {
    const method = original.method.toUpperCase();
    const isRead = READS.has(method);
    const operation = operations.get(original) ?? method;
    const callerSignal = original.signal;
    const fail = (code: 'aborted' | 'timeout' | 'network_error', id: string | null) =>
      new ApiError({ status: 0, code, operation, requestId: id });

    const baseHeaders = new Headers(original.headers);
    // Every POST carries one key for all its attempts; a caller-provided key (an outbox
    // replay after re-sign-in) wins.
    if (method === 'POST' && !baseHeaders.has('Idempotency-Key')) {
      baseHeaders.set('Idempotency-Key', uuidv4());
    }
    const retryable = IDEMPOTENT.has(method) || baseHeaders.has('Idempotency-Key');
    const body = isRead ? null : await original.arrayBuffer();

    let attempt = 0;
    let renewed = false;
    for (;;) {
      if (callerSignal.aborted) throw fail('aborted', null);
      const requestId = uuidv4();
      const headers = new Headers(baseHeaders);
      headers.set('X-Request-Id', requestId);
      headers.set('Accept-Language', getLang());
      if (auth) {
        const token = await auth.getAccessToken();
        if (token) headers.set('Authorization', `Bearer ${token}`);
        const csrf = isRead ? null : (auth.getCsrfToken?.() ?? null);
        if (csrf) headers.set('X-CSRF-Token', csrf);
      }

      const ctrl = new AbortController();
      let timedOut = false;
      const onAbort = () => ctrl.abort();
      callerSignal.addEventListener('abort', onAbort);
      const timer = setTimeout(
        () => {
          timedOut = true;
          ctrl.abort();
        },
        isRead ? readMs : writeMs,
      );

      let response: Response;
      try {
        const res = await doFetch(
          new Request(original.url, {
            method,
            headers,
            body: body && body.byteLength > 0 ? body : null,
            credentials: auth?.credentials ?? 'same-origin',
            cache: original.cache,
            redirect: original.redirect,
            signal: ctrl.signal,
          }),
        );
        // Read the body under the same timer, so a stalled transfer times out too.
        const buf = await res.arrayBuffer();
        response = new Response(NULL_BODY_STATUS.has(res.status) ? null : buf, {
          status: res.status,
          statusText: res.statusText,
          headers: res.headers,
        });
      } catch {
        const code = callerSignal.aborted ? 'aborted' : timedOut ? 'timeout' : 'network_error';
        if (code !== 'aborted' && retryable && attempt < delays.length && isOnline()) {
          await sleep(backoff(attempt, null), callerSignal);
          attempt++;
          continue;
        }
        throw fail(code, requestId);
      } finally {
        clearTimeout(timer);
        callerSignal.removeEventListener('abort', onAbort);
      }

      if (response.status === 401 && auth) {
        // One silent renew, then one replay (not counted as a retry).
        if (!renewed && auth.renew) {
          renewed = true;
          if (await renewOnce(() => auth.renew?.() ?? Promise.resolve(false))) continue;
        }
        auth.onSessionExpired?.();
      }

      if (RETRY_STATUS.has(response.status) && retryable && attempt < delays.length && isOnline()) {
        await sleep(
          backoff(attempt, parseRetryAfter(response.headers.get('Retry-After'))),
          callerSignal,
        );
        attempt++;
        continue;
      }

      sentIds.set(response, requestId);
      return response;
    }
  }

  const labeller: Middleware = {
    onRequest({ request, schemaPath }) {
      operations.set(request, `${request.method.toUpperCase()} ${schemaPath}`);
    },
  };

  const raw = createClient<paths>({ baseUrl: opts.baseUrl ?? '/api/v1', fetch: send });
  raw.use(labeller);

  type RawResult = { data?: unknown; error?: unknown; response: Response };
  type RawCall = (path: string, init?: unknown) => Promise<RawResult>;

  const throwing = (m: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE') => {
    const call = raw[m] as unknown as RawCall;
    return async (path: string, init?: unknown): Promise<unknown> => {
      const operation = `${m} ${path}`;
      let r: RawResult;
      try {
        r = await call(path, init);
      } catch (e) {
        throw errorFromThrown(e, operation);
      }
      if (r.response.ok) return r.data;
      throw errorFromResponse(r.response, r.error, operation, sentIds.get(r.response) ?? null);
    };
  };

  return {
    get: throwing('GET') as unknown as DataMethod<'get'>,
    post: throwing('POST') as unknown as DataMethod<'post'>,
    put: throwing('PUT') as unknown as DataMethod<'put'>,
    patch: throwing('PATCH') as unknown as DataMethod<'patch'>,
    delete: throwing('DELETE') as unknown as DataMethod<'delete'>,
    raw,
  };
}
