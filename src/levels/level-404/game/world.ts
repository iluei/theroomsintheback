// Seeded world for Level 404: terrain, chunk plans, solids, collision queries. Everything is a pure function of the seed.
import { CH, EDGE_R0, MOUND, MINI, STEP, VOID_Y, RNG, clamp, districtAt, edgeDist, edgeParams, edgeR, fbm2, fdiv, hash01, hash32, lerp, moundProfile, noise2, smooth, type V3 } from "./core";
import { generate } from "./gen";

// surface kinds shared with the shader
export const S = { GROUND: 0, PALE: 1, STRIPE: 2, TILE: 3, PAPER: 4, CHECK: 5, WOOD: 6, STATIC: 7, CUT: 8, PAINT: 9, GLASS: 10, FALSE: 11, SHARD: 13, MINI: 14, FIGURE: 15, ORB: 20, PLATE: 21, PRINT: 22, SPECKLE: 24, PSY: 25 } as const;

export interface Solid {
  id: string; shape: "box" | "cyl" | "ramp" | "dome";
  x0: number; y0: number; z0: number; x1: number; y1: number; z1: number;
  col: V3; surf: number; sit: boolean; collide: boolean; tag: "" | "lev" | "mirror" | "tiny" | "ghost";
  support: string; dyn?: string; asm?: boolean; wrong?: boolean;
  ramp?: { axis: 0 | 1; dir: 1 | -1; H: number; p: number };
  dome?: { h: number; R: number };
  cutPX?: boolean; cutNX?: boolean; flow?: number; invisible?: boolean; part?: string;
}
export interface ObBox { type: "ob"; cx: number; cy: number; cz: number; sx: number; sy: number; sz: number; rx: number; ry: number; rz: number; col: V3; surf: number; tag: "lev" | "mirror" | "deco"; asm?: boolean; part?: string }
export interface Sphere { type: "sph"; cx: number; cy: number; cz: number; r: number; surf: number; col: V3; tag: "lev" | "deco"; id: number; part?: string }
export interface Quad { type: "quad"; p: [V3, V3, V3, V3]; col: V3; surf: number; uv?: [number, number, number, number]; tag: "decal" | "lev" | "mirror" | "shard"; alt?: [V3, V3, V3, V3]; part?: string; asm?: boolean }
export type Deco = ObBox | Sphere | Quad;
export interface Flat { x0: number; z0: number; x1: number; z1: number; y: number }
export interface Emitter { kind: "fan" | "hdd" | "belt" | "swing"; x: number; y: number; z: number }
export type Feat =
  | { type: "orbit"; id: string; x: number; z: number; tx: number; tz: number; ok: boolean }
  | { type: "tower"; id: string; x: number; z: number; H: number; bx: number; bz: number }
  | { type: "belt"; id: string; x0: number; z0: number; x1: number; z1: number; dx: number; dz: number; speed: number }
  | { type: "window"; id: string; x: number; z: number; nx: number; nz: number; floor: number }
  | { type: "gate"; id: string; x: number; z: number; nx: number; nz: number; wx: number; wz: number }
  | { type: "anam"; id: string; vx: number; vz: number; yaw: number; shape: "door" | "girl"; part: string; boxes: [number, number, number, number, number, number][] }
  | { type: "mini"; id: string; x: number; z: number }
  | { type: "computer"; id: string; x: number; y: number; z: number; nx: number; nz: number }
  | { type: "ramp"; id: string; solidId: string };
export interface ChunkData { cx: number; cz: number; kind: string; solids: Solid[]; decos: Deco[]; feats: Feat[]; emits: Emitter[]; flats: Flat[]; casters: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; wrong: boolean }[] }
export interface Plan { kind: string; rect: [number, number, number, number] | null; flats: Flat[]; rngSeed: number; district: number }

export const topAt = (s: Solid, x: number, z: number): number => {
  if (s.shape === "ramp") { const r = s.ramp!, u = clamp(r.axis === 0 ? (x - s.x0) / (s.x1 - s.x0) : (z - s.z0) / (s.z1 - s.z0), 0, 1); return s.y0 + r.H * Math.pow(r.dir > 0 ? u : 1 - u, r.p); }
  if (s.shape === "dome") { const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2; return s.y0 + s.dome!.h * moundProfile(Math.hypot(x - cx, z - cz) / s.dome!.R); }
  return s.y1;
};

export class World {
  edgeP: [number, number, number];
  private plans = new Map<number, Plan>();
  private chunks = new Map<number, ChunkData>();
  dynOpen = new Map<string, number>();
  constructor(public seed: number) { this.edgeP = edgeParams(seed); }
  key(cx: number, cz: number) { return (cx + 8192) * 16384 + (cz + 8192); }

  baseHeight(x: number, z: number): number {
    const r = Math.hypot(x, z);
    let h = (fbm2(x / 43, z / 43, this.seed) - 0.5) * 2.6;
    h *= 0.25 + 0.75 * smooth(8, 46, r);
    const d = Math.hypot(x - MOUND.x, z - MOUND.z);
    if (d < MOUND.R) { const mp = moundProfile(d / MOUND.R); h = h * (1 - 0.9 * mp) + MOUND.H * mp; }
    return h;
  }
  private noHoles = 0;
  isHole(x: number, z: number): boolean {
    const ix = Math.floor(x), iz = Math.floor(z), r = Math.hypot(ix + 0.5, iz + 0.5);
    if (r < 24) return false;
    const lx = ((ix % CH) + CH) % CH, lz = ((iz % CH) + CH) % CH;
    if (lx < 4 || lx >= CH - 4 || lz < 4 || lz >= CH - 4) return false;
    if (Math.hypot(ix - MOUND.x, iz - MOUND.z) < MOUND.R + 6) return false;
    if (Math.hypot(ix - (MOUND.x + MINI.scale * (MOUND.x - MINI.x)), iz - (MOUND.z + MINI.scale * (MOUND.z - MINI.z))) < 90) return false;
    const cx = fdiv(ix, CH), cz = fdiv(iz, CH), pl = this.plan(cx, cz);
    if (pl.kind === "orbit" || pl.kind === "mound" || pl.kind === "anam") return false;
    if (pl.rect && ix > pl.rect[0] - 3 && ix < pl.rect[2] + 3 && iz > pl.rect[1] - 3 && iz < pl.rect[3] + 3) return false;
    const d = districtAt(this.seed, ix + 0.5, iz + 0.5), s = this.seed;
    if (noise2((ix + 0.5) / 6.5, (iz + 0.5) / 6.5, s + 61) > 0.6 - 0.04 * d) return true;
    const bx = fdiv(ix, 16), bz = fdiv(iz, 16);
    if (hash01(s, 62, bx, bz) < 0.4 + 0.06 * d) {
      const w = 2 + Math.floor(hash01(s, 63, bx, bz) * 6), h = 2 + Math.floor(hash01(s, 64, bx, bz) * 5);
      const ox = bx * 16 + 2 + Math.floor(hash01(s, 65, bx, bz) * (12 - w)), oz = bz * 16 + 2 + Math.floor(hash01(s, 66, bx, bz) * (12 - h));
      if (ix >= ox && ix < ox + w && iz >= oz && iz < oz + h) return true;
    }
    const kx = fdiv(ix, 24), kz = fdiv(iz, 24);
    if (hash01(s, 67, kx, kz) < 0.5) {
      const along = hash01(s, 68, kx, kz) < 0.5, len = 10 + Math.floor(hash01(s, 69, kx, kz) * 12), wd = 1 + Math.floor(hash01(s, 70, kx, kz) * 2);
      const u0 = (along ? kx : kz) * 24 + 1 + Math.floor(hash01(s, 71, kx, kz) * (22 - len)), v0 = (along ? kz : kx) * 24 + 2 + Math.floor(hash01(s, 72, kx, kz) * 20);
      const U = along ? ix : iz, V = along ? iz : ix;
      if (U >= u0 && U < u0 + len && V >= v0 && V < v0 + wd) return true;
    }
    return false;
  }
  ground(x: number, z: number): number {
    if (!this.noHoles && this.isHole(x, z)) return VOID_Y;
    return this.terrainY(x, z);
  }
  terrainY(x: number, z: number): number {
    const r = Math.hypot(x, z);
    if (r > EDGE_R0 - 90 && r > edgeR(this.edgeP, Math.atan2(z, x))) return VOID_Y;
    let h = this.baseHeight(x, z);
    const pl = this.plans.get(this.key(fdiv(x, CH), fdiv(z, CH)));
    if (pl && pl.flats.length) for (const f of pl.flats) {
      const dx = Math.max(f.x0 - x, 0, x - f.x1), dz = Math.max(f.z0 - z, 0, z - f.z1), d = Math.hypot(dx, dz);
      if (d < 3.5) h = lerp(f.y, h, smooth(0, 3.5, d));
    }
    return h;
  }
  memAt(x: number, z: number): [number, number] {
    const CS = 56, a = fdiv(x, CS), b = fdiv(z, CS);
    let best = 0, bt = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const qa = a + i, qb = b + j;
      if (hash01(this.seed, 71, qa, qb) > 0.2) continue;
      const px = (qa + 0.2 + 0.6 * hash01(this.seed, 72, qa, qb)) * CS, pz = (qb + 0.2 + 0.6 * hash01(this.seed, 73, qa, qb)) * CS;
      if (Math.hypot(px, pz) < 50) continue;
      const R = 7 + 6 * hash01(this.seed, 74, qa, qb), d = Math.hypot(x - px, z - pz) + (noise2(x / 3, z / 3, this.seed + 5) - 0.5) * 4;
      const w = 1 - smooth(R * 0.6, R, d);
      if (w > best) { best = w; bt = 1 + (hash32(this.seed, 75, qa, qb) % 3); }
    }
    return [bt, best];
  }

  plan(cx: number, cz: number): Plan {
    const k = this.key(cx, cz);
    let p = this.plans.get(k);
    if (p) return p;
    p = planChunk(this, cx, cz);
    this.plans.set(k, p);
    return p;
  }
  hasChunk(cx: number, cz: number) { return this.chunks.has(this.key(cx, cz)); }
  chunk(cx: number, cz: number): ChunkData {
    const k = this.key(cx, cz);
    let c = this.chunks.get(k);
    if (c) return c;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) this.plan(cx + i, cz + j);
    this.noHoles++;
    try { c = generate(this, cx, cz); } finally { this.noHoles--; }
    this.chunks.set(k, c);
    return c;
  }
  solidsNear(x: number, z: number, out: Solid[] = []): Solid[] {
    out.length = 0;
    const cx = fdiv(x, CH), cz = fdiv(z, CH);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of this.chunk(cx + i, cz + j).solids) out.push(s);
    return out;
  }
  private tmp: Solid[] = [];
  active(s: Solid): boolean { if (!s.collide) return false; if (s.dyn) return (this.dynOpen.get(s.dyn) ?? (s.dyn.startsWith("anam") ? 1 : 0)) < 0.5; return true; }
  floorAt(x: number, z: number, py: number): number {
    let f = this.ground(x, z);
    for (const s of this.solidsNear(x, z, this.tmp)) {
      if (!this.active(s) || x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
      if (s.shape === "cyl" && Math.hypot(x - (s.x0 + s.x1) / 2, z - (s.z0 + s.z1) / 2) > (s.x1 - s.x0) / 2) continue;
      const t = topAt(s, x, z);
      if (t <= py + STEP + 0.001 && t > f) f = t;
    }
    return f;
  }
  blocked(x: number, z: number, r: number, py: number): boolean {
    for (const s of this.solidsNear(x, z, this.tmp)) {
      if (!this.active(s)) continue;
      if (x < s.x0 - r || x > s.x1 + r || z < s.z0 - r || z > s.z1 + r) continue;
      if (s.y0 > py + 1.7) continue;
      let qx = clamp(x, s.x0, s.x1), qz = clamp(z, s.z0, s.z1);
      if (s.shape === "cyl") { const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, R = (s.x1 - s.x0) / 2, d = Math.hypot(x - cx, z - cz); if (d > R + r) continue; if (topAt(s, cx, cz) > py + STEP) return true; continue; }
      if (Math.hypot(x - qx, z - qz) >= r) continue;
      if (topAt(s, qx, qz) > py + STEP + 0.001) return true;
      qx = 0; qz = 0;
    }
    return false;
  }
  orbitSite(sx: number, sz: number): [number, number] {
    return [sx * 8 + 1 + (hash32(this.seed, 41, sx, sz) % 6), sz * 8 + 1 + (hash32(this.seed, 42, sx, sz) % 6)];
  }
  prune(cx: number, cz: number, rad: number) {
    for (const [k, c] of this.chunks) if (Math.abs(c.cx - cx) > rad || Math.abs(c.cz - cz) > rad) this.chunks.delete(k);
    if (this.plans.size > 4000) for (const k of [...this.plans.keys()]) { const px = Math.floor(k / 16384) - 8192, pz = (k % 16384) - 8192; if (Math.abs(px - cx) > rad + 2 || Math.abs(pz - cz) > rad + 2) this.plans.delete(k); }
  }
}

const KINDS: Record<number, [string, number][]> = {
  0: [["none", 22], ["statics", 22], ["orbit", 0], ["playground", 9], ["stairs", 6], ["trail", 8], ["window", 5], ["floaters", 18]],
  1: [["none", 8], ["house", 26], ["bedroom", 7], ["belt", 11], ["window", 9], ["gate", 9], ["tower", 9], ["statics", 8], ["trail", 4], ["floaters", 8]],
  2: [["none", 8], ["checks", 18], ["anam", 15], ["ramp", 11], ["stutter", 13], ["statics", 8], ["floaters", 14], ["gate", 4], ["trail", 5]],
  3: [["none", 14], ["pier", 9], ["floaters", 36], ["anam", 8], ["statics", 8], ["trail", 6], ["window", 4], ["stairs", 6], ["ramp", 6]],
};
function planChunk(w: World, cx: number, cz: number): Plan {
  const seed = w.seed, x0 = cx * CH, z0 = cz * CH, rng = new RNG(hash32(seed, 11, cx, cz));
  const mx = x0 + CH / 2, mz = z0 + CH / 2, dist = Math.hypot(mx, mz), d = districtAt(seed, mx, mz);
  const base: Plan = { kind: "none", rect: null, flats: [], rngSeed: hash32(seed, 12, cx, cz), district: d };
  if (cx === 0 && cz === -2) return { ...base, kind: "mound" };
  if (cx === -1 && cz === -2) return { ...base, kind: "none" };
  if ((cx === -1 && cz === -1) || (cx === 0 && cz === -1)) return { ...base, kind: "statics" };
  if (dist > 1400) return base;
  const sx = fdiv(cx, 8), sz = fdiv(cz, 8), site = w.orbitSite(sx, sz);
  if (site[0] === cx && site[1] === cz && Math.hypot(mx, mz) > 90) return { ...base, kind: "orbit" };
  if (dist < 70 && !(cx === 0 && cz === 0)) { return { ...base, kind: rng.chance(0.5) ? "statics" : "floaters" }; }
  const nearEdge = edgeDist(w.edgeP, mx, mz) < 110;
  const table = nearEdge ? [["none", 20], ["floaters", 50], ["trail", 4]] as [string, number][] : KINDS[d];
  let tot = 0; for (const [, wt] of table) tot += wt;
  let pick = rng.next() * tot, kind = "none";
  for (const [k, wt] of table) { pick -= wt; if (pick <= 0) { kind = k; break; } }
  const size: Record<string, [number, number]> = { house: [19, 17], bedroom: [14, 12], belt: [19, 7], tower: [13, 13], window: [9, 9], gate: [16, 14], playground: [15, 13], anam: [20, 20], ramp: [28, 9], pier: [26, 9], stairs: [8, 8], stutter: [14, 14], checks: [18, 18] };
  const sz2 = size[kind];
  if (!sz2) return { ...base, kind };
  let [fw, fd] = sz2;
  const flip = (kind === "belt" || kind === "ramp" || kind === "pier") && rng.chance(0.5);
  if (flip) [fw, fd] = [fd, fw];
  const rx = x0 + 4 + rng.next() * (CH - 8 - fw), rz = z0 + 4 + rng.next() * (CH - 8 - fd);
  const rect: [number, number, number, number] = [rx, rz, rx + fw, rz + fd];
  const flats: Flat[] = [];
  if (["house", "bedroom", "belt", "tower", "window", "gate", "playground"].includes(kind)) {
    const y = clamp(w.baseHeight((rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2), -0.8, 1.2);
    flats.push({ x0: rect[0] - 1, z0: rect[1] - 1, x1: rect[2] + 1, z1: rect[3] + 1, y });
  }
  return { ...base, kind, rect, flats, rngSeed: hash32(seed, 13, cx, cz) + (flip ? 1 : 0) };
}
export const MINI_POS = MINI;
