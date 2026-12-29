// Automated audit of the built segment: floating props, coplanar faces, clipping, thin walls, reachability. Runs in Node (npm run audit-style) and in the page.
import { buildSegment, circleFree, variantsFor } from "./world";
import type { Bx } from "./mesher";

export interface AuditResult { seed: number; floating: number; zfight: number; clipping: number; holes: number; collision: number; pickups: number; details: string[] }

export function audit(seed: number): AuditResult {
  const seg = buildSegment(seed), b = seg.b, det: string[] = [];
  const boxes = b.boxes;
  const supports = boxes;
  const lo = (x: Bx) => [x.x0, x.y0, x.z0], hi = (x: Bx) => [x.x1, x.y1, x.z1];
  let floating = 0;
  for (const p of boxes) {
    if (p.kind !== "prop" && p.kind !== "decal") continue;
    let ok = false;
    for (const s of supports) {
      if (s === p) continue;
      for (let a = 0; a < 3 && !ok; a++) {
        const o1 = (a + 1) % 3, o2 = (a + 2) % 3;
        const ov = Math.min(hi(p)[o1], hi(s)[o1]) - Math.max(lo(p)[o1], lo(s)[o1]), ov2 = Math.min(hi(p)[o2], hi(s)[o2]) - Math.max(lo(p)[o2], lo(s)[o2]);
        if (ov <= 1e-4 || ov2 <= 1e-4) continue;
        const g1 = lo(p)[a] - hi(s)[a], g2 = lo(s)[a] - hi(p)[a];
        if ((g1 >= -0.05 && g1 <= 0.01) || (g2 >= -0.05 && g2 <= 0.01)) ok = true;
      }
      if (ok) break;
    }
    if (!ok) { floating++; if (det.length < 12) det.push(`floating: ${p.name} (${p.x0.toFixed(2)},${p.y0.toFixed(2)},${p.z0.toFixed(2)})`); }
  }
  let clipping = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const p = boxes[i], q = boxes[j];
    if (p.obj === q.obj || p.kind === "ground" || q.kind === "ground" || p.kind === "decal" || q.kind === "decal") continue;
    if (p.group.startsWith("v:") && q.group.startsWith("v:") && p.group !== q.group) continue;
    const dx = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), dy = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0), dz = Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0);
    if (dx > 0.015 && dy > 0.015 && dz > 0.015) { clipping++; if (det.length < 24) det.push(`clip: ${p.name}#${p.obj} x ${q.name}#${q.obj} (${dx.toFixed(2)},${dy.toFixed(2)},${dz.toFixed(2)}) at ${p.x0.toFixed(1)},${p.y0.toFixed(1)},${p.z0.toFixed(1)}`); }
  }
  let zfight = 0;
  const buckets = new Map<string, number[]>();
  b.quads.forEach((q, i) => { if (q.m === "shade") return; const k = q.ax + "|" + q.sgn + "|" + Math.round(q.c / 0.005); (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(i); });
  for (const [k, list] of buckets) {
    const [ax, sg, cb] = k.split("|").map(Number);
    const near = [...list]; for (const d of [-1, 1]) { const o = buckets.get(ax + "|" + sg + "|" + (cb + d)); if (o) near.push(...o); }
    for (const i of list) for (const j of near) {
      if (j <= i && list.includes(j)) continue;
      const A = b.quads[i], B = b.quads[j];
      if (Math.abs(A.c - B.c) >= 0.005) continue;
      if (A.g?.startsWith("v:") && B.g?.startsWith("v:") && A.g !== B.g) continue;
      const o1 = Math.min(A.hi[0], B.hi[0]) - Math.max(A.lo[0], B.lo[0]), o2 = Math.min(A.hi[1], B.hi[1]) - Math.max(A.lo[1], B.lo[1]);
      if (o1 > 1e-4 && o2 > 1e-4) { zfight++; if (det.length < 36) det.push(`zfight: ax${ax} c=${A.c.toFixed(3)}/${B.c.toFixed(3)} ${A.m}#${A.obj}/${B.m}#${B.obj} overlap ${o1.toFixed(2)}x${o2.toFixed(2)} at ${A.lo}`); }
    }
  }
  let holes = 0;
  for (const p of boxes) if ((p.kind === "struct" || p.kind === "prop") && (p.x1 - p.x0 < 0.009 || p.y1 - p.y0 < 0.0 || p.z1 - p.z0 < 0.009) && p.name !== "manhole" && p.name !== "ground") { if (p.y1 - p.y0 >= 0.0 && p.y1 - p.y0 < 0.005 && p.kind === "struct") { } holes++; if (det.length < 40) det.push(`thin: ${p.name} ${(p.x1 - p.x0).toFixed(3)},${(p.y1 - p.y0).toFixed(3)},${(p.z1 - p.z0).toFixed(3)}`); }
  let collision = 0;
  const every = new Set(seg.variants);
  for (const on of [variantsFor(seed, 0), variantsFor(seed, 1), every]) {
    const X0 = -20, X1 = 24, N = 0.1, nx = Math.round((X1 - X0) / N), nz = 600;
    const free = (i: number, j: number) => circleFree(seg.cols, X0 + i * N, -30 + j * N, 0.3, on) && X0 + i * N > -19.5;
    const seen = new Uint8Array(nx * nz), si = Math.round((seg.spawn.x - X0) / N), sj = Math.round((seg.spawn.z + 30) / N);
    if (!free(si, sj)) { collision++; det.push("spawn blocked"); continue; }
    const q = [si * nz + sj]; seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) {
      const i = Math.floor(q[h] / nz), j = q[h] % nz;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, c = (j + dj + nz) % nz; if (a < 0 || a >= nx) continue;
        const k = a * nz + c; if (seen[k] || !free(a, c)) continue; seen[k] = 1; q.push(k);
      }
    }
    const reach = (x: number, z: number) => { const i = Math.round((x - X0) / N), j = (Math.round((z + 30) / N) + nz) % nz; return !!seen[i * nz + j]; };
    const must: [string, number, number][] = [
      ["door", 5.6, -23.75], ["alley", seg.alley.x, seg.alley.z], ["bathA", seg.diner.baths[0].x, seg.diner.baths[0].z], ["bathB", seg.diner.baths[1].x, seg.diner.baths[1].z],
      ["sign", -4.0, 0], ["diner", -8.6, 0], ["counter", -10.6, -3],
    ];
    for (const [k, v] of Object.entries(seg.teleports)) must.push(["tp-" + k, v[0], v[1]]);
    seg.stands.forEach((s, i) => must.push(["stand" + i, s.x, s.z]));
    for (const [nm, x, z] of must) if (!reach(x, z)) { collision++; if (det.length < 48) det.push(`unreachable: ${nm} (${x.toFixed(1)},${z.toFixed(1)})`); }
    let isl = 0, leak = 0;
    for (let i = 0; i < nx; i += 2) for (let j = 0; j < nz; j += 2) {
      const x = X0 + i * N, z = -30 + j * N, inDiner = x > -18 && x < -6.75 && z > -7.2 && z < 8.8 && !(x < -12.8 && z < 1.7);
      if (!seen[i * nz + j] && free(i, j) && inDiner) { isl++; if (isl < 4) det.push(`pocket at ${x.toFixed(1)},${z.toFixed(1)}`); }
      if (seen[i * nz + j]) { const ok = x >= -18.1 && x <= 6.55 ? true : x > 6.55 ? x <= 22.5 && z >= 20.9 && z <= 23.1 : false; if (!ok) leak++; if (x < -6.9 && x > -6.45) leak += 0; }
    }
    if (isl > 12) { collision++; det.push(`sealed pockets inside the diner: ${isl}`); }
    if (leak > 0) { collision++; det.push(`reachable cells outside the intended space: ${leak}`); }
  }
  return { seed, floating, zfight, clipping, holes, collision, pickups: 0, details: det };
}
