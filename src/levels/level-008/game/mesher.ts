// Chunk meshing (surface nets) and the formations grown on it. Pure data: runs in the worker and in Node.
import { RNG, hash32, clamp, smooth } from "./core";
import { ambientOcclusion, PALETTE, type Shader } from "./light";
import type { Collider, Edge, Node, World } from "./world";

export const CHUNK = 16;
export const CELLS = [32, 13];
export interface MeshData {
  pos: Float32Array; nrm: Float32Array; col: Uint8Array; lit: Uint16Array; ext: Uint8Array; idx: Uint32Array;
  cols: Collider[]; roots: Float32Array; forms: number; rockVerts: number; rockTris: number; drips: Float32Array;
}

interface Shape { v: number[]; f: number[] }
type P3 = [number, number, number];
function tube(out: Shape, pts: P3[], rad: number[], sides: number, jitter = 0, rng?: RNG) {
  const base = out.v.length / 3;
  let ux = 1, uy = 0, uz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const d = ux * tx + uy * ty + uz * tz; ux -= d * tx; uy -= d * ty; uz -= d * tz;
    let ul = Math.hypot(ux, uy, uz);
    if (ul < 1e-3) { ux = 0; uy = 0; uz = 1; ul = 1; }
    ux /= ul; uy /= ul; uz /= ul;
    const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
    for (let s = 0; s < sides; s++) {
      const an = (s / sides) * Math.PI * 2, c = Math.cos(an), sn = Math.sin(an);
      const rr = rad[i] * (1 + (rng ? rng.range(-jitter, jitter) : 0));
      out.v.push(pts[i][0] + (ux * c + vx * sn) * rr, pts[i][1] + (uy * c + vy * sn) * rr, pts[i][2] + (uz * c + vz * sn) * rr);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < sides; s++) {
    const a = base + i * sides + s, b = base + i * sides + ((s + 1) % sides), c = a + sides, d = b + sides;
    out.f.push(a, b, d, a, d, c);
  }
  for (const [ring, i, flip] of [[0, 0, true], [(pts.length - 1) * sides, pts.length - 1, false]] as const) {
    const c = out.v.length / 3; out.v.push(...pts[i]);
    for (let s = 0; s < sides; s++) { const a = base + ring + s, b = base + ring + ((s + 1) % sides); if (flip) out.f.push(c, b, a); else out.f.push(c, a, b); }
  }
}
const make = (fn: (s: Shape) => void): Shape => { const s: Shape = { v: [], f: [] }; fn(s); return s; };

function buildShapes() {
  const r = new RNG(8801);
  const cone = (sides: number, rings: number, sharp: number, lump: number, bend: number) => make((s) => {
    const pts: P3[] = [], rad: number[] = [];
    let ox = 0, oz = 0;
    for (let i = 0; i <= rings; i++) {
      const t = i / rings;
      pts.push([ox * t, t, oz * t]); ox += r.range(-bend, bend); oz += r.range(-bend, bend);
      const flare = 1 + 0.9 * Math.pow(Math.max(0, 1 - t * 6), 2);
      rad.push(i === rings ? 0.04 : Math.max(0.07, Math.pow(1 - t, sharp) * flare * (1 + r.range(-lump, lump) + 0.1 * Math.sin(t * 34))));
    }
    tube(s, pts, rad, sides, lump * 0.8, r);
  });
  const stump = make((s) => {
    const t = [0, 0.1, 0.25, 0.42, 0.55, 0.7, 0.82, 0.92, 1], rr = [1.6, 1.15, 0.92, 0.8, 0.86, 0.66, 0.6, 0.45, 0.05];
    tube(s, t.map((v) => [0, v, 0] as P3), rr, 8, 0.14, r);
  });
  const column = make((s) => {
    const pts: P3[] = [], rad: number[] = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14, k = 2 * t - 1; pts.push([Math.sin(t * 7) * 0.12, t, Math.cos(t * 5) * 0.1]); rad.push(0.5 + 0.75 * k * k * k * k + 0.2 * k * k + r.range(-0.1, 0.12)); }
    tube(s, pts, rad, 10, 0.18, r);
  });
  const drape = (phase: number) => make((s) => {
    const W = 22, H = 6, base = s.v.length / 3;
    for (const side of [1, -1]) for (let i = 0; i <= W; i++) {
      const x = (i / W) * 2 - 1, saw = i % 3 === 1 ? 1.18 : i % 3 === 2 ? 0.82 : 1, len0 = 0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + phase) * 0.7 + Math.sin(i * 0.6 + phase) * 0.5) * (1 - x * x * 0.6), len = len0 * saw;
      for (let j = 0; j <= H; j++) {
        const t = j / H, fold = Math.sin(x * 10 + phase + t * 1.5) * 0.55 * (0.35 + t) + Math.sin(x * 2.4 + phase) * 0.5, th = 0.16 * (1 - t * 0.75) + 0.012;
        s.v.push(x, t * len, fold + side * th);
      }
    }
    const at = (side: number, i: number, j: number) => base + side * (W + 1) * (H + 1) + i * (H + 1) + j;
    for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) {
      s.f.push(at(0, i, j), at(0, i + 1, j), at(0, i + 1, j + 1), at(0, i, j), at(0, i + 1, j + 1), at(0, i, j + 1));
      s.f.push(at(1, i, j), at(1, i + 1, j + 1), at(1, i + 1, j), at(1, i, j), at(1, i, j + 1), at(1, i + 1, j + 1));
    }
    const edge = (p: number, q: number, p2: number, q2: number) => s.f.push(p, q2, q, p, p2, q2);
    for (let i = 0; i < W; i++) { edge(at(0, i, H), at(0, i + 1, H), at(1, i, H), at(1, i + 1, H)); edge(at(0, i + 1, 0), at(0, i, 0), at(1, i + 1, 0), at(1, i, 0)); }
    for (let j = 0; j < H; j++) { edge(at(0, 0, j + 1), at(0, 0, j), at(1, 0, j + 1), at(1, 0, j)); edge(at(0, W, j), at(0, W, j + 1), at(1, W, j), at(1, W, j + 1)); }
  });
  const flow = make((s) => {
    const t = [0, 0.12, 0.2, 0.42, 0.5, 0.72, 0.8, 1], rr = [1.25, 1.12, 0.84, 0.72, 0.5, 0.4, 0.2, 0.03];
    tube(s, t.map((v) => [0, v, 0] as P3), rr, 11, 0.2, r);
  });
  const along = (s: Shape, f: (t: number) => P3, n: number, r0: number, r1: number, sides = 6) => {
    const pts: P3[] = [], rad: number[] = [];
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push(f(t)); rad.push(r0 + (r1 - r0) * t); }
    tube(s, pts, rad, sides, 0.16, r);
  };
  const zigzag = make((s) => { const pts: P3[] = [[0, 0, 0], [0.9, 0.24, 0.1], [-0.5, 0.45, -0.2], [0.8, 0.66, 0.3], [-0.2, 0.84, 0], [0.3, 1, 0.1]]; tube(s, pts, [1.3, 0.75, 0.6, 0.45, 0.3, 0.02], 6, 0.1, r); });
  const loop = make((s) => along(s, (t) => (t < 0.3 ? [0, t, 0] : [Math.sin((t - 0.3) * 8.4) * 1.6, 0.55 - Math.cos((t - 0.3) * 8.4) * 0.25 + t * 0.1, (t - 0.3) * 0.7]), 26, 0.85, 0.05));
  const knot = make((s) => along(s, (t) => { const a = t * 11; const k = Math.sin(Math.PI * t); return [Math.sin(a) * 1.4 * k, t * 0.8 + Math.sin(a * 1.5) * 0.14 * k, Math.cos(a * 0.67) * 1.4 * k - 1.4 * k]; }, 40, 0.8, 0.05));
  const multi = make((s) => {
    along(s, (t) => [0, t * 0.5, 0], 3, 1.3, 0.7, 7);
    for (let i = 0; i < 5; i++) { const a = i * 1.3, sp = r.range(0.8, 2), top = r.range(0.7, 1.05); along(s, (t) => [Math.cos(a) * sp * t, 0.45 + (top - 0.45) * t * t + t * 0.05, Math.sin(a) * sp * t], 6, 0.5, 0.02, 5); }
  });
  const needles = make((s) => { for (let i = 0; i < 9; i++) { const a = i * 2.4, q = i ? r.range(0.8, 3) : 0, h = r.range(0.45, 1); along(s, (t) => [Math.cos(a) * (q * 0.5 + q * t * 0.5), t * h, Math.sin(a) * (q * 0.5 + q * t * 0.5)], 2, 0.34, 0.02, 4); } });
  const hand = (curl: number) => make((s) => {
    tube(s, [[0, 0, 0], [0, 0.12, 0], [0.03, 0.3, 0], [0, 0.46, 0], [0, 0.54, 0]], [1.45, 1, 0.92, 0.62, 0.66], 10, 0.06, r);
    tube(s, [[0, 0.52, 0], [0, 0.57, 0], [0, 0.66, 0], [0, 0.7, 0]], [0.66, 1.05, 1.2, 0.7], 10, 0.04, r);
    for (let i = 0; i < 4; i++) {
      const x = -0.84 + i * 0.56, len = [0.25, 0.3, 0.32, 0.22][i], c = curl * (1 + i * 0.12);
      const j1: P3 = [x * 1.14, 0.68 + len * 0.42, c * 0.3], j2: P3 = [x * 1.25, 0.68 + len * 0.76, c * 1.1], tip: P3 = [x * 1.3, 0.68 + len, c * 2.1];
      tube(s, [[x * 0.95, 0.64, 0], [x * 1.07, 0.68 + len * 0.18, c * 0.1], j1, [(j1[0] + j2[0]) / 2, (j1[1] + j2[1]) / 2, (j1[2] + j2[2]) / 2], j2, tip], [0.3, 0.23, 0.29, 0.2, 0.25, 0.1], 7);
    }
    tube(s, [[0.7, 0.55, 0], [1.35, 0.62, 0.35], [1.75, 0.69, 0.75], [1.85, 0.75, 1.15], [1.85, 0.8, 1.45]], [0.48, 0.32, 0.36, 0.24, 0.1], 7);
  });
  const tulip = make((s) => {
    along(s, (t) => [Math.sin(t * 2) * 0.2, t * 0.62, 0], 6, 0.5, 0.26, 7);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; tube(s, [[0.18, 0.6, 0], [Math.cos(a) * 1.0, 0.72, Math.sin(a) * 1.0], [Math.cos(a) * 1.15, 0.86, Math.sin(a) * 1.15], [Math.cos(a) * 0.55, 1.02, Math.sin(a) * 0.55]], [0.26, 0.56, 0.42, 0.02], 6); }
  });
  const stapler = make((s) => {
    tube(s, [[0, 0, 0], [0, 0.45, 0]], [1.2, 0.5], 7);
    tube(s, [[-2.2, 0.5, 0], [-2, 0.52, 0], [2, 0.52, 0], [2.3, 0.54, 0]], [0.1, 0.55, 0.5, 0.15], 4);
    tube(s, [[-2.1, 0.66, 0], [-1.9, 0.72, 0], [0.4, 0.9, 0], [2.2, 0.8, 0]], [0.2, 0.55, 0.52, 0.2], 6);
  });
  const octagon = make((s) => tube(s, [[0, 0, 0], [0, 0.08, 0], [0, 0.1, 0], [0, 0.9, 0], [0, 0.92, 0], [0, 1, 0]], [1.45, 1.4, 1, 1, 1.3, 1.25], 8));
  const straw = make((s) => tube(s, [[0, 0, 0], [0, 0.07, 0], [0.1, 0.55, 0], [0, 0.96, 0], [0, 1, 0]], [2.6, 1, 0.9, 0.8, 1.15], 4));
  return {
    boss: make((s) => {
      const pts: P3[] = [], rad: number[] = [];
      for (let i = 0; i <= 26; i++) {
        const t = i / 26, shelf = i % 4 === 1 ? 0.2 : i % 4 === 2 ? -0.08 : 0;
        pts.push([Math.sin(t * 9) * 0.14 * t, t, Math.cos(t * 7) * 0.14 * t]);
        rad.push(i === 26 ? 0.04 : Math.max(0.12, (1.5 - 1.15 * Math.pow(t, 0.55) + shelf * (1 - t) + r.range(-0.11, 0.13)) * (t > 0.92 ? 0.7 : 1)));
      }
      tube(s, pts, rad, 14, 0.24, r);
    }),
    straw, cone0: cone(7, 9, 0.85, 0.2, 0.05), cone1: cone(6, 7, 1.3, 0.14, 0.03), cone2: cone(8, 10, 0.6, 0.26, 0.04), coneLo: cone(5, 4, 0.9, 0.1, 0.04),
    stump, column, drape0: drape(0.4), drape1: drape(2.6), flow, zigzag, loop, knot, multi, needles, hand0: hand(0.03), hand1: hand(0.12), tulip, stapler, octagon,
  };
}
const SHAPES = buildShapes();
type ShapeName = keyof typeof SHAPES;

class Buf {
  pos: number[] = []; nrm: number[] = []; col: number[] = []; lit: number[] = []; ext: number[] = []; idx: number[] = [];
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: number[], l: { r: number; g: number; b: number; fire: number }, ao: number, wet: number, moss = 0) {
    this.pos.push(x, y, z); this.nrm.push(nx, ny, nz);
    this.col.push(clamp(c[0], 0, 1) * 255, clamp(c[1], 0, 1) * 255, clamp(c[2], 0, 1) * 255);
    this.lit.push(clamp(l.r / 2, 0, 1) * 65535, clamp(l.g / 2, 0, 1) * 65535, clamp(l.b / 2, 0, 1) * 65535);
    this.ext.push(ao * 255, wet * 255, clamp(l.fire / 2, 0, 1) * 255, moss * 255);
    return this.pos.length / 3 - 1;
  }
}

function rockColour(w: World, pal: number, x: number, y: number, z: number, ny: number): [number[], number] {
  const P = PALETTE[pal];
  const band = y + 0.07 * x - 0.045 * z + 0.9 * Math.sin(x * 0.07) * Math.sin(z * 0.06);
  const h = (hash32(Math.floor(band / 1.15), 3) % 1000) / 1000, h2 = (hash32(Math.floor(band / 0.27), 5) % 1000) / 1000;
  const k = h * 0.75 + h2 * 0.25;
  const c = [0, 1, 2].map((i) => P.rock[i] + (P.rock2[i] - P.rock[i]) * k);
  const streak = smooth(0.55, 0.95, 0.5 + 0.5 * Math.sin(x * 1.7 + Math.sin(z * 0.9) * 2) * Math.sin(z * 1.3 + x * 0.4)) * (1 - Math.abs(ny));
  for (let i = 0; i < 3; i++) c[i] *= 1 - streak * 0.14;
  let wet = smooth(0.35, 0.8, 0.5 + 0.5 * Math.sin(x * 0.23 + 1.7) * Math.sin(z * 0.19) + streak * 0.4) * 0.6;
  const lvl = w.waterAt(x, z);
  if (lvl !== null && y < lvl + 0.55) { const s = y < lvl + 0.18 ? 0.55 : y > lvl + 0.42 ? 1.45 : 0.8; for (let i = 0; i < 3; i++) c[i] *= s; wet = 0.9; }
  if (pal === 8) { for (let i = 0; i < 3; i++) c[i] *= ny > 0.7 ? 0.42 : 0.62; wet = ny > 0.7 ? 1 : 0.75; }
  else if (ny > 0.7 && lvl === null) { c[0] *= 0.92; c[1] *= 0.88; c[2] *= 0.82; }
  return [c, wet];
}

interface Ctx { w: World; shade: Shader; buf: Buf; cols: Collider[]; roots: number[]; drips: number[]; lod: number; rng: RNG; forms: number; edges: Edge[]; props: { x: number; y: number; z: number; r: number }[] }
function place(c: Ctx, name: ShapeName, x: number, y: number, z: number, dir: number, len: number, rad: number, pal: number, opt: { yaw?: number; tilt?: number; tiltA?: number; widthOnly?: boolean; moss?: number; tint?: number } = {}): boolean {
  const { w, buf } = c;
  const rim = name.startsWith("drape") ? 0 : rad * 1.25;
  let embed = Math.max(0.1, rad * 0.35) + (c.lod ? 0.25 : 0);
  const buried = (e: number) => {
    const by = y - dir * e;
    if (w.field(x, by, z) > 0.005) return false;
    const yaw = opt.yaw ?? 0;
    if (!rim) { for (const s of [-1, -0.5, 0.5, 1]) if (w.field(x + Math.cos(yaw) * rad * s, by, z - Math.sin(yaw) * rad * s) > 0.005) return false; return true; }
    return w.field(x + rim, by, z) <= 0.005 && w.field(x - rim, by, z) <= 0.005 && w.field(x, by, z + rim) <= 0.005 && w.field(x, by, z - rim) <= 0.005;
  };
  let tries = 0;
  while (!buried(embed)) { embed += 0.22; if (++tries > 6) return false; }
  const shape = SHAPES[name];
  const by = y - dir * embed, L = len + embed;
  const yaw = opt.yaw ?? c.rng.range(0, 6.28), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const tilt = opt.tilt ?? 0, ct = Math.cos(tilt), st = Math.sin(tilt), ta = opt.tiltA ?? 0, ax = Math.cos(ta), az = Math.sin(ta);
  const sz = opt.widthOnly ? Math.min(rad, 0.9) : rad;
  const P = PALETTE[pal], vs: number[] = [], ns: number[] = new Array(shape.v.length).fill(0);
  for (let i = 0; i < shape.v.length; i += 3) {
    const lx0 = shape.v[i] * rad, ly = shape.v[i + 1] * L, lz0 = shape.v[i + 2] * sz;
    const lx = lx0 * cy + lz0 * sy, lz = -lx0 * sy + lz0 * cy;
    const h = lx * ax + lz * az, rest = -lx * az + lz * ax;
    const h2 = h * ct + ly * st, v2 = -h * st + ly * ct;
    vs.push(x + h2 * ax - rest * az, by + dir * v2, z + h2 * az + rest * ax);
  }
  const flip = dir < 0;
  const f = shape.f;
  for (let i = 0; i < f.length; i += 3) {
    const a = f[i] * 3, b = f[i + (flip ? 2 : 1)] * 3, d = f[i + (flip ? 1 : 2)] * 3;
    const ux = vs[b] - vs[a], uy = vs[b + 1] - vs[a + 1], uz = vs[b + 2] - vs[a + 2], vx = vs[d] - vs[a], vy = vs[d + 1] - vs[a + 1], vz = vs[d + 2] - vs[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, d]) { ns[k] += nx; ns[k + 1] += ny; ns[k + 2] += nz; }
  }
  const base = buf.pos.length / 3;
  const big = len > 1.6;
  const my = by + dir * (embed + len * 0.55), off = rad + 0.08;
  const sides = big ? [] : [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([sx, sz]) => c.shade(x + sx * off, my, z + sz * off, sx, -0.3 * dir, sz, P.amb, 0.9));
  const tint = opt.tint ?? c.rng.range(0.78, 1.18);
  for (let i = 0; i < vs.length; i += 3) {
    const nl = Math.hypot(ns[i], ns[i + 1], ns[i + 2]) || 1, nx = ns[i] / nl, ny = ns[i + 1] / nl, nz = ns[i + 2] / nl;
    const t = clamp(shape.v[i + 1], 0, 1);
    const ring = 0.84 + 0.2 * Math.sin((by + dir * t * L) * 9 + x) + 0.08 * Math.sin((by + dir * t * L) * 31) + 0.11 * Math.sin(vs[i] * 6.3 + vs[i + 2] * 5.1) * Math.sin(vs[i + 2] * 8.7 - vs[i] * 3.2);
    const col = [P.form[0] * tint * ring, P.form[1] * tint * ring, P.form[2] * tint * ring];
    const root = 1 - smooth(0, 0.3, t);
    for (let k = 0; k < 3; k++) col[k] = col[k] * (1 - root * 0.55) + P.rock2[k] * root * 0.55;
    const ao = 0.42 + 0.58 * smooth(0, 0.55, t);
    const l = big ? c.shade(vs[i] + nx * 0.1, vs[i + 1], vs[i + 2] + nz * 0.1, nx, ny, nz, P.amb, ao) : (() => {
      const wt = [Math.max(0, nx), Math.max(0, -nx), Math.max(0, nz), Math.max(0, -nz)].map((v) => v * v + 0.06), sum = wt[0] + wt[1] + wt[2] + wt[3];
      const out = { r: 0, g: 0, b: 0, fire: 0 };
      sides.forEach((q, j) => { const k = (wt[j] / sum) * (0.45 + 0.55 * ao); out.r += q.r * k; out.g += q.g * k; out.b += q.b * k; out.fire += q.fire * k; });
      return out;
    })();
    buf.vert(vs[i], vs[i + 1], vs[i + 2], nx, ny, nz, col, l, ao, 0.35 + 0.65 * smooth(0.7, 1, t), opt.moss ?? 0);
  }
  for (let i = 0; i < f.length; i += 3) buf.idx.push(base + f[i], base + f[i + (flip ? 2 : 1)], base + f[i + (flip ? 1 : 2)]);
  c.forms++;
  c.roots.push(x, by, z, rim, yaw, rad);
  if (dir < 0 && len > 0.5 && c.rng.chance(0.12)) c.drips.push(x, by - L, z);
  return true;
}

function propGap(c: Ctx, x: number, z: number) {
  let g = 99;
  for (const p of c.props) g = Math.min(g, Math.hypot(x - p.x, z - p.z) - p.r);
  return g;
}
function pathGap(c: Ctx, x: number, z: number) {
  let g = 99, fl = 0;
  for (const e of c.edges) { const a = c.w.along(e, x, z); const d = Math.abs(a.s); if (d < g) { g = d; fl = a.f; } }
  if (x > -10 && x < 24 && z > -4 && z < 34) { const d = c.w.spawnGap(x, z) - 2.5; if (d < g) { g = d; fl = c.w.spawn.y; } }
  return { g, fl };
}
function surfaces(w: World, x: number, z: number, y0: number, col: (j: number) => number, n: number, cell: number, out: { y: number; dir: number }[]) {
  out.length = 0;
  let prev = col(0);
  for (let j = 1; j <= n; j++) {
    const v = col(j);
    if (prev > 0 !== v > 0) {
      const dir = v > 0 ? 1 : -1;
      let lo = y0 + (j - 1) * cell, hi = lo + cell;
      const loPos = prev > 0;
      for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2; if (w.field(x, m, z) > 0 === loPos) lo = m; else hi = m; }
      const y = (lo + hi) / 2;
      if (y >= y0 && y < y0 + CHUNK) out.push({ y, dir });
    }
    prev = v;
  }
}

const density = (x: number, z: number, seed: number) => {
  const s = (seed % 97) * 0.7;
  const crack = 1 - Math.abs(Math.sin(x * 0.21 + 2.2 * Math.sin(z * 0.13 + s)) + Math.sin(z * 0.043 + x * 0.09)) * 2.4;
  const patch = Math.sin(x * 0.093 + s) * Math.sin(z * 0.077 - s) + 0.45 * Math.sin((x - z) * 0.19);
  return Math.max(clamp(crack * 1.3, 0, 1), smooth(-0.2, 0.45, patch), 0.14);
};

function character(nd: Node | null, edge: Edge | null) {
  if (edge && (!nd || nd.kind === "junction")) {
    switch (edge.kind) {
      case "loop": case "exit": case "path": return [0, 0, 0];
      case "tube": return [0.18, 0.05, 1];
      case "canyon": return [0.3, 0, 1.6];
      case "crawl": return [0.12, 0, 0.18];
      case "lane": return [0.2, 0.04, 0.9];
      default: return [0.55, 0.35, 2.5];
    }
  }
  switch (nd?.kind) {
    case "entrance": return [1.5, 0.8, 9];
    case "mirror": return [1.8, 1.1, 6];
    case "massive": case "wild": case "void": return [1.4, 0.75, 11];
    case "base": case "nest": return [1.25, 0.05, 5];
    case "low": return [2.2, 1.1, 2.8];
    case "breakdown": return [0.08, 0.05, 1.2];
    case "rottnest": return [0.45, 0.12, 9];
    case "handy": return [0.5, 0.5, 7];
    case "movile": return [0.45, 0.2, 1.8];
    case "hive": return [0.4, 0.25, 1.4];
    default: return [0.7, 0.4, 3];
  }
}

function grow(c: Ctx, cx: number, cy: number, cz: number, col: ((i: number, k: number, j: number) => number) | null) {
  const { w } = c, x0 = cx * CHUNK, y0 = cy * CHUNK, z0 = cz * CHUNK;
  const hits: { y: number; dir: number }[] = [];
  const marks: number[][] = [];
  const bigRng = new RNG(hash32(w.seed, cx, cy, cz, 11));
  const G = 2.5, n = Math.round(CHUNK / G), g = CHUNK / n;
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const x = x0 + (i + 0.15 + bigRng.next() * 0.7) * g, z = z0 + (k + 0.15 + bigRng.next() * 0.7) * g;
    const seedR = hash32(w.seed, Math.round(x * 100), Math.round(z * 100));
    const dens = w.nodeAt(x, z)?.kind === "low" ? 0.8 : density(x, z, w.seed);
    if (dens < 0.2) continue;
    surfaces(w, x, z, y0, (j) => w.field(x, y0 + j * 0.8, z), CHUNK / 0.8, 0.8, hits);
    for (const h of hits) {
      const r = new RNG(hash32(seedR, Math.round(h.y * 10)));
      c.rng = r;
      const area = w.areaAt(x, z), [cd, fd, max] = character(area.node, area.edge);
      const nd = area.node, pal = area.pal;
      if (max < 1.5) continue;
      const gap = pathGap(c, x, z);
      if (h.dir < 0) {
        if (!r.chance(dens * cd * 0.6)) continue;
        const room = w.probe(x, h.y - 0.3, z, -1, 60, 0.6);
        const space = room === null ? 40 : h.y - room;
        if (space < 2.5) continue;
        let len = Math.min(max, space * 0.55, 1.2 + Math.pow(r.next(), 2.2) * max);
        const rad = 0.16 + len * r.range(0.07, 0.15);
        if (gap.g < 1.8 + rad) len = Math.min(len, h.y - gap.fl - 2.7);
        if (len < 0.8) continue;
        const roll = r.next();
        if (roll < 0.13 && propGap(c, x, z) > 2.5 && room !== null && space < max * 1.5 && space > 3 && gap.g > 2.6 + rad) {
          const R = Math.min(1.5, 0.2 + space * r.range(0.04, 0.085));
          if (w.field(x, room - 0.6, z) <= 0 && place(c, "column", x, h.y, z, -1, space + 0.45, R, pal)) c.cols.push({ x, z, y0: room - 1, y1: h.y, r: R * 0.6 });
          continue;
        }
        if (roll < 0.33) place(c, c.lod ? "drape0" : r.chance(0.5) ? "drape0" : "drape1", x, h.y, z, -1, len * 0.9, clamp(len * r.range(0.3, 0.55), 0.5, 2.6), pal, { widthOnly: true });
        else if (roll < 0.37 && gap.g > 4) { place(c, r.pick(["zigzag", "loop", "knot", "multi"] as const), x, h.y, z, -1, len * 0.75, rad * 0.9, pal, { tilt: r.range(-0.5, 0.5), tiltA: r.range(0, 6) }); continue; }
        else if (!place(c, c.lod ? "coneLo" : r.pick(["cone0", "cone1", "cone2"] as const), x, h.y, z, -1, len, rad, pal)) continue;
        else {
          const kids = 2 + Math.floor(r.next() * 5), ca = r.range(0, 6.28);
          for (let q = 0; q < kids; q++) {
            const d = rad * 1.2 + r.next() * 1.5, a = ca + r.range(-0.6, 0.6) + (q % 2 ? Math.PI : 0), kx = x + Math.cos(a) * d, kz = z + Math.sin(a) * d;
            const ky = w.probe(kx, h.y - 1.2, kz, 1, 2.6, 0.3), kl = len * r.range(0.18, 0.6);
            if (ky !== null && !(pathGap(c, kx, kz).g < 1.8 && ky - kl < gap.fl + 2.6)) place(c, "coneLo", kx, ky, kz, -1, kl, 0.06 + kl * r.range(0.07, 0.12), pal);
          }
        }
        if (room !== null && space < 30 && fd > 0 && gap.g > 2.2 + rad && r.chance(0.75)) {
          const fl = w.probe(x, room + 1, z, -1, 3, 0.3) ?? room;
          const fl2 = Math.min(len * r.range(0.35, 0.75), space * 0.4);
          if (fl2 > 0.5 && fl >= y0 - CHUNK && r.chance(fd)) marks.push([x, fl, z, fl2, rad * 1.1, pal]);
        }
      } else if (fd > 0 && r.chance(dens * fd * 0.2)) {
        const len = 0.8 + Math.pow(r.next(), 2) * max * 0.55, rad = 0.2 + len * r.range(0.09, 0.17);
        if (gap.g < 2.1 + rad * 1.3 || propGap(c, x, z) < rad * 1.7 + 0.5) continue;
        const ceil = w.probe(x, h.y + 0.3, z, 1, 30, 0.6);
        if (ceil !== null && ceil - h.y < len + 1) continue;
        if (nd?.kind === "handy" || (nd?.kind === "rottnest" && r.chance(0.1))) {
          const hh = nd.kind === "handy" ? 1 + r.next() * r.next() * 9 : len, hr = 0.16 + hh * 0.085;
          if (gap.g > 2.4 + hr * 1.5 && place(c, r.chance(0.5) ? "hand0" : "hand1", x, h.y, z, 1, hh, hr, pal, { moss: nd.kind === "handy" ? r.range(0.5, 1) : 0 })) c.cols.push({ x, z, y0: h.y - 0.5, y1: h.y + hh, r: hr * 0.85 });
          continue;
        }
        const roll = r.next();
        if (roll < 0.03 && nd?.kind !== "nest") { if (place(c, r.pick(["hand0", "tulip", "stapler", "octagon"] as const), x, h.y, z, 1, 1.2, 0.3, pal)) c.cols.push({ x, z, y0: h.y - 0.5, y1: h.y + 1.2, r: 0.45 }); continue; }
        if (roll < 0.22) { place(c, "flow", x, h.y, z, 1, rad * 1.1, rad * 2.1, pal); if (rad > 0.3) c.cols.push({ x, z, y0: h.y - 0.5, y1: h.y + rad, r: rad * 1.3 }); }
        else if (roll < 0.28 && gap.g > 3.5) { if (place(c, r.pick(["zigzag", "multi", "knot"] as const), x, h.y, z, 1, len * 0.7, rad * 0.8, pal, { tilt: r.range(-0.8, 0.8), tiltA: r.range(0, 6) })) c.cols.push({ x, z, y0: h.y - 0.5, y1: h.y + len * 0.6, r: rad }); }
        else if (place(c, roll < 0.6 ? (len > 1.3 ? "boss" : "stump") : c.lod ? "coneLo" : "cone0", x, h.y, z, 1, len, rad, pal)) c.cols.push({ x, z, y0: h.y - 0.5, y1: h.y + len * 0.85, r: rad * 0.8, sharp: len < 1.4 && roll >= 0.6 });
      }
    }
  }
  for (const [x, y, z, len, rad, pal] of marks) {
    if (w.field(x, y + 0.2, z) <= 0 || pathGap(c, x, z).g < 2.1 + rad || propGap(c, x, z) < rad * 1.7 + 0.5) continue;
    c.rng = new RNG(hash32(w.seed, Math.round(x * 100), Math.round(z * 100), 3));
    if (place(c, "stump", x, y, z, 1, len, rad, pal)) c.cols.push({ x, z, y0: y - 0.5, y1: y + len * 0.85, r: rad * 0.8 });
  }
  if (!col) return;
  const S = 0.8, m = Math.round(CHUNK / S), cell = CHUNK / CELLS[0];
  for (let i = 0; i < m; i++) for (let k = 0; k < m; k++) {
    const r = new RNG(hash32(w.seed, cx * 64 + i, cz * 64 + k, cy, 23));
    const gi = Math.floor((i + 0.5) * (CELLS[0] / m)), gk = Math.floor((k + 0.5) * (CELLS[0] / m));
    const x = x0 + gi * cell, z = z0 + gk * cell;
    const dens = w.nodeAt(x, z)?.kind === "low" ? 0.85 : density(x, z, w.seed);
    if (dens < 0.08) continue;
    surfaces(w, x, z, y0, (j) => col(gi, gk, j), CELLS[0], cell, hits);
    for (const h of hits) {
      c.rng = r;
      const area = w.areaAt(x, z), [cd, fd] = character(area.node, area.edge);
      const pal = area.pal, gap = pathGap(c, x, z);
      const jx = x + r.range(-0.22, 0.22), jz = z + r.range(-0.22, 0.22);
      const ys = w.probe(jx, h.y + h.dir * 0.6, jz, -h.dir, 1.3, 0.15);
      if (ys === null) continue;
      if (h.dir < 0) {
        if (!r.chance(dens * cd * 0.95)) continue;
        const low = gap.g < 1.6 && ys - gap.fl < 3.2;
        const roll = r.next();
        if (roll < 0.5) {
          const count = 2 + Math.floor(r.next() * 5);
          for (let q = 0; q < count; q++) {
            const sx = jx + r.range(-0.35, 0.35) * (q ? 1 : 0), sz = jz + r.range(-0.35, 0.35) * (q ? 1 : 0);
            const sy = q ? w.probe(sx, ys - 0.5, sz, 1, 1, 0.15) : ys;
            const len = 0.1 + r.next() * r.next() * 1.4;
            if (sy !== null && !(low && sy - len < gap.fl + 2.3)) place(c, "straw", sx, sy, sz, -1, len, 0.026 + r.next() * 0.022, pal, { tint: 1.02 });
          }
        } else {
          const len = 0.12 + r.next() * r.next() * 1.5, rad = 0.035 + len * r.range(0.07, 0.14);
          if (low && ys - len < gap.fl + 2.3) continue;
          if (roll < 0.9) place(c, len > 0.5 ? r.pick(["cone0", "cone1", "cone2"] as const) : "coneLo", jx, ys, jz, -1, len, rad, pal);
          else if (roll < 0.96) place(c, r.chance(0.5) ? "drape0" : "drape1", jx, ys, jz, -1, len * 0.8, 0.2 + len * 0.3, pal, { widthOnly: true });
          else if (roll < 0.985) place(c, "needles", jx, ys, jz, -1, len * 0.6, rad * 0.5, pal);
          else if (!low) place(c, r.pick(["zigzag", "loop", "knot", "multi"] as const), jx, ys, jz, -1, len, rad * 0.8, pal, { tilt: r.range(-1.1, 1.1), tiltA: r.range(0, 6) });
        }
      } else {
        if (fd <= 0 || gap.g < 1.5 || !r.chance(dens * fd * 0.2)) continue;
        const count = 3 + Math.floor(r.next() * 6);
        for (let q = 0; q < count; q++) {
          const sx = jx + (q ? r.range(-0.55, 0.55) : 0), sz = jz + (q ? r.range(-0.55, 0.55) : 0), sy = q ? w.probe(sx, ys + 0.6, sz, -1, 1.3, 0.15) : ys;
          const len = 0.07 + r.next() * r.next() * (q ? 0.35 : 0.7), sg = pathGap(c, sx, sz).g;
          if (sy === null || sg < 1.5 || (sg < 2.1 && len > 0.2) || propGap(c, sx, sz) < 0.6) continue;
          if (place(c, r.chance(0.6) ? "stump" : "coneLo", sx, sy, sz, 1, len, 0.035 + len * 0.2, pal, { tint: r.range(0.55, 0.8) }) && len > 0.3) c.cols.push({ x: sx, z: sz, y0: sy - 0.3, y1: sy + len * 0.8, r: 0.03 + len * 0.18, sharp: true });
        }
      }
    }
  }
}

function detached(w: World, cell: number, x: number, y: number, z: number) {
  const R = Math.ceil(6 / cell), a = Math.floor(x / cell), b = Math.floor(y / cell), c = Math.floor(z / cell), seen = new Set<number>(), q: number[][] = [];
  for (let n = 0; n < 8; n++) q.push([n & 1, (n >> 1) & 1, (n >> 2) & 1]);
  while (q.length) {
    const [i, j, k] = q.pop()!, key = i + 40 + 81 * (j + 40 + 81 * (k + 40));
    if (seen.has(key) || w.field((a + i) * cell, (b + j) * cell, (c + k) * cell) > 0) continue;
    if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) >= Math.min(R, 38) || seen.size > 2500) return false;
    seen.add(key);
    q.push([i + 1, j, k], [i - 1, j, k], [i, j + 1, k], [i, j - 1, k], [i, j, k + 1], [i, j, k - 1]);
  }
  return true;
}
function dropLoose(w: World, buf: Buf, cell: number) {
  const root = Array.from({ length: buf.pos.length / 3 }, (_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (let t = 0; t < buf.idx.length; t += 3) for (const o of [1, 2]) root[find(buf.idx[t])] = find(buf.idx[t + o]);
  const boxes = new Map<number, number[]>();
  for (let v = 0; v < root.length; v++) {
    const r = find(v), b = boxes.get(r) ?? [1e9, 1e9, 1e9, -1e9, -1e9, -1e9, v];
    for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], buf.pos[v * 3 + a]); b[a + 3] = Math.max(b[a + 3], buf.pos[v * 3 + a]); }
    boxes.set(r, b);
  }
  const loose = new Set<number>();
  for (const [r, b] of boxes) {
    if (Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) > 6) continue;
    const v = b[6] * 3;
    if (detached(w, cell, buf.pos[v], buf.pos[v + 1], buf.pos[v + 2])) loose.add(r);
  }
  if (loose.size) buf.idx = buf.idx.filter((_, i) => !loose.has(find(buf.idx[i - (i % 3)])));
}

export function meshChunk(w: World, shade: Shader, cx: number, cy: number, cz: number, lod: number, bare = false): MeshData | null {
  const n = CELLS[lod], cell = CHUNK / n, x0 = cx * CHUNK, y0 = cy * CHUNK, z0 = cz * CHUNK;
  const Q = 4, qs = CHUNK / Q, coarse = new Float32Array((Q + 3) ** 3), C = Q + 3;
  let pos = false, neg = false, close = false;
  for (let k = -1; k <= Q + 1; k++) for (let j = -1; j <= Q + 1; j++) for (let i = -1; i <= Q + 1; i++) {
    const v = w.field(x0 + i * qs, y0 + j * qs, z0 + k * qs);
    coarse[i + 1 + C * (j + 1 + C * (k + 1))] = v;
    if (v > 0) pos = true; else neg = true;
    if (Math.abs(v) < 3.4) close = true;
  }
  if (!close && !(pos && neg)) return null;
  const M = n + 2, F = new Float32Array(M * M * M);
  const flat = new Uint8Array((Q + 2) ** 3), B = Q + 2;
  for (let k = 0; k < B; k++) for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
    let p = 0, q = 0;
    for (let a = 0; a < 8; a++) { const v = coarse[i + (a & 1) + C * (j + ((a >> 1) & 1) + C * (k + ((a >> 2) & 1)))]; if (v > 3.4) p++; else if (v < -3.4) q++; }
    flat[i + B * (j + B * k)] = p === 8 ? 1 : q === 8 ? 2 : 0;
  }
  const blk = (s: number) => clamp(Math.floor((s * cell) / qs) + 1, 0, B - 1);
  for (let k = 0; k < M; k++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const f = flat[blk(i - 1) + B * (blk(j - 1) + B * blk(k - 1))];
    F[i + M * (j + M * k)] = f === 1 ? 4 : f === 2 ? -4 : w.field(x0 + (i - 1) * cell, y0 + (j - 1) * cell, z0 + (k - 1) * cell);
  }
  // columns must be read in x,z order for the field's memo to help, but values are identical either way
  const buf = new Buf();
  const vid = new Int32Array((n + 1) ** 3).fill(-1), V = n + 1;
  const cellVertex = (i: number, j: number, k: number) => {
    const id = i + 1 + V * (j + 1 + V * (k + 1));
    if (vid[id] >= 0) return vid[id];
    const s: number[] = [];
    for (let a = 0; a < 8; a++) s.push(F[i + 1 + (a & 1) + M * (j + 1 + ((a >> 1) & 1) + M * (k + 1 + ((a >> 2) & 1)))]);
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      if (a & bit) continue;
      const b = a | bit;
      if (s[a] > 0 === s[b] > 0) continue;
      const t = s[a] / (s[a] - s[b]);
      sx += (a & 1) + (bit === 1 ? t : 0); sy += ((a >> 1) & 1) + (bit === 2 ? t : 0); sz += ((a >> 2) & 1) + (bit === 4 ? t : 0); cnt++;
    }
    const px = x0 + (i + sx / cnt) * cell, py = y0 + (j + sy / cnt) * cell, pz = z0 + (k + sz / cnt) * cell;
    let nx = s[1] + s[3] + s[5] + s[7] - s[0] - s[2] - s[4] - s[6];
    let ny = s[2] + s[3] + s[6] + s[7] - s[0] - s[1] - s[4] - s[5];
    let nz = s[4] + s[5] + s[6] + s[7] - s[0] - s[1] - s[2] - s[3];
    const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    if (bare) return (vid[id] = buf.vert(px, py, pz, nx, ny, nz, [0, 0, 0], { r: 0, g: 0, b: 0, fire: 0 }, 1, 0));
    const pal = w.areaAt(px, pz).pal;
    const ao = ambientOcclusion(w, px, py, pz, nx, ny, nz);
    const [col, wet] = rockColour(w, pal, px, py, pz, ny);
    const l = shade(px, py, pz, nx, ny, nz, PALETTE[pal].amb, ao);
    const near = w.nodeAt(px, pz);
    const moss = near?.kind === "handy" ? smooth(0.1, 0.8, ny + Math.sin(px * 0.4) * Math.sin(pz * 0.33)) * 0.8 : 0;
    return (vid[id] = buf.vert(px, py, pz, nx, ny, nz, col, l, ao, wet, moss));
  };
  const at = (i: number, j: number, k: number) => F[i + 1 + M * (j + 1 + M * (k + 1))];
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const v0 = at(i, j, k) > 0;
    for (let a = 0; a < 3; a++) {
      const v1 = at(i + (a === 0 ? 1 : 0), j + (a === 1 ? 1 : 0), k + (a === 2 ? 1 : 0)) > 0;
      if (v0 === v1) continue;
      const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => {
        const p = [i, j, k];
        p[(a + 1) % 3] += u - 1; p[(a + 2) % 3] += v - 1;
        return cellVertex(p[0], p[1], p[2]);
      });
      if (!v0) buf.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      else buf.idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  if (!bare) dropLoose(w, buf, cell);
  const rockVerts = buf.pos.length / 3, rockTris = buf.idx.length / 3;
  const edges = new Map<number, number>();
  for (let t = 0; t < buf.idx.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = buf.idx[t + e], b = buf.idx[t + ((e + 1) % 3)], key = a < b ? a * 100000 + b : b * 100000 + a;
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  const low = new Map<number, [number, number]>();
  const copy = (v: number, x: number, y: number, z: number) => {
    const o = v * 3, u = buf.pos.length / 3;
    buf.pos.push(x, y, z); buf.nrm.push(buf.nrm[o], buf.nrm[o + 1], buf.nrm[o + 2]);
    buf.col.push(buf.col[o], buf.col[o + 1], buf.col[o + 2]); buf.lit.push(buf.lit[o], buf.lit[o + 1], buf.lit[o + 2]);
    buf.ext.push(buf.ext[v * 4], buf.ext[v * 4 + 1], buf.ext[v * 4 + 2], buf.ext[v * 4 + 3]);
    return u;
  };
  const sink = (v: number): [number, number] => {
    let u = low.get(v);
    if (u === undefined) {
      const o = v * 3, p = [buf.pos[o], buf.pos[o + 1], buf.pos[o + 2]], nm = [buf.nrm[o], buf.nrm[o + 1], buf.nrm[o + 2]], base = [x0, y0, z0];
      const out = [0, 1, 2].map((i) => (p[i] < base[i] + cell * 0.6 ? -1 : p[i] > base[i] + CHUNK - cell * 1.6 ? 1 : 0));
      const d = out[0] * nm[0] + out[1] * nm[1] + out[2] * nm[2];
      const t = out.map((c, i) => c - nm[i] * d), L = Math.hypot(t[0], t[1], t[2]) || 1;
      const reach = lod ? 1.3 : 0.7, depth = 0.5;
      const flat = p.map((c, i) => c + (t[i] / L) * reach);
      const s = [...flat], E = 0.06;
      for (let k = 0; k < 4; k++) {
        const f = w.field(s[0], s[1], s[2]);
        const gr = [w.field(s[0] + E, s[1], s[2]) - f, w.field(s[0], s[1] + E, s[2]) - f, w.field(s[0], s[1], s[2] + E) - f].map((d) => d / E);
        const g2 = gr[0] * gr[0] + gr[1] * gr[1] + gr[2] * gr[2];
        if (g2 < 1e-4) break;
        for (let i = 0; i < 3; i++) s[i] -= clamp((f * gr[i]) / g2, -0.4, 0.4);
      }
      const ok = Math.hypot(s[0] - flat[0], s[1] - flat[1], s[2] - flat[2]) < reach;
      const q = (ok ? s : p).map((c, i) => c - nm[i] * 0.1);
      const a = copy(v, q[0], q[1], q[2]), b = copy(v, q[0] - nm[0] * depth, q[1] - nm[1] * depth, q[2] - nm[2] * depth);
      low.set(v, (u = [a, b]));
    }
    return u;
  };
  for (const [key, count] of edges) {
    if (count !== 1) continue;
    const a = Math.floor(key / 100000), b = key % 100000, [a1, a2] = sink(a), [b1, b2] = sink(b);
    buf.idx.push(a, b, b1, a, b1, a1, a, b1, b, a, a1, b1, a1, b1, b2, a1, b2, a2, a1, b2, b1, a1, a2, b2);
  }
  const ctx: Ctx = {
    w, shade, buf, cols: [], roots: [], drips: [], lod, rng: new RNG(1), forms: 0,
    props: w.props.map((p) => (p.t === "tarpool" ? { ...p, r: 2.9 } : p)).filter((p) => p.sup === "floor" && p.r > 0 && p.t !== "boulder" && p.x > x0 - 6 && p.x < x0 + CHUNK + 6 && p.z > z0 - 6 && p.z < z0 + CHUNK + 6),
    edges: w.edges.filter((e) => e.pts.some((p) => p[0] > x0 - 8 && p[0] < x0 + CHUNK + 8 && p[2] > z0 - 8 && p[2] < z0 + CHUNK + 8)),
  };
  grow(ctx, cx, cy, cz, lod === 0 ? (i, k, j) => F[i + 1 + M * (j + 1 + M * (k + 1))] : null);
  if (!buf.idx.length && !ctx.forms) return null;
  return {
    pos: new Float32Array(buf.pos), nrm: new Float32Array(buf.nrm), col: new Uint8Array(buf.col), lit: new Uint16Array(buf.lit), ext: new Uint8Array(buf.ext), idx: new Uint32Array(buf.idx),
    cols: ctx.cols, roots: new Float32Array(ctx.roots), forms: ctx.forms, rockVerts, rockTris, drips: new Float32Array(ctx.drips),
  };
}

export function chunksAround(x: number, y: number, z: number, radius: number) {
  const out: [number, number, number, number][] = [];
  const R = Math.ceil(radius / CHUNK), ci = Math.floor(x / CHUNK), ck = Math.floor(z / CHUNK);
  for (let i = ci - R; i <= ci + R; i++) for (let k = ck - R; k <= ck + R; k++) for (let j = -3; j <= 5; j++) {
    const d = Math.hypot((i + 0.5) * CHUNK - x, ((j + 0.5) * CHUNK - y) * 1.2, (k + 0.5) * CHUNK - z);
    if (d < radius + 8) out.push([i, j, k, d]);
  }
  return out.sort((a, b) => a[3] - b[3]);
}
