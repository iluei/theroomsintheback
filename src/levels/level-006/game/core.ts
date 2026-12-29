// Constants, hashing, RNG and small shared types for Level 6 "Lights Out".
export const S = 11;
export const CN = 8;
export const CH = S * CN;
export const HW = 0.75;
export const PR = 0.25;
export const R_FREE = HW - PR;
export const REG = 5;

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
}
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const mod = (a: number, b: number) => ((a % b) + b) % b;
export const fdiv = (a: number, b: number) => Math.floor(a / b);

export const nk = (i: number, j: number) => (i + 20000) * 40000 + (j + 20000);
export const nI = (k: number) => Math.floor(k / 40000) - 20000;
export const nJ = (k: number) => (k % 40000) - 20000;

export function seedFromText(t: string): number {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export type Feature = "drip" | "draught" | "drain";
