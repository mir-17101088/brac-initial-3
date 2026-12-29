// Loads the contract for the contract tests: Redocly bundles api/openapi.yaml to JSON (so no
// YAML parser is needed), and Ajv (JSON Schema 2020-12, which OpenAPI 3.1 uses) validates.
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SPEC_ID = 'https://contract.brac.test/openapi.json';
export const METHODS = ['get', 'put', 'post', 'delete', 'patch'] as const;

export type Obj = Record<string, unknown>;

export const isObj = (v: unknown): v is Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function obj(v: unknown, what = 'value'): Obj {
  if (!isObj(v)) throw new Error(`${what} is not an object`);
  return v;
}

/** Bundles the spec with Redocly (same CLI as `pnpm api:bundle`) and returns it parsed. */
export function bundleSpec(): Obj {
  const dir = mkdtempSync(join(tmpdir(), 'brac-contract-'));
  try {
    const out = join(dir, 'openapi.json');
    const r = spawnSync(
      process.execPath,
      [
        join(ROOT, 'node_modules/@redocly/cli/bin/cli.js'),
        'bundle',
        'api/openapi.yaml',
        '-o',
        out,
        '--ext',
        'json',
      ],
      {
        cwd: ROOT,
        encoding: 'utf8',
        env: { ...process.env, REDOCLY_TELEMETRY: 'off', REDOCLY_SUPPRESS_UPDATE_NOTICE: 'true' },
      },
    );
    if (r.status !== 0) throw new Error(`redocly bundle failed:\n${r.stdout}${r.stderr}`);
    return obj(JSON.parse(readFileSync(out, 'utf8')), 'bundle');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Follows a local "#/a/b" JSON pointer. */
export function pointer(doc: Obj, ref: string): unknown {
  if (!ref.startsWith('#/')) throw new Error(`not a local ref: ${ref}`);
  let node: unknown = doc;
  for (const raw of ref.slice(2).split('/')) {
    const key = decodeURIComponent(raw).replace(/~1/g, '/').replace(/~0/g, '~');
    node = obj(node, ref)[key];
  }
  return node;
}

/** A node, or what its $ref points at. */
export function deref(doc: Obj, node: unknown): unknown {
  return isObj(node) && typeof node.$ref === 'string' ? pointer(doc, node.$ref) : node;
}

// Formats the contract uses. Small local checks instead of the ajv-formats package.
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const canParse = (s: string, base?: string) => {
  try {
    new URL(s, base);
    return true;
  } catch {
    return false;
  }
};

/** Validates values against schema fragments of the bundled spec. */
export function makeValidator(spec: Obj) {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  ajv.addFormat('date-time', (s: string) => DATE_TIME.test(s) && !Number.isNaN(Date.parse(s)));
  ajv.addFormat(
    'date',
    (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)),
  );
  ajv.addFormat('uri', (s: string) => /^[a-z][a-z0-9+.-]*:/i.test(s) && canParse(s));
  ajv.addFormat('uri-reference', (s: string) => !/\s/.test(s) && canParse(s, 'https://base.test/'));
  ajv.addFormat('email', (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
  ajv.addSchema({ ...spec, $id: SPEC_ID }, undefined, undefined, false);

  // A fragment's local refs ("#/components/...") must point into the spec, not the fragment.
  const rewrite = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(rewrite);
    if (!isObj(node)) return node;
    const out: Obj = {};
    for (const [k, v] of Object.entries(node)) {
      out[k] =
        k === '$ref' && typeof v === 'string' && v.startsWith('#/') ? SPEC_ID + v : rewrite(v);
    }
    return out;
  };
  const cache = new Map<string, ValidateFunction>();

  /** null when valid, else Ajv's error text. */
  return (schema: unknown, value: unknown): string | null => {
    const key = JSON.stringify(schema);
    let v = cache.get(key);
    if (!v) {
      v = ajv.compile(obj(rewrite(schema), 'schema'));
      cache.set(key, v);
    }
    return v(value) ? null : ajv.errorsText(v.errors, { separator: '\n' });
  };
}

export interface ExampleCase {
  name: string;
  /** The components.examples key, when the example was a $ref. */
  ref: string | null;
  operation: string;
  /** Response status key ("200", "422", "default"), or null for a request body. */
  status: string | null;
  mediaType: string;
  schema: unknown;
  value: unknown;
}

/** Every example attached to a request body or response in the spec. */
export function exampleCases(spec: Obj): ExampleCase[] {
  const cases: ExampleCase[] = [];
  const collect = (operation: string, status: string | null, content: unknown) => {
    if (!isObj(content)) return;
    for (const [mediaType, media] of Object.entries(content)) {
      const m = obj(media, `${operation} ${mediaType}`);
      for (const [name, ex] of Object.entries(isObj(m.examples) ? m.examples : {})) {
        const ref = isObj(ex) && typeof ex.$ref === 'string' ? ex.$ref : null;
        const resolved = obj(deref(spec, ex), `${operation} example ${name}`);
        cases.push({
          name: `${operation} ${status ?? 'request'} ${mediaType} "${name}"`,
          ref: ref ? ref.replace('#/components/examples/', '') : null,
          operation,
          status,
          mediaType,
          schema: m.schema,
          value: resolved.value,
        });
      }
    }
  };
  for (const [path, item] of Object.entries(obj(spec.paths, 'paths'))) {
    for (const method of METHODS) {
      const op = obj(item, path)[method];
      if (!isObj(op)) continue;
      const operation = `${method.toUpperCase()} ${path}`;
      const body = deref(spec, op.requestBody);
      if (isObj(body)) collect(operation, null, body.content);
      for (const [status, resp] of Object.entries(obj(op.responses, `${operation} responses`))) {
        const r = deref(spec, resp);
        if (isObj(r)) collect(operation, status, r.content);
      }
    }
  }
  return cases;
}
