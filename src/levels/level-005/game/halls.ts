// Variety for the Main Halls, and the great lobbies (48 x 48 m).
import type { Builder } from "./gfx";
import { hash01, type V3 } from "./core";
import { C, armchair, candelabra, chair, chandelier, column, palm, table, vase, gramophone } from "./props";
import { at, bench, bookcase, clothTable, clock, fountain, lampPost, piano, suitcases, trolley } from "./furniture";
import type { HubSpec } from "./hubs";

export const HALL_THEMES = ["Main Hall", "Dining Hall", "Lounge", "Reading Hall", "Fountain Court", "Baggage Hall"] as const;
export const GRAND_THEMES = ["The Ballroom", "The Winter Garden", "The Great Library", "The Banquet Hall", "The Reception Lobby"] as const;
const QUAD = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;

export function themedHall(b: Builder, s: HubSpec) {
  const n = s.seed % 1000;
  if (s.theme === 1) {
    for (const [sx, sz] of QUAD) clothTable(b, sx * 4.0, sz * 4.0, 4, n + sx * 3 + sz, sx === sz);
    table(b, 0, 0, 0.5, 0.74); candelabra(b, 0, 0.74, 0, 5, 2);
  } else if (s.theme === 2) {
    table(b, 0, 0, 0.75, 0.45); vase(b, 0, 0.45, 0, true, n);
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + Math.PI / 4; armchair(b, Math.cos(a) * 1.7, Math.sin(a) * 1.7, a + Math.PI); }
    piano(b, 4.3, -4.3); at(b, -5.6, -4.3, 0, () => clock(b)); lampPost(b, -4.3, 4.3, 2); at(b, -4.6, 2.6, 0, () => bench(b, 1.8, [0.14, 0.3, 0.24])); palm(b, 4.6, 4.6, 1.4, n);
  } else if (s.theme === 3) {
    for (const [sx, sz] of QUAD) { at(b, sx * 4.2, sz * 5.6, sz > 0 ? 3 : 1, () => bookcase(b, 2.6, 2.7, n + sx + sz * 5)); at(b, sx * 6.2, sz * 2.9, sx > 0 ? 2 : 0, () => bookcase(b, 2.0, 2.7, n + sx * 7 + sz)); table(b, sx * 3.0, sz * 3.0, 0.55, 0.72); chair(b, sx * 3.0, sz * 1.95, sz * Math.PI / 2); }
    candelabra(b, 3, 0.72, 3, 3, 2); candelabra(b, -3, 0.72, -3, 3, 3);
  } else if (s.theme === 4) {
    fountain(b, 0, 0, 1.8);
    for (const [sx, sz] of QUAD) { palm(b, sx * 4.0, sz * 4.0 + 1.4, 1.7, n + sx + sz); palm(b, sx * 5.4, sz * 2.6, 1.1, n + sx * 2); at(b, sx * 6.3, sz * 4.4, sx > 0 ? 2 : 0, () => bench(b, 2.0, [0.5, 0.1, 0.1])); }
    lampPost(b, -2.8, -2.8, 1); lampPost(b, 2.8, 2.8, 3);
  } else {
    for (const [sx, sz] of QUAD) { for (let k = 0; k < 4; k++) suitcases(b, sx * (2.6 + (k % 2) * 0.95), sz * (2.4 + ((k / 2) | 0) * 0.7), 1 + ((n + k * 3 + sx) & 3), n + k + sz * 5); trolley(b, sx * 5.2, sz * 5.0); }
    table(b, 0, 0, 0.5, 0.74); candelabra(b, 0, 0.74, 0, 3, 2); for (let k = 0; k < 4; k++) suitcases(b, -5.6, -1.9 - k * 0.6, 4 - k, n + k);
  }
}

export function grandProps(b: Builder, s: HubSpec) {
  b.frame(s.ox, s.oz, 0);
  const n = s.seed % 1000, th = s.theme;
  chandelier(b, 0, 5.6, 0, s.H, 20, 1.35, 1, 24, 20, true);
  b.solid(-0.8, -0.8, 0.8, 0.8, true);
  b.m("flat", [0.05, 0.05, 0.06]); b.lathe(0, 0, [[0.85, 0], [0.75, 0.76], [0, 0.77]], 16);
  vase(b, 0, 0.77, 0, true, n);
  b.m("flat", [0.35, 0.25, 0.15]); for (let k = 0; k < 11; k++) { const a = k * 2.4, r = 0.3 + (k % 4) * 0.15; b.tube([0, 1.0, 0], [Math.cos(a) * r, 2.0 + (k % 3) * 0.35, Math.sin(a) * r], 0.008, 4); }
  for (const [sx, sz] of QUAD) {
    const k = n + sx * 3 + sz * 7, x = sx * 8, z = sz * 8;
    palm(b, sx * 4.2, sz * 4.2, 1.7, k); palm(b, sx * 13.8, sz * 4.2, 1.5, k + 1); palm(b, sx * 4.2, sz * 13.8, 1.5, k + 2);
    if (th === 0) { clothTable(b, x, z, 4, k, true); clothTable(b, sx * 11, sz * 6, 4, k + 3); if (sx < 0 && sz < 0) piano(b, -7, -11); if (sx > 0 && sz > 0) { table(b, 6, 6, 0.45, 0.8); gramophone(b, 6, 0.8, 6); } }
    else if (th === 1) { palm(b, x, z, 2.8, k); palm(b, x + 1.4, z - 1.1, 1.6, k + 4); palm(b, x - 1.2, z + 1.3, 1.3, k + 5); at(b, sx * 11, z, sx > 0 ? 2 : 0, () => bench(b, 2.4, [0.2, 0.36, 0.24])); }
    else if (th === 2) { for (const q of [6, 10]) at(b, sx * 11.5, sz * q, sx > 0 ? 2 : 0, () => bookcase(b, 3.2, 3.6, k + q)); table(b, sx * 7, z, 0.7, 0.74); candelabra(b, sx * 7, 0.74, z, 3, 1 + (k4(sx, sz) % 4)); armchair(b, sx * 7, sz * 10, -sz * Math.PI / 2); }
    else if (th === 3) {
      b.solid(x - 2.8, z - 0.7, x + 2.8, z + 0.7, true); b.m("flat", [0.88, 0.84, 0.74]); b.box(x - 2.8, 0.35, z - 0.7, x + 2.8, 0.77, z + 0.7, 1.0);
      for (let q = -2; q <= 2; q++) { chair(b, x + q * 1.1, z - 1.05, Math.PI / 2); chair(b, x + q * 1.1, z + 1.05, -Math.PI / 2); }
      candelabra(b, x, 0.77, z, 4, 2);
    } else { table(b, x, z, 0.7, 0.45); vase(b, x, 0.45, z, true, k); for (let q = 0; q < 4; q++) { const a = (q * Math.PI) / 2; armchair(b, x + Math.cos(a) * 1.6, z + Math.sin(a) * 1.6, a + Math.PI); } }
    lampPost(b, sx * 5.5, sz * 9, 1 + (k4(sx, sz) % 4), 2.4);
  }
}
const k4 = (a: number, b: number) => (a > 0 ? 1 : 0) + (b > 0 ? 2 : 0);

export function grandUpper(b: Builder, s: HubSpec) {
  b.frame(s.ox, s.oz, 0);
  const A = s.hx, I = A - 4, yU = 4.6, yF = 4.95;
  const seg = (u0: number, v0: number, u1: number, v1: number) => {
    b.m("plaster", [0.85, 0.78, 0.65]); b.grid([u0, yU, v0], [u1 - u0, 0, 0], [0, 0, v1 - v0], [0, -1, 0], 1);
    b.m("carpetM", [0.9, 0.85, 0.8]); b.grid([u0, yF, v0], [u1 - u0, 0, 0], [0, 0, v1 - v0], [0, 1, 0], 1);
    b.m("timber", [0.9, 0.8, 0.7]); b.box(u0, yU, v0, u1, yF, v1, 1, "+y -y");
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) seg(sx > 0 ? I : -A, sz > 0 ? I : -A, sx > 0 ? A : -I, sz > 0 ? A : -I);
  for (const sg of [-1, 1]) for (const [t0, t1] of [[-I, I]]) { seg(sg > 0 ? I : -A, t0, sg > 0 ? A : -I, t1); seg(t0, sg > 0 ? I : -A, t1, sg > 0 ? A : -I); }
  const rail = (x0: number, z0: number, x1: number, z1: number) => {
    b.m("flat", C.gilt); b.tube([x0, yF + 1, z0], [x1, yF + 1, z1], 0.045, 6);
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.4);
    b.m("flat", C.iron); for (let k = 0; k <= n; k++) { const x = x0 + ((x1 - x0) * k) / n, z = z0 + ((z1 - z0) * k) / n; b.tube([x, yF, z], [x, yF + 1, z], 0.014, 4); }
  };
  for (const sg of [-1, 1]) for (const [t0, t1] of [[-I, I]]) { rail(sg * I, t0, sg * I, t1); rail(t0, sg * I, t1, sg * I); }
  const marble = (x: number, z: number) => {
    column(b, x, z, s.H - 0.35, 0.8);
    b.m("redmarble", [1, 1, 1]); b.box(x - 0.43, 0.3, z - 0.43, x + 0.43, s.H - 1.0, z + 0.43, 1.0);
    b.m("flat", C.gilt); for (const y of [0.3, yF + 1.1, s.H - 1.0]) b.box(x - 0.47, y, z - 0.47, x + 0.47, y + 0.1, z + 0.47);
  };
  for (const sg of [-1, 1]) for (let t = -I + 1; t < I - 1; t += 2) for (const flip of [false, true]) {
    const q = (y0: number, y1: number, a: number, d: number) => flip ? b.box(t + a, y0, sg * I - d, t + 2 - a, y1, sg * I + d) : b.box(sg * I - d, y0, t + a, sg * I + d, y1, t + 2 - a);
    b.m("flat", [0.3, 0.05, 0.05]); q(3.95, yU, 0, 0.05); b.m("flat", C.gilt); q(4.05, 4.45, 0.25, 0.065); b.m("flat", [0.12, 0.25, 0.2]); q(4.12, 4.38, 0.4, 0.08);
  }
  for (const p of [-I, -5, 5, I]) for (const q of [-I, I]) { marble(p, q); if (Math.abs(p) !== I) marble(q, p); }
  for (const sx of [-1, 1]) for (const t of [-8, 8]) { chandelier(b, sx * (A - 2), 2.7, t, yU, 6, 0.3, 1, 2.2, 9, false); chandelier(b, t, 2.7, sx * (A - 2), yU, 6, 0.3, 3, 2.2, 9, false); }
  void hash01;
}
export type Tint = V3;
