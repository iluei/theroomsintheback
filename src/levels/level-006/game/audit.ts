// Offline audit of the generator and collision (not part of the game bundle).
// Run:  npx esbuild src/levels/level-006/game/audit.ts --bundle --platform=node --outfile=/tmp/audit.cjs && node /tmp/audit.cjs [seeds]
import { CH, CN, HW, PR, REG, S, fdiv, hash32, nI, nJ, nk } from "./core";
import { World } from "./world";

const SEEDS = Number(process.argv[2] ?? 24);
const tot: Record<string, number> = {};
const bump = (k: string, n = 1) => { tot[k] = (tot[k] ?? 0) + n; };
const stats = { pathMin: 1e9, pathMax: 0, eMin: 1e9, eMax: 0, dead: 0, loops: 0, nodes: 0, quiet: 0, doors: 0, lms: 0, maxBotRatio: 0 };

for (let si = 0; si < SEEDS; si++) {
  const seed = hash32(si, 777) ;
  const W = new World(seed);
  if (process.env.TRACE) console.log("seed", si);
  const sp = W.pathToStair(W.spawnNode);
  if (!Number.isFinite(sp)) bump("unreachable stairwell (spawn)");
  let nodes = 0; for (const k of W.toStair.keys()) { nodes++; if (!Number.isFinite(W.toStair.get(k)!)) bump("unreachable stairwell (node)"); }
  let expect = 0; for (let i = -REG * CN; i < (REG + 1) * CN; i++) for (let j = -REG * CN; j < (REG + 1) * CN; j++) if (W.degree(i, j)) expect++; if (nodes < expect * 0.98) bump("unreachable stairwell (region not fully connected)", expect - nodes);
  for (const [wx, wz] of [[40, -33], [-57, 71]]) {
    const i0 = wx * CN, j0 = wz * CN, N = 3 * CN, seen = new Set<number>(), q = [nk(i0, j0 + 3)]; seen.add(q[0]);
    for (let h = 0; h < q.length; h++) for (const [n] of W.neighbors(q[h])) { const i = nI(n), j = nJ(n); if (i >= i0 && i < i0 + N && j >= j0 && j < j0 + N && !seen.has(n)) { seen.add(n); q.push(n); } }
    if (seen.size < N * N * 0.3) bump("unreachable stairwell (far window disconnected)", N * N - seen.size);
  }
  const [sx, sz] = W.nodeXZ(W.spawnNode), [tx, tz] = W.nodeXZ(W.stair);
  const eu = Math.hypot(tx - sx, tz - sz); stats.pathMin = Math.min(stats.pathMin, sp); stats.pathMax = Math.max(stats.pathMax, sp); stats.eMin = Math.min(stats.eMin, eu); stats.eMax = Math.max(stats.eMax, eu);

  if (process.env.TRACE) console.log("sec // 2. gaps");
  let edges = 0, deg1 = 0, edgeCount = 0;
  const win = 3;
  for (let i = -win * CN; i < win * CN; i++) for (let j = -win * CN; j < win * CN; j++) {
    const d = W.degree(i, j); nodes++; stats.nodes++; if (d === 1) deg1++; 
    for (let e = 0; e < 2; e++) {
      if (!W.edgeOpen(i, j, e)) continue; edges++; edgeCount++;
      const p = W.poly(i, j, e), [ax, az] = W.nodeXZ(p.a), [bx, bz] = W.nodeXZ(p.b);
      if (Math.hypot(p.pts[0] - ax, p.pts[1] - az) > 1e-9 || Math.hypot(p.pts[p.pts.length - 2] - bx, p.pts[p.pts.length - 1] - bz) > 1e-9) bump("gap: polyline does not meet its node");
      for (let q = 0; q < p.pts.length - 2; q += 2) if (Math.hypot(p.pts[q + 2] - p.pts[q], p.pts[q + 3] - p.pts[q + 1]) < 0.7) bump("gap: degenerate segment");
      for (let s = 0; s <= p.len; s += 0.25) { const [x, z] = W.pointAt(p, s), n = W.nearest(x, z); if (!n || n.d > 1e-6 + 0.0) bump("collision gap: centre line not free"); else if (!W.free(x, z, PR)) bump("collision gap: centre line blocked"); }
      if (fdiv(i, CN) !== fdiv(i + (e === 0 ? 1 : 0), CN) || fdiv(j, CN) !== fdiv(j + (e === 1 ? 1 : 0), CN)) bump("(info) edges crossing a chunk border", 0);
    }
  }
  stats.dead += deg1; stats.loops += edgeCount - (nodes > 0 ? 0 : 0);
  if (process.env.TRACE) console.log("sec // overlap:");
  {
    const ps = W.polysInBox(-100, -100, 100, 100);
    for (let a = 0; a < ps.length; a++) for (let b = a + 1; b < ps.length; b++) {
      const A = ps[a], B = ps[b];
      if (A.a === B.a || A.a === B.b || A.b === B.a || A.b === B.b) continue;
      if (A.minx > B.maxx + 3 || B.minx > A.maxx + 3 || A.minz > B.maxz + 3 || B.minz > A.maxz + 3) continue;
      let m = 1e9;
      for (let s = 0; s <= A.len; s += 0.5) { const [x, z] = W.pointAt(A, s); for (let q = 0; q < B.pts.length - 2; q += 2) { const ax = B.pts[q], az = B.pts[q + 1], vx = B.pts[q + 2] - ax, vz = B.pts[q + 3] - az, l2 = vx * vx + vz * vz, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)); m = Math.min(m, Math.hypot(x - ax - vx * t, z - az - vz * t)); } }
      if (m < 2 * HW + 1.0) bump("overlap: tunnels too close");
    }
  }
  if (process.env.TRACE) console.log("sec // order independence");
  {
    const W2 = new World(seed); W2.prefetch(900, 900, 1000); W2.prune(5000, 5000);
    let r = 0x1234 + si;
    for (let k = 0; k < 800; k++) {
      r = (Math.imul(r, 1664525) + 1013904223) >>> 0; const x = (r % 4000) - 2000; r = (Math.imul(r, 1664525) + 1013904223) >>> 0; const z = (r % 4000) - 2000;
      const a = W.nearest(x, z), b = W2.nearest(x, z);
      if ((a?.d ?? -1) !== (b?.d ?? -1)) bump("chunk seam: generation order changes the world");
    }
  }
  if (process.env.TRACE) console.log("sec // 3. traps");
  for (const [wx, wz] of [[(si % 7) - 3, (si % 5) - 2]]) {
    const G = 0.25, x0 = wx * CH, z0 = wz * CH, n = Math.round(CH / G), free = new Uint8Array(n * n), comp = new Int32Array(n * n);
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) free[b * n + a] = W.free(x0 + (a + 0.5) * G, z0 + (b + 0.5) * G, PR) ? 1 : 0;
    let nc = 0; const touches: boolean[] = [], size: number[] = [];
    for (let s = 0; s < n * n; s++) {
      if (!free[s] || comp[s]) continue;
      nc++; comp[s] = nc; let tb = false, sz = 0; const st = [s];
      while (st.length) {
        const c = st.pop()!, a = c % n, b = (c / n) | 0; sz++; if (a === 0 || b === 0 || a === n - 1 || b === n - 1) tb = true;
        for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const aa = a + da, bb = b + db; if (aa >= 0 && bb >= 0 && aa < n && bb < n && free[bb * n + aa] && !comp[bb * n + aa]) { comp[bb * n + aa] = nc; st.push(bb * n + aa); } }
      }
      touches[nc] = tb; size[nc] = sz;
    }
    for (let c = 1; c <= nc; c++) if (!touches[c]) bump("trap: enclosed pocket of free space");
  }
  if (process.env.TRACE) console.log("sec // trap points");
  {
    let r = 99 + si;
    for (let k = 0; k < 400; k++) {
      r = (Math.imul(r, 1664525) + 1013904223) >>> 0; const x = (r % 700) - 350; r = (Math.imul(r, 1664525) + 1013904223) >>> 0; const z = (r % 700) - 350;
      if (!W.free(x, z, PR)) continue;
      const n = W.nearest(x, z)!;
      if (!W.lineFree(x, z, n.qx, n.qz, 0.1)) bump("trap: no way back to a centre line");
    }
  }
  if (process.env.TRACE) console.log("sec // 4. spawn");
  {
    const spots: { x: number; z: number }[] = [{ x: sx, z: sz }, W.spotBefore(W.stair, 9)];
    for (const [wx, wz] of [[0, 0], [3, -2], [-4, 5], [8, 8]]) for (const kind of ["quiet", "door"] as const) {
      const f = W.find(kind, wx * CH, wz * CH, 8);
      if (f?.node !== undefined) { spots.push(W.spotBefore(f.node, kind === "quiet" ? 30 : 6)); const [nx, nz] = W.nodeXZ(f.node); spots.push({ x: nx, z: nz }); }
      if (kind === "quiet" && f?.node !== undefined) stats.quiet++; if (kind === "door" && f?.node !== undefined) stats.doors++;
    }
    for (const s of spots) if (!W.free(s.x, s.z, PR)) bump("spawn or teleport inside a wall");
  }
  if (process.env.TRACE) console.log("sec // 5. arcs");
  {
    let r = 4242 + si; const ps = W.polysInBox(-150, -150, 150, 150);
    for (let k = 0; k < 120; k++) {
      r = (Math.imul(r, 1664525) + 1013904223) >>> 0; const p = ps[r % ps.length]; r = (Math.imul(r, 1664525) + 1013904223) >>> 0;
      const [x, z] = W.pointAt(p, (r % 1000) / 1000 * p.len), f = W.field(x, z, 120); if (!f) { bump("arc: no field"); continue; }
      let c = 0;
      for (const [node, d] of f.dist) {
        if (c++ % 7) continue; if (d > 100) continue;
        const rt = W.routeNode(f, node, x, z); if (!rt) { bump("arc: no route"); continue; }
        if (!W.lineFree(x, z, rt.tx, rt.tz)) bump("arc points through a wall");
        if (Math.abs(rt.dist - d) > 0.5) bump("arc: distance drift");
      }
    }
  }
  if (process.env.TRACE) console.log("sec // 6. wrong");
  {
    const route: number[] = [W.spawnNode]; let cur = W.spawnNode;
    while (!W.stairs.includes(cur)) { let best = cur, bd = Infinity; for (const [n, p] of W.neighbors(cur)) { const d = W.pathToStair(n) + p.len; if (W.pathToStair(n) < W.pathToStair(cur) && d < bd) { bd = d; best = n; } } if (best === cur) { bump("bot: route broken"); break; } route.push(best); cur = best; }
    const pts: number[] = [];
    for (let k = 0; k + 1 < route.length; k++) { const p = W.polyBetween(route[k], route[k + 1])!; for (let s = 0; s < p.len; s += 0.5) { const [x, z] = W.fromNode(p, route[k], s); pts.push(x, z); } }
    const [ex, ez] = W.nodeXZ(cur); pts.push(ex, ez);
    let x = pts[0], z = pts[1], t = 0, wp = 0, out: [number, number] = [0, 0], stuck = 0;
    const dt = 1 / 60, np = pts.length / 2;
    while (wp < np - 1 && t < 600) {
      for (let k = Math.min(np - 1, wp + 8); k > wp; k--) if (Math.hypot(pts[k * 2] - x, pts[k * 2 + 1] - z) < 0.7) { wp = k; break; }
      const a = Math.min(np - 1, wp + 1), b2 = Math.min(np - 1, wp + 2), dx0 = pts[b2 * 2] - pts[a * 2], dz0 = pts[b2 * 2 + 1] - pts[a * 2 + 1], dl = Math.hypot(dx0, dz0) || 1, lat = Math.sin(t * 1.9) * 0.45;
      const tx2 = pts[a * 2] - (dz0 / dl) * lat, tz2 = pts[a * 2 + 1] + (dx0 / dl) * lat;
      const d = Math.hypot(tx2 - x, tz2 - z) || 1, nx = x + ((tx2 - x) / d) * 4.1 * dt, nz = z + ((tz2 - z) / d) * 4.1 * dt;
      W.resolve(nx, nz, out, PR);
      if (Math.hypot(out[0] - x, out[1] - z) < 0.3 * 4.1 * dt) stuck++; else stuck = Math.max(0, stuck - 2);
      x = out[0]; z = out[1]; t += dt;
      if (stuck > 120) { bump("bot snagged on a wall"); if (process.env.TRACE) { const n2 = W.nearest(x, z)!; console.log("snag", x.toFixed(2), z.toFixed(2), "wp", wp, np, "aim", tx2.toFixed(2), tz2.toFixed(2), "d", n2.d.toFixed(3), "t", t.toFixed(1)); } break; }
    }
    if (wp < np - 1 && stuck <= 120) bump("bot did not reach the stairwell");
    else if (wp >= np - 1) stats.maxBotRatio = Math.max(stats.maxBotRatio, t / (sp / 4.1));
    else void 0;
    stats.lms += 0;
  }
  void S; void edges;
}
const keys = ["unreachable stairwell (spawn)", "unreachable stairwell (node)", "unreachable stairwell (region not fully connected)", "unreachable stairwell (far window disconnected)", "isolated node", "gap: polyline does not meet its node", "gap: degenerate segment", "collision gap: centre line not free", "collision gap: centre line blocked", "overlap: tunnels too close", "chunk seam: generation order changes the world", "trap: enclosed pocket of free space", "trap: no way back to a centre line", "spawn or teleport inside a wall", "arc points through a wall", "arc: distance drift", "arc: no route", "arc: no field", "bot snagged on a wall", "bot did not reach the stairwell", "bot: route broken"];
console.log(`AUDIT over ${SEEDS} seeds`);
for (const k of keys) console.log(String(tot[k] ?? 0).padStart(5), " ", k);
const extra = Object.keys(tot).filter((k) => !keys.includes(k) && !k.startsWith("(info)"));
for (const k of extra) console.log(String(tot[k]).padStart(5), " ", k);
console.log("stats", JSON.stringify({ ...stats, pathMin: Math.round(stats.pathMin), pathMax: Math.round(stats.pathMax), eMin: Math.round(stats.eMin), eMax: Math.round(stats.eMax), maxBotRatio: +stats.maxBotRatio.toFixed(2), deadEndsPerWindowPerSeed: Math.round(stats.dead / SEEDS) }));
