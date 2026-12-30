// Seeded chunk generator.
//
// Composition pipeline per chunk (all driven by hash(seed, cx, cz)):
//   1. border contracts  - both neighbours derive identical openings, so chunks always join.
//   2. BSP partition     - leaves are rooms / corridors of varied size (weighted, not uniform).
//   3. shape modules     - rectangles, L / notch / stepped / Z / cross rooms, corridor modules
//                          (taper, jog, alcoves, L / T / 4-way blocks), ceiling variants.
//   4. links             - spanning tree + weighted loops; doors, arches, wide openings, soffits.
//   5. furnish           - arch halls, pillar halls, hole fields, partial walls, cross walls.
//   6. guarantees        - cell-level connectivity, exit, red complex, fixtures.
import {
  C, N, H0, E, Z, RNG, hash32, hash01, Chunk, Leaf, Link, Feature,
} from "./core";

export interface Span {
  s: number;
  w: number;
  kind: number;
}

export function borderSpans(seed: number, axis: number, cx: number, cz: number): Span[] {
  const r = new RNG(hash32(seed, 0xb0 + axis, cx, cz));
  const count = r.weighted([[1, 0.42], [2, 0.36], [3, 0.17], [4, 0.05]] as const);
  const spans: Span[] = [];
  const occ = new Uint8Array(N);
  for (let k = 0; k < count; k++) {
    for (let attempt = 0; attempt < 10; attempt++) {
      const kind = r.weighted([[E.OPEN, 0.55], [E.DOOR, 0.41], [E.ARCH, 0.04]] as const);
      const w =
        kind === E.OPEN
          ? r.weighted([[2, 0.34], [3, 0.3], [4, 0.17], [5, 0.09], [7, 0.06], [10, 0.04]] as const)
          : kind === E.DOOR
          ? r.weighted([[1, 0.5], [2, 0.4], [3, 0.1]] as const)
          : r.weighted([[1, 0.5], [2, 0.5]] as const);
      const s = r.int(2, N - 2 - w);
      let ok = true;
      for (let q = s - 1; q <= s + w; q++) if (occ[q]) ok = false;
      if (!ok) continue;
      for (let q = s; q < s + w; q++) occ[q] = 1;
      spans.push({ s, w, kind });
      break;
    }
  }
  if (!spans.length) spans.push({ s: 12, w: 2, kind: E.OPEN });
  return spans;
}

export const coarse = (c: number) => Math.floor(c / 2);
export function isBlackoutChunk(seed: number, cx: number, cz: number): boolean {
  const a = coarse(cx), b = coarse(cz);
  if (Math.max(Math.abs(a), Math.abs(b)) <= 1) return false;
  return hash01(seed, 0xb1, a, b) < 0.055;
}
export function isRedChunk(seed: number, cx: number, cz: number): boolean {
  if (Math.max(Math.abs(cx), Math.abs(cz)) < 3) return false;
  if (isBlackoutChunk(seed, cx, cz)) return false;
  return hash01(seed, 0x4ed, cx, cz) < 0.007;
}
export function isExitChunk(seed: number, cx: number, cz: number): boolean {
  const open = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) >= 2 && !isBlackoutChunk(seed, x, z) && !isRedChunk(seed, x, z);
  if (!open(cx, cz)) return false;
  const bx = Math.floor(cx / EXIT_BLOCK), bz = Math.floor(cz / EXIT_BLOCK), spots: number[] = [];
  for (let n = 0; n < EXIT_BLOCK * EXIT_BLOCK; n++) if (open(bx * EXIT_BLOCK + (n % EXIT_BLOCK), bz * EXIT_BLOCK + Math.floor(n / EXIT_BLOCK))) spots.push(n);
  const mine = (cz - bz * EXIT_BLOCK) * EXIT_BLOCK + (cx - bx * EXIT_BLOCK);
  return spots[Math.floor(hash01(seed, 0xe41, bx, bz) * spots.length)] === mine;
}
const EXIT_BLOCK = 4;

type Rect = { x: number; z: number; w: number; h: number };

export function generateChunk(seed: number, cx: number, cz: number): Chunk {
  const ch = new Chunk(cx, cz);
  const r = new RNG(hash32(seed, 0xc0de, cx, cz));
  const isStart = cx === 0 && cz === 0;
  const blackout = isBlackoutChunk(seed, cx, cz);
  const red = isRedChunk(seed, cx, cz);
  ch.flavour = blackout ? "blackout" : red ? "red" : "normal";
  const idx = (i: number, j: number) => j * N + i;

  const sW = borderSpans(seed, 0, cx, cz);
  const sE = borderSpans(seed, 0, cx + 1, cz);
  const sN = borderSpans(seed, 1, cx, cz);
  const sS = borderSpans(seed, 1, cx, cz + 1);
  const prot = ch.protect;
  for (const s of sW) for (let q = s.s; q < s.s + s.w; q++) { prot[idx(0, q)] = 1; prot[idx(1, q)] = 1; }
  for (const s of sE) for (let q = s.s; q < s.s + s.w; q++) { prot[idx(N - 1, q)] = 1; prot[idx(N - 2, q)] = 1; }
  for (const s of sN) for (let q = s.s; q < s.s + s.w; q++) { prot[idx(q, 0)] = 1; prot[idx(q, 1)] = 1; }
  for (const s of sS) for (let q = s.s; q < s.s + s.w; q++) { prot[idx(q, N - 1)] = 1; prot[idx(q, N - 2)] = 1; }

  const leaves: Leaf[] = [];
  const mk = (x: number, z: number, w: number, h: number, extra: Partial<Leaf> = {}): Leaf => {
    const mn = Math.min(w, h), mx = Math.max(w, h);
    const leaf: Leaf = {
      id: leaves.length + 1, x, z, w, h,
      corridor: mn <= 4 && mx >= 3 * mn && mx >= 8,
      jog: 0, alcoves: false, module: "rect", solid: false,
      touches: x === 0 || z === 0 || x + w === N || z + h === N,
      zone: blackout ? Z.BLACKOUT : Z.NORMAL,
      inten: 1, grp: 0, locked: false, special: "", degree: 0, wide: false, fixKind: 0,
      ...extra,
    };
    leaves.push(leaf);
    return leaf;
  };
  const stack: Rect[] = [];
  if (red) {
    const rw = r.int(13, 15), rh = r.int(12, 14);
    const rx = r.int(6, N - 6 - rw), rz = r.int(6, N - 6 - rh);
    mk(rx, rz, rw, rh, { module: "red", special: "red", locked: true, zone: Z.RED });
    stack.push({ x: 0, z: 0, w: N, h: rz });
    stack.push({ x: 0, z: rz + rh, w: N, h: N - rz - rh });
    stack.push({ x: 0, z: rz, w: rx, h: rh });
    stack.push({ x: rx + rw, z: rz, w: N - rx - rw, h: rh });
  } else stack.push({ x: 0, z: 0, w: N, h: N });

  const targetTable: ReadonlyArray<readonly [number, number]> = blackout
    ? [[4, 0.36], [6, 0.34], [9, 0.22], [13, 0.08]]
    : isStart
    ? [[6, 0.3], [9, 0.45], [13, 0.25]]
    : [[5, 0.26], [8, 0.42], [12, 0.2], [18, 0.09], [24, 0.03]];

  while (stack.length) {
    const q = stack.pop()!;
    if (q.w < 1 || q.h < 1) continue;
    const big = Math.max(q.w, q.h), small = Math.min(q.w, q.h);
    const target = r.weighted(targetTable);
    if (small < 6 && big < 8) { mk(q.x, q.z, q.w, q.h); continue; }
    if (big <= target * 1.3 || (q.w <= 5 && q.h <= 5)) { mk(q.x, q.z, q.w, q.h); continue; }
    if (small >= 8 && big >= 12 && r.chance(blackout ? 0.4 : 0.34)) {
      const alongX = q.w === q.h ? r.chance(0.5) : q.w > q.h;
      const L = alongX ? q.w : q.h, S = alongX ? q.h : q.w;
      let cw = r.weighted([[1, 0.2], [2, 0.5], [3, 0.2], [4, 0.1]] as const);
      let jog = 0, alc = false;
      if (cw >= 2 && cw <= 3 && L >= 12 && r.chance(0.14)) jog = r.int(1, 2);
      else if (cw >= 2 && L >= 10 && r.chance(0.14)) alc = true;
      const lw = cw + jog + (alc ? 1 : 0);
      if (S - lw >= 6) {
        const edgeMode = r.chance(0.55);
        const off = edgeMode ? (r.chance(0.5) ? 0 : S - lw) : r.int(3, S - lw - 3);
        const rect: Rect = alongX ? { x: q.x, z: q.z + off, w: L, h: lw } : { x: q.x + off, z: q.z, w: lw, h: L };
        mk(rect.x, rect.z, rect.w, rect.h, { corridor: true, jog, alcoves: alc, module: jog ? "jog" : alc ? "alcoves" : "corridor" });
        if (off > 0) stack.push(alongX ? { x: q.x, z: q.z, w: L, h: off } : { x: q.x, z: q.z, w: off, h: L });
        const rest = S - off - lw;
        if (rest > 0) stack.push(alongX ? { x: q.x, z: q.z + off + lw, w: L, h: rest } : { x: q.x + off + lw, z: q.z, w: rest, h: L });
        continue;
      }
    }
    const splitX = q.w === q.h ? r.chance(0.5) : q.w > q.h;
    const len = splitX ? q.w : q.h;
    const min = 3;
    if (len < 2 * min) { mk(q.x, q.z, q.w, q.h); continue; }
    const pos = Math.max(min, Math.min(len - min, Math.round(len * r.range(0.32, 0.68))));
    if (splitX) {
      stack.push({ x: q.x, z: q.z, w: pos, h: q.h });
      stack.push({ x: q.x + pos, z: q.z, w: q.w - pos, h: q.h });
    } else {
      stack.push({ x: q.x, z: q.z, w: q.w, h: pos });
      stack.push({ x: q.x, z: q.z + pos, w: q.w, h: q.h - pos });
    }
  }
  ch.leaves = leaves;
  for (const lf of leaves) {
    for (let j = lf.z; j < lf.z + lf.h; j++) for (let i = lf.x; i < lf.x + lf.w; i++) {
      ch.region[idx(i, j)] = lf.id;
      ch.zone[idx(i, j)] = lf.zone;
    }
  }

  const carve = (x: number, z: number, w: number, h: number) => {
    for (let j = z; j < z + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < N && j < N) ch.solid[idx(i, j)] = 1;
  };
  const setCeil = (x: number, z: number, w: number, h: number, v: number, skipRing = true) => {
    for (let j = z; j < z + h; j++) for (let i = x; i < x + w; i++) {
      if (skipRing && (i === 0 || j === 0 || i === N - 1 || j === N - 1)) continue;
      const c = idx(i, j);
      if (prot[c]) continue;
      ch.ceil[c] = v;
    }
  };

  for (const lf of leaves) {
    lf.inten = r.chance(0.08) ? r.range(0.5, 0.68) : r.range(0.8, 1.12);
    lf.grp = r.weighted([[0, 0.8], [1, 0.11], [2, 0.09]] as const);
    if (lf.special === "red") { shapeRed(lf); continue; }
    const { x, z, w, h } = lf;
    const mn = Math.min(w, h), mx = Math.max(w, h);
    if (lf.corridor) {
      const alongX = w >= h;
      const L = alongX ? w : h, W = alongX ? h : w;
      const lane = (p: number, l: number) => (alongX ? [x + p, z + l] : [x + l, z + p]);
      const fill = (p: number, l: number) => { const [a, b] = lane(p, l); carve(a, b, 1, 1); };
      if (lf.jog) {
        const cwid = W - lf.jog;
        const flip = r.chance(0.5);
        const mid = Math.floor(L / 2) + r.int(-1, 1);
        for (let p = 0; p < L; p++) for (let l = 0; l < W; l++) {
          const second = p >= mid;
          const lo = second === flip ? lf.jog : 0;
          if (l < lo || l >= lo + cwid) fill(p, l);
        }
      } else if (lf.alcoves) {
        const base = W - 1;
        const side = r.chance(0.5);
        const gap = r.int(2, 3), ab = r.int(1, 2);
        for (let p = 0; p < L; p++) {
          const inAlc = p >= 2 && p < L - 2 && (p - 2) % (gap + ab) >= gap;
          if (!inAlc) fill(p, side ? base : 0);
        }
      } else if (W >= 2 && L >= 8 && !lf.touches && r.chance(0.16)) {
        const delta = Math.min(W - 1, r.int(1, 2));
        const flip = r.chance(0.5), both = r.chance(0.4);
        for (let p = 0; p < L; p++) {
          const cut = Math.round((delta * p) / (L - 1));
          for (let k = 0; k < cut; k++) {
            if (both) { fill(p, flip ? k : W - 1 - k); if (k + 1 < cut) fill(p, flip ? W - 1 - k : k); }
            else fill(p, flip ? k : W - 1 - k);
          }
        }
        lf.module = "taper";
      }
      continue;
    }
    const opts: [string, number][] = [["rect", 60]];
    if (mn >= 6) opts.push(["L", 6], ["zshape", 2.4], ["cross", 2]);
    if (mn >= 5) opts.push(["notch", 4], ["stepped", 2.2], ["bays", 3.4]);
    if (mn >= 7 && mx <= 15) opts.push(["Lcorr", 3], ["Tcorr", 2], ["X4", 2.2]);
    if (!lf.touches && mn <= 5 && !isStart) opts.push(["solid", 2.2]);
    const mod = r.weighted(opts);
    lf.module = mod;
    const corner = r.int(0, 3);
    const cw = () => r.int(2, Math.max(2, Math.min(w - 3, Math.floor(w * 0.55))));
    const chh = () => r.int(2, Math.max(2, Math.min(h - 3, Math.floor(h * 0.55))));
    if (mod === "L") {
      const a = cw(), b = chh();
      carve(corner & 1 ? x + w - a : x, corner & 2 ? z + h - b : z, a, b);
    } else if (mod === "zshape") {
      const a = cw(), b = chh();
      carve(x, z, a, b);
      carve(x + w - a, z + h - b, a, b);
    } else if (mod === "cross") {
      const a = Math.max(2, Math.floor((w - 3) / 2)), b = Math.max(2, Math.floor((h - 3) / 2));
      carve(x, z, a, b); carve(x + w - a, z, a, b); carve(x, z + h - b, a, b); carve(x + w - a, z + h - b, a, b);
    } else if (mod === "notch") {
      for (let k = 0; k < 4; k++) if (r.chance(0.55)) {
        const a = r.int(1, 2), b = r.int(1, 2);
        carve(k & 1 ? x + w - a : x, k & 2 ? z + h - b : z, a, b);
      }
    } else if (mod === "stepped") {
      const steps = Math.min(3, Math.floor(mn / 2) - 1) + 1;
      for (let s = 0; s < steps; s++) {
        const a = (steps - s) * 1, b = 1;
        const zz = corner & 2 ? z + h - 1 - s : z + s;
        carve(corner & 1 ? x + w - a - 1 : x, zz, a + 1, b);
      }
    } else if (mod === "bays") {
      const side = r.int(0, 3);
      const horiz = side < 2;
      const len = horiz ? w : h;
      const gap = r.int(2, 3), tooth = r.int(2, 3);
      for (let p = 2; p < len - 2; p++) {
        if ((p - 2) % (gap + tooth) < tooth) {
          if (horiz) carve(x + p, side === 0 ? z : z + h - 1, 1, 1);
          else carve(side === 2 ? x : x + w - 1, z + p, 1, 1);
        }
      }
    } else if (mod === "Lcorr" || mod === "Tcorr" || mod === "X4") {
      const aw = r.int(2, 3);
      const off = r.int(0, 3);
      const mx0 = Math.floor((w - aw) / 2), mz0 = Math.floor((h - aw) / 2);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        let open = false;
        const ii = off & 1 ? w - 1 - i : i, jj = off & 2 ? h - 1 - j : j;
        if (mod === "Lcorr") open = jj < aw || ii < aw;
        else if (mod === "Tcorr") open = jj < aw || (ii >= mx0 && ii < mx0 + aw);
        else open = (jj >= mz0 && jj < mz0 + aw) || (ii >= mx0 && ii < mx0 + aw);
        if (!open) carve(x + i, z + j, 1, 1);
      }
    } else if (mod === "solid") {
      lf.solid = true;
      carve(x, z, w, h);
    }
    if (mod !== "solid") {
      if (!lf.touches && mn >= 6 && r.chance(0.055)) {
        const hgt = r.pick([3.6, 4.2, 5.4]);
        setCeil(x, z, w, h, hgt); lf.module += "+tall"; lf.inten *= 1.25;
      } else if (mn >= 8 && r.chance(0.045)) {
        setCeil(x + 2, z + 2, w - 4, h - 4, 3.3); lf.module += "+coffer";
      } else if (mn >= 5 && r.chance(0.05)) {
        const d = 2, side = r.int(0, 3);
        if (side === 0) setCeil(x, z, w, d, 2.35); else if (side === 1) setCeil(x, z + h - d, w, d, 2.35);
        else if (side === 2) setCeil(x, z, d, h, 2.35); else setCeil(x + w - d, z, d, h, 2.35);
        lf.module += "+bulkhead";
      } else if (mn >= 7 && mx >= 10 && r.chance(0.04)) {
        if (w >= h) setCeil(x + Math.floor(w / 2), z, Math.ceil(w / 2), h, 3.3); else setCeil(x, z + Math.floor(h / 2), w, Math.ceil(h / 2), 3.3);
        lf.module += "+split";
      }
    }
    if (mx >= 2.0 * mn && mn >= 5) lf.wide = true;
    if (mn >= 11 && mx >= 11) lf.wide = lf.wide || r.chance(0.5);
  }

  for (const lf of leaves) {
    if (lf.special) continue;
    let hit = false;
    for (let j = lf.z; j < lf.z + lf.h && !hit; j++) for (let i = lf.x; i < lf.x + lf.w; i++) if (prot[idx(i, j)] && ch.solid[idx(i, j)]) { hit = true; break; }
    if (!hit) continue;
    for (let j = lf.z; j < lf.z + lf.h; j++) for (let i = lf.x; i < lf.x + lf.w; i++) ch.solid[idx(i, j)] = 0;
    lf.solid = false; lf.jog = 0; lf.alcoves = false;
    const suffix = lf.module.includes("+") ? lf.module.slice(lf.module.indexOf("+")) : "";
    lf.module = (lf.corridor ? "corridor" : "rect") + suffix;
  }
  for (let c = 0; c < N * N; c++) if (prot[c]) { ch.solid[c] = 0; ch.ceil[c] = H0; }
  for (const lf of leaves) {
    let any = false;
    for (let j = lf.z; j < lf.z + lf.h && !any; j++) for (let i = lf.x; i < lf.x + lf.w; i++) if (!ch.solid[idx(i, j)]) { any = true; break; }
    if (!any) lf.solid = true;
  }

  function shapeRed(lf: Leaf) {
    ch.redCore = { x0: lf.x, z0: lf.z, x1: lf.x + lf.w - 1, z1: lf.z + lf.h - 1 };
    for (let j = lf.z; j < lf.z + lf.h; j++) for (let i = lf.x; i < lf.x + lf.w; i++) ch.ceil[idx(i, j)] = 2.55;
    lf.inten = 0.4;
    lf.grp = 0;
  }

  const border = (ax: 0 | 1, k: number): number => {
    const spans = ax === 0 ? sW : sN;
    for (const s of spans) if (k >= s.s && k < s.s + s.w) return s.kind;
    return E.WALL;
  };
  const baseEdge = (a: number, b: number) => {
    const sa = ch.solid[a], sb = ch.solid[b];
    if (sa && sb) return E.OPEN;
    if (sa !== sb) return E.WALL;
    return ch.region[a] !== ch.region[b] ? E.WALL : E.OPEN;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const c = idx(i, j);
    ch.ev[c] = i === 0 ? border(0, j) : baseEdge(c - 1, c);
    ch.eh[c] = j === 0 ? border(1, i) : baseEdge(c - N, c);
  }
  const setE = (ax: 0 | 1, i: number, j: number, t: number) => {
    if (i < 0 || j < 0 || i >= N || j >= N) return;
    (ax === 0 ? ch.ev : ch.eh)[idx(i, j)] = t;
  };
  const getE = (ax: 0 | 1, i: number, j: number) => (ax === 0 ? ch.ev : ch.eh)[idx(i, j)];

  let redLeaf: Leaf | null = null;
  for (const lf of leaves) if (lf.special === "red") redLeaf = lf;
  if (redLeaf) {
    const { x, z, w, h } = redLeaf;
    const ix0 = x + 2, iz0 = z + 2, ix1 = x + w - 3, iz1 = z + h - 3;
    for (let j = iz0; j <= iz1; j++) { setE(0, ix0, j, E.WALL); setE(0, ix1 + 1, j, E.WALL); }
    for (let i = ix0; i <= ix1; i++) { setE(1, i, iz0, E.WALL); setE(1, i, iz1 + 1, E.WALL); }
    const mxx = Math.floor((ix0 + ix1) / 2) + 1, mzz = Math.floor((iz0 + iz1) / 2) + 1;
    for (let j = iz0; j <= iz1; j++) setE(0, mxx, j, E.WALL);
    for (let i = ix0; i <= ix1; i++) setE(1, i, mzz, E.WALL);
    setE(1, r.int(ix0 + 1, mxx - 2), iz0, E.DOOR);
    setE(0, ix1 + 1, r.int(iz0 + 1, mzz - 2), E.DOOR);
    setE(1, r.int(mxx + 1, ix1 - 1), iz1 + 1, E.DOOR);
    setE(0, ix0, r.int(mzz + 1, iz1 - 1), E.DOOR);
    setE(0, mxx, r.int(iz0 + 1, mzz - 1), E.DOOR);
    setE(1, r.int(mxx + 1, ix1), mzz, E.DOOR);
    setE(0, mxx, r.int(mzz + 1, iz1), E.DOOR);
    setE(1, r.int(ix0, mxx - 1), mzz, E.DOOR);
    const rmid = Math.floor(w / 2);
    setE(0, x + rmid, z, E.WALL); setE(0, x + rmid, z + 1, E.WALL);
    setE(0, x + rmid, z + h - 1, E.WALL); setE(0, x + rmid, z + h - 2, E.WALL);
  }

  type EP = { ax: 0 | 1; i: number; j: number };
  const pairEdges = new Map<number, EP[]>();
  const pk = (a: number, b: number) => (a < b ? a * 64 + b : b * 64 + a);
  const floorAt = (c: number) => !ch.solid[c];
  for (let j = 0; j < N; j++) for (let i = 1; i < N; i++) {
    const c = idx(i, j);
    if (floorAt(c) && floorAt(c - 1) && ch.region[c] !== ch.region[c - 1] && ch.ev[c] === E.WALL) {
      const k = pk(ch.region[c], ch.region[c - 1]);
      (pairEdges.get(k) ?? pairEdges.set(k, []).get(k)!).push({ ax: 0, i, j });
    }
  }
  for (let j = 1; j < N; j++) for (let i = 0; i < N; i++) {
    const c = idx(i, j);
    if (floorAt(c) && floorAt(c - N) && ch.region[c] !== ch.region[c - N] && ch.eh[c] === E.WALL) {
      const k = pk(ch.region[c], ch.region[c - N]);
      (pairEdges.get(k) ?? pairEdges.set(k, []).get(k)!).push({ ax: 1, i, j });
    }
  }
  const runsOf = (list: EP[]): EP[][] => {
    const s = [...list].sort((p, q) => p.ax - q.ax || (p.ax === 0 ? p.i - q.i || p.j - q.j : p.j - q.j || p.i - q.i));
    const runs: EP[][] = [];
    let cur: EP[] = [];
    for (const e of s) {
      const prev = cur[cur.length - 1];
      if (prev && prev.ax === e.ax && (e.ax === 0 ? prev.i === e.i && prev.j + 1 === e.j : prev.j === e.j && prev.i + 1 === e.i)) cur.push(e);
      else { if (cur.length) runs.push(cur); cur = [e]; }
    }
    if (cur.length) runs.push(cur);
    return runs;
  };
  const leafById = (id: number) => leaves[id - 1];
  const keepCells = new Set<number>();
  const addKeep = (i: number, j: number, rad: number) => {
    for (let b = -rad; b <= rad; b++) for (let a = -rad; a <= rad; a++) {
      const ii = i + a, jj = j + b;
      if (ii >= 0 && jj >= 0 && ii < N && jj < N) keepCells.add(idx(ii, jj));
    }
  };
  const links: Link[] = [];
  const nLinks = new Map<number, number>();
  const bump = (id: number) => nLinks.set(id, (nLinks.get(id) ?? 0) + 1);

  const makeLink = (a: number, b: number, style?: { kind: number; w: number; soffit?: boolean; pillar?: boolean }): Link | null => {
    const runs = runsOf(pairEdges.get(pk(a, b)) ?? []);
    if (!runs.length) return null;
    const la = leafById(a), lb = leafById(b);
    const narrow = Math.min(la.corridor ? Math.min(la.w, la.h) : 99, lb.corridor ? Math.min(lb.w, lb.h) : 99);
    const st = style ?? r.weighted([
      [{ kind: E.DOOR, w: 1 }, 0.5], [{ kind: E.DOOR, w: 2 }, 0.1], [{ kind: E.DOOR, w: 3 }, 0.02],
      [{ kind: E.OPEN, w: 2 }, 0.1], [{ kind: E.OPEN, w: 3 }, 0.07], [{ kind: E.OPEN, w: r.int(4, 7) }, 0.06],
      [{ kind: E.OPEN, w: 2, soffit: true }, 0.05], [{ kind: E.OPEN, w: 1 }, 0.05],
      [{ kind: E.OPEN, w: 3, pillar: true }, 0.02],
    ] as const);
    const total = runs.reduce((s, q) => s + q.length, 0);
    let pick = r.next() * total;
    let run = runs[0];
    for (const q of runs) { pick -= q.length; if (pick <= 0) { run = q; break; } }
    const w = Math.max(1, Math.min(st.w, run.length, narrow));
    const start = r.int(0, run.length - w);
    const edges = run.slice(start, start + w);
    for (const e of edges) setE(e.ax, e.i, e.j, st.kind);
    const link: Link = { a, b, kind: st.kind, edges: edges.map((e) => ({ ax: e.ax, i: e.i, j: e.j })), locked: false };
    links.push(link);
    bump(a); bump(b);
    for (const e of edges) { addKeep(e.i, e.j, 2); addKeep(e.ax === 0 ? e.i - 1 : e.i, e.ax === 0 ? e.j : e.j - 1, 2); }
    if ((st as { soffit?: boolean }).soffit) {
      for (const e of edges) for (const [ci, cj] of [[e.i, e.j], [e.ax === 0 ? e.i - 1 : e.i, e.ax === 0 ? e.j : e.j - 1]]) {
        for (let b2 = -1; b2 <= 1; b2++) for (let a2 = -1; a2 <= 1; a2++) {
          const ii = ci + a2, jj = cj + b2;
          if (ii < 1 || jj < 1 || ii >= N - 1 || jj >= N - 1) continue;
          const c = idx(ii, jj);
          if (!ch.solid[c] && !prot[c] && (ch.region[c] === a || ch.region[c] === b) && ch.ceil[c] === H0) ch.ceil[c] = 2.35;
        }
      }
    }
    if ((st as { pillar?: boolean }).pillar && edges.length >= 3) {
      const e = edges[1];
      const ci = e.ax === 0 ? e.i : e.i, cj = e.ax === 0 ? e.j : e.j;
      const c = idx(ci, cj);
      if (!ch.solid[c] && !prot[c]) {
        ch.pillars.push({ x: (cx * N + ci + 0.5) * C, z: (cz * N + cj + 0.5) * C, w: 0.9, d: 0.9, ci: c });
      }
    }
    return link;
  };

  const parent = new Map<number, number>();
  const find = (a: number): number => { let p = parent.get(a) ?? a; if (p !== a) { p = find(p); parent.set(a, p); } return p; };
  const union = (a: number, b: number) => parent.set(find(a), find(b));
  const pairs = r.shuffle([...pairEdges.keys()].map((k) => [Math.floor(k / 64), k % 64] as [number, number]));
  const ok = (id: number) => !leafById(id).solid && leafById(id).special !== "red";
  const extra: [number, number][] = [];
  for (const [a, b] of pairs) {
    if (!ok(a) || !ok(b)) continue;
    if (find(a) !== find(b)) { if (makeLink(a, b)) union(a, b); } else extra.push([a, b]);
  }
  for (const [a, b] of extra) {
    const la = leafById(a), lb = leafById(b);
    const p = la.wide || lb.wide ? 0.85 : la.corridor && lb.corridor ? 0.45 : 0.24;
    if (r.chance(p)) makeLink(a, b);
  }
  if (redLeaf) {
    let best: [number, number] | null = null, bestN = 0;
    for (const [k, v] of pairEdges) {
      const a = Math.floor(k / 64), b = k % 64;
      if ((a === redLeaf.id || b === redLeaf.id) && v.length > bestN && ok(a === redLeaf.id ? b : a)) { bestN = v.length; best = [a, b]; }
    }
    if (best) {
      const l = makeLink(best[0], best[1], { kind: E.DOOR, w: 1 });
      if (l) { l.locked = true; ch.redEntrance = l.edges.map((e) => ({ ...e })); }
    }
  }
  for (const lf of leaves) lf.degree = nLinks.get(lf.id) ?? 0;
  ch.links = links;

  const lockLeaf = (lf: Leaf) => {
    lf.locked = true;
    for (let j = lf.z - 1; j <= lf.z + lf.h; j++) for (let i = lf.x - 1; i <= lf.x + lf.w; i++) if (i >= 0 && j >= 0 && i < N && j < N) ch.lock[idx(i, j)] = 1;
  };
  const rectLeafFree = (lf: Leaf) => {
    for (let j = lf.z; j < lf.z + lf.h; j++) for (let i = lf.x; i < lf.x + lf.w; i++) if (ch.solid[idx(i, j)]) return false;
    return true;
  };
  const addPillar = (ci: number, cj: number, w = 0.9, d = 0.9) => {
    const c = idx(ci, cj);
    if (ci < 2 || cj < 2 || ci > N - 3 || cj > N - 3) return;
    if (ch.solid[c] || ch.hole[c] || prot[c] || keepCells.has(c)) return;
    if (ch.pillars.some((p) => p.ci === c)) return;
    ch.pillars.push({ x: (cx * N + ci + 0.5) * C, z: (cz * N + cj + 0.5) * C, w, d, ci: c });
  };

  if (!blackout) {
    for (const lf of leaves) {
      if (lf.solid || lf.special || lf.corridor || lf.module !== "rect" || lf.w < 5 || lf.h < 4) continue;
      const p = lf.degree <= 1 ? 0.15 : lf.degree === 2 && lf.w * lf.h <= 70 ? 0.05 : 0;
      if (p === 0 || isStart || !r.chance(p)) continue;
      lf.module = "arch";
      lf.zone = Z.ARCH;
      for (let j = lf.z; j < lf.z + lf.h; j++) for (let i = lf.x; i < lf.x + lf.w; i++) ch.zone[idx(i, j)] = Z.ARCH;
      lockLeaf(lf);
      let made = 0;
      const mine: EP[] = [];
      for (const [k, v] of pairEdges) {
        const a = Math.floor(k / 64), b = k % 64;
        const other = a === lf.id ? b : b === lf.id ? a : 0;
        if (!other) continue;
        const ol = leafById(other);
        if (ol.special || ol.solid) continue;
        for (const e of v) if (getE(e.ax, e.i, e.j) === E.WALL) mine.push(e);
      }
      for (const run of runsOf(mine)) {
        if (made >= 5 || run.length < 3) continue;
        for (let q = 1; q < run.length - 1 && made < 5; q += 2) {
          const e = run[q];
          setE(e.ax, e.i, e.j, E.ARCH);
          const l: Link = { a: lf.id, b: 0, kind: E.ARCH, edges: [{ ax: e.ax, i: e.i, j: e.j }], locked: true };
          links.push(l);
          made++;
          addKeep(e.i, e.j, 1);
        }
      }
      if (Math.max(lf.w, lf.h) >= 8 && Math.min(lf.w, lf.h) >= 5 && r.chance(0.65)) {
        const vert = lf.w >= lf.h;
        const phase = r.int(0, 2);
        if (vert) {
          const px = lf.x + Math.floor(lf.w / 2);
          for (let q = 0; q < lf.h; q++) setE(0, px, lf.z + q, q === 0 || q === lf.h - 1 || (q + phase) % 3 === 0 ? E.WALL : E.ARCH);
        } else {
          const pz = lf.z + Math.floor(lf.h / 2);
          for (let q = 0; q < lf.w; q++) setE(1, lf.x + q, pz, q === 0 || q === lf.w - 1 || (q + phase) % 3 === 0 ? E.WALL : E.ARCH);
        }
      }
      lf.inten *= 0.9;
    }
  }

  for (const lf of leaves) {
    if (lf.solid || lf.special || lf.corridor || lf.module.startsWith("arch")) continue;
    const mn = Math.min(lf.w, lf.h);
    const p = blackout ? 0.1 : isStart ? 0 : lf.wide ? 0.3 : 0.14;
    if (mn < 7 || !rectLeafFree(lf) || !r.chance(p)) continue;
    const variant = r.weighted([["grid", 3], ["double", 2], ["stagger", 2.2], ["cluster", 1.2], ["perimeter", 1.5], ["piers", 1.2]] as const);
    const sx = r.int(3, 5), sz = r.int(3, 5);
    const ox = lf.x + 2, oz = lf.z + 2;
    const sz0 = r.pick([0.9, 0.9, 1.0, 1.1]);
    lf.module += "+pillars:" + variant;
    if (variant === "grid" || variant === "stagger") {
      let row = 0;
      for (let j = oz; j < lf.z + lf.h - 1; j += sz, row++) for (let i = ox + (variant === "stagger" && row % 2 ? Math.floor(sx / 2) : 0); i < lf.x + lf.w - 1; i += sx) addPillar(i, j, sz0, sz0);
    } else if (variant === "double") {
      if (lf.w >= lf.h) { const a = lf.z + Math.floor(lf.h / 3), b = lf.z + Math.floor((2 * lf.h) / 3); for (let i = ox; i < lf.x + lf.w - 1; i += sx) { addPillar(i, a, sz0, sz0); addPillar(i, b, sz0, sz0); } }
      else { const a = lf.x + Math.floor(lf.w / 3), b = lf.x + Math.floor((2 * lf.w) / 3); for (let j = oz; j < lf.z + lf.h - 1; j += sz) { addPillar(a, j, sz0, sz0); addPillar(b, j, sz0, sz0); } }
    } else if (variant === "cluster") {
      const groups = r.int(2, 4);
      for (let g = 0; g < groups; g++) {
        const gi = r.int(lf.x + 2, lf.x + lf.w - 4), gj = r.int(lf.z + 2, lf.z + lf.h - 4);
        const kind = r.int(0, 2);
        const offs = kind === 0 ? [[0, 0], [1, 0]] : kind === 1 ? [[0, 0], [2, 0], [0, 2]] : [[0, 0], [0, 1], [1, 1]];
        for (const [a, b] of offs) addPillar(gi + a, gj + b, sz0, sz0);
      }
    } else if (variant === "perimeter") {
      for (let i = lf.x + 2; i < lf.x + lf.w - 2; i += sx) { addPillar(i, lf.z + 1, 0.8, 0.8); addPillar(i, lf.z + lf.h - 2, 0.8, 0.8); }
      for (let j = lf.z + 2 + sz; j < lf.z + lf.h - 3; j += sz) { addPillar(lf.x + 1, j, 0.8, 0.8); addPillar(lf.x + lf.w - 2, j, 0.8, 0.8); }
      addPillar(lf.x + Math.floor(lf.w / 2), lf.z + Math.floor(lf.h / 2), 1.0, 1.0);
    } else {
      const wide = r.chance(0.5);
      for (let j = oz; j < lf.z + lf.h - 1; j += sz + 1) for (let i = ox; i < lf.x + lf.w - 1; i += sx + 1) addPillar(i, j, wide ? 1.8 : 0.9, wide ? 0.9 : 1.8);
    }
  }

  if (!blackout && !isStart && Math.max(Math.abs(cx), Math.abs(cz)) >= 2) {
    for (const lf of leaves) {
      if (lf.solid || lf.special || lf.corridor || lf.module !== "rect" || lf.w < 12 || lf.h < 10) continue;
      if (!r.chance(0.2)) continue;
      const variant = r.weighted([["grid", 3], ["rows", 2], ["blob", 2], ["blocks", 2]] as const);
      lf.module += "+holes:" + variant;
      const x0 = lf.x + 3, z0 = lf.z + 3, x1 = lf.x + lf.w - 4, z1 = lf.z + lf.h - 4;
      const put = (i: number, j: number) => {
        if (i < x0 || j < z0 || i > x1 || j > z1) return;
        const c = idx(i, j);
        if (ch.solid[c] || keepCells.has(c) || prot[c] || ch.pillars.some((p) => p.ci === c)) return;
        ch.hole[c] = 1;
      };
      if (variant === "grid") {
        const g = r.int(2, 3);
        for (let j = z0; j <= z1; j += g) for (let i = x0; i <= x1; i += g) put(i, j);
      } else if (variant === "rows") {
        const g = r.int(2, 3);
        const horiz = lf.w >= lf.h;
        for (let row = 0; row < r.int(2, 4); row++) {
          const base = (horiz ? z0 : x0) + row * 3;
          for (let q = horiz ? x0 : z0; q <= (horiz ? x1 : z1); q += g) horiz ? put(q, base) : put(base, q);
        }
      } else if (variant === "blocks") {
        const bs = r.int(2, 3), gap = r.int(3, 4);
        for (let j = z0; j + bs - 1 <= z1; j += bs + gap) for (let i = x0; i + bs - 1 <= x1; i += bs + gap) for (let b = 0; b < bs; b++) for (let a = 0; a < bs; a++) put(i + a, j + b);
      } else {
        let ci = r.int(x0 + 2, x1 - 2), cj = r.int(z0 + 2, z1 - 2);
        const n = r.int(10, 22);
        for (let k = 0; k < n; k++) {
          put(ci, cj);
          const d = r.int(0, 3);
          ci += d === 0 ? 1 : d === 1 ? -1 : 0; cj += d === 2 ? 1 : d === 3 ? -1 : 0;
        }
      }
    }
  }

  const addFeature = (f: Feature) => {
    ch.features.push(f);
    if (f.on) for (const e of f.edges) setE(e.ax, e.i, e.j, e.type);
  };
  for (const lf of leaves) {
    if (lf.solid || lf.special || lf.locked) continue;
    if (!lf.corridor && lf.module === "rect" && lf.w >= 11 && lf.h >= 9 && !blackout) {
      const stubs = r.int(2, 5);
      const used = new Set<number>();
      for (let s = 0; s < stubs; s++) {
        const len = r.int(3, 7), vert = r.chance(0.5);
        const i0 = r.int(lf.x + 3, lf.x + lf.w - 3 - (vert ? 0 : len));
        const j0 = r.int(lf.z + 3, lf.z + lf.h - 3 - (vert ? len : 0));
        const edges: Feature["edges"] = [];
        let bad = false;
        for (let q = 0; q < len; q++) {
          const i = vert ? i0 : i0 + q, j = vert ? j0 + q : j0;
          for (let b = -2; b <= 1; b++) for (let a = -2; a <= 1; a++) { const cc = idx(Math.min(N - 1, Math.max(0, i + a)), Math.min(N - 1, Math.max(0, j + b))); if (used.has(cc) || keepCells.has(cc)) bad = true; }
          edges.push({ ax: vert ? 0 : 1, i, j, type: E.WALL });
        }
        if (bad || edges.some((e) => ch.pillars.some((p) => p.ci === idx(e.i, e.j)))) continue;
        for (const e of edges) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) used.add(idx(Math.min(N - 1, Math.max(0, e.i + a)), Math.min(N - 1, Math.max(0, e.j + b))));
        addFeature({ kind: "stub", leaf: lf.id, edges, on: true });
      }
      if (ch.features.length) lf.module += "+partials";
    }
    if (lf.corridor && lf.module === "corridor" && Math.max(lf.w, lf.h) >= 11) {
      const alongX = lf.w >= lf.h;
      const L = alongX ? lf.w : lf.h, W = alongX ? lf.h : lf.w;
      const p = r.int(4, L - 5);
      const doorLane = r.int(0, W - 1);
      const edges: Feature["edges"] = [];
      for (let l = 0; l < W; l++) {
        const i = alongX ? lf.x + p : lf.x + l, j = alongX ? lf.z + l : lf.z + p;
        edges.push({ ax: alongX ? 0 : 1, i, j, type: l === doorLane ? E.DOOR : E.WALL });
      }
      const conflicts = edges.some((e) => keepCells.has(idx(e.i, e.j)) || keepCells.has(idx(alongX ? e.i - 1 : e.i, alongX ? e.j : e.j - 1)));
      if (!conflicts) addFeature({ kind: "cross", leaf: lf.id, edges, on: r.chance(0.35) });
    }
  }

  const passable = (t: number) => t === E.OPEN || t === E.DOOR || t === E.ARCH;
  const walk = (c: number) => !ch.solid[c] && !ch.hole[c];
  const components = () => {
    const comp = new Int16Array(N * N).fill(-1);
    let nc = 0;
    const q: number[] = [];
    for (let s = 0; s < N * N; s++) {
      if (comp[s] >= 0 || !walk(s)) continue;
      comp[s] = nc; q.length = 0; q.push(s);
      while (q.length) {
        const c = q.pop()!;
        const i = c % N, j = (c / N) | 0;
        if (i + 1 < N && comp[c + 1] < 0 && walk(c + 1) && passable(ch.ev[c + 1])) { comp[c + 1] = nc; q.push(c + 1); }
        if (i > 0 && comp[c - 1] < 0 && walk(c - 1) && passable(ch.ev[c])) { comp[c - 1] = nc; q.push(c - 1); }
        if (j + 1 < N && comp[c + N] < 0 && walk(c + N) && passable(ch.eh[c + N])) { comp[c + N] = nc; q.push(c + N); }
        if (j > 0 && comp[c - N] < 0 && walk(c - N) && passable(ch.eh[c])) { comp[c - N] = nc; q.push(c - N); }
      }
      nc++;
    }
    return { comp, nc };
  };
  for (let guard = 0; guard < 40; guard++) {
    const { comp, nc } = components();
    if (nc <= 1) break;
    let done = false;
    for (let j = 0; j < N && !done; j++) for (let i = 1; i < N && !done; i++) {
      const c = idx(i, j);
      if (comp[c] >= 0 && comp[c - 1] >= 0 && comp[c] !== comp[c - 1] && ch.ev[c] === E.WALL) { ch.ev[c] = E.DOOR; done = true; }
    }
    for (let j = 1; j < N && !done; j++) for (let i = 0; i < N && !done; i++) {
      const c = idx(i, j);
      if (comp[c] >= 0 && comp[c - N] >= 0 && comp[c] !== comp[c - N] && ch.eh[c] === E.WALL) { ch.eh[c] = E.DOOR; done = true; }
    }
    if (!done) {
      const par = new Int32Array(N * N).fill(-2);
      const q: number[] = [];
      for (let c = 0; c < N * N; c++) if (comp[c] === 0) { par[c] = -1; q.push(c); }
      let hit = -1;
      for (let h = 0; h < q.length && hit < 0; h++) {
        const c = q[h], i = c % N, j = (c / N) | 0;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
          const n = idx(ii, jj);
          if (par[n] !== -2) continue;
          par[n] = c; q.push(n);
          if (comp[n] > 0) { hit = n; break; }
        }
      }
      if (hit < 0) break;
      const path: number[] = [];
      const pathEdges = new Set<string>();
      for (let c = hit; c >= 0; c = par[c]) {
        ch.solid[c] = 0; ch.hole[c] = 0;
        path.push(c);
        const p = par[c];
        if (p < 0) break;
        const i = c % N, j = (c / N) | 0, pi = p % N, pj = (p / N) | 0;
        if (pj === j) { setE(0, Math.max(i, pi), j, E.OPEN); pathEdges.add("0," + Math.max(i, pi) + "," + j); }
        else { setE(1, i, Math.max(j, pj), E.OPEN); pathEdges.add("1," + i + "," + Math.max(j, pj)); }
      }
      for (const c of path) {
        const i = c % N, j = (c / N) | 0;
        if (i > 0 && !pathEdges.has("0," + i + "," + j)) ch.ev[c] = baseEdge(c - 1, c);
        if (i + 1 < N && !pathEdges.has("0," + (i + 1) + "," + j)) ch.ev[c + 1] = baseEdge(c, c + 1);
        if (j > 0 && !pathEdges.has("1," + i + "," + j)) ch.eh[c] = baseEdge(c - N, c);
        if (j + 1 < N && !pathEdges.has("1," + i + "," + (j + 1))) ch.eh[c + N] = baseEdge(c, c + N);
      }
    }
  }

  if (isExitChunk(seed, cx, cz)) {
    const cands = leaves.filter((l) => !l.solid && !l.special && !l.corridor && l.degree === 1 && l.module === "rect" && l.w >= 4 && l.h >= 4 && l.zone === Z.NORMAL);
    r.shuffle(cands);
    const spare = leaves.filter((l) => !cands.includes(l) && !l.solid && !l.special && l.w >= 3 && l.h >= 1 && l.zone !== Z.BLACKOUT && l.zone !== Z.RED);
    for (const lf of [...cands, ...spare]) {
      const wallRuns: EP[] = [];
      for (let q = 0; q < lf.w; q++) {
        const i = lf.x + q;
        if (lf.z > 0) wallRuns.push({ ax: 1, i, j: lf.z });
        if (lf.z + lf.h < N) wallRuns.push({ ax: 1, i, j: lf.z + lf.h });
      }
      for (let q = 0; q < lf.h; q++) {
        const j = lf.z + q;
        if (lf.x > 0) wallRuns.push({ ax: 0, i: lf.x, j });
        if (lf.x + lf.w < N) wallRuns.push({ ax: 0, i: lf.x + lf.w, j });
      }
      const good = wallRuns.filter((e) => getE(e.ax, e.i, e.j) === E.WALL);
      const runs = runsOf(good).filter((q) => q.length >= 3).sort((a, b) => b.length - a.length);
      if (!runs.length) continue;
      const run = runs[0];
      const s = Math.floor((run.length - 3) / 2);
      for (let q = 0; q < 3; q++) setE(run[s + q].ax, run[s + q].i, run[s + q].j, E.EXIT);
      ch.hasExit = true;
      ch.exitCell = { i: run[s + 1].i, j: run[s + 1].j };
      lockLeaf(lf);
      break;
    }
  }

  if (redLeaf && ch.redEntrance.length) {
    const e = ch.redEntrance[0];
    const start = [idx(e.i, e.j), idx(e.ax === 0 ? e.i - 1 : e.i, e.ax === 0 ? e.j : e.j - 1)];
    const dist = new Int16Array(N * N).fill(-1);
    const q: number[] = [];
    for (const s of start) { dist[s] = 0; q.push(s); }
    for (let h = 0; h < q.length; h++) {
      const c = q[h], i = c % N, j = (c / N) | 0;
      const nb: [number, number, number][] = [];
      if (i + 1 < N && passable(ch.ev[c + 1])) nb.push([c + 1, 0, 0]);
      if (i > 0 && passable(ch.ev[c])) nb.push([c - 1, 0, 0]);
      if (j + 1 < N && passable(ch.eh[c + N])) nb.push([c + N, 0, 0]);
      if (j > 0 && passable(ch.eh[c])) nb.push([c - N, 0, 0]);
      for (const [n] of nb) if (dist[n] < 0 && walk(n)) { dist[n] = dist[c] + 1; q.push(n); }
    }
    for (let c = 0; c < N * N; c++) {
      if (dist[c] < 0) continue;
      const inside = ch.region[c] === redLeaf.id;
      if (inside) {
        const t = Math.min(1, dist[c] / 17);
        ch.red[c] = Math.round(255 * (0.05 + 0.95 * Math.pow(t, 1.4)));
      } else if (dist[c] < 9) {
        ch.red[c] = Math.round(255 * 0.22 * (1 - dist[c] / 9));
      }
    }
  }

  const pillarCells = new Set(ch.pillars.map((p) => p.ci));
  const addFix = (lf: Leaf, i: number, j: number) => {
    const c = idx(i, j);
    if (ch.solid[c] || ch.hole[c] || pillarCells.has(c)) return;
    const kind = lf.fixKind;
    let w = 1.2, d = 0.6, ox = 0, oz = 0;
    if (kind === 1) { w = 0.6; d = 1.2; ox = r.chance(0.5) ? 0.3 : -0.3; }
    if (kind === 0) { oz = r.chance(0.5) ? 0.3 : -0.3; }
    if (kind === 2) { w = 0.6; d = 0.6; ox = r.chance(0.5) ? 0.3 : -0.3; oz = r.chance(0.5) ? 0.3 : -0.3; }
    if (kind === 3) { w = 1.2; d = 1.2; }
    const dead = r.chance(0.045);
    ch.fixtures.push({
      x: (cx * N + i + 0.5) * C + ox, z: (cz * N + j + 0.5) * C + oz, y: ch.ceil[c] - 0.02,
      w, d, grp: dead ? -1 : lf.grp, inten: dead ? 0 : lf.inten * r.range(0.92, 1.08) * (ch.ceil[c] > 3 ? 1.35 : 1),
    });
  };
  if (!blackout) {
    for (const lf of leaves) {
      if (lf.solid) continue;
      lf.fixKind = lf.corridor ? (lf.w >= lf.h ? 0 : 1) : r.weighted([[0, 0.38], [1, 0.2], [2, 0.14], [3, 0.28]] as const);
      const mn = Math.min(lf.w, lf.h);
      if (lf.corridor) {
        const alongX = lf.w >= lf.h;
        const L = alongX ? lf.w : lf.h, W = alongX ? lf.h : lf.w;
        const pitch = r.int(3, 4), start = r.int(1, 2);
        for (let p = start; p < L; p += pitch) {
          if (r.chance(0.06)) continue;
          const lane = lf.jog || lf.alcoves ? Math.min(W - 1, Math.floor((W - 1) / 2)) : Math.floor((W - 1) / 2);
          const i = alongX ? lf.x + p : lf.x + lane, j = alongX ? lf.z + lane : lf.z + p;
          const c = idx(i, j);
          if (ch.solid[c]) { const lane2 = lf.jog ? lf.jog : 0; const i2 = alongX ? lf.x + p : lf.x + lane2, j2 = alongX ? lf.z + lane2 : lf.z + p; if (!ch.solid[idx(i2, j2)]) addFix(lf, i2, j2); }
          else addFix(lf, i, j);
        }
      } else if (mn <= 4) {
        addFix(lf, lf.x + Math.floor((lf.w - 1) / 2), lf.z + Math.floor((lf.h - 1) / 2));
        if (lf.w * lf.h >= 24) addFix(lf, lf.x + Math.floor((lf.w - 1) / 2) + (lf.w > lf.h ? 2 : 0), lf.z + Math.floor((lf.h - 1) / 2) + (lf.w > lf.h ? 0 : 2));
      } else {
        const pi = r.weighted([[2, 0.12], [3, 0.55], [4, 0.33]] as const), pj = r.weighted([[2, 0.1], [3, 0.55], [4, 0.35]] as const);
        const oi = Math.floor(((lf.w - 1) % pi) / 2), oj = Math.floor(((lf.h - 1) % pj) / 2);
        for (let j = lf.z + oj; j < lf.z + lf.h; j += pj) for (let i = lf.x + oi; i < lf.x + lf.w; i += pi) {
          if (r.chance(0.05)) continue;
          const jit = r.chance(0.1);
          addFix(lf, Math.min(lf.x + lf.w - 1, Math.max(lf.x, i + (jit ? r.pick([-1, 1]) : 0))), j);
        }
      }
    }
  }
  return ch;
}
