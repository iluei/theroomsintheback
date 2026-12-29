// Level 588 constants, seeded random and shared types.
export const EYE = 1.62;
export const EYE_CROUCH = 1.1;
export const PR = 0.3;
export const PLAYER_H = 1.8;
export const SEA_Y = -0.5;
export const ISLAND_R = 195;
export const POOL_DEPTH = 2.35;
export const POOL_WATER_Y = -0.12;
export const RIM_Y = 0.03;
export const FLOOR_Y = 0.045;

export const SUN_H: [number, number] = [0.8, 0.6];
export const SUN_ELEV = 0.28;
export function sunDir(): [number, number, number] {
  const l = Math.hypot(SUN_H[0], SUN_H[1]);
  const c = Math.cos(SUN_ELEV);
  return [(SUN_H[0] / l) * c, Math.sin(SUN_ELEV), (SUN_H[1] / l) * c];
}

export type StructKind = "pool" | "house" | "pavilion" | "tower" | "porch" | "pyramid";
export const KIND_NAMES: Record<StructKind, string> = {
  pool: "Pool court",
  house: "Holed house",
  pavilion: "Curtain pavilion",
  tower: "Tower",
  porch: "Long porch",
  pyramid: "Pyramid",
};

export function hash32(...vals: number[]): number {
  let h = 0x9e3779b9 | 0;
  for (let i = 0; i < vals.length; i++) {
    h ^= Math.imul((vals[i] | 0) + 0x7f4a7c15 + i * 0x165667b1, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h ^= h >>> 13;
    h = Math.imul(h, 0x297a2d39);
    h ^= h >>> 16;
  }
  return h >>> 0;
}
export const hash01 = (...v: number[]) => hash32(...v) / 4294967296;
export class RNG {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 0x1234567;
  }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length)]; }
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }
}
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

let NOISE_SEED = 0;
export function setNoiseSeed(s: number) { NOISE_SEED = s | 0; }
export function vnoise(x: number, y: number, salt = 0): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash01(ix, iy, NOISE_SEED, salt), b = hash01(ix + 1, iy, NOISE_SEED, salt);
  const c = hash01(ix, iy + 1, NOISE_SEED, salt), d = hash01(ix + 1, iy + 1, NOISE_SEED, salt);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
export function fbm(x: number, y: number, salt = 0): number {
  let a = 0.5, s = 0;
  for (let i = 0; i < 4; i++) { s += a * vnoise(x, y, salt + i); x = x * 2.03 + 17; y = y * 2.03 + 17; a *= 0.5; }
  return s / 0.9375;
}
