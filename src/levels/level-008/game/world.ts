// The cave: a seeded graph of chambers and passages turned into ONE signed field. field(p) > 0 is air, < 0 is rock.
// Meshing, collision, formations, water, spawns, lighting and the audit all ask this file.
import { RNG, hash32, hash01, clamp, lerp, smooth, makeNoise, type Noise3 } from "./core";

export type PassKind = "tube" | "canyon" | "crawl" | "rough" | "lane" | "exit" | "loop" | "path";
export type ChamberKind = "entrance" | "massive" | "breakdown" | "mirror" | "nest" | "base" | "void" | "rottnest" | "movile" | "handy" | "hive" | "shaft" | "small" | "sump" | "wild" | "low" | "junction";
export const PAL = { wild: 0, lime: 1, meg: 2, lane: 3, rott: 4, movile: 5, handy: 6, hive: 7, exit: 8, chalk: 9 } as const;

export interface Lake { x: number; z: number; rx: number; rz: number; depth: number; level: number; hero: boolean }
export interface Node { id: string; kind: ChamberKind; pal: number; x: number; y: number; z: number; rx: number; rz: number; h: number; terr: number; pit: number; lake?: Lake; edges: Edge[] }
export interface Edge { kind: PassKind; pal: number; pts: number[][]; w: number; h: number; road: boolean; a?: Node; b?: Node; len: number; cum: number[]; twist: number; stream: boolean }
export interface Light { x: number; y: number; z: number; r: number; g: number; b: number; range: number; kind: "lamp" | "glow" | "fire" | "sky"; size: number }
export interface Prop { t: string; x: number; y: number; z: number; yaw: number; r: number; h: number; sup: "floor" | "ceil" | "wall"; s?: number; text?: string[] }
export interface Item { id: string; kind: "almond" | "battery" | "food" | "bandage" | "bottle" | "suit" | "heater"; x: number; y: number; z: number; restock?: boolean }
export interface Exit { to: number; x: number; y: number; z: number; how: "walk" | "use" | "noclip" | "tar"; label: string }
export interface Collider { x: number; z: number; y0: number; y1: number; r: number; sharp?: boolean }

export const CAP_R = 0.3, STAND_H = 1.75, CROUCH_H = 1.15, STEP_UP = 0.45, MAX_DOWN = 0.8;
const CELL = 32, WILD = 110, RUN = 8;
const K = 5;

interface Prim { air: boolean; x0: number; x1: number; z0: number; z1: number; d(x: number, y: number, z: number): number; k: number }

export class World {
  nodes: Node[] = [];
  edges: Edge[] = [];
  lights: Light[] = [];
  props: Prop[] = [];
  items: Item[] = [];
  exits: Exit[] = [];
  lakes: Lake[] = [];
  spawn = { x: 0, y: 0, z: 0, yaw: Math.PI };
  private n: Noise3;
  private strataTab = new Float32Array(256);
  private hash = new Map<number, { air: Prim[]; solid: Prim[]; corr: Edge[] }>();
  private wildDone = new Set<string>();
  private colHash = new Map<number, Collider[]>();
  private colSets = new Map<string, Collider[]>();
  readonly N: Record<string, Node> = {};

  constructor(readonly seed: number) {
    this.n = makeNoise(seed);
    const r = new RNG(hash32(seed, 3));
    for (let i = 0; i < 256; i++) this.strataTab[i] = r.next() - 0.5;
    this.layout(r);
    for (const p of this.props) if (p.r > 0) this.addCol("props", { x: p.x, z: p.z, y0: p.y, y1: p.y + p.h, r: p.r });
  }

  private node(id: string, kind: ChamberKind, pal: number, x: number, y: number, z: number, rx: number, rz: number, h: number, r: RNG, o: Partial<Node> = {}): Node {
    const j = id === "ent" || id === "exit" || id.startsWith("lane") ? 0 : 3;
    const nd: Node = { id, kind, pal, x: x + r.range(-j, j), y, z: z + r.range(-j, j), rx, rz, h, terr: 0, pit: 0, edges: [], ...o };
    if (id !== "movEnd") {
      const [ax, az] = id.startsWith("lane") ? [-81, 180] : id === "hive" || id.startsWith("loop") ? [-93, 340] : [nd.x, nd.z];
      nd.x += ax * (K - 1); nd.z += (az - 24) * (K - 1);
    }
    this.nodes.push(nd); this.N[id] = nd;
    return nd;
  }
  private edge(a: Node, b: Node, kind: PassKind, pal: number, w: number, h: number, road = false, via: number[][] = [], o: Partial<Edge> = {}) {
    const raw = [[a.x, a.y, a.z], ...via, [b.x, b.y, b.z]];
    const pts: number[][] = [raw[0]];
    const ra = Math.min(a.rx, a.rz) * 0.75, rb = Math.min(b.rx, b.rz) * 0.75;
    for (let i = 1; i < raw.length; i++) {
      const p = raw[i - 1], q = raw[i], L = Math.hypot(q[0] - p[0], q[2] - p[2]), n = Math.max(1, Math.round(L / 5));
      for (let k = 1; k <= n; k++) pts.push([lerp(p[0], q[0], k / n), 0, lerp(p[2], q[2], k / n)]);
    }
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
    const len = cum[cum.length - 1];
    const s0 = Math.min(ra, len * 0.33), s1 = Math.max(len - rb, len * 0.67);
    if (len > 70 && kind !== "loop" && kind !== "exit" && kind !== "lane") for (let i = 1; i < pts.length - 1; i++) {
      const dx = raw[raw.length - 1][0] - raw[0][0], dz = raw[raw.length - 1][2] - raw[0][2], L = Math.hypot(dx, dz) || 1;
      const m = Math.min(40, len * 0.1) * Math.sin((cum[i] / len) * Math.PI * Math.max(2, Math.round(len / 130)));
      pts[i][0] += (-dz / L) * m; pts[i][2] += (dx / L) * m;
    }
    if (kind !== "loop" && kind !== "exit") for (let i = 1; i < pts.length - 1; i++) {
      const dx = pts[i + 1][0] - pts[i - 1][0], dz = pts[i + 1][2] - pts[i - 1][2], L = Math.hypot(dx, dz) || 1;
      const m = (kind === "canyon" ? 3.2 : kind === "lane" ? 1.6 : 2) * Math.sin(cum[i] / (kind === "canyon" ? 5 : 9) + a.x) * Math.sin((Math.PI * cum[i]) / len);
      pts[i][0] += (-dz / L) * m; pts[i][2] += (dx / L) * m;
    }
    for (let i = 0; i < pts.length; i++) pts[i][1] = lerp(a.y, b.y, clamp((cum[i] - s0) / Math.max(1, s1 - s0), 0, 1));
    pts[pts.length - 1][1] = b.y;
    for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
    const e: Edge = { kind, pal, pts, w, h, road, a, b, len: cum[cum.length - 1], cum, twist: 0, stream: false, ...o };
    this.edges.push(e); a.edges.push(e); b.edges.push(e);
    return e;
  }

  private layout(r: RNG) {
    const N = this.node.bind(this);
    const ent = N("ent", "entrance", PAL.wild, 0, 0, 24, 44, 38, 26, r, { terr: 1.6, pit: 5 });
    ent.lake = { x: -9, z: 22, rx: 20, rz: 23, depth: 2.4, level: -0.45, hero: true };
    const j1 = N("j1", "junction", PAL.lime, -10, 0.5, 103, 8, 9, 8, r);
    const brk = N("brk", "breakdown", PAL.lime, 10, -0.5, 170, 33, 27, 19, r, { terr: 0.9 });
    const mir = N("mir", "mirror", PAL.lime, -4, 0.5, 232, 40, 34, 17, r, { terr: 0.8 });
    mir.lake = { x: mir.x + 19, z: mir.z - 12, rx: 12, rz: 10, depth: 1.0, level: mir.y - 0.45, hero: true };
    const nest = N("nest", "nest", PAL.meg, 8, 2, 295, 40, 32, 22, r);
    const base = N("base", "base", PAL.meg, 0, 2.5, 0, 55, 48, 18, r, { x: 33, z: 292.2 });
    const vd = N("void", "void", PAL.wild, -2, 2, 357, 34, 28, 30, r, { pit: 22 });
    const pre = N("pre", "junction", PAL.exit, 8, 1.5, 398, 10, 10, 8, r);
    const out = N("exit", "small", PAL.exit, 8, 1.5, 448, 5, 5, 5, r);
    this.edge(ent, j1, "tube", PAL.wild, 9, 4.2, true);
    {
      const x = (j1.x + brk.x) / 2, z = (j1.z + brk.z) / 2;
      const gal = N("gallery", "low", PAL.meg, 0, 0, 0, 46, 52, 4.8, r, { x: x / K, z: (z - 24) / K + 24 });
      this.edge(j1, gal, "canyon", PAL.lime, 2.1, 14, true);
      this.edge(gal, brk, "canyon", PAL.lime, 2.1, 14, true);
      gal.lake = { x: gal.x, z: gal.z, rx: 36, rz: 40, depth: 0.9, level: gal.y - 0.45, hero: true };
    }
    this.edge(brk, mir, "rough", PAL.lime, 6, 5.5, true);
    this.edge(mir, nest, "tube", PAL.lime, 8, 4.6, true).twist = 0.35;
    this.edge(nest, vd, "rough", PAL.meg, 5.5, 5, true);
    this.edge(vd, pre, "rough", PAL.exit, 5, 4.5, true);
    this.edge(pre, out, "exit", PAL.exit, 4.6, 4, true);
    this.edge(nest, base, "rough", PAL.meg, 7, 5);

    const lane: Node[][] = [];
    for (let i = 0; i < 3; i++) { lane[i] = []; for (let k = 0; k < 5; k++) lane[i][k] = N(`lane${i}${k}`, "junction", PAL.lane, -104 + i * 23 + r.range(-4, 4), -1, 138 + k * 21 + r.range(-4, 4), 4.2, 4.2, 5, r); }
    const laneE: Edge[] = [];
    for (let k = 0; k < 5; k++) for (let i = 0; i < 2; i++) laneE.push(this.edge(lane[i][k], lane[i + 1][k], "lane", PAL.lane, 2.6 + r.range(0, 0.8), 4));
    for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) laneE.push(this.edge(lane[i][k], lane[i][k + 1], "lane", PAL.lane, 2.4 + r.range(0, 0.9), 4.2));
    laneE.push(this.edge(lane[0][1], lane[1][2], "lane", PAL.lane, 2.5, 3.8));
    for (let k = 0; k < 4; k++) { laneE[10 + 4 + k].stream = true; laneE[10 + 4 + k].w = 4.2; }
    this.edge(brk, lane[2][0], "rough", PAL.lane, 3.4, 3.6);
    this.edge(lane[2][4], mir, "rough", PAL.lane, 3.4, 3.6);
    const inst = N("inst", "small", PAL.chalk, -138, -1, 204, 11, 11, 8, r);
    this.edge(lane[0][3], inst, "crawl", PAL.lime, 2.2, 1.25);

    const fac = N("fac", "small", PAL.lime, 48, 0.5, 106, 15, 14, 9, r);
    this.edge(j1, fac, "rough", PAL.lime, 3, 3.2);
    const sump = N("sump", "sump", PAL.wild, -52, -1, 106, 17, 16, 14, r);
    this.edge(j1, sump, "tube", PAL.wild, 5.5, 3.2).twist = -0.5;
    const tar = N("tar", "small", PAL.wild, 66, -1.5, 188, 13, 13, 10, r);
    this.edge(brk, tar, "crawl", PAL.wild, 2.2, 1.25);
    const mov = N("movile", "movile", PAL.movile, 108, -3, 140, 44, 27, 13, r);
    this.edge(brk, mov, "rough", PAL.movile, 3.6, 3.4);
    this.edge(mov, N("movEnd", "junction", PAL.movile, mov.x + 30, mov.y, mov.z, 3, 3, 4, r, { x: mov.x + 30, z: mov.z }), "path", PAL.movile, 3, 3);
    const rott = N("rott", "rottnest", PAL.rott, 130, 0, 236, 68, 64, 56, r);
    this.edge(mir, rott, "rough", PAL.rott, 5, 4.5);
    const shaft = N("shaft", "shaft", PAL.wild, 46, 1, 248, 13, 13, 24, r);
    this.edge(mir, shaft, "canyon", PAL.wild, 1.8, 10);
    const slum = N("slum", "small", PAL.lime, -64, 1, 272, 17, 15, 9, r);
    this.edge(mir, slum, "rough", PAL.lime, 3.4, 3);
    const cerb = N("cerb", "small", PAL.wild, -70, 2, 390, 19, 17, 13, r);
    this.edge(vd, cerb, "tube", PAL.wild, 5, 3.4);
    const hand = N("handy", "handy", PAL.handy, 150, 1, 332, 62, 56, 46, r, { terr: 0.9 });
    this.edge(base, hand, "rough", PAL.handy, 5, 4.6);
    const kav = N("kav", "small", PAL.lime, 240, 0, 358, 26, 24, 18, r);
    this.edge(hand, kav, "tube", PAL.lime, 7, 4);
    const veil = N("veil", "small", PAL.hive, -58, 0, 325, 15, 14, 12, r);
    this.edge(nest, veil, "rough", PAL.hive, 3, 3.2);
    const hive = N("hive", "hive", PAL.hive, -138, -1, 340, 24, 22, 7, r, { terr: 0.6 });
    const lp = N("loopA", "junction", PAL.hive, -48, 0, 348, 4, 4, 4, r, { x: -48, z: 340 }), lq = N("loopB", "junction", PAL.hive, -112, 0, 340, 4, 4, 4, r, { x: -112, z: 340 });
    this.edge(vd, lp, "rough", PAL.hive, 4, 3.4);
    this.edge(lp, lq, "loop", PAL.hive, 4.2, 3.4);
    this.edge(lq, hive, "rough", PAL.hive, 3.4, 3);
    this.edge(veil, hive, "crawl", PAL.hive, 2.2, 1.25);
    const c4 = N("camp4", "small", PAL.meg, 40, 2.5, 340, 9, 9, 7, r);
    this.edge(vd, c4, "rough", PAL.meg, 3.2, 3.2);
    const silver = N("silver", "junction", PAL.chalk, 58, 3, 382, 4, 4, 3, r);
    this.edge(c4, silver, "crawl", PAL.chalk, 1.6, 1.25);

    {
      const gal = this.N.gallery, at = (x: number, z: number) => ({ x: x / K, z: (z - 24) / K + 24 });
      const great = N("great", "massive", PAL.lime, 0, gal.y, 0, 76, 70, 46, r, { ...at(gal.x + 150, gal.z - 5), terr: 1.2, pit: 6 });
      this.edge(gal, great, "rough", PAL.meg, 5, 3.8);
      this.edge(gal, fac, "rough", PAL.wild, 4, 3.4);
    }

    let b = 0;
    const main = [...this.edges];
    const undercuts = (s: Edge) => s.pts.some((p, i) => i > 0 && [0, 0.25, 0.5, 0.75].some((k) => {
      const x = lerp(s.pts[i - 1][0], p[0], k), y = lerp(s.pts[i - 1][1], p[1], k), z = lerp(s.pts[i - 1][2], p[2], k);
      return main.some((m) => this.pathDist(m, x, z) < (m.w + s.w) / 2 + 1.5 && Math.abs(this.along(m, x, z).f - y) > 0.35);
    }));
    const link = (s: Edge) => { if (!undercuts(s)) return; for (const list of [this.edges, s.a!.edges, s.b!.edges]) { const i = list.indexOf(s); if (i >= 0) list.splice(i, 1); } };
    for (const e of main) {
      if (e.len < 110 || e.kind === "exit" || e.kind === "loop" || e.kind === "lane") continue;
      for (const side of [-1, 1]) {
        let last: Node | null = null;
        for (let at = 45 + r.range(0, 30); at < e.len - 45; at += 75 + r.range(0, 30)) {
          let i = 1; while (i < e.cum.length - 1 && e.cum[i] < at) i++;
          const p = e.pts[i], q = e.pts[i - 1], L = Math.hypot(p[0] - q[0], p[2] - q[2]) || 1, out = side * r.range(55, 110);
          const x = p[0] - ((p[2] - q[2]) / L) * out, z = p[2] + ((p[0] - q[0]) / L) * out;
          if (this.nodes.some((n) => Math.hypot(n.x - x, n.z - z) < Math.max(n.rx, n.rz) + 30)) { last = null; continue; }
          const nd: Node = { id: `b${b++}`, kind: "junction", pal: e.pal, x, y: p[1] + r.range(-1.5, 1.5), z, rx: r.range(7, 16), rz: r.range(7, 16), h: r.range(6, 13), terr: 0.6, pit: 0, edges: [] };
          this.nodes.push(nd); this.N[nd.id] = nd;
          const from: Node = { ...nd, x: p[0], y: p[1], z: p[2], rx: 0, rz: 0, edges: [] };
          if (!last || r.chance(0.55)) link(this.edge(from, nd, r.chance(0.3) ? "canyon" : "rough", e.pal, r.range(2.4, 4.5), r.range(3.2, 7)));
          if (last) link(this.edge(last, nd, r.chance(0.5) ? "tube" : "rough", e.pal, r.range(3, 5), 3.6));
          last = nd;
        }
      }
    }

    this.spawn = { x: 10, y: 0.3, z: 6, yaw: Math.PI - 0.6 };
    sump.lake = { x: sump.x - 1, z: sump.z - 4, rx: 8, rz: 7, depth: 1.5, level: sump.y - 0.45, hero: false };
    for (const nd of this.nodes) { if (nd.lake) this.lakes.push(nd.lake); this.addChamber(nd); }
    for (const e of this.edges) this.addPassage(e);
    for (let x = -220 * K; x <= 330 * K; x += WILD) for (let z = 24 - 84 * K; z <= 24 + 476 * K; z += WILD) this.ensureWild(x, z);
    this.addSolids(r);
    this.populate(r);
  }

  private wildNode(i: number, k: number): Node | null {
    const cx = i * WILD + 40, cz = k * WILD + 30;
    if (cx > -230 * K && cx < 320 * K && cz > 24 - 84 * K && cz < 24 + 476 * K) return null;
    const id = `w${i},${k}`;
    if (this.N[id]) return this.N[id];
    const h = (a: number) => hash01(this.seed, i, k, a);
    const nd: Node = { id, kind: "wild", pal: h(9) < 0.6 ? PAL.wild : PAL.lime, x: cx + (h(1) - 0.5) * 40, y: (h(2) - 0.5) * 6, z: cz + (h(3) - 0.5) * 40, rx: 20 + h(4) * 24, rz: 20 + h(5) * 24, h: 14 + h(6) * 24, terr: 1.8, pit: h(7) * 9, edges: [] };
    this.N[id] = nd;
    return nd;
  }
  private ensureWild(x: number, z: number) {
    const ci = Math.floor((x - 40) / WILD), ck = Math.floor((z - 30) / WILD);
    const key = ci + "|" + ck;
    if (this.wildDone.has(key)) return;
    this.wildDone.add(key);
    for (let i = ci - 2; i <= ci + 2; i++) for (let k = ck - 2; k <= ck + 2; k++) {
      const a = this.wildNode(i, k);
      if (!a) continue;
      if (!this.wildDone.has(a.id)) { this.wildDone.add(a.id); this.nodes.push(a); this.addChamber(a); }
      for (const [di, dk, t] of [[1, 0, 11], [0, 1, 12]]) {
        const tag = a.id + ">" + t;
        const b = this.wildNode(i + di, k + dk);
        if (!b || this.wildDone.has(tag)) continue;
        this.wildDone.add(tag);
        const kinds: PassKind[] = ["tube", "rough", "canyon", "rough", "tube"];
        const kd = kinds[hash32(this.seed, i, k, t) % kinds.length];
        const e = this.edge(a, b, kd, a.pal, kd === "canyon" ? 2 : 5 + hash01(this.seed, i, k, t + 5) * 3, kd === "canyon" ? 12 : 4.2);
        this.addPassage(e);
      }
    }
    if (!this.wildDone.has("portals")) {
      this.wildDone.add("portals");
      for (const [from, dir] of [["rott", 1], ["kav", 1], ["cerb", -1], ["inst", -1]] as const) {
        const i = dir > 0 ? Math.ceil((320 * K - 40) / WILD) : Math.floor((-230 * K - 40) / WILD), k = Math.floor((this.N[from].z - 30) / WILD);
        const b = this.wildNode(i, k);
        if (!b) continue;
        if (!this.wildDone.has(b.id)) { this.wildDone.add(b.id); this.nodes.push(b); this.addChamber(b); }
        this.addPassage(this.edge(this.N[from], b, "rough", b.pal, 5, 4));
      }
    }
  }

  private bucket(i: number, k: number) {
    const key = i * 100000 + k;
    let b = this.hash.get(key);
    if (!b) this.hash.set(key, (b = { air: [], solid: [], corr: [] }));
    return b;
  }
  private register(p: Prim) {
    for (let i = Math.floor((p.x0 - 3) / CELL); i <= Math.floor((p.x1 + 3) / CELL); i++)
      for (let k = Math.floor((p.z0 - 3) / CELL); k <= Math.floor((p.z1 + 3) / CELL); k++) {
        const b = this.bucket(i, k);
        (p.air ? b.air : b.solid).push(p);
      }
  }

  private strata(x: number, y: number, z: number): number {
    const yy = y + 0.07 * x - 0.045 * z + 2.6 * this.n(x * 0.035, 0.5, z * 0.035);
    const b = yy / 1.15, i = Math.floor(b), f = b - i;
    const a = this.strataTab[i & 255], c = this.strataTab[(i + 1) & 255];
    return f < 0.84 ? a + (f < 0.12 ? -0.22 * (1 - f / 0.12) : 0) : a + (c - a) * smooth(0.84, 1, f);
  }
  private detail(x: number, y: number, z: number, strata: number, rough: number): number {
    const n = this.n;
    const big = Math.abs(n(x * 0.27, y * 0.36, z * 0.27) - 0.5), mid = Math.abs(n(x * 0.7 + 7, y * 1.15, z * 0.7) - 0.5);
    return this.strata(x, y, z) * strata + (0.17 - big) * 3.1 * rough + (mid - 0.17) * 1.35 * rough + (n(x * 2.1, y * 2.6 + 3, z * 2.1) - 0.5) * 0.24;
  }

  chamberFloor(nd: Node, x: number, z: number): number {
    const n = this.n;
    let pd = 1e9, path: Edge | null = null;
    for (const e of nd.edges) { const d = this.pathDist(e, x, z); if (d < pd) { pd = d; path = e; } }
    const base = path && pd < 13 ? lerp(this.along(path, x, z).f, nd.y, smooth(3, 13, pd)) : nd.y;
    if (nd.id === "ent") {
      const s = this.spawn, bx = nd.x - s.x, bz = nd.z - s.z, t = clamp(((x - s.x) * bx + (z - s.z) * bz) / (bx * bx + bz * bz), 0, 1);
      pd = Math.min(pd, Math.hypot(x - s.x - bx * t, z - s.z - bz * t));
    }
    if (nd.kind === "low") pd += (n(x * 0.17, 8.5, z * 0.17) - 0.5) * 8;
    const away = smooth(2.4, 7, pd);
    let f = base + (n(x * 0.24, 1.5, z * 0.24) - 0.5) * 0.3 + (n(x * 1.1, 2.5, z * 1.1) - 0.5) * 0.1;
    if (nd.kind === "low") f += (n(x * 0.34, 4.5, z * 0.34) - 0.5) * 0.65 - 0.8 * smooth(0.52, 0.68, n(x * 0.12, 11.5, z * 0.12));
    const qx = (x - nd.x) / nd.rx, qz = (z - nd.z) / nd.rz, q = Math.sqrt(qx * qx + qz * qz);
    if (away > 0) {
      let rel = (n(x * 0.14, 3.5, z * 0.14) - 0.5) * 3 + 3.5 * smooth(0.65, 1.05, q);
      if (nd.terr) { const t = n(x / 15 + 5, 7.5, z / 15); rel += nd.terr * (smooth(0.55, 0.585, t) + smooth(0.68, 0.71, t)); }
      if (nd.pit) { const c = n(x / 17 + 11, 9.5, z / 17 + 3); rel -= nd.pit * smooth(0.6, 0.68, c) * (1 - smooth(0.7, 0.95, q)); }
      if (nd.kind === "nest" || nd.kind === "base" || (nd.kind === "small" && nd.id !== "inst")) rel = rel * 0.2;
      if (nd.kind === "low") rel = rel * 0.1 - 0.8 * smooth(0.46, 0.7, n(x / 11 + 3, 2.5, z / 11)) - 0.25 * smooth(0.52, 0.72, n(x / 3.5, 6.5, z / 3.5));
      f += away * rel;
    }
    if (nd.kind === "void") f -= nd.pit * smooth(1.5, 3.2, pd) * (0.7 + 0.6 * n(x * 0.11, 4.5, z * 0.11)) * (1 - smooth(0.85, 1.05, q));
    if (nd.kind === "rottnest") {
      const d = Math.hypot(x - nd.x, z - nd.z);
      f = lerp(f, nd.y + 8 + (n(x * 0.5, 6.5, z * 0.5) - 0.5) * 0.3, smooth(27, 11, d));
    }
    if (nd.kind === "nest") {
      f += 2.6 * smooth(2.5, 10, pd) * smooth(nd.x - 13, nd.x - 19, x) * smooth(nd.z + 26, nd.z + 14, z) * smooth(nd.z - 24, nd.z - 16, z);
    }
    if (nd.id === "tar") f = lerp(f, nd.y - 0.1, smooth(3.6, 2.6, Math.hypot(x - nd.x - 2.5, z - nd.z - 2)));
    const l = nd.lake;
    if (l) {
      const ex = (x - l.x) / l.rx, ez = (z - l.z) / l.rz, e = Math.sqrt(ex * ex + ez * ez) + (n(x * 0.2, 8.5, z * 0.2) - 0.5) * 0.25;
      if (e < 1.18) {
        const bed = nd.y - l.depth * smooth(1.0, 0.45, e) + (n(x * 0.8, 3.1, z * 0.8) - 0.5) * 0.18;
        const inLake = smooth(1.18, 1.0, e);
        f = lerp(f, bed, inLake * smooth(2.2, 4.6, pd));
        const wide = 1.55 + (n(x * 0.21, 4.2, z * 0.21) - 0.5) * 2.2 + (n(x * 0.85, 5.2, z * 0.85) - 0.5) * 0.9;
        const lumpy = base + (n(x * 0.6, 6.2, z * 0.6) - 0.45) * 0.34 + (n(x * 1.8, 7.2, z * 1.8) - 0.5) * 0.14;
        const shelf = Math.max(bed, l.level - 0.3), deck = lerp(Math.max(l.level + 0.12, lumpy), shelf, smooth(wide, wide + 0.75, pd));
        f = lerp(f, deck, inLake * smooth(4.6, 2.2, pd));
      }
      if (e >= 1.07 && e < 1.5) f = Math.max(f, l.level + 0.14 - 2 * smooth(1.35, 1.5, e));
    }
    return f;
  }

  private addChamber(nd: Node) {
    const n = this.n;
    let lx = NaN, lz = NaN, lf = 0, lc = 0;
    const big = nd.kind !== "low" && Math.min(nd.rx, nd.rz) > 14;
    const strataAmp = nd.kind === "junction" || nd.kind === "low" ? 0.6 : big ? 2.2 : 1.1;
    const broken = nd.kind === "breakdown";
    this.register({
      air: true, k: 1.8, x0: nd.x - nd.rx - 8, x1: nd.x + nd.rx + 8, z0: nd.z - nd.rz - 8, z1: nd.z + nd.rz + 8,
      d: (x, y, z) => {
        const top = nd.y + nd.h * 1.5 + 8;
        if (y > top || y < nd.y - nd.pit * 1.5 - 12) return -8;
        const wa = big ? 13 : 3;
        const wx = x + (n(x * 0.052, y * 0.06, z * 0.052) - 0.5) * wa, wz = z + (n(x * 0.052 + 9, y * 0.06, z * 0.052 + 4) - 0.5) * wa;
        const dx = (wx - nd.x) / nd.rx, dz = (wz - nd.z) / nd.rz, qh = Math.sqrt(dx * dx + dz * dz);
        if (qh > 1.45) return -8;
        if (x !== lx || z !== lz) {
          lx = x; lz = z; lf = this.chamberFloor(nd, x, z);
          lc = nd.h * (nd.kind === "nest" || nd.kind === "rottnest" ? 0.85 : 0.62 + 0.66 * n(x / 14, 0.5, z / 14));
        }
        const dy = y - (nd.y + 1.5), qy = dy > 0 ? dy / lc : dy / (nd.pit * 1.3 + 9);
        const q = Math.cbrt(qh * qh * qh + Math.abs(qy * qy * qy));
        let d = (1 - q) * Math.min(nd.rx, nd.rz, lc * 1.4) * 0.85;
        if (d < -7) return d;
        d += this.detail(x, y, z, strataAmp, broken ? 0.6 : big ? 1.15 : 0.7);
        if (big) d += (n(x * 0.14, y * 0.17, z * 0.14) - 0.5) * 4.2;
        if (broken) {
          d += (Math.abs(n(x * 0.42, y * 0.55, z * 0.42) - 0.5) - 0.18) * 3.4;
          const gx = x * 0.9 + z * 0.35, gz = z * 0.9 - x * 0.35;
          const scar = hash01(this.seed, Math.floor(gx / 5.5), Math.floor(gz / 4.3), 5);
          const roof = nd.y + nd.h * 0.62 + (scar < 0.35 ? scar * 5 : 0) + (n(x * 0.5, 2, z * 0.5) - 0.5) * 0.25 - y;
          if (roof < d) d = roof;
        }
        let fl = y - lf;
        const deep = nd.y - 1.2 - y;
        if (deep > 0) fl += smooth(0, 2.5, deep) * this.detail(x * 1.2, y, z * 1.2, 2.2, 1.5);
        return d < fl ? d : fl;
      },
    });
    void lc;
  }

  private boxCache = new WeakMap<number[][], Float64Array>();
  private boxes(p: number[][]) {
    let b = this.boxCache.get(p);
    if (!b) {
      b = new Float64Array(Math.ceil(Math.max(0, p.length - 1) / RUN) * 4);
      for (let r = 0; r * 4 < b.length; r++) {
        const run = p.slice(r * RUN, r * RUN + RUN + 1), xs = run.map((q) => q[0]), zs = run.map((q) => q[2]);
        b.set([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], r * 4);
      }
      this.boxCache.set(p, b);
    }
    return b;
  }

  pathDist(e: Edge, x: number, z: number): number {
    let best = 1e18;
    const p = e.pts, box = this.boxes(p);
    for (let i = 1; i < p.length; i++) {
      if ((i - 1) % RUN === 0) { const b = ((i - 1) / RUN) * 4, gx = Math.max(box[b] - x, 0, x - box[b + 1]), gz = Math.max(box[b + 2] - z, 0, z - box[b + 3]); if (gx * gx + gz * gz > best) { i += RUN - 1; continue; } }
      const ax = p[i - 1][0], az = p[i - 1][2], bx = p[i][0] - ax, bz = p[i][2] - az;
      const t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0, 1);
      const dx = x - ax - bx * t, dz = z - az - bz * t, d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
  private near = { s: 0, t: 0, f: 0 };
  private alongMemo = new WeakMap<Edge, { x: number; z: number; s: number; t: number; f: number }>();
  along(e: Edge, x: number, z: number) {
    let memo = this.alongMemo.get(e);
    if (!memo) this.alongMemo.set(e, (memo = { x: NaN, z: NaN, s: 0, t: 0, f: 0 }));
    const out = this.near;
    if (memo.x === x && memo.z === z) { out.s = memo.s; out.t = memo.t; out.f = memo.f; return out; }
    let best = 1e18;
    const p = e.pts, box = this.boxes(p);
    for (let i = 1; i < p.length; i++) {
      if ((i - 1) % RUN === 0) { const b = ((i - 1) / RUN) * 4, gx = Math.max(box[b] - x, 0, x - box[b + 1]), gz = Math.max(box[b + 2] - z, 0, z - box[b + 3]); if (gx * gx + gz * gz > best) { i += RUN - 1; continue; } }
      const ax = p[i - 1][0], az = p[i - 1][2], bx = p[i][0] - ax, bz = p[i][2] - az, L2 = bx * bx + bz * bz || 1;
      const t = clamp(((x - ax) * bx + (z - az) * bz) / L2, 0, 1);
      const dx = x - ax - bx * t, dz = z - az - bz * t, d = dx * dx + dz * dz;
      if (d < best) { best = d; out.s = bx * dz - bz * dx < 0 ? -Math.sqrt(d) : Math.sqrt(d); out.t = e.cum[i - 1] + t * (e.cum[i] - e.cum[i - 1]); out.f = lerp(p[i - 1][1], p[i][1], t); }
    }
    memo.x = x; memo.z = z; memo.s = out.s; memo.t = out.t; memo.f = out.f;
    return out;
  }

  private addPassage(e: Edge) {
    const n = this.n, hw = e.w / 2, m = hw + 6;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const p of e.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
    let lx = NaN, lz = NaN, s = 0, t = 0, f = 0;
    this.register({
      air: true, k: 0.9, x0: x0 - m, x1: x1 + m, z0: z0 - m, z1: z1 + m,
      d: (x, y, z) => {
        if (x !== lx || z !== lz) { const a = this.along(e, x, z); lx = x; lz = z; s = a.s; t = a.t; f = a.f; }
        const as = s < 0 ? -s : s, h = y - f;
        if (as > hw + 5 || h < -3 || h > e.h + 6) return -8;
        let d: number, floor = h;
        switch (e.kind) {
          case "tube": {
            const half = e.h / 2, R = (hw * hw + half * half) / (2 * half), off = R - half;
            const roll = e.twist * Math.sin(t * 0.16), c = Math.cos(roll), sn = Math.sin(roll);
            const v = h - half * 0.82, u = s * c + v * sn, w = -s * sn + v * c;
            d = R - Math.sqrt(u * u + (Math.abs(w) + off) * (Math.abs(w) + off));
            const lip = Math.max(Math.abs(w - 0.1 - (n(t * 0.3, 2, 2) - 0.5) * 0.25) - 0.27 - (n(x * 1.9, 1, z * 1.9) - 0.5) * 0.12, hw * (0.4 + 0.55 * n(t * 0.22, 1, s < 0 ? 3 : 9)) - Math.abs(u));
            if (lip < d) d = lip;
            d += this.strata(x, y, z) * 0.7 + (n(x * 0.55, y * 0.55, z * 0.55) - 0.5) * 0.8 - Math.abs(n(x * 0.95, y * 0.95, z * 0.95) - 0.5) * 0.55 + 0.14 + (Math.abs(n(x * 1.6, y * 2.2, z * 1.6) - 0.5) - 0.2) * 0.35;
            if (e.twist) {
              let an = Math.atan2(v, s) - t * 0.21;
              an -= Math.round(an / (Math.PI * 2)) * Math.PI * 2;
              d += 0.75 * smooth(0.34, 0.14, Math.abs(an + (n(t * 0.6, 3, 1) - 0.5) * 0.3));
            }
            floor = h + 0.28 * (1 - Math.min(1, (s * s) / (hw * hw)));
            break;
          }
          case "canyon": {
            const up = smooth(2, 6, h), mea = up * 1.5 * Math.sin(t * 0.33 + h * 0.42);
            const flute = this.strata(x * 1.7, y * 1.9, z * 1.7) - Math.abs(n(x * 0.9, y * 2.4, z * 0.9) - 0.5) * 0.9 + 0.22;
            const half = Math.max(0.62, hw + flute * 1.25 + (n(t * 0.4, h * 0.7, s < 0 ? 2 : 8) - 0.5) * 1.1 + up * 0.25 * Math.sin(h * 1.7 + t * 0.6));
            d = half - Math.abs(s - mea) + (n(x * 1.4, y * 3.2, z * 1.4) - 0.5) * 0.3;
            const roof = e.h * (0.75 + 0.45 * n(t * 0.12, 5, 5)) - h - Math.abs(s - mea) * 2.4;
            if (roof < d) d = roof;
            floor = h + 0.34 * smooth(0.65, 0.25, Math.abs(s - 0.25 * Math.sin(t * 0.7)));
            break;
          }
          case "crawl": {
            d = Math.min(hw - as + (n(x * 0.9, y * 0.9, z * 0.9) - 0.5) * 0.6, e.h - h + (n(x * 1.3, 0.5, z * 1.3) - 0.5) * 0.3 - as * as * 0.12);
            break;
          }
          case "lane": {
            const cy = e.h * 0.4, v = (h - cy) * (h > cy ? hw / (e.h - cy) : 1);
            d = hw - Math.sqrt(s * s + v * v) + 0.22 * Math.sin(t * 2.6 + h * 1.4 + 3 * n(t * 0.2, h * 0.3, 0)) + this.strata(x * 1.6, y * 1.6, z * 1.6) * 0.6 + (n(x * 0.8, y * 0.8, z * 0.8) - 0.5) * 0.8;
            if (e.stream) floor = h + 0.55 * smooth(1.25, 0.55, Math.abs(s - hw * 0.45)) * smooth(3, 7, Math.min(t, e.len - t));
            break;
          }
          case "exit": {
            const cy = e.h * 0.45, v = h - cy;
            d = hw - Math.max(as, Math.sqrt(s * s * 0.55 + v * v * (v > 0 ? 1 : 0.4))) + (Math.abs(n(x * 0.75, y * 0.95, z * 0.75) - 0.5) - 0.2) * 2.6 + (Math.abs(n(x * 2.1, y * 2.1, z * 2.1) - 0.5) - 0.2) * 0.8;
            break;
          }
          case "loop": {
            const a = ((t % 16) / 16) * Math.PI * 2, cu = Math.cos(a) * 3, su = Math.sin(a) * 3, cy = e.h * 0.4, v = h - cy;
            d = hw - Math.sqrt(s * s + v * v * 1.3) + (n(cu + 4, h * 0.6 + su, s * 0.6) - 0.5) * 1.5 + (n(cu * 2.5, h * 2 + su * 2, s * 2) - 0.5) * 0.45;
            break;
          }
          default: {
            const cy = e.h * 0.4, v = (h - cy) * (h > cy ? hw / (e.h - cy) : 0.8);
            d = hw - Math.sqrt(s * s + v * v) + this.detail(x, y, z, 0.9, 0.85);
          }
        }
        return d < floor ? d : floor;
      },
    });
    for (let i = Math.floor((x0 - 3) / CELL); i <= Math.floor((x1 + 3) / CELL); i++)
      for (let k = Math.floor((z0 - 3) / CELL); k <= Math.floor((z1 + 3) / CELL); k++) this.bucket(i, k).corr.push(e);
  }

  private solid(x: number, z: number, rad: number, d: (x: number, y: number, z: number) => number) {
    this.register({ air: false, k: 0, x0: x - rad, x1: x + rad, z0: z - rad, z1: z + rad, d });
  }
  spawnGap(x: number, z: number) {
    const s = this.spawn, nd = this.N.ent, bx = nd.x - s.x, bz = nd.z - s.z, t = clamp(((x - s.x) * bx + (z - s.z) * bz) / (bx * bx + bz * bz), -0.3, 1);
    return Math.hypot(x - s.x - bx * t, z - s.z - bz * t);
  }
  private clearOfPaths(nd: Node, x: number, z: number, gap: number) {
    if (nd.id === "ent" && this.spawnGap(x, z) < gap + 4) return false;
    for (const e of nd.edges) if (this.pathDist(e, x, z) < gap) return false;
    if (nd.lake && Math.hypot((x - nd.lake.x) / nd.lake.rx, (z - nd.lake.z) / nd.lake.rz) < 0.45) return false;
    return true;
  }
  private addSolids(r: RNG) {
    const n = this.n;
    for (const nd of this.nodes) {
      if (Math.min(nd.rx, nd.rz) < 16 || nd.kind === "rottnest" || nd.kind === "movile" || nd.kind === "base") continue;
      const cols = nd.kind === "nest" || nd.kind === "void" ? 3 : nd.kind === "handy" ? 2 : 6;
      for (let i = 0, made = 0; i < 40 && made < cols; i++) {
        const a = r.range(0, 6.28), q = r.range(0.35, 0.85), x = nd.x + Math.cos(a) * nd.rx * q, z = nd.z + Math.sin(a) * nd.rz * q, rad = r.range(0.8, 2.4);
        if (!this.clearOfPaths(nd, x, z, rad * 2 + 3)) continue;
        made++;
        const mid = nd.y + nd.h * r.range(0.3, 0.55), H = nd.h, lean = r.range(-0.12, 0.12);
        this.solid(x, z, rad * 4 + 4, (px, py, pz) => {
          const k = (py - mid) / H, rr = rad * (0.6 + 4.2 * k * k) + (n(px * 0.9, py * 0.5, pz * 0.9) - 0.5) * 1.1 + Math.abs(Math.sin(py * 2.3 + n(px * 0.3, 0, pz * 0.3) * 6)) * 0.22;
          return Math.hypot(px - x - (py - mid) * lean, pz - z) - rr;
        });
      }
      for (let i = 0; i < (nd.kind === "nest" ? 0 : 9); i++) {
        const a = r.range(0, 6.28), x = nd.x + Math.cos(a) * nd.rx * 0.86, z = nd.z + Math.sin(a) * nd.rz * 0.86, y = nd.y + r.range(4.5, nd.h * 0.6), ra = r.range(3.5, 7.5), th = r.range(0.35, 0.8);
        if (!this.clearOfPaths(nd, x, z, ra + 1)) continue;
        this.solid(x, z, ra * 1.6, (px, py, pz) => {
          const q = Math.hypot(px - x, pz - z) + (n(px * 0.4, 3, pz * 0.4) - 0.5) * 3.5;
          const v = Math.abs(py - y - (n(px * 0.2, 7, pz * 0.2) - 0.5) * 1.2) - th * clamp(1.4 - q / ra, 0.25, 1);
          return Math.max(v, q - ra) + (n(px * 1.4, py * 2, pz * 1.4) - 0.5) * 0.3;
        });
      }
      if (nd.kind === "entrance" || nd.kind === "wild" || nd.kind === "void") {
        const bz = nd.z + nd.rz * (nd.kind === "void" ? -0.4 : 0.35), by = nd.y + nd.h * (nd.kind === "void" ? 0.38 : 0.42);
        this.solid(nd.x, bz, nd.rx + 4, (px, py, pz) => {
          const u = (px - nd.x) / nd.rx;
          return Math.hypot(py - by - (1 - u * u) * 5 - (n(px * 0.12, 1, 2) - 0.5) * 4, (pz - bz - Math.sin(u * 4) * 4) * 0.55) - 0.9 - u * u * 1.8 - (n(px * 0.35, py * 0.35, pz * 0.35) - 0.5) * 2.6 - Math.abs(n(px * 1.1, py, pz) - 0.5) * 0.9 + Math.max(0, Math.abs(u) - 1.1) * 20;
        });
      }
    }
    const s = this.N.shaft;
    const helix: number[][] = [];
    const a0 = Math.PI * 1.25, TURNS = 1.2, RISE = 7;
    this.solid(s.x, s.z, 17, (px, py, pz) => {
      const rho = Math.hypot(px - s.x, pz - s.z);
      let u = (Math.atan2(pz - s.z, px - s.x) - a0) / (Math.PI * 2);
      u -= Math.floor(u);
      let best = 9;
      for (let k = 0; k < 2; k++) {
        const uu = u + k;
        if (uu > TURNS) continue;
        const top = s.y + uu * RISE, v = Math.max(py - top, top - 0.6 - py, 7.2 - rho, rho - 15);
        if (v < best) best = v;
      }
      return best;
    });
    for (let i = 0; i <= 40; i++) { const u = (i / 40) * (TURNS - 0.03), a = a0 + u * Math.PI * 2; helix.push([s.x + Math.cos(a) * 9.2, s.y + u * RISE, s.z + Math.sin(a) * 9.2]); }
    this.helix = helix;
  }
  helix: number[][] = [];

  field(x: number, y: number, z: number): number {
    const i = Math.floor(x / CELL), k = Math.floor(z / CELL);
    if (x < -220 || x > 330 || z < -60 || z > 500) this.ensureWild(x, z);
    const b = this.hash.get(i * 100000 + k);
    if (!b) return -8;
    let air = -8;
    const A = b.air;
    for (let j = 0; j < A.length; j++) {
      const p = A[j];
      if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
      const d = p.d(x, y, z);
      const h = p.k - Math.abs(air - d);
      air = air > d ? air : d;
      if (h > 0) air += (h * h) / (p.k * 16);
    }
    const S = b.solid;
    for (let j = 0; j < S.length; j++) {
      const p = S[j];
      if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
      const d = p.d(x, y, z);
      if (d < air) air = d;
    }
    const C = b.corr;
    for (let j = 0; j < C.length; j++) {
      const e = C[j];
      if (air >= 1.3) break;
      const a = this.along(e, x, z), as = a.s < 0 ? -a.s : a.s, half = e.kind === "canyon" || e.kind === "crawl" ? 0.66 : 1.15;
      if (as >= half) continue;
      let fl = y - a.f;
      if (e.kind === "tube") fl += 0.28;
      else if (e.kind === "canyon") fl += 0.34;
      if (fl <= air) continue;
      const roof = (e.kind === "crawl" ? 1.3 : 2.35) - (y - a.f);
      const g = Math.min(half - as, fl, roof);
      if (g > air) air = g;
    }
    return air;
  }

  normal(x: number, y: number, z: number, e = 0.15): [number, number, number] {
    const a = this.field(x + e, y, z) - this.field(x - e, y, z), b = this.field(x, y + e, z) - this.field(x, y - e, z), c = this.field(x, y, z + e) - this.field(x, y, z - e);
    const L = Math.hypot(a, b, c) || 1;
    return [a / L, b / L, c / L];
  }
  probe(x: number, y: number, z: number, dir: number, max: number, step = 0.35): number | null {
    if (this.field(x, y, z) <= 0) return null;
    let a = y;
    for (let t = step; t <= max; t += step) {
      const b = y + dir * t;
      if (this.field(x, b, z) <= 0) {
        let lo = a, hi = b;
        for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (this.field(x, m, z) > 0) lo = m; else hi = m; }
        return (lo + hi) / 2;
      }
      a = b;
    }
    return null;
  }
  floorAt(x: number, z: number, from: number, max = 40): number {
    let y = from;
    for (let i = 0; i < 12 && this.field(x, y, z) <= 0; i++) y += 0.3;
    return this.probe(x, y, z, -1, max) ?? from;
  }

  private addCol(key: string, c: Collider) {
    const k = Math.floor(c.x / 8) * 100000 + Math.floor(c.z / 8);
    let l = this.colHash.get(k);
    if (!l) this.colHash.set(k, (l = []));
    l.push(c);
    let s = this.colSets.get(key);
    if (!s) this.colSets.set(key, (s = []));
    s.push(c);
  }
  addColliders(key: string, list: Collider[]) { if (!this.colSets.has(key)) for (const c of list) this.addCol(key, c); }
  removeColliders(key: string) {
    const s = this.colSets.get(key);
    if (!s) return;
    for (const c of s) { const l = this.colHash.get(Math.floor(c.x / 8) * 100000 + Math.floor(c.z / 8)); if (l) { const i = l.indexOf(c); if (i >= 0) l.splice(i, 1); } }
    this.colSets.delete(key);
  }
  colliderAt(x: number, z: number, y0: number, y1: number, rad = CAP_R): Collider | null {
    const i = Math.floor(x / 8), k = Math.floor(z / 8);
    for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) {
      const l = this.colHash.get(a * 100000 + b);
      if (l) for (const c of l) if (y1 > c.y0 && y0 < c.y1 && (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + rad) ** 2) return c;
    }
    return null;
  }
  stand(x: number, y: number, z: number, height: number, up = STEP_UP, down = MAX_DOWN): number | null {
    const top = y + up + 0.04;
    if (this.field(x, top, z) <= 0) return null;
    const g = this.probe(x, top, z, -1, up + down + 0.05, 0.2);
    if (g === null) return null;
    for (let h = 0.55; ; h += 0.4) {
      const hh = Math.min(h, height - 0.2);
      if (this.field(x, g + hh, z) < (hh < 0.8 ? 0.2 : CAP_R - 0.04)) return null;
      if (h >= height - 0.2) break;
    }
    if (this.colliderAt(x, z, g + 0.35, g + height)) return null;
    return g;
  }
  move(p: { x: number; y: number; z: number }, dx: number, dz: number, height: number, jumpY = 0, down = MAX_DOWN): boolean {
    const L = Math.hypot(dx, dz);
    if (!L) return false;
    const steps = Math.ceil(L / 0.18);
    let moved = false;
    for (let s = 0; s < steps; s++) {
      const ux = dx / steps, uz = dz / steps;
      for (const a of [0, 0.5, -0.5, 1.05, -1.05, 1.45, -1.45]) {
        const c = Math.cos(a), sn = Math.sin(a), k = Math.cos(a);
        const nx = p.x + (ux * c - uz * sn) * k, nz = p.z + (ux * sn + uz * c) * k;
        const g = this.stand(nx, p.y, nz, height, STEP_UP + jumpY, down);
        if (g === null) continue;
        const fell = p.y - g > MAX_DOWN;
        p.x = nx; p.z = nz; p.y = g; moved = true;
        if (fell) return true;
        break;
      }
    }
    return moved;
  }

  nodeAt(x: number, z: number, slack = 1): Node | null {
    let best: Node | null = null, bq = slack;
    for (const nd of this.nodes) {
      if (Math.abs(x - nd.x) >= bq * nd.rx || Math.abs(z - nd.z) >= bq * nd.rz) continue;
      const q = Math.hypot((x - nd.x) / nd.rx, (z - nd.z) / nd.rz);
      if (q < bq) { bq = q; best = nd; }
    }
    return best;
  }
  edgeAt(x: number, z: number, slack = 1.5): Edge | null {
    let best: Edge | null = null, bd = slack;
    for (const e of this.edges) {
      if (Math.abs(x - e.pts[0][0]) > e.len + 8 || Math.abs(z - e.pts[0][2]) > e.len + 8) continue;
      const d = this.pathDist(e, x, z) - e.w / 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  areaAt(x: number, z: number): { node: Node | null; edge: Edge | null; pal: number } {
    const nd = this.nodeAt(x, z);
    if (nd && nd.kind !== "junction") return { node: nd, edge: null, pal: nd.pal };
    const e = this.edgeAt(x, z);
    return { node: nd, edge: e, pal: e ? e.pal : nd ? nd.pal : (this.nodeAt(x, z, 2)?.pal ?? 0) };
  }
  waterAt(x: number, z: number): number | null {
    for (const l of this.lakes) if (Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz) < 1.15) return l.level;
    return null;
  }
  onEdge(e: Edge, t: number, side = 0) {
    const d = clamp(t, 0, 1) * e.len;
    let i = 1;
    while (i < e.pts.length - 1 && e.cum[i] < d) i++;
    const a = e.pts[i - 1], b = e.pts[i], k = clamp((d - e.cum[i - 1]) / (e.cum[i] - e.cum[i - 1] || 1), 0, 1);
    const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1;
    const x = lerp(a[0], b[0], k) - (dz / L) * side, z = lerp(a[2], b[2], k) + (dx / L) * side;
    return { x, z, y: this.floorAt(x, z, lerp(a[1], b[1], k) + 0.9), yaw: Math.atan2(dx, dz) };
  }
  edgeBetween(a: string, b: string) { return this.edges.find((e) => (e.a!.id === a && e.b!.id === b) || (e.a!.id === b && e.b!.id === a))!; }
  route(ids: string[]): number[][] {
    const out: number[][] = [[this.spawn.x, this.spawn.y, this.spawn.z]];
    for (let i = 1; i < ids.length; i++) {
      const e = this.edgeBetween(ids[i - 1], ids[i]);
      const pts = e.a!.id === ids[i - 1] ? e.pts : [...e.pts].reverse();
      out.push(...pts.slice(i === 1 ? 1 : 0));
    }
    return out;
  }
  chain(to: string): string[] {
    const prev = new Map<string, string>([["ent", ""]]), q = [this.N.ent];
    while (q.length) {
      const nd = q.shift()!;
      for (const e of nd.edges) {
        const o = e.a === nd ? e.b! : e.a!;
        if (!prev.has(o.id) && !o.id.startsWith("w")) { prev.set(o.id, nd.id); q.push(o); }
      }
    }
    const c = [to];
    while (prev.get(c[0])) c.unshift(prev.get(c[0])!);
    return c;
  }

  private prop(t: string, x: number, z: number, from: number, yaw: number, r = 0, h = 0, sup: Prop["sup"] = "floor", extra: Partial<Prop> = {}) {
    let y: number;
    const FOOT: Record<string, number> = { fieldtent: 2.6, marquee: 4, counter: 1.3, gearrack: 1.1, backpack: 0.3, tent: 1.6, slumtent: 1.6, cafe: 1.2, bunk: 1.1, campfire: 1.1, mat: 1.5, web: 1.2, pamast: 0.5, kazoo: 0.35, shrooms: 0.9, bench: 1, trade: 1.1, suits: 1.4, ropes: 1.3, caver: 0.8, crates: 0.8, hut: 1.8, headframe: 1.5, cart: 1.7, drill: 1.5, fence: 1.2, temple: 4.8, mushtree: 1, jars: 0.7, mapwall: 1.3, survey: 1, radio: 0.7, shower: 0.9, board: 0.6, welcome: 1, fern: 0.4, portrait: 0.8, lamppost: 0.3, roadlamp: 0.3, turret: 0.6, door: 1.1, silver: 0.8, ladder: 0.35 };
    const R = t === "boulder" ? (extra.s ?? 1) * 0.8 : t === "rubble" ? 0.3 : FOOT[t] ?? 0.2;
    const around: number[][] = [[0, 0]];
    for (let a = 0; a < 6.28; a += 0.524) around.push([Math.cos(a) * R, Math.sin(a) * R], [Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5]);
    if (sup === "ceil") {
      y = Math.max(...around.map(([dx, dz]) => this.probe(x + dx, from, z + dz, 1, 60) ?? -1e3));
      if (t === "chalk") y = this.probe(x, from, z, 1, 20) ?? y;
      if (t === "vent" && this.field(x, y + 0.5, z) > 0) return { t, x, y, z, yaw, r: 0, h: 0, sup, ...extra };
    }
    else if (sup === "wall") y = from;
    else {
      const lim = t === "boulder" ? 0.9 + (extra.s ?? 1) * 0.8 : t === "rubble" ? 0.45 : 0.5;
      const at = (px: number, pz: number) => {
        const c = this.floorAt(px, pz, from);
        const hs = around.map(([dx, dz]) => (this.field(px + dx, c + 0.6, pz + dz) > 0 ? this.probe(px + dx, c + 0.6, pz + dz, -1, 8) ?? c - 8 : c));
        let low = Math.min(...hs);
        for (let q = 0.3; q <= 1.31; q += 0.2) for (let a = 0; a < 6.28; a += 0.21) {
          const qx = px + Math.cos(a) * R * q, qz = pz + Math.sin(a) * R * q;
          if (this.field(qx, c + 0.6, qz) <= 0) continue;
          const v = this.probe(qx, c + 0.6, qz, -1, 2.4) ?? c - 1.8;
          if (v < low) low = v;
        }
        return { low, spread: c - low };
      };
      let best = at(x, z), bx = x, bz = z;
      for (let i = 1; i <= 16 && best.spread > lim; i++) {
        const a = i * 2.4, q = 0.25 * i, v = at(x + Math.cos(a) * q, z + Math.sin(a) * q);
        if (v.spread < best.spread) { best = v; bx = x + Math.cos(a) * q; bz = z + Math.sin(a) * q; }
      }
      const dressing = ["rubble", "web", "mat", "boulder", "hut", "shrooms", "fern", "flag", "crates", "cafe", "slumtent", "mushtree"].includes(t);
      y = best.low - (t === "boulder" ? (extra.s ?? 1) * 0.2 : 0); x = bx; z = bz;

      if (dressing && best.spread > lim) return { t, x, y, z, yaw, r: 0, h: 0, sup, ...extra };
    if (["trade", "cafe", "bench", "bunk", "crates", "shower", "suits", "mapwall", "radio", "jars", "ropes", "survey"].includes(t)) {
      const clear = (px: number, pz: number, py: number) => around.every(([dx, dz]) => [0.6, 1.3, 2.1].every((u) => this.field(px + dx * 1.3, py + u, pz + dz * 1.3) > 0.1));
      for (let i = 1; i <= 90 && !clear(x, z, y); i++) {
        const a = i * 2.4, q = 0.12 * i, nx = x + Math.cos(a) * q, nz = z + Math.sin(a) * q, ny = this.floorAt(nx, nz, from);
        if (Math.abs(ny - y) >= 0.8 || !clear(nx, nz, ny)) continue;
        const v = at(nx, nz);
        if (v.spread <= lim) { x = nx; z = nz; y = v.low; break; }
      }
    }
    }
    const p: Prop = { t, x, y, z, yaw, r, h, sup, ...extra };
    if (["slumtent", "tent", "hut", "crates", "cafe", "gearrack", "suits", "ropes", "backpack"].includes(t) && this.edges.some((e) => this.pathDist(e, x, z) < r + 0.8)) return p;
    this.props.push(p);
    return p;
  }
  private light(x: number, y: number, z: number, col: number[], range: number, kind: Light["kind"] = "glow", size = 0.3) {
    this.lights.push({ x, y, z, r: col[0], g: col[1], b: col[2], range, kind, size });
  }
  private anchor(nd: Node, ang: number, up: number, col: number[], range: number, kind: Light["kind"], size: number) {
    const dx = Math.cos(ang), dz = Math.sin(ang), y = nd.y + up;
    let d = Math.min(nd.rx, nd.rz) * 0.35;
    while (d < 80 && this.field(nd.x + dx * d, y, nd.z + dz * d) > 1.4) d += 0.6;
    this.light(nd.x + dx * d, y, nd.z + dz * d, col, range, kind, size);
  }
  private item(kind: Item["kind"], x: number, z: number, from: number) {
    const y = this.floorAt(x, z, from);
    this.items.push({ id: `${kind}@${Math.round(x)},${Math.round(z)},${this.items.length}`, kind, x, y, z });
  }
  private populate(r: RNG) {
    const N = this.N;
    const AMBER = [1.5, 0.82, 0.3], COLD = [0.32, 0.72, 0.8], VIO = [0.65, 0.2, 1.0], CYAN = [0.12, 0.85, 0.8], ORANGE = [1.25, 0.45, 0.1], SICK = [0.55, 0.75, 0.12], RED = [0.85, 0.08, 0.05];
    this.anchor(N.ent, 2.25, 7.5, [1.0, 2.2, 2.3], 46, "glow", 0.8);
    this.anchor(N.ent, 0.8, 5, [1.25, 0.75, 0.32], 24, "lamp", 0.3);
    this.light(N.ent.x - 6, N.ent.y + 9, N.ent.z + 6, [0.14, 0.3, 0.36], 38, "sky", 0);
    this.anchor(N.brk, 0.4, 7, ORANGE, 26, "glow", 0.25);
    this.anchor(N.brk, 3.6, 3, COLD, 22, "glow", 0.3);
    this.anchor(N.mir, 2.6, 6, AMBER, 34, "lamp", 0.35);
    this.anchor(N.mir, 3.8, 3.5, AMBER, 30, "lamp", 0.3);
    this.anchor(N.mir, -0.65, 4, [2.0, 1.1, 0.4], 40, "lamp", 0.3);
    this.light(N.mir.lake!.x, N.mir.y + 7, N.mir.lake!.z, [0.55, 0.32, 0.12], 26, "sky", 0);
    this.anchor(N.void, 2.2, 10, COLD, 44, "glow", 0.5);
    this.anchor(N.void, 5.2, -4, [0.3, 0.5, 0.9], 30, "glow", 0.4);
    this.anchor(N.sump, 2.5, 6, COLD, 24, "glow", 0.3);
    this.light(N.tar.x, N.tar.y + 6, N.tar.z, [0.5, 0.25, 0.12], 18, "glow", 0.1);
    this.anchor(N.shaft, 1, 14, COLD, 26, "glow", 0.4);
    this.anchor(N.inst, 1.4, 3, [0.5, 0.75, 0.7], 16, "glow", 0.15);

    const sp = this.spawn;
    const fx = -Math.sin(sp.yaw), fz = -Math.cos(sp.yaw);
    this.prop("welcome", sp.x + fx * 4.6 + fz * 2.4, sp.z + fz * 4.6 - fx * 2.4, sp.y + 1, sp.yaw, 0.25, 1.9);
    this.light(sp.x + fx * 3, sp.y + 2.6, sp.z + fz * 3, [0.16, 0.24, 0.26], 9, "sky", 0);

    const road = this.route(["ent", "j1", "gallery", "brk", "mir", "nest", "void", "pre", "exit"]);
    let acc = 30, num = 68, lampAcc = 0;
    for (let i = 1; i < road.length; i++) {
      const a = road[i - 1], b = road[i], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz);
      if (L < 0.5) continue;
      acc += L; lampAcc += L;
      const yaw = Math.atan2(dx, dz), ux = -dz / L, uz = dx / L;
      const sideOk = (s: number) => [s - 0.25, s, s + 0.25].every((k) => { const q = b[0] + ux * k, p = b[2] + uz * k, g = this.probe(q, b[1] + 0.9, p, -1, 1.7); return g !== null && Math.abs(g - b[1]) < 0.55; });
      const side = (want: number) => [want, -want, want * 0.7, -want * 0.7, want * 1.3, -want * 1.3].find(sideOk);
      const ms = side(1.9);
      if (acc >= 50 && ms !== undefined) { acc = 0; num++; this.prop("marker", b[0] + ux * ms, b[2] + uz * ms, b[1] + 1, yaw + Math.PI, 0.14, 1.4, "floor", { s: hash01(this.seed, num, 4), text: [String(num)] }); }
      if (i % 3 === 0) this.prop("arrow", b[0] + ux * 0.4, b[2] + uz * 0.4, b[1] + 1, yaw);
      const nd = this.nodeAt(b[0], b[2]);
      const tight = !nd && this.edgeAt(b[0], b[2])?.kind === "canyon";
      const cut = !nd && this.edgeAt(b[0], b[2])?.kind === "exit";
      if (!tight && !cut && lampAcc >= 26 && (!nd || nd.kind === "junction" || nd.kind === "nest" || nd.kind === "breakdown")) {
        const ls = side(-1.7);
        if (ls !== undefined) {
          lampAcc = 0;
          const p = this.prop("roadlamp", b[0] + ux * ls, b[2] + uz * ls, b[1] + 1, yaw, 0.12, 2);
          this.light(p.x, p.y + 1.9, p.z, [1.3, 0.72, 0.26], 13, "lamp", 0.09);
        }
      }
    }

    for (const [a, b2] of [["ent", "j1"], ["j1", "sump"], ["mir", "nest"]]) {
      const e = this.edgeBetween(a, b2);
      for (let i = 1; i < 6; i++) { const p = this.onEdge(e, i / 6, (i % 2 ? 1 : -1) * 0.8); this.prop("chalk", p.x, p.z, p.y + 1.8, p.yaw + i, 0, 0, "ceil", { s: i }); }
    }
    const n = N.nest, ny = n.y + 4;
    const P = (t: string, dx: number, dz: number, yaw: number, rr: number, h: number, extra: Partial<Prop> = {}) => this.prop(t, n.x + dx, n.z + dz, ny, yaw, rr, h, "floor", extra);
    const gate = P("gate", 1, -27, 0, 0, 0), gl = P("gatepost", -2.3, -27, 0, 0.25, 3.2), gr = P("gatepost", 4.4, -27, 0, 0.25, 3.2);
    gl.z = gr.z = gate.z; gl.x = gate.x - 3.3; gr.x = gate.x + 3.4; const g0 = this.floorAt(gate.x, gate.z, n.y + 1.5) + 0.4; gl.y = Math.min(g0, this.floorAt(gl.x, gl.z, n.y + 1.5)); gr.y = Math.min(g0, this.floorAt(gr.x, gr.z, n.y + 1.5));
    gl.y -= 0.1; gr.y -= 0.1; gate.y = Math.min(gl.y, gr.y);
    P("campfire", 8, -4, 0, 0.75, 0.6); this.light(n.x + 8, this.floorAt(n.x + 8, n.z - 4, ny) + 1, n.z - 4, [1.9, 0.8, 0.22], 17, "fire", 0.3);
    for (const [dx, dz, a] of [[13, 6, -2.2], [15, -2, -1.6], [13, -11, -0.9], [17, 11, -2], [-24, 6, 1.6], [-25, -3, 1.6], [-22, 13, 2.2], [-10, -17, 0.9], [-12, 19, 2.4]]) P("tent", dx, dz, a, 1.1, 1.5);
    for (const [dx, dz] of [[11, 2], [6, -12], [-9, 7], [4, 19], [-18, -16], [19, -8]]) P("crates", dx, dz, dx * 0.7, 0.8, 1.1);
    for (const [dx, dz, a] of [[10, -9, -1], [-10, -6, 1.3], [9, 10, -2]]) P("cafe", dx, dz, a, 1, 1);
    for (const [dx, dz] of [[8, 3], [-6, -15], [11, -6], [-8, 17], [5, -22], [-13, 1], [12, 16]]) { const p = P("lantern", dx, dz, 0, 0, 0); this.light(p.x, p.y + 0.4, p.z, AMBER, 7, "lamp", 0.07); }
    for (const [dx, dz, a, k] of [[9.5, -5, -1.2, 1], [6.6, -3, 1.9, 2], [10.6, -8, 0.4, 3], [-8.6, -6, 1.6, 4], [8.4, 9, 2.6, 5], [3.4, 14, 3, 6]]) P("guard", dx, dz, a, 0.3, 1.8, { s: k + 6 });
    for (const [dx, dz] of [[10, 14], [13.4, 13]]) P("bunk", dx, dz, 3.3, 0.9, 1.6);
    P("shower", -22, -11, 1.2, 0.8, 2.3); P("suits", 6, 16, Math.PI, 0.6, 1.9); P("trade", -7, -10, 1.3, 0.8, 1); P("mapwall", -9, 12, 2.4, 0.6, 2.4); P("radio", -23, 2, 1.57, 0.6, 1.2);
    P("crates", 10, -16, 0.4, 0.8, 1.1); P("crates", -20, 8, 1.2, 0.8, 1.1);
    for (const [dx, dz] of [[-4, -24], [6, -18], [-8, -2], [5, 9], [-16, 4], [-24, -6], [13, 0], [-5, 20]]) { const p = P("lamppost", dx, dz, 0, 0.12, 2.6); this.light(p.x, p.y + 2.45, p.z, AMBER, 19, "lamp", 0.12); }
    this.light(n.x - 4, n.y + 13, n.z, [0.5, 0.3, 0.14], 34, "sky", 0);
    P("guard", -3.4, -25, 0.2, 0.3, 1.8, { s: 1, text: ["Hollow Nest. Wipe the mud off your lamp, then come in.", "Markers go by number. If the numbers go backwards, turn round."] });
    P("guard", 9.6, -2.4, -2.2, 0.3, 1.8, { s: 2, text: ["Soup's hot. Don't ask what floats in it.", "Never sleep wet. You do not wake up from that."] });
    P("kazoo", 6, -5.6, 0.9, 0.22, 0.4);
    P("guard", -7.8, -8.8, 1.2, 0.3, 1.8, { s: 4, text: ["Quartermaster. Take a caving suit — it keeps the cold off.", "Batteries die fast down here. Carry spares."] });
    P("guard", -21.6, 2.6, -1.6, 0.3, 1.8, { s: 5, text: ["Radio post. Kennith says hello.", "If you hear grinding in the rock, get somewhere narrow. Don't look at its face."] });
    this.item("suit", n.x + 6, n.z + 14.6, ny);
    this.item("heater", n.x - 5, n.z + 14, ny);
    for (const [dx, dz] of [[-6, -9], [-6.6, -11], [8.6, -6.4]]) this.item("almond", n.x + dx, n.z + dz, ny);
    this.item("battery", n.x - 5.8, n.z - 9.9, ny); this.item("battery", n.x - 7.4, n.z - 13, ny);
    this.item("food", n.x + 9.4, n.z - 6, ny); this.item("bandage", n.x + 4, n.z + 9, ny);

    this.societyCamps();

    const c = N.camp4;
    this.prop("tent", c.x - 2.5, c.z + 3.5, c.y + 2, 2.6, 1.1, 1.5); this.prop("campfire", c.x + 0.5, c.z + 2.4, c.y + 2, 0, 0.7, 0.6);
    this.light(c.x + 0.5, c.y + 1.1, c.z + 2.4, [1.7, 0.7, 0.2], 14, "fire", 0.25);
    const door = this.prop("door", c.x + 3, c.z - 3.5, c.y + 2, -0.7, 0.55, 2.3);
    this.exits.push({ to: 203, x: door.x, y: door.y, z: door.z, how: "use", label: "Open the door" });
    this.item("battery", c.x - 3, c.z - 1, c.y + 2); this.item("food", c.x - 2, c.z + 1, c.y + 2);

    const ex = N.exit;
    this.prop("arch", ex.x, ex.z - 5, ex.y + 1, 0, 0, 0);
    this.light(ex.x, ex.y + 3, ex.z + 1, [1.5, 1.25, 0.35], 30, "lamp", 0.2);
    this.light(ex.x - 1.5, ex.y + 1.5, ex.z - 4, [0.45, 1.1, 0.3], 14, "glow", 0.1);
    this.light(ex.x, ex.y + 2.8, ex.z - 14, [1.1, 0.85, 0.3], 12, "lamp", 0.05);
    this.exits.push({ to: 9, x: ex.x, y: ex.y, z: ex.z - 2, how: "walk", label: "" });
    const ro = N.rott, vx = ro.x + 26, vz = ro.z + 6;
    const lad = this.prop("ladder", vx, vz, ro.y + 4, -1.57, 0, 0);
    this.exits.push({ to: 2, x: vx, y: lad.y, z: vz, how: "use", label: "Climb into the vent, past the rats (advised against)" });
    const tr = N.tar;
    const pool = this.prop("tarpool", tr.x + 2.5, tr.z + 2, tr.y + 2, 0, 0, 0);
    pool.y = tr.y - 0.1;
    this.exits.push({ to: hash32(this.seed, 41) & 1 ? 41 : 91, x: pool.x, y: pool.y, z: pool.z, how: "tar", label: "Tar" });
    const sv = N.silver;
    this.prop("silver", sv.x, sv.z, sv.y + 0.6, 0, 0, 0);
    this.exits.push({ to: 75, x: sv.x, y: this.floorAt(sv.x, sv.z, sv.y + 0.6), z: sv.z, how: "use", label: "Squeeze through the silvery crack" });
    const th = N.j1, ta = 2.6;
    let d = 3;
    while (d < 20 && this.field(th.x + Math.cos(ta) * d, th.y + 1.3, th.z + Math.sin(ta) * d) > 0.008) d += this.field(th.x + Math.cos(ta) * d, th.y + 1.3, th.z + Math.sin(ta) * d) > 0.2 ? 0.1 : 0.01;
    this.prop("thinwall", th.x + Math.cos(ta) * d, th.z + Math.sin(ta) * d, th.y + 1.3, Math.atan2(-Math.cos(ta), -Math.sin(ta)), 0, 0, "wall");
    this.exits.push({ to: 93, x: th.x + Math.cos(ta) * (d - 0.8), y: th.y, z: th.z + Math.sin(ta) * (d - 0.8), how: "noclip", label: "Press into the thin rock" });

    let li = 0;
    for (const e of this.edges) if (e.kind === "lane") {
      const p = this.onEdge(e, 0.3 + 0.4 * r.next(), (li++ % 2 ? 1 : -1) * e.w * 0.22);
      this.light(p.x, p.y + 2.6, p.z, [0.05, 0.22, 0.6], 11, "glow", 0);
    }
    for (let k = 0; k < 5; k += 2) for (let i = 0; i < 3; i += 2) { const a = N[`lane${i}${k}`]; this.light(a.x, a.y + 3.4, a.z, [0.1, 0.6, 0.9], 12, "glow", 0); }
    this.prop("board", N.brk.x - 12, N.brk.z + 3, N.brk.y + 2, 1.9, 0.2, 1.6, "floor", { text: ["← HYPERSPACE LANE", "the lights are friendly", "— Kennith"] });
    this.prop("board", N.brk.x + 7, N.brk.z - 8, N.brk.y + 2, -0.8, 0.2, 1.6, "floor", { text: ["NEW MOVILE →", "bad air. stay on the path", "one hour MAX — Kennith"] });
    this.prop("board", N.mir.x + 9, N.mir.z - 4, N.mir.y + 2, -1.2, 0.2, 1.6, "floor", { text: ["ROTTNEST JUNGLE →", "look, don't pick!", "— Kennith"] });
    this.prop("board", N.nest.x + 27, N.nest.z - 7, N.nest.y + 3, -1.4, 0.2, 1.6, "floor", { text: ["HARMOUTH CAMP →", "(& Handyland beyond)", "— Kennith"] });

    this.prop("temple", ro.x, ro.z, ro.y + 14, -1.9, 4.6, 7);
    this.light(ro.x, ro.y + 17, ro.z, [1.1, 0.85, 0.5], 34, "glow", 0.25);
    const cols = [VIO, CYAN, ORANGE];
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4 + r.range(0, 0.6), q = r.range(0.3, 0.86), x = ro.x + Math.cos(a) * ro.rx * q, z = ro.z + Math.sin(a) * ro.rz * q;
      if (!this.clearOfPaths(ro, x, z, 3.4) || Math.hypot(x - ro.x, z - ro.z) < 16) continue;
      const tree = i % 2 === 0;
      const p = this.prop(tree ? "mushtree" : "shrooms", x, z, ro.y + 8, r.range(0, 6), tree ? 0.55 : 0, tree ? 5 : 0, "floor", { s: i % 3 });
      if (i % 2 === 0) this.light(p.x, p.y + (tree ? 4 : 1), p.z, cols[i % 3], 18, "glow", 0);
    }
    for (let i = 0; i < 46; i++) { const a = r.range(0, 6.28), q = r.range(0.1, 0.9), x = ro.x + Math.cos(a) * ro.rx * q, z = ro.z + Math.sin(a) * ro.rz * q; if (Math.hypot(x - ro.x, z - ro.z) > 8 && this.clearOfPaths(ro, x, z, 2)) this.prop("fern", x, z, ro.y + 9, a); }
    for (let i = 0; i < 70; i++) { const a = r.range(0, 6.28), q = r.range(0.05, 0.7), x = ro.x + Math.cos(a) * ro.rx * q, z = ro.z + Math.sin(a) * ro.rz * q; this.prop("vent", x, z, ro.y + 20, a, 0, 0, "ceil"); }
    this.light(ro.x + 12, ro.y + 34, ro.z - 8, [0.22, 0.16, 0.4], 60, "sky", 0);

    const mv = N.movile;
    mv.lake = { x: mv.x + 8, z: mv.z + 13, rx: 17, rz: 10, depth: 1.1, level: mv.y - 0.45, hero: false };
    this.lakes.push(mv.lake);
    for (let i = 0; i < 9; i++) this.prop("flag", mv.x - 30 + i * 6.5, mv.z - 1.6, mv.y + 2, 0, 0.06, 0.8);
    for (let i = 0; i < 5; i++) { const x = mv.x - 24 + i * 12, z = mv.z + (i % 2 ? -10 : 8); this.light(x, mv.y + 3, z, SICK, 17, "glow", 0); }
    for (let i = 0; i < 12; i++) { const x = mv.x + r.range(-32, 32), z = mv.z + r.range(-18, 18); if (this.clearOfPaths(mv, x, z, 2.5)) this.prop(i % 3 ? "mat" : "web", x, z, mv.y + 2, r.range(0, 6)); }
    this.item("almond", mv.x + 26, mv.z - 3, mv.y + 2);

    const hd = N.handy;
    this.light(hd.x - 20, hd.y + 30, hd.z, [0.14, 0.55, 0.42], 70, "sky", 0);
    this.light(hd.x + 22, hd.y + 28, hd.z + 14, [0.34, 0.2, 0.6], 64, "sky", 0);
    for (let i = 0; i < 8; i++) { const a = i * 0.8 + 0.3, x = hd.x + Math.cos(a) * hd.rx * 0.55, z = hd.z + Math.sin(a) * hd.rz * 0.55; this.light(x, this.floorAt(x, z, hd.y + 6) + 2, z, RED, 15, "glow", 0); }
    this.item("battery", hd.x + 4, hd.z + 2, hd.y + 4);

    const hv = N.hive;
    for (const [x, z] of [[-52, 340], [-112, 340], [hv.x + 14, hv.z - 6]]) { let k = 0; while (k < 30 && this.field(x, 1.6, z + k) > 0.005) k += this.field(x, 1.6, z + k) > 0.2 ? 0.1 : 0.01; if (k < 30) this.prop("glyph", x, z + k + 0.004, 1.6, Math.PI, 0, 0, "wall"); this.light(x, 1.6, z + k - 0.7, [0.55, 0.06, 0.3], 8, "glow", 0); }
    for (let i = 0; i < 26; i++) { const x = hv.x + r.range(-19, 19), z = hv.z + r.range(-17, 17); this.prop("web", x, z, hv.y + 1.5, r.range(0, 6)); }
    this.light(hv.x, hv.y + 4, hv.z, [0.12, 0.1, 0.13], 26, "sky", 0);

    const fc = N.fac;
    this.prop("drill", fc.x + 5, fc.z + 3, fc.y + 2, 0.7, 1.6, 2.4); this.prop("crates", fc.x - 6, fc.z + 6, fc.y + 2, 0.2, 0.8, 1.1); this.prop("cart", fc.x + 2, fc.z - 7, fc.y + 2, 0.1, 0.9, 1.1); this.prop("tent", fc.x - 6, fc.z - 6, fc.y + 2, 0.9, 1.1, 1.5);
    this.prop("board", fc.x - 9, fc.z - 2, fc.y + 2, 1.3, 0.2, 1.6, "floor", { text: ["B.N.T.G. FACILITY 3", "ABANDONED", "keep out"] });
    this.light(fc.x, fc.y + 3.5, fc.z, [0.7, 0.42, 0.18], 13, "lamp", 0.08);
    this.item("battery", fc.x + 6.5, fc.z + 0.4, fc.y + 2); this.item("bottle", fc.x - 4.5, fc.z + 4.4, fc.y + 2);
    const sl = N.slum;
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.5; this.prop("slumtent", sl.x + Math.cos(a) * 9, sl.z + Math.sin(a) * 8, sl.y + 2, a, 1.1, 1.2); }
    this.prop("campfire", sl.x, sl.z + 2.5, sl.y + 2, 0, 0.7, 0.6); this.light(sl.x, sl.y + 1, sl.z + 2.5, [1.0, 0.38, 0.1], 12, "fire", 0.2);
    this.item("food", sl.x + 4, sl.z - 4, sl.y + 2);
    const vl = N.veil;
    for (let i = 0; i < 4; i++) this.prop("veilarch", vl.x - 6 + i * 4, vl.z + (i % 2 ? 5 : -5), vl.y + 2, i % 2 ? 0 : 0.2, 0.8, 3.4);
    this.light(vl.x, vl.y + 3, vl.z, [0.5, 0.05, 0.2], 14, "glow", 0.08);
    const kv = N.kav;
    for (let i = 0; i < 5; i++) { const a = i * 1.25 + 1; this.prop("hut", kv.x + Math.cos(a) * 12, kv.z + Math.sin(a) * 11, kv.y + 3, -a, 2, 2.6); }
    this.prop("headframe", kv.x + 3, kv.z, kv.y + 3, 0.4, 1.8, 7);
    this.prop("board", kv.x - 17, kv.z - 3, kv.y + 3, 1.4, 0.2, 1.6, "floor", { text: ["KAVRAGOST", "pop. 0"] });
    this.anchor(kv, 1, 6, [0.6, 0.4, 0.25], 30, "lamp", 0.12);
    const ce = N.cerb;
    for (let i = -4; i <= 4; i++) if (Math.abs(i) > 1) this.prop("fence", ce.x + 3, ce.z + i * 2.4, ce.y + 2, Math.PI / 2, 0.9, 2.2);
    this.prop("owlsign", ce.x + 5, ce.z + 3.4, ce.y + 2, 1.57, 0.2, 1.6); this.prop("turret", ce.x - 5, ce.z, ce.y + 2, 1.57, 0.6, 1.5);
    this.light(ce.x - 6, ce.y + 3, ce.z, [1.1, 0.06, 0.08], 18, "lamp", 0.1);
    const is = N.inst;
    let ii = 0;
    for (const t of ["violin", "guitar", "trombone", "bongos", "toilet"]) { const a = ii++ * 1.15 + 0.4; this.prop(t, is.x + Math.cos(a) * 5.5, is.z + Math.sin(a) * 5.5, is.y + 2, -a - 1.57, 0.4, 1); }
    this.prop("chimes", is.x, is.z + 1, is.y + 1.6, 0, 0, 0, "ceil");

    const dc = N.sump;
    let dd = 4;
    while (dd < 20 && this.field(dc.x, dc.y + 0.8, dc.z - dd) > 0.6) dd += 0.2;
    const body = this.prop("caver", dc.x, dc.z - dd + 0.2, dc.y + 1.5, 0, 0.45, 1);
    this.item("battery", body.x + 0.8, body.z + 0.4, body.y + 0.8); this.item("food", body.x - 0.8, body.z + 0.5, body.y + 0.8);
    this.light(body.x + 1.5, body.y + 1.2, body.z + 1.5, [0.5, 0.35, 0.18], 7, "lamp", 0.04);

    for (const [id, up, range] of [["great", 9, 46], ["gallery", 2.6, 24]] as const) {
      const g = N[id];
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9, q = i ? 0.55 : 0, x = g.x + Math.cos(a) * g.rx * q, z = g.z + Math.sin(a) * g.rz * q;
        this.light(x, this.floorAt(x, z, g.y + 3) + up, z, AMBER, range, "lamp", 0.1);
      }
    }
    const ep = (a: string, bb: string, t: number, side: number, kind: Item["kind"]) => { const p = this.onEdge(this.edgeBetween(a, bb), t, side); this.items.push({ id: `${kind}@${a}${bb}${t}`, kind, x: p.x, y: p.y, z: p.z }); };
    ep("ent", "j1", 0.6, 0.8, "almond"); ep("brk", "mir", 0.5, -0.9, "battery"); ep("gallery", "brk", 0.6, 0, "almond"); ep("mir", "nest", 0.45, 1, "almond"); ep("nest", "void", 0.5, -0.7, "battery"); ep("mir", "rott", 0.5, 0.6, "bandage"); ep("brk", "movile", 0.55, 0.4, "battery"); ep("mir", "shaft", 0.6, 0, "almond");
    this.item("bottle", sp.x - 1, sp.z + 4, sp.y + 1);
    const top = this.helix[this.helix.length - 3];
    this.items.push({ id: "shafttop", kind: "battery", x: top[0], y: this.floorAt(top[0], top[2], top[1] + 0.8), z: top[2] });
    const bk = N.brk;
    for (let i = 0; i < 620; i++) {
      const a = r.range(0, 6.28), q = Math.pow(r.next(), 0.42) * 0.98, x = bk.x + Math.cos(a) * bk.rx * q, z = bk.z + Math.sin(a) * bk.rz * q;
      const s = 0.25 + Math.pow(r.next(), 3.2) * 2.5 + (q > 0.6 ? r.next() * 0.5 : 0);
      if (!this.clearOfPaths(bk, x, z, s * 1.25 + (s > 0.55 ? 2.3 : 1.2))) continue;
      if (this.field(x, bk.y + 4, z) < 0.5) continue;
      const b = this.prop("boulder", x, z, bk.y + 4, r.range(0, 6.28), s > 0.55 ? s * 0.85 : 0, s * 0.95, "floor", { s });
      if (s > 0.9 && r.chance(0.6) && this.props.includes(b)) this.props.push({ t: "boulder", x: b.x + r.range(-0.3, 0.3) * s, y: b.y + s * 0.62, z: b.z + r.range(-0.3, 0.3) * s, yaw: r.range(0, 6), r: 0, h: 0, sup: "floor", s: s * r.range(0.35, 0.6), text: ["pile"] });
    }
    for (let i = 0; i < 700; i++) {
      const a = r.range(0, 6.28), q = Math.pow(r.next(), 0.6) * 0.95, x = bk.x + Math.cos(a) * bk.rx * q, z = bk.z + Math.sin(a) * bk.rz * q;
      if (!this.clearOfPaths(bk, x, z, 1.3) || this.field(x, bk.y + 4, z) < 0.5) continue;
      this.prop("rubble", x, z, bk.y + 3, r.range(0, 6.28), 0, 0, "floor", { s: 0.6 + r.next() * 0.8 });
    }
    for (let i = 0; i < 9; i++) { const x = bk.x + r.range(-18, 18), z = bk.z + r.range(-16, 16); this.props.push({ t: "floatrock", x, y: bk.y + r.range(4.5, 10), z, yaw: r.range(0, 6), r: 0, h: 0, sup: "floor", s: r.range(0.6, 2.4) }); }
    for (let i = 0; i < 12; i++) { const v = N.void; this.props.push({ t: "island", x: v.x + r.range(-24, 24), y: v.y + r.range(-6, 16), z: v.z + r.range(-20, 20), yaw: r.range(0, 6), r: 0, h: 0, sup: "floor", s: r.range(0.8, 4) }); }
    this.supplyCaches();
    this.props = this.props.filter((p) => p.t !== "island" || p.y > N.void.y + 5 || N.void.edges.every((e) => this.pathDist(e, p.x, p.z) > (p.s ?? 1) + 3));
  }

  caches: { node: string; x: number; y: number; z: number }[] = [];
  private supplyCaches() {
    for (const id of ["base", "brk", "mir", "kav", "handy", "great"]) {
      const nd = this.N[id];
      for (let i = 0; i < 2400; i++) {
        const a = i * 2.4, q = 4 + i * 0.012, x = nd.x + Math.cos(a) * q, z = nd.z + Math.sin(a) * q;
        if (this.field(x, nd.y + 2, z) <= 0 || nd.edges.some((e) => this.pathDist(e, x, z) < 3)) continue;
        const y = this.floorAt(x, z, nd.y + 2), l = this.waterAt(x, z);
        if ((l !== null && l > y) || this.props.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 1.8)) continue;
        const flat = [[-1.4, 0], [1.4, 0], [0, -1.4], [0, 1.4], [-1, 1], [1, 1]].every(([dx, dz]) => { const g = this.stand(x + dx, y, z + dz, 2); return g !== null && Math.abs(g - y) < (id === "brk" ? 0.45 : 0.25); });
        if (!flat) continue;
        this.prop("crates", x, z - 0.8, y + 1, 0.2, 0.8, 1.1);
        this.prop("board", x + 1.4, z - 0.5, y + 1, 0, 0.2, 1.6, "floor", { text: ["SUPPLY CACHE", "take what you need", "restocked often"] });
        this.light(x, y + 2.2, z + 0.4, [1.35, 1.0, 0.62], 9, "glow", 0.12);
        (["bandage", "bandage", "battery", "battery", "almond", "almond"] as const).forEach((kind, k) => {
          const ix = x - 1.1 + k * 0.44, iz = z + 0.35;
          this.items.push({ id: `cache-${id}-${k}`, kind, x: ix, y: this.floorAt(ix, iz, y + 0.8), z: iz, restock: true });
        });
        this.caches.push({ node: id, x, y, z });
        break;
      }
    }
  }

  spots: { x: number; y: number; z: number; yaw: number; act: "sit" | "work" | "chat" | "idle" }[] = [];
  campIds = ["great", "kav", "handy", "cerb"];
  private societyCamps() {
    const b = this.N.base, lamp = [1.35, 1.0, 0.62];
    const Q = (t: string, dx: number, dz: number, yaw = 0, rr = 0, h = 0, extra: Partial<Prop> = {}) => this.prop(t, b.x + dx, b.z + dz, b.y + 2, yaw, rr, h, "floor", extra);
    const spot = (x: number, z: number, yaw: number, act: "sit" | "work" | "chat" | "idle") => this.spots.push({ x, y: this.floorAt(x, z, b.y + 2), z, yaw, act });
    const post = (x: number, z: number, from: number) => { const p = this.prop("lamppost", x, z, from, 0, 0.12, 2.6); this.light(p.x, p.y + 2.45, p.z, lamp, 18, "lamp", 0.12); };
    const big = (dx: number, dz: number, yaw: number, kind: number) => {
      const p = Q("fieldtent", dx, dz, yaw, 0, 0, { s: kind }), c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      const at = (lx: number, lz: number) => [p.x + lx * c + lz * s, p.z - lx * s + lz * c];
      for (let i = -2; i <= 2; i++) for (const [lx, lz] of [[i * 1.1, -2], [-2.6, i * 0.9], [2.6, i * 0.9]]) { const [x, z] = at(lx, lz); this.addCol("props", { x, z, y0: p.y, y1: p.y + 2, r: 0.35 }); }
      const [lx, lz] = at(0, 0.3); this.light(lx, p.y + 2.3, lz, [1.0, 1.05, 0.95], 11, "lamp", 0.1);
      if (kind === 0) for (const u of [-1.2, 1.1]) { const [x, z] = at(u, -0.55); spot(x, z, p.yaw + Math.PI, "work"); }
    };
    for (const dx of [-22, -8, 5]) big(dx, -24, 0, 0);
    big(22, 17, Math.PI, 1); big(32, 10, -1.57, 1); big(32, -10, -1.57, 2);
    Q("marquee", -12, 22, 0);
    for (const dx of [-17, -12, -7]) for (const dz of [19.5, 23]) {
      const p = Q("cafe", dx, dz, 0, 1, 1);
      for (const [u, v, yaw] of [[-0.5, -0.75, 0], [0.5, 0.75, Math.PI]]) spot(p.x + u, p.z + v, yaw, "sit");
    }
    Q("counter", -12, 25.6, Math.PI, 1.3, 1.1); spot(b.x - 12, b.z + 26.6, Math.PI, "work"); Q("campfire", -20, 27, 0, 0.7, 0.6);
    this.light(b.x - 20, b.y + 1.5, b.z + 27, [1.7, 0.75, 0.22], 15, "fire", 0.25);
    for (const dx of [-17, -7]) this.light(b.x + dx, b.y + 3, b.z + 21, lamp, 13, "lamp", 0.1);
    for (let i = 0; i < 24; i++) Q("tent", 12 + (i % 6) * 5 - (i > 17 ? 20 : 0), 30 - Math.floor(i / 6) * 4.5 - (i > 11 ? 46 : 0), (i % 2) * 0.3 - 0.15, 1.1, 1.5, { s: i });
    for (const [dx, dz] of [[-36, -20], [-32, -21], [-28, -20]]) Q("gearrack", dx, dz, 0, 1, 1.7);
    Q("suits", -30, -17, 0, 0.6, 1.9); Q("ropes", -25, -17, 0, 0.8, 1.9); Q("suits", -20, -17, 0, 0.6, 1.9);
    for (const [dx, dz] of [[-34, -14], [-33, -8], [-16, -14], [2, -16], [16, -20], [24, -18], [-26, 14], [2, 26], [6, 14], [38, 0], [-18, 11], [20, 9]]) Q("crates", dx, dz, dx, 0.8, 1.1);
    for (const [dx, dz] of [[-28, -9], [-19, -10], [-6, -17], [15, 7], [-4, 16]]) Q("backpack", dx, dz, dx, 0.25, 0.6);
    Q("pamast", -4, 4.5, 0, 0.2, 4.3);
    Q("mapwall", 10, 11, Math.PI, 0.6, 2.4); Q("survey", 14, 12, Math.PI, 0.6, 2); Q("radio", 6, 11, Math.PI, 0.6, 1.2); Q("portrait", 2, 11, Math.PI, 0.35, 1.9); Q("bench", 10, 8, 0, 0.9, 1);
    spot(b.x + 10, b.z + 9.6, 0, "chat"); spot(b.x + 11.4, b.z + 9.6, -0.5, "idle"); spot(b.x + 10, b.z + 6.8, 0, "work");
    Q("board", -40, 6, -1.57, 0.2, 1.6, { text: ["HARMOUTH SPELEOLOGICAL", "SOCIETY — BASE CAMP", "Sir Reginald Harmouth III"] });
    Q("board", -34, -5, -1.57, 0.2, 1.6, { text: ["← LABS & GEAR", "CAFETERIA →", "log out before you leave"] });
    for (const [dx, dz] of [[-38, -6], [-38, 8], [-24, 6], [-24, -6], [-8, 7], [-8, -10], [8, 4], [8, -10], [22, 2], [22, -8], [14, 24], [34, 24], [30, -26], [-16, -28], [4, -30]]) post(b.x + dx, b.z + dz, b.y + 3);
    this.light(b.x, b.y + 14, b.z, [0.55, 0.4, 0.22], 60, "sky", 0);
    this.item("battery", b.x, b.z - 3, b.y + 2); this.item("bandage", b.x + 7, b.z, b.y + 2); this.item("food", b.x - 12, b.z + 17, b.y + 2); this.item("suit", b.x - 25, b.z - 14, b.y + 2);
    const road = this.edgeBetween("nest", "base");
    for (let d = 26; d < road.len - 36; d += 9) { const q = this.onEdge(road, d / road.len, 2.3); post(q.x, q.z, q.y + 1); const a = this.onEdge(road, d / road.len, -0.6); this.prop("arrow", a.x, a.z, a.y + 1, a.yaw); }
    const sign = this.onEdge(road, 0.25, -2.4);
    this.prop("board", sign.x, sign.z, sign.y + 1, sign.yaw + Math.PI, 0.2, 1.6, "floor", { text: ["HARMOUTH BASE CAMP →", "follow the lamps", "100 cavers, hot soup"] });
    this.campIds.forEach((id, n) => {
      const nd = this.N[id], cx = nd.x + 9, cz = nd.z + 7;
      const C = (t: string, dx: number, dz: number, yaw: number, rr: number, h: number, extra: Partial<Prop> = {}) => this.prop(t, cx + dx, cz + dz, nd.y + 3, yaw, rr, h, "floor", extra);
      for (let i = 0; i < 4; i++) C("tent", Math.cos(i * 1.4) * 6, Math.sin(i * 1.4) * 6, -i * 1.4, 1.1, 1.5, { s: i });
      const f = C("campfire", 0, 0, 0, 0.7, 0.6); this.light(f.x, f.y + 1, f.z, [1.8, 0.8, 0.22], 18, "fire", 0.3);
      C("crates", -4, -3, 1, 0.8, 1.1); C("gearrack", -5, 2, 1.57, 1, 1.7); C("radio", 2, -5, 0, 0.6, 1.2);
      C("board", -7, -4, -0.8, 0.2, 1.6, { text: ["H.S.S. FIELD CAMP", ["ONE", "TWO", "THREE", "FOUR"][n], "sign the log"] });
      post(cx - 6, cz + 5, nd.y + 3);
    });
  }

  gravityAt(x: number, z: number): number {
    const nd = this.nodeAt(x, z);
    if (!nd) return 17;
    if (nd.kind === "shaft" || nd.id === "cerb") return 9;
    if (nd.id === "kav") return 24;
    if (nd.kind === "wild") return [17, 9, 24, 17][hash32(this.seed, Math.round(nd.x), 9) & 3];
    return 17;
  }
}
