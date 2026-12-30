import { CH, RADIUS, seedFromString } from "./core";
import { Grid, audit, buildChunk, type ABox, type AQuad, type ChunkMesh } from "./mesher";
import { S, SLOT, World, fx, fz, type Lot } from "./world";

interface Counts { floating: number; clipping: number; zfight: number; trapped: number; items: number; doors: number; spawn: number; exits: number; determinism: number }
const zero = (): Counts => ({ floating: 0, clipping: 0, zfight: 0, trapped: 0, items: 0, doors: 0, spawn: 0, exits: 0, determinism: 0 });
const detail: string[] = [];
const seen = new Map<string, number>();
const note = (kind: string, msg: string) => { const key = kind + msg.split("#")[0].replace(/[0-9.,:-]+/g, "").slice(0, 34); const n = seen.get(key) ?? 0; seen.set(key, n + 1); if (n < 2) detail.push(kind + ": " + msg); };
const fmt = (b: ABox) => `${b.name}#${b.obj} [${b.x0.toFixed(2)},${b.y0.toFixed(2)},${b.z0.toFixed(2)}]-[${b.x1.toFixed(2)},${b.y1.toFixed(2)},${b.z1.toFixed(2)}] ${b.group}`;

function hashGrid<T>(list: T[], box: (t: T) => [number, number, number, number], cell: number) {
  const m = new Map<string, number[]>();
  list.forEach((t, n) => {
    const [a, b, c, d] = box(t);
    for (let i = Math.floor(a / cell); i <= Math.floor(c / cell); i++) for (let j = Math.floor(b / cell); j <= Math.floor(d / cell); j++) (m.get(i + "," + j) ?? m.set(i + "," + j, []).get(i + "," + j)!).push(n);
  });
  return m;
}

export function floating(w: World, boxes: ABox[]) {
  const grid = hashGrid(boxes, (b) => [b.x0 - 0.01, b.z0 - 0.01, b.x1 + 0.01, b.z1 + 0.01], 2);
  const ok = new Uint8Array(boxes.length), stack: number[] = [];
  boxes.forEach((b, i) => {
    const h = Math.max(w.height((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2), w.height(b.x0, b.z0), w.height(b.x1, b.z1));
    if (b.kind === "ground" || b.y0 <= h + 0.06) { ok[i] = 1; stack.push(i); }
  });
  const G = 0.0101;
  while (stack.length) {
    const i = stack.pop()!, a = boxes[i];
    if (a.kind === "ground") continue;
    for (let x = Math.floor(a.x0 / 2); x <= Math.floor(a.x1 / 2); x++) for (let z = Math.floor(a.z0 / 2); z <= Math.floor(a.z1 / 2); z++)
      for (const j of grid.get(x + "," + z) ?? []) {
        const b = boxes[j];
        if (ok[j] || b.x0 > a.x1 + G || b.x1 < a.x0 - G || b.y0 > a.y1 + G || b.y1 < a.y0 - G || b.z0 > a.z1 + G || b.z1 < a.z0 - G) continue;
        ok[j] = 1; stack.push(j);
      }
  }
  let n = 0;
  boxes.forEach((b, i) => { if (!ok[i]) { n++; note("floating", fmt(b)); } });
  return n;
}

export function clipping(boxes: ABox[]) {
  const list = boxes.filter((b) => b.kind !== "ground" && b.kind !== "decal");
  const grid = hashGrid(list, (b) => [b.x0, b.z0, b.x1, b.z1], 2);
  const done = new Set<number>();
  let n = 0;
  for (const cell of grid.values()) for (let a = 0; a < cell.length; a++) for (let c = a + 1; c < cell.length; c++) {
    const i = cell[a], j = cell[c], p = list[i], q = list[j];
    if (p.obj === q.obj || (p.kind === "struct" && q.kind === "struct" && p.group === q.group)) continue;
    const [pg, pk] = p.group.split(":"), [qg, qk] = q.group.split(":");
    if ((pg === "clipped" && qg === "h" && pk === qk) || (qg === "clipped" && pg === "h" && pk === qk)) continue;
    if (Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0) > 0.015 && Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0) > 0.015 && Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0) > 0.015) {
      const key = i < j ? i * 1e6 + j : j * 1e6 + i;
      if (!done.has(key)) { done.add(key); n++; note("clipping", fmt(p) + " x " + fmt(q)); }
    }
  }
  return n;
}

export function zfighting(quads: AQuad[]) {
  const buckets = new Map<string, number[]>();
  quads.forEach((q, i) => {
    if (q.m === "litter" || q.m === "tuft" || q.m === "crop") return;
    const c = Math.round(q.c / 0.004);
    for (let x = Math.floor(q.lo[0] / 3); x <= Math.floor(q.hi[0] / 3); x++) for (let y = Math.floor(q.lo[1] / 3); y <= Math.floor(q.hi[1] / 3); y++) {
      const k = `${q.ax}|${q.sg}|${c}|${x}|${y}`;
      (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(i);
    }
  });
  const done = new Set<string>();
  let n = 0;
  for (const [k, list] of buckets) {
    const [ax, sg, c, x, y] = k.split("|").map(Number);
    const others = buckets.get(`${ax}|${sg}|${c + 1}|${x}|${y}`) ?? [];
    for (let a = 0; a < list.length; a++) for (const j of [...list.slice(a + 1), ...others]) {
      const A = quads[list[a]], B = quads[j];
      if (Math.abs(A.c - B.c) >= 0.004) continue;
      if (Math.min(A.hi[0], B.hi[0]) - Math.max(A.lo[0], B.lo[0]) > 0.004 && Math.min(A.hi[1], B.hi[1]) - Math.max(A.lo[1], B.lo[1]) > 0.004) {
        const id = Math.min(list[a], j) + ":" + Math.max(list[a], j);
        if (!done.has(id)) { done.add(id); n++; note("zfight", `ax${ax} ${sg} c=${A.c.toFixed(3)} ${A.m}#${A.obj} ${A.g} / ${B.m}#${B.obj} ${B.g} at ${A.lo.map((v) => v.toFixed(2))} ${A.hi.map((v) => v.toFixed(2))} | ${B.lo.map((v) => v.toFixed(2))}`); }
      }
    }
  }
  return n;
}

function walkHouse(w: World, grid: Grid, lot: Lot, meshes: ChunkMesh[], counts: Counts) {
  const h = lot.house!, P = h.plan, door = P.doors.find((d) => d.kind === "front")!;
  const G = 0.14, sx = fx(h.frame, door.at, -0.8), sz = fz(h.frame, door.at, -0.8);
  const start = grid.floor(sx, sz, h.frame.y + 0.45, w.height(sx, sz)).y;
  if (grid.blocked(sx, start, sz, 1.75, RADIUS)) { counts.trapped++; note("trapped", `doorstep blocked ${lot.key} ${lot.type}`); return; }
  const seenCells = new Set<string>(), stack: [number, number, number][] = [[0, 0, start]], reach: [number, number, number][] = [];
  while (stack.length) {
    const [i, j, y] = stack.pop()!;
    const x = sx + i * G, z = sz + j * G;
    reach.push([x, y, z]);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + a * G, nz = z + b * G;
      const du = (nx - h.frame.ox) * h.frame.xx + (nz - h.frame.oz) * h.frame.xz, dv = (nx - h.frame.ox) * h.frame.zx + (nz - h.frame.oz) * h.frame.zz;
      if (du < -1.2 || du > P.W + 1.2 || dv < -1.3 || dv > P.D + 0.6) continue;
      const ny = grid.floor(nx, nz, y, w.height(nx, nz)).y;
      const key = `${i + a},${j + b},${Math.round(ny * 2.5)}`;
      if (seenCells.has(key) || grid.blocked(nx, ny, nz, 1.75, RADIUS) || (ny < y - 0.5)) continue;
      seenCells.add(key); stack.push([i + a, j + b, ny]);
    }
    if (reach.length > 200000) break;
  }
  P.rooms.forEach((r) => {
    if (r.k === "landing") return;
    const y = h.frame.y + 0.3 + r.f * 2.75;
    const inside = reach.some(([x, ry, z]) => { const dx = x - h.frame.ox, dz = z - h.frame.oz, u = dx * h.frame.xx + dz * h.frame.xz, v = dx * h.frame.zx + dz * h.frame.zz; return Math.abs(ry - y) < 0.3 && u > r.u0 && u < r.u1 && v > r.v0 && v < r.v1; });
    if (!inside) { counts.trapped++; note("trapped", `${lot.key} ${lot.type} ${P.name} room ${r.k} floor ${r.f} unreachable; highest reached ${Math.max(...reach.map((q) => q[1])).toFixed(2)}; furniture ${h.furn.filter((q) => q.f === r.f).map((q) => q.prop + "@" + q.rect.map((v) => v.toFixed(1))).join(" ")}`); }
  });
  for (const m of meshes) for (const it of m.items) {
    if (!it.id.startsWith(lot.key + ":")) continue;
    const ok = reach.some(([x, y, z]) => Math.hypot(x - it.x, z - it.z) < 2.0 && it.y - y > -0.2 && it.y - y < 2 && grid.sight(x, y + 1.6, z, it.x, it.y + 0.08, it.z, true));
    if (!ok) { counts.items++; const near = reach.filter((q) => Math.abs(q[1] + 0.9 - it.y) < 1.2).map((q) => [Math.hypot(q[0] - it.x, q[2] - it.z), q] as const).sort((a, b) => a[0] - b[0])[0]; note("items", `${it.id} ${P.name} ${lot.type} furn ${h.furn.map((q) => q.prop + "@" + q.f + ":" + q.rect.map((v) => v.toFixed(2))).join(" ")} local ${[(it.x - h.frame.ox) * h.frame.xx + (it.z - h.frame.oz) * h.frame.xz, (it.x - h.frame.ox) * h.frame.zx + (it.z - h.frame.oz) * h.frame.zz].map((v) => v.toFixed(2))} at ${it.x.toFixed(2)},${it.y.toFixed(2)},${it.z.toFixed(2)} nearest ${near?.[0].toFixed(2)} ${near?.[1].map((v) => v.toFixed(2))}`); }
  }
  for (const q of h.wardrobes) if (grid.blocked(q.outX, q.y, q.outZ, 1.75, RADIUS * 0.9)) { counts.trapped++; note("trapped", `wardrobe exit blocked ${lot.key}`); }
}

function seedRun(seed: number, total: Counts, stats: Record<string, number>) {
  const w = new World(seed), grid = new Grid();
  const keys = new Set<string>();
  for (let cx = -2; cx <= 1; cx++) for (let cz = -2; cz <= 2; cz++) keys.add(cx + "," + cz);
  for (const e of w.exits) { const cx = Math.floor(e.x / CH), cz = Math.floor(e.z / CH); for (let a = -1; a <= 0; a++) keys.add(cx + a + "," + cz); }
  let hill = false, clip = false;
  for (let r = 6; r < 40 && !(hill && clip); r++) for (let i = -r; i <= r && !(hill && clip); i += 1) for (const k of [-r * 3, r * 3]) for (const s of [-1, 1]) {
    const l = w.lot(i, k, s);
    if (l?.house && ((l.type === "hill" && !hill) || (l.type === "clipped" && !clip))) {
      if (l.type === "hill") hill = true; else { clip = true; stats.clippedMinDist = Math.min(stats.clippedMinDist ?? 1e9, Math.hypot(i * S, k * SLOT)); }
      keys.add(Math.floor((l.xf + s * 12) / CH) + "," + Math.floor(l.zc / CH));
    }
  }
  audit.quads = [];
  const meshes: ChunkMesh[] = [], boxes: ABox[] = [], quadsAll: AQuad[] = [];
  let base = 0;
  for (const k of keys) {
    const [cx, cz] = k.split(",").map(Number);
    audit.quads = [];
    const m = buildChunk(w, cx, cz);
    base += 100000;
    for (const q of audit.quads!) { q.obj += base; quadsAll.push(q); }
    for (const b of m.audit) { if (b.obj >= 0) b.obj += base; boxes.push(b); }
    meshes.push(m); grid.add(k, m.solids, m.walks);
  }
  audit.quads = null;
  total.floating += floating(w, boxes);
  total.clipping += clipping(boxes);
  total.zfight += zfighting(quadsAll);
  for (const k of keys) {
    const [cx, cz] = k.split(",").map(Number);
    for (const l of w.chunk(cx, cz).lots) if (l.house) { walkHouse(w, grid, l, meshes, total); stats.houses = (stats.houses ?? 0) + 1; stats[l.type] = (stats[l.type] ?? 0) + 1; }
  }
  for (const m of meshes) for (const d of m.doors) {
    stats.doors = (stats.doors ?? 0) + 1;
    for (const t of [0.25, 0.5, 0.85]) {
      const x = d.hx + d.ix * d.w * t + d.ax * 0.05, z = d.hz + d.iz * d.w * t + d.az * 0.05;
      if (grid.blocked(x, d.y, z, 2, 0.03)) { total.doors++; note("doors", d.id); break; }
    }
  }
  stats.items = (stats.items ?? 0) + meshes.reduce((n, m) => n + m.items.length, 0);
  if (grid.blocked(w.X(0, 0), 0, 0, 1.75, RADIUS)) { total.spawn++; note("spawn", "arrival"); }
  const front = w.lot(0, 1, 1)?.house;
  if (!front) { total.spawn++; note("spawn", "no arrival house"); }
  else { const d = front.plan.doors[0], x = fx(front.frame, d.at, -1.1), z = fz(front.frame, d.at, -1.1); if (grid.blocked(x, grid.floor(x, z, 0.45, 0).y, z, 1.75, RADIUS)) { total.spawn++; note("spawn", "doorstep"); } }
  for (let z = -90; z < 130; z += 0.5) if (grid.blocked(w.X(0, z), 0, z, 1.75, RADIUS)) { total.spawn++; note("spawn", "lane blocked at " + z); break; }
  if (w.exits.length !== 5) { total.exits++; note("exits", "only " + w.exits.length); }
  for (const e of w.exits) {
    const d = Math.hypot(e.x, e.z);
    if (d < 140 || d > 360 || w.exits.some((o) => o !== e && Math.hypot(o.x - e.x, o.z - e.z) < 180)) { total.exits++; note("exits", `${e.to} at ${d.toFixed(0)} m`); }
    const i = Math.round(e.x / S), sx = w.X(i, e.z), G = 0.3;
    const stack = [[0, 0]], vis = new Set(["0,0"]);
    let found = false;
    while (stack.length && !found && vis.size < 60000) {
      const [a, b] = stack.shift()!, x = sx + a * G, z = e.z + b * G;
      if (Math.hypot(x - e.x, z - e.z) < (e.to === 283 ? 3.6 : 1.3)) found = true;
      for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = a + p + "," + (b + q), nx = x + p * G, nz = z + q * G;
        if (!vis.has(k) && Math.abs(nx - e.x) < 70 && Math.abs(nz - e.z) < 30 && !grid.blocked(nx, grid.floor(nx, nz, 0.4, 0).y, nz, 1.75, RADIUS)) { vis.add(k); stack.push([a + p, b + q]); }
      }
    }
    if (!found) { total.exits++; note("exits", `${e.to} not reachable from lane (${e.x.toFixed(1)},${e.z.toFixed(1)})`); }
  }
  const w2 = new World(seed);
  for (const k of ["0,0", "-1,1"]) {
    const [cx, cz] = k.split(",").map(Number), a = buildChunk(w, cx, cz), b = buildChunk(w2, cx, cz);
    if (JSON.stringify([a.solids.length, a.items]) !== JSON.stringify([b.solids.length, b.items])) { total.determinism++; note("determinism", k); }
  }
}

const SEEDS = Number(process.argv[2] ?? 20);
const total = zero(), stats: Record<string, number> = {};
const t0 = Date.now();
for (let n = 0; n < SEEDS; n++) seedRun(seedFromString((n === 0 ? "test" : "audit" + n) + "-9"), total, stats);
console.log(detail.join("\n")); console.log([...seen].map(([k, v]) => k + " = " + v).join("\n"));
console.log(`seeds ${SEEDS} in ${((Date.now() - t0) / 1000).toFixed(0)}s`, JSON.stringify(stats));
console.log("counts", JSON.stringify(total));

const w = new World(1);
const box = (x0: number, y0: number, x1: number, y1: number, obj: number): ABox => ({ x0, y0, z0: 0, x1, y1, z1: 1, obj, kind: "prop", name: "plant", group: "p" });
const planted = {
  floating: floating(w, [box(0, 0, 1, 1, 1), box(0, 1.05, 1, 2, 2)]),
  clipping: clipping([box(0, 0, 1, 1, 1), box(0.5, 0, 1.5, 1, 2)]),
  zfight: zfighting([0, 1].map((i): AQuad => ({ ax: 1, sg: 1, c: 0.5, lo: [i * 0.5, 0], hi: [i * 0.5 + 1, 1], obj: i, m: "plant", g: "", layer: "" }))),
  trapped: (() => { const g = new Grid(); g.add("a", [{ x0: -1, y0: 0, z0: -1, x1: 1, y1: 2, z1: 1 }], []); return g.blocked(0, 0, 0, 1.75, RADIUS) ? 1 : 0; })(),
};
detail.length = 0;
console.log("planted faults caught", JSON.stringify(planted));
const bad = Object.values(total).some((v) => v > 0) || Object.values(planted).some((v) => v === 0);
console.log(bad ? "AUDIT FAILED" : "AUDIT PASSED");
process.exitCode = bad ? 1 : 0;
