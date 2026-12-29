// Chunk generator for Level 404. Every prop is placed from the surface that holds it (ground, floor slab, desk top, wall face).
import { CH, MINI, MOUND, RNG, clamp, edgeDist, fdiv, hash01, hash32, hash01 as h01, type V3 } from "./core";
import { S, type ChunkData, type Deco, type Emitter, type Feat, type Plan, type Solid, type World } from "./world";

const PALE: V3 = [0.9, 0.9, 0.91], GREY: V3 = [0.74, 0.75, 0.77], STONE: V3 = [0.82, 0.82, 0.83], DARK: V3 = [0.2, 0.2, 0.22];
const PAPERS: V3[] = [[0.9, 0.87, 0.83], [0.84, 0.88, 0.89], [0.9, 0.84, 0.84], [0.86, 0.89, 0.84]];
export const PLATE_LINES = [
  "there is no door out of here. you knew.", "stay. the day is still nice.", "leaving is something other people do.", "you were always going to end up here.",
  "nobody is waiting for you up there.", "the sky has a seam. leave it alone.", "someone laughed here, in numbers.", "walk as far as you like. it only gets nicer.",
  "your name is saved somewhere else now.", "every way out is a way further in.", "you can rest. nothing here is hurrying you.", "this is home. say it quietly.",
  "the edge is not a way out. it is the end.", "she was here. you forgot her. that is allowed.",
];
type Rect = [number, number, number, number];
interface BoxOpt { surf?: number; col?: V3; base?: number; top?: number; support?: string; collide?: boolean; tag?: Solid["tag"]; dyn?: string; asm?: boolean; sit?: boolean; id?: string; part?: string; wrong?: boolean; cutPX?: boolean; cutNX?: boolean; flow?: number; shape?: Solid["shape"]; invisible?: boolean }

export class G {
  solids: Solid[] = []; decos: Deco[] = []; feats: Feat[] = []; emits: Emitter[] = []; casters: ChunkData["casters"] = [];
  reserved: Rect[] = []; n = 0; rng: RNG; x0: number; z0: number;
  constructor(public w: World, public cx: number, public cz: number, public plan: Plan) { this.rng = new RNG(plan.rngSeed); this.x0 = cx * CH; this.z0 = cz * CH; }
  id(p = "s") { return `${p}${this.cx}_${this.cz}_${this.n++}`; }
  gmin(x0: number, z0: number, x1: number, z1: number): number { let m = 1e9; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) m = Math.min(m, this.w.ground(x0 + ((x1 - x0) * i) / 4, z0 + ((z1 - z0) * j) / 4)); return m; }
  gmax(x0: number, z0: number, x1: number, z1: number): number { let m = -1e9; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) m = Math.max(m, this.w.ground(x0 + ((x1 - x0) * i) / 4, z0 + ((z1 - z0) * j) / 4)); return m; }
  box(x0: number, z0: number, x1: number, z1: number, h: number, o: BoxOpt = {}): Solid {
    const g = o.base === undefined ? this.gmin(x0, z0, x1, z1) : o.base;
    const y0 = o.base === undefined ? g - 0.06 : g, y1 = o.top ?? g + h;
    const s: Solid = {
      id: o.id ?? this.id(), shape: o.shape ?? "box", x0, y0, z0, x1, y1, z1, col: o.col ?? PALE, surf: o.surf ?? S.PALE, sit: o.sit ?? true, collide: o.collide ?? true, tag: o.tag ?? "",
      support: o.support ?? (o.base === undefined ? "ground" : "none"), dyn: o.dyn, asm: o.asm, wrong: o.wrong, cutPX: o.cutPX, cutNX: o.cutNX, flow: o.flow, part: o.part,
    };
    if (o.invisible) s.invisible = true;
    this.solids.push(s);
    if (s.tag !== "mirror" && s.tag !== "tiny") this.casters.push({ x0, y0, z0, x1, y1: s.y1, z1, wrong: !!o.wrong });
    return s;
  }
  cyl(cx: number, cz: number, r: number, h: number, o: BoxOpt = {}): Solid { return this.box(cx - r, cz - r, cx + r, cz + r, h, { ...o, shape: "cyl" }); }
  fits(r: Rect, m = 1.8): boolean {
    if (r[0] < this.x0 + 3.2 || r[2] > this.x0 + CH - 3.2 || r[1] < this.z0 + 3.2 || r[3] > this.z0 + CH - 3.2) return false;
    if (this.gmin(r[0], r[1], r[2], r[3]) < -50 || edgeDist(this.w.edgeP, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2) < 30) return false;
    return this.reserved.every((q) => r[2] + m < q[0] || r[0] - m > q[2] || r[3] + m < q[1] || r[1] - m > q[3]);
  }
  reserve(r: Rect) { this.reserved.push(r); }
  spot(w: number, d: number, tries = 30): Rect | null {
    for (let i = 0; i < tries; i++) {
      const x = this.x0 + 3.5 + this.rng.next() * (CH - 7 - w), z = this.z0 + 3.5 + this.rng.next() * (CH - 7 - d), r: Rect = [x, z, x + w, z + d];
      if (this.fits(r)) { this.reserve(r); return r; }
    }
    return null;
  }
  topAt(x: number, z: number, rad: number): number {
    let t = this.gmax(x - rad, z - rad, x + rad, z + rad);
    for (const s of this.solids) if (s.tag === "" && x + rad > s.x0 && x - rad < s.x1 && z + rad > s.z0 && z - rad < s.z1) t = Math.max(t, s.y1);
    return t;
  }
  plate(face: { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }, side: "n" | "s" | "e" | "w" | "top", y: number, text: number, along = 0.5) {
    const W = 0.7, Hh = 0.0875, e = 0.007, uv: [number, number, number, number] = [0, text / PLATE_LINES.length, 1, (text + 1) / PLATE_LINES.length];
    let p: [V3, V3, V3, V3];
    const cxm = face.x0 + (face.x1 - face.x0) * along, czm = face.z0 + (face.z1 - face.z0) * along;
    if (side === "s") p = [[cxm - W / 2, y + Hh, face.z1 + e], [cxm + W / 2, y + Hh, face.z1 + e], [cxm + W / 2, y, face.z1 + e], [cxm - W / 2, y, face.z1 + e]];
    else if (side === "n") p = [[cxm + W / 2, y + Hh, face.z0 - e], [cxm - W / 2, y + Hh, face.z0 - e], [cxm - W / 2, y, face.z0 - e], [cxm + W / 2, y, face.z0 - e]];
    else if (side === "e") p = [[face.x1 + e, y + Hh, czm + W / 2], [face.x1 + e, y + Hh, czm - W / 2], [face.x1 + e, y, czm - W / 2], [face.x1 + e, y, czm + W / 2]];
    else if (side === "w") p = [[face.x0 - e, y + Hh, czm - W / 2], [face.x0 - e, y + Hh, czm + W / 2], [face.x0 - e, y, czm + W / 2], [face.x0 - e, y, czm - W / 2]];
    else p = [[cxm - W / 2, face.y1 + e, czm - Hh], [cxm + W / 2, face.y1 + e, czm - Hh], [cxm + W / 2, face.y1 + e, czm + Hh], [cxm - W / 2, face.y1 + e, czm + Hh]];
    this.decos.push({ type: "quad", p, col: DARK, surf: S.PLATE, uv, tag: "decal" });
  }
  orb(x: number, y: number, z: number, r = 0.32) { this.decos.push({ type: "sph", cx: x, cy: y, cz: z, r, surf: S.ORB, col: PALE, tag: "lev", id: hash32(this.w.seed, Math.round(x * 3), Math.round(z * 3)) % 997 }); }
  slabF(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, surf: number = S.STATIC, asm = false) {
    const rng = this.rng, rx = rng.range(-0.6, 0.6), ry = rng.range(0, 6.28), rz = rng.range(-0.6, 0.6);
    this.decos.push({ type: "ob", cx, cy, cz, sx, sy, sz, rx, ry, rz, col: [0.8 + rng.next() * 0.1, 0.8 + rng.next() * 0.1, 0.82 + rng.next() * 0.08], surf, tag: "lev", asm });
    const r = Math.hypot(sx, sy, sz) * 0.42;
    this.casters.push({ x0: cx - r, y0: cy - r, z0: cz - r, x1: cx + r, y1: cy + r, z1: cz + r, wrong: false });
  }
}

function frame(ox: number, oz: number, rot: number) {
  const f = (u: number, v: number): [number, number] => rot === 0 ? [ox + u, oz + v] : rot === 1 ? [ox - v, oz + u] : rot === 2 ? [ox - u, oz - v] : [ox + v, oz - u];
  return { pt: f, rect: (u0: number, v0: number, u1: number, v1: number): Rect => { const a = f(u0, v0), b = f(u1, v1); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; } };
}

interface Op { a: number; b: number; sill: number; top: number }
function wallRun(g: G, ax: 0 | 1, fixed0: number, fixed1: number, a0: number, a1: number, base: number, H: number, ops: Op[], o: BoxOpt, out?: Solid[]) {
  const push = (s: number, e: number, y0: number, y1: number) => {
    if (e - s < 0.02 || y1 - y0 < 0.02) return;
    const sup = y0 > base + 0.01 ? { support: "wall" } : {};
    const sol = ax === 0 ? g.box(s, fixed0, e, fixed1, 0, { ...o, ...sup, base: y0, top: y1 }) : g.box(fixed0, s, fixed1, e, 0, { ...o, ...sup, base: y0, top: y1 });
    out?.push(sol);
  };
  let cur = a0;
  for (const p of ops.sort((p, q) => p.a - q.a)) {
    push(cur, p.a, base, base + H);
    if (p.sill > 0) push(p.a, p.b, base, base + p.sill);
    push(p.a, p.b, base + p.top, base + H);
    cur = p.b;
  }
  push(cur, a1, base, base + H);
}

function roomShell(g: G, r: Rect, y: number, o: { doors: { side: "n" | "s" | "e" | "w"; at: number }[]; windows: { side: "n" | "s" | "e" | "w"; at: number }[]; paper: V3; floorSurf: number; floorTop: number; wallH?: number; t?: number }) {
  const t = o.t ?? 0.22, H = o.wallH ?? 2.7, out: Solid[] = [];
  const fl = g.box(r[0], r[1], r[2], r[3], 0, { surf: o.floorSurf, col: o.floorSurf === S.TILE ? [0.8, 0.87, 0.9] : [0.86, 0.82, 0.78], id: g.id("fl"), top: o.floorTop, base: y - 0.06, support: "ground", sit: true });
  out.push(fl);
  const top = o.floorTop, mk = (side: "n" | "s" | "e" | "w") => {
    const ops: Op[] = [];
    for (const d of o.doors) if (d.side === side) ops.push({ a: d.at - 0.55, b: d.at + 0.55, sill: 0, top: 2.15 });
    for (const d of o.windows) if (d.side === side) ops.push({ a: d.at - 0.65, b: d.at + 0.65, sill: 0.95, top: 2.15 });
    return ops;
  };
  const wo: BoxOpt = { surf: S.PAPER, col: o.paper, support: fl.id, sit: true };
  wallRun(g, 0, r[1], r[1] + t, r[0], r[2], top, H, mk("n"), wo, out);
  wallRun(g, 0, r[3] - t, r[3], r[0], r[2], top, H, mk("s"), wo, out);
  wallRun(g, 1, r[0], r[0] + t, r[1] + t, r[3] - t, top, H, mk("w"), wo, out);
  wallRun(g, 1, r[2] - t, r[2], r[1] + t, r[3] - t, top, H, mk("e"), wo, out);
  return { floor: fl, parts: out };
}
function cutHouse(parts: Solid[], axis: 0 | 1, c: number, gap: number, dy: number, dz: number) {
  const out: Solid[] = [];
  for (const s of parts) {
    const lo = axis === 0 ? s.x0 : s.z0, hi = axis === 0 ? s.x1 : s.z1;
    const shift = (q: Solid) => { if (axis === 0) { q.z0 += dz; q.z1 += dz; } else { q.x0 += dz; q.x1 += dz; } q.y1 += dy; if (q.support !== "ground" && !q.id.startsWith("fl")) q.y0 += dy; };
    const clone = (a: number, b: number, far: boolean): Solid => {
      const q: Solid = { ...s, id: s.id + (far ? "f" : "n") };
      if (axis === 0) { q.x0 = a; q.x1 = b; if (far) q.cutNX = true; else q.cutPX = true; } else { q.z0 = a; q.z1 = b; }
      if (far) shift(q);
      return q;
    };
    if (hi <= c - gap / 2) { out.push(s); continue; }
    if (lo >= c + gap / 2) { const q = clone(lo, hi, true); q.id = s.id; out.push(q); continue; }
    if (lo < c - gap / 2 - 0.06) out.push(clone(lo, c - gap / 2, false));
    if (hi > c + gap / 2 + 0.06) out.push(clone(c + gap / 2, hi, true));
  }
  return out;
}
function connected(g: G, r: Rect, solids: Solid[]): boolean {
  const step = 0.3, nx = Math.ceil((r[2] - r[0]) / step), nz = Math.ceil((r[3] - r[1]) / step), mark = new Uint8Array(nx * nz);
  const w = g.w, saved = g.solids;
  const blk = (x: number, z: number, py: number) => { for (const s of solids) { if (!s.collide) continue; if (x < s.x0 - 0.27 || x > s.x1 + 0.27 || z < s.z0 - 0.27 || z > s.z1 + 0.27) continue; if (s.y0 > py + 1.7) continue; const qx = clamp(x, s.x0, s.x1), qz = clamp(z, s.z0, s.z1); if (Math.hypot(x - qx, z - qz) < 0.27 && s.y1 > py + 0.5 + 0.001) return true; } return false; };
  void w; void saved;
  const floor = g.gmin(r[0], r[1], r[2], r[3]);
  const top = (x: number, z: number, py: number) => { let f = floor; for (const s of solids) if (s.collide && x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && s.y1 <= py + 0.501 && s.y1 > f) f = s.y1; return f; };
  const q: [number, number, number][] = [[0, 0, top(r[0], r[1], 0)]]; mark[0] = 1;
  const free = (i: number, j: number) => !blk(r[0] + i * step, r[1] + j * step, 99);
  void free;
  let reached = 1, total = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (!blk(r[0] + i * step, r[1] + j * step, top(r[0] + i * step, r[1] + j * step, 0))) total++;
  while (q.length) {
    const [i, j, py] = q.pop()!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz || mark[b * nx + a]) continue;
      const x = r[0] + a * step, z = r[1] + b * step;
      if (blk(x, z, py)) continue;
      const f = top(x, z, py); if (f < py - 0.9) continue;
      mark[b * nx + a] = 1; reached++; q.push([a, b, Math.max(f, py - 0.05)]);
    }
  }
  return reached >= total * 0.97;
}

export function generate(w: World, cx: number, cz: number): ChunkData {
  const plan = w.plan(cx, cz), g = new G(w, cx, cz, plan), rng = g.rng;
  const d = plan.district;
  const base = (k: string) => k;
  void base;
  switch (plan.kind) {
    case "mound": mound(g); break;
    case "statics": statics(g, 2 + rng.int(0, 2)); break;
    case "floaters": floaters(g, 3 + rng.int(0, 3), d === 3 ? 6 : 3.4); break;
    case "orbit": orbit(g); break;
    case "playground": playground(g); break;
    case "stairs": stairs(g); break;
    case "trail": trail(g); break;
    case "window": windowWall(g); break;
    case "house": house(g, false); break;
    case "bedroom": house(g, true); break;
    case "belt": belt(g); break;
    case "gate": gate(g); break;
    case "tower": tower(g); break;
    case "anam": anam(g); break;
    case "ramp": case "pier": ramp(g, plan.kind === "pier"); break;
    case "checks": statics(g, 3 + rng.int(0, 2), true); break;
    case "stutter": stutter(g); break;
    default: break;
  }
  if (plan.rect) g.reserve([plan.rect[0] - 2.5, plan.rect[1] - 2.5, plan.rect[2] + 2.5, plan.rect[3] + 2.5]);
  stackVariants(g);
  ambient(g);
  if (d === 3) edgeBits(g);
  return { cx, cz, kind: plan.kind, solids: g.solids, decos: g.decos, feats: g.feats, emits: g.emits, flats: plan.flats, casters: g.casters };
}

function ambient(g: G) {
  const rng = g.rng, d = g.plan.district;
  if (g.plan.kind !== "mound" && rng.chance(d === 0 ? 0.5 : 0.28)) {
    const x = g.x0 + 5 + rng.next() * 22, z = g.z0 + 5 + rng.next() * 22;
    if (g.fits([x - 1, z - 1, x + 1, z + 1], 0.5) || g.plan.kind === "none") g.orb(x, g.topAt(x, z, 1) + 1.1 + rng.next() * 1.6, z, 0.26 + rng.next() * 0.14);
  }
  if (d >= 1 && rng.chance(0.14)) {
    const x = g.x0 + 5 + rng.next() * 22, z = g.z0 + 5 + rng.next() * 22, y = g.topAt(x, z, 1) + 2 + rng.next() * 2.5;
    g.decos.push({ type: "quad", p: [[x - 0.12, y + 0.9, z], [x + 0.12, y + 0.9, z], [x + 0.12, y, z], [x - 0.12, y, z]], col: DARK, surf: S.FIGURE, tag: "lev", part: "cursor" });
  }
  if (rng.chance(0.2)) {
    const r = g.spot(0.9, 0.5); if (r) {
      const s = g.box(r[0], r[1], r[2], r[3], 1.05, { surf: S.PALE, col: STONE });
      g.plate(s, rng.chance(0.5) ? "s" : "n", s.y1 - 0.6, hash32(g.cx, g.cz, g.w.seed) % PLATE_LINES.length);
    }
  }
}

function mound(g: G) {
  const mx = MINI.x, mz = MINI.z, R = MOUND.R / MINI.scale, h = MOUND.H / MINI.scale, my = g.gmin(mx - R, mz - R, mx + R, mz + R) - 0.012;
  const dome = g.box(mx - R, mz - R, mx + R, mz + R, h, { shape: "dome", surf: S.MINI, col: PALE, base: my, top: my + h, support: "ground", id: "mini_dome", sit: true });
  dome.dome = { h, R }; dome.collide = true;
  const top = my + h;
  g.decos.push({ type: "ob", cx: mx - 0.2, cy: top + 0.045, cz: mz + 0.1, sx: 0.04, sy: 0.09, sz: 0.025, rx: 0, ry: 0.5, rz: 0, col: DARK, surf: S.FIGURE, tag: "deco" });
  g.decos.push({ type: "sph", cx: mx - 0.2, cy: top + 0.1, cz: mz + 0.1, r: 0.013, surf: S.FIGURE, col: DARK, tag: "deco", id: 1 });
  g.feats.push({ type: "mini", id: "mini", x: mx, z: mz });
}

interface StackBox { id: string; x0: number; z0: number; x1: number; z1: number; h: number; dy: number; surf: number; col: V3 }
export function moundSpec(_seed: number) {
  void _seed;
  const cx = MOUND.x, cz = MOUND.z;
  const boxes: StackBox[] = [
    { id: "stack_cube", x0: cx - 3.4, z0: cz - 2.8, x1: cx - 0.8, z1: cz - 0.2, h: 2.4, dy: 0, surf: S.SPECKLE, col: PALE },
  ];
  const pil = { x: cx, z: cz, r: 0.3, h: 3.0 };
  const rods = ([[-0.15, -0.1, 3.0, 2.6], [0.1, 0.05, 3.0, 3.4], [-0.3, 0.1, 2.4, 4.4]] as const).map(([x, z, dy, h]) => ({ x: cx + x, z: cz + z, dy, h, r: 0.04 }));
  const orbs = ([[-3.3, 2.0, 0.7, 0.7], [1.9, 1.7, 0.5, 0.5], [-0.9, 0.9, 1.1, 0.3], [0.8, -0.2, 2.4, 0.45], [-0.2, -1.0, 7.6, 0.8]] as const).map(([x, z, dy, r]) => ({ x: cx + x, z: cz + z, dy, r }));
  const floats = ([[-0.9, -0.6, 4.7, 2.4, 0.4, 0.5], [1.0, -0.3, 3.6, 3.0, 0.3, -0.6], [-2.4, -1.5, 4.0, 2.2, 0.5, 2.2], [3.4, -2.2, 5.6, 1.5, 0.3, 1.2], [-4.2, 0.6, 6.2, 1.3, -0.4, 0.2]] as const)
    .map(([x, z, dy, sz, rx, ry]) => ({ x: cx + x, z: cz + z, dy, sx: sz, sy: 0.07, sz, rx, ry, rz: 0.78 * (ry > 1 ? -1 : 1), col: PALE as V3 }));
  const checker = { x: cx + 2.2, z: cz + 3.4, dy: 0.4, s: 0.9 };
  return { pil, boxes, rods, orbs, floats, checker };
}
function stackVariants(g: G) {
  const sp = moundSpec(g.w.seed), K = MINI.scale, R = MOUND.R / K;
  const my = g.gmin(MINI.x - R, MINI.z - R, MINI.x + R, MINI.z + R) - 0.012, miniTop = my + MOUND.H / K;
  const V = [
    { n: "", k: 1, ox: MOUND.x, oz: MOUND.z, qx: MOUND.x, qz: MOUND.z, y: g.w.terrainY(MOUND.x, MOUND.z), tiny: false },
    { n: "_t", k: 1 / K, ox: MINI.x, oz: MINI.z, qx: MOUND.x, qz: MOUND.z, y: miniTop, tiny: true },
    { n: "_c", k: K, ox: MOUND.x, oz: MOUND.z, qx: MINI.x, qz: MINI.z, y: g.w.terrainY(MOUND.x + K * (MOUND.x - MINI.x), MOUND.z + K * (MOUND.z - MINI.z)), tiny: false },
  ];
  const inC = (x: number, z: number) => x >= g.x0 && x < g.x0 + CH && z >= g.z0 && z < g.z0 + CH;
  for (const v of V) {
    const px = (x: number) => v.ox + v.k * (x - v.qx), pz = (z: number) => v.oz + v.k * (z - v.qz);
    const tinyOpt = v.tiny ? { collide: false, tag: "tiny" as const, support: "mini_dome" } : {};
    const at = (dy: number) => v.y + v.k * dy;
    if (inC(px(sp.pil.x), pz(sp.pil.z))) g.cyl(px(sp.pil.x), pz(sp.pil.z), sp.pil.r * v.k, sp.pil.h * v.k, { surf: S.PSY, col: PALE, id: "stack_pillar" + v.n, ...(v.tiny ? { base: v.y, ...tinyOpt } : {}) });
    for (const r of sp.rods) if (inC(px(r.x), pz(r.z))) g.cyl(px(r.x), pz(r.z), r.r * v.k, r.h * v.k, { surf: S.PALE, col: [0.3, 0.3, 0.33], base: at(r.dy), collide: false, support: v.tiny ? "mini_dome" : "none", ...(v.tiny ? { tag: "tiny" as const } : {}) });
    for (const b of sp.boxes) {
      const x0 = px(b.x0), z0 = pz(b.z0), x1 = px(b.x1), z1 = pz(b.z1);
      if (!inC((x0 + x1) / 2, (z0 + z1) / 2)) continue;
      g.box(x0, z0, x1, z1, b.h * v.k, { surf: b.surf, col: b.col, id: b.id + v.n, ...(v.tiny ? { base: v.y, ...tinyOpt } : {}) });
    }
    { const c = sp.checker, x = px(c.x), z = pz(c.z), y = at(c.dy); if (inC(x, z)) g.decos.push({ type: "ob", cx: x, cy: y, cz: z, sx: c.s * v.k, sy: c.s * v.k, sz: c.s * v.k, rx: 0.5, ry: 0.7, rz: 0.4, col: PALE, surf: S.CHECK, tag: v.tiny ? "deco" : "lev" }); }
    for (const f of sp.floats) {
      const x = px(f.x), z = pz(f.z), y = at(f.dy);
      if (!inC(x, z)) continue;
      g.decos.push({ type: "ob", cx: x, cy: y, cz: z, sx: f.sx * v.k, sy: f.sy * v.k, sz: f.sz * v.k, rx: f.rx, ry: f.ry, rz: f.rz, col: f.col, surf: S.SPECKLE, tag: v.tiny ? "deco" : "lev" });
      if (!v.tiny) { const r = Math.hypot(f.sx, f.sy, f.sz) * 0.42 * v.k; g.casters.push({ x0: x - r, y0: y - r, z0: z - r, x1: x + r, y1: y + r, z1: z + r, wrong: false }); }
    }
    for (const o of sp.orbs) { const x = px(o.x), z = pz(o.z); if (inC(x, z)) g.decos.push({ type: "sph", cx: x, cy: at(o.dy), cz: z, r: o.r * v.k, surf: S.PSY, col: PALE, tag: "lev", id: hash32(g.w.seed, Math.round(o.x * 3), Math.round(o.z * 3)) % 997 }); }
  }
}

function statics(g: G, n: number, checks = false) {
  const rng = g.rng, asm = g.plan.district === 2;
  for (let i = 0; i < n; i++) {
    const kind = rng.int(0, 3), along = rng.chance(0.5);
    const surf = checks ? S.CHECK : S.STATIC;
    let r: Rect | null, s: Solid | null = null;
    if (kind === 0) { const w = rng.range(1.8, 3), h = rng.range(2.2, 3.6); r = g.spot(along ? w : 0.4, along ? 0.4 : w); if (r) s = g.box(r[0], r[1], r[2], r[3], h, { surf, col: [0.82, 0.83, 0.85], asm, wrong: asm }); }
    else if (kind === 1) { const q = rng.range(0.9, 1.6); r = g.spot(q, q); if (r) s = g.box(r[0], r[1], r[2], r[3], q, { surf, col: PALE, asm, wrong: asm }); }
    else if (kind === 2) { const q = rng.range(0.4, 0.8); r = g.spot(q * 2, q * 2); if (r) s = g.cyl((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, q, rng.range(2.5, 5), { surf: S.STRIPE, col: PALE, asm }); }
    else { r = g.spot(2.6, 1.6); if (r) { const a = g.box(r[0], r[1], r[2], r[3], 0.55, { surf: S.PALE, col: STONE, asm }); s = g.box(r[0] + 0.5, r[1] + 0.3, r[2] - 0.5, r[3] - 0.3, 0.7, { surf, col: GREY, base: a.y1, support: a.id, asm }); } }
    if (s && r && rng.chance(0.3) && s.shape !== "cyl") { const t = g.solids[g.solids.length - 1]; if (t.y1 - t.y0 > 1.2 && t.surf !== S.CHECK) g.plate(t, along ? "s" : "e", t.y0 + 0.9, hash32(g.cx, g.cz, i, g.w.seed) % PLATE_LINES.length); }
  }
  if (g.plan.district <= 1) for (let i = 0; i < 2; i++) { const a = rng.next() * 6.28, x = g.x0 + 16 + Math.cos(a) * 9, z = g.z0 + 16 + Math.sin(a) * 9; g.orb(x, g.topAt(x, z, 1.2) + 1.2 + rng.next(), z, 0.3); }
  if (rng.chance(0.6)) { const r = g.spot(9, 6); if (r) for (let i = 0; i < 9; i++) g.box(r[0] + i, r[1], r[0] + i + 1, r[3], 0.3 * (i + 1), { surf: i % 3 === 2 ? S.CHECK : S.STATIC, col: GREY }); }
  floaters(g, 4 + rng.int(0, 3), 3.6);
}

function floaters(g: G, n: number, minUp: number) {
  const rng = g.rng, placed: [number, number, number, number][] = [];
  for (let i = 0; i < n; i++) for (let t = 0; t < 8; t++) {
    const x = g.x0 + 4 + rng.next() * 24, z = g.z0 + 4 + rng.next() * 24, big = rng.chance(0.35) ? 3 : 1.4, sx = rng.range(1.2, 3.8) * big, sz = rng.range(0.9, 2.6) * big, sy = rng.chance(0.3) ? sx : rng.range(0.16, 0.4);
    const rad = Math.hypot(sx, sz) * 0.55, y = g.topAt(x, z, rad + 1) + minUp + rng.next() * 9 + rad * 0.9;
    if (placed.some((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < p[3] + rad + 0.6)) continue;
    placed.push([x, y, z, rad]);
    g.slabF(x, y, z, sx, sy, sz, rng.chance(0.2) ? S.CHECK : S.STATIC, g.plan.district === 2);
    if (rng.chance(0.25)) g.orb(x + 0.8, y + 1.3, z, 0.28);
    break;
  }
}

function orbit(g: G) {
  const w = g.w, [sx, sz] = [fdiv(g.cx, 8), fdiv(g.cz, 8)];
  const center = (a: number, b: number): [number, number] => { const [qx, qz] = w.orbitSite(a, b); return [qx * CH + 16 + (hash01(w.seed, 43, a, b) - 0.5) * 6, qz * CH + 16 + (hash01(w.seed, 44, a, b) - 0.5) * 6]; };
  const [x, z] = center(sx, sz);
  const tsx = Math.abs(sx) >= Math.abs(sz) ? sx + (sx >= 0 ? 1 : -1) : sx, tsz = Math.abs(sx) >= Math.abs(sz) ? sz : sz + (sz >= 0 ? 1 : -1);
  const [tx, tz] = center(tsx, tsz);
  const ok = edgeDist(w.edgeP, tx, tz) > 150;
  g.reserve([x - 8, z - 8, x + 8, z + 8]);
  const p = g.cyl(x, z, 1.05, 7.2, { surf: S.STRIPE, col: PALE });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.283, tx2 = x + Math.cos(a) * 3.9, tz2 = z + Math.sin(a) * 3.9, y = g.gmin(tx2 - 0.8, tz2 - 0.8, tx2 + 0.8, tz2 + 0.8);
    g.decos.push({ type: "ob", cx: tx2, cy: y + 0.016, cz: tz2, sx: 1.5, sy: 0.04, sz: 0.9, rx: 0, ry: -a, rz: 0, col: [0.84, 0.88, 0.9], surf: S.TILE, tag: "deco" });
  }
  void p;
  g.feats.push({ type: "orbit", id: `orbit_${g.cx}_${g.cz}`, x, z, tx, tz, ok });
  g.orb(x + 2.6, g.gmax(x + 2, z - 1, x + 3, z + 1) + 2.4, z - 1.6, 0.3);
  const r = g.spot(0.9, 0.5);
  if (r) { const s = g.box(r[0], r[1], r[2], r[3], 0.5, { surf: S.PALE, col: STONE }); g.plate(s, "top", s.y1, ok ? 7 : 12); }
}

function playground(g: G) {
  const r = g.plan.rect!, cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, rng = g.rng, rot = (r[2] - r[0]) > (r[3] - r[1]) ? 0 : 1;
  const col: V3 = [0.8, 0.64, 0.62], col2: V3 = [0.62, 0.7, 0.78];
  const f = frame(cx, cz, rot);
  const pl = (a: number, b: number, c: number, d: number) => f.rect(a, b, c, d);
  const postL = (() => { const q = pl(-2.1, -0.45, -1.9, 0.45); return g.box(q[0], q[1], q[2], q[3], 2.5, { surf: S.PAINT, col }); })();
  const postR = (() => { const q = pl(1.9, -0.45, 2.1, 0.45); return g.box(q[0], q[1], q[2], q[3], 2.5, { surf: S.PAINT, col }); })();
  const barQ = pl(-2.15, -0.09, 2.15, 0.09);
  const bar = g.box(barQ[0], barQ[1], barQ[2], barQ[3], 0.17, { surf: S.PAINT, col, base: postL.y1, support: postL.id });
  void postR;
  for (const [u, seat] of [[-0.8, true], [0.8, false]] as const) for (const du of [-0.18, 0.18]) {
    const q = pl(u + du - 0.012, -0.012, u + du + 0.012, 0.012);
    const ch = g.box(q[0], q[1], q[2], q[3], 0, { surf: S.PALE, col: GREY, base: postL.y1 - 1.95, top: bar.y0, support: bar.id, collide: false, id: g.id("chain") });
    if (seat && du === 0.18) { const sq = pl(u - 0.24, -0.1, u + 0.24, 0.1); g.box(sq[0], sq[1], sq[2], sq[3], 0, { surf: S.PAINT, col: col2, base: ch.y0 - 0.05, top: ch.y0, support: "hang:" + ch.id, collide: false }); }
  }
  const sq = pl(-2.15, 3.05, 1.35, 5.75), sand = g.box(sq[0], sq[1], sq[2], sq[3], 0.16, { surf: S.PALE, col: [0.88, 0.84, 0.76] });
  for (const e of [pl(-2.4, 2.8, 1.6, 3.0), pl(-2.4, 5.8, 1.6, 6.0), pl(-2.4, 3.0, -2.2, 5.8), pl(1.4, 3.0, 1.6, 5.8)]) g.box(e[0], e[1], e[2], e[3], 0.32, { surf: S.PAINT, col: col2 });
  void sand;
  g.emits.push({ kind: "swing", x: cx, y: 1.5, z: cz });
  g.decos.push({ type: "quad", p: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], col: PALE, surf: S.PRINT, tag: "decal" }); g.decos.pop();
  void rng;
}

function stairs(g: G) {
  const r = g.spot(8, 3.2); if (!r) return;
  const x0 = r[0] + 0.6, z = (r[1] + r[3]) / 2, n = 26, gy = g.gmax(r[0], r[1], r[2], r[3]);
  for (let i = 0; i < n; i++) g.decos.push({ type: "ob", cx: x0 + i * 0.28, cy: gy + 4.4 + i * 0.22, cz: z, sx: 0.28, sy: 0.2, sz: 1.5, rx: 0, ry: 0, rz: 0, col: PALE, surf: S.PALE, tag: "lev" }), g.casters.push({ x0: x0 + i * 0.28 - 0.14, y0: gy + 4.3 + i * 0.22, z0: z - 0.75, x1: x0 + i * 0.28 + 0.14, y1: gy + 4.5 + i * 0.22, z1: z + 0.75, wrong: false });
}

function trail(g: G) {
  const rng = g.rng; let x = g.x0 + 6 + rng.next() * 6, z = g.z0 + 6 + rng.next() * 20, a = rng.range(-0.5, 0.5);
  for (let i = 0; i < 14; i++) {
    a += rng.range(-0.18, 0.18); x += Math.cos(a) * 0.62; z += Math.sin(a) * 0.62 + 0;
    if (x > g.x0 + 28 || z > g.z0 + 28 || z < g.z0 + 4) break;
    const side = i % 2 ? 1 : -1, px = x - Math.sin(a) * 0.14 * side, pz = z + Math.cos(a) * 0.14 * side, c = Math.cos(a), s = Math.sin(a);
    const q = (u: number, v: number): V3 => { const X = px + c * u - s * v, Z = pz + s * u + c * v; return [X, g.w.ground(X, Z) + 0.02, Z]; };
    g.decos.push({ type: "quad", p: [q(-0.12, -0.05), q(-0.12, 0.05), q(0.12, 0.05), q(0.12, -0.05)], col: DARK, surf: S.PRINT, tag: "decal" });
  }
  const fx = x + Math.cos(a) * 1.5, fz = z + Math.sin(a) * 1.5;
  if (fx < g.x0 + 28 && fz < g.z0 + 28) g.box(fx - 0.25, fz - 0.2, fx + 0.25, fz + 0.2, 1.5, { collide: false, tag: "ghost", invisible: true });
}

function windowWall(g: G) {
  const r = g.plan.rect!, along = r[2] - r[0] >= r[3] - r[1], cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, id = g.id("win"), rng = g.rng;
  const th = 0.4, half = 3.5, y = g.w.ground(cx, cz), col: V3 = PAPERS[rng.int(0, 3)];
  const op: Op[] = [{ a: (along ? cx : cz) - 0.9, b: (along ? cx : cz) + 0.9, sill: 0.9, top: 2.4 }];
  if (along) wallRun(g, 0, cz - th / 2, cz + th / 2, cx - half, cx + half, y, 3.1, op, { surf: S.PAPER, col, sit: true });
  else wallRun(g, 1, cx - th / 2, cx + th / 2, cz - half, cz + half, y, 3.1, op, { surf: S.PAPER, col, sit: true });
  const p = (a: number, yy: number): V3 => along ? [a, yy, cz] : [cx, yy, a], c = along ? cx : cz;
  g.decos.push({ type: "quad", p: [p(c - 0.9, y + 2.4), p(c + 0.9, y + 2.4), p(c + 0.9, y + 0.9), p(c - 0.9, y + 0.9)], col: PALE, surf: S.GLASS, tag: "decal", part: "glass" });
  g.feats.push({ type: "window", id, x: cx, z: cz, nx: along ? 0 : 1, nz: along ? 1 : 0, floor: y });
  const wl = g.solids[g.solids.length - 1];
  g.plate(wl, along ? "s" : "e", y + 0.35, hash32(g.cx, g.cz, 5) % PLATE_LINES.length, 0.6);
}

function house(g: G, bedroom: boolean) {
  const rng = g.rng, r = g.plan.rect!, y = g.plan.flats[0].y;
  for (let attempt = 0; attempt < 5; attempt++) {
    const start = g.solids.length, startDecos = g.decos.length, startCast = g.casters.length, startEm = g.emits.length;
    const paper = PAPERS[rng.int(0, 3)], second = !bedroom && attempt < 4;
    const A: Rect = bedroom ? [r[0] + 2, r[1] + 2, r[0] + 10, r[1] + 8] : [r[0] + 1, r[1] + 1, r[0] + 10.5, r[1] + 8.5];
    const doorsA = [{ side: "s" as const, at: (A[0] + A[2]) / 2 + rng.range(-1.5, 1.5) }, { side: "w" as const, at: (A[1] + A[3]) / 2 + rng.range(-1, 1) }];
    const shellA = roomShell(g, A, y, { doors: bedroom ? [doorsA[0]] : doorsA, windows: [{ side: "n", at: (A[0] + A[2]) / 2 + rng.range(-1.5, 1.5) }, { side: "e", at: (A[1] + A[3]) / 2 }], paper, floorSurf: bedroom ? S.WOOD : S.TILE, floorTop: y + 0.12 });
    let parts: Solid[] = [...shellA.parts], all: Solid[] = parts, maxz = A[3];
    if (second) {
      const B: Rect = [r[0] + 7.3, r[1] + 5.9 + rng.next() * 0.9, r[0] + 18, r[1] + 15.3];
      maxz = B[3];
      const doorsB = [{ side: "n" as const, at: (B[0] + B[2]) / 2 + 1.1 }, { side: "e" as const, at: (B[1] + B[3]) / 2 }];
      const shellB = roomShell(g, B, y, { doors: doorsB, windows: [{ side: "s", at: (B[0] + B[2]) / 2 }], paper: PAPERS[rng.int(0, 3)], floorSurf: S.WOOD, floorTop: y + 0.497, wallH: 2.6 });
      parts = [...parts, ...shellB.parts];
      const c = r[0] + 9.2 + rng.next() * 0.9, c2 = c + 1.4 + rng.next() * 0.8, on = attempt < 2;
      g.solids.length = start; g.casters.length = startCast;
      all = [...cutHouse(shellA.parts, 0, c, 0.5, on ? 0.31 : 0, on ? 1.1 + rng.next() * 0.8 : 0), ...cutHouse(shellB.parts, 0, c2, 0.5, on ? 0.23 : 0, on ? -(0.9 + rng.next() * 0.8) : 0)];
      for (const s of all) { g.solids.push(s); g.casters.push({ x0: s.x0, y0: s.y0, z0: s.z0, x1: s.x1, y1: s.y1, z1: s.z1, wrong: false }); }
      parts = all;
    }
    const rect: Rect = [r[0] - 0.5, r[1] - 0.5, r[2] + 2.5, Math.max(maxz, r[3]) + 2.5];
    if (connected(g, rect, g.solids.slice(start))) {
      const n0 = g.solids.length, c0 = g.casters.length, f0 = g.feats.length, e0 = g.emits.length, d0 = g.decos.length, rs0 = g.reserved.length;
      furnish(g, A, bedroom);
      if (!connected(g, rect, g.solids.slice(start))) { g.solids.length = n0; g.casters.length = c0; g.feats.length = f0; g.emits.length = e0; g.decos.length = d0; g.reserved.length = rs0; }
      return;
    }
    g.solids.length = start; g.decos.length = startDecos; g.casters.length = startCast; g.emits.length = startEm;
  }
  const A: Rect = [r[0] + 2, r[1] + 2, r[0] + 9, r[1] + 8];
  roomShell(g, A, y, { doors: [{ side: "s", at: (A[0] + A[2]) / 2 }, { side: "n", at: (A[0] + A[2]) / 2 }], windows: [], paper: PAPERS[0], floorSurf: S.WOOD, floorTop: y + 0.12 });
}

function furnish(g: G, A: Rect, bedroom: boolean) {
  const rng = g.rng, ix: Rect = [A[0] + 0.3, A[1] + 0.3, A[2] - 0.3, A[3] - 0.3];
  const floors = g.solids.filter((s) => s.id.startsWith("fl"));
  const floorFor = (q: Rect) => { let best: Solid | null = null; for (const f of floors) if (q[0] >= f.x0 + 0.1 && q[2] <= f.x1 - 0.1 && q[1] >= f.z0 + 0.1 && q[3] <= f.z1 - 0.1 && (!best || f.y1 > best.y1)) best = f; return best; };
  const clear = (q: Rect, top: number) => g.solids.every((s) => !s.collide || s.id.startsWith("fl") || s.y1 <= top + 0.001 || s.y0 >= top + 2.2 || q[2] < s.x0 - 0.9 || q[0] > s.x1 + 0.9 || q[3] < s.z0 - 0.9 || q[1] > s.z1 + 0.9) && g.reserved.every((p) => q[2] < p[0] || q[0] > p[2] || q[3] < p[1] || q[1] > p[3]);
  const put = (q: Rect, h: number, o: BoxOpt) => { const f = floorFor(q); if (!f || !clear(q, f.y1)) return null; g.reserved.push(q); return g.box(q[0], q[1], q[2], q[3], h, { ...o, base: f.y1, support: f.id }); };
  const mid = (A[0] + A[2]) / 2;
  const bed = put([ix[0] + 0.1, ix[1] + 0.1, ix[0] + 2.1, ix[1] + 1.1], 0.5, { surf: S.PALE, col: [0.86, 0.84, 0.88] });
  if (bed) g.box(bed.x0, bed.z0 + 0.05, bed.x0 + 0.5, bed.z0 + 0.45, 0.14, { surf: S.PALE, col: PALE, base: bed.y1, support: bed.id, collide: false });
  if (!bedroom) { put([mid - 0.5, A[1] + 3.2, mid + 0.5, A[1] + 3.9], 0.45, { surf: S.WOOD, col: [0.8, 0.75, 0.7] }); put([ix[2] - 0.5, ix[1] + 2, ix[2], ix[1] + 3], 1.7, { surf: S.WOOD, col: [0.78, 0.74, 0.7] }); return; }
  const dk = put([ix[2] - 0.7, ix[3] - 1.9, ix[2], ix[3] - 0.3], 0.74, { surf: S.WOOD, col: [0.8, 0.76, 0.72] });
  if (dk) {
    const mon = g.box(dk.x0 + 0.1, dk.z0 + 0.4, dk.x0 + 0.5, dk.z1 - 0.4, 0.38, { surf: S.PAINT, col: [0.8, 0.8, 0.78], base: dk.y1, support: dk.id, collide: false, id: "monitor" });
    g.box(dk.x0 + 0.04, dk.z0 + 0.68, dk.x0 + 0.34, dk.z1 - 0.68, 0.08, { surf: S.PAINT, col: [0.78, 0.78, 0.76], base: dk.y1, support: dk.id, collide: false });
    const fx = mon.x0 - 0.006, sy = mon.y0 + 0.05, sy1 = mon.y1 - 0.05, zc = (mon.z0 + mon.z1) / 2;
    g.decos.push({ type: "quad", p: [[fx, sy1, zc + 0.15], [fx, sy1, zc - 0.15], [fx, sy, zc - 0.15], [fx, sy, zc + 0.15]], col: PALE, surf: S.PLATE, tag: "decal", part: "screen" });
    g.feats.push({ type: "computer", id: "computer", x: fx, y: (sy + sy1) / 2, z: zc, nx: -1, nz: 0 });
    g.emits.push({ kind: "fan", x: fx, y: sy, z: zc }, { kind: "hdd", x: fx, y: sy, z: zc });
    put([dk.x0 - 1.1, dk.z0 + 0.35, dk.x0 - 0.55, dk.z0 + 0.9], 0.46, { surf: S.PAINT, col: [0.78, 0.7, 0.7] });
  }
  put([ix[0] + 3, ix[3] - 0.45, ix[0] + 4.2, ix[3]], 1.9, { surf: S.WOOD, col: [0.8, 0.75, 0.7] });
  const rug = put([mid - 1.2, (A[1] + A[3]) / 2 - 0.8, mid + 1.0, (A[1] + A[3]) / 2 + 0.8], 0.02, { surf: S.TILE, col: [0.84, 0.8, 0.86], collide: false });
  void rug; void rng;
}

function belt(g: G) {
  const r = g.plan.rect!, rng = g.rng, along = r[2] - r[0] >= r[3] - r[1], y = g.plan.flats[0].y, sign = rng.chance(0.5) ? 1 : -1;
  const cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, hw = 1.7, L = 8.6, wh = 3.0, t = 0.3;
  const o: BoxOpt = { surf: S.PAPER, col: PAPERS[rng.int(0, 3)], sit: true };
  const q = (a: number, b: number, c: number, d: number): Rect => along ? [cx + a, cz + b, cx + c, cz + d] : [cz * 0 + cx + b, cz + a, cx + d, cz + c];
  const floor = (() => { const f = q(-L, -hw, L, hw); return g.box(f[0], f[1], f[2], f[3], 0, { surf: S.STRIPE, col: [0.78, 0.79, 0.81], base: y - 0.06, top: y + 0.14, support: "ground", flow: Math.atan2(along ? 0 : sign, along ? sign : 0) }); })();
  const wl = q(-L, -hw - t, L, -hw), wr = q(-L, hw, L, hw + t);
  const w1 = g.box(wl[0], wl[1], wl[2], wl[3], 0, { ...o, base: y - 0.06, top: y + wh, support: "ground" });
  g.box(wr[0], wr[1], wr[2], wr[3], 0, { ...o, base: y - 0.06, top: y + wh, support: "ground" });
  const rf = q(-L, -hw - t, L, hw + t); g.box(rf[0], rf[1], rf[2], rf[3], 0, { surf: S.PALE, col: STONE, base: y + wh, top: y + wh + 0.3, support: w1.id });
  g.plate(w1, along ? "s" : "e", y + 1.2, hash32(g.cx, g.cz, 9) % PLATE_LINES.length, 0.2);
  const inner = q(-L, -hw, L, hw);
  g.feats.push({ type: "belt", id: g.id("belt"), x0: inner[0], z0: inner[1], x1: inner[2], z1: inner[3], dx: along ? sign : 0, dz: along ? 0 : sign, speed: 1.2 });
  g.emits.push({ kind: "belt", x: cx, y: y + 1, z: cz });
  void floor;
}

function gate(g: G) {
  const r = g.plan.rect!, rng = g.rng, tall = (r[3] - r[1]) > (r[2] - r[0]), cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, y = g.w.ground(cx, cz), col: V3 = PAPERS[rng.int(0, 3)];
  const rot = tall ? (rng.chance(0.5) ? 0 : 2) : (rng.chance(0.5) ? 1 : 3), F = frame(cx, cz, rot);
  const side = (k: number, mirror: boolean) => (mirror ? -k : k);
  const wq = F.rect(-3.5, -0.2, 3.5, 0.2), c = rot % 2 === 0 ? cx : cz;
  const along = rot % 2 === 0, op: Op[] = [{ a: c - 1.2, b: c + 1.2, sill: 0.8, top: 2.6 }];
  if (along) wallRun(g, 0, wq[1], wq[3], wq[0], wq[2], y, 3.2, op, { surf: S.PAPER, col, sit: true });
  else wallRun(g, 1, wq[0], wq[2], wq[1], wq[3], y, 3.2, op, { surf: S.PAPER, col, sit: true });
  const p = (a: number, yy: number): V3 => along ? [a, yy, cz] : [cx, yy, a];
  g.decos.push({ type: "quad", p: [p(c - 1.2, y + 2.6), p(c + 1.2, y + 2.6), p(c + 1.2, y + 0.8), p(c - 1.2, y + 0.8)], col: PALE, surf: S.GLASS, tag: "decal", part: "glass" });
  const gid = g.id("gt");
  const mk = (mirror: boolean) => {
    const v = (k: number) => side(k, mirror), id = gid + (mirror ? "B" : "A");
    const ex = (a: number, b: number, c2: number, d: number) => F.rect(a, v(c2) < v(d) ? v(c2) : v(d), b, v(c2) < v(d) ? v(d) : v(c2));
    const pl = ex(-1.7, -1.1, 6.35, 6.65), pr = ex(1.1, 1.7, 6.35, 6.65);
    const s1 = g.box(pl[0], pl[1], pl[2], pl[3], 3.0, { surf: S.PALE, col: STONE }), s2 = g.box(pr[0], pr[1], pr[2], pr[3], 3.0, { surf: S.PALE, col: STONE });
    const lt = ex(-1.7, 1.7, 6.35, 6.65); g.box(lt[0], lt[1], lt[2], lt[3], 0.5, { surf: S.PALE, col: STONE, base: s1.y1, support: s1.id });
    void s2;
    const dr = ex(-1.1, 1.1, 6.4, 6.6);
    g.box(dr[0], dr[1], dr[2], dr[3], 3.0, { surf: S.STRIPE, col: PALE, dyn: mirror ? undefined : id, part: mirror ? undefined : "gate:" + id, id: id + "_door", base: Math.min(g.gmin(dr[0], dr[1], dr[2], dr[3]), y) - 0.06, top: s1.y1, support: "ground" });
    return dr;
  };
  mk(true);
  const dr = mk(false);
  const pad = F.rect(-2.2, 7.4, 2.2, 10.4), ps = g.box(pad[0], pad[1], pad[2], pad[3], 0.12, { surf: S.TILE, col: [0.8, 0.87, 0.9] });
  g.plate(ps, "top", ps.y1, 13);
  g.feats.push({ type: "gate", id: gid + "A", x: (dr[0] + dr[2]) / 2, z: (dr[1] + dr[3]) / 2, nx: 0, nz: 0, wx: cx, wz: cz });
}

function tower(g: G) {
  const r = g.plan.rect!, cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, y = g.plan.flats[0].y, rng = g.rng, col: V3 = PAPERS[rng.int(0, 3)], WH = 11, hi = 4.5, t = 0.5;
  const o: BoxOpt = { surf: S.PAPER, col, sit: true };
  const north = g.box(cx - hi - t, cz - hi - t, cx + hi + t, cz - hi, 0, { ...o, base: y - 0.06, top: y + WH, support: "ground", id: "tw_n" });
  wallRun(g, 0, cz + hi, cz + hi + t, cx - hi - t, cx + hi + t, y, WH, [{ a: cx - 1.1, b: cx + 1.1, sill: 0, top: 2.5 }], { ...o, base: undefined, support: "ground" });
  const west = g.box(cx - hi - t, cz - hi, cx - hi, cz + hi, 0, { ...o, base: y - 0.06, top: y + WH, support: "ground", id: "tw_w" });
  g.box(cx + hi, cz - hi, cx + hi + t, cz + hi, 0, { ...o, base: y - 0.06, top: y + WH, support: "ground", id: "tw_e" });
  const e = 0.12, T = 0.22;
  const step = (x0: number, z0: number, x1: number, z1: number, top: number, _wall: string) => g.box(x0 + 0.002, z0 + 0.002, x1 - 0.002, z1 - 0.002, 0, { surf: S.PALE, col: [0.86, 0.86, 0.88], base: top - T, top, support: "wall", id: g.id("st") });
  let h = y;
  for (let i = 0; i < 6; i++) { h += 0.2; step(cx - hi - e, cz + 3 - (i + 1), cx - hi + 1.5, cz + 3 - i, h, west.id); }
  h += 0.0; step(cx - hi - e, cz - hi - e, cx - hi + 1.5, cz - 3, h, west.id);
  for (let i = 0; i < 6; i++) { h += 0.2; step(cx - 3 + i, cz - hi - e, cx - 3 + i + 1, cz - hi + 1.5, h, north.id); }
  const eastId = g.solids[g.solids.length - 1].id; void eastId;
  step(cx + 3, cz - hi - e, cx + hi + e, cz - hi + 1.5, h, north.id);
  for (let i = 0; i < 6; i++) { h += 0.2; step(cx + hi - 1.5, cz - 3 + i, cx + hi + e, cz - 3 + i + 1, h, north.id); }
  step(cx + hi - 1.5, cz + 3, cx + hi + e, cz + hi + e, h, north.id);
  for (let i = 0; i < 6; i++) { h += 0.2; step(cx + 3 - (i + 1), cz + hi - 1.5, cx + 3 - i, cz + hi + e, h, "tw_n"); }
  const top = step(cx - hi - e, cz + 3, cx - hi + 1.5, cz + hi + e, h, west.id);
  void top;
  g.feats.push({ type: "tower", id: g.id("tower"), x: cx, z: cz, H: h - y, bx: cx - hi + 0.75, bz: cz + hi - 0.75 });
  g.plate(north, "s", y + 1.0, 4, 0.5);
}

function anam(g: G) {
  const r = g.plan.rect!, rng = g.rng, shape: "door" | "girl" = rng.chance(0.5) ? "door" : "girl", id = g.id("anam");
  const yawIdx = rng.int(0, 3), D: [number, number] = [[0, -1], [1, 0], [0, 1], [-1, 0]][yawIdx] as [number, number], yaw = yawIdx * (Math.PI / 2);
  const vx = D[0] === 0 ? (r[0] + r[2]) / 2 : D[0] > 0 ? r[0] + 1.5 : r[2] - 1.5, vz = D[1] === 0 ? (r[1] + r[3]) / 2 : D[1] > 0 ? r[1] + 1.5 : r[3] - 1.5;
  const gy = g.w.ground(vx, vz), eye = gy + 1.62, ca = shape === "door" ? 0.0156 : 0.0095, cols = 20, rows = 32, PD = 6;
  g.reserve(r);
  const fx0 = Math.min(vx, vx + D[0] * (PD + 1)) - 2.5, fx1 = Math.max(vx, vx + D[0] * (PD + 1)) + 2.5, fz0 = Math.min(vz, vz + D[1] * (PD + 1)) - 2.5, fz1 = Math.max(vz, vz + D[1] * (PD + 1)) + 2.5;
  g.plan.flats.push({ x0: fx0, z0: fz0, x1: fx1, z1: fz1, y: g.w.baseHeight(vx, vz) });
  const lit = (c: number, rr: number): boolean => {
    if (shape === "door") return c <= 2 || c >= 17 || rr >= 27 || (rr >= 5 && rr <= 24 && (c === 9 || c === 10) && (rr % 3 !== 0));
    const dx = c - 9.5, cr = (x: number, y: number, R: number) => (c - x) ** 2 + (rr - y) ** 2 <= R * R;
    if (cr(9.5, 26, 3.2) || cr(5, 25, 1.6) || cr(14, 25, 1.6)) return true;
    if (rr <= 22 && rr >= 9) return Math.abs(dx) <= 2.5 + ((22 - rr) / 13) * 4.5;
    if (rr < 9) return (Math.abs(dx + 2) <= 1.1 || Math.abs(dx - 2) <= 1.1);
    return rr >= 20 && rr <= 22 && Math.abs(dx) < 7 && Math.abs(dx) > 5;
  };
  const el0 = -Math.atan(1.62 / PD), az0 = Math.atan2(D[0], -D[1]) + 0;
  const heading = (a: number, e: number): V3 => { const ca2 = Math.cos(e); return [Math.sin(yaw + a) * ca2 * (1), Math.sin(e), -Math.cos(yaw + a) * ca2]; };
  void az0;
  const sh: Deco[] = [];
  for (let rr = 0; rr < rows; rr++) for (let c = 0; c < cols; c++) {
    if (!lit(c, rr)) continue;
    const az = (c - (cols - 1) / 2) * ca, el = el0 + (rr + 0.5) * ca;
    const mid = heading(az, el);
    let dd = rng.range(4, 16);
    if (mid[1] < 0) dd = Math.min(dd, (eye - gy - 0.45) / -mid[1]);
    if (dd < 2.5) continue;
    const cs: [number, number][] = [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]];
    const dirs = cs.map(([u, v]) => heading(az + u * ca, el + v * ca));
    const at = (dir: V3, t: number): V3 => [vx + dir[0] * t, eye + dir[1] * t, vz + dir[2] * t];
    const p = dirs.map((q) => at(q, dd)) as [V3, V3, V3, V3];
    const alt = dirs.map((q) => at(q, PD / Math.max(0.2, q[0] * D[0] + q[2] * D[1]))) as [V3, V3, V3, V3];
    sh.push({ type: "quad", p, alt, col: DARK, surf: S.SHARD, tag: "shard", part: "anam:" + id });
  }
  g.decos.push(...sh);
  for (const s of [-1, 1]) { const px = vx - D[1] * 0.12 * s, pz = vz + D[0] * 0.12 * s; const q = (u: number, v: number): V3 => { const X = px + (-D[1]) * u + D[0] * v * -1, Z = pz + D[0] * u + D[1] * v * -1; return [X, g.w.ground(X, Z) + 0.02, Z]; }; g.decos.push({ type: "quad", p: [q(-0.06, -0.14), q(0.06, -0.14), q(0.06, 0.14), q(-0.06, 0.14)], col: DARK, surf: S.PRINT, tag: "decal" }); }
  const boxes: [number, number, number, number, number, number][] = [], px = vx + D[0] * PD, pz = vz + D[1] * PD, gyp = g.w.baseHeight(vx, vz);
  const W = (a: number, b: number, y0: number, y1: number) => { const u0 = D[0] === 0 ? px + a : px - 0.15, u1 = D[0] === 0 ? px + b : px + 0.15, v0 = D[1] === 0 ? pz + a : pz - 0.15, v1 = D[1] === 0 ? pz + b : pz + 0.15; boxes.push([Math.min(u0, u1), gyp + y0, Math.min(v0, v1), Math.max(u0, u1), gyp + y1, Math.max(v0, v1)]); };
  if (shape === "door") { W(-0.94, -0.66, 0, 3.1); W(0.66, 0.94, 0, 3.1); W(-0.94, 0.94, 2.6, 3.1); } else W(-0.3, 0.3, 0, 1.7);
  g.feats.push({ type: "anam", id, vx, vz, yaw, shape, part: "anam:" + id, boxes });
  boxes.forEach((b, i) => g.box(b[0], b[2], b[3], b[5], 0, { base: b[1], top: b[4], support: "none", dyn: "anam:" + id, id: id + "_c" + i, invisible: true, tag: "ghost", collide: true, sit: true }));
}

function ramp(g: G, pier: boolean) {
  const r = g.plan.rect!, along = r[2] - r[0] >= r[3] - r[1], rng = g.rng, dir = rng.chance(0.5) ? 1 : -1, H = pier ? 15 : 11, L = pier ? 24 : 18, Wd = 5.2;
  const cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, tot = L + 5.5;
  const a0 = (along ? cx : cz) - tot / 2, base = g.gmin(along ? a0 : cx - Wd / 2, along ? cz - Wd / 2 : a0, along ? a0 + tot : cx + Wd / 2, along ? cz + Wd / 2 : a0 + tot);
  const rampA = dir > 0 ? a0 : a0 + 5.5, rampB = rampA + L;
  const rx0 = along ? rampA : cx - Wd / 2, rx1 = along ? rampB : cx + Wd / 2, rz0 = along ? cz - Wd / 2 : rampA, rz1 = along ? cz + Wd / 2 : rampB;
  const rs = g.box(rx0, rz0, rx1, rz1, H, { shape: "ramp", surf: S.STRIPE, col: PALE, flow: Math.atan2(along ? 0 : dir, along ? dir : 0), id: g.id("ramp"), base: base - 0.06, top: base + H, support: "ground" });
  rs.ramp = { axis: along ? 0 : 1, dir: dir as 1 | -1, H: H + 0.06, p: 1.9 };
  const pa = dir > 0 ? rampB : a0, pb = dir > 0 ? a0 + tot : rampA;
  const px0 = along ? pa : cx - Wd / 2, px1 = along ? pb : cx + Wd / 2, pz0 = along ? cz - Wd / 2 : pa, pz1 = along ? cz + Wd / 2 : pb;
  const pr = g.box(px0, pz0, px1, pz1, 0, { surf: S.PALE, col: PALE, base: base - 0.06, top: base + H, support: "ground" });
  g.feats.push({ type: "ramp", id: rs.id, solidId: rs.id });
  g.plate(pr, "top", pr.y1, 11);
}

function stutter(g: G) {
  const rng = g.rng, r = g.spot(2, 2); if (!r) return;
  const cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, s = g.box(r[0], r[1], r[2], r[3], 2, { surf: S.CHECK, col: PALE });
  const mid = (s.y0 + s.y1) / 2 + 0.03;
  for (let k = 1; k <= 3; k++) g.decos.push({ type: "ob", cx, cy: mid, cz, sx: 2, sy: 2, sz: 2, rx: 0, ry: 0, rz: 0, col: [0.84, 0.84, 0.86], surf: k === 2 ? S.CHECK : S.STATIC, tag: "lev", part: `stut:${g.cx}_${g.cz}:${k}` });
  floaters(g, 2, 4); void rng;
}

function edgeBits(g: G) {
  const rng = g.rng;
  for (let i = 0; i < 6; i++) {
    const x = g.x0 + 3 + rng.next() * 26, z = g.z0 + 3 + rng.next() * 26, ed = edgeDist(g.w.edgeP, x, z);
    if (ed > -1.5 || ed < -26) continue;
    const gy = g.w.baseHeight(x, z);
    g.decos.push({ type: "ob", cx: x, cy: gy - 0.15, cz: z, sx: 4.5, sy: 0.3, sz: 4.5, rx: 0, ry: 0, rz: 0, col: [0.88, 0.88, 0.9], surf: S.FALSE, tag: "lev" });
  }
}
export { h01 };
