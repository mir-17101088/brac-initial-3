// Geometry helpers: point-in-polygon for the spatial join, bounding boxes, the Web
// Mercator projection the map files are pre-projected with, and SVG path encoding.
// GeoJSON order everywhere: [lon, lat].

export type Position = [number, number];
export type Ring = Position[];
export type PolygonCoords = Ring[];
export type MultiPolygonCoords = PolygonCoords[];

export interface PolygonGeometry {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: PolygonCoords | MultiPolygonCoords;
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function polygonsOf(g: PolygonGeometry): MultiPolygonCoords {
  return g.type === 'Polygon'
    ? [g.coordinates as PolygonCoords]
    : (g.coordinates as MultiPolygonCoords);
}

export function bboxOf(polys: MultiPolygonCoords): BBox {
  const b: BBox = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const poly of polys)
    for (const ring of poly)
      for (const [x, y] of ring) {
        if (x < b.minX) b.minX = x;
        if (y < b.minY) b.minY = y;
        if (x > b.maxX) b.maxX = x;
        if (y > b.maxY) b.maxY = y;
      }
  return b;
}

export function inBBox(p: Position, b: BBox): boolean {
  return p[0] >= b.minX && p[0] <= b.maxX && p[1] >= b.minY && p[1] <= b.maxY;
}

/** Even-odd ray casting. Points exactly on an edge count as inside on one side only. */
export function pointInRing(p: Position, ring: Ring): boolean {
  const [x, y] = p;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i] as Position;
    const b = ring[j] as Position;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

/** Outer ring minus holes, for each part of a (multi)polygon. */
export function pointInPolygons(p: Position, polys: MultiPolygonCoords): boolean {
  for (const poly of polys) {
    const [outer, ...holes] = poly;
    if (outer && pointInRing(p, outer) && !holes.some((h) => pointInRing(p, h))) return true;
  }
  return false;
}

/** Approximate ground distance in metres (equirectangular; fine at district scale). */
export function metres(a: Position, b: Position): number {
  const R = 6371008.8;
  const rad = Math.PI / 180;
  const x = (b[0] - a[0]) * rad * Math.cos(((a[1] + b[1]) / 2) * rad);
  const y = (b[1] - a[1]) * rad;
  return Math.sqrt(x * x + y * y) * R;
}

/** Distance from a point to the nearest polygon edge, in metres (for unjoined points). */
export function distanceToPolygons(p: Position, polys: MultiPolygonCoords): number {
  let best = Infinity;
  for (const poly of polys)
    for (const ring of poly)
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1] as Position;
        const b = ring[i] as Position;
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = dx * dx + dy * dy;
        const t =
          len === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len));
        const d = metres(p, [a[0] + t * dx, a[1] + t * dy]);
        if (d < best) best = d;
      }
  return best;
}

// ---- Web Mercator ---------------------------------------------------------------------------
// The client projects a lat/lon (locate-me, a pin) into a map file's coordinates with
//   x = k * mercX(lon) + tx,  y = k * mercY(lat) + ty
// where mercX/mercY map the world to the unit square (EPSG:3857 normalised). Each geo file
// ships its own {k, tx, ty}; src/lib/geo implements the same two functions.

export function mercX(lon: number): number {
  return (lon + 180) / 360;
}

export function mercY(lat: number): number {
  const phi = (lat * Math.PI) / 180;
  return (1 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / Math.PI) / 2;
}

export interface Projection {
  type: 'web-mercator-unit';
  k: number;
  tx: number;
  ty: number;
}

/** Fits a lon/lat bbox into a viewBox `width` wide (height follows), with padding in units. */
export function fitProjection(
  b: BBox,
  width: number,
  pad: number,
): { projection: Projection; width: number; height: number } {
  const x0 = mercX(b.minX);
  const x1 = mercX(b.maxX);
  const y0 = mercY(b.maxY); // north = smaller y
  const y1 = mercY(b.minY);
  const k = (width - 2 * pad) / (x1 - x0);
  const height = Math.ceil((y1 - y0) * k + 2 * pad);
  return {
    projection: { type: 'web-mercator-unit', k, tx: pad - x0 * k, ty: pad - y0 * k },
    width,
    height,
  };
}

export function project(p: Position, pr: Projection): Position {
  return [pr.k * mercX(p[0]) + pr.tx, pr.k * mercY(p[1]) + pr.ty];
}

/** Formats a number with at most `decimals` places, no trailing zeros, no leading "0." */
export function fmt(n: number, decimals: number): string {
  const t = n.toFixed(decimals);
  return t.includes('.') ? t.replace(/0+$/, '').replace(/\.$/, '') : t;
}

/**
 * Encodes rings (already in the target space, or projected with `pr`) as a compact SVG path:
 * coordinates rounded to `decimals` places, the first point absolute (M), then relative
 * moves (l) with repeated points dropped. Rings under 3 distinct points are skipped.
 */
export function ringsToPath(rings: Ring[], pr: Projection | null, decimals = 0): string {
  const f = 10 ** decimals;
  const parts: string[] = [];
  for (const ring of rings) {
    const pts: Position[] = [];
    for (const p of ring) {
      const [x, y] = pr ? project(p, pr) : p;
      const q: Position = [Math.round(x * f), Math.round(y * f)];
      const last = pts[pts.length - 1];
      if (!last || last[0] !== q[0] || last[1] !== q[1]) pts.push(q);
    }
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (first && last && pts.length > 1 && first[0] === last[0] && first[1] === last[1]) pts.pop();
    if (!first || pts.length < 3) continue;
    const num = (n: number): string => fmt(n / f, decimals);
    const pair = (x: number, y: number): string => `${num(x)}${y < 0 ? '' : ' '}${num(y)}`;
    let d = `M${pair(first[0], first[1])}l`;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1] as Position;
      const b = pts[i] as Position;
      const step = pair(b[0] - a[0], b[1] - a[1]);
      d += i === 1 || step.startsWith('-') ? step : ` ${step}`;
    }
    parts.push(d + 'z');
  }
  return parts.join('');
}

/** Douglas–Peucker on one ring in planar units (for the 64×64 district marks). */
export function simplifyRing(ring: Ring, tolerance: number): Ring {
  if (ring.length <= 4) return ring;
  const keep = new Uint8Array(ring.length);
  keep[0] = 1;
  keep[ring.length - 1] = 1;
  const stack: [number, number][] = [[0, ring.length - 1]];
  const t2 = tolerance * tolerance;
  while (stack.length) {
    const [s, e] = stack.pop() as [number, number];
    const a = ring[s] as Position;
    const b = ring[e] as Position;
    let maxD = -1;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const p = ring[i] as Position;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = dx * dx + dy * dy;
      const t =
        len === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len));
      const ex = a[0] + t * dx - p[0];
      const ey = a[1] + t * dy - p[1];
      const d = ex * ex + ey * ey;
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (idx !== -1 && maxD > t2) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return ring.filter((_, i) => keep[i] === 1);
}

/** Signed planar area of a ring (any units); positive = counter-clockwise in y-up space. */
export function ringArea(ring: Ring): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const p = ring[i] as Position;
    const q = ring[j] as Position;
    a += (q[0] + p[0]) * (q[1] - p[1]);
  }
  return a / 2;
}

/** Area-weighted centroid of the largest part (a label anchor that stays on land). */
export function largestPartCentroid(polys: MultiPolygonCoords): Position {
  let best: Ring | undefined;
  let bestArea = -1;
  for (const poly of polys) {
    const outer = poly[0];
    if (!outer) continue;
    const a = Math.abs(ringArea(outer));
    if (a > bestArea) {
      bestArea = a;
      best = outer;
    }
  }
  if (!best) throw new Error('empty geometry');
  let cx = 0;
  let cy = 0;
  let a2 = 0;
  for (let i = 0, j = best.length - 1; i < best.length; j = i++) {
    const p = best[i] as Position;
    const q = best[j] as Position;
    const f = q[0] * p[1] - p[0] * q[1];
    cx += (q[0] + p[0]) * f;
    cy += (q[1] + p[1]) * f;
    a2 += f;
  }
  return a2 === 0 ? (best[0] as Position) : [cx / (3 * a2), cy / (3 * a2)];
}

/**
 * Pole of inaccessibility (polylabel-style grid search), so labels and circles sit inside
 * concave shapes. Precision in the geometry's own units.
 */
export function labelPoint(polys: MultiPolygonCoords, precision: number): Position {
  // Work on the largest part only.
  let poly: PolygonCoords | undefined;
  let bestArea = -1;
  for (const p of polys) {
    const a = p[0] ? Math.abs(ringArea(p[0])) : 0;
    if (a > bestArea) {
      bestArea = a;
      poly = p;
    }
  }
  if (!poly || !poly[0]) throw new Error('empty geometry');
  const b = bboxOf([poly]);
  const signedDist = (x: number, y: number): number => {
    let inside = false;
    let min = Infinity;
    for (const ring of poly) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i] as Position;
        const c = ring[j] as Position;
        if (a[1] > y !== c[1] > y && x < ((c[0] - a[0]) * (y - a[1])) / (c[1] - a[1]) + a[0])
          inside = !inside;
        const dx = c[0] - a[0];
        const dy = c[1] - a[1];
        const len = dx * dx + dy * dy;
        const t =
          len === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len));
        const ex = a[0] + t * dx - x;
        const ey = a[1] + t * dy - y;
        min = Math.min(min, ex * ex + ey * ey);
      }
    }
    return (inside ? 1 : -1) * Math.sqrt(min);
  };
  interface Cell {
    x: number;
    y: number;
    h: number;
    d: number;
    max: number;
  }
  const cell = (x: number, y: number, h: number): Cell => {
    const d = signedDist(x, y);
    return { x, y, h, d, max: d + h * Math.SQRT2 };
  };
  const size = Math.min(b.maxX - b.minX, b.maxY - b.minY);
  if (size === 0) return [b.minX, b.minY];
  let h = size / 2;
  const queue: Cell[] = [];
  for (let x = b.minX; x < b.maxX; x += size)
    for (let y = b.minY; y < b.maxY; y += size) queue.push(cell(x + h, y + h, h));
  const c = largestPartCentroid([poly]);
  let best = cell(c[0], c[1], 0);
  while (queue.length) {
    queue.sort((p, q) => p.max - q.max);
    const cur = queue.pop() as Cell;
    if (cur.d > best.d) best = cur;
    if (cur.max - best.d <= precision) continue;
    h = cur.h / 2;
    queue.push(
      cell(cur.x - h, cur.y - h, h),
      cell(cur.x + h, cur.y - h, h),
      cell(cur.x - h, cur.y + h, h),
      cell(cur.x + h, cur.y + h, h),
    );
  }
  return [best.x, best.y];
}
