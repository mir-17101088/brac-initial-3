import type { LText } from '../i18n/index.ts';
import {
  CLIENT_ERROR_CODES,
  ERRORS,
  SERVER_ERROR_CODES,
  type ApiErrorCode,
  type ClientErrorCode,
  type ErrorSpec,
  type ErrorUi,
  type ServerErrorCode,
} from './generated/errors.ts';

export {
  ERRORS,
  type ApiErrorCode,
  type ClientErrorCode,
  type ErrorSpec,
  type ErrorUi,
  type ServerErrorCode,
};

/** One field error from a 422 problem, keyed by the form field path ("text", "photos.0"). */
export interface ApiFieldIssue {
  field: string;
  code: string;
  message: LText;
}

export interface ApiErrorInit {
  status: number;
  code: ApiErrorCode;
  serverCode?: string | null;
  fields?: readonly ApiFieldIssue[];
  message?: LText | null;
  retryAfter?: number | null;
  requestId?: string | null;
  operation?: string;
}

/**
 * Every failure the ApiClient reports. `code` is always one the app knows:
 * the server's Problem.code, else a fallback from the HTTP status, else a client code
 * (network_error, timeout, aborted, invalid_response). `ui` and `retryable` come from
 * api/errors.yaml. `userMessage` is the LText to show (the server's, or the table default);
 * `message` (from Error) is a developer string with the route template only, never a URL.
 */
export class ApiError extends Error {
  override readonly name = 'ApiError';
  /** HTTP status; 0 when no response arrived. */
  readonly status: number;
  readonly code: ApiErrorCode;
  /** Problem.code exactly as sent, even when this client doesn't know it; null without one. */
  readonly serverCode: string | null;
  readonly ui: ErrorUi;
  readonly retryable: boolean;
  /** 422 field errors; empty otherwise. */
  readonly fields: readonly ApiFieldIssue[];
  readonly userMessage: LText;
  /** Seconds, from Problem.retry_after or the Retry-After header. */
  readonly retryAfter: number | null;
  /** The server's request id (Problem.request_id or the X-Request-Id header), else the one sent. */
  readonly requestId: string | null;
  /** "GET /districts/{district_id}/guide": the path template, safe to log. */
  readonly operation: string;

  constructor(init: ApiErrorInit) {
    const operation = init.operation ?? 'request';
    super(`${operation} failed: ${init.status || 'no response'} ${init.code}`);
    const spec: ErrorSpec = ERRORS[init.code];
    this.status = init.status;
    this.code = init.code;
    this.serverCode = init.serverCode ?? null;
    this.ui = spec.ui;
    this.retryable = spec.retry;
    this.fields = init.fields ?? [];
    this.userMessage = init.message ?? spec.message;
    this.retryAfter = init.retryAfter ?? null;
    this.requestId = init.requestId ?? null;
    this.operation = operation;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

/** A text in two languages, checked because a body from the server is not to be trusted. */
export function isLText(v: unknown): v is LText {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as { bn?: unknown; en?: unknown };
  return typeof o.bn === 'string' && (o.en === null || typeof o.en === 'string');
}

const SERVER = new Set<string>(SERVER_ERROR_CODES);
const CLIENT = new Set<string>(CLIENT_ERROR_CODES);

export function isServerErrorCode(c: unknown): c is ServerErrorCode {
  return typeof c === 'string' && SERVER.has(c);
}

export function isClientErrorCode(c: unknown): c is ClientErrorCode {
  return typeof c === 'string' && CLIENT.has(c);
}

/** The code for a status when the body has no (known) code: the table in api/errors.yaml. */
export function codeForStatus(status: number): ServerErrorCode {
  switch (status) {
    case 400:
      return 'bad_request';
    case 401:
      return 'unauthenticated';
    case 403:
      return 'forbidden';
    case 404:
      return 'not_found';
    case 409:
      return 'invalid_state';
    case 410:
      return 'upload_expired';
    case 413:
      return 'payload_too_large';
    case 415:
      return 'unsupported_media_type';
    case 422:
      return 'validation_failed';
    case 429:
      return 'rate_limited';
    case 502:
    case 504:
      return 'upstream_unavailable';
    case 503:
      return 'service_unavailable';
    default:
      return status >= 500 ? 'internal_error' : 'bad_request';
  }
}

/** Retry-After as seconds: delta-seconds or an HTTP date. Null when absent or unparsable. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (value == null || value.trim() === '') return null;
  const v = value.trim();
  if (/^\d+$/.test(v)) return Number(v);
  const at = Date.parse(v);
  return Number.isNaN(at) ? null : Math.max(0, Math.ceil((at - now) / 1000));
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function fieldIssues(v: unknown): ApiFieldIssue[] {
  if (!Array.isArray(v)) return [];
  const out: ApiFieldIssue[] = [];
  for (const e of v) {
    if (isRecord(e) && typeof e.field === 'string' && typeof e.code === 'string') {
      out.push({
        field: e.field,
        code: e.code,
        message: isLText(e.message) ? e.message : ERRORS.validation_failed.message,
      });
    }
  }
  return out;
}

/**
 * Builds the ApiError for a non-2xx response. `body` is what openapi-fetch parsed: the
 * problem+json object, or text when the body was not JSON (a proxy's HTML page).
 */
export function errorFromResponse(
  response: Response,
  body: unknown,
  operation: string,
  sentRequestId: string | null = null,
): ApiError {
  const problem = isRecord(body) ? body : null;
  const serverCode = problem && typeof problem.code === 'string' ? problem.code : null;
  const code = isServerErrorCode(serverCode) ? serverCode : codeForStatus(response.status);
  const retryAfter =
    typeof problem?.retry_after === 'number'
      ? problem.retry_after
      : parseRetryAfter(response.headers.get('Retry-After'));
  const requestId =
    (typeof problem?.request_id === 'string' ? problem.request_id : null) ??
    response.headers.get('X-Request-Id') ??
    sentRequestId;
  return new ApiError({
    status: response.status,
    code,
    serverCode,
    fields: fieldIssues(problem?.errors),
    message: isLText(problem?.message) ? problem.message : null,
    retryAfter,
    requestId,
    operation,
  });
}

/** Wraps anything thrown on the way (fetch rejection, JSON parse failure) as an ApiError. */
export function errorFromThrown(e: unknown, operation: string): ApiError {
  if (e instanceof ApiError) return e;
  // openapi-fetch parses 2xx bodies with JSON.parse / response.json().
  if (e instanceof SyntaxError)
    return new ApiError({ status: 0, code: 'invalid_response', operation });
  if (isRecord(e) && e.name === 'AbortError')
    return new ApiError({ status: 0, code: 'aborted', operation });
  return new ApiError({ status: 0, code: 'network_error', operation });
}
