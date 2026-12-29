// Rooms behind unlocked doors. Each room lives in its own local space (0..64) and is swapped in by the engine.
import * as THREE from "three";
import { RNG, SURF } from "./core";
import type { V3 } from "./core";
import { GB } from "./mesher";
import type { BoxInst } from "./details";

export interface LightSrc { x: number; z: number; y: number; R: number; I: number; cool: boolean; em?: boolean }
type R4 = [number, number, number, number];
export interface RoomBuild {
  geo: THREE.BufferGeometry; lights: LightSrc[]; rects: R4[]; obstacles: R4[]; boxes: BoxInst[];
  spawn: [number, number, number]; door: [number, number, number, number];
  kind: string; isVoid: boolean; H: number; origin: [number, number]; tris: number; hum: [number, number] | null;
}
export const ROOM_SIZE = 64;
export function roomFree(rb: RoomBuild, x: number, z: number): boolean {
  let ok = false;
  for (const r of rb.rects) if (x > r[0] && x < r[2] && z > r[1] && z < r[3]) { ok = true; break; }
  if (!ok) return false;
  for (const o of rb.obstacles) if (x > o[0] && x < o[2] && z > o[1] && z < o[3]) return false;
  return true;
}

type Gap = { t0: number; t1: number };
function wall(gb: GB, ax: number, az: number, bx: number, bz: number, nx: number, nz: number, H: number, gaps: Gap[] = [], doorH = 2.1) {
  const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
  const P = (t: number, y: number): V3 => [ax + ux * t, y, az + uz * t];
  const sorted = [...gaps].sort((a, b) => a.t0 - b.t0);
  let t = 0;
  for (const g of sorted) {
    if (g.t0 > t) gb.quadN(P(t, 0), P(g.t0, 0), P(g.t0, H), P(t, H), nx, 0, nz);
    gb.quadN(P(g.t0, doorH), P(g.t1, doorH), P(g.t1, H), P(g.t0, H), nx, 0, nz);
    t = g.t1;
  }
  if (t < L) gb.quadN(P(t, 0), P(L, 0), P(L, H), P(t, H), nx, 0, nz);
}
function room(gb: GB, r: R4, H: number, floor: [number, V3, number], ceil: [number, V3, number], wl: [number, V3, number], gaps: Gap[][] = [[], [], [], []], skipCeil = false) {
  const [x0, z0, x1, z1] = r;
  gb.set(floor[0], floor[1], floor[2], 0, 0); gb.quadN([x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], 0, 1, 0);
  if (!skipCeil) { gb.set(ceil[0], ceil[1], ceil[2], 0, 0); gb.quadN([x0, H, z0], [x1, H, z0], [x1, H, z1], [x0, H, z1], 0, -1, 0); }
  gb.set(wl[0], wl[1], wl[2], H, 0);
  wall(gb, x0, z1, x1, z1, 0, -1, H, gaps[0]);
  wall(gb, x0, z0, x1, z0, 0, 1, H, gaps[1]);
  wall(gb, x0, z0, x0, z1, 1, 0, H, gaps[2]);
  wall(gb, x1, z0, x1, z1, -1, 0, H, gaps[3]);
}
function passage(gb: GB, r: R4, axis: 0 | 1, col: V3) {
  const [x0, z0, x1, z1] = r, h = 2.1;
  gb.set(SURF.TILE, col, 3, 0, 0);
  gb.quadN([x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], 0, 1, 0);
  gb.set(SURF.TILE, col, 4, 0, 0);
  gb.quadN([x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1], 0, -1, 0);
  gb.set(SURF.TILE, col, 2, 2.4, 0);
  if (axis === 0) { gb.quadN([x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0], 0, 0, 1); gb.quadN([x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1], 0, 0, -1); }
  else { gb.quadN([x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0], 1, 0, 0); gb.quadN([x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0], -1, 0, 0); }
}
function doorAlcove(gb: GB, x: number, zWall: number, dir: number, glow: number) {
  const w = 0.48, h = 2.1, dp = 0.3;
  const zin = zWall - dir * -dp;
  void zin;
  const zb = zWall + (-dir) * dp * -1;
  void zb;
  const away = -dir;
  const z2 = zWall + away * dp * -1 * -1;
  void z2;
  const zz = zWall + away * dp;
  gb.set(SURF.PAINT, [0.55, 0.55, 0.5], 0.6, 0, 0);
  const n = dir;
  gb.quadN([x - w, 0, zWall], [x - w, 0, zz], [x - w, h, zz], [x - w, h, zWall], 1, 0, 0);
  gb.quadN([x + w, 0, zWall], [x + w, 0, zz], [x + w, h, zz], [x + w, h, zWall], -1, 0, 0);
  gb.quadN([x - w, h, zWall], [x + w, h, zWall], [x + w, h, zz], [x - w, h, zz], 0, -1, 0);
  gb.quadN([x - w, 0, zWall], [x + w, 0, zWall], [x + w, 0, zz], [x - w, 0, zz], 0, 1, 0);
  gb.set(SURF.FIX, [1, 0.8, 0.55], glow, 5, 0);
  gb.quadN([x - w, 0, zz], [x + w, 0, zz], [x + w, h, zz], [x - w, h, zz], 0, 0, n);
  gb.set(SURF.PAINT, [0.6, 0.6, 0.55], 0.5, 0, 0);
  gb.ob(x - w - 0.03, h / 2, zWall + n * 0.02, 0.03, h / 2 + 0.03, 0.02, 0);
  gb.ob(x + w + 0.03, h / 2, zWall + n * 0.02, 0.03, h / 2 + 0.03, 0.02, 0);
  gb.ob(x, h + 0.03, zWall + n * 0.02, w + 0.06, 0.03, 0.02, 0);
  const lz = zWall + away * 0.025;
  gb.set(SURF.DOOR, [0.62, 0.6, 0.52], 1, 0, 0.4);
  gb.quadUV([x - w, 0, lz], [x + w, 0, lz], [x + w, h, lz], [x - w, h, lz], 0, 0, n);
  gb.set(SURF.STEEL, [0.2, 0.2, 0.2], 0.6, 0);
  gb.ob(x + w - 0.12, 1.04, lz + n * 0.04, 0.05, 0.015, 0.02, 0);
}
function tubeLight(gb: GB, lights: LightSrc[], x: number, z: number, H: number, cool = true, axisX = true, I = 1) {
  gb.set(SURF.STEEL, [0.4, 0.4, 0.4], 0.7, 0);
  gb.ob(x, H - 0.04, z, axisX ? 0.64 : 0.07, 0.03, axisX ? 0.07 : 0.64, 0);
  gb.set(SURF.FIX, cool ? [1, 0.95, 0.85] : [1, 0.82, 0.56], 1, 7, cool ? 1 : 0);
  gb.ob(x, H - 0.075, z, axisX ? 0.58 : 0.02, 0.016, axisX ? 0.02 : 0.58, 0);
  lights.push({ x, z, y: H - 0.1, R: 12, I, cool });
}
function shelf(gb: GB, rng: RNG, x: number, z: number, w: number, d: number, H: number, obs: R4[], boxes: BoxInst[], id: string, alongX: boolean) {
  const hw = alongX ? w / 2 : d / 2, hd = alongX ? d / 2 : w / 2;
  obs.push([x - hw, z - hd, x + hw, z + hd]);
  gb.set(SURF.STEEL, [0.3, 0.34, 0.36], 0.6, 0);
  for (const s of [-1, 1]) for (const e of [-1, 1]) gb.ob(x + (alongX ? s * (hw - 0.02) : e * (hw - 0.02)), H / 2, z + (alongX ? e * (hd - 0.02) : s * (hd - 0.02)), 0.02, H / 2, 0.02, 0);
  for (let l = 0; l < 4; l++) {
    const y = 0.15 + l * (H - 0.25) / 3.2;
    gb.set(SURF.STEEL, [0.28, 0.32, 0.34], 0.6, 0);
    gb.ob(x, y, z, hw, 0.012, hd, 0);
    let t = -(alongX ? hw : hd) + 0.3;
    const lim = (alongX ? hw : hd) - 0.25;
    while (t < lim) {
      const bw = rng.range(0.25, 0.45), bh = rng.range(0.2, 0.34);
      if (rng.next() < 0.78) {
        gb.set(SURF.CARD, [0.6, 0.48, 0.34], rng.next(), 0, 0);
        const px = x + (alongX ? t + bw / 2 : 0), pz = z + (alongX ? 0 : t + bw / 2);
        gb.ob(px, y + bh / 2 + 0.012, pz, alongX ? bw / 2 : hw - 0.08, bh / 2, alongX ? hd - 0.08 : bw / 2, 0);
        if (l === 1 && rng.next() < 0.14) boxes.push({ id: id + "s" + boxes.length, x: px, y: y + bh / 2, z: pz, loot: rng.next() < 0.5 ? "almond" : "food" });
      }
      t += bw + 0.05;
    }
  }
}
function pc(gb: GB, x: number, z: number, y: number, yaw: number) {
  gb.set(SURF.PAINT, [0.62, 0.6, 0.5], 0.5, 0, 0);
  gb.ob(x, y + 0.22, z, 0.2, 0.22, 0.2, yaw);
  gb.ob(x + Math.cos(yaw) * 0.0, y + 0.55, z, 0.2, 0.17, 0.18, yaw);
  gb.set(SURF.VOID, [1, 1, 1], 0, 0, 0);
  const fx = Math.sin(yaw) * 0.19, fz = Math.cos(yaw) * 0.19;
  gb.ob(x + fx, y + 0.56, z + fz, 0.15, 0.12, 0.01, yaw);
}

export function buildRoom(kind: string, seed: number): RoomBuild {
  const gb = new GB();
  const rng = new RNG(seed ^ 0x51ed);
  const lights: LightSrc[] = [], rects: R4[] = [], obs: R4[] = [], boxes: BoxInst[] = [];
  let spawn: [number, number, number] = [32, 32, 0], door: [number, number, number, number] = [32, 32, 0, -1];
  let H = 2.6, isVoid = false, hum: [number, number] | null = null;
  const WALL: [number, V3, number] = [SURF.TILE, [0.78, 0.77, 0.7], 2];
  const id = "r" + seed;
  if (kind === "plain") {
    const w = rng.range(4, 7), d = rng.range(4, 6.5), x0 = 32 - w / 2, z0 = 24, x1 = x0 + w, z1 = z0 + d;
    rects.push([x0, z0, x1, z1]);
    room(gb, [x0, z0, x1, z1], H, [SURF.TILE, [0.5, 0.5, 0.48], 3], [SURF.TILE, [0.8, 0.8, 0.76], 4], WALL, [[{ t0: 32 - 0.48 - x0, t1: 32 + 0.48 - x0 }], [], [], []]);
    doorAlcove(gb, 32, z1, -1, 0.5);
    door = [32, z1, 0, -1];
    spawn = [32, z1 - 1.4, 0];
    gb.set(SURF.CABLE, [0.1, 0.1, 0.1]);
    gb.sweep([[32 - 0.8, H, z0 + d / 2], [32 - 0.8, H - 0.5, z0 + d / 2]], 0.01, 5);
    gb.set(SURF.FIX, [1, 0.8, 0.55], 1, 11, 0); gb.disc([32 - 0.8, H - 0.62, z0 + d / 2], [0, 1, 0], 0.04, 0.1, 10);
    lights.push({ x: 32 - 0.8, z: z0 + d / 2, y: H - 0.5, R: 9, I: 0.9, cool: false });
    shelf(gb, rng, x0 + 0.33, z0 + d * 0.45, d * 0.5, 0.5, 2.0, obs, boxes, id + "p", false);
    shelf(gb, rng, x1 - w * 0.3, z0 + 0.33, w * 0.4, 0.5, 2.0, obs, boxes, id + "q", true);
    if (rng.next() < 0.5) { gb.set(SURF.STEEL, [0.3, 0.3, 0.3], 0.6, 0); gb.ob(x0 + 0.5, 0.22, z0 + 0.5, 0.2, 0.01, 0.2, 0.4); for (const [a, b] of [[-0.18, -0.18], [0.18, 0.18], [-0.18, 0.18], [0.18, -0.18]]) gb.ob(x0 + 0.5 + a, 0.11, z0 + 0.5 + b, 0.008, 0.11, 0.008, 0); }
  } else if (kind === "packing") {
    H = 7;
    const x0 = 16, z0 = 8, x1 = 42, z1 = 44;
    rects.push([x0, z0, x1, z1]);
    room(gb, [x0, z0, x1, z1], H, [SURF.TILE, [0.5, 0.5, 0.47], 3], [SURF.CONC, [0.55, 0.55, 0.52], 0.3], [SURF.CONC, [0.85, 0.83, 0.78], 0.6], [[{ t0: 29 - 0.48 - x0, t1: 29 + 0.48 - x0 }], [], [], []]);
    doorAlcove(gb, 29, z1, -1, 0.5);
    door = [29, z1, 0, -1]; spawn = [29, z1 - 1.6, 0];
    for (let cx = 0; cx < 3; cx++) for (let cz = 0; cz < 4; cz++) {
      const px = x0 + 5.5 + cx * 7.5, pz = z0 + 6 + cz * 8;
      obs.push([px - 0.4, pz - 0.4, px + 0.4, pz + 0.4]);
      gb.set(SURF.CONC, [0.8, 0.78, 0.72], 0.2, H, 0);
      gb.box(px - 0.4, 0, pz - 0.4, px + 0.4, H, pz + 0.4);
      gb.set(SURF.PAINT, [0.5, 0.4, 0.15], 0.5, 0, 0); gb.box(px - 0.41, 0, pz - 0.41, px + 0.41, 0.5, pz + 0.41);
      if (cz % 2 === 0) {
        gb.set(SURF.CABLE, [0.08, 0.08, 0.085]);
        gb.sweep([[px, H - 0.2, pz], [px, H - 3.6, pz]], 0.012, 5);
        gb.set(SURF.STEEL, [0.3, 0.32, 0.3], 0.6, 0); gb.disc([px, H - 3.9, pz], [0, 1, 0], 0.3, 0.14, 14);
        gb.set(SURF.FIX, [1, 0.88, 0.7], 1, 3 + cx, 0); gb.disc([px, H - 4.04, pz], [0, 1, 0], 0.22, 0.04, 14);
        lights.push({ x: px, z: pz + 3, y: 3, R: 16, I: 1.5, cool: cx === 1 && cz === 2 });
      }
    }
    for (let i = 0; i < 7; i++) {
      const px = rng.range(x0 + 2, x1 - 2), pz = rng.range(z0 + 3, z1 - 4);
      if (obs.some((o) => px > o[0] - 1 && px < o[2] + 1 && pz > o[1] - 1 && pz < o[3] + 1)) continue;
      obs.push([px - 0.6, pz - 0.5, px + 0.6, pz + 0.5]);
      gb.set(SURF.WOOD, [0.5, 0.4, 0.28], rng.next(), 0, 0);
      gb.box(px - 0.6, 0, pz - 0.5, px + 0.6, 0.14, pz + 0.5);
      if (rng.next() < 0.6) { gb.set(SURF.CARD, [0.6, 0.48, 0.34], rng.next(), 0, 0); gb.ob(px, 0.5, pz, 0.5, 0.36, 0.4, rng.range(-0.1, 0.1)); boxes.push({ id: id + "p" + i, x: px, y: 0.5, z: pz, loot: rng.next() < 0.3 ? "almond" : "" }); }
    }
    gb.set(SURF.STEEL, [0.4, 0.42, 0.4], 0.5, 0);
    gb.box(x0 + 6, 0, z0 + 0.02, x0 + 16, 4.5, z0 + 0.12);
  } else if (kind === "storage") {
    const A: R4 = [20, 30, 29, 38], B: R4 = [29.2, 28, 42, 40], C: R4 = [20, 20, 29, 29.8];
    rects.push(A, B, C);
    const gA: Gap[][] = [[{ t0: 24.5 - 0.48 - 20, t1: 24.5 + 0.48 - 20 }], [{ t0: 3, t1: 4 }], [], [{ t0: 3.2, t1: 4.4 }]];
    room(gb, A, H, [SURF.TILE, [0.5, 0.5, 0.48], 3], [SURF.TILE, [0.8, 0.8, 0.76], 4], WALL, gA);
    room(gb, B, H, [SURF.TILE, [0.5, 0.5, 0.48], 3], [SURF.TILE, [0.8, 0.8, 0.76], 4], WALL, [[], [], [{ t0: 5.2, t1: 6.4 }], []]);
    room(gb, C, H, [SURF.TILE, [0.5, 0.5, 0.48], 3], [SURF.TILE, [0.8, 0.8, 0.76], 4], WALL, [[{ t0: 3, t1: 4 }], [], [], []]);
    const pa: R4 = [29, 30 + 5.2 - 0.0, 29.2, 30 + 6.4]; void pa;
    const p1: R4 = [29, 33.2, 29.2, 34.4]; rects.push(p1); passage(gb, p1, 0, [0.5, 0.5, 0.48]);
    rects.push([23, 29.8, 24, 30]); passage(gb, [23, 29.8, 24, 30], 1 as 0 | 1, [0.5, 0.5, 0.48]);
    gb.set(SURF.TILE, [0.5, 0.5, 0.48], 3, 0, 0);
    doorAlcove(gb, 24.5, 38, -1, 0.5);
    door = [24.5, 38, 0, -1]; spawn = [24.5, 36.6, 0];
    tubeLight(gb, lights, 24.5, 34, H, false, true, 1); tubeLight(gb, lights, 35, 34, H, false, false, 0.9); tubeLight(gb, lights, 24.5, 24.5, H, true, true, 0.8);
    shelf(gb, rng, 21, 32.5, 3.2, 0.6, 2.2, obs, boxes, id + "a", true);
    shelf(gb, rng, 27, 33.2, 3.0, 0.6, 2.2, obs, boxes, id + "b", false);
    shelf(gb, rng, 32, 29.2, 2.8, 0.6, 2.2, obs, boxes, id + "c", true);
    shelf(gb, rng, 40.4, 34, 5, 0.6, 2.2, obs, boxes, id + "d", false);
    shelf(gb, rng, 22, 22, 3, 0.6, 2.2, obs, boxes, id + "e", true);
    for (let k = 0; k < 3; k++) {
      const tx = 32 + k * 2.6, tz = 38.4 - 0.7;
      obs.push([tx - 0.8, tz - 0.4, tx + 0.8, tz + 0.4]);
      gb.set(SURF.WOOD, [0.5, 0.4, 0.28], 0.4, 0, 0); gb.box(tx - 0.8, 0.72, tz - 0.4, tx + 0.8, 0.76, tz + 0.4);
      for (const [a, b] of [[-0.75, -0.35], [0.75, -0.35], [-0.75, 0.35], [0.75, 0.35]]) gb.box(tx + a - 0.025, 0, tz + b - 0.025, tx + a + 0.025, 0.72, tz + b + 0.025);
      pc(gb, tx - 0.35, tz, 0.76, 0.0 + Math.PI);
      if (k === 1) boxes.push({ id: id + "pc", x: tx + 0.4, y: 0.9, z: tz, loot: "food" });
      gb.set(SURF.CARD, [0.6, 0.48, 0.34], 0.5, 0, 0); gb.ob(tx + 0.4, 0.92, tz, 0.2, 0.16, 0.18, 0.2);
    }
    gb.set(SURF.CARD, [0.6, 0.5, 0.36], 0.3, 0, 0);
    for (let i = 0; i < 5; i++) { const bx = 22 + rng.range(0, 6), bz = 24 + rng.range(0, 4); if (obs.some((o) => bx > o[0] - 0.6 && bx < o[2] + 0.6 && bz > o[1] - 0.6 && bz < o[3] + 0.6)) continue; obs.push([bx - 0.3, bz - 0.3, bx + 0.3, bz + 0.3]); gb.set(SURF.CARD, [0.6, 0.5, 0.36], rng.next(), 0, 0); gb.ob(bx, 0.3, bz, 0.3, 0.3, 0.3, rng.range(0, 1)); boxes.push({ id: id + "c" + i, x: bx, y: 0.4, z: bz, loot: rng.next() < 0.35 ? "almond" : "" }); }
  } else if (kind === "office") {
    const x0 = 24, z0 = 22, x1 = 42, z1 = 36, cw = 2.2;
    rects.push([x0, z0, x1, z0 + cw], [x0, z1 - cw, x1, z1], [x0, z0 + cw, x0 + cw, z1 - cw], [x1 - cw, z0 + cw, x1, z1 - cw]);
    const carpet: [number, V3, number] = [SURF.TILE, [0.36, 0.38, 0.36], 0];
    const ceil: [number, V3, number] = [SURF.TILE, [0.85, 0.85, 0.8], 1];
    gb.set(SURF.TILE, carpet[1], 0, 0, 0);
    for (const r of rects) gb.quadN([r[0], 0, r[1]], [r[2], 0, r[1]], [r[2], 0, r[3]], [r[0], 0, r[3]], 0, 1, 0);
    gb.set(SURF.TILE, ceil[1], 1, 0, 0);
    for (const r of rects) gb.quadN([r[0], H, r[1]], [r[2], H, r[1]], [r[2], H, r[3]], [r[0], H, r[3]], 0, -1, 0);
    gb.set(SURF.TILE, [0.8, 0.79, 0.72], 2, H, 0);
    wall(gb, x0, z1, x1, z1, 0, -1, H, [{ t0: 30 - 0.48 - x0, t1: 30 + 0.48 - x0 }]); wall(gb, x0, z0, x1, z0, 0, 1, H);
    wall(gb, x0, z0, x0, z1, 1, 0, H); wall(gb, x1, z0, x1, z1, -1, 0, H);
    const ix0 = x0 + cw, ix1 = x1 - cw, iz0 = z0 + cw, iz1 = z1 - cw;
    obs.push([ix0, iz0, ix1, iz1]);
    wall(gb, ix0, iz0, ix1, iz0, 0, -1, H); wall(gb, ix0, iz1, ix1, iz1, 0, 1, H); wall(gb, ix0, iz0, ix0, iz1, -1, 0, H); wall(gb, ix1, iz0, ix1, iz1, 1, 0, H);
    for (let i = 0; i < 7; i++) {
      const dx = ix0 + 1.5 + i * 1.9;
      gb.set(SURF.WOOD, [0.34, 0.26, 0.18], 0.6, 0, 0);
      if (dx < ix1 - 1) { gb.ob(dx, 1.02, iz0 - 0.03, 0.46, 1.02, 0.03, 0); gb.ob(dx, 1.02, iz1 + 0.03, 0.46, 1.02, 0.03, 0); }
    }
    doorAlcove(gb, 30, z1, -1, 0.5);
    door = [30, z1, 0, -1]; spawn = [30, z1 - 1.3, 0];
    for (let i = 0; i < 5; i++) tubeLight(gb, lights, x0 + 2.5 + i * 3.6, z0 + cw / 2, H, i === 2, true, 0.95);
    for (let i = 0; i < 5; i++) tubeLight(gb, lights, x0 + 2.5 + i * 3.6, z1 - cw / 2, H, false, true, 0.95);
    tubeLight(gb, lights, x0 + cw / 2, (z0 + z1) / 2, H, false, false, 0.9); tubeLight(gb, lights, x1 - cw / 2, (z0 + z1) / 2, H, false, false, 0.9);
    void H;
  } else {
    isVoid = true; H = 3;
    rects.push([4, 4, 60, 60]);
    const ox = 32, oz = 56;
    gb.set(SURF.TILE, [0.5, 0.5, 0.48], 3, 0, 0);
    gb.aoFn = (x, _y, z) => { const d = Math.hypot(x - ox, z - oz); return Math.max(0, 1 - d / 13) ** 1.5; };
    const N = 28, s = 56 / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = 4 + i * s, b = 4 + j * s; gb.quadN([a, 0, b], [a + s, 0, b], [a + s, 0, b + s], [a, 0, b + s], 0, 1, 0); }
    gb.aoFn = null;
    gb.set(SURF.PAINT, [0.6, 0.6, 0.55], 0.5, 0, 0);
    gb.ob(ox - 0.52, 1.1, oz, 0.05, 1.1, 0.1, 0); gb.ob(ox + 0.52, 1.1, oz, 0.05, 1.1, 0.1, 0); gb.ob(ox, 2.2, oz, 0.6, 0.06, 0.1, 0);
    gb.set(SURF.FIX, [1, 0.8, 0.55], 0.6, 5, 0);
    gb.quadN([ox - 0.47, 0, oz + 0.02], [ox + 0.47, 0, oz + 0.02], [ox + 0.47, 2.15, oz + 0.02], [ox - 0.47, 2.15, oz + 0.02], 0, 0, 1);
    gb.quadN([ox - 0.47, 0, oz - 0.02], [ox + 0.47, 0, oz - 0.02], [ox + 0.47, 2.15, oz - 0.02], [ox - 0.47, 2.15, oz - 0.02], 0, 0, -1);
    gb.set(SURF.DOOR, [0.62, 0.6, 0.52], 1, 0, 0.4);
    gb.quadUV([ox - 0.47, 0.02, oz - 0.1], [ox - 0.92, 0.02, oz - 0.88], [ox - 0.92, 2.1, oz - 0.88], [ox - 0.47, 2.1, oz - 0.1], 0.87, 0, -0.5);
    gb.quadUV([ox - 0.93, 0.02, oz - 0.875], [ox - 0.48, 0.02, oz - 0.095], [ox - 0.48, 2.1, oz - 0.095], [ox - 0.93, 2.1, oz - 0.875], -0.87, 0, 0.5);
    lights.push({ x: ox, z: oz - 0.6, y: 1.2, R: 13, I: 1.1, cool: false });
    door = [ox, oz, 0, -1]; spawn = [ox, oz - 1.5, 0]; hum = [ox, oz];
  }
  if (!isVoid) hum = null;
  return { geo: gb.geometry(), lights, rects, obstacles: obs, boxes, spawn, door, kind, isVoid, H, origin: [0, 0], tris: gb.idx.length / 3, hum };
}
