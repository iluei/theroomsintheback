// Level 46 constants, seeded random and shared types.
export const CH = 64;
export const TSTEP = 2;
export const EYE = 1.62;
export const PR = 0.27;
export const NEAR = 0.05;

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
export const fdiv = (a: number, b: number) => Math.floor(a / b);

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
export function vnoise(x: number, z: number, seed: number): number {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const a = hash32(seed, xi, zi) / 4294967296, b = hash32(seed, xi + 1, zi) / 4294967296;
  const c = hash32(seed, xi, zi + 1) / 4294967296, d = hash32(seed, xi + 1, zi + 1) / 4294967296;
  const u = fade(fx), v = fade(fz);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, z: number, seed: number, oct = 4): number {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f, seed + i * 31); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}

export type Vec3 = [number, number, number];
export type RuinKind = "shell" | "court" | "hall" | "tower" | "temple" | "rock";
export type SiteType = "ruin" | "oasis" | "mirror" | "lowg";

export interface Mound { x: number; z: number; r: number; h: number }
export interface Site {
  id: string; type: SiteType; kind?: RuinKind; x: number; z: number; yaw: number;
  r: number; blend: number; h: number; seed: number; mounds: Mound[]; base?: boolean;
}

export type State = "dawn" | "day" | "night";
export interface Seg { state: State; t0: number; t1: number }
export interface Storm { t0: number; t1: number; dir: number }
export const STORM_WARN = 100, STATE_WARN = 50;

export class Cycle {
  segs: Seg[] = []; storms: Storm[] = [];
  private rs: RNG; private rt: RNG;
  constructor(seed: number) {
    this.rs = new RNG(hash32(seed, 4601)); this.rt = new RNG(hash32(seed, 4602));
    this.segs.push({ state: "dawn", t0: 0, t1: 360 + this.rs.range(10, 120) });
    this.storms.push({ t0: this.rt.range(230, 340), t1: 0, dir: this.rt.range(0, Math.PI * 2) });
    this.storms[0].t1 = this.storms[0].t0 + this.rt.range(70, 110);
  }
  private extend(t: number) {
    while (this.segs[this.segs.length - 1].t1 < t + 700) {
      const last = this.segs[this.segs.length - 1];
      const opts = (["dawn", "day", "night"] as State[]).filter((s) => s !== last.state);
      const state = this.rs.pick(opts);
      const len = state === "day" ? this.rs.range(200, 320) : state === "night" ? this.rs.range(170, 290) : this.rs.range(150, 260);
      this.segs.push({ state, t0: last.t1, t1: last.t1 + len });
    }
    while (this.storms[this.storms.length - 1].t1 < t + 900) {
      const last = this.storms[this.storms.length - 1];
      const t0 = last.t1 + this.rt.range(260, 460);
      this.storms.push({ t0, t1: t0 + this.rt.range(70, 110), dir: this.rt.range(0, Math.PI * 2) });
    }
  }
  at(t: number) {
    this.extend(t);
    let i = 0; while (this.segs[i].t1 <= t) i++;
    const s = this.segs[i], n = this.segs[i + 1];
    const left = s.t1 - t;
    return { state: s.state, next: n.state, left, since: t - s.t0, warn: clamp(1 - left / STATE_WARN, 0, 1), index: i };
  }
  seek(t: number, state: State): number {
    this.extend(t + 900);
    for (const s of this.segs) if (s.t0 > t && s.state === state) return s.t0;
    return t;
  }
  storm(t: number) {
    this.extend(t);
    for (const s of this.storms) {
      if (t >= s.t0 - STORM_WARN && t < s.t1 + 14) {
        if (t < s.t0) { const w = (t - (s.t0 - STORM_WARN)) / STORM_WARN; return { k: 0.25 * clamp((w - 0.7) / 0.3, 0, 1) ** 2, warn: w, dir: s.dir, active: false, t0: s.t0, t1: s.t1 }; }
        if (t < s.t1) return { k: Math.min(1, 0.25 + (t - s.t0) / 6), warn: 1, dir: s.dir, active: true, t0: s.t0, t1: s.t1 };
        return { k: Math.max(0, 1 - (t - s.t1) / 14), warn: 1, dir: s.dir, active: false, t0: s.t0, t1: s.t1 };
      }
    }
    return { k: 0, warn: 0, dir: 0, active: false, t0: 0, t1: 0 };
  }
}

export interface HudState {
  stamina: number; sanity: number; torch: number; msg: string; prompt: string;
  items: { id: string; name: string; n: number }[];
  fps: number; pos: string; dev: boolean; status: string;
}
export interface EngineCallbacks {
  onHud(h: HudState): void;
  onLock(locked: boolean): void;
  onExit(to: number): void;
}

export class MirrorTalk {
  private armed = new Map<string, boolean>();
  check(id: string, d: number): boolean {
    const a = this.armed.get(id) ?? true;
    if (a && d <= 10) { this.armed.set(id, false); return true; }
    if (!a && d > 20) this.armed.set(id, true);
    return false;
  }
}
