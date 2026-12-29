// Seeded Level 2 world: tunnel graph, districts, per-cell parameters,
// service lanes, doors, equipment, fixtures, blackout patches and collision.
import { CELL, CHN, D, DX, DZ, RNG, fdiv, hash01, hash32, mod, zoneAt } from "./core";
import type { V2 } from "./core";
import { FORM, LAMP, TYPES, blockOf, typeAt } from "./styles";

export interface LaneSpec { k: number; sig: number; r: number; y: number; d: number; mat: number; sp: number; form: number }
export interface CeilSpec { c: number; sig: number; r: number; o: number; drop: number; kind: number; mat: number }
export interface Door {
  axis: 0 | 1; side: 0 | 1; off: number; kind: string; locked: boolean; exit: 0 | 1 | 3 | 4;
  style: number; color: [number, number, number]; window: boolean; seed: number; key: number;
}
export interface Equip { side: 0 | 1; kind: number; seed: number; off: number }
export interface Fixture { x: number; z: number; y: number; axis: 0 | 1; kind: number; state: 0 | 1 | 2; cool: boolean; tilt: number; id: number; flick: boolean; em: boolean; nx: number; nz: number }
export interface Prop { kind: string; t: number; depth: number; rot: number; seed: number; loot: string; id: string }
export interface Chain { pts: V2[]; nrm: V2[]; a: number; b: number; sideA: number; sideB: number }
export interface Cell {
  i: number; j: number; cx: number; cz: number; arms: boolean[]; n: number; straight: boolean; axis: 0 | 1;
  dist: number; type: number; variant: number; exitSign: boolean; hw: number; H: number; crawl: boolean; heavyL: boolean;
  door: Door | null; equip: Equip | null; props: Prop[]; propSide: 0 | 1; fix: Fixture | null;
  lanes: (LaneSpec | null)[][]; ceil: (CeilSpec | null)[];
  ins: number[];
  chains: Chain[]; drain: boolean; black: boolean; spawn: boolean;
}

export const LANE_N = 7;
const DIST_W = [0.34, 0.2, 0.16, 0.16, 0.14];
const BLK_REG = 16;

interface ChunkGraph { E: Uint8Array; S: Uint8Array }

export class World {
  private cells = new Map<number, Cell>();
  private graphs = new Map<number, ChunkGraph>();
  constructor(public seed: number) {}

  private bOpen(i: number, j: number, dir: number): boolean {
    const cx = fdiv(i, CHN), cz = fdiv(j, CHN);
    const idx = dir === 0 ? mod(j, CHN) : mod(i, CHN);
    const g = hash32(this.seed, 21 + dir, cx, cz) % CHN;
    return idx === g || hash01(this.seed, 22 + dir, i, j) < 0.26;
  }
  private graph(cx: number, cz: number): ChunkGraph {
    const key = (cx + 4096) * 8192 + (cz + 4096);
    let g = this.graphs.get(key);
    if (g) return g;
    const rng = new RNG(hash32(this.seed, 11, cx, cz));
    const E = new Uint8Array(CHN * CHN), S = new Uint8Array(CHN * CHN);
    const vis = new Uint8Array(CHN * CHN), pd = new Int8Array(CHN * CHN).fill(-1);
    const start = rng.int(0, CHN * CHN - 1);
    vis[start] = 1;
    const st = [start];
    while (st.length) {
      const cur = st[st.length - 1];
      const lx = cur % CHN, lz = (cur / CHN) | 0;
      const opts: number[] = [];
      for (let d = 0; d < 4; d++) {
        const nx = lx + DX[d], nz = lz + DZ[d];
        if (nx < 0 || nz < 0 || nx >= CHN || nz >= CHN || vis[nz * CHN + nx]) continue;
        opts.push(d);
      }
      if (!opts.length) { st.pop(); continue; }
      let d = opts[rng.int(0, opts.length - 1)];
      if (pd[cur] >= 0 && opts.includes(pd[cur]) && rng.next() < 0.78) d = pd[cur];
      const nx = lx + DX[d], nz = lz + DZ[d], ni = nz * CHN + nx;
      if (d === 0) E[cur] = 1; else if (d === 2) E[ni] = 1; else if (d === 1) S[cur] = 1; else S[ni] = 1;
      vis[ni] = 1; pd[ni] = d; st.push(ni);
    }
    const i0 = cx * CHN, j0 = cz * CHN;
    const open = (lx: number, lz: number, d: number): boolean => {
      if (d === 0) return lx === CHN - 1 ? this.bOpen(i0 + lx, j0 + lz, 0) : E[lz * CHN + lx] === 1;
      if (d === 1) return lz === CHN - 1 ? this.bOpen(i0 + lx, j0 + lz, 1) : S[lz * CHN + lx] === 1;
      if (d === 2) return lx === 0 ? this.bOpen(i0 - 1, j0 + lz, 0) : E[lz * CHN + lx - 1] === 1;
      return lz === 0 ? this.bOpen(i0 + lx, j0 - 1, 1) : S[(lz - 1) * CHN + lx] === 1;
    };
    const setEdge = (lx: number, lz: number, d: number) => {
      if (d === 0) E[lz * CHN + lx] = 1; else if (d === 1) S[lz * CHN + lx] = 1;
      else if (d === 2) E[lz * CHN + lx - 1] = 1; else S[(lz - 1) * CHN + lx] = 1;
    };
    for (let lz = 0; lz < CHN; lz++) for (let lx = 0; lx < CHN; lx++) {
      if (lx < CHN - 1 && !E[lz * CHN + lx] && rng.next() < 0.06) E[lz * CHN + lx] = 1;
      if (lz < CHN - 1 && !S[lz * CHN + lx] && rng.next() < 0.06) S[lz * CHN + lx] = 1;
    }
    for (let lz = 0; lz < CHN; lz++) for (let lx = 0; lx < CHN; lx++) {
      let deg = 0;
      for (let d = 0; d < 4; d++) if (open(lx, lz, d)) deg++;
      if (deg !== 1 || rng.next() > 0.6) continue;
      const cand: number[] = [];
      for (let d = 0; d < 4; d++) {
        const nx = lx + DX[d], nz = lz + DZ[d];
        if (nx >= 0 && nz >= 0 && nx < CHN && nz < CHN && !open(lx, lz, d)) cand.push(d);
      }
      if (cand.length) setEdge(lx, lz, cand[rng.int(0, cand.length - 1)]);
    }
    g = { E, S };
    this.graphs.set(key, g);
    return g;
  }
  openE(i: number, j: number): boolean {
    if (mod(i, CHN) === CHN - 1) return this.bOpen(i, j, 0);
    return this.graph(fdiv(i, CHN), fdiv(j, CHN)).E[mod(j, CHN) * CHN + mod(i, CHN)] === 1;
  }
  openS(i: number, j: number): boolean {
    if (mod(j, CHN) === CHN - 1) return this.bOpen(i, j, 1);
    return this.graph(fdiv(i, CHN), fdiv(j, CHN)).S[mod(j, CHN) * CHN + mod(i, CHN)] === 1;
  }
  armOpen(i: number, j: number, d: number): boolean {
    return d === 0 ? this.openE(i, j) : d === 1 ? this.openS(i, j) : d === 2 ? this.openE(i - 1, j) : this.openS(i, j - 1);
  }

  distChunk(cx: number, cz: number): number {
    if (cx * cx + cz * cz < 30) return D.PIPE;
    const G = 12, gx = fdiv(cx, G), gz = fdiv(cz, G);
    let best = 1e18, bx = 0, bz = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ax = gx + dx, az = gz + dz;
      const fx = (ax + 0.15 + 0.7 * hash01(this.seed, 5, ax, az)) * G, fz = (az + 0.15 + 0.7 * hash01(this.seed, 55, ax, az)) * G;
      const d = (cx + 0.5 - fx) ** 2 + (cz + 0.5 - fz) ** 2;
      if (d < best) { best = d; bx = ax; bz = az; }
    }
    let r = hash01(this.seed, 6, bx, bz);
    for (let t = 0; t < 5; t++) { if (r < DIST_W[t]) return t; r -= DIST_W[t]; }
    return D.PIPE;
  }
  distAt(i: number, j: number) { return this.distChunk(fdiv(i, CHN), fdiv(j, CHN)); }

  blackAt(i: number, j: number): boolean {
    const ri = fdiv(i, BLK_REG), rj = fdiv(j, BLK_REG);
    for (let dj = -1; dj <= 0; dj++) for (let di = -1; di <= 0; di++) {
      const a = ri + di, b = rj + dj;
      if (hash01(this.seed, 31, a, b) > 0.4) continue;
      const w = 4 + (hash32(this.seed, 32, a, b) % 5), h = 4 + (hash32(this.seed, 33, a, b) % 5);
      const x0 = a * BLK_REG + (hash32(this.seed, 34, a, b) % (BLK_REG - 4)), z0 = b * BLK_REG + (hash32(this.seed, 35, a, b) % (BLK_REG - 4));
      if (Math.abs(x0 + w / 2) < 10 && Math.abs(z0 + h / 2) < 10) continue;
      if (i >= x0 && i < x0 + w && j >= z0 && j < z0 + h) return true;
    }
    return false;
  }
  findBlackout(i0: number, j0: number): [number, number] | null {
    for (let r = 4; r < 160; r += 2) for (let a = 0; a < 24; a++) {
      const i = i0 + Math.round(Math.cos((a / 24) * 6.283) * r), j = j0 + Math.round(Math.sin((a / 24) * 6.283) * r);
      if (this.blackAt(i, j) && this.blackAt(i + 1, j) && this.blackAt(i - 1, j) && this.blackAt(i, j + 1) && this.blackAt(i, j - 1)) return [i, j];
    }
    return null;
  }

  cell(i: number, j: number): Cell {
    const key = (i + 32768) * 65536 + (j + 32768);
    let c = this.cells.get(key);
    if (!c) { c = this.buildCell(i, j); this.cells.set(key, c); }
    return c;
  }
  prune(ci: number, cj: number, keep = 60) {
    if (this.cells.size < 6000) return;
    for (const [k, c] of this.cells) if (Math.abs(c.i - ci) > keep || Math.abs(c.j - cj) > keep) this.cells.delete(k);
    if (this.graphs.size > 400) this.graphs.clear();
  }
  private buildCell(i: number, j: number): Cell {
    const sd = this.seed;
    const arms = [0, 1, 2, 3].map((d) => this.armOpen(i, j, d));
    const n = arms.filter(Boolean).length;
    const straight = n === 2 && ((arms[0] && arms[2]) || (arms[1] && arms[3]));
    const axis: 0 | 1 = arms[0] || arms[2] ? 0 : 1;
    const dist = this.distAt(i, j);
    const spawn = i === 0 && j === 0;
    const cell: Cell = {
      i, j, cx: i * CELL + CELL / 2, cz: j * CELL + CELL / 2, arms, n, straight, axis, dist, type: typeAt(sd, i, j, dist), variant: 0, exitSign: false, hw: 1.0, H: 2.5,
      crawl: false, heavyL: hash01(sd, 41, fdiv(i, 5), fdiv(j, 5)) < 0.5, door: null, equip: null, props: [], propSide: 0, fix: null,
      lanes: [[], []], ceil: [null, null, null, null], ins: [0.1, 0.1, 0.1, 0.1], chains: [], drain: false, black: false, spawn,
    };
    const ty = TYPES[cell.type];
    cell.variant = spawn ? 0 : hash32(sd, 42, blockOf(i), blockOf(j)) % ty.layouts.length;
    cell.H = ty.H;
    cell.hw = ty.hw;
    if (!spawn && Math.abs(i) + Math.abs(j) > 4 && hash01(sd, 43, i, j) < 0.022 && cell.type !== 8) { cell.crawl = true; cell.H = 1.34; }
    cell.black = !spawn && (this.blackAt(i, j) || zoneAt(sd, i, j) === 3);
    cell.drain = !cell.crawl && !!ty.drain && hash01(sd, 44, fdiv(i, 4), fdiv(j, 4)) < 0.6;
    const heavySide: 0 | 1 = cell.heavyL ? 0 : 1;
    let wantDoor = false;
    if (straight && !cell.crawl && !spawn) {
      const pe = ty.equip;
      if (hash01(sd, 45, i, j) < pe) cell.equip = { side: heavySide, kind: hash32(sd, 46, i, j) % 5, seed: hash32(sd, 47, i, j), off: (hash01(sd, 48, i, j) - 0.5) * 1.4 };
      else if (hash01(sd, 49, i, j) < ty.door) wantDoor = true;
      cell.exitSign = hash01(sd, 58, i, j) < 0.05 && !ty.duct && !ty.beams;
    }
    if (wantDoor) {
      const axis0 = axis;
      const r = hash01(sd, 50, i, j) * 0.55;
      let kind = "locked", exit: 0 | 1 | 3 | 4 = 0;
      if (r < 0.065) { kind = "exit3"; exit = 3; } else if (r < 0.085) { kind = "exit1"; exit = 1; }
      else if (r < 0.1) { kind = "exit4"; exit = 4; }
      else if (r < 0.145) kind = "storage"; else if (r < 0.19) kind = "packing"; else if (r < 0.245) kind = "plain";
      else if (r < 0.28) kind = "office"; else if (r < 0.298) kind = "void";
      const cols: [number, number, number][] = [[0.78, 0.77, 0.7], [0.62, 0.64, 0.64], [0.74, 0.7, 0.58], [0.82, 0.82, 0.78], [0.5, 0.55, 0.52]];
      cell.door = {
        axis: axis0, side: axis0 === 0 ? 0 : 1, off: (hash01(sd, 51, i, j) - 0.5) * 1.2, kind, locked: kind === "locked", exit,
        style: hash32(sd, 52, i, j) % 3, color: exit === 3 ? [0.3, 0.05, 0.04] : exit === 4 ? [0.07, 0.13, 0.17] : cols[hash32(sd, 53, i, j) % cols.length], window: !exit && hash01(sd, 54, i, j) < (kind === "locked" ? 0.35 : 0.2),
        seed: hash32(sd, 55, i, j), key: (i + 32768) * 65536 + (j + 32768),
      };
    }
    const propSide: 0 | 1 = cell.door ? (cell.door.side === 0 ? 1 : 0) : cell.equip ? (cell.equip.side === 0 ? 1 : 0) : heavySide === 0 ? 1 : 0;
    cell.propSide = propSide;
    if (straight && !cell.door && !cell.equip && !spawn && hash01(sd, 56, i, j) < (cell.crawl ? 0 : ty.props)) {
      const rng = new RNG(hash32(sd, 57, i, j));
      const cnt = rng.int(1, 3);
      const kinds = dist === D.BRICK ? ["barrel", "box", "wood", "scrap", "toolbox", "chair"] : ["trolley", "barrel", "box", "box", "ladder", "toolbox", "chair", "cord", "scrap", "glass", "wood", "crate"];
      const depthOf: Record<string, number> = { trolley: 0.66, barrel: 0.6, box: 0.5, crate: 0.55, ladder: 0.35, toolbox: 0.3, chair: 0.4, wood: 0.5, cord: 0, scrap: 0, glass: 0 };
      let lastT = -9;
      for (let q = 0; q < cnt; q++) {
        const kind = rng.pick(kinds);
        const t = clampT(rng.range(-2.0, 2.0), lastT);
        lastT = t;
        const lootR = rng.next();
        cell.props.push({ kind, t, depth: depthOf[kind] ?? 0.4, rot: rng.range(-0.3, 0.3), seed: rng.int(0, 1e9), loot: kind === "box" || kind === "crate" ? (lootR < 0.16 ? "almond" : lootR < 0.24 ? "food" : lootR < 0.3 ? "battery" : "") : "", id: i + "," + j + "," + q });
      }
    }
    this.finalize(cell);
    return cell;
  }
  private finalize(cell: Cell) {
    const sd = this.seed, { i, j } = cell;
    const ty = TYPES[cell.type];
    const heavy = cell.heavyL ? 0 : 1;
    for (let s = 0; s < 2; s++) for (let k = 0; k < LANE_N; k++) cell.lanes[s][k] = this.laneSpec(cell, k, s);
    const inS = [ty.portal ? 0.15 : 0.08, ty.portal ? 0.15 : 0.08];
    for (let s = 0; s < 2; s++) {
      for (const l of cell.lanes[s]) {
        if (!l || l.y - l.r >= 1.9) continue;
        inS[s] = Math.max(inS[s], l.form === FORM.TRAY ? 0.34 : l.d + l.r + (l.form === FORM.CONDUIT ? 0.07 : 0.02));
      }
      const doorSide = !!cell.door && cell.door.side === s;
      if (ty.risers && !doorSide) inS[s] = Math.max(inS[s], 0.25);
      if (ty.ledge && s === heavy && !doorSide) inS[s] = Math.max(inS[s], 0.36);
      if (ty.pillars) inS[s] = Math.max(inS[s], 0.55);
      if (cell.equip && cell.equip.side === s) inS[s] = Math.max(inS[s], 0.7);
    }
    if (cell.props.length) {
      const s = cell.propSide;
      let need = inS[s];
      for (const pr of cell.props) need = Math.max(need, pr.depth > 0 ? pr.depth + 0.06 : 0);
      if (2 * cell.hw - need - inS[1 - s] < 0.85) cell.props = [];
      else inS[s] = need;
    }
    const over = inS[0] + inS[1] - (2 * cell.hw - 0.8);
    if (over > 0) inS[inS[0] > inS[1] ? 0 : 1] -= over;
    cell.ins = [inS[0], inS[1], inS[1], inS[0]];
    if (!cell.crawl) for (let c = 0; c < 4; c++) cell.ceil[c] = this.ceilSpec(cell, c);
    cell.chains = buildChains(cell);
    if (cell.crawl) return;
    const zone = zoneAt(sd, i, j);
    const pf = [0.85, 0.7, 0.5, 0.3][zone];
    if (!(cell.spawn || hash01(sd, 71, i, j) < pf)) return;
    const off = (hash01(sd, 72, i, j) - 0.5) * 0.8;
    const ax = (cell.straight ? cell.axis : (cell.arms[0] || cell.arms[2] ? 0 : 1)) as 0 | 1;
    const em = zone === 3 && !cell.spawn && hash01(sd, 79, i, j) < 0.5;
    const dead = !cell.spawn && !em && hash01(sd, 73, i, j) < [0, 0.05, 0.4, 1][zone];
    let kind: number = ty.lamp, y = cell.H - 0.12, lat = 0, nx = 0, nz = 0;
    if (ty.duct) lat = -0.25;
    if (ty.beams && kind === LAMP.TUBE) y = cell.H - 0.22;
    if (kind === LAMP.WALL) {
      const side = cell.door ? 1 - cell.door.side : hash32(sd, 80, i, j) & 1;
      const open = ax === 0 ? cell.arms[side === 0 ? 3 : 1] : cell.arms[side === 0 ? 0 : 2];
      if (open) { kind = LAMP.BULB; }
      else {
        y = 2.05;
        lat = (side === 0 ? -1 : 1) * (cell.hw - 0.13) * (ax === 0 ? 1 : -1);
        if (ax === 0) nz = lat < 0 ? 1 : -1; else nx = lat < 0 ? 1 : -1;
      }
    }
    cell.fix = {
      x: cell.cx + (ax === 0 ? off : lat), z: cell.cz + (ax === 1 ? off : lat), y, axis: ax, kind,
      state: dead ? 1 : cell.black && !em ? 2 : 0,
      cool: !em && hash01(sd, 74, blockOf(i), blockOf(j)) >= ty.sodium && (zone !== 1 || ty.sodium < 0.5),
      tilt: kind === LAMP.TUBE && hash01(sd, 75, i, j) < 0.1 ? (hash01(sd, 76, i, j) - 0.5) * 0.7 : 0,
      id: hash32(sd, 77, i, j) % 1000, flick: zone === 2 && hash01(sd, 78, i, j) < 0.55, em, nx, nz,
    };
  }
  private laneSpec(cell: Cell, k: number, s: number): LaneSpec | null {
    if (cell.crawl) return null;
    if (cell.door && cell.door.side === s) return null;
    const heavy = cell.heavyL ? s === 0 : s === 1;
    const ty = TYPES[cell.type];
    const lay = ty.layouts[cell.variant];
    const def = (heavy ? lay.a : lay.b)[k];
    if (!def) return null;
    const form = def.form ?? FORM.PIPE;
    if (cell.equip && cell.equip.side === s && def.y < 2.0) return null;
    const sig = hash32(this.seed, 901, blockOf(cell.i), blockOf(cell.j), cell.type * 64 + cell.variant * 16 + k);
    return { k, sig, r: def.r, y: def.y, d: def.d, mat: def.mat, sp: 1.3 + hash01(sig, 5) * 0.9, form };
  }
  private ceilSpec(cell: Cell, c: number): CeilSpec | null {
    const def = TYPES[cell.type].layouts[cell.variant].ceil[c];
    if (!def) return null;
    const sig = hash32(this.seed, 902, blockOf(cell.i), blockOf(cell.j), cell.type * 64 + cell.variant * 16 + c);
    return { c, sig, r: def.r, o: def.o, drop: def.drop ?? 0, kind: def.kind, mat: def.mat };
  }

  cellAt(x: number, z: number): Cell { return this.cell(Math.floor(x / CELL), Math.floor(z / CELL)); }
  inShell(c: Cell, lx: number, lz: number, ins: number[] | null = null): boolean {
    const h = c.hw;
    const a = c.arms;
    const iE = ins ? ins[0] : 0, iS = ins ? ins[1] : 0, iW = ins ? ins[2] : 0, iN = ins ? ins[3] : 0;
    if (lx >= -h && lx <= h && lz >= -h && lz <= h) {
      return lx >= -h + (a[2] ? 0 : iW) && lx <= h - (a[0] ? 0 : iE) && lz >= -h + (a[3] ? 0 : iN) && lz <= h - (a[1] ? 0 : iS);
    }
    if (lx > h && a[0]) return lz >= -h + iN && lz <= h - iS;
    if (lx < -h && a[2]) return lz >= -h + iN && lz <= h - iS;
    if (lz > h && a[1]) return lx >= -h + iW && lx <= h - iE;
    if (lz < -h && a[3]) return lx >= -h + iW && lx <= h - iE;
    return false;
  }
  vestRect(c: Cell): [number, number, number, number] | null {
    const d = c.door;
    if (!d) return null;
    const w = 0.8, dep = 0.97;
    if (d.axis === 0) return [c.cx + d.off - w, c.cz - c.hw - dep, c.cx + d.off + w, c.cz - c.hw];
    return [c.cx - c.hw - dep, c.cz + d.off - w, c.cx - c.hw, c.cz + d.off + w];
  }
  lightFree(x: number, z: number): boolean {
    const c = this.cellAt(x, z);
    return this.inShell(c, x - c.cx, z - c.cz);
  }
  freeP(x: number, z: number, doors: Set<number> | null): boolean {
    const c = this.cellAt(x, z);
    if (this.inShell(c, x - c.cx, z - c.cz, c.ins)) return true;
    if (c.door && doors && doors.has(c.door.key)) {
      const v = this.vestRect(c)!;
      if (x >= v[0] && x <= v[2] && z >= v[1] && z <= v[3]) return true;
    }
    return false;
  }
  circleFree(x: number, z: number, r: number, doors: Set<number> | null): boolean {
    if (!this.freeP(x, z, doors)) return false;
    const c = this.cellAt(x, z), m = c.arms;
    if (m.filter(Boolean).length === 2 && m[0] !== m[2] && m[1] !== m[3]) {
      const sx = m[0] ? -1 : 1, sz = m[1] ? -1 : 1;
      if (c.hw - sx * (x - c.cx) + (c.hw - sz * (z - c.cz)) < c.hw * CUT + r * 1.41) return false;
    }
    for (let a = 0; a < 8; a++) {
      const t = a * 0.7854;
      if (!this.freeP(x + Math.cos(t) * r, z + Math.sin(t) * r, doors)) return false;
    }
    return true;
  }
  collide(x: number, z: number, nx: number, nz: number, r: number, doors: Set<number> | null): [number, number] {
    if (this.circleFree(nx, nz, r, doors)) return [nx, nz];
    if (this.circleFree(nx, z, r, doors)) return [nx, z];
    if (this.circleFree(x, nz, r, doors)) return [x, nz];
    return [x, z];
  }
  ceilingAt(x: number, z: number): number { return this.cellAt(x, z).H; }
  snap(x: number, z: number): [number, number] {
    const c = this.cellAt(x, z);
    return [c.cx, c.cz];
  }
  nextToward(ai: number, aj: number, bi: number, bj: number, maxN = 900): [number, number] | null {
    if (ai === bi && aj === bj) return null;
    const q: number[] = [ai, aj], par = new Map<number, number>();
    const k = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);
    par.set(k(ai, aj), -1);
    for (let h = 0; h < q.length && h < maxN * 2; h += 2) {
      const ci = q[h], cj = q[h + 1];
      for (let d = 0; d < 4; d++) {
        if (!this.armOpen(ci, cj, d)) continue;
        const ni = ci + DX[d], nj = cj + DZ[d], kk = k(ni, nj);
        if (par.has(kk)) continue;
        par.set(kk, k(ci, cj));
        if (ni === bi && nj === bj) {
          let cur = kk, prev = kk;
          while (par.get(cur) !== -1 && par.get(cur) !== undefined) { prev = cur; cur = par.get(cur)!; }
          return [Math.floor(prev / 8192) - 4096, (prev % 8192) - 4096];
        }
        q.push(ni, nj);
      }
    }
    return null;
  }
  find(i0: number, j0: number, pred: (c: Cell) => boolean, maxR = 220, skip = 0): Cell | null {
    let seen = 0;
    for (let r = 0; r <= maxR; r++) {
      for (let a = -r; a <= r; a++) for (const [di, dj] of [[a, -r], [a, r], [-r, a], [r, a]]) {
        if (Math.abs(di) !== r && Math.abs(dj) !== r) continue;
        const c = this.cell(i0 + di, j0 + dj);
        if (pred(c) && seen++ >= skip) return c;
      }
    }
    return null;
  }
}

function clampT(t: number, last: number): number { return Math.abs(t - last) < 0.9 ? Math.max(-2.1, Math.min(2.1, last + (t >= last ? 0.95 : -0.95))) : t; }

const CUT = 0.9;
const SIDE_OF_CW = [1, 1, 0, 0];
export function buildChains(c: Cell): Chain[] {
  const h = c.hw, e = CELL / 2;
  const Q: V2[] = [[h, h], [-h, h], [-h, -h], [h, -h]];
  const Ecw: V2[] = [[e, h], [-h, e], [-e, -h], [h, -e]];
  const Ecc: V2[] = [[e, -h], [h, e], [-e, h], [-h, -e]];
  const open = c.arms.map((v, i) => (v ? i : -1)).filter((v) => v >= 0);
  const out: Chain[] = [];
  for (const a of open) {
    let b = a;
    for (let t = 1; t <= 4; t++) { const q = (a + t) % 4; if (c.arms[q]) { b = q; break; } }
    const pts: V2[] = [Ecw[a]];
    let d = a;
    for (let g = 0; g < 5; g++) { pts.push(Q[d]); if (d === (b + 3) % 4) break; d = (d + 1) % 4; }
    pts.push(Ecc[b]);
    const p2: V2[] = [pts[0]];
    for (let q = 1; q < pts.length - 1; q++) {
      const A = p2[p2.length - 1], B = pts[q], Cc = pts[q + 1];
      const cr = (B[0] - A[0]) * (Cc[1] - B[1]) - (B[1] - A[1]) * (Cc[0] - B[0]);
      if (Math.abs(cr) > 1e-6) p2.push(B);
    }
    p2.push(pts[pts.length - 1]);
    if (open.length === 2 && (b - a + 4) % 4 === 3 && p2.length === 3) {
      const [A, B, C] = p2, k = h * CUT;
      const toward = (P: V2): V2 => { const l = Math.hypot(P[0] - B[0], P[1] - B[1]); return [B[0] + ((P[0] - B[0]) / l) * k, B[1] + ((P[1] - B[1]) / l) * k]; };
      p2.splice(1, 1, toward(A), toward(C));
    }
    const nrm: V2[] = [];
    for (let q = 0; q < p2.length - 1; q++) {
      const A = p2[q], B = p2[q + 1];
      const dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz) || 1;
      let nx = -dz / l, nz = dx / l;
      const mx = (A[0] + B[0]) / 2 + nx * 0.06, mz = (A[1] + B[1]) / 2 + nz * 0.06;
      const inside = (lx: number, lz: number) => {
        if (Math.abs(lx) <= h + 1e-6 && Math.abs(lz) <= h + 1e-6) return true;
        if (lx > h && c.arms[0] && Math.abs(lz) <= h) return true;
        if (lx < -h && c.arms[2] && Math.abs(lz) <= h) return true;
        if (lz > h && c.arms[1] && Math.abs(lx) <= h) return true;
        return lz < -h && c.arms[3] && Math.abs(lx) <= h;
      };
      if (!inside(mx, mz)) { nx = -nx; nz = -nz; }
      nrm.push([nx, nz]);
    }
    out.push({ pts: p2, nrm, a, b, sideA: SIDE_OF_CW[a], sideB: 1 - SIDE_OF_CW[b] });
  }
  return out;
}
