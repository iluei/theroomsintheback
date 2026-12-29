// Seeded tunnel graph for Level 6, tunnel centre lines ("polys"), collision, routing and features.
// Nothing here is ever drawn: the level is geometry for collision and path queries only.
import { CH, CN, HW, REG, S, clamp, fdiv, hash01, hash32, mod, nI, nJ, nk, type Feature } from "./core";

export interface Poly {
  key: number; a: number; b: number; pts: number[]; cum: number[]; len: number;
  minx: number; minz: number; maxx: number; maxz: number;
}
export interface ChunkFeat { landmarks: { node: number; kind: Feature }[]; quiet: number | null; door: number | null }
export interface Field {
  dist: Map<number, number>; first: Map<number, number>; second: Map<number, number>; prev: Map<number, number>;
  pe: Poly; ps0: number; px: number; pz: number; maxD: number;
}
export interface Near { poly: Poly; d: number; qx: number; qz: number; s: number }
export interface Route { dist: number; tx: number; tz: number }
export interface Loc { node?: number; poly?: Poly; s?: number }

const ek = (i: number, j: number, d: number) => nk(i, j) * 2 + d;
const LOOK = [2.4, 1.6, 1.0, 0.6, 0.35, 0.15];

class Heap {
  private d: number[] = []; private k: number[] = [];
  get size() { return this.d.length; }
  push(d: number, k: number) {
    let i = this.d.length; this.d.push(d); this.k.push(k);
    while (i > 0) { const p = (i - 1) >> 1; if (this.d[p] <= d) break; this.d[i] = this.d[p]; this.k[i] = this.k[p]; i = p; }
    this.d[i] = d; this.k[i] = k;
  }
  pop(): [number, number] {
    const rd = this.d[0], rk = this.k[0], ld = this.d.pop()!, lk = this.k.pop()!, n = this.d.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && this.d[c + 1] < this.d[c]) c++;
        if (this.d[c] >= ld) break;
        this.d[i] = this.d[c]; this.k[i] = this.k[c]; i = c;
      }
      this.d[i] = ld; this.k[i] = lk;
    }
    return [rd, rk];
  }
}


export class World {
  private polys = new Map<number, Poly>();
  private feats = new Map<number, ChunkFeat>();
  spawnNode = 0; stairs: number[] = []; stair = 0;
  toStair = new Map<number, number>();
  private buf: Poly[] = [];

  constructor(public seed: number, public test = false) { this.setup(); }

  nodePos(i: number, j: number): [number, number] {
    return [(i + 0.5) * S + (hash01(this.seed, 41, i, j) - 0.5) * 2.4, (j + 0.5) * S + (hash01(this.seed, 42, i, j) - 0.5) * 2.4];
  }
  nodeXZ(k: number): [number, number] { return this.nodePos(nI(k), nJ(k)); }
  private lane(band: number, i: number) { return mod(fdiv(i + (hash32(this.seed, 30, band) % 6), 3), 2); }
  private crossing(block: number, band: number) {
    const flat = (b: number, i: number) => this.lane(b, i) === this.lane(b, i - 1), from = hash32(this.seed, 22, block, band) % 6;
    for (let q = 0; q < 6; q++) { const i = block * 6 + ((from + q) % 6); if (flat(band, i) && flat(band + 1, i)) return i; }
    return block * 6 + from;
  }
  edgeOpen(i: number, j: number, d: number): boolean {
    if (this.test && (i < 0 || j < 0 || i + (d === 0 ? 1 : 0) >= CN || j + (d === 1 ? 1 : 0) >= CN)) return false;
    const band = fdiv(j - 3, 4), off = mod(j - 3, 4), lane = this.lane(band, i), block = fdiv(i, 6);
    if (d === 0) return off === lane;
    if (off === 0 && lane !== this.lane(band, i - 1)) return true;
    if (i === this.crossing(block, band) && off >= lane) return true;
    if (off === 0 && lane === 1 && i === this.crossing(block, band - 1)) return true;
    if (off !== lane) return false;
    return this.stubs.has(nk(i, j)) || hash01(this.seed, 25, i, band) < 0.05;
  }
  private stubs = new Set<number>();
  degree(i: number, j: number) {
    return +this.edgeOpen(i, j, 0) + +this.edgeOpen(i - 1, j, 0) + +this.edgeOpen(i, j, 1) + +this.edgeOpen(i, j - 1, 1);
  }
  neighbors(k: number): [number, Poly][] {
    const i = nI(k), j = nJ(k), out: [number, Poly][] = [];
    if (this.edgeOpen(i, j, 0)) out.push([nk(i + 1, j), this.poly(i, j, 0)]);
    if (this.edgeOpen(i - 1, j, 0)) out.push([nk(i - 1, j), this.poly(i - 1, j, 0)]);
    if (this.edgeOpen(i, j, 1)) out.push([nk(i, j + 1), this.poly(i, j, 1)]);
    if (this.edgeOpen(i, j - 1, 1)) out.push([nk(i, j - 1), this.poly(i, j - 1, 1)]);
    return out;
  }
  poly(i: number, j: number, d: number): Poly {
    const key = ek(i, j, d);
    let p = this.polys.get(key);
    if (p) return p;
    const [ax, az] = this.nodePos(i, j), [bx, bz] = this.nodePos(i + (d === 0 ? 1 : 0), j + (d === 1 ? 1 : 0));
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), px = -dz / L, pz = dx / L;
    const n = hash01(this.seed, 51, key) < 0.35 ? 3 : 2, pts = [ax, az];
    for (let q = 0; q < n; q++) {
      const t = (q + 0.5 + (hash01(this.seed, 52 + q, key) - 0.5) * 0.3) / n, o = (hash01(this.seed, 56 + q, key) - 0.5) * 1.0 * Math.pow(Math.sin(Math.PI * t), 1.5);
      pts.push(ax + dx * t + px * o, az + dz * t + pz * o);
    }
    pts.push(bx, bz);
    const cum = [0]; let minx = 1e9, minz = 1e9, maxx = -1e9, maxz = -1e9;
    for (let q = 0; q < pts.length; q += 2) {
      minx = Math.min(minx, pts[q]); maxx = Math.max(maxx, pts[q]); minz = Math.min(minz, pts[q + 1]); maxz = Math.max(maxz, pts[q + 1]);
      if (q) cum.push(cum[cum.length - 1] + Math.hypot(pts[q] - pts[q - 2], pts[q + 1] - pts[q - 1]));
    }
    p = { key, a: nk(i, j), b: nk(i + (d === 0 ? 1 : 0), j + (d === 1 ? 1 : 0)), pts, cum, len: cum[cum.length - 1], minx, minz, maxx, maxz };
    this.polys.set(key, p);
    return p;
  }
  polyBetween(a: number, b: number): Poly | null {
    const ai = nI(a), aj = nJ(a), bi = nI(b), bj = nJ(b);
    if (bi === ai + 1 && bj === aj) return this.poly(ai, aj, 0);
    if (bi === ai - 1 && bj === aj) return this.poly(bi, bj, 0);
    if (bj === aj + 1 && bi === ai) return this.poly(ai, aj, 1);
    if (bj === aj - 1 && bi === ai) return this.poly(bi, bj, 1);
    return null;
  }
  pointAt(p: Poly, s: number): [number, number] {
    s = clamp(s, 0, p.len);
    let q = 1; while (q < p.cum.length - 1 && p.cum[q] < s) q++;
    const t = (s - p.cum[q - 1]) / Math.max(1e-6, p.cum[q] - p.cum[q - 1]);
    return [p.pts[2 * q - 2] + (p.pts[2 * q] - p.pts[2 * q - 2]) * t, p.pts[2 * q - 1] + (p.pts[2 * q + 1] - p.pts[2 * q - 1]) * t];
  }
  tangentAt(p: Poly, s: number): [number, number] {
    s = clamp(s, 0, p.len);
    let q = 1; while (q < p.cum.length - 1 && p.cum[q] < s) q++;
    const dx = p.pts[2 * q] - p.pts[2 * q - 2], dz = p.pts[2 * q + 1] - p.pts[2 * q - 1], l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  }
  fromNode(p: Poly, node: number, u: number): [number, number] { return p.a === node ? this.pointAt(p, u) : this.pointAt(p, p.len - u); }

  nearPolys(x: number, z: number): Poly[] {
    const ci = Math.floor(x / S), cj = Math.floor(z / S), out = this.buf; out.length = 0;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let d = 0; d < 2; d++) if (this.edgeOpen(i, j, d)) out.push(this.poly(i, j, d));
    return out;
  }
  nearest(x: number, z: number): Near | null {
    const ps = this.nearPolys(x, z);
    let best: Near | null = null, bd = Infinity;
    for (const p of ps) {
      const bx = x < p.minx ? p.minx - x : x > p.maxx ? x - p.maxx : 0, bz = z < p.minz ? p.minz - z : z > p.maxz ? z - p.maxz : 0;
      if (bx * bx + bz * bz > bd) continue;
      for (let q = 0; q < p.pts.length - 2; q += 2) {
        const ax = p.pts[q], az = p.pts[q + 1], vx = p.pts[q + 2] - ax, vz = p.pts[q + 3] - az, l2 = vx * vx + vz * vz;
        const t = l2 > 0 ? clamp(((x - ax) * vx + (z - az) * vz) / l2, 0, 1) : 0, cx = ax + vx * t, cz = az + vz * t;
        const d2 = (x - cx) * (x - cx) + (z - cz) * (z - cz);
        if (d2 < bd) { bd = d2; best = { poly: p, d: 0, qx: cx, qz: cz, s: p.cum[q >> 1] + t * Math.sqrt(l2) }; }
      }
    }
    if (best) best.d = Math.sqrt(bd);
    return best;
  }
  resolve(x: number, z: number, out: [number, number], r = 0.25): number {
    const lim = HW - r, n = this.nearest(x, z);
    if (!n) { out[0] = x; out[1] = z; return 0; }
    if (n.d <= lim) { out[0] = x; out[1] = z; return 0; }
    const k = lim / n.d;
    out[0] = n.qx + (x - n.qx) * k; out[1] = n.qz + (z - n.qz) * k;
    return n.d - lim;
  }
  free(x: number, z: number, r = 0.25) { const n = this.nearest(x, z); return !!n && n.d <= HW - r + 1e-6; }
  lineFree(ax: number, az: number, bx: number, bz: number, step = 0.2): boolean {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / step));
    for (let q = 0; q <= n; q++) { const t = q / n, nn = this.nearest(ax + (bx - ax) * t, az + (bz - az) * t); if (!nn || nn.d > HW + 0.02) return false; }
    return true;
  }
  polysInBox(x0: number, z0: number, x1: number, z1: number): Poly[] {
    const out: Poly[] = [];
    for (let i = Math.floor(x0 / S) - 1; i <= Math.floor(x1 / S) + 1; i++) for (let j = Math.floor(z0 / S) - 1; j <= Math.floor(z1 / S) + 1; j++) for (let d = 0; d < 2; d++) if (this.edgeOpen(i, j, d)) out.push(this.poly(i, j, d));
    return out;
  }

  private inRegion(k: number) { return Math.abs(fdiv(nI(k), CN)) <= REG && Math.abs(fdiv(nJ(k), CN)) <= REG; }
  dijkstra(start: number | number[], region = true, limit = Infinity): Map<number, number> {
    const from = Array.isArray(start) ? start : [start], dist = new Map<number, number>(from.map((k) => [k, 0])), h = new Heap(); for (const k of from) h.push(0, k);
    while (h.size) {
      const [d, k] = h.pop();
      if (d > (dist.get(k) ?? Infinity)) continue;
      if (d > limit) break;
      for (const [n, p] of this.neighbors(k)) {
        if (region && !this.inRegion(n)) continue;
        const nd = d + p.len;
        if (nd < (dist.get(n) ?? Infinity)) { dist.set(n, nd); h.push(nd, n); }
      }
    }
    return dist;
  }
  private setup() {
    this.spawnNode = nk(3, 3);
    outer: for (let r = 0; r < 4; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
      if (this.degree(3 + di, 3 + dj) >= 2) { this.spawnNode = nk(3 + di, 3 + dj); break outer; }
    }
    for (const up of [-1, 1]) for (const side of [-1, 1]) {
      let si = nI(this.spawnNode) + side * 7;
      const band = fdiv(nJ(this.spawnNode) - 3, 4) + up;
      while (this.crossing(fdiv(si, 6), band) === si || this.crossing(fdiv(si, 6), band - 1) === si || this.lane(band, si) !== this.lane(band, si - 1)) si += side;
      const sj = band * 4 + 3 + this.lane(band, si);
      this.stubs.add(nk(si, sj)); this.stairs.push(nk(si, sj + 1));
    }
    this.toStair = this.dijkstra(this.stairs);
    const fromHere = this.dijkstra(this.spawnNode);
    this.stair = [...this.stairs].sort((a, b) => (fromHere.get(a) ?? Infinity) - (fromHere.get(b) ?? Infinity))[0];
  }
  pathToStair(k: number): number { return this.toStair.get(k) ?? Infinity; }

  field(px: number, pz: number, maxD: number): Field | null {
    const n = this.nearest(px, pz);
    if (!n) return null;
    const pe = n.poly, dist = new Map<number, number>(), first = new Map<number, number>(), second = new Map<number, number>(), prev = new Map<number, number>(), h = new Heap();
    dist.set(pe.a, n.s); first.set(pe.a, pe.a); second.set(pe.a, pe.a); h.push(n.s, pe.a);
    const db = pe.len - n.s;
    if (db < n.s || !dist.has(pe.b)) { dist.set(pe.b, db); first.set(pe.b, pe.b); second.set(pe.b, pe.b); h.push(db, pe.b); }
    while (h.size) {
      const [d, k] = h.pop();
      if (d > (dist.get(k) ?? Infinity)) continue;
      if (d > maxD) break;
      const fk = first.get(k)!;
      for (const [m, p] of this.neighbors(k)) {
        const nd = d + p.len;
        if (nd < (dist.get(m) ?? Infinity)) { dist.set(m, nd); first.set(m, fk); second.set(m, k === fk ? m : second.get(k)!); prev.set(m, k); h.push(nd, m); }
      }
    }
    return { dist, first, second, prev, pe, ps0: n.s, px, pz, maxD };
  }
  private projectS(p: Poly, x: number, z: number): number {
    let bd = Infinity, bs = 0;
    for (let q = 0; q < p.pts.length - 2; q += 2) {
      const ax = p.pts[q], az = p.pts[q + 1], vx = p.pts[q + 2] - ax, vz = p.pts[q + 3] - az, l2 = vx * vx + vz * vz;
      const t = l2 > 0 ? clamp(((x - ax) * vx + (z - az) * vz) / l2, 0, 1) : 0, d2 = (x - ax - vx * t) ** 2 + (z - az - vz * t) ** 2;
      if (d2 < bd) { bd = d2; bs = p.cum[q >> 1] + t * Math.sqrt(l2); }
    }
    return bs;
  }
  routeNode(f: Field, n: number, px: number, pz: number): Route | null {
    const d0 = f.dist.get(n);
    if (d0 === undefined) return null;
    const first = f.first.get(n)!, second = f.second.get(n)!, pe = f.pe, ps = this.projectS(pe, px, pz);
    const toA = first === pe.a, off0 = toA ? f.ps0 : pe.len - f.ps0, off1 = toA ? ps : pe.len - ps;
    const dist = Math.max(0, d0 - off0 + off1), avail = off1;
    let ahead: (a: number) => [number, number];
    if (n === first) ahead = (a) => this.pointAt(pe, toA ? ps - Math.min(a, avail) : ps + Math.min(a, avail));
    else {
      const p2 = this.polyBetween(first, second)!;
      ahead = (a) => a <= avail ? this.pointAt(pe, toA ? ps - a : ps + a) : this.fromNode(p2, first, Math.min(a - avail, p2.len));
    }
    let t: [number, number] = ahead(0.15);
    for (const a of LOOK) { const c = ahead(a); if (this.lineFree(px, pz, c[0], c[1])) { t = c; break; } }
    return { dist, tx: t[0], tz: t[1] };
  }
  routeLoc(f: Field, loc: Loc, px: number, pz: number): Route | null {
    if (loc.node !== undefined) return this.routeNode(f, loc.node, px, pz);
    const p = loc.poly!, s = loc.s!;
    if (p === f.pe) {
      const ps = this.projectS(p, px, pz), dir = s >= ps ? 1 : -1, gap = Math.abs(s - ps);
      let t: [number, number] = this.pointAt(p, ps + dir * 0.15);
      for (const a of LOOK) { const c = this.pointAt(p, ps + dir * Math.min(a, gap)); if (this.lineFree(px, pz, c[0], c[1])) { t = c; break; } }
      return { dist: gap, tx: t[0], tz: t[1] };
    }
    const ra = this.routeNode(f, p.a, px, pz), rb = this.routeNode(f, p.b, px, pz);
    const da = ra ? ra.dist + s : Infinity, db = rb ? rb.dist + (p.len - s) : Infinity;
    if (da === Infinity && db === Infinity) return null;
    return da <= db ? { ...ra!, dist: da } : { ...rb!, dist: db };
  }

  feat(cx: number, cz: number): ChunkFeat {
    const key = (cx + 4096) * 8192 + (cz + 4096);
    let f = this.feats.get(key);
    if (f) return f;
    f = { landmarks: [], quiet: null, door: null }; this.feats.set(key, f);
    if (this.test && (cx !== 0 || cz !== 0)) return f;
    const nodes: number[] = [], leaves: number[] = [], T = this.test;
    for (let lz = 0; lz < CN; lz++) for (let lx = 0; lx < CN; lx++) {
      const i = cx * CN + lx, j = cz * CN + lz, k = nk(i, j);
      const dg = this.degree(i, j);
      if (!dg || this.stairs.includes(k) || k === this.spawnNode) continue;
      nodes.push(k); if (dg === 1) leaves.push(k);
    }
    const used = new Set<number>();
    const takeLeaf = (salt: number) => { const l = leaves.filter((k) => !used.has(k)); if (!l.length) return null; const k = l[hash32(this.seed, salt + 1, cx, cz) % l.length]; used.add(k); return k; };
    const home = cx === 0 && cz === 0;
    if (hash01(this.seed, 61, cx, cz) < (T ? 1 : 0.15) && !(home && !T)) f.quiet = takeLeaf(62);
    if (hash01(this.seed, 63, cx, cz) < (T ? 1 : 0.15)) f.door = takeLeaf(64);
    const kinds: Feature[] = ["drip", "draught", "drain"];
    for (let q = 0; q < (T ? 3 : 2); q++) {
      if (hash01(this.seed, 65 + q, cx, cz) < (T ? 1 : q ? 0.4 : 0.75)) {
        const l = nodes.filter((k) => !used.has(k) && k !== f.quiet && k !== f.door);
        if (!l.length) continue;
        const k = l[hash32(this.seed, 67 + q, cx, cz) % l.length]; used.add(k);
        f.landmarks.push({ node: k, kind: T ? kinds[q] : kinds[hash32(this.seed, 69 + q, cx, cz) % 3] });
      }
    }
    return f;
  }
  find(kind: "quiet" | "door", x: number, z: number, maxR = 14): { node: number } | null {
    const cx = fdiv(x, CH), cz = fdiv(z, CH);
    for (let r = 0; r <= maxR; r++) {
      let best: { node: number } | null = null, bd = Infinity;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
        const node = this.feat(cx + a, cz + b)[kind];
        if (node === null) continue;
        const [px, pz] = this.nodeXZ(node), d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = { node }; }
      }
      if (best) return best;
    }
    return null;
  }
  spotBefore(node: number, back = 7): { x: number; z: number; yaw: number } {
    const nb = this.neighbors(node)[0], p = nb[1], [nx, nz] = this.nodeXZ(node), [x, z] = this.fromNode(p, node, back);
    return { x, z, yaw: Math.atan2(-(nx - x), -(nz - z)) };
  }
  prune(x: number, z: number) {
    const cx = fdiv(x, CH), cz = fdiv(z, CH);
    for (const k of [...this.feats.keys()]) { const a = Math.floor(k / 8192) - 4096, b = (k % 8192) - 4096; if (Math.abs(a - cx) > 5 || Math.abs(b - cz) > 5) this.feats.delete(k); }
    if (this.polys.size > 3000) this.polys.clear();
  }
  prefetch(x: number, z: number, budgetMs: number): boolean {
    const t0 = performance.now(), cx = fdiv(x, CH), cz = fdiv(z, CH);
    let did = false;
    for (let r = 0; r <= 2; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
      const key = (cx + a + 4096) * 8192 + (cz + b + 4096);
      if (!this.feats.has(key)) { this.feat(cx + a, cz + b); did = true; if (performance.now() - t0 > budgetMs) return true; }
    }
    return did;
  }
}
