// Automated bug audit (Node, no WebGL): node dist-audit.mjs [seedCount] [radius]
// Counts must all be 0: FLOATING, Z-FIGHT, CLIPPING, HOLES, COLLISION, PICKUPS. Also prints the spawn-guarantee metrics.
import { BM, CEIL, HW, PR, RNG, fdiv } from "./core";
import { World, stairGeom, type Room } from "./world";
import { buildBlockSync, type Built } from "./mesher";

type Tri = { n: [number, number, number]; d: number; a: [number, number, number]; b: [number, number, number]; c: [number, number, number]; area: number; cx: number; cy: number; cz: number; s: number };
const seeds = Number(process.argv[2] ?? 20), RAD = Number(process.argv[3] ?? 5);
const SPEED = 2.3;

function tris(b: Built): Tri[] {
  const p = b.gb.pos, out: Tri[] = [];
  for (let i = 0; i + 8 < p.length; i += 9) {
    const a: [number, number, number] = [p[i], p[i + 1], p[i + 2]], bb: [number, number, number] = [p[i + 3], p[i + 4], p[i + 5]], c: [number, number, number] = [p[i + 6], p[i + 7], p[i + 8]];
    const e1 = [bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const l = Math.hypot(nx, ny, nz); if (l < 1e-12) continue;
    nx /= l; ny /= l; nz /= l;
    out.push({ n: [nx, ny, nz], d: nx * a[0] + ny * a[1] + nz * a[2], a, b: bb, c, s: b.gb.aux[(i / 3) * 2], area: l / 2, cx: (a[0] + bb[0] + c[0]) / 3, cy: (a[1] + bb[1] + c[1]) / 3, cz: (a[2] + bb[2] + c[2]) / 3 });
  }
  return out;
}
function zfight(all: Tri[]): { same: number; opp: number } {
  const groups = new Map<string, Tri[]>();
  for (const t of all) {
    let n = t.n, d = t.d, flip = false;
    if (n[0] < -1e-6 || (Math.abs(n[0]) <= 1e-6 && (n[1] < -1e-6 || (Math.abs(n[1]) <= 1e-6 && n[2] < 0)))) { n = [-n[0], -n[1], -n[2]]; d = -d; flip = true; }
    const key = `${Math.round(n[0] * 1000)},${Math.round(n[1] * 1000)},${Math.round(n[2] * 1000)},${Math.round(d * 4000)}`;
    (t as Tri & { flip?: boolean }).flip = flip;
    let g = groups.get(key); if (!g) { g = []; groups.set(key, g); } g.push(t);
  }
  let same = 0, opp = 0;
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const n = g[0].n, ax = Math.abs(n[0]) > Math.abs(n[1]) && Math.abs(n[0]) > Math.abs(n[2]) ? 0 : Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2;
    const u = ax === 0 ? 1 : 0, v = ax === 2 ? 1 : 2;
    const P = g.map((t) => [[t.a[u], t.a[v]], [t.b[u], t.b[v]], [t.c[u], t.c[v]]] as [number, number][]);
    const cell = new Map<number, number[]>(), CS = 1.0;
    const bb = P.map((p) => [Math.min(p[0][0], p[1][0], p[2][0]), Math.min(p[0][1], p[1][1], p[2][1]), Math.max(p[0][0], p[1][0], p[2][0]), Math.max(p[0][1], p[1][1], p[2][1])]);
    bb.forEach((b, i) => { for (let x = Math.floor(b[0] / CS); x <= Math.floor(b[2] / CS); x++) for (let y = Math.floor(b[1] / CS); y <= Math.floor(b[3] / CS); y++) { const k = x * 100003 + y; let l = cell.get(k); if (!l) { l = []; cell.set(k, l); } l.push(i); } });
    for (const [k, l] of cell) {
      if (l.length < 2) continue;
      const cx = Math.round((k - ((k % 100003) + 100003) % 100003) / 100003), cy = (((k % 100003) + 100003) % 100003 > 50000 ? ((k % 100003) + 100003) % 100003 - 100003 : ((k % 100003) + 100003) % 100003);
      void cx; void cy;
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
        const A = l[i], B = l[j], a = bb[A], b = bb[B];
        if (a[0] >= b[2] - 1e-4 || b[0] >= a[2] - 1e-4 || a[1] >= b[3] - 1e-4 || b[1] >= a[3] - 1e-4) continue;
        const mx = Math.max(a[0], b[0]), my = Math.max(a[1], b[1]);
        if (Math.floor(mx / CS) * 100003 + Math.floor(my / CS) !== k) continue;
        if (overlap2(P[A], P[B])) { if (process.env.DBG && dbg.length < 4000) dbg.push(`s${g[A].s}/${g[B].s} ${(g[A] as Tri & { flip?: boolean }).flip === (g[B] as Tri & { flip?: boolean }).flip ? "SAME" : "OPP"} n=${g[A].n.map((v) => v.toFixed(2))} d=${g[A].d.toFixed(3)} A=${JSON.stringify(g[A].a.map((v)=>+v.toFixed(3)))}${JSON.stringify(g[A].b.map((v)=>+v.toFixed(3)))}${JSON.stringify(g[A].c.map((v)=>+v.toFixed(3)))} B=${JSON.stringify(g[B].a.map((v)=>+v.toFixed(3)))}${JSON.stringify(g[B].b.map((v)=>+v.toFixed(3)))}${JSON.stringify(g[B].c.map((v)=>+v.toFixed(3)))} at (${g[A].cx.toFixed(2)},${g[A].cy.toFixed(2)},${g[A].cz.toFixed(2)}) vs (${g[B].cx.toFixed(2)},${g[B].cy.toFixed(2)},${g[B].cz.toFixed(2)}) a=${g[A].area.toFixed(3)} b=${g[B].area.toFixed(3)}`); if ((g[A] as Tri & { flip?: boolean }).flip === (g[B] as Tri & { flip?: boolean }).flip) same++; else opp++; }
      }
    }
  }
  return { same, opp };
}
const dbg: string[] = [];
function overlap2(A: [number, number][], B: [number, number][]): boolean {
  const eps = 2e-4;
  for (const T of [A, B]) for (let i = 0; i < 3; i++) {
    const p = T[i], q = T[(i + 1) % 3], ax = -(q[1] - p[1]), ay = q[0] - p[0], l = Math.hypot(ax, ay); if (l < 1e-12) return false;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const s of A) { const d = (s[0] * ax + s[1] * ay) / l; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
    for (const s of B) { const d = (s[0] * ax + s[1] * ay) / l; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
    if (a1 <= b0 + eps || b1 <= a0 + eps) return false;
  }
  return true;
}

interface Res { float: number; z: number; zOpp: number; clip: number; holes: number; coll: number; pick: number; notes: string[]; m: Record<string, number> }

function auditSeed(seed: number): Res {
  const w = new World(seed), res: Res = { float: 0, z: 0, zOpp: 0, clip: 0, holes: 0, coll: 0, pick: 0, notes: [], m: {} };
  const builts = new Map<string, Built>();
  for (let bj = -RAD; bj <= RAD; bj++) for (let bi = -RAD; bi <= RAD; bi++) builts.set(bi + "," + bj, buildBlockSync(w, bi, bj));
  for (const b of builts.values()) {
    const plan = w.plan(b.bi, b.bj);
    for (const p of b.props) {
      const [x0, y0, z0, x1, y1, z1] = p.b;
      if (p.sup === "floor") { if (Math.abs(y0) > 0.01) { res.float++; res.notes.push(`float ${p.name} y0=${y0}`); } }
      else if (p.sup === "ceil") { if (Math.abs(y1 - CEIL) > 0.01) res.float++; }
      else if (p.sup === "wall") {
        const lo = p.axis === 0 ? x0 : z0, hi = p.axis === 0 ? x1 : z1;
        if (Math.abs(lo - p.plane!) > 0.01 && Math.abs(hi - p.plane!) > 0.01) { res.float++; res.notes.push(`wall-float ${p.name} plane ${p.plane} [${lo},${hi}]`); }
      } else if (p.sup === "top") {
        const ok = b.props.some((q) => q !== p && Math.abs(q.b[4] - y0) < 0.011 && q.b[0] < x1 && q.b[3] > x0 && q.b[2] < z1 && q.b[5] > z0 && q.b[1] < y0 - 0.001);
        if (!ok) { res.float++; res.notes.push(`top-float ${p.name} y0=${y0}`); }
      }
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, room = plan.rooms.find((r) => cx >= r.X0 - 0.02 && cx <= r.X1 + 0.02 && cz >= r.Z0 - 0.02 && cz <= r.Z1 + 0.02);
      if (!room) { res.clip++; res.notes.push(`no room for ${p.name}`); continue; }
      if (x0 < room.X0 - 0.012 || x1 > room.X1 + 0.012 || z0 < room.Z0 - 0.012 || z1 > room.Z1 + 0.012) { res.clip++; res.notes.push(`prop ${p.name} leaves room`); }
      const thin = Math.min(x1 - x0, z1 - z0) < 0.03 || ["switch", "outlet", "sign", "exit", "indicator", "callplate", "lamp", "ledge", "board", "mould", "mirror", "rail", "whiteboard"].includes(p.name);
      if (!thin && y0 < 1.9 && room.reserve.some((q) => x1 > q.x0 + 0.02 && x0 < q.x1 - 0.02 && z1 > q.z0 + 0.02 && z0 < q.z1 - 0.02)) { res.clip++; res.notes.push(`prop ${p.name} in door zone`); }
      for (const q of b.props) {
        if (q === p || q.name === p.name && q.sup === "wall") continue;
        if (["lamp", "column", "post", "ledge", "board", "mirror", "sign", "outlet", "switch", "mould", "exit", "indicator", "callplate", "rail", "whiteboard", "partition", "cups", "cup", "box", "shelfboard"].includes(p.name) || ["lamp", "column", "post", "ledge", "board", "mirror", "sign", "outlet", "switch", "mould", "exit", "indicator", "callplate", "rail", "whiteboard", "partition", "cups", "cup", "box", "shelfboard"].includes(q.name)) continue;
        const e = 0.012;
        if (x0 + e < q.b[3] && x1 - e > q.b[0] && z0 + e < q.b[5] && z1 - e > q.b[2] && y0 + e < q.b[4] && y1 - e > q.b[1]) { res.clip++; res.notes.push(`overlap ${p.name} / ${q.name}`); }
      }
    }
    for (const it of b.items) {
      const ok = b.props.some((q) => Math.abs(q.b[4] - it.sup) < 0.011 && q.b[0] <= it.x + 0.02 && q.b[3] >= it.x - 0.02 && q.b[2] <= it.z + 0.02 && q.b[5] >= it.z - 0.02);
      if (!ok || Math.abs(it.y - it.sup) > 0.01) { res.pick++; res.notes.push(`item ${it.id} unsupported`); }
      if (b.cols.some((c) => c.h >= 2.6 && Math.min(c.x1 - c.x0, c.z1 - c.z0) < 0.13 && it.x > c.x0 && it.x < c.x1 && it.z > c.z0 && it.z < c.z1)) { res.pick++; res.notes.push("item in wall"); }
    }
  }
  for (const b of builts.values()) {
    const plan = w.plan(b.bi, b.bj), T = tris(b);
    for (const r of plan.rooms) {
      if (r.kind === "shaft" || r.kind === "stair") continue;
      const inR = (t: Tri) => t.cx > r.X0 - 1e-4 && t.cx < r.X1 + 1e-4 && t.cz > r.Z0 - 1e-4 && t.cz < r.Z1 + 1e-4;
      let fl = 0, ce = 0;
      for (const t of T) { if (!inR(t)) continue; if (Math.abs(t.cy) < 1e-6 && t.n[1] > 0.999) fl += t.area; if (Math.abs(t.cy - CEIL) < 1e-6 && t.n[1] < -0.999) ce += t.area; }
      const A = (r.X1 - r.X0) * (r.Z1 - r.Z0);
      if (Math.abs(fl - A) > 0.01 * A + 1e-3) { res.holes++; res.notes.push(`floor ${r.kind} ${fl.toFixed(2)}/${A.toFixed(2)}`); }
      if (Math.abs(ce - A) > 0.01 * A + 1e-3) { res.holes++; res.notes.push(`ceiling ${r.kind} ${ce.toFixed(2)}/${A.toFixed(2)}`); }
      for (let s = 0; s < 4; s++) {
        const alongZ = s === 0 || s === 2, P = s === 0 ? r.X1 : s === 1 ? r.Z1 : s === 2 ? r.X0 : r.Z0, nrm = s === 0 ? [-1, 0, 0] : s === 1 ? [0, 0, -1] : s === 2 ? [1, 0, 0] : [0, 0, 1];
        const t0 = alongZ ? r.Z0 : r.X0, t1 = alongZ ? r.Z1 : r.X1;
        let sum = 0;
        for (const t of T) {
          const pos = alongZ ? t.cx : t.cz, tc = alongZ ? t.cz : t.cx;
          if (Math.abs(pos - P) > 1e-4 || tc < t0 - 1e-4 || tc > t1 + 1e-4 || t.n[0] * nrm[0] + t.n[2] * nrm[2] < 0.999 || t.cy < -1e-4 || t.cy > CEIL + 1e-4) continue;
          if (r.open[s].some((o) => tc > o.a && tc < o.b && t.cy > o.y0 && t.cy < o.y1)) continue;
          sum += t.area;
        }
        let exp = (t1 - t0) * CEIL;
        for (const o of r.open[s]) exp -= (Math.min(o.b, t1) - Math.max(o.a, t0)) * (o.y1 - o.y0);
        if (Math.abs(sum - exp) > 0.01 * exp + 1e-3) { res.holes++; res.notes.push(`wall side${s} ${r.kind} ${sum.toFixed(2)}/${exp.toFixed(2)}`); }
      }
    }
  }
  const zset = (bi: number, bj: number) => { const all: Tri[] = []; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const b = builts.get(bi + di + "," + (bj + dj)); if (b) all.push(...tris(b)); } return all; };
  const centres: [number, number][] = [[0, 0], w.exit5, w.baseB, w.elev];
  for (const [bi, bj] of centres) if (Math.abs(bi) <= RAD - 1 && Math.abs(bj) <= RAD - 1) { const z = zfight(zset(bi, bj)); res.z += z.same; res.zOpp += z.opp; }
  const G = 0.2, X0 = -RAD * BM, Z0 = -RAD * BM, N = Math.ceil(((2 * RAD + 1) * BM) / G);
  const walk = new Uint8Array(N * N), blk = new Uint8Array(N * N);
  const cellRange = (a: number, b: number, o: number): [number, number] => [Math.max(0, Math.floor((a - o) / G)), Math.min(N - 1, Math.floor((b - o) / G))];
  const fillRect = (x0: number, z0: number, x1: number, z1: number, arr: Uint8Array, v = 1) => { const [i0, i1] = cellRange(x0, x1, X0), [j0, j1] = cellRange(z0, z1, Z0); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const cx = X0 + (i + 0.5) * G, cz = Z0 + (j + 0.5) * G; if (cx > x0 && cx < x1 && cz > z0 && cz < z1) arr[j * N + i] = v; } };
  const rooms: Room[] = [];
  for (const [, b] of builts) {
    const plan = w.plan(b.bi, b.bj);
    for (const r of plan.rooms) {
      rooms.push(r);
      if (r.kind === "shaft") { [2.5, 5.8].forEach((dx) => { const lob = plan.rooms.find((q) => q.kind === "lobby")!; const cx = lob.X0 + dx; fillRect(cx - 0.85, r.Z0, cx + 0.85, r.Z1, walk); }); }
      else fillRect(r.X0, r.Z0, r.X1, r.Z1, walk);
      r.open.forEach((ops, s) => ops.forEach((o) => { if (o.kind === "win") return; const P = s === 0 ? r.X1 : s === 1 ? r.Z1 : s === 2 ? r.X0 : r.Z0, sg = s === 0 || s === 1 ? 1 : -1; if (s === 0 || s === 2) fillRect(Math.min(P, P + sg * 2 * HW), o.a, Math.max(P, P + sg * 2 * HW), o.b, walk); else fillRect(o.a, Math.min(P, P + sg * 2 * HW), o.b, Math.max(P, P + sg * 2 * HW), walk); }));
    }
    for (const c of b.cols) {
      const [i0, i1] = cellRange(c.x0 - PR, c.x1 + PR, X0), [j0, j1] = cellRange(c.z0 - PR, c.z1 + PR, Z0);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = X0 + (i + 0.5) * G, z = Z0 + (j + 0.5) * G, px = Math.min(c.x1, Math.max(c.x0, x)), pz = Math.min(c.z1, Math.max(c.z0, z)); if ((x - px) ** 2 + (z - pz) ** 2 < PR * PR) blk[j * N + i] = 1; }
    }
  }
  const free = new Uint8Array(N * N), rr = Math.ceil(PR / G);
  for (let j = rr; j < N - rr; j++) for (let i = rr; i < N - rr; i++) {
    const k = j * N + i; if (!walk[k] || blk[k]) continue;
    let ok = true;
    for (const [di, dj] of [[rr, 0], [-rr, 0], [0, rr], [0, -rr], [rr, rr], [-rr, rr], [rr, -rr], [-rr, -rr]]) if (!walk[(j + dj) * N + i + di]) { ok = false; break; }
    if (ok) free[k] = 1;
  }
  const idx = (x: number, z: number) => Math.floor((z - Z0) / G) * N + Math.floor((x - X0) / G);
  const sp = w.spawn;
  const s0 = idx(sp.x, sp.z);
  if (!free[s0]) { res.coll++; res.notes.push("spawn not free"); }
  const dist = new Int32Array(N * N).fill(-1); const q: number[] = [s0]; dist[s0] = 0;
  for (let h = 0; h < q.length; h++) { const k = q[h]; for (const dk of [1, -1, N, -N]) { const m = k + dk; if (m >= 0 && m < N * N && free[m] && dist[m] < 0) { dist[m] = dist[k] + 1; q.push(m); } } }
  const reach = (x: number, z: number, rad = 0.7): number => { for (let r = 0; r <= Math.ceil(rad / G); r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const k = idx(x + di * G, z + dj * G); if (k >= 0 && k < N * N && dist[k] >= 0) return dist[k] * G; } return -1; };
  const inner = (bi: number, bj: number) => Math.abs(bi) <= RAD - 1 && Math.abs(bj) <= RAD - 1;
  let doorsN = 0, roomsN = 0;
  for (const b of builts.values()) {
    if (!inner(b.bi, b.bj)) continue;
    const plan = w.plan(b.bi, b.bj);
    for (const d of plan.doors) { doorsN++; const x = d.axis === 0 ? d.c : d.L, z = d.axis === 0 ? d.L : d.c; if (reach(x, z, 0.5) < 0) { res.coll++; res.notes.push(`door unreachable ${d.id}`); } }
    for (const r of plan.rooms) { if (r.kind === "shaft") continue; roomsN++; if (reach((r.X0 + r.X1) / 2, (r.Z0 + r.Z1) / 2, Math.max(r.X1 - r.X0, r.Z1 - r.Z0) / 2) < 0) { res.coll++; res.notes.push(`room unreachable ${r.kind}`); } }
    for (const it of b.items) if (reach(it.x, it.z, 1.4) < 0) { res.pick++; res.notes.push(`item unreachable ${it.id}`); }
    for (const a of b.acts) if (reach(a.x, a.z, 0.9) < 0) { res.pick++; res.notes.push(`${a.kind} unreachable`); }
    for (const x of plan.exits) {
      const r = plan.rooms.find((q) => q.id === x.roomId)!;
      if (r.kind === "stair") { const g = stairGeom(r); if (reach(g.X1 - 1.0, g.Z0 + 0.75, 0.3) < 0) { res.pick++; res.notes.push("stair bottom unreachable"); } }
      else { const lob = r; const sh = plan.rooms.find((q) => q.kind === "shaft")!; for (const dx of [2.5, 5.8]) if (reach(lob.X0 + dx, (sh.Z0 + sh.Z1) / 2, 0.3) < 0) { res.pick++; res.notes.push("lift car unreachable"); } }
    }
  }
  const t = (m: number) => (m < 0 ? -1 : m / SPEED);
  let cool = 1e9, win = 1e9, exitT = 1e9, base = 1e9, trap = 1e9, anyExit = 1e9;
  for (const b of builts.values()) {
    const plan = w.plan(b.bi, b.bj);
    for (const a of b.acts) if (a.kind === "cooler" && a.stock > 0 || a.kind === "fountain") { const m = reach(a.x, a.z, 1.0); if (m >= 0) cool = Math.min(cool, t(m)); }
    for (const wn of plan.wins) { const x = wn.axis === 1 ? wn.L : (wn.a + wn.b) / 2, z = wn.axis === 0 ? wn.L : (wn.a + wn.b) / 2; if (wn.trap) trap = Math.min(trap, Math.hypot(x - sp.x, z - sp.z)); else { const m = reach(x - (wn.axis === 1 ? 1 : 0), z - (wn.axis === 0 ? 1 : 0), 1.8); const m2 = reach(x + (wn.axis === 1 ? 1 : 0), z + (wn.axis === 0 ? 1 : 0), 1.8); const mm = Math.max(m, m2); if (mm >= 0) win = Math.min(win, t(Math.min(...[m, m2].filter((v) => v >= 0)))); } }
    for (const x of plan.exits) { const d = plan.doors.find((q) => q.id === x.doorId)!; const m = reach(d.axis === 0 ? d.c : d.L, d.axis === 0 ? d.L : d.c, 0.6); if (m >= 0) { anyExit = Math.min(anyExit, t(m)); if (x.kind === "l5" && !x.eph) exitT = Math.min(exitT, t(m)); } }
    if (plan.base) { const r = plan.rooms.find((q) => q.kind === "base"); if (r) { const m = reach((r.X0 + r.X1) / 2, (r.Z0 + r.Z1) / 2, 2); if (m >= 0) base = Math.min(base, t(m)); } }
  }
  res.m = { cooler_s: Math.round(cool), window_s: Math.round(win), exit_s: Math.round(exitT), anyExit_s: Math.round(anyExit), base_s: Math.round(base), trapDist_m: Math.round(trap), doors: doorsN, rooms: roomsN };
  if (!(cool <= 60)) { res.coll++; res.notes.push("cooler >60 s"); }
  if (!(win <= 120)) { res.coll++; res.notes.push("window >120 s"); }
  if (!(exitT <= 420)) { res.coll++; res.notes.push("exit >7 min"); }
  if (!(base <= 480)) { res.coll++; res.notes.push("base >8 min"); }
  if (trap < 40) { res.coll++; res.notes.push("trap window within 40 m"); }
  void fdiv; void RNG;
  return res;
}

const tot = { float: 0, z: 0, zOpp: 0, clip: 0, holes: 0, coll: 0, pick: 0 };
const t0 = Date.now();
for (let s = 0; s < seeds; s++) {
  const seed = (0x9e3779b1 * (s + 1) + 12345) >>> 0;
  const r = auditSeed(seed);
  tot.float += r.float; tot.z += r.z; tot.zOpp += r.zOpp; tot.clip += r.clip; tot.holes += r.holes; tot.coll += r.coll; tot.pick += r.pick;
  console.log(`seed ${seed}: float ${r.float} zfight ${r.z} (opposite ${r.zOpp}) clip ${r.clip} holes ${r.holes} collision ${r.coll} pickups ${r.pick} | ${JSON.stringify(r.m)}`);
  for (const n of [...new Set(r.notes)].slice(0, 6)) console.log("    " + n);
}
if (process.env.DBG) { const m = new Map<string, number>(); for (const l of dbg) { const k = l.split(' at ')[0].replace(/d=[-0-9.]+/, ''); m.set(k, (m.get(k) ?? 0) + 1); } console.log([...m].sort((a, b) => b[1] - a[1]).slice(0, 25).map((e) => e[1] + ' x ' + e[0]).join('\n')); const seen = new Set<string>(); for (const l of dbg) { const k = l.split(' n=')[0] + l.split(' n=')[1].split(' ')[0]; if (!seen.has(k)) { seen.add(k); console.log(l); } } }
console.log(`TOTAL over ${seeds} seeds, radius ${RAD}: FLOATING ${tot.float}  Z-FIGHT ${tot.z} (opposite-facing coplanar ${tot.zOpp})  CLIPPING ${tot.clip}  HOLES ${tot.holes}  COLLISION ${tot.coll}  PICKUPS ${tot.pick}  [${((Date.now() - t0) / 1000).toFixed(0)} s]`);
