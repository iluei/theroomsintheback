import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
// Geometry for Level 46: terrain chunks, ruin walls (exact columns, real thickness), props, oasis, mirror, low-gravity slabs.
import * as THREE from "three";
import { CH, RNG, TSTEP, clamp, hash32, lerp, smooth, vnoise } from "./core";
import type { Site } from "./core";
import { wallCols, type Aabb, type Plate, type Prim, type RuinPlan, type WallSpec, type Rock } from "./ruins";
import { MIRROR_H, OPEN_W, RIM_W, rimAt, type World, type LowgInfo, type OasisInfo } from "./world";

type V = [number, number, number];
const lin = (c: number) => Math.pow(clamp(c, 0, 1), 2.2);

export class GB {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = []; uv: number[] = []; extra: number[] = []; useUv = false; useExtra = false;
  get n() { return this.pos.length / 3; }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: V, u = 0, w = 0, e = 0) {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.col.push(lin(c[0]), lin(c[1]), lin(c[2]));
    if (this.useUv) this.uv.push(u, w); if (this.useExtra) this.extra.push(e);
    return this.n - 1;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  quadN(p: V[], c: V | ((x: number, y: number, z: number) => V), dbl = false) {
    const ux = p[1][0] - p[0][0], uy = p[1][1] - p[0][1], uz = p[1][2] - p[0][2], vx = p[3][0] - p[0][0], vy = p[3][1] - p[0][1], vz = p[3][2] - p[0][2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const ids = p.map((q) => this.v(q[0], q[1], q[2], nx, ny, nz, typeof c === "function" ? c(q[0], q[1], q[2]) : c));
    this.tri(ids[0], ids[1], ids[2]); this.tri(ids[0], ids[2], ids[3]);
    if (dbl) { const j = p.map((q) => this.v(q[0], q[1], q[2], -nx, -ny, -nz, typeof c === "function" ? c(q[0], q[1], q[2]) : c)); this.tri(j[0], j[2], j[1]); this.tri(j[0], j[3], j[2]); }
  }
  quadOut(p: V[], from: V, c: V | ((x: number, y: number, z: number) => V)) {
    const ux = p[1][0] - p[0][0], uy = p[1][1] - p[0][1], uz = p[1][2] - p[0][2], vx = p[3][0] - p[0][0], vy = p[3][1] - p[0][1], vz = p[3][2] - p[0][2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const d = nx * (p[0][0] - from[0]) + ny * (p[0][1] - from[1]) + nz * (p[0][2] - from[2]);
    this.quadN(d >= 0 ? p : [p[0], p[3], p[2], p[1]], c);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    if (this.useUv) g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.useExtra) g.setAttribute("aE", new THREE.Float32BufferAttribute(this.extra, 1));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

export interface FaceRec { ax: number; sign: number; plane: number; a0: number; a1: number; b0: number; b1: number; tag: string }
const AX: [number, number][] = [[1, 2], [2, 0], [0, 1]];
const DISP = 0.035;
function disp(x: number, y: number, z: number, s: number): V {
  return [
    (vnoise(x * 0.9 + y * 0.6, z * 1.1 - y * 0.4, s) - 0.5) * 2 * DISP,
    (vnoise(x * 0.7 - z * 0.8, y * 1.0 + z * 0.5, s + 7) - 0.5) * 2 * DISP * 0.8,
    (vnoise(z * 0.9 + y * 0.7, x * 1.2 - y * 0.3, s + 13) - 0.5) * 2 * DISP,
  ];
}
function ylat(y0: number, y1: number): number[] {
  const out = [y0];
  for (let y = Math.floor(y0 / 0.25) * 0.25 + 0.25; y < y1 - 0.06; y += 0.25) if (y > y0 + 0.06) out.push(y);
  out.push(y1);
  return out;
}

class WallMesh {
  constructor(public gb: GB, public rec: FaceRec[] | null, public seed: number) {}
  face(ax: number, sign: number, plane: number, as: number[], bs: number[], cf: (x: number, y: number, z: number) => V, lumpy: boolean, tag: string) {
    const [A, B] = AX[ax], nrm: V = [0, 0, 0]; nrm[ax] = sign;
    const P = (a: number, b: number): V => { const p: V = [0, 0, 0]; p[ax] = plane; p[A] = a; p[B] = b; if (lumpy) { const d = disp(p[0], p[1], p[2], this.seed); return [p[0] + d[0], p[1] + d[1], p[2] + d[2]]; } return p; };
    const vid: number[][] = [];
    for (let i = 0; i < as.length; i++) { vid.push([]); for (let j = 0; j < bs.length; j++) { const q = P(as[i], bs[j]); const o: V = [0, 0, 0]; o[ax] = plane; o[A] = as[i]; o[B] = bs[j]; vid[i].push(this.gb.v(q[0], q[1], q[2], nrm[0], nrm[1], nrm[2], cf(o[0], o[1], o[2]))); } }
    for (let i = 0; i + 1 < as.length; i++) for (let j = 0; j + 1 < bs.length; j++) {
      const a = vid[i][j], b = vid[i + 1][j], c = vid[i + 1][j + 1], d = vid[i][j + 1];
      if (sign > 0) { this.gb.tri(a, b, c); this.gb.tri(a, c, d); } else { this.gb.tri(a, c, b); this.gb.tri(a, d, c); }
    }
    if (this.rec) this.rec.push({ ax, sign, plane, a0: as[0], a1: as[as.length - 1], b0: bs[0], b1: bs[bs.length - 1], tag });
  }
}

const SAND: V = [0.66, 0.47, 0.28], EARTH: V = [0.64, 0.34, 0.2], REPAIR: V = [0.74, 0.46, 0.26], PLASTER: V = [0.72, 0.5, 0.33];
function wallColor(w: WallSpec): (x: number, y: number, z: number) => V {
  const base = w.smooth ? PLASTER : w.repair ? REPAIR : EARTH, s = w.seed;
  return (x, y, z) => {
    const k = 0.84 + 0.32 * vnoise(x * 0.8 + z * 0.8, y * 0.9 + 3, s) + 0.1 * (vnoise(x * 3.1 + z * 3.1, y * 3.3, s + 2) - 0.5);
    const hg = y - w.ground, t = 1 - smooth(0.0, 1.1, hg + 0.15 * vnoise(x, z, s + 4) * 2), tint = 0.9 + 0.15 * vnoise(x * 0.3, z * 0.3, s + 9);
    return [lerp(base[0] * k, SAND[0] * tint, t * 0.85), lerp(base[1] * k, SAND[1] * tint, t * 0.85), lerp(base[2] * k, SAND[2] * tint, t * 0.85)];
  };
}
const topTint = (c: (x: number, y: number, z: number) => V) => (x: number, y: number, z: number): V => { const q = c(x, y, z); return [lerp(q[0], 0.78, 0.35), lerp(q[1], 0.55, 0.35), lerp(q[2], 0.34, 0.35)]; };

function interSub(a: number[], b: number[]): number[] {
  let out = a.slice();
  for (let i = 0; i < b.length; i += 2) {
    const n: number[] = [];
    for (let k = 0; k < out.length; k += 2) {
      const s = out[k], e = out[k + 1];
      if (b[i + 1] <= s || b[i] >= e) { n.push(s, e); continue; }
      if (b[i] > s + 1e-4) n.push(s, b[i]);
      if (b[i + 1] < e - 1e-4) n.push(b[i + 1], e);
    }
    out = n;
  }
  return out;
}

export function meshWall(w: WallSpec, gb: GB, rec: FaceRec[] | null) { for (const _ of meshWallSteps(w, gb, rec)) void _; }
export function* meshWallSteps(w: WallSpec, gb: GB, rec: FaceRec[] | null): Generator<void, void, void> {
  const cols = wallCols(w), L = w.layers, tl = w.t / L, wm = new WallMesh(gb, rec, w.seed % 9973);
  const cf = wallColor(w), cft = topTint(cf), lumpy = !w.smooth && !w.flatTop;
  const px = w.axis === "x";
  const u = (i: number) => w.a + i * cols.du;
  const plane = (k: number) => w.c - w.t / 2 + k * tl;
  const emit = (n: "u" | "p" | "y", sign: number, pl: number, br: { u?: number[]; p?: number[]; y?: number[] }, color: typeof cf, tag: string) => {
    const idx = { u: px ? 0 : 2, p: px ? 2 : 0, y: 1 } as const, ax = idx[n], [A, B] = AX[ax];
    const names = (["u", "p", "y"] as const).filter((q) => q !== n), byAxis: Record<number, number[]> = {};
    for (const q of names) byAxis[idx[q]] = br[q]!;
    wm.face(ax, sign, pl, byAxis[A], byAxis[B], color, lumpy, tag);
  };
  for (let l = 0; l < L; l++) {
    const p0 = plane(l), p1 = plane(l + 1);
    for (let i = 0; i < cols.n; i++) {
      if (i % 40 === 39) yield;
      const iv = cols.layers[l][i], u0 = u(i), u1 = u(i + 1);
      for (let k = 0; k < iv.length; k += 2) {
        const y0 = iv[k], y1 = iv[k + 1];
        if (y1 - y0 < 1e-3) continue;
        emit("y", 1, y1, { u: [u0, u1], p: [p0, p1] }, cft, "top");
        if (y0 > w.base + 0.01) emit("y", -1, y0, { u: [u0, u1], p: [p0, p1] }, cf, "under");
      }
      const below = l > 0 ? cols.layers[l - 1][i] : [], above = l < L - 1 ? cols.layers[l + 1][i] : [];
      const outLow = interSub(iv, below), outHigh = interSub(iv, above);
      for (let k = 0; k < outLow.length; k += 2) emit("p", -1, p0, { u: [u0, u1], y: ylat(outLow[k], outLow[k + 1]) }, cf, "face");
      for (let k = 0; k < outHigh.length; k += 2) emit("p", 1, p1, { u: [u0, u1], y: ylat(outHigh[k], outHigh[k + 1]) }, cf, "face");
      const nb = i + 1 < cols.n ? cols.layers[l][i + 1] : [];
      const d1 = interSub(iv, nb), d2 = interSub(nb, iv);
      if (i < cols.n - 1) for (let k = 0; k < d1.length; k += 2) emit("u", 1, u1, { p: [p0, p1], y: ylat(d1[k], d1[k + 1]) }, cf, "side");
      for (let k = 0; k < d2.length; k += 2) emit("u", -1, u1, { p: [p0, p1], y: ylat(d2[k], d2[k + 1]) }, cf, "side");
      if (i === 0) for (let k = 0; k < iv.length; k += 2) emit("u", -1, u0, { p: [p0, p1], y: ylat(iv[k], iv[k + 1]) }, cf, "end");
      if (i === cols.n - 1) for (let k = 0; k < iv.length; k += 2) emit("u", 1, u1, { p: [p0, p1], y: ylat(iv[k], iv[k + 1]) }, cf, "end");
    }
  }
}

function rot(p: V, yaw: number, tx: number, tz: number): V {
  let [x, y, z] = p;
  const cx = Math.cos(tx), sx = Math.sin(tx); [y, z] = [y * cx - z * sx, y * sx + z * cx];
  const cz = Math.cos(tz), sz = Math.sin(tz); [x, y] = [x * cz - y * sz, x * sz + y * cz];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [x * c + z * s, y, -x * s + z * c];
}
export function boxPts(p: { x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number; tx?: number; tz?: number }): V[] {
  const out: V[] = [];
  for (const dx of [-0.5, 0.5]) for (const dy of [-0.5, 0.5]) for (const dz of [-0.5, 0.5]) {
    const r = rot([dx * p.sx, dy * p.sy, dz * p.sz], p.yaw, p.tx ?? 0, p.tz ?? 0);
    out.push([r[0] + p.x, r[1] + p.y, r[2] + p.z]);
  }
  return out;
}
export function addBox(gb: GB, p: Extract<Prim, { k: "box" }>, jitter = 0) {
  const c: V = [p.col[0], p.col[1], p.col[2]];
  const P = (dx: number, dy: number, dz: number): V => { const r = rot([dx * p.sx, dy * p.sy, dz * p.sz], p.yaw, p.tx ?? 0, p.tz ?? 0); return [r[0] + p.x, r[1] + p.y, r[2] + p.z]; };
  const ctr: V = [p.x, p.y, p.z];
  const f = (a: V, b: V, cc: V, d: V) => gb.quadOut([a, b, cc, d], ctr, [c[0] * (1 - jitter * Math.random()), c[1] * (1 - jitter * Math.random()), c[2] * (1 - jitter * Math.random())]);
  const h = 0.5;
  f(P(-h, -h, -h), P(h, -h, -h), P(h, h, -h), P(-h, h, -h)); f(P(-h, -h, h), P(h, -h, h), P(h, h, h), P(-h, h, h));
  f(P(-h, -h, -h), P(-h, -h, h), P(-h, h, h), P(-h, h, -h)); f(P(h, -h, -h), P(h, -h, h), P(h, h, h), P(h, h, -h));
  f(P(-h, h, -h), P(h, h, -h), P(h, h, h), P(-h, h, h)); f(P(-h, -h, -h), P(h, -h, -h), P(h, -h, h), P(-h, -h, h));
}
export function addCyl(gb: GB, x: number, y: number, z: number, r0: number, r1: number, h: number, seg: number, col: V, cap = true, colTop?: V) {
  const ids: number[][] = [];
  const dr = (r0 - r1) / h;
  for (let ring = 0; ring < 2; ring++) {
    const r = ring ? r1 : r0, yy = y + ring * h, row: number[] = [];
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, cx = Math.cos(a), sz = Math.sin(a), l = Math.hypot(1, dr); row.push(gb.v(x + cx * r, yy, z + sz * r, cx / l, dr / l, sz / l, ring && colTop ? colTop : col)); }
    ids.push(row);
  }
  for (let i = 0; i < seg; i++) { gb.tri(ids[0][i], ids[1][i + 1], ids[0][i + 1]); gb.tri(ids[0][i], ids[1][i], ids[1][i + 1]); }
  if (cap && r1 > 0) {
    const c = gb.v(x, y + h, z, 0, 1, 0, colTop ?? col), ring: number[] = [];
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; ring.push(gb.v(x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1, 0, 1, 0, colTop ?? col)); }
    for (let i = 0; i < seg; i++) gb.tri(c, ring[i + 1], ring[i]);
  }
}
export function aabbOfPrim(p: Prim): Aabb {
  if (p.k === "cyl") { const r = Math.max(p.r0, p.r1); return { x0: p.x - r, x1: p.x + r, y0: p.y, y1: p.y + p.h, z0: p.z - r, z1: p.z + r }; }
  const q = boxPts(p), b = { x0: 1e9, y0: 1e9, z0: 1e9, x1: -1e9, y1: -1e9, z1: -1e9 };
  for (const v of q) { b.x0 = Math.min(b.x0, v[0]); b.x1 = Math.max(b.x1, v[0]); b.y0 = Math.min(b.y0, v[1]); b.y1 = Math.max(b.y1, v[1]); b.z0 = Math.min(b.z0, v[2]); b.z1 = Math.max(b.z1, v[2]); }
  return b;
}

export interface RuinGeo { solid: THREE.BufferGeometry; props: THREE.BufferGeometry; plates: THREE.BufferGeometry | null; cloth: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null; faces: FaceRec[] | null; lights: { x: number; y: number; z: number }[] }
function addRock(gb: GB, r: Rock) {
  const rng = new RNG(r.seed), ico = new THREE.IcosahedronGeometry(1, r.rx > 1.2 ? 4 : 2);
  ico.deleteAttribute("uv"); ico.deleteAttribute("normal");
  const geo = mergeVertices(ico), p = geo.attributes.position as THREE.BufferAttribute;
  const planes = Array.from({ length: rng.int(3, 7) }, () => ({ n: new THREE.Vector3(rng.range(-1, 1), rng.range(-0.6, 1), rng.range(-1, 1)).normalize(), d: rng.range(0.68, 0.92) }));
  const yaw = rng.range(0, 6.28), tilt = rng.range(-0.18, 0.18), e = new THREE.Euler(tilt, yaw, -tilt * 0.7), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 0.72 + 0.4 * vnoise(v.x * 1.6 + v.y, v.z * 1.6 - v.y, r.seed) + 0.14 * vnoise(v.x * 4 - v.y * 3, v.z * 4 + v.y * 3, r.seed + 3) + 0.05 * vnoise(v.x * 11 + v.y * 7, v.z * 11 - v.y * 7, r.seed + 5);
    v.multiplyScalar(k);
    for (const q of planes) { const over = v.dot(q.n) - q.d; if (over > 0) v.addScaledVector(q.n, -over * 0.92); }
    v.applyEuler(e);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.scale(r.rx, r.ry, r.rz); geo.computeVertexNormals();
  const nr = geo.attributes.normal as THREE.BufferAttribute, base = gb.n, tone = rng.range(0.85, 1.12), warm = rng.range(0, 1);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + r.x, y = p.getY(i) + r.y, z = p.getZ(i) + r.z;
    const k = tone * (0.82 + 0.36 * vnoise(x * 2.1 + y, z * 2.1 - y, 57)), dust = Math.max(0, nr.getY(i) - 0.55) * 1.3;
    const c: V = [(0.45 + 0.08 * warm) * k, (0.31 - 0.01 * warm) * k, (0.22 - 0.02 * warm) * k];
    gb.v(x, y, z, nr.getX(i), nr.getY(i), nr.getZ(i), [c[0] + (0.68 - c[0]) * dust, c[1] + (0.46 - c[1]) * dust, c[2] + (0.29 - c[2]) * dust]);
  }
  const ix = geo.index!;
  for (let i = 0; i < ix.count; i += 3) gb.tri(base + ix.getX(i), base + ix.getX(i + 1), base + ix.getX(i + 2));
  geo.dispose(); ico.dispose();
}

export function buildRuin(plan: RuinPlan, world: World, record = false): RuinGeo {
  const it = buildRuinSteps(plan, world, record);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}
export function* buildRuinSteps(plan: RuinPlan, world: World, record = false): Generator<void, RuinGeo, void> {
  const solid = new GB(), props = new GB(), faces: FaceRec[] | null = record ? [] : null;
  for (const w of plan.walls) { yield* meshWallSteps(w, solid, faces); yield; }
  for (const r of plan.rocks ?? []) { addRock(solid, r); yield; }
  for (const p of plan.prims) {
    if (p.k === "box") addBox(p.wall || p.solid ? solid : props, p, p.wall ? 0 : 0.12);
    else addCyl(props, p.x, p.y, p.z, p.r0, p.r1, p.h, p.seg ?? 10, p.col);
  }
  yield;
  for (const t of plan.tents) {
    const c = Math.cos(t.yaw), sn = Math.sin(t.yaw), P = (x: number, y: number, z: number): V => [t.x + x * c + z * sn, world.height(t.x, t.z) + y, t.z - x * sn + z * c];
    const hw = t.w / 2, hl = t.l / 2, col = t.col;
    const shade = (k: number): V => [col[0] * k, col[1] * k, col[2] * k];
    const NL = 8, NS = 6;
    const skin = (side: number, u: number, v: number, lift = 0): V => {
      const sag = Math.sin(u * Math.PI) * 0.16, belly = Math.sin(v * Math.PI) * 0.13 * (0.6 + 0.4 * Math.sin(u * Math.PI));
      const crease = Math.sin(u * 19 + v * 7) * 0.018 * Math.sin(v * Math.PI);
      const x = side * (hw * v - belly * 0.6 + crease + lift), y = t.h - sag * (1 - v) - (t.h - 0.22) * v - belly * 0.5 + lift;
      return P(x, y, -hl + u * t.l);
    };
    for (const side of [-1, 1]) {
      for (let i = 0; i < NL; i++) for (let j = 0; j < NS; j++) {
        const u0 = i / NL, u1 = (i + 1) / NL, v0 = j / NS, v1 = (j + 1) / NS;
        const k = (i % 2 ? 0.94 : 1.04) * (j === NS - 1 ? 0.66 : 1);
        props.quadN([skin(side, u0, v0), skin(side, u1, v0), skin(side, u1, v1), skin(side, u0, v1)], shade(k), true);
      }
      for (let i = 0; i < NL; i++) props.quadN([skin(side, i / NL, 1), skin(side, (i + 1) / NL, 1), P(side * (hw + 0.05), -0.08, -hl + (i + 1) / NL * t.l), P(side * (hw + 0.05), -0.08, -hl + i / NL * t.l)], shade(0.55), true);
      const pu = side > 0 ? 0.25 : 0.62;
      props.quadN([skin(side, pu, 0.4, 0.015), skin(side, pu + 0.13, 0.43, 0.015), skin(side, pu + 0.12, 0.62, 0.015), skin(side, pu - 0.01, 0.6, 0.015)], shade(1.28), true);
    }
    const end = (z: number, v: number): [V, V] => { const u = z < 0 ? 0 : 1; return [skin(-1, u, v), skin(1, u, v)]; };
    for (let j = 0; j < NS; j++) { const [a0, b0] = end(-hl, j / NS), [a1, b1] = end(-hl, (j + 1) / NS); props.quadN([a0, b0, b1, a1], shade(j % 2 ? 0.76 : 0.82), true); }
    const top = skin(1, 1, 0);
    for (const side of [-1, 1]) {
      const foot = P(side * hw, -0.08, hl), tie = P(side * hw * 0.72, t.h * 0.36, hl + 0.14), lipLow = P(side * hw * 0.62, -0.05, hl + 0.05);
      props.quadN([top, tie, skin(side, 1, 1), skin(side, 1, 0.45)], shade(0.86), true);
      props.quadN([tie, lipLow, foot, skin(side, 1, 1)], shade(0.74), true);
    }
    props.quadN([P(-hw * 0.8, 0.03, -hl * 0.9), P(hw * 0.8, 0.03, -hl * 0.9), P(hw * 0.8, 0.03, hl + 0.5), P(-hw * 0.8, 0.03, hl + 0.5)], [0.36, 0.14, 0.11], true);
    for (const z of [hl + 0.2, hl + 0.36]) props.quadN([P(-hw * 0.8, 0.036, z), P(hw * 0.8, 0.036, z), P(hw * 0.8, 0.036, z + 0.06), P(-hw * 0.8, 0.036, z + 0.06)], [0.66, 0.5, 0.26], true);
    const [bx, by, bz] = P(-hw * 0.4, 0.04, -hl * 0.3);
    addCyl(props, bx, by, bz, 0.17, 0.15, 0.28, 9, [0.23, 0.26, 0.3]);
    const wood: V = [0.34, 0.22, 0.12], rope: V = [0.6, 0.5, 0.33];
    const line = (a: V, b2: V, w: number, cl: V) => { props.quadN([a, b2, [b2[0], b2[1] + w, b2[2]], [a[0], a[1] + w, a[2]]], cl, true); props.quadN([a, b2, [b2[0] + w, b2[1], b2[2]], [a[0] + w, a[1], a[2]]], cl, true); };
    for (const z of [-hl - 0.03, hl + 0.03]) { const [x, y, zz] = P(0, -0.1, z); addCyl(props, x, y, zz, 0.055, 0.04, t.h + 0.28, 7, wood); }
    for (let i = 0; i < NL; i++) line(skin(1, i / NL, 0, 0), skin(1, (i + 1) / NL, 0, 0), 0.05, wood);
    const stake = (a: V, x: number, z: number) => { const f = P(x, -0.06, z); line(a, [f[0], f[1] + 0.2, f[2]], 0.018, rope); addCyl(props, f[0], f[1], f[2], 0.045, 0.02, 0.3, 5, wood); };
    for (const z of [-hl, hl]) stake(P(0, t.h + 0.08, z), 0, z * 1.55);
    for (const side of [-1, 1]) for (const u of [0.08, 0.5, 0.92]) stake(skin(side, u, 0.62), side * (hw + 0.55), -hl + u * t.l);
  }
  yield;
  let glow: GB | null = null; const lights: { x: number; y: number; z: number }[] = [];
  if (plan.flag) {
    const f = plan.flag, g = world.height(f.x, f.z);
    addCyl(props, f.x, g - 0.2, f.z, 0.14, 0.07, f.h + 0.2, 8, [0.32, 0.22, 0.14]);
    props.quadOut([[f.x - 0.0, g + f.h - 0.9, f.z - 0.0], [f.x + 1.2, g + f.h - 1.1, f.z + 0.0], [f.x + 1.2, g + f.h - 1.0, f.z], [f.x, g + f.h - 0.8, f.z]], [f.x, g, f.z], [0.3, 0.2, 0.12]);
    props.quadOut([[f.x, g + f.h - 2.4, f.z - 0.03], [f.x + 1.0, g + f.h - 2.4, f.z - 0.03], [f.x + 1.0, g + f.h - 2.4, f.z + 0.03], [f.x, g + f.h - 2.4, f.z + 0.03]], [f.x, g, f.z], [0.3, 0.2, 0.12]);
    addBox(props, { k: "box", x: f.x + 0.5, y: g + f.h - 2.4, z: f.z, sx: 1.0, sy: 0.07, sz: 0.07, yaw: 0, col: [0.3, 0.2, 0.12] });
    addCyl(props, f.x + 0.9, g + f.h - 3.0, f.z, 0.012, 0.012, 0.6 - 0.035, 4, [0.2, 0.2, 0.2], false);
    glow = new GB();
    const lx = f.x + 0.9, ly = g + f.h - 3.0 - 0.25 + 0.0;
    addBox(glow, { k: "box", x: lx, y: ly, z: f.z, sx: 0.26, sy: 0.4, sz: 0.26, yaw: 0, col: [1.0, 0.75, 0.38] });
    lights.push({ x: lx, y: ly, z: f.z });
  }
  if (plan.fire) {
    glow ??= new GB();
    const g = world.height(plan.fire.x, plan.fire.z);
    addCyl(glow, plan.fire.x, g, plan.fire.z, 0.28, 0.0, 0.6, 7, [1.0, 0.55, 0.15], false);
    addCyl(props, plan.fire.x, g, plan.fire.z, 0.4, 0.3, 0.12, 8, [0.08, 0.06, 0.05]);
    lights.push({ x: plan.fire.x, y: g + 0.7, z: plan.fire.z });
  }
  let plates: GB | null = null;
  if (plan.plates.length) {
    plates = new GB(); plates.useUv = true;
    for (const pl of plan.plates) addPlate(plates, pl);
  }
  return { solid: solid.geometry(), props: props.geometry(), plates: plates ? plates.geometry() : null, cloth: null, glow: glow ? glow.geometry() : null, faces, lights };
}
export const PLATE_OFFSET = 0.012;
function addPlate(gb: GB, pl: Plate) {
  const tx = -pl.nz, tz = pl.nx, ox = pl.x + pl.nx * PLATE_OFFSET, oz = pl.z + pl.nz * PLATE_OFFSET, hw = pl.w / 2, hh = pl.h / 2;
  const u0 = (pl.kind % 3) / 3, u1 = u0 + 1 / 3;
  const pts: V[] = [[ox - tx * hw, pl.y - hh, oz - tz * hw], [ox + tx * hw, pl.y - hh, oz + tz * hw], [ox + tx * hw, pl.y + hh, oz + tz * hw], [ox - tx * hw, pl.y + hh, oz - tz * hw]];
  const uvs = [[u0, 0], [u1, 0], [u1, 1], [u0, 1]];
  const ids = pts.map((q, i) => gb.v(q[0], q[1], q[2], pl.nx, 0, pl.nz, [1, 1, 1], uvs[i][0], uvs[i][1]));
  const e1: V = [pts[1][0] - pts[0][0], 0, pts[1][2] - pts[0][2]], e2: V = [0, pts[3][1] - pts[0][1], 0];
  const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (cr[0] * pl.nx + cr[2] * pl.nz >= 0) { gb.tri(ids[0], ids[1], ids[2]); gb.tri(ids[0], ids[2], ids[3]); } else { gb.tri(ids[0], ids[2], ids[1]); gb.tri(ids[0], ids[3], ids[2]); }
}
export function plateAabb(pl: Plate): Aabb {
  const tx = -pl.nz, tz = pl.nx, hw = pl.w / 2, ox = pl.x + pl.nx * PLATE_OFFSET, oz = pl.z + pl.nz * PLATE_OFFSET;
  return { x0: Math.min(ox - tx * hw, ox + tx * hw), x1: Math.max(ox - tx * hw, ox + tx * hw), z0: Math.min(oz - tz * hw, oz + tz * hw), z1: Math.max(oz - tz * hw, oz + tz * hw), y0: pl.y - pl.h / 2, y1: pl.y + pl.h / 2 };
}

export const NV = CH / TSTEP + 1;
const SAND_COL: V = [0.84, 0.67, 0.44], RED_COL: V = [0.84, 0.58, 0.37], STONE_COL: V = [0.7, 0.6, 0.47], GREEN: V = [0.34, 0.42, 0.16], ORANGE: V = [0.8, 0.46, 0.26];
export function terrainColor(world: World, x: number, z: number, sites: Site[]): V {
  const bw = world.biome(x, z), n = vnoise(x / 9, z / 9, world.seed + 21), m = vnoise(x / 70, z / 70, world.seed + 22);
  let c: V = [0, 0, 0];
  for (let i = 0; i < 3; i++) c[i] = SAND_COL[i] * bw.dunes + RED_COL[i] * bw.red + STONE_COL[i] * bw.stony;
  const k = 0.93 + 0.1 * n + 0.08 * (m - 0.5);
  c = [c[0] * k, c[1] * k, c[2] * k];
  for (const s of sites) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (s.type === "ruin") { const t = (1 - smooth(s.r * 0.5, s.r + s.blend, d)) * 0.55; c = [lerp(c[0], ORANGE[0], t), lerp(c[1], ORANGE[1], t), lerp(c[2], ORANGE[2], t)]; }
    else if (s.type === "oasis") { const t = (1 - smooth(10, 24 + 4 * n, d)) * 0.9; c = [lerp(c[0], GREEN[0] * (0.8 + 0.4 * n), t), lerp(c[1], GREEN[1] * (0.8 + 0.4 * n), t), lerp(c[2], GREEN[2], t)]; }
  }
  return c;
}

export class TerrainJob {
  private H: Float32Array; private row = -1; done = false; geo: THREE.BufferGeometry | null = null; debris: THREE.BufferGeometry | null = null;
  private pos = new Float32Array(NV * NV * 3); private nor = new Float32Array(NV * NV * 3); private col = new Float32Array(NV * NV * 3);
  private sites: Site[];
  constructor(private world: World, public cx: number, public cz: number) {
    this.H = new Float32Array((NV + 2) * (NV + 2)); this.sites = world.sitesForChunk(cx, cz);
  }
  step(rows = 6) {
    const N = NV + 2, x0 = this.cx * CH, z0 = this.cz * CH;
    if (this.row < NV + 1) {
      const end = Math.min(N, this.row + 1 + rows * 2);
      for (let j = this.row + 1; j < end; j++) for (let i = 0; i < N; i++) this.H[j * N + i] = this.world.heightWith(x0 + (i - 1) * TSTEP, z0 + (j - 1) * TSTEP, this.sites);
      this.row = end - 1;
      return;
    }
    if (!this.geo) {
      for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) {
        const o = (j * NV + i) * 3, h = this.H[(j + 1) * N + i + 1], x = x0 + i * TSTEP, z = z0 + j * TSTEP;
        const hx = this.H[(j + 1) * N + i + 2] - this.H[(j + 1) * N + i], hz = this.H[(j + 2) * N + i + 1] - this.H[j * N + i + 1];
        let nx = -hx / (2 * TSTEP), nz = -hz / (2 * TSTEP); const l = Math.hypot(nx, 1, nz); nx /= l; nz /= l;
        this.pos[o] = x; this.pos[o + 1] = h; this.pos[o + 2] = z; this.nor[o] = nx; this.nor[o + 1] = 1 / l; this.nor[o + 2] = nz;
        const c = terrainColor(this.world, x, z, this.sites);
        this.col[o] = lin(c[0]); this.col[o + 1] = lin(c[1]); this.col[o + 2] = lin(c[2]);
      }
      const idx = new Uint16Array((NV - 1) * (NV - 1) * 6);
      let q = 0;
      for (let j = 0; j < NV - 1; j++) for (let i = 0; i < NV - 1; i++) {
        const a = j * NV + i, b = a + 1, c = a + NV, d = c + 1;
        if ((i + j) & 1) { idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; } else { idx[q++] = a; idx[q++] = c; idx[q++] = d; idx[q++] = a; idx[q++] = d; idx[q++] = b; }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(this.nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, -30, z0), new THREE.Vector3(x0 + CH, 80, z0 + CH)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + CH / 2, 0, z0 + CH / 2), CH * 0.8 + 40);
      this.geo = g;
      return;
    }
    this.debris = this.buildDebris();
    this.done = true;
  }
  private buildDebris(): THREE.BufferGeometry | null {
    const gb = new GB(), x0 = this.cx * CH, z0 = this.cz * CH, w = this.world;
    for (let j = 0; j < CH / 2; j++) for (let i = 0; i < CH / 2; i++) {
      const hh = hash32(w.seed, 300, this.cx * 64 + i, this.cz * 64 + j), x = x0 + i * 2 + (hh & 255) / 128, z = z0 + j * 2 + ((hh >>> 8) & 255) / 128;
      const bw = w.biome(x, z), p = bw.stony * 0.2 + bw.red * 0.07 + bw.dunes * 0.02;
      if (((hh >>> 16) & 1023) / 1024 > p) continue;
      if (w.wallNear(x, z, 0.5)) continue;
      const r = new RNG(hh), g = w.height(x, z), s = r.chance(0.2) ? r.range(0.12, 0.3) : r.range(0.04, 0.11);
      const clay = r.chance(0.3), k = r.range(0.75, 1.15);
      const col: V = clay ? [0.62 * k, 0.3 * k, 0.16 * k] : bw.stony > 0.4 ? [0.55 * k, 0.5 * k, 0.43 * k] : [0.6 * k, 0.45 * k, 0.32 * k];
      if (clay) addBox(gb, { k: "box", x, y: g + s * 0.04, z, sx: s * 1.6, sy: s * 0.18, sz: s * 1.1, yaw: r.range(0, 6.28), tx: r.range(-0.2, 0.2), tz: r.range(-0.2, 0.2), col });
      else addBox(gb, { k: "box", x, y: g + s * 0.1, z, sx: s * 1.2, sy: s * 0.7, sz: s, yaw: r.range(0, 6.28), tx: r.range(-0.3, 0.3), tz: r.range(-0.3, 0.3), col });
    }
    return gb.n ? gb.geometry() : null;
  }
}

export interface OasisGeo { solid: THREE.BufferGeometry; leaves: THREE.BufferGeometry; water: THREE.BufferGeometry }
export function buildOasis(info: OasisInfo, world: World): OasisGeo {
  const gb = new GB(), lf = new GB();
  for (const p of info.palms) {
    const seg = 9, dx = Math.cos(p.dir), dz = Math.sin(p.dir), off = (s: number) => p.lean * p.h * s * s;
    const ring = (s: number): number[] => {
      const r = lerp(0.25, 0.13, s), cx = p.x + dx * off(s), cz = p.z + dz * off(s), y = p.y - 0.15 + s * (p.h + 0.15), out: number[] = [];
      for (let i = 0; i <= 7; i++) { const a = i / 7 * Math.PI * 2; out.push(gb.v(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, Math.cos(a), 0.1, Math.sin(a), s * seg % 2 < 1 ? [0.36, 0.28, 0.2] : [0.3, 0.22, 0.15])); }
      return out;
    };
    let prev = ring(0);
    for (let k = 1; k <= seg; k++) { const cur = ring(k / seg); for (let i = 0; i < 7; i++) { gb.tri(prev[i], cur[i + 1], prev[i + 1]); gb.tri(prev[i], cur[i], cur[i + 1]); } prev = cur; }
    const topX = p.x + dx * off(1), topZ = p.z + dz * off(1), topY = p.y + p.h;
    const cc = gb.v(topX, topY, topZ, 0, 1, 0, [0.3, 0.22, 0.15]);
    for (let i = 0; i < 7; i++) gb.tri(cc, prev[i + 1], prev[i]);
    const rs = new RNG(hash32(world.seed, Math.round(p.x * 10), Math.round(p.z * 10)));
    const nf = 11;
    for (let f = 0; f < nf; f++) {
      const a = f / nf * Math.PI * 2 + rs.range(-0.15, 0.15), L = rs.range(3.0, 4.2), hx = Math.cos(a), hz = Math.sin(a), px = -hz, pz = hx, up = rs.range(0.5, 1.1), SEG = 7;
      let pa: number[] | null = null;
      for (let s = 0; s <= SEG; s++) {
        const t = s / SEG, d = L * t, y = topY + up * d * 0.55 - 0.55 * d * d / L * 0.9 * (0.6 + t), w = 0.5 * Math.sin(Math.PI * Math.pow(t, 0.55)) * (1 - 0.3 * t) + 0.02;
        const c: V = [lerp(0.2, 0.34, t), lerp(0.4, 0.5, t), lerp(0.12, 0.14, t)];
        const cx = topX + hx * d, cz = topZ + hz * d, droop = Math.min(1, t * 1.4) * 0.12;
        const n = [-0.35 * hx, 0.9, -0.35 * hz];
        const l = lf.v(cx - px * w, y - droop, cz - pz * w, n[0], n[1], n[2], c), r = lf.v(cx + px * w, y - droop, cz + pz * w, n[0], n[1], n[2], c);
        if (pa) { lf.tri(pa[0], pa[1], r); lf.tri(pa[0], r, l); }
        pa = [l, r];
      }
    }
  }
  const rs = new RNG(hash32(world.seed, 77, Math.round(info.x)));
  for (const t of info.tufts) {
    const g = world.height(t.x, t.z), n = 5;
    for (let b = 0; b < n; b++) {
      const a = b / n * Math.PI * 2 + rs.range(0, 1), h = t.s * rs.range(0.4, 0.8), w = 0.05, lean = rs.range(0.1, 0.35);
      const bx = t.x + rs.range(-0.12, 0.12), bz = t.z + rs.range(-0.12, 0.12), c: V = [rs.range(0.22, 0.34), rs.range(0.4, 0.52), 0.12];
      const tx = Math.cos(a) * w, tz = Math.sin(a) * w;
      const base0 = lf.v(bx - tx, g - 0.04, bz - tz, 0, 1, 0, [0.2, 0.3, 0.1]), base1 = lf.v(bx + tx, g - 0.04, bz + tz, 0, 1, 0, [0.2, 0.3, 0.1]);
      const tip = lf.v(bx + Math.cos(a + 1.57) * lean * h, g + h, bz + Math.sin(a + 1.57) * lean * h, 0, 1, 0, c);
      lf.tri(base0, base1, tip);
    }
  }
  for (const r of info.rocks) {
    const g = world.height(r.x, r.z), q = new RNG(hash32(Math.round(r.x * 7), Math.round(r.z * 7)));
    addBox(gb, { k: "box", x: r.x, y: g + r.s * 0.15, z: r.z, sx: r.s * 1.6, sy: r.s * 0.9, sz: r.s * 1.3, yaw: q.range(0, 6), tx: q.range(-0.2, 0.2), tz: q.range(-0.2, 0.2), col: [0.52, 0.45, 0.36] });
  }
  const wg = new THREE.CircleGeometry(10.5, 64, 0, Math.PI * 2); wg.rotateX(-Math.PI / 2);
  const wp = wg.attributes.position; for (let i = 0; i < wp.count; i++) wp.setXYZ(i, wp.getX(i) + info.x, info.level, wp.getZ(i) + info.z);
  wg.deleteAttribute("uv");
  return { solid: gb.geometry(), leaves: lf.geometry(), water: wg };
}

export interface MirrorGeo { pane: THREE.BufferGeometry; body: THREE.BufferGeometry }
export function buildMirror(seed: number): MirrorGeo {
  const rs = new RNG(seed), out: V[] = [];
  const bot = -0.35, top = MIRROR_H, W = RIM_W, jag = () => rs.range(0, 0.38);
  out.push([-W, bot, 0]);
  for (let y = 0.2; y < top - 0.4; y += 0.42) out.push([-(W - (out.length % 2 ? jag() : jag() * 0.25)), y, 0]);
  for (let x = -W + 0.15; x < W - 0.1; x += 0.4) out.push([x, top - (out.length % 2 ? jag() * 1.2 : jag() * 0.3), 0]);
  for (let y = top - 0.5; y > 0.1; y -= 0.42) out.push([W - (out.length % 2 ? jag() : jag() * 0.25), y, 0]);
  out.push([W, bot, 0]);
  const pane = new GB(); pane.useUv = true; pane.useExtra = true;
  const rimOf = (x: number, y: number) => Math.max(0, Math.max(Math.abs(x) - OPEN_W / 2, y - 3.3, 0) / 0.6);
  const mk = (p: V) => pane.v(p[0], p[1], p[2], 0, 0, 1, [1, 1, 1], p[0], p[1], rimOf(p[0], p[1]));
  const c = mk([0, 1.6, 0]), ids = out.map(mk);
  for (let i = 0; i < ids.length; i++) pane.tri(c, ids[(i + 1) % ids.length], ids[i]);
  const body = new GB(), T = 0.09, ctr: V = [0, 1.6, -T / 2], edge: V = [0.2, 0.22, 0.2];
  for (let i = 0; i < out.length; i++) {
    const a = out[i], b = out[(i + 1) % out.length];
    body.quadOut([[a[0], a[1], 0.0], [b[0], b[1], 0.0], [b[0], b[1], -T], [a[0], a[1], -T]], ctr, edge);
  }
  return { pane: pane.geometry(), body: body.geometry() };
}

export function buildSlab(r: number, thick: number, seed: number, rough = 1): THREE.BufferGeometry {
  const gb = new GB(), rs = new RNG(seed), N = 34;
  const lip: V[] = [];
  const rim = Array.from({ length: N }, (_, i) => { const a = i / N * Math.PI * 2; return rimAt(r, seed, a); });
  const prof: [number, number][] = [[0, 0], [0.55, 0], [1, 0], [1.05, 0.07], [0.9, 0.16], [0.95, 0.24], [0.74, 0.36], [0.68, 0.5], [0.46, 0.64], [0.36, 0.82], [0.15, 0.98], [0, 1.15]];
  const rings = prof.map(([pr, pd], k) => Array.from({ length: N }, (_, i): V => {
    const a = i / N * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    const under = k > 2 && k < prof.length - 1;
    const n1 = vnoise(c * 3.1 + k * 0.6, sn * 3.1 - k * 0.4, seed + 1) - 0.5, n2 = vnoise(c * 8 + k * 1.7, sn * 8 + k, seed + 2) - 0.5;
    const rr = rim[i] * pr * (under ? 1 + (n1 * 0.55 + n2 * 0.25) * rough : 1);
    const y = k <= 2 ? 0 : -thick * pd * (1 + (vnoise(c * 4 + pr * 6, sn * 4 - pr * 5, seed + 3) - 0.4) * 0.9);
    return [c * rr, Math.min(k <= 2 ? 0 : -0.08, y), sn * rr];
  }));
  const strata = (y: number, top: boolean): V => {
    if (top) { const k = 0.93 + 0.14 * vnoise(y, rs.next() * 3, 9); return [0.74 * k, 0.54 * k, 0.35 * k]; }
    const band = vnoise(-y * 2.7 / Math.max(1, thick * 0.35), seed % 13, 21), k = (0.7 + 0.6 * band) * (0.9 + 0.2 * rs.next()) * (1 - 0.35 * Math.min(1, -y / thick));
    return [0.5 * k, 0.32 * k, 0.21 * k];
  };
  const face = (p: V, q: V, t: V, top: boolean) => {
    const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = t[0] - p[0], vy = t[1] - p[1], vz = t[2] - p[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    if (l < 1e-7) return;
    const col = strata((p[1] + q[1] + t[1]) / 3, top);
    const [a, b, c] = [p, q, t].map((v) => gb.v(v[0], v[1], v[2], nx / l, ny / l, nz / l, col));
    gb.tri(a, b, c);
  };
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, A = rings[k], B = rings[k + 1];
    face(A[i], B[j], B[i], k < 2); face(A[i], A[j], B[j], k < 2);
  }
  void lip;
  const rock = (x: number, y: number, z: number, s: number) => {
    const j = () => s * rs.range(0.55, 1.35);
    const P: V[] = [[x + j(), y, z], [x - j(), y, z], [x, y + j() * 0.8, z], [x, y - j(), z], [x, y, z + j()], [x, y, z - j()]];
    for (const [a, b, c] of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [0, 4, 3], [4, 1, 3], [1, 5, 3], [5, 0, 3]]) face(P[a], P[b], P[c], false);
  };
  for (let i = Math.round(10 + r * 6); i > 0; i--) {
    const a = rs.range(0, 6.28), s = rs.chance(0.12) ? rs.range(0.3, 0.6) * Math.min(2, r / 3) : rs.range(0.04, 0.2);
    const under = rs.chance(0.6), d = under ? rs.range(0.1, 0.8) * r : r * 1.15 + s + rs.range(0, r * 0.45);
    rock(Math.cos(a) * d, under ? -thick * rs.range(0.9, 1.9) : -rs.range(0.4, thick), Math.sin(a) * d, s);
  }
  return gb.geometry();
}
export function sandFall(r: number, thick: number, seed: number, uTime: { value: number }): THREE.Points {
  const rs = new RNG(seed + 5), per = Math.round(14 + r * 3), n = per * 3, pos = new Float32Array(n * 3), ph = new Float32Array(n);
  const spouts = Array.from({ length: 3 }, () => [rs.range(0, 6.28), rs.range(0.75, 0.95) * r]);
  for (let i = 0; i < n; i++) { const [a, d] = spouts[i % 3]; pos.set([Math.cos(a) * d + rs.range(-0.1, 0.1), -0.25, Math.sin(a) * d + rs.range(-0.1, 0.1)], i * 3); ph[i] = (Math.floor(i / 3) + rs.next() * 0.6) / per; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("aP", new THREE.BufferAttribute(ph, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime, uLen: { value: thick + 2 } },
    vertexShader: `attribute float aP; uniform float uTime, uLen; varying float vA;
      #include <fog_pars_vertex>
      void main(){
        float f = fract(aP + uTime * 0.09); vec3 p = position; p.y -= f * uLen; p.x += sin(aP * 37.0) * f * 0.6; p.z += cos(aP * 53.0) * f * 0.6;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp((260.0 + 520.0 * f) / -mvPosition.z, 1.0, 46.0); vA = 0.2 * smoothstep(0.0, 0.12, f) * (1.0 - f);
        #include <fog_vertex>
      }`,
    fragmentShader: `varying float vA;
      #include <fog_pars_fragment>
      void main(){
        float a = smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5)) * vA;
        #ifdef USE_FOG
          a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
        #endif
        gl_FragColor = vec4(0.5, 0.29, 0.16, a);
      }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; return pts;
}
export function buildIsleTop(l: LowgInfo, world: World): THREE.BufferGeometry {
  const gb = new GB(), R = l.isle.r, rings = 12, seg = 36, ids: number[][] = [];
  const sand: V = [0.86, 0.68, 0.45];
  for (let k = 0; k <= rings; k++) {
    const rr = R * k / rings, row: number[] = [];
    for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2, x = l.isle.x + Math.cos(a) * rr, z = l.isle.z + Math.sin(a) * rr, y = world.isleTop(l, x, z); row.push(gb.v(Math.cos(a) * rr, y - l.isle.top, Math.sin(a) * rr, 0, 1, 0, sand)); }
    ids.push(row);
  }
  for (let k = 0; k < rings; k++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; gb.tri(ids[k][i], ids[k][j], ids[k + 1][j]); gb.tri(ids[k][i], ids[k + 1][j], ids[k + 1][i]); }
  const g = gb.geometry(); g.computeVertexNormals();
  return g;
}
