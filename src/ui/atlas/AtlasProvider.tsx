// One map for the whole app, kept alive between pages, so that opening another page moves the same
// map. A page says what it wants with useStage(); this file turns that into a camera, a scene and
// touch handling, and sets how much of the screen the map gets (the CSS variable --stage).
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { lightOf } from '../../lib/home-photo.ts';
import { useResolvedTheme } from '../../lib/prefs/index.ts';
import type { Network } from '../../lib/travel/index.ts';
import { Backdrop } from './Backdrop.tsx';
import { AtlasEngine, type Mode } from './engine.ts';
import { clamp } from './geometry.ts';
import { MapModel, type BaseFile, type WaterFile } from './model.ts';
import type { DistrictDetail, Fit, Handlers, MapDistrict, MapPoint, Pad, Scene } from './types.ts';
import styles from './Stage.module.css';

/** From this width the page sits beside the map instead of over it. */
export const WIDE = 1024;
const HEAD = 56;
/** The page lies this far over the picture. The same 24px stand in AtlasShell.module.css. */
const LAP = 24;

export type StageSize = 'home' | 'page' | 'band' | 'full' | 'off';
export interface StageSpec {
  size: StageSize;
  /** For `full` on phones: how many pixels of the panel, bottom bar included, stay in view. */
  peek?: number;
  fit?: Fit;
  /** Extra room inside the visible part of the map. */
  pad?: (w: number, h: number, wide: boolean) => Partial<Pad>;
  maxScale?: number;
  /** Keep this object stable (useMemo): a new one changes the lights. */
  scene: Scene;
  mode?: Mode;
  on?: Handlers;
  /** Camera time in ms; 0 cuts. Left out, the distance decides. */
  ms?: number;
  /** Let the country light up from the Bay, once per visit. */
  wave?: boolean;
  /** The photo behind the map (Photo.src): a picture of the place itself, or a credited sample. */
  photo?: string | undefined;
}

/** Map files that only some pages need. */
export interface Layers {
  water: WaterFile;
  base: BaseFile;
  travel: Network;
}
export type Layer = keyof Layers;
export type LoadLayer = <K extends Layer>(name: K) => Promise<Layers[K]>;

/**
 * Home: the country from edge to edge (1379 high for 980 wide), 60 above it and 32 below, as long
 * as the search, the kinds of centre and the bar still find their place under it (172): whoever
 * chooses a kind must see the country change. index.html has the same sum.
 */
const homeHeight = (W: number, H: number) =>
  clamp(Math.min((W - 32) * 1.407 + 92, H - 172), 232, 680);

export function stageHeight(size: StageSize, peek: number, H: number, W: number): number {
  if (size === 'off') return 0;
  if (size === 'full') return Math.max(170, H - peek + LAP);
  if (size === 'band') return Math.round(H * 0.38);
  return Math.round(size === 'home' ? homeHeight(W, H) : clamp(H * 0.48, 240, 448));
}
/** The canvas always fills the window; this keeps the subject clear of the header and the page. */
function padFor(spec: StageSpec, W: number, H: number): Pad {
  const wide = W >= WIDE;
  const column = spec.size === 'full' ? 424 : clamp(W * 0.36, 440, 600);
  const p: Pad = wide
    ? // The credit line stands under the whole map, not on its tip.
      { t: 88, r: 32, b: spec.size === 'full' ? 72 : 32, l: column + 32 }
    : { t: HEAD, r: 16, b: H - stageHeight(spec.size, spec.peek ?? 0, H, W) + 28, l: 16 };
  const more = spec.pad?.(W - p.l - p.r, H - p.t - p.b, wide) ?? {};
  return {
    t: p.t + (more.t ?? 0),
    r: p.r + (more.r ?? 0),
    b: p.b + (more.b ?? 0),
    l: p.l + (more.l ?? 0),
  };
}

interface Snapshot {
  engine: AtlasEngine | null;
  /** The service points have arrived, so the lights can come on. */
  lit: boolean;
  /** Layers on the map so far. */
  have: ReadonlySet<Layer>;
  /** Goes up when a district's finer shape or the font arrives: small maps paint again then. */
  drawn: number;
  /** Where map buttons go (StageTools). */
  tools: HTMLElement | null;
  photo: string | undefined;
  /** The colours behind the cards: a change of photo changes them. */
  light: string;
}
const EMPTY: Snapshot = {
  engine: null,
  lit: false,
  have: new Set(),
  drawn: 0,
  tools: null,
  photo: undefined,
  light: '',
};

/** The one map and its state, outside React: the provider fills it, pages read it. */
class Stage {
  private now = EMPTY;
  private readonly listeners = new Set<() => void>();
  private size: StageSize = 'home';
  private peek = 0;
  private W = 0;
  private started = false;
  private waved = false;
  private turn = 0;
  private steady = 0;

  readonly get = (): Snapshot => this.now;
  readonly subscribe = (f: () => void): (() => void) => {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  };
  private set(next: Partial<Snapshot>): void {
    this.now = { ...this.now, ...next };
    this.listeners.forEach((f) => f());
  }

  /** The outlines have arrived: the map starts. Returns the way to stop it. */
  start(
    el: HTMLElement,
    base: HTMLCanvasElement,
    lights: HTMLCanvasElement,
    districts: readonly MapDistrict[],
  ): () => void {
    const engine = new AtlasEngine(el, base, lights, new MapModel(districts, []));
    this.set({ engine });
    const fit = () => {
      this.measure();
      engine.resize();
    };
    window.addEventListener('resize', fit);
    void document.fonts?.ready.then(() => this.set({ drawn: this.now.drawn + 1 }));
    return () => {
      window.removeEventListener('resize', fit);
      engine.destroy();
      this.started = false;
      this.set({ engine: null, lit: false, have: new Set() });
    };
  }
  light(points: readonly MapPoint[]): void {
    this.now.engine?.setPoints(points);
    this.set({ lit: true });
  }
  /** Finer shapes for one district (use-district.ts). */
  addDetail(id: string, d: DistrictDetail): void {
    const { engine, drawn } = this.now;
    if (!engine || engine.model.details.has(id)) return;
    engine.model.addDetail(id, d);
    engine.kick();
    this.set({ drawn: drawn + 1 });
  }
  add<K extends Layer>(name: K, data: Layers[K]): void {
    const { engine, have } = this.now;
    if (!engine || have.has(name)) return;
    if (name === 'water') engine.model.setWater(data as WaterFile);
    else if (name === 'base') engine.model.setBase(data as BaseFile);
    else engine.model.setNetwork(data as Network);
    engine.kick();
    this.set({ have: new Set(have).add(name) });
  }
  setTools(tools: HTMLElement | null): void {
    this.set({ tools });
  }

  /** True for the first page: its camera starts in place instead of flying in. */
  begin(): boolean {
    const first = !this.started;
    this.started = true;
    return first;
  }
  /** The country lights up from the Bay, once per visit. */
  wave(): void {
    if (this.waved) return;
    this.waved = true;
    this.now.engine?.wave();
  }

  show(size: StageSize, peek: number, asked: string | undefined): void {
    // A map to work with stands on a plain sea.
    const photo = size === 'full' || size === 'off' ? undefined : asked;
    const root = document.documentElement;
    if (size !== this.size) {
      // A new page stands in place at once; later on its panel glides when it changes height.
      root.removeAttribute('data-steady');
      window.clearTimeout(this.steady);
      this.steady = window.setTimeout(() => root.setAttribute('data-steady', ''), 400);
    }
    this.size = size;
    this.peek = peek;
    this.measure();
    root.toggleAttribute('data-photo', !!photo);
    // The light behind the cards glides to its next place with every page, then rests.
    this.turn = (this.turn + 1) % 3;
    root.setAttribute('data-light', `${this.turn}`);
    const [a = '', b = ''] = lightOf(photo);
    root.style.setProperty('--lamp-a', a);
    root.style.setProperty('--lamp-b', b);
    if (photo !== this.now.photo || a !== this.now.light) this.set({ photo, light: a });
  }
  /** Heights are fixed at load and on rotation, never on scroll: a phone's address bar must not move the page. */
  private measure(): void {
    const root = document.documentElement;
    if (this.W !== window.innerWidth || window.innerWidth >= WIDE) {
      this.W = window.innerWidth;
      root.style.setProperty('--vh', `${window.innerHeight / 100}px`);
    }
    const H = parseFloat(root.style.getPropertyValue('--vh')) * 100;
    root.style.setProperty('--stage', `${stageHeight(this.size, this.peek, H, this.W)}px`);
    root.setAttribute('data-stage', this.size);
  }
}

interface AtlasContextValue extends Snapshot {
  want: (name: Layer) => void;
  stage: Stage;
}
const AtlasContext = createContext<AtlasContextValue | null>(null);

export function useAtlas(): AtlasContextValue {
  const c = useContext(AtlasContext);
  if (!c) throw new Error('useAtlas() outside <AtlasProvider>');
  return c;
}

export interface AtlasProviderProps {
  districts: readonly MapDistrict[] | undefined;
  points: readonly MapPoint[] | undefined;
  loadLayer: LoadLayer;
  children: ReactNode;
}

export function AtlasProvider({ districts, points, loadLayer, children }: AtlasProviderProps) {
  const el = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLCanvasElement>(null);
  const lights = useRef<HTMLCanvasElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const [stage] = useState(() => new Stage());
  const now = useSyncExternalStore(stage.subscribe, stage.get);
  const { engine } = now;
  const [wanted, setWanted] = useState<ReadonlySet<Layer>>(() => new Set<Layer>(['water']));
  const theme = useResolvedTheme();

  useEffect(() => {
    if (districts && el.current && base.current && lights.current)
      return stage.start(el.current, base.current, lights.current, districts);
  }, [districts, stage]);

  useEffect(() => {
    if (engine && points) stage.light(points);
  }, [engine, points, stage]);

  // The country drawn by index.html stays in place until the live one lies over it.
  useLayoutEffect(() => {
    const land = document.querySelector('.boot-land');
    if (land) el.current?.prepend(land);
  }, []);
  useEffect(() => {
    const land = engine && el.current?.querySelector('.boot-land');
    if (!land) return;
    land.classList.add('gone');
    window.setTimeout(() => land.remove(), 500);
  }, [engine]);

  useEffect(() => stage.setTools(tools.current), [stage]);

  useEffect(() => engine?.refreshTheme(), [engine, theme]);

  useEffect(() => {
    if (!engine) return;
    wanted.forEach((name) => {
      loadLayer(name).then(
        (d) => stage.add(name, d),
        () => {
          // The map works without this layer; pages that need it say so themselves.
        },
      );
    });
  }, [engine, wanted, loadLayer, stage]);

  const want = useCallback(
    (name: Layer) => setWanted((w) => (w.has(name) ? w : new Set(w).add(name))),
    [],
  );
  const value = useMemo(() => ({ ...now, want, stage }), [now, want, stage]);

  return (
    <AtlasContext.Provider value={value}>
      <div className={styles.hero} aria-hidden="true">
        <i className={styles.sky} />
        <Backdrop src={now.photo} />
        <div ref={el} className={styles.stage}>
          <canvas ref={base} />
          <canvas ref={lights} />
        </div>
        <i className={styles.mist} />
      </div>
      <i key={now.light} className={styles.glow} aria-hidden="true" />
      <div className={styles.tools} ref={tools} />
      {children}
    </AtlasContext.Provider>
  );
}

/** What the map shows while this page is open. */
export function useStage(spec: StageSpec): void {
  const { engine, lit, stage } = useAtlas();
  const {
    size,
    peek = 0,
    fit = 'country',
    scene,
    mode = 'none',
    maxScale = 60,
    wave = false,
    photo,
  } = spec;
  const now = useRef(spec);
  useLayoutEffect(() => {
    now.current = spec;
  });

  useLayoutEffect(() => stage.show(size, peek, photo), [stage, size, peek, photo]);

  const camera = JSON.stringify([size, peek, fit, maxScale]);
  useEffect(() => {
    if (!engine) return;
    const first = stage.begin();
    engine.go(
      {
        fit: now.current.fit ?? 'country',
        maxScale: now.current.maxScale ?? 60,
        pad: (W, H) => padFor(now.current, W, H),
        scene: now.current.scene,
      },
      first ? 0 : now.current.ms,
    );
  }, [engine, stage, camera]);

  useEffect(() => engine?.light(scene), [engine, scene]);

  const points = !!spec.on?.points;
  const taps = !!spec.on?.tap;
  useEffect(() => {
    engine?.interact(mode, {
      points,
      moved: () => now.current.on?.moved?.(),
      ...(taps ? { tap: (h) => now.current.on?.tap?.(h) } : {}),
    });
  }, [engine, mode, points, taps]);

  useEffect(() => {
    if (engine && lit && wave) stage.wave();
  }, [engine, lit, wave, stage]);
}

/** Ask for map files a page needs; they stay on the map afterwards. */
export function useLayers(...names: Layer[]): void {
  const { want } = useAtlas();
  const key = names.join();
  useEffect(() => {
    key.split(',').forEach((n) => n && want(n as Layer));
  }, [want, key]);
}

/** Buttons that belong to the map and stay with it when the page scrolls over. */
export function StageTools({ children }: { children: ReactNode }) {
  const { tools } = useAtlas();
  return tools ? createPortal(children, tools) : null;
}
