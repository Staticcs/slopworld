// Wraps the 2D Slop City map onto the pufferfish planet with an azimuthal-equidistant projection:
// the crown centre sits on the north pole (+Y), distances from it are preserved along the surface,
// map +x → local +X, map +y → local +Z (the side the planet's face looks toward).
import walk from "../world/walk.json";

export const R = 1400;
export const CX = walk.crown.cx;
export const CY = walk.crown.cy;

export type V3 = [number, number, number];

export function mapToUnit(x: number, y: number): V3 {
  const dx = x - CX, dy = y - CY;
  const d = Math.hypot(dx, dy);
  const th = d / R;
  const ph = Math.atan2(dy, dx);
  const s = Math.sin(th);
  return [s * Math.cos(ph), Math.cos(th), s * Math.sin(ph)];
}

export function unitToMap(u: V3): [number, number] {
  const th = Math.acos(Math.max(-1, Math.min(1, u[1])));
  const ph = Math.atan2(u[2], u[0]);
  const d = th * R;
  return [CX + d * Math.cos(ph), CY + d * Math.sin(ph)];
}

/** Unit tangent vectors at a map point: east = direction of map +x, south = direction of map +y. */
export function tangents(x: number, y: number): { east: V3; south: V3 } {
  const e = 2;
  const a = mapToUnit(x - e, y), b = mapToUnit(x + e, y), c = mapToUnit(x, y - e), d = mapToUnit(x, y + e);
  const norm = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  return { east: norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), south: norm([d[0] - c[0], d[1] - c[1], d[2] - c[2]]) };
}

/** Is a map point inside the mossy crown (where residents live)? */
export function inCrown(x: number, y: number, slack = 1) {
  const c = walk.crown;
  return Math.hypot((x - c.cx) / c.rx, (y - c.cy) / c.ry) <= slack;
}
