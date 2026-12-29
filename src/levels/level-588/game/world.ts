// Seeded world data for Level 588: island shape, terrain height, struct layout, pools, colliders, supplies.
import { FLOOR_Y, ISLAND_R, KIND_NAMES, POOL_DEPTH, POOL_WATER_Y, RIM_Y, RNG, SEA_Y, clamp, fbm, hash32, setNoiseSeed, smooth, vnoise } from "./core";
import type { StructKind } from "./core";

export interface StructDef { id: number; kind: StructKind; name: string; x: number; z: number; rot: number; tier: number; r: number; oversize: boolean }
export interface PoolDef { id: number; struct: number; x: number; z: number; rot: number; a: number; b: number; n: number; k1: number; k2: number; ph: number; rmax: number }
export interface Box { x: number; z: number; hx: number; hz: number; c: number; s: number; y0: number; y1: number }
export interface Spot { x: number; y: number; z: number; struct: number }
export interface TreeDef { x: number; z: number; h: number; kind: number; seed: number }
export interface CurtainDef { x: number; y: number; z: number; w: number; h: number; ang: number; seed: number; arch?: boolean }
export type ItemType = "almond" | "food" | "battery" | "bandage";
export interface ItemDef { id: string; type: ItemType; x: number; y: number; z: number; rot: number; taken: boolean }
export const ITEM_NAMES: Record<ItemType, string> = { almond: "Almond Water", food: "Royal Rations", battery: "Battery Pack", bandage: "Bandage" };

const GRID = 16;

export function poolRadius(p: { a: number; b: number; n: number; k1: number; k2: number; ph: number }, th: number): number {
  const ca = Math.abs(Math.cos(th)) / p.a, sa = Math.abs(Math.sin(th)) / p.b;
  const r0 = Math.pow(Math.pow(ca, p.n) + Math.pow(sa, p.n), -1 / p.n);
  return r0 * (1 + p.k1 * Math.cos(th + p.ph) + p.k2 * Math.cos(2 * th + p.ph * 0.7));
}

export class World {
  seed: number;
  structs: StructDef[] = [];
  pools: PoolDef[] = [];
  boxes: Box[] = [];
  roofs: Box[] = [];
  floors: Box[] = [];
  spots: Spot[] = [];
  trees: TreeDef[] = [];
  curtains: CurtainDef[] = [];
  items: ItemDef[] = [];
  floatSpots: { x: number; z: number }[] = [];
  private grid = new Map<number, Box[]>();
  private ph: [number, number, number];

  constructor(seed: number) {
    this.seed = seed >>> 0;
    setNoiseSeed(this.seed);
    const r = new RNG(hash32(this.seed, 1));
    this.ph = [r.range(0, 6.28), r.range(0, 6.28), r.range(0, 6.28)];
    this.layout();
  }

  private layout() {
    const r = new RNG(hash32(this.seed, 2));
    const L: { kind: StructKind; x: number; z: number; rot: number; tier: number; r: number; jit: number; over?: boolean }[] = [
      { kind: "pool", x: 0, z: -26, rot: 0, tier: 0, r: 30, jit: 0 },
      { kind: "house", x: -76, z: -66, rot: 0.9, tier: 1, r: 24, jit: 5 },
      { kind: "pavilion", x: 62, z: -74, rot: 0.75, tier: 1, r: 20, jit: 5 },
      { kind: "tower", x: -8, z: -118, rot: 0.9, tier: 3, r: 20, jit: 4 },
      { kind: "porch", x: -128, z: 6, rot: 1.3, tier: 2, r: 30, jit: 4 },
      { kind: "pool", x: 80, z: 14, rot: 0.45, tier: 1, r: 26, jit: 5 },
      { kind: "house", x: -68, z: 58, rot: 0.8, tier: 3, r: 24, jit: 5, over: true },
      { kind: "pavilion", x: 6, z: 82, rot: 0.7, tier: 2, r: 20, jit: 4 },
      { kind: "tower", x: 98, z: 88, rot: 0.9, tier: 2, r: 20, jit: 4 },
      { kind: "pyramid", x: 114, z: -112, rot: 0.0, tier: 0, r: 52, jit: 0 },
    ];
    L.forEach((s, i) => {
      this.structs.push({
        id: i, kind: s.kind, name: KIND_NAMES[s.kind],
        x: s.x + r.range(-s.jit, s.jit), z: s.z + r.range(-s.jit, s.jit),
        rot: s.rot + (s.jit ? r.range(-0.25, 0.25) : 0), tier: s.tier, r: s.r, oversize: !!s.over,
      });
    });
  }

  toWorld(s: StructDef, lx: number, lz: number): [number, number] {
    const c = Math.cos(s.rot), sn = Math.sin(s.rot);
    return [s.x + lx * c + lz * sn, s.z - lx * sn + lz * c];
  }

  islandRadius(th: number): number {
    return ISLAND_R + 12 * Math.sin(2 * th + this.ph[0]) + 8 * Math.sin(3 * th + this.ph[1]) + 5 * Math.sin(5 * th + this.ph[2]);
  }
  coastRatio(x: number, z: number): number { return Math.hypot(x, z) / this.islandRadius(Math.atan2(z, x)); }

  heightAt(x: number, z: number): number {
    const q = this.coastRatio(x, z);
    const und = (fbm(x * 0.011, z * 0.011, 1) - 0.5) * 1.1 + (vnoise(x * 0.04, z * 0.04, 2) - 0.5) * 0.3;
    let m = 1;
    for (const s of this.structs) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < s.r + 16) m = Math.min(m, smooth(s.r, s.r + 16, d));
    }
    const land = 1 - smooth(0.82, 0.98, q);
    const slope = -16 * Math.pow(smooth(0.9, 1.5, q), 1.3);
    return und * m * land + slope;
  }

  addPool(p: Omit<PoolDef, "id" | "rmax">): PoolDef {
    const k = 1 + Math.abs(p.k1) + Math.abs(p.k2);
    const def: PoolDef = { ...p, id: this.pools.length, rmax: Math.max(p.a, p.b) * k * 1.05 };
    this.pools.push(def);
    return def;
  }
  poolContains(p: PoolDef, x: number, z: number, margin = 0): boolean {
    const dx = x - p.x, dz = z - p.z;
    if (dx * dx + dz * dz > (p.rmax + margin + 1) * (p.rmax + margin + 1)) return false;
    const c = Math.cos(p.rot), s = Math.sin(p.rot);
    const u = dx * c + dz * s, v = -dx * s + dz * c;
    const th = Math.atan2(v, u);
    return Math.hypot(u, v) < poolRadius(p, th) + margin;
  }
  poolAt(x: number, z: number, margin = 0): PoolDef | null {
    for (const p of this.pools) if (this.poolContains(p, x, z, margin)) return p;
    return null;
  }
  groundAt(x: number, z: number): number {
    if (this.pools.length) {
      if (this.poolAt(x, z, 0)) return -POOL_DEPTH;
      if (this.poolAt(x, z, 0.35)) return RIM_Y;
    }
    return this.onFloor(x, z) ? FLOOR_Y : this.heightAt(x, z);
  }
  onFloor(x: number, z: number): boolean {
    return this.floors.some((b) => {
      const dx = x - b.x, dz = z - b.z;
      return Math.abs(dx * b.c + dz * b.s) < b.hx && Math.abs(-dx * b.s + dz * b.c) < b.hz;
    });
  }
  waterLevelAt(x: number, z: number): number | null {
    if (this.pools.length && this.poolAt(x, z, 0)) return POOL_WATER_Y;
    return this.heightAt(x, z) < SEA_Y ? SEA_Y : null;
  }

  inPoolCourt(x: number, z: number): boolean {
    return this.pools.some((p) => {
      const s = this.structs[p.struct];
      return Math.hypot(x - p.x, z - p.z) < p.rmax + 18 || (!!s && Math.hypot(x - s.x, z - s.z) < s.r + 6);
    });
  }

  addBox(b: Box) {
    this.boxes.push(b);
    const rr = Math.hypot(b.hx, b.hz);
    for (let gx = Math.floor((b.x - rr) / GRID); gx <= Math.floor((b.x + rr) / GRID); gx++)
      for (let gz = Math.floor((b.z - rr) / GRID); gz <= Math.floor((b.z + rr) / GRID); gz++) {
        const k = gx * 4096 + gz;
        let a = this.grid.get(k);
        if (!a) this.grid.set(k, (a = []));
        a.push(b);
      }
  }
  private near(x: number, z: number): Box[] {
    return this.grid.get(Math.floor(x / GRID) * 4096 + Math.floor(z / GRID)) ?? [];
  }
  collide(x: number, z: number, r: number, y0: number, y1: number): [number, number] {
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const b of this.near(x, z)) {
        if (b.y1 <= y0 + 0.02 || b.y0 >= y1) continue;
        const dx = x - b.x, dz = z - b.z;
        const u = dx * b.c + dz * b.s, v = -dx * b.s + dz * b.c;
        const cu = clamp(u, -b.hx, b.hx), cv = clamp(v, -b.hz, b.hz);
        let du = u - cu, dv = v - cv;
        const d2 = du * du + dv * dv;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; du *= k; dv *= k; }
        else {
          const pu = b.hx - Math.abs(u), pv = b.hz - Math.abs(v);
          if (pu < pv) { du = (u < 0 ? -1 : 1) * (pu + r); dv = 0; } else { dv = (v < 0 ? -1 : 1) * (pv + r); du = 0; }
        }
        x += du * b.c - dv * b.s; z += du * b.s + dv * b.c; moved = true;
      }
      if (!moved) break;
    }
    return [x, z];
  }
  blocked(x: number, z: number, margin: number): boolean {
    for (const b of this.near(x, z)) {
      if (b.y1 < 0.05) continue;
      const dx = x - b.x, dz = z - b.z;
      const u = dx * b.c + dz * b.s, v = -dx * b.s + dz * b.c;
      if (Math.abs(u) < b.hx + margin && Math.abs(v) < b.hz + margin) return true;
    }
    return this.onFloor(x, z) || !!this.poolAt(x, z, margin + 0.4);
  }
  underRoof(x: number, z: number): boolean {
    for (const b of this.roofs) {
      const dx = x - b.x, dz = z - b.z;
      if (Math.abs(dx) > 40 || Math.abs(dz) > 40) continue;
      const u = dx * b.c + dz * b.s, v = -dx * b.s + dz * b.c;
      if (Math.abs(u) < b.hx && Math.abs(v) < b.hz) return true;
    }
    return false;
  }
  structAt(x: number, z: number): StructDef | null {
    let best: StructDef | null = null, bd = 1e9;
    for (const s of this.structs) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < s.r * 0.95 && d < bd) { best = s; bd = d; }
    }
    return best;
  }

  plantDensity(x: number, z: number): number {
    const q = this.coastRatio(x, z);
    if (q > 0.93) return 0;
    const f = fbm(x * 0.03 + 11, z * 0.03 - 5, 7);
    let d = smooth(0.5, 0.66, f);
    for (const s of this.structs) {
      if (s.kind === "pyramid") continue;
      const dd = Math.hypot(x - s.x, z - s.z);
      if (dd < s.r + 30) d = Math.max(d, 0.85 * smooth(s.r + 30, s.r - 4, dd) * smooth(0.35, 0.6, fbm(x * 0.06, z * 0.06, 9)));
    }
    return d * (1 - smooth(0.88, 0.93, q));
  }

  placeItems() {
    const rng = new RNG(hash32(this.seed, 77));
    const counts = [1, 1, 2, 2];
    this.items = [];
    for (const s of this.structs) {
      if (s.kind === "pyramid") continue;
      const spots = rng.shuffle(this.spots.filter((p) => p.struct === s.id));
      const n = Math.min(spots.length, counts[s.tier] ?? 3);
      const types: ItemType[] = [];
      if (s.id === 0) types.push("almond");
      while (types.length < n) {
        const q = rng.next();
        types.push(q < 0.34 ? "almond" : q < 0.66 ? "food" : q < 0.84 ? "battery" : "bandage");
      }
      for (let i = 0; i < n; i++) {
        const p = spots[i];
        this.items.push({ id: `i${s.id}_${i}`, type: types[i], x: p.x, y: p.y, z: p.z, rot: rng.range(0, 6.28), taken: false });
      }
    }
  }
}
