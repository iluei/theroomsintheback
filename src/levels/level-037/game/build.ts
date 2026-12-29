import { placeWindows } from "./windows";
// Turns a room or passage into meshes, a little at a time.
import * as THREE from "three";
import { CELL, RNG, hash32, type V3 } from "./core";
import { Kit } from "./kit";
import { Grid, bake, lightPoint } from "./bake";
import { tileMaterial, type Common } from "./material";
import type { Water } from "./water";
import { type Gen, type Node, HALL, EXIT, JUNCTION } from "./gen";
import { ROOMS } from "./rooms";
import hall from "./hall";
import { windowMeshes } from "./beams";
import { SPOTS } from "./spots";
import { exitRoom, junction } from "./exitrooms";
import { buildTransition } from "./transitions";
import { doorPos, type RoomDef, type Ctx, type Door } from "./room";

export interface Piece {
  key: string; kit: Kit; grid: Grid; group: THREE.Group; water: THREE.Mesh[]; x0: number; z0: number; x1: number; z1: number;
  node?: Node; def?: RoomDef; to?: number; name: string;
}

export function defOf(gen: Gen, n: Node): RoomDef {
  if (n.type === HALL) return hall;
  if (n.type === EXIT) return exitRoom(gen.exitAt(n.i, n.j)!.to);
  if (n.type === JUNCTION) return junction;
  return ROOMS[n.type];
}

export function roomKit(gen: Gen, n: Node, audit = false, windows = true) {
  const def = defOf(gen, n), doors = gen.doors(n);
  const ctx: Ctx = { rng: new RNG(hash32(gen.seed, 707, n.i, n.j)), v: n.variant, doors, hw: def.w / 2, hd: def.d / 2 };
  const kit = new Kit(n.cx, n.cz);
  kit.doorPts = doors.map((d) => { const p = doorPos(ctx, d); return [p.x, p.z]; });
  def.build(kit, ctx);
  if (windows) for (const _ of placeWindows(kit)) { }
  if (audit) capDoors(kit, ctx, doors);
  return { kit, def, ctx, name: def.name };
}
function capDoors(kit: Kit, c: Ctx, doors: Door[]) {
  for (const d of doors) {
    const p = doorPos(c, d), tx = -p.iz * 2, tz = p.ix * 2;
    kit.strip([p.x + tx, p.z + tz], [p.x - tx, p.z - tz], -0.6, 2.8, p.ix, p.iz);
  }
}

export function passageKit(gen: Gen, i: number, j: number, dir: 0 | 1, audit = false) {
  const a = gen.node(i, j), b = gen.node(i + (dir === 0 ? 1 : 0), j + (dir === 1 ? 1 : 0));
  const da = defOf(gen, a), db = defOf(gen, b), p = gen.passage(i, j, dir);
  const mx = (i + 0.5) * CELL, mz = (j + 0.5) * CELL;
  const x0 = dir === 0 ? a.cx + da.w / 2 : mx, x1 = dir === 0 ? b.cx - db.w / 2 : mx;
  const z0 = dir === 1 ? a.cz + da.d / 2 : mz, z1 = dir === 1 ? b.cz - db.d / 2 : mz;
  const amb = (d: RoomDef): V3 => (d.light === "dark" ? [0.11, 0.15, 0.14] : d.light === "warm" ? [0.34, 0.27, 0.18] : d.light === "glow" ? [0.12, 0.19, 0.18] : d.light === "green" ? [0.2, 0.28, 0.24] : [0.34, 0.37, 0.35]);
  const kit = new Kit(x0, z0);
  buildTransition(kit, { x0: 0, z0: 0, x1: x1 - x0, z1: z1 - z0, door: gen.doorType(i, j, dir), type: p.type, shape: p.shape, ambA: amb(da), ambB: amb(db) });
  const len = Math.hypot(x1 - x0, z1 - z0);
  for (let t = 1; t < len; t += 3.5) kit.lamp(((x1 - x0) * t) / len, 2.1, ((z1 - z0) * t) / len, 0.45, 4);
  if (audit) {
    const ex = x1 - x0, ez = z1 - z0, l = Math.hypot(ex, ez), ax = ex / l, az = ez / l;
    for (const [t, s] of [[0, 1], [l, -1]]) kit.strip([ax * t - az * 2, az * t + ax * 2], [ax * t + az * 2, az * t - ax * 2], -0.6, 2.8, ax * s, az * s);
  }
  return { kit, type: p.type, x0, z0, x1, z1 };
}

export function* buildPiece(gen: Gen, key: string, common: Common, water: Water): Generator<void, Piece> {
  const [kind, is, js, ds] = key.split(":"), i = Number(is), j = Number(js);
  let kit: Kit, node: Node | undefined, def: RoomDef | undefined, name = "passage";
  if (kind === "r") { node = gen.node(i, j); const r = roomKit(gen, node, false, false); yield; yield* placeWindows(r.kit); kit = r.kit; def = r.def; name = def.name; }
  else kit = passageKit(gen, i, j, Number(ds) as 0 | 1).kit;
  yield;
  yield;
  const grid = new Grid(kit);
  yield;
  const count = kit.emit.length, col = new Float32Array(count * 3), aw = new Float32Array(count);
  yield* bake(kit, grid, col, aw);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(kit.pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(kit.nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(kit.uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aW", new THREE.BufferAttribute(aw, 1));
  g.setAttribute("aE", new THREE.Float32BufferAttribute(kit.emit, 1));
  g.setIndex(kit.idx); g.computeBoundingSphere(); g.computeBoundingBox();
  const group = new THREE.Group();
  const room = new THREE.Mesh(g, tileMaterial(common, [], kit.mood));
  if (kit.spots.length) room.userData.spots = [...kit.spots].sort((a, b) => b.k - a.k).slice(0, SPOTS);
  group.add(room);
  for (const m of windowMeshes(kit)) group.add(m);
  const meshes: THREE.Mesh[] = [];
  const tint = kit.mood.water ?? [0.045, 0.27, 0.23];
  for (const w of kit.waters) {
    yield;
    const wg = water.geometry(w, (x, z) => kit.floorUnder(x, z, w.y - 0.001));
    const wp = wg.getAttribute("position"), wc = wg.getAttribute("color");
    for (let n = 0; n < wp.count; n++) { wc.setXYZ(n, ...lightPoint(kit, grid, wp.getX(n), w.y + 0.05, wp.getZ(n), 0, 1, 0)); if ((n & 63) === 63) yield; }
    const m = new THREE.Mesh(wg, water.material(tint)); m.layers.set(1); meshes.push(m); group.add(m);
  }
  for (const f of kit.falls) group.add(water.veil([f.a[0] + kit.ox, f.a[1] + kit.oz], [f.b[0] + kit.ox, f.b[1] + kit.oz], f.bot, f.top));
  const b = g.boundingBox!;
  kit.pos = []; kit.nor = []; kit.uv = []; kit.emit = []; kit.idx = [];
  return { key, kit, grid, group, water: meshes, x0: b.min.x, z0: b.min.z, x1: b.max.x, z1: b.max.z, node, def, name };
}
export function disposePiece(p: Piece) {
  p.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  p.group.removeFromParent();
}
