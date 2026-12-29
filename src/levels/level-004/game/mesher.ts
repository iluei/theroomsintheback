// Builds one block (= chunk): shells, door/window liners, stairs, elevator cars, ceiling and lamps, colliders, then furnishing.
import { BM, C, CEIL, DOOR_H, DOOR_W, HW, PIT, RNG, S, hash01, hash32, type Box, type V3 } from "./core";
import { F_ALL, F_NX, F_NY, F_NZ, F_PX, F_PY, F_PZ, GB } from "./gb";
import { World, stairGeom, STEPS, RUN, RISE, type Door, type Opening, type Plan, type Room } from "./world";
import { furnishRoom } from "./furnish";

export interface PropRec { name: string; b: [number, number, number, number, number, number]; sup: "floor" | "wall" | "ceil" | "top" | "part"; plane?: number; axis?: 0 | 1; top?: number }
export interface ItemSpawn { key: string; id: string; x: number; y: number; z: number; sup: number }
export interface Act { kind: "cooler" | "vend" | "fountain"; id: string; x: number; y: number; z: number; r: number; nx: number; nz: number; stock: number; level: number; seed: number }
export interface Dyn { kind: "door" | "elev" | "water" | "plug"; id: string; gb: GB; px: number; py: number; pz: number; data: Record<string, number> }
export interface LightSrc { x: number; z: number; y: number; R: number; I: number; c: V3 }
import type { TrapSlot } from "../../../shared/entities/windows";
export type { TrapSlot };
export interface Built {
  bi: number; bj: number; gb: GB; dyn: Dyn[]; cols: Box[]; props: PropRec[]; items: ItemSpawn[]; acts: Act[]; lights: LightSrc[];
  traps: TrapSlot[]; spots: { x: number; z: number }[]; buzz: { x: number; z: number }[]; lampN: number;
  carCols: { id: string; box: Box }[]; doorBlocks: { id: string; box: Box }[];
}
export interface Ctx {
  world: World; plan: Plan; gb: GB; rng: RNG; out: Built; occ: Map<number, { x0: number; z0: number; x1: number; z1: number }[]>;
}

const sideInfo = (r: { X0: number; X1: number; Z0: number; Z1: number }, side: number) => {
  switch (side) {
    case 0: return { plane: r.X1, t0: r.Z0, t1: r.Z1, n: [-1, 0, 0] as V3 };
    case 1: return { plane: r.Z1, t0: r.X0, t1: r.X1, n: [0, 0, -1] as V3 };
    case 2: return { plane: r.X0, t0: r.Z0, t1: r.Z1, n: [1, 0, 0] as V3 };
    default: return { plane: r.Z0, t0: r.X0, t1: r.X1, n: [0, 0, 1] as V3 };
  }
};
const pt = (side: number, plane: number, t: number, y: number): V3 => (side === 0 || side === 2 ? [plane, y, t] : [t, y, plane]);
const uniq = (a: number[]) => [...new Set(a.map((v) => Math.round(v * 1e6) / 1e6))].sort((p, q) => p - q);

interface FaceOpts { top: number; wain?: number; surf: number; col: V3; wsurf?: number; wcol?: V3; param?: number; tb?: number[]; below?: (tc: number) => boolean; bottom?: number }
function faceGrid(gb: GB, r: { X0: number; X1: number; Z0: number; Z1: number }, side: number, ops: Opening[], o: FaceOpts) {
  const { plane, t0, t1, n } = sideInfo(r, side);
  const ts = uniq([t0, t1, ...(o.tb ?? []), ...ops.flatMap((p) => [Math.max(t0, p.a), Math.min(t1, p.b)])]);
  const ys = uniq([o.bottom ?? 0, 0, o.top, ...(o.wain ? [o.wain] : []), ...ops.flatMap((p) => [p.y0, p.y1])]);
  for (let i = 0; i < ts.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
    const tc = (ts[i] + ts[i + 1]) / 2, yc = (ys[j] + ys[j + 1]) / 2;
    if (ops.some((p) => tc > p.a && tc < p.b && yc > p.y0 && yc < p.y1)) continue;
    if (yc < 0 && !(o.below && o.below(tc))) continue;
    if (o.wain && yc < o.wain) gb.set(o.wsurf ?? S.TILE, o.wcol ?? [0.7, 0.72, 0.72], 0); else gb.set(o.surf, o.col, o.param ?? 0);
    gb.quad(pt(side, plane, ts[i], ys[j]), pt(side, plane, ts[i + 1], ys[j]), pt(side, plane, ts[i + 1], ys[j + 1]), pt(side, plane, ts[i], ys[j + 1]), n);
  }
  return ts;
}
function perimeter(r: Room | { X0: number; X1: number; Z0: number; Z1: number; open: Opening[][] }, y: number, ts: number[][]): V3[] {
  const p: V3[] = [];
  for (const t of ts[3]) p.push([t, y, r.Z0]);
  for (const t of ts[0].slice(1)) p.push([r.X1, y, t]);
  for (const t of [...ts[1]].reverse().slice(1)) p.push([t, y, r.Z1]);
  for (const t of [...ts[2]].reverse().slice(1, -1)) p.push([r.X0, y, t]);
  return p;
}
function polyRegion(gb: GB, pts: V3[], n: V3, cx: number, cz: number, y: number) {
  const ring = [[cx, y, cz] as V3, ...pts, pts[0]];
  gb.poly(ring, n);
}

export function* buildBlock(world: World, bi: number, bj: number): Generator<void, Built, void> {
  const plan = world.plan(bi, bj);
  const out: Built = { bi, bj, gb: new GB(), dyn: [], cols: [], props: [], items: [], acts: [], lights: [], traps: [], spots: [], buzz: [], lampN: 0, carCols: [], doorBlocks: [] };
  const ctx: Ctx = { world, plan, gb: out.gb, rng: new RNG(hash32(world.seed, bi, bj, 2)), out, occ: new Map() };
  const rooms = plan.rooms;
  for (const r of rooms) { shell(ctx, r); yield; }
  for (const d of plan.doors) doorParts(ctx, d);
  for (const w of plan.wins) windowParts(ctx, w);
  wallColliders(ctx);
  yield;
  for (const r of rooms) { if (r.kind !== "shaft") furnishRoom(ctx, r); yield; }
  out.gb.cull();
  return out;
}
export function buildBlockSync(world: World, bi: number, bj: number): Built {
  const g = buildBlock(world, bi, bj);
  let r = g.next();
  while (!r.done) r = g.next();
  world.builts.set(bi + "," + bj, r.value);
  return r.value;
}

function roomPalette(r: Room): { wall: V3; floor: V3; fsurf: number; wain?: number } {
  const w = r.wing, k = r.kind;
  const wall: V3 = k === "base" ? [0.66, 0.73, 0.8] : [0.86 + w.seedF * 0.03, 0.86, 0.82 - w.seedF * 0.03];
  if (k === "base") return { wall, floor: [0.13, 0.19, 0.34], fsurf: S.CARPET, wain: 1.1 };
  if (k === "stair") return { wall: r.sub === 1 ? [0.7, 0.76, 0.8] : r.sub === 2 ? [0.55, 0.55, 0.52] : [0.8, 0.84, 0.8], floor: r.sub === 1 ? [0.5, 0.56, 0.62] : r.sub === 2 ? [0.45, 0.45, 0.43] : [0.6, 0.6, 0.56], fsurf: r.sub === 2 ? S.CONCRETE : S.TILE };
  if (k === "lobby") return { wall, floor: [0.62, 0.6, 0.55], fsurf: S.TILE };
  if (k === "restroom") return { wall, floor: [0.7, 0.72, 0.72], fsurf: S.TILE, wain: 1.4 };
  if (k === "break" || k === "copy") return { wall, floor: k === "break" ? [0.7, 0.68, 0.6] : w.carpet, fsurf: k === "break" ? S.TILE : S.CARPET };
  return { wall, floor: w.carpet, fsurf: S.CARPET };
}

function shell(ctx: Ctx, r: Room) {
  const { gb } = ctx, pal = roomPalette(r), wing = r.wing;
  if (r.kind === "shaft") { shaft(ctx, r); return; }
  const isStair = r.kind === "stair";
  const sg = isStair ? stairGeom(r) : null;
  const ts: number[][] = [];
  for (let s = 0; s < 4; s++) {
    const o: FaceOpts = { top: CEIL, surf: S.WALL, col: pal.wall, param: wing.ceilCond * 0.7, wain: pal.wain, wsurf: S.TILE, wcol: [0.74, 0.77, 0.77] };
    if (r.kind === "stair" && r.sub === 2) { o.surf = S.CONCRETE; }
    if (sg && s === 3) { o.tb = [sg.Xp]; o.bottom = PIT; o.below = (tc) => tc > sg.Xp; }
    if (sg && s === 0) { o.tb = [sg.Zp]; o.bottom = PIT; o.below = (tc) => tc < sg.Zp; }
    ts[s] = faceGrid(gb, r, s, r.open[s], o);
  }
  skirting(ctx, r);
  const cx = (r.X0 + r.X1) / 2, cz = (r.Z0 + r.Z1) / 2;
  gb.set(pal.fsurf, pal.floor, 0);
  if (!sg) polyRegion(gb, perimeter(r, 0, ts), [0, 1, 0], cx, cz, 0);
  else stairFloor(ctx, r, sg, pal, ts);
  gb.set(S.CEIL, [0.88, 0.88, 0.84], wing.ceilCond);
  polyRegion(gb, perimeter(r, CEIL, ts), [0, -1, 0], cx, cz, CEIL);
  lamps(ctx, r);
  if ((r.kind === "open" || r.kind === "cubicle") && r.cols.length) for (const c of r.cols) column(ctx, c, pal.wall);
}

function skirting(ctx: Ctx, r: Room) {
  const { gb } = ctx;
  gb.set(S.TRIM, r.kind === "restroom" ? [0.7, 0.72, 0.72] : [0.8, 0.8, 0.76], 0);
  if (r.kind === "stair" || r.kind === "restroom") return;
  const T = 0.012;
  for (let s = 0; s < 4; s++) {
    const { plane, t0, t1, n } = sideInfo(r, s);
    const trim = s === 0 || s === 2 ? T : 0;
    const cuts = r.open[s].filter((p) => p.y0 <= 0).sort((a, b) => a.a - b.a);
    let cur = t0 + trim;
    const segs: [number, number][] = [];
    for (const c of cuts) { if (c.a > cur) segs.push([cur, c.a]); cur = Math.max(cur, c.b); }
    if (cur < t1 - trim) segs.push([cur, t1 - trim]);
    for (const [a, b] of segs) {
      if (b - a < 0.02) continue;
      const p0 = n[0] ? plane : 0, q0 = n[2] ? plane : 0;
      const capMin = Math.abs(a - (t0 + trim)) < 1e-9, capMax = Math.abs(b - (t1 - trim)) < 1e-9;
      const caps = s === 0 || s === 2 ? (capMin ? F_NZ : 0) | (capMax ? F_PZ : 0) : (capMin ? F_NX : 0) | (capMax ? F_PX : 0);
      if (s === 0 || s === 2) { const x0 = Math.min(p0, p0 + n[0] * T), x1 = Math.max(p0, p0 + n[0] * T); gb.box(x0, 0, a, x1, 0.1, b, F_ALL & ~F_NY & ~caps & ~(n[0] > 0 ? F_NX : F_PX)); }
      else { const z0 = Math.min(q0, q0 + n[2] * T), z1 = Math.max(q0, q0 + n[2] * T); gb.box(a, 0, z0, b, 0.1, z1, F_ALL & ~F_NY & ~caps & ~(n[2] > 0 ? F_NZ : F_PZ)); }
    }
  }
}

function column(ctx: Ctx, c: { x0: number; z0: number; x1: number; z1: number }, wall: V3) {
  const { gb, out } = ctx;
  gb.set(S.WALL, wall, 0.3); gb.box(c.x0, 0, c.z0, c.x1, CEIL, c.z1, F_ALL & ~F_NY & ~F_PY);
  gb.set(S.TRIM, [0.8, 0.8, 0.76], 0); const T = 0.012;
  gb.box(c.x0 - T, 0, c.z0 - T, c.x1 + T, 0.1, c.z1 + T, F_ALL & ~F_NY);
  out.cols.push({ x0: c.x0 - T, z0: c.z0 - T, x1: c.x1 + T, z1: c.z1 + T, h: CEIL });
  out.props.push({ name: "column", b: [c.x0 - T, 0, c.z0 - T, c.x1 + T, CEIL, c.z1 + T], sup: "floor" });
}

function lamps(ctx: Ctx, r: Room) {
  const { gb, out, rng } = ctx, wing = r.wing;
  const W = r.x1 - r.x0 - 2, H = r.z1 - r.z0 - 2;
  if (W < 2 || H < 1) return;
  const nx = Math.max(1, Math.round(W / 4)), nz = Math.max(1, Math.round(H / 5));
  const tint: V3 = r.kind === "stair" && r.sub === 1 ? [0.75, 0.88, 1.0] : r.kind === "stair" && r.sub === 2 ? [1.0, 0.8, 0.55] : wing.lamp;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const tx = r.x0 + 1 + Math.min(W - 2, Math.max(0, Math.round(((i + 0.5) * W) / nx - 1))), tz = r.z0 + 1 + Math.min(H - 1, Math.max(0, Math.round(((j + 0.5) * H) / nz - 0.5)));
    const x0 = r.bi * BM + tx * C, z0 = r.bj * BM + tz * C, x1 = x0 + 2 * C, z1 = z0 + C;
    if (r.cols.some((c) => x1 > c.x0 - 0.05 && x0 < c.x1 + 0.05 && z1 > c.z0 - 0.05 && z0 < c.z1 + 0.05)) continue;
    const roll = rng.next();
    const dark = r.kind === "cubicle" && r.sub === 2;
    const state = dark ? (roll < 0.9 ? 2 : 1) : roll < 0.03 + wing.ceilCond * 0.05 ? 2 : roll < 0.07 + wing.ceilCond * 0.05 ? 1 : 0;
    if (r.kind === "stair" && r.sub === 2 && (i + j) % 2) continue;
    out.lampN++;
    gb.set(S.METAL, [0.82, 0.82, 0.8], 0);
    gb.box(x0, CEIL - 0.035, z0, x1, CEIL, z1, F_ALL & ~F_PY & ~F_NY);
    gb.quad([x0, CEIL - 0.035, z0], [x1, CEIL - 0.035, z0], [x1, CEIL - 0.035, z1], [x0, CEIL - 0.035, z1], [0, -1, 0]);
    gb.set(S.LAMP, tint, state);
    gb.quad([x0 + 0.04, CEIL - 0.041, z0 + 0.04], [x1 - 0.04, CEIL - 0.041, z0 + 0.04], [x1 - 0.04, CEIL - 0.041, z1 - 0.04], [x0 + 0.04, CEIL - 0.041, z1 - 0.04], [0, -1, 0]);
    out.props.push({ name: "lamp", b: [x0, CEIL - 0.041, z0, x1, CEIL, z1], sup: "ceil" });
    if (state === 1) out.buzz.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 });
    if (state < 2) out.lights.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: CEIL, R: 8, I: (state === 1 ? 0.75 : 1) * wing.lampK * (r.kind === "stair" ? 0.9 : 1), c: tint });
  }
}

function stairFloor(ctx: Ctx, r: Room, g: ReturnType<typeof stairGeom>, pal: ReturnType<typeof roomPalette>, ts: number[][]) {
  const { gb, out } = ctx;
  void ts;
  const up: V3 = [0, 1, 0];
  const rect = (x0: number, z0: number, x1: number, z1: number, y: number) => gb.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], up);
  gb.set(pal.fsurf, pal.floor, 0);
  rect(g.X0, g.Z0, g.Xp, g.Z1, 0);
  rect(g.Xp, g.Zp + 0.1, g.X1, g.Z1, 0);
  gb.set(S.TRIM, [0.55, 0.55, 0.52], 0);
  rect(g.Xp, g.Zp, g.X1, g.Zp + 0.1, 0);
  gb.set(S.CONCRETE, [0.5, 0.5, 0.48], 0);
  gb.quad([g.Xp, PIT, g.Zp], [g.X1, PIT, g.Zp], [g.X1, 0, g.Zp], [g.Xp, 0, g.Zp], [0, 0, -1]);
  for (let k = 0; k < STEPS; k++) {
    const x0 = g.Xp + k * RUN, x1 = x0 + RUN, y = -(k + 1) * RISE;
    gb.set(S.CONCRETE, [0.55, 0.55, 0.52], 1); rect(x0, g.Z0, x1, g.Zp, y);
    gb.set(S.CONCRETE, [0.45, 0.45, 0.43], 0); gb.quad([x0, y, g.Z0], [x0, y, g.Zp], [x0, y + RISE, g.Zp], [x0, y + RISE, g.Z0], [1, 0, 0]);
  }
  gb.set(S.CONCRETE, [0.5, 0.5, 0.48], 0); rect(g.Xp + STEPS * RUN, g.Z0, g.X1, g.Zp, PIT);
  gb.set(S.METAL, [0.3, 0.32, 0.34], 0);
  const rz = g.Zp + 0.05;
  for (let x = g.Xp + 0.1; x < g.X1 - 0.05; x += 1.2) { gb.box(x - 0.02, 0, rz - 0.02, x + 0.02, 1.0, rz + 0.02, F_ALL & ~F_NY); out.props.push({ name: "post", b: [x - 0.02, 0, rz - 0.02, x + 0.02, 1.0, rz + 0.02], sup: "floor" }); }
  gb.box(g.Xp + 0.1, 0.94, rz - 0.015, g.X1 - 0.03, 0.99, rz + 0.015);
  out.cols.push({ x0: g.Xp, z0: g.Zp - 0.02, x1: g.X1, z1: g.Zp + 0.1, h: 1.0 });
  const dz = (g.Z0 + g.Zp) / 2, X = g.X1;
  const slab = (d: number, z0: number, y0: number, z1: number, y1: number) => gb.box(X - d, PIT + y0, dz + z0, X, PIT + y1, dz + z1, F_ALL & ~F_PX);
  gb.set(S.METAL, [0.2, 0.21, 0.22], 0); slab(0.07, -0.56, 0, -0.48, 2.12); slab(0.07, 0.48, 0, 0.56, 2.12); slab(0.07, -0.48, 2.04, 0.48, 2.12);
  gb.set(S.METAL, [0.38, 0.45, 0.46], 0); slab(0.035, -0.48, 0, 0.48, 2.04);
  gb.set(S.METAL, [0.72, 0.73, 0.74], 0); slab(0.075, -0.36, 0.98, 0.36, 1.04);
  gb.set(S.GLOW, [0.3, 0.9, 0.5], 0); slab(0.05, -0.18, 2.18, 0.18, 2.3);
  out.lights.push({ x: X - 0.4, z: dz, y: PIT + 2.25, R: 3.5, I: 0.55, c: [0.75, 1, 0.82] });
  void r;
}

function shaft(ctx: Ctx, r: Room) {
  const { gb, out, plan } = ctx;
  const lob = plan.rooms.find((q) => q.kind === "lobby")!;
  [2.5, 5.8].forEach((dx, i) => {
    const cx = lob.X0 + dx, car = { X0: cx - 0.85, X1: cx + 0.85, Z0: r.Z0, Z1: r.Z1 };
    const front = r.open[1].filter((o) => o.ref === i);
    gb.set(S.METAL, [0.66, 0.67, 0.68], 1);
    faceGrid(gb, car, 3, [], { top: 2.4, surf: S.METAL, col: [0.66, 0.67, 0.68], param: 1 });
    faceGrid(gb, car, 0, [], { top: 2.4, surf: S.METAL, col: [0.66, 0.67, 0.68], param: 1 });
    faceGrid(gb, car, 2, [], { top: 2.4, surf: S.METAL, col: [0.66, 0.67, 0.68], param: 1 });
    faceGrid(gb, car, 1, front, { top: 2.4, surf: S.METAL, col: [0.66, 0.67, 0.68], param: 1 });
    gb.set(S.TILE, [0.5, 0.48, 0.45], 0);
    gb.quad([car.X0, 0, car.Z0], [car.X1, 0, car.Z0], [car.X1, 0, car.Z1], [car.X0, 0, car.Z1], [0, 1, 0]);
    gb.set(S.CEIL, [0.8, 0.8, 0.78], 0);
    gb.quad([car.X0, 2.4, car.Z0], [car.X1, 2.4, car.Z0], [car.X1, 2.4, car.Z1], [car.X0, 2.4, car.Z1], [0, -1, 0]);
    gb.set(S.GLOW, [1, 0.97, 0.88], 0);
    gb.quad([car.X0 + 0.3, 2.394, car.Z0 + 0.25], [car.X1 - 0.3, 2.394, car.Z0 + 0.25], [car.X1 - 0.3, 2.394, car.Z1 - 0.25], [car.X0 + 0.3, 2.394, car.Z1 - 0.25], [0, -1, 0]);
    gb.set(S.METAL, [0.5, 0.5, 0.5], 0);
    gb.box(car.X0 + 0.05, 0.88, car.Z0, car.X1 - 0.05, 0.93, car.Z0 + 0.05, F_ALL & ~F_NZ);
    out.props.push({ name: "rail", b: [car.X0 + 0.05, 0.88, car.Z0, car.X1 - 0.05, 0.93, car.Z0 + 0.05], sup: "wall", plane: car.Z0, axis: 1 });
    out.lights.push({ x: cx, z: (car.Z0 + car.Z1) / 2, y: 2.4, R: 3, I: 0.6, c: [1, 0.96, 0.85] });
    out.cols.push({ x0: car.X0 - 0.2, z0: r.Z0 - 0.1, x1: car.X0, z1: r.Z1 + 0.1, h: CEIL }, { x0: car.X1, z0: r.Z0 - 0.1, x1: car.X1 + 0.2, z1: r.Z1 + 0.1, h: CEIL }, { x0: car.X0, z0: r.Z0 - 0.2, x1: car.X1, z1: r.Z0, h: CEIL });
    out.carCols.push({ id: `${plan.bi},${plan.bj},car${i}`, box: { x0: cx - 0.55, z0: r.Z1 - 0.1, x1: cx + 0.55, z1: r.Z1 + 0.12, h: CEIL } });
    const L = r.Z1 + HW;
    for (const dir of [-1, 1]) {
      const g2 = new GB(); g2.set(S.METAL, [0.7, 0.71, 0.72], 2);
      const x0 = dir < 0 ? -0.52 : 0, x1 = dir < 0 ? 0 : 0.52;
      g2.box(x0, 0, -0.02, x1, 2.07, 0.02);
      out.dyn.push({ kind: "elev", id: `${plan.bi},${plan.bj},car${i}`, gb: g2, px: cx, py: 0, pz: L, data: { dir } });
    }
    liner(ctx, 0, L, cx - 0.55, cx + 0.55, 2.1, S.METAL, [0.7, 0.71, 0.72], 0.03, false);
  });
  void r;
}

function liner(ctx: Ctx, axis: 0 | 1, L: number, a: number, b: number, h: number, surf: number, col: V3, th = 0.035, casing = true) {
  const { gb } = ctx;
  gb.set(surf, col, 0);
  const P = casing ? HW + 0.005 : HW;
  const bx = (t0: number, y0: number, t1: number, y1: number, omit: number) => {
    if (axis === 0) gb.box(t0, y0, L - P, t1, y1, L + P, F_ALL & ~omit); else gb.box(L - P, y0, t0, L + P, y1, t1, F_ALL & ~omit);
  };
  const tN = axis === 0 ? F_NX : F_NZ, tP = axis === 0 ? F_PX : F_PZ;
  bx(a, 0, a + th, h, tN | F_NY); bx(b - th, 0, b, h, tP | F_NY);
  bx(a + th, h - th, b - th, h, tN | tP | F_PY);
}

function doorParts(ctx: Ctx, d: Door) {
  const { gb, out } = ctx;
  const a = d.c - DOOR_W / 2, b = d.c + DOOR_W / 2;
  const trimCol: V3 = [0.78, 0.78, 0.74];
  liner(ctx, d.axis, d.L, a, b, DOOR_H, S.TRIM, trimCol, 0.03, true);
  gb.set(S.METAL, [0.55, 0.55, 0.55], 0);
  if (d.axis === 0) gb.quad([a + 0.03, 0, d.L - HW], [b - 0.03, 0, d.L - HW], [b - 0.03, 0, d.L + HW], [a + 0.03, 0, d.L + HW], [0, 1, 0]);
  else gb.quad([d.L - HW, 0, a + 0.03], [d.L + HW, 0, a + 0.03], [d.L + HW, 0, b - 0.03], [d.L - HW, 0, b - 0.03], [0, 1, 0]);
  const g2 = new GB();
  const cols: V3[] = [[0.62, 0.5, 0.36], [0.72, 0.73, 0.72], [0.36, 0.26, 0.2], [0.9, 0.9, 0.87]];
  g2.set(S.DOOR, cols[d.leafColor], d.leafColor);
  g2.box(-0.006, 0, -0.02, 0.906, 2.108, 0.02);
  g2.set(S.METAL, [0.7, 0.7, 0.72], 0);
  for (const sg of [-1, 1]) { g2.box(0.76, 0.98, sg * 0.02, 0.8, 1.02, sg * 0.07, F_ALL & ~(sg > 0 ? F_NZ : F_PZ)); g2.box(0.77, 0.94, sg * 0.062, 0.795, 1.06, sg * 0.07 + (sg > 0 ? 0.0 : 0), F_ALL); }
  g2.set(S.METAL, [0.45, 0.45, 0.47], 0); g2.box(0.3, 2.09, -0.0, 0.85, 2.13 - 0.0, 0.05, F_ALL & ~F_PY);
  const hingeT = d.c + d.hinge * 0.45;
  out.dyn.push({ kind: "door", id: d.id, gb: g2, px: d.axis === 0 ? hingeT : d.L, py: 0, pz: d.axis === 0 ? d.L : hingeT, data: { axis: d.axis, hinge: d.hinge, swing: d.swing } });
  if (d.kind === "exit") {
    const g3 = new GB(); g3.set(S.WALL, [0.85, 0.85, 0.81], 0.2);
    if (d.axis === 0) g3.box(a + 0.03, 0, d.L - HW, b - 0.03, DOOR_H - 0.03, d.L + HW, F_PZ | F_NZ);
    else g3.box(d.L - HW, 0, a + 0.03, d.L + HW, DOOR_H - 0.03, b - 0.03, F_PX | F_NX);
    out.dyn.push({ kind: "plug", id: d.id, gb: g3, px: 0, py: 0, pz: 0, data: {} });
  }
  const box: Box = d.axis === 0 ? { x0: a + 0.03, z0: d.L - HW, x1: b - 0.03, z1: d.L + HW, h: CEIL } : { x0: d.L - HW, z0: a + 0.03, x1: d.L + HW, z1: b - 0.03, h: CEIL };
  out.doorBlocks.push({ id: d.id, box });
}

function windowParts(ctx: Ctx, w: import("./world").Win) {
  const { gb, out, plan } = ctx;
  const ax = w.axis, L = w.L, th = 0.04;
  const bx = (t0: number, y0: number, t1: number, y1: number, d0: number, d1: number, omit = 0) => {
    if (ax === 0) gb.box(t0, y0, L + d0, t1, y1, L + d1, F_ALL & ~omit); else gb.box(L + d0, y0, t0, L + d1, y1, t1, F_ALL & ~omit);
  };
  const tN = ax === 0 ? F_NX : F_NZ, tP = ax === 0 ? F_PX : F_PZ;
  gb.set(S.METAL, [0.78, 0.78, 0.76], 1);
  bx(w.a, w.sill, w.a + th, w.head, -HW, HW, tN); bx(w.b - th, w.sill, w.b, w.head, -HW, HW, tP);
  bx(w.a + th, w.head - th, w.b - th, w.head, -HW, HW, tN | tP | F_PY);
  bx(w.a + th, w.sill, w.b - th, w.sill + th, -HW, HW, tN | tP | F_NY);
  gb.set(S.TRIM, [0.85, 0.85, 0.82], 0);
  for (const sg of [-1, 1]) {
    const d0 = sg > 0 ? HW : -HW - 0.05, d1 = sg > 0 ? HW + 0.05 : -HW;
    bx(w.a - 0.04, w.sill, w.b + 0.04, w.sill + 0.03, d0, d1, sg > 0 ? (ax === 0 ? F_NZ : F_NX) : (ax === 0 ? F_PZ : F_PX));
    out.props.push({ name: "ledge", b: ax === 0 ? [w.a - 0.04, w.sill, L + d0, w.b + 0.04, w.sill + 0.03, L + d1] : [L + d0, w.sill, w.a - 0.04, L + d1, w.sill + 0.03, w.b + 0.04], sup: "wall", plane: L + sg * HW, axis: ax === 0 ? 1 : 0 });
  }
  const ya = w.sill + th, yb = w.head - th, xa = w.a + th, xb = w.b - th;
  if (w.kind !== 3) {
    gb.set(S.BLACKOUT, [0.02, 0.02, 0.025], w.kind === 2 ? 0 : w.kind);
    bx(xa, ya, xb, yb, -0.01, 0.01);
    gb.set(S.METAL, [0.78, 0.78, 0.76], 1);
    const mid = (xa + xb) / 2; bx(mid - 0.02, ya, mid + 0.02, yb, -0.035, 0.035);
    if (w.kind === 2) {
      gb.set(S.WOOD, [0.5, 0.4, 0.28], 3);
      const sg = w.boardSide, d0 = sg > 0 ? HW : -HW - 0.022, d1 = sg > 0 ? HW + 0.022 : -HW, n = 6;
      for (let k = 0; k < n; k++) {
        const y0 = w.sill - 0.05 + k * ((w.head - w.sill + 0.1) / n), y1 = y0 + (w.head - w.sill + 0.1) / n - 0.03;
        const jitter = hash01(ctx.world.seed, k, Math.round(w.a * 10)) * 0.04;
        const t0 = w.a - 0.1 + jitter, t1 = w.b + 0.1 - hash01(ctx.world.seed, k + 9, Math.round(w.b * 10)) * 0.04;
        bx(t0, y0, t1, y1, d0, d1, sg > 0 ? (ax === 0 ? F_NZ : F_NX) : (ax === 0 ? F_PZ : F_PX));
        out.props.push({ name: "board", b: ax === 0 ? [t0, y0, L + d0, t1, y1, L + d1] : [L + d0, y0, t0, L + d1, y1, t1], sup: "wall", plane: L + sg * HW, axis: ax === 0 ? 1 : 0 });
      }
    }
  } else {
    const mid = (w.a + w.b) / 2, sg = w.boardSide;
    const nx = ax === 1 ? sg : 0, nz = ax === 0 ? sg : 0, tx = ax === 0 ? 1 : 0, tz = ax === 0 ? 0 : 1;
    const px = ax === 1 ? L : mid, pz = ax === 0 ? L : mid;
    out.traps.push({ id: w.id, x: px, z: pz, y: (w.sill + w.head) / 2, nx, nz, tx, tz, w: xb - xa, h: yb - ya, variant: w.trap!.variant, seed: w.trap!.seed });
    out.lights.push({ x: px + nx * 1.2, z: pz + nz * 1.2, y: 1.5, R: 4, I: 0.55, c: [0.62, 0.8, 1.0] });
    gb.set(S.METAL, [0.78, 0.78, 0.76], 1);
    const m2 = (xa + xb) / 2; bx(m2 - 0.02, ya, m2 + 0.02, yb, -0.035, 0.035);
  }
  void plan;
}

function wallColliders(ctx: Ctx) {
  const { out, plan } = ctx;
  for (const r of plan.rooms) {
    if (r.kind === "shaft") continue;
    for (let s = 0; s < 4; s++) {
      const { plane, t0, t1, n } = sideInfo(r, s);
      const cuts = r.open[s].filter((p) => p.kind !== "win").sort((a, b) => a.a - b.a);
      let cur = t0; const segs: [number, number][] = [];
      for (const c of cuts) { if (c.a > cur) segs.push([cur, c.a + (c.kind === "door" ? 0.03 : 0.03)]); cur = Math.max(cur, c.b - 0.03); }
      if (cur < t1) segs.push([cur, t1]);
      for (const [a, b] of segs) {
        const p0 = plane, p1 = plane - (s === 0 || s === 1 ? -1 : 1) * 0; void p1;
        const out0 = (s === 0 ? n[0] : s === 2 ? n[0] : 0), out1 = s === 1 ? n[2] : s === 3 ? n[2] : 0;
        if (s === 0 || s === 2) out.cols.push({ x0: Math.min(p0, p0 - out0 * 0.12), x1: Math.max(p0, p0 - out0 * 0.12), z0: a - (a === t0 ? HW : 0), z1: b + (b === t1 ? HW : 0), h: CEIL });
        else out.cols.push({ z0: Math.min(p0, p0 - out1 * 0.12), z1: Math.max(p0, p0 - out1 * 0.12), x0: a - (a === t0 ? HW : 0), x1: b + (b === t1 ? HW : 0), h: CEIL });
      }
    }
  }
}
export { F_NY as _f };
