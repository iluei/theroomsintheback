import { exitDoor } from "./exits";
// Hubs: Grand Lobby, Main Hall bays, outposts and the Beverly Room.
import type { Builder } from "./gfx";
import { hash01, type V3 } from "./core";
import { C, armchair, candelabra, chair, chandelier, column, corbel, door, goblet, gramophone, painting, palm, pilaster, sconce, table, vase } from "./props";
import { archOpening, ceilFrame, wallHoles, isWide, type ArmKind, type PartFn } from "./hotel";
import { lobbyParts } from "./lobby";
import { themedHall, grandProps, grandUpper } from "./halls";
import { housekeeping } from "./housekeeping";

export type Feature = null | "stairs" | "elevator" | "door9" | "metal98" | "hk";
export interface HubSpec {
  kind: "lobby" | "hall" | "beverly" | "outpost" | "grand"; theme: number; wall: V3; carpet: V3 | null; hx: number; hz: number; H: number; arms: (ArmKind | null)[]; ox: number; oz: number; i: number; j: number; seed: number;
  feature: Feature; fd: number; sub: "meg" | "none"; bevDoor: number;
}
const armHW = (a: ArmKind | null) => (!a ? 0 : isWide(a) ? 3 : 1.4);
const armH = (a: ArmKind | null) => (isWide(a) ? 4.5 : 3.0);
const hz = (...a: number[]) => hash01(...a);
type Hole = { v0: number; v1: number; y0: number; y1: number };

function ringStrips(A: number, B: number, a: number, bb: number, f: (u0: number, v0: number, u1: number, v1: number, axis: "x" | "z") => void) {
  f(-A, bb, A, B, "x"); f(-A, -B, A, -bb, "x"); f(a, -bb, A, bb, "z"); f(-A, -bb, -a, bb, "z");
}
function hubFloor(b: Builder, s: HubSpec, field: "carpetM" | "carpetL" | "carpetN" | "stone", cf: number, cfz: number, bw: number, tint: V3) {
  b.m(field, tint); b.grid([-cf, 0, -cfz], [2 * cf, 0, 0], [0, 0, 2 * cfz], [0, 1, 0], 0.5);
  const [ox, oz] = b.W(0, 0), [x1, z1] = b.W(1, 0);
  void x1; void z1;
  const bord = (u0: number, v0: number, u1: number, v1: number, axis: "x" | "z") => {
    b.m("carpetB", [1, 0.95, 0.9]);
    b.uvf = (x, _y, z) => (axis === "x" ? [x, (Math.abs(z - oz) - (cfz)) * (0.9 / bw)] : [z, (Math.abs(x - ox) - cf) * (0.9 / bw)]);
    b.grid([u0, 0, v0], [u1 - u0, 0, 0], [0, 0, v1 - v0], [0, 1, 0], 0.5); b.uvf = null;
  };
  ringStrips(cf + bw, cfz + bw, cf, cfz, bord);
  b.m("stone", [0.85, 0.8, 0.75]);
  ringStrips(s.hx, s.hz, cf + bw, cfz + bw, (u0, v0, u1, v1) => b.grid([u0, 0, v0], [u1 - u0, 0, 0], [0, 0, v1 - v0], [0, 1, 0], 0.5));
}
function hubCeiling(b: Builder, s: HubSpec) {
  const { hx, hz: hzz, H } = s, top = H - 0.35, big = s.kind === "lobby" || s.kind === "grand";
  const beams: number[] = []; for (let x = -hx + 4; x < hx - 0.1; x += 4) beams.push(x);
  const edges = [-hx + 0.26, ...beams.flatMap((x) => [x - 0.225, x + 0.225]), hx - 0.26];
  for (const x of beams) {
    b.m("timber", [1, 0.9, 0.85]); b.box(x - 0.225, top, -hzz, x + 0.225, H, hzz, 1.0, "+y");
    b.m("ochre", [0.95, 0.8, 0.55]); b.box(x - 0.1, top - 0.015, -hzz + 0.2, x + 0.1, top, hzz - 0.2, 1.0, "+y -u +u -v +v");
  }
  for (let k = 0; k < edges.length; k += 2) ceilFrame(b, edges[k], -hzz + 0.26, edges[k + 1], hzz - 0.26, H, 2, big ? 0.4 : 0.3, 0.1, { tex: "timber", tint: [1, 0.9, 0.8] }, { tex: "ochre", tint: [0.78, 0.68, 0.5] }, 1.0);
}
const OW = 1.1;
function crossBeams(b: Builder, s: HubSpec) {
  b.frame(s.ox, s.oz, 0);
  const y = s.H - 0.42;
  for (let z = -s.hz + 4; z < s.hz - 0.1; z += 4) {
    b.m("timber", [0.8, 0.5, 0.4]); b.box(-s.hx, y, z - 0.18, s.hx, s.H - 0.34, z + 0.18, 1.0, "+y");
    b.m("flat", C.gilt); for (const e of [-0.2, 0.18]) b.box(-s.hx, y - 0.02, z + e, s.hx, y + 0.03, z + e + 0.02);
  }
}
function hubWall(b: Builder, s: HubSpec, d: number) {
  const a = d % 2 === 0 ? s.hx : s.hz, w = d % 2 === 0 ? s.hz : s.hx, H = s.H, arm = s.arms[d], lobby = s.kind === "lobby" || s.kind === "grand", top = H - 0.35;
  b.frame(s.ox, s.oz, d); b.push(a, 0, 2);
  const holes: Hole[] = [], pass: Hole[] = [], decor: (() => void)[] = [];
  const arch = (tc: number, yb: number, ys: number, topY: number, ow = OW) => { holes.push({ v0: tc - ow, v1: tc + ow, y0: yb, y1: topY }); decor.push(() => archOpening(b, tc, yb, ow, ys, topY, 0.3, 0.75, false)); };
  if (arm) { const h = { v0: -armHW(arm), v1: armHW(arm), y0: 0, y1: armH(arm) }; holes.push(h); pass.push(h); }
  const gTop = lobby ? 4.2 : 4.6, gYs = lobby ? 2.9 : 3.0;
  for (let tc = 0; Math.abs(tc) + 4 <= w + 0.01; tc += 8) for (const sg of tc === 0 ? [1] : [-1, 1]) {
    const t = tc * sg;
    if (t === 0 && arm) continue;
    arch(t, 0, gYs, gTop);
    if (lobby) arch(t, s.kind === "grand" ? 4.95 : 4.85, 7.6, 8.8, OW);
  }
  const camp = s.kind === "outpost" && w === 11;
  const feat = (w === 8 || camp) && d === s.fd && s.feature;
  if (feat === "stairs" || feat === "elevator") { const h = { v0: 4.8, v1: 7.2, y0: 0, y1: 2.8 }; holes.push(h); pass.push(h); }
  b.m("plaster", s.wall); wallHoles(b, -w, w, 0, H, holes, 0.75);
  for (const f of decor) f();
  const ps = [...pass].sort((p, q) => p.v0 - q.v0); let cur = -w;
  for (const h of ps) { b.solid(-0.6, cur, 0, h.v0); cur = h.v1; } b.solid(-0.6, cur, 0, w);
  b.m("wood", [0.45, 0.32, 0.22]); const skirt = (v0: number, v1: number) => { b.box(0, 0, v0, 0.06, 0.28, v1, 0, "-y -v +v"); };
  const cuts = [-w, ...ps.flatMap((h) => [h.v0, h.v1]), w]; for (let k = 0; k < cuts.length; k += 2) skirt(cuts[k], cuts[k + 1]);
  const beamT: number[] = []; if (s.kind !== "beverly") for (let x = -s.hx + 4; x < s.hx - 0.1; x += 4) beamT.push(x);
  const runs: [number, number][] = []; const zWall = d % 2 === 1;
  if (!zWall || !beamT.length) runs.push([-w, w]); else { let c = -w; for (const x of beamT) { runs.push([c, x - 0.225]); c = x + 0.225; } runs.push([c, w]); }
  for (const [v0, v1] of runs) { b.m("plaster", [0.95, 0.88, 0.72]); b.box(0, top - 0.0, v0, 0.1, H, v1, 0, "-v +v +y"); b.box(0, H - 0.3, v0, 0.26, H, v1, 0, "-v +v +y"); b.m("flat", C.gilt); b.box(0, H - 0.34, v0, 0.12, H - 0.3, v1, 0, "-v +v +y -y"); }
  for (let tb = 4; tb < w - 0.5; tb += 8) for (const sg of [-1, 1]) { pilaster(b, tb * sg, top, 0.5, "redmarble"); }
  if (zWall) for (const x of beamT) if (Math.abs(((Math.abs(x) - 4) % 8)) > 0.1) corbel(b, x, top, 0.6, 0.34);
  const g0 = hz(s.seed, d, 5) < 0.5 ? 1 : 2;
  const sc = (t: number, y: number, k: number) => { b.push(0, t, 0); sconce(b, y, 1 + ((g0 + k) % 4), hz(s.seed, d, t * 3, y) < 0.2, false); b.pop(); };
  if (w === 8) {
    for (const sg of [-1, 1]) { if (feat && sg === 1) continue; b.push(0, 6 * sg, 0); painting(b, 0.55, 0.7, 1.35); b.pop(); sc(6 * sg, 2.7, sg + 1); }
    if (!isWide(arm)) { sc(-2.7, 2.4, 0); sc(2.7, 2.4, 2); }
  } else if (s.kind === "grand" || camp) {
    for (let t = -12; t <= 12; t += 8) for (const k of [-1.5, 1.5]) { const tt = t + k * 1.6; if (feat && tt > 4) continue; if (arm && Math.abs(tt) < armHW(arm) + 0.5) continue; sc(tt, 2.6, tt > 0 ? 1 : 3); if (Math.abs(t) === 4) { b.push(0, tt, 0); painting(b, 0.8, 1.1, 1.3); b.pop(); } }
  } else {
    for (const sg of [-1, 1]) { if (!(s.kind === "lobby" && d % 2 === 1)) { sc(14 * sg, 2.4, sg + 1); b.push(0, 14 * sg, 0); painting(b, 0.5, 0.65, 1.2); b.pop(); } sc(14 * sg, 6.6, 3); }
    for (const t of [-8, 0, 8]) for (const sg of [-1, 1]) { const tt = t + sg * 2.7; if (t === 0 && arm && Math.abs(tt) < armHW(arm) + 0.5) { sc(tt, 6.6, 1); continue; } sc(tt, 2.4, tt > 0 ? 1 : 3); sc(tt, 6.6, 2); }
  }
  if (feat) hubFeature(b, feat);
  b.pop();
}
function hubFeature(b: Builder, f: Exclude<Feature, null>) {
  const t0 = 4.8, t1 = 7.2, tc = 6, tag = (n: number) => 10 + n;
  void tag;
  if (f === "door9") { exitDoor(b, tc, 9); b.exit(1.2, tc, 1.4, "Dark wooden door  -  Level 9", "level", 9); return; }
  if (f === "metal98") { exitDoor(b, tc, 98); b.exit(1.2, tc, 1.4, "Metal door  -  Level 98", "level", 98); return; }
  if (f === "hk") { exitDoor(b, tc, 171); b.exit(1.2, tc, 1.5, "Secured wing (M.E.G.)  -  Level 171", "level", 171); return; }
  const depth = f === "stairs" ? 6.3 : 2.1, side = 0.4;
  b.solid(-depth - side, t0 - side, 0, t0); b.solid(-depth - side, t1, 0, t1 + side); b.solid(-depth - side, t0 - side, -depth, t1 + side);
  b.m("plaster", [0.78, 0.7, 0.56]);
  if (f === "elevator") {
    b.m("wood", [0.55, 0.38, 0.26]); b.grid([-depth, 0, t0], [0, 0, t1 - t0], [0, 2.8, 0], [1, 0, 0], 0.7);
    b.m("wood", [0.45, 0.31, 0.21]); b.grid([0, 0, t0], [-depth, 0, 0], [0, 2.8, 0], [0, 0, 1], 0.7); b.grid([0, 0, t1], [-depth, 0, 0], [0, 2.8, 0], [0, 0, -1], 0.7);
    b.m("wood", [0.35, 0.24, 0.16]); b.grid([-depth, 0, t0], [depth, 0, 0], [0, 0, t1 - t0], [0, 1, 0], 0.7);
    b.m("plaster", [0.7, 0.62, 0.5]); b.grid([-depth, 2.8, t0], [depth, 0, 0], [0, 0, t1 - t0], [0, -1, 0], 0.7);
    b.m("flat", C.brass);
    for (let k = 0; k < 7; k++) for (const sd of [0, 1]) { const v = sd ? t1 - 0.06 - k * 0.07 : t0 + 0.06 + k * 0.07; b.tube([0.0, 0, v], [0.0, 2.45, v], 0.011, 4); b.tube([-0.12, 0, v], [-0.12, 2.45, v], 0.011, 4); }
    b.box(-0.02, 2.45, t0, 0.04, 2.8, t1, 0, "-u -y"); b.box(-0.02, 0, t0, 0.04, 0.14, t1, 0, "-u -y +y");
    b.m("flat", C.brass, 0.5); b.box(-depth + 0.02, 1.2, 6.5, -depth + 0.06, 1.8, 6.85); b.m("flat", [0.9, 0.8, 0.5], 1.6); for (let k = 0; k < 6; k++) b.box(-depth + 0.06, 1.25 + k * 0.09, 6.56 + (k % 2) * 0.14, -depth + 0.075, 1.3 + k * 0.09, 6.62 + (k % 2) * 0.14);
    b.push(-depth + 0.3, 5.15, 0); sconce(b, 1.9, 3, false, false); b.pop();
    b.exit(-1.0, tc, 0.9, "Antique elevator  -  Level 3", "level", 3);
  } else {
    const N = 18, rise = 0.175, run = 0.34;
    b.m("wood", [0.5, 0.36, 0.25]);
    for (let k = 0; k < N; k++) b.box(-(k + 1) * run, 0, t0, -k * run, (k + 1) * rise, t1, 0, "-u -v +v -y");
    b.m("plaster", [0.72, 0.64, 0.5]);
    const top = N * rise + 0.0, L = N * run;
    b.quad([0, 0, t0], [-L, top, t0], [-L, top + 2.8, t0], [0, 2.8, t0], [0, 0, 1]); b.quad([0, 0, t1], [-L, top, t1], [-L, top + 2.8, t1], [0, 2.8, t1], [0, 0, -1]);
    b.grid([0, 2.8, t0], [-L, top, 0], [0, 0, t1 - t0], [0.45, -0.9, 0], 0.8);
    b.m("wood", [0.15, 0.1, 0.07]); b.grid([-L, top, t0], [0, 0, t1 - t0], [0, 2.8, 0], [1, 0, 0]);
    b.m("flat", C.brass); b.tube([0, 1.0, t0 + 0.07], [-L, top + 1.0, t0 + 0.07], 0.022, 6); b.tube([0, 1.0, t1 - 0.07], [-L, top + 1.0, t1 - 0.07], 0.022, 6);
    b.m("plaster", [0.72, 0.64, 0.5]); const hi = top + 2.8;
    for (const [v, n] of [[t0, -1], [t1, 1]]) b.quad([0, 0, v], [-L, 0, v], [-L, hi, v], [0, hi, v], [0, 0, n]);
    b.grid([-L, 0, t0], [0, 0, t1 - t0], [0, hi, 0], [-1, 0, 0]); b.grid([-L, hi, t0], [L, 0, 0], [0, 0, t1 - t0], [0, 1, 0], 1.0);
    b.grid([0, 2.8, t0], [0, 0, t1 - t0], [0, top, 0], [-1, 0, 0], 0.8);
    b.solid(-0.1, t0, 0.15, t1);
    b.push(-0.8, t0 + 0.05, 1); sconce(b, 1.8, 2, false, false); b.pop(); b.push(-L * 0.55, t1 - 0.05, 3); sconce(b, top * 0.55 + 1.8, 3, false, false); b.pop();
    b.stairs(0.7, -L + 0.8, tc, top, "Climb the stairs  -  Level 4", 4);
  }
}
function hallProps(b: Builder, s: HubSpec) {
  b.frame(s.ox, s.oz, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) column(b, 4 * sx, 4 * sz, 5.25, 0.62);
  if (s.kind === "hall" && s.theme !== 0) themedHall(b, s);
  else if (s.kind === "hall") {
    table(b, 0, 0, 0.5, 0.74); b.m("flat", [0.06, 0.05, 0.06]); b.lathe(0, 0, [[0.53, 0.0], [0.53, 0.74], [0, 0.75]], 14);
    vase(b, 0, 0.75, 0, true, s.i * 7 + s.j); candelabra(b, 0.25, 0.75, 0.1, 3, 2, true);
    chair(b, -1.1, 0, 0, false); chair(b, 1.1, 0, Math.PI, false); chair(b, 0, -1.1, Math.PI / 2, false);
    for (const [x, z] of [[-5.5, -5.5], [5.5, -5.5], [5.5, 5.5], [-5.5, 5.5]] as [number, number][]) palm(b, x, z, 1.3, Math.round(x + z * 3));
  }
  chandelier(b, 0, 3.7, 0, 5.6, 10, 0.62, 1, s.theme === 3 ? 8.0 : 5.6, 12, true);
  if (s.kind === "hall" && hz(s.seed, 77) < 0.3) {
    b.m("flat", [0.42, 0.38, 0.3]); b.tube([5.9, 5.6, -5.9], [5.9, 4.7, -5.9], 0.05, 5);
    b.lathe(5.9, -5.9, [[0, 3.9], [0.22, 4.1], [0.3, 4.5], [0.18, 4.9], [0.05, 5.1], [0, 5.12]], 9); b.m("flat", [0.05, 0.04, 0.03]); b.lathe(5.9, -5.9, [[0, 4.38], [0.12, 4.38], [0.12, 4.5], [0, 4.5]], 6);
    b.m("flat", [0.38, 0.34, 0.27]); b.lathe(6.35, -5.55, [[0, 4.5], [0.14, 4.65], [0.1, 5.0], [0, 5.1]], 7); b.mark(5.9, -5.9, "nest", 1);
  }
}
function outpostProps(b: Builder, s: HubSpec) {
  b.frame(s.ox, s.oz, 0); housekeeping(b, s); outpostSigns(b, s);
}
function outpostSigns(b: Builder, s: HubSpec) {
  for (let d = 0; d < 4; d++) {
    if (!s.arms[d]) continue;
    b.frame(s.ox, s.oz, d); b.push((d % 2 === 0 ? s.hx : s.hz) - 1.4, 0, 2); signBoard(b, "signmeg", 0, 3.35, 0, 1.5, 1.1); b.pop();
  }
  b.frame(s.ox, s.oz, 0); b.mark(0, 0, "rest", 7);
}
function faceUV(b: Builder, u: number, cv: number, w: number, y: number, h: number, f: number) {
  const [x0, z0] = b.W(u, cv), [x1, z1] = b.W(u, cv + 1), tx = x1 - x0, tz = z1 - z0;
  return (x: number, yy: number, z: number): [number, number] => [0.5 - (f * ((x - x0) * tx + (z - z0) * tz)) / w, (yy - y) / h];
}
export function signBoard(b: Builder, tex: "signmeg", cv: number, y: number, u: number, w: number, h: number) {
  if (b.dry) return;
  b.m("wood", [0.3, 0.22, 0.16]); b.box(u - 0.03, y - 0.03, cv - w / 2 - 0.03, u + 0.03, y + h + 0.03, cv + w / 2 + 0.03, 0, "");
  b.m("flat", C.dark); for (const sg of [-1, 1]) b.tube([u, y + h, cv + sg * w * 0.4], [u, y + h + 1.5, cv + sg * w * 0.4], 0.008, 4);
  for (const f of [-1, 1]) {
    b.m(tex, [0.55, 0.55, 0.55], 0.08); b.uvf = faceUV(b, u, cv, w, y, h, f);
    b.grid([u + f * 0.034, y, cv - w / 2], [0, 0, w], [0, h, 0], [f, 0, 0]);
  }
  b.uvf = null; b.light(u - 0.8, y + h * 0.5, cv, 6, 0.35, [1, 0.8, 0.5], 7);
}
function beverlyShell(b: Builder, s: HubSpec) {
  const { hx, hz: hzz, H } = s;
  b.frame(s.ox, s.oz, 0);
  b.m("carpetN", [0.55, 0.12, 0.14]); b.grid([-hx, 0, -hzz], [2 * hx, 0, 0], [0, 0, 2 * hzz], [0, 1, 0], 0.5);
  ceilFrame(b, -hx + 0.12, -hzz + 0.12, hx - 0.12, hzz - 0.12, H, 3, 3.0, 0.45, { tex: "plaster", tint: [0.6, 0.55, 0.46] }, { tex: "plaster", tint: [0.42, 0.37, 0.3] }, 1.0);
  for (let d = 0; d < 4; d++) {
    const a = d % 2 === 0 ? hx : hzz, w = d % 2 === 0 ? hzz : hx, arm = s.arms[d];
    b.frame(s.ox, s.oz, d); b.push(a, 0, 2);
    const holes: Hole[] = [];
    if (arm) holes.push({ v0: -1.4, v1: 1.4, y0: 0, y1: 3.0 });
    b.m("plaster", [1.05, 1.0, 0.86]); wallHoles(b, -w, w, 0, H, holes, 1.0);
    const ps = [...holes].sort((p, q) => p.v0 - q.v0); let cur = -w; for (const h of ps) { b.solid(-0.6, cur, 0, h.v0); cur = h.v1; } b.solid(-0.6, cur, 0, w);
    b.m("wood", [0.4, 0.3, 0.22]); const cuts = [-w, ...ps.flatMap((h) => [h.v0, h.v1]), w]; for (let k = 0; k < cuts.length; k += 2) b.box(0, 0, cuts[k], 0.06, 0.3, cuts[k + 1], 0, "-y -v +v");
    b.m("plaster", [0.95, 0.88, 0.72]); b.box(0, H - 0.3, -w + (d % 2 ? 0.14 : 0), 0.14, H, w - (d % 2 ? 0.14 : 0), 0, "-v +v +y"); b.m("flat", C.gilt); b.box(0, H - 0.34, -w, 0.08, H - 0.3, w, 0, "-v +v +y -y");
    b.m("flat", [0.7, 0.55, 0.3]); for (let t = -w + 4; t < w - 0.1; t += 4) { if (arm && Math.abs(t) < 1.5) continue; b.box(0, 0.3, t - 0.03, 0.03, H - 0.34, t + 0.03, 0, "-u -v +v -y +y"); }
    for (let k = 0; k < cuts.length; k += 2) b.box(0, 1.0, cuts[k], 0.04, 1.06, cuts[k + 1], 0, "-y");
    for (let t = -w + 2; t < w - 0.1; t += 4) {
      if (arm && Math.abs(t) < 2.1) continue;
      if (s.bevDoor === d * 100 + Math.round(t)) {
        door(b, 1.1, 2.4, t, 0, false, [0.12, 0.12, 0.14]); b.exit(1.2, t, 1.4, "Heavy iron door  -  the Boiler Room", "boiler", 0);
        continue;
      }
      b.m("plaster", [1.15, 1.08, 0.92]); b.box(0, 1.25, t - 1.3, 0.03, H - 0.75, t + 1.3, 0, "-u");
      b.m("flat", [0.72, 0.62, 0.42]);
      for (const y of [1.25, H - 0.79]) b.box(0, y, t - 1.3, 0.05, y + 0.04, t + 1.3, 0, "-u");
      for (const e of [-1.3, 1.26]) b.box(0, 1.25, t + e, 0.05, H - 0.75, t + e + 0.04, 0, "-u");
    }
    for (let t = -w + 4; t < w - 0.1; t += 4) {
      if (arm && Math.abs(t) < 2.1) continue;
      b.m("plaster", [1.12, 1.04, 0.86]); b.box(0, 0.3, t - 0.22, 0.16, H - 0.34, t + 0.22, 0, "-u");
      b.m("flat", C.gilt); b.box(0, H - 0.6, t - 0.28, 0.2, H - 0.5, t + 0.28, 0, "-u");
    }
    for (let t = -w + 4; t < w - 0.1; t += 8) { if (arm && Math.abs(t) < 4.2) continue; b.push(0.16, t, 0); sconce(b, 2.0, 1 + (Math.abs(t) % 4 | 0), false, false); b.pop(); }
    if (arm) { b.m("flat", [0.62, 0.64, 0.67]); b.box(0.0, 3.17, -0.23, 0.02, 3.43, 0.23, 0, "-u"); b.m("placard", [1, 1, 1], 0.12); b.uvf = faceUV(b, 0, 0, 0.4, 3.2, 0.2, 1); b.grid([0.021, 3.2, -0.2], [0, 0, 0.4], [0, 0.2, 0], [1, 0, 0]); b.uvf = null; }
    b.pop();
  }
}
function beverlyProps(b: Builder, s: HubSpec) {
  b.frame(s.ox, s.oz, 0);
  table(b, 0, 0, 0.8, 0.74);
  b.m("flat", [0.92, 0.9, 0.84]); b.lathe(0, 0, [[0.9, 0.28], [0.83, 0.7], [0.82, 0.75], [0, 0.75]], 28);
  for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3 + 0.3; chair(b, Math.cos(a) * 1.25, Math.sin(a) * 1.25, a + Math.PI + (k === 2 ? 0.45 : 0), false, [0.8, 0.74, 0.62]); }
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2; b.spin(a, 0, 0);
    for (let n = 0; n < 9; n++) { if (k === 3 && n > 4) continue; b.m("flat", [0.82, 0.79, 0.62]); b.box(-0.2 + n * 0.045, 0.754, 0.34, -0.2 + n * 0.045 + 0.04, 0.79, 0.37); b.m("flat", [0.15, 0.4, 0.3]); b.box(-0.2 + n * 0.045, 0.79, 0.34, -0.2 + n * 0.045 + 0.04, 0.81, 0.37); }
    b.unspin();
  }
  for (let n = 0; n < 7; n++) { b.m("flat", [0.84, 0.8, 0.65]); b.spin(n * 0.9, 0, 0); b.box(-0.1 + (n % 3) * 0.09, 0.754, -0.05 + ((n * 7) % 5) * 0.05 - 0.1, -0.06 + (n % 3) * 0.09, 0.778, -0.02 + ((n * 7) % 5) * 0.05 - 0.1); b.unspin(); }
  goblet(b, 0.55, 0.754, 0.2); goblet(b, -0.55, 0.754, -0.3); goblet(b, 0.1, 0.754, 0.62); goblet(b, -0.3, 0.754, -0.6, false);
  candelabra(b, 0.0, 0.754, 0.0, 4, 2, true);
  [-4.5, 4.5].forEach((x, i) => [-6.5, 6.5].forEach((z, j) => chandelier(b, x, 3.7, z, s.H + 1.35, 18, 1.0, 1 + i * 2 + j, 7.5, 14, false)));
  b.light(0, 1.5, 0, 7, 5.0, [1, 0.93, 0.8], 2);
  for (const x of [-9, 9]) for (let z = -15; z <= 15; z += 6) { b.m("flat", [1, 0.92, 0.75], 1.8); b.lathe(x, z, [[0, 4.93], [0.14, 4.93], [0.14, 4.95], [0, 4.95]], 10); if (z === -9 || z === 9) b.light(x, 4.5, z, 9, 2.2, [1, 0.9, 0.72], 6); }
  b.mark(0, 0, "tableLight", 1);
}
export function hubParts(s: HubSpec): PartFn[] {
  if (s.kind === "lobby") return lobbyParts(s);
  if (s.kind === "beverly") return [(b) => beverlyShell(b, s), (b) => beverlyProps(b, s)];
  const floor: PartFn = (b) => {
    b.frame(s.ox, s.oz, 0);
    if (s.kind === "grand") { if (s.theme === 1 || s.theme === 4) hubFloor(b, s, "stone", 12, 12, 1.2, [1.25, 1.2, 1.12]); else hubFloor(b, s, s.carpet ? "carpetN" : "carpetM", 13, 13, 1.2, s.carpet ?? [1.3, 1.2, 1.1]); }
    else hubFloor(b, s, s.carpet ? "carpetN" : "carpetM", s.hx - 1.6, s.hz - 1.6, 0.7, s.carpet ?? [1.1, 1.0, 0.95]);
    hubCeiling(b, s);
    if (s.kind === "grand" || s.kind === "lobby") crossBeams(b, s);
  };
  const walls: PartFn[] = [0, 1, 2, 3].map((d) => (b: Builder) => hubWall(b, s, d));
  if (s.kind === "grand") return [floor, ...walls, (b) => grandProps(b, s), (b) => grandUpper(b, s)];
  if (s.kind === "outpost") return [floor, ...walls, (b) => outpostProps(b, s)];
  return [floor, ...walls, (b) => hallProps(b, s)];
}
void chair; void armchair; void goblet; void gramophone;
