// One source of chance for every game. A seed gives the same row of numbers each time, so a test can
// replay a game and a server can replay a day. In play the seed comes from the phone's own random
// source, never from the clock.

export interface Rng {
  /** A whole number from 0 to n - 1, each one equally likely. */
  int: (n: number) => number;
  /** From 0 up to, but without, 1. */
  float: () => number;
  pick: <T>(list: readonly T[]) => T;
  shuffle: <T>(list: readonly T[]) => T[];
}

/** Text to four well-mixed 32-bit numbers (cyrb128). */
function hash(text: string): [number, number, number, number] {
  let a = 1779033703;
  let b = 3144134277;
  let c = 1013904242;
  let d = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    a = b ^ Math.imul(a ^ k, 597399067);
    b = c ^ Math.imul(b ^ k, 2869860233);
    c = d ^ Math.imul(c ^ k, 951274213);
    d = a ^ Math.imul(d ^ k, 2716044179);
  }
  a = Math.imul(c ^ (a >>> 18), 597399067);
  b = Math.imul(d ^ (b >>> 22), 2869860233);
  c = Math.imul(a ^ (c >>> 17), 951274213);
  d = Math.imul(b ^ (d >>> 19), 2716044179);
  a ^= b ^ c ^ d;
  return [a, b ^ a, c ^ a, d ^ a];
}

/** The generator sfc32: small, fast, passes the usual statistical tests. */
export function seeded(seed: string): Rng {
  let [a, b, c, d] = hash(seed);
  const next = (): number => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (((c << 21) | (c >>> 11)) + t) | 0;
    return t >>> 0;
  };
  for (let i = 0; i < 12; i++) next();
  const int = (n: number): number => {
    // A plain remainder would favour the small numbers: draw again above the last full round of n.
    const limit = Math.floor(2 ** 32 / n) * n;
    let x = next();
    while (x >= limit) x = next();
    return x % n;
  };
  return {
    int,
    float: () => next() / 2 ** 32,
    pick: (list) => list[int(list.length)]!,
    shuffle: (list) => {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(i + 1);
        [out[i], out[j]] = [out[j]!, out[i]!];
      }
      return out;
    },
  };
}

/** A new seed from the phone's random source. */
export function freshSeed(): string {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(36)).join('.');
}

let ours: Rng | undefined;
/** The chance all games share while the app is open. */
export const chance = (): Rng => (ours ??= seeded(freshSeed()));
