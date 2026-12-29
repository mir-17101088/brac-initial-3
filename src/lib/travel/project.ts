// Map units and degrees. The map is web mercator, scaled and shifted (GET /geo/national,
// `projection`), so that the app never projects anything else at run time.
const K = 75515.58939627958;
const TX = -56208.874652556406;
const TY = -31947.960369983717;

export function toLatLon(x: number, y: number): [lat: number, lon: number] {
  const n = Math.PI * (1 - (2 * (y - TY)) / K);
  return [(Math.atan(Math.sinh(n)) * 180) / Math.PI, ((x - TX) / K) * 360 - 180];
}

export function toMapUnits(lat: number, lon: number): [x: number, y: number] {
  const s = Math.sin((lat * Math.PI) / 180);
  return [
    ((lon + 180) / 360) * K + TX,
    (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * K + TY,
  ];
}
