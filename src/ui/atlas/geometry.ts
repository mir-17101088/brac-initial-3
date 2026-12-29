import { decodeLine } from '../../lib/travel/index.ts';
import type { Pad } from './types.ts';

export type Ring = [number, number][];
export type Box = [number, number, number, number];
export const EMPTY: Box = [1e9, 1e9, -1e9, -1e9];
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** "M x y l dx dy ... z" to rings of points. */
export function rings(d: string): Ring[] {
  const out: Ring[] = [];
  let cur: Ring = [];
  let x = 0;
  let y = 0;
  let cmd = '';
  const tk = d.match(/[a-zA-Z]|-?\d*\.?\d+/g) ?? [];
  for (let i = 0; i < tk.length;) {
    if (/[a-zA-Z]/.test(tk[i]!)) {
      cmd = tk[i++]!;
      continue;
    }
    const a = Number(tk[i++]);
    const b = Number(tk[i++]);
    if (cmd === 'M') {
      [x, y] = [a, b];
      cur = [[x, y]];
      out.push(cur);
      cmd = 'L';
    } else {
      if (cmd === 'l') [x, y] = [x + a, y + b];
      else [x, y] = [a, b];
      cur.push([x, y]);
    }
  }
  return out;
}
export const boxOf = (rs: readonly Ring[]): Box =>
  rs.reduce<Box>(
    (b, r) =>
      r.reduce<Box>(
        (c, q) => [
          Math.min(c[0], q[0]),
          Math.min(c[1], q[1]),
          Math.max(c[2], q[0]),
          Math.max(c[3], q[1]),
        ],
        b,
      ),
    EMPTY,
  );
export const union = (a: Box, b: Box): Box => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[2], b[2]),
  Math.max(a[3], b[3]),
];

/** The part of a ring inside a box (Sutherland and Hodgman). Empty when nothing is. */
export function ringIn(r: Ring, box: Box): Ring {
  let out = r;
  for (const [axis, end] of [
    [0, 0],
    [1, 1],
    [0, 2],
    [1, 3],
  ] as const) {
    const limit = box[end];
    const ok = (p: Ring[number]) => (end < 2 ? p[axis] >= limit : p[axis] <= limit);
    const next: Ring = [];
    out.forEach((b, i) => {
      const a = out[(i || out.length) - 1]!;
      if (ok(a) !== ok(b)) {
        const f = (limit - a[axis]) / (b[axis] - a[axis]);
        next.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      }
      if (ok(b)) next.push(b);
    });
    out = next;
  }
  return out;
}

export function inside(r: Ring, x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if (
      r[i]![1] > y !== r[j]![1] > y &&
      x < ((r[j]![0] - r[i]![0]) * (y - r[i]![1])) / (r[j]![1] - r[i]![1]) + r[i]![0]
    )
      c = !c;
  return c;
}
/** Distance from a point to the line between a and b. */
export function segmentGap(
  x: number,
  y: number,
  a: readonly [number, number],
  b: readonly [number, number],
): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = dx * dx + dy * dy;
  const t = L ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / L, 0, 1) : 0;
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}
/** Joins in the source left pinholes inside a few districts; outlined, they look like stray marks. */
export function solid(rs: Ring[]): Ring[] {
  const main = rs.reduce((a, b) => (b.length > a.length ? b : a));
  return rs.filter((r) => {
    const b = boxOf([r]);
    return r === main || !inside(main, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
  });
}
/** Midpoint smoothing hides the whole-number grid when zoomed in. */
export function trace(p: Path2D, rs: readonly Ring[]): Path2D {
  for (const r of rs) {
    const n = r.length;
    if (n < 3) continue;
    const mid = (i: number, j: number) =>
      [(r[i]![0] + r[j]![0]) / 2, (r[i]![1] + r[j]![1]) / 2] as const;
    p.moveTo(...mid(n - 1, 0));
    for (let i = 0; i < n; i++) p.quadraticCurveTo(r[i]![0], r[i]![1], ...mid(i, (i + 1) % n));
    p.closePath();
  }
  return p;
}
/** A ring with only the corners that lie more than 2.5 units (about 1.2 km) apart. */
export function sketch(p: Path2D, r: Ring): void {
  let last = r[0]!;
  p.moveTo(last[0], last[1]);
  for (const q of r) {
    if (Math.hypot(q[0] - last[0], q[1] - last[1]) < 2.5) continue;
    p.lineTo(q[0], q[1]);
    last = q;
  }
  p.closePath();
}
/** The same smoothed outline as an SVG path. */
export function svgPath(rs: readonly Ring[]): string {
  const f = (v: number) => v.toFixed(2);
  return rs
    .map((r) => {
      const n = r.length;
      const mid = (i: number) =>
        [(r[i]![0] + r[(i + 1) % n]![0]) / 2, (r[i]![1] + r[(i + 1) % n]![1]) / 2] as const;
      const s = mid(n - 1);
      return `M${f(s[0])} ${f(s[1])}${r.map((p, i) => `Q${f(p[0])} ${f(p[1])} ${f(mid(i)[0])} ${f(mid(i)[1])}`).join('')}Z`;
    })
    .join('');
}
export function addLine(p: Path2D, line: Float32Array, close = false): void {
  p.moveTo(line[0]!, line[1]!);
  for (let i = 2; i < line.length; i += 2) p.lineTo(line[i]!, line[i + 1]!);
  if (close) p.closePath();
}

/** Lines or areas cut into squares of the map, so that only what is on screen is drawn. */
export class Tiles {
  private readonly cells = new Map<string, { path: Path2D; box: Box }>();
  /** An item is one line, or an area with its holes (then `close`, and fill with 'evenodd'). */
  constructor(
    items: readonly (string | Float32Array | readonly string[])[],
    q: number,
    close: boolean,
    size = 150,
  ) {
    for (const g of items) {
      const [l, ...holes] =
        typeof g === 'string'
          ? [decodeLine(g, q)]
          : g instanceof Float32Array
            ? [g]
            : g.map((r) => decodeLine(r, q));
      if (!l) continue;
      let b = EMPTY;
      for (let i = 0; i < l.length; i += 2)
        b = [
          Math.min(b[0], l[i]!),
          Math.min(b[1], l[i + 1]!),
          Math.max(b[2], l[i]!),
          Math.max(b[3], l[i + 1]!),
        ];
      const key = `${Math.floor((b[0] + b[2]) / 2 / size)},${Math.floor((b[1] + b[3]) / 2 / size)}`;
      const cell = this.cells.get(key) ?? { path: new Path2D(), box: EMPTY };
      addLine(cell.path, l, close);
      holes.forEach((h) => addLine(cell.path, h, close));
      cell.box = union(cell.box, b);
      this.cells.set(key, cell);
    }
  }
  each(seen: Box, draw: (p: Path2D) => void): void {
    this.cells.forEach(({ path, box }) => {
      if (box[0] < seen[2] && box[2] > seen[0] && box[1] < seen[3] && box[3] > seen[1]) draw(path);
    });
  }
}

export interface Cam {
  x: number;
  y: number;
  s: number;
}
/** Centre `box` in the part of the canvas that panels leave free. */
export function viewFor(
  box: Box,
  W: number,
  H: number,
  pad: Partial<Pad> = {},
  maxScale = 1e9,
): Cam {
  const p = { t: 24, r: 24, b: 24, l: 24, ...pad };
  const w = Math.max(40, W - p.l - p.r);
  const h = Math.max(40, H - p.t - p.b);
  const s = Math.min(w / (box[2] - box[0] || 1), h / (box[3] - box[1] || 1), maxScale);
  return {
    s,
    x: (box[0] + box[2]) / 2 - (p.l + w / 2 - W / 2) / s,
    y: (box[1] + box[3]) / 2 - (p.t + h / 2 - H / 2) / s,
  };
}
type V3 = readonly [number, number, number];
/** Smooth zoom between two views [x, y, width] (van Wijk and Nuij, 2003). */
export function flight(p0: V3, p1: V3): { at: (t: number) => V3; length: number } {
  const rho = 1.25;
  const r2 = rho * rho;
  const [x0, y0, w0] = p0;
  const [x1, y1, w1] = p1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d2 = dx * dx + dy * dy;
  if (d2 < 1e-6) {
    const S = Math.log(w1 / w0) / rho;
    return {
      at: (t) => [x0 + t * dx, y0 + t * dy, w0 * Math.exp(rho * t * S)],
      length: Math.abs(S),
    };
  }
  const d1 = Math.sqrt(d2);
  const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * d1);
  const b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * d1);
  const q0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
  const q1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const S = (q1 - q0) / rho;
  return {
    at: (t) => {
      const c = Math.cosh(q0);
      const u = (w0 / (r2 * d1)) * (c * Math.tanh(rho * t * S + q0) - Math.sinh(q0));
      return [x0 + u * dx, y0 + u * dy, (w0 * c) / Math.cosh(rho * t * S + q0)];
    },
    length: Math.abs(S),
  };
}
