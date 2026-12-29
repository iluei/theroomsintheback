// Seeded tunnel graph, districts, room placement, collision and path queries for Level 3.
import { CELL, CHN, CHM, DX, DZ, ET, DISTRICTS, RNG, clamp, fdiv, hash01, hash32, mod, type RoomKind } from "./core";
import { RoomPlan, planRoom, type RoomSpec, ROOM_SPAN } from "./rooms";

export interface Edge {
  open: boolean; crit: boolean; type: number; aw: number; h: number; spring: number; bars: number; key: number; pocket: boolean;
}
export interface Lamp { x: number; y: number; z: number; kind: "fluor" | "tungsten" | "sodium" | "strip" | "bulb"; state: 0 | 1 | 2 }
export interface Cell {
  i: number; j: number; cx: number; cz: number; kind: 0 | 1 | 2; dist: number; dseed: number; zone: number;
  arms: boolean[]; ed: (Edge | null)[]; hw: number; H: number; F: number; chamber: number; lamp: Lamp | null; haz: number; nroom: RoomSpec | null;
}
interface ChunkGraph { E: Uint8Array; S: Uint8Array }
const ANY = null;
const DOOR_OK: Partial<Record<RoomKind, (number[] | null)[]>> = {
  gen: [[4, 5], ANY, [2, 5], [1, 6]],
  asm: [[1, 2, 3, 5, 6], ANY, [1, 2, 6], ANY],
  hall: [ANY, ANY, ANY, []],
};
export const SC = 4;

const EDGE_SPEC: Record<number, [number, number, number]> = {
  [ET.STD]: [0.8, 2.4, 2.4], [ET.CRAWL]: [0.8, 1.15, 1.15], [ET.SQUEEZE]: [0.18, 2.2, 2.2], [ET.GALLERY]: [1.1, 3.0, 2.2],
  [ET.VAULT]: [0.9, 1.85, 1.4], [ET.MACHINE]: [1.3, 3.2, 3.2], [ET.DOOR]: [0.8, 2.4, 2.4], [ET.ROOMINT]: [2, 3, 3],
};

export class World {
  private cells = new Map<number, Cell>();
  private graphs = new Map<number, ChunkGraph>();
  private edges = new Map<number, Edge>();
  private specs = new Map<number, RoomSpec | null>();
  private plans = new Map<number, RoomPlan>();
  private elev = new Map<number, [number, number] | null>();
  constructor(public seed: number) {}

  private superKind(sx: number, sz: number): RoomKind | null {
    const s = this.seed, r = Math.max(Math.abs(sx), Math.abs(sz));
    if (sx === 0 && sz === 0) return "gen";
    const h = hash01(s, 60, sx, sz);
    if (r === 1) {
      const axis = [[1, 0], [0, 1], [-1, 0], [0, -1]];
      const rot = hash32(s, 61) % 4;
      const k = axis.findIndex((a) => a[0] === sx && a[1] === sz);
      if (k >= 0) { const q = (k + rot) % 4; return q === 0 ? "boil" : q === 1 ? "asm" : h < 0.5 ? "gen" : "asm"; }
      const diag = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      const dk = diag.findIndex((a) => a[0] === sx && a[1] === sz);
      if (dk === hash32(s, 62) % 4) return "sanct";
      return h < 0.4 ? "boil" : h < 0.8 ? "gen" : "asm";
    }
    if (r === 2 && (sx === 0 || sz === 0)) return "elev";
    if (r >= 2 && hash01(s, 59, sx, sz) < 0.25) return "elev";
    if (h < 0.18) return null;
    if (h < 0.46) return "gen";
    if (h < 0.68) return "asm";
    if (h < 0.88) return "boil";
    if (h < 0.94) return "sanct";
    return "hall";
  }
  roomSpecAt(cx: number, cz: number): RoomSpec | null {
    const key = (cx + 8192) * 16384 + (cz + 8192);
    if (this.specs.has(key)) return this.specs.get(key)!;
    let out: RoomSpec | null = null;
    const sx = fdiv(cx, SC), sz = fdiv(cz, SC);
    const px = sx * SC + 1 + (hash32(this.seed, 63, sx, sz) % 2), pz = sz * SC + 1 + (hash32(this.seed, 64, sx, sz) % 2);
    if (px === cx && pz === cz) {
      const kind = this.superKind(sx, sz);
      if (kind) {
        const sp = ROOM_SPAN[kind];
        const doors: number[] = [-1, -1, -1, -1];
        if (kind === "sanct") doors[1] = 4;
        else {
          const ok = DOOR_OK[kind];
          const pick = (side: number) => {
            const h = hash32(this.seed, 70 + side, cx, cz), list = ok?.[side];
            return !list ? sp.lo + (h % (sp.hi - sp.lo + 1)) : list.length ? list[h % list.length] : -1;
          };
          let first = hash32(this.seed, 65, cx, cz) % 4;
          if (pick(first) < 0) first = (first + 2) % 4;
          for (let side = 0; side < 4; side++) {
            const want = side === first || hash01(this.seed, 66 + side, cx, cz) < sp.doorP;
            if (want) doors[side] = pick(side);
          }
          if (kind === "elev") { doors.fill(-1); doors[first] = sp.lo + (hash32(this.seed, 69, cx, cz) % (sp.hi - sp.lo + 1)); }
        }
        out = { kind, variant: hash32(this.seed, 67, cx, cz) % 3, cx, cz, doors, seed: hash32(this.seed, 68, cx, cz), exitTo: hash01(this.seed, 99, cx, cz) < 0.12 ? "l5" : "l4" };
      }
    }
    this.specs.set(key, out);
    return out;
  }
  plan(cx: number, cz: number): RoomPlan | null {
    const spec = this.roomSpecAt(cx, cz);
    if (!spec) return null;
    const key = (cx + 8192) * 16384 + (cz + 8192);
    let p = this.plans.get(key);
    if (!p) { p = planRoom(spec); this.plans.set(key, p); }
    return p;
  }
  roomsNear(cx: number, cz: number, rad: number, kind?: RoomKind): RoomSpec[] {
    const out: RoomSpec[] = [];
    const sx = fdiv(cx, SC), sz = fdiv(cz, SC);
    for (let a = -rad; a <= rad; a++) for (let b = -rad; b <= rad; b++) {
      const x = sx + a, z = sz + b;
      const kx = x * SC + 1 + (hash32(this.seed, 63, x, z) % 2), kz = z * SC + 1 + (hash32(this.seed, 64, x, z) % 2);
      const s = this.roomSpecAt(kx, kz);
      if (s && (!kind || s.kind === kind)) out.push(s);
    }
    return out.sort((p, q) => Math.hypot(p.cx - cx, p.cz - cz) - Math.hypot(q.cx - cx, q.cz - cz));
  }
  private routes = new Map<string, Map<string, number>>();
  stepsTo(x: number, z: number): Map<string, number> {
    const key = `${x},${z}`; let m = this.routes.get(key);
    if (m) return m;
    const start = this.cellAt(x, z); m = new Map([[`${start.i},${start.j}`, 0]]); this.routes.set(key, m);
    const todo: [number, number, number][] = [[start.i, start.j, 0]];
    for (let h = 0; h < todo.length; h++) {
      const [i, j, n] = todo[h]; if (n >= 80) continue;
      this.cell(i, j).ed.forEach((e, d) => {
        const a = i + [1, 0, -1, 0][d], b = j + [0, 1, 0, -1][d], k = `${a},${b}`;
        if (e && !m!.has(k)) { m!.set(k, n + 1); todo.push([a, b, n + 1]); }
      });
    }
    return m;
  }
  nearestElevator(i: number, j: number): [number, number] | null {
    const cx = fdiv(i, CHN), cz = fdiv(j, CHN), key = fdiv(cx, 2) * 4096 + fdiv(cz, 2);
    if (this.elev.has(key)) return this.elev.get(key)!;
    const e = this.roomsNear(cx, cz, 9, "elev")[0];
    const r: [number, number] | null = e ? [e.cx * CHM + CHM / 2, e.cz * CHM + CHM / 2] : null;
    this.elev.set(key, r);
    return r;
  }

  districtAt(i: number, j: number): { id: number; seed: number } {
    const DS = 24;
    const a = fdiv(i, DS), b = fdiv(j, DS);
    let best = 1e9, bid = 0, bs = 0;
    for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) {
      const qa = a + da, qb = b + db;
      const px = (qa + 0.15 + 0.7 * hash01(this.seed, 80, qa, qb)) * DS, pz = (qb + 0.15 + 0.7 * hash01(this.seed, 81, qa, qb)) * DS;
      const d = (i + 0.5 - px) ** 2 + (j + 0.5 - pz) ** 2;
      if (d < best) { best = d; bid = hash32(this.seed, 82, qa, qb) % 5; bs = hash01(this.seed, 83, qa, qb); }
    }
    if (Math.abs(i) < 14 && Math.abs(j) < 14) return { id: 0, seed: bs };
    return { id: bid, seed: bs };
  }
  zoneAt(i: number, j: number): number {
    const a = fdiv(i + 2, 5), b = fdiv(j + 2, 5);
    if (a === 0 && b === 0) return 0;
    const r = hash01(this.seed, 90, a, b);
    return r < 0.34 ? 0 : r < 0.62 ? 1 : r < 0.84 ? 2 : 3;
  }

  private isCand(i: number, j: number) {
    const lx = mod(i, CHN), lz = mod(j, CHN);
    return lx >= 1 && lx <= 6 && lz >= 1 && lz <= 6 && !this.roomSpecAt(fdiv(i, CHN), fdiv(j, CHN)) && hash01(this.seed, 31, i, j) < 0.06;
  }
  isPocket(i: number, j: number): boolean {
    if (!this.isCand(i, j)) return false;
    const h = hash01(this.seed, 31, i, j);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if ((a || b) && this.isCand(i + a, j + b) && hash01(this.seed, 31, i + a, j + b) <= h) return false;
    }
    return true;
  }
  private pocketDir(i: number, j: number) { return hash32(this.seed, 32, i, j) % 4; }
  private bState(i: number, j: number, dir: number): number {
    const cx = fdiv(i, CHN), cz = fdiv(j, CHN);
    const idx = dir === 0 ? mod(j, CHN) : mod(i, CHN);
    const g = hash32(this.seed, 21 + dir, cx, cz) % CHN;
    if (idx === g) return 2;
    return hash01(this.seed, 22 + dir, i, j) < 0.24 ? 1 : 0;
  }
  private graph(cx: number, cz: number): ChunkGraph {
    const key = (cx + 4096) * 8192 + (cz + 4096);
    let g = this.graphs.get(key);
    if (g) return g;
    const rng = new RNG(hash32(this.seed, 11, cx, cz));
    const E = new Uint8Array(CHN * CHN), S = new Uint8Array(CHN * CHN);
    const vis = new Uint8Array(CHN * CHN), pd = new Int8Array(CHN * CHN).fill(-1);
    const i0 = cx * CHN, j0 = cz * CHN;
    let start = -1;
    for (let k = 0; k < CHN * CHN; k++) { if (this.isPocket(i0 + (k % CHN), j0 + ((k / CHN) | 0))) vis[k] = 1; }
    do { start = rng.int(0, CHN * CHN - 1); } while (vis[start]);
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
      if (d === 0) E[cur] = 2; else if (d === 2) E[ni] = 2; else if (d === 1) S[cur] = 2; else S[ni] = 2;
      vis[ni] = 1; pd[ni] = d; st.push(ni);
    }
    const pk = (lx: number, lz: number) => this.isPocket(i0 + lx, j0 + lz);
    const open = (lx: number, lz: number, d: number): boolean => {
      if (d === 0) return lx === CHN - 1 ? this.bOpenAny(i0 + lx, j0 + lz, 0) : E[lz * CHN + lx] > 0;
      if (d === 1) return lz === CHN - 1 ? this.bOpenAny(i0 + lx, j0 + lz, 1) : S[lz * CHN + lx] > 0;
      if (d === 2) return lx === 0 ? this.bOpenAny(i0 - 1, j0 + lz, 0) : E[lz * CHN + lx - 1] > 0;
      return lz === 0 ? this.bOpenAny(i0 + lx, j0 - 1, 1) : S[(lz - 1) * CHN + lx] > 0;
    };
    const setEdge = (lx: number, lz: number, d: number) => {
      if (d === 0) E[lz * CHN + lx] = 1; else if (d === 1) S[lz * CHN + lx] = 1;
      else if (d === 2) E[lz * CHN + lx - 1] = 1; else S[(lz - 1) * CHN + lx] = 1;
    };
    for (let lz = 0; lz < CHN; lz++) for (let lx = 0; lx < CHN; lx++) {
      if (pk(lx, lz)) continue;
      if (lx < CHN - 1 && !E[lz * CHN + lx] && !pk(lx + 1, lz) && rng.next() < 0.09) E[lz * CHN + lx] = 1;
      if (lz < CHN - 1 && !S[lz * CHN + lx] && !pk(lx, lz + 1) && rng.next() < 0.09) S[lz * CHN + lx] = 1;
    }
    for (let lz = 0; lz < CHN; lz++) for (let lx = 0; lx < CHN; lx++) {
      if (pk(lx, lz)) continue;
      let deg = 0;
      for (let d = 0; d < 4; d++) if (open(lx, lz, d)) deg++;
      if (deg !== 1 || rng.next() > 0.55) continue;
      const cand: number[] = [];
      for (let d = 0; d < 4; d++) {
        const nx = lx + DX[d], nz = lz + DZ[d];
        if (nx >= 0 && nz >= 0 && nx < CHN && nz < CHN && !open(lx, lz, d) && !pk(nx, nz)) cand.push(d);
      }
      if (cand.length) setEdge(lx, lz, cand[rng.int(0, cand.length - 1)]);
    }
    g = { E, S };
    this.graphs.set(key, g);
    return g;
  }
  private bOpenAny(i: number, j: number, dir: number): boolean { return this.borderEdge(i, j, dir) > 0; }
  private borderEdge(i: number, j: number, dir: number): number {
    const ai = Math.floor(i / CHN), aj = Math.floor(j / CHN);
    const bi = fdiv(i + (dir === 0 ? 1 : 0), CHN), bj = fdiv(j + (dir === 1 ? 1 : 0), CHN);
    const ra = this.roomSpecAt(ai, aj), rb = this.roomSpecAt(bi, bj);
    if (ra && rb && ai === bi && aj === bj) return 4;
    if (ra || rb) {
      const idx = dir === 0 ? mod(j, CHN) : mod(i, CHN);
      if (ra) return ra.doors[dir] === idx ? 3 : 0;
      return rb!.doors[dir + 2] === idx ? 3 : 0;
    }
    if (ai === bi && aj === bj) {
      const g = this.graph(ai, aj);
      return dir === 0 ? g.E[mod(j, CHN) * CHN + mod(i, CHN)] : g.S[mod(j, CHN) * CHN + mod(i, CHN)];
    }
    return this.bState(i, j, dir);
  }

  edge(i: number, j: number, d: number): Edge {
    let ci = i, cj = j, cd = d;
    if (d === 2) { ci = i - 1; cd = 0; } else if (d === 3) { cj = j - 1; cd = 1; }
    const key = ((ci + 8192) * 16384 + (cj + 8192)) * 2 + cd;
    let e = this.edges.get(key);
    if (e) return e;
    const ai = ci, aj = cj, bi = ci + (cd === 0 ? 1 : 0), bj = cj + (cd === 1 ? 1 : 0);
    let st = 0, pocket = false;
    const pa = this.isPocket(ai, aj), pb = this.isPocket(bi, bj);
    if (pa || pb) {
      pocket = true;
      const dirA = cd;
      if (pa) st = this.pocketDir(ai, aj) === dirA ? 1 : 0;
      else st = this.pocketDir(bi, bj) === dirA + 2 ? 1 : 0;
    } else st = this.borderEdge(ci, cj, cd);
    const dist = this.districtAt(ai, aj);
    let type: number = ET.STD;
    if (st === 4) type = ET.ROOMINT; else if (st === 3) type = ET.DOOR;
    else if (st > 0) {
      const r = hash01(this.seed, 41, key), m = dist.id === 2 ? 0.28 : 0.1;
      const t = [0.5, 0.56, 0.62, 0.72, 0.84];
      type = r < t[0] ? ET.STD : r < t[1] ? ET.CRAWL : r < t[2] ? ET.SQUEEZE : r < t[3] ? ET.GALLERY : r < t[4] - 0.0 + 0 && r < 0.84 ? ET.VAULT : r < 0.84 + m ? ET.MACHINE : ET.STD;
      if (pocket) type = ET.STD;
    }
    const sp = EDGE_SPEC[type];
    let bars = 0;
    const crit = st === 2 || st === 3 || st === 4;
    if (pocket && st === 1) bars = hash01(this.seed, 43, key) < 0.5 ? 2 : 1;
    else if (st === 1 && !crit && type !== ET.CRAWL && type !== ET.SQUEEZE && hash01(this.seed, 42, key) < 0.24) bars = hash01(this.seed, 43, key) < 0.16 ? 2 : 1;
    e = { open: st > 0, crit, type, aw: sp[0], h: sp[1], spring: sp[2], bars, key, pocket };
    this.edges.set(key, e);
    return e;
  }
  gateOpen(e: Edge, gates: Set<number> | null) { return e.bars === 0 || (e.bars === 2 && !!gates && gates.has(e.key)); }
  passable(i: number, j: number, d: number, gates: Set<number> | null): boolean {
    const e = this.edge(i, j, d);
    return e.open && this.gateOpen(e, gates);
  }

  cell(i: number, j: number): Cell {
    const key = (i + 16384) * 32768 + (j + 16384);
    let c = this.cells.get(key);
    if (c) return c;
    const cx = fdiv(i, CHN), cz = fdiv(j, CHN);
    const spec = this.roomSpecAt(cx, cz);
    const dd = this.districtAt(i, j);
    const arms: boolean[] = [], ed: (Edge | null)[] = [];
    let hw = 0.8, H = 2.4, any = 0;
    for (let d = 0; d < 4; d++) {
      const e = this.edge(i, j, d);
      arms.push(e.open); ed.push(e.open ? e : null);
      if (e.open && !spec) { hw = Math.max(hw, e.aw); H = any ? Math.max(H, e.h) : e.h; any++; }
    }
    const pocket = this.isPocket(i, j);
    let chamber = -1, F = 0;
    const h = hash01(this.seed, 50, i, j);
    const nOpen = arms.filter(Boolean).length;
    if (!spec && !pocket && nOpen >= 2 && h < 0.1 && ed.every((e) => !e || (e.aw <= 1.6 && e.type !== ET.SQUEEZE && e.type !== ET.CRAWL)) && (Math.abs(i) > 3 || Math.abs(j) > 3)) {
      chamber = hash32(this.seed, 51, i, j) % 5;
      hw = 1.7; H = 3.8 + hash01(this.seed, 52, i, j) * 1.2;
      F = hash01(this.seed, 53, i, j) < 0.55 && chamber !== 4 ? -0.45 : 0;
    }
    if (pocket) { hw = 1.7; H = 3.2; chamber = 10 + (hash32(this.seed, 54, i, j) % 5); }
    if (any === 0 && !spec && !pocket) H = 2.4;
    if (!spec && !pocket && any > 0) H = Math.max(H, ed.some((e) => e && e.type === ET.VAULT) && nOpen > 0 && ed.every((e) => !e || e.type === ET.VAULT) ? 1.85 : 2.0);
    const zone = this.zoneAt(i, j);
    let lamp: Lamp | null = null;
    if (!spec) {
      const lp = [0.62, 0.4, 0.2, 0.06][zone] * (ed.some((e) => e && e.type === ET.VAULT) ? 0.6 : 1) * (chamber >= 0 ? 1.6 : 1);
      if (pocket ? hash01(this.seed, 55, i, j) < 0.7 : hash01(this.seed, 56, i, j) < lp) {
        const dk = DISTRICTS[dd.id].lamp, rs = hash01(this.seed, 57, i, j);
        lamp = {
          x: (i + 0.5) * CELL, z: (j + 0.5) * CELL, y: F + H - 0.1, kind: pocket ? "bulb" : dk === "tungsten" && rs < 0.3 ? "bulb" : dk,
          state: zone >= 2 ? (rs < 0.35 ? 0 : rs < 0.6 ? 1 : 2) : (rs < 0.72 ? 0 : rs < 0.88 ? 1 : 2),
        };
        if (pocket) lamp.state = 0;
      }
    }
    let haz = 0;
    if (!spec && !pocket && (Math.abs(i - 3) > 6 || Math.abs(j - 3) > 6)) {
      const r = hash01(this.seed, 58, i, j);
      if (r < 0.03) haz = 1; else if (r < 0.055) haz = 2; else if (r < 0.075) haz = 3;
      if (nOpen < 2 || chamber >= 0) haz = 0;
    }
    c = { i, j, cx: (i + 0.5) * CELL, cz: (j + 0.5) * CELL, kind: spec ? 2 : pocket ? 1 : 0, dist: dd.id, dseed: dd.seed, zone, arms, ed, hw, H, F, chamber, lamp, haz, nroom: spec };
    this.cells.set(key, c);
    return c;
  }
  cellAt(x: number, z: number): Cell { return this.cell(Math.floor(x / CELL), Math.floor(z / CELL)); }

  private inCell(c: Cell, lx: number, lz: number, gates: Set<number> | null): boolean {
    const h = c.hw;
    if (lx >= -h && lx <= h && lz >= -h && lz <= h) return true;
    const arm = (d: number, along: number, lat: number) => {
      const e = c.ed[d];
      if (!e) return false;
      if (along > 1.97 && !this.gateOpen(e, gates)) return false;
      return along <= 2.0 + 0.001 && Math.abs(lat) <= e.aw;
    };
    if (lx > h) return arm(0, lx, lz);
    if (lx < -h) return arm(2, -lx, lz);
    if (lz > h) return arm(1, lz, lx);
    return arm(3, -lz, lx);
  }
  freeP(x: number, z: number, gates: Set<number> | null): boolean {
    const c = this.cellAt(x, z);
    if (c.kind === 2) {
      const p = this.plan(c.nroom!.cx, c.nroom!.cz)!;
      return p.free(x, z);
    }
    return this.inCell(c, x - c.cx, z - c.cz, gates);
  }
  circleFree(x: number, z: number, r: number, gates: Set<number> | null): boolean {
    if (!this.freeP(x, z, gates)) return false;
    for (let a = 0; a < 8; a++) {
      const t = a * 0.7854;
      if (!this.freeP(x + Math.cos(t) * r, z + Math.sin(t) * r, gates)) return false;
    }
    return true;
  }
  collide(x: number, z: number, nx: number, nz: number, r: number, gates: Set<number> | null): [number, number] {
    const ok = (px: number, pz: number) => this.circleFree(px, pz, r, gates) && !this.hitsBars(this.cellAt(x, z), px, pz, r, gates) && !this.hitsBars(this.cellAt(px, pz), px, pz, r, gates);
    if (ok(nx, nz)) return [nx, nz];
    if (ok(nx, z)) return [nx, z];
    if (ok(x, nz)) return [x, nz];
    return [x, z];
  }
  private hitsBars(c: Cell, x: number, z: number, r: number, gates: Set<number> | null) {
    if (c.kind === 2) return false;
    const lx = x - c.cx, lz = z - c.cz;
    return [lx, lz, -lx, -lz].some((along, d) => { const e = c.ed[d]; return !!e && e.open && !this.gateOpen(e, gates) && along + r > CELL / 2 - 0.03; });
  }
  lightFree(x: number, z: number): boolean {
    const c = this.cellAt(x, z);
    if (c.kind === 2) return this.plan(c.nroom!.cx, c.nroom!.cz)!.lightFree(x, z);
    return this.inCell(c, x - c.cx, z - c.cz, null) || this.inCellBarred(c, x - c.cx, z - c.cz);
  }
  private inCellBarred(c: Cell, lx: number, lz: number): boolean { return this.inCell(c, lx, lz, new Set(c.ed.filter(Boolean).map((e) => e!.key))); }
  floorAt(x: number, z: number, py: number): number {
    const c = this.cellAt(x, z);
    if (c.kind === 2) return this.plan(c.nroom!.cx, c.nroom!.cz)!.floorAt(x, z, py);
    const lx = x - c.cx, lz = z - c.cz;
    return Math.abs(lx) < c.hw && Math.abs(lz) < c.hw ? c.F : 0;
  }
  ceilAt(x: number, z: number, py = 0): number {
    const c = this.cellAt(x, z);
    if (c.kind === 2) return this.plan(c.nroom!.cx, c.nroom!.cz)!.ceilAt(x, z, py);
    const lx = x - c.cx, lz = z - c.cz;
    if (Math.abs(lx) <= c.hw && Math.abs(lz) <= c.hw) return c.H;
    const d = lx > c.hw ? 0 : lx < -c.hw ? 2 : lz > c.hw ? 1 : 3;
    const e = c.ed[d];
    if (!e) return c.H;
    if (e.type === ET.VAULT || e.type === ET.GALLERY) {
      const lat = Math.abs(d % 2 === 0 ? lz : lx);
      const rise = e.h - e.spring;
      const t = clamp(lat / e.aw, 0, 1);
      return e.spring + rise * Math.sqrt(Math.max(0, 1 - t * t));
    }
    return e.h;
  }
  squeezeAt(x: number, z: number): { sq: boolean; axis: number } {
    const c = this.cellAt(x, z);
    if (c.kind === 2) return { sq: false, axis: 0 };
    const lx = x - c.cx, lz = z - c.cz;
    for (let d = 0; d < 4; d++) {
      const e = c.ed[d];
      if (!e || e.type !== ET.SQUEEZE) continue;
      const along = d === 0 ? lx : d === 2 ? -lx : d === 1 ? lz : -lz, lat = d % 2 === 0 ? lz : lx;
      if (along > c.hw - 0.55 && Math.abs(lat) < 0.7) return { sq: true, axis: d % 2 };
    }
    return { sq: false, axis: 0 };
  }
  gateNear(x: number, z: number, gates: Set<number>): { e: Edge; x: number; z: number } | null {
    const c = this.cellAt(x, z);
    let best: { e: Edge; x: number; z: number } | null = null, bd = 1.7;
    for (let d = 0; d < 4; d++) {
      const e = c.ed[d];
      if (!e || e.bars !== 2 || gates.has(e.key)) continue;
      const gx = c.cx + DX[d] * 2, gz = c.cz + DZ[d] * 2, dd = Math.hypot(gx - x, gz - z);
      if (dd < bd) { bd = dd; best = { e, x: gx, z: gz }; }
    }
    return best;
  }

  canPass(e: Edge, size: number) { return !(size >= 1 && e.type === ET.SQUEEZE) && !(size >= 2 && e.type === ET.CRAWL); }
  nextToward(ai: number, aj: number, bi: number, bj: number, gates: Set<number> | null, size = 1, maxN = 700): [number, number] | null {
    if (ai === bi && aj === bj) return null;
    const q: number[] = [ai, aj], par = new Map<number, number>();
    const k = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);
    par.set(k(ai, aj), -1);
    for (let h = 0; h < q.length && h < maxN * 2; h += 2) {
      const ci = q[h], cj = q[h + 1];
      for (let d = 0; d < 4; d++) {
        const e = this.edge(ci, cj, d);
        if (!e.open || !this.gateOpen(e, gates) || !this.canPass(e, size)) continue;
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
  reach(ai: number, aj: number, n: number, gates: Set<number> | null, size = 1): { i: number; j: number; d: number }[] {
    const out = [{ i: ai, j: aj, d: 0 }], seen = new Set<number>([ai * 100003 + aj]);
    for (let h = 0; h < out.length; h++) {
      const c = out[h];
      if (c.d >= n) continue;
      for (let d = 0; d < 4; d++) {
        const e = this.edge(c.i, c.j, d);
        if (!e.open || !this.gateOpen(e, gates) || !this.canPass(e, size)) continue;
        const ni = c.i + DX[d], nj = c.j + DZ[d], k = ni * 100003 + nj;
        if (seen.has(k)) continue;
        seen.add(k); out.push({ i: ni, j: nj, d: c.d + 1 });
      }
    }
    return out;
  }
  los(x0: number, z0: number, x1: number, z1: number): boolean {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.45));
    for (let s = 1; s < n; s++) { const t = s / n; if (!this.lightFree(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; }
    return true;
  }
  spawn(): [number, number] {
    for (let r = 0; r < 40; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const i = 3 + di, j = 3 + dj;
      if (this.cell(i, j).kind !== 2 && this.reach(i, j, 60, null).length >= 600) return [i, j];
    }
    return [3, 3];
  }

  prune(ci: number, cj: number) {
    const cxc = fdiv(ci, CHN), czc = fdiv(cj, CHN);
    const far = (cx: number, cz: number, r: number) => Math.abs(cx - cxc) > r || Math.abs(cz - czc) > r;
    for (const [k, c] of this.cells) if (far(fdiv(c.i, CHN), fdiv(c.j, CHN), 5)) this.cells.delete(k);
    for (const k of [...this.graphs.keys()]) { const cx = Math.floor(k / 8192) - 4096, cz = (k % 8192) - 4096; if (far(cx, cz, 6)) this.graphs.delete(k); }
    if (this.edges.size > 40000) this.edges.clear();
    for (const k of [...this.plans.keys()]) { const cx = Math.floor(k / 16384) - 8192, cz = (k % 16384) - 8192; if (far(cx, cz, 5)) this.plans.delete(k); }
  }
}
