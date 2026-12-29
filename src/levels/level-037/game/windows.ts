// Windows are placed by measuring the finished room: flat walls, slanted (wedge) faces, then ceilings.
import * as THREE from "three";
import type { Kit, V3 } from "./kit";

export interface Win { x: number; y: number; z: number; t: V3; v: V3; n: V3; w: number; h: number; shape: number }
const C = 0.3, UP = new THREE.Vector3(0, 1, 0);

export function* placeWindows(kit: Kit): Generator<void, void> {
  const P = kit.pos, I = kit.idx, N = kit.nor;
  const tris: { t: THREE.Triangle; box: THREE.Box3 }[] = [];
  const planes = new Map<string, { n: THREE.Vector3; d: number; list: THREE.Triangle[]; area: number }>();
  const all = new THREE.Box3();
  const lit: THREE.Box3[] = []; let skylit = false;
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(P, I[i + k] * 3));
    const t = new THREE.Triangle(a, b, c);
    tris.push({ t, box: new THREE.Box3().setFromPoints([a, b, c]) }); all.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    if (kit.emit[I[i]] > 0) { lit.push(new THREE.Box3().setFromPoints([a, b, c])); if (N[I[i] * 3 + 1] < -0.5) skylit = true; continue; }
    const n = new THREE.Vector3().fromArray(N, I[i] * 3).normalize();
    if (n.y > 0.1) continue;
    const d = n.dot(a), key = [n.x, n.y, n.z].map((q) => Math.round(q * 25)).join() + ":" + Math.round(d * 50);
    let g = planes.get(key);
    if (!g) planes.set(key, (g = { n, d, list: [], area: 0 }));
    g.list.push(t); g.area += t.getArea();
  }
  const size = all.getSize(new THREE.Vector3());
  kit.big = Math.max(size.x, size.z) >= 26 || size.y >= 14;

  if (kit.noWindows) return;

  const ray = new THREE.Ray(), hit = new THREE.Vector3(), B = 3;
  const hash = new Map<number, number[]>(), stamp = new Int32Array(tris.length); let tick = 0;
  const cells = (x0: number, x1: number, z0: number, z1: number, f: (key: number) => boolean) => {
    for (let i = Math.floor(x0 / B); i <= Math.floor(x1 / B); i++) for (let j = Math.floor(z0 / B); j <= Math.floor(z1 / B); j++) if (f(i * 100003 + j)) return true;
    return false;
  };
  tris.forEach((q, k) => cells(q.box.min.x, q.box.max.x, q.box.min.z, q.box.max.z, (key) => { const l = hash.get(key); if (l) l.push(k); else hash.set(key, [k]); return false; }));
  const cast = (o: THREE.Vector3, dir: THREE.Vector3, max: number) => {
    ray.set(o, dir); tick++;
    for (let s0 = 0; s0 < max; s0 += B) {
      const s1 = Math.min(max, s0 + B), ax = o.x + dir.x * s0, bx = o.x + dir.x * s1, az = o.z + dir.z * s0, bz = o.z + dir.z * s1;
      if (cells(Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz), (key) => !!hash.get(key)?.some((k) => {
        if (stamp[k] === tick) return false;
        stamp[k] = tick; const t = tris[k].t;
        return ray.intersectTriangle(t.a, t.b, t.c, false, hit) !== null && hit.distanceTo(o) < max;
      }))) return true;
      if (Math.abs(dir.y) > 0.999) break;
    }
    return false;
  };

  const depth = (o: THREE.Vector3, dir: THREE.Vector3) => {
    ray.set(o, dir);
    let best = 1e9;
    cells(Math.min(o.x, o.x + dir.x), Math.max(o.x, o.x + dir.x), Math.min(o.z, o.z + dir.z), Math.max(o.z, o.z + dir.z), (key) => {
      for (const k of hash.get(key) ?? []) { const t = tris[k].t; if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) best = Math.min(best, hit.distanceTo(o)); }
      return false;
    });
    return best;
  };

  const style = Math.abs(Math.round(kit.ox / 40) * 7 + Math.round(kit.oz / 40) * 13) % 4;
  const taken: THREE.Box3[] = [];
  const found: { score: number; kind: number; wins: Win[] }[] = [];
  for (const g of [...planes.values()].filter((p) => p.area > 3).sort((a, b) => b.area - a.area).slice(0, 28)) {
    yield;
    const n = g.n, kind = n.y > -0.2 ? 0 : n.y > -0.9 ? 1 : 2;
    const t = kind === 2 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3().crossVectors(UP, n).normalize();
    const v = new THREE.Vector3().crossVectors(n, t).normalize();
    const uv = g.list.map((q) => [q.a, q.b, q.c].map((p) => [p.dot(t), p.dot(v)]));
    const us = uv.flat().map((p) => p[0]), vs = uv.flat().map((p) => p[1]);
    const lowest = (a: number[]) => a.reduce((m, q) => Math.min(m, q), 1e9), highest = (a: number[]) => a.reduce((m, q) => Math.max(m, q), -1e9);
    const u0 = lowest(us), v0 = lowest(vs);
    const nu = Math.min(300, Math.ceil((highest(us) - u0) / C)), nv = Math.min(300, Math.ceil((highest(vs) - v0) / C));
    const cell = new Uint8Array(nu * nv);
    for (const [a, b, c] of uv) {
      const lo = (k: number, o: number) => Math.max(0, Math.floor((Math.min(a[k], b[k], c[k]) - o) / C));
      const hi = (k: number, o: number, m: number) => Math.min(m - 1, Math.floor((Math.max(a[k], b[k], c[k]) - o) / C));
      for (let j = lo(1, v0); j <= hi(1, v0, nv); j++) for (let i = lo(0, u0); i <= hi(0, u0, nu); i++) {
        const x = u0 + (i + 0.5) * C, y = v0 + (j + 0.5) * C;
        const e = (p: number[], q: number[]) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
        const s = [e(a, b), e(b, c), e(c, a)];
        if (s.every((q) => q >= -1e-6) || s.every((q) => q <= 1e-6)) cell[j * nu + i] = 1;
      }
    }
    const at = (u: number, w: number) => new THREE.Vector3().addScaledVector(t, u).addScaledVector(v, w).addScaledVector(n, g.d);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (!cell[j * nu + i] || kind === 2) continue;
      const p = at(u0 + (i + 0.5) * C, v0 + (j + 0.5) * C), f = kit.floorUnder(p.x + n.x * 0.2, p.z + n.z * 0.2, p.y + 0.1);
      if (p.y < Math.max(0.7, f > -1e8 ? f + 0.7 : 0.7)) cell[j * nu + i] = 0;
    }
    const heights = new Array<number>(nu).fill(0);
    let best = { a: 0, i: 0, j: 0, w: 0, h: 0 };
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) heights[i] = cell[j * nu + i] ? heights[i] + 1 : 0;
      const stack: number[] = [];
      for (let i = 0; i <= nu; i++) {
        const h = i < nu ? heights[i] : 0;
        while (stack.length && heights[stack[stack.length - 1]] >= h) {
          const top = heights[stack.pop()!], left = stack.length ? stack[stack.length - 1] + 1 : 0, w = i - left;
          const a = w * top * (Math.min(w, top) > 4 ? 1 : 0);
          if (a > best.a) best = { a, i: left, j: j - top + 1, w, h: top };
        }
        stack.push(i);
      }
    }
    const W = best.w * C - 0.8, H = best.h * C - 0.8;
    if (W < 1 || H < 0.8) continue;
    const st = H < 1.8 ? 0 : style;
    let w = [W, 2.2, Math.min(3, H), 1.4][st], h = [Math.min(2, H), Math.min(3.8, H), Math.min(3, H), Math.min(5, H)][st];
    if (kind === 2) { w = h = Math.min(3.2, W, H); }
    w = Math.min(w, W);
    const count = Math.max(1, Math.min(st === 0 ? 1 : 6, Math.floor((W + 1.4) / (w + 1.4))));
    const uc = u0 + (best.i + best.w / 2) * C, vc = v0 + (best.j + best.h / 2) * C, wins: Win[] = [];
    for (let k = 0; k < count; k++) {
      const c = at(uc + (k - (count - 1) / 2) * (w + 1.4), vc);
      const clear = [-0.45, 0, 0.45].every((a) => [-0.45, 0, 0.45].every((b) => {
        const p = c.clone().addScaledVector(t, a * w).addScaledVector(v, b * h).addScaledVector(n, 0.1);
        return !cast(p, n, 1.3) && (kind === 2 || cast(p, UP, 60)) && cast(p, n, 90);
      }));
      if (!clear) continue;
      const steps = [-3, -2, -1, 0, 1, 2, 3].map((q) => q / 6);
      const flat = steps.every((a) => steps.every((b) => Math.abs(depth(c.clone().addScaledVector(t, a * w).addScaledVector(v, b * h).addScaledVector(n, 0.3), n.clone().negate()) - 0.3) < 0.008));
      if (!flat) continue;
      const half = (q: number) => Math.abs(t.getComponent(q)) * w / 2 + Math.abs(v.getComponent(q)) * h / 2 + 0.35;
      const area = new THREE.Box3(c.clone().sub(new THREE.Vector3(half(0), half(1), half(2))), c.clone().add(new THREE.Vector3(half(0), half(1), half(2))));
      if (lit.some((q) => q.intersectsBox(area)) || taken.some((q) => q.intersectsBox(area))) continue;
      taken.push(area.expandByScalar(-0.3));
      c.addScaledVector(n, 0.025);
      wins.push({ x: c.x, y: c.y, z: c.z, t: t.toArray() as V3, v: v.toArray() as V3, n: n.toArray() as V3, w, h, shape: kind === 2 ? 0 : [2, 1, 0, 2][st] });
    }
    if (wins.length) found.push({ score: wins.reduce((s, q) => s + q.w * q.h, 0), kind, wins });
  }
  found.sort((a, b) => b.score - a.score);
  const pick = [...found.filter((f) => f.kind === 0).slice(0, 4), ...found.filter((f) => f.kind === 1).slice(0, 2)];
  if (pick.length < 2 && !skylit) pick.push(...found.filter((f) => f.kind === 2).slice(0, 3));
  const wins = [...pick.map((f) => f.wins[0]), ...pick.flatMap((f) => f.wins.slice(1))].slice(0, 16);
  if (!wins.length && !skylit) for (const fx of [0.3, 0.7]) for (const fz of [0.3, 0.7]) {
    const o = new THREE.Vector3(all.min.x + size.x * fx, 1.5, all.min.z + size.z * fz);
    ray.set(o, UP);
    let y = 1e9;
    yield;
    for (const q of tris) if (ray.intersectTriangle(q.t.a, q.t.b, q.t.c, false, hit) && hit.y < y) y = hit.y;
    if (y < 1e8 && y > 2.4) wins.push({ x: o.x, y: y - 0.2, z: o.z, t: [1, 0, 0], v: [0, 0, 1], n: [0, -1, 0], w: 1.6, h: 1.6, shape: 0 });
  }
  for (const q of wins) {
    kit.windows.push(q);
    const parts = Math.max(1, Math.round(q.w / 5));
    for (let k = 0; k < parts; k++) {
      const o = ((k + 0.5) / parts - 0.5) * q.w, hw = q.w / parts / 2;
      kit.source([q.x + q.t[0] * o - kit.ox, q.y + q.t[1] * o, q.z + q.t[2] * o - kit.oz], [q.t[0] * hw, q.t[1] * hw, q.t[2] * hw], [(q.v[0] * q.h) / 2, (q.v[1] * q.h) / 2, (q.v[2] * q.h) / 2], q.n, (q.w / parts) * q.h);
    }
  }
}
