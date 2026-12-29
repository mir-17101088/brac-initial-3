import { describe, expect, it } from 'vitest';
import { stageHeight } from '../../ui/atlas/AtlasProvider.tsx';

// Node's fs, which the app's tsconfig leaves untyped on purpose (as in lib/home-photo.test.ts).
type Fs = { readFileSync(path: string, encoding: 'utf8'): string };
const { process } = globalThis as unknown as {
  process: { getBuiltinModule(id: string): unknown };
};
const html = (process.getBuiltinModule('node:fs') as Fs).readFileSync('index.html', 'utf8');

const SIZES = [
  [320, 568],
  [360, 640],
  [360, 740],
  [390, 844],
  [412, 915],
  [768, 1024],
] as const;

describe('the first screen of home', () => {
  // index.html draws it before the app starts: another height there, and the page jumps.
  const [, least, vw, plus, below, most] =
    /--s: clamp\((\d+)px, min\(([\d.]+)vw \+ (\d+)px, 100% - (\d+)px\), (\d+)px\)/
      .exec(html)!
      .map(Number) as [number, number, number, number, number, number];

  it.each(SIZES)('is as high in index.html as in the app at %i x %i', (W, H) => {
    const first = Math.min(most, Math.max(least, Math.min((W * vw) / 100 + plus, H - below)));
    expect(Math.abs(first - stageHeight('home', 0, H, W))).toBeLessThanOrEqual(1);
  });

  it.each(SIZES)('has the kinds of centre above the bar at %i x %i', (W, H) => {
    // Under the picture: the search reaches 40 below it, 4 between, the row of kinds is 56 high.
    // The bar begins 68 above the lower edge.
    expect(stageHeight('home', 0, H, W) + 40 + 4 + 56).toBeLessThanOrEqual(H - 68);
  });
});
