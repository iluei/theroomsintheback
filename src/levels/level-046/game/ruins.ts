// Ruin plans for Level 46: rammed-earth walls as exact column data (shared by the mesher and by collision), rooms, props, pickups.
import { RNG, clamp, hash32, vnoise, type RuinKind, type Site } from "./core";

export const SPRING: [number, number] = [30, 1];
export const SPRING_R = 3.2;
export const PA_AT: [number, number] = [-7.5, 3.5];
export const TOWER = { x: -18.8, z: 11.8, half: 1.5, h: 7.6 };
export const BASE_SOLIDS: [number, number, number, number][] = [
  [-20.1, 10.5, 0.18, 7.6], [-20.1, 13.1, 0.18, 7.6], [-17.5, 10.5, 0.18, 7.6], [-17.5, 13.1, 0.18, 7.6],
  [-19.8, 0.6, 1.0, 1.7], [-19.8, 3.0, 1.0, 1.1], [-17.8, 0.4, 0.7, 0.8], [18.8, -0.6, 1.0, 1.7], [16.8, -0.4, 0.7, 0.8], [-19.6, -8, 1.0, 1.7], [-17.4, -10.5, 1.0, 1.1], [18.5, -9, 1.0, 1.7],
  [-0.6, -9.6, 0.5, 0.95], [0, -9.6, 0.5, 0.95], [0.6, -9.6, 0.5, 0.95],
  [-6.4, -9.8, 0.7, 1.0], [-6.4, -7.6, 0.7, 1.0], [6.4, -9.8, 0.7, 1.0], [6.4, -7.4, 0.55, 2.0], [-6.5, -5.3, 0.7, 1.0],
  [PA_AT[0], PA_AT[1], 0.25, 6], [4.6, 13.9, 0.8, 0.7], [19.4, 8, 0.8, 0.7], [7.2, 0.9, 0.9, 0.9], [SPRING[0], SPRING[1], SPRING_R + 0.2, 0.8], [27, 6, 0.7, 1.2],
];

export const DU = 0.12;
export interface Opening { kind: "door" | "window" | "slit" | "holes" | "niche"; u: number; w: number; y: number; h: number; n?: number; layer?: number }
export interface WallSpec {
  id: number; axis: "x" | "z"; a: number; b: number; c: number; t: number; ground: number; base: number; H: number; broken: number;
  flatTop: boolean; smooth: boolean; repair: boolean; layers: number; openings: Opening[]; seed: number; taperA: boolean; taperB: boolean;
  cols?: WallCols; roofed?: boolean;
}
export interface WallCols { n: number; du: number; layers: number[][][] }
export interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface Aabb { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }
export type Col3 = [number, number, number];
export type Prim =
  | { k: "box"; x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number; tx?: number; tz?: number; col: Col3; sup?: Aabb[]; solid?: boolean; wall?: boolean }
  | { k: "cyl"; x: number; y: number; z: number; r0: number; r1: number; h: number; col: Col3; seg?: number; solid?: boolean; sup?: Aabb[]; glow?: boolean };
export interface Circle { x: number; z: number; r: number; y0: number; y1: number }
export interface Plate { x: number; y: number; z: number; nx: number; nz: number; w: number; h: number; kind: number }
export interface Tent { x: number; z: number; yaw: number; w: number; l: number; h: number; col: Col3 }
export interface ItemSpawn { id: string; key: string; x: number; y: number; z: number }
export interface Rock { x: number; y: number; z: number; rx: number; ry: number; rz: number; seed: number }
export interface RuinPlan {
  rocks?: Rock[];
  site: Site; kind: RuinKind; walls: WallSpec[]; rooms: Rect[]; enclosure: Rect; prims: Prim[]; circles: Circle[]; plates: Plate[]; tents: Tent[];
  items: ItemSpawn[]; fire?: { x: number; z: number }; flag?: { x: number; z: number; h: number }; barrels: { x: number; z: number }[];
  doors: { x: number; z: number; nx: number; nz: number }[]; start: [number, number]; sanctum?: Rect; courtyard?: Rect;
}

const n1 = (u: number, s: number, k: number) => vnoise(u * k, s * 0.137, s);
function topAt(w: WallSpec, u: number): number {
  let top = w.ground + w.H;
  if (!w.flatTop) {
    const s = w.seed;
    const drop = w.broken * (2.2 * n1(u, s + 1, 0.33) + 2.0 * Math.max(0, n1(u, s + 2, 1.1) - 0.5) * 2 + 0.25 * n1(u, s + 3, 3.3));
    top -= drop;
    if (w.taperA) top -= Math.max(0, 1.6 - (u - w.a)) * 1.2;
    if (w.taperB) top -= Math.max(0, 1.6 - (w.b - u)) * 1.2;
    top = Math.max(top, w.ground + 0.45 + 0.3 * n1(u, s + 4, 1.7));
  }
  for (const o of w.openings) {
    const d = Math.abs(u - o.u);
    if (o.kind === "door" && d < o.w / 2 + 0.3) top = Math.max(top, w.ground + o.h + 0.4);
    else if ((o.kind === "window" || o.kind === "slit") && d < o.w / 2 + 0.2) top = Math.max(top, w.ground + o.y + o.h + 0.3);
    else if (o.kind === "holes" && d < (o.n ?? 4) * 0.21 + 0.2) top = Math.max(top, w.ground + o.y + 0.5);
    else if (o.kind === "niche" && d < o.w / 2 + 0.2) top = Math.max(top, w.ground + o.y + o.h + 0.4);
  }
  return top;
}
function cutAt(o: Opening, w: WallSpec, u: number): [number, number] | null {
  const d = u - o.u, g = w.ground;
  if (o.kind === "door") {
    const ad = Math.abs(d);
    if (ad >= o.w / 2) return null;
    const sy = o.h - 0.866 * o.w;
    return [w.base - 1, g + sy + Math.sqrt(Math.max(0, o.w * o.w - (ad + o.w / 2) ** 2))];
  }
  if (o.kind === "holes") {
    const n = o.n ?? 4;
    for (let k = 0; k < n; k++) if (Math.abs(u - (o.u + (k - (n - 1) / 2) * 0.42)) < 0.07) return [g + o.y, g + o.y + 0.14];
    return null;
  }
  if (o.kind === "niche") {
    const ad = Math.abs(d);
    if (ad >= o.w / 2) return null;
    return [g + o.y, g + o.y + o.h - o.w / 2 + Math.sqrt(Math.max(0, (o.w / 2) ** 2 - ad * ad))];
  }
  return Math.abs(d) < o.w / 2 ? [g + o.y, g + o.y + o.h] : null;
}
function subtract(iv: number[], c0: number, c1: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < iv.length; i += 2) {
    const a = iv[i], b = iv[i + 1];
    if (c1 <= a || c0 >= b) { out.push(a, b); continue; }
    if (c0 > a + 1e-4) out.push(a, c0);
    if (c1 < b - 1e-4) out.push(c1, b);
  }
  return out;
}
export function wallCols(w: WallSpec): WallCols {
  if (w.cols) return w.cols;
  const len = w.b - w.a, n = Math.max(1, Math.round(len / DU)), du = len / n;
  const layers: number[][][] = Array.from({ length: w.layers }, () => []);
  for (let i = 0; i < n; i++) {
    const u = w.a + (i + 0.5) * du, top = topAt(w, u);
    for (let l = 0; l < w.layers; l++) {
      let iv = [w.base, top];
      for (const o of w.openings) {
        if (o.kind === "niche" && o.layer !== l) continue;
        const c = cutAt(o, w, u);
        if (c) iv = subtract(iv, c[0], c[1]);
      }
      layers[l].push(iv);
    }
  }
  w.cols = { n, du, layers };
  return w.cols;
}
export const wallRect = (w: WallSpec): Rect => w.axis === "x" ? { x0: w.a, x1: w.b, z0: w.c - w.t / 2, z1: w.c + w.t / 2 } : { x0: w.c - w.t / 2, x1: w.c + w.t / 2, z0: w.a, z1: w.b };
export function wallBlocks(w: WallSpec, x: number, z: number, r: number, y0: number, y1: number): boolean {
  const R = wallRect(w), cx = clamp(x, R.x0, R.x1), cz = clamp(z, R.z0, R.z1);
  if ((x - cx) ** 2 + (z - cz) ** 2 >= r * r) return false;
  const cols = wallCols(w), along = w.axis === "x" ? x : z;
  const i0 = clamp(Math.floor((along - r - w.a) / cols.du), 0, cols.n - 1), i1 = clamp(Math.floor((along + r - w.a) / cols.du), 0, cols.n - 1);
  for (let i = i0; i <= i1; i++) for (const L of cols.layers) {
    const iv = L[i];
    for (let k = 0; k < iv.length; k += 2) if (iv[k + 1] > y0 && iv[k] < y1) return true;
  }
  return false;
}

export class Tr {
  constructor(public k: number, public mx: boolean, public ox: number, public oz: number) {}
  p(x: number, z: number): [number, number] {
    if (this.mx) x = -x;
    let a = x, b = z;
    for (let i = 0; i < this.k; i++) { const t = a; a = -b; b = t; }
    return [a + this.ox, b + this.oz];
  }
  rect(x0: number, z0: number, x1: number, z1: number): Rect {
    const p = this.p(x0, z0), q = this.p(x1, z1);
    return { x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), z0: Math.min(p[1], q[1]), z1: Math.max(p[1], q[1]) };
  }
}

export const BRICK: Col3 = [0.47, 0.2, 0.1];
const rubbleCol = (r: RNG): Col3 => { const k = r.range(0.82, 1.12); return [0.62 * k, 0.29 * k, 0.15 * k]; };

interface WOpt { broken?: number; flat?: boolean; smooth?: boolean; repair?: boolean; layers?: number; taperA?: boolean; taperB?: boolean; open?: Opening[]; roofed?: boolean }

export function planRuin(site: Site, ground: (x: number, z: number) => number): RuinPlan {
  const kind = site.kind!, rng = new RNG(hash32(site.seed, 77));
  const k = site.yaw, mx = (site.seed & 1) === 1;
  const T = new Tr(k, mx, site.x, site.z);
  const g = site.h;
  const plan: RuinPlan = { site, kind, walls: [], rooms: [], enclosure: { x0: 0, z0: 0, x1: 0, z1: 0 }, prims: [], circles: [], plates: [], tents: [], items: [], barrels: [], doors: [], start: [site.x, site.z] };
  let wid = 0;
  const W = (axis: "x" | "z", a: number, b: number, c: number, t: number, H: number, o: WOpt = {}) => {
    const P = axis === "x" ? T.p(a, c) : T.p(c, a), Q = axis === "x" ? T.p(b, c) : T.p(c, b);
    const wax: "x" | "z" = Math.abs(P[0] - Q[0]) > Math.abs(P[1] - Q[1]) ? "x" : "z";
    const pa = wax === "x" ? P[0] : P[1], pb = wax === "x" ? Q[0] : Q[1], swap = pa > pb;
    const openings: Opening[] = (o.open ?? []).map((op) => {
      const q = axis === "x" ? T.p(op.u, c) : T.p(c, op.u);
      const out: Opening = { ...op, u: wax === "x" ? q[0] : q[1] };
      if (op.kind === "niche") {
        const f = op.layer ?? 1, qf = axis === "x" ? T.p(op.u, c + f) : T.p(c + f, op.u), perp = wax === "x" ? qf[1] - (wax === "x" ? q[1] : q[0]) : qf[0] - q[0];
        out.layer = perp < 0 ? 0 : 1;
      }
      return out;
    });
    const w: WallSpec = {
      id: wid++, axis: wax, a: Math.min(pa, pb), b: Math.max(pa, pb), c: wax === "x" ? P[1] : P[0], t, ground: g, base: g - 0.5, H, broken: o.broken ?? 0.5,
      flatTop: !!o.flat, smooth: !!o.smooth, repair: !!o.repair, layers: o.layers ?? 1, openings, seed: hash32(site.seed, wid, 5),
      taperA: swap ? !!o.taperB : !!o.taperA, taperB: swap ? !!o.taperA : !!o.taperB, roofed: o.roofed,
    };
    plan.walls.push(w);
    return w;
  };
  const R = (x0: number, z0: number, x1: number, z1: number) => T.rect(x0, z0, x1, z1);
  const door = (u: number, w = 1.6, h = 3.1): Opening => ({ kind: "door", u, w, y: 0, h });
  const win = (u: number, y = 2.0, w = 0.55, h = 0.55): Opening => ({ kind: "window", u, w, y, h });
  const slit = (u: number, y = 1.6): Opening => ({ kind: "slit", u, w: 0.17, y, h: 0.95 });
  const holes = (u: number, y = 3.0, n = 5): Opening => ({ kind: "holes", u, w: 0, y, h: 0.14, n });
  const doorAt = (lx: number, lz: number, nx: number, nz: number) => { const p = T.p(lx, lz), q = T.p(lx + nx, lz + nz); const dx = q[0] - p[0], dz = q[1] - p[1]; plan.doors.push({ x: p[0], z: p[1], nx: dx, nz: dz }); };

  if (kind === "rock") {
    plan.rocks = [];
    const g = ground(site.x, site.z), tall = rng.range(0.7, 1.25), n = rng.int(6, 8);
    const add = (x: number, z: number, y: number, rx: number, ry: number, rz: number) => plan.rocks!.push({ x, z, y, rx, ry, rz, seed: rng.int(1, 99999) });
    const step = 280 / (n - 1);
    for (let i = 0; i < n; i++) {
      const a = (40 + i * step + (i > 0 && i < n - 1 ? rng.range(-6, 6) : 0)) * Math.PI / 180, d = 4.2 + rng.range(-0.1, 0.5);
      const [x, z] = T.p(Math.sin(a) * d, Math.cos(a) * d), r = rng.range(1.6, 1.9), h = rng.range(1.6, 3.2) * tall, y = ground(x, z) + h * 0.45;
      add(x, z, y, r, h, r * rng.range(0.85, 1.1));
      plan.circles.push({ x, z, r: r * 0.85, y0: ground(x, z) - 1, y1: y + h * 0.8 });
      if (rng.chance(0.35)) add(x + rng.range(-0.5, 0.5), z + rng.range(-0.5, 0.5), y + h * 0.9, r * 0.6, r * rng.range(0.45, 0.8), r * 0.65);
      for (let k = rng.int(0, 3); k > 0; k--) {
        const [px, pz] = T.p(Math.sin(a) * (d + rng.range(1.8, 3.4)) + rng.range(-0.6, 0.6), Math.cos(a) * (d + rng.range(1.8, 3.4))), s = rng.range(0.25, 0.8);
        add(px, pz, ground(px, pz) + s * 0.2, s * rng.range(0.9, 1.5), s * 0.7, s);
        if (s > 0.5) plan.circles.push({ x: px, z: pz, r: s * 0.8, y0: ground(px, pz) - 1, y1: ground(px, pz) + s });
      }
    }
    const [cx, cz] = T.p(rng.range(-0.8, 0.8), rng.range(-1.1, -0.3));
    add(cx, cz, g + 3.9 + rng.range(0, 0.4), rng.range(4.2, 5.0), rng.range(1.0, 1.35), rng.range(3.6, 4.5));
    plan.rooms.push(R(-2.3, -2.3, 2.3, 2.3));
    plan.enclosure = R(-6.5, -6.5, 6.5, 6.5);
    doorAt(0, 4.2, 0, 1);
    plan.start = T.p(0, 9);
  } else if (kind === "shell") {
    const Ht = rng.range(4.0, 4.6);
    W("x", -3.7, 3.7, -3.85, 0.7, Ht, { broken: 0.55, open: [win(-1.4, 2.2), holes(1.4, 3.1, 4)] });
    const du = rng.range(-0.8, 0.8);
    W("x", -3.7, 3.7, 3.85, 0.7, Ht + 0.2, { broken: 0.45, taperB: rng.chance(0.4), open: [door(du), slit(du + 2.5), slit(-2.6)] });
    W("z", -3.5, 3.5, -3.35, 0.7, Ht - 0.2, { broken: 0.6, open: [win(1.0, 2.1, 0.5, 0.5), slit(-1.5, 1.7)] });
    W("z", -3.5, 3.5, 3.35, 0.7, Ht - 0.6, { broken: 1.15, taperA: true, open: [win(-0.5, 2.0)] });
    plan.rooms.push(R(-3.0, -3.5, 3.0, 3.5));
    plan.enclosure = R(-3.75, -3.9, 3.75, 3.9);
    doorAt(du, 3.85, 0, 1);
    plan.start = T.p(0, 7);
    if (rng.chance(0.7)) W("x", 6, 9.4, rng.range(-1, 2), 0.6, 2.6, { broken: 1.4, taperA: true, taperB: true });
  } else if (kind === "court") {
    const Ht = rng.range(3.4, 4.0);
    W("x", -10.4, 10.4, -7.6, 0.8, Ht, { broken: 0.9, open: [win(-6, 2.2), holes(4, 2.9, 5), win(8.0, 2.1)] });
    const gu = rng.range(-3, 3);
    W("x", -10.4, 10.4, 7.6, 0.8, Ht + 0.3, { broken: 0.8, taperA: true, open: [door(gu, 1.8, 3.2), slit(gu + 4), slit(gu - 4.5)] });
    W("z", -7.2, 7.2, -10, 0.8, Ht, { broken: 0.75, open: [win(-3.5, 2.0), slit(3.5)] });
    const eu = rng.range(-2.5, 2.5);
    W("z", -7.2, 7.2, 10, 0.8, Ht - 0.2, { broken: 1.0, taperB: true, open: [door(eu, 1.7, 3.1), win(5.2, 2.0)] });
    W("z", -7.2, -0.7, -3.4, 0.6, Ht - 0.5, { broken: 0.7, open: [door(-4.0, 1.5, 3.0)] });
    W("x", -9.6, -3.7, -0.4, 0.6, Ht - 0.8, { broken: 0.8, open: [win(-6.7, 2.0)] });
    for (const [px, pz] of [[2.5, -2.2], [6.2, -2.0], [2.2, 2.6]] as [number, number][]) W("x", px - 0.4, px + 0.4, pz, 0.8, rng.range(2.0, 3.3), { broken: 1.2 });
    plan.rooms.push(R(-9.6, -7.2, -3.7, -0.7), R(-9.6, -7.2, 9.6, 7.2));
    plan.enclosure = R(-10.45, -8.05, 10.45, 8.05);
    doorAt(gu, 7.6, 0, 1); doorAt(10, eu, 1, 0);
    plan.start = T.p(gu, 12);
  } else if (kind === "hall") {
    const Ht = 3.5;
    W("x", -8.4, 8.4, -3.2, 0.8, Ht, { flat: true, smooth: false, roofed: true, open: [win(-5, 2.1), slit(-1.2, 1.6), holes(4.5, 2.5, 5)] });
    W("x", -8.4, 8.4, 3.2, 0.8, Ht, { flat: true, roofed: true, open: [win(5.2, 2.1), slit(1.2, 1.6), slit(-3.2, 1.6)] });
    W("z", -2.8, 2.8, -8.0, 0.8, Ht, { flat: true, roofed: true, open: [slit(0, 1.7)] });
    W("z", -2.8, 2.8, 8.0, 0.8, Ht, { flat: true, roofed: true, open: [door(-0.3, 1.6, 3.0)] });
    const sl = (x0: number, x1: number): Prim => { const c = T.p((x0 + x1) / 2, 0); return { k: "box", x: c[0], y: g + Ht + 0.2, z: c[1], sx: x1 - x0, sy: 0.4, sz: 7.6, yaw: -k * Math.PI / 2, col: [0.6, 0.27, 0.13], solid: false, wall: true }; };
    plan.prims.push(sl(-8.4, -2.3), sl(0.8, 8.4));
    for (const p of plan.prims) if (p.k === "box") { p.sup = plan.walls.map((w) => { const r = wallRect(w); return { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y0: g + Ht - 0.01, y1: g + Ht + 0.01 }; }); }
    plan.rooms.push(R(-8.0, -2.8, 8.0, 2.8));
    plan.enclosure = R(-8.45, -3.65, 8.45, 3.65);
    doorAt(8.0, -0.3, 1, 0);
    plan.start = T.p(12.5, -0.3);
  } else if (kind === "tower") {
    const Ht = rng.range(7.0, 8.4);
    const du = rng.range(-0.6, 0.6);
    W("x", -3.5, 3.5, -3.0, 1.0, Ht, { broken: 0.9, open: [slit(-1.0, 2.6), win(1.2, 3.4, 0.6, 0.7)] });
    W("x", -3.5, 3.5, 3.0, 1.0, Ht - 0.8, { broken: 1.1, open: [door(du, 1.6, 3.0), slit(-2.0, 2.4), slit(2.0, 2.4)] });
    W("z", -2.5, 2.5, -3.0, 1.0, Ht - 0.3, { broken: 0.9, taperB: true, open: [slit(0.5, 2.8)] });
    W("z", -2.5, 2.5, 3.0, 1.0, Ht - 1.0, { broken: 1.2, open: [win(-0.8, 3.0, 0.55, 0.6)] });
    plan.rooms.push(R(-2.5, -2.5, 2.5, 2.5));
    plan.enclosure = R(-3.55, -3.55, 3.55, 3.55);
    doorAt(du, 3.0, 0, 1);
    plan.start = T.p(0, 7);
  } else {
    const Ht = 5.4;
    plan.enclosure = R(-22.5, -16.1, 22.5, 16.1);
    W("x", -22.5, 22.5, -15.6, 1.0, Ht, { broken: 0.7, open: [win(-14, 2.6, 0.6, 0.6), win(14, 2.6, 0.6, 0.6), holes(-6, 3.6, 6), holes(8, 3.6, 5)] });
    W("x", -22.5, -3.2, 15.6, 1.0, Ht, { broken: 0.6, open: [win(-15, 2.4), slit(-8, 2.0)] });
    W("x", 3.2, 22.5, 15.6, 1.0, Ht, { broken: 0.7, repair: true, flat: true, open: [slit(8, 2.0), slit(16, 2.0)] });
    W("x", -3.2, 3.2, 15.6, 1.0, Ht - 0.3, { broken: 0.4, open: [door(0, 2.4, 4.4)] });
    W("z", -15.1, 15.1, -22, 1.0, Ht, { broken: 0.7, open: [win(-8, 2.5), win(8, 2.5), holes(0, 3.6, 5)] });
    W("z", -15.1, 15.1, 22, 1.0, Ht, { broken: 0.8, open: [door(4, 2.0, 3.8), win(-8, 2.4), slit(-3.0, 2.0)] });
    const SH = 4.7;
    const niches = (xs: number[], face: number): Opening[] => xs.map((u) => ({ kind: "niche", u, w: 0.9, y: 1.0, h: 1.5, layer: face }));
    W("x", -8.7, 8.7, -12.2, 1.0, SH, { flat: true, smooth: true, layers: 2, roofed: true, open: niches([-6, -3, 0, 3, 6], 1) });
    W("x", -8.7, 8.7, -3.8, 1.0, SH, { flat: true, smooth: true, layers: 2, roofed: true, open: [door(0, 1.9, 3.2)] });
    W("z", -11.7, -4.3, -8.2, 1.0, SH, { flat: true, smooth: true, layers: 2, roofed: true, open: niches([-10.4, -5.6], 1) });
    W("z", -11.7, -4.3, 8.2, 1.0, SH, { flat: true, smooth: true, layers: 2, roofed: true, open: niches([-10.4, -5.6], -1) });
    plan.sanctum = R(-7.7, -11.7, 7.7, -4.3);
    plan.courtyard = R(-21.5, -2.8, 21.5, 15.1);
    plan.rooms.push(plan.sanctum, R(-21.5, -15.1, 21.5, 15.1));
    const sl = (x0: number, x1: number): Prim => { const c = T.p((x0 + x1) / 2, -8.0); return { k: "box", x: c[0], y: g + SH + 0.25, z: c[1], sx: x1 - x0, sy: 0.5, sz: 9.4, yaw: -k * Math.PI / 2, col: [0.6, 0.27, 0.13], solid: false, wall: true }; };
    plan.prims.push(sl(-8.7, -1.6), sl(1.6, 8.7));
    const roofW = plan.walls.filter((w) => w.roofed);
    for (const p of plan.prims) if (p.k === "box" && p.wall) p.sup = roofW.map((w) => { const r = wallRect(w); return { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y0: g + SH - 0.01, y1: g + SH + 0.01 }; });
    for (const px of [-15, -10.5, 10.5, 15]) W("x", px - 0.45, px + 0.45, -1.0, 0.9, rng.range(3.0, 4.6), { broken: 1.3 });
    const tentSpots: [number, number, number][] = [[-14, 6, 0], [-14, 11.2, 0], [14, 6, Math.PI], [14.5, 11.2, Math.PI], [-6.5, 12.2, Math.PI / 2]];
    const tcol: Col3[] = [[0.78, 0.7, 0.55], [0.62, 0.58, 0.42], [0.72, 0.5, 0.35], [0.66, 0.64, 0.52], [0.74, 0.66, 0.5]];
    tentSpots.forEach(([x, z, yw], i) => {
      const L = 3.2, Wd = 3.0;
      plan.tents.push({ x: T.p(x, z)[0], z: T.p(x, z)[1], yaw: yw + k * Math.PI / 2, w: Wd, l: L, h: 2.2, col: tcol[i] });
      plan.circles.push({ x: T.p(x, z)[0], z: T.p(x, z)[1], r: 1.75, y0: g, y1: g + 2 });
    });
    const fp = T.p(0, 7.5); plan.fire = { x: fp[0], z: fp[1] };
    plan.circles.push({ x: fp[0], z: fp[1], r: 0.75, y0: g, y1: g + 0.5 });
    for (let a = 0; a < 9; a++) { const aa = a / 9 * Math.PI * 2, q = T.p(Math.cos(aa) * 0.62, 7.5 + Math.sin(aa) * 0.62); plan.prims.push({ k: "box", x: q[0], y: g + 0.1, z: q[1], sx: 0.3, sy: 0.28, sz: 0.24, yaw: aa, col: [0.3, 0.28, 0.26] }); }
    const bar: [number, number][] = [[-4.2, 0.2], [-3.2, 0.1], [4.4, 0.2], [5.4, 0.1]];
    for (const [bx, bz] of bar) { const q = T.p(bx, bz); plan.barrels.push({ x: q[0], z: q[1] }); plan.prims.push({ k: "cyl", x: q[0], y: g, z: q[1], r0: 0.38, r1: 0.38, h: 0.95, col: [0.34, 0.22, 0.12], seg: 12 }); plan.circles.push({ x: q[0], z: q[1], r: 0.45, y0: g, y1: g + 1 }); }
    const fl = T.p(11.5, 2.5); plan.flag = { x: fl[0], z: fl[1], h: 10.5 };
    plan.circles.push({ x: fl[0], z: fl[1], r: 0.3, y0: g, y1: g + 10 });
    for (const [x, z, r, h] of BASE_SOLIDS) { const q = T.p(x, z); plan.circles.push({ x: q[0], z: q[1], r, y0: g, y1: g + h }); }
    doorAt(0, 15.6, 0, 1); doorAt(22, 4, 1, 0);
    plan.start = T.p(0, 20.5);
    const SC = [3, 4, 5, 6];
    const pl = (lx: number, lz: number, nx: number, nz: number, w: number, h: number, kind: number) => { const p = T.p(lx, lz), q = T.p(lx + nx, lz + nz); plan.plates.push({ x: p[0], y: g + 2.4, z: p[1], nx: q[0] - p[0], nz: q[1] - p[1], w, h, kind }); };
    pl(-7.7, -8.0, 1, 0, 2.6, 2.6, SC[0]); pl(7.7, -8.0, -1, 0, 2.6, 2.6, SC[1]);
    pl(-4.5, -11.7, 0, 1, 1.6, 1.2, 1); pl(4.5, -11.7, 0, 1, 1.6, 1.2, 2); pl(-3.3, -4.3, 0, -1, 1.2, 1.0, 0); pl(3.3, -4.3, 0, -1, 1.2, 1.0, 1);
  }

  const solidRects = plan.walls.map((w) => { const r = wallRect(w); return { x0: r.x0 - 0.45, x1: r.x1 + 0.45, z0: r.z0 - 0.45, z1: r.z1 + 0.45 }; });
  const doorClear = (x: number, z: number) => plan.doors.every((d) => Math.hypot(x - d.x, z - d.z) > 2.6);
  const clear = (x: number, z: number, r: number) =>
    solidRects.every((q) => !(x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r)) && plan.circles.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + r) && doorClear(x, z) && !plan.tents.some((t) => Math.hypot(x - t.x, z - t.z) < 2.4 + r);
  const rr = new RNG(hash32(site.seed, 91));
  const nRub = kind === "rock" ? 0 : kind === "temple" ? 16 : kind === "court" ? 12 : 9;
  const pool = plan.walls.filter((w) => w.t < 1.05 && !w.smooth);
  for (let i = 0, tries = 0; i < nRub && tries < 200; tries++) {
    const w = pool[rr.int(0, pool.length - 1)], along = rr.range(w.a + 0.3, w.b - 0.3), off = (w.t / 2 + 0.35 + rr.range(0, 1.0)) * (rr.chance(0.5) ? 1 : -1);
    const x = w.axis === "x" ? along : w.c + off, z = w.axis === "x" ? w.c + off : along;
    const n = rr.int(3, 6), cx: number[] = [], cz: number[] = [];
    if (!clear(x, z, 0.9)) continue;
    const big = rr.range(0.3, 0.6);
    for (let j = 0; j < n; j++) {
      const a = rr.range(0, Math.PI * 2), d = j === 0 ? 0 : rr.range(0.25, 0.7), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      const s = j === 0 ? big : rr.range(0.15, 0.4) , gy = ground(px, pz);
      const sy = s * rr.range(0.55, 0.9);
      plan.prims.push({ k: "box", x: px, y: gy + sy * 0.3, z: pz, sx: s * rr.range(1, 1.5), sy, sz: s * rr.range(0.9, 1.4), yaw: rr.range(0, 3.1), tx: rr.range(-0.25, 0.25), tz: rr.range(-0.25, 0.25), col: rubbleCol(rr) });
      cx.push(px); cz.push(pz);
    }
    if (big > 0.42) plan.circles.push({ x, z, r: 0.75, y0: ground(x, z), y1: ground(x, z) + 1.2 });
    i++;
  }
  const nBat = kind === "temple" ? 2 : kind === "shell" ? (rr.chance(0.3) ? 1 : 0) : rr.chance(0.55) ? 1 : 0;
  const rooms = plan.rooms.filter((r) => r.x1 - r.x0 < 30);
  for (let i = 0, tries = 0; i < nBat && tries < 80; tries++) {
    const room = rooms[rr.int(0, rooms.length - 1)];
    const x = rr.range(room.x0 + 0.9, room.x1 - 0.9), z = rr.range(room.z0 + 0.9, room.z1 - 0.9);
    if (!clear(x, z, 0.35)) continue;
    plan.items.push({ id: "battery", key: `l46:${site.id}:b${i}`, x, y: ground(x, z), z });
    i++;
  }
  return plan;
}

export function moundsFor(kind: RuinKind, seed: number, x: number, z: number, k: number, mx: boolean): { x: number; z: number; r: number; h: number }[] {
  const T = new Tr(k, mx, x, z), r = new RNG(hash32(seed, 88));
  const j = () => r.range(0.85, 1.15);
  const L: Record<RuinKind, [number, number, number, number][]> = {
    rock: [[-6, -3, 3, 0.8], [6, -2, 2.8, 0.7], [0, -6.5, 3.5, 0.9]],
    shell: [[-5, -4.6, 3, 0.7], [5.2, -3.5, 2.6, 0.6], [-4.8, 2, 2.4, 0.45], [2.6, -2.8, 1.6, 0.3]],
    court: [[-12, -9, 4.5, 1.0], [12, -6, 4, 0.9], [-12, 5, 3.5, 0.7], [-3, -10, 3, 0.6], [6, -4.5, 2.2, 0.3]],
    hall: [[-3, 6.2, 4, 1.1], [5, -6.5, 4, 1.0], [11.5, 0, 4.2, 1.3], [-5.5, 0, 3.2, 0.75]],
    tower: [[-5.5, -5, 3.5, 0.9], [5.5, 4.5, 3, 0.7], [3.5, -5.2, 2.6, 0.6], [-1.5, 0.5, 1.8, 0.35]],
    temple: [[-26, -12, 5, 1.2], [25, 12, 5, 1.1], [-25, 12, 4, 0.8], [0, -19.5, 6, 1.0], [25, -10, 4, 0.9]],
  };
  return L[kind].map(([lx, lz, rr, h]) => { const p = T.p(lx, lz); return { x: p[0], z: p[1], r: rr * j(), h: h * j() }; });
}
