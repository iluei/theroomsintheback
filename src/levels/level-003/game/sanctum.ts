// The Sanctum: a cathedral-scale hall in brown brick with Greco-Roman columns, pointed arches, ribbed groin vaults,
// a winged angel on a glyph-cut pedestal and a stained-glass window. Hand-authored; seeded variants.
import { SURF as S, type V3 } from "./core";
import { GB, norm, cross } from "./gb";
import * as D from "./decor";
import type { RoomPlan } from "./rooms";
import { F_NOCEIL, F_PAVE } from "./rooms";

const YS = 10.2;
const NAVE0 = 11, NAVE1 = 25;

function bays(v: number): { rows: number[]; bounds: number[] } {
  const rows = v === 1 ? [9.6, 15.2, 20.8] : [8, 12.6, 17.2, 21.8];
  return { rows, bounds: [3.6, ...rows, 25.6] };
}
function vaultY(bounds: number[], x: number, z: number): number {
  const A = D.pointed(x - 18, 7, 5.3);
  let B = 0;
  for (let k = 0; k < bounds.length - 1; k++) if (z >= bounds[k] && z <= bounds[k + 1]) { const h = (bounds[k + 1] - bounds[k]) / 2, m = (bounds[k] + bounds[k + 1]) / 2; B = 4.9 * Math.sqrt(Math.max(0, 1 - ((z - m) / h) ** 2)); }
  return YS + Math.max(A, B);
}

function feather(g: GB, base: V3, dir: V3, pn: V3, L: number, W: number, curl: number) {
  const side = norm(cross(dir, pn));
  const pts: V3[] = [], wd: number[] = [];
  for (let k = 0; k <= 4; k++) {
    const t = k / 4;
    pts.push([base[0] + dir[0] * L * t + pn[0] * curl * t * t * L, base[1] + dir[1] * L * t + pn[1] * curl * t * t * L, base[2] + dir[2] * L * t + pn[2] * curl * t * t * L]);
    wd.push(W * (0.45 + 0.55 * Math.sin(Math.PI * (0.12 + 0.82 * t))) * (t > 0.85 ? 1 - (t - 0.85) * 5 : 1));
  }
  for (let k = 0; k < 4; k++) {
    const a = pts[k], b = pts[k + 1];
    g.quad2([a[0] - side[0] * wd[k], a[1] - side[1] * wd[k], a[2] - side[2] * wd[k]], [a[0] + side[0] * wd[k], a[1] + side[1] * wd[k], a[2] + side[2] * wd[k]],
      [b[0] + side[0] * wd[k + 1], b[1] + side[1] * wd[k + 1], b[2] + side[2] * wd[k + 1]], [b[0] - side[0] * wd[k + 1], b[1] - side[1] * wd[k + 1], b[2] - side[2] * wd[k + 1]], pn[0], pn[1], pn[2]);
  }
  g.sweep(pts, 0.006, 3);
}

function angel(g: GB, cx: number, y0: number, cz: number, variant: number) {
  g.set(S.MARBLE, [1, 1, 1], 0, 0.3 + variant * 0.2, 0.3);
  g.lathe([cx, y0, cz], [0, 1, 0], 3.0, 40, 40, (t, th) => {
    const prof = t < 0.55 ? 0.56 - 0.26 * Math.pow(t / 0.55, 0.7) : t < 0.88 ? 0.3 + 0.045 * Math.sin((t - 0.55) / 0.33 * 3.14) + 0.02 * (t - 0.55) * 3 : t < 0.96 ? 0.33 - (t - 0.88) * 1.9 : 0.18 - (t - 0.96) * 3;
    const folds = t < 0.6 ? 0.035 * Math.sin(9 * th + 5 * t) * (1 - t) + 0.02 * Math.sin(17 * th - 7 * t) : 0.01 * Math.sin(5 * th);
    const belt = Math.exp(-Math.pow((t - 0.58) / 0.018, 2)) * 0.03;
    return Math.max(0.05, prof + folds + belt);
  }, true, true);
  g.lathe([cx, y0 + 3.0, cz + 0.01], [0, 1, 0], 0.36, 10, 20, (t) => 0.115 * Math.sin(Math.PI * (0.08 + 0.9 * t)) + 0.01, true, true);
  g.lathe([cx, y0 + 3.14, cz - 0.02], [0, 1, 0], 0.26, 8, 20, (t, th) => (0.128 * Math.sin(Math.PI * (0.02 + 0.9 * t)) + 0.01) * (1 + 0.1 * Math.sin(7 * th + 8 * t)), true, true);
  g.box(cx - 0.012, y0 + 3.13, cz + 0.11, cx + 0.012, y0 + 3.2, cz + 0.145);
  const arm = (sx: number, up: boolean) => {
    const sh: V3 = [cx + sx * 0.3, y0 + 2.75, cz], el: V3 = [cx + sx * 0.78, y0 + (up ? 2.7 : 2.35), cz + 0.18], ha: V3 = [cx + sx * 1.22, y0 + (up ? 3.05 : 2.2), cz + 0.3];
    const mid1: V3 = [(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2 + 0.02, (sh[2] + el[2]) / 2], mid2: V3 = [(el[0] + ha[0]) / 2, (el[1] + ha[1]) / 2, (el[2] + ha[2]) / 2];
    g.sweep([sh, mid1, el, mid2, ha], (i) => [0.075, 0.085, 0.095, 0.115, 0.06][i], 10, false, true);
    g.lathe([ha[0], ha[1] - 0.05, ha[2]], [sx, up ? 0.5 : -0.2, 0.2], 0.16, 4, 8, (t) => 0.045 * Math.sin(Math.PI * (0.15 + 0.8 * t)) + 0.012, true, true);
    return ha;
  };
  arm(-1, false);
  const hr = arm(1, true);
  const td = norm([0.55, 0.85, 0.12]);
  g.lathe([hr[0] - 0.05, hr[1] - 0.05, hr[2]], td, 1.25, 20, 20, (t) => (t < 0.78 ? 0.022 + 0.004 * Math.sin(t * 40) : 0.022 + Math.pow((t - 0.78) / 0.22, 2.2) * 0.17), false, false);
  g.lathe([hr[0] - 0.05, hr[1] - 0.05, hr[2]], td, 0.0001, 1, 8, () => 0.0001);
  for (const sx of [-1, 1]) {
    const tilt = 0.4;
    const uOut: V3 = [sx * Math.cos(tilt), 0, -Math.sin(tilt)], up: V3 = [0, 1, 0], pn = norm(cross(uOut, up));
    const root: V3 = [cx + sx * 0.18, y0 + 2.7, cz - 0.2];
    const P = (a: number, b: number, c = 0): V3 => [root[0] + uOut[0] * a + up[0] * b + pn[0] * c, root[1] + uOut[1] * a + up[1] * b + pn[1] * c, root[2] + uOut[2] * a + up[2] * b + pn[2] * c];
    const armPts: V3[] = []; for (let k = 0; k <= 8; k++) { const s = k / 8; armPts.push(P(0.1 + 1.3 * s, 0.1 + 1.55 * s - 0.55 * s * s)); }
    g.sweep(armPts, (i) => 0.05 - i * 0.003, 6, true, true);
    const rows = [{ n: 11, L: 1.9, W: 0.075, s0: 0.15, off: 0 }, { n: 12, L: 1.35, W: 0.08, s0: 0.1, off: 0.025 }, { n: 12, L: 0.85, W: 0.075, s0: 0.05, off: 0.05 }, { n: 12, L: 0.46, W: 0.065, s0: 0.02, off: 0.075 }];
    rows.forEach((row, ri) => {
      for (let i = 0; i < row.n; i++) {
        const s = row.s0 + (i / (row.n - 1)) * (1 - row.s0 - 0.04), a = 0.1 + 1.3 * s, b = 0.1 + 1.55 * s - 0.55 * s * s;
        const ang = 0.12 + 1.25 * s;
        const dir = norm([uOut[0] * Math.sin(ang) - up[0] * Math.cos(ang), uOut[1] * Math.sin(ang) - up[1] * Math.cos(ang), uOut[2] * Math.sin(ang) - up[2] * Math.cos(ang)]);
        const L = row.L * (0.82 + 0.35 * Math.sin(Math.PI * Math.min(1, s * 1.1)) + (i % 3) * 0.04);
        g.set(S.MARBLE, [0.98 - ri * 0.02, 0.97 - ri * 0.02, 0.95], 0, 0.5 + ri * 0.1, 0.4);
        feather(g, P(a, b, -0.02 * ri - row.off), dir, pn, L, row.W, 0.12 + 0.05 * ri);
      }
    });
  }
}

function pedestal(g: GB, cx: number, cz: number, y0: number, hearts: boolean) {
  const tiers: [number, number, number][] = [[1.45, 0.22, 0], [1.25, 0.18, 0], [1.05, 1.75, 1], [1.18, 0.14, 0], [1.1, 0.18, 0]];
  let y = y0;
  for (const [w, h, glyph] of tiers) {
    g.set(S.STONE, [1.02, 0.97, 0.9], 1, 0.4 + y * 0.1, 0.2);
    g.box(cx - w / 2, y, cz - w / 2, cx + w / 2, y + h, cz + w / 2);
    if (glyph) {
      g.set(S.DECAL, [1, 1, 1], 3, 0.3);
      g.quadUV([cx - 0.45, y + 0.2, cz + w / 2 + 0.004], [cx + 0.45, y + 0.2, cz + w / 2 + 0.004], [cx + 0.45, y + h - 0.15, cz + w / 2 + 0.004], [cx - 0.45, y + h - 0.15, cz + w / 2 + 0.004], 0, 0, 1);
      g.quadUV([cx + w / 2 + 0.004, y + 0.2, cz - 0.45], [cx + w / 2 + 0.004, y + 0.2, cz + 0.45], [cx + w / 2 + 0.004, y + h - 0.15, cz + 0.45], [cx + w / 2 + 0.004, y + h - 0.15, cz - 0.45], 1, 0, 0);
      g.quadUV([cx - w / 2 - 0.004, y + 0.2, cz - 0.45], [cx - w / 2 - 0.004, y + 0.2, cz + 0.45], [cx - w / 2 - 0.004, y + h - 0.15, cz + 0.45], [cx - w / 2 - 0.004, y + h - 0.15, cz - 0.45], -1, 0, 0);
      if (hearts) { g.set(S.STONE, [0.95, 0.9, 0.84], 1, 0.7, 0.2); D.heart(g, cx, y + h - 0.2, cz + w / 2 + 0.01, 0.12, 1, 0.02); }
    }
    y += h;
  }
  return y;
}

function brazier(g: GB, x: number, z: number, id: number) {
  g.set(S.STEEL, [0.13, 0.12, 0.11], 0, 0.3, 0.5);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.283 + 0.4; g.sweep([[x + Math.cos(a) * 0.34, 0, z + Math.sin(a) * 0.34], [x + Math.cos(a) * 0.12, 0.95, z + Math.sin(a) * 0.12]], 0.022, 5); }
  g.lathe([x, 0.92, z], [0, 1, 0], 0.3, 6, 18, (t) => 0.1 + 0.3 * Math.sin(t * 1.4 + 0.4), false, true);
  g.set(S.FIRE, [1, 0.6, 0.2], 1, id * 0.37, 1.12);
  g.lathe([x, 1.12, z], [0, 1, 0], 0.5, 6, 10, (t, th) => Math.max(0.01, 0.2 * (1 - t) * (1 + 0.25 * Math.sin(5 * th + t * 7))), false, false);
}

export function laySanct(p: RoomPlan) {
  const v = p.spec.variant;
  const { rows, bounds } = bays(v);
  p.wall = { surf: S.BRICK, tint: v === 0 ? [0.62, 0.46, 0.3] : v === 1 ? [0.55, 0.4, 0.27] : [0.68, 0.5, 0.31], bond: 1, soot: 0.25, seed: 0.35 + v * 0.17 };
  p.ceilTint = [0.5, 0.38, 0.26]; p.lmH = 7.5; p.fog = 0.6;
  p.carve(17.2, 25.6, 18.8, 32, 0, 2.3);
  p.carve(5.6, 3.6, 30.4, 25.6, 0, 8.4, F_PAVE);
  p.carve(NAVE0, 3.6, NAVE1, 25.6, 0, 16.5, F_PAVE | F_NOCEIL);
  p.carve(NAVE0, 3.6, NAVE1, 8.0, 0.6, 16.5, F_PAVE | F_NOCEIL); p.floor(NAVE0, 8.0, NAVE1, 8.4, 0.3);
  for (const x of [NAVE0, NAVE1]) for (const z of rows) p.block(x - 0.58, z - 0.58, x + 0.58, z + 0.58);
  p.block(16.8, 4.2, 19.2, 6.6);
  p.L(18, 30, 2.2, 5, 0.6, 0);
  const braz: [number, number][] = [[14.6, 6.2], [21.4, 6.2], [14.8, 14.9], [21.2, 14.9], [14.8, 23], [21.2, 23]];
  braz.forEach(([x, z], i) => { p.block(x - 0.25, z - 0.25, x + 0.25, z + 0.25); if (i < 4) p.L(x, z, 1.3, 11, 0.95, 0); else p.L(x, z, 1.3, 7, 0.5, 0); p.em("fire", x, 1.3, z, 6, [1, 0.55, 0.18], 0.9, i); });
  p.L(18, 4.2, 6, 11, 0.32, 1); p.em("glass", 18, 7, 4.2, 14, [0.8, 0.4, 0.5], 0.5);
  p.em("hall", 18, 6, 14, 30);
  p.add((g, c) => {
    g.ox = p.ox; g.oz = p.oz; void c;
    D.bulb(g, 18, 2.2, 29.2, 1, 12, 0.05);
    g.set(S.CONC, [0.45, 0.4, 0.33], 2, 0.4, 0.4); g.box(17.0, 2.3, 24.8, 19.0, 2.55, 25.7);
    g.set(S.STONE, [0.95, 0.9, 0.84], 1, 0.7, 0.2); D.heart(g, 18, 2.9, 25.58, 0.22, 1, 0.04);
    for (const x of [NAVE0, NAVE1]) for (const z of rows) D.column(g, x, z, 0, 4.1, 0.55, x < 18 ? 0.04 : -0.04, 16, 8, true);
    for (const x of [NAVE0, NAVE1]) {
      const zs = [3.6, ...rows, 25.6];
      for (let k = 0; k < zs.length - 1; k++) {
        const za = zs[k] + (k === 0 ? 0 : 0.58), zb = zs[k + 1] - (k === zs.length - 2 ? 0 : 0.58), m = (za + zb) / 2, h = (zb - za) / 2;
        const capTop = 6.3, rise = Math.min(3.3, h * 1.55);
        const n = 18;
        g.set(S.BRICK, p.wall.tint, 1, p.wall.seed, 0.3);
        for (let s = 0; s < n; s++) {
          const z0 = za + (2 * h * s) / n, z1 = za + (2 * h * (s + 1)) / n;
          const lo = (z: number) => capTop + D.pointed(z - m, h, rise);
          const hi = (z: number) => vaultY(bounds, x, z);
          for (const [xf, nx] of [[x - 0.42, -1], [x + 0.42, 1]] as [number, number][]) {
            g.quadN([xf, lo(z0), z0], [xf, lo(z1), z1], [xf, hi(z1), z1], [xf, hi(z0), z0], nx, 0, 0);
          }
          g.quadN([x - 0.42, lo(z0), z0], [x + 0.42, lo(z0), z0], [x + 0.42, lo(z1), z1], [x - 0.42, lo(z1), z1], 0, -1, 0);
        }
        g.set(S.STONE, [1.0, 0.93, 0.82], 1, 0.9, 0.2);
        for (const xf of [x - 0.44, x + 0.44]) D.archRing(g, 1, xf, za, zb, capTop, rise, 0.26, 0.1, 16);
        if (k > 0 && k < zs.length - 2) { g.set(S.STONE, [0.98, 0.9, 0.8], 1, 0.2, 0.2); g.box(x - 0.42, capTop, zs[k + 1] - 0.58, x + 0.42, YS + 0.2, zs[k + 1] + 0.58); }
        g.set(S.STONE, [0.95, 0.9, 0.84], 1, 0.6, 0.2); D.heart(g, x + (x < 18 ? 0.47 : -0.47), capTop + D.pointed(0, h, rise) + 0.55, m, 0.2, x < 18 ? 0 : 2, 0.03);
      }
    }
    g.set(S.BRICK, [p.wall.tint[0]*0.9, p.wall.tint[1]*0.9, p.wall.tint[2]*0.9], 0, p.wall.seed + 0.2, 0.4);
    for (let k = 0; k < bounds.length - 1; k++) g.grid(NAVE0, bounds[k], NAVE1, bounds[k + 1], 24, 10, (x, z) => vaultY(bounds, x, z), true);
    g.set(S.STONE, [1.0, 0.93, 0.82], 1, 0.5, 0.2);
    for (const z of bounds) { for (let s = 0; s < 22; s++) {
      const xa = NAVE0 + (14 * s) / 22, xb = NAVE0 + (14 * (s + 1)) / 22, ya = YS + D.pointed(xa - 18, 7, 5.3), yb = YS + D.pointed(xb - 18, 7, 5.3);
      const zz = Math.min(Math.max(z, 3.75), 25.45);
      g.ob((xa + xb) / 2, (ya + yb) / 2 - 0.1, zz, Math.hypot(xb - xa, yb - ya) / 2 + 0.01, 0.17, 0.17, 0, 0, Math.atan2(yb - ya, xb - xa));
    } }
    for (let k = 0; k < bounds.length - 1; k++) {
      const za = bounds[k], zb = bounds[k + 1];
      g.set(S.STONE, [1.0, 0.93, 0.82], 1, 0.5, 0.2);
      g.box(17.88, YS + 5.3 - 0.12, za + 0.05, 18.12, YS + 5.3 + 0.04, zb - 0.05, 63 & ~4);
      if (k > 0) { g.set(S.STONE, [0.96, 0.88, 0.76], 1, 0.8, 0.2); g.lathe([18, YS + 4.6, za], [0, 1, 0], 0.6, 4, 16, (t) => 0.3 + 0.04 * Math.sin(t * 9), false, true); D.heart(g, 18, YS + 4.9, za - 0.31, 0.2, 3, 0.03); }
      for (const sg of [0, 1]) {
        const pts: V3[] = [];
        for (let s = 0; s <= 14; s++) { const t = s / 14, x = NAVE0 + 14 * (sg ? 1 - t : t), z = za + (zb - za) * t; pts.push([x, vaultY(bounds, x, z) - 0.05, z]); }
        g.set(S.STONE, [0.99, 0.91, 0.8], 1, 0.3, 0.2); g.sweep(pts, 0.1, 6);
      }
    }
    for (const side of [0, 1]) {
      const wx = side === 0 ? 5.6 : 30.4, dir = side === 0 ? 1 : -1;
      for (const z of [...rows.map((q) => q + 2.3), rows[0] - 2.3]) {
        g.set(S.STONE, [0.96, 0.88, 0.76], 1, 0.4, 0.2); g.box(wx + dir * 0.0 - (side === 0 ? 0 : 0.5), 0, z - 0.3, wx + (side === 0 ? 0.5 : 0), 8.4, z + 0.3, 63);
      }
      for (let k = 0; k < rows.length; k++) {
        const za = rows[k] - 2.1, zb = rows[k] + 2.1;
        D.archRing(g, 1, wx + dir * 0.07, za + 0.5, zb - 0.5, 4.6, 2.2, 0.22, 0.07, 14);
        g.set(S.DECAL, [1, 1, 1], 7, k + side);
        g.quadUV([wx + dir * 0.02, 1.3, rows[k] - 0.4], [wx + dir * 0.02, 1.3, rows[k] + 0.4], [wx + dir * 0.02, 2.1, rows[k] + 0.4], [wx + dir * 0.02, 2.1, rows[k] - 0.4], dir, 0, 0);
      }
      g.set(S.STONE, [0.9, 0.82, 0.7], 1, 0.3, 0.3);
      for (let z = 4.6; z < 25; z += 2.3) g.box(side === 0 ? 5.6 : 29.9, 8.1, z, side === 0 ? 6.1 : 30.4, 8.4, z + 0.3);
    }
    for (let z = 4.2; z < 25; z += 2.3) { g.set(S.CONC, [0.42, 0.36, 0.28], 2, 0.2, 0.5); g.box(5.6, 8.0, z, 11.0, 8.4, z + 0.28, 63 & ~4); g.box(25.0, 8.0, z, 30.4, 8.4, z + 0.28, 63 & ~4); }
    g.set(S.STONE, [1, 0.94, 0.84], 1, 0.9, 0.3); g.box(NAVE0, 0.0, 8.0, NAVE1, 0.3, 8.4, 63); g.box(NAVE0, 0.0, 8.4, NAVE1, 0.001, 8.5, 0);
    const top = pedestal(g, 18, 5.4, 0.6, true);
    angel(g, 18, top, 5.4, v);
    g.set(S.PAPER, [0.9, 0.85, 0.7], 0, 0.3); g.ob(17.2, 0.62, 7.2, 0.17, 0.003, 0.12, 0.3);
    g.set(S.DECAL, [1, 1, 1], 7, 5); g.quadUV([17.4, 0.6, 6.3], [18.6, 0.6, 6.3], [18.6, 1.0, 6.035], [17.4, 1.0, 6.035], 0, 0.55, 0.83);
    for (const [x, z] of braz) brazier(g, x, z, x + z);
    const WH = 2.8, WR = 5.4, wy0 = 4.2, wy1 = 8.2 + WR;
    g.set(S.GLASS, [1, 1, 1], v, 0.2);
    const nW = 28;
    for (let s = 0; s < nW; s++) {
      const x0 = 18 - WH + (2 * WH * s) / nW, x1 = 18 - WH + (2 * WH * (s + 1)) / nW, t0 = 8.2 + D.pointed((x0 + x1) / 2 - 18, WH, WR);
      g.quadUV([x0, wy0, 3.675], [x1, wy0, 3.675], [x1, t0, 3.675], [x0, t0, 3.675], 0, 0, 1, s / nW, 0, (s + 1) / nW, (t0 - wy0) / (wy1 - wy0));
    }
    g.set(S.STONE, [1, 0.93, 0.82], 1, 0.5, 0.2);
    D.archRing(g, 0, 3.7, 18 - WH - 0.1, 18 + WH + 0.1, 8.2, WR + 0.1, 0.36, 0.4, 22);
    D.archRing(g, 0, 3.745, 18 - WH + 0.2, 18 + WH - 0.2, 8.2, WR - 0.3, 0.1, 0.12, 22);
    for (const mx of [-0.93, 0.93]) g.box(18 + mx - 0.06, wy0, 3.62, 18 + mx + 0.06, 8.2 + D.pointed(mx, WH, WR) - 0.05, 3.8);
    g.box(18 - WH - 0.1, wy0 - 0.2, 3.6, 18 + WH + 0.1, wy0, 4.0); D.heart(g, 18, wy0 - 0.5, 3.62, 0.26, 1, 0.05);
  });
  p.item("bandage", 12.4, 0.02, 7.1); p.item("bandage", 23.6, 0.02, 7.2); p.item("almond", 17, 0.62, 7.6);
}
