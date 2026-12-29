import { B, BAY, C, CH, CORR_H, E, N, RNG, S, clamp, hash01, hash32, isSolidEdge, smooth, vnoise, T } from "./core";

import { baseEdge, baseNear, furniture, inCells } from "./base";
export interface Fixture {
  x: number; z: number; y: number; len: number; wid: number; ang: number;
  kind: number;
  grp: number;
  inten: number;
}
export interface Pillar { x: number; z: number; w: number; d: number; kind: number; h: number; sector: number; }
export interface DoorDef { id: string; axis: 0 | 1; gi: number; gj: number; hinge: 1 | -1; double: boolean; }
export interface RoomDef { x0: number; z0: number; w: number; h: number; type: number; }
export interface BayRoom { x0: number; z0: number; w: number; h: number; side: number; k: number; }
export interface Bay {
  bi: number; bj: number; sector: number; h: number; dk: number; round: boolean;
  room: BayRoom | null; roof: boolean; stripes: number; aisle: number; worker: boolean; n: number;
}

export interface ExitDoor { x: number; z: number; ang: number; kind: "corridor" | "aisle" | "pillar"; mass: number[] | null; h: number }
export class Chunk {
  corr: boolean;
  ev = new Uint8Array(N * N);
  eh = new Uint8Array(N * N);
  rid = new Int8Array(N * N).fill(-1);
  fixtures: Fixture[] = [];
  pillars: Pillar[] = [];
  doors: DoorDef[] = [];
  rooms: RoomDef[] = [];
  boxes: number[] = [];
  exits: ExitDoor[] = [];
  constructor(public cx: number, public cz: number, corr: boolean) { this.corr = corr; }
}

const TINT: number[][] = [[0.9, 0.93, 0.97], [1.1, 1.08, 1.03], [1.45, 1.05, 0.55], [1.18, 1.02, 0.8], [0.98, 1.08, 0.76], [1.0, 0.9, 0.78]];
const WET = [0.85, 0.18, 0.4, 0.3, 0.55, 0.08];
const FOGC: number[][] = [[0.125, 0.135, 0.15], [0.17, 0.175, 0.18], [0.15, 0.105, 0.045], [0.17, 0.135, 0.09], [0.17, 0.2, 0.09], [0.11, 0.1, 0.085]];
const FOGD = [0.02, 0.0135, 0.022, 0.019, 0.027, 0.02];
const WALLP = [0.075, 0.06, 0.015, 0.17, 0.1, 0.42];
const ROOMP = [0.05, 0.16, 0.025, 0.2, 0.05, 0.22];
const mod = (a: number, b: number) => ((a % b) + b) % b;
export const SECTOR_SCALE = 320;
const RARITY = [0.28, 0.28, 0.18, 0.12, 0.05, 0.09];

export class World {
  chunks = new Map<string, Chunk>();
  bays = new Map<number, Bay>();
  off: number[][] = [];
  private sites = new Map<string, { x: number; z: number; k: number }>();
  exitDir: [number, number];
  constructor(public seed: number) {
    for (let k = 0; k < 6; k++) this.off.push([hash01(seed, 0x51, k) * 900, hash01(seed, 0x52, k) * 900]);
    const a = hash01(seed, 0x12) * Math.PI * 2;
    this.exitDir = [Math.cos(a), Math.sin(a)];
  }

  baseAt(gi: number, gj: number) { return baseNear(this.seed, gi, gj); }

  private site(ci: number, cj: number): { x: number; z: number; k: number } {
    const key = ci + ',' + cj;
    let p = this.sites.get(key);
    if (!p) {
      if (ci === 0 && cj === 0) p = { x: 22, z: 22, k: 0 };
      else {
        let q = hash01(this.seed, 0x5173, ci, cj), k = 0;
        while (k < 5 && q >= RARITY[k]) { q -= RARITY[k]; k++; }
        if (k === 4 && Math.abs(ci) <= 1 && Math.abs(cj) <= 1) k = 1;
        p = { x: (ci + 0.2 + 0.6 * hash01(this.seed, 0x5174, ci, cj)) * SECTOR_SCALE, z: (cj + 0.2 + 0.6 * hash01(this.seed, 0x5175, ci, cj)) * SECTOR_SCALE, k };
      }
      this.sites.set(key, p);
    }
    return p;
  }
  scores(x: number, z: number): number[] {
    const wx = x + (vnoise(x / 90 + this.off[0][0], z / 90 + this.off[0][1]) - 0.5) * 90;
    const wz = z + (vnoise(x / 90 + this.off[1][0], z / 90 + this.off[1][1]) - 0.5) * 90;
    const near = [1e9, 1e9, 1e9, 1e9, 1e9, 1e9];
    const ci = Math.floor(wx / SECTOR_SCALE), cj = Math.floor(wz / SECTOR_SCALE);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const p = this.site(ci + i, cj + j);
      near[p.k] = Math.min(near[p.k], Math.hypot(wx - p.x, wz - p.z));
    }
    const min = Math.min(...near);
    return near.map((d) => -(d - min) / 200);
  }
  weights(x: number, z: number): number[] {
    const sc = this.scores(x, z);
    let sum = 0;
    const w = sc.map((s) => { const e = Math.exp(s * 7); sum += e; return e; });
    return w.map((e) => e / sum);
  }
  sectorAtBay(bi: number, bj: number): number {
    const sc = this.scores((bi + 0.5) * BAY, (bj + 0.5) * BAY);
    let best = 0, bv = -9;
    for (let k = 0; k < 6; k++) {
      const v = sc[k] + 0.09 * hash01(this.seed, 0x5ec, bi, bj, k);
      if (v > bv) { bv = v; best = k; }
    }
    return best;
  }
  sectorAt(x: number, z: number): number { return this.bayAt(Math.floor(x / BAY), Math.floor(z / BAY)).sector; }
  blend(x: number, z: number) {
    const w = this.weights(x, z);
    const tint = [0, 0, 0], fog = [0, 0, 0];
    let wet = 0, fd = 0;
    for (let k = 0; k < 6; k++) {
      for (let c = 0; c < 3; c++) { tint[c] += w[k] * TINT[k][c]; fog[c] += w[k] * FOGC[k][c]; }
      wet += w[k] * WET[k]; fd += w[k] * FOGD[k];
    }
    const b = this.baseAt(Math.floor(x / C), Math.floor(z / C));
    if (b) {
      const out = Math.max(b.gi * C - x, x - (b.gi + 2 * N) * C, b.gj * C - z, z - (b.gj + 2 * N) * C, 0);
      const t = clamp(1 - (out - 12) / 30, 0, 1);
      [1.15, 1.04, 0.86].forEach((v, c) => { tint[c] += (v - tint[c]) * t; });
      [0.16, 0.14, 0.11].forEach((v, c) => { fog[c] += (v - fog[c]) * t; });
      wet *= 1 - t; fd += (0.012 - fd) * t;
      for (let k = 0; k < 6; k++) w[k] *= 1 - t;
      w[S.AQUILA] += t;
    }
    return { tint, fog, wet, fogD: fd, w };
  }
  wetnessAt(x: number, z: number): number {
    const w = this.weights(x, z);
    let wet = 0;
    for (let k = 0; k < 6; k++) wet += w[k] * WET[k];
    return wet;
  }
  utility(x: number, z: number): number {
    const d = Math.hypot(x, z);
    return smooth(80, 450, d);
  }
  exitProgress(x: number, z: number): number {
    const d = Math.hypot(x, z);
    return clamp((d - 540) / 60, 0, 1);
  }

  bayAt(bi: number, bj: number): Bay {
    const key = (bi + 32768) * 65536 + (bj + 32768);
    let b = this.bays.get(key);
    if (b) return b;
    b = this.makeBay(bi, bj);
    if (this.bays.size > 30000) this.bays.clear();
    this.bays.set(key, b);
    return b;
  }
  private districtOf(bi: number, bj: number) {
    const dx = Math.floor(bi / 18), dz = Math.floor(bj / 18);
    const h = hash32(this.seed, 0xd157, dx, dz);
    const r = h % 100;
    const dk = r < 32 ? 0 : r < 49 ? 1 : r < 64 ? 2 : r < 78 ? 3 : r < 90 ? 4 : 5;
    const rows = 3 + ((h >>> 8) % 11);
    const gap = (h >>> 16) % 6;
    return { dx, dz, dk, rows, gap };
  }
  private makeBay(bi: number, bj: number): Bay {
    const sector = this.sectorAtBay(bi, bj);
    const d = this.districtOf(bi, bj);
    const n = vnoise(bi * 0.42 + this.off[0][0], bj * 0.42 + this.off[1][1]);
    const n2 = vnoise(bi * 0.9 + 40, bj * 0.9 + 91);
    let h: number;
    let aisle = 0;
    if (d.dk === 1 && bj === d.dz * 18 + d.rows) aisle = 1;
    if (d.dk === 2 && bi === d.dx * 18 + d.rows) aisle = 2;
    switch (sector) {
      case S.AQUILA:
        if (d.dk === 4) h = 3.5 + 1.0 * n;
        else if (d.dk === 5) h = 6.0 + 1.6 * n;
        else h = n > 0.8 ? 3.6 + 0.9 * clamp((n - 0.8) / 0.2, 0, 1) : 2.8 + 0.4 * n2;
        break;
      case S.GILD: h = 5.6; break;
      case S.GOTHIC: h = 3.5 + 0.9 * n + (d.dk === 5 ? 1.4 : 0); break;
      case S.OURO: h = 3.0 + 1.2 * n; break;
      case S.GARDEN: h = 3.8 + 2.6 * n; break;
      default: h = 3.7 + 1.0 * n; break;
    }
    if (aisle && sector !== S.GILD) h = 3.2 + 0.5 * n2;
    h = Math.round(h * 20) / 20;
    const hh = hash01(this.seed, 0xba7, bi, bj);
    const round = (d.dk === 3 && sector === S.AQUILA) || (sector === S.AQUILA && hh < 0.06);
    let room: BayRoom | null = null;
    if (!aisle && hash01(this.seed, 0x600, bi, bj) < ROOMP[sector]) {
      const r = new RNG(hash32(this.seed, 0x601, bi, bj));
      const w = r.int(2, 3), hgt = r.int(2, 3);
      const side = r.int(0, 3);
      room = { x0: r.int(1, 4 - w), z0: r.int(1, 4 - hgt), w, h: hgt, side, k: r.int(0, (side < 2 ? hgt : w) - 1) };
    }
    const roof = !!room && h > 3.6;
    let stripes = 0;
    if (sector === S.AQUILA || sector === S.GOTHIC) {
      if (aisle) stripes = aisle === 1 ? 3 : 4;
      else if (hh > 0.22) stripes = hh > 0.62 ? 1 : 2;
    }
    const worker = sector === S.OURO && hash01(this.seed, 0x7a, bi, bj) < 0.1;
    if (inCells(this.baseAt(bi * B, bj * B), bi * B, bj * B, N)) return { bi, bj, sector: S.AQUILA, h: 3.4, dk: 0, round: false, room: null, roof: false, stripes: 0, aisle: 0, worker: false, n };
    return { bi, bj, sector, h, dk: d.dk, round, room, roof, stripes, aisle, worker, n };
  }

  isCorr(cx: number, cz: number): boolean {
    if (inCells(this.baseAt(cx * N, cz * N), cx * N, cz * N, N)) return false;
    const bx = Math.floor(cx / 2), bz = Math.floor(cz / 2);
    if (bx === 1 && bz === 0) return true;
    if (bx === 0 && bz === 0) return false;
    return hash01(this.seed, 0xc022, bx, bz) < 0.13;
  }
  corrAtCell(gi: number, gj: number) { return this.isCorr(Math.floor(gi / N), Math.floor(gj / N)); }

  private garageEdge(axis: number, gi: number, gj: number): number {
    const a = axis === 0 ? gi : gj, b = axis === 0 ? gj : gi;
    const k = mod(b, B), mAlong = Math.floor(b / B);
    if (mod(a, B) === 0) {
      const L = a / B;
      const bayE = axis === 0 ? this.bayAt(L, mAlong) : this.bayAt(mAlong, L);
      const bayW = axis === 0 ? this.bayAt(L - 1, mAlong) : this.bayAt(mAlong, L - 1);
      const dist = this.districtOf(bayE.bi, bayE.bj);
      const aisleLine = (dist.dk === 1 && axis === 1 && (L === dist.dz * 18 + dist.rows || L === dist.dz * 18 + dist.rows + 1)) ||
        (dist.dk === 2 && axis === 0 && (L === dist.dx * 18 + dist.rows || L === dist.dx * 18 + dist.rows + 1));
      if (aisleLine) {
        if (mod(mAlong, 6) === dist.gap) return k >= 1 && k <= 3 ? E.GAP : E.WALL;
        return k === 2 && hash01(this.seed, 0xd0c, axis, L, mAlong) < 0.6 ? E.WALLD : E.WALL;
      }
      const sec = bayE.sector;
      const r = hash01(this.seed, 0xbe1, axis, L, mAlong);
      const p = WALLP[sec] * (bayW.sector === sec ? 1 : 0.5);
      if (r >= p) return E.NONE;
      const solid = sec === S.OURO ? E.FRAME : sec === S.FABLED ? E.PANEL : E.WALL;
      const kind = hash32(this.seed, 0x9a9, axis, L, mAlong) % 3;
      const gapCells = kind === 0 ? [2] : kind === 1 ? [2, 3] : [1, 2, 3];
      return gapCells.includes(k) ? E.GAP : solid;
    }
    const bay = this.bayAt(Math.floor(gi / B), Math.floor(gj / B));
    const rm = bay.room;
    if (!rm) return E.NONE;
    const li = mod(gi, B), lj = mod(gj, B);
    let perim = false, side = -1, kk = 0;
    if (axis === 0) {
      if (lj >= rm.z0 && lj < rm.z0 + rm.h) {
        if (li === rm.x0) { perim = true; side = 0; kk = lj - rm.z0; }
        else if (li === rm.x0 + rm.w) { perim = true; side = 1; kk = lj - rm.z0; }
      }
    } else if (li >= rm.x0 && li < rm.x0 + rm.w) {
      if (lj === rm.z0) { perim = true; side = 2; kk = li - rm.x0; }
      else if (lj === rm.z0 + rm.h) { perim = true; side = 3; kk = li - rm.x0; }
    }
    if (!perim) return E.NONE;
    if (side === rm.side && kk === rm.k) return E.GAP;
    return bay.sector === S.OURO ? E.FRAME : bay.sector === S.FABLED ? E.PANEL : E.WALL;
  }
  private borderEdge(axis: number, gi: number, gj: number, corrA: boolean, corrB: boolean): number {
    const b = axis === 0 ? gj : gi, bm = mod(b, N);
    if (corrA && corrB) return isCorrLine(bm) ? E.NONE : E.WALL;
    if (bm === 14 || bm === 15) return E.DOOR;
    if (bm >= N - 2) return E.WALL;
    const a = axis === 0 ? gi : gj;
    const m = Math.floor(b / B), k = mod(b, B);
    const slot = mod(m, 6);
    if (slot === 2 || slot === 3) return E.WALL;
    const isDoor = slot === [0, 1, 4, 5][hash32(this.seed, 0xf0, axis, a, Math.floor(b / N)) % 4] || hash01(this.seed, 0xd00, axis, a, m) < 0.25;
    if (!isDoor) return E.WALL;
    const dbl = hash32(this.seed, 0xd01, axis, a, m) % 2 === 0;
    if (k === 2 || (dbl && k === 3)) return E.DOOR;
    return E.WALL;
  }
  private edgeCompute(axis: number, gi: number, gj: number): number {
    const own = baseEdge(this.baseAt(gi, gj), axis, gi, gj);
    if (own !== null) return own;
    if (inCells(this.baseAt(gi, gj), gi, gj, 20)) return E.NONE;
    const gA = axis === 0 ? [gi - 1, gj] : [gi, gj - 1];
    const corrB = this.corrAtCell(gi, gj), corrA = this.corrAtCell(gA[0], gA[1]);
    if (!corrA && !corrB) return this.garageEdge(axis, gi, gj);
    return this.borderEdge(axis, gi, gj, corrA, corrB);
  }
  edge(axis: number, gi: number, gj: number): number {
    const ch = this.chunk(Math.floor(gi / N), Math.floor(gj / N));
    const i = mod(gi, N), j = mod(gj, N);
    return (axis === 0 ? ch.ev : ch.eh)[j * N + i];
  }
  isSolidAt(axis: number, gi: number, gj: number) { return isSolidEdge(this.edge(axis, gi, gj)); }

  ceilAt(gi: number, gj: number): number {
    if (this.corrAtCell(gi, gj)) return CORR_H;
    const bay = this.bayAt(Math.floor(gi / B), Math.floor(gj / B));
    if (bay.roof && this.inRoom(bay, gi, gj)) return 3.0;
    return bay.h;
  }
  roofAt(gi: number, gj: number): boolean {
    if (this.corrAtCell(gi, gj)) return false;
    const bay = this.bayAt(Math.floor(gi / B), Math.floor(gj / B));
    return bay.roof && this.inRoom(bay, gi, gj);
  }
  inRoom(bay: Bay, gi: number, gj: number): boolean {
    const r = bay.room;
    if (!r) return false;
    const li = mod(gi, B), lj = mod(gj, B);
    return li >= r.x0 && li < r.x0 + r.w && lj >= r.z0 && lj < r.z0 + r.h;
  }
  ceilAtPos(x: number, z: number) { return this.ceilAt(Math.floor(x / C), Math.floor(z / C)); }

  chunk(cx: number, cz: number): Chunk {
    const key = cx + "," + cz;
    let ch = this.chunks.get(key);
    if (!ch) {
      ch = new Chunk(cx, cz, this.isCorr(cx, cz));
      this.chunks.set(key, ch);
      this.generate(ch);
    }
    return ch;
  }
  dropFar(pcx: number, pcz: number, keep: number) {
    for (const [k, c] of this.chunks) if (Math.abs(c.cx - pcx) > keep || Math.abs(c.cz - pcz) > keep) this.chunks.delete(k);
  }

  private generate(ch: Chunk) {
    const { cx, cz } = ch;
    if (ch.corr) this.genCorridor(ch);
    else {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const gi = cx * N + i, gj = cz * N + j;
        ch.ev[j * N + i] = this.edgeCompute(0, gi, gj);
        ch.eh[j * N + i] = this.edgeCompute(1, gi, gj);
      }
      if (!inCells(this.baseAt(cx * N, cz * N), cx * N, cz * N, N)) this.genGarageProps(ch);
      else for (let i = 3; i < N; i += 5) for (let j = 3; j < N; j += 5)
        ch.fixtures.push({ x: (cx * N + i) * C, z: (cz * N + j) * C, y: 3.3, len: 1.4, wid: 0.15, ang: 0, kind: 0, grp: 2, inten: 1 });
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      for (let ax = 0; ax < 2; ax++) {
        const t = (ax === 0 ? ch.ev : ch.eh)[j * N + i];
        if (t !== E.DOOR) continue;
        const gi = cx * N + i, gj = cz * N + j;
        const b = ax === 0 ? gj : gi;
        const k = mod(b, B);
        const mid = mod(b, N) === 14 || mod(b, N) === 15;
        const dbl = mid || k === 3 || (k === 2 && (ax === 0 ? this.edgeCompute(0, gi, gj + 1) : this.edgeCompute(1, gi + 1, gj)) === E.DOOR);
        ch.doors.push({ id: ax + ":" + gi + ":" + gj, axis: ax as 0 | 1, gi, gj, hinge: k === 3 || mod(b, N) === 15 ? -1 : 1, double: dbl });
      }
    }
    this.buildBoxes(ch);
    if (ch.corr) this.corridorExit(ch);
  }

  private addExit(ch: Chunk, e: ExitDoor) {
    ch.exits.push(e);
    if (e.mass) ch.boxes.push(...e.mass);
    ch.fixtures.push({ x: e.x + Math.cos(e.ang) * 0.14, z: e.z + Math.sin(e.ang) * 0.14, y: 2.45, len: 0.5, wid: 0.09, ang: e.ang + Math.PI / 2, kind: 0, grp: 1, inten: 0.8 });
  }

  private corridorExit(ch: Chunk) {
    const { cx, cz } = ch;
    const bx = Math.floor(cx / 2), bz = Math.floor(cz / 2);
    if (Math.hypot(bx * 2 * CH + CH, bz * 2 * CH + CH) < 200) return;
    const spots: { cx: number; cz: number; side: number; line: number }[] = [];
    for (const x of [bx * 2, bx * 2 + 1]) for (const z of [bz * 2, bz * 2 + 1]) for (const line of [1, N - 1]) {
      const side = [x === bx * 2 ? 0 : 1, z === bz * 2 ? 2 : 3];
      for (const s of side) {
        const nx = x + (s === 0 ? -1 : s === 1 ? 1 : 0), nz = z + (s === 2 ? -1 : s === 3 ? 1 : 0);
        if (!this.isCorr(nx, nz)) spots.push({ cx: x, cz: z, side: s, line });
      }
    }
    if (!spots.length) return;
    const p = spots[hash32(this.seed, 0xe817, bx, bz) % spots.length];
    if (p.cx !== cx || p.cz !== cz) return;
    const hw = T / 2, X0 = cx * CH, Z0 = cz * CH, u = p.line * C;
    const at = [[X0 + hw, Z0 + u, 0], [X0 + CH - hw, Z0 + u, Math.PI], [X0 + u, Z0 + hw, Math.PI / 2], [X0 + u, Z0 + CH - hw, -Math.PI / 2]][p.side];
    this.addExit(ch, { x: at[0], z: at[1], ang: at[2], kind: "corridor", mass: null, h: CORR_H });
  }

  private aisleExit(ch: Chunk, bay: Bay) {
    const { bi, bj, aisle } = bay;
    if (!aisle || mod(aisle === 1 ? bi : bj, 18) !== 17) return;
    const x0 = bi * BAY, z0 = bj * BAY;
    if (Math.hypot(x0, z0) < 200 || this.corrAtCell(bi * B, bj * B) || this.corrAtCell(bi * B + B, bj * B + B)) return;
    if (hash01(this.seed, 0xe818, bi, bj) > 0.7) return;
    const mass = aisle === 1 ? [x0 + BAY - 1.1, z0 + 0.1, x0 + BAY - 0.16, z0 + BAY - 0.1] : [x0 + 0.1, z0 + BAY - 1.1, x0 + BAY - 0.1, z0 + BAY - 0.16];
    const e = aisle === 1 ? { x: mass[0], z: z0 + BAY / 2, ang: Math.PI } : { x: x0 + BAY / 2, z: mass[1], ang: -Math.PI / 2 };
    this.addExit(ch, { ...e, kind: "aisle", mass, h: bay.h });
  }

  private pillarExit(ch: Chunk, bi: number, bj: number, h: number): boolean {
    const x = bi * BAY, z = bj * BAY;
    if (Math.hypot(x, z) < 300 || hash01(this.seed, 0xe819, bi, bj) > 0.002) return false;
    const gi = bi * B, gj = bj * B;
    for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const bay = this.bayAt(bi + dx, bj + dz);
      if (bay.room || bay.aisle || this.corrAtCell(gi + dx * B, gj + dz * B)) return false;
    }
    for (let k = -2; k < 2; k++) if (isSolidEdge(this.edgeCompute(0, gi, gj + k)) || isSolidEdge(this.edgeCompute(1, gi + k, gj))) return false;
    const face = hash32(this.seed, 0xe81a, bi, bj) % 4, ang = face * Math.PI / 2;
    this.addExit(ch, { x: x + Math.round(Math.cos(ang)), z: z + Math.round(Math.sin(ang)), ang, kind: "pillar", mass: [x - 1, z - 1, x + 1, z + 1], h });
    return true;
  }

  private genCorridor(ch: Chunk) {
    const { cx, cz } = ch;
    const r = new RNG(hash32(this.seed, 0xc0de, cx, cz));
    ch.ev.fill(E.NONE); ch.eh.fill(E.NONE);
    const cls = new Int8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (isCorrLine(i) || isCorrLine(j)) cls[j * N + i] = 1;
    const doorways: [number, number, number][] = [];
    for (const bz of [2, 16]) for (const bx of [2, 16]) {
      const w = r.int(5, 8), h = r.int(5, 8), side = r.int(0, 3), id = ch.rooms.length;
      const x0 = side === 0 ? bx : side === 1 ? bx + 12 - w : bx + r.int(0, 12 - w);
      const z0 = side === 2 ? bz : side === 3 ? bz + 12 - h : bz + r.int(0, 12 - h);
      ch.rooms.push({ x0, z0, w, h, type: r.int(0, 5) });
      for (let j = z0; j < z0 + h; j++) for (let i = x0; i < x0 + w; i++) { cls[j * N + i] = 2 + id; ch.rid[j * N + i] = id; }
      for (let k = 0; k < 2; k++) {
        if (side < 2) doorways.push([0, side === 0 ? x0 : x0 + w, z0 + (h >> 1) - k]);
        else doorways.push([1, x0 + (w >> 1) - k, side === 2 ? z0 : z0 + h]);
      }
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (i > 0 && cls[j * N + i] !== cls[j * N + i - 1]) ch.ev[j * N + i] = E.WALL;
      if (j > 0 && cls[j * N + i] !== cls[(j - 1) * N + i]) ch.eh[j * N + i] = E.WALL;
    }
    for (const [ax, i, j] of doorways) (ax === 0 ? ch.ev : ch.eh)[j * N + i] = E.GAP;
    for (let k = 0; k < N; k++) {
      ch.ev[k * N] = this.edgeCompute(0, cx * N, cz * N + k);
      ch.eh[k] = this.edgeCompute(1, cx * N + k, cz * N);
    }
    const sign = (x: number, z: number, ang: number) => ch.fixtures.push({ x, z, y: 2.45, len: 0.52, wid: 0.2, ang, kind: 4, grp: 1, inten: 0.8 });
    for (let k = 0; k < N; k++) {
      const off = T / 2 + 0.03;
      if (ch.ev[k * N] === E.DOOR) { const x = cx * N * C, z = (cz * N + k + 0.5) * C; sign(x - off, z, Math.PI); sign(x + off, z, 0); }
      if (ch.eh[k] === E.DOOR) { const x = (cx * N + k + 0.5) * C, z = cz * N * C; sign(x, z - off, -Math.PI / 2); sign(x, z + off, Math.PI / 2); }
    }
    const tube = (x: number, z: number, ang: number) => ch.fixtures.push({ x, z, y: CORR_H - 0.07, len: 1.25, wid: 0.13, ang, kind: 0, grp: 2, inten: 0.85 });
    for (const line of [1, 15, 29]) for (let k = 3; k < N; k += 4) {
      tube((cx * N + line) * C, (cz * N + k + 0.5) * C, Math.PI / 2);
      tube((cx * N + k + 0.5) * C, (cz * N + line) * C, 0);
    }
    for (const q of ch.rooms) ch.fixtures.push({ x: (cx * N + q.x0 + q.w / 2) * C, z: (cz * N + q.z0 + q.h / 2) * C, y: 2.35, len: 0.14, wid: 0.14, ang: 0, kind: 2, grp: 2, inten: 0.9 });
  }

  private genGarageProps(ch: Chunk) {
    const { cx, cz } = ch;
    const bi0 = cx * (N / B), bj0 = cz * (N / B);
    for (let bj = bj0; bj < bj0 + N / B; bj++) for (let bi = bi0; bi < bi0 + N / B; bi++) {
      const bay = this.bayAt(bi, bj);
      const x0 = bi * BAY, z0 = bj * BAY, mx = x0 + BAY / 2, mz = z0 + BAY / 2;
      const rr = new RNG(hash32(this.seed, 0xf1, bi, bj));
      const h = bay.h;
      this.aisleExit(ch, bay);
      {
        const corner = [this.bayAt(bi - 1, bj - 1), this.bayAt(bi, bj - 1), this.bayAt(bi - 1, bj)];
        const ph = Math.max(h, ...corner.map((c) => c.h));
        const sec = bay.sector;
        const gx = bi * B, gz = bj * B;
        const atExit = (mod(gz, N) === 15 && this.corrAtCell(gx - 1, gz)) || (mod(gx, N) === 15 && this.corrAtCell(gx, gz - 1));
        if (!atExit && !this.corrAtCell(gx, gz) && !this.pillarExit(ch, bi, bj, ph)) {
          let place = true, w = 0.9, d = 0.9, kind = 0;
          if (sec === S.GILD) { place = mod(bi, 2) === 0 && mod(bj, 2) === 0; w = d = 0.75; }
          else if (sec === S.GOTHIC) { w = d = 0.58; kind = 1; }
          else if (sec === S.OURO) { w = d = 0.6; }
          else if (sec === S.GARDEN) { w = d = 1.0; kind = 3; }
          else if (sec === S.FABLED) { w = d = 0.42; kind = 2; }
          else if (bay.round) { w = d = 0.8; kind = 1; }
          else { const q = hash01(this.seed, 0x99, bi, bj); if (q < 0.15) { w = 1.2; d = 0.8; } else if (q < 0.3) { w = 0.8; d = 1.2; } }
          if (place) ch.pillars.push({ x: x0, z: z0, w, d, kind, h: ph, sector: sec });
        }
      }
      const inRoom = (x: number, z: number) => this.inRoom(bay, Math.floor(x / C), Math.floor(z / C));
      const add = (f: Fixture) => { if (!inRoom(f.x, f.z)) ch.fixtures.push(f); };
      switch (bay.sector) {
        case S.AQUILA: {
          const lit = bay.aisle ? 0.92 : bay.h > 5 ? 0.8 : 0.48;
          if (rr.next() < lit) {
            const ang = bay.aisle === 2 ? Math.PI / 2 : 0;
            const ox = ang === 0 ? 0.95 : 0, oz = ang === 0 ? 0 : 0.95;
            add({ x: mx - ox, z: mz - oz, y: h - 0.07, len: 1.25, wid: 0.13, ang, kind: 0, grp: 0, inten: bay.h > 5 ? 1.25 : 0.95 });
            add({ x: mx + ox, z: mz + oz, y: h - 0.07, len: 1.25, wid: 0.13, ang, kind: 0, grp: 0, inten: bay.h > 5 ? 1.25 : 0.95 });
          }
          break;
        }
        case S.GILD:
          if (rr.next() < 0.9) for (const fz of [0.27, 0.73]) for (const fx of [0.3, 0.7]) add({ x: x0 + BAY * fx, z: z0 + BAY * fz, y: h - 0.5, len: 1.25, wid: 0.36, ang: 0, kind: 1, grp: 0, inten: 0.6 });
          break;
        case S.GOTHIC:
          if (rr.next() < 0.9) add({ x: mx, z: mz, y: h - 0.1, len: 0.9, wid: 0.2, ang: rr.next() < 0.5 ? 0 : Math.PI / 2, kind: 0, grp: 0, inten: 1.4 });
          break;
        case S.OURO:
          if (rr.next() < 0.6) add({ x: mx, z: mz, y: h - 0.75, len: 0.7, wid: 0.09, ang: 0, kind: 0, grp: 0, inten: 1.7 });
          if (rr.next() < 0.3) add({ x: x0 + rr.range(1.5, 6), z: z0 + rr.range(1.5, 6), y: 1.9, len: 0.35, wid: 0.2, ang: 0, kind: 3, grp: 0, inten: 1.0 });
          break;
        case S.GARDEN:
          if (rr.next() < 0.8) add({ x: mx, z: mz, y: h - 0.07, len: 1.25, wid: 0.13, ang: 0, kind: 0, grp: 0, inten: 0.8 });
          break;
        default:
          if (rr.next() < 0.6) add({ x: mx, z: mz, y: h - 0.07, len: 1.6, wid: 0.16, ang: Math.PI / 2 * (rr.next() < 0.5 ? 0 : 1), kind: 0, grp: 0, inten: 1.5 });
      }
    }
    for (const p of ch.pillars) {
      if (hash01(this.seed, 0x516, Math.round(p.x), Math.round(p.z)) < 0.07) {
        const face = hash32(this.seed, 0x517, Math.round(p.x), Math.round(p.z)) % 4;
        const ang = face * Math.PI / 2;
        const ox = Math.cos(ang) * (p.w / 2 + 0.03), oz = Math.sin(ang) * (p.d / 2 + 0.03);
        ch.fixtures.push({ x: p.x + ox, z: p.z + oz, y: Math.min(p.h - 0.4, 2.7), len: 0.5, wid: 0.2, ang, kind: 4, grp: 1, inten: 0.55 });
      }
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (let ax = 0; ax < 2; ax++) {
      if ((ax === 0 ? ch.ev : ch.eh)[j * N + i] !== E.DOOR) continue;
      const gi = cx * N + i, gj = cz * N + j;
      const aCorr = ax === 0 ? this.corrAtCell(gi - 1, gj) : this.corrAtCell(gi, gj - 1);
      const x = ax === 0 ? gi * C : (gi + 0.5) * C, z = ax === 0 ? (gj + 0.5) * C : gj * C;
      const hallSide = aCorr ? 1 : -1;
      const ang = ax === 0 ? (hallSide > 0 ? 0 : Math.PI) : (hallSide > 0 ? Math.PI / 2 : -Math.PI / 2);
      const g = ax === 0 ? (aCorr ? this.ceilAt(gi, gj) : this.ceilAt(gi - 1, gj)) : (aCorr ? this.ceilAt(gi, gj) : this.ceilAt(gi, gj - 1));
      ch.fixtures.push({ x: x + Math.cos(ang) * (T / 2 + 0.03), z: z + Math.sin(ang) * (T / 2 + 0.03), y: Math.min(DOORTOP, g - 0.2), len: 0.52, wid: 0.2, ang, kind: 4, grp: 1, inten: 0.6 });
    }
  }

  private buildBoxes(ch: Chunk) {
    const out = ch.boxes;
    const h = T / 2;
    const X0 = ch.cx * CH, Z0 = ch.cz * CH;
    for (let i = 0; i < N; i++) {
      let start = -1;
      for (let j = 0; j <= N; j++) {
        const s = j < N && isSolidEdge(ch.ev[j * N + i]);
        if (s && start < 0) start = j;
        if (!s && start >= 0) { out.push(X0 + i * C - h, Z0 + start * C - h, X0 + i * C + h, Z0 + j * C + h); start = -1; }
      }
    }
    for (let j = 0; j < N; j++) {
      let start = -1;
      for (let i = 0; i <= N; i++) {
        const s = i < N && isSolidEdge(ch.eh[j * N + i]);
        if (s && start < 0) start = i;
        if (!s && start >= 0) { out.push(X0 + start * C - h, Z0 + j * C - h, X0 + i * C + h, Z0 + j * C + h); start = -1; }
      }
    }
    for (const f of furniture(this.baseAt(ch.cx * N, ch.cz * N), ch.cx, ch.cz)) if (f.solid) out.push(f.x0, f.z0, f.x1, f.z1);
    for (const p of ch.pillars) {
      const k = p.kind === 1 ? 0.8 : 1;
      out.push(p.x - (p.w / 2) * k, p.z - (p.d / 2) * k, p.x + (p.w / 2) * k, p.z + (p.d / 2) * k);
    }
  }

  collide(px: number, pz: number, r: number, dyn: number[][] | null): [number, number] {
    let x = px, z = pz;
    const cx0 = Math.floor((x - 2) / CH), cx1 = Math.floor((x + 2) / CH), cz0 = Math.floor((z - 2) / CH), cz1 = Math.floor((z + 2) / CH);
    const push = (b0: number, b1: number, b2: number, b3: number) => {
      const qx = clamp(x, b0, b2), qz = clamp(z, b1, b3);
      const dx = x - qx, dz = z - qz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) return;
      if (d2 < 1e-9) {
        const l = x - b0, rr = b2 - x, t = z - b1, bt = b3 - z;
        const m = Math.min(l, rr, t, bt);
        if (m === l) x = b0 - r; else if (m === rr) x = b2 + r; else if (m === t) z = b1 - r; else z = b3 + r;
        return;
      }
      const d = Math.sqrt(d2);
      x = qx + (dx / d) * r; z = qz + (dz / d) * r;
    };
    for (let it = 0; it < 2; it++) {
      for (let a = cz0; a <= cz1; a++) for (let b = cx0; b <= cx1; b++) {
        const bx = this.chunk(b, a).boxes;
        for (let k = 0; k < bx.length; k += 4) {
          if (x + r < bx[k] || x - r > bx[k + 2] || z + r < bx[k + 1] || z - r > bx[k + 3]) continue;
          push(bx[k], bx[k + 1], bx[k + 2], bx[k + 3]);
        }
      }
      if (dyn) for (const q of dyn) push(q[0], q[1], q[2], q[3]);
    }
    return [x, z];
  }

  los(x0: number, z0: number, x1: number, z1: number, dyn?: number[][]): boolean {
    const dx = x1 - x0, dz = z1 - z0;
    const minx = Math.min(x0, x1), maxx = Math.max(x0, x1), minz = Math.min(z0, z1), maxz = Math.max(z0, z1);
    const slab = (b: number[], k: number) => {
      if (maxx < b[k] || minx > b[k + 2] || maxz < b[k + 1] || minz > b[k + 3]) return false;
      let tmin = 0, tmax = 1;
      if (Math.abs(dx) > 1e-9) { const a = (b[k] - x0) / dx, c = (b[k + 2] - x0) / dx; tmin = Math.max(tmin, Math.min(a, c)); tmax = Math.min(tmax, Math.max(a, c)); }
      else if (x0 < b[k] || x0 > b[k + 2]) return false;
      if (Math.abs(dz) > 1e-9) { const a = (b[k + 1] - z0) / dz, c = (b[k + 3] - z0) / dz; tmin = Math.max(tmin, Math.min(a, c)); tmax = Math.min(tmax, Math.max(a, c)); }
      else if (z0 < b[k + 1] || z0 > b[k + 3]) return false;
      return tmax >= tmin;
    };
    for (let a = Math.floor(minz / CH); a <= Math.floor(maxz / CH); a++) for (let c = Math.floor(minx / CH); c <= Math.floor(maxx / CH); c++) {
      const bx = this.chunk(c, a).boxes;
      for (let k = 0; k < bx.length; k += 4) if (slab(bx, k)) return false;
    }
    if (dyn) for (const q of dyn) if (slab(q, 0)) return false;
    return true;
  }
}
const DOORTOP = 2.45;
const isCorrLine = (k: number) => k < 2 || k >= N - 2 || k === 14 || k === 15;
