import type { Win } from "./windows";
import type { Spot } from "./spots";
// The room kit. Every primitive emits its mesh AND its collision / floor / ceiling from the same points,
// so what is seen and what is solid cannot disagree.
import * as THREE from "three";
import { CLIMB, TILE, inPoly, arc, rect, type P2, type V3 } from "./core";

export interface Opening { s: number; w: number; lo: (d: number) => number; hi: (d: number) => number; xs: number[] }
export interface Seg { ax: number; az: number; bx: number; bz: number; y0: number; y1: number }
export interface Circle { x: number; z: number; r: number; y0: number; y1: number }
export interface Patch { poly: P2[]; holes?: P2[][]; y: number | ((x: number, z: number) => number); x0: number; z0: number; x1: number; z1: number }
export interface WaterBody { poly: P2[]; holes: P2[][]; y: number; bed: number }
export interface Light { x: number; y: number; z: number; c: V3; i: number; r: number }
export interface Shaft { c: V3; u: V3; v: V3; d: V3; round: boolean; k: number }
export interface Mood { amb: V3; fog: V3; dens: number; caustic: number; sun: V3; water?: V3 }

const xsLine = [-1, 1];
const xsRound = Array.from({ length: 37 }, (_, i) => -Math.cos((Math.PI * i) / 36));
export const hole = (s: number, w: number, lo: number, hi: number): Opening => ({ s, w, lo: () => lo, hi: () => hi, xs: xsLine });
export const archHole = (s: number, w: number, lo: number, spring: number, rise = w / 2): Opening =>
  ({ s, w, lo: () => lo, hi: (d) => spring + rise * Math.sqrt(Math.max(0, 1 - (d / (w / 2)) ** 2)), xs: xsRound });
export const pointHole = (s: number, w: number, lo: number, spring: number, rise: number): Opening =>
  ({ s, w, lo: () => lo, hi: (d) => { const t = Math.min(1, Math.abs(d) / (w / 2)); return spring + rise * (Math.sqrt(Math.max(0, 4 - (t + 1) ** 2)) / Math.sqrt(3)); }, xs: xsRound });
export const ringHole = (s: number, r: number, cy: number): Opening =>
  ({ s, w: r * 2, lo: (d) => cy - Math.sqrt(Math.max(0, r * r - d * d)), hi: (d) => cy + Math.sqrt(Math.max(0, r * r - d * d)), xs: xsRound });
export const keyHole = (s: number, r: number, cy: number, slot: number, lo: number): Opening => {
  const e = slot / 2 / r;
  const xs = [...xsRound, -e - 0.001, -e + 0.001, e - 0.001, e + 0.001].sort((a, b) => a - b);
  return { s, w: r * 2, lo: (d) => (Math.abs(d) < slot / 2 ? lo : cy - Math.sqrt(Math.max(0, r * r - d * d))), hi: (d) => cy + Math.sqrt(Math.max(0, r * r - d * d)), xs };
};

interface WallOpt { open?: boolean; smooth?: boolean; flip?: boolean; solid?: boolean }
type PtAt = (s: number) => { x: number; z: number; nx: number; nz: number };

export class Kit {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; emit: number[] = []; idx: number[] = [];
  segs: Seg[] = []; circles: Circle[] = []; floors: Patch[] = []; ceils: Patch[] = []; waters: WaterBody[] = [];
  lights: Light[] = []; shafts: Shaft[] = []; shades: { dark: number; pts: V3[] }[] = []; drips: V3[] = []; falls: { a: P2; b: P2; top: number; bot: number }[] = [];
  supplies: V3[] = []; ladders: V3[] = [];
  exit?: { x: number; z: number; r: number; to: number; under: boolean };
  ambFn?: (x: number, z: number) => V3;
  mood: Mood = { amb: [0.34, 0.37, 0.36], fog: [0.16, 0.23, 0.22], dens: 0.012, caustic: 1, sun: [1, 0.97, 0.9] };
  private glowing = 0;
  solids: number[][] = [];
  private solidOn = true;
  constructor(public ox = 0, public oz = 0) {}

  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) {
    this.pos.push(x + this.ox, y, z + this.oz); this.nor.push(nx, ny, nz); this.uv.push(u, v); this.emit.push(this.glowing);
    return this.emit.length - 1;
  }
  tri(a: number, b: number, c: number) {
    const p = this.pos, n = this.nor;
    const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
    const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz < 1e-14) return;
    const d = cx * (n[a * 3] + n[b * 3] + n[c * 3]) + cy * (n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1]) + cz * (n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2]);
    if (d >= 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }
  glow(k: number, f: () => void) { const g = this.glowing; this.glowing = k; const s = this.solidOn; f(); this.glowing = g; this.solidOn = s; }
  ghost(f: () => void) { const s = this.solidOn; this.solidOn = false; f(); this.solidOn = s; }

  private uvWall(x: number, z: number, nx: number, nz: number, s: number): number {
    if (Math.abs(nx) > 0.999) return z + this.oz;
    if (Math.abs(nz) > 0.999) return x + this.ox;
    return s;
  }

  private face(at: PtAt, ss: number[], vertexS: number[], y0: (x: number, z: number) => number, y1: (x: number, z: number) => number, ops: Opening[], side: number, smooth: boolean, offset: number) {
    const col = (s: number) => {
      const p = at(s), x = p.x + p.nx * offset, z = p.z + p.nz * offset;
      return { s, p, x, z, b: y0(p.x, p.z), t: y1(p.x, p.z) };
    };
    let a = col(ss[0]);
    for (let i = 1; i < ss.length; i++) {
      const c = col(ss[i]);
      if (c.s - a.s > 1e-6) {
        const mid = (a.s + c.s) / 2, act = ops.filter((o) => Math.abs(mid - o.s) < o.w / 2 - 1e-7).sort((p, q) => p.lo(mid - p.s) - q.lo(mid - q.s));
        let pa = a.b, pc = c.b;
        const cl = (v: number, k: typeof a) => Math.min(k.t, Math.max(k.b, v));
        let sx = -(c.z - a.z), sz = c.x - a.x; const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
        if (sx * (a.p.nx + c.p.nx) + sz * (a.p.nz + c.p.nz) < 0) { sx = -sx; sz = -sz; }
        const piece = (ta: number, tc: number) => {
          if (ta - pa > 1e-4 || tc - pc > 1e-4) {
            const na = smooth ? [a.p.nx * side, a.p.nz * side] : [sx * side, sz * side];
            const nc = smooth ? [c.p.nx * side, c.p.nz * side] : [sx * side, sz * side];
            const ys = (lo: number, hi: number, s: number) => {
              const out = [lo];
              for (let y = Math.ceil((lo + 0.03) / 0.7) * 0.7; y < hi - 0.03; y += 0.7) out.push(y);
              for (const o of ops) if (Math.abs(s - o.s) <= o.w / 2 + 1e-6) for (const y of [o.lo(s - o.s), o.hi(s - o.s)]) if (y > lo + 1e-4 && y < hi - 1e-4) out.push(y);
              if (hi - lo > 1e-4) out.push(hi);
              return out.sort((p, q) => p - q);
            };
            const A = ys(pa, Math.max(pa, ta), a.s), C = ys(pc, Math.max(pc, tc), c.s);
            const va = A.map((y) => this.vert(a.x, y, a.z, na[0], 0, na[1], this.uvWall(a.x, a.z, na[0], na[1], a.s), y));
            const vc = C.map((y) => this.vert(c.x, y, c.z, nc[0], 0, nc[1], this.uvWall(c.x, c.z, nc[0], nc[1], c.s), y));
            let p = 0, q = 0;
            while (p < A.length - 1 || q < C.length - 1) {
              if (q >= C.length - 1 || (p < A.length - 1 && A[p + 1] <= C[q + 1])) { this.tri(va[p], vc[q], va[p + 1]); p++; }
              else { this.tri(va[p], vc[q], vc[q + 1]); q++; }
            }
            if (this.solidOn) this.segs.push({ ax: a.x + this.ox, az: a.z + this.oz, bx: c.x + this.ox, bz: c.z + this.oz, y0: (pa + pc) / 2, y1: (ta + tc) / 2 });
          }
        };
        for (const o of act) {
          const la = cl(o.lo(a.s - o.s), a), lc = cl(o.lo(c.s - o.s), c);
          piece(la, lc);
          pa = Math.max(pa, cl(o.hi(a.s - o.s), a)); pc = Math.max(pc, cl(o.hi(c.s - o.s), c));
        }
        piece(a.t, c.t);
      }
      a = c;
    }
    void vertexS;
  }

  private path(pts: P2[], closed: boolean, ops: Opening[]) {
    const p = closed ? [...pts, pts[0]] : pts, len = [0];
    for (let i = 1; i < p.length; i++) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const total = len[len.length - 1];
    const segN = (i: number): P2 => { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
    const vn: P2[] = p.map((_, i) => {
      const n = p.length - 1;
      const a = i > 0 ? segN(i - 1) : closed ? segN(n - 1) : segN(0), b = i < n ? segN(i) : closed ? segN(0) : segN(n - 1);
      const x = a[0] + b[0], z = a[1] + b[1], d = 1 + a[0] * b[0] + a[1] * b[1];
      return [x / Math.max(0.3, d), z / Math.max(0.3, d)];
    });
    const at: PtAt = (s) => {
      let i = 0; while (i < len.length - 2 && len[i + 1] < s - 1e-9) i++;
      const t = (s - len[i]) / (len[i + 1] - len[i] || 1);
      return { x: p[i][0] + (p[i + 1][0] - p[i][0]) * t, z: p[i][1] + (p[i + 1][1] - p[i][1]) * t, nx: vn[i][0] + (vn[i + 1][0] - vn[i][0]) * t, nz: vn[i][1] + (vn[i + 1][1] - vn[i][1]) * t };
    };
    const set = [...len];
    for (let i = 1; i < len.length; i++) { const n = Math.ceil((len[i] - len[i - 1]) / 0.7); for (let k = 1; k < n; k++) set.push(len[i - 1] + ((len[i] - len[i - 1]) * k) / n); }
    for (const o of ops) for (const x of o.xs) { const s = o.s + (x * o.w) / 2; if (s > 0 && s < total) set.push(s); }
    set.sort((a, b) => a - b);
    const ss = set.filter((s, i) => i === 0 || s - set[i - 1] > 1e-5);
    return { at, ss, len, total };
  }

  wall(pts: P2[], y0: number, y1: number | ((x: number, z: number) => number), ops: Opening[] = [], o: WallOpt = {}) {
    const P = this.path(pts, !o.open, ops), f0 = () => y0, f1 = typeof y1 === "number" ? () => y1 : y1;
    this.face(P.at, P.ss, P.len, f0, f1, ops, o.flip ? -1 : 1, !!o.smooth, 0);
  }

  thick(pts: P2[], t: number, y0: number, y1: number, ops: Opening[] = [], o: { open?: boolean; smooth?: boolean; top?: boolean } = {}) {
    const open = o.open !== false, P = this.path(pts, !open, ops), h = t / 2, f0 = () => y0, f1 = () => y1;
    this.face(P.at, P.ss, P.len, f0, f1, ops, 1, !!o.smooth, h);
    this.face(P.at, P.ss, P.len, f0, f1, ops, -1, !!o.smooth, -h);
    const q = (s: number, k: number): P2 => { const p = P.at(s); return [p.x + p.nx * k, p.z + p.nz * k]; };
    for (const op of ops) {
      const ss = P.ss.filter((s) => s >= op.s - op.w / 2 - 1e-6 && s <= op.s + op.w / 2 + 1e-6);
      if (ss.length < 2) continue;
      for (const lower of [false, true]) {
        const f = lower ? op.lo : op.hi;
        let along = 0, prev: { a: number; b: number; y: number; s: number } | null = null;
        for (const s of ss) {
          const y = Math.min(y1, Math.max(y0, f(s - op.s)));
          const sa = Math.max(0, s - 0.004), sb = Math.min(P.total, s + 0.004);
          const slope = (f(sb - op.s) - f(sa - op.s)) / (sb - sa || 1);
          const p = P.at(s), tx = p.nz, tz = -p.nx, k = 1 / Math.hypot(1, slope);
          const nSign = lower ? 1 : -1;
          const dx = P.at(sb).x - P.at(sa).x, dz = P.at(sb).z - P.at(sa).z, dl = Math.hypot(dx, dz) || 1;
          void tx; void tz;
          const nx = (-slope * dx) / dl * k * nSign, nz = (-slope * dz) / dl * k * nSign, ny = k * nSign;
          if (prev) along += Math.hypot(s - prev.s, y - prev.y);
          const [ax, az] = q(s, h), [bx, bz] = q(s, -h);
          const a = this.vert(ax, y, az, nx, ny, nz, along, 0), b = this.vert(bx, y, bz, nx, ny, nz, along, t);
          if (prev && (lower ? y > y0 + 1e-3 || prev.y > y0 + 1e-3 : y < y1 - 1e-3 || prev.y < y1 - 1e-3)) { this.tri(prev.a, prev.b, b); this.tri(prev.a, b, a); }
          prev = { a, b, y, s };
        }
      }
      for (const [s, dir] of [[op.s - op.w / 2, 1], [op.s + op.w / 2, -1]] as const) {
        if (s < 0 || s > P.total) continue;
        const lo = Math.max(y0, op.lo(s - op.s)), hi = Math.min(y1, op.hi(s - op.s));
        if (hi - lo < 0.01) continue;
        const a = P.at(Math.max(0, s - 0.001)), b = P.at(Math.min(P.total, s + 0.001)), l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        this.strip(q(s, h), q(s, -h), lo, hi, ((b.x - a.x) / l) * dir, ((b.z - a.z) / l) * dir);
      }
    }
    if (open) {
      for (const [s, d] of [[0, -1], [P.total, 1]] as const) {
        const a = P.at(Math.max(0, s - 0.001)), b = P.at(Math.min(P.total, s + 0.001)), l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        this.strip(q(s, h), q(s, -h), y0, y1, ((b.x - a.x) / l) * d, ((b.z - a.z) / l) * d);
      }
    }
    if (o.top) {
      let prev: [number, number] | null = null, last: [P2, P2] | null = null;
      for (const s of P.ss) {
        if (ops.some((op) => Math.abs(s - op.s) < op.w / 2 - 1e-4 && op.hi(s - op.s) >= y1)) { prev = null; last = null; continue; }
        const [ax, az] = q(s, h), [bx, bz] = q(s, -h);
        const a = this.vert(ax, y1, az, 0, 1, 0, ax + this.ox, az + this.oz), b = this.vert(bx, y1, bz, 0, 1, 0, bx + this.ox, bz + this.oz);
        if (prev) { this.tri(prev[0], prev[1], b); this.tri(prev[0], b, a); }
        prev = [a, b];
        if (this.solidOn && last) this.floors.push(this.patch([last[0], [ax, az], [bx, bz], last[1]], y1));
        last = [[ax, az], [bx, bz]];
      }
    }
  }

  strip(a: P2, b: P2, y0: number, y1: number, nx: number, nz: number) {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil((y1 - y0) / 0.7)), m = Math.max(1, Math.ceil(w / 0.7));
    const g: number[][] = [];
    for (let j = 0; j <= m; j++) {
      g.push([]);
      for (let i = 0; i <= n; i++) {
        const x = a[0] + ((b[0] - a[0]) * j) / m, z = a[1] + ((b[1] - a[1]) * j) / m, y = y0 + ((y1 - y0) * i) / n;
        g[j].push(this.vert(x, y, z, nx, 0, nz, this.uvWall(x, z, nx, nz, (w * j) / m), y));
      }
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { this.tri(g[j][i], g[j + 1][i], g[j + 1][i + 1]); this.tri(g[j][i], g[j + 1][i + 1], g[j][i + 1]); }
    if (this.solidOn) this.segs.push({ ax: a[0] + this.ox, az: a[1] + this.oz, bx: b[0] + this.ox, bz: b[1] + this.oz, y0, y1 });
  }

  patch(poly: P2[], y: Patch["y"], holes?: P2[][]): Patch {
    const w = poly.map((p) => [p[0] + this.ox, p[1] + this.oz] as P2);
    const xs = w.map((p) => p[0]), zs = w.map((p) => p[1]);
    const yy = typeof y === "number" ? y : (x: number, z: number) => y(x - this.ox, z - this.oz);
    return { poly: w, holes: holes?.map((h) => h.map((p) => [p[0] + this.ox, p[1] + this.oz] as P2)), y: yy, x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs) };
  }
  private flat(poly: P2[], holes: P2[][], y: number, up: boolean) {
    const v2 = poly.map((p) => new THREE.Vector2(p[0], p[1])), hs = holes.map((h) => h.map((p) => new THREE.Vector2(p[0], p[1])));
    const faces = THREE.ShapeUtils.triangulateShape(v2, hs);
    const all = [...poly, ...holes.flat()];
    if (!up && this.glowing > 0.5) {
      const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs), dp = Math.max(...zs) - Math.min(...zs);
      this.source([Math.min(...xs) + w / 2, y, Math.min(...zs) + dp / 2], [w / 2, 0, 0], [0, 0, dp / 2], [0, -1, 0], w * dp);
    }
    if (!up && this.glowing > 0.5) {
      const key = y.toFixed(2), n = this.glowAt.get(key) ?? 0;
      this.glowAt.set(key, n + 1); y -= n * 0.02;
    }
    const map = new Map<string, number>();
    const put = (p: P2) => {
      const k = `${p[0].toFixed(4)},${p[1].toFixed(4)}`;
      let i = map.get(k);
      if (i === undefined) { i = this.vert(p[0], y, p[1], 0, up ? 1 : -1, 0, p[0] + this.ox, p[1] + this.oz); map.set(k, i); }
      return i;
    };
    const L = 1.0;
    const split = (a: P2, b: P2, c: P2, depth: number) => {
      const d = (p: P2, q: P2) => Math.hypot(p[0] - q[0], p[1] - q[1]);
      const ab = d(a, b), bc = d(b, c), ca = d(c, a), m = Math.max(ab, bc, ca);
      if (m <= L || depth > 16) { this.tri(put(a), put(b), put(c)); return; }
      const mid = (p: P2, q: P2): P2 => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if (m === ab) { const e = mid(a, b); split(a, e, c, depth + 1); split(e, b, c, depth + 1); }
      else if (m === bc) { const e = mid(b, c); split(a, b, e, depth + 1); split(a, e, c, depth + 1); }
      else { const e = mid(c, a); split(a, b, e, depth + 1); split(e, b, c, depth + 1); }
    };
    for (const f of faces) split(all[f[0]], all[f[1]], all[f[2]], 0);
  }
  floor(poly: P2[], y: number, holes: P2[][] = []) { this.flat(poly, holes, y, true); if (this.solidOn) this.floors.push(this.patch(poly, y, holes)); }
  ceil(poly: P2[], y: number, holes: P2[][] = []) { this.flat(poly, holes, y, false); if (this.solidOn) this.ceils.push(this.patch(poly, y, holes)); }

  solid(poly: P2[], y0: number, y1: number, o: { bottom?: boolean; top?: boolean; smooth?: boolean } = {}) {
    const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
    this.solids.push([Math.min(...xs), y0, Math.min(...zs), Math.max(...xs), y1, Math.max(...zs)]);
    let area = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const p = area > 0 ? [...poly].reverse() : poly;
    this.wall(p, y0, y1, [], { smooth: o.smooth });
    if (o.top !== false) this.floor(poly, y1);
    if (o.bottom) this.ceil(poly, y0);
  }
  box(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, bottom = false) { this.solid(rect(x0, z0, x1, z1), y0, y1, { bottom }); }
  cyl(x: number, z: number, r: number, y0: number, y1: number, o: { top?: boolean; bottom?: boolean } = {}) {
    const s = this.segs.length;
    this.solid(arc(x, z, r), y0, y1, { top: o.top, bottom: o.bottom, smooth: true });
    this.segs.length = s;
    if (this.solidOn) this.circles.push({ x: x + this.ox, z: z + this.oz, r, y0, y1 });
  }
  stairs(x0: number, z0: number, x1: number, z1: number, dir: number, lo: number, hi: number, base: number, n = Math.max(1, Math.ceil(Math.abs(hi - lo) / 0.18))) {
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, y = lo + ((hi - lo) * (i + 1)) / n;
      const yy = Math.abs(y) < 0.03 ? y - 0.05 : y;
      if (dir === 0) this.box(x0 + (x1 - x0) * a, z0, x0 + (x1 - x0) * b, z1, base, yy);
      else if (dir === 2) this.box(x1 - (x1 - x0) * b, z0, x1 - (x1 - x0) * a, z1, base, yy);
      else if (dir === 1) this.box(x0, z0 + (z1 - z0) * a, x1, z0 + (z1 - z0) * b, base, yy);
      else this.box(x0, z1 - (z1 - z0) * b, x1, z1 - (z1 - z0) * a, base, yy);
    }
  }

  surface(f: (u: number, v: number) => V3, nu: number, nv: number, facing: (p: V3) => V3) {
    const g: number[][] = [];
    const lenU: number[] = [0];
    for (let i = 1; i <= nu; i++) { const a = f((i - 1) / nu, 0.5), b = f(i / nu, 0.5); lenU.push(lenU[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
    const lenV: number[] = [0];
    for (let j = 1; j <= nv; j++) { const a = f(0.25, (j - 1) / nv), b = f(0.25, j / nv); lenV.push(lenV[j - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
    for (let i = 0; i <= nu; i++) {
      g.push([]);
      for (let j = 0; j <= nv; j++) {
        const u = i / nu, v = j / nv, p = f(u, v), e = 0.0015;
        const du = sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)), dv = sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e)));
        let n: V3 = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
        const t = facing(p);
        let l = Math.hypot(...n);
        if (l < 1e-9) { n = t; l = Math.hypot(...n) || 1; }
        const s = n[0] * t[0] + n[1] * t[1] + n[2] * t[2] < 0 ? -1 / l : 1 / l;
        g[i].push(this.vert(p[0], p[1], p[2], n[0] * s, n[1] * s, n[2] * s, lenU[i], lenV[j]));
      }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { this.tri(g[i][j], g[i + 1][j], g[i + 1][j + 1]); this.tri(g[i][j], g[i + 1][j + 1], g[i][j + 1]); }
  }
  height(x0: number, z0: number, x1: number, z1: number, h: (x: number, z: number) => number, up = false, step = 0.45) {
    const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
    this.surface((u, v) => { const x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * v; return [x, h(x, z), z]; }, nx, nz, () => [0, up ? 1 : -1, 0]);
    if (this.solidOn) (up ? this.floors : this.ceils).push(this.patch(rect(x0, z0, x1, z1), h));
  }
  tube(path: (t: number) => V3, r: number, n: number, inward = false, seg = 64, a0 = 0, a1 = Math.PI * 2, caps = !inward) {
    const frame = (t: number) => {
      const d = norm(sub(path(Math.min(1, t + 0.002)), path(Math.max(0, t - 0.002))));
      const up: V3 = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
      const a = norm(cross(d, up)), b = cross(a, d);
      return { a, b, c: path(t) };
    };
    const centres: V3[] = [];
    this.surface((u, v) => {
      const f = frame(u), t = a0 + v * (a1 - a0);
      return [f.c[0] + (f.a[0] * Math.cos(t) + f.b[0] * Math.sin(t)) * r, f.c[1] + (f.a[1] * Math.cos(t) + f.b[1] * Math.sin(t)) * r, f.c[2] + (f.a[2] * Math.cos(t) + f.b[2] * Math.sin(t)) * r];
    }, n, seg, (p) => {
      if (!centres.length) for (let i = 0; i <= n * 2; i++) centres.push(path(i / (n * 2)));
      let best = centres[0], bd = 1e9;
      for (const c of centres) { const d = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2; if (d < bd) { bd = d; best = c; } }
      return inward ? sub(best, p) : sub(p, best);
    });
    if (caps) for (const [t, sg] of [[0, -1], [1, 1]]) {
      const f = frame(t), d = norm(sub(path(Math.min(1, t + 0.002)), path(Math.max(0, t - 0.002))));
      const nx = d[0] * sg, ny = d[1] * sg, nz = d[2] * sg, c = this.vert(f.c[0], f.c[1], f.c[2], nx, ny, nz, 0, 0);
      let prev = -1;
      for (let j = 0; j <= seg; j++) {
        const a = a0 + (j / seg) * (a1 - a0), x = (f.a[0] * Math.cos(a) + f.b[0] * Math.sin(a)) * r, y = (f.a[1] * Math.cos(a) + f.b[1] * Math.sin(a)) * r, z = (f.a[2] * Math.cos(a) + f.b[2] * Math.sin(a)) * r;
        const v = this.vert(f.c[0] + x, f.c[1] + y, f.c[2] + z, nx, ny, nz, Math.cos(a) * r, Math.sin(a) * r);
        if (prev >= 0) this.tri(c, prev, v);
        prev = v;
      }
    }
  }
  ring(path: (t: number) => V3, t: number, rIn: number, rOut: number) {
    const d = norm(sub(path(Math.min(1, t + 0.002)), path(Math.max(0, t - 0.002))));
    const a = norm(cross(d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), b = cross(a, d), c = path(t);
    for (const sg of [1, -1]) {
      let prev: number[] | null = null;
      for (let j = 0; j <= 48; j++) {
        const q = (j / 48) * Math.PI * 2;
        const cur = [rIn, rOut].map((r) => {
          const x = (a[0] * Math.cos(q) + b[0] * Math.sin(q)) * r, y = (a[1] * Math.cos(q) + b[1] * Math.sin(q)) * r, z = (a[2] * Math.cos(q) + b[2] * Math.sin(q)) * r;
          return this.vert(c[0] + x, c[1] + y, c[2] + z, d[0] * sg, d[1] * sg, d[2] * sg, Math.cos(q) * r, Math.sin(q) * r);
        });
        if (prev) { if (sg > 0) { this.tri(prev[0], prev[1], cur[1]); this.tri(prev[0], cur[1], cur[0]); } else { this.tri(prev[0], cur[1], prev[1]); this.tri(prev[0], cur[0], cur[1]); } }
        prev = cur;
      }
    }
  }
  sphere(cx: number, cy: number, cz: number, r: number) {
    this.surface((u, v) => { const a = u * Math.PI * 2, b = v * Math.PI - Math.PI / 2; return [cx + Math.cos(b) * Math.cos(a) * r, cy + Math.sin(b) * r, cz + Math.cos(b) * Math.sin(a) * r]; }, 128, 64, (p) => [p[0] - cx, p[1] - cy, p[2] - cz]);
    if (this.solidOn) for (let i = 0; i <= 16; i++) { const h = r * (i / 16) ** 2; this.circles.push({ x: cx + this.ox, z: cz + this.oz, r: Math.sqrt(r * r - h * h), y0: cy - h - 0.01, y1: cy + h + 0.01 }); }
  }

  water(poly: P2[], y = 0, holes: P2[][] = [], bed = -99) {
    this.waters.push({ poly: poly.map((p) => [p[0] + this.ox, p[1] + this.oz]), holes: holes.map((h) => h.map((p) => [p[0] + this.ox, p[1] + this.oz] as P2)), y, bed });
  }
  light(_x: number, _y: number, _z: number, _i = 1, _r = 5, _c: V3 = [1, 0.86, 0.66]) {}
  rays: { c: V3; u: V3; v: V3; d: V3; len: number }[] = [];
  private ray(c: V3, u: V3, v: V3, d: V3, len: number) { if (this.rays.length < 32) this.rays.push({ c, u, v, d: norm(d), len }); }
  spots: Spot[] = [];
  source(c: V3, u: V3, v: V3, n: V3, area: number) {
    const steep = n[1] < -0.5;
    const sd = norm(steep ? [0.25, -1, 0.15] : [n[0], -0.85, n[2]]);
    this.spots.push({ p: [c[0] + this.ox + n[0] * (steep ? 0.9 : 0.35), c[1] + n[1] * (steep ? 0.9 : 0.35), c[2] + this.oz + n[2] * (steep ? 0.9 : 0.35)], d: sd, k: Math.min(1, 0.5 + area * 0.05) });
    const w: V3 = [c[0] + this.ox, c[1], c[2] + this.oz], down = n[1] < -0.5;
    const off = down ? 1.2 : 0.7;
    
    this.lights.push({ x: w[0] + n[0] * off, y: c[1] + n[1] * off, z: w[2] + n[2] * off, c: [1, 0.93, 0.74], i: Math.min(1.5, 0.45 + area * 0.07), r: Math.max(4, Math.min(8, Math.sqrt(area) * 2)) });
    this.ray(w, u, v, down ? [0.3, -1, 0.15] : [n[0], -0.6, n[2]], down ? Math.min(14, c[1] + 0.5) : Math.min(8, Math.max(2, c[1] / 0.5 + 0.5)));
  }
  shaft(c: V3, u: V3, v: V3, d: V3, k = 0.8, round = false) {
    const n = norm(d);
    this.shafts.push({ c: [c[0] + this.ox, c[1], c[2] + this.oz], u, v, d: n, k, round });
  }
  panel(a: P2, b: P2, y0: number, y1: number, nx: number, nz: number, _k = 1) {
    const dx = b[0] - a[0], dz = b[1] - a[1], w = Math.hypot(dx, dz), h = y1 - y0;
    if (w < 0.3 || h < 0.3) return;
    const style = (Math.abs(Math.round(this.ox / 40) * 7 + Math.round(this.oz / 40) * 13)) % 3;
    const [bw, bh] = [[3, 3], [2.2, 3.6], [3.4, 2.8]][style], n = Math.max(1, Math.round(w / (bw + 1.2))), tx = dx / w, tz = dz / w;
    for (let i = 0; i < n; i++) {
      const m = ((i + 0.5) * w) / n;
      this.requests.push({ cx: a[0] + tx * m, cz: a[1] + tz * m, cy: (y0 + y1) / 2, tx, tz, nx, nz, w: bw, h: bh, shape: style });
    }
  }
  private glowAt = new Map<string, number>();
  private requests: { cx: number; cz: number; cy: number; tx: number; tz: number; nx: number; nz: number; w: number; h: number; shape: number }[] = [];
  big = false; noWindows = false;
  lamp(x: number, y: number, z: number, i = 1, r = 4, c: V3 = [1, 0.93, 0.74]) { this.lights.push({ x: x + this.ox, y, z: z + this.oz, c, i, r }); }
  windows: Win[] = [];
  doorPts: P2[] = [];
  disc(x: number, y: number, z: number, r: number, up: boolean, k = 1) { this.glow(k, () => this.ghost(() => this.flat(arc(x, z, r), [], y, up))); }
  ladder(x: number, z: number, nx: number, nz: number, lo: number, hi = 1.0) {
    const tx = -nz * 0.28, tz = nx * 0.28;
    this.ghost(() => {
      for (const s of [-1, 1]) {
        const bx = x + tx * s, bz = z + tz * s;
        const fx = bx - nx * 0.36, fz = bz - nz * 0.36;
        this.tube((t) => [fx, hi + (-0.6 - hi) * t, fz], 0.025, 12, false, 10);
        this.tube((t) => {
          if (t < 0.6) return [bx, lo + (hi - lo) * (t / 0.6), bz];
          const a = ((t - 0.6) / 0.4) * Math.PI;
          return [bx - nx * 0.18 * (1 - Math.cos(a)), hi + Math.sin(a) * 0.18, bz - nz * 0.18 * (1 - Math.cos(a))];
        }, 0.025, 40, false, 10);
      }
      for (let y = lo + 0.2; y < hi - 0.3; y += 0.28) this.tube((t) => [x - tx + 2 * tx * t, y, z - tz + 2 * tz * t], 0.018, 1, false, 8);
    });
    this.ladders.push([x + this.ox, hi, z + this.oz]);
  }

  static inPatch(p: Patch, x: number, z: number) {
    if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1 || !inPoly(x, z, p.poly)) return false;
    return !p.holes?.some((h) => inPoly(x, z, h));
  }
  floorUnder(x: number, z: number, limit = 1e9) {
    let best = -1e9;
    for (const p of this.floors) if (Kit.inPatch(p, x, z)) { const y = typeof p.y === "number" ? p.y : p.y(x, z); if (y <= limit && y > best) best = y; }
    return best;
  }
  tone(k: number, f: () => void) { const g = this.glowing; this.glowing = k; f(); this.glowing = g; }
  waterAt(x: number, z: number, feet = 1e9): number | null {
    let out: number | null = null;
    for (const w of this.waters) if (w.bed <= feet + 0.6 && inPoly(x, z, w.poly) && !w.holes.some((h) => inPoly(x, z, h)) && (out === null || w.y > out)) out = w.y;
    return out;
  }
}
export { CLIMB, TILE };
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export type { V3 };
