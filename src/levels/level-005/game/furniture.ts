// Larger furniture for bedrooms, halls and the great lobbies. Wall pieces: back at local u=0, facing +u (use b.push first).
import type { Builder } from "./gfx";
import type { V3 } from "./core";
import { C, candle, chair, turned, vary } from "./props";

const LINEN: V3 = [0.86, 0.82, 0.72];
export function at(b: Builder, u: number, v: number, k: number, f: () => void) { b.push(u, v, k); f(); b.pop(); }

export function bed(b: Builder, w: number, cover: V3, made = true) {
  b.solid(0, -w / 2, 2.15, w / 2, true);
  const wd: V3 = [0.42, 0.28, 0.18];
  b.m("wood", wd);
  for (const s of [-1, 1]) { for (const [u, h] of [[0.06, 1.3], [2.14, 0.72]]) { turned(b, u, s * (w / 2 + 0.02), h, 0.055); b.lathe(u, s * (w / 2 + 0.02), [[0, h], [0.045, h + 0.035], [0.03, h + 0.075], [0, h + 0.09]], 9); } b.soft(0.08, 0.2, s * (w / 2) - 0.03, 2.12, 0.4, s * (w / 2) + 0.03, 0.012); }
  b.soft(0.02, 0.3, -w / 2, 0.09, 0.98, w / 2, 0.02); b.soft(2.12, 0.2, -w / 2, 2.17, 0.56, w / 2, 0.02);
  for (let k = 0; k < 7; k++) { const t = (k + 0.5) / 7, z = -w / 2 + w * t; b.soft(0.025, 0.96, z - w / 14 - 0.004, 0.085, 0.98 + 0.24 * Math.sin(Math.PI * t), z + w / 14 + 0.004, 0.015); }
  b.m("flat", LINEN); b.soft(0.1, 0.34, -w / 2 + 0.03, 2.12, 0.56, w / 2 - 0.03, 0.07);
  const u0 = made ? 0.78 : 1.3;
  b.m("damaskN", cover); b.soft(u0, 0.5, -w / 2 - 0.01, 2.11, 0.6, w / 2 + 0.01, 0.045);
  for (const s of [-1, 1]) for (let k = 0; k < 9; k++) { const a = u0 + ((2.1 - u0) * k) / 9, o = (k % 2) * 0.014, drop = 0.27 + 0.05 * vary(b, a, s, 5); b.soft(a, drop, s * (w / 2 + 0.012 + o) - 0.012, a + (2.1 - u0) / 9 + 0.01, 0.56, s * (w / 2 + 0.012 + o) + 0.012, 0.011); }
  b.m("flat", [0.93, 0.9, 0.82]); b.soft(u0 - 0.13, 0.54, -w / 2 - 0.015, u0 + 0.05, 0.615, w / 2 + 0.015, 0.025);
  if (!made) { b.m("damaskN", cover); for (let k = 0; k < 5; k++) { b.spin(vary(b, k, 1, 2) * 1.6 - 0.8, 1.05, -0.2 + k * 0.1); b.soft(0.85, 0.54 + k * 0.012, -0.3 + k * 0.1, 1.3, 0.63 + k * 0.012, -0.1 + k * 0.1, 0.045); b.unspin(); } }
  b.m("flat", [0.94, 0.92, 0.86]);
  for (const s of w > 1.2 ? [-1, 1] : [0]) { const c = s * w * 0.24; b.spin((vary(b, s, 3) - 0.5) * 0.25, 0.4, c); b.soft(0.17, 0.54, c - 0.29, 0.6, 0.68, c + 0.29, 0.065); b.unspin(); }
}
export function nightstand(b: Builder, g: number, lit = true) {
  b.solid(0, -0.27, 0.5, 0.27, true);
  b.m("wood", [0.45, 0.31, 0.21]); for (const u of [0.07, 0.43]) for (const s of [-1, 1]) turned(b, u, s * 0.2, 0.2, 0.028);
  b.soft(0.03, 0.2, -0.25, 0.47, 0.6, 0.25, 0.015); b.soft(0, 0.59, -0.28, 0.51, 0.64, 0.28, 0.012); b.soft(0.46, 0.38, -0.2, 0.485, 0.55, 0.2, 0.008);
  b.m("flat", C.brass); b.lathe(0.5, 0, [[0, 0], [0.022, 0.012], [0, 0.03]], 7, 0.455);
  b.lathe(0.25, 0, [[0, 0], [0.09, 0], [0.03, 0.05], [0.02, 0.24], [0, 0.24]], 8, 0.62);
  b.m("flat", [1, 0.7, 0.38], lit ? 1.1 : 0.15); b.lathe(0.25, 0, [[0.17, 0], [0.1, 0.2], [0, 0.2]], 12, 0.82);
  if (lit) b.light(0.45, 1.05, 0, 6.5, 2.2, C.bulbCol, g);
}
export function wardrobe(b: Builder, open = false) {
  b.solid(0, -0.7, 0.65, 0.7);
  b.m("wood", [0.38, 0.26, 0.17]); for (const u of [0.08, 0.52]) for (const s of [-1, 1]) turned(b, u, s * 0.62, 0.14, 0.05);
  b.soft(0, 0.14, -0.7, 0.6, 2.2, 0.7, 0.02); b.m("wood", [0.5, 0.35, 0.23]); b.soft(0, 2.2, -0.73, 0.64, 2.26, 0.73, 0.015); b.soft(0, 2.26, -0.77, 0.68, 2.34, 0.77, 0.03); b.soft(0, 0.14, -0.73, 0.63, 0.22, 0.73, 0.02);
  for (const s of [-1, 1]) { b.m("wood", [0.46, 0.31, 0.2]); if (open && s === 1) { b.m("flat", [0.01, 0.008, 0.006]); b.box(0.6, 0.12, 0.03, 0.61, 2.1, 0.65); b.m("wood", [0.46, 0.31, 0.2]); b.box(0.6, 0.12, 0.66, 1.0, 2.1, 0.7); } else { b.soft(0.59, 0.24, s * 0.34 - 0.31, 0.63, 2.14, s * 0.34 + 0.31, 0.012); b.m("wood", [0.54, 0.37, 0.24]); for (const [a, z] of [[0.38, 1.05], [1.25, 2.0]]) b.soft(0.625, a, s * 0.34 - 0.22, 0.65, z, s * 0.34 + 0.22, 0.02); } b.m("flat", C.brass); b.box(0.64, 1.05, s * 0.07 - 0.015, 0.67, 1.2, s * 0.07 + 0.015); }
}
export function bookcase(b: Builder, w: number, h: number, seed: number) {
  b.solid(0, -w / 2, 0.42, w / 2);
  b.m("wood", [0.36, 0.24, 0.15]); b.box(0, 0, -w / 2, 0.05, h, w / 2); b.box(0, 0, -w / 2, 0.4, h, -w / 2 + 0.06); b.box(0, 0, w / 2 - 0.06, 0.4, h, w / 2); b.box(0, h - 0.08, -w / 2, 0.44, h, w / 2); b.box(0, 0, -w / 2, 0.4, 0.14, w / 2);
  let r = (seed * 2654435761) >>> 0; const rnd = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; };
  const cols: V3[] = [[0.45, 0.08, 0.07], [0.1, 0.24, 0.16], [0.1, 0.14, 0.3], [0.5, 0.34, 0.14], [0.6, 0.52, 0.36], [0.22, 0.1, 0.06]];
  for (let y = 0.14; y < h - 0.4; y += 0.46) {
    b.m("wood", [0.36, 0.24, 0.15]); b.box(0.04, y + 0.38, -w / 2 + 0.05, 0.4, y + 0.42, w / 2 - 0.05);
    for (let v = -w / 2 + 0.08; v < w / 2 - 0.14; ) { const t = 0.07 + rnd() * 0.12; if (rnd() < 0.88) { const col = cols[(rnd() * cols.length) | 0], bh = 0.24 + rnd() * 0.12, v1 = Math.min(v + t * 0.6, w / 2 - 0.08), front = 0.28 + rnd() * 0.07; b.m("flat", col); b.soft(0.06, y, v, front, y + bh, v1, 0.008); b.m("flat", C.gilt); for (const q of [0.18, 0.78]) b.box(front, y + bh * q, v + 0.006, front + 0.002, y + bh * q + 0.012, v1 - 0.006, 0, "-u"); } v += t * 0.6 + 0.004; }
  }
}
export function desk(b: Builder, g: number) {
  b.solid(0, -0.75, 0.75, 0.75, true);
  b.m("wood", [0.45, 0.3, 0.2]); b.soft(0.02, 0.73, -0.75, 0.77, 0.78, 0.75, 0.015); b.soft(0.06, 0.6, -0.7, 0.7, 0.73, 0.7, 0.01); for (const u of [0.12, 0.66]) for (const s of [-1, 1]) turned(b, u, s * 0.64, 0.61, 0.045);
  b.m("flat", C.brass); for (const s of [-1, 1]) b.lathe(0.715, s * 0.35, [[0, 0], [0.018, 0.012], [0, 0.026]], 7, 0.65);
  b.m("flat", [0.06, 0.04, 0.03]); b.lathe(0.45, -0.38, [[0, 0], [0.035, 0], [0.028, 0.05], [0, 0.055]], 8, 0.782);
  b.m("flat", [0.88, 0.84, 0.72]); b.box(0.3, 0.781, -0.2, 0.55, 0.785, 0.15);
  b.m("flat", C.brass); b.lathe(0.18, 0.45, [[0, 0], [0.09, 0], [0.02, 0.04], [0.012, 0.3], [0, 0.3]], 8, 0.78);
  b.m("flat", [0.15, 0.6, 0.3], 0.7); b.box(0.1, 1.06, 0.3, 0.3, 1.14, 0.6); b.light(0.4, 1.0, 0.4, 5.5, 1.5, [0.9, 0.85, 0.55], g);
  chair(b, 1.1, 0, 0, false, [0.18, 0.3, 0.22]);
}
export function bathtub(b: Builder) {
  b.solid(0, -0.95, 0.9, 0.95, true);
  b.m("flat", [0.84, 0.82, 0.76]); b.box(0.05, 0.12, -0.95, 0.15, 0.68, 0.95); b.box(0.75, 0.12, -0.95, 0.85, 0.68, 0.95); b.box(0.15, 0.12, -0.95, 0.75, 0.68, -0.83); b.box(0.15, 0.12, 0.83, 0.75, 0.68, 0.95); b.box(0.15, 0.12, -0.83, 0.75, 0.2, 0.83);
  b.m("flat", [0.16, 0.2, 0.18], 0.18); b.grid([0.15, 0.48, -0.83], [0.6, 0, 0], [0, 0, 1.66], [0, 1, 0]);
  b.m("flat", C.brass); for (const s of [-1, 1]) for (const u of [0.12, 0.78]) b.lathe(u, s * 0.85, [[0, 0], [0.04, 0], [0.07, 0.12], [0, 0.12]], 7);
  b.tube([0.02, 0.9, -0.6], [0.25, 0.86, -0.6], 0.018, 6);
}
export function washstand(b: Builder) {
  b.solid(0, -0.45, 0.55, 0.45, true);
  b.m("stone", [1.1, 1.05, 1]); b.box(0, 0.78, -0.45, 0.55, 0.86, 0.45); b.m("wood", [0.4, 0.28, 0.18]); b.box(0.04, 0, -0.4, 0.5, 0.78, 0.4);
  b.m("flat", [0.86, 0.84, 0.8]); b.lathe(0.3, 0, [[0, 0.02], [0.14, 0.02], [0.2, 0.12], [0.18, 0.12], [0, 0.05]], 12, 0.86);
  b.m("blackglass", [1, 1, 1], 1); b.grid([0.015, 1.15, -0.35], [0, 0, 0.7], [0, 0.9, 0], [1, 0, 0]);
  b.m("flat", C.gilt); b.box(0, 1.12, -0.39, 0.03, 1.15, 0.39); b.box(0, 2.05, -0.39, 0.03, 2.08, 0.39); for (const s of [-1, 1]) b.box(0, 1.15, s * 0.37 - 0.02, 0.03, 2.05, s * 0.37 + 0.02);
}
export function darkWindow(b: Builder, w: number, curtain: V3, film = true, y0 = 0.85, y1 = 2.55) {
  b.m("blackglass", [1, 1, 1], film ? 1 : 0); b.grid([0.02, y0, -w / 2], [0, 0, w], [0, y1 - y0, 0], [1, 0, 0]);
  b.m("flat", [0.62, 0.62, 0.6]); b.box(0, y0 - 0.05, -w / 2 - 0.05, 0.06, y0, w / 2 + 0.05); b.box(0, y1, -w / 2 - 0.05, 0.06, y1 + 0.05, w / 2 + 0.05);
  for (const v of [-w / 2 - 0.025, 0, w / 2 + 0.025]) b.box(0, y0, v - 0.025, 0.055, y1, v + 0.025);
  for (const s of [-1, 1]) { b.m("damaskN", curtain); for (let k = 0; k < 3; k++) { const v = s * (w / 2 + 0.08 + k * 0.1); b.box(0.05 + (k % 2) * 0.04, 0.05, v - 0.06, 0.1 + (k % 2) * 0.04, y1 + 0.2, v + 0.06); } }
  b.m("flat", C.brass); b.tube([0.12, y1 + 0.22, -w / 2 - 0.4], [0.12, y1 + 0.22, w / 2 + 0.4], 0.018, 6);
}
export function suitcases(b: Builder, u: number, v: number, n: number, seed: number) {
  b.solid(u - 0.36, v - 0.26, u + 0.36, v + 0.26, true);
  const cols: V3[] = [[0.4, 0.22, 0.12], [0.5, 0.1, 0.08], [0.16, 0.22, 0.2], [0.55, 0.42, 0.24]];
  let y = 0;
  for (let k = 0; k < n; k++) { const h = 0.18 + ((seed + k) % 3) * 0.03, sw = 0.34 - k * 0.04, o = (((seed * (k + 3)) % 5) - 2) * 0.015; b.m("concrete", [cols[(((seed + k) % 4) + 4) % 4][0] * 1.2, cols[(((seed + k) % 4) + 4) % 4][1] * 1.2, cols[(((seed + k) % 4) + 4) % 4][2] * 1.2]); b.soft(u - sw + o, y, v - 0.23, u + sw + o, y + h, v + 0.23, 0.035); b.m("wood", [0.3, 0.17, 0.09]); for (const s of [-1, 1]) b.soft(u + s * sw * 0.55 - 0.025 + o, y - 0.003, v - 0.234, u + s * sw * 0.55 + 0.025 + o, y + h + 0.003, v + 0.234, 0.008); b.tube([u - 0.06 + o, y + h * 0.5, v + 0.26], [u + 0.06 + o, y + h * 0.5, v + 0.26], 0.012, 5, 0.012, true); b.m("flat", C.brass); b.box(u - 0.08 + o, y + h * 0.4, v + 0.23, u + 0.08 + o, y + h * 0.55, v + 0.245); y += h + 0.005; }
}
export function trolley(b: Builder, u: number, v: number) {
  b.solid(u - 0.45, v - 0.28, u + 0.45, v + 0.28, true);
  b.m("flat", C.brass); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.tube([u + sx * 0.4, 0.06, v + sz * 0.23], [u + sx * 0.4, 0.95, v + sz * 0.23], 0.014, 5);
  for (const y of [0.3, 0.82]) { b.m("flat", [0.8, 0.76, 0.66]); b.box(u - 0.43, y, v - 0.26, u + 0.43, y + 0.03, v + 0.26); }
  b.m("flat", [0.6, 0.62, 0.64]); b.lathe(u - 0.15, v, [[0.15, 0], [0.13, 0.08], [0.02, 0.13], [0, 0.14]], 12, 0.85);
  b.m("flat", [0.9, 0.88, 0.8]); b.lathe(u + 0.22, v + 0.05, [[0, 0], [0.09, 0], [0.11, 0.02], [0, 0.02]], 12, 0.85);
}
export function clock(b: Builder) {
  b.solid(0, -0.26, 0.34, 0.26, true);
  b.m("wood", [0.34, 0.2, 0.12]); b.box(0, 0, -0.26, 0.32, 0.45, 0.26); b.box(0.02, 0.45, -0.17, 0.26, 1.6, 0.17); b.box(0, 1.6, -0.26, 0.32, 2.15, 0.26);
  b.m("flat", [0.9, 0.85, 0.66], 0.25); b.box(0.32, 1.72, -0.15, 0.33, 2.02, 0.15);
  b.m("flat", C.dark); b.box(0.335, 1.86, -0.008, 0.34, 1.99, 0.008); b.box(0.335, 1.862, -0.09, 0.34, 1.878, 0);
  b.m("flat", C.brass); b.tube([0.28, 1.5, 0], [0.28, 0.75, 0.05], 0.008, 5); b.lathe(0.28, 0.05, [[0, 0.62], [0.07, 0.7], [0, 0.78]], 10);
}
export function bench(b: Builder, len: number, fabric: V3) {
  b.solid(0, -len / 2, 0.55, len / 2, true);
  b.m("wood", C.gilt); for (const u of [0.08, 0.47]) for (const s of [-1, 1]) turned(b, u, s * (len / 2 - 0.08), 0.38, 0.032);
  b.soft(0.03, 0.34, -len / 2, 0.53, 0.42, len / 2, 0.012);
  b.m("damaskN", [fabric[0] * 1.3, fabric[1] * 1.3, fabric[2] * 1.3]); b.soft(0.05, 0.42, -len / 2 + 0.02, 0.52, 0.55, len / 2 - 0.02, 0.055); b.soft(0.04, 0.55, -len / 2 + 0.02, 0.16, 0.95, len / 2 - 0.02, 0.055);
}
export function clothTable(b: Builder, u: number, v: number, n: number, seed: number, lit = false) {
  b.solid(u - 0.75, v - 0.75, u + 0.75, v + 0.75, true);
  b.m("flat", [0.9, 0.86, 0.76]); b.lathe(u, v, [[0.68, 0.22], [0.62, 0.72], [0.6, 0.76], [0, 0.76]], 16);
  for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832 + (seed % 7) * 0.4; chair(b, u + Math.cos(a) * 1.0, v + Math.sin(a) * 1.0, a + Math.PI + ((seed + k) % 9 === 0 ? 0.7 : 0)); b.m("flat", [0.8, 0.78, 0.74]); b.lathe(u + Math.cos(a) * 0.4, v + Math.sin(a) * 0.4, [[0, 0], [0.11, 0], [0.12, 0.012], [0, 0.012]], 9, 0.76); }
  b.m("flat", C.brass); b.lathe(u, v, [[0, 0], [0.07, 0], [0.02, 0.05], [0.015, 0.2], [0, 0.2]], 8, 0.76); candle(b, u, 0.96, v, 0.14, 1 + (seed % 4));
  if (lit) b.light(u, 1.5, v, 6, 1.4, C.candleCol, 1 + (seed % 4));
}
export function piano(b: Builder, u: number, v: number) {
  b.solid(u - 0.85, v - 1.0, u + 0.85, v + 0.9, true);
  b.m("flat", [0.05, 0.045, 0.045]); b.box(u - 0.75, 0.72, v - 0.2, u + 0.75, 1.0, v + 0.55); b.box(u - 0.75, 0.72, v - 0.95, u + 0.2, 1.0, v - 0.2);
  b.tube([u - 0.6, 0, v - 0.75], [u - 0.6, 0.72, v - 0.75], 0.05, 8); for (const s of [-1, 1]) b.tube([u + s * 0.65, 0, v + 0.45], [u + s * 0.65, 0.72, v + 0.45], 0.05, 8);
  b.m("flat", [0.9, 0.88, 0.8]); b.box(u - 0.65, 0.82, v + 0.55, u + 0.65, 0.85, v + 0.74);
  b.m("flat", [0.03, 0.03, 0.03]); for (let k = 0; k < 16; k++) b.box(u - 0.6 + k * 0.078, 0.85, v + 0.55, u - 0.56 + k * 0.078, 0.87, v + 0.66);
  b.quad([u - 0.75, 1.01, v - 0.95], [u - 0.75, 1.01, v + 0.3], [u + 0.45, 1.62, v + 0.3], [u + 0.2, 1.5, v - 0.95], [-0.45, 0.9, 0]);
  bench(b, 0.01, [0.3, 0.05, 0.05]);
  b.m("flat", [0.3, 0.05, 0.06]); b.box(u - 0.4, 0.4, v + 0.9, u + 0.4, 0.5, v + 1.2);
  b.emitter(u, 1.0, v, "gramophone");
}
export function fountain(b: Builder, u: number, v: number, r: number) {
  b.solid(u - r, v - r, u + r, v + r, true);
  b.m("stone", [1.0, 0.95, 0.9]); b.lathe(u, v, [[r - 0.05, 0], [r, 0.5], [r + 0.08, 0.58], [r - 0.2, 0.58], [r - 0.22, 0.3]], 28);
  b.m("flat", [0.1, 0.22, 0.2], 0.35); b.lathe(u, v, [[r - 0.2, 0.44], [0, 0.45]], 28);
  b.m("stone", [1.0, 0.95, 0.9]); b.lathe(u, v, [[0.35, 0.3], [0.18, 0.8], [0.22, 1.3], [r * 0.5, 1.55], [r * 0.52, 1.65], [0.14, 1.6], [0.1, 2.3], [r * 0.25, 2.45], [r * 0.26, 2.52], [0.05, 2.5], [0, 3.0]], 20);
  b.emitter(u, 1.0, v, "drip"); b.emitter(u, r, v, "fountain");
}
export function lampPost(b: Builder, u: number, v: number, g: number, h = 2.6) {
  b.solid(u - 0.2, v - 0.2, u + 0.2, v + 0.2, true);
  b.m("flat", C.brass); b.lathe(u, v, [[0, 0], [0.18, 0], [0.04, 0.12], [0.028, h], [0, h]], 10);
  b.m("flat", [1, 0.72, 0.4], 1.3); b.lathe(u, v, [[0, h], [0.14, h + 0.08], [0.16, h + 0.22], [0.1, h + 0.34], [0, h + 0.36]], 12);
  b.light(u, h + 0.2, v, 9, 3.0, C.bulbCol, g);
}
