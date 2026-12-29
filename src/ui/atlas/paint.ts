// Draws one frame. Two canvases: land and base map below, lights, journey and names above, so
// that a moving light never makes the phone redraw the land.
import { lengths, pointAt } from '../../lib/travel/index.ts';
import { addLine, clamp, type Box, type Cam } from './geometry.ts';
import type { District, MapModel, Point, Stretch } from './model.ts';
import { rgb, type MapTheme } from './theme.ts';
import type { RouteView, Scene } from './types.ts';

/** A copy of the land canvas and the camera it was drawn with. */
export interface Shot extends Cam {
  image: HTMLCanvasElement;
  /** It shows one floating district: everything round it is clear, not sea. */
  alone: boolean;
}
export interface Frame extends Cam {
  W: number;
  H: number;
  dpr: number;
  /** Names stay between these screen rows (panels cover the rest). */
  top: number;
  low: number;
  photo: number;
  dusk: number;
  /** 0 to 1: how much of the real map shows (Scene.base, eased). */
  ground: number;
  /** 0 to 1: how far the country round the chosen district has faded (Scene.alone, eased). */
  alone: number;
  /** The district that floats. It stays the same while the country comes back round it. */
  isle: string | null;
  /** How far along the journey is, 0 to 1, and how long the whole drawing takes. */
  trip: number;
  tripMs: number;
  /** District under the mouse. */
  under: string | null;
  /** While the map moves on a slow phone: the last full picture, stretched along. */
  shot: Shot | null;
}
/** Eased brightness of points and districts. */
export interface Shade {
  points: Float32Array;
  warmPoint: boolean[];
  warm: Float32Array;
  focus: Float32Array;
  on: Float32Array;
  /** How many points are fully on: a few dozen are drawn larger than thousands. */
  lit: number;
}
/** Scene.base when a page doesn't say. */
export const BASE = 0.35;
export const FLARE = 520;
export const WAVE = 1500;
const FONT = '"Anek Bangla", "BRAC Bengali", sans-serif';
type Ctx = CanvasRenderingContext2D;

export function shadeFor(m: MapModel, sc: Scene): Shade {
  const only = sc.only && new Set(sc.only);
  const warm = new Set(sc.warm);
  const wp = new Set(sc.warmPoints);
  const dim = sc.dim ?? 0.13;
  const soft = sc.soft ?? 1;
  const n = m.districts.length;
  const s: Shade = {
    points: new Float32Array(m.points.length),
    warmPoint: new Array<boolean>(m.points.length),
    warm: new Float32Array(n),
    focus: new Float32Array(n),
    on: new Float32Array(n),
    lit: 0,
  };
  m.points.forEach((p, i) => {
    const inside = !only || only.has(p.district);
    const on = inside && (!sc.points || sc.points(p));
    s.points[i] = on ? (wp.has(p.district) ? 1 : soft) : sc.ghost && inside ? 0.1 : dim;
    if (on) s.lit++;
    s.warmPoint[i] = p.id === sc.pick || wp.has(p.district);
  });
  m.districts.forEach((d, i) => {
    s.warm[i] = warm.has(d.id) ? 1 : 0;
    s.focus[i] = d.id === sc.focus ? 1 : 0;
    s.on[i] = only?.has(d.id) && sc.focus !== d.id ? 1 : 0;
  });
  return s;
}

/* ---------- light sprites, drawn once per size and theme ---------- */
const sprites = new Map<string, HTMLCanvasElement>();
export const forgetSprites = () => sprites.clear();
/** 0 to 3: how many offices one light stands for (one, a few, a town, a city). */
type Heat = 0 | 1 | 2 | 3;
const heatOf = (n: number): Heat => (n < 1.9 ? 0 : n < 5 ? 1 : n < 14 ? 2 : 3);
const GROW = [0.82, 1.06, 1.36, 1.8] as const;
const towardsWhite = (c: string, k: number) =>
  c
    .split(',')
    .map((v) => Math.round(Number(v) + (255 - Number(v)) * k))
    .join(',');

function sprite(
  t: MapTheme,
  tone: 'light' | 'warm',
  r: number,
  far: boolean,
  heat: Heat = 0,
): HTMLCanvasElement {
  const q = Math.max(3, Math.round(far ? r * GROW[heat] : r));
  const key = `${tone}${q}${far ? `f${heat}` : ''}`;
  const known = sprites.get(key);
  if (known) return known;
  const c = document.createElement('canvas');
  c.width = c.height = q * 2;
  const x = c.getContext('2d')!;
  const base = rgb(t[tone]);
  const at = (a: number) => `rgba(${base},${a})`;
  if (t.day) {
    // Day: a crisp dot.
    x.fillStyle = at(far ? 0.68 + heat * 0.1 : 1);
    x.beginPath();
    x.arc(q, q, far ? q * 0.5 : Math.max(2.4, q * 0.27), 0, 7);
    x.fill();
  } else {
    // Night: a small clear point in a soft halo; the more offices, the whiter its heart.
    const g = x.createRadialGradient(q, q, 0, q, q, q);
    const heart = towardsWhite(base, far ? [0.06, 0.3, 0.62, 0.9][heat]! : 0.82);
    const stops: [number, string][] = far
      ? [
          [0, `rgba(${heart},1)`],
          [0.3, `rgba(${heart},0.95)`],
          [0.46, at(0.5)],
          [0.7, at(0.12)],
          [1, at(0)],
        ]
      : [
          [0, `rgba(${heart},1)`],
          [0.13, at(1)],
          [0.22, at(0.9)],
          [0.34, at(0.36)],
          [0.58, at(0.1)],
          [1, at(0)],
        ];
    stops.forEach(([o, v]) => g.addColorStop(o, v));
    x.fillStyle = g;
    x.fillRect(0, 0, q * 2, q * 2);
  }
  sprites.set(key, c);
  return c;
}

/* ---------- from afar: one light for every few pixels ---------- */
interface Crowd {
  step: number;
  points: readonly Point[];
  /** The group each point belongs to. */
  group: Int32Array;
  /** Per group and tone: summed x, y and brightness, and the brightest. */
  sum: Float32Array;
}
let crowd: Crowd | null = null;
/** Below this scale (CSS pixels per map unit) single lights are too close to tell apart. */
const FAR = 1.3;
/** The whole country in 230 px or less: a phone 320 wide. */
const TINY = 0.165;
/**
 * Four thousand lights on a 200 px country melt into one white blob. Points within a few pixels
 * of each other share one light. Groups grow around real offices, not on a grid, so the map keeps
 * its natural grain.
 */
function crowdFor(m: MapModel, s: number, rough: boolean): Crowd {
  // On the smallest maps fewer lights stand for the same offices, so that the borders show between.
  const px = (s < TINY ? 4.6 : s < FAR ? 3.4 : 6) * (rough ? 1.5 : 1);
  // Steps of 12% keep the groups still while the camera drifts; a slow phone in flight takes bigger ones.
  const by = Math.log(rough ? 1.5 : 1.12);
  const step = Math.exp(by * Math.round(Math.log(px / s) / by));
  if (crowd && crowd.step === step && crowd.points === m.points) return crowd;
  const at = new Map<number, number[]>(); // square of the map -> groups that started there
  const seeds: Point[] = [];
  const group = new Int32Array(m.points.length);
  m.points.forEach((p, i) => {
    const cx = Math.floor(p.x / step);
    const cy = Math.floor(p.y / step);
    let best = -1;
    let near = step;
    for (let gx = cx - 1; gx <= cx + 1; gx++)
      for (let gy = cy - 1; gy <= cy + 1; gy++)
        at.get(gx * 8192 + gy)?.forEach((g) => {
          const d = Math.hypot(seeds[g]!.x - p.x, seeds[g]!.y - p.y);
          if (d < near) {
            near = d;
            best = g;
          }
        });
    if (best < 0) {
      best = seeds.push(p) - 1;
      const key = cx * 8192 + cy;
      const here = at.get(key);
      if (here) here.push(best);
      else at.set(key, [best]);
    }
    group[i] = best;
  });
  return (crowd = { step, points: m.points, group, sum: new Float32Array(seeds.length * 8) });
}

/* ---------- land and the real map ---------- */
/** Switch to map units; returns the size of one CSS pixel in them. */
const toMap = (ctx: Ctx, v: Frame) => {
  const s = v.s * v.dpr;
  ctx.setTransform(s, 0, 0, s, (v.W / 2 - v.x * v.s) * v.dpr, (v.H / 2 - v.y * v.s) * v.dpr);
  return 1 / v.s;
};
const seen = (v: Frame): Box => [
  v.x - v.W / 2 / v.s,
  v.y - v.H / 2 / v.s,
  v.x + v.W / 2 / v.s,
  v.y + v.H / 2 / v.s,
];

/**
 * The colour of rivers and lakes. The sea is never painted: the ground behind the canvas shows
 * there. So towards the Bay the water clears, and the wide mouth of the Meghna has no edge. The
 * circle is centred in the Bay, south of the coast.
 */
function waterFill(ctx: Ctx, t: MapTheme, real: number): CanvasGradient {
  const g = ctx.createRadialGradient(470, 1392, 365, 470, 1392, 500);
  g.addColorStop(0, `rgba(${rgb(t.water)},${BAY_TINT * real})`);
  g.addColorStop(1, `rgb(${rgb(t.water)})`);
  return g;
}
/** Strength of the water colour in the Bay on the real map. */
const BAY_TINT = 0.3;

/** Take away what has been painted, so that the ground behind the canvas shows again. */
function erase(ctx: Ctx, draw: () => void): void {
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  draw();
  ctx.globalCompositeOperation = 'source-over';
}

let small: CanvasRenderingContext2D | null | undefined;
/**
 * A soft shadow under a floating shape. It is drawn on a tiny canvas, one dot for 8 CSS px, and
 * stretched: the stretching blurs it, at no cost worth counting while the map moves.
 */
function paintShadow(ctx: Ctx, shape: Path2D, px: number, t: MapTheme, a: number): void {
  if (a < 0.02) return;
  small ??= document.createElement('canvas').getContext('2d');
  if (!small) return;
  const m = ctx.getTransform();
  const k = 1 / (8 * px * m.a);
  const w = Math.ceil(ctx.canvas.width * k);
  const h = Math.ceil(ctx.canvas.height * k);
  // A new size also clears it.
  small.canvas.width = w;
  small.canvas.height = h;
  small.setTransform(m.a * k, m.b * k, m.c * k, m.d * k, m.e * k, m.f * k);
  small.translate(0, 8 * px);
  small.lineJoin = 'round';
  small.strokeStyle = t.shadow;
  small.globalAlpha = a * (t.day ? 0.05 : 0.15);
  for (const wide of [36, 20, 8]) {
    small.lineWidth = wide * px;
    small.stroke(shape);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(small.canvas, 0, 0, w / k, h / k);
  ctx.restore();
}

/** From here on the finer outlines of the water are worth drawing. */
const CLOSE = 0.95;
/** Nothing drawn in here lands on a great river. */
function onLand(ctx: Ctx, river: Stretch | null, draw: () => void): void {
  ctx.save();
  if (river) ctx.clip(river.land, 'evenodd');
  draw();
  ctx.restore();
}
/** Where a shape meets a great river, its outline follows the bank. */
function strokeBanks(ctx: Ctx, shape: Path2D, river: Stretch | null): void {
  if (!river) return;
  ctx.save();
  ctx.clip(shape);
  ctx.stroke(river.banks);
  ctx.restore();
}

function fillArea(ctx: Ctx, p: Path2D, colour: string, a: number, px: number, fill: number): void {
  ctx.fillStyle = ctx.strokeStyle = colour;
  ctx.globalAlpha = a * fill;
  ctx.fill(p);
  ctx.globalAlpha = a * 0.9;
  ctx.lineWidth = 1.3 * px;
  ctx.stroke(p);
}

/** Roads by class, then railways with sleepers, then ferry and launch lines. */
function paintWays(
  ctx: Ctx,
  v: Frame,
  m: MapModel,
  t: MapTheme,
  px: number,
  base: number,
  box: Box,
  net: Scene['net'],
): void {
  const grow = clamp(Math.pow(v.s / 1.2, 0.35), 0.75, 2.2);
  const widths = [2.3, 1.9, 1.3, 0.9];
  const from = [0, 0, 0.75, 2]; // smallest scale at which each class shows
  const back = (n: Scene['net']) => (net && net !== n ? 0.36 : 1);
  for (let c = 3; c >= 0; c--) {
    const tiles = m.roads[c];
    if (!tiles || v.s < from[c]!) continue;
    ctx.globalAlpha = base * (c < 2 ? 1 : 0.85) * back('road');
    ctx.strokeStyle = c < 2 ? t.roadMain : t.road;
    ctx.lineWidth = widths[c]! * grow * px * (v.s < 0.75 ? 0.6 : 1);
    tiles.each(box, (p) => ctx.stroke(p));
  }
  if (base <= 0.6) return;
  if (m.rail) {
    ctx.globalAlpha = base * back('rail');
    ctx.strokeStyle = t.rail;
    ctx.lineWidth = (v.s < 0.75 ? (net === 'rail' ? 1.6 : 0.9) : 1.7 * grow) * px;
    m.rail.each(box, (p) => ctx.stroke(p));
    if (v.s > 1.1) {
      ctx.strokeStyle = t.railGap;
      ctx.lineWidth = 0.9 * grow * px;
      ctx.lineCap = 'butt';
      ctx.setLineDash([5 * px, 5 * px]);
      m.rail.each(box, (p) => ctx.stroke(p));
      ctx.lineCap = 'round';
      ctx.setLineDash([]);
    }
  }
  if (m.ferries) {
    ctx.globalAlpha = base * back('river');
    ctx.strokeStyle = t.ferry;
    ctx.lineWidth = (net === 'river' ? 1.8 : 1.1) * grow * px;
    ctx.setLineDash([3 * px, 5 * px]);
    m.ferries.each(box, (p) => ctx.stroke(p));
  }
  ctx.setLineDash([]);
}

/**
 * The Bay of Bengal in map units. Beyond the borders its shore is a rough line along the coast of
 * India and Myanmar; inside, the edge runs under Bangladesh, so that the river mouths are water.
 */
const SHORE = [
  229, 1156, 134, 1179, 29, 1168, -97, 1190, -201, 1258, -222, 1392, -411, 1571, -1041, 2080, -9000,
  6000, -9000, 9000, 9000, 9000, 1330, 2409, 1309, 1860, 1141, 1616, 1047, 1504, 984, 1437, 917,
  1361, 878, 1250, 845, 1110, 800, 1000, 765, 885, 690, 860, 620, 760, 560, 690, 440, 830, 370, 920,
  270, 1000,
];
/**
 * 0 to 1: how far the neighbours are land. The country alone is an island of lights; on the real map
 * and around a chosen district, India and Myanmar are quiet land and only the Bay is water.
 */
function landAround(v: Frame, s: Shade): number {
  // Map units across the screen: about 1,000 and more show the whole country, 500 the longest district.
  const across = Math.min(v.W, v.H) / v.s;
  const chosen = s.focus.reduce((a, b) => a + b, 0) * clamp((900 - across) / 250, 0, 1);
  return clamp(Math.max((v.ground - BASE) / (1 - BASE), chosen), 0, 1);
}
let BAY: Path2D | null = null;
function bayPath(): Path2D {
  const p = new Path2D();
  addLine(p, Float32Array.from(SHORE), true);
  return p;
}

/** Sea, land, forest, water, roads and borders: everything that doesn't depend on what is chosen. */
function paintGround(
  ctx: Ctx,
  v: Frame,
  m: MapModel,
  s: Shade,
  sc: Scene,
  t: MapTheme,
  px: number,
  lands: readonly Path2D[],
): void {
  const base = v.ground;
  const box = seen(v);
  const real = landAround(v, s) * (1 - v.alone);
  paintShadow(ctx, m.sketch, px, t, (1 - real) * (1 - v.alone));
  ctx.strokeStyle = t.coast;
  ctx.lineWidth = 3 * px;
  ctx.stroke(lands[0]!); // shows only along the coast and the border
  ctx.fillStyle = t.land;
  lands.forEach((p) => ctx.fill(p));

  if (base > 0.5 && m.forest) {
    ctx.fillStyle = t.forest;
    ctx.globalAlpha = base;
    m.forest.each(box, (p) => ctx.fill(p, 'evenodd'));
  }
  // Lit districts sit a step brighter than the land around them.
  ctx.fillStyle = t.focus;
  m.districts.forEach((d, i) => {
    if (s.on[i]! <= 0.01) return;
    ctx.globalAlpha = s.on[i]! * (base > 0.5 ? 0.55 : 1);
    ctx.fill(d.path);
  });
  if (sc.focus !== undefined) paintFocusGround(ctx, m, s, sc, t, lands);
  const wet = Math.max(sc.water ?? 0, clamp(base * 1.6, 0, 1));
  const colour = waterFill(ctx, t, real);
  if (base > 0.02) {
    ctx.globalAlpha = wet;
    ctx.fillStyle = ctx.strokeStyle = colour;
    if (m.near && v.s > CLOSE) m.near.each(box, (p) => ctx.fill(p, 'evenodd'));
    else if (m.far) ctx.fill(m.far, 'evenodd');
    // The smaller rivers are hairlines.
    m.rivers.forEach(({ w, path }) => {
      if (w * v.s < 0.18) return;
      ctx.lineWidth = Math.max(w, 0.8 * px);
      ctx.stroke(path);
    });
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = sc.borders ? t.borderOn : t.border;
  ctx.lineWidth = px;
  lands.forEach((p) => ctx.stroke(p));
  m.districts.forEach((d, i) => {
    if (s.on[i]! <= 0.01) return;
    ctx.globalAlpha = s.on[i]!;
    ctx.strokeStyle = t.borderOn;
    ctx.stroke(d.path);
  });
  // The great rivers come after the borders, which end at their banks.
  const great = (v.s > CLOSE && m.greatNear) || m.great;
  if (base > 0.02 && great) {
    ctx.globalAlpha = wet;
    erase(ctx, () => ctx.fill(great.path, 'evenodd'));
    ctx.fillStyle = colour;
    ctx.fill(great.path, 'evenodd');
  }
  if (base > 0.3) paintWays(ctx, v, m, t, px, base, box, sc.net);
  ctx.globalAlpha = 1;
}
/** The chosen district's own ground, under its rivers. */
function paintFocusGround(
  ctx: Ctx,
  m: MapModel,
  s: Shade,
  sc: Scene,
  t: MapTheme,
  lands: readonly Path2D[],
): void {
  const i = m.index.get(sc.focus!);
  if (i === undefined || s.focus[i]! <= 0.01) return;
  ctx.fillStyle = t.focus;
  ctx.globalAlpha = s.focus[i]!;
  ctx.fill(lands.length > 1 ? lands[lands.length - 1]! : m.districts[i]!.path);
}
/**
 * The last full picture where it lies now, over a plain sketch of the country. Only what lies inside
 * the country is taken from it: its edges would show as a square on the photo behind the map.
 */
function paintShot(ctx: Ctx, v: Frame, m: MapModel, t: MapTheme, shot: Shot): void {
  ctx.fillStyle = t.land;
  ctx.fill(m.sketch);
  ctx.save();
  ctx.clip(m.sketch);
  const k = v.s / shot.s;
  const at = (now: number, then: number, size: number) =>
    ((then - now) * v.s + (size / 2) * (1 - k)) * v.dpr;
  ctx.setTransform(k, 0, 0, k, at(v.x, shot.x, v.W), at(v.y, shot.y, v.H));
  if (!shot.alone) ctx.clearRect(0, 0, shot.image.width, shot.image.height);
  ctx.drawImage(shot.image, 0, 0);
  ctx.restore();
}

export function paintLand(ctx: Ctx, v: Frame, m: MapModel, s: Shade, sc: Scene, t: MapTheme): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  // The sea stays clear: the photo or the quiet light behind the canvas shows there.
  ctx.clearRect(0, 0, v.W * v.dpr, v.H * v.dpr);
  const real = landAround(v, s) * (1 - v.alone);
  if (real > 0) {
    ctx.globalAlpha = real;
    ctx.fillStyle = t.abroad;
    ctx.fillRect(0, 0, v.W * v.dpr, v.H * v.dpr);
  }
  const px = toMap(ctx, v);
  if (real > 0) {
    const bay = (BAY ??= bayPath());
    ctx.globalAlpha = 1;
    erase(ctx, () => ctx.fill(bay));
    ctx.globalAlpha = real * BAY_TINT;
    ctx.fillStyle = t.water;
    ctx.fill(bay);
    ctx.globalAlpha = 1;
  }
  const det = sc.focus && v.s > 0.8 ? m.details.get(sc.focus) : undefined;
  const fi = sc.focus === undefined ? undefined : m.index.get(sc.focus);
  const focus = fi === undefined ? 0 : s.focus[fi]!;
  const shape = fi === undefined ? null : (det?.outline ?? m.districts[fi]!.path);
  ctx.lineJoin = ctx.lineCap = 'round';
  const river = fi === undefined ? null : m.riverAt(m.districts[fi]!, v.s > CLOSE);
  if (v.shot) {
    paintShot(ctx, v, m, t, v.shot);
    if (shape && focus > 0.01) {
      ctx.globalAlpha = focus;
      // Lines that were drawn small would lie across it as broad bands.
      erase(ctx, () => ctx.fill(shape));
      ctx.fillStyle = t.focus;
      onLand(ctx, river, () => ctx.fill(shape));
    }
  } else paintGround(ctx, v, m, s, sc, t, px, det ? [det.rest, det.near, det.outline] : [m.all]);
  ctx.globalAlpha = 1;
  const isle = v.isle !== null && v.alone > 0.01 ? m.district(v.isle) : undefined;
  if (isle) {
    // The country steps away and leaves the chosen district floating, with its own shadow. When
    // the page is left, it comes back round the same district.
    const own = (v.s > 0.8 && m.details.get(isle.id)?.outline) || isle.path;
    const a = v.alone * (isle.id === sc.focus ? focus : 1);
    const round = new Path2D();
    round.rect(-9000, -9000, 20000, 20000);
    round.addPath(own);
    ctx.globalAlpha = a;
    erase(ctx, () => ctx.fill(round, 'evenodd'));
    ctx.globalCompositeOperation = 'destination-over';
    paintShadow(ctx, own, px, t, a);
    ctx.globalCompositeOperation = 'source-over';
    // Its border runs down the middle of the great rivers: a strip of water would hang there, cut off
    // straight. Over a photo the land ends at the bank; on a faint map the river is even throughout.
    const great = (v.s > CLOSE && m.greatNear) || m.great;
    if (great) {
      ctx.save();
      ctx.globalAlpha = a;
      if (sc.alone !== 1) ctx.clip(own);
      erase(ctx, () => ctx.fill(great.path, 'evenodd'));
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  const area = (d: District, colour: string, a: number, fill: number) => {
    const at = m.riverAt(d, v.s > CLOSE);
    onLand(ctx, at, () => fillArea(ctx, d.path, colour, a, px, fill));
    ctx.globalAlpha = a * 0.9;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.3 * px;
    strokeBanks(ctx, d.path, at);
  };
  m.districts.forEach((d, i) => {
    if (s.warm[i]! > 0.01) area(d, t.warm, s.warm[i]!, 0.26);
  });
  const mark = (ids: readonly string[] | undefined, colour: string) =>
    ids?.forEach((id) => {
      const d = m.district(id);
      if (d) area(d, colour, 1, 0.34);
    });
  mark(sc.right, t.right);
  mark(sc.wrong, t.wrong);

  if (shape && focus > 0.01 && fi !== undefined) {
    onLand(ctx, river, () => {
      const im = m.photos.get(sc.focus!);
      if (im?.complete && im.naturalWidth && v.photo > 0.01) {
        const b = det?.box ?? m.districts[fi]!.box;
        const w = b[2] - b[0];
        const h = b[3] - b[1];
        const k = Math.max(w / im.naturalWidth, h / im.naturalHeight);
        ctx.save();
        ctx.clip(shape);
        ctx.globalAlpha = focus * v.photo;
        ctx.drawImage(
          im,
          b[0] + (w - im.naturalWidth * k) / 2,
          b[1] + (h - im.naturalHeight * k) / 2,
          im.naturalWidth * k,
          im.naturalHeight * k,
        );
        // Evening rises from the ground: a soft front climbs the picture.
        const front = b[3] - h * 1.45 * v.dusk;
        const veil = ctx.createLinearGradient(0, front, 0, front + h * 0.45);
        veil.addColorStop(0, `rgba(${rgb(t.sea)},0)`);
        veil.addColorStop(1, t.veil);
        ctx.fillStyle = veil;
        ctx.fillRect(b[0], b[1], w, h);
        ctx.restore();
      }
      ctx.globalAlpha = focus;
      if (det) {
        const on = new Set(sc.upazilas);
        ctx.strokeStyle = t.upazila;
        ctx.lineWidth = px;
        det.upazilas.forEach((u) => ctx.stroke(u.path));
        det.upazilas.forEach((u) => {
          if (on.has(u.id)) fillArea(ctx, u.path, t.warm, focus, px, 0.24);
        });
        ctx.globalAlpha = focus;
      }
      ctx.strokeStyle = t.warm;
      ctx.lineWidth = 1.6 * px;
      ctx.stroke(shape);
    });
    ctx.globalAlpha = focus;
    ctx.strokeStyle = t.warm;
    ctx.lineWidth = 1.6 * px;
    strokeBanks(ctx, shape, river);
  }
  ctx.globalAlpha = 1;
  if (sc.route && !v.shot) paintPoints(ctx, v, m, s, sc, t, null, 'back');
}

/* ---------- journey ---------- */
const runs = new WeakMap<Float32Array, Float32Array>();
const runOf = (l: Float32Array) => {
  let r = runs.get(l);
  if (!r) {
    r = lengths(l);
    runs.set(l, r);
  }
  return r;
};
/** 24px line glyphs: bus, train, launch. */
const VEHICLE = {
  road: 'M6 4.5h12A1.5 1.5 0 0 1 19.5 6v11h-15V6A1.5 1.5 0 0 1 6 4.5zM4.5 11.5h15M7 17v2.5M17 17v2.5',
  rail: 'M7.5 3.5h9A1.5 1.5 0 0 1 18 5v9.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a1.5 1.5 0 0 1 1.5-1.5zM6 10.5h12M8.5 16.5l-2 4M15.5 16.5l2 4',
  river: 'M3.5 13h17l-2.3 4.5H5.8L3.5 13zM6.5 13V8.5h11V13M10 8.5V5h4v3.5',
};
const glyphs = new Map<string, Path2D>();
/** The road part of a train trip is driven, a ferry crossing is sailed. */
function vehicleAt(r: RouteView, trip: number): keyof typeof VEHICLE {
  const sizes = r.parts.map((p) => {
    const l = runOf(p.line);
    return l[l.length - 1]!;
  });
  let left = trip * sizes.reduce((a, b) => a + b, 0);
  const i = sizes.findIndex((s) => (left -= s) <= 0);
  const kind = r.parts[i]?.kind;
  return kind === 'rail'
    ? 'rail'
    : kind === 'ferry' || kind === 'launch'
      ? 'river'
      : kind === 'road' || kind === 'local'
        ? 'road'
        : r.vehicle;
}

function paintRoute(ctx: Ctx, v: Frame, r: RouteView, t: MapTheme, ox: number, oy: number): void {
  if (r.line.length < 4) return;
  const run = runOf(r.line);
  const at = pointAt(r.line, run, v.trip);
  const draw = (l: Float32Array, last: number, x?: number, y?: number) => {
    ctx.beginPath();
    ctx.moveTo(l[0]! * v.s + ox, l[1]! * v.s + oy);
    for (let i = 1; i <= last; i++) ctx.lineTo(l[2 * i]! * v.s + ox, l[2 * i + 1]! * v.s + oy);
    if (x !== undefined && y !== undefined) ctx.lineTo(x * v.s + ox, y * v.s + oy);
    ctx.stroke();
  };
  const w = clamp(3 * Math.pow(v.s, 0.25), 3, 5);
  ctx.lineJoin = ctx.lineCap = 'round';
  if (v.trip < 1) {
    ctx.strokeStyle = t.route;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([2, 6]);
    draw(r.line, run.length - 1);
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = t.routeEdge;
  ctx.lineWidth = w + 4;
  draw(r.line, at.i, at.x, at.y);
  ctx.strokeStyle = t.route;
  ctx.lineWidth = w;
  draw(r.line, at.i, at.x, at.y);
  if (v.trip < 1) return;
  // A ferry crossing, a stretch off the mapped road, or the road to a station or ghat, shows as a dashed piece of the line.
  ctx.strokeStyle = t.routeEdge;
  ctx.lineWidth = w * 0.7;
  ctx.setLineDash([4, 7]);
  r.parts.forEach(
    (p) =>
      (p.kind === 'ferry' || p.kind === 'local' || (p.kind === 'road' && r.vehicle !== 'road')) &&
      draw(p.line, p.line.length / 2 - 1),
  );
  ctx.setLineDash([]);
}
function paintVehicle(ctx: Ctx, v: Frame, r: RouteView, t: MapTheme, ox: number, oy: number): void {
  if (v.trip <= 0 || v.trip >= 1 || r.line.length < 4) return;
  const at = pointAt(r.line, runOf(r.line), v.trip);
  const x = at.x * v.s + ox;
  const y = at.y * v.s + oy;
  const side = at.dx < 0 ? -1 : 1;
  ctx.globalAlpha = 1;
  ctx.fillStyle = t.route;
  ctx.strokeStyle = t.routeEdge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 17, 0, 7);
  ctx.stroke();
  ctx.fill();
  const kind = vehicleAt(r, v.trip);
  let g = glyphs.get(kind);
  if (!g) {
    g = new Path2D(VEHICLE[kind]);
    glyphs.set(kind, g);
  }
  ctx.save();
  ctx.translate(x - side * 10.8, y - 10.8 + Math.sin(v.trip * 90) * 0.6);
  ctx.scale(side * 0.9, 0.9);
  ctx.strokeStyle = t.onRoute;
  ctx.lineWidth = 1.9;
  ctx.stroke(g);
  ctx.restore();
}

/* ---------- names and pins ---------- */
function text(
  ctx: Ctx,
  s: string,
  x: number,
  y: number,
  size: number,
  weight: number,
  colour: string,
  halo: string,
): void {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = halo;
  ctx.lineWidth = 4;
  ctx.strokeText(s, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(s, x, y);
}
/** The name over one end of a trip. Names of centres can be long: they are cut to the room there is, and
 * stay clear of the edges and of the zoom buttons on the right. */
function endName(ctx: Ctx, v: Frame, name: string, x: number, y: number, t: MapTheme): void {
  const [left, right] = [8, v.W - 68];
  ctx.font = `600 16px ${FONT}`;
  let s = name;
  while (s.length > 4 && ctx.measureText(s).width > right - left)
    s = `${s.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
  const half = ctx.measureText(s).width / 2;
  text(ctx, s, Math.max(left + half, Math.min(right - half, x)), y, 16, 600, t.text, t.halo);
}
/** Where a name may move when its place is taken: half widths sideways, pixels down. */
const NEAR = [
  [0, 0],
  [0, -10],
  [0, 10],
  [0, -22],
  [0, 22],
  [-0.8, 0],
  [0.8, 0],
  [-0.8, 10],
  [0, 38],
] as const;
interface Name {
  s: string;
  x: number;
  y: number;
  size: number;
  colour: string;
  weight: number;
  must?: boolean;
  side?: number;
}
/** Names of rivers run along them, as on a paper map. */
function paintRiverNames(
  ctx: Ctx,
  v: Frame,
  m: MapModel,
  t: MapTheme,
  ox: number,
  oy: number,
  taken: Box[],
): void {
  ctx.font = `400 14px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const n of m.riverNames) {
    if (n.w * v.s < (n.w >= 4 ? 2.6 : 1.4)) continue;
    const x = n.x * v.s + ox;
    const y = n.y * v.s + oy;
    if (x < 30 || x > v.W - 30 || y < v.top || y > v.H - v.low) continue;
    const half = ctx.measureText(n.s).width / 2 + 4;
    const [bx, by] = [Math.abs(Math.cos(n.a)) * half + 6, Math.abs(Math.sin(n.a)) * half + 6];
    const box: Box = [x - bx, y - by, x + bx, y + by];
    if (taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]))
      continue;
    taken.push(box);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(n.a);
    ctx.strokeStyle = t.halo;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.7;
    ctx.strokeText(n.s, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = t.ferry;
    ctx.fillText(n.s, 0, 0);
    ctx.restore();
  }
}
function paintNames(
  ctx: Ctx,
  v: Frame,
  m: MapModel,
  sc: Scene,
  t: MapTheme,
  ox: number,
  oy: number,
): void {
  const over = sc.quietUnder ? null : v.under;
  if (sc.labels === 'none' && !sc.lead && !over && !sc.places) return;
  const taken: Box[] = [];
  sc.pins?.forEach((p) => {
    const x = p.x * v.s + ox;
    const y = p.y * v.s + oy;
    if (p.label) taken.push([x - 44, y - 34, x + 44, y + 10]);
  });
  const list: Name[] = [];
  const named = new Set(sc.named);
  const chosen = new Set(sc.upazilas);
  const det = sc.focus ? m.details.get(sc.focus) : undefined;
  if (sc.labels === 'upazila' && det)
    det.upazilas
      .slice()
      .sort((a, b) => Number(chosen.has(b.id)) - Number(chosen.has(a.id)))
      .forEach((u) => {
        if (u.name && (v.s > 2.2 || chosen.has(u.id)))
          list.push({
            s: u.name,
            x: u.label[0],
            y: u.label[1],
            size: 14,
            colour: t.text,
            weight: 600,
            must: true,
          });
      });
  // Under a tenth (a phone on its side) the country is smaller than its names.
  if (v.s > 0.1 && v.s < 1.55)
    sc.areas?.forEach((a) =>
      list.push({
        s: a.name,
        x: a.x,
        y: a.y,
        size: v.W < 360 ? 14 : 16,
        colour: t.text,
        weight: 600,
        must: true,
      }),
    );
  if (over) named.add(over);
  sc.places?.forEach((a) =>
    list.push({ s: a.name, x: a.x, y: a.y, size: 14, colour: t.text, weight: 400 }),
  );
  if (v.ground > 0.6) paintRiverNames(ctx, v, m, t, ox, oy, taken);
  const first = (id: string) =>
    Number(id === over) * 4 + Number(named.has(id)) * 2 + Number(id === sc.lead);
  m.districts
    .slice()
    .sort((a, b) => first(b.id) - first(a.id) || b.total - a.total)
    .forEach((d) => {
      if (d.id === sc.focus && (sc.labels === 'upazila' || sc.quiet)) return;
      if ((sc.route?.districts?.find((x) => x.id === d.id)?.at ?? 0) > v.trip) return; // named as the journey enters it
      const lead = d.id === sc.lead;
      const hot = lead || named.has(d.id) || (!!sc.only?.includes(d.id) && !sc.focus);
      if (
        !lead &&
        d.id !== over &&
        (sc.labels === 'none' ||
          (sc.labels === 'named' && !named.has(d.id)) ||
          (!hot && v.s < 1.55))
      )
        return;
      const n: Name = {
        s: d.name,
        x: d.label[0],
        y: d.label[1],
        size: (named.has(d.id) || lead) && v.W >= 360 ? 16 : 14,
        colour: hot ? t.text : t.soft,
        weight: hot ? 600 : 400,
      };
      if (lead && v.s < 1.55) n.side = (d.box[2] - d.box[0]) / 2;
      list.push(n);
    });
  for (const n of list) {
    let x = n.x * v.s + ox;
    let y = n.y * v.s + oy;
    if (x < -30 || y < v.top || x > v.W + 30 || y > v.H - v.low) continue;
    ctx.font = `${n.weight} ${n.size}px ${FONT}`;
    const w = ctx.measureText(n.s).width / 2 + 3;
    const h = n.size * 0.7;
    if (n.side !== undefined) {
      // Too small to carry its name: the name stands to the left, joined by a short line.
      const y0 = y;
      const from = x - n.side * v.s;
      x = Math.max(w + 10, from - 20 - w);
      y += 20;
      const join = (colour: string, width: number) => {
        ctx.strokeStyle = colour;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x + w - 1, y - 3);
        ctx.lineTo(from, y0 + 4);
        ctx.stroke();
      };
      join(t.halo, 5);
      join(t.warm, 1.5);
    }
    // Half a name at the edge of the screen says nothing.
    if (n.side === undefined && (x - w < 2 || x + w > v.W - 2)) continue;
    // A name that has to show looks for room: a little up or down, then beside its place.
    const spot = (n.must ? NEAR : NEAR.slice(0, 1))
      .map(([dx, dy]): Box => [x + dx * w - w, y + dy - h, x + dx * w + w, y + dy + h])
      .find(
        (q) =>
          (n.side !== undefined || (q[0] > 1 && q[2] < v.W - 1)) &&
          !taken.some((b) => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1]),
      );
    if (!spot) continue;
    taken.push(spot);
    text(ctx, n.s, (spot[0] + spot[2]) / 2, spot[1] + h, n.size, n.weight, n.colour, t.halo);
  }
}
function paintPick(
  ctx: Ctx,
  v: Frame,
  p: Point,
  R: number,
  t: MapTheme,
  ox: number,
  oy: number,
): void {
  const x = (p.x * v.s + ox) * v.dpr;
  const y = (p.y * v.s + oy) * v.dpr;
  const big = sprite(t, 'warm', R * v.dpr * (t.day ? 1.1 : 1.9), false);
  ctx.drawImage(big, x - big.width / 2, y - big.width / 2);
  ctx.strokeStyle = t.warm;
  ctx.lineWidth = 1.8 * v.dpr;
  ctx.beginPath();
  ctx.arc(x, y, (R * 0.55 + 9) * v.dpr, 0, 7);
  ctx.stroke();
}

/* ---------- everything above the land ---------- */
/** Size of a light on screen: few lights are drawn larger than thousands. */
function lightSize(v: Frame, s: Shade, sc: Scene): number {
  const few = !sc.points || sc.focus || !s.lit || s.lit > 420 ? 1 : s.lit > 80 ? 1.4 : 1.9;
  return v.s < FAR
    ? clamp(5.4 * Math.sqrt(v.s), v.s < TINY ? 2.2 : 2.7, 5.2) * (sc.glow ? 1.08 : few)
    : clamp(8.6 * Math.pow(v.s, 0.56), 8, 34) * (sc.glow ?? 0.68);
}
/**
 * The service points. On a journey the ones away from the road (`back`) belong to the land canvas,
 * which stays as it is while the vehicle runs; only the ones it passes (`met`) are drawn each frame.
 */
function paintPoints(
  ctx: Ctx,
  v: Frame,
  m: MapModel,
  s: Shade,
  sc: Scene,
  t: MapTheme,
  wave: number | null,
  which: 'all' | 'back' | 'met',
): void {
  const far = v.s < FAR;
  const R = lightSize(v, s, sc);
  const light = sprite(t, 'light', R * v.dpr, false);
  const warm = sprite(t, 'warm', R * v.dpr, false);
  const flare = sprite(t, 'warm', Math.max(9, R * 2.3) * v.dpr, false);
  const ox = v.W / 2 - v.x * v.s;
  const oy = v.H / 2 - v.y * v.s;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const edge = R * 1.2;
  const dot = (sp: HTMLCanvasElement, x: number, y: number) =>
    ctx.drawImage(sp, x * v.dpr - sp.width / 2, y * v.dpr - sp.width / 2);
  const groups = far || (v.s < 3.2 && !sc.focus) ? crowdFor(m, v.s, !!v.shot) : null;
  groups?.sum.fill(0);
  const onWay = sc.route?.points;
  const list = which === 'met' ? m.points.filter((p) => onWay?.has(p.id)) : m.points;
  for (const p of list) {
    const met = onWay?.get(p.id);
    if (which === 'back' && met !== undefined) continue;
    const reached = met !== undefined && v.trip >= met;
    let a = reached ? 1 : s.points[p.i]!;
    if (a < 0.015) continue;
    const x = p.x * v.s + ox;
    const y = p.y * v.s + oy;
    if (x < -edge || y < -edge || x > v.W + edge || y > v.H + edge) continue;
    if (wave !== null) {
      // The country lights up from the Bay of Bengal northwards.
      const w = wave - (((1346 - p.y) / 1325) * WAVE * 0.86 + p.jitter * WAVE * 0.14);
      if (w <= 0) continue;
      if (w < FLARE) {
        const u = 1 - w / FLARE;
        ctx.globalAlpha = a * u * u * 0.5;
        dot(flare, x, y);
        a *= clamp(w / 90, 0, 1);
      }
    } else if (reached && v.trip < 1) {
      const u = 1 - ((v.trip - met) * v.tripMs) / FLARE;
      if (u > 0) {
        ctx.globalAlpha = u;
        dot(flare, x, y);
      }
    }
    const mine = reached || s.warmPoint[p.i]!;
    if (groups) {
      const k = groups.group[p.i]! * 8 + (mine ? 4 : 0);
      groups.sum[k]! += x * a;
      groups.sum[k + 1]! += y * a;
      groups.sum[k + 2]! += a;
      if (a > groups.sum[k + 3]!) groups.sum[k + 3] = a;
    } else {
      ctx.globalAlpha = a;
      dot(mine ? warm : light, x, y);
    }
  }
  if (groups)
    for (let k = 0; k < groups.sum.length; k += 4) {
      const a = groups.sum[k + 2]!;
      if (a < 0.015) continue;
      const top = groups.sum[k + 3]!;
      ctx.globalAlpha = top;
      const tone = k % 8 ? 'warm' : 'light';
      const sp = far ? sprite(t, tone, R * v.dpr, true, heatOf(a / top)) : k % 8 ? warm : light;
      dot(sp, groups.sum[k]! / a, groups.sum[k + 1]! / a);
    }
  ctx.globalAlpha = 1;
}

export function paintLights(
  ctx: Ctx,
  v: Frame,
  m: MapModel,
  s: Shade,
  sc: Scene,
  t: MapTheme,
  wave: number | null,
): void {
  const real = v.ground > 0.6;
  const R = lightSize(v, s, sc);
  const strength = sc.haze ?? (sc.only || sc.points || real ? 0.14 : sc.glow ? 0.5 : 0.3);
  const haze =
    clamp(2 - v.s * 1.2, 0, 1) * strength * (wave === null ? 1 : clamp(wave / WAVE, 0, 1));
  if (haze > 0.02 && !t.day) {
    toMap(ctx, v);
    ctx.globalAlpha = Math.min(1, haze);
    ctx.drawImage(m.haze, 0, 0, 1000, 1400);
  }
  const ox = v.W / 2 - v.x * v.s;
  const oy = v.H / 2 - v.y * v.s;
  if (sc.route) {
    const px = toMap(ctx, v);
    sc.route.districts?.forEach(({ id, at }) => {
      const d = m.district(id);
      const a = clamp((v.trip - at) * 14, 0, 1);
      if (!d || a <= 0) return;
      onLand(ctx, m.riverAt(d, v.s > CLOSE), () =>
        fillArea(ctx, d.path, t.warm, a * 0.6, px, 0.13),
      );
    });
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    paintRoute(ctx, v, sc.route, t, ox, oy);
  }
  paintPoints(ctx, v, m, s, sc, t, wave, sc.route ? 'met' : 'all');
  const pick = sc.pick ? m.byId.get(sc.pick) : undefined;
  if (pick) paintPick(ctx, v, pick, R, t, ox, oy);
  ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  if (sc.ring) {
    ctx.beginPath();
    ctx.arc(sc.ring.x * v.s + ox, sc.ring.y * v.s + oy, sc.ring.r * v.s, 0, 7);
    ctx.fillStyle = ctx.strokeStyle = t.warm;
    ctx.globalAlpha = 0.08;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  const under = v.under && v.under !== sc.focus ? m.district(v.under) : undefined;
  if (under) {
    const px = toMap(ctx, v);
    ctx.strokeStyle = t.text;
    ctx.lineWidth = 1.4 * px;
    ctx.globalAlpha = 0.75;
    const river = m.riverAt(under, v.s > CLOSE);
    onLand(ctx, river, () => ctx.stroke(under.path));
    strokeBanks(ctx, under.path, river);
    ctx.globalAlpha = 1;
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  }
  if (sc.link) {
    const [x0, y0, x1, y1] = sc.link;
    ctx.strokeStyle = t.warm;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x0 * v.s + ox, y0 * v.s + oy);
    ctx.lineTo(x1 * v.s + ox, y1 * v.s + oy);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  paintNames(ctx, v, m, sc, t, ox, oy);
  sc.pins?.forEach((p) => {
    const x = p.x * v.s + ox;
    const y = p.y * v.s + oy;
    ctx.fillStyle = p.kind === 'from' ? t.routeEdge : t.route;
    ctx.strokeStyle = p.kind === 'from' ? t.route : t.routeEdge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, p.kind === 'stop' ? 4.5 : 7, 0, 7);
    ctx.fill();
    ctx.stroke();
    if (p.label) endName(ctx, v, p.label, x, y - 28, t);
  });
  if (sc.route) paintVehicle(ctx, v, sc.route, t, ox, oy);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/* ---------- a flare from one place ---------- */
export const BURST = 1100;
export interface Burst {
  x: number;
  y: number;
  t0: number;
}
export function paintBursts(
  ctx: Ctx,
  v: Frame,
  bursts: readonly Burst[],
  t: MapTheme,
  now: number,
): void {
  if (!bursts.length) return;
  ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  ctx.strokeStyle = ctx.fillStyle = t.warm;
  ctx.lineCap = 'round';
  for (const b of bursts) {
    const u = clamp((now - b.t0) / BURST, 0, 1);
    const x = (b.x - v.x) * v.s + v.W / 2;
    const y = (b.y - v.y) * v.s + v.H / 2;
    const out = 1 - Math.pow(1 - u, 3);
    ctx.globalAlpha = (1 - u) * 0.9;
    ctx.lineWidth = 2.5 * (1 - u) + 0.5;
    ctx.beginPath();
    ctx.arc(x, y, 14 + out * 110, 0, 7);
    ctx.stroke();
    // Short rays, each a little different, like a lamp being lit.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.2;
      const far = 26 + out * (62 + ((i * 37) % 5) * 9);
      const len = 12 * (1 - u);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
      ctx.lineTo(x + Math.cos(a) * (far + len), y + Math.sin(a) * (far + len));
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
