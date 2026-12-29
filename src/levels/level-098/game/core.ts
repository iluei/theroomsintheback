// Level 98 constants, seeded random and shared types.
export const L = 60;
export const HALF = L / 2;
export const SLOTS = [-3, -2, -1, 0, 1, 2, 3];
export const EYE = 1.62, EYE_SIT = 1.18, PR = 0.3, NEAR = 0.05;

export function hash32(...vals: number[]): number {
  let h = 0x9e3779b9 | 0;
  for (let i = 0; i < vals.length; i++) {
    h ^= Math.imul((vals[i] | 0) + 0x7f4a7c15 + i * 0x165667b1, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 13; h = Math.imul(h, 0x297a2d39); h ^= h >>> 16;
  }
  return h >>> 0;
}
export const hash01 = (...v: number[]) => hash32(...v) / 4294967296;
export class RNG {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0 || 0x1234567; }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0; let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length)]; }
}
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mod = (a: number, b: number) => ((a % b) + b) % b;
export const wrapZ = (dz: number) => mod(dz + HALF, L) - HALF;

export type RGB = [number, number, number];
export interface HudState {
  stamina: number; sanity: number; items: { id: string; name: string; n: number }[];
  msg: string; prompt: string; torch: number; fps: number; dev: boolean; pos: string; sector: string;
}
export interface EngineCallbacks { onHud(h: HudState): void; onExit(to: number): void; onLock(locked: boolean): void }

export const ATLAS_SIZE = 1024;
export const ATLAS: Record<string, [number, number, number, number]> = {
  menu: [0, 0, 512, 384], photo0: [512, 0, 128, 160], photo1: [640, 0, 128, 160], photo2: [768, 0, 128, 160], photo3: [896, 0, 128, 160],
  poster0: [512, 160, 256, 320], poster1: [768, 160, 256, 320], clock: [0, 384, 192, 192], restW: [192, 384, 128, 64], restM: [320, 384, 128, 64],
  open: [448, 384, 192, 96], mural: [0, 576, 1024, 256], mirror: [0, 832, 256, 192], plate: [256, 832, 128, 64], pie: [384, 832, 192, 128], neon: [768, 832, 256, 96], steel: [640, 384, 128, 96],
};
