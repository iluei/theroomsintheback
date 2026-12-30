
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
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return hash32(h);
}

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

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
export function vnoise(x: number, z: number, seed: number): number {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const a = hash32(seed, xi, zi) / 4294967296, b = hash32(seed, xi + 1, zi) / 4294967296;
  const c = hash32(seed, xi, zi + 1) / 4294967296, d = hash32(seed, xi + 1, zi + 1) / 4294967296;
  const u = fade(fx), v = fade(fz);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export const CH = 48;
export const FLOOR = 0.3;
export const CEIL = 2.6;
export const STOREY = 2.75;
export const WT = 0.15;
export const DOOR_W = 0.9, DOOR_H = 2.1;
export const RADIUS = 0.27;
export const EYE = 1.65;

export interface Item { id: string; kind: "almond" | "battery" | "food" | "bandage"; x: number; y: number; z: number }

export interface HudState {
  msg: string; prompt: string; stamina: number; sanity: number; torch: number;
  items: { id: string; name: string; n: number }[];
  dev: boolean; status: string; dead: string;
}

export type RGB = [number, number, number];
export interface Look { lamp: RGB; fog: RGB; density: number; sky: RGB; amb: RGB; side: RGB; power: number; scatter: number }
export const DISTRICTS = ["teal", "amber", "white", "mist"] as const;
export const LOOKS: Look[] = [
  { lamp: [0.5, 1.0, 0.82], fog: [0.001, 0.0038, 0.004], density: 0.013, sky: [0.0008, 0.0028, 0.0038], amb: [0.0055, 0.0145, 0.0155], side: [0, 0.002, 0.002], power: 1, scatter: 0.95 },
  { lamp: [1.0, 0.62, 0.24], fog: [0.015, 0.0082, 0.003], density: 0.034, sky: [0.007, 0.0045, 0.0026], amb: [0.012, 0.008, 0.0044], side: [0, 0, 0], power: 1.2, scatter: 6.5 },
  { lamp: [0.93, 0.97, 1.0], fog: [0.0004, 0.0006, 0.001], density: 0.0085, sky: [0.0008, 0.0013, 0.0028], amb: [0.0035, 0.005, 0.0085], side: [0, 0, 0], power: 0.8, scatter: 1.1 },
  { lamp: [1.0, 0.55, 0.2], fog: [0.0045, 0.0062, 0.0028], density: 0.026, sky: [0.0028, 0.0048, 0.0028], amb: [0.004, 0.02, 0.012], side: [0.006, 0.085, 0.042], power: 0.9, scatter: 3.4 },
];

const SITE = 200;
function site(i: number, j: number, seed: number): { x: number; z: number; type: number } {
  if (i === 0 && j === 0) return { x: 0, z: 30, type: 0 };
  if (i === 0 && j === 1) return { x: 4, z: 235, type: 1 };
  if (i === -1 && j === 0) return { x: -190, z: 20, type: 2 };
  if (i === 1 && j === 0) return { x: 190, z: 40, type: 3 };
  return {
    x: i * SITE + (hash01(seed, i, j, 11) - 0.5) * 90,
    z: j * SITE + 30 + (hash01(seed, i, j, 12) - 0.5) * 90,
    type: hash32(seed, i, j, 13) % 4,
  };
}
export function districtWeights(x: number, z: number, seed: number): [number, number, number, number] {
  const ci = Math.round(x / SITE), cj = Math.round((z - 30) / SITE);
  const near: { d: number; type: number }[] = [];
  let min = Infinity;
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
    const s = site(i, j, seed), d = Math.hypot(s.x - x, s.z - z);
    near.push({ d, type: s.type }); min = Math.min(min, d);
  }
  const w: [number, number, number, number] = [0, 0, 0, 0];
  let sum = 0;
  for (const n of near) { const v = Math.max(0, 1 - (n.d - min) / 50); if (v > 0) { w[n.type] += v * v; sum += v * v; } }
  for (let i = 0; i < 4; i++) w[i] /= sum;
  return w;
}
export function districtAt(x: number, z: number, seed: number): number {
  const w = districtWeights(x, z, seed);
  return w.indexOf(Math.max(...w));
}
export function blendLook(w: number[]): Look {
  const mix = (f: (l: Look) => number) => w[0] * f(LOOKS[0]) + w[1] * f(LOOKS[1]) + w[2] * f(LOOKS[2]) + w[3] * f(LOOKS[3]);
  const rgb = (f: (l: Look) => RGB): RGB => [mix((l) => f(l)[0]), mix((l) => f(l)[1]), mix((l) => f(l)[2])];
  return { lamp: rgb((l) => l.lamp), fog: rgb((l) => l.fog), sky: rgb((l) => l.sky), amb: rgb((l) => l.amb), side: rgb((l) => l.side), density: mix((l) => l.density), power: mix((l) => l.power), scatter: mix((l) => l.scatter) };
}
