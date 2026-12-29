import { ALMOND_COLORS } from "../../../shared/objects/almond-bottle";
// Shared hardware kit: lamps, pipes, cables, boxes, bars, crates, columns, hearts, arches.
import { SURF as S, type V3, RNG } from "./core";
import { GB, norm, cross } from "./gb";

export const PAINT = {
  white: [0.8, 0.79, 0.74] as V3, grey: [0.34, 0.36, 0.35] as V3, green: [0.2, 0.3, 0.26] as V3, olive: [0.3, 0.32, 0.2] as V3,
  red: [0.45, 0.1, 0.07] as V3, blue: [0.16, 0.24, 0.34] as V3, yellow: [0.7, 0.55, 0.1] as V3, cream: [0.66, 0.6, 0.45] as V3, black: [0.05, 0.05, 0.05] as V3,
};
export const BAND: V3[] = [[0, 0, 0], [0.9, 0.7, 0.1], [0.15, 0.55, 0.25], [0.75, 0.15, 0.1], [0.2, 0.4, 0.8]];

export function pointed(x: number, h: number, r: number): number {
  const a = Math.min(Math.abs(x), h);
  if (r <= h) return r * Math.sqrt(Math.max(0, 1 - (a / h) ** 2));
  const R = (h * h + r * r) / (2 * h);
  const cx = h - R;
  return Math.sqrt(Math.max(0, R * R - (a - cx) ** 2)) * 1; 
}
export function segArch(x: number, h: number, r: number): number {
  const R = (h * h + r * r) / (2 * r);
  return Math.sqrt(Math.max(0, R * R - x * x)) - (R - r);
}

export function pipe(g: GB, pts: V3[], r: number, band = 0, flange = 0.9, seg = 10) {
  g.set(S.SLUDGE, [0.02, 0.02, 0.022], band, 0.3);
  g.sweep(pts, r, seg, true, true, 0.5);
  if (flange <= 0) return;
  g.set(S.STEEL, [0.17, 0.16, 0.15], 0, 0.4, 0.4);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    for (let s = flange; s < L - 0.1; s += flange * 1.7 + (i % 2) * 0.3) {
      const c: V3 = [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s];
      g.disc([c[0] - d[0] * 0.03, c[1] - d[1] * 0.03, c[2] - d[2] * 0.03], d, r * 1.35, 0.06, 10);
    }
  }
}
export function sagLine(a: V3, b: V3, sag: number, n = 8): V3[] {
  const o: V3[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n; o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
  return o;
}
export function cable(g: GB, a: V3, b: V3, sag: number, r = 0.014, col: V3 = [0.03, 0.03, 0.03], sway = 0) {
  g.set(S.RUBBER, col); g.ex2 = sway;
  g.sweep(sagLine(a, b, sag, 8), r, 5, true, true, 1);
  g.ex2 = 0;
}
export function ebox(g: GB, x: number, y: number, z: number, w: number, h: number, d: number, face: number, r: RNG) {
  const yaw = [0, -Math.PI / 2, Math.PI, Math.PI / 2][face];
  const dx = [1, 0, -1, 0][face], dz = [0, 1, 0, -1][face];
  const cx = x + dx * d / 2, cz = z + dz * d / 2;
  g.set(S.PAINT, r.chance(0.5) ? PAINT.grey : r.chance(0.5) ? PAINT.green : PAINT.olive, 0, r.next(), 0.35 + r.next() * 0.5);
  g.ob(cx, y, cz, d / 2, h / 2, w / 2, yaw);
  g.set(S.STEEL, [0.22, 0.22, 0.21], 0, 0.5, 0.2);
  g.ob(x + dx * (d + 0.012), y + h * 0.2, z + dz * (d + 0.012), 0.012, 0.03, 0.05, yaw);
  g.set(S.DECAL, [1, 1, 1], r.chance(0.5) ? 1 : 4, r.int(0, 3));
  const q = d + 0.003;
  const p: V3 = [x + dx * q, y + h * 0.15, z + dz * q];
  const lat: V3 = [-dz, 0, dx];
  const sw = Math.min(w, 0.3) / 2;
  g.quadUV([p[0] - lat[0] * sw, p[1] - 0.0, p[2] - lat[2] * sw], [p[0] + lat[0] * sw, p[1], p[2] + lat[2] * sw], [p[0] + lat[0] * sw, p[1] + 0.2, p[2] + lat[2] * sw], [p[0] - lat[0] * sw, p[1] + 0.2, p[2] - lat[2] * sw], dx, 0, dz);
}
export function conduit(g: GB, pts: V3[], r = 0.017) { g.set(S.STEEL, [0.4, 0.4, 0.39], 0, 0.2, 0.1); g.sweep(pts, r, 6, true, true, 1); }
export function bulb(g: GB, x: number, y: number, z: number, on: number, id: number, hang = 0) {
  if (hang > 0) { g.set(S.RUBBER, [0.03, 0.03, 0.03]); g.sweep([[x, y + hang, z], [x, y, z]], 0.008, 4, true, true); }
  g.set(S.LAMP, [1.0, 0.72, 0.38], on, id, 0); g.disc([x, y - 0.1, z], [0, 1, 0], 0.045, 0.12, 8);
  g.lathe([x, y - 0.14, z], [0, 1, 0], 0.18, 5, 8, (t) => 0.045 + 0.05 * Math.sin(t * 3.14));
  g.set(S.STEEL, [0.1, 0.1, 0.1], 0, 0.3, 0.2);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; g.sweep([[x + Math.cos(a) * 0.09, y - 0.03, z + Math.sin(a) * 0.09], [x + Math.cos(a) * 0.13, y - 0.16, z + Math.sin(a) * 0.13], [x + Math.cos(a) * 0.05, y - 0.27, z + Math.sin(a) * 0.05]], 0.004, 3); }
  g.set(S.STEEL, [0.14, 0.14, 0.13], 0, 0.3, 0.3); g.box(x - 0.07, y - 0.01, z - 0.07, x + 0.07, y + 0.05, z + 0.07);
}
export function tube(g: GB, x: number, y: number, z: number, axis: number, len: number, on: number, id: number, col: V3, hang = 0) {
  const hx = axis === 0 ? len / 2 : 0.07, hz = axis === 0 ? 0.07 : len / 2;
  g.set(S.PAINT, [0.55, 0.55, 0.5], 0, id * 0.01, 0.5);
  g.box(x - hx, y - 0.02 + 0.0, z - hz, x + hx, y + 0.03, z + hz, 63 & ~8);
  if (hang > 0) { g.set(S.STEEL, [0.15, 0.15, 0.14], 0, 0.3, 0.2); for (const s of [-0.4, 0.4]) g.box(x + (axis === 0 ? s * len : -0.004), y + 0.03, z + (axis === 0 ? -0.004 : s * len), x + (axis === 0 ? s * len : 0.004) , y + hang, z + (axis === 0 ? 0.004 : s * len)); }
  g.set(S.LAMP, col, on, id, 0.0);
  g.box(x - hx + 0.03, y - 0.055, z - hz + 0.03, x + hx - 0.03, y - 0.02, z + hz - 0.03, 63 & ~4);
}
export function crate(g: GB, x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw: number, kind: number, r: RNG) {
  if (kind === 0) { g.set(S.CARD, [0.62, 0.5, 0.34].map((v) => v * (0.8 + r.next() * 0.4)) as V3, 0, r.next()); }
  else { g.set(S.WOOD, [0.45, 0.33, 0.2].map((v) => v * (0.8 + r.next() * 0.4)) as V3, 0, r.next()); }
  g.ob(x, y + sy / 2, z, sx / 2, sy / 2, sz / 2, yaw);
  if (kind === 1) { g.set(S.STEEL, [0.2, 0.2, 0.2], 0, 0.4, 0.2); g.ob(x, y + sy / 2, z, sx / 2 + 0.006, sy / 2 + 0.006, 0.02, yaw, 0, 0, 63); }
}
export function bottle(g: GB, x: number, y: number, z: number, lying = false, yaw = 0) {
  const d: V3 = lying ? [Math.cos(yaw), 0, -Math.sin(yaw)] : [0, 1, 0];
  const base = lying ? y + 0.034 : y;
  g.set(S.PAINT, ALMOND_COLORS.water, 0, 0.3, 0.05);
  g.lathe([x, base, z], d, 0.15, 5, 10, (t) => (t > 0.88 ? 0.023 : t > 0.7 ? 0.033 - (t - 0.7) * 0.055 : 0.032), true, true);
  g.set(S.PAINT, ALMOND_COLORS.label, 0, 0.3, 0.05);
  g.lathe([x + d[0] * 0.018, base + d[1] * 0.018, z + d[2] * 0.018], d, 0.077, 1, 10, () => 0.0333);
}
export function dial(g: GB, x: number, y: number, z: number, face: number, size: number, phase: number) {
  const dx = [1, 0, -1, 0][face], dz = [0, 1, 0, -1][face], lat: V3 = [-dz, 0, dx];
  g.set(S.DIAL, [1, 1, 1], 0, 0, phase);
  g.quadUV([x - lat[0] * size, y - size, z - lat[2] * size], [x + lat[0] * size, y - size, z + lat[2] * size], [x + lat[0] * size, y + size, z + lat[2] * size], [x - lat[0] * size, y + size, z - lat[2] * size], dx, 0, dz);
  g.set(S.BRASS, [0.5, 0.38, 0.15]);
  g.ob(x - dx * 0.012, y, z - dz * 0.012, 0.012, size * 1.12, size * 1.12, [0, -Math.PI / 2, Math.PI, Math.PI / 2][face]);
}
export function handwheel(g: GB, x: number, y: number, z: number, axis: V3, r: number, col: V3) {
  g.set(S.PAINT, col, 0, 0.3, 0.5);
  const A = norm(axis), U = norm(cross(A, [0, 1, 0.01])), W = cross(A, U), pts: V3[] = [];
  for (let k = 0; k <= 12; k++) { const a = (k / 12) * 6.283; pts.push([x + (U[0] * Math.cos(a) + W[0] * Math.sin(a)) * r, y + (U[1] * Math.cos(a) + W[1] * Math.sin(a)) * r, z + (U[2] * Math.cos(a) + W[2] * Math.sin(a)) * r]); }
  g.sweep(pts, 0.012, 4);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * 3.1416; g.sweep([[x + (U[0] * Math.cos(a) + W[0] * Math.sin(a)) * r, y + (U[1] * Math.cos(a) + W[1] * Math.sin(a)) * r, z + (U[2] * Math.cos(a) + W[2] * Math.sin(a)) * r], [x - (U[0] * Math.cos(a) + W[0] * Math.sin(a)) * r, y - (U[1] * Math.cos(a) + W[1] * Math.sin(a)) * r, z - (U[2] * Math.cos(a) + W[2] * Math.sin(a)) * r]], 0.007, 4); }
}
export function insulator(g: GB, x: number, y: number, z: number, dir: V3, len = 0.3) {
  g.set(S.CERAMIC, [0.8, 0.72, 0.55]);
  g.lathe([x, y, z], dir, len, 12, 10, (t) => 0.025 + (Math.floor(t * 5) % 2 === 0 ? 0.035 : 0.018) * (0.7 + 0.3 * Math.cos(((t * 5) % 1) * 6.28)), true, true);
}
export function heart(g: GB, x: number, y: number, z: number, size: number, face: number, depth = 0.03) {
  const pts: [number, number][] = [];
  for (let k = 0; k < 28; k++) {
    const t = (k / 28) * 6.2832;
    pts.push([(16 * Math.sin(t) ** 3) / 17 * size, ((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17) * size]);
  }
  const dx = [1, 0, -1, 0][face], dz = [0, 1, 0, -1][face];
  const ux: V3 = [dz, 0, -dx];
  g.extrude(pts, [x, y, z], ux, [0, 1, 0], depth);
}
export function archRing(g: GB, axis: number, fixed: number, a0: number, a1: number, spring: number, rise: number, w: number, d: number, n = 14) {
  const h = (a1 - a0) / 2, c = (a0 + a1) / 2;
  const pt = (x: number): V3 => (axis === 0 ? [c + x, spring + pointed(x, h, rise), fixed] : [fixed, spring + pointed(x, h, rise), c + x]);
  for (let k = 0; k < n; k++) {
    const x0 = -h + (2 * h * k) / n, x1 = -h + (2 * h * (k + 1)) / n;
    const p0 = pt(x0), p1 = pt(x1), mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, mz = (p0[2] + p1[2]) / 2;
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    const ang = Math.atan2(p1[1] - p0[1], axis === 0 ? p1[0] - p0[0] : p1[2] - p0[2]);
    if (axis === 0) g.ob(mx, my, mz, L / 2 + 0.01, w / 2, d / 2, 0, 0, ang);
    else g.ob(mx, my, mz, L / 2 + 0.01, w / 2, d / 2, -Math.PI / 2, 0, ang);
  }
}
export function column(g: GB, x: number, z: number, y0: number, shaftH: number, r: number, twist = 0, flutes = 16, leaves = 8, stone = true) {
  const surfSet = () => g.set(S.STONE, stone ? [1, 0.95, 0.88] : [1, 1, 1], 1, 0.3, 0.2);
  surfSet();
  const baseH = r * 1.1, capH = r * 2.2;
  g.lathe([x, y0, z], [0, 1, 0], baseH, 6, 20, (t) => { const k = t * 3; return r * (k < 1 ? 1.5 - 0.1 * k : k < 1.3 ? 1.25 : k < 1.7 ? 1.12 : 1.18 - 0.15 * (k - 1.7)); }, false, true);
  g.lathe([x, y0 + baseH, z], [0, 1, 0], shaftH, 18, 30, (t, th) => {
    const ent = 1 + 0.045 * Math.sin(Math.PI * t) - 0.1 * t * t;
    const fl = 1 - 0.045 * Math.pow(Math.abs(Math.cos(flutes * 0.5 * (th + twist * t * 6.28))), 0.5) * (t > 0.04 && t < 0.96 ? 1 : 0);
    return r * ent * fl;
  });
  const y1 = y0 + baseH + shaftH;
  g.lathe([x, y1, z], [0, 1, 0], capH, 10, 32, (t, th) => {
    const bell = r * (0.9 + 0.85 * Math.pow(t, 0.8));
    const leaf = t < 0.7 ? 1 + 0.2 * Math.pow(Math.abs(Math.sin(leaves * 0.5 * th)), 1.5) * Math.sin(Math.min(1, t / 0.6) * Math.PI * 0.8) : 1;
    const ab = t > 0.86 ? r * 2.0 : 0;
    return Math.max(bell * leaf, ab * (t > 0.86 ? 1 : 0));
  }, true, false);
  return y1 + capH;
}
export function bars(g: GB, axis: number, fixed: number, a0: number, a1: number, yb: number, yt: number, spacing = 0.115, rust = 0.5, archRise = 0) {
  const len = a1 - a0, n = Math.max(2, Math.round(len / spacing));
  const mk = (a: number, y0: number, y1: number): void => {
    const p0: V3 = axis === 0 ? [a, y0, fixed] : [fixed, y0, a], p1: V3 = axis === 0 ? [a, y1, fixed] : [fixed, y1, a];
    g.set(S.BARS, [1, 1, 1], 0, (a * 7.31 + fixed * 3.7) % 1, rust);
    g.sweep([[p0[0], p0[1] - 0.2, p0[2]], [p1[0], p1[1] + 0.2, p1[2]]], 0.012, 5, true, true, 1);
  };
  const c = (a0 + a1) / 2, h = len / 2;
  for (let k = 0; k <= n; k++) {
    const a = a0 + (len * k) / n;
    const top = archRise > 0 ? yt + pointed(a - c, h + 0.0, archRise) * 0.9 : yt;
    mk(a, yb, Math.max(yb + 0.3, top));
  }
  g.set(S.BARS, [1, 1, 1], 0, 0.5, rust);
  const straps = archRise > 0 ? [yb + 0.12, (yb + yt) / 2, yt - 0.05] : [yb + 0.1, (yb + yt) / 2, yt - 0.08];
  for (const sy of straps) {
    if (axis === 0) g.box(a0 - 0.2, sy - 0.025, fixed - 0.007, a1 + 0.2, sy + 0.025, fixed + 0.007);
    else g.box(fixed - 0.007, sy - 0.025, a0 - 0.2, fixed + 0.007, sy + 0.025, a1 + 0.2);
  }
}
export function lockPlate(g: GB, x: number, y: number, z: number, axis: number) {
  g.set(S.STEEL, [0.2, 0.19, 0.17], 0, 0.7, 0.8);
  if (axis === 0) g.box(x - 0.06, y - 0.08, z - 0.03, x + 0.06, y + 0.08, z + 0.03); else g.box(x - 0.03, y - 0.08, z - 0.06, x + 0.03, y + 0.08, z + 0.06);
  g.set(S.STEEL, [0.14, 0.13, 0.12], 0, 0.7, 0.9);
  for (let k = 0; k < 6; k++) { const o = k * 0.035; if (axis === 0) g.box(x - 0.04 + (k % 2) * 0.01, y - 0.12 - o, z - 0.045, x + 0.04 + (k % 2) * 0.01, y - 0.09 - o, z + 0.045); else g.box(x - 0.045, y - 0.12 - o, z - 0.04, x + 0.045, y - 0.09 - o, z + 0.04); }
}
export function bolts(g: GB, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, step: number) {
  g.set(S.STEEL, [0.18, 0.17, 0.16], 0, 0.5, 0.5);
  for (let x = x0; x <= x1 + 1e-6; x += step) for (let z = z0; z <= z1 + 1e-6; z += step) g.box(x - 0.025, y0, z - 0.025, x + 0.025, y0 + 0.035, z + 0.025, 4 | 1 | 2 | 16 | 32);
  void y1;
}
