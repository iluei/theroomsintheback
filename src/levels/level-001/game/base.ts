import { sign } from "../../../shared/objects/signs";
// M.E.G. Base Alpha (wiki "base-alpha"): four wings and five citizen sectors, 90 m square.
// Rare, and can appear more than once. The wiki puts it in Aquila; this placement is the game's own.
import * as THREE from "three";
import { C, E, N, SURF, hash01 } from "./core";

export const SIZE = 2 * N;
export const ROOMS = ["Exploration Wing", "Archive Wing", "Research Wing", "Anemoia Sector", "Administration Wing", "Crimson Sector", "River Sector", "Epiphany Sector", "Zephyr Sector"];
export interface Site { gi: number; gj: number }
export interface Furn { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; surf: number; tint: number[]; solid: boolean; take?: "almond" | "food"; shape?: Shape }
export type Shape = "soft" | "round" | "leg" | "almond" | "tin";

export const BASE_RARITY = 0.07;
const REGION = 7 * N;

export function baseNear(seed: number, gi: number, gj: number): Site | null {
  const ri = Math.floor(gi / REGION), rj = Math.floor(gj / REGION);
  if ((ri === 0 && rj === 0) || hash01(seed, 0xa1fa, ri, rj) >= BASE_RARITY) return null;
  return { gi: ri * REGION + 2 * N, gj: rj * REGION + 2 * N };
}

export function findSite(seed: number, gi = 0, gj = 0): Site | null {
  let best: Site | null = null, bd = Infinity;
  for (let r = 0; r < 30; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
    const b = Math.max(Math.abs(i), Math.abs(j)) === r ? baseNear(seed, gi + i * REGION, gj + j * REGION) : null;
    if (!b) continue;
    const dist = Math.hypot(b.gi + N - gi, b.gj + N - gj);
    if (dist < bd) { best = b; bd = dist; }
    if (bd < (r - 1) * REGION) return best;
  }
  return best;
}

export const inCells = (b: Site | null, gi: number, gj: number, pad = 0) =>
  !!b && gi >= b.gi - pad && gi < b.gi + SIZE + pad && gj >= b.gj - pad && gj < b.gj + SIZE + pad;

export function baseEdge(b: Site | null, axis: number, gi: number, gj: number): number | null {
  if (!b) return null;
  const line = axis === 0 ? gi - b.gi : gj - b.gj, along = axis === 0 ? gj - b.gj : gi - b.gi;
  if (line < 0 || line > SIZE || along < 0 || along >= SIZE) return null;
  const a = along % 20, door = a === 9 || a === 10;
  if (line === 0 || line === SIZE) return along >= 28 && along < 32 ? E.NONE : E.WALL;
  return line % 20 === 0 && !door ? E.WALL : E.NONE;
}

const WOOD = [1, 0.82, 0.6], OAK = [0.7, 0.52, 0.34], METAL = [0.65, 0.68, 0.72], DARK = [0.16, 0.16, 0.18], WHITE = [1.2, 1.2, 1.15];
const BLUE = [0.3, 0.42, 0.75], RED = [0.85, 0.3, 0.25], OLIVE = [0.5, 0.55, 0.32], SAND = [0.95, 0.82, 0.58], RUST = [0.75, 0.42, 0.25], GREEN = [0.45, 0.95, 0.35], YELLOW = [1.3, 1, 0.2], SCREEN = [0.4, 1, 1.3];

const MIX = [["office", "office", "storage", "lounge"], ["archive", "archive", "office", "storage"], ["farm", "office", "storage", "archive"],
  ["bunks", "bunks", "lounge", "canteen"], ["office", "canteen", "archive", "lounge"], ["gym", "canteen", "gym", "lounge"],
  ["farm", "farm", "bunks", "storage"], ["gym", "canteen", "bunks", "office"], ["farm", "farm", "lounge", "bunks"]];
export const quadKind = (b: Site, id: number, q: number) => id === 4 && q === 0 ? "admin" : MIX[id][(q + Math.floor(hash01(b.gi, 0x31, b.gj, id) * 4)) % 4];

export function furniture(b: Site | null, cx: number, cz: number): Furn[] {
  const out: Furn[] = [];
  if (!inCells(b, cx * N, cz * N, N)) return out;
  const X = b!.gi * C, Z = b!.gj * C, L = SIZE * C, CHUNK = N * C;
  const P = (x: number, z: number, w: number, d: number, y0: number, y1: number, tint: number[], surf: number = SURF.METAL, solid = false) => {
    if (Math.floor((X + x) / CHUNK) !== cx || Math.floor((Z + z) / CHUNK) !== cz) return;
    out.push({ x0: X + x - w / 2, x1: X + x + w / 2, z0: Z + z - d / 2, z1: Z + z + d / 2, y0, y1, tint, surf, solid });
  };
  const S = (shape: Shape, x: number, z: number, w: number, d: number, y0: number, y1: number, tint: number[], surf: number = SURF.METAL, solid = false) => {
    const n = out.length; P(x, z, w, d, y0, y1, tint, surf, solid); if (out.length > n) out[n].shape = shape;
  };
  const chair = (x: number, z: number, back: number) => {
    P(x, z, 0.56, 0.05, 0.05, 0.08, DARK); P(x, z, 0.05, 0.56, 0.052, 0.078, DARK);
    for (const [u, v] of [[-0.27, 0], [0.27, 0], [0, -0.27], [0, 0.27]]) S("round", x + u, z + v, 0.07, 0.07, 0.012, 0.055, DARK, SURF.RUBBER);
    S("round", x, z, 0.09, 0.09, 0.08, 0.3, DARK); S("round", x, z, 0.055, 0.055, 0.3, 0.44, METAL);
    S("soft", x, z, 0.5, 0.48, 0.44, 0.54, BLUE, SURF.CLOTH); S("soft", x, z + back * 0.24, 0.46, 0.1, 0.66, 1.1, BLUE, SURF.CLOTH);
    P(x, z + back * 0.27, 0.07, 0.04, 0.48, 0.72, DARK);
    for (const u of [-0.27, 0.27]) { P(x + u, z + back * 0.04, 0.035, 0.035, 0.5, 0.68, DARK); S("soft", x + u, z, 0.07, 0.3, 0.68, 0.72, DARK, SURF.RUBBER); }
  };
  const desk = (x: number, z: number) => {
    S("soft", x, z, 1.5, 0.75, 0.72, 0.77, WOOD, SURF.WOOD, true);
    for (const v of [-0.32, 0.32]) S("round", x - 0.7, z + v, 0.055, 0.055, 0, 0.72, METAL);
    P(x + 0.5, z, 0.4, 0.66, 0.06, 0.72, OAK, SURF.WOOD); for (const v of [-0.27, 0.27]) P(x + 0.5, z + v, 0.36, 0.08, 0, 0.06, DARK);
    for (let k = 0; k < 3; k++) { P(x + 0.5, z + 0.34, 0.36, 0.02, 0.09 + k * 0.21, 0.27 + k * 0.21, WOOD, SURF.PLANK); S("soft", x + 0.5, z + 0.36, 0.14, 0.025, 0.2 + k * 0.21, 0.225 + k * 0.21, METAL); }
    P(x, z - 0.69 + 0.35, 1.0, 0.02, 0.35, 0.68, OAK, SURF.PLANK);
    S("round", x, z - 0.22, 0.22, 0.22, 0.77, 0.785, DARK); S("round", x, z - 0.24, 0.05, 0.05, 0.785, 0.93, METAL);
    S("soft", x, z - 0.22, 0.64, 0.06, 0.88, 1.29, DARK); P(x, z - 0.186, 0.56, 0.01, 0.92, 1.25, SCREEN, SURF.NEON);
    S("soft", x - 0.06, z + 0.14, 0.44, 0.17, 0.77, 0.795, DARK);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 9; k++) P(x - 0.24 + k * 0.045, z + 0.095 + r * 0.045, 0.034, 0.032, 0.795, 0.803, WHITE, SURF.PLASTER);
    S("soft", x + 0.27, z + 0.15, 0.065, 0.1, 0.77, 0.8, DARK);
    S("round", x + 0.55, z + 0.18, 0.085, 0.085, 0.77, 0.87, RED, SURF.PLASTER);
    P(x + 0.54, z - 0.14, 0.22, 0.3, 0.77, 0.782, WHITE, SURF.PLASTER); P(x + 0.52, z - 0.12, 0.21, 0.29, 0.782, 0.792, SAND, SURF.PLASTER);
    S("round", x - 0.58, z - 0.2, 0.16, 0.16, 0.77, 0.79, DARK); S("round", x - 0.58, z - 0.2, 0.025, 0.025, 0.79, 1.1, METAL); S("soft", x - 0.53, z - 0.16, 0.2, 0.14, 1.08, 1.17, OLIVE);
    chair(x, z + 0.75, 1);
  };
  const shelf = (x: number, z: number) => {
    for (const u of [-1.012, 1.012]) for (const v of [-0.22, 0.22]) P(x + u, z + v, 0.05, 0.05, 0, 2.05, METAL);
    const before = out.length;
    P(x, z, 2.05, 0.5, 0.01, 0.08, OAK, SURF.PLANK, true);
    if (out.length > before) out[before].take = Math.round(x + z) % 2 ? "almond" : "food";
    [0.05, 0.55, 1.15, 1.75].forEach((y, r) => {
      if (r) P(x, z, 2.05, 0.5, y - 0.01, y + 0.03, OAK, SURF.PLANK);
      const kind = (r + Math.round(x)) % 4;
      for (let i = 0; i < 9; i++) {
        const u = x - 0.88 + i * 0.22;
        if (kind === 0) S("almond", u, z, 0.066, 0.066, y + 0.03, y + 0.182, WHITE, SURF.PLASTER);
        else if (kind === 1) for (let h = 0; h < 2; h++) { const b0 = y + 0.03 + h * 0.086; S("tin", u, z, 0.093, 0.093, b0, b0 + 0.085, WHITE, SURF.PLASTER); }
        else if (kind === 2) { const t = y + 0.2 + (i % 3) * 0.05; P(u, z, 0.19, 0.34, y + 0.03, t, i % 2 ? OLIVE : OAK, SURF.PLANK); P(u, z, 0.2, 0.35, t - 0.055, t - 0.04, DARK); P(u, z + 0.176, 0.09, 0.006, y + 0.07, y + 0.13, WHITE, SURF.PLASTER); }
        else if (i % 2) { P(u, z, 0.17, 0.26, y + 0.03, y + 0.18, WHITE, SURF.CLOTH); P(u, z + 0.132, 0.09, 0.006, y + 0.09, y + 0.12, RED, SURF.CLOTH); P(u, z + 0.133, 0.03, 0.006, y + 0.06, y + 0.15, RED, SURF.CLOTH); }
        else for (let h = 0; h < 3; h++) P(u, z, 0.18, 0.3, y + 0.03 + h * 0.06, y + 0.088 + h * 0.06, h % 2 ? RED : SAND, SURF.CLOTH);
      }
    });
  };
  const cabinet = (x: number, z: number) => {
    P(x, z, 0.7, 0.65, 0.07, 1.57, OLIVE, SURF.METAL, true); P(x, z, 0.64, 0.6, 0, 0.07, DARK); S("soft", x, z, 0.74, 0.69, 1.57, 1.62, METAL);
    for (let k = 0; k < 4; k++) {
      const y = 0.1 + k * 0.365; S("soft", x, z + 0.333, 0.62, 0.035, y, y + 0.34, OLIVE);
      for (const u of [-0.09, 0.09]) P(x + u, z + 0.362, 0.025, 0.025, y + 0.19, y + 0.22, METAL); S("soft", x, z + 0.383, 0.22, 0.025, y + 0.19, y + 0.22, METAL);
      P(x, z + 0.353, 0.16, 0.008, y + 0.25, y + 0.31, DARK); P(x, z + 0.358, 0.13, 0.006, y + 0.26, y + 0.3, WHITE, SURF.PLASTER);
    }
  };
  const bed = (x: number, z: number, t: number[]) => {
    P(x, z, 1.15, 2.15, 0.2, 0.35, OAK, SURF.PLANK, true);
    for (const u of [-0.545, 0.545]) for (const v of [-1.045, 1.045]) { const h = v < 0 ? 0.95 : 0.55; S("leg", x + u, z + v, 0.11, 0.11, 0, h, OAK, SURF.WOOD); S("round", x + u, z + v, 0.09, 0.09, h, h + 0.05, WOOD, SURF.WOOD); }
    S("soft", x, z - 1.05, 1.02, 0.06, 0.5, 0.88, OAK, SURF.PLANK); S("soft", x, z + 1.05, 1.02, 0.05, 0.32, 0.5, OAK, SURF.PLANK);
    S("soft", x, z, 1.07, 2.0, 0.33, 0.52, WHITE, SURF.CLOTH); S("soft", x, z - 0.72, 0.72, 0.42, 0.49, 0.65, WHITE, SURF.CLOTH);
    S("soft", x, z + 0.3, 1.13, 1.38, 0.46, 0.56, t, SURF.CLOTH); S("soft", x, z - 0.33, 1.14, 0.18, 0.52, 0.59, WHITE, SURF.CLOTH);
    const nx = x + 0.95, nz = z - 0.8;
    S("soft", nx, nz, 0.5, 0.5, 0.5, 0.55, WOOD, SURF.WOOD, true); P(nx, nz, 0.44, 0.44, 0.12, 0.5, OAK, SURF.WOOD); P(nx, nz + 0.225, 0.38, 0.015, 0.3, 0.46, WOOD, SURF.PLANK); S("round", nx, nz + 0.245, 0.035, 0.035, 0.37, 0.4, METAL);
    for (const u of [-0.19, 0.19]) for (const v of [-0.19, 0.19]) S("leg", nx + u, nz + v, 0.06, 0.06, 0, 0.12, OAK, SURF.WOOD);
    S("round", nx, nz, 0.14, 0.14, 0.55, 0.57, METAL); S("round", nx, nz, 0.03, 0.03, 0.57, 0.68, METAL); S("leg", nx, nz, 0.22, 0.22, 0.66, 0.82, YELLOW, SURF.NEON);
  };
  const planter = (x: number, z: number, tall: number) => {
    S("soft", x, z, 2.4, 0.9, 0.06, 0.45, OAK, SURF.PLANK, true); P(x, z, 2.2, 0.72, 0.45, 0.47, [0.45, 0.3, 0.2], SURF.SOIL);
    for (const u of [-1.14, 1.14]) for (const v of [-0.39, 0.39]) S("soft", x + u, z + v, 0.14, 0.14, 0, 0.5, WOOD, SURF.WOOD);
    for (const v of [-0.455, 0.455]) P(x, z + v, 2.14, 0.012, 0.25, 0.265, DARK);
    for (let i = 0; i < 7; i++) {
      const u = x - 0.95 + i * 0.32, h = 0.55 + ((i * 5) % 4) * tall, w = z + (i % 2 ? 0.14 : -0.14);
      S("round", u, w, 0.028, 0.028, 0.47, h + 0.1, GREEN, SURF.LEAF);
      for (let k = 0; k < 4; k++) { const y = 0.49 + (h - 0.45) * (k / 4), a = (i + k) * 1.7; S("soft", u + Math.cos(a) * 0.085, w + Math.sin(a) * 0.085, Math.abs(Math.cos(a)) * 0.1 + 0.07, Math.abs(Math.sin(a)) * 0.1 + 0.07, y, y + 0.022, GREEN, SURF.LEAF); }
      S("soft", u, w, 0.15, 0.15, h + 0.09, h + 0.125, GREEN, SURF.LEAF);
      if (i % 3 === 1) S("round", u + 0.04, w + 0.03, 0.055, 0.055, h - 0.07, h - 0.015, RED, SURF.PLASTER);
    }
  };
  const module: Record<string, (x: number, z: number) => void> = {
    office: (x, z) => { for (const u of [2, 5.8, 9.6]) for (const v of [1.8, 5.2, 8.6]) desk(x + u, z + v); },
    bunks: (x, z) => { for (const u of [1.2, 4, 6.8, 9.6]) for (const v of [2, 5.8, 9.6]) bed(x + u, z + v, (u + v) % 2 > 1 ? RED : OLIVE); },
    storage: (x, z) => { for (const u of [2, 5.8, 9.6]) for (const v of [1.6, 4.4, 7.2, 10]) shelf(x + u, z + v); },
    archive: (x, z) => { for (let u = 1.4; u < 11; u += 0.8) for (const v of [1.2, 4.2]) cabinet(x + u, z + v); for (const u of [2.5, 6, 9.5]) desk(x + u, z + 8); },
    farm: (x, z) => { for (const u of [1.8, 5.8, 9.8]) for (const v of [1.5, 3.8, 6.1, 8.4, 10.5]) planter(x + u, z + v, (u + v) % 2 > 1 ? 0.25 : 0.1); },
    canteen: (x, z) => {
      for (const u of [3, 8.6]) for (const v of [3.4, 7.6]) {
        S("soft", x + u, z + v, 3.2, 1.0, 0.72, 0.78, WOOD, SURF.PLANK, true); for (const k of [-1.4, 1.4]) {
          P(x + u + k, z + v, 0.14, 0.9, 0, 0.07, DARK); for (const c of [-0.38, 0.38]) S("leg", x + u + k, z + v + c, 0.11, 0.11, 0.07, 0.72, DARK);
        }
        for (const s of [-0.8, 0.8]) {
          S("soft", x + u, z + v + s, 2.9, 0.36, 0.43, 0.5, WOOD, SURF.PLANK);
          for (const k of [-1.2, 1.2]) { for (const c of [-0.11, 0.11]) S("round", x + u + k, z + v + s + c, 0.06, 0.06, 0, 0.43, DARK); P(x + u + k, z + v + s, 0.05, 0.2, 0.36, 0.43, DARK); }
          P(x + u, z + v + s, 2.34, 0.035, 0.14, 0.175, DARK);
        }
        for (const k of [-1, 0, 1]) { S("round", x + u + k, z + v, 0.26, 0.26, 0.78, 0.795, WHITE, SURF.PLASTER); S("round", x + u + k, z + v, 0.16, 0.16, 0.795, 0.83, RUST, SURF.PLASTER);
          S("round", x + u + k + 0.22, z + v + 0.12, 0.08, 0.08, 0.78, 0.89, METAL); P(x + u + k - 0.19, z + v, 0.025, 0.2, 0.78, 0.788, METAL); }
      }
      P(x + 5.8, z + 10.6, 9, 0.7, 0, 1.05, OAK, SURF.PLANK, true); for (let i = 0; i < 7; i++) { const a = x + 2 + i * 1.25, c = i % 2 ? METAL : RUST; S("round", a, z + 10.6, 0.34, 0.34, 1.05, 1.33, c); S("round", a, z + 10.6, 0.36, 0.36, 1.33, 1.355, METAL); S("round", a, z + 10.6, 0.07, 0.07, 1.355, 1.4, DARK); }
    },
    gym: (x, z) => {
      for (const u of [1.8, 4.6, 7.4]) {
        S("soft", x + u, z + 2, 0.9, 1.9, 0.05, 0.2, DARK, SURF.METAL, true);
        for (const k of [-0.38, 0.38]) for (const v of [1.15, 2.85]) S("round", x + u + k, z + v, 0.1, 0.1, 0, 0.05, METAL);
        S("soft", x + u, z + 2.12, 0.58, 1.55, 0.2, 0.222, [0.07, 0.07, 0.08], SURF.RUBBER);
        for (const k of [-0.37, 0.37]) S("soft", x + u + k, z + 2.12, 0.12, 1.55, 0.2, 0.235, METAL);
        S("soft", x + u, z + 1.2, 0.8, 0.22, 0.2, 0.36, DARK);
        for (const k of [-0.4, 0.4]) { S("round", x + u + k, z + 1.2, 0.07, 0.07, 0.2, 1.2, METAL); S("soft", x + u + k, z + 1.5, 0.055, 0.6, 1.0, 1.055, DARK, SURF.RUBBER); }
        S("soft", x + u, z + 1.2, 0.9, 0.12, 1.15, 1.34, DARK); P(x + u, z + 1.263, 0.34, 0.008, 1.19, 1.3, SCREEN, SURF.NEON);
        for (const k of [-0.3, 0.3]) S("round", x + u + k, z + 1.262, 0.05, 0.012, 1.22, 1.27, RED, SURF.PLASTER);
      }
      for (const u of [2.5, 6.5]) {
        S("soft", x + u, z + 6.5, 0.45, 1.5, 0.35, 0.49, RED, SURF.CLOTH, true); P(x + u, z + 6.5, 0.2, 1.1, 0, 0.35, METAL);
        for (const k of [-0.6, 0.6]) { P(x + u + k, z + 6, 0.08, 0.08, 0, 1.05, METAL); P(x + u + k * 1.35, z + 6, 0.1, 0.48, 0.82, 1.3, DARK); }
        P(x + u, z + 6, 1.9, 0.05, 1.04, 1.09, WHITE);
      }
      for (const v of [3, 6, 9]) { S("round", x + 10, z + v, 0.42, 0.42, 0.75, 1.95, RUST, SURF.RUBBER, true); for (const h of [0.95, 1.7]) S("round", x + 10, z + v, 0.44, 0.44, h, h + 0.05, DARK, SURF.RUBBER); P(x + 10, z + v, 0.04, 0.04, 1.95, 3.4, DARK); }
      P(x + 5, z + 10.4, 6, 0.5, 0.45, 0.52, METAL, SURF.METAL, true);
      for (const u of [-2.9, -1, 1, 2.9]) for (const v of [-0.2, 0.2]) P(x + 5 + u, z + 10.4 + v, 0.08, 0.08, 0, 0.45, METAL);
      for (let i = 0; i < 8; i++) {
        const u = x + 2.4 + i * 0.74, r = 0.09 + (i % 3) * 0.015;
        P(u, z + 10.4, 0.05, 0.3, 0.52 + r - 0.025, 0.52 + r + 0.025, WHITE);
        for (const v of [-0.16, 0.16]) S("soft", u, z + 10.4 + v, r * 2, 0.08, 0.52, 0.52 + r * 2, DARK);
      }
    },
    admin: (x, z) => {
      P(x + 5.8, z + 6.4, 6.4, 0.7, 0, 1.0, OAK, SURF.PLANK, true); S("soft", x + 5.8, z + 6.4, 6.6, 0.85, 1.0, 1.07, WOOD, SURF.WOOD);
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) S("soft", x + 3.15 + i * 1.06, z + 6.4 + s * 0.36, 0.86, 0.03, 0.16, 0.86, WOOD, SURF.PLANK);
      for (const u of [3.8, 5.8, 7.8]) { P(x + u, z + 6.3, 0.34, 0.26, 1.07, 1.09, WHITE, SURF.PLASTER); S("round", x + u + 0.45, z + 6.4, 0.09, 0.09, 1.07, 1.2, DARK); P(x + u + 0.45, z + 6.4, 0.012, 0.012, 1.2, 1.34, BLUE); chair(x + u, z + 5.2, -1); }
      for (let u = 1.4; u < 11; u += 0.8) cabinet(x + u, z + 1.2);
      for (const u of [2.5, 9]) desk(x + u, z + 3.4);
    },
    lounge: (x, z) => {
      for (const u of [3, 8.6]) for (const v of [3, 8.2]) {
        P(x + u, z + v, 3.6, 3, 0.012, 0.024, u > 5 === v > 5 ? RED : BLUE, SURF.CLOTH);
        for (const k of [-1, 1]) {
          const c = z + v + k * 1.2;
          S("soft", x + u, c, 2.2, 0.8, 0.14, 0.36, OLIVE, SURF.CLOTH, true); S("soft", x + u, c + k * 0.34, 2.2, 0.22, 0.34, 0.96, OLIVE, SURF.CLOTH);
          for (const a of [-0.63, 0, 0.63]) { S("soft", x + u + a, c - k * 0.06, 0.62, 0.62, 0.35, 0.5, OLIVE, SURF.CLOTH); S("soft", x + u + a, c + k * 0.18, 0.6, 0.17, 0.48, 0.9, OLIVE, SURF.CLOTH); }
          for (const a of [-1.06, 1.06]) { S("soft", x + u + a, c, 0.22, 0.82, 0.2, 0.66, OLIVE, SURF.CLOTH); for (const e of [-0.32, 0.32]) S("leg", x + u + a, c + e, 0.1, 0.1, 0.012, 0.15, DARK); }
          S("soft", x + u - 0.72, c + k * 0.04, 0.36, 0.14, 0.5, 0.8, RED, SURF.CLOTH); S("soft", x + u + 0.72, c + k * 0.04, 0.36, 0.14, 0.5, 0.8, SAND, SURF.CLOTH);
        }
        S("soft", x + u, z + v, 1.1, 0.7, 0.35, 0.42, WOOD, SURF.WOOD, true); P(x + u, z + v, 0.9, 0.5, 0.14, 0.17, OAK, SURF.PLANK); P(x + u - 0.25, z + v + 0.1, 0.22, 0.3, 0.42, 0.45, BLUE, SURF.PLASTER); S("round", x + u + 0.32, z + v - 0.12, 0.08, 0.08, 0.42, 0.52, WHITE, SURF.PLASTER);
        for (const a of [-0.48, 0.48]) for (const c of [-0.28, 0.28]) S("leg", x + u + a, z + v + c, 0.085, 0.085, 0.012, 0.35, OAK, SURF.WOOD); S("round", x + u, z + v, 0.16, 0.16, 0.42, 0.45, METAL); S("round", x + u, z + v, 0.03, 0.03, 0.45, 0.54, METAL); S("leg", x + u, z + v, 0.2, 0.2, 0.52, 0.68, YELLOW, SURF.NEON);
      }
      shelf(x + 5.8, z + 0.6);
    },
  };
  ROOMS.forEach((_, id) => {
    const ox = (id % 3) * 30, oz = Math.floor(id / 3) * 30;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) P(ox + 3.75 + i * 7.5, oz + 3.75 + j * 7.5, 7.5, 7.5, 0, 0.012, id > 2 && id !== 4 ? WOOD : [0.35, 0.42, 0.55], id > 2 && id !== 4 ? SURF.PLANK : SURF.CLOTH);
    for (let q = 0; q < 4; q++) {
      const x = ox + (q % 2 ? 16.7 : 1.7), z = oz + (q > 1 ? 16.7 : 1.7);
      const kind = quadKind(b!, id, q);
      module[kind](x, z);
      for (const alongZ of [true, false]) {
        const gap = 2 + hash01(b!.gi, 0x32, b!.gj, id, q * 2 + (alongZ ? 1 : 0)) * 6;
        const line = alongZ ? (q % 2 ? 16.6 : 13.4) + ox : (q > 1 ? 16.6 : 13.4) + oz, start = alongZ ? z : x;
        for (const [from, to] of [[0, gap], [gap + 2.2, 11.6]]) {
          const mid = start + (from + to) / 2, len = to - from, wall = id % 2 ? [0.9, 0.86, 0.74] : [0.72, 0.78, 0.7];
          P(alongZ ? line : mid, alongZ ? mid : line, alongZ ? 0.14 : len, alongZ ? len : 0.14, 0, 2.3, wall, SURF.PLASTER, true);
          P(alongZ ? line : mid, alongZ ? mid : line, alongZ ? 0.18 : len, alongZ ? len : 0.18, 2.3, 2.38, OAK, SURF.WOOD);
        }
      }
    }
  });
  for (let side = 0; side < 4; side++) {
    const O = (u: number, v: number, w: number, dp: number, y0: number, y1: number, t: number[], surf: number = SURF.METAL, solid = false) => {
      const flip = side % 2 ? L + v : -v;
      if (side < 2) P(u, flip, w, dp, y0, y1, t, surf, solid); else P(flip, u, dp, w, y0, y1, t, surf, solid);
    };
    const OS = (shape: Shape, ...a: Parameters<typeof O>) => { const n = out.length; O(...a); if (out.length > n) out[n].shape = shape; };
    for (let i = 0, u = 1; u < L - 1; u += 1.5, i++) {
      if (Math.abs(u - L / 2) < 4) continue;
      const h = 1.9 + ((i * 7) % 5) * 0.16, wood = i % 3 === 0;
      O(u, 0.35, 1.45, 0.08 + (i % 2) * 0.05, 0, h, wood ? WOOD : i % 3 === 1 ? RUST : METAL, wood ? SURF.PLANK : SURF.METAL, true);
      O(u - 0.7, 0.46, 0.14, 0.14, 0, h + 0.25, OAK, SURF.WOOD);
      O(u, 0.5, 1.5, 0.03, h + 0.14, h + 0.17, DARK);
      if (i % 8 === 4) { O(u, 0.405, 1.0, 0.03, 1.0, 1.5, YELLOW, SURF.PLASTER); O(u, 0.428, 0.7, 0.016, 1.18, 1.3, DARK); }
    }
    for (const s of [-1, 1]) {
      const g = L / 2 + s * 2.1;
      for (let r = 0; r < 4; r++) for (let k = 0; k < 4 - (r > 2 ? 1 : 0); k++) OS("soft", g + s * (k * 0.62 + (r % 2) * 0.3), 1.4, 0.6, 0.45, r * 0.22, r * 0.22 + 0.21, SAND, SURF.CLOTH, r === 0);
      for (let k = 0; k < 8; k++) O(g - s * 0.35, 0.4, 0.3, 0.3, k * 0.36, k * 0.36 + 0.36, k % 2 ? DARK : YELLOW, SURF.METAL, k === 0);
      O(g, 0.5, 0.5, 0.3, 2.885, 3.15, DARK); O(g, 0.66, 0.34, 0.03, 2.94, 3.11, WHITE, SURF.NEON);
      const c = g + s * 2.8;
      O(c, 0.4, 0.1, 0.1, 1.6, 2.72, DARK); O(c, 0.43, 0.22, 0.06, 2.58, 2.84, METAL); O(c, 0.55, 0.07, 0.2, 2.68, 2.74, DARK);
      O(c, 0.83, 0.24, 0.38, 2.6, 2.82, WHITE); O(c, 0.88, 0.3, 0.44, 2.82, 2.85, METAL);
      O(c, 1.045, 0.16, 0.05, 2.63, 2.79, DARK); O(c, 1.09, 0.11, 0.04, 2.655, 2.765, METAL); O(c, 1.125, 0.07, 0.03, 2.675, 2.745, SCREEN, SURF.NEON);
      O(c + 0.085, 1.035, 0.03, 0.02, 2.77, 2.8, RED, SURF.NEON);
      OS("round", g + s * 3.4, 1.3, 0.65, 0.65, 0, 1.0, s > 0 ? RUST : OLIVE, SURF.METAL, true);
    }
    for (const [n, u] of [[0, 20], [1, 70]]) {
      const yard = Math.floor(hash01(b!.gi, 0x41, b!.gj, side * 2 + n) * 4);
      for (const k of [-6, -2, 2, 6]) {
        if (yard === 0) {
          for (let h = 0; h < 5; h++) O(u + k, 6, 2.6 - h * 0.5, 2.4, h * 0.3, h * 0.3 + 0.3, k % 4 ? OLIVE : SAND, SURF.CLOTH, h === 0);
          O(u + k, 8, 0.5, 0.5, 0, 0.35, RUST, SURF.METAL, true); O(u + k, 8, 0.2, 0.2, 0.35, 0.6, YELLOW, SURF.NEON);
        } else if (yard === 1) {
          O(u + k, 6, 2.6, 1, 0, 0.95, OAK, SURF.PLANK, true); for (const p of [-1.25, 1.25]) O(u + k + p, 6.6, 0.1, 0.1, 0, 2.4, OAK, SURF.WOOD);
          O(u + k, 6.2, 2.8, 1.6, 2.4, 2.48, k % 4 ? RED : BLUE, SURF.CLOTH);
          for (let i = -2; i <= 2; i++) O(u + k + i * 0.45, 6, 0.3, 0.3, 0.95, 1.2, [SAND, GREEN, RUST][Math.abs(i)], SURF.CLOTH);
        } else if (yard === 2) {
          for (const v of [4, 6.5, 9]) { O(u + k, v, 3, 1.2, 0, 0.3, OAK, SURF.PLANK, true); for (let i = -4; i <= 4; i++) O(u + k + i * 0.32, v, 0.22, 0.22, 0.3, 0.55 + (i & 1) * 0.2, GREEN, SURF.LEAF); }
        } else {
          O(u + k, 6, 1.8, 1, 0, 1.1, k % 4 ? OLIVE : YELLOW, SURF.METAL, true); O(u + k + 0.6, 6, 0.15, 0.15, 1.1, 1.8, DARK);
          for (let i = 0; i < 3; i++) OS("round", u + k - 0.8 + i * 0.75, 8.2, 0.65, 0.65, 0, 1, i % 2 ? RUST : BLUE, SURF.METAL, true);
          O(u + k, 3.4, 0.07, 5, 0.012, 0.06, DARK, SURF.RUBBER);
        }
      }
    }
    O(L / 2, 0.4, 4.4, 0.2, 2.9, 3.05, OAK, SURF.WOOD);
    O(L / 2 + 8, 1.5, 1.4, 0.7, 0.74, 0.8, WOOD, SURF.PLANK, true); for (const u of [-0.62, 0.62]) O(L / 2 + 8 + u, 1.5, 0.08, 0.6, 0, 0.74, OAK, SURF.WOOD);
    O(L / 2 + 7.7, 1.5, 0.35, 0.2, 0.8, 1.02, OLIVE); O(L / 2 + 7.85, 1.5, 0.02, 0.02, 1.02, 1.5, DARK);
  }
  return out;
}

export function signs(b: Site): THREE.Group {
  const g = new THREE.Group();
  ROOMS.forEach((name, id) => {
    const plate = sign([name.toUpperCase()], 2.2, 0.45, "stencil");
    for (const [line, face] of [[0, 1], [20, -1]]) {
      const m = plate.clone();
      m.position.set((b.gi + (id % 3) * 20 + 10) * C, 2.6, (b.gj + Math.floor(id / 3) * 20 + line) * C + face * 0.16);
      m.rotation.y = face > 0 ? 0 : Math.PI;
      g.add(m);
    }
  });
  const banner = sign(["BASE ALPHA", "wanderers welcome. guns stay down"], 2.6, 0.85, "marker");
  const L = SIZE * C;
  [[L / 2 - 5, -0.75, Math.PI], [L / 2 + 5, L + 0.75, 0], [-0.75, L / 2 + 5, -Math.PI / 2], [L + 0.75, L / 2 - 5, Math.PI / 2]].forEach(([x, z, r]) => {
    const m = banner.clone(); m.position.set(b.gi * C + x, 1.7, b.gj * C + z); m.rotation.y = r; g.add(m);
  });
  return g;
}
