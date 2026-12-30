import { CH, FLOOR, RNG, WT, clamp, districtAt, hash01, hash32, smooth, vnoise } from "./core";
import { PROPS } from "../../../shared/objects/suburb-props";

export const S = 92;
export const T = 150;
export const SLOT = 25;
export const bend = (z: number) => 0.8 - Math.max(0, z - 10) ** 2 * 0.0028;

export interface Frame { ox: number; oz: number; y: number; xx: number; xz: number; zx: number; zz: number }
export const fx = (f: Frame, x: number, z: number) => f.ox + f.xx * x + f.zx * z;
export const fz = (f: Frame, x: number, z: number) => f.oz + f.xz * x + f.zz * z;
export const IDENT: Frame = { ox: 0, oz: 0, y: 0, xx: 1, xz: 0, zx: 0, zz: 1 };
export function sub(p: Frame, x: number, z: number, xx: number, xz: number, zx: number, zz: number, dy = 0): Frame {
  return {
    ox: fx(p, x, z), oz: fz(p, x, z), y: p.y + dy,
    xx: p.xx * xx + p.zx * xz, xz: p.xz * xx + p.zz * xz,
    zx: p.xx * zx + p.zx * zz, zz: p.xz * zx + p.zz * zz,
  };
}
export const toLocal = (f: Frame, x: number, z: number): [number, number] => {
  const dx = x - f.ox, dz = z - f.oz;
  return [dx * f.xx + dz * f.xz, dx * f.zx + dz * f.zz];
};

export type RoomKind = "hall" | "living" | "kitchen" | "dining" | "bed" | "bath" | "garage" | "study" | "landing";
export interface Room { k: RoomKind; f: number; u0: number; v0: number; u1: number; v1: number }
export interface Door { f: number; axis: "u" | "v"; c: number; at: number; w: number; kind: "inner" | "front" | "back" | "garage" }
export interface Plan { name: string; W: number; D: number; storeys: number; rooms: Room[]; doors: Door[]; stair?: [number, number, number, number]; porch: boolean; pitch: number; gable: boolean }

const R = (k: RoomKind, f: number, u0: number, v0: number, u1: number, v1: number): Room => ({ k, f, u0, v0, u1, v1 });
const DR = (axis: "u" | "v", c: number, at: number, f = 0, kind: Door["kind"] = "inner", w = 0.9): Door => ({ f, axis, c, at, w, kind });
const FRONT = (at: number) => DR("v", 0, at, 0, "front");
const BACK = (D: number, at: number) => DR("v", D, at, 0, "back");
const GAR = (at: number) => DR("v", 0, at, 0, "garage", 2.7);

export const PLANS: Plan[] = [
  { name: "cottage", W: 9, D: 8, storeys: 1, porch: true, pitch: 0.7, gable: false,
    rooms: [R("hall", 0, 3.6, 0, 5.4, 8), R("living", 0, 0, 0, 3.6, 4.6), R("kitchen", 0, 0, 4.6, 3.6, 8), R("bed", 0, 5.4, 0, 9, 4), R("bath", 0, 5.4, 4, 9, 6), R("study", 0, 5.4, 6, 9, 8)],
    doors: [FRONT(4.5), BACK(8, 4.5), DR("u", 3.6, 2.3), DR("u", 3.6, 6.3), DR("u", 5.4, 2), DR("u", 5.4, 5), DR("u", 5.4, 7)] },
  { name: "two-up", W: 8.8, D: 8.4, storeys: 2, porch: true, pitch: 0.65, gable: true, stair: [0.075, 2.0, 1.12, 5.6],
    rooms: [R("hall", 0, 0, 0, 2.5, 8.4), R("living", 0, 2.5, 0, 8.8, 4.4), R("dining", 0, 2.5, 4.4, 5.6, 8.4), R("kitchen", 0, 5.6, 4.4, 8.8, 8.4),
      R("landing", 1, 0, 0, 2.5, 8.4), R("bed", 1, 2.5, 0, 8.8, 3.6), R("bath", 1, 2.5, 3.6, 5.6, 5.8), R("study", 1, 5.6, 3.6, 8.8, 5.8), R("bed", 1, 2.5, 5.8, 8.8, 8.4)],
    doors: [FRONT(1.7), BACK(8.4, 7.2), DR("u", 2.5, 1.2), DR("u", 2.5, 6.8), DR("u", 5.6, 6.2), DR("u", 2.5, 1.2, 1), DR("u", 2.5, 4.7, 1), DR("u", 2.5, 7.1, 1), DR("u", 5.6, 4.7, 1)] },
  { name: "ranch", W: 12.2, D: 7.6, storeys: 1, porch: false, pitch: 0.45, gable: true,
    rooms: [R("living", 0, 0, 0, 4.4, 4.6), R("bed", 0, 0, 4.6, 4.4, 7.6), R("hall", 0, 4.4, 0, 6.2, 7.6), R("kitchen", 0, 6.2, 0, 8.6, 4.4), R("bath", 0, 6.2, 4.4, 8.6, 7.6), R("garage", 0, 8.6, 0, 12.2, 7.6)],
    doors: [FRONT(5.3), BACK(7.6, 5.3), GAR(10.4), DR("u", 4.4, 2.3), DR("u", 4.4, 6), DR("u", 6.2, 2.2), DR("u", 6.2, 5.8), DR("u", 8.6, 2.2)] },
  { name: "tall", W: 7.4, D: 9, storeys: 2, porch: true, pitch: 1.0, gable: false, stair: [0.075, 2.2, 1.12, 5.8],
    rooms: [R("hall", 0, 0, 0, 2.5, 9), R("living", 0, 2.5, 0, 7.4, 4.8), R("kitchen", 0, 2.5, 4.8, 7.4, 9),
      R("landing", 1, 0, 0, 2.5, 9), R("bed", 1, 2.5, 0, 7.4, 4.2), R("bath", 1, 2.5, 4.2, 7.4, 6.2), R("bed", 1, 2.5, 6.2, 7.4, 9)],
    doors: [FRONT(1.5), BACK(9, 4), DR("u", 2.5, 1.3), DR("u", 2.5, 7), DR("u", 2.5, 1.3, 1), DR("u", 2.5, 5.1, 1), DR("u", 2.5, 7.6, 1)] },
  { name: "farm-cottage", W: 10.4, D: 8.2, storeys: 1, porch: true, pitch: 0.8, gable: true,
    rooms: [R("living", 0, 0, 0, 5.6, 4.8), R("dining", 0, 5.6, 0, 10.4, 3.6), R("kitchen", 0, 5.6, 3.6, 10.4, 8.2), R("hall", 0, 3.6, 4.8, 5.6, 8.2), R("bed", 0, 0, 4.8, 3.6, 8.2)],
    doors: [FRONT(4.4), BACK(8.2, 4.6), DR("u", 5.6, 1.8), DR("v", 4.8, 4.6), DR("u", 3.6, 6.6), DR("u", 5.6, 6.6), DR("v", 3.6, 8)] },
  { name: "farmhouse", W: 10.6, D: 8.2, storeys: 2, porch: true, pitch: 0.6, gable: true, stair: [4.075, 2.2, 5.12, 5.8],
    rooms: [R("hall", 0, 4, 0, 6.6, 8.2), R("living", 0, 0, 0, 4, 8.2), R("dining", 0, 6.6, 0, 10.6, 4.1), R("kitchen", 0, 6.6, 4.1, 10.6, 8.2),
      R("landing", 1, 4, 0, 6.6, 8.2), R("bed", 1, 0, 0, 4, 4.8), R("bath", 1, 0, 4.8, 4, 8.2), R("bed", 1, 6.6, 0, 10.6, 4.1), R("bed", 1, 6.6, 4.1, 10.6, 8.2)],
    doors: [FRONT(5.3), BACK(8.2, 5.3), DR("u", 4, 1.2), DR("u", 4, 6.9), DR("u", 6.6, 2), DR("u", 6.6, 6.4), DR("u", 4, 1.2, 1), DR("u", 4, 6.9, 1), DR("u", 6.6, 2, 1), DR("u", 6.6, 6.4, 1)] },
  { name: "bungalow", W: 11.4, D: 9, storeys: 1, porch: true, pitch: 0.55, gable: false,
    rooms: [R("garage", 0, 0, 0, 3.7, 6.2), R("bath", 0, 0, 6.2, 3.7, 9), R("hall", 0, 3.7, 0, 5.6, 9), R("living", 0, 5.6, 0, 11.4, 5), R("bed", 0, 5.6, 5, 8.4, 9), R("kitchen", 0, 8.4, 5, 11.4, 9)],
    doors: [FRONT(4.65), BACK(9, 4.65), GAR(1.85), DR("u", 3.7, 4.8), DR("u", 3.7, 7.6), DR("u", 5.6, 2.2), DR("u", 5.6, 7.6), DR("v", 5, 9.6)] },
  { name: "attic", W: 8.4, D: 7.8, storeys: 2, porch: true, pitch: 0.95, gable: true, stair: [7.28, 2.0, 8.325, 5.6],
    rooms: [R("living", 0, 0, 0, 5.4, 4.2), R("kitchen", 0, 0, 4.2, 5.4, 7.8), R("hall", 0, 5.4, 0, 8.4, 7.8),
      R("landing", 1, 5.4, 0, 8.4, 7.8), R("bed", 1, 0, 0, 5.4, 4.2), R("study", 1, 0, 4.2, 5.4, 7.8)],
    doors: [FRONT(6.4), BACK(7.8, 6.2), DR("u", 5.4, 2.2), DR("u", 5.4, 6), DR("u", 5.4, 1.2, 1), DR("u", 5.4, 6.6, 1)] },
];

export type LotType = "plain" | "family" | "empty" | "twin" | "clipped" | "hill" | "door53" | "playground";
export interface Window { f: number; axis: "u" | "v"; c: number; at: number; w: number; sill: number; h: number }
export interface Furn { prop: string; frame: Frame; seed: number; f: number; room: number; rect: [number, number, number, number] }
export interface House {
  key: string; type: LotType; plan: Plan; frame: Frame; seed: number;
  wall: number; siding: "clap" | "shingle" | "brick"; trim: number; roof: number;
  windows: Window[]; furn: Furn[]; setback: number;
  wardrobes: { x: number; z: number; y: number; outX: number; outZ: number; yaw: number }[];
}
export interface Lot { key: string; type: LotType; i: number; k: number; side: number; zc: number; xf: number; house?: House; hill: boolean; axis: "ns" | "ew" }

export interface Lamp { x: number; z: number; y: number; hx: number; hz: number; hy: number; state: 0 | 1 | 2; phase: number; key: string }
export interface Tree { x: number; z: number; y: number; kind: 0 | 1 | 2 | 3; s: number; rot: number }
export interface Fence { axis: "x" | "z"; c: number; a: number; b: number; y: number; kind: "picket" | "chain" | "wire" | "hedge" }
export interface Path { x0: number; z0: number; x1: number; z1: number; kind: "stone" | "gravel"; hill: boolean }
export interface Placed { prop: string; frame: Frame; seed: number }
export interface Sign { x: number; z: number; face: number; kind: "arrow" | "plate" | "end"; n: number; dx?: number; dz?: number; turn?: -1 | 0 | 1 }
export interface Mark { x: number; z: number; dx: number; dz: number }
export interface ExitSite { to: number; x: number; z: number; y: number }
export interface Puddle { x: number; z: number; rx: number; rz: number; thin: boolean }
export interface ChunkData { cx: number; cz: number; lots: Lot[]; lamps: Lamp[]; trees: Tree[]; fences: Fence[]; paths: Path[]; props: Placed[]; signs: Sign[]; marks: Mark[]; puddles: Puddle[] }

const WALLS = [0x8d938c, 0x6f7d86, 0xa8a08a, 0x7a6a5c, 0x93958f, 0x687466, 0xa39a92, 0x5c6a78, 0x8a7060];
const BRICK = [0x8a4a38, 0x74443a, 0x93624a];
const ROOFS = [0x2a2c30, 0x33261f, 0x22302a, 0x3a2a2a];

export function reservedRects(p: Plan, f: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const d of p.doors) if (d.f === f && d.kind !== "garage") {
    const h = d.w / 2 + 0.12;
    out.push(d.axis === "u" ? [d.c - 1.0, d.at - h, d.c + 1.0, d.at + h] : [d.at - h, d.c - 1.0, d.at + h, d.c + 1.0]);
  }
  if (p.stair) { const [a, b, c, d] = p.stair; out.push([a - 0.05, b - (f ? 0.15 : 1.05), c + 0.12, d + (f ? 1.0 : 0.1)]); }
  return out;
}
const hit = (a: number[], b: number[]) => a[0] < b[2] - 1e-3 && a[2] > b[0] + 1e-3 && a[1] < b[3] - 1e-3 && a[3] > b[1] + 1e-3;

function walkable(r: Room, p: Plan, furniture: number[][]) {
  const blocks = p.stair ? [...furniture, p.stair] : furniture;
  const G = 0.16, x0 = r.u0 + WT / 2, z0 = r.v0 + WT / 2;
  const nx = Math.floor((r.u1 - r.u0 - WT) / G), nz = Math.floor((r.v1 - r.v0 - WT) / G);
  const rad = 0.37, free = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const u = x0 + (i + 0.5) * G, v = z0 + (j + 0.5) * G;
    free[j * nx + i] = blocks.some((b) => u > b[0] - rad && u < b[2] + rad && v > b[1] - rad && v < b[3] + rad) ? 0 : 1;
  }
  const pts: number[] = [];
  for (const d of p.doors) {
    if (d.f !== r.f || d.kind === "garage") continue;
    const line = d.axis === "u" ? [r.u0, r.u1] : [r.v0, r.v1], along = d.axis === "u" ? [r.v0, r.v1] : [r.u0, r.u1];
    if (d.at < along[0] || d.at > along[1] || (Math.abs(line[0] - d.c) > 0.01 && Math.abs(line[1] - d.c) > 0.01)) continue;
    const inward = Math.abs(line[0] - d.c) < 0.01 ? 0.45 : -0.45;
    const u = d.axis === "u" ? d.c + inward : d.at, v = d.axis === "u" ? d.at : d.c + inward;
    const i = clamp(Math.floor((u - x0) / G), 0, nx - 1), j = clamp(Math.floor((v - z0) / G), 0, nz - 1);
    pts.push(j * nx + i);
  }
  if (!pts.length) return true;
  if (pts.some((q) => !free[q])) return false;
  const seen = new Uint8Array(nx * nz), stack = [pts[0]]; seen[pts[0]] = 1;
  while (stack.length) {
    const q = stack.pop()!, i = q % nx;
    for (const n of [i > 0 ? q - 1 : -1, i < nx - 1 ? q + 1 : -1, q - nx, q + nx]) if (n >= 0 && n < nx * nz && free[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
  }
  if (!pts.every((q) => seen[q])) return false;
  return furniture.every((b) => {
    for (let q = 0; q < nx * nz; q++) if (seen[q]) {
      const u = x0 + ((q % nx) + 0.5) * G, v = z0 + (Math.floor(q / nx) + 0.5) * G;
      if (Math.hypot(u - clamp(u, b[0], b[2]), v - clamp(v, b[1], b[3])) < 0.65) return true;
    }
    return false;
  });
}

const WANTS: Record<RoomKind, string[]> = {
  living: ["sofa", "tv", "*coffee", "armchair", "bookshelf", "floorlamp"],
  kitchen: ["counter", "stove", "fridge", "hallTable"],
  dining: ["*dining", "dresser"],
  bed: ["bedD", "nightstand", "wardrobe", "dresser"],
  bath: ["bathtub", "toilet", "basin", "washer"],
  hall: ["hallTable", "shoes", "wardrobe"],
  garage: ["workbench", "shelves", "boxes", "washer"],
  study: ["bookshelf", "armchair", "boxes", "shelves", "floorlamp"],
  landing: ["bookshelf"],
};

function furnish(h: Omit<House, "furn" | "wardrobes">, rnd: RNG): Pick<House, "furn" | "wardrobes"> {
  const p = h.plan, furn: Furn[] = [], wardrobes: House["wardrobes"] = [];
  p.rooms.forEach((r, ri) => {
    const reserved = reservedRects(p, r.f), placed: number[][] = [];
    const iu0 = r.u0 + WT / 2 + 0.02, iv0 = r.v0 + WT / 2 + 0.02, iu1 = r.u1 - WT / 2 - 0.02, iv1 = r.v1 - WT / 2 - 0.02;
    for (let want of WANTS[r.k]) {
      const centre = want[0] === "*";
      if (centre) want = want.slice(1);
      if (r.k === "bed" && want === "bedD" && (r.u1 - r.u0) * (r.v1 - r.v0) < 12) want = "bedS";
      if (want === "dining") want = h.type === "twin" ? "diningPulled" : h.type === "family" ? "diningSet" : "dining";
      const def = PROPS[want], seed = hash32(h.seed, ri, want.length, want.charCodeAt(0));
      if (centre) {
        const along = iu1 - iu0 >= iv1 - iv0;
        const w = along ? def.w : def.d, d = along ? def.d : def.w, cu = (iu0 + iu1) / 2, cv = (iv0 + iv1) / 2;
        for (const [du, dv] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4], [0.8, 0], [-0.8, 0]]) {
          const rect: [number, number, number, number] = [cu + du - w / 2, cv + dv - d / 2, cu + du + w / 2, cv + dv + d / 2];
          if (rect[0] < iu0 + 0.3 || rect[2] > iu1 - 0.3 || rect[1] < iv0 + 0.3 || rect[3] > iv1 - 0.3) continue;
          if (placed.some((q) => hit(rect, q)) || reserved.some((q) => hit(rect, q)) || !walkable(r, p, [...placed, rect])) continue;
          const frame = along ? sub(h.frame, rect[0], rect[1], 1, 0, 0, 1, r.f * 2.75 + FLOOR) : sub(h.frame, rect[2], rect[1], 0, 1, -1, 0, r.f * 2.75 + FLOOR);
          placed.push(rect); furn.push({ prop: want, frame, seed, f: r.f, room: ri, rect });
          break;
        }
        continue;
      }
      const cands: { wall: number; t: number }[] = [];
      for (let wall = 0; wall < 4; wall++) {
        const len = wall < 2 ? iu1 - iu0 : iv1 - iv0;
        for (let t = 0; t <= len - def.w + 1e-6; t += 0.2) cands.push({ wall, t });
        if (len >= def.w) cands.push({ wall, t: len - def.w });
      }
      for (let n = cands.length - 1; n > 0; n--) { const m = rnd.int(0, n); [cands[n], cands[m]] = [cands[m], cands[n]]; }
      if (want === "nightstand") {
        const bed = furn.find((q) => q.room === ri && q.prop.startsWith("bed"));
        if (bed) { const bu = (bed.rect[0] + bed.rect[2]) / 2, bv = (bed.rect[1] + bed.rect[3]) / 2;
          const at = (c: { wall: number; t: number }) => { const u = c.wall < 2 ? iu0 + c.t : c.wall === 2 ? iu0 : iu1, v = c.wall < 2 ? (c.wall === 0 ? iv0 : iv1) : iv0 + c.t; return Math.hypot(u - bu, v - bv); };
          cands.sort((a, b) => at(a) - at(b)); }
      }
      for (const c of cands) {
        const { wall, t } = c;
        const rect: [number, number, number, number] =
          wall === 0 ? [iu0 + t, iv0, iu0 + t + def.w, iv0 + def.d] : wall === 1 ? [iu0 + t, iv1 - def.d, iu0 + t + def.w, iv1]
          : wall === 2 ? [iu0, iv0 + t, iu0 + def.d, iv0 + t + def.w] : [iu1 - def.d, iv0 + t, iu1, iv0 + t + def.w];
        if (rect[0] < iu0 - 1e-3 || rect[2] > iu1 + 1e-3 || rect[1] < iv0 - 1e-3 || rect[3] > iv1 + 1e-3) continue;
        if (placed.some((q) => hit(rect, q)) || reserved.some((q) => hit(rect, q))) continue;
        if (def.h > 0.95 && h.windows.some((w) => {
          if (w.f !== r.f) return false;
          const m = w.w / 2 + 0.13;
          return hit(rect, w.axis === "v" ? [w.at - m, w.c - 0.22, w.at + m, w.c + 0.22] : [w.c - 0.22, w.at - m, w.c + 0.22, w.at + m]);
        })) continue;
        if (!walkable(r, p, [...placed, rect])) continue;
        let front: number[] | null = null;
        if (want === "wardrobe") {
          front = wall === 0 ? [rect[0], rect[3], rect[2], rect[3] + 0.8] : wall === 1 ? [rect[0], rect[1] - 0.8, rect[2], rect[1]] : wall === 2 ? [rect[2], rect[1], rect[2] + 0.8, rect[3]] : [rect[0] - 0.8, rect[1], rect[0], rect[3]];
          const st = p.stair && [p.stair[0] - 0.1, p.stair[1] - 0.2, p.stair[2] + 0.15, p.stair[3] + 0.2];
          if (front[0] < iu0 || front[1] < iv0 || front[2] > iu1 || front[3] > iv1 || placed.some((q) => hit(front!, q)) || (st && hit(front, st))) continue;
        }
        const dy = r.f * 2.75 + FLOOR;
        const frame = wall === 0 ? sub(h.frame, rect[0], rect[1], 1, 0, 0, 1, dy) : wall === 1 ? sub(h.frame, rect[2], rect[3], -1, 0, 0, -1, dy)
          : wall === 2 ? sub(h.frame, rect[0], rect[3], 0, -1, 1, 0, dy) : sub(h.frame, rect[2], rect[1], 0, 1, -1, 0, dy);
        placed.push(rect); furn.push({ prop: want, frame, seed, f: r.f, room: ri, rect });
        if (front) reserved.push(front as [number, number, number, number]);
        if (want === "wardrobe") {
          const x = fx(frame, 0.6, 0.36), z = fz(frame, 0.6, 0.36);
          wardrobes.push({ x, z, y: frame.y, outX: fx(frame, 0.6, def.d + 0.45), outZ: fz(frame, 0.6, def.d + 0.45), yaw: Math.atan2(-frame.zx, -frame.zz) });
        }
        break;
      }
    }
  });
  return { furn, wardrobes };
}

function windowsFor(p: Plan, rnd: RNG): Window[] {
  const out: Window[] = [];
  for (const r of p.rooms) {
    const edges: ["u" | "v", number, number, number][] = [];
    if (r.u0 < 0.01) edges.push(["u", 0, r.v0, r.v1]);
    if (r.u1 > p.W - 0.01) edges.push(["u", p.W, r.v0, r.v1]);
    if (r.v0 < 0.01) edges.push(["v", 0, r.u0, r.u1]);
    if (r.v1 > p.D - 0.01) edges.push(["v", p.D, r.u0, r.u1]);
    if (r.k === "garage") continue;
    for (const [axis, c, a, b] of edges) {
      const len = b - a, small = r.k === "bath", w = small ? 0.7 : len > 4 && rnd.chance(0.5) ? 1.5 : 1.05;
      const n = len >= 5.4 ? 2 : len >= 1.6 ? 1 : 0;
      for (let i = 0; i < n; i++) {
        const at = a + (len * (i + 0.5)) / n;
        if (p.doors.some((d) => d.f === r.f && d.axis === axis && Math.abs(d.c - c) < 0.01 && Math.abs(d.at - at) < (d.w + w) / 2 + 0.25)) continue;
        if (p.stair) { const [su0, sv0, su1, sv1] = p.stair;
          if (axis === "u" && (Math.abs(c - su0) < 0.2 || Math.abs(c - su1) < 0.2) && at + w / 2 > sv0 - 0.1 && at - w / 2 < sv1 + 0.1) continue; }
        out.push({ f: r.f, axis, c, at, w, sill: small ? 1.45 : 0.9, h: small ? 0.65 : 1.25 });
      }
    }
  }
  return out;
}

export function makeHouse(key: string, type: LotType, planIndex: number, seed: number, origin: Frame, mirror: boolean, district: number, setback: number): House {
  const plan = PLANS[planIndex], rnd = new RNG(seed);
  const frame = mirror ? sub(origin, plan.W, 0, -1, 0, 0, 1) : origin;
  const brick = rnd.chance(district === 2 ? 0.1 : 0.24);
  const base = {
    key, type, plan, frame, seed, setback,
    wall: brick ? rnd.pick(BRICK) : rnd.pick(WALLS),
    siding: (brick ? "brick" : rnd.chance(district === 2 ? 0.6 : 0.25) ? "shingle" : "clap") as House["siding"],
    trim: rnd.pick([0xc9c8be, 0xb8bcb4, 0x9aa49a, 0x4a4038]),
    roof: rnd.pick(ROOFS),
    windows: windowsFor(plan, rnd),
  };
  const f = furnish(base, new RNG(seed ^ 0x5151));
  if (type === "clipped") {
    f.furn = f.furn.filter((it) => !(it.rect[2] > plan.W - 3.9 && it.rect[3] > 2.0 && it.rect[1] < 7.0));
    f.wardrobes = f.wardrobes.filter((w) => toLocal(frame, w.x, w.z)[0] < plan.W - 4.3);
  }
  return { ...base, ...f };
}

export class World {
  private lotCache = new Map<string, Lot | null>();
  private chunkCache = new Map<string, ChunkData>();
  readonly exits: ExitSite[];
  private z10: number; private z113: number; private z283: number; private k53: number;
  constructor(public seed: number) {
    const j = (n: number) => (hash01(seed, 900, n) - 0.5) * 16;
    this.z10 = -62 + j(1); this.z113 = 45 + j(2);
    this.z283 = Math.round((205 + j(3)) / SLOT) * SLOT + 12.5; this.k53 = -6;
    const play = this.lot(1, Math.floor(this.z283 / SLOT), -1)!;
    this.route = this.signRoute();
    const last = this.route[this.route.length - 1];
    this.exits = [
      { to: 10, x: this.X(2, this.z10) + 40, z: this.z10, y: 0 },
      { to: 11, x: last.x, z: last.z, y: 0 },
      { to: 113, x: this.X(-1, this.z113) - 150, z: this.z113, y: 0 },
      { to: 283, x: play.xf - 6.8, z: play.zc - 4.2, y: 0 },
    ];
    const l = this.lot(-1, this.k53, 1);
    if (l?.house) this.exits.push({ to: 53, x: fx(l.house.frame, l.house.plan.doors[0].at, 0), z: fz(l.house.frame, l.house.plan.doors[0].at, 0), y: 0 });
  }

  readonly route: Sign[];
  private signRoute(): Sign[] {
    const out: Sign[] = [];
    let i = 0, x = this.X(0, 0), z = 0;
    const put = (px: number, pz: number, dx: number, dz: number, turn: -1 | 0 | 1) =>
      out.push({ x: px - dz * 5, z: pz + dx * 5, face: 0, kind: "arrow", n: out.length, dx, dz, turn });
    const south = (to: number) => {
      const gaps = Math.ceil((z - to) / 95);
      for (let k = 1; k < gaps; k++) { const q = z + ((to - z) * k) / gaps; put(this.X(i, q), q, 0, -1, 0); }
      z = to;
    };
    put(this.X(0, -22), -22, 0, -1, 0); z = -22;
    let turns = 0, rested = true;
    for (let j = -2; j >= -5; j--) {
      const sides = [1, -1].filter((s) => this.segment(s > 0 ? i : i - 1, j) && Math.abs(i + s) <= 1);
      if (!sides.length || !rested || turns >= 2) { rested = true; continue; }
      const s = sides[Math.floor(hash01(this.seed, 901, j) * sides.length)];
      const zc = this.Z(j, i * S);
      south(zc + 8);
      put(this.X(i, zc + 8), zc + 8, 0, -1, s > 0 ? 1 : -1);
      i += s;
      const nx = this.X(i, this.Z(j, i * S)), corner = nx - s * 8;
      put(corner, this.Z(j, corner), s, 0, s > 0 ? -1 : 1);
      x = nx; z = this.Z(j, x); turns++; rested = false;
    }
    south(Math.min(z - 90, -470));
    put(this.X(i, z), z, 0, -1, 0);
    out[out.length - 1].kind = "end";
    for (const s of out) for (let k = 0; k < 24 && this.roadDist(s.x, s.z) < 4.4; k++) { s.x -= s.dx!; s.z -= s.dz!; }
    return out;
  }

  private wiggle(i: number, z: number) { return (vnoise(z / 130, i * 7 + 0.5, this.seed) - 0.5) * 22; }
  X(i: number, z: number): number {
    if (i !== 0) return i * S + this.wiggle(i, z);
    if (z < -20) return 0.85 + this.wiggle(0, z) * smooth(20, 80, -z) * 0.7;
    if (z <= 90) return bend(z) + 0.05;
    const t = Math.min(z - 90, 50);
    return bend(90) + 0.05 - 0.448 * t + (0.448 * t * t) / 100 + this.wiggle(0, z) * smooth(140, 220, z);
  }
  Z(j: number, x: number): number { return 112 + j * T + (vnoise(x / 110, j * 5 + 0.5, this.seed ^ 77) - 0.5) * 14; }
  segment(i: number, j: number) { return (((i + 2 * j) % 3) + 3) % 3 === 0 || hash01(this.seed, i, j, 31) < 0.3; }
  cul(i: number, j: number) { return !this.segment(i, j) && hash01(this.seed, i, j, 32) < 0.45 && !(i === 0 && j === -1) && !(i === -1 && j === 0); }
  culLen = 34;
  culRadius = 8.5;
  segSpan(i: number, j: number): [number, number] {
    const za = this.Z(j, i * S), zb = this.Z(j, (i + 1) * S);
    return [this.X(i, za), this.X(i + 1, zb)];
  }
  roadDist(x: number, z: number): number {
    const i = Math.round(x / S);
    let d = Math.min(Math.abs(x - this.X(i, z)), Math.abs(x - this.X(i - 1, z)), Math.abs(x - this.X(i + 1, z)));
    const j = Math.round((z - 112) / T), seg = Math.floor(x / S);
    for (let s = seg - 1; s <= seg + 1; s++) {
      if (this.segment(s, j)) { const [a, b] = this.segSpan(s, j); if (x >= a && x <= b) d = Math.min(d, Math.abs(z - this.Z(j, x))); }
      else if (this.cul(s, j)) {
        const cz = this.Z(j, s * S), a = this.X(s, cz), e = a + this.culLen;
        if (x >= a && x <= e) d = Math.min(d, Math.abs(z - cz));
        d = Math.min(d, Math.max(0, Math.hypot(x - e, z - cz) - (this.culRadius - 3.2)));
      }
    }
    return d;
  }
  thinAt(x: number, z: number): boolean {
    return this.puddlesNear(x, z).some((p) => p.thin && Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz) < 1);
  }
  private puddlesNear(x: number, z: number) { return this.chunk(Math.floor(x / CH), Math.floor(z / CH)).puddles; }

  private reservedAt(x: number, z: number, pad = 0): boolean {
    if (Math.abs(z - this.z10) < 18 + pad && x > this.X(2, this.z10) + 3 && x < this.X(2, this.z10) + 72 + pad) return true;
    if (Math.abs(z - this.z113) < 11 + pad && x < this.X(-1, this.z113) - 3 && x > this.X(-1, this.z113) - 185 - pad) return true;
    return false;
  }
  private nearCross(x: number, z: number, m: number) {
    const j = Math.round((z - 112) / T), i = Math.floor(x / S);
    for (let s = i - 1; s <= i + 1; s++) {
      if (this.segment(s, j)) { const [a, b] = this.segSpan(s, j); if (x >= a - 2 && x <= b + 2 && Math.abs(z - this.Z(j, x)) < m) return true; }
      else if (this.cul(s, j)) { const cz = this.Z(j, s * S), a = this.X(s, cz); if (x >= a - 2 && x <= a + this.culLen + this.culRadius && Math.abs(z - cz) < m + 3) return true; }
    }
    return false;
  }

  private hillSlot(i: number, k: number, s: number) {
    if (Math.abs(i * S) < 100 && Math.abs(k * SLOT) < 150) return false;
    if ((i === -1 && k === this.k53) || (i === 1 && Math.abs(k * SLOT - this.z283) < 40)) return false;
    return hash01(this.seed, i, k, s, 41) < 0.05;
  }
  lot(i: number, k: number, side: number): Lot | null {
    const key = `n${i},${k},${side}`;
    let l = this.lotCache.get(key);
    if (l === undefined) { l = this.makeNS(key, i, k, side); this.lotCache.set(key, l); }
    return l;
  }
  private makeNS(key: string, i: number, k: number, side: number): Lot | null {
    const zc = k * SLOT + 12.5 + (hash01(this.seed, i, k, side, 1) - 0.5) * 2;
    const xs = [-11, 0, 11].map((d) => this.X(i, zc + d));
    const xf = side > 0 ? Math.max(...xs) + 5.8 : Math.min(...xs) - 5.8;
    const arrival = i === 0 && zc > -6 && zc < 96;
    let type: LotType = "plain";
    const playground = i === 1 && side === -1 && k === Math.floor(this.z283 / SLOT);
    const door53 = i === -1 && side === 1 && k === this.k53;
    if (this.nearCross(this.X(i, zc) + side * 16, zc, 17) && !door53 && !playground) return null;
    for (const d of [-9, 0, 9]) if (this.reservedAt(xf + side * 2, zc + d, 2) || this.reservedAt(xf + side * 20, zc + d, 2)) return null;
    const room = Math.min(...[-11, 0, 11].map((d) => Math.abs(this.X(i + side, zc + d) - xf))) / 2 - 1;
    if (room < 17) return null;
    const hill = !arrival && !playground && !door53 && room > 36 && this.hillSlot(i, k, side);
    if (!hill && (this.hillSlot(i, k - 1, side) || this.hillSlot(i, k + 1, side))) return null;
    const dist = Math.hypot(xf, zc);
    const district = districtAt(xf, zc, this.seed);
    const r = hash01(this.seed, i, k, side, 2);
    const pair = Math.floor(k / 2);
    const twin = !arrival && !hill && hash01(this.seed, i, pair, side, 3) < 0.06;
    if (playground) return { key, type: "playground", i, k, side, zc, xf, hill: false, axis: "ns" };
    if (!arrival && !door53 && !hill && !twin && r < (district === 2 ? 0.45 : 0.2)) return null;
    if (hill) type = "hill"; else if (door53) type = "door53"; else if (twin) type = "twin";
    else if (dist > 500 && hash01(this.seed, i, k, side, 4) < 0.09 && room > 30) type = "clipped";
    else { const t = hash01(this.seed, i, k, side, 5); type = t < 0.22 ? "family" : t < 0.36 ? "empty" : "plain"; }
    const g = twin ? pair : k;
    let plan = hash32(this.seed, i, g, side, 6) % PLANS.length;
    const hs = hash32(this.seed, i, g, side, 7);
    let mirror = (hash32(this.seed, i, g, side, 8) & 1) === 1;
    if (type === "clipped") plan = 5;
    let setback = hill ? 16 : 3 + hash01(this.seed, i, g, side, 9) * 3;
    if (arrival) {
      if (side === 1 && k === 1) { plan = 1; setback = Math.max(3.1, bend(48) + 8 - xf); mirror = false; type = "plain"; }
      if (side === -1 && k === 1) { plan = 0; type = "family"; setback = 3; }
    }
    const P = PLANS[plan];
    if (setback + P.D > room - 1) setback = Math.max(3.1, room - 1 - P.D);
    if (setback + P.D > room - 0.5) return null;
    const front = xf + side * setback, y = hill ? 1.8 : 0;
    const origin: Frame = side > 0
      ? { ox: front, oz: zc - P.W / 2, y, xx: 0, xz: 1, zx: 1, zz: 0 }
      : { ox: front, oz: zc + P.W / 2, y, xx: 0, xz: -1, zx: -1, zz: 0 };
    const house = makeHouse(key, type, plan, hs, origin, mirror, district, setback);
    return { key, type, i, k, side, zc, xf, house, hill, axis: "ns" };
  }
  private ewLot(i: number, j: number, side: number): Lot | null {
    const key = `e${i},${j},${side}`;
    let l = this.lotCache.get(key);
    if (l !== undefined) return l;
    l = null;
    if (this.segment(i, j) && hash01(this.seed, i, j, side, 51) < 0.75) {
      const [a, b] = this.segSpan(i, j), cx = (a + b) / 2;
      const plan = hash32(this.seed, i, j, side, 52) % PLANS.length, P = PLANS[plan];
      const x0 = cx - P.W / 2;
      if (b - a - 70 >= P.W) {
        const zs = [-7, 0, 7].map((d) => this.Z(j, cx + d));
        const zf = side > 0 ? Math.max(...zs) + 5.8 : Math.min(...zs) - 5.8;
        if (!this.reservedAt(cx, zf + side * 12, 8)) {
          const setback = 4;
          const origin: Frame = side > 0
            ? { ox: x0, oz: zf + setback, y: 0, xx: 1, xz: 0, zx: 0, zz: 1 }
            : { ox: x0 + P.W, oz: zf - setback, y: 0, xx: -1, xz: 0, zx: 0, zz: -1 };
          const type: LotType = hash01(this.seed, i, j, side, 53) < 0.2 ? "family" : "plain";
          const house = makeHouse(key, type, plan, hash32(this.seed, i, j, side, 54), origin, false, districtAt(cx, zf, this.seed), setback);
          l = { key, type, i, k: j, side, zc: cx, xf: zf, house, hill: false, axis: "ew" };
        }
      }
    }
    this.lotCache.set(key, l);
    return l;
  }

  height(x: number, z: number): number {
    const i = Math.round(x / S), k = Math.floor(z / SLOT);
    for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) for (const s of [-1, 1]) {
      if (!this.hillSlot(a, b, s)) continue;
      const l = this.lot(a, b, s);
      if (!l?.hill) continue;
      const f = s * (x - l.xf), lat = Math.abs(z - l.zc);
      const h = smooth(1, 14, f) * (1 - smooth(29, 37, f)) * (1 - smooth(9, 12.4, lat));
      if (h > 0) return h * 1.8;
    }
    return 0;
  }

  chunk(cx: number, cz: number): ChunkData {
    const key = cx + "," + cz;
    let c = this.chunkCache.get(key);
    if (c) return c;
    c = { cx, cz, lots: [], lamps: [], trees: [], fences: [], paths: [], props: [], signs: [], marks: [], puddles: [] };
    this.chunkCache.set(key, c);
    if (this.chunkCache.size > 240) this.chunkCache.delete(this.chunkCache.keys().next().value!);
    const x0 = cx * CH, z0 = cz * CH, x1 = x0 + CH, z1 = z0 + CH;
    const inside = (x: number, z: number) => x >= x0 && x < x1 && z >= z0 && z < z1;
    const seed = this.seed;

    for (let i = Math.floor((x0 - 46) / S); i <= Math.ceil((x1 + 46) / S); i++)
      for (let k = Math.floor((z0 - 14) / SLOT); k <= Math.ceil(z1 / SLOT); k++)
        for (const side of [-1, 1]) {
          const l = this.lot(i, k, side);
          if (l && inside(l.xf + side * 12, l.zc)) { c.lots.push(l); this.dressLot(c, l); }
        }
    for (let j = Math.floor((z0 - 150) / T); j <= Math.ceil(z1 / T); j++)
      for (let i = Math.floor((x0 - S) / S); i <= Math.ceil(x1 / S); i++)
        for (const side of [-1, 1]) {
          const l = this.ewLot(i, j, side);
          if (l && inside(l.zc, l.xf + side * 8)) { c.lots.push(l); this.dressLot(c, l); }
        }

    for (const l of c.lots) if (l.hill) {
      const x = l.xf - l.side * 1.05, z = l.zc + 5.5;
      c.lamps.push({ x, z, y: 0, hx: x - l.side * 1.15, hz: z, hy: 5.92, state: 1, phase: z, key: `mh${l.key}` });
    }
    for (let j = Math.floor((z0 - 130) / T); j <= Math.ceil(z1 / T); j++)
      for (let i = Math.floor((x0 - S) / S); i <= Math.ceil(x1 / S); i++) {
        if (!this.cul(i, j)) continue;
        const cz = this.Z(j, i * S), x = this.X(i, cz) + this.culLen + 7.9, z = cz + this.culRadius + 0.95;
        if (inside(x, z) && !this.reservedAt(x, z, 1)) c.lamps.push({ x, z, y: 0, hx: x, hz: z - 1.15, hy: 5.92, state: 1, phase: x, key: `mc${i},${j}` });
      }
    for (let i = Math.floor((x0 - 8) / S); i <= Math.ceil((x1 + 8) / S); i++) {
      for (let n = Math.floor(z0 / 27) - 1; n <= Math.ceil(z1 / 27); n++) {
        const z = n * 27 + 11;
        if (i === 0 && z > -10 && z < 92) continue;
        const side = n % 2 ? 1 : -1, x = this.X(i, z) + side * 4.75;
        if (!inside(x, z) || this.nearCross(x, z, 6)) continue;
        const r = hash01(seed, i, n, 61);
        const state = ((n % 3) + 3) % 3 === 0 ? 1 : r < 0.14 ? 2 : r < 0.2 ? 1 : 0;
        c.lamps.push({ x, z, y: 0, hx: x - side * 1.15, hz: z, hy: 5.92, state: state as 0 | 1 | 2, phase: hash01(seed, i, n, 62) * 40, key: `l${i},${n}` });
      }
      if (i === 0) for (const [z, off] of [[15, 4.3], [38, 3.9], [68, 3.9]]) {
        const x = bend(z) + off;
        if (inside(x, z)) c.lamps.push({ x, z, y: 0, hx: x - 1.1, hz: z, hy: 5.92, state: 1, phase: z, key: "a" + z });
      }
    }
    for (let j = Math.floor((z0 - 20) / T); j <= Math.ceil((z1 + 20 - 112) / T); j++)
      for (let n = Math.floor(x0 / 34) - 1; n <= Math.ceil(x1 / 34); n++) {
        const x = n * 34 + 5, i = Math.floor(x / S);
        if (!this.segment(i, j)) continue;
        const [a, b] = this.segSpan(i, j);
        const side = n % 2 ? 1 : -1, z = this.Z(j, x) + side * 4.75;
        if (x < a + 9 || x > b - 9 || !inside(x, z)) continue;
        const r = hash01(seed, n, j, 63);
        const state = ((n % 3) + 3) % 3 === 1 ? 1 : r < 0.15 ? 2 : 0;
        c.lamps.push({ x, z, y: 0, hx: x, hz: z - side * 1.15, hy: 5.92, state: state as 0 | 1 | 2, phase: r * 40, key: `m${j},${n}` });
      }

    for (let i = Math.floor((x0 - 8) / S); i <= Math.ceil((x1 + 8) / S); i++)
      for (let n = Math.floor(z0 / 61); n <= Math.floor(z1 / 61); n++) {
        const z = n * 61 + 20 + hash01(seed, i, n, 64) * 20, x = this.X(i, z) - 4.15;
        if (inside(x, z) && districtAt(x, z, seed) === 1 && !this.nearCross(x, z, 7)) c.signs.push({ x, z, face: 0, kind: "plate", n });
      }
    this.scatterTrees(c, inside);
    this.scatterRoad(c, inside);
    this.exitFurniture(c, inside);
    return c;
  }

  private dressLot(c: ChunkData, l: Lot) {
    const rnd = new RNG(hash32(this.seed, l.i, l.k, l.side, l.axis === "ns" ? 71 : 72));
    const lf: Frame = l.axis === "ns"
      ? { ox: l.xf, oz: l.side > 0 ? l.zc - 12 : l.zc + 12, y: 0, xx: 0, xz: l.side, zx: l.side, zz: 0 }
      : { ox: l.side > 0 ? l.zc - 12 : l.zc + 12, oz: l.xf, y: 0, xx: l.side, xz: 0, zx: 0, zz: l.side };
    const put = (prop: string, u: number, v: number, turn = 0, seed = rnd.int(1, 1e9)) => {
      const d = PROPS[prop];
      const y = this.height(fx(lf, u + d.w / 2, v + d.d / 2), fz(lf, u + d.w / 2, v + d.d / 2));
      const f = turn ? sub(lf, u + d.d, v, 0, 1, -1, 0, y) : sub(lf, u, v, 1, 0, 0, 1, y);
      c.props.push({ prop, frame: f, seed });
    };
    const rect = (u0: number, v0: number, u1: number, v1: number): [number, number, number, number] => {
      const a = [fx(lf, u0, v0), fx(lf, u1, v1)], b = [fz(lf, u0, v0), fz(lf, u1, v1)];
      return [Math.min(...a), Math.min(...b), Math.max(...a), Math.max(...b)];
    };
    const path = (u0: number, v0: number, u1: number, v1: number, kind: "stone" | "gravel") => { const r = rect(u0, v0, u1, v1); c.paths.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3], kind, hill: l.hill }); };

    if (l.type === "playground") {
      path(11, -1.2, 13, 3, "gravel");
      put("swing", 3, 5); put("swing", 3, 9.5); put("bin", 8.8, 1.2);
      c.props.push({ prop: "tube", frame: sub(lf, 13, 6, 1, 0, 0, 1), seed: 1 });
      return;
    }
    const h = l.house!;
    const toLot = (hu: number, hv: number) => toLocal(lf, fx(h.frame, hu, hv), fz(h.frame, hu, hv));
    const P = h.plan, door = P.doors.find((d) => d.kind === "front")!, gar = P.doors.find((d) => d.kind === "garage");
    const [du, dv] = toLot(door.at, 0);
    const [ha] = toLot(0, 0), [hb] = toLot(P.W, 0);
    const u0 = Math.min(ha, hb), u1 = Math.max(ha, hb), back = dv + P.D;
    const porch = P.porch ? 1.9 : 0;
    path(du - 0.55, -1.25, du + 0.55, dv - porch - (porch ? 0.9 : 0.62), l.hill ? "gravel" : "stone");
    const gaps: [number, number][] = [[du - 0.85, du + 0.85]];
    if (gar) {
      const [gu] = toLot(gar.at, 0);
      path(gu - 1.35, -1.25, gu + 1.35, dv - 0.62, "gravel");
      gaps.push([gu - 1.6, gu + 1.6]);
      if (dv > 5.2 && l.type !== "clipped" && rnd.chance(0.5) && Math.abs(gu - du) > 2.6) put(rnd.chance(0.12) ? "carCrushed" : "car", gu - 0.92, dv - 5.0);
    } else {
      const side = u0 > 24 - u1 ? u0 - 3.4 : u1 + 0.6;
      if (side > 0.3 && side + 2.6 < 23.7 && !l.hill && l.type !== "clipped" && rnd.chance(0.55)) {
        path(side, -1.25, side + 2.7, dv + 4.4, "gravel");
        gaps.push([side - 0.25, side + 2.95]);
        if (rnd.chance(0.65)) put(rnd.chance(0.1) ? "carCrushed" : "car", side + 0.42, dv - 0.3);
      }
    }
    put("mailbox", du + 1.0, 0.25, 0);
    if (rnd.chance(0.5)) put("bin", du - 1.9, 0.4);
    const district = districtAt(l.axis === "ns" ? l.xf : l.zc, l.axis === "ns" ? l.zc : l.xf, this.seed);
    const kind: Fence["kind"] = district === 2 ? (rnd.chance(0.7) ? "wire" : "chain") : district === 0 ? rnd.pick(["picket", "hedge", "picket", "chain"] as const) : rnd.pick(["chain", "picket", "wire", "hedge"] as const);
    if (rnd.chance(0.72) || l.type === "twin") {
      gaps.sort((a, b) => a[0] - b[0]);
      let at = 0.4;
      for (const [a, b] of [...gaps, [23.6, 24] as [number, number]]) {
        if (a - at > 0.9) {
          const r = rect(at, 0, Math.min(a, 23.6), 0);
          c.fences.push(l.axis === "ns" ? { axis: "z", c: r[0], a: r[1], b: r[3], y: 0, kind } : { axis: "x", c: r[1], a: r[0], b: r[2], y: 0, kind });
        }
        at = Math.max(at, b);
      }
    }
    const room = l.axis === "ns" ? Math.min(...[-11, 0, 11].map((d) => Math.abs(this.X(l.i + l.side, l.zc + d) - l.xf))) / 2 - 1 : 27;
    if (back + 7 < Math.min(30, room) && !l.hill && l.type !== "empty" && rnd.chance(0.7)) {
      const bv = back + 2.3;
      const slots = [1.0, 6.4, 11.8, 17.2];
      const pool = ["swing", "shed", "washline", "patio", "barbecue", "vegbed"];
      for (const s of slots) if (rnd.chance(0.65)) {
        const pick = pool.splice(rnd.int(0, pool.length - 1), 1)[0];
        put(pick, s + rnd.range(0, 1), bv + rnd.range(0, 1.6));
      }
    }
    if (district === 3 && !l.hill && h.setback > 3.4) {
      const u = du < 12 ? du + 4.2 : du - 4.2, x = fx(lf, u, 1.9), z = fz(lf, u, 1.9);
      if (!c.paths.some((p) => x > p.x0 - 0.9 && x < p.x1 + 0.9 && z > p.z0 - 0.9 && z < p.z1 + 0.9)) c.trees.push({ x, z, y: 0, kind: 0, s: 0.62, rot: u });
    }
    if (h.type !== "twin" && Math.hypot(h.frame.ox, h.frame.oz) > 90 && rnd.chance(0.07)) { put("dust", du + 3, 1.0); c.props[c.props.length - 1].frame.y += 0.014; }
    else if (l.axis === "ns" && !l.hill && Math.hypot(h.frame.ox, h.frame.oz) > 120 && rnd.chance(0.012)) { put("burnedStrider", du + 2.2, -7.2); c.props[c.props.length - 1].frame.y = 0.052; }
    else if (l.axis === "ns" && Math.hypot(h.frame.ox, h.frame.oz) > 90 && rnd.chance(0.025)) { put("deadSwimmer", du + 1.9, -5.4); c.props[c.props.length - 1].frame.y = 0.047; }
  }

  private inLot(x: number, z: number): boolean {
    const i = Math.round(x / S), k = Math.floor(z / SLOT);
    for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) for (const s of [-1, 1]) {
      const l = this.lot(a, b, s);
      if (!l) continue;
      const f = s * (x - l.xf), lat = Math.abs(z - l.zc);
      if (f > -1.5 && lat < 13 && f < (l.hill ? 36 : l.house ? l.house.setback + l.house.plan.D + 8 : 20)) return true;
    }
    const j = Math.round((z - 112) / T), seg = Math.floor(x / S);
    for (let q = j - 1; q <= j + 1; q++) for (let n = seg - 1; n <= seg + 1; n++) for (const s of [-1, 1]) {
      const l = this.ewLot(n, q, s);
      if (l && Math.abs(x - l.zc) < 13 && s * (z - l.xf) > -1.5 && s * (z - l.xf) < 24) return true;
    }
    return false;
  }

  private scatterTrees(c: ChunkData, inside: (x: number, z: number) => boolean) {
    const G = 5.6, seed = this.seed;
    for (let a = Math.floor((c.cx * CH) / G); a <= Math.floor(((c.cx + 1) * CH) / G); a++)
      for (let b = Math.floor((c.cz * CH) / G); b <= Math.floor(((c.cz + 1) * CH) / G); b++) {
        const x = (a + hash01(seed, a, b, 81)) * G, z = (b + hash01(seed, a, b, 82)) * G;
        if (!inside(x, z)) continue;
        const road = this.roadDist(x, z);
        if (road < 7.4 || this.reservedAt(x, z, 1.5) || this.inLot(x, z)) continue;
        if (Math.abs(x) < 15 && z > -8 && z < 34) continue;
        const d = districtAt(x, z, seed), deep = smooth(10, 34, road);
        const clump = vnoise(x / 23, z / 23, seed + 5);
        const p = (d === 2 ? 0.62 : d === 1 ? 0.25 : 0.34) * (0.35 + deep) * (0.4 + clump * 1.2);
        const r = hash01(seed, a, b, 83);
        if (r > p) { if (r > 0.9 && road > 8) c.trees.push({ x, z, y: this.height(x, z), kind: 3, s: 0.7 + hash01(seed, a, b, 86), rot: hash01(seed, a, b, 87) * 6.3 }); continue; }
        const t = hash01(seed, a, b, 84);
        const mix = [[0.35, 0.8], [0.3, 0.55], [0.78, 0.82], [0.62, 0.8]][d];
        c.trees.push({ x, z, y: this.height(x, z), kind: t < mix[0] ? 0 : t < mix[1] ? 1 : 2, s: 0.8 + hash01(seed, a, b, 85) * 0.55, rot: hash01(seed, a, b, 87) * 6.3 });
      }
    for (const l of c.lamps) {
      if (!l.state || l.key[0] !== "l" || districtAt(l.x, l.z, seed) !== 2) continue;
      const side = Math.sign(l.x - l.hx) || 1;
      for (const [dx, dz, kind, s] of [[2.4, 3.2, 0, 0.75], [1.9, -3.6, 2, 1.05]] as const) {
        const x = l.x + side * dx, z = l.z + dz;
        if (!this.inLot(x, z) && !this.reservedAt(x, z, 1) && this.roadDist(x, z) > 5.6) c.trees.push({ x, z, y: this.height(x, z), kind, s, rot: z });
      }
    }
    for (const [x, z, kind, s] of [[bend(9) + 6, 9, 1, 1], [bend(13) - 5.2, 13, 1, 1.1], [bend(23) + 5.5, 23, 2, 1]] as const)
      if (inside(x, z)) c.trees.push({ x, z, y: 0, kind, s, rot: z });
  }

  private scatterRoad(c: ChunkData, inside: (x: number, z: number) => boolean) {
    const seed = this.seed;
    for (let i = Math.floor((c.cx * CH - 4) / S); i <= Math.ceil(((c.cx + 1) * CH + 4) / S); i++)
      for (let n = Math.floor((c.cz * CH) / 7); n <= Math.floor(((c.cz + 1) * CH) / 7); n++) {
        const r = hash01(seed, i, n, 91);
        if (r > 0.5) continue;
        const z = n * 7 + 1 + hash01(seed, i, n, 92) * 4;
        const gutter = r < 0.3, thin = !gutter && r < 0.34 && Math.hypot(i * S, z) > 45;
        const off = gutter ? (r < 0.15 ? -2.55 : 2.55) : (hash01(seed, i, n, 93) - 0.5) * 3.4;
        const x = this.X(i, z) + off;
        if (inside(x, z)) c.puddles.push({ x, z, rx: gutter ? 0.55 : thin ? 1.0 : 0.9, rz: gutter ? 1.9 : thin ? 1.2 : 1.1, thin });
      }
  }

  private exitFurniture(c: ChunkData, inside: (x: number, z: number) => boolean) {
    const x10 = this.X(2, this.z10);
    if (inside(x10 + 16, this.z10)) c.paths.push({ x0: x10 + 4.5, z0: this.z10 - 0.6, x1: x10 + 30, z1: this.z10 + 0.6, kind: "stone", hill: false });
    for (const sign of this.route) if (inside(sign.x, sign.z)) c.signs.push(sign);
    const marks: [number, number, number][] = [];
    for (let z = 118; z < this.z283 - 6; z += 17) marks.push([1, z, 1]);
    for (let z = -12; z > this.z10 + 6; z -= 13) marks.push([2, z, -1]);
    for (const [i, z, dz] of marks) { const x = this.X(i, z) + 1.4; if (inside(x, z)) c.marks.push({ x, z, dx: 0, dz }); }
    const mx = x10 + 2.2;
    if (inside(mx, this.z10)) c.marks.push({ x: mx, z: this.z10, dx: 1, dz: 0 });
    const dz = 99, dx = this.X(0, dz) - 1.0;
    if (inside(dx, dz)) c.props.push({ prop: "dust", frame: { ox: dx - 0.75, oz: dz - 0.75, y: 0.053, xx: 1, xz: 0, zx: 0, zz: 1 }, seed: hash32(this.seed, 4) });
    const play = this.exits.find((e) => e.to === 283)!;
    if (inside(play.x + 3.8, play.z - 1.3)) c.lamps.push({ x: play.x + 3.8, z: play.z - 1.3, y: 0, hx: play.x + 2.7, hz: play.z - 1.3, hy: 5.92, state: 1, phase: 3, key: "m-play" });
    for (let n = 0; n < 7; n++) {
      const x = this.X(-1, this.z113) - 16 - n * 27;
      if (inside(x, this.z113) && this.roadDist(x, this.z113) > 6.5) c.props.push({ prop: "pylon", frame: { ox: x, oz: this.z113, y: 0, xx: 1, xz: 0, zx: 0, zz: 1 }, seed: n });
    }
  }
}
