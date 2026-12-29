// Latency and failure injection, for demoing loading and error states (and for tests).
//
// Three ways in, all using the same syntax:
//   1. At start: env MOCK_DELAY / MOCK_FAIL / MOCK_FAIL_RATE for the HTTP server
//      (mocks/serve.mjs); VITE_MOCK_* or the page URL (?mock_delay=…&mock_fail=…) for the
//      browser worker (mocks/browser.ts).
//   2. At run time: PUT /__mock/config {"delay": "...", "fail": "...", "fail_rate": 0.1},
//      DELETE /__mock/config, POST /__mock/reset (mocks/core/control.ts).
//   3. Per request: header X-Mock-Delay / X-Mock-Fail, or query __delay / __fail.
//
// Delay:  "800" (ms) | "300-1500" (uniform range) | "real" (100-400 ms) | "0" (off).
// Fail:   rules separated by ";" →  [METHOD ]PATH=WITH[xTIMES]
//         PATH is relative to /api/v1; "*" is one segment, "**" any rest.
//         WITH is an HTTP status (503), an error code from api/errors.yaml (not_found,
//         account_not_permitted...) or "network" (the request fails with no response).
//         xTIMES fails only that many matching requests, then the rule is spent.
//   e.g.  MOCK_FAIL="GET /districts/*/guide=503x2; /me=network"
import { codeForStatus, isServerErrorCode } from '../../src/api/errors.ts';
import { ERRORS, type ServerErrorCode } from '../../src/api/generated/errors.ts';

export type FailWith =
  { kind: 'status'; status: number; code: ServerErrorCode } | { kind: 'network' };

export interface FailRule {
  /** Upper-case method, or null for any. */
  method: string | null;
  /** The pattern as written, relative to /api/v1. */
  path: string;
  with: FailWith;
  /** Matching requests left to fail; null for every one. */
  times: number | null;
}

export interface InjectConfig {
  /** Added latency in ms, uniform in [min, max]; null for none. */
  delay: [number, number] | null;
  fail: FailRule[];
  /** 0–1: share of API requests that fail with 503 at random. */
  failRate: number;
}

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const REAL: [number, number] = [100, 400];
const MAX_DELAY = 60_000;

export class InjectSyntaxError extends Error {}

/** "800" | "300-1500" | "real" | "0" | "" → a range, or null for no delay. */
export function parseDelay(value: string): [number, number] | null {
  const v = value.trim().toLowerCase();
  if (v === '' || v === '0' || v === 'off') return null;
  if (v === 'real') return [...REAL];
  const m = /^([0-9]{1,5})(?:\s*-\s*([0-9]{1,5}))?$/.exec(v);
  if (!m) throw new InjectSyntaxError(`bad delay "${value}" (use 800, 300-1500 or real)`);
  const min = Number(m[1]);
  const max = m[2] === undefined ? min : Number(m[2]);
  if (max < min || max > MAX_DELAY) throw new InjectSyntaxError(`bad delay range "${value}"`);
  return [min, max];
}

/** "503" | "not_found" | "network" (or "offline") → what the request fails with. */
export function parseFailWith(value: string): FailWith {
  const v = value.trim().toLowerCase();
  if (v === 'network' || v === 'offline') return { kind: 'network' };
  if (/^[45][0-9]{2}$/.test(v)) {
    const status = Number(v);
    return { kind: 'status', status, code: codeForStatus(status) };
  }
  if (isServerErrorCode(v)) return { kind: 'status', status: ERRORS[v].http, code: v };
  throw new InjectSyntaxError(
    `bad failure "${value}" (use a 4xx/5xx status, an error code or network)`,
  );
}

/** Rules separated by ";" or new lines: `[METHOD ]PATH=WITH[xTIMES]`. */
export function parseFailRules(value: string): FailRule[] {
  const rules: FailRule[] = [];
  for (const raw of value.split(/[;\n]/)) {
    const item = raw.trim();
    if (!item) continue;
    const m = /^(?:([A-Za-z]+)\s+)?(\S+?)\s*=\s*([a-z_]+|[0-9]{3})(?:\s*x\s*([0-9]{1,4}))?$/i.exec(
      item,
    );
    const [, method, path, how, times] = m ?? [];
    if (!m || !path || !how) throw new InjectSyntaxError(`bad failure rule "${item}"`);
    const upper = method?.toUpperCase() ?? null;
    if (upper !== null && !METHODS.includes(upper)) {
      throw new InjectSyntaxError(`bad method in "${item}"`);
    }
    rules.push({
      method: upper,
      path: normalisePath(path),
      with: parseFailWith(how),
      times: times === undefined ? null : Number(times),
    });
  }
  return rules;
}

function normalisePath(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return p.replace(/^\/api\/v1(?=\/|$)/, '') || '/';
}

const patternCache = new Map<string, RegExp>();
function pattern(path: string): RegExp {
  let re = patternCache.get(path);
  if (!re) {
    const body = path
      .split('/')
      .map((seg) =>
        seg === '**' ? '.*' : seg.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*'),
      )
      .join('/');
    re = new RegExp(`^${body}/?$`);
    patternCache.set(path, re);
  }
  return re;
}

/** Does a rule's pattern match this path (relative to /api/v1)? */
export function pathMatches(rulePath: string, path: string): boolean {
  return pattern(rulePath).test(path);
}

export const emptyConfig = (): InjectConfig => ({ delay: null, fail: [], failRate: 0 });

let config: InjectConfig = emptyConfig();

/** The current run-time configuration (a copy). */
export function getInjectConfig(): InjectConfig {
  return {
    delay: config.delay,
    fail: config.fail.map((r) => ({ ...r })),
    failRate: config.failRate,
  };
}

/** Replaces the parts given; the rest stays. */
export function setInjectConfig(next: Partial<InjectConfig>): InjectConfig {
  config = {
    delay: next.delay !== undefined ? next.delay : config.delay,
    fail: next.fail !== undefined ? next.fail.map((r) => ({ ...r })) : config.fail,
    failRate: next.failRate !== undefined ? clampRate(next.failRate) : config.failRate,
  };
  return getInjectConfig();
}

export function resetInjectConfig(): void {
  config = emptyConfig();
}

const clampRate = (r: number) => (Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0);

/** Parses the three settings from strings (env, URL or JSON); throws InjectSyntaxError. */
export function parseInjectSettings(s: {
  delay?: string | undefined;
  fail?: string | undefined;
  failRate?: string | number | undefined;
}): Partial<InjectConfig> {
  const out: Partial<InjectConfig> = {};
  if (s.delay !== undefined) out.delay = parseDelay(s.delay);
  if (s.fail !== undefined) out.fail = parseFailRules(s.fail);
  if (s.failRate !== undefined) {
    const r = typeof s.failRate === 'number' ? s.failRate : Number(s.failRate);
    if (!Number.isFinite(r) || r < 0 || r > 1) {
      throw new InjectSyntaxError(`bad fail rate "${String(s.failRate)}" (use 0 to 1)`);
    }
    out.failRate = r;
  }
  return out;
}

/** The configured delay for one request, in ms (0 for none). */
export function pickDelay(range: [number, number] | null, random = Math.random): number {
  if (!range) return 0;
  const [min, max] = range;
  return Math.round(min + (max - min) * random());
}

/**
 * The failure the run-time config assigns to this request, if any. A rule with `times`
 * counts down and is dropped when spent.
 */
export function takeConfiguredFailure(
  method: string,
  path: string,
  random = Math.random,
): FailWith | null {
  for (const rule of config.fail) {
    if (rule.method !== null && rule.method !== method) continue;
    if (!pathMatches(rule.path, path)) continue;
    if (rule.times !== null) {
      rule.times -= 1;
      if (rule.times <= 0) config.fail = config.fail.filter((r) => r !== rule);
    }
    return rule.with;
  }
  if (config.failRate > 0 && random() < config.failRate) {
    return { kind: 'status', status: 503, code: 'service_unavailable' };
  }
  return null;
}

/** The configured delay range (for the request wrapper). */
export function configuredDelay(): [number, number] | null {
  return config.delay;
}

/** A readable form of the config, for GET /__mock/config and the server banner. */
export function describeInjectConfig(c: InjectConfig = config) {
  return {
    delay: c.delay
      ? c.delay[0] === c.delay[1]
        ? `${c.delay[0]}`
        : `${c.delay[0]}-${c.delay[1]}`
      : '0',
    // Written back in the input syntax, so the value can be sent again as it is.
    fail: c.fail
      .map((r) => {
        const how = r.with.kind === 'network' ? 'network' : r.with.code;
        const times = r.times !== null ? ` x${r.times}` : '';
        return `${r.method ? `${r.method} ` : ''}${r.path}=${how}${times}`;
      })
      .join('; '),
    fail_rate: c.failRate,
  };
}
