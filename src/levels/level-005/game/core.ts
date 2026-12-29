// Level 5 constants, seeded random and shared types.
export const P = 64;
export const HALF = P / 2;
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
export const DX = [1, 0, -1, 0];
export const DZ = [0, 1, 0, -1];

export interface Rect { x0: number; z0: number; x1: number; z1: number; low?: boolean }
export interface Light { x: number; y: number; z: number; R: number; I: number; col: V3; g: number }
export interface Flame { x: number; y: number; z: number; s: number; g: number }
export interface Ramp { x0: number; z0: number; x1: number; z1: number; y0: number; y1: number; axis: 0 | 1 }
export interface ExitSpec { x: number; z: number; r: number; label: string; kind: "level" | "boiler" | "hotel" | "room"; to: number; y?: number; climb?: { x0: number; z0: number; x1: number; z1: number; rise: number } }
export interface Emitter { x: number; y: number; z: number; kind: "buzz" | "jazz" | "party" | "steam" | "drip" | "fountain" | "furnace" | "boiler" | "gramophone" }
export interface NpcSpec { id: string; x: number; z: number; name: string; lines: string[]; hue: number; home: Rect; walk: boolean; role?: "staff" | "guard" | "heavy" | "explorer" | "resident" | "cook"; pose?: "stand" | "sit" | "lie" | "walk"; yaw?: number }
export interface Marker { x: number; z: number; kind: "nest" | "rest" | "tableLight" | "ceil"; r: number; v?: number }
export interface Layout {
  rects: Rect[]; lights: Light[]; flames: Flame[]; exits: ExitSpec[]; emit: Emitter[]; npcs: NpcSpec[]; ramps: Ramp[]; marks: Marker[];
  floorLow?: number;
}
export const emptyLayout = (): Layout => ({ rects: [], lights: [], flames: [], exits: [], emit: [], npcs: [], ramps: [], marks: [] });

export interface HudState {
  items: { id: string; name: string; n: number }[]; stamina: number; sanity: number; torch: number; msg: string; prompt: string; place: string; fps: number;
  fade: number; pos: string; dev: boolean; tired: boolean; torchOn: boolean; zone: string; loaded: boolean; rest: boolean; lines: string;
}
export interface EngineCallbacks { onHud(h: HudState): void; onTravel(level: number): void; onLock(l: boolean): void; onProgress(p: number): void; onDeath(): void }
export interface EngineOpts { debug?: boolean; fast?: boolean }
