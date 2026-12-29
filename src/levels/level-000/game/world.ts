import { MANILA, insideManila } from "./manila";
import { furnishing } from "./furniture";
import {
  C, N, CH, T, E, Z, BLACKOUT_DEPTH, Chunk, RNG, hash32, hash01, keyOf, floorDiv, EdgeRef,
} from "./core";
import { generateChunk, isBlackoutChunk } from "./gen";

export const ARCH_PIER = 0.07;

export function createInstanceSeed(sessionSeed: number, playerId: string): number {
  let h = 0;
  for (let i = 0; i < playerId.length; i++) h = Math.imul(h ^ playerId.charCodeAt(i), 16777619);
  return hash32(sessionSeed, h >>> 0, 0x150);
}
export function isSharedSightRoomChunk(seed: number, cx: number, cz: number): boolean {
  return hash01(seed, 0x5ee, cx, cz) < 0.00002;
}

export interface Obs {
  px: number;
  pz: number;
  fx: number;
  fz: number;
  inBlackout: boolean;
}
export interface ShiftEvent {
  kind: string;
  chunk: string;
  note: string;
}

export class World {
  seed: number;
  chunks = new Map<string, Chunk>();
  private blackCache = new Map<string, boolean>();
  shifts = 0;
  shiftRng: RNG;
  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.shiftRng = new RNG(hash32(this.seed, 0x51f7));
  }

  has(cx: number, cz: number) {
    return this.chunks.has(keyOf(cx, cz));
  }
  chunk(cx: number, cz: number): Chunk {
    const k = keyOf(cx, cz);
    let c = this.chunks.get(k);
    if (!c) {
      c = generateChunk(this.seed, cx, cz);
      this.chunks.set(k, c);
    }
    return c;
  }
  evict(ccx: number, ccz: number, radius: number) {
    for (const [k, c] of this.chunks) {
      const d = Math.max(Math.abs(c.cx - ccx), Math.abs(c.cz - ccz));
      if (d > (c.modified ? 24 : radius)) this.chunks.delete(k);
    }
  }

  private locate(i: number, j: number): [Chunk, number] {
    const cx = floorDiv(i, N), cz = floorDiv(j, N);
    return [this.chunk(cx, cz), (j - cz * N) * N + (i - cx * N)];
  }
  edge(ax: 0 | 1, i: number, j: number): number {
    const [c, k] = this.locate(i, j);
    return (ax === 0 ? c.ev : c.eh)[k];
  }
  setEdge(ax: 0 | 1, i: number, j: number, t: number) {
    const [c, k] = this.locate(i, j);
    (ax === 0 ? c.ev : c.eh)[k] = t;
    c.modified = true;
    c.version++;
  }
  isSolid(i: number, j: number) {
    const [c, k] = this.locate(i, j);
    return c.solid[k] === 1;
  }
  ceilAt(i: number, j: number) {
    const [c, k] = this.locate(i, j);
    return c.ceil[k];
  }
  holeAt(i: number, j: number) {
    const [c, k] = this.locate(i, j);
    return c.hole[k] === 1;
  }
  zoneAt(i: number, j: number) {
    const [c, k] = this.locate(i, j);
    return c.zone[k];
  }
  redAt(i: number, j: number) {
    const [c, k] = this.locate(i, j);
    return c.red[k] / 255;
  }
  blackoutCell(i: number, j: number): boolean {
    const cx = floorDiv(i, N), cz = floorDiv(j, N);
    const k = keyOf(cx, cz);
    let v = this.blackCache.get(k);
    if (v === undefined) {
      v = isBlackoutChunk(this.seed, cx, cz);
      this.blackCache.set(k, v);
    }
    return v;
  }
  vertexY(vi: number, vj: number): number {
    let s = 0;
    for (let b = -2; b <= 1; b++) for (let a = -2; a <= 1; a++) if (this.blackoutCell(vi + a, vj + b)) s++;
    return -BLACKOUT_DEPTH * (s / 16);
  }
  floorY(x: number, z: number): number {
    if (x > MANILA.x - 20 && z > MANILA.z - 20) return MANILA.y;
    const gx = x / C, gz = z / C;
    const i = Math.floor(gx), j = Math.floor(gz);
    const fx = gx - i, fz = gz - j;
    const a = this.vertexY(i, j), b = this.vertexY(i + 1, j), c = this.vertexY(i, j + 1), d = this.vertexY(i + 1, j + 1);
    return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
  }
  zoneAtPos(x: number, z: number) {
    return this.zoneAt(Math.floor(x / C), Math.floor(z / C));
  }
  holeAtPos(x: number, z: number) {
    return this.holeAt(Math.floor(x / C), Math.floor(z / C));
  }
  hasPost(i: number, j: number): boolean {
    return this.edge(1, i, j) > 0 || this.edge(1, i - 1, j) > 0 || this.edge(0, i, j) > 0 || this.edge(0, i, j - 1) > 0;
  }

  collide(px: number, pz: number, rad: number): { x: number; z: number; exit: boolean } {
    if (px > MANILA.x - 20 && pz > MANILA.z - 20) return insideManila(px, pz, rad);
    let x = px, z = pz, exit = false;
    const boxes: number[] = [];
    const ci = Math.floor(x / C), cj = Math.floor(z / C);
    const h = T / 2;
    for (let j = cj - 1; j <= cj + 2; j++) for (let i = ci - 1; i <= ci + 2; i++) {
      const th = this.edge(1, i, j), tv = this.edge(0, i, j);
      if (th === E.WALL) boxes.push(i * C - h, j * C - h, (i + 1) * C + h, j * C + h);
      else if (th === E.ARCH) {
        boxes.push(i * C - h, j * C - h, i * C + h + ARCH_PIER, j * C + h);
        boxes.push((i + 1) * C - h - ARCH_PIER, j * C - h, (i + 1) * C + h, j * C + h);
      } else if (th === E.EXIT) {
        if (x > i * C && x < (i + 1) * C && Math.abs(z - j * C) < h + 0.06) exit = true;
      }
      if (tv === E.WALL) boxes.push(i * C - h, j * C - h, i * C + h, (j + 1) * C + h);
      else if (tv === E.ARCH) {
        boxes.push(i * C - h, j * C - h, i * C + h, j * C + h + ARCH_PIER);
        boxes.push(i * C - h, (j + 1) * C - h - ARCH_PIER, i * C + h, (j + 1) * C + h);
      } else if (tv === E.EXIT) {
        if (z > j * C && z < (j + 1) * C && Math.abs(x - i * C) < h + 0.06) exit = true;
      }
      if (this.hasPost(i, j)) boxes.push(i * C - h, j * C - h, i * C + h, j * C + h);
    }
    const c0x = floorDiv(Math.floor((x - 2) / C), N), c1x = floorDiv(Math.floor((x + 2) / C), N);
    const c0z = floorDiv(Math.floor((z - 2) / C), N), c1z = floorDiv(Math.floor((z + 2) / C), N);
    for (let cz = c0z; cz <= c1z; cz++) for (let cx = c0x; cx <= c1x; cx++) {
      for (const p of this.chunk(cx, cz).pillars) boxes.push(p.x - p.w / 2, p.z - p.d / 2, p.x + p.w / 2, p.z + p.d / 2);
      boxes.push(...furnishing(this, this.chunk(cx, cz)).boxes);
    }
    for (let it = 0; it < 3; it++) {
      for (let b = 0; b < boxes.length; b += 4) {
        const x0 = boxes[b], z0 = boxes[b + 1], x1 = boxes[b + 2], z1 = boxes[b + 3];
        const qx = Math.max(x0, Math.min(x, x1)), qz = Math.max(z0, Math.min(z, z1));
        let dx = x - qx, dz = z - qz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rad * rad) continue;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2);
          x = qx + (dx / d) * rad; z = qz + (dz / d) * rad;
        } else {
          const l = x - x0, r = x1 - x, t = z - z0, bt = z1 - z;
          const m = Math.min(l, r, t, bt);
          if (m === l) x = x0 - rad; else if (m === r) x = x1 + rad; else if (m === t) z = z0 - rad; else z = z1 + rad;
          dx = 0; dz = 0;
        }
      }
    }
    return { x, z, exit };
  }

  losClear(x0: number, z0: number, x1: number, z1: number): boolean {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return true;
    let i = Math.floor(x0 / C), j = Math.floor(z0 / C);
    const ei = Math.floor(x1 / C), ej = Math.floor(z1 / C);
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(C / dx) : Infinity, tdz = dz !== 0 ? Math.abs(C / dz) : Infinity;
    let tx = dx !== 0 ? ((dx > 0 ? (i + 1) * C - x0 : x0 - i * C) / Math.abs(dx)) : Infinity;
    let tz = dz !== 0 ? ((dz > 0 ? (j + 1) * C - z0 : z0 - j * C) / Math.abs(dz)) : Infinity;
    for (let n = 0; n < 400 && !(i === ei && j === ej); n++) {
      if (tx < tz) {
        const t = this.edge(0, sx > 0 ? i + 1 : i, j);
        if (t === E.WALL || t === E.EXIT) return false;
        i += sx; tx += tdx;
      } else {
        const t = this.edge(1, i, sz > 0 ? j + 1 : j);
        if (t === E.WALL || t === E.EXIT) return false;
        j += sz; tz += tdz;
      }
      if (this.isSolid(i, j)) return false;
    }
    return true;
  }

  private observed(wx: number, wz: number, o: Obs): boolean {
    const dx = wx - o.px, dz = wz - o.pz;
    const d = Math.hypot(dx, dz);
    if (d < 15) return true;
    if (o.inBlackout && d > 6) return false;
    const cos = (dx * o.fx + dz * o.fz) / d;
    if (cos < 0.12) return false;
    return this.losClear(o.px, o.pz, wx - (dx / d) * 0.4, wz - (dz / d) * 0.4);
  }
  private edgeMid(c: Chunk, e: EdgeRef): [number, number] {
    const i = c.cx * N + e.i, j = c.cz * N + e.j;
    return e.ax === 0 ? [i * C, (j + 0.5) * C] : [(i + 0.5) * C, j * C];
  }
  private edgesFree(c: Chunk, edges: EdgeRef[], o: Obs): boolean {
    for (const e of edges) {
      const [wx, wz] = this.edgeMid(c, e);
      if (this.observed(wx, wz, o)) return false;
      const a = e.i + e.j * N, b = e.ax === 0 ? a - 1 : a - N;
      if (c.lock[a] || (b >= 0 && b < N * N && c.lock[b])) return false;
    }
    return true;
  }
  private connected(c: Chunk): boolean {
    const pass = (t: number) => t === E.OPEN || t === E.DOOR || t === E.ARCH;
    const walk = (k: number) => !c.solid[k] && !c.hole[k];
    let total = 0, start = -1;
    for (let k = 0; k < N * N; k++) if (walk(k)) { total++; if (start < 0) start = k; }
    if (start < 0) return true;
    const seen = new Uint8Array(N * N);
    const q = [start];
    seen[start] = 1;
    let n = 0;
    while (q.length) {
      const k = q.pop()!;
      n++;
      const i = k % N, j = (k / N) | 0;
      if (i + 1 < N && !seen[k + 1] && walk(k + 1) && pass(c.ev[k + 1])) { seen[k + 1] = 1; q.push(k + 1); }
      if (i > 0 && !seen[k - 1] && walk(k - 1) && pass(c.ev[k])) { seen[k - 1] = 1; q.push(k - 1); }
      if (j + 1 < N && !seen[k + N] && walk(k + N) && pass(c.eh[k + N])) { seen[k + N] = 1; q.push(k + N); }
      if (j > 0 && !seen[k - N] && walk(k - N) && pass(c.eh[k])) { seen[k - N] = 1; q.push(k - N); }
    }
    return n === total;
  }
  private setLocal(c: Chunk, e: EdgeRef, t: number) {
    (e.ax === 0 ? c.ev : c.eh)[e.j * N + e.i] = t;
  }
  private getLocal(c: Chunk, e: EdgeRef) {
    return (e.ax === 0 ? c.ev : c.eh)[e.j * N + e.i];
  }
  private freeRuns(c: Chunk, a: number, b: number): EdgeRef[][] {
    const list: EdgeRef[] = [];
    const ok = (k: number) => !c.solid[k] && !c.lock[k];
    for (let j = 0; j < N; j++) for (let i = 1; i < N; i++) {
      const k = j * N + i;
      if (ok(k) && ok(k - 1) && c.ev[k] === E.WALL) {
        const ra = c.region[k - 1], rb = c.region[k];
        if ((ra === a && rb === b) || (ra === b && rb === a)) list.push({ ax: 0, i, j });
      }
    }
    for (let j = 1; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      if (ok(k) && ok(k - N) && c.eh[k] === E.WALL) {
        const ra = c.region[k - N], rb = c.region[k];
        if ((ra === a && rb === b) || (ra === b && rb === a)) list.push({ ax: 1, i, j });
      }
    }
    list.sort((p, q) => p.ax - q.ax || (p.ax === 0 ? p.i - q.i || p.j - q.j : p.j - q.j || p.i - q.i));
    const runs: EdgeRef[][] = [];
    let cur: EdgeRef[] = [];
    for (const e of list) {
      const pv = cur[cur.length - 1];
      if (pv && pv.ax === e.ax && (e.ax === 0 ? pv.i === e.i && pv.j + 1 === e.j : pv.j === e.j && pv.i + 1 === e.i)) cur.push(e);
      else { if (cur.length) runs.push(cur); cur = [e]; }
    }
    if (cur.length) runs.push(cur);
    return runs;
  }

  tryShift(pcx: number, pcz: number, o: Obs, visited: Set<string>): ShiftEvent | null {
    const r = this.shiftRng;
    const cands: Chunk[] = [];
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const c = this.chunks.get(keyOf(pcx + dx, pcz + dz));
      if (!c) continue;
      cands.push(c);
      if (visited.has(keyOf(c.cx, c.cz))) cands.push(c, c);
    }
    if (!cands.length) return null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const c = r.pick(cands);
      const kind = r.weighted([["moveLink", 0.4], ["reroute", 0.3], ["feature", 0.3]] as const);
      if (kind === "moveLink") {
        const ls = c.links.filter((l) => !l.locked && l.b !== 0 && !c.leaves[l.a - 1].locked && !c.leaves[l.b - 1].locked);
        if (!ls.length) continue;
        const l = r.pick(ls);
        const runs = this.freeRuns(c, l.a, l.b).filter((run) => run.length >= l.edges.length);
        if (!runs.length) continue;
        const run = r.pick(runs);
        const st = r.int(0, run.length - l.edges.length);
        const ne = run.slice(st, st + l.edges.length);
        if (ne.some((e) => l.edges.some((o2) => o2.ax === e.ax && o2.i === e.i && o2.j === e.j))) continue;
        if (!this.edgesFree(c, l.edges, o) || !this.edgesFree(c, ne, o)) continue;
        for (const e of l.edges) this.setLocal(c, e, E.WALL);
        for (const e of ne) this.setLocal(c, e, l.kind);
        const old = l.edges;
        l.edges = ne.map((e) => ({ ...e }));
        if (!this.connected(c)) {
          for (const e of ne) this.setLocal(c, e, E.WALL);
          for (const e of old) this.setLocal(c, e, l.kind);
          l.edges = old;
          continue;
        }
        return this.commit(c, "moveLink", "A doorway is somewhere else now.");
      }
      if (kind === "reroute") {
        const leafIds = c.leaves.filter((lf) => !lf.solid && !lf.locked && !lf.special).map((lf) => lf.id);
        if (leafIds.length < 3) continue;
        const a = r.pick(leafIds), b = r.pick(leafIds);
        if (a === b || c.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) continue;
        const runs = this.freeRuns(c, a, b);
        if (!runs.length) continue;
        const run = r.pick(runs);
        const w = Math.min(run.length, r.int(1, 2));
        const st = r.int(0, run.length - w);
        const ne = run.slice(st, st + w);
        if (!this.edgesFree(c, ne, o)) continue;
        const kind2 = r.chance(0.7) ? E.DOOR : E.OPEN;
        for (const e of ne) this.setLocal(c, e, kind2);
        c.links.push({ a, b, kind: kind2, edges: ne.map((e) => ({ ...e })), locked: false });
        const rem = c.links.filter((l) => l !== c.links[c.links.length - 1] && !l.locked && l.b !== 0 && !c.leaves[l.a - 1].locked && !c.leaves[l.b - 1].locked);
        if (rem.length && r.chance(0.7)) {
          const l = r.pick(rem);
          if (this.edgesFree(c, l.edges, o)) {
            const old = l.edges.map((e) => this.getLocal(c, e));
            for (const e of l.edges) this.setLocal(c, e, E.WALL);
            if (this.connected(c)) c.links.splice(c.links.indexOf(l), 1);
            else l.edges.forEach((e, n) => this.setLocal(c, e, old[n]));
          }
        }
        return this.commit(c, "reroute", "An intersection connects differently.");
      }
      const fs = c.features.filter((f) => !c.leaves[f.leaf - 1].locked);
      if (!fs.length) continue;
      const f = r.pick(fs);
      if (!this.edgesFree(c, f.edges, o)) continue;
      const on = !f.on;
      const old = f.edges.map((e) => this.getLocal(c, e));
      f.edges.forEach((e) => this.setLocal(c, e, on ? e.type : E.OPEN));
      if (!this.connected(c)) {
        f.edges.forEach((e, n) => this.setLocal(c, e, old[n]));
        continue;
      }
      f.on = on;
      return this.commit(c, "feature", f.kind === "cross" ? (on ? "A corridor is shorter than it was." : "A corridor runs on further.") : on ? "A partition has appeared." : "A room is more open than before.");
    }
    return null;
  }
  private commit(c: Chunk, kind: string, note: string): ShiftEvent {
    c.modified = true;
    c.version++;
    c.lightVersion++;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const n = this.chunks.get(keyOf(c.cx + dx, c.cz + dz));
      if (n && n !== c) n.lightVersion++;
    }
    this.shifts++;
    return { kind, chunk: keyOf(c.cx, c.cz), note };
  }

  trySealRed(c: Chunk, o: Obs): boolean {
    if (c.flavour !== "red" || c.sealed || !c.redEntrance.length) return false;
    const e = c.redEntrance[0];
    const [wx, wz] = this.edgeMid(c, e);
    if (Math.hypot(wx - o.px, wz - o.pz) < 12) return false;
    if (this.observed(wx, wz, o)) return false;
    for (const ed of c.redEntrance) this.setLocal(c, ed, E.WALL);
    c.sealed = true;
    this.commit(c, "seal", "");
    return true;
  }

  findChunk(pred: (c: Chunk) => boolean, maxR = 40): Chunk | null {
    for (let rr = 0; rr <= maxR; rr++) {
      for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== rr) continue;
        const cx = dx, cz = dz;
        const c = this.chunk(cx, cz);
        if (pred(c)) return c;
      }
    }
    return null;
  }
}

export { CH, Z };
