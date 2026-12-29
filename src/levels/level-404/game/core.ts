// Level 404 constants, seeded random and shared types.
export const CH = 32;
export const EYE = 1.62;
export const PR = 0.27;
export const STEP = 0.5;
export const NEAR = 0.05;
export const FOG_END = 104;
export const VOID_Y = -400;
export const SUN: [number, number, number] = (() => { const v = [0.55, 0.3, 0.38], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();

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
// hash01 for exactly three values, unrolled: noise is hot and must not allocate
const mix1 = (h: number, v: number, i: number) => {
  h ^= Math.imul((v | 0) + 0x7f4a7c15 + i * 0x165667b1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  h = Math.imul(h, 0x297a2d39);
  return h ^ (h >>> 16);
};
const hash3 = (a: number, b: number, c: number) => (mix1(mix1(mix1(0x9e3779b9 | 0, a, 0), b, 1), c, 2) >>> 0) / 4294967296;

export class RNG {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0 || 0x1234567; }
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
}
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const mod = (a: number, b: number) => ((a % b) + b) % b;
export const fdiv = (a: number, b: number) => Math.floor(a / b);

export function noise2(x: number, z: number, seed: number): number {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = zf * zf * zf * (zf * (zf * 6 - 15) + 10);
  const a = hash3(seed, xi, zi), b = hash3(seed, xi + 1, zi), c = hash3(seed, xi, zi + 1), d = hash3(seed, xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm2 = (x: number, z: number, seed: number) => noise2(x, z, seed) * 0.6 + noise2(x * 2.1 + 9, z * 2.1 + 4, seed + 1) * 0.28 + noise2(x * 4.3 + 3, z * 4.3 + 8, seed + 2) * 0.12;

export const DNAMES = ["The Lovely Day", "The Bisected Home", "The Loading Field", "The Skybox"] as const;
export const D_BOUNDS = [170, 440, 790];
export function districtAt(seed: number, x: number, z: number): number {
  const r = Math.hypot(x, z) + (noise2(x / 90, z / 90, seed + 7) - 0.5) * 60;
  return r < D_BOUNDS[0] ? 0 : r < D_BOUNDS[1] ? 1 : r < D_BOUNDS[2] ? 2 : 3;
}

export const EDGE_R0 = 1150;
export function edgeParams(seed: number): [number, number, number] { return [hash01(seed, 901) * 6.28, hash01(seed, 902) * 6.28, hash01(seed, 903) * 6.28]; }
export function edgeR(p: [number, number, number], th: number): number {
  return EDGE_R0 + 45 * Math.sin(2 * th + p[0]) + 28 * Math.sin(5 * th + p[1]) + 14 * Math.sin(11 * th + p[2]);
}
export const edgeDist = (p: [number, number, number], x: number, z: number) => edgeR(p, Math.atan2(z, x)) - Math.hypot(x, z);

export const MOUND = { x: 0, z: -46, R: 28, H: 10, plateau: 0.28 };
export const MINI = { x: 4.9, z: -46, scale: 20 };
export function moundProfile(rho: number): number {
  const t = clamp((1 - rho) / (1 - MOUND.plateau), 0, 1);
  return t * t * (3 - 2 * t);
}

export type V3 = [number, number, number];

export interface HudState {
  stamina: number; sanity: number;
  items: { id: string; name: string; n: number }[];
  msg: string; prompt: string; torch: number; fps: number; sector: string;
  pos: string; dev: boolean; crouch: boolean; reduce: boolean; district: number;
}
export interface EngineCallbacks {
  onHud(h: HudState): void;
  onLock(locked: boolean): void;
  onEnding(): void;
}
