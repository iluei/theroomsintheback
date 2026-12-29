// Hotel architecture: gallery halls, guest corridors and shared shell helpers (ceiling coffers, wall pieces, arched openings).
import type { Builder } from "./gfx";
import { hash01, type V3 } from "./core";
import { C, candelabra, chair, chandelier, corbel, door, painting, palm, pilaster, sconce, table, vase, goblet } from "./props";
import type { TexId } from "./tex";
import { at, bench, bookcase, clock, darkWindow, desk, suitcases, trolley, washstand } from "./furniture";

export const GAL = { hw: 3, H: 4.5, BEAM: 0.35 };
export const GST = { hw: 1.4, H: 3.0, BEAM: 0.3 };
export const CREAM: V3 = [1, 0.93, 0.78];
export type WideKind = "gallery" | "arcade" | "portrait" | "library";
export type NarrowKind = "guest" | "walnut" | "sage" | "service";
export type ArmKind = WideKind | NarrowKind;
export const WIDE: WideKind[] = ["gallery", "arcade", "portrait", "library"];
export const NARROW: NarrowKind[] = ["guest", "walnut", "sage", "service"];
export const isWide = (k: ArmKind | null) => !!k && (WIDE as ArmKind[]).includes(k);
export const ARM_NAMES: Record<ArmKind, string> = { gallery: "Gallery hall", arcade: "Window arcade", portrait: "Portrait hall", library: "Library passage", guest: "Guest corridor", walnut: "Panelled corridor", sage: "East wing corridor", service: "Service passage" };
export const roomDoor = (b: Builder, v: number, num: number) => b.exit(0.6, v, 1.1, `Open door ${num}`, "room", num);
export interface ArmSpec { kind: ArmKind; i: number; j: number; d: 0 | 1; a0: number; a1: number; seed: number; ox: number; oz: number; }
export type PartFn = (b: Builder) => void;

export function ceilFrame(b: Builder, u0: number, v0: number, u1: number, v1: number, y: number, steps: number, inset: number, rise: number, frame: { tex: TexId; tint: V3 }, inner: { tex: TexId; tint: V3 }, tess = 0) {
  const dn: V3 = [0, -1, 0], sgn = 1;
  let a = u0, c = v0, e = u1, f = v1;
  for (let s = 0; s < steps; s++) {
    const na = a + inset, nc = c + inset, ne = e - inset, nf = f - inset, yy = y + sgn * s * rise;
    b.m(frame.tex, s === 0 ? frame.tint : [frame.tint[0] * 0.9, frame.tint[1] * 0.85, frame.tint[2] * 0.7]);
    b.grid([a, yy, c], [na - a, 0, 0], [0, 0, f - c], dn, tess); b.grid([ne, yy, c], [e - ne, 0, 0], [0, 0, f - c], dn, tess);
    b.grid([na, yy, c], [ne - na, 0, 0], [0, 0, nc - c], dn, tess); b.grid([na, yy, nf], [ne - na, 0, 0], [0, 0, f - nf], dn, tess);
    const y2 = yy + sgn * rise;
    b.m(frame.tex, [frame.tint[0] * 0.75, frame.tint[1] * 0.7, frame.tint[2] * 0.6]);
    b.grid([na, yy, nc], [0, rise, 0], [0, 0, nf - nc], [1, 0, 0]); b.grid([ne, yy, nc], [0, rise, 0], [0, 0, nf - nc], [-1, 0, 0]);
    b.grid([na, yy, nc], [ne - na, 0, 0], [0, rise, 0], [0, 0, 1]); b.grid([na, yy, nf], [ne - na, 0, 0], [0, rise, 0], [0, 0, -1]);
    a = na; c = nc; e = ne; f = nf; void y2;
  }
  b.m(inner.tex, inner.tint); b.grid([a, y + steps * rise, c], [e - a, 0, 0], [0, 0, f - c], dn, 0.8);
}
export function wallHoles(b: Builder, v0: number, v1: number, y0: number, y1: number, holes: { v0: number; v1: number; y0: number; y1: number }[], step = 0.75) {
  const hs = [...holes].sort((p, q) => p.v0 - q.v0); let cur = v0;
  const strip = (a: number, c: number) => { if (c - a > 1e-4) b.grid([0, y0, a], [0, 0, c - a], [0, y1 - y0, 0], [1, 0, 0], step); };
  const piece = (a: number, c: number, ya: number, yb: number) => { if (c - a > 1e-4 && yb - ya > 1e-4) b.grid([0, ya, a], [0, 0, c - a], [0, yb - ya, 0], [1, 0, 0], step); };
  for (let k = 0; k < hs.length;) {
    const { v0: a, v1: c } = hs[k], col = [];
    while (k < hs.length && hs[k].v0 === a && hs[k].v1 === c) col.push(hs[k++]);
    strip(cur, a); let y = y0;
    for (const h of col.sort((p, q) => p.y0 - q.y0)) { piece(a, c, y, h.y0); y = h.y1; }
    piece(a, c, y, y1); cur = c;
  }
  strip(cur, v1);
}
const arcPts = (cv: number, ys: number, r: number, N: number): [number, number][] => { const o: [number, number][] = []; for (let k = 0; k <= N; k++) { const t = Math.PI - (k / N) * Math.PI; o.push([cv + r * Math.cos(t), ys + r * Math.sin(t)]); } return o; };

export function archOpening(b: Builder, cv: number, yb: number, ow: number, ys: number, top: number, depth = 0.3, step = 0.75, fill = true) {
  const N = 8, pts = arcPts(cv, ys, ow, N);
  b.m("plaster", CREAM);
  for (let k = 0; k < N; k++) { const [v0, y0] = pts[k], [v1, y1] = pts[k + 1]; b.quad([0, y0, v0], [0, y1, v1], [0, top, v1], [0, top, v0], [1, 0, 0]); }
  if (yb > 0 && fill) b.grid([0, 0, cv - ow], [0, 0, 2 * ow], [0, yb, 0], [1, 0, 0], step);
  b.m("plaster", [0.9, 0.82, 0.68]);
  b.grid([0, yb, cv - ow], [-depth, 0, 0], [0, ys - yb, 0], [0, 0, 1]); b.grid([0, yb, cv + ow], [-depth, 0, 0], [0, ys - yb, 0], [0, 0, -1]);
  b.m(yb > 0 ? "plaster" : "stone", yb > 0 ? [0.9, 0.82, 0.68] : [0.8, 0.75, 0.7]); b.grid([-depth, yb, cv - ow], [depth, 0, 0], [0, 0, 2 * ow], [0, 1, 0]);
  b.m("plaster", [0.82, 0.74, 0.6]);
  for (let k = 0; k < N; k++) { const [v0, y0] = pts[k], [v1, y1] = pts[k + 1], mv = (v0 + v1) / 2 - cv, my = (y0 + y1) / 2 - ys, l = Math.hypot(mv, my); b.quad([0, y0, v0], [0, y1, v1], [-depth, y1, v1], [-depth, y0, v0], [0, -my / l, -mv / l]); }
  b.m("blackglass", [1, 1, 1], hash01(Math.round(b.W(0, cv)[0] * 3), Math.round(b.W(0, cv)[1] * 3)) < 0.75 ? 1 : 0);
  b.grid([-depth, yb, cv - ow], [0, 0, 2 * ow], [0, ys - yb, 0], [1, 0, 0]);
  for (let k = 0; k < N; k++) b.tri([-depth, ys, cv], [-depth, pts[k][1], pts[k][0]], [-depth, pts[k + 1][1], pts[k + 1][0]], [1, 0, 0]);
  b.m("flat", [0.55, 0.55, 0.53]);
  b.box(-depth + 0.02, yb, cv - 0.018, -depth + 0.07, ys + ow, cv + 0.018); b.box(-depth + 0.02, ys, cv - ow, -depth + 0.07, ys + 0.035, cv + ow);
  b.box(-depth + 0.02, yb + (ys - yb) * 0.45, cv - ow, -depth + 0.07, yb + (ys - yb) * 0.45 + 0.03, cv + ow);
  b.m("flat", C.gilt);
  b.box(0, yb, cv - ow - 0.09, 0.05, ys, cv - ow); b.box(0, yb, cv + ow, 0.05, ys, cv + ow + 0.09);
  const o = arcPts(cv, ys, ow + 0.09, N);
  for (let k = 0; k < N; k++) b.quad([0.05, pts[k][1], pts[k][0]], [0.05, pts[k + 1][1], pts[k + 1][0]], [0.05, o[k + 1][1], o[k + 1][0]], [0.05, o[k][1], o[k][0]], [1, 0, 0]);
  if (yb > 0) { b.m("flat", C.gilt); b.box(0, yb - 0.06, cv - ow - 0.09, 0.1, yb, cv + ow + 0.09); }
}
function skirting(b: Builder, v0: number, v1: number, h = 0.22) { b.m("wood", [0.45, 0.32, 0.22]); b.box(0, 0, v0, 0.05, h, v1, 0, "-y -v +v"); b.m("flat", C.gilt); b.box(0, h, v0, 0.06, h + 0.02, v1, 0, "-y -v +v"); }
function cornice(b: Builder, v0: number, v1: number, top: number, hgt: number) {
  b.m("plaster", [0.95, 0.88, 0.72]); b.box(0, top - hgt, v0, 0.1, top, v1, 0, "-v +v +y");
  b.box(0, top - hgt * 0.6, v0, 0.24, top, v1, 0, "-v +v +y"); b.m("flat", C.gilt); b.box(0, top - hgt - 0.03, v0, 0.12, top - hgt, v1, 0, "-v +v +y -y");
}

const hz = (...a: number[]) => hash01(...a);
function armUV(b: Builder, across: (v: number) => number) {
  const [x0, z0] = b.W(0, 0), [x1, z1] = b.W(1, 0), [x2, z2] = b.W(0, 1);
  const ex = x1 - x0, ez = z1 - z0, fx = x2 - x0, fz = z2 - z0;
  b.uvf = (x, _y, z) => [(x - x0) * ex + (z - z0) * ez, across((x - x0) * fx + (z - z0) * fz)];
}
const range = (s: number, a: number, c: number): [number, number] => (s > 0 ? [a, c] : [-c, -a]);

function galleryWall(b: Builder, s: number, u0: number, n: number, first: boolean, last: boolean, out: boolean, electric: boolean, g: number, paint: boolean) {
  const cu = u0 + 2, { H, BEAM } = GAL, top = H - BEAM, ow = 0.85;
  b.push(cu, s * GAL.hw, s > 0 ? 3 : 1);
  const win = n % 2 === 0, yb = win ? 0.95 : 0;
  archOpening(b, 0, yb, ow, 2.75, H, 0.3);
  const c0 = first ? -2 : -1.775, c1 = last ? 2 : 1.775;
  const w0 = first ? -2 : -1.75, w1 = last ? 2 : 1.75;
  b.m("plaster", CREAM);
  const [la, lb] = range(s, w0, -ow), [ra, rb] = range(s, ow, w1);
  const L = Math.min(la, ra), Rr = Math.max(lb, rb); void L; void Rr;
  b.grid([0, 0, -2], [0, 0, 2 - ow], [0, H, 0], [1, 0, 0], 0.75); b.grid([0, 0, ow], [0, 0, 2 - ow], [0, H, 0], [1, 0, 0], 0.75);
  void la; void lb; void ra; void rb; void w0; void w1;
  b.m("flat", C.gilt);
  for (const m of [-1, 1]) { const a = m * 1.1, c = m * 1.62, v0 = Math.min(a, c), v1 = Math.max(a, c); if (!((m < 0 && first && false))) { b.box(0.0, 0.34, v0, 0.03, 0.4, v1, 0, "-u -y -v +v"); b.box(0, 0.86, v0, 0.03, 0.92, v1, 0, "-u -y -v +v"); b.box(0, 0.4, v0, 0.03, 0.86, v0 + 0.05, 0, "-u -v +v -y +y"); b.box(0, 0.4, v1 - 0.05, 0.03, 0.86, v1, 0, "-u -v +v -y +y"); } }
  skirting(b, -2, -ow - 0.09, 0.22); skirting(b, ow + 0.09, 2, 0.22);
  if (win) { b.m("wood", [0.45, 0.32, 0.22]); b.box(0, 0, -ow - 0.09, 0.05, 0.22, ow + 0.09, 0, "-y -v +v"); }
  const [cl, ch] = range(s, c0, c1); cornice(b, Math.min(cl, ch), Math.max(cl, ch), H, 0.26);
  if (!first) { pilaster(b, -2 * s, top, 0.5); }
  if (!last && false) pilaster(b, 2 * s, top, 0.5);
  b.push(0, 1.4, 0); sconce(b, 2.3, g, electric, out); b.pop();
  if (paint) { b.push(0, -1.4, 0); painting(b, 0.5, 0.65, 1.45); b.pop(); }
  b.pop();
}
export function galleryBay(b: Builder, u0: number, n: number, seed: number, first: boolean, last: boolean) {
  const hw = GAL.hw, H = GAL.H, u1 = u0 + 4, cu = u0 + 2, top = H - GAL.BEAM;
  b.solid(u0, hw, u1, hw + 0.6); b.solid(u0, -hw - 0.6, u1, -hw);
  b.m("carpetG", [1, 0.95, 0.9]); b.grid([u0, 0, -2.4], [4, 0, 0], [0, 0, 4.8], [0, 1, 0], 0.5);
  for (const s of [-1, 1]) { b.m("carpetB", [1, 0.95, 0.9]); armUV(b, (v) => (Math.abs(v) - 2.4) * 1.5); b.grid([u0, 0, s > 0 ? 2.4 : -3], [4, 0, 0], [0, 0, 0.6], [0, 1, 0], 0.5); b.uvf = null; }
  const uA = first ? u0 : u0 + 0.225, uB = last ? u1 : u1 - 0.225;
  if (!last) { b.m("plaster", [0.9, 0.82, 0.68]); b.box(u1 - 0.225, top, -hw, u1 + 0.225, H, hw, 1.0, "+y"); b.m("flat", C.gilt); b.box(u1 - 0.05, top - 0.012, -hw + 0.1, u1 + 0.05, top, hw - 0.1, 0, "+y -u +u -v +v"); }
  ceilFrame(b, uA, -hw + 0.24, uB, hw - 0.24, H, 2, 0.3, 0.1, { tex: "flat", tint: [0.78, 0.6, 0.28] }, { tex: "plaster", tint: [0.85, 0.76, 0.6] });
  if (n % 2 === 0) chandelier(b, cu, 2.95, 0, H + 0.2, 8, 0.5, hz(seed, n, 9) < 0.5 ? 1 : 2, 3.0, 10, false);
  const odd = hz(seed, n, 77) < 0.03;
  for (const s of [-1, 1]) galleryWall(b, s, u0, n, first, last, odd && s === 1, hz(seed, n, s, 5) < 0.2, 1 + ((n * 2 + (s > 0 ? 1 : 0)) % 4), (n + (s > 0 ? 1 : 0)) % 3 === 0);
  if (n % 3 === 0) {
    const s = Math.floor(n / 3) % 2 === 0 ? -1 : 1, tv = s * (hw - 1.3);
    table(b, cu, tv); candelabra(b, cu, 0.72, tv, 3 + (n % 2), 3 + (n % 3), !(hz(seed, n, 3) < 0.02));
    goblet(b, cu + 0.18, 0.72, tv + 0.1); goblet(b, cu - 0.2, 0.72, tv - 0.05);
    const turn = hz(seed, n, 91) < 0.06 ? 1.7 : 0;
    chair(b, cu - 0.68, tv, 0 + turn); chair(b, cu + 0.68, tv, Math.PI);
  }
  if (n % 4 === 1) { const s = Math.floor(n / 4) % 2 === 0 ? 1 : -1; palm(b, cu + (n % 3 === 0 ? -1.4 : 1.3), s * (hw - 0.95), 1.0, n); }
  void top;
}

interface Style { wall: V3; panel: TexId; panelTint: V3; carpet: TexId; carpetTint: V3; doorTint: V3; panels: boolean; lamps: "candle" | "bulb" }
const STYLES: Record<NarrowKind, Style> = {
  guest: { wall: CREAM, panel: "damask", panelTint: [1, 0.9, 0.9], carpet: "carpetL", carpetTint: [1, 0.92, 0.88], doorTint: [0.42, 0.28, 0.2], panels: true, lamps: "candle" },
  walnut: { wall: [0.72, 0.66, 0.5], panel: "wood", panelTint: [0.5, 0.33, 0.2], carpet: "carpetN", carpetTint: [0.16, 0.42, 0.24], doorTint: [0.3, 0.18, 0.12], panels: true, lamps: "candle" },
  sage: { wall: [0.72, 0.84, 0.74], panel: "damaskN", panelTint: [0.28, 0.4, 0.66], carpet: "carpetN", carpetTint: [0.2, 0.3, 0.6], doorTint: [0.75, 0.68, 0.52], panels: true, lamps: "candle" },
  service: { wall: [0.95, 0.96, 0.92], panel: "stone", panelTint: [0.8, 0.85, 0.82], carpet: "concrete", carpetTint: [0.85, 0.82, 0.76], doorTint: [0.34, 0.4, 0.42], panels: false, lamps: "bulb" },
};
function guestWall(b: Builder, st: Style, s: number, u0: number, n: number, first: boolean, last: boolean, seed: number, ajar: boolean, electric: boolean, out: boolean, g: number) {
  const cu = u0 + 2, { H, BEAM } = GST, top = H - BEAM, hasDoor = (n % 2 === 0) === (s < 0);
  b.push(cu, s * GST.hw, s > 0 ? 3 : 1);
  b.m("plaster", st.wall); b.grid([0, 0, -2], [0, 0, 4], [0, H, 0], [1, 0, 0], 0.75);
  if (hasDoor) { const [dv] = range(s, 0.75, 0.75); skirting(b, -2, dv - 0.6, 0.2); skirting(b, dv + 0.6, 2, 0.2); } else skirting(b, -2, 2, 0.2);
  const c0 = first ? -2 : -1.85, c1 = last ? 2 : 1.85; const [cl, ch] = range(s, c0, c1); cornice(b, Math.min(cl, ch), Math.max(cl, ch), H, 0.3);
  const panel = (a: number, c: number) => {
    const [v0, v1] = range(s, a, c);
    if (!st.panels) { b.m(st.panel, st.panelTint); b.box(0, 0.22, v0 - 0.2, 0.012, 1.3, v1 + 0.2, 0, "-u"); return; }
    b.m("flat", C.gilt);
    b.box(0, 0.4, v0 - 0.05, 0.06, 0.46, v1 + 0.05, 0, "-u -y -v +v"); b.box(0, 2.54, v0 - 0.05, 0.06, 2.6, v1 + 0.05, 0, "-u -y -v +v");
    b.box(0, 0.46, v0 - 0.05, 0.06, 2.54, v0, 0, "-u -v +v -y +y"); b.box(0, 0.46, v1, 0.06, 2.54, v1 + 0.05, 0, "-u -v +v -y +y");
    b.m(st.panel, st.panelTint); b.grid([0.03, 0.46, v0], [0, 0, v1 - v0], [0, 2.08, 0], [1, 0, 0], 0.7);
  };
  panel(-1.6, -0.4);
  if (hasDoor && hash01(seed, n, s, 12) < 0.18) b.emitter(-0.6, 1.5, 0.75 * s, "party");
  if (hasDoor) { const dn = 100 + (hash01(seed, n, s, 4) * 880 | 0); const [dv] = range(s, 0.75, 0.75); door(b, 1.0, 2.2, dv, dn, ajar, st.doorTint); roomDoor(b, dv, dn); }
  else {
    const [t] = range(s, 0.8, 0.8), pick = (hash01(seed, n, s, 21) * 9) | 0;
    if (pick === 0) at(b, 0, t, 0, () => clock(b));
    else if (pick === 1) { table(b, 0.3, t, 0.25, 0.7); vase(b, 0.3, 0.7, t, true, n + seed); }
    else if (pick === 2) suitcases(b, 0.36, t, 1 + (n % 3), n + (seed % 13));
    else if (pick === 3) chair(b, 0.32, t, 0);
    else if (pick === 4 && st.lamps === "bulb") { b.push(0.3, t, 1); trolley(b, 0, 0); b.pop(); }
    else if (pick === 5) { panel(0.1, 1.3); b.push(0.07, t, 0); painting(b, 0.5, 0.65, 1.3); b.pop(); }
    else panel(0.1, 1.3);
  }
  if (st.lamps === "bulb") { b.m("lagged", [0.85, 0.8, 0.7]); b.tube([0.16, 2.45, -2], [0.16, 2.45, 2], 0.06, 7); b.m("flat", C.iron); b.tube([0.1, 2.3, -2], [0.1, 2.3, 2], 0.025, 6); }
  else if (!first) corbel(b, -2 * s, top, 0.5, 0.36);
  b.push(0.04, range(s, -1.0, -1.0)[0], 0); sconce(b, 1.95, g, electric || st.lamps === "bulb", out); b.pop();
  b.pop();
}
export function guestBay(b: Builder, u0: number, n: number, seed: number, first: boolean, last: boolean, kind: NarrowKind) {
  const hw = GST.hw, H = GST.H, u1 = u0 + 4, cu = u0 + 2, top = H - GST.BEAM, st = STYLES[kind];
  b.solid(u0, hw, u1, hw + 0.5); b.solid(u0, -hw - 0.5, u1, -hw);
  b.m(st.carpet, st.carpetTint); b.grid([u0, 0, -hw], [4, 0, 0], [0, 0, 2 * hw], [0, 1, 0], 0.5);
  const uA = first ? u0 : u0 + 0.2, uB = last ? u1 : u1 - 0.2;
  if (!last) { b.m("plaster", [0.92, 0.85, 0.7]); b.box(u1 - 0.2, top, -hw, u1 + 0.2, H, hw, 1.0, "+y"); b.m("flat", C.gilt); b.box(u1 - 0.04, top - 0.012, -hw + 0.1, u1 + 0.04, top, hw - 0.1, 0, "+y -u +u -v +v"); }
  ceilFrame(b, uA, -hw + 0.24, uB, hw - 0.24, H, 1, 0.25, 0.08, { tex: "flat", tint: [0.74, 0.58, 0.28] }, { tex: "plaster", tint: [0.82, 0.74, 0.58] });
  if (n % 2 === 1 && st.lamps === "candle") chandelier(b, cu, 2.1, 0, H + 0.08, 6, 0.26, 1 + (n % 3), 2.0, 7.5, false);
  const ajarBay = hz(seed, n, 31) < 0.05;
  for (const s of [-1, 1]) guestWall(b, st, s, u0, n, first, last, seed, ajarBay && s === 1, hz(seed, n, s, 6) < 0.2, hz(seed, n, s, 8) < 0.02, 1 + ((n + (s > 0 ? 2 : 0)) % 4));
}
function wideBay(b: Builder, kind: Exclude<WideKind, "gallery">, u0: number, n: number, seed: number, first: boolean, last: boolean) {
  const hw = GAL.hw, H = GAL.H, u1 = u0 + 4, cu = u0 + 2, top = H - GAL.BEAM;
  b.solid(u0, hw, u1, hw + 0.6); b.solid(u0, -hw - 0.6, u1, -hw);
  const wall: V3 = kind === "arcade" ? [0.82, 0.86, 0.92] : kind === "portrait" ? [0.92, 0.62, 0.55] : [0.7, 0.62, 0.45];
  if (kind === "arcade") { b.m("stone", [1.05, 1.0, 0.95]); b.grid([u0, 0, -hw], [4, 0, 0], [0, 0, 2 * hw], [0, 1, 0], 0.5); b.m("carpetN", [0.45, 0.08, 0.1]); b.grid([u0, 0.004, -1.2], [4, 0, 0], [0, 0, 2.4], [0, 1, 0], 0.5); }
  else { b.m("carpetN", kind === "portrait" ? [0.14, 0.24, 0.55] : [0.12, 0.38, 0.24]); b.grid([u0, 0, -hw], [4, 0, 0], [0, 0, 2 * hw], [0, 1, 0], 0.5); }
  const uA = first ? u0 : u0 + 0.225, uB = last ? u1 : u1 - 0.225;
  if (!last) { b.m(kind === "library" ? "timber" : "plaster", [0.9, 0.82, 0.68]); b.box(u1 - 0.225, top, -hw, u1 + 0.225, H, hw, 1.0, "+y"); }
  ceilFrame(b, uA, -hw + 0.24, uB, hw - 0.24, H, 2, 0.3, 0.1, { tex: "flat", tint: [0.78, 0.6, 0.28] }, { tex: kind === "library" ? "timber" : "plaster", tint: [0.85, 0.76, 0.6] });
  if (n % 2 === 0) chandelier(b, cu, 2.95, 0, H + 0.2, 8, 0.5, 1 + (n % 3), 3.0, 10, false);
  for (const s of [-1, 1]) {
    b.push(cu, s * hw, s > 0 ? 3 : 1);
    const g = 1 + ((n * 2 + (s > 0 ? 1 : 0)) % 4), c0 = first ? -2 : -1.775, c1 = last ? 2 : 1.775, [cl, ch] = range(s, c0, c1);
    if (kind === "arcade") {
      archOpening(b, 0, 0.6, 1.25, 2.6, H, 0.35);
      b.m("plaster", wall); b.grid([0, 0, -2], [0, 0, 0.75], [0, H, 0], [1, 0, 0], 0.75); b.grid([0, 0, 1.25], [0, 0, 0.75], [0, H, 0], [1, 0, 0], 0.75);
      skirting(b, -2, 2, 0.24);
      if (!first) { pilaster(b, -2 * s, top, 0.55, "redmarble"); b.push(0.17, -2 * s, 0); sconce(b, 2.2, g, false); b.pop(); }
    } else {
      b.m("plaster", wall); b.grid([0, 0, -2], [0, 0, 4], [0, H, 0], [1, 0, 0], 0.75);
      const doorBay = (n + (s > 0 ? 2 : 0)) % 4 === 1;
      if (doorBay) { skirting(b, -2, -0.7, 0.24); skirting(b, 0.7, 2, 0.24); } else skirting(b, -2, 2, 0.24);
      if (!first) pilaster(b, -2 * s, top, 0.5);
      if (doorBay) { const dn = 100 + (hz(seed, n, s, 4) * 880 | 0); door(b, 1.2, 2.5, 0, dn, false, [0.36, 0.2, 0.13]); roomDoor(b, 0, dn); b.push(0, 1.35, 0); sconce(b, 2.2, g, false); b.pop(); }
      else if (kind === "portrait") {
        b.push(0, -0.85, 0); painting(b, 1.1, 1.5, 1.1); b.pop(); b.push(0, 0.85, 0); painting(b, 0.75, 1.0, 1.35); b.pop();
        b.push(0, 0, 0); sconce(b, 2.95, g, false); b.pop();
        if ((n + s) % 3 === 0) bench(b, 1.6, [0.5, 0.1, 0.1]);
      } else {
        bookcase(b, 3.0, 3.3, seed + n * 7 + s);
        b.push(0.02, 1.7 * s, 0); sconce(b, 2.4, g, false); b.pop();
      }
    }
    cornice(b, Math.min(cl, ch), Math.max(cl, ch), H, 0.26);
    b.pop();
  }
  if (kind === "library" && n % 3 === 2) { const sd = n % 2 ? 1 : -1; at(b, cu, sd * (hw - 1.35), sd > 0 ? 3 : 1, () => { b.push(-0.4, 0, 0); desk(b, 2); b.pop(); }); }
  if (kind === "arcade" && n % 3 === 1) { palm(b, cu, (n % 2 ? 1 : -1) * (hw - 0.85), 1.2, n + seed); }
  if (kind === "portrait" && n % 5 === 3) { table(b, cu, hw - 1.4, 0.4, 0.75); vase(b, cu, 0.75, hw - 1.4, true, n); }
}
export function armParts(spec: ArmSpec): PartFn[] {
  const span = 64 - spec.a0 - spec.a1, nb = Math.floor(span / 4), gap = span - nb * 4, out: PartFn[] = [];
  if (gap > 0) out.push((b) => {
    b.frame(spec.ox, spec.oz, spec.d);
    const wide = isWide(spec.kind), hw = wide ? GAL.hw : GST.hw, H = wide ? GAL.H : GST.H, u0 = spec.a0 + nb * 4;
    b.solid(u0, hw, u0 + gap, hw + 0.5); b.solid(u0, -hw - 0.5, u0 + gap, -hw);
    b.m("carpetN", [0.5, 0.1, 0.12]); b.grid([u0, 0, -hw], [gap, 0, 0], [0, 0, 2 * hw], [0, 1, 0], 0.5);
    b.m("plaster", [0.82, 0.74, 0.58]); b.grid([u0, H, -hw], [gap, 0, 0], [0, 0, 2 * hw], [0, -1, 0], 0.5);
    for (const s of [-1, 1]) { b.m("plaster", CREAM); b.grid([u0, 0, s * hw], [gap, 0, 0], [0, H, 0], [0, 0, -s], 0.5); b.m("wood", [0.45, 0.32, 0.22]); b.box(u0, 0, s > 0 ? hw - 0.05 : -hw, u0 + gap, 0.25, s > 0 ? hw : -hw + 0.05); }
  });
  for (let k0 = 0; k0 < nb; k0 += 3) out.push((b) => {
    b.frame(spec.ox, spec.oz, spec.d);
    for (let k = k0; k < Math.min(nb, k0 + 3); k++) { const u0 = spec.a0 + 4 * k; const f = k === 0, l = k === nb - 1; if (spec.kind === "gallery") galleryBay(b, u0, k, spec.seed, f, l); else if (isWide(spec.kind)) wideBay(b, spec.kind as Exclude<WideKind, "gallery">, u0, k, spec.seed, f, l); else guestBay(b, u0, k, spec.seed, f, l, spec.kind as NarrowKind); }
  });
  return out;
}
void darkWindow; void washstand;
