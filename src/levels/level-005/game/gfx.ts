// Geometry builder (with a dry mode that only collects layout), vertex-light baker and the shared shader material.
import * as THREE from "three";
import { type Layout, type Light, type Rect, type V3, type ExitSpec, type NpcSpec, type Emitter, type Marker } from "./core";
import { getTex, TEX_SIZE, type TexId } from "./tex";

export class Bucket { pos: number[] = []; nrm: number[] = []; uv: number[] = []; tint: number[] = []; em: number[] = []; idx: number[] = []; }
export class Part { buckets = new Map<TexId, Bucket>(); constructor(public cx: number, public cz: number, public r: number) {} }

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);

export class Builder {
  part!: Part; ox = 0; oz = 0; dir = 0;
  tex: TexId = "flat"; tint: V3 = [1, 1, 1]; em = 0; uvf: ((x: number, y: number, z: number) => [number, number]) | null = null;
  private rot = 0; private rpu = 0; private rpv = 0; private cr = 1; private sr = 0;
  constructor(public dry: boolean, public L: Layout) {}
  begin(p: Part) { this.part = p; }
  frame(ox: number, oz: number, dir: number) { this.ox = ox; this.oz = oz; this.dir = dir; this.rot = 0; }
  m(tex: TexId, tint: V3 = [1, 1, 1], em = 0) { this.tex = tex; this.tint = tint; this.em = em; this.uvf = null; return this; }
  spin(a: number, pu: number, pv: number) { this.rot = a; this.rpu = pu; this.rpv = pv; this.cr = Math.cos(a); this.sr = Math.sin(a); }
  unspin() { this.rot = 0; }
  private stack: [number, number, number][] = [];
  push(pu: number, pv: number, k: number) { this.stack.push([this.ox, this.oz, this.dir]); const [x, z] = this.W(pu, pv); this.ox = x; this.oz = z; this.dir = (this.dir + k) % 4; }
  pop() { const s = this.stack.pop()!; this.ox = s[0]; this.oz = s[1]; this.dir = s[2]; }
  W(u: number, v: number): [number, number] {
    if (this.rot) { const du = u - this.rpu, dv = v - this.rpv; u = this.rpu + du * this.cr - dv * this.sr; v = this.rpv + du * this.sr + dv * this.cr; }
    switch (this.dir) { case 0: return [this.ox + u, this.oz + v]; case 1: return [this.ox - v, this.oz + u]; case 2: return [this.ox - u, this.oz - v]; default: return [this.ox + v, this.oz - u]; }
  }
  private WN(nu: number, nv: number): [number, number] {
    if (this.rot) { const a = nu * this.cr - nv * this.sr, b = nu * this.sr + nv * this.cr; nu = a; nv = b; }
    switch (this.dir) { case 0: return [nu, nv]; case 1: return [-nv, nu]; case 2: return [-nu, -nv]; default: return [nv, -nu]; }
  }
  private bk(): Bucket { let b = this.part.buckets.get(this.tex); if (!b) { b = new Bucket(); this.part.buckets.set(this.tex, b); } return b; }
  private vert(b: Bucket, u: number, y: number, v: number, n: V3): number {
    const [x, z] = this.W(u, v), [nx, nz] = this.WN(n[0], n[2]);
    const i = b.pos.length / 3;
    b.pos.push(x, y, z); b.nrm.push(nx, n[1], nz);
    let tu: number, tv: number;
    if (this.uvf) [tu, tv] = this.uvf(x, y, z);
    else if (Math.abs(n[1]) > 0.7) { tu = x; tv = z; } else if (Math.abs(nx) > Math.abs(nz)) { tu = z; tv = y; } else { tu = x; tv = y; }
    b.uv.push(tu / TEX_SIZE[this.tex], tv / TEX_SIZE[this.tex]);
    b.tint.push(this.tint[0], this.tint[1], this.tint[2]); b.em.push(this.em);
    return i;
  }
  grid(a: V3, U: V3, V: V3, n: V3, step = 0) {
    if (this.dry) return;
    const b = this.bk(), nu = step ? Math.max(1, Math.ceil(len(U) / step - 1e-6)) : 1, nv = step ? Math.max(1, Math.ceil(len(V) / step - 1e-6)) : 1;
    const flip = dot(cross(U, V), n) < 0, base = b.pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const s = i / nu, t = j / nv; this.vert(b, a[0] + U[0] * s + V[0] * t, a[1] + U[1] * s + V[1] * t, a[2] + U[2] * s + V[2] * t, n); }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p = base + j * w + i, q = p + 1, r = p + w + 1, s = p + w;
      if (flip) b.idx.push(p, r, q, p, s, r); else b.idx.push(p, q, r, p, r, s);
    }
  }
  quad(p0: V3, p1: V3, p2: V3, p3: V3, n: V3) {
    if (this.dry) return;
    const b = this.bk(), g = cross(sub(p1, p0), sub(p2, p0));
    const i0 = this.vert(b, p0[0], p0[1], p0[2], n), i1 = this.vert(b, p1[0], p1[1], p1[2], n), i2 = this.vert(b, p2[0], p2[1], p2[2], n), i3 = this.vert(b, p3[0], p3[1], p3[2], n);
    if (dot(g, n) >= 0) b.idx.push(i0, i1, i2, i0, i2, i3); else b.idx.push(i0, i2, i1, i0, i3, i2);
  }
  tri(p0: V3, p1: V3, p2: V3, n: V3) {
    if (this.dry) return;
    const b = this.bk(), g = cross(sub(p1, p0), sub(p2, p0));
    const i0 = this.vert(b, p0[0], p0[1], p0[2], n), i1 = this.vert(b, p1[0], p1[1], p1[2], n), i2 = this.vert(b, p2[0], p2[1], p2[2], n);
    if (dot(g, n) >= 0) b.idx.push(i0, i1, i2); else b.idx.push(i0, i2, i1);
  }
  box(u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, step = 0, skip = "") {
    if (this.dry) return;
    const du = u1 - u0, dy = y1 - y0, dv = v1 - v0;
    if (!skip.includes("+u")) this.grid([u1, y0, v0], [0, 0, dv], [0, dy, 0], [1, 0, 0], step);
    if (!skip.includes("-u")) this.grid([u0, y0, v0], [0, 0, dv], [0, dy, 0], [-1, 0, 0], step);
    if (!skip.includes("+y")) this.grid([u0, y1, v0], [du, 0, 0], [0, 0, dv], [0, 1, 0], step);
    if (!skip.includes("-y")) this.grid([u0, y0, v0], [du, 0, 0], [0, 0, dv], [0, -1, 0], step);
    if (!skip.includes("+v")) this.grid([u0, y0, v1], [du, 0, 0], [0, dy, 0], [0, 0, 1], step);
    if (!skip.includes("-v")) this.grid([u0, y0, v0], [du, 0, 0], [0, dy, 0], [0, 0, -1], step);
  }
  soft(u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, r = 0.025) {
    if (this.dry) return;
    r = Math.min(r, (u1 - u0) * 0.45, (y1 - y0) * 0.45, (v1 - v0) * 0.45);
    const lo = [u0, y0, v0], hi = [u1, y1, v1];
    const P = (s: number[], k: number): V3 => [0, 1, 2].map((i) => (s[i] ? hi[i] : lo[i]) + (i === k ? 0 : s[i] ? -r : r)) as V3;
    const N = (s: number[], axes: number[]): V3 => { const n: V3 = [0, 0, 0]; for (const i of axes) n[i] = (s[i] ? 1 : -1) / Math.sqrt(axes.length); return n; };
    for (let k = 0; k < 3; k++) {
      const [i, j] = [0, 1, 2].filter((x) => x !== k);
      for (const e of [0, 1]) { const s = (a: number, b: number) => { const o = [0, 0, 0]; o[k] = e; o[i] = a; o[j] = b; return o; }; this.quad(P(s(0, 0), k), P(s(1, 0), k), P(s(1, 1), k), P(s(0, 1), k), N(s(0, 0), [k])); }
      for (const a of [0, 1]) for (const b of [0, 1]) { const s = (e: number) => { const o = [0, 0, 0]; o[k] = e; o[i] = a; o[j] = b; return o; }; this.quad(P(s(0), i), P(s(1), i), P(s(1), j), P(s(0), j), N(s(0), [i, j])); }
    }
    for (let m = 0; m < 8; m++) { const s = [m & 1, (m >> 1) & 1, (m >> 2) & 1]; this.tri(P(s, 0), P(s, 1), P(s, 2), N(s, [0, 1, 2])); }
  }
  lathe(cu: number, cv: number, prof: [number, number][], seg = 10, y0 = 0) {
    if (this.dry) return;
    const b = this.bk();
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, h0] = prof[k], [r1, h1] = prof[k + 1], dr = r1 - r0, dh = h1 - h0, l = Math.hypot(dr, dh);
      if (l < 1e-6) continue;
      const nr = dh / l, ny = -dr / l, base = b.pos.length / 3;
      for (const [r, h] of [[r0, h0], [r1, h1]]) for (let s = 0; s <= seg; s++) { const a = (s / seg) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); this.vert(b, cu + c * r, y0 + h, cv + sn * r, [c * nr, ny, sn * nr]); }
      for (let s = 0; s < seg; s++) { const p = base + s, q = p + 1, r = p + seg + 1, t = r + 1; b.idx.push(p, r, q, q, r, t); }
    }
  }
  tube(a: V3, c: V3, r0: number, seg = 6, r1 = r0, caps = false) {
    if (this.dry) return;
    const d = sub(c, a), L = len(d); if (L < 1e-6) return;
    const ax: V3 = [d[0] / L, d[1] / L, d[2] / L];
    const t: V3 = Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let e1 = cross(ax, t); const l1 = len(e1); e1 = [e1[0] / l1, e1[1] / l1, e1[2] / l1]; const e2 = cross(ax, e1);
    const b = this.bk(), base = b.pos.length / 3, tilt = (r0 - r1) / L;
    for (let ring = 0; ring < 2; ring++) for (let s = 0; s <= seg; s++) {
      const an = (s / seg) * Math.PI * 2, cc = Math.cos(an), sn = Math.sin(an), r = ring ? r1 : r0;
      const nx = e1[0] * cc + e2[0] * sn, ny = e1[1] * cc + e2[1] * sn, nz = e1[2] * cc + e2[2] * sn;
      this.vert(b, (ring ? c[0] : a[0]) + nx * r, (ring ? c[1] : a[1]) + ny * r, (ring ? c[2] : a[2]) + nz * r, [nx + ax[0] * tilt, ny + ax[1] * tilt, nz + ax[2] * tilt]);
    }
    for (let s = 0; s < seg; s++) { const p = base + s, q = p + 1, r = p + seg + 1, tt = r + 1; b.idx.push(p, q, r, q, tt, r); }
    for (let s = 0; s < seg; s++) { const p = base + s, q = p + 1, r = p + seg + 1, tt = r + 1; b.idx.push(p, r, q, q, r, tt); }
    if (caps) { this.disc(a, ax, r0, seg, true); this.disc(c, ax, r1, seg, false); }
  }
  private disc(c: V3, ax: V3, r: number, seg: number, back: boolean) {
    const t: V3 = Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let e1 = cross(ax, t); const l1 = len(e1); e1 = [e1[0] / l1, e1[1] / l1, e1[2] / l1]; const e2 = cross(ax, e1);
    const n: V3 = back ? [-ax[0], -ax[1], -ax[2]] : ax;
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * 6.2832, a1 = ((s + 1) / seg) * 6.2832;
      const p = (an: number): V3 => [c[0] + (e1[0] * Math.cos(an) + e2[0] * Math.sin(an)) * r, c[1] + (e1[1] * Math.cos(an) + e2[1] * Math.sin(an)) * r, c[2] + (e1[2] * Math.cos(an) + e2[2] * Math.sin(an)) * r];
      this.tri(c, p(a0), p(a1), n);
    }
  }
  ribbon(pts: V3[], widths: number[], side: V3) {
    if (this.dry) return;
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], c = pts[k + 1], wa = widths[k], wc = widths[k + 1];
      const p0: V3 = [a[0] - side[0] * wa, a[1] - side[1] * wa, a[2] - side[2] * wa], p1: V3 = [a[0] + side[0] * wa, a[1] + side[1] * wa, a[2] + side[2] * wa];
      const p2: V3 = [c[0] + side[0] * wc, c[1] + side[1] * wc, c[2] + side[2] * wc], p3: V3 = [c[0] - side[0] * wc, c[1] - side[1] * wc, c[2] - side[2] * wc];
      const n = cross(sub(p1, p0), sub(p3, p0)); const l = len(n) || 1; const nn: V3 = [n[0] / l, n[1] / l, n[2] / l];
      this.quad(p0, p1, p2, p3, nn); this.quad(p0, p1, p2, p3, [-nn[0], -nn[1], -nn[2]]);
    }
  }
  solid(u0: number, v0: number, u1: number, v1: number, low = false) {
    if (!this.dry) return;
    const [xa, za] = this.W(u0, v0), [xb, zb] = this.W(u1, v1);
    this.L.rects.push({ x0: Math.min(xa, xb), z0: Math.min(za, zb), x1: Math.max(xa, xb), z1: Math.max(za, zb), low });
  }
  light(u: number, y: number, v: number, R: number, I: number, col: V3, g: number) { if (!this.dry) return; const [x, z] = this.W(u, v); this.L.lights.push({ x, y, z, R, I, col, g }); }
  flame(u: number, y: number, v: number, s = 1, g = 0) { if (!this.dry) return; const [x, z] = this.W(u, v); this.L.flames.push({ x, y, z, s, g }); }
  exit(u: number, v: number, r: number, label: string, kind: ExitSpec["kind"], to: number, y = 0) { if (!this.dry) return; const [x, z] = this.W(u, v); this.L.exits.push({ x, z, r, label, kind, to, y }); }
  stairs(u0: number, u1: number, v: number, rise: number, label: string, to: number) {
    if (this.dry) return; const [x0, z0] = this.W(u0, v), [x1, z1] = this.W(u1, v); this.L.exits.push({ x: x0, z: z0, r: 1.6, label, kind: "level", to, y: 0, climb: { x0, z0, x1, z1, rise } });
  }
  emitter(u: number, y: number, v: number, kind: Emitter["kind"]) { if (!this.dry) return; const [x, z] = this.W(u, v); this.L.emit.push({ x, y, z, kind }); }
  mark(u: number, v: number, kind: Marker["kind"], r: number, val?: number) { if (!this.dry) return; const [x, z] = this.W(u, v); this.L.marks.push({ x, z, kind, r, v: val }); }
  npc(n: Omit<NpcSpec, "x" | "z" | "home"> & { u: number; v: number; hu0: number; hv0: number; hu1: number; hv1: number }) {
    if (!this.dry) return; const [x, z] = this.W(n.u, n.v), [xa, za] = this.W(n.hu0, n.hv0), [xb, zb] = this.W(n.hu1, n.hv1);
    this.L.npcs.push({ id: n.id, x, z, name: n.name, lines: n.lines, hue: n.hue, walk: n.walk, role: n.role, pose: n.pose, yaw: n.yaw, home: { x0: Math.min(xa, xb), z0: Math.min(za, zb), x1: Math.max(xa, xb), z1: Math.max(za, zb) } });
  }
  ramp(u0: number, v0: number, u1: number, v1: number, yLow: number, yHigh: number, alongU: boolean, risingPositive: boolean) {
    if (!this.dry) return; const [xa, za] = this.W(u0, v0), [xb, zb] = this.W(u1, v1);
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), z0 = Math.min(za, zb), z1 = Math.max(za, zb);
    const uIsX = this.dir % 2 === 0, axis = (alongU ? (uIsX ? 0 : 1) : (uIsX ? 1 : 0)) as 0 | 1;
    const [pa] = this.W(0, 0), [pb] = this.W(alongU ? 1 : 0, alongU ? 0 : 1); void pa; void pb;
    const [wx0, wz0] = this.W(0, 0), [wx1, wz1] = this.W(alongU ? 1 : 0, alongU ? 0 : 1);
    const sgn = (axis === 0 ? wx1 - wx0 : wz1 - wz0) * (risingPositive ? 1 : -1) > 0;
    this.L.ramps.push({ x0, z0, x1, z1, y0: sgn ? yLow : yHigh, y1: sgn ? yHigh : yLow, axis });
  }
}

export class Occ {
  n: number; data: Uint8Array;
  constructor(public x0: number, public z0: number, public size: number, public res = 0.25) { this.n = Math.ceil(size / res); this.data = new Uint8Array(this.n * this.n); }
  fill(rects: Rect[]) {
    for (const r of rects) {
      if (r.low) continue;
      const i0 = Math.max(0, Math.floor((r.x0 - this.x0) / this.res)), i1 = Math.min(this.n - 1, Math.floor((r.x1 - this.x0) / this.res));
      const j0 = Math.max(0, Math.floor((r.z0 - this.z0) / this.res)), j1 = Math.min(this.n - 1, Math.floor((r.z1 - this.z0) / this.res));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.data[j * this.n + i] = 1;
    }
  }
  blocked(x: number, z: number) { const i = Math.floor((x - this.x0) / this.res), j = Math.floor((z - this.z0) / this.res); if (i < 0 || j < 0 || i >= this.n || j >= this.n) return false; return this.data[j * this.n + i] === 1; }
}

const CELLS = 10;
export class LightIndex {
  cells = new Map<number, Light[]>();
  constructor(lights: Light[]) { for (const l of lights) { const k = Math.floor(l.x / CELLS) * 100003 + Math.floor(l.z / CELLS); const a = this.cells.get(k); if (a) a.push(l); else this.cells.set(k, [l]); } }
}
export interface BakeOpts { amb: V3; exposureK?: number }
export class Baker {
  done = false;
  private items: { tex: TexId; b: Bucket; lit: Float32Array; fl: Float32Array; ge: Float32Array }[] = [];
  private cur = 0; private vi = 0;
  private acc = new Float32Array(8 * 3);
  constructor(part: Part, private li: LightIndex, private occ: Occ, private amb: V3) {
    for (const [tex, b] of part.buckets) { const n = b.pos.length / 3; this.items.push({ tex, b, lit: new Float32Array(n * 3), fl: new Float32Array(n * 3), ge: new Float32Array(n * 2) }); }
  }
  step(ms: number) {
    const t0 = performance.now();
    while (!this.done) {
      if (this.cur >= this.items.length) { this.done = true; break; }
      const it = this.items[this.cur], n = it.b.pos.length / 3;
      const end = Math.min(n, this.vi + 400);
      for (; this.vi < end; this.vi++) this.vertex(it, this.vi);
      if (this.vi >= n) { this.cur++; this.vi = 0; }
      if (performance.now() - t0 > ms) break;
    }
  }
  private vertex(it: { b: Bucket; lit: Float32Array; fl: Float32Array; ge: Float32Array }, i: number) {
    const b = it.b, px = b.pos[i * 3], py = b.pos[i * 3 + 1], pz = b.pos[i * 3 + 2], nx = b.nrm[i * 3], ny = b.nrm[i * 3 + 1], nz = b.nrm[i * 3 + 2];
    const acc = this.acc; acc.fill(0);
    const cx = Math.floor(px / CELLS), cz = Math.floor(pz / CELLS);
    const sx = px + nx * 0.18, sz = pz + nz * 0.18, occ = this.occ;
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) {
      const arr = this.li.cells.get((cx + a) * 100003 + (cz + c));
      if (!arr) continue;
      for (let k = 0; k < arr.length; k++) {
        const l = arr[k], dx = l.x - px, dy = l.y - py, dz = l.z - pz, d2 = dx * dx + dy * dy + dz * dz, R2 = l.R * l.R;
        if (d2 >= R2) continue;
        let vis = 1; const d = Math.sqrt(d2) + 1e-4, ndl = (nx * dx + ny * dy + nz * dz) / d;
        const w = ndl * 0.8 + 0.2; if (w <= 0) continue;
        const win = 1 - d2 / R2, f = (l.I / (d2 + 1.3)) * win * win * w * 2.1;
        if (f < 0.004) continue;
        if (d > 0.8) {
          const mx = l.x - sx, mz = l.z - sz, md = Math.hypot(mx, mz), steps = Math.ceil(md / 0.25);
          let hit = false;
          for (let s = 1; s < steps; s++) { const t = s / steps; if (occ.blocked(sx + mx * t, sz + mz * t)) { hit = true; break; } }
          if (hit) vis = 0.3;
        }
        const o = l.g * 3; const fv = f * vis; acc[o] += l.col[0] * fv; acc[o + 1] += l.col[1] * fv; acc[o + 2] += l.col[2] * fv;
      }
    }
    let best = -1, bv = 0.0;
    for (let g = 0; g < 7; g++) { const v = acc[g * 3] + acc[g * 3 + 1] * 0.8 + acc[g * 3 + 2] * 0.5; if (v > bv) { bv = v; best = g; } }
    const fa = ny > 0.5 ? 1.7 : ny < -0.5 ? 1.3 : 1; let r = this.amb[0] * fa, gg = this.amb[1] * fa, bb = this.amb[2] * fa;
    for (let g = 0; g < 8; g++) if (g !== best) { r += acc[g * 3]; gg += acc[g * 3 + 1]; bb += acc[g * 3 + 2]; }
    it.lit[i * 3] = r; it.lit[i * 3 + 1] = gg; it.lit[i * 3 + 2] = bb;
    if (best >= 0) { it.fl[i * 3] = acc[best * 3]; it.fl[i * 3 + 1] = acc[best * 3 + 1]; it.fl[i * 3 + 2] = acc[best * 3 + 2]; }
    it.ge[i * 2] = best >= 0 ? best : 7; it.ge[i * 2 + 1] = b.em[i];
  }
  geometries(): { tex: TexId; geo: THREE.BufferGeometry }[] {
    return this.items.map((it) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(it.b.pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(it.b.uv, 2));
      g.setAttribute("tint", new THREE.Float32BufferAttribute(it.b.tint, 3));
      g.setAttribute("lit", new THREE.BufferAttribute(it.lit, 3));
      g.setAttribute("fl", new THREE.BufferAttribute(it.fl, 3));
      g.setAttribute("ge", new THREE.BufferAttribute(it.ge, 2));
      g.setIndex(it.b.idx.length > 65000 || it.b.pos.length / 3 > 65000 ? new THREE.Uint32BufferAttribute(it.b.idx, 1) : new THREE.Uint16BufferAttribute(it.b.idx, 1));
      g.computeBoundingSphere();
      return { tex: it.tex, geo: g };
    });
  }
}

export interface Shared {
  uTime: { value: number }; uF: { value: number[] }; uFog: { value: THREE.Color }; uFogD: { value: number }; uExp: { value: number }; uCam: { value: THREE.Vector3 };
  uTorch: { value: number }; uTdir: { value: THREE.Vector3 }; uAmb: { value: THREE.Color }; uFade: { value: number }; uSan: { value: number }; uPx: { value: number };
}
export function createShared(): Shared {
  return { uTime: { value: 0 }, uF: { value: [1, 1, 1, 1, 1, 1, 1, 1] }, uFog: { value: new THREE.Color(0.06, 0.035, 0.016) }, uFogD: { value: 0.0125 }, uExp: { value: 1.55 }, uCam: { value: new THREE.Vector3() }, uTorch: { value: 0 }, uTdir: { value: new THREE.Vector3(0, 0, -1) }, uAmb: { value: new THREE.Color(0, 0, 0) }, uFade: { value: 1 }, uSan: { value: 0 }, uPx: { value: 600 } };
}
const VS = `
attribute vec3 tint; attribute vec3 lit; attribute vec3 fl; attribute vec2 ge;
varying vec2 vUv; varying vec3 vTint; varying vec3 vLit; varying vec3 vFl; varying float vG; varying float vEm; varying vec3 vW;
void main(){ vUv=uv; vTint=tint; vLit=lit; vFl=fl; vG=ge.x; vEm=ge.y; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }`;
const FS = `
precision highp float;
uniform sampler2D map; uniform float uScale; uniform float uF[8]; uniform vec3 uFog; uniform float uFogD; uniform float uExp; uniform vec3 uCam; uniform float uTorch; uniform vec3 uTdir; uniform vec3 uAmb; uniform float uFade; uniform float uSan;
varying vec2 vUv; varying vec3 vTint; varying vec3 vLit; varying vec3 vFl; varying float vG; varying float vEm; varying vec3 vW;
void main(){
  vec3 t = texture2D(map, vUv).rgb;
  int gi = int(vG + 0.5); float f = 1.0;
  for (int i = 0; i < 8; i++) { if (i == gi) f = uF[i]; }
  vec3 L = vLit + vFl * f + uAmb;
  vec3 V = vW - uCam; float d = length(V);
  if (uTorch > 0.5) { float c = dot(V / d, uTdir); float cone = smoothstep(0.78, 0.96, c); L += vec3(1.0, 0.82, 0.55) * cone * 1.6 / (1.0 + d * d * 0.06); }
  vec3 col = t * vTint * L + vTint * vEm * mix(1.0, f, 0.8);
  float fg = 1.0 - exp(-d * d * uFogD * uFogD);
  col = mix(col, uFog, fg);
  float lum = max(max(col.r, col.g), col.b) + 1e-4;
  col *= (1.0 - exp(-lum * uExp)) / lum;
  col *= 1.0 - uSan * 0.35 * smoothstep(0.3, 1.1, length(gl_FragCoord.xy / 800.0 - 0.7));
  gl_FragColor = vec4(col * uFade, 1.0);
}`;
const GLASS = `
precision highp float;
uniform float uF[8]; uniform vec3 uFog; uniform float uFogD; uniform float uExp; uniform vec3 uCam; uniform float uFade;
varying vec3 vLit; varying vec3 vFl; varying float vG; varying float vEm; varying vec3 vW;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
void main(){
  int gi = int(vG + 0.5); float f = 1.0; for (int i = 0; i < 8; i++) { if (i == gi) f = uF[i]; }
  vec3 D = vW - uCam; float d = length(D); vec3 V = -D / max(d, 0.001);
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(n, V) < 0.0) n = -n;
  float fres = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 3.0);
  float along = abs(n.z) > 0.5 ? vW.x : vW.z; vec2 wuv = vec2(along, vW.y);
  vec3 r = reflect(-V, n); float tt = (3.6 - vW.y) / max(abs(r.y), 0.08); vec3 hp = vW + r * min(tt, 30.0);
  float wob = vn(wuv * 9.0);
  vec3 rl = vLit + vFl * f;
  float lamps = smoothstep(0.55, 0.95, vn(hp.xz * 0.9 + wob * 0.15)) * f;
  vec3 col;
  if (vEm < 0.5) {
    float br = vn(vec2(along * 7.0, vW.y * 60.0));
    col = vec3(0.012) + 0.012 * br + 0.02 * smoothstep(0.78, 0.95, vn(vec2(along * 3.0, vW.y * 11.0))) + rl * (0.012 + 0.04 * fres) * (0.5 + 0.5 * wob);
  } else {
    float crease = vn(vec2(along * 14.0 + vW.y * 2.0, vW.y * 3.0));
    col = vec3(0.008, 0.01, 0.013) + rl * (0.035 + 0.3 * fres) * (0.6 + 0.6 * crease) + vec3(1.0, 0.72, 0.42) * lamps * (0.03 + 0.22 * fres) * (0.6 + 0.4 * crease)
        + vec3(0.008, 0.01, 0.014) * smoothstep(0.7, 0.9, crease);
  }
  col = mix(col, uFog, 1.0 - exp(-d * d * uFogD * uFogD));
  float lum = max(max(col.r, col.g), col.b) + 1e-4; col *= (1.0 - exp(-lum * uExp)) / lum;
  gl_FragColor = vec4(col * uFade, 1.0);
}`;
export function makeMaterial(id: TexId, sh: Shared): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: id === "blackglass" ? GLASS : FS, side: THREE.FrontSide,
    uniforms: { map: { value: getTex(id) }, uScale: { value: 1 }, uF: sh.uF, uFog: sh.uFog, uFogD: sh.uFogD, uExp: sh.uExp, uCam: sh.uCam, uTorch: sh.uTorch, uTdir: sh.uTdir, uAmb: sh.uAmb, uFade: sh.uFade, uSan: sh.uSan },
  });
  return m;
}
const PVS = `
attribute vec3 aP; varying float vA; varying vec3 vC; uniform float uTime; uniform float uPx; uniform float uF[8]; uniform vec3 uCam; uniform float uFogD; uniform vec3 uHalo;
void main(){
  int gi = int(aP.y + 0.5); float f = 1.0; for (int i = 0; i < 8; i++) { if (i == gi) f = uF[i]; }
  vec4 mv = viewMatrix * vec4(position, 1.0);
  float d = max(0.3, -mv.z);
  float sz = aP.x * uPx / d; gl_PointSize = clamp(sz * (0.85 + 0.3 * f), 2.0, 110.0);
  float dd = length(position - uCam); vA = f * exp(-dd * dd * uFogD * uFogD) * smoothstep(0.25, 0.9, dd);
  vC = uHalo;
  gl_Position = projectionMatrix * mv;
}`;
const PFS = `
precision highp float; varying float vA; varying vec3 vC; uniform float uFade;
void main(){ vec2 p = gl_PointCoord - 0.5; float r = length(p) * 2.0; if (r > 1.0) discard; float a = pow(1.0 - r, 2.6); gl_FragColor = vec4(vC * a * vA * 0.55 * uFade, 1.0); }`;
export function makeHaloMaterial(sh: Shared, col: V3 = [1.0, 0.55, 0.2]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: PVS, fragmentShader: PFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: sh.uTime, uPx: sh.uPx as unknown as { value: number }, uF: sh.uF, uCam: sh.uCam, uFogD: sh.uFogD, uFade: sh.uFade, uHalo: { value: new THREE.Vector3(col[0], col[1], col[2]) } },
  });
}
export function haloGeometry(fl: { x: number; y: number; z: number; s: number; g: number }[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), p = new Float32Array(fl.length * 3), a = new Float32Array(fl.length * 3);
  fl.forEach((f, i) => { p[i * 3] = f.x; p[i * 3 + 1] = f.y + 0.02; p[i * 3 + 2] = f.z; a[i * 3] = 0.22 * f.s; a[i * 3 + 1] = f.g; });
  g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("aP", new THREE.BufferAttribute(a, 3));
  return g;
}
