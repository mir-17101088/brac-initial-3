// Geometry helpers for the travel map: projection to map units, simplification, compact text.
export type P = [number, number];

export interface Projection {
  k: number;
  tx: number;
  ty: number;
}

/** Longitude/latitude to the app's map units (1 unit is about 0.49 km). */
export function project(pr: Projection, lon: number, lat: number): P {
  const s = Math.sin((lat * Math.PI) / 180);
  const x = ((lon + 180) / 360) * pr.k + pr.tx;
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * pr.k + pr.ty;
  return [x, y];
}

const R = 6371.0088;
export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const f = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * f) / 2) ** 2 +
    Math.cos(a.lat * f) * Math.cos(b.lat * f) * Math.sin(((b.lon - a.lon) * f) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Douglas-Peucker, iterative. */
export function simplify(pts: P[], tol: number): P[] {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a]!;
    const [bx, by] = pts[b]!;
    const dx = bx - ax;
    const dy = by - ay;
    const L = dx * dx + dy * dy;
    let far = tol * tol;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = pts[i]!;
      const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
      const d = (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2;
      if (d > far) {
        far = d;
        at = i;
      }
    }
    if (at > 0) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

export function area(ring: P[]): number {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    s += (ring[j]![0] - ring[i]![0]) * (ring[j]![1] + ring[i]![1]);
  return Math.abs(s / 2);
}

/** Map units are stored as whole numbers: 20 per unit, about 25 m. */
export const Q = 20;

function num(v: number): string {
  let n = v < 0 ? ~(v << 1) : v << 1;
  let out = '';
  while (n >= 0x20) {
    out += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
    n >>= 5;
  }
  return out + String.fromCharCode(n + 63);
}

/** A line as text: the first point, then steps (the "encoded polyline" scheme). */
export function encode(pts: P[]): string {
  let px = 0;
  let py = 0;
  let out = '';
  for (const [x, y] of pts) {
    const qx = Math.round(x * Q);
    const qy = Math.round(y * Q);
    out += num(qx - px) + num(qy - py);
    px = qx;
    py = qy;
  }
  return out;
}
