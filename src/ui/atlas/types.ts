// What the map can show. A page describes a Scene; the engine works out how to get there.
export type XY = readonly [number, number];

export interface MapDistrict {
  id: string;
  name: string;
  outline: string;
  label: readonly number[];
  total: number;
}
export interface MapPoint {
  id: string;
  district: string;
  type: string;
  x: number;
  y: number;
  /** The position is a guess: drawn, but never counted along a route. */
  approx?: boolean;
}
type Rings = [number, number][][];
/** Finer shapes for one district, in map units (made by detail.ts from GET /geo/districts/{id}). */
export interface DistrictDetail {
  outline: Rings;
  near: { id: string; shape: Rings }[];
  upazilas: { id: string; name: string | null; shape: Rings; label: XY }[];
}
/** `local`: off the mapped roads, drawn straight and dashed. */
export type RouteKind = 'road' | 'ferry' | 'rail' | 'launch' | 'local';
export interface RouteView {
  /** Changes when the journey changes; the engine restarts the drawing then. */
  key: string;
  line: Float32Array;
  parts: { kind: RouteKind; line: Float32Array }[];
  vehicle: 'road' | 'rail' | 'river';
  /** Districts and service points on the way, with the share (0 to 1) of the trip where they are met. */
  districts?: { id: string; at: number }[];
  points?: ReadonlyMap<string, number>;
}
export interface Pin {
  x: number;
  y: number;
  label?: string;
  kind: 'from' | 'to' | 'stop' | 'guess';
}
export interface Scene {
  /** District ids that stay bright; everything else falls back to `dim`. */
  only?: readonly string[];
  dim?: number;
  /** Brightness of the points that are on (1 = full). */
  soft?: number;
  points?: (p: MapPoint) => boolean;
  /** Points switched off by `points` keep a faint dot instead of vanishing. */
  ghost?: boolean;
  /** Districts filled amber: yours, visited, chosen. */
  warm?: readonly string[];
  /** Districts whose points are amber. */
  warmPoints?: readonly string[];
  /** Game feedback: districts filled green or red. */
  right?: readonly string[];
  wrong?: readonly string[];
  /** The district with a clear outline and, if loaded, its upazilas. */
  focus?: string;
  /** 0 to 1: how strongly the focus district's photo fills its outline. */
  photo?: number;
  /** 0 to 1: evening over that photo, so that the lights stand out. Rises from the ground up. */
  dusk?: number;
  upazilas?: readonly string[];
  pick?: string;
  labels?: 'none' | 'district' | 'named' | 'upazila';
  named?: readonly string[];
  /** Names for the whole-country view, where 64 district names don't fit: the divisions. */
  areas?: readonly { name: string; x: number; y: number }[];
  /** Id named beside the map on a short line, when it is too small to carry its name. */
  lead?: string;
  /** In a game, don't name the district under the mouse: that would be the answer. */
  quietUnder?: boolean;
  /** Don't name the focus district (its name is already on the page). */
  quiet?: boolean;
  /** 0 to 1: the real map (rivers, forests, roads, railways). 0.35 suits a lit night map. */
  base?: number;
  /** The same when the map is close; between the two it grows with the scale. */
  close?: number;
  /** 0 to 1: strength of the rivers alone, when a page needs them without the rest. */
  water?: number;
  /** 0 to 1: how far the country round the chosen district steps away, so that it floats alone. */
  alone?: number;
  /** Clear borders round all 64 districts: something has to be found among them. */
  borders?: boolean;
  /** Names that show at every scale, such as the upazilas round a place. */
  places?: readonly { name: string; x: number; y: number }[];
  /** On the real map: the network that stands out, the others step back. */
  net?: 'road' | 'rail' | 'river';
  haze?: number;
  /** 1 on the opening screen: bigger, softer lights. */
  glow?: number;
  route?: RouteView;
  pins?: readonly Pin[];
  ring?: { x: number; y: number; r: number };
  /** A thin line between two places: where I tapped and where it was. */
  link?: readonly [number, number, number, number];
}
/** What the camera should frame: the country, districts, one point or a box. */
export type Fit =
  | 'country'
  | readonly string[]
  | { point: string; r?: number }
  | { box: readonly [number, number, number, number] };
export interface Pad {
  t: number;
  r: number;
  b: number;
  l: number;
}
export interface View {
  fit?: Fit;
  pad?: Partial<Pad> | ((w: number, h: number) => Partial<Pad>);
  scene?: Scene;
  maxScale?: number;
}
export interface Hit {
  district: string | null;
  point: string | null;
  x: number;
  y: number;
}
export interface Handlers {
  tap?: (hit: Hit) => void;
  /** Also look for the nearest lit service point when tapping. */
  points?: boolean;
  /** The reader moved the map by hand. */
  moved?: () => void;
}
