// The live map behind the app: camera, easing, touch. One instance for the whole app, so moving
// between pages moves the same map. Pages use it through AtlasProvider.tsx.
import { clamp, flight, viewFor, type Cam } from './geometry.ts';
import type { MapModel } from './model.ts';
import {
  BASE,
  BURST,
  FLARE,
  forgetSprites,
  paintBursts,
  paintLand,
  paintLights,
  shadeFor,
  WAVE,
  type Burst,
  type Frame,
  type Shade,
  type Shot,
} from './paint.ts';
import { readMapTheme, type MapTheme } from './theme.ts';
import type { Handlers, Hit, MapPoint, Scene, View } from './types.ts';
import { calm } from '../motion-gate.ts';

/**
 * none: the page scrolls over the map. tap: taps count, the page still scrolls. full: drag and pinch.
 * still: taps count and nothing moves, so all of the map stays in view.
 */
export type Mode = 'none' | 'tap' | 'still' | 'full';
const MAX_SCALE = 90;
/** Pixels per CSS pixel worth drawing: fewer on phones with little memory. */
const sharpest = () =>
  ((navigator as { deviceMemory?: number }).deviceMemory ?? 4) <= 2 ? 1.5 : 2;

interface Trip {
  key: string;
  t0: number;
  ms: number;
  at: number;
  told: number;
  tell?: ((t: number) => void) | undefined;
}

export class AtlasEngine {
  private W = 0;
  private H = 0;
  private dpr = 1;
  private cam: Cam = { x: 485, y: 685, s: 0.3 };
  private goal: Cam | null = null;
  private minScale = 0.2;
  private scene: Scene = {};
  private last: View = {};
  private shade: Shade;
  private want: Shade;
  private photo = 0;
  private dusk = 0;
  /** How much of the real map shows now; it fades as pages change. */
  private ground = BASE;
  /** How far the country round the chosen district has stepped away. */
  private alone = 0;
  private flight: {
    at: (t: number) => readonly [number, number, number];
    t0: number;
    ms: number;
  } | null = null;
  private spin: [number, number] | null = null;
  private waveAt: number | null = null;
  private trip: Trip = { key: '', t0: 0, ms: 1, at: 1, told: -1 };
  private bursts: Burst[] = [];
  /** District under the mouse: outlined and named. */
  private under: string | null = null;
  private raf = 0;
  private prev = 0;
  private landDirty = true;
  /** The phone can't redraw the land in every frame; `late` counts slow frames in a row. */
  private slow = false;
  private late = 0;
  /** The last frame redrew the land in full, and the camera it had. */
  private full = false;
  private landCam: Cam | null = null;
  /** That picture showed one floating district, and which one floats now. */
  private landAlone = false;
  private isle: string | null = null;
  private shot: Shot | null = null;
  /** A finger or the wheel is moving the map. */
  private held = false;
  private restTimer = 0;
  private clip = { top: 0, low: 0 };
  private mode: Mode = 'none';
  private on: Handlers = {};
  private theme: MapTheme;
  private readonly off: (() => void)[] = [];
  private readonly el: HTMLElement;
  private readonly base: HTMLCanvasElement;
  private readonly lights: HTMLCanvasElement;
  readonly model: MapModel;

  constructor(
    el: HTMLElement,
    base: HTMLCanvasElement,
    lights: HTMLCanvasElement,
    model: MapModel,
  ) {
    this.el = el;
    this.base = base;
    this.lights = lights;
    this.model = model;
    this.theme = readMapTheme();
    this.shade = shadeFor(model, {});
    this.want = shadeFor(model, {});
    this.size();
    this.cam = viewFor(model.box, this.W, this.H);
    this.gestures();
    const shown = () => {
      if (!document.hidden) this.kick();
    };
    document.addEventListener('visibilitychange', shown);
    this.off.push(() => document.removeEventListener('visibilitychange', shown));
    void document.fonts?.ready.then(() => this.kick());
  }
  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.restTimer);
    this.off.forEach((f) => f());
  }

  /** Call when the stage element may have changed size. */
  resize(): void {
    if (this.el.clientWidth === this.W && this.el.clientHeight === this.H) return;
    const turned = this.el.clientWidth !== this.W;
    this.size();
    // A phone's address bar changes only the height: keep the view steady then.
    if (turned || this.W > 700) this.go(this.last, 0);
    this.kick();
  }
  private size(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, sharpest());
    this.W = this.el.clientWidth || 1;
    this.H = this.el.clientHeight || 1;
    for (const c of [this.base, this.lights]) {
      c.width = Math.round(this.W * this.dpr);
      c.height = Math.round(this.H * this.dpr);
    }
    this.minScale = viewFor(this.model.box, this.W, this.H).s;
    this.landCam = this.shot = null;
  }
  refreshTheme(): void {
    this.theme = readMapTheme();
    forgetSprites();
    this.kick();
  }
  /** The service points arrive after the outlines: they fade in from dark. */
  setPoints(points: readonly MapPoint[]): void {
    this.model.setPoints(points);
    this.want = shadeFor(this.model, this.scene);
    this.shade = shadeFor(this.model, this.scene);
    this.shade.points.fill(0);
    this.kick();
  }
  /** A district's photo, drawn inside its outline when a scene asks for it. `ready`: it can show. */
  setPhoto(id: string, src: string, ready?: () => void): void {
    let im = this.model.photos.get(id);
    if (im?.complete) {
      ready?.();
      return;
    }
    if (!im) {
      im = new Image();
      this.model.photos.set(id, im);
      im.onload = () => this.kick();
      im.onerror = () => this.model.photos.delete(id);
      im.src = src;
    }
    if (ready) im.addEventListener('load', ready);
  }
  /** Something new to draw (a layer, a photo, a font). */
  kick(): void {
    this.landDirty = true;
    if (!this.raf && !document.hidden) this.raf = requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number): void => {
    this.raf = 0;
    const gap = now - (this.prev || now);
    // Two very slow frames or four slow ones, each with a full picture: from now on this phone gets
    // the lighter way.
    if (this.full && !this.slow)
      this.late = gap > 60 ? this.late + 2 : gap > 30 ? this.late + 1 : 0;
    if (this.late > 3) this.slow = true;
    const dt = Math.min(64, gap);
    this.prev = now;
    let more = false;
    let land = this.landDirty;
    this.landDirty = false;
    if (this.flight) {
      const t = clamp((now - this.flight.t0) / this.flight.ms, 0, 1);
      const [x, y, w] = this.flight.at(t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
      this.cam = { x, y, s: this.W / w };
      land = true;
      if (t < 1) more = true;
      else this.flight = null;
    }
    if (this.spin) {
      this.cam.x -= (this.spin[0] * dt) / this.cam.s;
      this.cam.y -= (this.spin[1] * dt) / this.cam.s;
      this.bound();
      const k = Math.exp(-dt / 160);
      this.spin = [this.spin[0] * k, this.spin[1] * k];
      land = true;
      if (Math.hypot(this.spin[0], this.spin[1]) < 0.02) this.spin = null;
      else more = true;
    }
    const k = calm() ? 1 : 1 - Math.exp(-dt / 110);
    for (const n of ['points', 'warm', 'focus', 'on'] as const) {
      const c = this.shade[n];
      const g = this.want[n];
      for (let i = 0; i < c.length; i++) {
        const d = g[i]! - c[i]!;
        if (!d) continue;
        if (Math.abs(d) < 0.006) c[i] = g[i]!;
        else {
          c[i]! += d * k;
          more = true;
        }
        // On a journey the lights away from the road are on the land canvas.
        if (n !== 'points' || this.scene.route) land = true;
      }
    }
    const photo = this.scene.photo ?? 0;
    if (this.photo !== photo) {
      this.photo =
        Math.abs(photo - this.photo) < 0.01
          ? photo
          : this.photo + (photo - this.photo) * (calm() ? 1 : 1 - Math.exp(-dt / 260));
      land = true;
      if (this.photo !== photo) more = true;
    }
    const dusk = this.scene.dusk ?? 1;
    if (this.dusk !== dusk) {
      // Steady, not eased: evening comes up like a tide, in about 1.3 seconds.
      const step = calm() ? 1 : dt / 1300;
      this.dusk =
        Math.abs(dusk - this.dusk) <= step ? dusk : this.dusk + Math.sign(dusk - this.dusk) * step;
      land = true;
      if (this.dusk !== dusk) more = true;
    }
    const ground = this.groundFor(this.scene);
    if (this.ground !== ground) {
      this.ground =
        Math.abs(ground - this.ground) < 0.01 || calm()
          ? ground
          : this.ground + (ground - this.ground) * (1 - Math.exp(-dt / 170));
      land = true;
      if (this.ground !== ground) more = true;
    }
    const alone = this.scene.alone ?? 0;
    if (this.alone !== alone) {
      this.alone =
        Math.abs(alone - this.alone) < 0.01 || calm()
          ? alone
          : this.alone + (alone - this.alone) * (1 - Math.exp(-dt / 220));
      land = true;
      if (this.alone !== alone) more = true;
    }
    let wave: number | null = null;
    if (this.waveAt !== null) {
      wave = now - this.waveAt;
      if (wave > WAVE + FLARE) this.waveAt = wave = null;
      else more = true;
    }
    if (this.scene.route && this.trip.at < 1) {
      const t = clamp((now - this.trip.t0) / this.trip.ms, 0, 1);
      this.trip.at = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      if (this.trip.at - this.trip.told > 0.012 || t === 1) {
        this.trip.told = this.trip.at;
        this.trip.tell?.(this.trip.at);
      }
      if (t < 1) more = true;
    }
    this.bursts = this.bursts.filter((b) => now - b.t0 < BURST);
    if (this.bursts.length) more = true;
    const moving = !!this.flight || !!this.spin || this.held;
    const v = this.view(land && moving && this.slow ? this.lastPicture() : null);
    this.full = land && !v.shot;
    if (land) {
      paintLand(this.base.getContext('2d')!, v, this.model, this.shade, this.scene, this.theme);
      if (v.shot) {
        // The full picture follows once the map rests.
        window.clearTimeout(this.restTimer);
        this.restTimer = window.setTimeout(() => this.kick(), 120);
      } else {
        this.landCam = { ...this.cam };
        this.landAlone = this.alone > 0.5;
        this.shot = null;
      }
    }
    const x = this.lights.getContext('2d')!;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, this.lights.width, this.lights.height);
    paintLights(x, v, this.model, this.shade, this.scene, this.theme, wave);
    paintBursts(x, v, this.bursts, this.theme, now);
    if (more && !document.hidden) this.raf = requestAnimationFrame(this.frame);
    else this.prev = 0;
  };
  /** How much of the real map to show: more as the map comes closer, where a page asks for that. */
  private groundFor({ base = BASE, close }: Scene): number {
    return close === undefined
      ? base
      : base + (close - base) * clamp((this.cam.s - 1.1) / 1.2, 0, 1);
  }
  /**
   * On a slow phone a full picture takes longer than a frame. While the map moves, the last one is
   * stretched along instead; a drag that leaves it behind gets a new one.
   */
  private lastPicture(): Shot | null {
    const c = this.landCam;
    if (!c) return null;
    const k = this.cam.s / c.s;
    const gone = Math.hypot(this.cam.x - c.x, this.cam.y - c.y) * this.cam.s > this.W * 0.6;
    if (!this.flight && (gone || k > 2.5 || k < 0.5)) return null;
    if (!this.shot) {
      const image = document.createElement('canvas');
      image.width = this.base.width;
      image.height = this.base.height;
      image.getContext('2d')!.drawImage(this.base, 0, 0);
      this.shot = { image, ...c, alone: this.landAlone };
    }
    return this.shot;
  }
  private view(shot: Shot | null): Frame {
    return {
      ...this.cam,
      W: this.W,
      H: this.H,
      dpr: this.dpr,
      ...this.clip,
      photo: this.photo,
      dusk: this.dusk,
      ground: this.ground,
      alone: this.alone,
      isle: this.isle,
      trip: this.trip.at,
      tripMs: this.trip.ms,
      under: this.under,
      shot,
    };
  }

  /** Move the camera and change what is lit. ms 0 cuts; otherwise the distance decides. */
  go(view: View, ms?: number): void {
    this.last = { ...this.last, ...view };
    const l = this.last;
    if (view.scene) this.setScene(view.scene);
    this.spin = null;
    const pad = typeof l.pad === 'function' ? l.pad(this.W, this.H) : l.pad;
    const c = viewFor(this.model.boxFor(l.fit), this.W, this.H, pad, l.maxScale ?? 60);
    this.clip =
      this.W < 900
        ? { top: pad?.t ?? 0, low: Math.max(0, (pad?.b ?? 0) - 20) }
        : { top: 16, low: 0 };
    this.goal = c;
    const f = flight([this.cam.x, this.cam.y, this.W / this.cam.s], [c.x, c.y, this.W / c.s]);
    const dur = ms ?? clamp(f.length * 620, 380, 1250);
    if (dur === 0 || calm() || !isFinite(f.length)) {
      this.cam = c;
      this.flight = null;
      if (ms === 0) {
        this.shade = shadeFor(this.model, this.scene);
        this.photo = this.scene.photo ?? 0;
        this.dusk = this.scene.dusk ?? 1;
        this.ground = this.groundFor(this.scene);
        this.alone = this.scene.alone ?? 0;
      }
    } else this.flight = { at: f.at, t0: performance.now(), ms: dur };
    this.kick();
  }
  /** Change the lights; the camera stays where it is. */
  light(scene: Scene): void {
    this.last = { ...this.last, scene };
    this.setScene(scene);
    this.kick();
  }
  private setScene(scene: Scene): void {
    if (!scene.route) this.trip = { key: '', t0: 0, ms: 1, at: 1, told: -1 };
    else if (scene.route.key !== this.trip.key)
      this.trip = { key: scene.route.key, t0: 0, ms: 1, at: 1, told: -1 };
    // A photo that is about to appear starts in daylight.
    if (scene.dusk === 0 && scene.focus !== this.scene.focus) this.dusk = 0;
    if (scene.alone && scene.focus) this.isle = scene.focus;
    this.scene = scene;
    this.want = shadeFor(this.model, scene);
    this.shade.warmPoint = this.want.warmPoint;
    this.shade.lit = this.want.lit;
  }
  /** Draw the journey from the start; `tell` hears how far along it is, 0 to 1. */
  play(ms: number, tell?: (t: number) => void, wait = 500): void {
    if (calm()) {
      this.trip = { ...this.trip, at: 1, tell };
      tell?.(1);
    } else {
      this.trip = { ...this.trip, t0: performance.now() + wait, ms, at: 0, told: -1, tell };
      tell?.(0);
    }
    this.kick();
  }
  /** Jump to the end of the journey. */
  skip(): void {
    this.trip.at = 1;
    this.trip.tell?.(1);
    this.kick();
  }
  /** The country lights up from the sea northwards. */
  wave(): void {
    if (calm()) return;
    this.waveAt = performance.now() + 120;
    this.kick();
  }
  /** A flare from one place: found it, or a stamp landing. */
  burst(x: number, y: number): void {
    if (calm()) return;
    this.bursts.push({ x, y, t0: performance.now() + 60 });
    this.kick();
  }
  zoom(f: number): void {
    const { x, y, s } = this.cam;
    const to = clamp(s * f, this.minScale * 0.75, MAX_SCALE);
    this.flight = {
      at: (t) => [x, y, this.W / (s * Math.pow(to / s, t))],
      t0: performance.now(),
      ms: calm() ? 1 : 260,
    };
    this.on.moved?.();
    this.kick();
  }
  /** CSS pixels per map unit now. */
  get scale(): number {
    return this.cam.s;
  }
  /** Has the reader moved away from where the page put the camera? */
  drifted(): boolean {
    const g = this.goal;
    return (
      !!g &&
      (Math.abs(Math.log(this.cam.s / g.s)) > 0.12 ||
        Math.hypot(this.cam.x - g.x, this.cam.y - g.y) * g.s > this.W * 0.2)
    );
  }
  interact(mode: Mode, on: Handlers = {}): void {
    this.mode = mode;
    this.on = on;
    this.under = null;
    this.el.style.touchAction = mode === 'full' || mode === 'still' ? 'none' : 'pan-y';
    this.el.style.cursor = '';
  }
  /** Where a map position is on the stage now, in CSS pixels. */
  screen(x: number, y: number): [number, number] {
    return [(x - this.cam.x) * this.cam.s + this.W / 2, (y - this.cam.y) * this.cam.s + this.H / 2];
  }
  /** Draw one still map into a canvas on the page. */
  still(cv: HTMLCanvasElement, o: View): void {
    const W = cv.clientWidth;
    const H = cv.clientHeight;
    if (!W || !H) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = W * dpr;
    cv.height = H * dpr;
    const sc = o.scene ?? {};
    const pad = typeof o.pad === 'function' ? o.pad(W, H) : o.pad;
    const v: Frame = {
      ...viewFor(this.model.boxFor(o.fit), W, H, pad, o.maxScale),
      W,
      H,
      dpr,
      top: 0,
      low: 0,
      photo: sc.photo ?? 0,
      dusk: sc.dusk ?? 1,
      ground: sc.base ?? BASE,
      alone: sc.alone ?? 0,
      isle: sc.focus ?? null,
      trip: 1,
      tripMs: 1,
      under: null,
      shot: null,
    };
    const ctx = cv.getContext('2d')!;
    const s = shadeFor(this.model, sc);
    paintLand(ctx, v, this.model, s, sc, this.theme);
    paintLights(ctx, v, this.model, s, sc, this.theme, null);
  }

  /* ---------- touch, mouse, wheel ---------- */
  private bound(): void {
    const b = this.model.box;
    this.cam.s = clamp(this.cam.s, this.minScale * 0.75, MAX_SCALE);
    this.cam.x = clamp(this.cam.x, b[0], b[2]);
    this.cam.y = clamp(this.cam.y, b[1], b[3]);
  }
  private zoomAt(px: number, py: number, f: number): void {
    const x = (px - this.W / 2) / this.cam.s + this.cam.x;
    const y = (py - this.H / 2) / this.cam.s + this.cam.y;
    this.cam.s = clamp(this.cam.s * f, this.minScale * 0.75, MAX_SCALE);
    this.cam.x = x - (px - this.W / 2) / this.cam.s;
    this.cam.y = y - (py - this.H / 2) / this.cam.s;
    this.bound();
  }
  private hit(px: number, py: number): Hit {
    const x = (px - this.W / 2) / this.cam.s + this.cam.x;
    const y = (py - this.H / 2) / this.cam.s + this.cam.y;
    let point: string | null = null;
    let best = 24 / this.cam.s;
    // On a journey only the places beside the line can be tapped; elsewhere the lit ones.
    const met = this.scene.route?.points;
    if (this.on.points)
      for (const p of this.model.points) {
        if (met ? !met.has(p.id) : this.want.points[p.i]! < 0.5) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < best) {
          best = d;
          point = p.id;
        }
      }
    const ctx = this.lights.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // A finger is wide and some districts are 24 px: take the nearest outline within half a fingertip.
    const d = this.model.districtAt(ctx, x, y, 22 / this.cam.s);
    return { district: d?.id ?? null, point, x, y };
  }
  private gestures(): void {
    const el = this.el;
    const P = new Map<number, [number, number]>();
    let moved = 0;
    let last: { d: number; cx: number; cy: number } | null = null;
    let vel: [number, number] = [0, 0];
    let t0 = 0;
    let wheelTimer = 0;
    const local = (e: MouseEvent): [number, number] => {
      const r = el.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const listen = <
      K extends
        'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'pointerleave' | 'wheel',
    >(
      k: K,
      f: (e: HTMLElementEventMap[K]) => void,
      o?: AddEventListenerOptions,
    ) => {
      el.addEventListener(k, f, o);
      this.off.push(() => el.removeEventListener(k, f, o));
    };
    listen('pointerdown', (e) => {
      if (this.mode === 'none') return;
      P.set(e.pointerId, [e.clientX, e.clientY]);
      moved = P.size > 1 ? 99 : 0;
      last = null;
      vel = [0, 0];
      t0 = e.timeStamp;
      if (this.mode !== 'full') return;
      this.spin = this.flight = null;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // A pointer that has already gone.
      }
    });
    listen('pointermove', (e) => {
      const p = P.get(e.pointerId);
      if (!p) {
        if (this.mode === 'none' || !this.on.tap || e.pointerType !== 'mouse') return;
        const h = this.hit(...local(e));
        el.style.cursor = h.district || h.point ? 'pointer' : '';
        if (h.district === this.under) return;
        this.under = h.district;
        this.kick();
        return;
      }
      const dx = e.clientX - p[0];
      const dy = e.clientY - p[1];
      if (this.mode !== 'full') {
        moved = Math.max(moved, Math.hypot(dx, dy));
        return;
      }
      P.set(e.pointerId, [e.clientX, e.clientY]);
      this.held = true;
      if (P.size === 1) {
        moved += Math.hypot(dx, dy);
        if (moved > 6) {
          this.cam.x -= dx / this.cam.s;
          this.cam.y -= dy / this.cam.s;
          this.bound();
          const dt = Math.max(1, e.timeStamp - t0);
          vel = [vel[0] * 0.6 + (dx / dt) * 0.4, vel[1] * 0.6 + (dy / dt) * 0.4];
          this.kick();
        }
        t0 = e.timeStamp;
        return;
      }
      const [a, b] = Array.from(P.values()) as [[number, number], [number, number]];
      const r = el.getBoundingClientRect();
      const now = {
        d: Math.hypot(a[0] - b[0], a[1] - b[1]),
        cx: (a[0] + b[0]) / 2 - r.left,
        cy: (a[1] + b[1]) / 2 - r.top,
      };
      if (last) {
        this.zoomAt(now.cx, now.cy, now.d / last.d);
        this.cam.x -= (now.cx - last.cx) / this.cam.s;
        this.cam.y -= (now.cy - last.cy) / this.cam.s;
        this.bound();
        this.kick();
      }
      last = now;
    });
    const up = (e: PointerEvent) => {
      if (!P.delete(e.pointerId)) return;
      last = null;
      if (!P.size && this.held) {
        this.held = false;
        this.kick();
      }
      if (this.mode === 'full' && moved > 6) this.on.moved?.();
      if (e.type === 'pointerup' && moved < 8) this.on.tap?.(this.hit(...local(e)));
      else if (
        this.mode === 'full' &&
        !P.size &&
        Math.hypot(vel[0], vel[1]) > 0.15 &&
        e.timeStamp - t0 < 60 &&
        !calm()
      ) {
        this.spin = vel;
        this.kick();
      }
    };
    listen('pointerup', up);
    listen('pointercancel', up);
    listen('pointerleave', () => {
      if (!this.under) return;
      this.under = null;
      this.kick();
    });
    listen(
      'wheel',
      (e) => {
        if (this.mode !== 'full') return;
        e.preventDefault();
        this.flight = null;
        const [x, y] = local(e);
        this.zoomAt(x, y, Math.exp(-e.deltaY * 0.0016));
        this.held = true;
        window.clearTimeout(wheelTimer);
        wheelTimer = window.setTimeout(() => {
          this.held = false;
          this.kick();
        }, 160);
        this.on.moved?.();
        this.kick();
      },
      { passive: false },
    );
  }
}
