// Level 37 core: constants, seeded hashing, small types.
export const CELL = 40;
export const TILE = 0.2;
export const EYE = 1.62;
export const PR = 0.3;
export const CLIMB = 0.5;
export const DOOR_FLOOR = -0.35;
export const SWIM_DEPTH = 1.3;
export const BAND = 0.17;

export type P2 = [number, number];
export type V3 = [number, number, number];

export function hash32(...v: number[]): number {
  let h = 0x9e3779b9 | 0;
  for (let i = 0; i < v.length; i++) {
    h ^= Math.imul((v[i] | 0) + 0x7f4a7c15 + i * 0x165667b1, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 13;
    h = Math.imul(h, 0x297a2d39); h ^= h >>> 16;
  }
  return h >>> 0;
}
export const hash01 = (...v: number[]) => hash32(...v) / 4294967296;
export function seedFromString(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

export class RNG {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0 || 0x1234567; }
  next() {
    this.s = (this.s + 0x6d2b79f5) >>> 0; let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]; }
}
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function inPoly(x: number, z: number, p: P2[]) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
}
export const rect = (x0: number, z0: number, x1: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
export function arc(cx: number, cz: number, r: number, a0 = 0, a1 = Math.PI * 2, seg = 0): P2[] {
  const n = seg || Math.max(4, Math.ceil((Math.abs(a1 - a0) / (Math.PI * 2)) * Math.max(72, r * 14)));
  const full = Math.abs(Math.abs(a1 - a0) - Math.PI * 2) < 1e-6, out: P2[] = [];
  for (let i = 0; i < (full ? n : n + 1); i++) { const a = a0 + ((a1 - a0) * i) / n; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return out;
}
