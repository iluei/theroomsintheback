// What a room is, the doorway contract, and the default rectangular shell.
import { DOOR_FLOOR, arc, hash32, rect, type P2, type RNG } from "./core";
import { Kit, archHole, hole, type Opening } from "./kit";

export type LightKind = "sky" | "green" | "shaft" | "glow" | "dark" | "warm";
export type CeilKind = "flat" | "dome" | "vault" | "low" | "tall" | "pitch" | "curve" | "slot";
export interface Door { side: 0 | 1 | 2 | 3; off: number; type: number }
export const DOORS = [{ w: 2.4, h: 2.4, arch: false }, { w: 2.6, h: 2.5, arch: true }, { w: 3.4, h: 2.4, arch: false }] as const;
export interface Ctx { rng: RNG; v: number; doors: Door[]; hw: number; hd: number }
export interface RoomDef {
  id: string; name: string; kind: string;
  w: number; d: number;
  scale: 0 | 1 | 2; depth: 0 | 1 | 2 | 3; light: LightKind; ceil: CeilKind;
  build(k: Kit, c: Ctx): void;
}

export const doorOpening = (s: number, type: number): Opening => {
  const t = DOORS[type];
  return t.arch ? archHole(s, t.w, DOOR_FLOOR, t.h - t.w / 2) : hole(s, t.w, DOOR_FLOOR, t.h);
};
export function doorPos(c: { hw: number; hd: number }, d: Door): { x: number; z: number; ix: number; iz: number } {
  if (d.side === 0) return { x: c.hw, z: d.off, ix: -1, iz: 0 };
  if (d.side === 1) return { x: d.off, z: c.hd, ix: 0, iz: -1 };
  if (d.side === 2) return { x: -c.hw, z: d.off, ix: 1, iz: 0 };
  return { x: d.off, z: -c.hd, ix: 0, iz: 1 };
}
export function doorOps(c: Ctx, hw = c.hw, hd = c.hd): Opening[] {
  return c.doors.map((d) => doorOpening(d.side === 3 ? d.off + hw : d.side === 0 ? 2 * hw + d.off + hd : d.side === 1 ? 2 * hw + 2 * hd + hw - d.off : 4 * hw + 2 * hd + hd - d.off, d.type));
}
export function landings(k: Kit, c: Ctx, bottom: number, depth = 2) {
  if (bottom > DOOR_FLOOR - 0.05) return;
  for (const d of c.doors) {
    const p = doorPos(c, d), w = DOORS[d.type].w / 2 + 0.6, tx = -p.iz, tz = p.ix;
    const a: P2 = [p.x + tx * w, p.z + tz * w], b: P2 = [p.x - tx * w + p.ix * depth, p.z - tz * w + p.iz * depth];
    k.box(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), bottom, DOOR_FLOOR - d.side * 0.0016);
    for (let n = 1, y = DOOR_FLOOR - 0.32; bottom > -1.4 && y > bottom + 0.08; y -= 0.32, n++) {
      const e = w + n * 0.55, f = depth + n * 0.58;
      const q: P2 = [p.x + tx * e, p.z + tz * e], r: P2 = [p.x - tx * e + p.ix * f, p.z - tz * e + p.iz * f];
      k.box(Math.min(q[0], r[0]), Math.min(q[1], r[1]), Math.max(q[0], r[0]), Math.max(q[1], r[1]), bottom, y - d.side * 0.004);
    }
  }
}
export interface ShellOpt { bottom?: number; top: number; ceil?: boolean; floor?: boolean; water?: number | null; extra?: Opening[]; wallTop?: number }
export function shell(k: Kit, c: Ctx, o: ShellOpt) {
  const { hw, hd } = c, out = rect(-hw, -hd, hw, hd), bottom = o.bottom ?? DOOR_FLOOR;
  k.wall(out, bottom, o.wallTop ?? o.top, [...doorOps(c), ...(o.extra ?? [])]);
  if (o.floor !== false) k.floor(out, bottom);
  if (o.ceil !== false) k.ceil(out, o.top);
  if (o.water !== null) k.water(out, o.water ?? 0);
  landings(k, c, bottom);
  if (o.top >= 3.2 && !o.extra && k.mood.amb[0] >= 0.15) windows(k, c, o.top);
}
function windows(k: Kit, c: Ctx, top: number) {
  const free = ([0, 1, 2, 3] as const).filter((s) => !c.doors.some((d) => d.side === s));
  const pick = hash32(Math.round(k.ox), Math.round(k.oz), 55);
  for (let n = 0; n < Math.min(free.length, 1 + (pick & 1)); n++) {
    const side = free[(pick + n) % free.length], len = side % 2 ? c.hw : c.hd;
    for (const t of [-len * 0.45, len * 0.45]) {
      const w = Math.min(1.4, len * 0.3), a = wallPoint(c, side, t - w), b = wallPoint(c, side, t + w);
      const nx = -a.out[0], nz = -a.out[1];
      k.panel([a.p[0] + nx * 0.03, a.p[1] + nz * 0.03], [b.p[0] + nx * 0.03, b.p[1] + nz * 0.03], top - 1.7, top - 0.4, nx, nz);
    }
  }
}
export const sAt = (c: { hw: number; hd: number }, side: 0 | 1 | 2 | 3, t: number) =>
  side === 3 ? t + c.hw : side === 0 ? 2 * c.hw + t + c.hd : side === 1 ? 3 * c.hw + 2 * c.hd - t : 4 * c.hw + 3 * c.hd - t;

export function roundShell(k: Kit, c: Ctx, o: { r: number; bottom: number; top: number; openings?: Opening[]; holes?: P2[][] }) {
  const { r, bottom, top } = o, N = Math.max(128, Math.ceil(r * 16)), A0 = Math.PI / 4;
  const circle = arc(0, 0, r, A0, A0 + Math.PI * 2, N);
  const len = [0];
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(circle[i % N][0] - circle[i - 1][0], circle[i % N][1] - circle[i - 1][1]));
  const at = (s: number): P2 => {
    let i = 0; while (i < N - 1 && len[i + 1] < s) i++;
    const t = (s - len[i]) / (len[i + 1] - len[i]), a = circle[i], b = circle[(i + 1) % N];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const ops: Opening[] = [...(o.openings ?? [])];
  const mouths = c.doors.map((d) => {
    const p = doorPos(c, d), t = DOORS[d.type], w = t.w / 2, tx = -p.iz, tz = p.ix, ax = -p.ix, az = -p.iz;
    const lat = (q: P2) => q[0] * tx + q[1] * tz;
    const sOf = (l: number) => {
      for (let i = 0; i < N; i++) {
        const a = circle[i], b = circle[(i + 1) % N];
        if (a[0] * ax + a[1] * az <= 0) continue;
        const u = lat(a) - l, v = lat(b) - l;
        if (u === v || u * v > 0) continue;
        return len[i] + (len[i + 1] - len[i]) * (u / (u - v));
      }
      return 0;
    };
    const base = doorOpening(0, d.type);
    const set = new Set<number>([...base.xs, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75]);
    const lats = [...set].sort((a, b) => a - b).map((x) => x * w);
    const ss = lats.map(sOf).sort((a, b) => a - b);
    const s0 = ss[0], s1 = ss[ss.length - 1], mid = (s0 + s1) / 2, width = s1 - s0;
    const roof = (l: number) => (t.arch ? t.h - w + Math.sqrt(Math.max(0, w * w - l * l)) : t.h);
    ops.push({ s: mid, w: width, lo: () => -0.35, hi: (dd) => roof(lat(at(mid + dd))), xs: ss.map((s) => ((s - mid) / width) * 2) });
    const out = Math.abs(p.x) * Math.abs(ax) + Math.abs(p.z) * Math.abs(az);
    const pt = (along: number, l: number): P2 => [ax * along + tx * l, az * along + tz * l];
    const depthAt = (l: number) => { const q = at(sOf(l)); return q[0] * ax + q[1] * az; };
    const all = lats.map((l) => ({ l, d: depthAt(l) }));
    k.surface((u, v) => {
      const f = u * (all.length - 1), i = Math.min(all.length - 2, Math.floor(f)), g = f - i;
      const l = all[i].l + (all[i + 1].l - all[i].l) * g, d0 = all[i].d + (all[i + 1].d - all[i].d) * g;
      const q = pt(d0 + (out - d0) * v, l), y = roof(all[i].l) + (roof(all[i + 1].l) - roof(all[i].l)) * g;
      return [q[0], y, q[1]];
    }, all.length - 1, Math.max(2, Math.ceil((out - r) / 0.7) + 1), (q) => [-(q[0] * tx) * tx * 0.5, -1, -(q[2] * tz) * tz * 0.5]);
    const jamb = t.arch ? t.h - w : t.h;
    for (const sg of [-1, 1]) k.strip(pt(depthAt(sg * w), sg * w), pt(out, sg * w), bottom, jamb, -tx * sg, -tz * sg);
    return { s0, s1, a: [at(s0), at(s1)] as P2[], lat, pt, out, w };
  });
  k.wall(circle, bottom, top, ops, { smooth: true });
  const full: P2[] = [];
  const sorted = [...mouths].sort((p, q) => p.s0 - q.s0);
  let i = 0;
  for (const m of sorted) {
    while (i < N && len[i] < m.s0 - 1e-6) full.push(circle[i++]);
    const [a, b] = m.a;
    full.push(a, m.pt(m.out, m.lat(a)), m.pt(m.out, m.lat(b)), b);
    while (i < N && len[i] <= m.s1 + 1e-6) i++;
  }
  while (i < N) full.push(circle[i++]);
  k.floor(full, bottom, o.holes); k.water(full, 0);
  landings(k, c, bottom, Math.max(2.2, Math.min(c.hw, c.hd) - r + 1.4));
  return { circle, at, total: len[N], sOfAngle: (a: number) => ((((a - A0) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * len[N] };
}

export function niche(k: Kit, at: (s: number) => P2, op: Opening, depth: number, out: (p: P2) => P2, glow = 1, floorY = -0.35) {
  const pts = op.xs.map((x) => { const d = (x * op.w) / 2, p = at(op.s + d), n = out(p); return { p, q: [p[0] + n[0] * depth, p[1] + n[1] * depth] as P2, lo: Math.max(floorY, op.lo(d)), hi: op.hi(d), d, n }; });
  const n = pts.length - 1;
  const pick = (u: number) => { const f = u * n, i = Math.min(n - 1, Math.floor(f)), g = f - i, a = pts[i], b = pts[i + 1]; return { px: a.p[0] + (b.p[0] - a.p[0]) * g, pz: a.p[1] + (b.p[1] - a.p[1]) * g, qx: a.q[0] + (b.q[0] - a.q[0]) * g, qz: a.q[1] + (b.q[1] - a.q[1]) * g, lo: a.lo + (b.lo - a.lo) * g, hi: a.hi + (b.hi - a.hi) * g, n: a.n }; };
  const cen = pts[n >> 1], cx = (cen.p[0] + cen.q[0]) / 2, cz = (cen.p[1] + cen.q[1]) / 2, cy = (cen.lo + cen.hi) / 2;
  const inward = (v: [number, number, number]): [number, number, number] => [cx - v[0], cy - v[1], cz - v[2]];
  k.surface((u, v) => { const a = pick(u); return [a.px + (a.qx - a.px) * v, a.hi, a.pz + (a.qz - a.pz) * v]; }, n, 2, inward);
  k.surface((u, v) => { const a = pick(u); return [a.px + (a.qx - a.px) * v, a.lo, a.pz + (a.qz - a.pz) * v]; }, n, 2, () => [0, 1, 0]);
  const back = () => k.surface((u, v) => { const a = pick(u); return [a.qx, a.lo + (a.hi - a.lo) * v, a.qz]; }, n, 8, () => [-cen.n[0], 0, -cen.n[1]]);
  if (glow > 0) {
    k.glow(glow, back);
    const tx = -cen.n[1], tz = cen.n[0], h = cen.hi - cen.lo;
    k.source([cen.p[0], cy, cen.p[1]], [(tx * op.w) / 2, 0, (tz * op.w) / 2], [0, h / 2, 0], [-cen.n[0], 0, -cen.n[1]], op.w * h);
  } else back();
  for (const e of [pts[0], pts[n]]) {
    if (e.hi - e.lo < 0.02) continue;
    const dx = cx - e.p[0], dz = cz - e.p[1], tx = -cen.n[1], tz = cen.n[0], sg = Math.sign(dx * tx + dz * tz) || 1;
    k.strip(e.p, e.q, e.lo, e.hi, tx * sg, tz * sg);
  }
  for (let i = 0; i < n; i++) k.segs.push({ ax: pts[i].q[0] + k.ox, az: pts[i].q[1] + k.oz, bx: pts[i + 1].q[0] + k.ox, bz: pts[i + 1].q[1] + k.oz, y0: floorY, y1: pts[i].hi });
  const poly: P2[] = [...pts.map((e) => e.p), ...pts.map((e) => e.q).reverse()];
  if (pts[0].lo <= floorY + 1e-3) { k.floor(poly, floorY); k.water(poly, 0); }
}

type Side = 0 | 1 | 2 | 3;
export function wallPoint(c: { hw: number; hd: number }, side: Side, t: number): { p: P2; out: P2 } {
  if (side === 0) return { p: [c.hw, t], out: [1, 0] };
  if (side === 1) return { p: [t, c.hd], out: [0, 1] };
  if (side === 2) return { p: [-c.hw, t], out: [-1, 0] };
  return { p: [t, -c.hd], out: [0, -1] };
}
export function recess(k: Kit, c: Ctx, side: Side, t: number, make: (s: number) => Opening, depth = 0.8, glow = 1.1, floorY = -0.35): Opening {
  const s = sAt(c, side, t), op = make(s), dir = side === 3 || side === 0 ? 1 : -1;
  const at = (q: number) => wallPoint(c, side, t + (q - s) * dir).p;
  niche(k, at, op, depth, () => wallPoint(c, side, 0).out, glow, floorY);
  return op;
}
export function beam(k: Kit, c: Ctx, side: Side, t: number, y: number, halfW: number, halfH: number, slant: number, drop: number, power = 0.8) {
  const { p, out } = wallPoint(c, side, t), tx = -out[1], tz = out[0];
  k.panel([p[0] - tx * halfW, p[1] - tz * halfW], [p[0] + tx * halfW, p[1] + tz * halfW], y - halfH, y + halfH, -out[0], -out[1]);
  if (k.shafts.length < 6) k.shaft([p[0], y, p[1]], [tx * halfW, 0, tz * halfW], [0, halfH, 0], [-out[0] + tx * slant, -drop, -out[1] + tz * slant], power);
}
export function skylight(k: Kit, pts: P2[], y: number, h = 1.2, glow = 1.15, smooth = false) {
  k.wall(pts, y, y + h, [], { smooth, solid: false });
  k.glow(glow, () => k.ghost(() => k.ceil(pts, y + h)));
}
export function outlineShell(k: Kit, c: Ctx, pts: P2[], o: ShellOpt & { smooth?: boolean }) {
  const bottom = o.bottom ?? DOOR_FLOOR, len = [0];
  for (let i = 1; i <= pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i % pts.length][0] - pts[i - 1][0], pts[i % pts.length][1] - pts[i - 1][1]));
  const ops = c.doors.map((d) => {
    const p = doorPos(c, d);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1], l = len[i + 1] - len[i];
      const u = ((p.x - a[0]) * dx + (p.z - a[1]) * dz) / (l * l);
      if (u > 0 && u < 1 && Math.abs((p.x - a[0]) * dz - (p.z - a[1]) * dx) / l < 1e-3) return doorOpening(len[i] + u * l, d.type);
    }
    throw new Error("outline misses a doorway");
  });
  k.wall(pts, bottom, o.wallTop ?? o.top, [...ops, ...(o.extra ?? [])], { smooth: o.smooth });
  if (o.floor !== false) k.floor(pts, bottom);
  if (o.ceil !== false) k.ceil(pts, o.top);
  if (o.water !== null) k.water(pts, o.water ?? 0);
  landings(k, c, bottom);
}
export function arcSteps(k: Kit, x: number, z: number, r0: number, r1: number, a0: number, a1: number, lo: number, hi: number, base: number, n: number) {
  for (let i = 0; i < n; i++) {
    const p = a0 + ((a1 - a0) * i) / n, q = a0 + ((a1 - a0) * (i + 1)) / n;
    const y = lo + ((hi - lo) * (i + 1)) / n;
    k.solid([...arc(x, z, r1, p, q, 8), ...arc(x, z, r0, p, q, 8).reverse()], base, Math.abs(y) < 0.03 ? y - 0.05 : y);
  }
}
export const has = (c: Ctx, side: Side) => c.doors.some((d) => d.side === side);
