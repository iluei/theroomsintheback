// Exit models. Local frame: u is out from the wall, v runs along it.
import type { Builder } from "./gfx";
import type { V3 } from "./core";
const DARK: V3 = [0.03, 0.03, 0.035];
const W = 0.92, H = 2.1;
type Style = 9 | 98 | 171 | 0;
export function exitDoor(b: Builder, t: number, n: Style) {
  const box = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number) => b.box(u0, y0, t + v0, u1, y1, t + v1, 0.5);
  const rod = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, r: number) => b.tube([u0, y0, t + v0], [u1, y1, t + v1], r, 10, r, true);
  const trim = () => (n === 9 ? b.m("wood", [0.3, 0.2, 0.15]) : b.m("bpaint", n === 98 ? [0.34, 0.36, 0.38] : n === 171 ? [0.5, 0.52, 0.55] : [0.25, 0.22, 0.2]));
  const h = W / 2;
  trim();
  for (const s of [-1, 1]) { box(0, 0, s > 0 ? h : -h - 0.06, 0.085, H + 0.06, s > 0 ? h + 0.06 : -h); box(0, 0, s > 0 ? h + 0.06 : -h - 0.11, 0.05, H + 0.11, s > 0 ? h + 0.11 : -h - 0.06); }
  box(0, H, -h, 0.084, H + 0.059, h); box(0, H + 0.06, -h - 0.06, 0.049, H + 0.109, h + 0.06);
  const col = n === 9 ? 0 : n === 98 ? 1 : n === 171 ? 2 : 3, [cx, cz] = b.W(0, t), [ax, az] = b.W(0, t + 1);
  b.m("doors");
  b.uvf = (x, y, z) => { const v = (x - cx) * (ax - cx) + (z - cz) * (az - cz); return [(col + 0.5 - v / W) / 4, y / H]; };
  b.grid([0.035, 0.008, t - h], [0, 0, W], [0, H - 0.008, 0], [1, 0, 0], 0.3);
  b.m("flat", [0.3, 0.3, 0.32]); for (const y of [0.25, 1.05, 1.82]) rod(0.05, y, -h + 0.012, 0.05, y + 0.11, -h + 0.012, 0.012);
  b.m("flat", n === 9 ? [0.8, 0.6, 0.22] : [0.72, 0.74, 0.76]);
  box(0.036, 0.9, h - 0.13, 0.046, 1.14, h - 0.07); rod(0.046, 1.04, h - 0.1, 0.1, 1.04, h - 0.1, 0.014); rod(0.095, 1.04, h - 0.09, 0.095, 1.04, h - 0.22, 0.013);
  if (n === 171 || n === 98) { b.m("flat", [0.12, 0.12, 0.13]); box(0.035, 1.97, -0.2, 0.095, 2.04, 0.08); rod(0.07, 2.05, -0.06, 0.1, 2.085, 0.25, 0.008); }
  if (n === 171) { b.m("flat", [0.1, 0.1, 0.12]); box(0, 1.05, h + 0.15, 0.05, 1.33, h + 0.29); b.m("flat", [0.25, 1, 0.4], 2); box(0.05, 1.26, h + 0.2, 0.058, 1.29, h + 0.24); }
  b.m("flat", [0.55, 0.42, 0.18]); rod(0, 2.34, 0, 0.14, 2.34, 0, 0.012); rod(0.14, 2.34, -0.17, 0.14, 2.34, 0.17, 0.028);
  b.m("flat", [1, 0.82, 0.5], 2.2); box(0.12, 2.3, -0.15, 0.16, 2.315, 0.15);
  b.light(0.4, 2.15, t, 2.6, 2.2, [1, 0.8, 0.55], 6);
}
export function exitHatch(b: Builder) {
  b.solid(-0.85, -0.85, 0.85, 0.85);
  b.m("bpaint", [0.34, 0.36, 0.38]); b.lathe(0, 0, [[0.82, 0], [0.82, 0.3], [0.76, 0.36], [0.62, 0.36], [0.62, 0.06]], 24);
  b.m("flat", [0, 0, 0]); b.lathe(0, 0, [[0.63, 0.06], [0, 0.06]], 24);
  b.m("flat", [0.9, 0.66, 0.05]); for (let k = 0; k < 8; k++) { const a = k * 0.785; b.tube([Math.cos(a) * 0.72, 0.37, Math.sin(a) * 0.72], [Math.cos(a + 0.4) * 0.72, 0.37, Math.sin(a + 0.4) * 0.72], 0.035, 8, 0.035, true); }
  b.m("bpaint", [0.8, 0.55, 0.15]);
  for (const x of [-0.24, 0.24]) { b.tube([x, 0.06, 0.46], [x, 1.05, 0.46], 0.035, 10, 0.035, true); b.tube([x, 1.05, 0.46], [x, 1.05, 0.72], 0.035, 10, 0.035, true); b.tube([x, 1.05, 0.72], [x, 0.3, 0.72], 0.035, 10, 0.035, true); }
  for (let y = 0.14; y < 0.6; y += 0.2) b.tube([-0.24, y, 0.46], [0.24, y, 0.46], 0.022, 8, 0.022, true);
  b.m("bpaint", [0.34, 0.36, 0.38]); b.tube([0, 1.02, -0.8], [0, 1.02, -0.9], 0.68, 24, 0.68, true);
  b.m("flat", DARK); for (const x of [-0.3, 0.3]) b.tube([x, 0.34, -0.8], [x, 0.55, -0.83], 0.06, 10, 0.06, true);
  b.m("bpaint", [0.75, 0.18, 0.1]); for (let k = 0; k < 12; k++) { const a0 = k * 0.5236, a1 = (k + 1) * 0.5236; b.tube([Math.cos(a0) * 0.28, 1.02 + Math.sin(a0) * 0.28, -0.72], [Math.cos(a1) * 0.28, 1.02 + Math.sin(a1) * 0.28, -0.72], 0.03, 8, 0.03, true); }
  for (const s of [-1, 1]) b.tube([-0.28, 1.02 + s * 0.001, -0.72 - s * 0.004], [0.28, 1.02 + s * 0.001, -0.72 - s * 0.004], 0.018, 6);
  b.tube([0, 1.02, -0.82], [0, 1.02, -0.7], 0.05, 10, 0.05, true);
  b.light(0, 1.6, 0, 6, 3, [1, 0.6, 0.25], 6);
}
export function ironDoor(b: Builder) {
  b.solid(7.2, 15.6, 8.8, 16);
  b.m("concrete", [0.55, 0.5, 0.45]); b.box(7.25, 0, 15.66, 8.75, 2.4, 16, 0.6);
  b.push(8, 15.66, 3); exitDoor(b, 0, 0); b.pop();
}
