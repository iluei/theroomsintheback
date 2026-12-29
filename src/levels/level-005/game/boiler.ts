import { exitHatch, ironDoor } from "./exits";
// The Boiler Room: wide low basements with tank boilers alternate with 1.2 m engine-room aisles. No candles, no hotel materials.
import type { Builder } from "./gfx";
import { hash01, type V3 } from "./core";
import { refBoilerRoom } from "./refboiler";
import { wallHoles, type PartFn } from "./hotel";

export interface BoilerHub { i: number; j: number; ox: number; oz: number; arms: boolean[]; seed: number; kind: "basement" | "start" | "deep" }
export interface BoilerArm { i: number; j: number; d: 0 | 1; a0: number; a1: number; seed: number; ox: number; oz: number }
const hz = (...a: number[]) => hash01(...a);
const WHITE2 = 1; void WHITE2;
const RED: V3 = [0.62, 0.08, 0.06], BLK: V3 = [0.06, 0.06, 0.06], RUST: V3 = [0.42, 0.2, 0.1], IRON: V3 = [0.1, 0.1, 0.1], WHITE: V3 = [1.3, 1.25, 1.1];
const HX = 16, HH = 5.2;

function bulb(b: Builder, u: number, v: number, y: number, g: number, I = 6.5) {
  b.m("flat", IRON); b.tube([u, HH + 0.02, v], [u, y + 0.2, v], 0.01, 4);
  b.m("flat", [1, 0.78, 0.45], 2.2); b.lathe(u, v, [[0, 0], [0.04, 0.02], [0.06, 0.09], [0.04, 0.16], [0, 0.18]], 8, y);
  b.m("flat", IRON); for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; b.tube([u + Math.cos(a) * 0.09, y - 0.01, v + Math.sin(a) * 0.09], [u + Math.cos(a) * 0.09, y + 0.2, v + Math.sin(a) * 0.09], 0.004, 3); }
  b.light(u, y + 0.05, v, 9, I, [1, 0.8, 0.56], g); b.emitter(u, y, v, "buzz");
}
function wheel(b: Builder, u: number, y: number, v: number, r: number, col: V3, axisV: boolean) {
  b.m("flat", col); const N = 10;
  for (let k = 0; k < N; k++) {
    const a0 = (k / N) * 6.283, a1 = ((k + 1) / N) * 6.283;
    const p = (a: number): V3 => (axisV ? [u + Math.cos(a) * r, y + Math.sin(a) * r, v] : [u, y + Math.sin(a) * r, v + Math.cos(a) * r]);
    b.tube(p(a0), p(a1), 0.012, 4);
  }
  for (let k = 0; k < 3; k++) { const a = (k / 3) * 3.1416; b.tube(axisV ? [u + Math.cos(a) * r, y + Math.sin(a) * r, v] : [u, y + Math.sin(a) * r, v + Math.cos(a) * r], axisV ? [u - Math.cos(a) * r, y - Math.sin(a) * r, v] : [u, y - Math.sin(a) * r, v - Math.cos(a) * r], 0.008, 3); }
  b.m("flat", IRON); b.lathe(u, v, [[0, 0], [0.03, 0], [0.03, 0.06], [0, 0.06]], 6, y - 0.03);
}
const BRASS: V3 = [0.55, 0.42, 0.18], OCHRE: V3 = [0.75, 0.52, 0.08];
function band(b: Builder, a: V3, c: V3, r: number, col: V3 = IRON) { b.m("flat", col); b.tube(a, c, r, 10, r); }
function gauge(b: Builder, u: number, y: number, v: number, s: number) {
  b.m("flat", BRASS); b.tube([u, y, v], [u, y, v - s * 0.05], 0.1, 12, 0.1, true); b.m("flat", [0.9, 0.87, 0.74], 0.3); b.tube([u, y, v - s * 0.05], [u, y, v - s * 0.056], 0.08, 12, 0.08, true);
  b.m("flat", BLK); b.tube([u, y, v - s * 0.06], [u + 0.04, y + 0.045, v - s * 0.06], 0.005, 3);
}
function panel(b: Builder, u: number, y: number, v: number, s: number) {
  b.m("bpaint", [0.7, 0.85, 1.0]); b.box(u - 0.3, y, v - 0.07, u + 0.3, y + 0.55, v + 0.07, 0.4);
  for (let k = 0; k < 4; k++) { b.m("flat", k === 1 ? [1, 0.2, 0.1] : [0.8, 0.75, 0.55], k === 1 ? 1.6 : 0.2); const x = u - 0.2 + k * 0.13; b.box(x, y + 0.36, v - s * 0.09 - 0.006, x + 0.05, y + 0.42, v - s * 0.09 + 0.006); }
}
function basementShell(b: Builder, h: BoilerHub) {
  b.frame(h.ox, h.oz, 0);
  b.m("concrete", [0.8, 0.76, 0.7]); b.grid([-HX, 0, -HX], [2 * HX, 0, 0], [0, 0, 2 * HX], [0, 1, 0], 1.0);
  b.m("concrete", [0.6, 0.58, 0.55]); b.grid([-HX, HH, -HX], [2 * HX, 0, 0], [0, 0, 2 * HX], [0, -1, 0], 1.0);
  for (let x = -12; x <= 12; x += 6) { b.m("flat", IRON); b.box(x - 0.14, HH - 0.4, -HX, x + 0.14, HH, HX, 1.0, "+y"); }
  const arms = [0, 1, 2, 3];
  for (const d of arms) {
    b.frame(h.ox, h.oz, d); b.push(HX, 0, 2);
    const holes = h.arms[d] ? [{ v0: -1.3, v1: 1.3, y0: 0, y1: 2.6 }] : [];
    b.m("brick", BRICK); wallHoles(b, -HX, HX, 0, HH, holes, 1.0);
    const ps = [...holes]; let cur = -HX; for (const o of ps) { b.solid(-0.6, cur, 0, o.v0); cur = o.v1; } b.solid(-0.6, cur, 0, HX);
    b.m("lagged", WHITE); const py = 2.95; b.tube([0.16, py, -HX], [0.16, py, HX], 0.13, 10, 0.13); b.tube([0.16, py + 0.34, -HX], [0.16, py + 0.34, HX], 0.09, 8);
    b.m("flat", IRON); for (let t = -HX + 2; t < HX; t += 4) { b.tube([0.16, py - 0.15, t - 0.05], [0.16, py + 0.15, t - 0.05], 0.15, 8, 0.15); }
    for (let t = -12; t <= 12; t += 8) { if (h.arms[d] && Math.abs(t) < 3) continue; wheel(b, 0.3, 1.5, t, 0.2, hz(h.seed, d, t) < 0.5 ? RED : BLK, false); b.m("flat", IRON); b.tube([0.14, 1.5, t], [0.3, 1.5, t], 0.02, 4); }
    for (const [y, r] of [[0.3, 0.11], [2.72, 0.07]]) for (const [p, q] of h.arms[d] && y < 2.6 ? [[-HX, -1.6], [1.6, HX]] : [[-HX, HX]]) { b.m("bpaint", [0.85, 0.7, 0.55]); b.tube([0.18, y, p], [0.18, y, q], r, 8, r, true); }
    for (const t of [-13.5, -10, -6, -2.5, 2.5, 6, 10, 13.5]) {
      b.m("lagged", [1.1, 1.05, 0.9]); b.tube([0.22, 0, t], [0.22, HH, t], 0.1, 8);
      for (const y of [0.3, 1.9, 2.95]) band(b, [0.22, y, t], [0.22, y + 0.09, t], 0.135);
      if (hz(h.seed, d, t, 5) < 0.5) { b.m("bpaint", [0.75, 0.9, 1]); b.box(0, 1.0, t + 0.5, 0.2, 1.75, t + 1.2, 0.5, "-u"); b.m("flat", BRASS); b.tube([0.2, 1.45, t + 0.85], [0.24, 1.45, t + 0.85], 0.11, 10, 0.11, true); b.m("flat", IRON); b.tube([0.1, 1.75, t + 0.85], [0.1, 2.72, t + 0.85], 0.03, 5); }
    }
    b.pop();
  }
}
const BRICK: V3 = [0.62, 0.6, 0.62];
function basementProps(b: Builder, h: BoilerHub) {
  b.frame(h.ox, h.oz, 0);
  refBoilerRoom(b, h.seed, h.i, h.j);
  b.emitter(0, 2, 0, "boiler"); b.emitter(8, 2.4, -3, "steam");
  if (h.kind === "start") b.light(8, 2.4, 14, 6, 2, [1, 0.7, 0.4], 6);
  if (h.kind === "deep") {
    exitHatch(b); b.exit(0, 2.1, 1.5, "Deep hatch down the ladder  -  Level 6", "level", 6);
  }
  if (h.kind === "start") { ironDoor(b); b.exit(8, 14.6, 1.5, "Iron door back up to the Beverly Room", "hotel", 0); }
}
function bayKind(n: number, nb: number, seed: number) {
  const k = [0, 3, 1, 2, 0, 4, 1, 2][(n + Math.floor(hz(seed, 77) * 8)) % 8];
  return (n === 0 || n === nb - 1) && k > 2 ? 0 : k;
}
const GREEN: V3 = [0.45, 0.85, 0.62];
function aisleBay(b: Builder, u0: number, n: number, seed: number, first: boolean, last: boolean, nb: number) {
  const u1 = u0 + 4, um = u0 + 2, hw = 1.3, H = 2.7, pit = -0.7, kind = bayKind(n, nb, seed);
  const side = hz(seed, n, 40) < 0.5 ? -1 : 1, alc = kind >= 3 ? side : 0;
  b.solid(u0, hw, u1, hw + 0.6); b.solid(u0, -hw - 0.6, u1, -hw);
  b.solid(u0, 0.6, u1, 0.66); b.solid(u0, -0.66, u1, -0.6);
  b.m("grate", [1, 1, 1]); b.grid([u0, 0, -0.6], [4, 0, 0], [0, 0, 1.2], [0, 1, 0], 0.5);
  b.m("flat", IRON); b.grid([u0, pit, 0.6], [4, 0, 0], [0, -pit, 0], [0, 0, -1], 0.7); b.grid([u0, pit, -0.6], [4, 0, 0], [0, -pit, 0], [0, 0, 1], 0.7);
  b.m("flat", [0.06, 0.06, 0.06]);
  if (first) { b.grid([u0, pit, 0.6], [0, 0, 0.7], [0, -pit, 0], [1, 0, 0]); b.grid([u0, pit, -hw], [0, 0, 0.7], [0, -pit, 0], [1, 0, 0]); }
  if (last) { b.grid([u1, pit, 0.6], [0, 0, 0.7], [0, -pit, 0], [-1, 0, 0]); b.grid([u1, pit, -hw], [0, 0, 0.7], [0, -pit, 0], [-1, 0, 0]); }
  const run = (y: number, v: number, r: number, into: "up" | "wall") => {
    const p = first ? u0 + 0.45 : u0, q = last ? u1 - 0.45 : u1;
    b.tube([p, y, v], [q, y, v], r, 10, r);
    for (const [end, x] of [[first, p], [last, q]] as [boolean, number][]) if (end) {
      const to: V3 = into === "up" ? [x, H + 0.05, v] : [x, y, Math.sign(v) * (hw + 0.05)];
      b.tube([x, y, v], to, r, 10, r); b.lathe(x, v, [[0, -r], [r * 1.02, 0], [0, r]], 10, y);
    }
  };
  for (const s of [-1, 1]) {
    const open = s === alc, w = open ? 2.5 : hw;
    b.m("concrete", [0.4, 0.38, 0.35]); b.grid([u0, pit, s > 0 ? 0.6 : -w], [4, 0, 0], [0, 0, w - 0.6], [0, 1, 0], 1.0);
    b.m("concrete", [0.5, 0.48, 0.45]); b.grid([u0, H, s > 0 ? 0 : -w], [4, 0, 0], [0, 0, w], [0, -1, 0], 1.0);
    b.m("brick", BRICK); b.grid([u0, pit, s * w], [4, 0, 0], [0, H - pit, 0], [0, 0, -s], 0.75);
    if (open) for (const [x, nx] of [[u0, 1], [u1, -1]]) b.grid([x, pit, s > 0 ? hw : -w], [0, 0, w - hw], [0, H - pit, 0], [nx, 0, 0], 0.75);
    b.m("flat", IRON); for (let k = 0; k < 4; k++) b.tube([u0 + 0.5 + k, 0, s * 0.62], [u0 + 0.5 + k, 1.05, s * 0.62], 0.02, 5);
    b.tube([u0, 1.05, s * 0.62], [u1, 1.05, s * 0.62], 0.018, 5); b.tube([u0, 0.55, s * 0.62], [u1, 0.55, s * 0.62], 0.014, 5);
    b.m("lagged", WHITE); run(2.3, s * 0.6, 0.2, "up");
    band(b, [um - 0.1, 2.3, s * 0.6], [um + 0.1, 2.3, s * 0.6], 0.212, hz(seed, n, s, 8) < 0.5 ? OCHRE : IRON);
    if (open) continue;
    b.m("lagged", [1, 0.96, 0.85]); run(1.75, s * 1.12, 0.09, "wall");
    b.m("bpaint", kind === 1 ? [1, 0.45, 0.35] : [0.8, 0.7, 0.6]); run(0.3, s * 1.18, 0.08, "wall");
    if (kind === 0) {
      for (let k = 0; k < 2; k++) { const uu = u0 + 0.8 + k * 1.9 + hz(seed, n, s, k) * 0.5, r = 0.08 + hz(seed, n, s, k + 5) * 0.08;
        b.m("lagged", WHITE); b.tube([uu, pit, s * 1.05], [uu, 1.95, s * 1.05], r, 10); b.tube([uu, 1.95, s * 1.05], [uu, H, s * 0.85], r, 10); band(b, [uu, 0.9, s * 1.05], [uu, 0.98, s * 1.05], r + 0.025); }
      gauge(b, um, 1.35, s * 1.1, s);
    } else if (kind === 1) {
      b.m("bpaint", [0.85, 0.8, 0.7]); b.tube([u0 + 0.5, 0.8, s * 1.1], [u1 - 0.5, 0.8, s * 1.1], 0.14, 10, 0.14, true);
      for (const uu of [u0 + 1.1, u0 + 2.9]) { wheel(b, uu, 1.2, s * 0.85, s === side ? 0.34 : 0.2, RED, true); b.m("flat", IRON); b.tube([uu, 1.2, s * 0.85], [uu, 1.2, s * 1.1], 0.03, 6); b.tube([uu, pit, s * 1.1], [uu, 1.2, s * 1.1], 0.05, 6); }
      for (let k = 0; k < 3; k++) gauge(b, um - 0.25 + k * 0.25, 1.45, s * 1.05, s);
    } else if (s === side) {
      for (let k = 0; k < 3; k++) { const x = u0 + 0.35 + k * 1.15; b.m("bpaint", [0.55, 0.65, 0.75]); b.box(x, pit, s > 0 ? 1.0 : -1.25, x + 1.0, 1.5, s > 0 ? 1.25 : -1.0, 0.6); panel(b, x + 0.5, 0.75, s * 0.93, s); }
    } else wheel(b, um, 1.15, s * 1.15, 0.2, BLK, true);
  }
  if (alc) {
    const v = alc * 1.75;
    if (kind === 3) for (const x of [u0 + 1.1, u0 + 2.9]) {
      b.m("concrete", [0.55, 0.5, 0.45]); b.box(x - 0.6, pit, v - 0.45, x + 0.6, -0.35, v + 0.45, 0.6, "-y");
      b.m("bpaint", GREEN); b.tube([x - 0.45, 0.05, v], [x + 0.15, 0.05, v], 0.33, 14, 0.33, true);
      b.m("flat", IRON); b.tube([x + 0.15, 0.05, v], [x + 0.55, 0.05, v], 0.22, 12, 0.22, true);
      b.m("lagged", WHITE); b.tube([x - 0.2, 0.3, v], [x - 0.2, H, v], 0.12, 10); wheel(b, x - 0.2, 1.3, v - alc * 0.25, 0.2, RED, true);
    } else {
      b.m("bpaint", GREEN); b.tube([u0 + 0.5, 0.7, v], [u1 - 0.5, 0.7, v], 0.65, 20, 0.65, true);
      for (const x of [u0 + 1, u1 - 1]) { band(b, [x - 0.08, 0.7, v], [x + 0.08, 0.7, v], 0.68, RUST); b.box(x - 0.12, pit, v - 0.45, x + 0.12, 0.2, v + 0.45, 0, "-y"); }
      b.m("lagged", WHITE); b.tube([um, 1.3, v], [um, H, v], 0.22, 12); gauge(b, um, 0.95, v - alc * 0.67, alc);
    }
  }
  b.m("flat", IRON); for (const uu of [u0 + 1, u0 + 3]) for (const s of [-1, 1]) b.tube([uu, 2.45, s * 0.6], [uu, H, s * 0.6], 0.02, 4);
  if (kind !== 2) { b.m("lagged", WHITE); run(2.5, 0, 0.13, "up"); } else { b.m("flat", IRON); run(2.62, 0.2, 0.015, "up"); run(2.62, -0.2, 0.015, "up"); }
  if (n % 2 === 0) bulb(b, um, alc ? alc * 0.9 : side * 0.3, 2.15, 6, alc ? 5.0 : 4.0);
  if (kind === 3 || n % 5 === 3) b.emitter(um, 1.4, 1.0, "steam");
}
export function boilerHubParts(h: BoilerHub): PartFn[] { return [(b) => basementShell(b, h), (b) => basementProps(b, h)]; }
export function boilerArmParts(a: BoilerArm): PartFn[] {
  const nb = Math.round((64 - a.a0 - a.a1) / 4), out: PartFn[] = [];
  for (let k0 = 0; k0 < nb; k0 += 4) out.push((b) => { b.frame(a.ox, a.oz, a.d); for (let k = k0; k < Math.min(nb, k0 + 4); k++) aisleBay(b, a.a0 + 4 * k, k, a.seed, k === 0, k === nb - 1, nb); });
  return out;
}
export const BOILER_HX = HX;
