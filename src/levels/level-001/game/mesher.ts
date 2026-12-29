import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { B, BAY, C, CH, DOOR_H, E, N, RNG, S, SURF, T, hash01, hash32, isSolidEdge } from "./core";
import type { Chunk, Fixture, Pillar } from "./world";
import { World } from "./world";
import { furniture, type Furn } from "./base";
import { almondBottleStockGeometry } from "../../../shared/objects/almond-bottle";
import { rationTinGeometry } from "../../../shared/objects/ration-tin";

type V3 = [number, number, number];
const mod = (a: number, b: number) => ((a % b) + b) % b;

type Env = { t: V3; wet: number; gw: number; ut: number };

export class GB {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; tint: number[] = []; info: number[] = []; ex: number[] = []; idx: number[] = [];
  n = 0;
  surf = 0; mul: V3 = [1, 1, 1]; flat = false; aux = 0; cH = 0; inten = 0;
  private cache = new Map<number, Env>();
  constructor(public w: World) {}
  env(x: number, z: number): Env {
    const key = (Math.round(x / C) + 8192) * 16384 + (Math.round(z / C) + 8192);
    let e = this.cache.get(key);
    if (!e) {
      const b = this.w.blend(Math.round(x / C) * C, Math.round(z / C) * C);
      e = { t: b.tint as V3, wet: b.wet, gw: b.w[S.GARDEN], ut: this.w.utility(x, z) };
      this.cache.set(key, e);
    }
    return e;
  }
  mat(surf: number, mul: V3 = [1, 1, 1], aux = 0, flat = false) { this.surf = surf; this.mul = mul; this.aux = aux; this.flat = flat; }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, v);
    const e = this.env(x, z);
    if (this.flat) this.tint.push(this.mul[0], this.mul[1], this.mul[2]);
    else this.tint.push(e.t[0] * this.mul[0], e.t[1] * this.mul[1], e.t[2] * this.mul[2]);
    if (this.surf === SURF.FIXTURE || this.surf === SURF.EXIT) this.info.push(this.surf, this.inten, this.aux, 0);
    else this.info.push(this.surf, e.wet, this.aux, this.cH);
    this.ex.push(e.gw, e.ut);
    this.n++;
  }
  quad(a: V3, b: V3, c: V3, d: V3) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i = this.n;
    this.vert(a[0], a[1], a[2], nx, ny, nz, 0, 0); this.vert(b[0], b[1], b[2], nx, ny, nz, 1, 0);
    this.vert(c[0], c[1], c[2], nx, ny, nz, 1, 1); this.vert(d[0], d[1], d[2], nx, ny, nz, 0, 1);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  vface(axis: number, fixed: number, a0: number, a1: number, y0: number, y1: number, sign: number) {
    if (y1 - y0 < 1e-4 || a1 - a0 < 1e-4) return;
    if (axis === 0) {
      if (sign > 0) this.quad([fixed, y0, a1], [fixed, y0, a0], [fixed, y1, a0], [fixed, y1, a1]);
      else this.quad([fixed, y0, a0], [fixed, y0, a1], [fixed, y1, a1], [fixed, y1, a0]);
    } else if (sign > 0) this.quad([a0, y0, fixed], [a1, y0, fixed], [a1, y1, fixed], [a0, y1, fixed]);
    else this.quad([a1, y0, fixed], [a0, y0, fixed], [a0, y1, fixed], [a1, y1, fixed]);
  }
  hface(y: number, x0: number, z0: number, x1: number, z1: number, up: boolean) {
    if (up) this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);
    else this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: { top?: boolean; bottom?: boolean; sides?: number } = {}) {
    const s = o.sides ?? 15;
    if (s & 1) this.vface(0, x1, z0, z1, y0, y1, 1);
    if (s & 2) this.vface(0, x0, z0, z1, y0, y1, -1);
    if (s & 4) this.vface(1, z1, x0, x1, y0, y1, 1);
    if (s & 8) this.vface(1, z0, x0, x1, y0, y1, -1);
    if (o.top !== false) this.hface(y1, x0, z0, x1, z1, true);
    if (o.bottom !== false) this.hface(y0, x0, z0, x1, z1, false);
  }
  obox(cx: number, y0: number, cz: number, lx: number, ly: number, lz: number, ang: number, o: { top?: boolean; bottom?: boolean } = {}) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const P = (u: number, v: number, y: number): V3 => [cx + u * c - v * s, y, cz + u * s + v * c];
    const hx = lx / 2, hz = lz / 2, y1 = y0 + ly;
    this.quad(P(hx, hz, y0), P(hx, -hz, y0), P(hx, -hz, y1), P(hx, hz, y1));
    this.quad(P(-hx, -hz, y0), P(-hx, hz, y0), P(-hx, hz, y1), P(-hx, -hz, y1));
    this.quad(P(-hx, hz, y0), P(hx, hz, y0), P(hx, hz, y1), P(-hx, hz, y1));
    this.quad(P(hx, -hz, y0), P(-hx, -hz, y0), P(-hx, -hz, y1), P(hx, -hz, y1));
    if (o.top !== false) this.quad(P(-hx, hz, y1), P(hx, hz, y1), P(hx, -hz, y1), P(-hx, -hz, y1));
    if (o.bottom !== false) this.quad(P(-hx, -hz, y0), P(hx, -hz, y0), P(hx, hz, y0), P(-hx, hz, y0));
  }
  cyl(a: V3, b: V3, r: number, seg = 8, caps = true) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return;
    const d: V3 = [dx / len, dy / len, dz / len];
    let up: V3 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u: V3 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
    const ul = Math.hypot(...u); u = [u[0] / ul, u[1] / ul, u[2] / ul];
    up = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const base = this.n;
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      const nx = u[0] * c + up[0] * s, ny = u[1] * c + up[1] * s, nz = u[2] * c + up[2] * s;
      this.vert(a[0] + nx * r, a[1] + ny * r, a[2] + nz * r, nx, ny, nz, i / seg, 0);
      this.vert(b[0] + nx * r, b[1] + ny * r, b[2] + nz * r, nx, ny, nz, i / seg, 1);
    }
    for (let i = 0; i < seg; i++) { const k = base + i * 2; this.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    if (caps) for (const [p, sg] of [[a, -1], [b, 1]] as [V3, number][]) {
      const c0 = this.n;
      this.vert(p[0], p[1], p[2], d[0] * sg, d[1] * sg, d[2] * sg, 0.5, 0.5);
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
        this.vert(p[0] + (u[0] * c + up[0] * s) * r, p[1] + (u[1] * c + up[1] * s) * r, p[2] + (u[2] * c + up[2] * s) * r, d[0] * sg, d[1] * sg, d[2] * sg, 0, 0);
      }
      for (let i = 0; i < seg; i++) { if (sg > 0) this.idx.push(c0, c0 + 1 + i, c0 + 2 + i); else this.idx.push(c0, c0 + 2 + i, c0 + 1 + i); }
    }
  }
  tube(pts: V3[], r: number, seg = 8) {
    for (let i = 0; i < pts.length - 1; i++) this.cyl(pts[i], pts[i + 1], r, seg, i === 0 || i === pts.length - 2);
  }
  lathe(cx: number, cz: number, prof: [number, number][], seg = 16, cap = false) {
    const base = this.n;
    for (let k = 0; k < prof.length; k++) {
      const [r, y] = prof[k];
      const p0 = prof[Math.max(0, k - 1)], p1 = prof[Math.min(prof.length - 1, k + 1)];
      const dr = p1[0] - p0[0], dy = p1[1] - p0[1];
      const l = Math.hypot(dr, dy) || 1;
      const nr = dy / l, ny = -dr / l;
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
        this.vert(cx + c * r, y, cz + s * r, c * nr, ny, s * nr, i / seg, k / (prof.length - 1));
      }
    }
    for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < seg; i++) {
      const a = base + k * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
      this.idx.push(a, c, b, b, c, d);
    }
    if (cap) {
      const [r, y] = prof[prof.length - 1];
      const c0 = this.n;
      this.vert(cx, y, cz, 0, 1, 0, 0.5, 0.5);
      for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2; this.vert(cx + Math.cos(t) * r, y, cz + Math.sin(t) * r, 0, 1, 0, 0, 0); }
      for (let i = 0; i < seg; i++) this.idx.push(c0, c0 + 2 + i, c0 + 1 + i);
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("aTint", new THREE.Float32BufferAttribute(this.tint, 3));
    g.setAttribute("aInfo", new THREE.Float32BufferAttribute(this.info, 4));
    g.setAttribute("aEx", new THREE.Float32BufferAttribute(this.ex, 2));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    return g;
  }
}

const bottle = mergeVertices(almondBottleStockGeometry()), tin = mergeVertices(rationTinGeometry(true));

function shared(g: GB, m: THREE.BufferGeometry, x: number, y: number, z: number, mul: number[]) {
  const p = m.attributes.position, n = m.attributes.normal, c = m.attributes.color;
  const base = g.n;
  for (let i = 0; i < m.index!.count; i++) g.idx.push(base + m.index!.getX(i));
  for (let i = 0; i < p.count; i++) {
    g.mat(SURF.PLASTER, [c.getX(i) * mul[0], c.getY(i) * mul[1], c.getZ(i) * mul[2]]);
    g.vert(x + p.getX(i), y + p.getY(i), z + p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), 0, 0);
  }
}

function basePart(g: GB, f: Furn) {
  const { x0, y0, z0, x1, y1, z1 } = f, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, h = y1 - y0, r = Math.min(x1 - x0, z1 - z0) / 2;
  if (f.shape === "almond" || f.shape === "tin") shared(g, f.shape === "tin" ? tin : bottle, cx, y0, cz, f.tint);
  else if (f.shape === "round" && r < 0.075) g.lathe(cx, cz, [[r, y0], [r, y1]], 6, true);
  else if (f.shape === "round") {
    const c = Math.min(0.015, r * 0.3, h * 0.3);
    g.lathe(cx, cz, [[0, y0], [r - c, y0]], 8); g.lathe(cx, cz, [[r - c, y0], [r, y0 + c]], 8); g.lathe(cx, cz, [[r, y0 + c], [r, y1 - c]], 8);
    g.lathe(cx, cz, [[r, y1 - c], [r - c, y1]], 8, true);
  } else if (f.shape === "leg") {
    const p: [number, number][] = [[0.6, 0], [0.75, 0.06], [0.45, 0.14], [0.65, 0.3], [1, 0.55], [0.55, 0.78], [0.9, 0.86], [0.9, 1]];
    g.lathe(cx, cz, p.map(([k, t]): [number, number] => [r * k, y0 + h * t]), 8, true);
  } else if (f.shape === "soft" && Math.min(x1 - x0, h, z1 - z0) >= 0.035) {
    const c = Math.min(0.045, (x1 - x0) * 0.3, h * 0.3, (z1 - z0) * 0.3), lo = [x0, y0, z0], hi = [x1, y1, z1];
    const P = (s: number[], k: number) => [0, 1, 2].map((i) => (s[i] ? hi[i] : lo[i]) + (i === k ? 0 : s[i] ? -c : c)) as [number, number, number];
    const tri = (a: number[], b: number[], d: number[], e?: number[]) => {
      const q = e ?? d, u = b.map((v, i) => v - a[i]), v = d.map((w, i) => w - a[i]), mid = [cx, (y0 + y1) / 2, cz];
      const out = (u[1] * v[2] - u[2] * v[1]) * (a[0] - mid[0]) + (u[2] * v[0] - u[0] * v[2]) * (a[1] - mid[1]) + (u[0] * v[1] - u[1] * v[0]) * (a[2] - mid[2]) > 0;
      const l = (out ? [a, b, d, q] : [q, d, b, a]) as [number, number, number][];
      g.quad(l[0], l[1], l[2], l[3]);
    };
    for (let k = 0; k < 3; k++) {
      const [i, j] = [0, 1, 2].filter((n) => n !== k);
      for (const e of [0, 1]) { const s = (a: number, b: number) => { const o = [0, 0, 0]; o[k] = e; o[i] = a; o[j] = b; return o; }; tri(P(s(0, 0), k), P(s(1, 0), k), P(s(1, 1), k), P(s(0, 1), k)); }
      for (const a of [0, 1]) for (const b of [0, 1]) { const s = (e: number) => { const o = [0, 0, 0]; o[k] = e; o[i] = a; o[j] = b; return o; }; tri(P(s(0), i), P(s(1), i), P(s(1), j), P(s(0), j)); }
    }
    for (let n = 0; n < 8; n++) { const s = [n & 1, (n >> 1) & 1, (n >> 2) & 1], a = P(s, 0), b = P(s, 1), d = P(s, 2); tri(a, b, d, d); }
  } else g.box(x0, y0, z0, x1, y1, z1);
}

const PIPE_COL: V3[] = [[0.78, 0.8, 0.8], [0.46, 0.48, 0.51], [0.2, 0.2, 0.22], [0.5, 0.15, 0.13], [0.36, 0.42, 0.47]];
const ROOM_SURF = [SURF.WALL, SURF.BRICK, SURF.WALL, SURF.RUBBER, SURF.WALL, SURF.WALL];

export interface FurnCell { x0: number; z0: number; x1: number; z1: number; parts: Furn[]; lo: THREE.BufferGeometry }
const FURN_CELL = 15;
const FAR_BOTTLE = [0.72, 0.66, 0.45], FAR_TIN = [0.42, 0.44, 0.34];

export function furnitureGeometry(world: World, parts: Furn[], full: boolean): THREE.BufferGeometry {
  const g = new GB(world);
  for (const f of parts) {
    const w = f.x1 - f.x0, h = f.y1 - f.y0, d = f.z1 - f.z0;
    if (!full && Math.max(w, h, d) < 0.08) continue;
    const tint = full ? f.tint : f.shape === "almond" ? FAR_BOTTLE : f.shape === "tin" ? FAR_TIN : f.tint;
    g.mat(f.surf, tint as V3);
    if (full) basePart(g, f);
    else g.box(f.x0, f.y0, f.z0, f.x1, f.y1, f.z1, { top: f.y1 < 1.9 });
  }
  return g.geometry();
}

function furnitureCells(world: World, parts: Furn[]): FurnCell[] {
  const cells = new Map<string, Furn[]>();
  for (const f of parts) {
    const key = Math.floor((f.x0 + f.x1) / 2 / FURN_CELL) + "," + Math.floor((f.z0 + f.z1) / 2 / FURN_CELL);
    let list = cells.get(key);
    if (!list) cells.set(key, (list = []));
    list.push(f);
  }
  return [...cells].map(([key, list]) => {
    const [i, j] = key.split(",").map(Number);
    return { x0: i * FURN_CELL, z0: j * FURN_CELL, x1: (i + 1) * FURN_CELL, z1: (j + 1) * FURN_CELL, parts: list, lo: furnitureGeometry(world, list, false) };
  });
}

export interface MeshResult { geo: THREE.BufferGeometry; tris: number; furn: FurnCell[] }

export function buildChunk(world: World, ch: Chunk): MeshResult {
  const g = new GB(world);
  const { cx, cz } = ch;
  const X0 = cx * CH, Z0 = cz * CH;
  const W = N + 2;
  const Hh = new Float32Array(W * W), Rf = new Uint8Array(W * W);
  for (let j = -1; j <= N; j++) for (let i = -1; i <= N; i++) {
    Hh[(j + 1) * W + i + 1] = world.ceilAt(cx * N + i, cz * N + j);
    Rf[(j + 1) * W + i + 1] = world.roofAt(cx * N + i, cz * N + j) ? 1 : 0;
  }
  const hc = (i: number, j: number) => Hh[(j + 1) * W + i + 1];
  const rc = (i: number, j: number) => Rf[(j + 1) * W + i + 1] === 1;
  const edgeAt = (ax: number, i: number, j: number) => (i >= 0 && j >= 0 && i < N && j < N ? (ax === 0 ? ch.ev : ch.eh)[j * N + i] : world.edge(ax, cx * N + i, cz * N + j));

  if (ch.corr) {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const rid = ch.rid[j * N + i];
      const x = X0 + i * C, z = Z0 + j * C;
      const rt = rid >= 0 ? ch.rooms[rid].type : -1;
      g.cH = hc(i, j);
      g.mat(rt === 3 ? SURF.RUBBER : rt === 2 ? SURF.CORRFLOOR : SURF.CORRFLOOR, rt === 3 ? [0.9, 0.9, 0.95] : [1.05, 1.0, 0.95]);
      g.hface(0, x, z, x + C, z + C, true);
      g.mat(rt === 3 ? SURF.RUBBER : SURF.CEIL, [1.2, 1.18, 1.1]);
      g.hface(g.cH, x, z, x + C, z + C, false);
    }
  } else {
    const bi0 = cx * (N / B), bj0 = cz * (N / B);
    for (let bj = bj0; bj < bj0 + N / B; bj++) for (let bi = bi0; bi < bi0 + N / B; bi++) {
      const bay = world.bayAt(bi, bj);
      const x0 = bi * BAY, z0 = bj * BAY;
      g.cH = bay.h;
      const fs = bay.sector === S.FABLED ? SURF.PLANK : SURF.FLOOR;
      g.mat(fs, bay.sector === S.GILD ? [0.86, 0.76, 0.64] : [1, 1, 1], bay.stripes);
      g.hface(0, x0, z0, x0 + BAY, z0 + BAY, true);
      const cs = bay.sector === S.GILD && bay.h > 4.4 ? SURF.STEELCEIL : SURF.CEIL;
      g.mat(cs, cs === SURF.STEELCEIL ? [0.26, 0.23, 0.2] : [1, 1, 1]);
      if (!bay.roof) g.hface(bay.h, x0, z0, x0 + BAY, z0 + BAY, false);
      else {
        for (let lj = 0; lj < B; lj++) for (let li = 0; li < B; li++) {
          const gi = bi * B + li, gj = bj * B + lj;
          const x = gi * C, z = gj * C;
          const inRoom = world.inRoom(bay, gi, gj);
          g.mat(inRoom ? SURF.CEIL : cs, !inRoom && cs === SURF.STEELCEIL ? [0.26, 0.23, 0.2] : [1, 1, 1]);
          if (inRoom) {
            g.hface(3.0, x, z, x + C, z + C, false);
            g.mat(SURF.CEIL, [0.8, 0.8, 0.8]);
            g.hface(3.0, x, z, x + C, z + C, true);
            g.mat(cs, cs === SURF.STEELCEIL ? [0.26, 0.23, 0.2] : [1, 1, 1]);
          }
          g.hface(bay.h, x, z, x + C, z + C, false);
        }
      }
    }
  }

  const solid = (ax: number, i: number, j: number) => isSolidEdge(edgeAt(ax, i, j));
  const wallSurf = (i: number, j: number): [number, V3] => {
    if (ch.corr) {
      const rid = i >= 0 && j >= 0 && i < N && j < N ? ch.rid[j * N + i] : -1;
      if (rid >= 0) { const t = ch.rooms[rid].type; return [ROOM_SURF[t], t === 3 ? [0.9, 0.9, 0.96] : t === 4 ? [1.1, 1.05, 0.95] : [1.25, 1.22, 1.15]]; }
      return [SURF.WALL, [1.28, 1.25, 1.18]];
    }
    const bay = world.bayAt(Math.floor((cx * N + i) / B), Math.floor((cz * N + j) / B));
    switch (bay.sector) {
      case S.GILD: return [SURF.PLASTER, [1.08, 1.06, 1.0]];
      case S.FABLED: {
        const q = hash01(world.seed, 0xfab, Math.floor((cx * N + i) / B), Math.floor((cz * N + j) / B));
        return [SURF.PLASTER, q < 0.4 ? [0.95, 0.62, 0.28] : q < 0.7 ? [0.85, 0.3, 0.2] : [0.5, 0.36, 0.25]];
      }
      default: return [SURF.WALL, [1, 1, 1]];
    }
  };

  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (let ax = 0; ax < 2; ax++) {
    const t = (ax === 0 ? ch.ev : ch.eh)[j * N + i];
    const ai = ax === 0 ? i - 1 : i, aj = ax === 0 ? j : j - 1;
    const hA = hc(ai, aj), hB = hc(i, j), rA = rc(ai, aj), rB = rc(i, j);
    const gi = cx * N + i, gj = cz * N + j;
    const F = ax === 0 ? gi * C : gj * C;
    const s0 = ax === 0 ? gj * C : gi * C, s1 = s0 + C;
    if (t === E.NONE) {
      if (Math.abs(hA - hB) > 0.01) {
        const hi = Math.max(hA, hB), lo = Math.min(hA, hB);
        g.mat(SURF.WALL, [0.92, 0.92, 0.92]);
        const toB = hB > hA;
        g.vface(ax, F, s0, s1, lo, hi, (toB ? 1 : -1));
      }
      continue;
    }
    const fA = rB && !rA ? hB : hA, fB = rA && !rB ? hA : hB;
    const hw = T / 2;
    const [sA, mA] = wallSurf(ai, aj), [sB, mB] = wallSurf(i, j);
    if (t === E.GAP || t === E.DOOR) {
      const lintel = DOOR_H;
      if (t === E.DOOR) {
        const before = edgeAt(ax, ax === 0 ? i : i - 1, ax === 0 ? j - 1 : j), after = edgeAt(ax, ax === 0 ? i : i + 1, ax === 0 ? j + 1 : j);
        const d = hw + 0.015;
        const frame = (a: number, b: number, y0: number, y1: number) => { if (ax === 0) g.box(F - d, y0, a, F + d, y1, b, {}); else g.box(a, y0, F - d, b, y1, F + d, {}); };
        g.mat(SURF.METAL, [0.34, 0.37, 0.37]);
        if (before !== E.DOOR) frame(s0, s0 + 0.09, 0, 2.13);
        if (after !== E.DOOR) frame(s1 - 0.09, s1, 0, 2.13);
        frame(s0, s1, 2.13, lintel);
      }
      g.mat(sA, mA); if (fA > lintel) g.vface(ax, F - hw, s0, s1, lintel, fA, -1);
      g.mat(sB, mB); if (fB > lintel) g.vface(ax, F + hw, s0, s1, lintel, fB, 1);
      g.mat(SURF.WALL, [0.8, 0.8, 0.8]);
      if (ax === 0) g.hface(lintel, F - hw, s0, F + hw, s1, false); else g.hface(lintel, s0, F - hw, s1, F + hw, false);
      continue;
    }
    const prevSolid = ax === 0 ? solid(0, i, j - 1) : solid(1, i - 1, j);
    const nextSolid = ax === 0 ? solid(0, i, j + 1) : solid(1, i + 1, j);
    const perp0 = ax === 0 ? solid(1, i - 1, j) || solid(1, i, j) : solid(0, i, j - 1) || solid(0, i, j);
    const perp1 = ax === 0 ? solid(1, i - 1, j + 1) || solid(1, i, j + 1) : solid(0, i + 1, j - 1) || solid(0, i + 1, j);
    const e0 = prevSolid || perp0, e1 = nextSolid || perp1;
    const opens = (o: number) => { const q = edgeAt(ax, ax === 0 ? i : i + o, ax === 0 ? j + o : j); return q === E.GAP || q === E.DOOR; };
    const a0 = s0 - (e0 ? hw : 0), a1 = s1 + (e1 ? hw : 0);
    const maxH = Math.max(fA, fB);
    if (t === E.FRAME) {
      const hwl = Math.min(fA, fB, 3.2);
      const r = hash01(world.seed, 0xf7a, gi, gj, ax);
      g.mat(SURF.METAL, [0.55, 0.58, 0.6], 0, false);
      for (let k = 0; k < 5; k++) {
        const s = s0 + 0.05 + k * (C / 4.2);
        if (ax === 0) g.box(F - 0.045, 0, s, F + 0.045, hwl, s + 0.035, { top: false, bottom: false });
        else g.box(s, 0, F - 0.045, s + 0.035, hwl, F + 0.045, { top: false, bottom: false });
      }
      if (ax === 0) { g.box(F - 0.045, 0, s0, F + 0.045, 0.05, s1, { bottom: false }); g.box(F - 0.045, hwl - 0.05, s0, F + 0.045, hwl, s1); }
      else { g.box(s0, 0, F - 0.045, s1, 0.05, F + 0.045, { bottom: false }); g.box(s0, hwl - 0.05, F - 0.045, s1, hwl, F + 0.045); }
      if (r < 0.62) {
        g.mat(SURF.PLASTER, [1.05, 1.03, 0.98]);
        const top = r < 0.3 ? hwl : hwl * 0.58 + (r * 3 % 0.3);
        if (r < 0.4 || true) g.vface(ax, F - 0.06, s0, s1, 0, top, r < 0.31 ? 1 : -1);
        if (r < 0.2) { g.vface(ax, F + 0.06, s0, s1, 0, hwl, 1); }
      }
      continue;
    }
    if (t === E.PANEL) {
      const hwl = Math.min(fA, fB, 3.3);
      for (const sd of [-1, 1] as const) {
        const f = F + sd * hw;
        g.mat(SURF.WOOD, [0.24, 0.15, 0.1]); g.vface(ax, f, s0, s1, 0, 0.95, sd);
        const hasWin = hash01(world.seed, 0x31, gi, gj, ax) < 0.75;
        g.mat(hasWin ? SURF.GLASS : SURF.WOOD, hasWin ? [0.62, 0.56, 0.36] : [0.09, 0.065, 0.05]); g.vface(ax, f, s0, s1, 0.95, 2.3, sd);
        g.mat(SURF.WOOD, [0.3, 0.19, 0.12]); g.vface(ax, f, s0, s1, 2.3, hwl, sd);
        g.mat(SURF.WOOD, [0.16, 0.1, 0.07]);
        for (const y of [0.92, 1.75, 2.28]) {
          const lo = Math.min(F, F + sd * (hw + 0.025)), hi = Math.max(F, F + sd * (hw + 0.025));
          if (ax === 0) g.box(lo, y, s0, hi, y + 0.07, s1, {}); else g.box(s0, y, lo, s1, y + 0.07, hi, {});
        }
        g.mat(SURF.WOOD, [0.26, 0.18, 0.13]);
        const f2 = F + sd * (hw + 0.02);
        for (const sp of [s0, s0 + C / 3, s0 + (2 * C) / 3, s1 - 0.06]) {
          if (ax === 0) g.box(Math.min(F, f2) - 0.0, 0.95, sp, Math.max(F, f2), 2.3, sp + 0.06, { sides: 3 + 4 + 8 - 3, top: false, bottom: false });
          else g.box(sp, 0.95, Math.min(F, f2), sp + 0.06, 2.3, Math.max(F, f2), { sides: 1 + 2, top: false, bottom: false });
        }
      }
      g.mat(SURF.WOOD, [0.3, 0.21, 0.15]);
      if (ax === 0) g.hface(hwl, F - hw, a0, F + hw, a1, true); else g.hface(hwl, a0, F - hw, a1, F + hw, true);
      if (!e0) g.vface(1 - ax, ax === 0 ? a0 : a0, F - hw, F + hw, 0, hwl, -1);
      if (!e1) g.vface(1 - ax, a1, F - hw, F + hw, 0, hwl, 1);
      continue;
    }
    g.mat(sA, mA); g.vface(ax, F - hw, a0, a1, 0, fA, -1);
    g.mat(sB, mB); g.vface(ax, F + hw, a0, a1, 0, fB, 1);
    g.mat(SURF.WALL, [0.9, 0.9, 0.9]);
    if (!e0 || opens(-1)) g.vface(1 - ax, a0, F - hw, F + hw, 0, maxH, -1);
    if (!e1 || opens(1)) g.vface(1 - ax, a1, F - hw, F + hw, 0, maxH, 1);
    if (ch.corr === false && (rA !== rB)) {
    }
    if (!ch.corr) {
      const sec = world.bayAt(Math.floor(gi / B), Math.floor(gj / B)).sector;
      if (sec === S.AQUILA || sec === S.GOTHIC) {
        g.mat(SURF.FLOOR, [0.85, 0.85, 0.85]); g.cH = Math.min(hA, hB);
        if (ax === 0) { g.box(F - hw - 0.2, 0, a0, F - hw, 0.13, a1, { bottom: false, sides: 2 | 8 | 4 }); g.box(F + hw, 0, a0, F + hw + 0.2, 0.13, a1, { bottom: false, sides: 1 | 8 | 4 }); }
        else { g.box(a0, 0, F - hw - 0.2, a1, 0.13, F - hw, { bottom: false, sides: 8 | 1 | 2 }); g.box(a0, 0, F + hw, a1, 0.13, F + hw + 0.2, { bottom: false, sides: 4 | 1 | 2 }); }
      }
    }
    if (t === E.WALLD) {
      const mid = (s0 + s1) / 2;
      for (const sd of [-1, 1] as const) {
        const f = F + sd * (hw + 0.02);
        g.mat(SURF.METAL, [0.5, 0.56, 0.58]);
        if (ax === 0) g.box(Math.min(F + sd * hw, f), 0, mid - 0.5, Math.max(F + sd * hw, f), 2.12, mid + 0.5, { bottom: false, sides: sd > 0 ? 1 | 4 | 8 : 2 | 4 | 8 });
        else g.box(mid - 0.5, 0, Math.min(F + sd * hw, f), mid + 0.5, 2.12, Math.max(F + sd * hw, f), { bottom: false, sides: sd > 0 ? 4 | 1 | 2 : 8 | 1 | 2 });
        g.mat(SURF.METAL, [0.22, 0.23, 0.25]);
        const f3 = F + sd * (hw + 0.05);
        if (ax === 0) g.box(Math.min(f, f3), 1.0, mid + 0.3, Math.max(f, f3), 1.1, mid + 0.42, {});
        else g.box(mid + 0.3, 1.0, Math.min(f, f3), mid + 0.42, 1.1, Math.max(f, f3), {});
      }
    }
  }

  for (const e of ch.exits) rustyDoor(g, e, hash32(world.seed, Math.round(e.x), Math.round(e.z)));

  for (const p of ch.pillars) buildPillar(g, world, p);

  if (!ch.corr) {
    const bi0 = cx * (N / B), bj0 = cz * (N / B);
    for (let bj = bj0; bj < bj0 + N / B; bj++) for (let bi = bi0; bi < bi0 + N / B; bi++) bayDecor(g, world, ch, bi, bj);
  } else corridorDecor(g, world, ch);

  for (const f of ch.fixtures) buildFixture(g, f, world);

  return { geo: g.geometry(), tris: g.idx.length / 3, furn: furnitureCells(world, furniture(world.baseAt(ch.cx * N, ch.cz * N), ch.cx, ch.cz)) };
}

function buildPillar(g: GB, w: World, p: Pillar) {
  const { x, z, h } = p;
  const hx = p.w / 2, hz = p.d / 2;
  if (p.sector === S.GOTHIC) {
    g.mat(SURF.PILLAR, [0.95, 0.93, 0.88]);
    g.box(x - 0.34, 0, z - 0.34, x + 0.34, 0.45, z + 0.34, { top: true, bottom: false });
    const r0 = 0.28, R = 3.82, fl = Math.min(2.0, h - 1.6), y0 = h - fl;
    const prof: [number, number][] = [[r0, 0.45]];
    prof.push([r0, y0]);
    for (let k = 1; k <= 9; k++) { const t = k / 9; prof.push([r0 + (R - r0) * Math.pow(t, 2.3), y0 + fl * t]); }
    g.lathe(x, z, prof, 20);
    return;
  }
  if (p.kind === 1) {
    g.mat(SURF.PILLAR, [1, 1, 1]);
    g.lathe(x, z, [[hx, 0], [hx, h]], 14);
    g.lathe(x, z, [[hx + 0.12, 0], [hx + 0.12, 0.12], [hx, 0.12]], 14);
    return;
  }
  if (p.kind === 2) {
    g.mat(SURF.WOOD, [0.34, 0.24, 0.17]);
    g.box(x - hx, 0, z - hz, x + hx, h, z + hz, { bottom: false, top: false });
    g.box(x - hx - 0.06, 0, z - hz - 0.06, x + hx + 0.06, 0.18, z + hz + 0.06, { bottom: false });
    g.box(x - hx - 0.1, h - 0.45, z - hz - 0.1, x + hx + 0.1, h - 0.3, z + hz + 0.1, { bottom: false });
    return;
  }
  g.mat(SURF.PILLAR, p.sector === S.GILD ? [0.62, 0.52, 0.41] : [1, 1, 1]);
  g.box(x - hx, 0, z - hz, x + hx, h, z + hz, { bottom: false, top: false });
  if (p.sector === S.OURO) {
    const r = new RNG(hash32(w.seed, 0x9a7, Math.round(x), Math.round(z)));
    const cols: V3[] = [[1.2, 0.9, 0.4], [1.1, 1.05, 0.92], [0.5, 0.42, 0.34], [1.05, 0.66, 0.55]];
    for (let k = 0; k < 28; k++) {
      g.mat(SURF.PLASTER, r.pick(cols), 0, true);
      const f = r.int(0, 3), sg = f % 2 ? 1 : -1, half = f < 2 ? hz : hx;
      const wd = r.range(0.03, 0.14), c = r.range(-half + wd, half - wd), y = r.range(0.1, 2.4), t = r.range(0.04, 0.35), d = 0.006 + k * 0.0002;
      if (f < 2) g.box(x + sg * (hx + d) - 0.002, y, z + c - wd, x + sg * (hx + d) + 0.002, Math.min(h, y + t), z + c + wd, {});
      else g.box(x + c - wd, y, z + sg * (hz + d) - 0.002, x + c + wd, Math.min(h, y + t), z + sg * (hz + d) + 0.002, {});
    }
  }
  if (p.sector === S.AQUILA || p.sector === S.GARDEN) {
    g.mat(SURF.PILLAR, [0.7, 0.7, 0.7]);
    g.box(x - hx - 0.06, 0, z - hz - 0.06, x + hx + 0.06, 0.16, z + hz + 0.06, { bottom: false });
  }
  if (p.sector === S.GARDEN) {
    const r = new RNG(hash32(w.seed, 0x7e, Math.round(x), Math.round(z)));
    g.mat(SURF.MOSS, [0.55, 0.85, 0.45], 0, true);
    const nv = r.int(3, 6);
    for (let k = 0; k < nv; k++) {
      const face = r.int(0, 3), off = r.range(-0.8, 0.8);
      const bottom = r.range(0.0, 1.4), wv = r.range(0.05, 0.13);
      const sway = r.range(-0.06, 0.06);
      const top = h - r.range(0, 0.3);
      const sg = face % 2 === 0 ? 1 : -1;
      const segs = 4;
      for (let s = 0; s < segs; s++) {
        const y0 = bottom + ((top - bottom) * s) / segs, y1 = bottom + ((top - bottom) * (s + 1)) / segs;
        const o0 = off * hx + sway * Math.sin(s * 1.4), o1 = off * hx + sway * Math.sin((s + 1) * 1.4);
        if (face < 2) g.quad([x + sg * (hx + 0.025), y0, z + o0 - wv], [x + sg * (hx + 0.025), y0, z + o0 + wv], [x + sg * (hx + 0.025), y1, z + o1 + wv], [x + sg * (hx + 0.025), y1, z + o1 - wv]);
        else g.quad([x + o0 + wv, y0, z + sg * (hz + 0.025)], [x + o0 - wv, y0, z + sg * (hz + 0.025)], [x + o1 - wv, y1, z + sg * (hz + 0.025)], [x + o1 + wv, y1, z + sg * (hz + 0.025)]);
      }
    }
    g.mat(SURF.WOOD, [0.3, 0.24, 0.18], 0, true);
    for (let k = 0; k < r.int(1, 3); k++) {
      const a = r.range(0, Math.PI * 2);
      const pts: V3[] = [];
      let px = x + Math.cos(a) * hx, pz = z + Math.sin(a) * hz;
      for (let s = 0; s < 5; s++) { pts.push([px, 0.03 + 0.09 * Math.sin(s * 1.3), pz]); px += Math.cos(a + 0.3 * Math.sin(s)) * 0.8; pz += Math.sin(a + 0.3 * Math.sin(s)) * 0.8; }
      g.tube(pts, r.range(0.05, 0.1), 6);
    }
  }
}

function overgrowth(g: GB, x0: number, z0: number, h: number, r: RNG) {
  g.mat(SURF.LEAF, [1, 1, 1], 0, true);
  const card = (x: number, z: number, a: number, wd: number, y0: number, y1: number) => {
    const dx = (Math.cos(a) * wd) / 2, dz = (Math.sin(a) * wd) / 2;
    const p: V3 = [x - dx, y0, z - dz], q: V3 = [x + dx, y0, z + dz], s: V3 = [x + dx, y1, z + dz], t: V3 = [x - dx, y1, z - dz];
    g.quad(p, q, s, t); g.quad(q, p, t, s);
  };
  for (let k = 0; k < 16; k++) {
    const long = r.chance(0.3);
    card(x0 + r.range(0.4, 7.1), z0 + r.range(0.4, 7.1), r.range(0, Math.PI), r.range(0.15, 0.6), long ? r.range(0, 0.5) : r.range(1.7, 2.6), h);
  }
  for (let k = 0; k < 22; k++) {
    const x = x0 + r.range(0.3, 7.2), z = z0 + r.range(0.3, 7.2), a = r.range(0, Math.PI), y = r.range(0.12, 0.4);
    card(x, z, a, r.range(0.4, 0.9), 0, y); card(x, z, a + Math.PI / 2, r.range(0.4, 0.9), 0, y);
  }
}

function siteDress(g: GB, x0: number, z0: number, h: number, r: RNG) {
  g.mat(SURF.RUBBER, [0.22, 0.2, 0.18], 0, true);
  g.quad([x0, h - 0.015, z0], [x0 + BAY, h - 0.015, z0], [x0 + BAY, h - 0.015, z0 + BAY], [x0, h - 0.015, z0 + BAY]);
  g.inten = 1.6; g.mat(SURF.FIXTURE, [1, 0.88, 0.62], 0, true);
  const cz = z0 + 3.75, loop: V3[] = [];
  for (let s = 0; s <= 10; s++) loop.push([x0 + (BAY * s) / 10, h - 0.2 - 0.55 * Math.sin((Math.PI * s) / 10), cz]);
  if (r.chance(0.55)) g.tube(loop, 0.025, 5);
  g.mat(SURF.METAL, [0.3, 0.29, 0.27], 0, true);
  for (let k = 0; k < 4; k++) { const z = z0 + r.range(0.5, 7), y = h - r.range(0.12, 0.5); g.tube([[x0, y, z], [x0 + BAY, y, z]], r.range(0.03, 0.1), 6); }
  for (let k = 0; k < 6; k++) { const x = x0 + r.range(0.5, 7), z = z0 + r.range(0.5, 7); g.tube([[x, h, z], [x, h - r.range(0.3, 0.7), z]], 0.02, 4); }
  g.mat(SURF.PIPE, [0.55, 0.08, 0.05], 0, true);
  g.tube([[x0, h - 0.3, z0 + 1.6], [x0 + BAY, h - 0.3, z0 + 1.6]], 0.07, 6);
  if (r.chance(0.5)) g.tube([[x0 + 5.4, h - 0.45, z0], [x0 + 5.4, h - 0.45, z0 + BAY]], 0.05, 6);
  if (r.chance(0.35)) {
    g.mat(SURF.CLOTH, [0.75, 0.72, 0.65], 0, true);
    g.tube([[x0, h - 0.65, z0 + 4.6], [x0 + BAY, h - 0.65, z0 + 4.6]], 0.24, 8);
  }
  g.mat(SURF.PLASTER, [0.9, 0.82, 0.66], 0, true);
  for (let k = 0; k < 14; k++) {
    const x = x0 + r.range(0.3, 7.2), z = z0 + r.range(0.3, 7.2), s = r.range(0.04, 0.16);
    g.box(x - s, 0, z - s * 0.6, x + s, r.range(0.02, 0.07), z + s * 0.6, {});
  }
}

function pipeSpec(w: World, axis: number, L: number, m: number, k: number, ut: number) {
  const grp = Math.floor(m / 3);
  const p = 0.5 - k * 0.12 + ut * 0.5;
  if (hash01(w.seed, 0x91, axis, L, grp, k) >= p) return null;
  const q = hash32(w.seed, 0x92, axis, L, grp, k);
  return { r: 0.035 + (q % 5) * 0.012, col: PIPE_COL[(q >>> 4) % (hash01(w.seed, 0x93, L, grp) < 0.06 + ut * 0.2 ? 5 : 3)], off: ((q >>> 8) % 100) / 100 };
}

function bayDecor(g: GB, w: World, ch: Chunk, bi: number, bj: number) {
  const bay = w.bayAt(bi, bj);
  const x0 = bi * BAY, z0 = bj * BAY;
  const r = new RNG(hash32(w.seed, 0xdec, bi, bj));
  const sec = bay.sector;
  const ut = w.utility(x0 + 3, z0 + 3);
  if (sec === S.OURO) siteDress(g, x0, z0, bay.h, new RNG(hash32(w.seed, 0x517e, bi, bj)));
  if (sec === S.GARDEN) overgrowth(g, x0, z0, bay.h, new RNG(hash32(w.seed, 0x6a2, bi, bj)));
  for (let ax = 0; ax < 2; ax++) {
    const nb = ax === 0 ? w.bayAt(bi, bj - 1) : w.bayAt(bi - 1, bj);
    const lineH = Math.min(bay.h, nb.h);
    const L = ax === 0 ? bj : bi, m = ax === 0 ? bi : bj;
    const edgeCell = (k: number) => ax === 0 ? w.edge(1, bi * B + k, bj * B) : w.edge(0, bi * B, bj * B + k);
    let anyWall = false;
    for (let k = 0; k < B; k++) if (isSolidEdge(edgeCell(k))) anyWall = true;
    const s0 = ax === 0 ? x0 : z0, s1 = s0 + BAY, F = ax === 0 ? z0 : x0;
    const put = (a0: number, y0: number, f0: number, a1: number, y1: number, f1: number, o: { top?: boolean; bottom?: boolean; sides?: number } = {}) => {
      if (ax === 0) g.box(a0, y0, f0, a1, y1, f1, o); else g.box(f0, y0, a0, f1, y1, a1, o);
    };
    const pad = 0.32;
    if (!anyWall && (sec === S.AQUILA || sec === S.GILD || sec === S.OURO || sec === S.GARDEN)) {
      g.mat(SURF.PILLAR, sec === S.GILD ? [0.55, 0.46, 0.36] : [0.95, 0.95, 0.95]); g.cH = 0;
      put(s0 + pad, lineH - 0.5, F - 0.25, s1 - pad, lineH, F + 0.25, { top: false, sides: ax === 0 ? 4 | 8 : 1 | 2 });
    } else if (!anyWall && sec === S.FABLED) {
      g.mat(SURF.WOOD, [0.3, 0.21, 0.15]);
      put(s0, lineH - 0.4, F - 0.16, s1, lineH, F + 0.16, { top: false });

    }
    if (sec !== S.GOTHIC && !anyWall && lineH < 5.2) {
      const nk = ut > 0.4 ? 5 : 3;
      for (let k = 0; k < nk; k++) {
        const sp = pipeSpec(w, ax, L, m, k, ut);
        if (!sp) continue;
        const side = k % 2 === 0 ? 1 : -1;
        const f = F + side * (0.42 + 0.14 * Math.floor(k / 2) + sp.off * 0.05);
        const y = lineH - 0.16 - 0.17 * Math.floor(k / 2) - sp.r;
        g.mat(SURF.PIPE, sp.col, 0, true);
        const p0: V3 = ax === 0 ? [s0, y, f] : [f, y, s0];
        const p1: V3 = ax === 0 ? [s1, y, f] : [f, y, s1];
        g.cyl(p0, p1, sp.r, 8, true);
        const c1 = (s0 + s1) / 2 + (sp.off - 0.5) * 2;
        g.cyl(ax === 0 ? [c1 - 0.05, y, f] : [f, y, c1 - 0.05], ax === 0 ? [c1 + 0.05, y, f] : [f, y, c1 + 0.05], sp.r + 0.018, 8, true);
        const dq = hash01(w.seed, 0xd1a, ax, L, m, k);
        if (dq < 0.16 + ut * 0.5) {
          const dc = s0 + 1.6 + dq * 20;
          if (dc < s1 - 1) {
            const fy = y - sp.r;
            g.mat(SURF.METAL, [0.2, 0.2, 0.22], 0, true);
            const stemTop = y - sp.r - 0.14;
            const A: V3 = ax === 0 ? [dc, fy, f] : [f, fy, dc];
            const Bv: V3 = ax === 0 ? [dc, stemTop, f] : [f, stemTop, dc];
            g.cyl(A, Bv, 0.014, 6, true);
            if (dq < 0.09 + ut * 0.2) {
              g.mat(SURF.PIPE, [0.6, 0.12, 0.1], 0, true);
              g.cyl(ax === 0 ? [dc - 0.07, stemTop, f] : [f, stemTop, dc - 0.07], ax === 0 ? [dc + 0.07, stemTop, f] : [f, stemTop, dc + 0.07], 0.012, 6, true);
              g.cyl(ax === 0 ? [dc, stemTop, f - 0.07] : [f - 0.07, stemTop, dc], ax === 0 ? [dc, stemTop, f + 0.07] : [f + 0.07, stemTop, dc], 0.012, 6, true);
            } else {
              g.mat(SURF.METAL, [0.28, 0.28, 0.3], 0, true);
              const gy = stemTop - 0.08;
              if (ax === 0) { g.cyl([dc, gy, f], [dc, gy, f + 0.07 * side], 0.075, 14, true); g.mat(SURF.DIAL, [1, 1, 1], 0, true); g.quad([dc - 0.065, gy - 0.065, f + 0.0705 * side], [dc + 0.065, gy - 0.065, f + 0.0705 * side], [dc + 0.065, gy + 0.065, f + 0.0705 * side], [dc - 0.065, gy + 0.065, f + 0.0705 * side]); }
              else { g.cyl([f, gy, dc], [f + 0.07 * side, gy, dc], 0.075, 14, true); g.mat(SURF.DIAL, [1, 1, 1], 0, true); g.quad([f + 0.0705 * side, gy - 0.065, dc + 0.065], [f + 0.0705 * side, gy - 0.065, dc - 0.065], [f + 0.0705 * side, gy + 0.065, dc - 0.065], [f + 0.0705 * side, gy + 0.065, dc + 0.065]); }
            }
          }
        }
        const nx2 = ax === 0 ? w.bayAt(bi + 1, bj) : w.bayAt(bi, bj + 1);
        const nextLine = ax === 0 ? w.bayAt(bi + 1, bj - 1) : w.bayAt(bi - 1, bj + 1);
        const nH = Math.min(nx2.h, nextLine.h);
        if (Math.abs(nH - lineH) > 0.05 && pipeSpec(w, ax, L, m + 1, k, ut) && Math.floor((m + 1) / 3) === Math.floor(m / 3)) {
          const y2 = nH - 0.16 - 0.17 * Math.floor(k / 2) - sp.r;
          g.cyl(ax === 0 ? [s1, y, f] : [f, y, s1], ax === 0 ? [s1, y2, f] : [f, y2, s1], sp.r, 8, true);
        }
      }
      if (bay.dk === 3 && bay.sector === S.AQUILA) {
        g.mat(SURF.METAL, [0.4, 0.42, 0.44], 0, true);
        put(s0 + pad, lineH - 0.2, F - 0.3, s1 - pad, lineH - 0.17, F + 0.3, {});
        g.mat(SURF.PIPE, [0.12, 0.12, 0.13], 0, true);
        for (let k = 0; k < 4; k++) { const f = F - 0.2 + k * 0.13; g.cyl(ax === 0 ? [s0 + pad, lineH - 0.155, f] : [f, lineH - 0.155, s0 + pad], ax === 0 ? [s1 - pad, lineH - 0.155, f] : [f, lineH - 0.155, s1 - pad], 0.018, 6, true); }
      }
    }
  }
  if (sec === S.GILD && mod(bj, 2) === 0) {
    const y = bay.h - 0.95;
    const capW = w.bayAt(bi - 1, bj).sector !== S.GILD, capE = w.bayAt(bi + 1, bj).sector !== S.GILD;
    for (const zz of [z0 + 2.9, z0 + 4.0]) {
      g.mat(SURF.METAL, [0.34, 0.35, 0.36], 0, true);
      g.cyl([x0, y, zz], [x0 + BAY, y, zz], 0.34, 14, false);
      for (const hx of [1.2, 3.8, 6.3]) g.cyl([x0 + hx, y, zz], [x0 + hx + 0.08, y, zz], 0.37, 14, true);
      g.cyl([x0 + 2, bay.h, zz], [x0 + 2, y + 0.34, zz], 0.03, 6, true);
      if (capW) g.cyl([x0, y, zz], [x0 + 0.06, y, zz], 0.37, 14, true);
      if (capE) g.cyl([x0 + BAY - 0.06, y, zz], [x0 + BAY, y, zz], 0.37, 14, true);
    }
  }
  if (sec === S.OURO && !bay.roof) {
    if (r.next() < 0.3) {
      const sx = x0 + r.range(1.4, 4.2), sz = z0 + r.range(1.4, 5.5), lx = 2.4, lz = 1.2, hh = Math.min(bay.h - 0.5, 3.1);
      if (!w.inRoom(bay, Math.floor(sx / C), Math.floor(sz / C)) && !w.inRoom(bay, Math.floor((sx + lx) / C), Math.floor((sz + lz) / C))) {
        g.mat(SURF.METAL, [0.62, 0.64, 0.66], 0, true);
        for (const [px, pz] of [[0, 0], [lx, 0], [0, lz], [lx, lz]]) g.cyl([sx + px, 0, sz + pz], [sx + px, hh, sz + pz], 0.024, 8, true);
        for (const yy of [1.0, 2.0]) for (const [a, b2] of [[0, lx], [lx, lx]]) { void b2; void a; g.cyl([sx, yy, sz], [sx + lx, yy, sz], 0.02, 6, true); g.cyl([sx, yy, sz + lz], [sx + lx, yy, sz + lz], 0.02, 6, true); g.cyl([sx, yy, sz], [sx, yy, sz + lz], 0.02, 6, true); g.cyl([sx + lx, yy, sz], [sx + lx, yy, sz + lz], 0.02, 6, true); break; }
        g.cyl([sx, 0, sz], [sx + lx, 2.0, sz], 0.018, 6, true);
        g.mat(SURF.WOOD, [0.7, 0.55, 0.38], 0, true);
        g.box(sx, 1.0, sz + 0.1, sx + lx, 1.05, sz + lz - 0.1); g.box(sx + 0.4, 2.0, sz + 0.1, sx + lx, 2.05, sz + lz - 0.1);
        g.mat(SURF.METAL, [0.7, 0.7, 0.72], 0, true);
        const lz0 = sz + lz + 0.5;
        g.cyl([sx + 0.4, 0, lz0], [sx + 0.4, 2.35, lz0 - 0.55], 0.02, 6, true); g.cyl([sx + 0.8, 0, lz0], [sx + 0.8, 2.35, lz0 - 0.55], 0.02, 6, true);
        for (let k = 1; k < 8; k++) { const t = k / 8.5; g.cyl([sx + 0.4, 2.35 * t, lz0 - 0.55 * t], [sx + 0.8, 2.35 * t, lz0 - 0.55 * t], 0.013, 5, true); }
      }
    }
    if (r.next() < 0.35) {
      const tx = x0 + r.range(1, 6.4), tz = z0 + r.range(1, 6.4);
      if (!w.inRoom(bay, Math.floor(tx / C), Math.floor(tz / C))) {
        g.mat(SURF.METAL, [0.3, 0.32, 0.35], 0, true);
        const a = r.range(0, 3);
        g.obox(tx, 0, tz, 0.5, 0.2, 0.22, a);
        g.mat(SURF.CLOTH, [0.62, 0.66, 0.68], 0, true);
        const ux = x0 + r.range(1.5, 6), uz = z0 + r.range(1.5, 6);
        if (!w.inRoom(bay, Math.floor(ux / C), Math.floor(uz / C))) { g.obox(ux, 0, uz, 1.3, 0.35, 0.9, r.range(0, 3), {}); g.obox(ux, 0.35, uz, 0.9, 0.18, 0.6, r.range(0, 3), {}); }
      }
    }
    for (let k = 0; k < 2; k++) if (r.next() < 0.5) {
      const cxp = x0 + r.range(1, 6.5), czp = z0 + r.range(1, 6.5), len = r.range(0.7, 1.5);
      g.mat(SURF.PIPE, r.next() < 0.5 ? [0.09, 0.09, 0.1] : [0.35, 0.35, 0.37], 0, true);
      g.tube([[cxp, bay.h - 0.04, czp], [cxp + 0.05, bay.h - 0.35, czp + 0.04], [cxp + 0.22, bay.h - len * 0.8, czp + 0.1], [cxp + 0.55, bay.h - len, czp + 0.1]], 0.014, 5);
    }
    if (r.next() < 0.5) {
      g.mat(SURF.METAL, [0.6, 0.62, 0.64], 0, true);
      const ry = bay.h - 0.45;
      for (let k = 0; k < 5; k++) { const zz = z0 + 1 + k * 1.2; g.box(x0 + 0.5, ry, zz, x0 + 4.5, ry + 0.035, zz + 0.035); }
      for (let k = 0; k < 4; k++) { const xx = x0 + 0.5 + k * 1.2; g.box(xx, ry, z0 + 1, xx + 0.035, ry + 0.04, z0 + 5); }
    }
  }
  if (sec === S.FABLED) {
    g.mat(SURF.RUBBER, [0.16, 0.11, 0.08], 0, true);
    if (!bay.roof) g.quad([x0, bay.h - 0.015, z0], [x0 + BAY, bay.h - 0.015, z0], [x0 + BAY, bay.h - 0.015, z0 + BAY], [x0, bay.h - 0.015, z0 + BAY]);
    if (r.next() < 0.18) {
      g.mat(SURF.CLOTH, [0.55, 0.4, 0.22], 0, true);
      const bx = x0 + r.range(1, 6), bz = z0 + r.range(1, 6);
      g.box(bx, 0, bz, bx + 0.55, 0.42, bz + 0.45, {}); g.box(bx + 0.08, 0.42, bz + 0.05, bx + 0.48, 0.72, bz + 0.4, {});
    }
  }
  void ch;
}

function rustyDoor(g: GB, e: Chunk["exits"][number], seed: number) {
  if (e.mass) {
    const [x0, z0, x1, z1] = e.mass;
    g.cH = e.h; g.mat(SURF.PILLAR, [0.82, 0.8, 0.76]);
    g.box(x0, 0, z0, x1, e.h, z1, { bottom: false, top: false });
  }
  const nx = Math.round(Math.cos(e.ang)), nz = Math.round(Math.sin(e.ang));
  const slab = (u0: number, u1: number, y0: number, y1: number, d0: number, d1: number) => {
    const ax = e.x + nx * d0 - nz * u0, az = e.z + nz * d0 + nx * u0, bx = e.x + nx * d1 - nz * u1, bz = e.z + nz * d1 + nx * u1;
    g.box(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz), {});
  };
  g.mat(SURF.METAL, [0.2, 0.13, 0.09], 0, true);
  slab(-0.67, -0.56, 0, 2.14, -0.02, 0.09); slab(0.56, 0.67, 0, 2.14, -0.02, 0.09); slab(-0.68, 0.68, 2.14, 2.27, -0.02, 0.1);
  g.mat(SURF.METAL, [0.46, 0.22, 0.1], 0, true);
  slab(-0.57, 0.57, 0.004, 2.15, -0.015, 0.045);
  const r = new RNG(seed);
  for (let k = 0; k < 22; k++) {
    g.mat(SURF.METAL, r.pick<V3>([[0.62, 0.27, 0.08], [0.27, 0.12, 0.07], [0.36, 0.3, 0.26]]), 0, true);
    const w = r.range(0.03, 0.14), h = r.range(0.02, 0.2), u = r.range(-0.52, 0.52 - w), y = r.range(0.03, k % 2 ? 0.55 : 2.05 - h);
    slab(u, u + w, y, y + h, 0.03, 0.046 + k * 0.0003);
  }
  g.mat(SURF.METAL, [0.12, 0.11, 0.1], 0, true);
  slab(0.34, 0.47, 1.02, 1.06, 0.04, 0.11);
  for (const y of [0.35, 1.1, 1.85]) slab(-0.555, -0.5, y, y + 0.12, 0.04, 0.065);
}

export function paintingFits(ch: Chunk, q: Chunk["rooms"][number], side: number, ax: number) {
  const lo = ax - 0.55, hi = ax + 0.55, j = side > 0 ? q.z0 : q.z0 + q.h;
  if (lo < q.x0 * C + T / 2 || hi > (q.x0 + q.w) * C - T / 2) return false;
  for (let i = Math.floor(lo / C); i <= Math.floor(hi / C); i++) if (ch.eh[j * N + i] !== E.WALL) return false;
  return true;
}

function corridorDecor(g: GB, w: World, ch: Chunk) {
  void w;
  const X0 = ch.cx * CH, Z0 = ch.cz * CH;
  for (const q of ch.rooms) {
    const cx = X0 + (q.x0 + q.w / 2) * C, cz = Z0 + (q.z0 + q.h / 2) * C;
    const r = new RNG(hash32(w.seed, 0x4f4, ch.cx * 100 + q.x0, ch.cz * 100 + q.z0));
    const ang = r.pick([0, Math.PI / 2]);
    switch (q.type) {
      case 0: {
        g.mat(SURF.WOOD, [0.55, 0.42, 0.3], 0, true);
        g.obox(cx, 0.7, cz, 1.4, 0.05, 0.7, ang);
        for (const [a, b] of [[-0.62, -0.28], [0.62, -0.28], [-0.62, 0.28], [0.62, 0.28]]) { const c = Math.cos(ang), s = Math.sin(ang); g.box(cx + a * c - b * s - 0.03, 0, cz + a * s + b * c - 0.03, cx + a * c - b * s + 0.03, 0.7, cz + a * s + b * c + 0.03, { top: false, bottom: false }); }
        g.mat(SURF.PLASTER, [0.8, 0.78, 0.68], 0, true);
        g.obox(cx - 0.1 * Math.cos(ang), 0.75, cz - 0.1 * Math.sin(ang), 0.42, 0.34, 0.36, ang);
        g.obox(cx - 0.1 * Math.cos(ang) + 0.0, 0.75, cz, 0.3, 0.02, 0.3, ang, {});
        g.mat(SURF.GLASS, [0.45, 0.55, 0.5], 0, true);
        g.obox(cx - 0.1 * Math.cos(ang), 0.9, cz - 0.1 * Math.sin(ang), 0.36, 0.01, 0.3, ang, { bottom: false });
        g.mat(SURF.PLASTER, [0.75, 0.73, 0.65], 0, true);
        g.obox(cx + 0.3 * Math.cos(ang), 0.75, cz + 0.3 * Math.sin(ang), 0.14, 0.03, 0.42, ang);
        g.mat(SURF.METAL, [0.2, 0.2, 0.22], 0, true);
        g.obox(cx - 0.9 * Math.sin(ang), 0.45, cz + 0.9 * Math.cos(ang), 0.42, 0.05, 0.42, ang);
        g.obox(cx - 0.9 * Math.sin(ang), 0.0, cz + 0.9 * Math.cos(ang), 0.05, 0.45, 0.05, ang);
        g.obox(cx - 1.1 * Math.sin(ang), 0.5, cz + 1.1 * Math.cos(ang), 0.42, 0.45, 0.05, ang);
        break;
      }
      case 2: {
        g.mat(SURF.METAL, [0.7, 0.72, 0.74], 0, true);
        g.obox(cx, 0.5, cz, 2.0, 0.07, 0.9, ang);
        g.mat(SURF.CLOTH, [0.8, 0.82, 0.8], 0, true);
        g.obox(cx, 0.57, cz, 1.95, 0.1, 0.85, ang);
        g.mat(SURF.METAL, [0.7, 0.72, 0.74], 0, true);
        for (const [a, b] of [[-0.95, -0.4], [0.95, -0.4], [-0.95, 0.4], [0.95, 0.4]]) { const c = Math.cos(ang), s = Math.sin(ang); g.box(cx + a * c - b * s - 0.025, 0, cz + a * s + b * c - 0.025, cx + a * c - b * s + 0.025, 0.5, cz + a * s + b * c + 0.025, { top: false, bottom: false }); }
        g.obox(cx + 1.7 * Math.sin(ang), 0.0, cz - 1.7 * Math.cos(ang), 0.5, 0.75, 0.5, ang);
        break;
      }
      case 3: {
        g.mat(SURF.METAL, [0.3, 0.3, 0.32], 0, true);
        g.obox(cx, 0.44, cz, 0.45, 0.04, 0.45, ang);
        g.obox(cx - 0.2 * Math.cos(ang), 0.48, cz - 0.2 * Math.sin(ang), 0.05, 0.5, 0.45, ang);
        for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) { const c = Math.cos(ang), s = Math.sin(ang); g.box(cx + a * c - b * s - 0.02, 0, cz + a * s + b * c - 0.02, cx + a * c - b * s + 0.02, 0.44, cz + a * s + b * c + 0.02, { top: false, bottom: false }); }
        break;
      }
      case 4: {
        for (let k = 0; k < 4; k++) {
          const side = k % 2 === 0 ? 1 : -1;
          const col: V3 = [0.2 + r.next() * 0.5, 0.2 + r.next() * 0.4, 0.2 + r.next() * 0.4];
          const ax = (q.x0 + 0.5 + k * 0.9) * C;
          if (!paintingFits(ch, q, side, ax)) continue;
          const wx = X0 + ax, face = Z0 + (side > 0 ? q.z0 : q.z0 + q.h) * C + side * (T / 2);
          const back = face - side * 0.01, front = face + side * 0.04;
          g.mat(SURF.WOOD, [0.2, 0.14, 0.1], 0, true);
          g.box(wx - 0.5, 1.1, Math.min(back, front), wx + 0.5, 1.9, Math.max(back, front));
          g.mat(SURF.CLOTH, col, 0, true); g.vface(1, front + side * 0.006, wx - 0.45, wx + 0.45, 1.15, 1.85, side);
        }
        g.mat(SURF.WOOD, [0.2, 0.14, 0.1], 0, true);
        g.obox(cx + 0.2, 0.0, cz + 0.2, 1.0, 0.04, 0.7, r.range(0, 3));
        break;
      }
      default: break;
    }
  }
}

function buildFixture(g: GB, f: Fixture, w: World) {
  void w;
  const { x, z, y, len, wid, ang } = f;
  g.inten = f.inten; g.aux = f.grp;
  const ceilGap = (kind: number) => kind;
  void ceilGap;
  if (f.kind === 0) {
    g.mat(SURF.METAL, [0.62, 0.64, 0.65], 0, true);
    g.obox(x, y, z, len + 0.04, 0.06, wid + 0.08, ang, { bottom: false });
    g.mat(SURF.FIXTURE, [1, 1, 1], f.grp, true); g.inten = f.inten;
    g.obox(x, y - 0.035, z, len, 0.035, wid, ang, { top: false });
  } else if (f.kind === 1) {
    g.mat(SURF.METAL, [0.55, 0.57, 0.58], 0, true);
    g.obox(x, y, z, len + 0.08, 0.1, wid + 0.08, ang);
    g.mat(SURF.FIXTURE, [1, 1, 1], f.grp, true); g.inten = f.inten;
    g.obox(x, y - 0.03, z, len, 0.03, wid, ang, { top: false });
    g.mat(SURF.METAL, [0.2, 0.2, 0.22], 0, true);
    const c = Math.cos(ang), s = Math.sin(ang);
    for (const sg of [-1, 1]) {
      const px = x + sg * (len / 2 - 0.1) * c, pz = z + sg * (len / 2 - 0.1) * s;
      const ceilY = y + 0.1 + 0.4;
      g.cyl([px, y + 0.1, pz], [px, ceilY, pz], 0.008, 4, false);
    }
  } else if (f.kind === 2) {
    g.mat(SURF.METAL, [0.15, 0.15, 0.16], 0, true);
    g.cyl([x, y + 0.07, z], [x, y + 0.4, z], 0.006, 4, false);
    g.cyl([x, y + 0.03, z], [x, y + 0.14, z], 0.022, 6, true);
    g.mat(SURF.FIXTURE, [1, 1, 1], f.grp, true); g.inten = f.inten;
    g.lathe(x, z, [[0.0001, y - 0.07], [0.03, y - 0.06], [0.05, y - 0.03], [0.055, y + 0.02], [0.03, y + 0.05]], 8);
  } else if (f.kind === 3) {
    g.mat(SURF.METAL, [0.2, 0.2, 0.22], 0, true);
    g.cyl([x, 0.0, z], [x, y - 0.1, z], 0.02, 6, true);
    for (let k = 0; k < 3; k++) { const a = k * 2.094; g.cyl([x, 0.45, z], [x + Math.cos(a) * 0.35, 0, z + Math.sin(a) * 0.35], 0.012, 4, true); }
    g.obox(x, y - 0.1, z, 0.36, 0.2, 0.16, ang);
    g.mat(SURF.FIXTURE, [1, 1, 1], f.grp, true); g.inten = f.inten;
    g.obox(x + 0.0, y - 0.1, z, 0.3, 0.04, 0.12, ang, { top: false });
  } else {
    const c = Math.cos(ang), s = Math.sin(ang);
    g.mat(SURF.METAL, [0.2, 0.22, 0.2], 0, true);
    const px = x + c * 0.03, pz = z + s * 0.03;
    g.obox(px, y, pz, 0.06, 0.2, len, Math.atan2(s, c) * 0 + ang, {});
    g.mat(SURF.EXIT, [1, 1, 1], 1, true); g.inten = f.inten;
    const fx = x + c * 0.065, fz = z + s * 0.065;
    const hx = -s * (len / 2), hz = c * (len / 2);
    g.quad([fx + hx, y, fz + hz], [fx - hx, y, fz - hz], [fx - hx, y + 0.2, fz - hz], [fx + hx, y + 0.2, fz + hz]);
    void wid;
  }
}
