// Level 1 constants, seeded random and shared types.

export const C = 1.5;
export const N = 30;
export const CH = N * C;
export const B = 5;
export const BAY = B * C;
export const BPC = N / B;
export const T = 0.25;
export const DOOR_H = 2.2;
export const EYE = 1.62;
export const PR = 0.3;
export const LM = 2;
export const LM_PAD = 1;
export const LM_W = (N + 2 * LM_PAD) * LM;
export const LM_SPAN = LM_W * (C / LM);
export const CORR_H = 2.9;

export const E = { NONE: 0, WALL: 1, GAP: 2, DOOR: 3, WALLD: 4, FRAME: 5, PANEL: 6 } as const;
export const isSolidEdge = (t: number) => t === 1 || t >= 4;

export const S = { AQUILA: 0, GILD: 1, GOTHIC: 2, OURO: 3, GARDEN: 4, FABLED: 5 } as const;
export const SECTOR_NAMES = ["Aquila", "Gild", "Gothic", "Ouroboros", "Garden", "Fabled"];

export const SURF = {
  WALL: 0, FLOOR: 1, CEIL: 2, PILLAR: 3, FIXTURE: 4, PIPE: 5, METAL: 6, WOOD: 7, PLASTER: 8, MOSS: 9,
  EXIT: 10, NEON: 11, SOIL: 12, PLANK: 13, BRICK: 14, RUBBER: 15, STEELCEIL: 16, CLOTH: 17, GLASS: 18, DIAL: 19, CORRFLOOR: 20, LEAF: 21,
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
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length)]; }
}

// noise mirrored in GLSL (puddles must match between shader and footstep audio)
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
export function fbm(x: number, y: number): number {
  let a = 0.5, s = 0;
  for (let i = 0; i < 3; i++) { s += a * vnoise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 17; a *= 0.5; }
  return s;
}
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function puddleAmount(x: number, z: number, wet: number): number {
  const f = fbm(x * 0.13, z * 0.13);
  return sstep(0.66 - 0.22 * wet, 0.72 - 0.22 * wet, f);
}
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const keyOf = (a: number, b: number) => a + "," + b;
export const smooth = sstep;
