// Level 4 constants, seeded random and shared types.
export const C = 0.6;
export const BN = 40;
export const BM = BN * C;
export const HW = 0.06;
export const CEIL = 2.7;
export const DOOR_W = 0.96;
export const DOOR_H = 2.13;
export const EYE = 1.62;
export const EYE_CROUCH = 1.0;
export const PR = 0.22;
export const NEAR = 0.04;
export const PIT = -2.59;

export type V3 = [number, number, number];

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

export const S = {
  CARPET: 0, WALL: 1, CEIL: 2, TRIM: 3, DOOR: 4, METAL: 5, LAMP: 6, BLACKOUT: 7, PLASTIC: 8, WOOD: 9, TILE: 10, CONCRETE: 11,
  DENT: 12, CARD: 13, GLOW: 14, SIGN: 15, MOULD: 16, FABRIC: 17, WATER: 18, CERAMIC: 19, VEND: 20, PAINT: 21, RUBBER: 22, DARK: 23,
} as const;

export type RoomKind =
  | "open" | "cubicle" | "private" | "meeting" | "copy" | "break" | "restroom" | "cooler" | "vending"
  | "lobby" | "shaft" | "stair" | "base" | "cult" | "tbd";

export interface Item { id: string; name: string; n: number }
export interface HudState {
  msg: string; prompt: string; stamina: number; sanity: number; torch: number;
  items: Item[]; dev: string; sector: string; pos: string; fps: number;
}
export interface EngineCallbacks {
  onHud(h: HudState): void;
  onLock(locked: boolean): void;
  onExit(to: string): void;
  onDeath(): void;
}
export interface EngineOpts { entrance?: "spawn" | "l2" | "l3" | "l5" | "l283"; debug?: boolean; quality?: number }

export interface Box { x0: number; z0: number; x1: number; z1: number; h: number; y0?: number }

export const SIGN = {
  WING: 0, STAIRS: 24, EXIT: 25, ELEV: 26, REST: 27, WATER: 28, BREAK: 29, COPY: 30, VEND: 31,
  B_OMEGA: 32, B_SUPPLY: 33, B_CHECK: 34, B_NOWIN: 35, B_QUIET: 36, B_ALMOND: 37, B_SLEEP: 38, B_MEDIC: 39, MEG_L: 48, MEG_R: 49, MEG_CLOSE: 50, MEG_LOST: 51,
  CULT1: 40, CULT2: 41, TBD1: 42, TBD2: 43, WARN1: 44, WARN2: 45, MEET: 46, STAIRB: 47,
} as const;
