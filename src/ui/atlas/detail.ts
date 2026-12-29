// GET /geo/districts/{id} has a finer projection of its own per district. This turns one such file
// into the map's units (the national projection in lib/travel/project.ts).
import { boxOf, rings, type Ring } from './geometry.ts';
import type { DistrictDetail } from './types.ts';

const K = 75515.58939627958;
const TX = -56208.874652556406;
const TY = -31947.960369983717;

/** The parts of the file that the map needs. */
export interface DistrictFile {
  projection: { k: number; tx: number; ty: number };
  outline: string;
  upazilas: readonly { id: string; d: string; label: readonly number[] }[];
  context: readonly { id: string; d: string }[];
}

export function readDetail(
  f: DistrictFile,
  name: (upazila: string) => string | null,
): DistrictDetail {
  const { k, tx, ty } = f.projection;
  const at = (x: number, y: number): [number, number] => [
    ((x - tx) / k) * K + TX,
    ((y - ty) / k) * K + TY,
  ];
  const shape = (d: string): Ring[] => rings(d).map((r) => r.map(([x, y]) => at(x, y)));
  return {
    outline: shape(f.outline),
    near: f.context.map((c) => ({ id: c.id, shape: shape(c.d) })),
    upazilas: f.upazilas.map((u) => ({
      id: u.id,
      name: name(u.id),
      shape: shape(u.d),
      label: at(u.label[0]!, u.label[1]!),
    })),
  };
}

/** Width over height of a district's box; pictures and plates are shaped to it. */
export const shapeRatio = (rs: readonly Ring[]): number => {
  const b = boxOf(rs);
  return (b[2] - b[0]) / (b[3] - b[1] || 1);
};
