// Level 3 constants, seeded random and shared types.
export const CELL = 4;
export const CHN = 8;
export const CHM = CELL * CHN;
export const EYE = 1.62;
export const EYE_CROUCH = 0.88;
export const PR = 0.27;
export const PR_SQ = 0.11;
export const NEAR = 0.07;
export const RES = 0.4;
export const RN = CHM / RES;

export type V3 = [number, number, number];

export const DX = [1, 0, -1, 0];
export const DZ = [0, 1, 0, -1];

export const SURF = {
  BRICK: 0, BRICKUV: 1, CONC: 2, FLOOR: 3, GRATE: 4, PAINT: 5, STEEL: 6, LAMP: 7, RUBBER: 8, SLUDGE: 9, BRASS: 10,
  STONE: 11, DECAL: 12, GLASS: 13, CANVAS: 14, WOOD: 15, CARD: 16, DIAL: 17, FIRE: 18, BARS: 19, VOID: 20, MARBLE: 21,
  BELT: 22, SIGHT: 23, CERAMIC: 24, PAPER: 25, BOTTLE: 26, SHADE: 27,
} as const;

export type RoomKind = "gen" | "asm" | "boil" | "sanct" | "elev" | "hall";
export const ROOM_NAMES: Record<RoomKind, string> = { gen: "Generator Room", asm: "Assembly Line", boil: "Boiler Room", sanct: "Sanctum", elev: "Elevator", hall: "Great Hall" };

export const ET = { STD: 0, CRAWL: 1, SQUEEZE: 2, GALLERY: 3, VAULT: 4, MACHINE: 5, DOOR: 6, ROOMINT: 7 } as const;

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

export interface District { name: string; brick: V3; lamp: "fluor" | "tungsten" | "sodium" | "strip"; hum: number; heat: number }
export const DISTRICTS: District[] = [
  { name: "Red Brick Runs", brick: [0.50, 0.21, 0.13], lamp: "fluor", hum: 0, heat: 0.45 },
  { name: "Brown Brick Galleries", brick: [0.36, 0.23, 0.13], lamp: "tungsten", hum: 1, heat: 0.55 },
  { name: "Grey Brick Switchyards", brick: [0.34, 0.34, 0.33], lamp: "fluor", hum: 2, heat: 0.4 },
  { name: "Yellow Brick Wards", brick: [0.58, 0.45, 0.2], lamp: "sodium", hum: 3, heat: 0.6 },
  { name: "Pale Brick Passages", brick: [0.64, 0.57, 0.45], lamp: "strip", hum: 4, heat: 0.35 },
];

export interface LightSrc { x: number; z: number; y: number; R: number; I: number; ch: 0 | 1 | 2 }

export interface HudState {
  stamina: number; sanity: number;
  items: { id: string; name: string; n: number }[];
  msg: string; prompt: string; torch: number; fps: number; sector: string;
  pos: string; dev: string; crouch: boolean; fade: number; mode: string;
}
export interface EngineCallbacks {
  onHud(h: HudState): void;
  onExit(to: "l4" | "l5" | "l16"): void;
  onDeath(): void;
  onLock(locked: boolean): void;
}
export interface EngineOpts { fast?: boolean; quality?: number; debug?: boolean; spawn?: [number, number] }
