// Level 2 constants, seeded random and shared types.
export const CELL = 5;
export const CHN = 6;
export const CHM = CELL * CHN;
export const EYE = 1.62;
export const EYE_CROUCH = 0.95;
export const PR = 0.27;
export const NEAR = 0.06;

export type V3 = [number, number, number];
export type V2 = [number, number];

export const DX = [1, 0, -1, 0];
export const DZ = [0, 1, 0, -1];

export const D = { PIPE: 0, MACHINE: 1, BRICK: 2, WIRED: 3, BROWN: 4 } as const;
export const DIST_NAMES = ["Pipe Tunnels", "Machine Halls", "Brick Service Runs", "Wired Tunnels", "Brownout District"];

export const SURF = {
  CONC: 0, BRICK: 1, FLOOR: 2, GRATE: 3, LAG: 4, PAINT: 5, STEEL: 6, FIX: 7, CABLE: 8, DOOR: 9, VOID: 10,
  CARD: 11, WOOD: 12, TILE: 13, DIAL: 14, SIGN: 15, VEST: 16, DUST: 17, STEAM: 18, BLOCK: 19,
} as const;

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
export function zoneAt(seed: number, i: number, j: number): 0 | 1 | 2 | 3 {
  const a = Math.floor((i + 2) / 5), b = Math.floor((j + 2) / 5);
  if (a === 0 && b === 0) return 0;
  if (a === 1 && b === 0) return 1;
  const r = hash01(seed, 90, a, b);
  return r < 0.3 ? 0 : r < 0.6 ? 1 : r < 0.82 ? 2 : 3;
}
export const styleAt = (seed: number, i: number, j: number) => hash32(seed, 91, Math.floor((i + 1) / 4), Math.floor((j + 1) / 4)) % 4;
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
function pcg(v: number): number {
  const s = (Math.imul(v | 0, 747796405) + 2891336453) >>> 0;
  const w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0;
  return ((w >>> 22) ^ w) >>> 0;
}
function h21(x: number, y: number): number {
  const qx = Math.floor(x), qy = Math.floor(y);
  return pcg((Math.imul(qx, 1973) ^ pcg((Math.imul(qy, 9277) + 11) >>> 0)) >>> 0) / 4294967295;
}
export function vnoise(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = h21(ix, iy), b = h21(ix + 1, iy), c = h21(ix, iy + 1), d = h21(ix + 1, iy + 1);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const mod = (a: number, b: number) => ((a % b) + b) % b;
export const fdiv = (a: number, b: number) => Math.floor(a / b);

export interface HudState {
  stamina: number; sanity: number;
  items: { id: string; name: string; n: number }[];
  msg: string; prompt: string; torch: number; fps: number; sector: string;
  pos: string; dev: string; crouch: boolean; fade: number; mode: string;
}
export interface EngineCallbacks {
  onHud(h: HudState): void;
  onExit(to: "l1" | "l3" | "l4" | "l16"): void;
  onDeath(): void;
  onLock(locked: boolean): void;
}
export interface EngineOpts { fast?: boolean; quality?: number; debug?: boolean; spawn?: [number, number, number] }
