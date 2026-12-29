// Small file helpers: stable JSON, gzip sizes, source checks.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

export function readText(file: string): string {
  if (!existsSync(file)) {
    throw new Error(
      `Missing ${file}. Copy the source files into data-pipeline/sources/ (see its README).`,
    );
  }
  // Strip a UTF-8 BOM so the first CSV cell or JSON key isn't polluted.
  return readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
}

export function readJson<T>(file: string): T {
  return JSON.parse(readText(file)) as T;
}

export function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
}

/** Writes compact JSON (what ships) or pretty JSON (what people read), always ending in \n. */
export function writeJson(file: string, data: unknown, pretty = false): number {
  ensureDir(path.dirname(file));
  const text = (pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data)) + '\n';
  writeFileSync(file, text, 'utf8');
  return Buffer.byteLength(text, 'utf8');
}

export function writeText(file: string, text: string): void {
  ensureDir(path.dirname(file));
  writeFileSync(file, text.endsWith('\n') ? text : text + '\n', 'utf8');
}

export function gzipBytes(text: string): number {
  return gzipSync(Buffer.from(text, 'utf8'), { level: 9 }).length;
}

export function kb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}
