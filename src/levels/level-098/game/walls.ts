// Palette and wall-building helpers shared by the street and the diner.
import { Builder, type BoxOpts, type Face, type Mat } from "./mesher";
import type { RGB } from "./core";

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export const H = (hex: number): RGB => [lin(((hex >> 16) & 255) / 255), lin(((hex >> 8) & 255) / 255), lin((hex & 255) / 255)];
export const mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

export interface Side { x0: number; d: number; front: Face; back: Face }
export const SIDE_E: Side = { x0: 6.5, d: 1, front: "-x", back: "+x" };
export const SIDE_W: Side = { x0: -6.5, d: -1, front: "+x", back: "-x" };
export const X = (s: Side, t: number) => s.x0 + s.d * t;
export function sbox(b: Builder, s: Side, m: Mat, col: RGB, t0: number, t1: number, z0: number, z1: number, y0: number, y1: number, o: BoxOpts = {}) {
  if (y0 <= 0.1501 && !(o.skip ?? []).includes("-y")) o = { ...o, skip: [...(o.skip ?? []), "-y"] };
  if (t1 <= 0.5 + 1e-9 && !(o.skip ?? []).includes(s.back) && !o.mats?.[s.back]) o = { ...o, skip: [...(o.skip ?? []), s.back] };
  b.box(m, X(s, t0), y0, z0, X(s, t1), y1, z1, col, o);
}
export interface Hole { z0: number; z1: number; y0: number; y1: number }
export function wallWithHoles(b: Builder, s: Side, m: Mat, col: RGB, t0: number, t1: number, z0: number, z1: number, yTop: number, holes: Hole[],
  o: { backMat?: Mat; backCol?: RGB; endMinus?: boolean; endPlus?: boolean; frontCol?: RGB; skipBack?: boolean } = {}) {
  const zs = [...new Set([z0, z1, ...holes.flatMap((h) => [h.z0, h.z1])])].sort((a, c) => a - c);
  for (let i = 0; i + 1 < zs.length; i++) {
    const za = zs[i], zb = zs[i + 1];
    if (zb - za < 1e-6) continue;
    const here = holes.filter((h) => h.z0 <= za + 1e-6 && h.z1 >= zb - 1e-6).sort((a, c) => a.y0 - c.y0);
    const pieces: [number, number][] = []; let cur = 0;
    for (const h of here) { if (h.y0 > cur + 1e-6) pieces.push([cur, h.y0]); cur = h.y1; }
    if (yTop > cur + 1e-6) pieces.push([cur, yTop]);
    for (const [ya, yb] of pieces) {
      const skip: Face[] = [];
      if (o.skipBack !== false && !o.backMat) skip.push(s.back);
      if (za <= z0 + 1e-6 && !o.endMinus) skip.push("-z");
      if (zb >= z1 - 1e-6 && !o.endPlus) skip.push("+z");
      const mats: Partial<Record<Face, Mat>> = {}, colors: Partial<Record<Face, RGB>> = {};
      if (o.backMat) { mats[s.back] = o.backMat; colors[s.back] = o.backCol ?? col; }
      if (o.frontCol) colors[s.front] = o.frontCol;
      sbox(b, s, m, col, t0, t1, za, zb, ya, yb, { skip, mats, colors });
    }
  }
}
