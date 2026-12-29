// Tunnel cell builder (hubs, arms, arches, bars, gates, hardware, landmarks, pockets) and the time-sliced chunk job.
import * as THREE from "three";
import { CELL, CHN, CHM, DX, DZ, ET, DISTRICTS, SURF as S, RNG, hash01, hash32, type V3 } from "./core";
import { GB } from "./gb";
import * as D from "./decor";
import { World, type Cell, type Edge } from "./world";
import { type RoomPlan, type DynSpec, type Emitter, type ItemSpawn, type Mover } from "./rooms";
import type { Glow } from "./visuals";

export interface GateSpec { key: number; pivot: V3; sign: number; gb: GB }
export interface ChunkOut { glows: Glow[]; emit: Emitter[]; items: ItemSpawn[]; gates: GateSpec[]; dyn: DynSpec[]; movers: Mover[] }
export interface ChunkBuild { parts: { geo: THREE.BufferGeometry; x: number; z: number }[]; out: ChunkOut; tris: number; plan: RoomPlan | null }

const GLOWCOL: Record<string, V3> = { fluor: [0.5, 0.66, 0.85], strip: [0.55, 0.65, 0.8], tungsten: [0.95, 0.55, 0.2], bulb: [0.95, 0.55, 0.2], sodium: [0.95, 0.45, 0.08] };
const LAMPEM: Record<string, V3> = { fluor: [0.8, 0.92, 1.0], strip: [0.85, 0.92, 1.0], tungsten: [1.0, 0.75, 0.42], bulb: [1.0, 0.72, 0.38], sodium: [1.0, 0.55, 0.12] };

interface Ctx { gen: [number, number] | null; genD: number; boil: [number, number, number] | null; elev: [number, number] | null }

class CB {
  rng: RNG; tint: V3; dd: (typeof DISTRICTS)[number];
  constructor(public g: GB, public w: World, public c: Cell, public out: ChunkOut, public cx: Ctx) {
    this.rng = new RNG(hash32(w.seed, 200, c.i, c.j));
    this.dd = DISTRICTS[c.dist];
    this.tint = this.dd.brick.map((v) => v * (0.9 + 0.2 * c.dseed)) as V3;
  }
  P(d: number, along: number, lat: number, y: number): V3 { const c = this.c; return [c.cx + DX[d] * along - DZ[d] * lat, y, c.cz + DZ[d] * along + DX[d] * lat]; }
  strip(d: number, along: number, la: number, lb: number, lo: number | ((l: number) => number), hi: number | ((l: number) => number), n = 1, nrm: [number, number] = [-DX[d], -DZ[d]]) {
    const f = (v: number | ((l: number) => number), l: number) => (typeof v === "number" ? v : v(l));
    for (let k = 0; k < n; k++) {
      const l0 = la + ((lb - la) * k) / n, l1 = la + ((lb - la) * (k + 1)) / n;
      const y00 = f(lo, l0), y01 = f(lo, l1), y10 = f(hi, l0), y11 = f(hi, l1);
      if (y10 - y00 < 0.003 && y11 - y01 < 0.003) continue;
      this.g.quadN(this.P(d, along, l0, y00), this.P(d, along, l1, y01), this.P(d, along, l1, y11), this.P(d, along, l0, y10), nrm[0], 0, nrm[1]);
    }
  }
  B(d: number, a0: number, a1: number, l0: number, l1: number, y0: number, y1: number, mask = 63) {
    const p = this.P(d, a0, l0, y0), q = this.P(d, a1, l1, y1);
    this.g.box(Math.min(p[0], q[0]), y0, Math.min(p[2], q[2]), Math.max(p[0], q[0]), y1, Math.max(p[2], q[2]), mask);
  }
}

const profile = (e: Edge, lat: number) => (e.type === ET.VAULT || e.type === ET.GALLERY ? e.spring + D.pointed(lat, e.aw, e.h - e.spring) : e.h);
const isArch = (e: Edge) => e.type === ET.VAULT || e.type === ET.GALLERY;

function buildCell(g: GB, w: World, c: Cell, out: ChunkOut, cx: Ctx) {
  if (c.kind === 2) return;
  const b = new CB(g, w, c, out, cx);
  const { hw, H, F } = c, r = b.rng;
  const soot = 0.12 + 0.12 * c.zone;
  for (let d = 0; d < 4; d++) {
    const e = c.ed[d];
    g.set(S.BRICK, b.tint, 0, hash01(w.seed, 201, c.i, c.j, d), soot);
    g.cornerAO(F, H, 0.5);
    if (!e) b.strip(d, hw, -hw, hw, F, H);
    else {
      const aw = e.aw;
      b.strip(d, hw, -hw, -aw, F, H); b.strip(d, hw, aw, hw, F, H);
      const arch = isArch(e);
      b.strip(d, hw, -aw, aw, (l) => profile(e, l), H, arch ? 10 : 1);
      if (F < -0.001) b.strip(d, hw, -aw, aw, F, 0);
      g.aoFn = null;
      openingFrame(b, d, e);
    }
    g.aoFn = null;
    g.set(S.CONC, [0.55, 0.53, 0.5], 3, 0.3, 0.5);
    const aw = e ? e.aw : 0;
    if (!e) b.B(d, hw - 0.05, hw, -hw, hw, F, F + 0.26, 63 & ~(1 << 0) & ~8);
    else { b.B(d, hw - 0.05, hw, -hw, -aw, F, F + 0.26, 63 & ~8); b.B(d, hw - 0.05, hw, aw, hw, F, F + 0.26, 63 & ~8); }
  }
  const unlit = c.chamber === 4;
  g.set(S.FLOOR, [1, 1, 1], 0, hash01(w.seed, 202, c.i, c.j));
  g.aoFn = null;
  if (!unlit) g.quadN([c.cx - hw, F, c.cz - hw], [c.cx + hw, F, c.cz - hw], [c.cx + hw, F, c.cz + hw], [c.cx - hw, F, c.cz + hw], 0, 1, 0);
  g.set(S.CONC, [0.56, 0.54, 0.5], 1, hash01(w.seed, 203, c.i, c.j), 0.5);
  g.quadN([c.cx - hw, H, c.cz - hw], [c.cx + hw, H, c.cz - hw], [c.cx + hw, H, c.cz + hw], [c.cx - hw, H, c.cz + hw], 0, -1, 0);
  if (r.chance(0.55) || c.chamber >= 0) quoins(b);
  for (let d = 0; d < 4; d++) { const e = c.ed[d]; if (e) arm(b, d, e); }
  const lamp = c.lamp;
  if (lamp) lampFix(b, lamp);
  if (c.kind === 1) pocket(b);
  else if (c.chamber >= 0) chamber(b);
  else hubDecor(b);
  hazards(b);
  items(b);
}

function openingFrame(b: CB, d: number, e: Edge) {
  const { g, c } = b, hw = c.hw, aw = e.aw;
  g.set(S.CONC, [0.62, 0.6, 0.55], 2, 0.5, 0.45);
  if (!isArch(e)) {
    b.B(d, hw - 0.05, hw, -aw - 0.14, -aw, 0, e.h + 0.14, 63 & ~8); b.B(d, hw - 0.05, hw, aw, aw + 0.14, 0, e.h + 0.14, 63 & ~8);
    g.set(S.STEEL, [0.2, 0.19, 0.18], 0, 0.4, 0.5);
    b.B(d, hw - 0.1, hw, -aw - 0.16, aw + 0.16, e.h, e.h + 0.16, 63 & ~8);
    g.set(S.BRICK, b.tint.map((v) => v * 1.1) as V3, 0, 0.7, 0.3);
    b.B(d, hw - 0.04, hw, -aw - 0.1, aw + 0.1, e.h + 0.16, e.h + 0.4, 63 & ~8);
  } else {
    b.B(d, hw - 0.05, hw, -aw - 0.12, -aw, 0, e.spring, 63 & ~8); b.B(d, hw - 0.05, hw, aw, aw + 0.12, 0, e.spring, 63 & ~8);
    const p = b.P(d, hw - 0.03, 0, 0);
    g.set(S.BRICK, b.tint.map((v) => v * 1.12) as V3, 0, 0.8, 0.2);
    if (d % 2 === 0) D.archRing(g, 1, p[0], c.cz - aw, c.cz + aw, e.spring, e.h - e.spring, 0.2, 0.1, 10); else D.archRing(g, 0, p[2], c.cx - aw, c.cx + aw, e.spring, e.h - e.spring, 0.2, 0.1, 10);
  }
  const nb = b.w.cell(c.i + DX[d], c.j + DZ[d]);
  if (nb.dist !== c.dist && e.type !== ET.SQUEEZE) {
    g.set(S.PAINT, [0.6, 0.48, 0.08], 0, 0.5, 0.4);
    const top = isArch(e) ? e.spring : e.h - 0.08;
    b.B(d, 1.98, 2.0, -aw, -aw + 0.07, 0, top, 63); b.B(d, 1.98, 2.0, aw - 0.07, aw, 0, top, 63);
    if (!isArch(e)) b.B(d, 1.98, 2.0, -aw + 0.07, aw - 0.07, top, e.h, 63);
    else {
      const p = b.P(d, 1.99, 0, 0);
      if (d % 2 === 0) D.archRing(g, 1, p[0], c.cz - aw + 0.04, c.cz + aw - 0.04, e.spring, e.h - e.spring - 0.04, 0.08, 0.02, 10);
      else D.archRing(g, 0, p[2], c.cx - aw + 0.04, c.cx + aw - 0.04, e.spring, e.h - e.spring - 0.04, 0.08, 0.02, 10);
    }
  }
}

function quoins(b: CB) {
  const { g, c } = b, hw = c.hw;
  g.set(S.BRICK, b.tint.map((v) => v * 1.12) as V3, 0, 0.9, 0.2);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const dA = sx > 0 ? 0 : 2, dB = sz > 0 ? 1 : 3;
    if (c.ed[dA] || c.ed[dB]) continue;
    let k = 0;
    for (let y = c.F + 0.26; y < Math.min(c.H - 0.2, 2.6); y += 0.17, k++) {
      const l = k % 2 === 0 ? 0.3 : 0.17, l2 = k % 2 === 0 ? 0.17 : 0.3;
      const x0 = c.cx + sx * hw, z0 = c.cz + sz * hw;
      g.box(Math.min(x0, x0 - sx * l), y, Math.min(z0, z0 - sz * 0.03), Math.max(x0, x0 - sx * l), y + 0.15, Math.max(z0, z0 - sz * 0.03), 63 & ~8 & ~4);
      g.box(Math.min(x0, x0 - sx * 0.03), y, Math.min(z0, z0 - sz * l2), Math.max(x0, x0 - sx * 0.03), y + 0.15, Math.max(z0, z0 - sz * l2), 63 & ~8 & ~4);
    }
  }
}

function arm(b: CB, d: number, e: Edge) {
  const { g, c, w } = b, hw = c.hw, aw = e.aw;
  const wu = (a: number) => (d % 2 === 0 ? c.cx + DX[d] * a : c.cz + DZ[d] * a);
  const arch = isArch(e);
  const sideTop = arch ? e.spring : e.h;
  const seed = hash01(w.seed, 210, e.key);
  const soot = 0.1 + 0.1 * c.zone;
  const tint = b.tint;
  const machine = e.type === ET.MACHINE;
  g.set(S.FLOOR, [1, 1, 1], 0, hash01(w.seed, 211, e.key)); g.aoFn = null;
  g.quadN(b.P(d, hw, -aw, 0), b.P(d, 2, -aw, 0), b.P(d, 2, aw, 0), b.P(d, hw, aw, 0), 0, 1, 0);
  const busy = hash01(w.seed, 212, e.key) < 0.5 ? 1 : -1;
  for (const s of [-1, 1]) {
    g.set(S.BRICKUV, tint, 0, seed + (s > 0 ? 0.37 : 0), soot); g.cornerAO(0, sideTop + 0.3, 0.45);
    const nrm: [number, number] = [-(-DZ[d]) * s * 0 + DZ[d] * s, -DX[d] * s];
    const A = [wu(hw), wu(2)];
    const q = (a0: number, a1: number, y0: number, y1: number, lat: number) => g.quadUV(b.P(d, a0, lat, y0), b.P(d, a1, lat, y0), b.P(d, a1, lat, y1), b.P(d, a0, lat, y1), nrm[0], 0, nrm[1], A[0] + (a0 - hw) * Math.sign(DX[d] + DZ[d]), y0, A[0] + (a1 - hw) * Math.sign(DX[d] + DZ[d]), y1);
    if (machine && s === busy) {
      q(hw, hw + 0.25, 0, sideTop, s * aw); q(1.75, 2, 0, sideTop, s * aw);
      q(hw + 0.25, 1.75, 2.55, sideTop, s * aw); q(hw + 0.25, 1.75, 0, 0.25, s * aw);
      g.aoFn = null;
      alcove(b, d, e, s);
    } else q(hw, 2, 0, sideTop, s * aw);
    g.aoFn = null;
    g.set(S.CONC, [0.55, 0.53, 0.5], 3, 0.3, 0.5);
    if (!(machine && s === busy)) b.B(d, hw, 2, s * aw - (s > 0 ? 0.05 : 0), s * aw + (s > 0 ? 0 : 0.05), 0, 0.26, 63 & ~8);
  }
  if (arch) {
    g.set(S.BRICKUV, tint.map((v) => v * 0.95) as V3, 0, seed + 0.6, soot + 0.1);
    const n = 10;
    let cum = 0;
    for (let k = 0; k < n; k++) {
      const l0 = -aw + (2 * aw * k) / n, l1 = -aw + (2 * aw * (k + 1)) / n, y0 = profile(e, l0), y1 = profile(e, l1);
      const seg = Math.hypot(l1 - l0, y1 - y0);
      const my = (y0 + y1) / 2;
      g.quadUV(b.P(d, hw, l0, y0), b.P(d, 2, l0, y0), b.P(d, 2, l1, y1), b.P(d, hw, l1, y1), 0, -1, 0, wu(hw), cum, wu(2), cum + seg);
      void my; cum += seg;
    }
    g.aoFn = null;
    g.set(S.CONC, [0.55, 0.52, 0.47], 2, 0.4, 0.4);
    for (const s of [-1, 1]) b.B(d, hw, 2, s * aw - (s > 0 ? 0.07 : 0), s * aw + (s > 0 ? 0 : 0.07), sideTop - 0.12, sideTop, 63 & ~8);
  } else {
    const jack = hash01(w.seed, 213, e.key) < 0.4 && e.h > 2.2;
    g.set(S.CONC, [0.55, 0.53, 0.5], 1, seed, 0.6); g.aoFn = null;
    if (!jack) g.quadN(b.P(d, hw, -aw, e.h), b.P(d, 2, -aw, e.h), b.P(d, 2, aw, e.h), b.P(d, hw, aw, e.h), 0, -1, 0);
    else {
      g.set(S.BRICKUV, tint.map((v) => v * 0.85) as V3, 0, seed, 0.3);
      const nb = Math.max(2, Math.round((2 * aw) / 0.9));
      for (let k = 0; k < nb; k++) for (let m = 0; m < 3; m++) {
        const l0 = -aw + (2 * aw * (k + m / 3)) / nb, l1 = -aw + (2 * aw * (k + (m + 1) / 3)) / nb;
        const sag = (t: number) => e.h + 0.16 * Math.sin(t * Math.PI) - 0.0;
        const t0 = (m / 3), t1 = (m + 1) / 3;
        g.quadUV(b.P(d, hw, l0, sag(t0)), b.P(d, 2, l0, sag(t0)), b.P(d, 2, l1, sag(t1)), b.P(d, hw, l1, sag(t1)), 0, -1, 0, wu(hw), l0, wu(2), l1);
      }
      g.set(S.STEEL, [0.2, 0.19, 0.18], 0, 0.5, 0.6);
      for (let k = 0; k <= nb; k++) { const l = -aw + (2 * aw * k) / nb; b.B(d, hw, 2, l - 0.05, l + 0.05, e.h - 0.02, e.h + 0.04, 63 & ~4); }
      g.set(S.CONC, [0.5, 0.48, 0.45], 1, seed, 0.6);
    }
    if (hash01(w.seed, 214, e.key) < 0.5) { g.set(S.CONC, [0.45, 0.44, 0.41], 2, 0.2, 0.5); const mid = 2; b.B(d, mid - 0.14, mid + 0.14 > 2 ? 2 : mid + 0.14, -aw, aw, e.h - 0.28, e.h, 63 & ~4); }
  }
  const r = new RNG(hash32(w.seed, 300, e.key));
  const half = c.i * 3 + c.j; void half;
  const cableN = 1 + (b.cx.gen ? Math.max(0, Math.floor(3.2 - b.cx.genD / 40)) : 0) + (e.type === ET.GALLERY ? 3 : 0) + (r.chance(0.4) ? 1 : 0);
  const ybase = Math.min(e.h - 0.28, 2.0);
  if (e.type !== ET.SQUEEZE && e.type !== ET.CRAWL) {
    for (let k = 0; k < Math.min(cableN, 6); k++) {
      const lat = busy * (aw - 0.06 - (arch ? 0.0 : 0) - ((k % 2) * 0.04)), y = ybase - 0.07 * k - (arch ? 0.25 : 0);
      const pts: V3[] = [];
      for (let a = hw; a <= 2.0001; a += (2 - hw) / 4) { const u = (((wu(a) / 0.8) % 1) + 1) % 1; pts.push(b.P(d, a, lat, y - 0.035 * Math.sin(u * Math.PI))); }
      g.set(S.RUBBER, k % 3 === 0 ? [0.28, 0.06, 0.04] : [0.04, 0.04, 0.045]); g.ex2 = 0;
      g.sweep(pts, 0.013 + (k % 2) * 0.004, 5, true, true, 1);
      g.set(S.STEEL, [0.3, 0.3, 0.3], 0, 0.4, 0.2);
      for (let a = hw + 0.2; a < 2; a += 0.6) b.B(d, a - 0.015, a + 0.015, lat - 0.02, lat + 0.02, y - 0.04, y + 0.03, 63);
    }
    if (e.type === ET.GALLERY) trays(b, d, e);
    if (r.chance(0.45)) {
      const a = r.range(hw + 0.3, 1.8), lat = busy * aw, yy = r.range(1.2, 1.7);
      const p = b.P(d, a, lat, yy), face = [0, 1, 2, 3].find((f) => DX[f] === -Math.sign(busy * -DZ[d]) * 0 + (busy * DZ[d]) * -1 && DZ[f] === busy * -DX[d] * -1) ?? 0;
      void face;
      const fx = -DZ[d] * busy * -1, fz = DX[d] * busy * -1;
      const fd = fx > 0.5 ? 0 : fx < -0.5 ? 2 : fz > 0.5 ? 1 : 3;
      D.ebox(g, p[0], yy, p[2], 0.3 + r.next() * 0.2, 0.4 + r.next() * 0.2, 0.15, fd, r);
      const pt: V3 = b.P(d, a, lat - busy * 0.15 + busy * 0.14 * 0, ybase - 0.04); void pt;
      D.conduit(g, [b.P(d, a, lat - busy * 0.17, yy + 0.2), b.P(d, a, lat - busy * 0.03, ybase - 0.2)], 0.014);
    }
  }
  const bt = b.cx.boil;
  if (bt && e.type !== ET.SQUEEZE) {
    const dxm = bt[0] - c.cx, dzm = bt[1] - c.cz, prim = Math.abs(dxm) > Math.abs(dzm) ? (dxm > 0 ? 0 : 2) : (dzm > 0 ? 1 : 3);
    if (prim % 2 === d % 2 && hash01(w.seed, 215, e.key) < 0.8) {
      const lat = -busy * (aw - 0.12), y = Math.min(e.h - 0.3, e.type === ET.CRAWL ? 0.8 : 2.15);
      D.pipe(g, [b.P(d, hw - 0.05, lat, y), b.P(d, 2, lat, y)], 0.07, bt[2], 0.6);
      g.set(S.STEEL, [0.2, 0.2, 0.19], 0, 0.5, 0.5); const sp = b.P(d, hw, lat, y); g.disc([sp[0] - DX[d] * 0.02, y, sp[2] - DZ[d] * 0.02], [DX[d], 0, DZ[d]], 0.11, 0.05, 10);
      if (hash01(w.seed, 216, e.key) < 0.25) b.out.emit.push({ kind: "pipe", x: b.P(d, 1.5, lat, y)[0], y, z: b.P(d, 1.5, lat, y)[2], r: 12 });
    }
  }
  if (e.type === ET.CRAWL) {
    for (const lat of [-aw + 0.1, aw - 0.1]) D.pipe(g, [b.P(d, hw, lat, 0.95), b.P(d, 2, lat, 0.95)], 0.045, 0, 0.7, 8);
    g.set(S.DECAL, [1, 1, 1], 1, 0);
    const p0 = b.P(d, 1.3, -busy * aw, 0.55), p1 = b.P(d, 1.9, -busy * aw, 0.55);
    g.quadUV(p0, p1, [p1[0], 0.95, p1[2]], [p0[0], 0.95, p0[2]], -DZ[d] * busy * -1 * 0 + DZ[d] * -busy * -1 * 0 + (DZ[d] * busy) * 1, 0, DX[d] * -busy * 1);
  }
  if (e.type === ET.SQUEEZE) {
    g.set(S.PAINT, [0.24, 0.25, 0.24], 0, 0.7, 0.8);
    for (const s of [-1, 1]) for (const a of [1.2, 1.9]) if (a > hw) b.B(d, a, a + 0.04, s * aw - (s > 0 ? 0.0 : 0.018), s * aw + (s > 0 ? 0.018 : 0), 0.05, 2.15, 63);
    D.conduit(g, [b.P(d, hw, 0.17, 2.1), b.P(d, 2, 0.17, 2.1)], 0.012);
    g.set(S.DECAL, [1, 1, 1], 5, 2); const p0 = b.P(d, 1.2, aw - 0.002, 1.0), p1 = b.P(d, 1.9, aw - 0.002, 1.0);
    g.quadUV(p0, p1, [p1[0], 1.5, p1[2]], [p0[0], 1.5, p0[2]], DZ[d] * -1 * -1 * 0 + DZ[d], 0, -DX[d]);
  }
  if (e.bars && d <= 1) barrier(b, d, e);
  if (e.type === ET.VAULT && hash01(w.seed, 217, e.key) < 0.3 && d <= 1) {
    const p = b.P(d, 2, 0, e.h - 0.05);
    D.bulb(g, p[0], p[1] - 0.1, p[2], 1, 400 + (e.key % 50), 0.0); b.out.glows.push({ x: p[0], y: p[1] - 0.2, z: p[2], s: 0.5, r: 0.5, g: 0.28, b: 0.1, id: 0 });
  }
}

function trays(b: CB, d: number, e: Edge) {
  const { g } = b, hw = b.c.hw, aw = e.aw;
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const y = 1.0 + k * 0.5 + (s > 0 ? 0.15 : 0);
    g.set(S.STEEL, [0.24, 0.24, 0.23], 0, 0.5, 0.5);
    b.B(d, hw, 2, s * (aw - 0.3) - (s > 0 ? 0 : 0), s * aw - (s > 0 ? 0 : 0) , y, y + 0.025, 63 & ~8);
    b.B(d, hw, 2, s * (aw - 0.3) - (s > 0 ? 0.0 : 0), s * (aw - 0.3) + (s > 0 ? 0.02 : -0.02), y, y + 0.06, 63);
    for (let q = 0; q < 4; q++) { const l = s * (aw - 0.06 - q * 0.06); g.set(S.RUBBER, q % 2 ? [0.04, 0.04, 0.04] : [0.25, 0.08, 0.05]); g.sweep([b.P(d, hw, l, y + 0.035), b.P(d, 2, l, y + 0.035)], 0.017, 5, true, true); }
    g.set(S.STEEL, [0.2, 0.2, 0.2], 0, 0.5, 0.5);
    for (const a of [hw + 0.3, 1.7]) b.B(d, a, a + 0.03, s * (aw - 0.3), s * aw, y - 0.1, y, 63);
    if (k === 2) b.B(d, 1.7, 1.74, s * (aw - 0.04), s * aw, 0, y, 63);
  }
}

function alcove(b: CB, d: number, e: Edge, s: number) {
  const { g } = b, hw = b.c.hw, aw = e.aw, dep = 0.9;
  const a0 = hw + 0.25, a1 = 1.75;
  g.set(S.BRICKUV, b.tint.map((v) => v * 0.7) as V3, 0, 0.3, 0.8); g.aoFn = null;
  const wu = (a: number) => (d % 2 === 0 ? b.c.cx + DX[d] * a : b.c.cz + DZ[d] * a);
  const nrm: [number, number] = [DZ[d] * s, -DX[d] * s];
  g.quadUV(b.P(d, a0, s * (aw + dep), 0.25), b.P(d, a1, s * (aw + dep), 0.25), b.P(d, a1, s * (aw + dep), 2.55), b.P(d, a0, s * (aw + dep), 2.55), nrm[0], 0, nrm[1], wu(a0), 0.25, wu(a1), 2.55);
  g.set(S.CONC, [0.4, 0.4, 0.38], 1, 0.3, 0.6);
  g.quadN(b.P(d, a0, s * aw, 2.55), b.P(d, a1, s * aw, 2.55), b.P(d, a1, s * (aw + dep), 2.55), b.P(d, a0, s * (aw + dep), 2.55), 0, -1, 0);
  g.quadN(b.P(d, a0, s * aw, 0.25), b.P(d, a1, s * aw, 0.25), b.P(d, a1, s * (aw + dep), 0.25), b.P(d, a0, s * (aw + dep), 0.25), 0, 1, 0);
  g.set(S.BRICKUV, b.tint.map((v) => v * 0.75) as V3, 0, 0.5, 0.8);
  for (const a of [a0, a1]) g.quadUV(b.P(d, a, s * aw, 0.25), b.P(d, a, s * (aw + dep), 0.25), b.P(d, a, s * (aw + dep), 2.55), b.P(d, a, s * aw, 2.55), a === a0 ? DX[d] : -DX[d], 0, a === a0 ? DZ[d] : -DZ[d], 0, 0.25, dep, 2.55);
  const m = (a0 + a1) / 2, lc = s * (aw + dep * 0.5);
  g.set(S.PAINT, D.PAINT.grey, 0, 0.4, 0.55); b.B(d, m - 0.4, m + 0.4, lc - 0.3, lc + 0.3, 0.3, 1.6);
  for (let k = 0; k < 6; k++) { g.set(S.PAINT, [0.3, 0.32, 0.31], 0, 0.4, 0.5); b.B(d, m - 0.45 - 0.0, m - 0.4, lc - 0.28 + k * 0.1, lc - 0.2 + k * 0.1, 0.4, 1.5, 63); b.B(d, m + 0.4, m + 0.45, lc - 0.28 + k * 0.1, lc - 0.2 + k * 0.1, 0.4, 1.5, 63); }
  for (let k = 0; k < 3; k++) { const p = b.P(d, m - 0.25 + k * 0.25, lc, 1.6); D.insulator(g, p[0], p[1], p[2], [0, 1, 0], 0.4); }
  const lp = b.P(d, m, s * (aw + 0.06), 2.2);
  g.set(S.LAMP, [0.2, 1, 0.3], 1, 500 + (e.key % 40), 0); g.box(lp[0] - 0.03, 2.2, lp[2] - 0.03, lp[0] + 0.03, 2.26, lp[2] + 0.03);
  b.out.emit.push({ kind: "hum", x: lp[0], y: 1.2, z: lp[2], r: 14 });
  D.bars(g, d % 2 === 0 ? 1 : 0, d % 2 === 0 ? b.P(d, 0, s * aw, 0)[2] : b.P(d, 0, s * aw, 0)[0], d % 2 === 0 ? Math.min(b.P(d, a0, 0, 0)[0], b.P(d, a1, 0, 0)[0]) : Math.min(b.P(d, a0, 0, 0)[2], b.P(d, a1, 0, 0)[2]), d % 2 === 0 ? Math.max(b.P(d, a0, 0, 0)[0], b.P(d, a1, 0, 0)[0]) : Math.max(b.P(d, a0, 0, 0)[2], b.P(d, a1, 0, 0)[2]), 0.25, 2.55, 0.1, 0.3);
}

function barrier(b: CB, d: number, e: Edge) {
  const { g, c } = b, aw = e.aw;
  const fixed = d === 0 ? c.cx + 2 : c.cz + 2;
  const axis = d === 0 ? 1 : 0;
  const centre = d === 0 ? c.cz : c.cx;
  const top = isArch(e) ? e.spring : e.h;
  const rise = isArch(e) ? e.h - e.spring : 0;
  const r = new RNG(hash32(b.w.seed, 310, e.key));
  const rust = 0.3 + r.next() * 0.5;
  if (e.bars === 1) { D.bars(g, axis, fixed, centre - aw, centre + aw, 0, top, 0.115, rust, rise); }
  else {
    for (const sg of [-1, 1]) {
      const hingeLat = sg * aw, hx = d === 0 ? fixed : centre + hingeLat, hz = d === 0 ? centre + hingeLat : fixed;
      const gb = new GB(); gb.ox = -hx; gb.oz = -hz;
      const a0 = sg < 0 ? centre - aw : centre, a1 = sg < 0 ? centre : centre + aw;
      const inset = 0.03;
      D.bars(gb, axis, fixed, a0 + (sg < 0 ? 0.02 : inset), a1 - (sg < 0 ? inset : 0.02), 0.08, top - 0.06, 0.12, rust, rise > 0 ? 0 : 0);
      gb.set(S.BARS, [1, 1, 1], 0, 0.4, rust);
      if (axis === 0) { gb.box(a0, 0.05, fixed - 0.02, a1, 0.12, fixed + 0.02); gb.box(a0, top - 0.1, fixed - 0.02, a1, top - 0.03, fixed + 0.02); gb.box(sg < 0 ? a0 : a1 - 0.05, 0.05, fixed - 0.02, sg < 0 ? a0 + 0.05 : a1, top - 0.03, fixed + 0.02); }
      else { gb.box(fixed - 0.02, 0.05, a0, fixed + 0.02, 0.12, a1); gb.box(fixed - 0.02, top - 0.1, a0, fixed + 0.02, top - 0.03, a1); gb.box(fixed - 0.02, 0.05, sg < 0 ? a0 : a1 - 0.05, fixed + 0.02, top - 0.03, sg < 0 ? a0 + 0.05 : a1); }
      if (sg > 0) D.lockPlate(gb, d === 0 ? fixed : centre + 0.05, 1.0, d === 0 ? centre + 0.05 : fixed, axis);
      b.out.gates.push({ key: e.key, pivot: [hx, 0, hz], sign: sg, gb });
    }
    g.set(S.BARS, [1, 1, 1], 0, 0.3, rust);
    if (axis === 0) { g.box(centre - aw - 0.1, 0, fixed - 0.04, centre - aw, top + 0.1, fixed + 0.04); g.box(centre + aw, 0, fixed - 0.04, centre + aw + 0.1, top + 0.1, fixed + 0.04); g.box(centre - aw, top - 0.03, fixed - 0.03, centre + aw, top + 0.04, fixed + 0.03); }
    else { g.box(fixed - 0.04, 0, centre - aw - 0.1, fixed + 0.04, top + 0.1, centre - aw); g.box(fixed - 0.04, 0, centre + aw, fixed + 0.04, top + 0.1, centre + aw + 0.1); g.box(fixed - 0.03, top - 0.03, centre - aw, fixed + 0.03, top + 0.04, centre + aw); }
  }
  b.out.emit.push({ kind: "bars", x: d === 0 ? fixed : centre, y: 1, z: d === 0 ? centre : fixed, r: 12 });
}

function lampFix(b: CB, l: NonNullable<Cell["lamp"]>) {
  const { g, c } = b, on = l.state === 2 ? 0 : 1, mode = l.state === 1 ? (c.i * 7 + c.j) % 2 + 1 : 0, id = (c.i * 31 + c.j * 17) % 97;
  const col = LAMPEM[l.kind];
  if (l.kind === "bulb" || l.kind === "tungsten") D.bulb(g, l.x, l.y, l.z, on, id, c.H > 3.2 ? 0.0 : 0.0);
  else if (l.kind === "sodium") {
    g.set(S.STEEL, [0.14, 0.14, 0.13], 0, 0.4, 0.4); g.box(l.x - 0.18, l.y + 0.0, l.z - 0.12, l.x + 0.18, l.y + 0.1, l.z + 0.12);
    g.set(S.LAMP, col, on, id, mode); g.box(l.x - 0.15, l.y - 0.06, l.z - 0.1, l.x + 0.15, l.y, l.z + 0.1);
  } else D.tube(g, l.x, l.y, l.z, (c.i + c.j) % 2, l.kind === "strip" ? 1.2 : 1.0, on, id, col, c.H > 3.3 ? 0.4 : 0);
  void mode;
  if (on) {
    const gc = GLOWCOL[l.kind];
    b.out.glows.push({ x: l.x, y: l.y - 0.12, z: l.z, s: l.kind === "bulb" ? 0.55 : 0.8, r: gc[0], g: gc[1], b: gc[2], id: l.state === 1 ? id + 1 : 0 });
    if (l.state === 1 && (l.kind === "fluor" || l.kind === "strip")) b.out.emit.push({ kind: "buzz", x: l.x, y: l.y, z: l.z, r: 10, id });
  }
}

function hubDecor(b: CB) {
  const { g, c, w, rng: r } = b, hw = c.hw;
  const solid = [0, 1, 2, 3].filter((d) => !c.ed[d]);
  for (const d of solid) {
    const rr = new RNG(hash32(w.seed, 220, c.i, c.j, d));
    const face = (d + 2) % 4;
    const lat = rr.range(-hw * 0.7, hw * 0.7);
    const p = b.P(d, hw, lat, 0);
    if (rr.chance(0.55)) D.ebox(g, p[0], rr.range(1.1, 1.7), p[2], 0.3 + rr.next() * 0.35, 0.4 + rr.next() * 0.3, 0.14 + rr.next() * 0.06, face, rr);
    if (rr.chance(0.3)) { const q = b.P(d, hw, rr.range(-hw * 0.6, hw * 0.6), 0); D.conduit(g, [[q[0], c.F, q[2]], [q[0], c.H, q[2]]], 0.02); }
    if (rr.chance(0.35)) {
      g.set(S.BRICK, b.tint.map((v) => v * (rr.chance(0.5) ? 1.3 : 0.75)) as V3, 0, rr.next(), 0.1);
      const pl = rr.range(-hw * 0.6, hw * 0.4), py = rr.range(0.3, 1.3), n = [-DX[d], -DZ[d]];
      const a = b.P(d, hw - 0.004, pl, py), bb = b.P(d, hw - 0.004, pl + 0.55, py), c1 = b.P(d, hw - 0.004, pl + 0.55, py + 0.45), dd = b.P(d, hw - 0.004, pl, py + 0.45);
      g.quadN(a, bb, c1, dd, n[0], 0, n[1]);
    }
    if (rr.chance(0.16)) {
      const kind = rr.pick([1, 4, 5, 6]);
      g.set(S.DECAL, [1, 1, 1], kind, rr.int(0, 3));
      const l0 = rr.range(-hw * 0.5, 0), l1 = l0 + (kind === 4 ? 0.5 : 0.4), y0 = rr.range(1.2, 1.5);
      g.quadUV(b.P(d, hw - 0.006, l0, y0), b.P(d, hw - 0.006, l1, y0), b.P(d, hw - 0.006, l1, y0 + (kind === 4 ? 0.34 : 0.4)), b.P(d, hw - 0.006, l0, y0 + (kind === 4 ? 0.34 : 0.4)), -DX[d], 0, -DZ[d]);
    }
  }
  if (b.cx.elev) {
    const steps = w.stepsTo(b.cx.elev[0], b.cx.elev[1]), here = steps.get(`${c.i},${c.j}`);
    const td = here ? [0, 1, 2, 3].find((d) => c.ed[d] && (steps.get(`${c.i + DX[d]},${c.j + DZ[d]}`) ?? 99) < here) : undefined;
    const wall = td === undefined ? undefined : solid.find((d) => d % 2 !== td % 2);
    const roll = hash01(w.seed, 231, c.i, c.j);
    if (td !== undefined && wall !== undefined && roll < (here! <= 8 ? 0.7 : 0.3)) {
      const n: [number, number] = [-DX[wall], -DZ[wall]], right: [number, number] = [n[1], -n[0]];
      const flip = DX[td] * right[0] + DZ[td] * right[1] > 0 ? 0 : 2;
      const off = hash01(w.seed, 232, c.i, c.j) * 0.6 - 0.3, y = 1.15 + hash01(w.seed, 233, c.i, c.j) * 0.3, half = here! <= 8 ? 0.55 : 0.4;
      g.set(S.DECAL, [1, 1, 1], 2, flip);
      g.quadUV(b.P(wall, hw - 0.007, off - half, y), b.P(wall, hw - 0.007, off + half, y), b.P(wall, hw - 0.007, off + half, y + half * 1.4), b.P(wall, hw - 0.007, off - half, y + half * 1.4), n[0], 0, n[1],
        ...(DX[wall] + DZ[wall] > 0 ? [1, 0, 0, 1] : [0, 0, 1, 1]) as [number, number, number, number]);
    }
  }
  if (r.chance(0.22)) {
    g.set(S.VOID, [1, 1, 1]); g.box(c.cx - 0.3, c.F - 0.4, c.cz - 0.2, c.cx + 0.3, c.F - 0.39, c.cz + 0.2, 4);
    g.set(S.GRATE, [1, 1, 1]); g.box(c.cx - 0.3, c.F, c.cz - 0.2, c.cx + 0.3, c.F + 0.012, c.cz + 0.2, 4);
    g.set(S.STEEL, [0.2, 0.2, 0.2], 0, 0.5, 0.6); g.box(c.cx - 0.34, c.F, c.cz - 0.24, c.cx + 0.34, c.F + 0.015, c.cz - 0.2, 63); g.box(c.cx - 0.34, c.F, c.cz + 0.2, c.cx + 0.34, c.F + 0.015, c.cz + 0.24, 63);
    b.out.emit.push({ kind: "drip", x: c.cx, y: 0, z: c.cz, r: 8 });
  }
  if (r.chance(0.18)) { g.ex2 = 1; D.cable(g, [c.cx - 0.5, c.H - 0.05, c.cz - 0.4], [c.cx + 0.4, c.H - 0.05, c.cz + 0.3], 0.5, 0.02, [0.04, 0.04, 0.04], 1); }
  const t = hash01(w.seed, 230, c.i, c.j);
  if (t < 0.035) {
    g.set(S.CANVAS, [0.9, 0.9, 0.9], 0, 0.1); g.set(S.CARD, [0.35, 0.4, 0.28], 0, 0.5);
    g.lathe([c.cx - 0.4, 0.1, c.cz + 0.5], [1, 0, 0.2], 1.4, 3, 10, (tt) => 0.1 * Math.sin(Math.PI * Math.min(1, tt * 1.1)) + 0.01, true, true);
    g.set(S.CARD, [0.3, 0.3, 0.3], 0, 0.7); g.box(c.cx + 0.9, 0, c.cz + 0.2, c.cx + 1.1, 0.14, c.cz + 0.5);
    for (let k = 0; k < 3; k++) D.bottle(g, c.cx - 0.9 + k * 0.2, 0, c.cz - 0.5, true, k);
  } else if (t < 0.06) {
    g.set(S.RUBBER, [0.1, 0.12, 0.09]); g.lathe([c.cx + 0.2, 0.06, c.cz - 0.3], [0, 1, 0], 0.15, 3, 12, (tt) => 0.1 + 0.03 * Math.sin(tt * 3), true, true); g.disc([c.cx + 0.2, 0.07, c.cz - 0.22], [0, 0, 1], 0.05, 0.08, 8);
    g.set(S.PAINT, [0.1, 0.1, 0.1], 0, 0.5, 0.3); g.ob(c.cx - 0.5, 0.05, c.cz + 0.3, 0.07, 0.04, 0.05, 0.6); g.set(S.STEEL, [0.3, 0.3, 0.32], 0, 0.5, 0.1); g.disc([c.cx - 0.5, 0.06, c.cz + 0.25], [0, 0, 1], 0.03, 0.05, 8);
  } else if (t < 0.085 && solid.length) {
    const d = solid[0]; g.set(S.DECAL, [1, 1, 1], 7, hash32(c.i, c.j) % 9);
    g.quadUV(b.P(d, hw - 0.006, -0.15, 1.3), b.P(d, hw - 0.006, 0.15, 1.3), b.P(d, hw - 0.006, 0.15, 1.7), b.P(d, hw - 0.006, -0.15, 1.7), -DX[d], 0, -DZ[d]);
  } else if (t < 0.105 && solid.length) {
    const d = solid[solid.length - 1];
    g.set(S.CANVAS, [1, 1, 1], 0, hash01(c.i, c.j));
    g.quadUV(b.P(d, hw - 0.01, -0.5, 0.7), b.P(d, hw - 0.01, 0.5, 0.7), b.P(d, hw - 0.01, 0.5, 2.0), b.P(d, hw - 0.01, -0.5, 2.0), -DX[d], 0, -DZ[d]);
    g.set(S.STEEL, [0.2, 0.2, 0.2], 0, 0.4, 0.5); for (const [l, y] of [[-0.5, 0.7], [0.5, 0.7], [0.5, 2.0], [-0.5, 2.0]] as [number, number][]) { const p = b.P(d, hw - 0.015, l, y); g.box(p[0] - 0.02, y - 0.02, p[2] - 0.02, p[0] + 0.02, y + 0.02, p[2] + 0.02); }
  } else if (t < 0.125 && solid.length && c.zone >= 1) {
    const d = solid[0]; g.set(S.WOOD, [0.35, 0.26, 0.16], 0, 0.4);
    for (let k = 0; k < 4; k++) { const y = 0.4 + k * 0.45; const a = b.P(d, hw - 0.05, -0.55, y), bb = b.P(d, hw - 0.05, 0.55, y + (k % 2 ? 0.1 : -0.08)); g.segBox(a, bb, 0.04, 0.2); }
    g.set(S.DECAL, [1, 1, 1], 5, 3); g.quadUV(b.P(d, hw - 0.075, -0.4, 0.6), b.P(d, hw - 0.075, 0.4, 0.6), b.P(d, hw - 0.075, 0.4, 1.5), b.P(d, hw - 0.075, -0.4, 1.5), -DX[d], 0, -DZ[d]);
  }
}

function chamber(b: CB) {
  const { g, c, w } = b, hw = c.hw, r = b.rng;
  const k = c.chamber, x = c.cx, z = c.cz;
  if (c.F < -0.001) { }
  g.set(S.STEEL, [0.2, 0.19, 0.18], 0, 0.5, 0.6);
  g.box(x - hw, c.H - 0.35, z - 0.12, x + hw, c.H, z + 0.12, 63 & ~4); g.box(x - 0.12, c.H - 0.35, z - hw, x + 0.12, c.H, z + hw, 63 & ~4);
  g.set(S.BRICK, b.tint.map((v) => v * 1.1) as V3, 0, 0.5, 0.3);
  for (let s = 0; s < 3; s++) for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(x + sx * hw - (sx > 0 ? 0.35 - s * 0.1 : -(0 + s * 0.1)) * 1, c.H - 0.15 - s * 0.14, z + sz * hw - (sz > 0 ? 0.35 - s * 0.1 : -(s * 0.1)), x + sx * hw - (sx > 0 ? 0 : 0) + (sx > 0 ? 0 : 0.35 - s * 0.1) * 1 * (sx > 0 ? 0 : 1) , c.H - 0.01 - s * 0.14, z + sz * hw + (sz > 0 ? 0 : 0.35 - s * 0.1) * (sz > 0 ? 0 : 1), 63 & ~4 & ~8);
  if (k === 0) {
    g.set(S.PAINT, D.PAINT.grey, 0, 0.3, 0.5); g.box(x - 0.3, c.F, z - 0.3, x + 0.3, c.F + 2.4, z + 0.3);
    g.set(S.STEEL, [0.15, 0.15, 0.15], 0, 0.4, 0.4); g.box(x - 0.34, c.F, z - 0.34, x + 0.34, c.F + 0.1, z + 0.34); g.box(x - 0.34, c.F + 2.3, z - 0.34, x + 0.34, c.F + 2.45, z + 0.34);
    for (let q = 0; q < 6; q++) { g.set(S.BRASS, [0.55, 0.36, 0.15]); g.box(x - 0.05, c.F + 0.5 + q * 0.28, z + 0.3, x + 0.05, c.F + 0.7 + q * 0.28, z + 0.36); g.set(S.WOOD, [0.12, 0.07, 0.05]); g.box(x - 0.03, c.F + 0.68 + q * 0.28, z + 0.34, x + 0.03, c.F + 0.78 + q * 0.28, z + 0.44); }
    for (let q = 0; q < 4; q++) { g.set(S.LAMP, q % 2 ? [1, 0.2, 0.1] : [0.2, 1, 0.3], 1, 600 + q, q === 1 ? 1 : 0); g.box(x - 0.2 + q * 0.12, c.F + 2.1, z + 0.3, x - 0.14 + q * 0.12, c.F + 2.16, z + 0.34); }
    D.handwheel(g, x + 0.34, c.F + 1.5, z, [1, 0, 0], 0.14, D.PAINT.red);
    for (let q = 0; q < 6; q++) D.cable(g, [x - 0.2 + q * 0.08, c.F + 2.4, z], [x - 0.6 + q * 0.2, c.H, z - 0.3 + q * 0.12], 0.0, 0.02, [0.04, 0.04, 0.045]);
    b.out.emit.push({ kind: "hum", x, y: 1.2, z, r: 18 });
  } else if (k === 1) {
    const d = (c.ed.findIndex((e) => !e) + 4) % 4;
    for (let q = 0; q < 3; q++) {
      const y = c.F + 0.9 + q * 0.5;
      D.pipe(g, [b.P(d, hw - 0.3, -hw + 0.15, y), b.P(d, hw - 0.3, hw - 0.15, y)], 0.06 + q * 0.01, 1 + q, 0.5);
      for (let v = 0; v < 3; v++) { const p = b.P(d, hw - 0.3, -hw * 0.6 + v * hw * 0.6, y); D.handwheel(g, p[0] - DX[d] * 0.0, y + 0.1, p[2], [DX[d], 0, DZ[d]], 0.1, v % 2 ? D.PAINT.red : D.PAINT.blue); g.set(S.STEEL, [0.2, 0.2, 0.2]); g.disc([p[0], y + 0.04, p[2]], [0, 1, 0], 0.02, 0.1, 6); }
    }
    const p = b.P(d, hw - 0.2, 0, c.F + 2.1); D.dial(g, p[0], c.F + 2.1, p[2], (d + 2) % 4, 0.14, r.next());
    b.out.emit.push({ kind: "steam", x: p[0], y: 1, z: p[2], r: 6 });
  } else if (k === 2) {
    g.set(S.BRICK, b.tint, 0, 0.3, 0.7);
    for (let q = 0; q < 34; q++) { const a = r.range(0, 6.28), rd = r.range(0, hw * 0.8) * r.range(0.4, 1); g.ob(x + Math.cos(a) * rd, c.F + 0.05 + r.range(0, 0.35) * (1 - rd / hw), z + Math.sin(a) * rd, 0.115, 0.037, 0.055, r.range(0, 6), r.range(-0.4, 0.4), r.range(-0.3, 0.3)); }
    g.set(S.CONC, [0.5, 0.48, 0.44], 2, 0.3, 0.7); g.segBox([x - hw + 0.2, c.H - 0.3, z - 0.6], [x + 0.2, c.F + 0.25, z + 0.3], 0.3, 0.28);
    g.set(S.CONC, [0.45, 0.43, 0.4], 1, 0.4, 0.6); g.ob(x + 0.5, c.F + 0.18, z + 0.4, 0.3, 0.1, 0.2, 0.8, 0.2, 0.1);
  } else if (k === 3) {
    g.set(S.WOOD, [0.32, 0.22, 0.13]); const cx = x + 0.1, cz = z - 0.1;
    g.box(cx - 0.22, c.F + 0.42, cz - 0.22, cx + 0.22, c.F + 0.46, cz + 0.22);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(cx + sx * 0.2 - 0.02, c.F, cz + sz * 0.2 - 0.02, cx + sx * 0.2 + 0.02, c.F + 0.42, cz + sz * 0.2 + 0.02);
    g.box(cx - 0.22, c.F + 0.46, cz + 0.2, cx + 0.22, c.F + 0.95, cz + 0.24);
    for (let q = 0; q < 4; q++) g.box(cx - 0.18 + q * 0.12, c.F + 0.5, cz + 0.2, cx - 0.14 + q * 0.12, c.F + 0.92, cz + 0.24);
    D.bulb(g, x, c.H - 0.9, z, 1, 880 + (c.i + c.j) % 20, 0.8);
    b.out.glows.push({ x, y: c.H - 1.1, z, s: 0.7, r: 0.95, g: 0.55, b: 0.2, id: 0 });
    g.set(S.PAPER, [0.9, 0.85, 0.7], 0, 0.3); g.ob(x + 0.6, c.F + 0.005, z + 0.5, 0.09, 0.003, 0.12, 0.4);
  } else if (k === 4) {
    g.set(S.GRATE, [1, 1, 1]); g.box(x - hw, 0, z - hw, x + hw, 0.015, z + hw, 4);
    g.set(S.STEEL, [0.15, 0.14, 0.13], 0, 0.4, 0.7); for (const s of [-1, 1]) { g.box(x + s * hw - 0.04, -0.1, z - hw, x + s * hw + 0.04, 0.0, z + hw); g.box(x - hw, -0.1, z + s * hw - 0.04, x + hw, 0.0, z + s * hw + 0.04); }
    for (let q = -1; q <= 1; q++) g.box(x - hw, -0.12, z + q * hw * 0.6 - 0.03, x + hw, -0.02, z + q * hw * 0.6 + 0.03);
    g.set(S.BRICK, b.tint.map((v) => v * 0.5) as V3, 0, 0.5, 0.9);
    for (let d = 0; d < 4; d++) b.strip(d, hw, -hw, hw, -1.7, 0);
    g.set(S.SLUDGE, [0.02, 0.02, 0.025], 0, 0.5); g.box(x - hw, -1.7, z - hw, x + hw, -1.69, z + hw, 4);
    D.pipe(g, [[x - hw, -0.9, z - hw * 0.5], [x + hw, -0.9, z - hw * 0.5]], 0.1, 0, 0.8);
    b.out.emit.push({ kind: "sump", x, y: -1.4, z, r: 5, col: [1, 0.35, 0.08], I: 0.6 });
    b.out.glows.push({ x, y: -1.0, z, s: 1.2, r: 0.35, g: 0.12, b: 0.03, id: 0 });
  }
  if (k !== 4 && hash01(w.seed, 240, c.i, c.j) < 0.45) {
    const sx = hw - 0.5, sz = hw - 0.5;
    g.set(S.BRICKUV, b.tint.map((v) => v * 0.6) as V3, 0, 0.5, 0.8);
    const x0 = x + sx - 0.45, x1 = x + sx + 0.45, z0 = z + sz - 0.45, z1 = z + sz + 0.45, top = c.H + 9;
    g.quadUV([x0, c.H, z0], [x1, c.H, z0], [x1, top, z0], [x0, top, z0], 0, 0, 1, x0, c.H, x1, top);
    g.quadUV([x0, c.H, z1], [x1, c.H, z1], [x1, top, z1], [x0, top, z1], 0, 0, -1, x0, c.H, x1, top);
    g.quadUV([x0, c.H, z0], [x0, c.H, z1], [x0, top, z1], [x0, top, z0], 1, 0, 0, z0, c.H, z1, top);
    g.quadUV([x1, c.H, z0], [x1, c.H, z1], [x1, top, z1], [x1, top, z0], -1, 0, 0, z0, c.H, z1, top);
    g.set(S.VOID, [1, 1, 1]); g.quadN([x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1], 0, -1, 0);
    g.set(S.STEEL, [0.2, 0.19, 0.17], 0, 0.5, 0.8);
    const lz = z0 + 0.1; g.box(x + sx - 0.17, c.F, lz, x + sx - 0.14, top, lz + 0.03); g.box(x + sx + 0.14, c.F, lz, x + sx + 0.17, top, lz + 0.03);
    for (let y = 0.5; y < top; y += 0.3) g.box(x + sx - 0.15, y, lz, x + sx + 0.15, y + 0.025, lz + 0.03);
    g.set(S.CONC, [0.45, 0.44, 0.4], 2, 0.5, 0.4); g.box(x0, 0, z0, x1, c.H, z0 + 0.0, 0);
    g.set(S.VOID, [1, 1, 1]);
    g.quadN([x0, c.H - 0.003, z0], [x1, c.H - 0.003, z0], [x1, c.H - 0.003, z1], [x0, c.H - 0.003, z1], 0, -1, 0);
    g.set(S.STEEL, [0.2, 0.19, 0.17], 0, 0.5, 0.8); g.box(x + sx - 0.17, c.F, lz, x + sx + 0.17, c.H, lz + 0.03, 0);
  }
  b.out.emit.push({ kind: "chamber", x, y: 1, z, r: 8 });
}

function pocket(b: CB) {
  const { g, c, w } = b, hw = c.hw, k = c.chamber - 10, x = c.cx, z = c.cz;
  const r = new RNG(hash32(w.seed, 250, c.i, c.j));
  g.set(S.CONC, [0.5, 0.48, 0.45], 1, 0.3, 0.6);
  if (k === 0) {
    for (let s = 0; s < 8; s++) { g.set(S.CONC, [0.55, 0.53, 0.5], 3, 0.4, 0.5); g.box(x - hw + 0.2 + s * 0.2, 0, z - 0.5, x - hw + 0.4 + s * 0.2, 0.18 + s * 0.3, z + 0.5); }
    g.set(S.STEEL, [0.22, 0.2, 0.18], 0, 0.5, 0.6); g.segBox([x - hw + 0.2, 0.9, z - 0.5], [x - hw + 1.8, 3.2, z - 0.5], 0.04, 0.04);
    g.set(S.LAMP, [1, 0.85, 0.6], 1, 700, 0); g.box(x - hw + 1.9, 2.8, z - 0.2, x - hw + 2.0, 3.2, z + 0.2);
    b.out.glows.push({ x: x - hw + 1.7, y: 3.0, z, s: 0.7, r: 0.7, g: 0.5, b: 0.28, id: 0 });
  } else if (k === 1) {
    g.set(S.WOOD, [0.3, 0.2, 0.12]); g.box(x - 0.22, 0.42, z - 0.22, x + 0.22, 0.46, z + 0.22);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(x + sx * 0.2 - 0.02, 0, z + sz * 0.2 - 0.02, x + sx * 0.2 + 0.02, 0.42, z + sz * 0.2 + 0.02);
    g.box(x - 0.22, 0.46, z + 0.2, x + 0.22, 0.95, z + 0.24);
    D.bulb(g, x, 2.9, z, 1, 710, 0.3);
  } else if (k === 2) {
    g.set(S.CONC, [0.55, 0.53, 0.5], 3, 0.4, 0.4); g.box(x - 0.4, 0, z - 0.4, x + 0.4, 0.7, z + 0.4);
    g.set(S.MARBLE, [1, 1, 1], 0, 0.5, 0.4); g.lathe([x, 0.7, z], [0, 1, 0], 1.7, 24, 24, (t, th) => (t < 0.8 ? 0.3 - 0.1 * t + 0.03 * Math.sin(7 * th + 4 * t) : 0.16 * Math.sin((1 - t) * 3.5 + 0.2)), true, true);
    g.lathe([x, 2.28, z], [0, 1, 0], 0.3, 8, 14, (t) => 0.11 * Math.sin(Math.PI * (0.1 + 0.85 * t)) + 0.01, true, true);
    D.bulb(g, x + 1.0, 3.0, z - 1.0, 1, 711, 0.2);
  } else if (k === 3) {
    g.set(S.CANVAS, [1, 1, 1], 0, 0.6); g.quadUV([x - 0.7, 0.8, z - hw + 0.01], [x + 0.7, 0.8, z - hw + 0.01], [x + 0.7, 2.4, z - hw + 0.01], [x - 0.7, 2.4, z - hw + 0.01], 0, 0, 1);
    D.bulb(g, x, 3.0, z - hw + 0.6, 1, 712, 0.15);
  } else {
    g.set(S.SLUDGE, [0.02, 0.02, 0.025], 0, 0.5); g.lathe([x, 0.01, z], [0, 1, 0], 0.02, 1, 22, (_t, th) => 1.0 + 0.2 * Math.sin(3 * th), true, false);
    g.set(S.MARBLE, [0.9, 0.9, 0.85], 0, 0.3, 0.8);
    for (let q = 0; q < 4; q++) g.lathe([x + r.range(-1.2, 1.2), 0.07, z + r.range(-1.2, 1.2)], [0, 1, 0], 0.16, 4, 10, (t) => 0.08 * Math.sin(Math.PI * (0.1 + 0.8 * t)) + 0.01, true, true);
    D.bulb(g, x, 2.9, z, 1, 713, 0.3);
  }
  b.out.emit.push({ kind: "pocket", x, y: 1, z, r: 10 });
}

function hazards(b: CB) {
  const { g, c } = b;
  if (!c.haz) return;
  const x = c.cx + 0.3, z = c.cz - 0.2;
  if (c.haz === 1) {
    g.ex2 = 1; D.cable(g, [x, c.H - 0.02, z], [x + 0.1, 0.35, z + 0.15], 0.1, 0.022, [0.05, 0.04, 0.04], 1);
    g.set(S.BRASS, [0.6, 0.4, 0.2]); g.box(x + 0.08, 0.28, z + 0.13, x + 0.12, 0.36, z + 0.17);
    b.out.emit.push({ kind: "wire", x: x + 0.1, y: 0.3, z: z + 0.15, r: 14 });
  } else if (c.haz === 2) {
    const d = c.ed.findIndex((e) => !e);
    if (d >= 0) {
      const p = b.P(d, c.hw, -0.4, 1.0), q = b.P(d, c.hw, 0.6, 1.0);
      D.pipe(g, [[p[0] - DX[d] * 0.1, 1.0, p[2] - DZ[d] * 0.1], [q[0] - DX[d] * 0.1, 1.0, q[2] - DZ[d] * 0.1]], 0.07, 3, 0.5);
      b.out.emit.push({ kind: "steam", x: (p[0] + q[0]) / 2 - DX[d] * 0.15, y: 1.0, z: (p[2] + q[2]) / 2 - DZ[d] * 0.15, r: 6 });
    }
  } else {
    const d = c.ed.findIndex((e) => !e);
    if (d >= 0) {
      const p = b.P(d, c.hw, 0.2, 0.9); D.ebox(g, p[0], 0.9, p[2], 0.22, 0.22, 0.08, (d + 2) % 4, b.rng);
      b.out.emit.push({ kind: "outlet", x: p[0] - DX[d] * 0.1, y: 0.9, z: p[2] - DZ[d] * 0.1, r: 12 });
    }
  }
}
const ITEMS = ["almond", "almond", "food", "food", "battery", "battery", "bandage", "flash", "lockpick"];
function items(b: CB) {
  const { c, w } = b;
  const near = !!c.haz, p = (c.zone >= 2 ? 0.16 : 0.07) * (near ? 3 : 1) * (c.kind === 1 ? 0 : 1);
  if (c.kind === 2 || hash01(w.seed, 260, c.i, c.j) >= p) return;
  const id = ITEMS[hash32(w.seed, 261, c.i, c.j) % ITEMS.length];
  const a = hash01(w.seed, 262, c.i, c.j) * 6.28, rd = c.hw * 0.7;
  b.out.items.push({ id, x: c.cx + Math.cos(a) * rd, y: c.F + 0.002, z: c.cz + Math.sin(a) * rd, key: `t${c.i},${c.j}` });
}

const PARTS = 2;
export class ChunkJob {
  private gbs: GB[] = [];
  private out: ChunkOut = { glows: [], emit: [], items: [], gates: [], dyn: [], movers: [] };
  private next = 0;
  private ctx: Ctx;
  plan: RoomPlan | null;
  done = false;
  constructor(private world: World, private cx: number, private cz: number) {
    this.plan = world.plan(cx, cz);
    const gen = world.roomsNear(cx, cz, 2, "gen")[0], boil = world.roomsNear(cx, cz, 3, "boil")[0];
    this.ctx = {
      gen: gen ? [gen.cx * CHM + 16, gen.cz * CHM + 16] : null, genD: gen ? Math.hypot((gen.cx - cx) * CHM, (gen.cz - cz) * CHM) : 999,
      boil: boil ? [boil.cx * CHM + 16, boil.cz * CHM + 16, 1 + (boil.seed % 4)] : null, elev: world.nearestElevator(cx * CHN, cz * CHN),
    };
    const n = this.plan ? 1 : PARTS * PARTS;
    for (let i = 0; i < n; i++) this.gbs.push(new GB());
    if (this.plan) { this.gbs[0].ox = this.plan.ox; this.gbs[0].oz = this.plan.oz; }
  }
  step() {
    if (this.plan) {
      const p = this.plan;
      if (this.next < p.work.length) {
        const gb = this.gbs[0];
        const out = this.out;
        p.work[this.next++](gb, {
          plan: p,
          dyn: (name, pivot, mode, axis, speed, amp, phase = 0) => {
            const d = new GB(); d.ox = -pivot[0]; d.oy = -pivot[1]; d.oz = -pivot[2];
            out.dyn.push({ name, gb: d, pivot, mode, axis, speed, amp, phase });
            return d;
          },
        });
        gb.ox = p.ox; gb.oz = p.oz;
      }
      if (this.next >= p.work.length) {
        this.out.emit.push(...p.emit); this.out.items.push(...p.items); this.out.movers.push(...p.movers);
        for (const l of p.lights) if (l.I >= 0.5 && l.R <= 11) this.out.glows.push({ x: l.x, y: Math.min(l.y, 8), z: l.z, s: 0.6, r: l.ch === 1 ? 0.45 : 0.9, g: l.ch === 1 ? 0.6 : 0.5, b: l.ch === 1 ? 0.8 : 0.2, id: 0 });
        this.done = true;
      }
      return;
    }
    for (let n = 0; n < 4 && !this.done; n++) {
      const lx = this.next % CHN, lz = (this.next / CHN) | 0;
      const gb = this.gbs[((lz / (CHN / PARTS)) | 0) * PARTS + ((lx / (CHN / PARTS)) | 0)];
      buildCell(gb, this.world, this.world.cell(this.cx * CHN + lx, this.cz * CHN + lz), this.out, this.ctx);
      if (++this.next >= CHN * CHN) this.done = true;
    }
  }
  result(): ChunkBuild {
    const parts = this.gbs.map((gb, i) => ({
      geo: gb.geometry(),
      x: this.plan ? (this.cx + 0.5) * CHM : (this.cx + ((i % PARTS) + 0.5) / PARTS) * CHM,
      z: this.plan ? (this.cz + 0.5) * CHM : (this.cz + (((i / PARTS) | 0) + 0.5) / PARTS) * CHM,
    }));
    return { parts, out: this.out, tris: this.gbs.reduce((s, g) => s + g.idx.length / 3, 0), plan: this.plan };
  }
}
export { CELL, type Mover };
