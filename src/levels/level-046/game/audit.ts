// Automated audit for Level 46 (runs in Node). Every count it prints should be 0.
import { CH, Cycle, MirrorTalk, TSTEP, type Site } from "./core";
import { Jump } from "../../../shared/player/move";
import { World, OPEN_W, OPEN_H, G_NORMAL } from "./world";
import { wallRect, type Aabb } from "./ruins";
import { NV, TerrainJob, aabbOfPrim, buildMirror, buildOasis, buildRuin, buildSlab, plateAabb } from "./mesher";

const SEEDS = Number(process.argv[2] ?? 20);
const counts: Record<string, number> = {};
const bad = (k: string, msg?: string) => { counts[k] = (counts[k] ?? 0) + 1; if (msg && counts[k] <= 3) console.log("  !", k, msg); };
const zero = (...ks: string[]) => ks.forEach((k) => { counts[k] ??= 0; });
zero("placement", "mirror-flat", "mirror-travel", "mirror-line", "noclip-elsewhere", "lowg-path", "shelter", "cycle", "storm", "ruin-run", "floating", "zfight", "clipping", "holes", "inside-out", "nan", "seam", "collision", "pickups", "spawn", "teleport");
const overlap1 = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);
let nRuins = 0, nGeo = 0;

for (let sd = 0; sd < SEEDS; sd++) {
  const seed = 1000 + sd * 7919, w = new World(seed), tag = `seed ${seed}`;
  const sy = w.height(0, 0);
  if (!isFinite(sy) || w.blocked(0, 0, 0.27, sy)) bad("spawn", tag);
  if (Math.hypot(w.r0.x, w.r0.z) > 75) bad("placement", tag + " first ruin too far");
  const tp = w.temple; if (Math.hypot(tp.x, tp.z) > 215 || Math.hypot(tp.x, tp.z) < 150) bad("placement", tag + " base distance");
  const oas = w.oasis1; if (Math.hypot(oas.x, oas.z) > 440) bad("placement", tag + " oasis distance");
  const exits = [...w.mirrors.map((s) => ({ s, p: w.mirrorInfo(s) })), ...w.lowgs.map((s) => ({ s, p: { x: s.x, z: s.z } }))];
  if (w.mirrors.length !== 2 || w.lowgs.length !== 2) bad("placement", tag + " exit counts");
  const quads = new Set<number>();
  for (const e of exits) {
    const d = Math.hypot(e.p.x, e.p.z); if (d < 150 || d > 350) bad("placement", tag + " exit range " + d.toFixed(0));
    quads.add(Math.round(((Math.atan2(e.p.x, -e.p.z) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 2)) % 4);
  }
  if (quads.size !== 4) bad("placement", tag + " compass");
  for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) if (Math.hypot(exits[a].p.x - exits[b].p.x, exits[a].p.z - exits[b].p.z) < 180) bad("placement", tag + " apart");
  for (const s of w.mirrors) {
    const m = w.mirrorInfo(s);
    if (OPEN_W < 2.4 || OPEN_H < 3) bad("mirror-flat", "opening size");
    for (let f = 0.4; f <= 6.2; f += 0.4) for (let l = -2; l <= 2; l += 0.5) {
      const x = m.x + m.nx * f + m.tx * l, z = m.z + m.nz * f + m.tz * l;
      if (Math.abs(w.height(x, z) - m.ground) > 0.02 || w.blocked(x, z, 0.3, m.ground)) bad("mirror-flat", tag);
    }
    for (const off of [0, 0.7, -0.9]) {
      const talk = new MirrorTalk(); let said = 0, x = m.x + m.nx * 12 + m.tx * off, z = m.z + m.nz * 12 + m.tz * off, got = false;
      for (let i = 0; i < 400 && !got; i++) {
        const nx = x - m.nx * 0.07, nz = z - m.nz * 0.07, p = w.mirrorProbe(s, x, z, nx, nz, m.ground);
        if (talk.check(s.id, p.d)) { said++; if (p.d > 10.1) bad("mirror-line", tag + " too early"); }
        if (p.exit) { got = true; break; }
        if (w.blocked(nx, nz, 0.27, m.ground)) break;
        x = nx; z = nz;
      }
      if (!got) bad("mirror-travel", tag + " off " + off);
      if (said !== 1) bad("mirror-line", tag + " said " + said);
    }
    {
      let x = m.x - m.nx * 6, z = m.z - m.nz * 6, hit = false;
      for (let i = 0; i < 200; i++) { const nx = x + m.nx * 0.07, nz = z + m.nz * 0.07, p = w.mirrorProbe(s, x, z, nx, nz, m.ground); if (p.exit) hit = true; if (w.blocked(nx, nz, 0.27, m.ground)) break; x = nx; z = nz; }
      if (hit) bad("noclip-elsewhere", tag);
      const t = new MirrorTalk(); let n = 0; for (const d of [30, 9, 12, 15, 25, 9]) if (t.check("a", d)) n++; if (n !== 2) bad("mirror-line", "re-arm");
    }
    for (let a = 0; a < 5; a++) {
      const x = m.x + m.nx * 1.0 + m.tx * (1.4 + a * 0.1), z = m.z + m.nz * 1.0 + m.tz * (1.4 + a * 0.1); void x; void z;
    }
    const g = buildMirror(s.seed); if (!g.pane.attributes.position.count) bad("holes", "mirror");
    for (const q of g.pane.attributes.position.array) if (!isFinite(q)) bad("nan", "mirror");
    g.pane.dispose(); g.body.dispose();
  }
  for (const s of w.lowgs) {
    const l = w.lowgInfo(s);
    const reach = (fx: number, fz: number, fy: number, tx: number, tz: number, ty: number, r: number) => {
      for (let startDist = 0; startDist <= 4; startDist += 0.5) {
        const d0 = Math.hypot(tx - fx, tz - fz), dx = (tx - fx) / d0, dz = (tz - fz) / d0;
        let px = fx, pz = fz;
        const j = new Jump(w.gravityAt(fx, fz)); let t = 0; const dt = 0.004; let jumped = false;
        while (t < 8) {
          if (!jumped && Math.hypot(tx - px, tz - pz) <= d0 - 0.0 + 0 - (4 - startDist) * 0.0 && Math.hypot(px - fx, pz - fz) >= startDist) { j.step(true, dt); jumped = true; } else j.step(false, dt);
          j.gravity = w.gravityAt(px, pz);
          px += dx * 2.3 * dt; pz += dz * 2.3 * dt; t += dt;
          if (jumped && j.speed <= 0 && fy + j.y <= ty + 0.02 && Math.hypot(px - tx, pz - tz) <= r * 0.9) return true;
          if (jumped && !j.airborne) break;
        }
      }
      return false;
    };
    const first = l.slabs[0], a0 = Math.atan2(first.z - s.z, first.x - s.x), gx = first.x + Math.cos(a0) * (first.r + 2.5), gz = first.z + Math.sin(a0) * (first.r + 2.5);
    const gy = w.height(gx, gz);
    if (!reach(gx, gz, gy, first.x, first.z, first.top, first.r)) bad("lowg-path", tag + " ground->slab0");
    for (let i = 0; i + 1 < l.slabs.length; i++) {
      const a = l.slabs[i], b = l.slabs[i + 1], ang = Math.atan2(b.z - a.z, b.x - a.x);
      if (!reach(a.x + Math.cos(ang) * a.r * 0.9, a.z + Math.sin(ang) * a.r * 0.9, a.top, b.x, b.z, b.top, b.r)) bad("lowg-path", tag + " slab " + i);
    }
    const lastS = l.slabs[l.slabs.length - 1], ang = Math.atan2(l.isle.z - lastS.z, l.isle.x - lastS.x);
    if (!reach(lastS.x + Math.cos(ang) * lastS.r * 0.9, lastS.z + Math.sin(ang) * lastS.r * 0.9, lastS.top, l.isle.x, l.isle.z, w.isleTop(l, l.isle.x, l.isle.z) - 0.4, l.isle.r * 0.5)) bad("lowg-path", tag + " isle");
    if (w.gravityAt(s.x, s.z) > 3 || w.gravityAt(s.x + 70, s.z) !== G_NORMAL) bad("lowg-path", tag + " gravity profile");
    for (let i = 0; i < l.slabs.length; i++) { if (l.slabs[i].top - l.slabs[i].thick < w.height(l.slabs[i].x, l.slabs[i].z) + 0.3) bad("clipping", tag + " slab under ground"); for (let k = i + 1; k < l.slabs.length; k++) if (Math.hypot(l.slabs[i].x - l.slabs[k].x, l.slabs[i].z - l.slabs[k].z) < l.slabs[i].r + l.slabs[k].r + 0.3 && Math.abs(l.slabs[i].top - l.slabs[k].top) < 1.2) bad("clipping", tag + " slabs overlap"); }
    for (const sl of [...l.slabs]) { const g = buildSlab(sl.r, sl.thick, 5); for (const q of g.attributes.position.array) if (!isFinite(q)) bad("nan", "slab"); g.dispose(); }
  }
  for (let x = -1500; x <= 1500; x += 150) for (let z = -1500; z <= 1500; z += 150) if (Math.hypot(x, z) <= 1500) if (w.nearestShelterDist(x, z) > 430) bad("shelter", `${tag} at ${x},${z}: ${w.nearestShelterDist(x, z).toFixed(0)}`);
  { const c = new Cycle(seed);
    if (c.at(0).state !== "dawn" || c.at(359).state !== "dawn") bad("cycle", tag + " first dawn");
    let last = c.at(0).state, prevT = 0;
    for (let t = 0; t < 7200; t += 1) { const a = c.at(t); if (a.state !== last) { if (t - prevT < 120) bad("cycle", tag + " short state"); if ((a.state === "day" || a.state === "night") && c.at(t - 46).state !== last) bad("cycle", tag + " no warning"); last = a.state; prevT = t; } }
    for (let i = 0; i + 1 < c.storms.length; i++) { c.at(7000); if (c.storms[i].t1 > c.storms[i + 1].t0 - 100) bad("storm", tag + " overlap"); }
    if (c.storm(c.storms[0].t0 - 101).warn !== 0 || c.storm(c.storms[0].t0 - 99).warn <= 0) bad("storm", tag + " warn 100 s");
  }
  for (let j = -10; j < 10; j++) { let run = 0, lk = ""; for (let i = -12; i < 12; i++) { const r = w.ruinCell(i, j); const k = r?.kind ?? ""; if (k && k !== "rock" && k === lk) run++; else run = k ? 1 : 0; lk = k; if (run > 3) bad("ruin-run", tag); } }
  for (let i = -10; i < 10; i++) { let run = 0, lk = ""; for (let j = -12; j < 12; j++) { const r = w.ruinCell(i, j); const k = r?.kind ?? ""; if (k && k !== "rock" && k === lk) run++; else run = k ? 1 : 0; lk = k; if (run > 3) bad("ruin-run", tag); } }
  for (let i = 0; i < 6000; i++) { const x = ((i * 7919) % 6000) - 3000 + 0.37, z = ((i * 104729) % 6000) - 3000 + 0.11; if (!isFinite(w.height(x, z))) bad("nan", `${tag} height ${x},${z}`); }
  for (const [cx, cz] of [[0, 0], [-1, -2], [3, 1]]) {
    const A = new TerrainJob(w, cx, cz), B = new TerrainJob(w, cx + 1, cz), C = new TerrainJob(w, cx, cz + 1);
    for (const j of [A, B, C]) while (!j.done) j.step(40);
    const pa = A.geo!.attributes.position.array, pb = B.geo!.attributes.position.array, na = A.geo!.attributes.normal.array, nb = B.geo!.attributes.normal.array, pc = C.geo!.attributes.position.array, nc = C.geo!.attributes.normal.array;
    for (let j = 0; j < NV; j++) { const a = (j * NV + NV - 1) * 3, b = (j * NV) * 3; for (let k = 0; k < 3; k++) if (Math.abs(pa[a + k] - pb[b + k]) > 1e-4 || (k !== 1 && Math.abs(na[a + k] - nb[b + k]) > 1e-3)) bad("seam", tag + " x"); }
    for (let i = 0; i < NV; i++) { const a = ((NV - 1) * NV + i) * 3, b = i * 3; for (let k = 0; k < 3; k++) if (Math.abs(pa[a + k] - pc[b + k]) > 1e-4 || Math.abs(na[a + k] - nc[b + k]) > 1e-3) bad("seam", tag + " z"); }
    for (const q of pa) if (!isFinite(q)) bad("nan", "terrain");
    for (const j of [A, B, C]) { j.geo!.dispose(); j.debris?.dispose(); }
  }
  void TSTEP; void CH;
  const sites: Site[] = [...w.ruinsNear(0, 0, Number(process.argv[3] ?? 600))];
  for (const s of w.oasesNear(0, 0, 1200).slice(0, 2)) { const o = w.oasisInfo(s); const g = buildOasis(o, w); for (const q of g.solid.attributes.position.array) if (!isFinite(q)) bad("nan", "oasis"); g.solid.dispose(); g.leaves.dispose(); g.water.dispose(); if (!w.blocked(o.x + 3, o.z + 3, 0.27, w.height(o.x + 3, o.z + 3)) === false) bad("teleport", tag + " oasis centre"); }
  for (const s of sites) {
    nRuins++;
    const p = w.plan(s), t2 = `${tag} ${s.id}/${s.kind}`;
    const rects = p.walls.map((q) => ({ q, r: wallRect(q) }));
    for (const { q, r } of rects) {
      if (Math.min(r.x1 - r.x0, r.z1 - r.z0) < 0.55) bad("holes", t2 + " thin wall");
      for (const [x, z] of [[r.x0, r.z0], [r.x1, r.z0], [r.x0, r.z1], [r.x1, r.z1]]) if (Math.hypot(x - s.x, z - s.z) > s.r - 0.5) bad("floating", t2 + " wall outside the flat pad");
      let lo = 1e9; for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) lo = Math.min(lo, w.height(r.x0 + (r.x1 - r.x0) * i / 6, r.z0 + (r.z1 - r.z0) * j / 6)); if (q.base > lo + 0.01) bad("floating", t2 + " wall base above ground");
    }
    for (let a = 0; a < rects.length; a++) for (let b = a + 1; b < rects.length; b++) { const A = rects[a].r, B = rects[b].r; if (overlap1(A.x0, A.x1, B.x0, B.x1) > 0.001 && overlap1(A.z0, A.z1, B.z0, B.z1) > 0.001) bad("zfight", t2 + " walls overlap"); }
    const auxBoxes: { a: Aabb; name: string }[] = [];
    for (const pr of p.prims) {
      const bb = aabbOfPrim(pr); auxBoxes.push({ a: bb, name: pr.k });
      if (pr.k === "box" && pr.sup) { if (!pr.sup.some((sp) => overlap1(bb.x0, bb.x1, sp.x0, sp.x1) > 0 && overlap1(bb.z0, bb.z1, sp.z0, sp.z1) > 0 && Math.abs(bb.y0 - sp.y1) <= 0.011 + 0.01)) bad("floating", t2 + " roof not touching its walls"); }
      else { let hi = -1e9, lo = 1e9; for (const [x, z] of [[bb.x0, bb.z0], [bb.x1, bb.z0], [bb.x0, bb.z1], [bb.x1, bb.z1], [(bb.x0 + bb.x1) / 2, (bb.z0 + bb.z1) / 2]]) { const h = w.height(x, z); hi = Math.max(hi, h); lo = Math.min(lo, h); } if (bb.y0 > hi + 0.01 || bb.y0 < lo - 0.8) bad("floating", `${t2} prop ${pr.k} y0 ${bb.y0.toFixed(2)} ground ${lo.toFixed(2)}..${hi.toFixed(2)}`); }
      if (!(pr.k === "box" && pr.wall)) for (const { q, r } of rects) if (overlap1(bb.x0, bb.x1, r.x0 + 0.02, r.x1 - 0.02) > 0.02 && overlap1(bb.z0, bb.z1, r.z0 + 0.02, r.z1 - 0.02) > 0.02 && bb.y1 > q.base + 0.3 && bb.y0 < q.ground + q.H - 0.2) bad("clipping", `${t2} prop inside wall`);
    }
    for (const c of p.circles) for (const { r } of rects) { const cx = Math.max(r.x0, Math.min(c.x, r.x1)), cz = Math.max(r.z0, Math.min(c.z, r.z1)); if (Math.hypot(c.x - cx, c.z - cz) < c.r - 0.05) bad("clipping", t2 + " solid circle in wall"); }
    for (const pl of p.plates) { const bb = plateAabb(pl); if (!rects.some(({ r }) => overlap1(bb.x0 - 0.03, bb.x1 + 0.03, r.x0, r.x1) > 0 && overlap1(bb.z0 - 0.03, bb.z1 + 0.03, r.z0, r.z1) > 0)) bad("floating", t2 + " plate not on a wall"); }
    for (const it of p.items) { if (Math.abs(it.y - w.height(it.x, it.z)) > 0.01) bad("floating", t2 + " item"); if (w.blocked(it.x, it.z, 0.35, it.y)) bad("pickups", t2 + " item inside something"); }
    for (const d of p.doors) for (const k of [-1.6, 1.6]) { const x = d.x + d.nx * k, z = d.z + d.nz * k; if (w.blocked(x, z, 0.3, w.height(x, z))) bad("collision", t2 + " door blocked"); }
    const g = buildRuin(p, w, true); nGeo++;
    for (const geo of [g.solid, g.props, g.plates, g.glow]) {
      if (!geo) continue;
      const P = geo.attributes.position.array, N = geo.attributes.normal.array, I = geo.index!.array;
      for (const q of P) if (!isFinite(q)) { bad("nan", t2); break; }
      for (let i = 0; i < I.length; i += 3) {
        const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
        if (l < 1e-9) continue;
        if ((nx * N[a] + ny * N[a + 1] + nz * N[a + 2]) / l < -0.2 && geo !== g.props) { bad("inside-out", t2); break; }
      }
    }
    if (g.faces) {
      const byKey = new Map<string, typeof g.faces>();
      for (const f of g.faces) { const k = `${f.ax}:${f.sign}:${Math.round(f.plane * 100)}`; (byKey.get(k) ?? byKey.set(k, []).get(k)!).push(f); }
      for (const [k, list] of byKey) {
        const [ax, sg, pl] = k.split(":").map(Number); void ax; void sg;
        const near = [...list, ...(byKey.get(`${ax}:${sg}:${pl + 1}`) ?? [])];
        for (let a = 0; a < near.length; a++) for (let b = a + 1; b < near.length; b++) { const A = near[a], B = near[b]; if (Math.abs(A.plane - B.plane) < 0.005 && overlap1(A.a0, A.a1, B.a0, B.a1) > 1e-4 && overlap1(A.b0, A.b1, B.b0, B.b1) > 1e-4) bad("zfight", `${t2} coplanar faces ${A.tag}/${B.tag} @${A.plane.toFixed(2)}`); }
      }
    }
    g.solid.dispose(); g.props.dispose(); g.plates?.dispose(); g.glow?.dispose();
    const e = p.enclosure, step = 0.4, x0 = e.x0 - 5, z0 = e.z0 - 5, nx = Math.ceil((e.x1 - e.x0 + 10) / step), nz = Math.ceil((e.z1 - e.z0 + 10) / step);
    const seen = new Uint8Array(nx * nz), free = (i: number, j: number) => { const x = x0 + i * step, z = z0 + j * step; return !w.blocked(x, z, 0.27, w.height(x, z)); };
    const si = Math.round((p.start[0] - x0) / step), sj = Math.round((p.start[1] - z0) / step);
    if (si < 0 || sj < 0 || si >= nx || sj >= nz || !free(si, sj)) { bad("teleport", t2 + " start blocked"); continue; }
    const q = [si + sj * nx]; seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) { const i = q[h] % nx, j = (q[h] / nx) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz || seen[a + b * nx] || !free(a, b)) continue; seen[a + b * nx] = 1; q.push(a + b * nx); } }
    const reached = (x: number, z: number) => { const i = Math.round((x - x0) / step), j = Math.round((z - z0) / step); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (seen[(i + a) + (j + b) * nx]) return true; return false; };
    for (const it of p.items) if (!reached(it.x, it.z)) bad("pickups", t2 + " item unreachable");
    for (const r of p.rooms) { const c = w.freeSpot((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2); if (!reached(c[0], c[1])) bad("teleport", t2 + " room unreachable"); }
    if (p.fire) { const c = w.freeSpot(p.fire.x + 3, p.fire.z + 3); if (!reached(c[0], c[1])) bad("teleport", t2 + " base unreachable"); }
    if (p.sanctum) { const c = w.freeSpot((p.sanctum.x0 + p.sanctum.x1) / 2, (p.sanctum.z0 + p.sanctum.z1) / 2); if (!reached(c[0], c[1])) bad("teleport", t2 + " sanctum unreachable"); }
    for (const b of p.barrels) { let ok = false; for (let a = 0; a < 16 && !ok; a++) ok = reached(b.x + Math.cos(a / 16 * 6.28) * 1.4, b.z + Math.sin(a / 16 * 6.28) * 1.4); if (!ok) bad("pickups", t2 + " barrel unreachable"); }
  }
}
console.log(`seeds: ${SEEDS}, ruins audited: ${nRuins}, ruin meshes built: ${nGeo}`);
console.log("zero-tolerance counts (all must be 0):");
let total = 0;
for (const [k, v] of Object.entries(counts)) { console.log(`  ${k.padEnd(18)} ${v}`); total += v; }
console.log(total === 0 ? "AUDIT PASS" : "AUDIT FAIL");
process.exit(total === 0 ? 0 : 1);
