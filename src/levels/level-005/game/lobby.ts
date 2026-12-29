// The spawn lobby: tight, warm and crowded, after the hotel-lobby reference photos (at night).
import type { Builder } from "./gfx";
import type { V3 } from "./core";
import type { HubSpec } from "./hubs";
import { C, armchair, chandelier, gramophone, painting, palm, sconce, table, vase } from "./props";
import { isWide, wallHoles, type PartFn } from "./hotel";

const WARM: V3 = [1, 0.86, 0.66];

const TAU = Math.PI * 2;
const GOLD: V3 = [1, 0.66, 0.34], CREAM: V3 = [0.9, 0.8, 0.56];

function frieze(b: Builder, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, len = 2.2) {
  b.m("lobbybeam", [1.1, 1.05, 0.95]); b.uvf = (x, y, z) => [(x + z) / len, (y - y0) / (y1 - y0 || 1)];
  b.box(x0, y0, z0, x1, y1, z1, 1.0); b.uvf = null;
}

function shell(b: Builder, s: HubSpec) {
  const A = s.hx, H = s.H;
  b.frame(s.ox, s.oz, 0);
  b.m("lobbyrug", [1.05, 1.02, 0.95]); b.grid([-A, 0, -A], [2 * A, 0, 0], [0, 0, 2 * A], [0, 1, 0], 0.5);
  b.m("lobbyborder", [1.05, 0.95, 0.9]);
  for (const e of [-6.6, 6.0]) { b.box(-6.6, 0, e, 6.6, 0.008, e + 0.6, 0.6); b.box(e, 0, -6.0, e + 0.6, 0.008, 6.0, 0.6); }
  b.m("lobbyceil", [1.0, 0.94, 0.75]); b.grid([-A, H, -A], [2 * A, 0, 0], [0, 0, 2 * A], [0, -1, 0], 0.75);
  b.m("timber", [0.8, 0.5, 0.34]); for (let x = -A + 0.8; x < A; x += 1.6) b.box(x - 0.08, H - 0.14, -A, x + 0.08, H, A, 1.0);
  for (const q of [-9, -4.4, 4.4, 9]) {
    frieze(b, -A, H - 0.68, q - 0.24, A, H - 0.15, q + 0.24);
    frieze(b, q - 0.22, H - 0.66, -A, q + 0.22, H - 0.17, A);
    b.m("flat", C.gilt);
    for (const o of [-0.25, 0.22]) { b.box(-A, H - 0.72, q + o, A, H - 0.66, q + o + 0.03); b.box(q + o, H - 0.7, -A, q + o + 0.03, H - 0.64, A); }
  }
}

function wall(b: Builder, s: HubSpec, d: number) {
  const A = s.hx, H = s.H, arm = s.arms[d], hw = !arm ? 0 : isWide(arm) ? 3 : 1.4, hh = isWide(arm) ? 4.5 : 3.0;
  b.frame(s.ox, s.oz, d); b.push(A, 0, 2);
  const holes = arm ? [{ v0: -hw, v1: hw, y0: 0, y1: hh }] : [];
  b.m("plaster", [1.1, 0.98, 0.76]); wallHoles(b, -A, A, 0, H, holes, 0.75);
  if (arm) { b.solid(-0.6, -A, 0, -hw); b.solid(-0.6, hw, 0, A); } else b.solid(-0.6, -A, 0, A);
  b.m("wood", [0.55, 0.36, 0.24]);
  for (const [p, q] of arm ? [[-A, -hw], [hw, A]] : [[-A, A]]) { b.box(0, 0, p, 0.07, 0.9, q, 0.8); b.m("flat", C.gilt); b.box(0, 0.9, p, 0.09, 0.95, q); b.m("wood", [0.55, 0.36, 0.24]); }
  b.m("plaster", [1.15, 1.02, 0.76]); b.box(0, 4.45, -A, 1.0, 4.95, A, 1.0);
  b.m("flat", GOLD); for (const y of [4.45, 4.9]) b.box(0.98, y, -A, 1.05, y + 0.06, A);
  for (let t = -A + 0.3; t < A; t += 0.3) b.box(1.0, 4.54, t, 1.03, 4.62, t + 0.14);
  b.tube([0.94, 5.5, -A], [0.94, 5.5, A], 0.05, 6);
  for (let t = -A + 0.2; t < A; t += 0.3) b.tube([0.94, 4.95, t], [0.94, 5.5, t], 0.018, 4);
  const top = H - 0.7;
  for (let t = -A + 1.5; t < A - 1; t += 3) {
    b.m("mural", [1.05, 1.0, 0.9]);
    const [x0, z0] = b.W(0, t - 1.05), [x1, z1] = b.W(0, t + 1.05);
    b.uvf = (x, y, z) => [((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / 4.41, (y - 5.1) / (top - 5.25)];
    b.grid([0.02, 5.1, t - 1.05], [0, 0, 2.1], [0, top - 5.25, 0], [1, 0, 0], 0.5); b.uvf = null;
    b.m("flat", GOLD);
    for (const q of [1.3, 1.7]) {
      b.lathe(0.22, t + q, [[0, 0], [0.11, 0], [0.11, 0.08], [0.065, 0.14], [0.055, top - 5.2], [0.11, top - 5.08], [0.11, top - 4.95], [0, top - 4.95]], 10, 4.95);
    }
    b.box(0, top, t - 1.5, 0.3, H - 0.4, t + 1.5);
  }
  for (const t of [-10.3, -6.2, 6.2, 10.3]) {
    if (d === 1 && t === 6.2) continue;
    painting(b, 0.95, 1.2, 1.55, t);
  }
  for (const t of [-8.2, -4, 4, 8.2]) { if (d === 1 && t > 3) continue; b.push(0, t, 0); sconce(b, 2.3, 1 + ((t + 9) & 3), true, false); b.pop(); }
  if (d === 1) {
    b.m("wood", [0.3, 0.17, 0.11]); b.box(0, 0, 4.6, 0.08, 2.9, 7.8, 0.8);
    const arch: [number, number, number][] = [[1.5, 2.9, 3.25], [1.2, 3.25, 3.55], [0.75, 3.55, 3.75]];
    for (const [w, y0, y1] of arch) b.box(0, y0, 6.2 - w, 0.08, y1, 6.2 + w, 0.8);
    b.m("flat", [0.05, 0.08, 0.16]);
    for (const [w, y0, y1] of arch) b.box(0.08, y0, 6.2 - w + 0.15, 0.1, y1 - 0.08, 6.2 + w - 0.15);
    for (const t0 of [4.85, 6.3]) for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) b.box(0.08, 0.35 + j * 0.62, t0 + i * 0.66, 0.1, 0.9 + j * 0.62, t0 + i * 0.66 + 0.56);
    b.m("flat", C.gilt); for (const t of [6.08, 6.32]) b.tube([0.14, 1.0, t], [0.14, 1.45, t], 0.025, 6);
  }
  b.pop();
}

function column(b: Builder, x: number, z: number, H: number) {
  b.solid(x - 0.45, z - 0.45, x + 0.45, z + 0.45);
  b.m("stone", [0.85, 0.72, 0.52]); b.box(x - 0.46, 0, z - 0.46, x + 0.46, 0.34, z + 0.46, 1.0);
  b.m("rosso", [1.25, 1.05, 1.0]); b.box(x - 0.36, 0.34, z - 0.36, x + 0.36, H - 0.95, z + 0.36, 0.6);
  b.m("flat", GOLD);
  for (const sx of [-0.365, 0.365]) for (const sz of [-0.365, 0.365]) b.tube([x + sx, 0.34, z + sz], [x + sx, H - 0.95, z + sz], 0.022, 5);
  for (const [y, w, h] of [[0.34, 0.41, 0.07], [H - 0.95, 0.4, 0.08], [H - 0.87, 0.37, 0.12], [H - 0.75, 0.46, 0.07]]) b.box(x - w, y, z - w, x + w, y + h, z + w);
  frieze(b, x - 0.42, H - 0.68, z - 0.42, x + 0.42, H - 0.2, z + 0.42, 0.84);
  const d = -Math.sign(x), lx = x + d * 0.62;
  b.m("flat", C.iron); b.tube([x + d * 0.36, 3.55, z], [lx, 3.55, z], 0.022, 5); b.tube([lx, 3.55, z], [lx, 3.3, z], 0.01, 4);
  b.m("flat", [1, 0.74, 0.38], 1.2); b.lathe(lx, z, [[0.001, 2.72], [0.1, 2.78], [0.15, 3.18], [0.001, 3.2]], 6);
  b.m("flat", C.iron); b.lathe(lx, z, [[0.17, 3.17], [0.05, 3.32], [0.001, 3.34]], 6); b.lathe(lx, z, [[0.001, 2.6], [0.11, 2.73], [0.11, 2.77]], 6);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; b.tube([lx + Math.cos(a) * 0.1, 2.77, z + Math.sin(a) * 0.1], [lx + Math.cos(a) * 0.155, 3.18, z + Math.sin(a) * 0.155], 0.008, 3); }
  b.light(lx + d * 0.2, 2.9, z, 6, 1.5, WARM, 6);
}

function furnish(b: Builder, s: HubSpec) {
  b.frame(s.ox, s.oz, 0);
  const H = s.H;
  for (const x of [-4.4, 4.4]) for (const z of [-9, -4.4, 4.4, 9]) column(b, x, z, H);
  for (const x of [-9, 9]) for (const z of [-4.4, 4.4]) column(b, x, z, H);
  chandelier(b, 0, 4.7, 0, H, 18, 1.15, 1, 17, 15);
  for (const x of [-7, 7]) for (const z of [-7, 7]) b.light(x, 3.8, z, 9, 2.2, WARM, 6);
  b.solid(-0.8, -0.8, 0.8, 0.8, true);
  b.m("flat", [0.05, 0.05, 0.07]); b.lathe(0, 0, [[0.82, 0], [0.72, 0.78], [0, 0.8]], 16);
  b.m("flat", C.gilt); for (const a of [1.2, 1.9]) b.tube([Math.cos(a) * 0.84, 0.02, Math.sin(a) * 0.84], [Math.cos(a) * 0.73, 0.79, Math.sin(a) * 0.73], 0.02, 4);
  vase(b, 0, 0.8, 0, true, 7);
  b.m("flat", [0.9, 0.74, 0.46]);
  for (let k = 0; k < 16; k++) {
    const a = k * 2.4, r = 0.25 + (k % 5) * 0.13, y = 2.1 + (k % 4) * 0.28;
    b.tube([0, 1.1, 0], [Math.cos(a) * r * 0.6, y - 0.4, Math.sin(a) * r * 0.6], 0.028, 4);
    b.tube([Math.cos(a) * r * 0.6, y - 0.4, Math.sin(a) * r * 0.6], [Math.cos(a) * r * 1.4, y, Math.sin(a) * r * 1.4], 0.016, 4);
  }
  let k = 0;
  for (const [x, z, sc] of [[-4, -2.9, 1.9], [4, -2.9, 1.9], [-4, 2.9, 1.7], [4, 2.9, 1.7], [-4, -6.3, 1.5], [4, -6.3, 1.5], [-4, 6.3, 1.5], [4, 6.3, 1.5], [-10.8, -10.8, 1.8], [10.8, 10.8, 1.8], [-10.8, 10.8, 1.6]]) palm(b, x, z, sc, 11 + k++);
  for (const x of [-5.6, 5.6]) {
    for (const z of [-2.3, 2.3]) armchair(b, x, z, x < 0 ? 0 : Math.PI, z * x > 0 ? [1.0, 0.68, 0.32] : [0.95, 0.34, 0.22]);
    table(b, x, 0, 0.36, 0.64);
  }
  b.solid(-9.6, 6.2, -5.8, 7.4, true);
  b.m("wood", [0.8, 0.6, 0.4]); b.box(-9.5, 0, 6.3, -5.9, 1.08, 7.3, 0.8);
  b.m("redmarble", [1.3, 0.9, 0.85]); for (let x = -9.3; x < -6.4; x += 1.15) b.box(x, 0.18, 6.27, x + 0.95, 0.9, 6.3, 1.0);
  b.m("wood", [0.35, 0.2, 0.12]); b.box(-9.6, 1.08, 6.2, -5.8, 1.18, 7.4, 0.8);
  for (const x of [-9, -6.4]) { b.m("flat", C.gilt); b.tube([x, 1.18, 6.8], [x, 1.6, 6.8], 0.025, 6); b.m("flat", [1, 0.66, 0.32], 0.9); b.lathe(x, 6.8, [[0.22, 1.55], [0.13, 1.85]], 12); b.light(x, 1.75, 6.8, 4, 0.9, WARM, 6); }
  b.solid(7.2, -12, 10.4, -11.35, true);
  b.m("wood", [0.4, 0.24, 0.15]); b.box(7.4, 0, -12, 10.2, 1.7, -11.6, 0.8);
  b.m("brick", [0.4, 0.24, 0.18]); b.box(8, 0.05, -11.6, 9.6, 1.25, -11.58, 1.0);
  b.m("flat", [1, 0.45, 0.1], 1.3); for (let i = 0; i < 6; i++) b.lathe(8.3 + i * 0.2, -11.54, [[0.07, 0.1], [0.001, 0.35 + (i % 3) * 0.12]], 5);
  b.m("stone", [1, 0.92, 0.76]); b.box(7.2, 1.7, -12, 10.4, 1.88, -11.35, 1.0);
  b.light(8.8, 0.6, -11, 5, 1.8, [1, 0.48, 0.16], 2);
  b.solid(10.3, -10.5, 11.4, -7.5, true);
  b.m("damaskN", CREAM); b.soft(10.35, 0.16, -10.4, 11.4, 0.42, -7.6, 0.08); b.soft(11.05, 0.4, -10.4, 11.42, 1.05, -7.6, 0.15);
  for (const z of [-10.32, -9.0]) b.soft(10.32, 0.4, z, 11.08, 0.56, z + 1.26, 0.07);
  for (const z of [-10.42, -7.58]) b.tube([10.45, 0.62, z], [11.3, 0.62, z], 0.13, 10, 0.13, true);
  b.m("damaskN", [0.9, 0.25, 0.2]); for (const z of [-10.1, -8.4]) b.soft(10.85, 0.55, z, 11.08, 0.98, z + 0.5, 0.1);
  b.m("wood", [0.36, 0.22, 0.13]); for (const x of [10.45, 11.3]) for (const z of [-10.3, -7.7]) b.lathe(x, z, [[0, 0], [0.035, 0], [0.06, 0.16], [0, 0.16]], 8);
  for (const z of [-9.85, -8.15]) armchair(b, 6.65, z, 0, [1.0, 0.68, 0.32]);
  b.solid(8.1, -9.8, 9.2, -8.3, true); b.m("wood", [0.4, 0.22, 0.14]); b.box(8.1, 0.34, -9.8, 9.2, 0.46, -8.3, 0.8);
  for (const x of [8.15, 9.09]) for (const z of [-9.75, -8.41]) b.box(x, 0, z, x + 0.06, 0.34, z + 0.06, 0.8);
  table(b, 11, -11, 0.45, 0.72); gramophone(b, 11, 0.72, -11);
}

export function lobbyParts(s: HubSpec): PartFn[] {
  return [(b) => shell(b, s), ...[0, 1, 2, 3].map((d) => (b: Builder) => wall(b, s, d)), (b) => furnish(b, s)];
}
