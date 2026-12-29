// Map colours come from the design tokens (--map-* in styles/tokens-atlas.css), so the night and
// day maps are tuned in one place. Read again whenever the theme changes.
export interface MapTheme {
  /** Day: crisp dots, no additive light. */
  day: boolean;
  /** The colour of evening over a photo; the sea itself is not painted. */
  sea: string;
  /** Under a shape that floats. */
  shadow: string;
  abroad: string;
  land: string;
  focus: string;
  coast: string;
  border: string;
  borderOn: string;
  upazila: string;
  water: string;
  forest: string;
  road: string;
  roadMain: string;
  rail: string;
  railGap: string;
  ferry: string;
  light: string;
  warm: string;
  right: string;
  wrong: string;
  text: string;
  soft: string;
  halo: string;
  veil: string;
  route: string;
  routeEdge: string;
  onRoute: string;
}
const NAMES = [
  'sea',
  'shadow',
  'abroad',
  'land',
  'focus',
  'coast',
  'border',
  'border-on',
  'upazila',
  'water',
  'forest',
  'road',
  'road-main',
  'rail',
  'rail-gap',
  'ferry',
  'light',
  'warm',
  'right',
  'wrong',
  'text',
  'soft',
  'halo',
  'veil',
  'route',
  'route-edge',
  'on-route',
] as const;

export function readMapTheme(el: Element = document.documentElement): MapTheme {
  const css = getComputedStyle(el);
  const out: Record<string, string | boolean> = {
    day: css.getPropertyValue('--map-day').trim() === '1',
  };
  for (const n of NAMES)
    out[n.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())] =
      css.getPropertyValue(`--map-${n}`).trim() || '#888';
  return out as unknown as MapTheme;
}
/** "#rrggbb" to "r,g,b". */
export function rgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}
