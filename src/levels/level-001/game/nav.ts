// Small A* for the people and hounds at Base Alpha, so they go round walls instead of into them.
type Collide = (x: number, z: number, r: number) => [number, number];
const PAD = 14;

export function makeNav(collide: Collide, G = 0.5, LIMIT = 9000) {
  const known = new Map<string, boolean>();
  const free = (x: number, z: number, r: number) => { const [hx, hz] = collide(x, z, r); return Math.abs(hx - x) + Math.abs(hz - z) < 0.02; };
  const cell = (i: number, j: number, r: number) => {
    const k = i + "," + j + "," + r;
    let v = known.get(k);
    if (v === undefined) { if (known.size > 60000) known.clear(); known.set(k, (v = free(i * G, j * G, r))); }
    return v;
  };
  const clear = (ax: number, az: number, bx: number, bz: number, r: number) => {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25);
    for (let s = 1; s <= n; s++) if (!free(ax + ((bx - ax) * s) / n, az + ((bz - az) * s) / n, r)) return false;
    return true;
  };

  function search(x: number, z: number, tx: number, tz: number, r: number): [number, number][] {
    const si = Math.round(x / G), sj = Math.round(z / G), gi = Math.round(tx / G), gj = Math.round(tz / G);
    const lo = (a: number, b: number) => Math.min(a, b) - PAD / G, hi = (a: number, b: number) => Math.max(a, b) + PAD / G;
    interface Node { i: number; j: number; g: number; h: number; from: Node | null }
    const h = (i: number, j: number) => { const u = Math.abs(i - gi), v = Math.abs(j - gj); return Math.max(u, v) + 0.414 * Math.min(u, v); };
    const start: Node = { i: si, j: sj, g: 0, h: h(si, sj), from: null };
    const open: Node[] = [start], f = (n: Node) => n.g + n.h * 1.001;
    const push = (n: Node) => {
      let k = open.length; open.push(n);
      while (k > 0) { const up = (k - 1) >> 1; if (f(open[up]) <= f(n)) break; open[k] = open[up]; k = up; }
      open[k] = n;
    };
    const pop = () => {
      const top = open[0], last = open.pop()!;
      if (open.length) {
        let k = 0;
        for (;;) { let c = 2 * k + 1; if (c >= open.length) break; if (c + 1 < open.length && f(open[c + 1]) < f(open[c])) c++; if (f(open[c]) >= f(last)) break; open[k] = open[c]; k = c; }
        open[k] = last;
      }
      return top;
    };
    const cost = new Map<number, number>(), id = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768);
    cost.set(id(si, sj), 0);
    let best = start;
    for (let n = 0; open.length && n < LIMIT; n++) {
      const at = pop();
      if (at.g > (cost.get(id(at.i, at.j)) ?? Infinity)) continue;
      if (at.h < best.h) best = at;
      if (at.h < 1) break;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const i = at.i + di, j = at.j + dj;
        if ((!di && !dj) || i < lo(si, gi) || i > hi(si, gi) || j < lo(sj, gj) || j > hi(sj, gj) || !cell(i, j, r)) continue;
        if (di && dj && (!cell(at.i, j, r) || !cell(i, at.j, r))) continue;
        const g = at.g + (di && dj ? 1.414 : 1), key = id(i, j);
        if (g >= (cost.get(key) ?? Infinity)) continue;
        cost.set(key, g); push({ i, j, g, h: h(i, j), from: at });
      }
    }
    const path: [number, number][] = best.h < 1 ? [[tx, tz]] : [];
    for (let p: Node | null = best; p?.from; p = p.from) path.push([p.i * G, p.j * G]);
    return path.reverse();
  }

  let slot = 0, spent = 0;
  interface Route { tx: number; tz: number; path: [number, number][]; x: number; z: number; at: number; seen: number }
  const memo = new WeakMap<object, Route>();
  return (who: object, now: number, x: number, z: number, tx: number, tz: number, r: number): [number, number] => {
    let m = memo.get(who);
    if (clear(x, z, tx, tz, r)) { memo.set(who, { tx, tz, path: [[tx, tz]], x, z, at: now, seen: now }); return [tx, tz]; }
    const moved = m ? Math.hypot(tx - m.tx, tz - m.tz) : Infinity;
    let stale = !m || moved > 1 || !m.path.length;
    if (m && now - m.seen > 0.6) { m.x = x; m.z = z; m.at = now; }
    if (m) m.seen = now;
    if (m && now - m.at > 1.2) {
      if (Math.hypot(x - m.x, z - m.z) < 0.3 || (m.path.length && !clear(x, z, m.path[0][0], m.path[0][1], r))) stale = true;
      m.x = x; m.z = z; m.at = now;
    }
    if (stale) {
      const t0 = performance.now();
      if (t0 - slot > 16) { slot = t0; spent = 0; }
      if (spent < 4) {
        memo.set(who, (m = { tx, tz, path: search(x, z, tx, tz, r), x, z, at: now, seen: now }));
        spent += performance.now() - t0 + 0.01;
      } else if (moved > 4) return [x, z];
    }
    if (!m) return [x, z];
    const p = m.path;
    while (p.length > 1 && (Math.hypot(p[0][0] - x, p[0][1] - z) < 0.2 || clear(x, z, p[1][0], p[1][1], r))) p.shift();
    return p.length ? p[0] : [x, z];
  };
}
