// Seeded office layout. The world is a grid of 24 m blocks (= streaming chunks). Each block is partitioned by a BSP on even
// 0.6 m grid lines into rooms; every room owns its own four wall faces (12 cm walls are the gap between faces), so no wall face is ever shared.
// Connectivity is guaranteed by construction: every north/south block border has a door, row 0 is a highway, and inside a block the
// adjacency graph of rooms is joined by a random spanning tree.
import { BM, BN, C, DOOR_H, DOOR_W, HW, RNG, fdiv, hash01, hash32, type RoomKind, type V3 } from "./core";
import type { Built } from "./mesher";

export interface Opening { a: number; b: number; y0: number; y1: number; kind: "door" | "win" | "elev"; ref: number }
export interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface Room {
  id: number; kind: RoomKind; sub: number; bi: number; bj: number;
  x0: number; z0: number; x1: number; z1: number;
  X0: number; Z0: number; X1: number; Z1: number;
  open: Opening[][];
  reserve: Rect[]; cols: Rect[]; area: number; wing: Wing;
  exit?: ExitInfo; doorsMax: number; sideMask: number;
}
export interface Door {
  id: string; axis: 0 | 1; L: number; c: number; ra: number; rb: number;
  swing: 1 | -1; hinge: 1 | -1; kind: "door" | "exit"; exit?: ExitInfo; leafColor: number;
}
export interface Win { id: string; axis: 0 | 1; L: number; a: number; b: number; sill: number; head: number; ra: number; rb: number; kind: 0 | 1 | 2 | 3; boardSide: 1 | -1; trap?: { variant: 0 | 1 | 2; seed: number } }
export interface ExitInfo { id: string; kind: "l5" | "l6" | "l3" | "l71"; eph: boolean; roomId: number; doorId: string; bi: number; bj: number }
export interface Wing { no: number; carpet: V3; lamp: V3; lampK: number; ceilCond: number; dens: number; style: "open" | "cell" | "mixed"; winKind: 0 | 1 | 2; seedF: number }
export interface Link { open: boolean; k: number }
export interface Plan {
  bi: number; bj: number; ox: number; oz: number; rooms: Room[]; doors: Door[]; wins: Win[]; exits: ExitInfo[]; wing: Wing;
  links: { W: Link; E: Link; N: Link; S: Link }; core: boolean; base: boolean; spawn?: { x: number; z: number; yaw: number; roomId: number };
}
export interface StairGeom { Xp: number; Zp: number; X0: number; X1: number; Z0: number; Z1: number; n: number; run: number; rise: number }
export const STEPS = 14, RUN = 0.28, RISE = 0.185;
export function stairGeom(r: Room): StairGeom { const Xp = r.X0 + 2.4; return { Xp, Zp: r.Z0 + 1.5, X0: r.X0, X1: r.X1, Z0: r.Z0, Z1: r.Z1, n: STEPS, run: RUN, rise: RISE }; }

const CARPETS: V3[] = [[0.33, 0.33, 0.34], [0.37, 0.37, 0.36], [0.24, 0.30, 0.41], [0.28, 0.34, 0.43], [0.38, 0.30, 0.22], [0.34, 0.27, 0.21]];
const LAMPS: V3[] = [[0.93, 1.0, 0.92], [0.97, 1.0, 0.98], [1.0, 0.94, 0.82]];

interface Leaf { x0: number; z0: number; x1: number; z1: number; kind: RoomKind; sub: number; maxDoors: number; sideMask: number }

export class World {
  private plans = new Map<string, Plan>();
  builts = new Map<string, Built>();
  exit5: [number, number]; elev: [number, number]; exit6: [number, number]; baseB: [number, number];
  constructor(public seed: number) {
    const r = new RNG(hash32(seed, 7777));
    const ey = r.pick([-6, -5, 5, 6]), ex = r.int(-3, 3);
    this.exit5 = [ex, ey];
    this.exit6 = [ex - 1, ey - Math.sign(ey)];
    let el: [number, number] = [r.int(-1, 1), r.pick([-2, 2])];
    if (el[0] === this.exit6[0] && el[1] === this.exit6[1]) el = [el[0] + 1, el[1]];
    this.elev = el;
    this.baseB = [ex - 1, ey];
  }
  exitAt(bi: number, bj: number): "l5" | "l6" | "l3" | "l71" | null {
    if (bi === this.exit5[0] && bj === this.exit5[1]) return "l5";
    if (bi === this.exit6[0] && bj === this.exit6[1]) return "l6";
    if (bi === this.elev[0] && bj === this.elev[1]) return "l3";
    if (bj === 0 || this.isBase(bi, bj) || Math.max(Math.abs(bi), Math.abs(bj)) < 2) return null;
    const h = hash01(this.seed, bi, bj, 31);
    return h < 0.04 ? "l5" : h < 0.055 ? "l6" : h < 0.07 ? "l3" : h < 0.077 ? "l71" : null;
  }
  isBase(bi: number, bj: number) { return (bi === this.baseB[0] || bi === this.baseB[0] - 1) && bj === this.baseB[1]; }
  core(bi: number, bj: number): boolean {
    if (bj === 0) return false;
    if (this.exitAt(bi, bj)) return true;
    return !this.isBase(bi, bj) && hash01(this.seed, bi, bj, 32) < 0.3;
  }
  wing(bi: number, bj: number): Wing {
    const a = fdiv(bi, 2), b = fdiv(bj, 2), h = (k: number) => hash01(this.seed, a, b, 100 + k);
    const st = h(1);
    const base = CARPETS[hash32(this.seed, a, b, 101) % CARPETS.length];
    const sh = 0.92 + h(2) * 0.16;
    return {
      no: 1 + (hash32(this.seed, a, b, 102) % 24), carpet: [base[0] * sh, base[1] * sh, base[2] * sh], lamp: LAMPS[hash32(this.seed, a, b, 103) % 3],
      lampK: 0.9 + h(4) * 0.2, ceilCond: h(5) < 0.45 ? h(6) * 0.3 : 0.35 + h(6) * 0.65, dens: h(7) < 0.4 ? 0 : h(8),
      style: st < 0.4 ? "open" : st < 0.7 ? "mixed" : "cell", winKind: (hash32(this.seed, a, b, 104) % 3) as 0 | 1 | 2, seedF: h(9),
    };
  }
  link(bi: number, bj: number, axis: 0 | 1): Link {
    const h = hash32(this.seed, bi, bj, 200 + axis);
    if (axis === 0) {
      const lim = this.core(bi, bj - 1) || this.core(bi, bj) ? 18 : 32;
      return { open: true, k: 4 + (h % (lim - 3)) };
    }
    const baseToL5 = bi === this.exit5[0] && bj === this.exit5[1];
    const inBase = bi === this.baseB[0] && bj === this.baseB[1];
    const open = bj === 0 || baseToL5 || inBase || (hash01(this.seed, bi, bj, 210) < 0.5 && !this.core(bi - 1, bj));
    return { open, k: 4 + (h % 32) };
  }

  plan(bi: number, bj: number): Plan {
    const key = bi + "," + bj;
    let p = this.plans.get(key);
    if (!p) { p = this.genPlan(bi, bj); this.plans.set(key, p); }
    return p;
  }
  get spawn() { return this.plan(0, 0).spawn!; }

  private genPlan(bi: number, bj: number): Plan {
    const rng = new RNG(hash32(this.seed, bi, bj, 1));
    const ox = bi * BM, oz = bj * BM, wing = this.wing(bi, bj);
    const links = { W: this.link(bi, bj, 1), E: this.link(bi + 1, bj, 1), N: this.link(bi, bj, 0), S: this.link(bi, bj + 1, 0) };
    const core = this.core(bi, bj), isBase = this.isBase(bi, bj), exitK = this.exitAt(bi, bj);
    const spawnBlock = bi === 0 && bj === 0;
    const style = isBase ? "mixed" : spawnBlock ? "open" : wing.style;
    const SP = { open: { max: 520, stop: 0.6 }, mixed: { max: 330, stop: 0.5 }, cell: { max: 150, stop: 0.45 } }[style];
    const forbid = (vertical: boolean, c: number, r: Rect): boolean => {
      const near = (k: number) => Math.abs(c - (k + 0.5)) < 2.6;
      if (vertical) { if (r.z0 === 0 && near(links.N.k)) return true; if (r.z1 === BN && near(links.S.k)) return true; }
      else { if (r.x0 === 0 && links.W.open && near(links.W.k)) return true; if (r.x1 === BN && links.E.open && !core && near(links.E.k)) return true; }
      return false;
    };
    const rects: Rect[] = [];
    const bsp = (r: Rect, sp: { max: number; stop: number }, hints: { vertical: boolean; c: number[]; match: (q: Rect) => boolean }[], noSplit?: (q: Rect) => boolean) => {
      const w = r.x1 - r.x0, h = r.z1 - r.z0, area = w * h;
      let stop = (w < 12 && h < 12) || (noSplit?.(r) ?? false);
      if (!stop && area <= sp.max && rng.chance(sp.stop)) stop = true;
      if (!stop) {
        const hint = hints.find((q) => q.match(r));
        const wantV = hint ? hint.vertical : w > h ? rng.chance(0.85) : w === h ? rng.chance(0.5) : rng.chance(0.15);
        for (const vertical of [wantV, !wantV]) {
          const lo = vertical ? r.x0 : r.z0, hi = vertical ? r.x1 : r.z1;
          if (hi - lo < 12) continue;
          let cand: number[] = [];
          for (let c = lo + 6; c <= hi - 6; c += 2) if (c % 2 === 0 && !forbid(vertical, c, r)) cand.push(c);
          if (hint && hint.vertical === vertical) { const hc = hint.c.filter((c) => cand.includes(c)); if (hc.length) cand = [hc[0]]; }
          if (!cand.length) continue;
          const c = cand[Math.floor(rng.next() * cand.length)];
          const a = vertical ? { ...r, x1: c } : { ...r, z1: c }, b = vertical ? { ...r, x0: c } : { ...r, z0: c };
          bsp(a, sp, hints, noSplit); bsp(b, sp, hints, noSplit);
          return;
        }
      }
      rects.push(r);
    };
    const leaves: Leaf[] = [];
    const mk = (r: Rect, kind: RoomKind, sub = 0, maxDoors = 99, sideMask = 15): Leaf => { const l = { ...r, kind, sub, maxDoors, sideMask }; leaves.push(l); return l; };
    let main: Rect = { x0: 0, z0: 0, x1: BN, z1: BN };
    let strip: Rect | null = null;
    if (core) {
      main = { x0: 0, z0: 0, x1: 26, z1: BN };
      strip = { x0: 26, z0: 0, x1: BN, z1: BN };
      if (exitK === "l3") { mk({ x0: 26, z0: 0, x1: BN, z1: 3 }, "shaft", 0, 0, 0); mk({ x0: 26, z0: 3, x1: BN, z1: 10 }, "lobby", 0, 1, 4 | 2); strip = { x0: 26, z0: 10, x1: BN, z1: BN }; }
      else if (exitK) { mk({ x0: 26, z0: 0, x1: BN, z1: 8 }, "stair", exitK === "l5" ? 0 : exitK === "l6" ? 1 : 2, 1, 4); strip = { x0: 26, z0: 8, x1: BN, z1: BN }; }
    }
    const first = spawnBlock ? [{ vertical: true, c: [22, 20, 24, 18, 26], match: (q: Rect) => q.x0 === 0 && q.x1 === BN && q.z0 === 0 && q.z1 === BN }, { vertical: false, c: [26, 24, 28, 22, 30], match: (q: Rect) => q.x0 === 0 && q.z0 === 0 && q.x1 < BN && q.z1 === BN }] : [];
    const keepOpen = spawnBlock ? (q: Rect) => q.x0 === 0 && q.z0 === 0 && q.x1 >= 18 && q.x1 <= 26 && q.z1 >= 22 && q.z1 <= 30 : undefined;
    const hallRoll = hash01(this.seed, bi, bj, 60);
    const cuts = [24, 26, 22, 28].filter((c) => !forbid(false, c, main));
    if (!core && !isBase && !spawnBlock && hallRoll < 0.35 && cuts.length) {
      const c = cuts[0], dark = hallRoll < 0.14;
      mk({ ...main, z1: c }, dark ? "cubicle" : "open", dark ? 2 : 1);
      bsp({ ...main, z0: c }, { max: 150, stop: 0.45 }, []);
    } else bsp(main, isBase ? { max: 900, stop: 1 } : SP, first, isBase ? (q: Rect) => (q.x1 - q.x0) * (q.z1 - q.z0) <= 900 : keepOpen);
    const mainCount = rects.length;
    if (strip) bsp(strip, { max: 200, stop: 0.5 }, [], undefined);
    rects.forEach((r, i) => {
      const w = r.x1 - r.x0, h = r.z1 - r.z0, mn = Math.min(w, h), mx = Math.max(w, h);
      let kind: RoomKind; let sub = 0;
      const inStrip = i >= mainCount;
      if (isBase) { kind = "base"; sub = rng.int(0, 2); }
      else if (mn >= 12 && mx >= 16) kind = rng.chance(wing.dens * 0.5 + 0.1) && !spawnBlock ? "cubicle" : "open";
      else if (mn >= 8 && mx >= 12) kind = rng.chance(0.6) ? "meeting" : rng.chance(0.5) ? "cubicle" : "open";
      else if (mn >= 8) kind = rng.chance(0.4) ? "break" : rng.chance(0.4) ? "restroom" : "private";
      else if (mn === 6 && mx === 6) kind = rng.chance(0.55) ? "copy" : "private";
      else kind = rng.chance(0.2) ? "copy" : "private";
      if (inStrip && kind === "open") kind = "meeting";
      mk(r, kind, sub);
    });
    const smalls = () => leaves.filter((l) => (l.kind === "private" || l.kind === "copy") && (l.x1 - l.x0) * (l.z1 - l.z0) <= 80);
    const spawnLeaf = spawnBlock ? leaves.filter((l) => l.kind === "open").sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0))[0] : null;
    if (isBase) {
      const order = bi === this.baseB[0] ? [4, 1, 5, 0, 2, 3, 1] : [8, 1, 7, 6, 4, 1];
      leaves.filter((l) => l.kind === "base").sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0))
        .forEach((l, n) => { l.sub = order[n % order.length]; });
    }
    if (!isBase) {
      let s = smalls();
      if (spawnBlock) {
        const sc = spawnLeaf!;
        const near = (l: Leaf) => Math.hypot((l.x0 + l.x1) / 2 - (sc.x0 + sc.x1) / 2, (l.z0 + l.z1) / 2 - (sc.z0 + sc.z1) / 2);
        s = leaves.filter((l) => l !== sc && l.kind !== "open" && Math.min(l.x1 - l.x0, l.z1 - l.z0) >= 6 && (l.x1 - l.x0) * (l.z1 - l.z0) <= 100).sort((a, b) => near(a) - near(b));
        if (s[0]) { s[0].kind = "cooler"; s[0].maxDoors = 2; }
        const v = s.find((l) => l.kind !== "cooler"); if (v && v !== s[0] && hash01(this.seed, 3) < 2) { v.kind = "vending"; v.maxDoors = 2; }
      } else {
        if (s.length && rng.chance(0.55)) { const l = s.splice(rng.int(0, s.length - 1), 1)[0]; l.kind = "cooler"; l.maxDoors = 2; }
        if (s.length && rng.chance(0.4)) { const l = s.splice(rng.int(0, s.length - 1), 1)[0]; l.kind = "vending"; l.maxDoors = 2; }
        if (s.length && Math.max(Math.abs(bi), Math.abs(bj)) >= 2 && hash01(this.seed, bi, bj, 40) < 0.07) { const l = s.splice(rng.int(0, s.length - 1), 1)[0]; l.kind = "cult"; l.maxDoors = 1; }
        else if (s.length && Math.max(Math.abs(bi), Math.abs(bj)) >= 2 && hash01(this.seed, bi, bj, 41) < 0.09) { const l = s.splice(rng.int(0, s.length - 1), 1)[0]; l.kind = "tbd"; l.maxDoors = 1; }
      }
    }
    const rooms: Room[] = leaves.map((l, id) => ({
      id, kind: l.kind, sub: l.sub, bi, bj, x0: l.x0, z0: l.z0, x1: l.x1, z1: l.z1,
      X0: ox + l.x0 * C + HW, Z0: oz + l.z0 * C + HW, X1: ox + l.x1 * C - HW, Z1: oz + l.z1 * C - HW,
      open: [[], [], [], []], reserve: [], cols: [], area: 0, wing, doorsMax: l.maxDoors, sideMask: l.sideMask,
    }));
    rooms.forEach((r) => { r.area = (r.X1 - r.X0) * (r.Z1 - r.Z0); });
    const doors: Door[] = [], wins: Win[] = [], exits: ExitInfo[] = [];
    interface Adj { a: number; b: number; axis: 0 | 1; line: number; o0: number; o1: number; used: boolean }
    const adj: Adj[] = [];
    for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
      let A = leaves[i], B = leaves[j], ia = i, ib = j;
      if (A.x1 === B.x0 || B.x1 === A.x0) {
        if (B.x1 === A.x0) { [A, B] = [B, A]; [ia, ib] = [ib, ia]; }
        const o0 = Math.max(A.z0, B.z0), o1 = Math.min(A.z1, B.z1);
        if (o1 - o0 >= 2) adj.push({ a: ia, b: ib, axis: 1, line: A.x1, o0, o1, used: false });
      } else if (A.z1 === B.z0 || B.z1 === A.z0) {
        if (B.z1 === A.z0) { [A, B] = [B, A]; [ia, ib] = [ib, ia]; }
        const o0 = Math.max(A.x0, B.x0), o1 = Math.min(A.x1, B.x1);
        if (o1 - o0 >= 2) adj.push({ a: ia, b: ib, axis: 0, line: A.z1, o0, o1, used: false });
      }
    }
    const sideOf = (e: Adj, who: number) => (e.axis === 1 ? (who === e.a ? 0 : 2) : who === e.a ? 1 : 3);
    const allowed = (e: Adj) => !!(leaves[e.a].sideMask & (1 << sideOf(e, e.a))) && !!(leaves[e.b].sideMask & (1 << sideOf(e, e.b)));
    const deg = new Array(leaves.length).fill(0);
    const uf = leaves.map((_, i) => i);
    const find = (x: number): number => (uf[x] === x ? x : (uf[x] = find(uf[x])));
    const order = adj.map((_, i) => i).sort(() => rng.next() - 0.5);
    const useDoor = (e: Adj) => { e.used = true; deg[e.a]++; deg[e.b]++; };
    for (const i of order) {
      const e = adj[i];
      if (!allowed(e) || find(e.a) === find(e.b)) continue;
      if (deg[e.a] >= leaves[e.a].maxDoors || deg[e.b] >= leaves[e.b].maxDoors) continue;
      uf[find(e.a)] = find(e.b); useDoor(e);
    }
    for (const i of order) {
      const e = adj[i];
      if (find(e.a) === find(e.b) || leaves[e.a].kind === "shaft" || leaves[e.b].kind === "shaft") continue;
      uf[find(e.a)] = find(e.b); useDoor(e);
    }
    const loops = style === "open" ? 0.3 : 0.2;
    for (const i of order) {
      const e = adj[i];
      if (e.used || !allowed(e) || !rng.chance(loops) || leaves[e.a].kind === "shaft" || leaves[e.b].kind === "shaft") continue;
      if (deg[e.a] >= Math.min(4, leaves[e.a].maxDoors) || deg[e.b] >= Math.min(4, leaves[e.b].maxDoors)) continue;
      useDoor(e);
    }
    let doorN = 0;
    const regOpen = (room: Room | undefined, side: number, o: Opening) => { if (room) room.open[side].push(o); };
    const addZone = (room: Room | undefined, side: number, c: number, depth = 1.3, half = 0.75) => {
      if (!room) return;
      const R: Rect = side === 0 ? { x0: room.X1 - depth, x1: room.X1, z0: c - half, z1: c + half } : side === 2 ? { x0: room.X0, x1: room.X0 + depth, z0: c - half, z1: c + half }
        : side === 1 ? { x0: c - half, x1: c + half, z0: room.Z1 - depth, z1: room.Z1 } : { x0: c - half, x1: c + half, z0: room.Z0, z1: room.Z0 + depth };
      room.reserve.push(R);
    };
    const wallL = (e: Adj) => (e.axis === 1 ? ox : oz) + e.line * C;
    for (const e of adj) {
      if (!e.used) continue;
      const span = e.o1 - e.o0;
      const cc = span >= 5 ? e.o0 + 2 + Math.floor(rng.next() * ((span - 4) * 2 + 1)) / 2 : (e.o0 + e.o1) / 2;
      const c = (e.axis === 1 ? oz : ox) + cc * C, L = wallL(e);
      const A = rooms[e.a], B = rooms[e.b];
      const id = `${bi},${bj},d${doorN++}`;
      const kindOk = (k: RoomKind) => k !== "stair" && k !== "lobby" && k !== "cooler" && k !== "vending";
      const swing: 1 | -1 = !kindOk(B.kind) ? -1 : !kindOk(A.kind) ? 1 : A.area > B.area ? -1 : 1;
      const d: Door = { id, axis: e.axis, L, c, ra: e.a, rb: e.b, swing, hinge: rng.chance(0.5) ? 1 : -1, kind: "door", leafColor: hash32(this.seed, bi, bj, doorN) % 4 };
      doors.push(d);
      const op: Opening = { a: c - DOOR_W / 2, b: c + DOOR_W / 2, y0: 0, y1: DOOR_H, kind: "door", ref: doors.length - 1 };
      regOpen(A, e.axis === 1 ? 0 : 1, op); regOpen(B, e.axis === 1 ? 2 : 3, op);
      addZone(A, e.axis === 1 ? 0 : 1, c); addZone(B, e.axis === 1 ? 2 : 3, c);
      if (A.kind === "stair" || B.kind === "stair") { }
    }
    const border = (side: "W" | "E" | "N" | "S") => {
      const lk = links[side];
      if (!lk.open) return;
      const axis: 0 | 1 = side === "W" || side === "E" ? 1 : 0;
      const c = (axis === 1 ? oz : ox) + (lk.k + 0.5) * C;
      const cellC = lk.k + 0.5;
      const room = rooms.find((r) => {
        if (r.kind === "shaft") return false;
        if (side === "W") return r.x0 === 0 && r.z0 <= cellC && r.z1 >= cellC;
        if (side === "E") return r.x1 === BN && r.z0 <= cellC && r.z1 >= cellC;
        if (side === "N") return r.z0 === 0 && r.x0 <= cellC && r.x1 >= cellC;
        return r.z1 === BN && r.x0 <= cellC && r.x1 >= cellC;
      });
      if (!room) return;
      const sideIdx = side === "E" ? 0 : side === "S" ? 1 : side === "W" ? 2 : 3;
      const op: Opening = { a: c - DOOR_W / 2, b: c + DOOR_W / 2, y0: 0, y1: DOOR_H, kind: "door", ref: -1 };
      regOpen(room, sideIdx, op); addZone(room, sideIdx, c);
      if (side === "W" || side === "N") {
        const L = axis === 1 ? ox : oz;
        const d: Door = { id: `${bi},${bj},b${side}`, axis, L, c, ra: -1, rb: room.id, swing: 1, hinge: hash32(this.seed, bi, bj, side.charCodeAt(0)) % 2 ? 1 : -1, kind: "door", leafColor: hash32(this.seed, bi, bj, 55) % 4 };
        doors.push(d); op.ref = doors.length - 1;
      }
    };
    border("W"); border("E"); border("N"); border("S");
    if (exitK === "l3") {
      const lob = rooms.find((q) => q.kind === "lobby")!, sh = rooms.find((q) => q.kind === "shaft")!;
      [2.5, 5.8].forEach((dx, i) => {
        const cx = lob.X0 + dx, op: Opening = { a: cx - 0.55, b: cx + 0.55, y0: 0, y1: 2.1, kind: "elev", ref: i };
        lob.open[3].push(op); sh.open[1].push(op);
        lob.reserve.push({ x0: cx - 1.0, x1: cx + 1.0, z0: lob.Z0, z1: lob.Z0 + 1.7 });
      });
    }
    if (exitK) {
      const r = rooms.find((q) => q.kind === "stair" || q.kind === "lobby")!;
      const eph = !(exitK === "l5" && bi === this.exit5[0] && bj === this.exit5[1]) && hash01(this.seed, bi, bj, 33) < 0.6;
      const doorIdx = doors.findIndex((d) => d.rb === r.id || d.ra === r.id);
      const ex: ExitInfo = { id: `${bi},${bj},x`, kind: exitK, eph, roomId: r.id, doorId: doors[doorIdx]?.id ?? "", bi, bj };
      r.exit = ex; exits.push(ex);
      if (doorIdx >= 0) { doors[doorIdx].kind = "exit"; doors[doorIdx].exit = ex; }
    }
    let spawn: Plan["spawn"];
    if (spawnBlock) {
      const sr = rooms[leaves.indexOf(spawnLeaf!)];
      const W = sr.X1 - sr.X0, H = sr.Z1 - sr.Z0, alongZ = H >= W;
      const colsNear = (x: number, z: number) => false && x + z;
      void colsNear;
      spawn = alongZ ? { x: (sr.X0 + sr.X1) / 2 + 0.3, z: sr.Z1 - 1.9, yaw: 0, roomId: sr.id } : { x: sr.X1 - 1.9, z: (sr.Z0 + sr.Z1) / 2 + 0.3, yaw: Math.PI / 2, roomId: sr.id };
    }
    const plan: Plan = { bi, bj, ox, oz, rooms, doors, wins, exits, wing, links, core, base: isBase, spawn };
    this.plans.set(bi + "," + bj, plan);
    for (const r of rooms) {
      if (r.kind !== "open" && r.kind !== "cubicle") continue;
      const Wt = r.x1 - r.x0 - 2, Ht = r.z1 - r.z0 - 2;
      const gap = r.sub === 1 ? 12 : 7, nx = Math.floor(Wt / gap), nz = Math.floor(Ht / gap);
      for (let i = 1; i <= nx; i++) for (let j = 1; j <= nz; j++) {
        const tx = r.x0 + 1 + Math.round((i / (nx + 1)) * Wt - 0.5), tz = r.z0 + 1 + Math.round((j / (nz + 1)) * Ht - 0.5);
        const cx = ox + (tx + 0.5) * C, cz = oz + (tz + 0.5) * C;
        const col: Rect = { x0: cx - 0.3, x1: cx + 0.3, z0: cz - 0.3, z1: cz + 0.3 };
        const bad = r.reserve.some((q) => col.x1 > q.x0 - 0.5 && col.x0 < q.x1 + 0.5 && col.z1 > q.z0 - 0.5 && col.z0 < q.z1 + 0.5);
        if (!bad) r.cols.push(col);
      }
    }
    const spawnWorld = bi === 0 && bj === 0 ? spawn! : this.spawn;
    const base = isBase;
    for (const e of adj) {
      const A = rooms[e.a], B = rooms[e.b];
      const open = A.kind === "open" || A.kind === "cubicle" ? A : B.kind === "open" || B.kind === "cubicle" ? B : null;
      if (!open && !base) continue;
      const other = open === A ? B : A;
      if (e.used || other.kind === "stair" || other.kind === "lobby" || other.kind === "shaft") continue;
      if (e.o1 - e.o0 < 8) continue;
      const forced = spawnBlock && open && open.id === spawn!.roomId;
      const hall = (A.kind === "open" && A.sub === 1) || (B.kind === "open" && B.sub === 1);
      if (!forced && !hall && !rng.chance(base ? 0.5 : 0.5 + wing.dens * 0.15)) continue;
      const L = wallL(e);
      const n = Math.floor((e.o1 - e.o0 - 7) / 4) + 1;
      for (let i = 0; i < n; i++) {
        const s = e.o0 + 2 + 4 * i;
        const a = (e.axis === 1 ? oz : ox) + s * C, b = a + 3 * C;
        const mid = (a + b) / 2;
        const px = e.axis === 1 ? L : mid, pz = e.axis === 1 ? mid : L;
        const far = Math.hypot(px - spawnWorld.x, pz - spawnWorld.z) >= 40;
        const trapRoll = hash01(this.seed, bi, bj, 500 + wins.length);
        const isTrap = !base && far && trapRoll < 0.07;
        const variant = (hash32(this.seed, bi, bj, 600 + wins.length) % 20) / 20;
        const w: Win = {
          id: `${bi},${bj},w${wins.length}`, axis: e.axis, L, a, b, sill: 0.9, head: 2.4, ra: e.a, rb: e.b, kind: base ? 2 : wing.winKind,
          boardSide: A.area >= B.area ? -1 : 1,
          trap: isTrap ? { variant: variant < 0.55 ? 0 : variant < 0.85 ? 1 : 2, seed: hash32(this.seed, bi, bj, wins.length) } : undefined,
        };
        if (isTrap) w.kind = 3;
        wins.push(w);
        const op: Opening = { a, b, y0: w.sill, y1: w.head, kind: "win", ref: wins.length - 1 };
        regOpen(A, e.axis === 1 ? 0 : 1, op); regOpen(B, e.axis === 1 ? 2 : 3, op);
      }
    }
    return plan;
  }

  roomAt(x: number, z: number): Room | null {
    const bi = fdiv(x, BM), bj = fdiv(z, BM), p = this.plan(bi, bj);
    for (const r of p.rooms) if (x >= r.X0 - HW && x <= r.X1 + HW && z >= r.Z0 - HW && z <= r.Z1 + HW) return r;
    return null;
  }
  floorY(x: number, z: number): number {
    const r = this.roomAt(x, z);
    if (!r || r.kind !== "stair") return 0;
    const g = stairGeom(r);
    if (z > g.Zp || z < g.Z0 || x < g.Xp) return 0;
    const k = Math.floor((x - g.Xp) / g.run);
    return k >= g.n ? -g.n * g.rise : -(k + 1) * g.rise;
  }
  prune(bi: number, bj: number, keep = 4) {
    for (const k of [...this.builts.keys()]) { const [a, b] = k.split(",").map(Number); if (Math.abs(a - bi) > keep || Math.abs(b - bj) > keep) this.builts.delete(k); }
    for (const k of [...this.plans.keys()]) { const [a, b] = k.split(",").map(Number); if (Math.abs(a - bi) > keep + 3 || Math.abs(b - bj) > keep + 3) { if (!(a === 0 && b === 0)) this.plans.delete(k); } }
  }
}
