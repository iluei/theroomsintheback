// Furniture and decor, built from lathes, tubes and boxes in the builder's local frame.
// Wall props use b.push(wallPos, along, k) first so that +u points out of the wall into the room.
import type { Builder } from "./gfx";
import type { V3 } from "./core";

export const C = {
  gilt: [0.82, 0.6, 0.22] as V3, brass: [0.7, 0.5, 0.22] as V3, wax: [0.9, 0.84, 0.68] as V3, cream: [0.82, 0.74, 0.58] as V3, red: [0.62, 0.1, 0.1] as V3,
  wood: [0.7, 0.48, 0.34] as V3, dark: [0.06, 0.045, 0.035] as V3, iron: [0.13, 0.11, 0.1] as V3, leaf: [0.26, 0.6, 0.24] as V3, pot: [0.16, 0.1, 0.08] as V3,
  flame: [1.0, 0.7, 0.28] as V3, candleCol: [1.0, 0.64, 0.34] as V3, bulbCol: [1.0, 0.7, 0.36] as V3,
};
const TAU = Math.PI * 2;
export const vary = (b: Builder, u: number, v: number, k = 0) => { const [x, z] = b.W(u, v); const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
export function turned(b: Builder, u: number, v: number, h: number, r = 0.035) {
  b.lathe(u, v, [[0, 0], [r * 0.55, 0], [r * 0.8, h * 0.06], [r * 0.45, h * 0.12], [r * 0.6, h * 0.2], [r, h * 0.52], [r * 0.55, h * 0.72], [r * 0.95, h * 0.78], [r * 0.6, h * 0.82], [r * 0.85, h * 0.88], [r * 0.85, h], [0, h]], 9);
}
const R = (a: number) => Math.round(a * 1000) / 1000;

export function candle(b: Builder, u: number, y: number, v: number, h: number, g: number, lit = true) {
  h *= 0.65 + 0.55 * vary(b, u, v, 1);
  b.m("flat", C.wax); b.lathe(u, v, [[0, 0], [0.022, 0], [0.014, 0.012], [0.013, h * 0.8], [0.0145, h], [0.009, h - 0.003], [0, h - 0.002]], 8, y);
  for (let k = 0; k < 2; k++) { const a = vary(b, u, v, 2 + k) * TAU, du = Math.cos(a) * 0.014, dv = Math.sin(a) * 0.014; b.tube([u + du, y + h, v + dv], [u + du, y + h * (0.35 + 0.4 * vary(b, u, v, 4 + k)), v + dv], 0.0035, 4, 0.005); }
  if (lit) { b.m("flat", C.flame, 2.6); b.lathe(u, v, [[0.0035, 0], [0.008, 0.012], [0.0075, 0.026], [0.0035, 0.042], [0, 0.052]], 5, y + h + 0.004); b.flame(u, y + h + 0.03, v, 1, g); }
}
const cup = (b: Builder, u: number, y: number, v: number) => { b.m("flat", C.brass); b.lathe(u, v, [[0, 0], [0.03, 0.0], [0.034, 0.025], [0.02, 0.03], [0.012, 0.03], [0, 0.03]], 8, y); };

export function sconce(b: Builder, y: number, g: number, electric: boolean, out = false) {
  b.m("flat", C.brass); b.box(0, y - 0.16, -0.06, 0.018, y + 0.16, 0.06);
  b.tube([0.018, y - 0.04, 0], [0.12, y - 0.02, 0], 0.011, 5, 0.011);
  b.lathe(0.12, 0, [[0, 0], [0.02, 0.0], [0.03, 0.04], [0.0, 0.04]], 6, y - 0.1);
  if (electric) {
    b.tube([0.12, y - 0.02, 0], [0.14, y + 0.08, 0], 0.01, 5);
    b.m("flat", [1, 0.62, 0.3], 0.6); b.lathe(0.15, 0, [[0.0, 0], [0.04, 0.02], [0.065, 0.1], [0.05, 0.19], [0.03, 0.2], [0, 0.2]], 8, y + 0.06);
    b.light(0.34, y + 0.14, 0, 7.5, 1.9, C.bulbCol, 6); b.emitter(0.15, y + 0.15, 0, "buzz");
  } else {
    for (const s of [-1, 1]) {
      b.m("flat", C.brass); b.tube([0.12, y - 0.02, 0], [0.16, y + 0.03, s * 0.09], 0.009, 5);
      cup(b, 0.16, y + 0.03, s * 0.09); candle(b, 0.16, y + 0.06, s * 0.09, 0.13, g, !out);
    }
    if (!out) b.light(0.36, y + 0.26, 0, 7.5, 2.0, C.candleCol, g);
  }
}

export function chair(b: Builder, u: number, v: number, yaw: number, arms = false, fabric: V3 = C.red) {
  b.solid(u - 0.24, v - 0.24, u + 0.24, v + 0.24, true);
  b.spin(yaw, u, v);
  b.m("wood", C.gilt);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = u + sx * 0.17, z = v + sz * 0.17;
    b.tube([x + sx * 0.03, 0, z + sz * 0.03], [x + sx * 0.005, 0.2, z + sz * 0.005], 0.012, 5, 0.016);
    b.tube([x + sx * 0.005, 0.2, z + sz * 0.005], [x, 0.4, z], 0.016, 5, 0.02);
  }
  b.lathe(u, v, [[0, 0.39], [0.225, 0.39], [0.235, 0.41], [0.235, 0.455], [0.0, 0.455]], 14);
  const cloth: V3 = [Math.min(1, fabric[0] * 1.35), fabric[1] * 1.35, fabric[2] * 1.35];
  b.m("damaskN", cloth); b.lathe(u, v, [[0.225, 0.455], [0.225, 0.49], [0.19, 0.525], [0, 0.535]], 14);
  const a0 = Math.PI - 1.15, a1 = Math.PI + 1.15, N = 7;
  for (let k = 0; k < N; k++) {
    const t0 = a0 + ((a1 - a0) * k) / N, t1 = a0 + ((a1 - a0) * (k + 1)) / N, r0 = 0.235, r1 = 0.255;
    const p = (t: number, r: number, y: number): V3 => [u + Math.cos(t) * r, y, v + Math.sin(t) * r];
    b.m("damaskN", cloth); b.quad(p(t0, r0, 0.56), p(t1, r0, 0.56), p(t1, r0, 0.9), p(t0, r0, 0.9), [-Math.cos((t0 + t1) / 2), 0, -Math.sin((t0 + t1) / 2)]);
    b.m("wood", [0.42, 0.29, 0.19]); b.quad(p(t0, r1, 0.56), p(t1, r1, 0.56), p(t1, r1, 0.9), p(t0, r1, 0.9), [Math.cos((t0 + t1) / 2), 0, Math.sin((t0 + t1) / 2)]);
    b.m("wood", C.gilt); b.tube(p(t0, 0.245, 0.91), p(t1, 0.245, 0.91), 0.013, 5); b.tube(p(t0, 0.245, 0.55), p(t1, 0.245, 0.55), 0.011, 5);
  }
  b.m("wood", C.gilt);
  for (const t of [a0, a1]) b.tube([u + Math.cos(t) * 0.245, 0.4, v + Math.sin(t) * 0.245], [u + Math.cos(t) * 0.245, 0.91, v + Math.sin(t) * 0.245], 0.014, 5);
  if (arms) for (const s of [-1, 1]) { b.tube([u + 0.17, 0.46, v + s * 0.235], [u + 0.2, 0.62, v + s * 0.235], 0.014, 5); b.tube([u + 0.2, 0.62, v + s * 0.235], [u - 0.2, 0.62, v + s * 0.235], 0.017, 5); }
  b.unspin();
}
export function armchair(b: Builder, u: number, v: number, yaw: number, dye?: V3) {
  b.solid(u - 0.45, v - 0.45, u + 0.45, v + 0.45, true); b.spin(yaw + (vary(b, u, v) - 0.5) * 0.3, u, v);
  const dyes: V3[] = [[0.95, 0.34, 0.22], [0.34, 0.58, 0.4], [1.0, 0.68, 0.32], [0.62, 0.4, 0.62]], cloth = dye ?? dyes[(vary(b, u, v, 3) * 4) | 0];
  b.m("wood", [0.36, 0.22, 0.13]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) turned(b, u + sx * 0.34, v + sz * 0.33, 0.19, 0.04);
  b.m("damaskN", cloth);
  b.soft(u - 0.4, 0.18, v - 0.38, u + 0.38, 0.38, v + 0.38, 0.04);
  b.soft(u - 0.3, 0.38, v - 0.28, u + 0.4, 0.52, v + 0.28, 0.06);
  b.soft(u - 0.4, 0.38, v - 0.3, u - 0.24, 0.78, v + 0.3, 0.06); b.soft(u - 0.45, 0.72, v - 0.3, u - 0.3, 1.02, v + 0.3, 0.07);
  for (const s of [-1, 1]) {
    b.soft(u - 0.36, 0.34, v + s * 0.29 - 0.07, u + 0.32, 0.6, v + s * 0.29 + 0.07, 0.03);
    b.tube([u - 0.36, 0.62, v + s * 0.33], [u + 0.33, 0.62, v + s * 0.33], 0.085, 10, 0.085, true);
    b.soft(u - 0.43, 0.62, v + s * 0.33 - 0.05, u - 0.22, 1.0, v + s * 0.33 + 0.05, 0.04);
  }
  b.m("flat", C.brass); for (let k = -5; k <= 5; k++) b.lathe(u + 0.385, v + k * 0.068, [[0, 0], [0.009, 0.006], [0, 0.015]], 5, 0.21);
  b.unspin();
}
export function table(b: Builder, u: number, v: number, r = 0.38, h = 0.72) {
  b.solid(u - r, v - r, u + r, v + r, true);
  b.m("wood", [0.5, 0.35, 0.24]); b.lathe(u, v, [[0, h - 0.035], [r, h - 0.035], [r, h], [0, h]], 18);
  b.m("wood", C.gilt); b.lathe(u, v, [[r - 0.01, h - 0.04], [r + 0.005, h - 0.04], [r + 0.005, h - 0.02], [r - 0.01, h - 0.02]], 18);
  b.m("wood", [0.5, 0.35, 0.24]); b.lathe(u, v, [[0.05, 0.08], [0.03, 0.18], [0.045, 0.3], [0.028, 0.5], [0.05, h - 0.036]], 10);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.5; b.tube([u + Math.cos(a) * 0.04, 0.12, v + Math.sin(a) * 0.04], [u + Math.cos(a) * 0.22, 0.015, v + Math.sin(a) * 0.22], 0.022, 5, 0.015); }
}
export function candelabra(b: Builder, u: number, y: number, v: number, n: number, g: number, lit = true, h = 0.14) {
  b.m("flat", C.brass); b.lathe(u, v, [[0, 0], [0.075, 0], [0.07, 0.025], [0.025, 0.07], [0.014, 0.12], [0.02, 0.26], [0.03, 0.29], [0, 0.29]], 10, y);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU, x = u + Math.cos(a) * 0.12, z = v + Math.sin(a) * 0.12;
    b.m("flat", C.brass); b.tube([u, y + 0.22, v], [x, y + 0.3, z], 0.008, 5); b.tube([x, y + 0.3, z], [x, y + 0.34, z], 0.008, 5);
    cup(b, x, y + 0.34, z); candle(b, x, y + 0.37, z, h, g, lit);
  }
  candle(b, u, y + 0.29, v, h + 0.06, g, lit);
  if (lit) b.light(u, y + 0.62, v, 5.5, 0.55 + n * 0.22, C.candleCol, g);
}
export function chandelier(b: Builder, u: number, y: number, v: number, ceilY: number, n: number, rad: number, g: number, I: number, R = 10, iron = true) {
  const col = iron ? C.iron : C.brass, k0 = Math.min(1.25, Math.max(0.4, rad / 1.1)), top = ceilY + 0.6;
  const ring = (r: number, h: number, t: number) => { for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU, c = ((k + 1) / 24) * TAU; b.tube([u + Math.cos(a) * r, h, v + Math.sin(a) * r], [u + Math.cos(c) * r, h, v + Math.sin(c) * r], t * k0, 5); } };
  b.m("flat", col); b.tube([u, y, v], [u, top, v], 0.035 * k0, 6);
  b.lathe(u, v, [[0, 0], [0.22 * k0, 0], [0.16 * k0, 0.07], [0, 0.09]], 10, ceilY - 0.09);
  b.lathe(u, v, [[0, -0.55], [0.05, -0.48], [0.13, -0.36], [0.04, -0.24], [0.04, 0.3], [0.14, 0.42], [0.04, 0.55], [0, 0.7]].map(([r, h]) => [r * k0, h * k0] as [number, number]), 10, y);
  const tiers = rad >= 0.8 ? [[rad, 0, n - Math.floor(n / 3)], [rad * 0.55, 0.55 * k0, Math.floor(n / 3)]] : [[rad, 0, n]];
  for (const [r, h, count] of tiers) {
    b.m("flat", col); ring(r, y + h, 0.03); ring(r, y + h - 0.13 * k0, 0.014);
    for (let k = 0; k < count; k++) {
      const a = ((k + 0.5) / count) * TAU, cx = Math.cos(a), cz = Math.sin(a);
      const P = (q: number, dy: number): V3 => [u + cx * q, y + h + dy * k0, v + cz * q];
      b.m("flat", col);
      const arm = [P(0.05, 0.28), P(r * 0.3, 0), P(r * 0.64, -0.36), P(r * 0.96, -0.24), P(r, 0)];
      for (let i = 0; i < 4; i++) b.tube(arm[i], arm[i + 1], 0.022 * k0, 4);
      b.tube(P(r, -0.13), P(r, 0.12), 0.013 * k0, 4);
      cup(b, u + cx * r, y + h + 0.12 * k0, v + cz * r); candle(b, u + cx * r, y + h + 0.12 * k0 + 0.03, v + cz * r, 0.16, g);
      b.m("flat", [0.9, 0.86, 0.74], 0.35); b.lathe(u + cx * r, v + cz * r, [[0, 0], [0.024 * k0, 0.045 * k0], [0, 0.1 * k0]], 4, y + h - 0.27 * k0);
    }
  }
  b.light(u, y + 0.1, v, R, I, C.candleCol, g);
  b.light(u, y - 1.6, v, R * 0.8, I * 0.28, C.candleCol, g);
}
export function palm(b: Builder, u: number, v: number, s: number, seed: number) {
  b.solid(u - 0.24 * s, v - 0.24 * s, u + 0.24 * s, v + 0.24 * s, true);
  b.m("stone", [0.6, 0.36, 0.26]); b.lathe(u, v, [[0, 0], [0.17 * s, 0], [0.19 * s, 0.04 * s], [0.25 * s, 0.36 * s], [0.29 * s, 0.38 * s], [0.29 * s, 0.45 * s], [0.245 * s, 0.45 * s], [0.0, 0.42 * s]], 14);
  b.m("flat", [0.08, 0.05, 0.03]); b.lathe(u, v, [[0.245 * s, 0.43 * s], [0, 0.45 * s]], 14);
  let h = seed * 2654435761 >>> 0; const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; };
  const stems = 7 + ((rnd() * 3) | 0);
  for (let k = 0; k < stems; k++) {
    const a = k * 2.4 + rnd() * 0.6, young = k / stems, L = (0.75 + rnd() * 0.45) * s, top = (0.75 + young * 0.85 + rnd() * 0.2) * s;
    const bx = u + Math.cos(a) * 0.05 * s, bz = v + Math.sin(a) * 0.05 * s, tx = u + Math.cos(a) * 0.17 * s, tz = v + Math.sin(a) * 0.17 * s;
    b.m("flat", [0.24, 0.3, 0.12]); b.tube([bx, 0.43 * s, bz], [tx, top, tz], 0.014 * s, 5, 0.008 * s);
    const dead = rnd() < 0.09, tone = 0.6 + rnd() * 0.55;
    const col: V3 = dead ? [0.42, 0.28, 0.12] : [C.leaf[0] * tone, C.leaf[1] * tone, C.leaf[2] * tone];
    const rib = (t: number): V3 => [tx + Math.cos(a) * L * t, top + L * (0.55 * Math.sin(t * 2) - (dead ? 1.1 : 0.6) * t * t), tz + Math.sin(a) * L * t];
    for (let q = 0; q < 5; q++) b.tube(rib(q / 5), rib((q + 1) / 5), 0.007 * s * (1 - q / 6), 4);
    const side: V3 = [-Math.sin(a), 0, Math.cos(a)];
    for (let q = 1; q <= 13; q++) {
      const t = q / 13.5, p = rib(t), len = 0.3 * s * Math.sin(Math.PI * (0.15 + 0.8 * t));
      for (const m of [-1, 1]) {
        const mid: V3 = [p[0] + side[0] * m * len * 0.55 + Math.cos(a) * len * 0.35, p[1] - len * 0.08, p[2] + side[2] * m * len * 0.55 + Math.sin(a) * len * 0.35];
        const tip: V3 = [p[0] + side[0] * m * len * 0.9 + Math.cos(a) * len * 0.75, p[1] - len * (0.3 + rnd() * 0.2), p[2] + side[2] * m * len * 0.9 + Math.sin(a) * len * 0.75];
        b.m("flat", col); b.ribbon([p, mid, tip], [0.014 * s, 0.048 * s, 0.002], [Math.cos(a), 0, Math.sin(a)]);
      }
    }
  }
}
export function vase(b: Builder, u: number, y: number, v: number, flowers = true, seed = 1) {
  b.m("flat", [0.22, 0.28, 0.3]); b.lathe(u, v, [[0, 0], [0.06, 0], [0.09, 0.1], [0.11, 0.2], [0.07, 0.3], [0.08, 0.34], [0.07, 0.34], [0.0, 0.3]], 12, y);
  if (!flowers) return;
  let h = seed * 40503 >>> 0; const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; };
  for (let k = 0; k < 9; k++) {
    const a = rnd() * TAU, d = 0.05 + rnd() * 0.14, ty = y + 0.5 + rnd() * 0.28, x = u + Math.cos(a) * d, z = v + Math.sin(a) * d;
    b.m("flat", [0.2, 0.34, 0.14]); b.tube([u + Math.cos(a) * 0.02, y + 0.3, v + Math.sin(a) * 0.02], [x, ty, z], 0.004, 4);
    b.m("flat", k % 3 === 0 ? [0.78, 0.6, 0.56] : [0.78, 0.74, 0.62]); b.lathe(x, z, [[0, 0], [0.04, 0.012], [0.055, 0.04], [0.03, 0.06], [0, 0.05]], 7, ty - 0.01);
  }
}
export function goblet(b: Builder, u: number, y: number, v: number, full = true) {
  b.m("flat", [0.55, 0.5, 0.42]); b.lathe(u, v, [[0, 0], [0.03, 0], [0.03, 0.006], [0.006, 0.012], [0.006, 0.06], [0.03, 0.09], [0.034, 0.14], [0.03, 0.15], [0.0, 0.15]], 9, y);
  if (full) { b.m("flat", [0.35, 0.05, 0.07]); b.lathe(u, v, [[0.03, 0.1], [0.032, 0.14], [0, 0.14]], 9, y); }
}
export function painting(b: Builder, w: number, h: number, y: number, v = 0) {
  const [px, pz] = b.W(0, v), pick = ((Math.floor((px + pz) * 0.59) % 4) + 4) % 4;
  const rail = (t: number, d: number) => { b.soft(0, y - t, v - w / 2 - t, d, y + 0.004, v + w / 2 + t, 0.012); b.soft(0, y + h - 0.004, v - w / 2 - t, d, y + h + t, v + w / 2 + t, 0.012); for (const s of [-1, 1]) b.soft(0, y, v + s * (w / 2 + t / 2) - t / 2 - 0.002, d, y + h, v + s * (w / 2 + t / 2) + t / 2 + 0.002, 0.012); };
  b.m("wood", [0.75, 0.55, 0.22]); rail(0.075, 0.035);
  b.m("flat", C.gilt); rail(0.028, 0.06);
  for (const s of [-1, 1]) for (const yy of [y - 0.04, y + h + 0.04]) b.soft(0, yy - 0.04, v + s * (w / 2 + 0.04) - 0.04, 0.065, yy + 0.04, v + s * (w / 2 + 0.04) + 0.04, 0.02);
  b.m("painting", [0.85, 0.82, 0.76]);
  const [x0, z0] = b.W(0, v - w / 2), [x1, z1] = b.W(0, v + w / 2), ex = (x1 - x0) / w, ez = (z1 - z0) / w;
  b.uvf = (x, yy, z) => { const t = Math.min(1, Math.max(0, ((x - x0) * ex + (z - z0) * ez) / w)); return [((pick & 1) + 0.01 + 0.98 * (1 - t)) / 2, ((pick >> 1) + 0.01 + 0.98 * Math.min(1, Math.max(0, (yy - y) / h))) / 2]; };
  b.grid([0.012, y, v - w / 2], [0, 0, w], [0, h, 0], [1, 0, 0]); b.uvf = null;
}
export function plaque(b: Builder, y: number, v: number, num: number, u = 0) {
  if (b.dry) return;
  const s = String(num), dw = 0.045, w = s.length * dw + 0.03;
  b.m("flat", C.gilt); b.box(u, y - 0.045, v - w / 2, u + 0.012, y + 0.045, v + w / 2);
  const [x0, z0] = b.W(0, v), [x1, z1] = b.W(0, v - 1), tx = x1 - x0, tz = z1 - z0;
  for (let i = 0; i < s.length; i++) {
    const d = Number(s[i]), va = v + w / 2 - 0.015 - i * dw, vb = va - dw, ox = b.W(u, va);
    b.m("digits", [1, 1, 1]);
    b.uvf = (x, yy, z) => [(d + Math.min(1, Math.max(0, ((x - ox[0]) * tx + (z - ox[1]) * tz) / dw))) / 10, 0.75 + 0.25 * Math.min(1, Math.max(0, (yy - (y - 0.03)) / 0.06))];
    b.grid([u + 0.014, y - 0.03, vb], [0, 0, dw], [0, 0.06, 0], [1, 0, 0]);
  }
  b.uvf = null;
}
export function door(b: Builder, w: number, h: number, v: number, num: number, ajar = false, tint: V3 = [0.5, 0.33, 0.22]) {
  b.m("wood", C.cream); const c = 0.1, d = 0.07;
  b.box(0, 0, v - w / 2 - c, d, h + c, v - w / 2); b.box(0, 0, v + w / 2, d, h + c, v + w / 2 + c); b.box(0, h, v - w / 2 - c, d + 0.02, h + c, v + w / 2 + c);
  b.m("flat", [0.01, 0.008, 0.006]); b.grid([0.012, 0, v - w / 2], [0, 0, w], [0, h, 0], [1, 0, 0]);
  const leaf = () => {
    b.m("wood", tint); b.box(0.012, 0.0, v - w / 2, 0.055, h, v + w / 2);
    for (const [y0, y1] of [[0.18, 0.82], [0.98, h - 0.18]]) for (const s of [-1, 1]) {
      const c0 = v + s * w * 0.22 - w * 0.15, c1 = v + s * w * 0.22 + w * 0.15;
      b.m("wood", [tint[0] * 1.3, tint[1] * 1.3, tint[2] * 1.3]); b.soft(0.05, y0, c0, 0.075, y0 + 0.035, c1, 0.008); b.soft(0.05, y1 - 0.035, c0, 0.075, y1, c1, 0.008); b.soft(0.05, y0, c0, 0.075, y1, c0 + 0.035, 0.008); b.soft(0.05, y0, c1 - 0.035, 0.075, y1, c1, 0.008);
      b.m("wood", [tint[0] * 0.75, tint[1] * 0.75, tint[2] * 0.75]); b.soft(0.05, y0 + 0.07, c0 + 0.065, 0.068, y1 - 0.07, c1 - 0.065, 0.014);
    }
    b.m("flat", C.brass); b.soft(0.054, 0.86, v + w / 2 - 0.13, 0.064, 1.09, v + w / 2 - 0.07, 0.004);
    b.tube([0.06, 1.02, v + w / 2 - 0.1], [0.11, 1.02, v + w / 2 - 0.1], 0.011, 6); b.tube([0.11, 1.02, v + w / 2 - 0.1], [0.11, 1.02, v + w / 2 - 0.22], 0.012, 6, 0.008, true);
    b.m("flat", C.dark); b.box(0.064, 0.9, v + w / 2 - 0.108, 0.066, 0.94, v + w / 2 - 0.092);
    plaque(b, h * 0.78, v, num, 0.07);
  };
  if (ajar) { b.spin(-0.55, 0, v - w / 2); leaf(); b.unspin(); } else leaf();
}
export function column(b: Builder, u: number, v: number, h: number, wd = 0.7) {
  const w = wd / 2; b.solid(u - w - 0.12, v - w - 0.12, u + w + 0.12, v + w + 0.12);
  b.m("stone", [0.45, 0.36, 0.3]); b.box(u - w - 0.12, 0, v - w - 0.12, u + w + 0.12, 0.28, v + w + 0.12, 1.0);
  b.m("flat", C.gilt); b.box(u - w - 0.05, 0.28, v - w - 0.05, u + w + 0.05, 0.34, v + w + 0.05, 0);
  b.m("redmarble", [1.9, 1.7, 1.6]); b.soft(u - w, 0.34, v - w, u + w, h - 0.62, v + w, wd * 0.22);
  b.m("flat", C.gilt); for (const yy of [0.5, h - 0.8]) b.soft(u - w - 0.015, yy, v - w - 0.015, u + w + 0.015, yy + 0.05, v + w + 0.015, 0.02);
  b.m("flat", C.gilt); b.box(u - w - 0.03, h - 0.62, v - w - 0.03, u + w + 0.03, h - 0.56, v + w + 0.03);
  b.m("flat", [0.7, 0.5, 0.2]); b.box(u - w - 0.1, h - 0.56, v - w - 0.1, u + w + 0.1, h - 0.3, v + w + 0.1);
  b.m("flat", C.gilt); b.box(u - w - 0.17, h - 0.3, v - w - 0.17, u + w + 0.17, h - 0.0, v + w + 0.17);
}
export function pilaster(b: Builder, v: number, top: number, wd = 0.5, mat: "plaster" | "redmarble" = "plaster") {
  const w = wd / 2;
  b.m("flat", C.cream); b.box(0, 0.1, v - w - 0.03, 0.22, 0.22, v + w + 0.03, 0);
  b.m(mat, mat === "plaster" ? [0.95, 0.9, 0.82] : [0.9, 0.82, 0.78]); b.box(0, 0.22, v - w, 0.17, top - 0.55, v + w, 1.0);
  b.m("flat", C.gilt); b.box(0, top - 0.55, v - w - 0.02, 0.19, top - 0.5, v + w + 0.02);
  b.m("flat", [0.72, 0.52, 0.2]); b.box(0, top - 0.5, v - w - 0.05, 0.22, top - 0.28, v + w + 0.05);
  b.m("flat", C.gilt); b.box(0, top - 0.28, v - w - 0.1, 0.27, top, v + w + 0.1);
}
export function corbel(b: Builder, v: number, top: number, hgt = 0.6, wd = 0.3) {
  const w = wd / 2;
  b.m("flat", C.gilt); b.box(0, top - 0.14, v - w, 0.3, top, v + w);
  b.m("flat", [0.72, 0.52, 0.22]); b.box(0, top - 0.3, v - w + 0.03, 0.22, top - 0.14, v + w - 0.03);
  b.m("flat", C.gilt); b.box(0, top - hgt, v - w + 0.06, 0.14, top - 0.3, v + w - 0.06);
  b.lathe(0.12, v, [[0, top - hgt - 0.1], [0.045, top - hgt - 0.05], [0.06, top - hgt + 0.1], [0, top - hgt + 0.12]], 7);
}
export function gramophone(b: Builder, u: number, y: number, v: number) {
  b.m("wood", [0.55, 0.38, 0.26]); b.box(u - 0.19, y, v - 0.19, u + 0.19, y + 0.17, v + 0.19);
  b.m("flat", C.brass); b.lathe(u + 0.08, v, [[0.0, 0], [0.03, 0.0], [0.04, 0.08], [0.3, 0.3], [0.3, 0.31], [0.04, 0.12], [0.0, 0.1]], 12, y + 0.17);
  b.m("flat", C.dark); b.lathe(u - 0.03, v, [[0, 0], [0.16, 0], [0.16, 0.012], [0, 0.012]], 14, y + 0.17);
  b.emitter(u, y + 0.3, v, "gramophone");
}
export { R as r3 };
