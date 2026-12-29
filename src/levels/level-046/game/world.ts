// Seeded world: dunes, biomes, sites (ruins, oases, mirrors, low-gravity fields), collision and shelter queries.
import { CH, RNG, clamp, fbm, fdiv, hash01, hash32, lerp, smooth, vnoise, type RuinKind, type Site } from "./core";
import { moundsFor, planRuin, wallBlocks, wallRect, type Rect, type RuinPlan } from "./ruins";

export const CELL = 72;
const OCELL = 420;
export const G_NORMAL = 17, G_LOW = 2.8, LG_IN = 36, LG_OUT = 50;
export const MIRROR_BACK = 6;
export const OPEN_W = 2.6, OPEN_H = 3.3, RIM_W = 1.85, MIRROR_H = 3.9;
const KINDS: RuinKind[] = ["shell", "court", "hall", "tower"];
const PAD: Record<RuinKind, [number, number]> = { shell: [11, 10], hall: [16, 10], tower: [10, 10], rock: [10, 10], court: [21, 10], temple: [31, 12] };

export interface Slab { x: number; z: number; r: number; top: number; thick: number; phase: number; seed: number }
export const rimAt = (r: number, seed: number, a: number) => r * (0.98 + 0.16 * vnoise(Math.cos(a) * 2.6, Math.sin(a) * 2.6, seed));
export interface LowgInfo { slabs: Slab[]; isle: { x: number; z: number; r: number; top: number; thick: number; seed: number } }
export interface MirrorInfo { x: number; z: number; nx: number; nz: number; tx: number; tz: number; ground: number }
export interface OasisInfo { x: number; z: number; level: number; shoreR: number; palms: { x: number; z: number; h: number; lean: number; dir: number; y: number }[]; tufts: { x: number; z: number; s: number }[]; rocks: { x: number; z: number; s: number }[]; ground: number }

export class World {
  specials: Site[] = []; temple!: Site; r0!: Site; mirrors: Site[] = []; lowgs: Site[] = []; oasis1!: Site;
  spawnYaw = 0; windAngle: number;
  private ruinCells = new Map<string, Site | null>();
  private oasisCells = new Map<string, Site | null>();
  private chunkSites = new Map<string, Site[]>();
  private plans = new Map<string, RuinPlan>();
  private lg = new Map<string, LowgInfo>();
  private oi = new Map<string, OasisInfo>();

  constructor(public seed: number) {
    this.windAngle = hash01(seed, 7) * Math.PI * 2;
    this.makeSpecials();
  }

  biome(x: number, z: number) {
    const d = Math.hypot(x, z);
    let b = fbm(x / 520 + 3.1, z / 520 - 7.7, this.seed + 9, 3);
    b = lerp(0.32, b, smooth(120, 380, d));
    const red = 1 - smooth(0.38, 0.47, b), stony = smooth(0.55, 0.64, b);
    return { red, stony, dunes: Math.max(0, 1 - red - stony) };
  }
  dune(x: number, z: number): number {
    const s = this.seed, ca = Math.cos(this.windAngle), sa = Math.sin(this.windAngle);
    const u = x * ca + z * sa, v = -x * sa + z * ca;
    const bw = this.biome(x, z), amp = bw.red * 0.5 + bw.dunes * 1.0 + bw.stony * 0.2;
    const flat = lerp(0.1, 1, smooth(30, 120, Math.hypot(x, z)));
    const uw = u + 38 * (fbm(v / 150, u / 240, s + 1, 2) - 0.5) * 2;
    const a = vnoise(uw / 120, v / 250, s + 2), r1 = Math.pow(Math.max(0, 1 - Math.abs(2 * a - 1)), 1.5);
    const b = vnoise(uw / 46 + 4.7, v / 105, s + 3), r2 = Math.pow(Math.max(0, 1 - Math.abs(2 * b - 1)), 1.6);
    const swell = (fbm(x / 230, z / 230, s + 4, 3) - 0.5) * 6;
    return (r1 * 9.5 + r2 * 2.2) * amp * flat + swell * lerp(0.3, 1, amp) * flat;
  }
  sitesForChunk(cx: number, cz: number): Site[] {
    const key = cx + "," + cz;
    let l = this.chunkSites.get(key);
    if (l) return l;
    const x0 = cx * CH - 100, x1 = (cx + 1) * CH + 100, z0 = cz * CH - 100, z1 = (cz + 1) * CH + 100;
    l = this.specials.filter((s) => s.x > x0 && s.x < x1 && s.z > z0 && s.z < z1);
    for (let i = fdiv(x0, CELL) - 1; i <= fdiv(x1, CELL) + 1; i++) for (let j = fdiv(z0, CELL) - 1; j <= fdiv(z1, CELL) + 1; j++) {
      const s = this.ruinCell(i, j);
      if (s && s.x > x0 && s.x < x1 && s.z > z0 && s.z < z1) l.push(s);
    }
    for (let i = fdiv(x0, OCELL) - 1; i <= fdiv(x1, OCELL) + 1; i++) for (let j = fdiv(z0, OCELL) - 1; j <= fdiv(z1, OCELL) + 1; j++) {
      const s = this.oasisCell(i, j);
      if (s && s.x > x0 && s.x < x1 && s.z > z0 && s.z < z1) l.push(s);
    }
    this.chunkSites.set(key, l);
    if (this.chunkSites.size > 400) this.chunkSites.delete(this.chunkSites.keys().next().value!);
    return l;
  }
  height(x: number, z: number): number { return this.heightWith(x, z, this.sitesForChunk(Math.floor(x / CH), Math.floor(z / CH))); }
  heightWith(x: number, z: number, sites: Site[]): number {
    let h = this.dune(x, z);
    for (const s of sites) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < s.r + s.blend) h = lerp(h, s.h, 1 - smooth(s.r, s.r + s.blend, d));
    }
    for (const s of sites) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (s.type === "oasis" && d < 14) { const t = d / 14; h -= (1 - t * t) * (1 - t * t) * 1.0; }
      for (const m of s.mounds) {
        const e = Math.hypot(x - m.x, z - m.z) / m.r;
        if (e < 1) h += m.h * (1 - e * e) * (1 - e * e);
      }
    }
    return h;
  }

  private mk(id: string, type: Site["type"], x: number, z: number, yaw: number, r: number, blend: number, kind?: RuinKind, extra?: Partial<Site>): Site {
    const seed = hash32(this.seed, hash32(...[...id].map((c) => c.charCodeAt(0))));
    const s: Site = { id, type, kind, x, z, yaw, r, blend, h: this.dune(x, z), seed, mounds: [] };
    if (type === "oasis") s.h = this.dune(x, z) - 0.0;
    if (type === "ruin") s.mounds = moundsFor(kind!, seed, x, z, yaw, (seed & 1) === 1);
    return Object.assign(s, extra);
  }
  private makeSpecials() {
    const rs = new RNG(hash32(this.seed, 4610)), pos = (a: number, d: number): [number, number] => [Math.sin(a) * d, -Math.cos(a) * d];
    const dirs = [0, 1, 2, 3].sort(() => rs.next() - 0.5);
    let pts: [number, number][] = [];
    for (let tries = 0; tries < 200; tries++) {
      pts = dirs.map((q) => pos(q * Math.PI / 2 + rs.range(-0.2, 0.2), rs.range(200, 300)));
      let ok = true;
      for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) if (Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]) < 190) ok = false;
      if (ok) break;
    }
    pts = pts.map((p, i): [number, number] => (i % 2 ? [p[0] * 1.8, p[1] * 1.8] : p));
    pts.forEach((p, i) => {
      const mirror = i % 2 === 0;
      if (mirror) {
        const toOrigin = Math.atan2(-p[0], -p[1]);
        const yaw = toOrigin + rs.range(-0.6, 0.6), n = [Math.sin(yaw), Math.cos(yaw)];
        const cx = p[0] + n[0] * MIRROR_BACK, cz = p[1] + n[1] * MIRROR_BACK;
        this.mirrors.push(this.mk("mirror" + this.mirrors.length, "mirror", cx, cz, yaw, 14, 12, undefined, { mounds: [] }));
      } else this.lowgs.push(this.mk("lowg" + this.lowgs.length, "lowg", p[0], p[1], 0, 56, 16));
    });
    for (const m of this.mirrors) {
      const n = [Math.sin(m.yaw), Math.cos(m.yaw)], t = [n[1], -n[0]], bx = m.x - n[0] * MIRROR_BACK, bz = m.z - n[1] * MIRROR_BACK;
      m.mounds = [{ x: bx - n[0] * 3.2, z: bz - n[1] * 3.2, r: 3.0, h: 0.55 }, { x: bx - n[0] * 2.6 + t[0] * 3.6, z: bz - n[1] * 2.6 + t[1] * 3.6, r: 2.2, h: 0.3 }, { x: bx - n[0] * 2.6 - t[0] * 3.8, z: bz - n[1] * 2.6 - t[1] * 3.8, r: 2.3, h: 0.35 }];
    }
    const far = (x: number, z: number, d: number) => pts.every((p) => Math.hypot(p[0] - x, p[1] - z) >= d);
    let tp: [number, number] = [0, -180];
    for (let tries = 0; tries < 300; tries++) {
      const a = rs.range(0, Math.PI * 2), q = pos(a, rs.range(165, 205));
      if (far(q[0], q[1], 125)) { tp = q; break; }
    }
    const [tr, tb] = PAD.temple;
    this.temple = this.mk("temple", "ruin", tp[0], tp[1], hash32(this.seed, 4611) % 4, tr, tb, "temple", { base: true });
    this.temple.mounds = moundsFor("temple", this.temple.seed, tp[0], tp[1], this.temple.yaw, (this.temple.seed & 1) === 1);
    this.spawnYaw = Math.atan2(-tp[0], -tp[1]);
    const ang = Math.atan2(tp[0], -tp[1]) + (rs.chance(0.5) ? 1 : -1) * rs.range(0.45, 0.65), r0 = pos(ang, rs.range(52, 64));
    this.r0 = this.mk("r0", "ruin", r0[0], r0[1], hash32(this.seed, 4612) % 4, PAD.rock[0], PAD.rock[1], "rock");
    let op: [number, number] = [0, 380];
    const all = [...pts, tp, r0];
    for (let tries = 0; tries < 300; tries++) {
      const q = pos(rs.range(0, Math.PI * 2), rs.range(330, 430));
      if (all.every((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= 120)) { op = q; break; }
    }
    this.oasis1 = this.mk("oasis0", "oasis", op[0], op[1], 0, 30, 14);
    this.specials = [this.temple, this.r0, this.oasis1, ...this.mirrors, ...this.lowgs];
  }
  private oasisCell(i: number, j: number): Site | null {
    const key = i + "," + j; let s = this.oasisCells.get(key);
    if (s !== undefined) return s;
    s = null;
    if (hash01(this.seed, 120, i, j) < 0.3 && (Math.abs(i) > 0 || Math.abs(j) > 0)) {
      const x = (i + 0.5) * OCELL + (hash01(this.seed, 121, i, j) - 0.5) * 240, z = (j + 0.5) * OCELL + (hash01(this.seed, 122, i, j) - 0.5) * 240;
      if (this.specials.every((p) => Math.hypot(p.x - x, p.z - z) >= p.r + p.blend + 60) && Math.hypot(x, z) > 300) s = this.mk(`oasis${i}_${j}`, "oasis", x, z, 0, 30, 14);
    }
    this.oasisCells.set(key, s);
    return s;
  }
  ruinKindAt(ci: number, cj: number): RuinKind {
    if (hash01(this.seed, 131, ci, cj) < 0.75) return "rock";
    const bi = fdiv(ci, 4), bj = fdiv(cj, 4), rs = new RNG(hash32(this.seed, 130, bi, bj)), perm = [...KINDS];
    for (let i = 3; i > 0; i--) { const k = rs.int(0, i); [perm[i], perm[k]] = [perm[k], perm[i]]; }
    return perm[(((ci % 4) + 4) % 4 + ((cj % 4) + 4) % 4) % 4];
  }
  ruinCell(ci: number, cj: number): Site | null {
    const key = ci + "," + cj; let s = this.ruinCells.get(key);
    if (s !== undefined) return s;
    s = null;
    const cx = (ci + 0.5) * CELL, cz = (cj + 0.5) * CELL, bw = this.biome(cx, cz);
    const p = bw.red * 0.8 + bw.dunes * 0.27 + bw.stony * 0.34;
    const bi = fdiv(ci, 4), bj = fdiv(cj, 4);
    const forced = ci - bi * 4 === hash32(this.seed, 101, bi, bj) % 4 && cj - bj * 4 === hash32(this.seed, 102, bi, bj) % 4;
    if (hash01(this.seed, 100, ci, cj) < p || forced) {
      const kind = this.ruinKindAt(ci, cj), x = cx + (hash01(this.seed, 103, ci, cj) - 0.5) * 20, z = cz + (hash01(this.seed, 104, ci, cj) - 0.5) * 20;
      const [r, b] = PAD[kind];
      if (kind === "rock" && !forced && hash01(this.seed, 132, ci, cj) < 0.7) { this.ruinCells.set(key, null); return null; }
      const bad = this.specials.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + q.blend + r + 6);
      if (!bad) {
        for (let a = fdiv(x, OCELL) - 1; a <= fdiv(x, OCELL) + 1 && !s; a++) for (let c = fdiv(z, OCELL) - 1; c <= fdiv(z, OCELL) + 1; c++) {
          const o = this.oasisCell(a, c); if (o && Math.hypot(o.x - x, o.z - z) < o.r + o.blend + r + 6) { s = undefined as unknown as null; break; }
        }
        if (s === undefined) s = null; else s = this.mk(`ruin${ci}_${cj}`, "ruin", x, z, hash32(this.seed, 105, ci, cj) % 4, r, b, kind);
      }
    }
    this.ruinCells.set(key, s);
    return s;
  }
  ruinsNear(x: number, z: number, range: number): Site[] {
    const out: Site[] = [];
    for (let i = fdiv(x - range, CELL); i <= fdiv(x + range, CELL); i++) for (let j = fdiv(z - range, CELL); j <= fdiv(z + range, CELL); j++) {
      const s = this.ruinCell(i, j); if (s && Math.hypot(s.x - x, s.z - z) <= range) out.push(s);
    }
    for (const s of [this.temple, this.r0]) if (Math.hypot(s.x - x, s.z - z) <= range && !out.includes(s)) out.push(s);
    return out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  }
  oasesNear(x: number, z: number, range: number): Site[] {
    const out: Site[] = [this.oasis1];
    for (let i = fdiv(x - range, OCELL); i <= fdiv(x + range, OCELL); i++) for (let j = fdiv(z - range, OCELL); j <= fdiv(z + range, OCELL); j++) { const s = this.oasisCell(i, j); if (s) out.push(s); }
    return out.filter((s) => Math.hypot(s.x - x, s.z - z) <= range).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  }
  sitesInChunk(cx: number, cz: number): Site[] {
    return this.sitesForChunk(cx, cz).filter((s) => Math.floor(s.x / CH) === cx && Math.floor(s.z / CH) === cz);
  }

  plan(s: Site): RuinPlan {
    let p = this.plans.get(s.id);
    if (!p) { p = planRuin(s, (x, z) => this.height(x, z)); this.plans.set(s.id, p); }
    return p;
  }
  prune(x: number, z: number) {
    for (const [k, p] of this.plans) if (Math.hypot(p.site.x - x, p.site.z - z) > 700) { this.plans.delete(k); this.lg.delete(k); this.oi.delete(k); }
  }
  mirrorInfo(s: Site): MirrorInfo {
    const nx = Math.sin(s.yaw), nz = Math.cos(s.yaw), x = s.x - nx * MIRROR_BACK, z = s.z - nz * MIRROR_BACK;
    return { x, z, nx, nz, tx: nz, tz: -nx, ground: this.height(s.x, s.z) };
  }
  lowgInfo(s: Site): LowgInfo {
    let v = this.lg.get(s.id);
    if (v) return v;
    const rs = new RNG(hash32(s.seed, 55)), slabs: Slab[] = [];
    let th = rs.range(0, Math.PI * 2);
    const dir = rs.chance(0.5) ? 1 : -1;
    for (let i = 0; i < 16; i++) {
      const rad = 32 - 1.2 * i, sr = rs.range(3.3, 4.1);
      slabs.push({ x: s.x + Math.cos(th) * rad, z: s.z + Math.sin(th) * rad, r: sr, top: s.h + 1.7 + 1.55 * i, thick: 1.1, phase: rs.range(0, 6.28), seed: hash32(s.seed, i) });
      th += dir * (8.3 / rad) * 0.96;
    }
    v = { slabs, isle: { x: s.x, z: s.z, r: 8.6, top: slabs[15].top + 1.5, thick: 7, seed: hash32(s.seed, 99) } };
    this.lg.set(s.id, v);
    return v;
  }
  isleTop(l: LowgInfo, x: number, z: number): number {
    const r = Math.hypot(x - l.isle.x, z - l.isle.z), t = r / l.isle.r;
    return l.isle.top + 0.5 * (1 - t * t) + 0.12 * Math.sin(x * 0.7) * Math.cos(z * 0.6) * (1 - t);
  }
  oasisInfo(s: Site): OasisInfo {
    let v = this.oi.get(s.id);
    if (v) return v;
    const rs = new RNG(hash32(s.seed, 66)), palms: OasisInfo["palms"] = [], tufts: OasisInfo["tufts"] = [], rocks: OasisInfo["rocks"] = [];
    const n = rs.int(6, 8);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rs.range(-0.25, 0.25), d = rs.range(10, 17), x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
      palms.push({ x, z, h: rs.range(6.5, 9), lean: rs.range(0.04, 0.16), dir: a + rs.range(-0.6, 0.6), y: this.height(x, z) });
    }
    for (let i = 0; i < 70; i++) {
      const a = rs.range(0, Math.PI * 2), d = rs.range(8.4, 24), x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
      if (palms.some((p) => Math.hypot(p.x - x, p.z - z) < 1)) continue;
      tufts.push({ x, z, s: rs.range(0.5, 1.1) });
    }
    for (let i = 0; i < 9; i++) { const a = rs.range(0, Math.PI * 2), d = rs.range(7.9, 9.8); rocks.push({ x: s.x + Math.cos(a) * d, z: s.z + Math.sin(a) * d, s: rs.range(0.25, 0.6) }); }
    v = { x: s.x, z: s.z, level: s.h - 0.5, shoreR: 14 * Math.sqrt(1 - Math.sqrt(0.5)), palms, tufts, rocks, ground: s.h };
    this.oi.set(s.id, v);
    return v;
  }

  private near(x: number, z: number, extra: number): Site[] {
    return this.sitesForChunk(Math.floor(x / CH), Math.floor(z / CH)).filter((s) => Math.hypot(x - s.x, z - s.z) < s.r + extra);
  }
  blocked(x: number, z: number, r: number, feet: number): boolean {
    const y0 = feet + 0.3, y1 = feet + 1.7;
    for (const s of this.near(x, z, 6)) {
      if (s.type === "ruin") {
        const p = this.plan(s);
        for (const w of p.walls) if (wallBlocks(w, x, z, r, y0, y1)) return true;
        for (const c of p.circles) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (r + c.r) ** 2 && c.y1 > y0 && c.y0 < y1) return true;
      } else if (s.type === "oasis") {
        for (const q of this.oasisInfo(s).palms) if ((x - q.x) ** 2 + (z - q.z) ** 2 < (r + 0.26) ** 2) return true;
        for (const q of this.oasisInfo(s).rocks) if ((x - q.x) ** 2 + (z - q.z) ** 2 < (r + q.s * 0.9) ** 2 && q.s > 0.4) return true;
      } else if (s.type === "mirror") {
        const m = this.mirrorInfo(s), dx = x - m.x, dz = z - m.z, lx = dx * m.tx + dz * m.tz, lz = dx * m.nx + dz * m.nz;
        if (Math.abs(lx) < RIM_W + 0.05 && lz > -0.2 && lz < 0.0 && feet < m.ground + MIRROR_H) return true;
      }
    }
    return false;
  }
  mirrorProbe(s: Site, ox: number, oz: number, nx: number, nz: number, feet: number) {
    const m = this.mirrorInfo(s), lx = (nx - m.x) * m.tx + (nz - m.z) * m.tz, lz = (nx - m.x) * m.nx + (nz - m.z) * m.nz, olz = (ox - m.x) * m.nx + (oz - m.z) * m.nz;
    return {
      d: Math.hypot(m.x - nx, m.z - nz), lx, lz,
      exit: Math.abs(lx) < OPEN_W / 2 && lz < 0.1 && olz >= 0.0 && feet < m.ground + MIRROR_H,
      rim: Math.abs(lx) > OPEN_W / 2 - 0.15 && Math.abs(lx) < RIM_W + 0.1 && Math.abs(lz) < 0.45,
    };
  }
  floorAt(x: number, z: number, Y: number, t = 0): number {
    let f = this.height(x, z);
    for (const s of this.near(x, z, 8)) {
      if (s.type !== "lowg") continue;
      const l = this.lowgInfo(s);
      for (const sl of l.slabs) {
        const top = sl.top + this.bob(sl, t);
        if (Math.hypot(x - sl.x, z - sl.z) < rimAt(sl.r, sl.seed, Math.atan2(z - sl.z, x - sl.x)) && top <= Y + 0.45 && top > f) f = top;
      }
      const d = Math.hypot(x - l.isle.x, z - l.isle.z);
      if (d < rimAt(l.isle.r * 1.2, l.isle.seed, Math.atan2(z - l.isle.z, x - l.isle.x))) { const top = d < l.isle.r ? this.isleTop(l, x, z) : l.isle.top - 0.06; if (top <= Y + 0.45 && top > f) f = top; }
    }
    return f;
  }
  bob(sl: Slab, t: number) { return 0.1 * Math.sin(t * 0.55 + sl.phase); }
  gravityAt(x: number, z: number): number {
    let g = G_NORMAL;
    for (const s of this.lowgs) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < LG_OUT) g = Math.min(g, lerp(G_NORMAL, G_LOW, smooth(LG_OUT, LG_IN, d)));
    }
    return g;
  }
  lowgAt(x: number, z: number): { site: Site; k: number } | null {
    for (const s of this.lowgs) { const d = Math.hypot(x - s.x, z - s.z); if (d < LG_OUT) return { site: s, k: smooth(LG_OUT, LG_IN, d) }; }
    return null;
  }
  shelterAt(x: number, z: number): Site | null {
    for (const s of this.near(x, z, 4)) {
      if (s.type !== "ruin") continue;
      for (const r of this.plan(s).rooms) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return s;
    }
    return null;
  }
  inOasis(x: number, z: number): Site | null { for (const s of this.near(x, z, 0)) if (s.type === "oasis" && Math.hypot(x - s.x, z - s.z) < 20) return s; return null; }
  spiritBlocked(x: number, z: number): boolean {
    for (const s of this.near(x, z, 6)) {
      if (s.type === "oasis" && Math.hypot(x - s.x, z - s.z) < 22) return true;
      if (s.type === "ruin") { const e = this.plan(s).enclosure; if (x > e.x0 - 0.8 && x < e.x1 + 0.8 && z > e.z0 - 0.8 && z < e.z1 + 0.8) return true; }
    }
    return false;
  }
  wallNear(x: number, z: number, d: number): boolean {
    for (const s of this.near(x, z, 6)) {
      if (s.type === "ruin") { for (const w of this.plan(s).walls) { const r = wallRect(w); if (x > r.x0 - d && x < r.x1 + d && z > r.z0 - d && z < r.z1 + d) return true; } }
      if (s.type === "oasis" && Math.hypot(x - s.x, z - s.z) < 14) return true;
      if (s.type === "mirror" || s.type === "lowg") return true;
    }
    return false;
  }
  rectOf(s: Site): Rect { return this.plan(s).enclosure; }
  freeSpot(x: number, z: number): [number, number] {
    for (let r = 0; r < 12; r += 0.5) for (let a = 0; a < 12; a++) {
      const px = x + Math.cos(a / 12 * 6.283) * r, pz = z + Math.sin(a / 12 * 6.283) * r;
      if (!this.blocked(px, pz, 0.35, this.height(px, pz))) return [px, pz];
    }
    return [x, z];
  }
  nearestShelterDist(x: number, z: number): number {
    for (let R = 200; R <= 1600; R += 200) { const l = this.ruinsNear(x, z, R); if (l.length) return Math.hypot(l[0].x - x, l[0].z - z); }
    return Infinity;
  }
}
export const clampv = clamp;
