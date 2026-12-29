// Lines in public/geo/*.json are text: a first point, then steps, in whole 1/20 map units
// (data-pipeline/travel/geom.ts writes them). One map unit is about 0.49 km on the ground.
export const KM_PER_UNIT = 0.489;

/** Text to x,y pairs in map units. */
export function decodeLine(text: string, q: number): Float32Array {
  const out: number[] = [];
  let i = 0;
  let x = 0;
  let y = 0;
  const step = () => {
    let shift = 0;
    let n = 0;
    let b: number;
    do {
      b = text.charCodeAt(i++) - 63;
      n |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    return n & 1 ? ~(n >> 1) : n >> 1;
  };
  while (i < text.length) {
    x += step();
    y += step();
    out.push(x / q, y / q);
  }
  return Float32Array.from(out);
}

export function reversed(line: Float32Array): Float32Array {
  const out = new Float32Array(line.length);
  for (let i = 0; i < line.length; i += 2) {
    out[i] = line[line.length - 2 - i]!;
    out[i + 1] = line[line.length - 1 - i]!;
  }
  return out;
}

export function joinLines(lines: readonly Float32Array[]): Float32Array {
  const out = new Float32Array(lines.reduce((n, l) => n + l.length, 0));
  let at = 0;
  for (const l of lines) {
    out.set(l, at);
    at += l.length;
  }
  return out;
}

/** Running length at every point, in map units. */
export function lengths(line: Float32Array): Float32Array {
  const out = new Float32Array(line.length / 2);
  for (let i = 1; i < out.length; i++) {
    const dx = line[2 * i]! - line[2 * i - 2]!;
    const dy = line[2 * i + 1]! - line[2 * i - 1]!;
    out[i] = out[i - 1]! + Math.sqrt(dx * dx + dy * dy);
  }
  return out;
}

/** The point a share `t` (0 to 1) of the way along, with the heading there. */
export function pointAt(
  line: Float32Array,
  run: Float32Array,
  t: number,
): { x: number; y: number; dx: number; dy: number; i: number } {
  const goal = run[run.length - 1]! * Math.min(1, Math.max(0, t));
  let lo = 0;
  let hi = run.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (run[mid]! <= goal) lo = mid;
    else hi = mid;
  }
  const span = run[hi]! - run[lo]! || 1;
  const f = Math.min(1, (goal - run[lo]!) / span);
  const dx = line[2 * hi]! - line[2 * lo]!;
  const dy = line[2 * hi + 1]! - line[2 * lo + 1]!;
  return { x: line[2 * lo]! + dx * f, y: line[2 * lo + 1]! + dy * f, dx, dy, i: lo };
}
