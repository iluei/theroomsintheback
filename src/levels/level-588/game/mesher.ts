// Struct kit: thick walls pierced by holes, roofs with skylights, tiled pools, curtains, furniture and supplies spots.
import * as THREE from "three";
import { FLOOR_Y, POOL_DEPTH, POOL_WATER_Y, RIM_Y, RNG, hash32 } from "./core";
import { Geo, M, PAL, WHITE, bed, bench, cradle, carpetRect, carpetRound, chest, column, deckChair, pouf, shelf, table } from "./props";
import type { Placer, RGB } from "./props";
import { poolRadius } from "./world";
import type { PoolDef, StructDef, World } from "./world";

export interface Hole { k: "arch" | "rect" | "circ" | "ell"; x: number; y: number; w: number; h: number }
export interface StructMesh { id: number; solid: THREE.BufferGeometry | null; tile: THREE.BufferGeometry | null; water: THREE.BufferGeometry | null; cloud: THREE.BufferGeometry | null }

function holePath(h: Hole): THREE.Path {
  const p = new THREE.Path();
  const x0 = h.x - h.w / 2, x1 = h.x + h.w / 2;
  if (h.k === "circ" || h.k === "ell") { p.absellipse(h.x, h.y + h.h / 2, h.w / 2, h.h / 2, 0, Math.PI * 2, false); return p; }
  if (h.k === "arch" && h.h > h.w / 2 + 0.2) {
    const r = h.w / 2;
    p.moveTo(x0, h.y); p.lineTo(x1, h.y); p.lineTo(x1, h.y + h.h - r); p.absarc(h.x, h.y + h.h - r, r, 0, Math.PI, false); p.lineTo(x0, h.y);
    return p;
  }
  p.moveTo(x0, h.y); p.lineTo(x1, h.y); p.lineTo(x1, h.y + h.h); p.lineTo(x0, h.y + h.h); p.lineTo(x0, h.y);
  return p;
}

function scatter(rng: RNG, L: number, H: number, n: number, o: { door?: boolean; low?: boolean } = {}): Hole[] {
  const holes: Hole[] = [];
  const m = 0.9, slots = n + (o.door ? 1 : 0);
  if (slots <= 0) return holes;
  const seg = (L - 2 * m) / slots;
  const order = rng.shuffle(Array.from({ length: slots }, (_, i) => i));
  const doorSlot = o.door ? order[0] : -1;
  for (let i = 0; i < slots; i++) {
    const cx = -L / 2 + m + seg * (i + 0.5) + rng.range(-seg * 0.06, seg * 0.06);
    const maxW = seg - 0.8;
    if (maxW < 0.9) continue;
    if (i === doorSlot) {
      const w = Math.min(maxW, rng.range(2.2, 3.8)), h = Math.max(w / 2 + 1.4, Math.min(H - 0.9, rng.range(2.8, 4.4)));
      holes.push({ k: rng.chance(0.7) ? "arch" : "rect", x: cx, y: 0, w, h });
      continue;
    }
    const r = rng.next();
    if (r < 0.32) {
      const w = Math.min(maxW, rng.range(1.2, 2.6)), h = Math.min(H - 1.5, rng.range(1.8, 3.4));
      if (h > w / 2 + 0.5) holes.push({ k: "arch", x: cx, y: rng.range(0.9, Math.max(0.95, H - h - 0.7)), w, h });
    } else if (r < 0.58) {
      const d = Math.min(maxW, rng.range(0.9, 2.6), H - 1.6);
      holes.push({ k: "circ", x: cx, y: rng.range(0.95, Math.max(1.0, H - d - 0.6)), w: d, h: d });
    } else if (r < 0.76) {
      const w = Math.min(maxW, rng.range(1.2, 2.4)), h = Math.min(H - 1.6, rng.range(1.3, 2.4));
      holes.push({ k: "ell", x: cx, y: rng.range(0.95, Math.max(1.0, H - h - 0.6)), w, h });
    } else if (r < 0.9 && !o.low) {
      const w = Math.min(maxW, rng.range(2.6, 4.6)), h = Math.min(H - 1.0, rng.range(2.4, 3.4));
      holes.push({ k: "arch", x: cx, y: 0, w, h: Math.max(h, w / 2 + 1.2) });
    } else {
      const w = Math.min(maxW, rng.range(1.0, 2.2)), h = Math.min(H - 1.6, rng.range(1.2, 2.2));
      holes.push({ k: "rect", x: cx, y: rng.range(0.95, Math.max(1.0, H - h - 0.6)), w, h });
    }
  }
  return holes;
}

function rrPath(shape: THREE.Shape | THREE.Path, cx: number, cy: number, w: number, d: number, r: number) {
  const x = cx - w / 2, y = cy - d / 2;
  shape.moveTo(x + r, y); shape.lineTo(x + w - r, y); shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + d - r); shape.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  shape.lineTo(x + r, y + d); shape.quadraticCurveTo(x, y + d, x, y + d - r);
  shape.lineTo(x, y + r); shape.quadraticCurveTo(x, y, x + r, y);
}

function mkGeo(pos: number[], nor: number[], uv: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const p = pos, i0 = idx[0] * 3, i1 = idx[1] * 3, i2 = idx[2] * 3;
  const ax = p[i1] - p[i0], ay = p[i1 + 1] - p[i0 + 1], az = p[i1 + 2] - p[i0 + 2], bx = p[i2] - p[i0], by = p[i2 + 1] - p[i0 + 1], bz = p[i2 + 2] - p[i0 + 2];
  const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
  if (nx * nor[i0] + ny * nor[i0 + 1] + nz * nor[i0 + 2] < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

class SB implements Placer {
  solid = new Geo(); tile = new Geo(); water = new Geo(); cloud = new Geo();
  Ms: THREE.Matrix4;
  constructor(public w: World, public s: StructDef, public rng: RNG) { this.Ms = M(s.x, 0, s.z, s.rot); }
  wp(lx: number, lz: number) { return this.w.toWorld(this.s, lx, lz); }
  addL(g: THREE.BufferGeometry, m: THREE.Matrix4, col: RGB = WHITE, crease = false) { this.solid.add(g, this.Ms.clone().multiply(m), col, crease); }
  box(lx: number, lz: number, hx: number, hz: number, yaw: number, y0: number, y1: number) {
    const [x, z] = this.wp(lx, lz), a = -(yaw + this.s.rot);
    this.w.addBox({ x, z, hx, hz, c: Math.cos(a), s: Math.sin(a), y0, y1 });
  }
  spot(lx: number, y: number, lz: number) { const [x, z] = this.wp(lx, lz); this.w.spots.push({ x, y, z, struct: this.s.id }); }
  tree(lx: number, lz: number, h: number, kind: number) {
    const [x, z] = this.wp(lx, lz);
    this.w.trees.push({ x, z, h, kind, seed: hash32(this.w.seed, this.s.id, this.w.trees.length) });
    this.w.addBox({ x, z, hx: 0.45, hz: 0.45, c: 1, s: 0, y0: -1, y1: 20 });
  }

  wall(ax: number, az: number, bx: number, bz: number, h: number, holes: Hole[] = [], o: { t?: number; ext?: number; arch?: boolean } = {}) {
    const t = o.t ?? 0.5, ext = o.ext ?? t;
    const L = Math.hypot(bx - ax, bz - az) + ext, th = Math.atan2(bz - az, bx - ax);
    const cx = (ax + bx) / 2, cz = (az + bz) / 2, bt = 0.05, y0 = -1.4;
    const sh = new THREE.Shape();
    if (o.arch) {
      const R = L / 2;
      sh.moveTo(-L / 2, y0); sh.lineTo(L / 2, y0); sh.lineTo(L / 2, h - R); sh.absarc(0, h - R, R, 0, Math.PI, false); sh.lineTo(-L / 2, y0);
    } else { sh.moveTo(-L / 2, y0); sh.lineTo(L / 2, y0); sh.lineTo(L / 2, h); sh.lineTo(-L / 2, h); sh.lineTo(-L / 2, y0); }
    for (const hole of holes) sh.holes.push(holePath(hole));
    const g = new THREE.ExtrudeGeometry(sh, { depth: t - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bt, bevelSegments: 2, curveSegments: 16 });
    g.translate(0, 0, -(t - 2 * bt) / 2);
    this.addL(g, M(cx, 0, cz, -th), WHITE, true);
    this.wallBoxes(cx, cz, th, L, h, t, holes, !!o.arch);
  }
  wallC(cx: number, cz: number, len: number, th: number, h: number, holes: Hole[] = [], o: { t?: number; arch?: boolean } = {}) {
    const dx = Math.cos(th) * len / 2, dz = Math.sin(th) * len / 2;
    this.wall(cx - dx, cz - dz, cx + dx, cz + dz, h, holes, { ...o, ext: 0 });
  }
  private wallBoxes(cx: number, cz: number, th: number, L: number, h: number, t: number, holes: Hole[], arch: boolean) {
    const xs = new Set<number>([-L / 2, L / 2]);
    for (const hl of holes) { xs.add(Math.max(-L / 2, hl.x - hl.w / 2)); xs.add(Math.min(L / 2, hl.x + hl.w / 2)); }
    const u = [...xs].sort((a, b) => a - b);
    for (let i = 0; i < u.length - 1; i++) {
      const u0 = u[i], u1 = u[i + 1];
      if (u1 - u0 < 0.03) continue;
      const mid = (u0 + u1) / 2;
      const cov: [number, number][] = [];
      for (const hl of holes) if (mid > hl.x - hl.w / 2 && mid < hl.x + hl.w / 2) cov.push([hl.y, hl.y + hl.h]);
      cov.sort((a, b) => a[0] - b[0]);
      let y = 0;
      const top = arch ? h * 0.92 : h;
      const solids: [number, number][] = [];
      for (const [a, b] of cov) { if (a > y + 0.05) solids.push([y, a]); y = Math.max(y, b); }
      if (top > y + 0.05) solids.push([y, top]);
      for (const [a, b] of solids) {
        const um = mid;
        this.box(cx + um * Math.cos(th), cz + um * Math.sin(th), (u1 - u0) / 2, t / 2, -th, a <= 0.01 ? -2 : a, b);
      }
    }
  }

  slab(cx: number, cz: number, w: number, d: number, y: number, t: number, o: { ovals?: [number, number, number, number][]; slots?: [number, number, number, number][]; r?: number } = {}) {
    const bt = 0.05, sh = new THREE.Shape();
    rrPath(sh, 0, 0, w, d, o.r ?? 0.8);
    for (const [hx, hz, rx, rz] of o.ovals ?? []) { const p = new THREE.Path(); p.absellipse(hx, -hz, rx, rz, 0, Math.PI * 2, false); sh.holes.push(p); }
    for (const [hx, hz, sw, sd] of o.slots ?? []) { const p = new THREE.Path(); rrPath(p, hx, -hz, sw, sd, Math.min(sw, sd) / 2 - 0.01); sh.holes.push(p); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: t - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bt, bevelSegments: 2, curveSegments: 20 });
    g.translate(0, 0, bt);
    this.addL(g, M(cx, y, cz, 0, 1, 1, 1, -Math.PI / 2), WHITE, true);
    const [x, z] = this.wp(cx, cz), a = -this.s.rot;
    this.w.roofs.push({ x, z, hx: w / 2, hz: d / 2, c: Math.cos(a), s: Math.sin(a), y0: y, y1: y + t });
  }

  floor(x0: number, z0: number, x1: number, z1: number) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
    const [x, z] = this.wp(cx, cz), a = -this.s.rot, c = Math.cos(this.s.rot), sn = Math.sin(this.s.rot);
    const box = { x, z, hx, hz, c: Math.cos(a), s: Math.sin(a), y0: -0.2, y1: FLOOR_Y };
    this.w.floors.push(box);
    const sh = new THREE.Shape([new THREE.Vector2(-hx, -hz), new THREE.Vector2(hx, -hz), new THREE.Vector2(hx, hz), new THREE.Vector2(-hx, hz)]);
    for (const p of this.w.pools) {
      if (p.struct !== this.s.id) continue;
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i < 112; i++) {
        const th = (i / 112) * Math.PI * 2, r = poolRadius(p, th) + 0.48;
        const u = Math.cos(th) * r, v = Math.sin(th) * r;
        const dx = p.x + u * Math.cos(p.rot) - v * Math.sin(p.rot) - this.s.x, dz = p.z + u * Math.sin(p.rot) + v * Math.cos(p.rot) - this.s.z;
        pts.push(new THREE.Vector2(dx * c - dz * sn - cx, -(dx * sn + dz * c - cz)));
      }
      if (pts.every((q) => Math.abs(q.x) < hx && Math.abs(q.y) < hz)) sh.holes.push(new THREE.Path(pts));
    }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.25, bevelEnabled: false });
    this.addL(g, M(cx, FLOOR_Y - 0.25, cz, 0, 1, 1, 1, -Math.PI / 2), PAL.sand);
  }

  curtain(lx: number, y: number, lz: number, w: number, h: number, thLocal: number, arch = false) {
    const [x, z] = this.wp(lx, lz);
    this.w.curtains.push({ x, y, z, w, h, ang: this.s.rot - thLocal, seed: this.rng.int(0, 9999), arch });
  }

  pool(lx: number, lz: number, ang: number, a: number, b: number, n: number, k1: number, k2: number, ph: number): PoolDef {
    const [x, z] = this.wp(lx, lz);
    const def = this.w.addPool({ struct: this.s.id, x, z, rot: ang - this.s.rot, a, b, n, k1, k2, ph });
    const N = 112, c = Math.cos(def.rot), sn = Math.sin(def.rot);
    const P: [number, number][] = [];
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2, r = poolRadius(def, th), u = Math.cos(th) * r, v = Math.sin(th) * r;
      P.push([x + u * c - v * sn, z + u * sn + v * c]);
    }
    const off = (i: number, d: number): [number, number] => { const p = P[i], dx = p[0] - x, dz = p[1] - z, l = Math.hypot(dx, dz) || 1; return [p[0] + (dx / l) * d, p[1] + (dz / l) * d]; };
    { const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
      let arc = 0;
      for (let i = 0; i <= N; i++) {
        const p = P[i % N], q = P[(i + 1) % N], pr = P[(i + N - 1) % N];
        if (i > 0) arc += Math.hypot(p[0] - pr[0], p[1] - pr[1]);
        const tx = q[0] - pr[0], tz = q[1] - pr[1], tl = Math.hypot(tx, tz) || 1;
        let nx = -tz / tl, nz = tx / tl;
        if (nx * (x - p[0]) + nz * (z - p[1]) < 0) { nx = -nx; nz = -nz; }
        pos.push(p[0], RIM_Y, p[1], p[0], -POOL_DEPTH, p[1]); nor.push(nx, 0, nz, nx, 0, nz);
        uv.push(arc / 0.96, RIM_Y / 0.96, arc / 0.96, -POOL_DEPTH / 0.96);
      }
      for (let i = 0; i < N; i++) { const a0 = i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
      this.tile.add(mkGeo(pos, nor, uv, idx)); }
    const fan = (y: number, shrink: number, depth: boolean, into: Geo) => {
      const pos: number[] = [x, y, z], nor: number[] = [0, 1, 0], uv: number[] = [x / 0.96, z / 0.96], idx: number[] = [];
      for (let i = 0; i < N; i++) { const q = off(i, -shrink); pos.push(q[0], y, q[1]); nor.push(0, 1, 0); uv.push(q[0] / 0.96, q[1] / 0.96); }
      for (let i = 0; i < N; i++) idx.push(0, 1 + ((i + 1) % N), 1 + i);
      const g = mkGeo(pos, nor, uv, idx);
      if (depth) g.setAttribute("aDepth", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1));
      into.add(g);
    };
    fan(-POOL_DEPTH, 0, false, this.tile);
    fan(POOL_WATER_Y, 0.01, false, this.water);
    { const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], W = 0.5;
      for (let i = 0; i <= N; i++) {
        const a0 = off(i % N, 0), b0 = off(i % N, W);
        pos.push(a0[0], RIM_Y, a0[1], b0[0], RIM_Y, b0[1], b0[0], -0.25, b0[1]);
        nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
        uv.push(a0[0] / 0.96, a0[1] / 0.96, b0[0] / 0.96, b0[1] / 0.96, b0[0] / 0.96, b0[1] / 0.96);
      }
      for (let i = 0; i < N; i++) { const k = i * 3; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3); }
      this.tile.add(mkGeo(pos, nor, uv, idx));
      const pos2: number[] = [], nor2: number[] = [], uv2: number[] = [], idx2: number[] = [];
      for (let i = 0; i <= N; i++) {
        const b0 = off(i % N, W), dx = b0[0] - x, dz = b0[1] - z, l = Math.hypot(dx, dz) || 1;
        pos2.push(b0[0], RIM_Y, b0[1], b0[0], -0.25, b0[1]); nor2.push(dx / l, 0, dz / l, dx / l, 0, dz / l); uv2.push(i * 0.5, 0, i * 0.5, 0.3);
      }
      for (let i = 0; i < N; i++) { const k = i * 2; idx2.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      this.tile.add(mkGeo(pos2, nor2, uv2, idx2)); }
    return def;
  }
  floatRing(lx: number, lz: number, col: RGB = PAL.mint) {
    this.addL(new THREE.TorusGeometry(0.55, 0.2, 10, 24), M(lx, POOL_WATER_Y + 0.04, lz, 0, 1, 1, 1, -Math.PI / 2), col);
  }
}

const tint = (r: RNG): RGB => r.pick([PAL.rose, PAL.lav, PAL.peach, PAL.blush, PAL.mint, PAL.sand]);

function poolCourt(sb: SB, variant: number) {
  const r = sb.rng, j = (a: number) => r.range(-a, a);
  const big = r.range(0.92, 1.08);
  sb.wallC(-10 + j(1), -9, 7.6, 0.15, 8.2 * big, [{ k: "arch", x: 0, y: 0, w: 4, h: 6 }], { arch: true });
  const gx = -2.2 + j(1);
  sb.wallC(gx, -12.5, 9.6, -0.1, 11.6, [{ k: "arch", x: 0.2, y: 0, w: 5.2, h: 8.3 }, { k: "circ", x: 0.2, y: 9.5, w: 1.5, h: 1.5 }], { arch: true });
  sb.wallC(5.4 + j(1), -9.2, 6.4, 0.2, 7.0 * big, [{ k: "arch", x: 0, y: 0, w: 2.8, h: 4.8 }], { arch: true });
  sb.wallC(12.2, -6.2, 4.4, 0.5, 5.4, [{ k: "arch", x: 0, y: 0, w: 1.8, h: 3.2 }], { arch: true });
  sb.wall(17, -2, 16.4, 15, 4.4, [{ k: "circ", x: -4.5, y: 1.4, w: 2.2, h: 2.2 }, { k: "arch", x: 0.6, y: 0, w: 2.6, h: 2.9 }, { k: "circ", x: 5.3, y: 2, w: 1.1, h: 1.1 }, { k: "ell", x: 3.3, y: 0.9, w: 1.4, h: 1.0 }]);
  sb.wall(-17.5, 0, -17.5, 13.5, 3.0, [{ k: "arch", x: -3.5, y: 0, w: 2.4, h: 2.4 }, { k: "circ", x: 1.8, y: 0.9, w: 1.3, h: 1.3 }, { k: "ell", x: 4.8, y: 0.8, w: 1.9, h: 1.3 }]);
  sb.curtain(gx + 0.2 * Math.cos(-0.1), 0, -12.5 + 0.2 * Math.sin(-0.1), 5.16, 8.28, -0.1, true);
  const ph = r.range(0, 3);
  const pool = variant === 0 ? sb.pool(0, 4, 0, 8.2, 4.8, 2.6, 0.08, 0.13, ph) : sb.pool(-1, 4, 0.2, 6.6, 5.4, 2.2, 0.1, 0.12, ph);
  void pool;
  sb.floatRing(variant === 0 ? 2.6 : 1.5, 3.4, r.chance(0.5) ? PAL.mint : PAL.blush);
  deckChair(sb, -3.6, 10.4, 0.1, 1, PAL.rose);
  deckChair(sb, 2.8, 10.8, -0.25, 1, PAL.lav);
  deckChair(sb, -12.2, 4.5, 1.4, 0.8, PAL.peach);
  deckChair(sb, 12.4, 3.5, -1.6, 1.3, PAL.mint);
  table(sb, -14, 9, 0.3, 1, PAL.cream, 3);
  chest(sb, 14, 10.5, -0.4, 1, PAL.lav);
  carpetRect(sb, -8, 14, 0.15, 4.2, 2.6, PAL.rose, PAL.cream);
  pouf(sb, -11, 12.8, 1.1, PAL.lav);
  sb.tree(13.8, 5.5, 9, 1);
  sb.tree(-16, -5, 11.5, 0);
}

function houseKit(sb: SB) {
  const r = sb.rng, s = sb.s;
  sb.wall(-12, 0, -12, 9, 4.6, scatter(r, 9, 4.6, 2));
  sb.wall(-12, 0, 0, 0, 4.6, scatter(r, 12, 4.6, 3));
  sb.wall(-5, 9, 0, 9, 4.6, scatter(r, 5, 4.6, 0, { door: true }));
  sb.wall(-12, 9, -5, 9, 4.6, [{ k: "arch", x: 0, y: 0, w: 3.4, h: 3.2 }, { k: "circ", x: 2.4, y: 1.8, w: 1.2, h: 1.2 }]);
  sb.wall(0, 3, 0, 9, 4.6, scatter(r, 6, 4.6, 2));
  sb.wall(0, 0, 0, 3, 4.6, [{ k: "arch", x: 0, y: 0, w: 2.1, h: 3 }]);
  sb.wall(0, -7, 11, -7, 5.4, scatter(r, 11, 5.4, 3));
  sb.wall(11, -7, 11, 3, 5.4, scatter(r, 10, 5.4, 2, { low: true }));
  sb.wall(0, 3, 11, 3, 5.4, scatter(r, 11, 5.4, 2, { door: true }));
  sb.wall(0, -7, 0, 0, 5.4, scatter(r, 7, 5.4, 1, { low: true }));
  sb.wall(-12, 9, -12, 16, 3.4, scatter(r, 7, 3.4, 1, { low: true }));
  sb.wall(-5, 9, -5, 16, 3.4, [{ k: "arch", x: 0, y: 0, w: 2.6, h: 2.5 }]);
  sb.wall(-12, 16, -5, 16, 3.4, [{ k: "circ", x: -1.6, y: 1.0, w: 1.6, h: 1.6 }, { k: "arch", x: 1.6, y: 0, w: 2.4, h: 2.6 }]);
  sb.slab(-6, 4.5, 12.9, 9.9, 4.55, 0.5, { ovals: [[-4.8, 5.2, 3.0, 2.2], [3.2, 2.2, 0.9, 0.9]] });
  sb.slab(5.5, -2, 11.9, 10.9, 5.35, 0.5, { slots: [[2, -1.5, 0.8, 7], [4.4, -1.5, 0.8, 7], [6.8, -1.5, 0.8, 7], [9, -1.5, 0.8, 7]] });
  sb.slab(-8.5, 12.5, 7.9, 7.9, 3.35, 0.5, { ovals: [[-0.5, 0, 1.3, 1.9]] });
  sb.floor(-12, 0, 0, 9);
  sb.floor(0, -7, 11, 3);
  sb.floor(-12, 9, -5, 16);
  bed(sb, -9.6, 2.3, 0, 1, true, PAL.rose);
  table(sb, -3, 7.6, 0.2, 1, PAL.cream, 3);
  shelf(sb, -4.5, 0.5, 0, 1, PAL.cream);
  carpetRound(sb, -6, 5, 2.6, PAL.rose, PAL.cream, PAL.lav);
  cradle(sb, -5.6, 4.4, 0.5, 1.7, PAL.lav);
  deckChair(sb, -10, 7, 2.2, 0.9, PAL.mint);
  carpetRect(sb, 5.5, -2.6, 0.3, 5.2, 3.2, PAL.lav, PAL.cream);
  deckChair(sb, 3.2, -5, 0.4, 1, PAL.peach);
  deckChair(sb, 8, 0.8, -0.5, 1.2, PAL.rose);
  chest(sb, 9.6, -5.7, 0.2, 1.1, PAL.mint);
  table(sb, 2.2, 1.5, 1.57, 1, PAL.blush, 3);
  bench(sb, -8.5, 14.8, 0, 2.4, PAL.lav);
  cradle(sb, -9.4, 11.6, 0.8, 0.8, PAL.peach);
  pouf(sb, -6.4, 12.2, 1, PAL.rose);
  chest(sb, -5.9, 14.9, 0, 0.9, PAL.lav);
  if (s.oversize) {
    deckChair(sb, 10.2, -2.4, 0.9, 4.3, PAL.rose, { rz: 0.1, rx: 0.05, y: -0.3 });
    sb.box(10.2, -2.4, 3.6, 1.3, 0.9, 0, 3.0);
  }
  sb.tree(15.5, 8.5, 10.5, 0);
  sb.tree(-16.5, 2, 8, 1);
}

function pavilionKit(sb: SB, withPool: boolean) {
  const r = sb.rng;
  const slots: [number, number, number, number][] = [-7, -3.5, 0, 3.5, 7].map((x) => [x, 0, 0.8, 10.4]);
  sb.slab(0, 0, 21, 14.6, 5.85, 0.6, { slots, ovals: [[-9.0, 3.5, 0.9, 1.2]], r: 1.6 });
  for (const x of [-9.5, -4.75, 0, 4.75, 9.5]) column(sb, x, 6.4, 5.9, 0.38);
  for (const z of [-2, 2]) column(sb, 9.7, z, 5.9, 0.38);
  sb.wall(-10, -6.5, 10, -6.5, 5.9, [{ k: "arch", x: -5.6, y: 0, w: 3.8, h: 4.4 }, { k: "circ", x: -0.8, y: 1.8, w: 2.4, h: 2.4 }, { k: "arch", x: 3.8, y: 0, w: 3.0, h: 5.0 }, { k: "ell", x: 8, y: 2.2, w: 1.5, h: 2.4 }]);
  sb.wall(-10, -6.5, -10, 6.4, 5.9, scatter(r, 13, 5.9, 3, { door: true }));
  for (const x of [-7, -2.4, 2.4, 7]) sb.curtain(x, 0.1, 6.4, 4.2, 5.6, 0);
  sb.curtain(9.7, 0.1, 0, 3.4, 5.6, Math.PI / 2);
  bed(sb, -7.6, -4.4, 0, 1.3, true, PAL.blush);
  if (withPool) carpetRound(sb, -2.5, -4.3, 2, PAL.lav, PAL.cream, PAL.rose);
  else carpetRound(sb, -1.5, -3.2, 3, PAL.lav, PAL.cream, PAL.rose);
  table(sb, 7.6, -4.7, 0.3, 1, PAL.cream, 3);
  chest(sb, 3.6, -5.6, 0, 1, PAL.rose);
  deckChair(sb, -6, 3.6, 0.3, 1, PAL.lav);
  deckChair(sb, 5.5, 4.2, 3.1, 1, PAL.peach);
  pouf(sb, -5, 0.6, 1.2, PAL.rose);
  pouf(sb, -6.4, 1.8, 0.8, PAL.mint);
  if (withPool) { sb.pool(2.2, 0.8, 0, 5.2, 2.5, 4, 0.04, 0.05, 1); sb.floatRing(1.2, 0.8, PAL.blush); }
  else cradle(sb, 2.4, 1.2, 0.6, 1.4, PAL.mint);
  sb.floor(-10, -6.5, 10, 6.6);
  sb.tree(15, 1, 12, 0);
}

function towerKit(sb: SB) {
  const r = sb.rng;
  sb.wall(-6, 6, 6, 6, 15, [{ k: "arch", x: 0, y: 0, w: 3, h: 5.6 }, { k: "circ", x: -3.8, y: 9, w: 2.2, h: 2.2 }, { k: "circ", x: 3.8, y: 6.5, w: 1.4, h: 1.4 }, { k: "arch", x: 0, y: 8.6, w: 3, h: 4.2 }]);
  sb.wall(6, 6, 6, -6, 15, [{ k: "arch", x: -3, y: 0, w: 1.4, h: 4.6 }, { k: "arch", x: 2.8, y: 5.5, w: 1.2, h: 7.5 }, { k: "circ", x: 0, y: 11, w: 2.6, h: 2.6 }]);
  sb.wall(6, -6, -6, -6, 15, [{ k: "arch", x: 0, y: 0, w: 4.6, h: 9.2 }, { k: "ell", x: -4, y: 3, w: 1.6, h: 2.6 }, { k: "circ", x: 4, y: 11, w: 1.8, h: 1.8 }]);
  sb.wall(-6, -6, -6, 6, 15, [{ k: "rect", x: -2.2, y: 1.6, w: 1.0, h: 6 }, { k: "arch", x: 2, y: 4, w: 1.1, h: 9 }, { k: "circ", x: 0, y: 10.5, w: 2, h: 2 }]);
  sb.slab(0, 0, 12.9, 12.9, 14.95, 0.6, { ovals: [[0, 0, 3.4, 2.6]], r: 0.5 });
  sb.wall(6, -5, 15, -5, 5.2, scatter(r, 9, 5.2, 2));
  sb.wall(15, -5, 15, 3, 5.2, scatter(r, 8, 5.2, 2, { low: true }));
  sb.wall(15, 3, 6, 3, 5.2, scatter(r, 9, 5.2, 1, { door: true }));
  sb.slab(10.5, -1, 9.9, 8.9, 5.15, 0.5, { slots: [[8.5, -1, 0.8, 5.5], [11, -1, 0.8, 5.5]] });
  sb.pool(0, 0.4, 0, 3.4, 3.4, 2, 0.03, 0.05, r.range(0, 3));
  sb.floor(-6, -6, 6, 6);
  sb.floor(6, -5, 15, 3);
  table(sb, -3.6, -3.6, 0.3, 1, PAL.cream, 3);
  shelf(sb, -5.6, 3.6, Math.PI / 2, 1, PAL.cream);
  carpetRound(sb, -4.3, 4.4, 1.35, PAL.lav, PAL.cream, PAL.rose);
  deckChair(sb, 3.4, -4, 1.0, 1, PAL.peach);
  bed(sb, 10.6, -3.4, Math.PI, 1, true, PAL.lav);
  table(sb, 9.5, 1.4, 0, 1, PAL.blush, 3);
  chest(sb, 13.6, 0, Math.PI / 2, 1, PAL.mint);
  carpetRect(sb, 10, -0.5, 0, 3.6, 2.2, PAL.rose, PAL.cream);
  sb.tree(-13, -4, 12.5, 0);
  sb.tree(-12.5, 6, 9, 1);
}

function porchKit(sb: SB) {
  sb.wall(-22, -4, 22, -4, 6.4, [
    { k: "arch", x: -17, y: 0, w: 3.4, h: 4.4 }, { k: "circ", x: -12.7, y: 3.4, w: 1.8, h: 1.8 }, { k: "arch", x: -8.5, y: 0, w: 2.6, h: 4.0 },
    { k: "circ", x: -4.2, y: 3.8, w: 1.3, h: 1.3 }, { k: "arch", x: 0, y: 0, w: 4.6, h: 5.0 }, { k: "ell", x: 4.6, y: 2.4, w: 1.8, h: 2.6 },
    { k: "arch", x: 9, y: 0, w: 3.0, h: 4.2 }, { k: "circ", x: 13.2, y: 3.2, w: 2.2, h: 2.2 }, { k: "arch", x: 17.5, y: 0, w: 3.8, h: 4.6 },
  ]);
  const slots: [number, number, number, number][] = [];
  for (let i = 0; i < 10; i++) slots.push([-19.8 + i * 4.4, 0.7, 0.7, 8]);
  sb.slab(0, 1, 45.4, 11.4, 6.35, 0.55, { slots, r: 1.2 });
  for (let i = 0; i < 10; i++) column(sb, -19.8 + i * 4.4, 5.6, 6.4, 0.38);
  sb.wall(-22.5, -4, -22.5, 6.2, 6.4, [{ k: "circ", x: 0.4, y: 2.2, w: 3.2, h: 3.2 }]);
  sb.wall(22.5, -4, 22.5, 6.2, 6.4, [{ k: "arch", x: 0.4, y: 0, w: 3.2, h: 4.0 }, { k: "circ", x: -3.3, y: 2.6, w: 1.1, h: 1.1 }]);
  sb.floor(-22.5, -4, 22.5, 6.2);
  sb.curtain(-8.8, 0.1, 5.6, 4.1, 5.7, 0);
  sb.curtain(8.8, 0.1, 5.6, 4.1, 5.7, 0);
  bench(sb, -12.8, -3.2, 0, 2.6, PAL.lav);
  bench(sb, 4.4, -3.2, 0, 2.6, PAL.rose);
  chest(sb, -19.5, -3.1, 0, 1, PAL.peach);
  table(sb, -6, 1.6, 0.1, 1, PAL.cream, 3);
  table(sb, 11.5, 1.2, -0.2, 1, PAL.blush, 3);
  shelf(sb, -10.5, -3.6, 0, 1, PAL.cream);
  carpetRect(sb, 0, 1.6, 0, 14, 2.2, PAL.rose, PAL.cream);
  for (let i = 0; i < 4; i++) deckChair(sb, 14.5 + i * 1.7 - 5, 4.2 - (i % 2) * 0.3, 1.57 + (i % 2) * 0.1, 0.85 + i * 0.12, i % 2 ? PAL.mint : PAL.rose);
  for (let i = 0; i < 3; i++) cradle(sb, -16 + i * 2.6, 2.6, 0.3 * i, 0.7 + i * 0.35, i % 2 ? PAL.mint : PAL.lav);
  pouf(sb, 7.5, 3.2, 1, PAL.lav);
  sb.tree(27, 2, 10, 1);
  sb.tree(-27, 7, 11, 0);
}

function pyramidKit(sb: SB) {
  const tiers = 7, th = 6, half0 = 34, inset = 4;
  for (let i = 0; i < tiers; i++) {
    const half = half0 - i * inset, y0 = i === 0 ? -3 : i * th, y1 = (i + 1) * th;
    sb.addL(new THREE.BoxGeometry(half * 2, y1 - y0, half * 2), M(0, (y0 + y1) / 2, 0), WHITE, false);
    sb.box(0, 0, half, half, 0, -3, y1);
  }
  const top = tiers * th;
  const lifted: Placer = { addL: (g, m, col, crease) => sb.addL(g, M(0, top, 0).multiply(m), col, crease), box: () => undefined, spot: () => undefined };
  bed(lifted, 0, 0, 0.5, 2.6, false, PAL.rose);
  const c = sb.cloud;
  const r = sb.rng;
  for (let i = 0; i < 9; i++) {
    const a = r.range(0, 6.28), d = r.range(0, 3.5);
    const geo = new THREE.IcosahedronGeometry(r.range(1.6, 2.8), 2);
    const pa = geo.attributes.position;
    for (let v = 0; v < pa.count; v++) { const x = pa.getX(v), y = pa.getY(v), z = pa.getZ(v); const k = 1 + 0.14 * Math.sin(x * 2.1 + i) * Math.sin(z * 1.7 + y * 2.3); pa.setXYZ(v, x * k, y * k * 0.7, z * k); }
    c.add(geo, M(sb.s.x + Math.cos(a) * d, top + 3.6 + r.range(0, 2.5), sb.s.z + Math.sin(a) * d), [1, 0.82, 0.92]);
  }
}

export function buildStruct(world: World, s: StructDef): StructMesh {
  const sb = new SB(world, s, new RNG(hash32(world.seed, 900, s.id)));
  switch (s.kind) {
    case "pool": poolCourt(sb, s.id === 0 ? 0 : 1); break;
    case "house": houseKit(sb); break;
    case "pavilion": pavilionKit(sb, s.id === 7); break;
    case "tower": towerKit(sb); break;
    case "porch": porchKit(sb); break;
    case "pyramid": pyramidKit(sb); break;
  }
  void tint;
  return { id: s.id, solid: sb.solid.build(), tile: sb.tile.build(), water: sb.water.build(), cloud: sb.cloud.build() };
}
