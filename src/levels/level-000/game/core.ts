// Core constants, seeded RNG and chunk data model for Level 0, "Threshold".
// World layout: an infinite plane of 1.2 m cells (= two 0.6 m ceiling tiles).
// Walls live on cell EDGES (thickness T, centred on the grid line); posts fill the
// vertices, so every wall is built from the same few parts and joins without gaps.

export const C = 1.2;
export const N = 28;
export const CH = N * C;
export const T = 0.16;
export const H0 = 2.7;
export const DOOR_H = 2.1;
export const FLOOR_MIN = -0.34;
export const LM = 2;
export const LM_PAD = 1;
export const LM_W = (N + 2 * LM_PAD) * LM;
export const BLACKOUT_DEPTH = 0.2;
export const WATER_Y = -0.09;
export const HOLE_DEPTH = 9;

export const E = { OPEN: 0, WALL: 1, DOOR: 2, ARCH: 3, EXIT: 4 } as const;
export const Z = { NORMAL: 0, ARCH: 1, BLACKOUT: 2, RED: 3 } as const;
export const SURF = {
  WALL: 0,
  FLOOR: 1,
  CEIL: 2,
  TRIM: 3,
  FIXTURE: 4,
  HOLE: 5,
  OUTLET: 6,
  EXIT: 7,
  WATER: 8,
  SOFFIT: 9,
  FIXTURE_FRAME: 10,
  ARCADE_WALL: 11,
  ARCADE_POST: 12,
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

export function seedFromString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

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
  range(a: number, b: number) {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number) {
    return a + Math.floor(this.next() * (b - a + 1));
  }
  chance(p: number) {
    return this.next() < p;
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
  weighted<T>(items: ReadonlyArray<readonly [T, number]>): T {
    let tot = 0;
    for (const it of items) tot += it[1];
    let r = this.next() * tot;
    for (const it of items) {
      r -= it[1];
      if (r <= 0) return it[0];
    }
    return items[items.length - 1][0];
  }
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

export interface Leaf {
  id: number;
  x: number;
  z: number;
  w: number;
  h: number;
  corridor: boolean;
  jog: number;
  alcoves: boolean;
  module: string;
  solid: boolean;
  touches: boolean;
  zone: number;
  inten: number;
  grp: number;
  locked: boolean;
  special: string;
  degree: number;
  wide: boolean;
  fixKind: number;
}

export interface Pillar {
  x: number;
  z: number;
  w: number;
  d: number;
  ci: number;
}
export interface Fixture {
  x: number;
  z: number;
  y: number;
  w: number;
  d: number;
  grp: number;
  inten: number;
}
export interface EdgeRef {
  ax: 0 | 1;
  i: number;
  j: number;
}
export interface Link {
  a: number;
  b: number;
  kind: number;
  edges: EdgeRef[];
  locked: boolean;
}
export interface Feature {
  kind: 'stub' | 'cross';
  leaf: number;
  edges: (EdgeRef & { type: number })[];
  on: boolean;
}

export class Chunk {
  cx: number;
  cz: number;
  flavour: 'normal' | 'blackout' | 'red' = 'normal';
  solid = new Uint8Array(N * N);
  region = new Uint16Array(N * N);
  zone = new Uint8Array(N * N);
  red = new Uint8Array(N * N);
  ceil = new Float32Array(N * N).fill(H0);
  hole = new Uint8Array(N * N);
  protect = new Uint8Array(N * N);
  ev = new Uint8Array(N * N);
  eh = new Uint8Array(N * N);
  lock = new Uint8Array(N * N);
  pillars: Pillar[] = [];
  fixtures: Fixture[] = [];
  leaves: Leaf[] = [];
  links: Link[] = [];
  features: Feature[] = [];
  redEntrance: EdgeRef[] = [];
  redCore: { x0: number; z0: number; x1: number; z1: number } | null = null;
  sealed = false;
  hasExit = false;
  exitCell: { i: number; j: number } | null = null;
  visited = false;
  modified = false;
  version = 0;
  lightVersion = 0;
  constructor(cx: number, cz: number) {
    this.cx = cx;
    this.cz = cz;
  }
}

export const keyOf = (cx: number, cz: number) => cx + "," + cz;
export const floorDiv = (a: number, b: number) => Math.floor(a / b);
