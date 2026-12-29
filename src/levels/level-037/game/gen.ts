// The layout graph. Rooms are nodes (one per 40 m cell), passages are edges. Everything is a pure function
// of (seed, position): exploration order can never change it.
//
// No twins: cells are coloured in 8x8 blocks in four passes. A block only looks at blocks of an earlier pass
// (and its own earlier cells); blocks of the same pass are at least 8 cells apart. So no two cells within
// Manhattan distance 5 (which covers 5 doorways and 60 m) can ever be given the same room.
import { CELL, hash01, hash32 } from "./core";
import { ROOMS } from "./rooms";
import { type Door, type RoomDef } from "./room";
import { TRANSITIONS } from "./transitions";

export const BLOCK = 8, RADIUS = 5;
export const HALL = -2, EXIT = -3, JUNCTION = -1;

export interface Exit { i: number; j: number; to: 130 | 43 | 233; dir: "north" | "east" | "south" | "west"; x: number; z: number }
export interface Node { i: number; j: number; type: number; variant: number; cx: number; cz: number }

export class Gen {
  private blocks = new Map<string, Int16Array>();
  exits: Exit[] = [];
  private exitMap = new Map<string, Exit>();
  fallbacks = 0;
  constructor(public seed: number, public hallDef?: RoomDef) { this.placeExits(); }

  hallOrigin(i: number, j: number): [number, number] | null {
    const bx = Math.floor(i / BLOCK), bz = Math.floor(j / BLOCK), x = i - bx * BLOCK, z = j - bz * BLOCK;
    if (x < 3 || x > 4 || z < 3 || z > 4) return null;
    const near = bx >= -1 && bx <= 0 && bz >= -1 && bz <= 0;
    if (hash01(this.seed, 900, bx, bz) >= (near ? 0.3 : 0.22)) return null;
    return [bx * BLOCK + 3, bz * BLOCK + 3];
  }

  private placeExits() {
    const dirs = [["north", 0, -1], ["east", 1, 0], ["south", 0, 1], ["west", -1, 0]] as const;
    const first = hash32(this.seed, 801) % 4;
    dirs.forEach(([dir, dx, dz], n) => {
      const to = ([130, 43, 233, 130] as const)[(n + first) % 4];
      for (let tries = 0; tries < 80; tries++) {
        const far = 4 + (hash32(this.seed, 802, n, tries) % 4), side = (hash32(this.seed, 803, n, tries) % 5) - 2;
        const i = dx * far + (dx ? 0 : side), j = dz * far + (dz ? 0 : side);
        const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, d = Math.hypot(x, z);
        if (d < 150 || d > 350 || this.hallOrigin(i, j)) continue;
        if (this.exits.some((e) => Math.hypot(e.x - x, e.z - z) < 180)) continue;
        const e: Exit = { i, j, to, dir, x, z };
        this.exits.push(e); this.exitMap.set(i + "," + j, e);
        break;
      }
    });
  }
  exitAt(i: number, j: number) { return this.exitMap.get(i + "," + j); }

  open(i: number, j: number, dir: 0 | 1): boolean {
    const ci = dir === 0 ? i + 1 : i, cj = dir === 1 ? j + 1 : j;
    const tree = hash32(this.seed, 700, ci, cj) & 1;
    const h = this.hallOrigin(i, j), h2 = this.hallOrigin(ci, cj);
    if (h && h2 && h[0] === h2[0] && h[1] === h2[1]) return false;
    return tree === dir || hash01(this.seed, 701, ci, cj) < 0.32;
  }
  doorType(i: number, j: number, dir: 0 | 1) { const h = hash32(this.seed, 702, i, j, dir);
    return h % 3;
  }
  passage(i: number, j: number, dir: 0 | 1) { return { type: hash32(this.seed, 703, i, j, dir) % TRANSITIONS.length, shape: hash32(this.seed, 704, i, j, dir) % 3 }; }

  private attrs(t: number): RoomDef | null { return t >= 0 ? ROOMS[t] : t === HALL ? this.hallDef ?? null : null; }
  private fits(a: RoomDef, b: RoomDef) {
    if (a.kind === b.kind) return false;
    return (a.scale !== b.scale ? 1 : 0) + (a.depth !== b.depth ? 1 : 0) + (a.light !== b.light ? 1 : 0) + (a.ceil !== b.ceil ? 1 : 0) >= 2;
  }
  private fixed(i: number, j: number): number | null {
    if (this.hallOrigin(i, j)) return HALL;
    if (this.exitMap.has(i + "," + j)) return EXIT;
    return null;
  }
  private block(bx: number, bz: number): Int16Array {
    const key = bx + "," + bz;
    let b = this.blocks.get(key);
    if (b) return b;
    b = new Int16Array(BLOCK * BLOCK).fill(-9);
    const pass = (x: number, z: number) => (x & 1) + 2 * (z & 1), mine = pass(bx, bz);
    const known = (i: number, j: number): number => {
      const f = this.fixed(i, j); if (f !== null) return f;
      const x = Math.floor(i / BLOCK), z = Math.floor(j / BLOCK), idx = i - x * BLOCK + (j - z * BLOCK) * BLOCK;
      if (x === bx && z === bz) return b![idx];
      return pass(x, z) < mine ? this.block(x, z)[idx] : -9;
    };
    const order = Array.from({ length: BLOCK * BLOCK }, (_, k) => k);
    for (const k of order) {
      const i = bx * BLOCK + (k % BLOCK), j = bz * BLOCK + Math.floor(k / BLOCK);
      const f = this.fixed(i, j);
      if (f !== null) { b[k] = f; continue; }
      const used = new Set<number>(), next: RoomDef[] = [];
      for (let di = -RADIUS; di <= RADIUS; di++) for (let dj = -RADIUS; dj <= RADIUS; dj++) {
        const m = Math.abs(di) + Math.abs(dj); if (!m || m > RADIUS) continue;
        const t = known(i + di, j + dj);
        if (t >= 0) used.add(t);
        if (m === 1) { const a = this.attrs(t); if (a) next.push(a); }
      }
      const ok: number[] = [];
      ROOMS.forEach((r, t) => { if (!used.has(t) && next.every((n) => this.fits(r, n))) ok.push(t); });
      if (!ok.length) { b[k] = JUNCTION; this.fallbacks++; continue; }
      b[k] = ok[hash32(this.seed, 705, i, j) % ok.length];
    }
    this.blocks.set(key, b);
    return b;
  }
  typeAt(i: number, j: number): number {
    const bx = Math.floor(i / BLOCK), bz = Math.floor(j / BLOCK);
    return this.block(bx, bz)[i - bx * BLOCK + (j - bz * BLOCK) * BLOCK];
  }
  variantAt(i: number, j: number) { return hash32(this.seed, 706, i, j) % 3; }
  node(i: number, j: number): Node {
    const h = this.hallOrigin(i, j);
    if (h) return { i: h[0], j: h[1], type: HALL, variant: this.variantAt(h[0], h[1]), cx: (h[0] + 1) * CELL, cz: (h[1] + 1) * CELL };
    return { i, j, type: this.typeAt(i, j), variant: this.variantAt(i, j), cx: (i + 0.5) * CELL, cz: (j + 0.5) * CELL };
  }
  doors(n: Node): Door[] {
    const out: Door[] = [], cells: [number, number][] = n.type === HALL ? [[n.i, n.j], [n.i + 1, n.j], [n.i, n.j + 1], [n.i + 1, n.j + 1]] : [[n.i, n.j]];
    const inside = (i: number, j: number) => cells.some((c) => c[0] === i && c[1] === j);
    for (const [i, j] of cells) {
      const sides: [0 | 1 | 2 | 3, number, number, number, number, 0 | 1][] = [[0, i + 1, j, i, j, 0], [1, i, j + 1, i, j, 1], [2, i - 1, j, i - 1, j, 0], [3, i, j - 1, i, j - 1, 1]];
      for (const [side, ni, nj, ei, ej, dir] of sides) {
        if (inside(ni, nj) || !this.open(ei, ej, dir)) continue;
        const off = side % 2 === 0 ? (j + 0.5) * CELL - n.cz : (i + 0.5) * CELL - n.cx;
        out.push({ side, off, type: this.doorType(ei, ej, dir) });
      }
    }
    return out;
  }
}
