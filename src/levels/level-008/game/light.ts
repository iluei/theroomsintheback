// Baked light: ambient occlusion, cold "bounce" and every static lamp, traced through the field so nothing leaks through rock.
import { clamp } from "./core";
import type { World } from "./world";

type C = [number, number, number];
export interface Pal { rock: C; rock2: C; form: C; amb: C; fog: C }
export const PALETTE: Pal[] = [
  { rock: [0.2, 0.21, 0.21], rock2: [0.34, 0.34, 0.32], form: [0.5, 0.53, 0.52], amb: [0.085, 0.15, 0.165], fog: [0.0033, 0.0077, 0.0094] },
  { rock: [0.25, 0.2, 0.15], rock2: [0.42, 0.34, 0.24], form: [0.66, 0.55, 0.38], amb: [0.085, 0.115, 0.12], fog: [0.0044, 0.0066, 0.0066] },
  { rock: [0.3, 0.21, 0.13], rock2: [0.48, 0.35, 0.2], form: [0.74, 0.58, 0.36], amb: [0.12, 0.085, 0.055], fog: [0.0110, 0.0060, 0.0022] },
  { rock: [0.045, 0.052, 0.062], rock2: [0.1, 0.1, 0.11], form: [0.16, 0.19, 0.23], amb: [0.045, 0.08, 0.14], fog: [0.0011, 0.0039, 0.0088] },
  { rock: [0.17, 0.16, 0.19], rock2: [0.28, 0.24, 0.27], form: [0.45, 0.4, 0.5], amb: [0.11, 0.09, 0.19], fog: [0.0077, 0.0044, 0.0154] },
  { rock: [0.24, 0.22, 0.09], rock2: [0.4, 0.37, 0.12], form: [0.62, 0.58, 0.24], amb: [0.14, 0.15, 0.05], fog: [0.0248, 0.0275, 0.0044] },
  { rock: [0.2, 0.17, 0.17], rock2: [0.3, 0.22, 0.2], form: [0.46, 0.34, 0.3], amb: [0.13, 0.17, 0.2], fog: [0.0066, 0.0121, 0.0154] },
  { rock: [0.11, 0.095, 0.09], rock2: [0.17, 0.14, 0.13], form: [0.26, 0.23, 0.22], amb: [0.038, 0.036, 0.046], fog: [0.0011, 0.0011, 0.0022] },
  { rock: [0.2, 0.19, 0.15], rock2: [0.3, 0.29, 0.2], form: [0.45, 0.43, 0.3], amb: [0.05, 0.065, 0.055], fog: [0.0044, 0.0055, 0.0033] },
  { rock: [0.42, 0.42, 0.4], rock2: [0.6, 0.6, 0.57], form: [0.82, 0.83, 0.8], amb: [0.075, 0.11, 0.13], fog: [0.0044, 0.0066, 0.0077] },
];

for (const p of PALETTE) p.form = [p.rock[0] * 0.95, p.rock[1] * 0.95, p.rock[2] * 0.95];

export const DARK = { amb: 0.045, lamp: 0.85, sky: 0.085, fog: 0.12 };

export interface Shade { r: number; g: number; b: number; fire: number }
export function makeShader(w: World) {
  const vis = new Map<number, number>();
  const trace = (li: number, x: number, y: number, z: number): number => {
    const l = w.lights[li];
    const dx = l.x - x, dy = l.y - y, dz = l.z - z, L = Math.hypot(dx, dy, dz);
    if (w.field(x, y, z) < -0.4) return -1;
    for (let t = 0.5; t < L - 0.8; ) {
      const f = w.field(x + (dx / L) * t, y + (dy / L) * t, z + (dz / L) * t);
      if (f < -0.2) return 0;
      t += Math.max(0.9, f * 0.8);
    }
    return 1;
  };
  const S = 2.2;
  const corner = (li: number, i: number, j: number, k: number) => {
    const key = li + 4096 * (i + 512 + 1024 * (j + 128 + 256 * (k + 512)));
    let v = vis.get(key);
    if (v === undefined) vis.set(key, (v = trace(li, i * S, j * S, k * S)));
    return v;
  };
  const visibility = (li: number, x: number, y: number, z: number) => {
    const fx = x / S, fy = y / S, fz = z / S, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz);
    let sum = 0, weight = 0;
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) {
      const wt = (a ? fx - i : 1 - fx + i) * (b ? fy - j : 1 - fy + j) * (c ? fz - k : 1 - fz + k);
      if (wt < 0.01) continue;
      const v = corner(li, i + a, j + b, k + c);
      if (v < 0) continue;
      sum += v * wt; weight += wt;
    }
    return weight > 0.02 ? sum / weight : 0;
  };
  let bins = new Map<number, number[]>(), count = -1;
  const near = (x: number, z: number) => {
    if (count !== w.lights.length) { bins = new Map(); count = w.lights.length; }
    const k = Math.floor(x / 16) * 100000 + Math.floor(z / 16);
    let l = bins.get(k);
    if (!l) {
      const cx = Math.floor(x / 16) * 16 + 8, cz = Math.floor(z / 16) * 16 + 8;
      bins.set(k, (l = w.lights.map((_, i) => i).filter((i) => Math.hypot(w.lights[i].x - cx, w.lights[i].z - cz) < w.lights[i].range + 12)));
    }
    return l;
  };
  return (x: number, y: number, z: number, nx: number, ny: number, nz: number, amb: C, ao: number): Shade => {
    const side = Math.max(0, nx * -0.55 + ny * 0.12 + nz * -0.62), under = Math.max(0, -ny);
    const k = ao * ao * ao * (0.2 + side * 1.9 + under * 0.62 + Math.max(0, ny) * 0.16) * DARK.amb;
    const out = { r: amb[0] * k, g: amb[1] * k, b: amb[2] * k, fire: 0 };
    for (const li of near(x, z)) {
      const l = w.lights[li];
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > l.range * l.range) continue;
      const d = Math.sqrt(d2) || 0.01, q = 1 - d2 / (l.range * l.range);
      const ndl = clamp(((dx * nx + dy * ny + dz * nz) / d) * 0.85 + 0.15, 0, 1);
      let v = ((q * q) / (1 + d2 * 0.11)) * ndl;
      if (v < 0.006) continue;
      if (l.kind !== "sky") v *= visibility(li, x + nx * 0.9, y + ny * 0.9, z + nz * 0.9);
      v *= (0.45 + 0.55 * ao) * (l.kind === "sky" ? DARK.sky : DARK.lamp);
      if (l.kind === "fire") out.fire += v * 1.6;
      else { out.r += l.r * v * 1.5; out.g += l.g * v * 1.5; out.b += l.b * v * 1.5; }
    }
    return out;
  };
}
export type Shader = ReturnType<typeof makeShader>;

export function ambientOcclusion(w: World, x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  const a = clamp(w.field(x + nx * 0.5, y + ny * 0.5, z + nz * 0.5) / 0.5, 0, 1);
  const b = clamp(w.field(x + nx * 1.6, y + ny * 1.6, z + nz * 1.6) / 1.6, 0, 1);
  const c = clamp(w.field(x + nx * 4.5, y + ny * 4.5, z + nz * 4.5) / 4.5, 0, 1);
  return 0.12 + 0.88 * (a * 0.3 + b * 0.36 + c * 0.34);
}
