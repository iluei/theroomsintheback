// Geometry builder: primitives, tunnel shell, service lanes (pipes / trays / conduit), fixtures.
import * as THREE from "three";
import { CELL, CHN, DX, DZ, SURF, clamp, hash01, hash32 } from "./core";
import type { V2, V3 } from "./core";
import type { Cell, Chain, LaneSpec } from "./world";
import { LANE_N, World } from "./world";
import { FORM, LAMP, TYPES } from "./styles";
import { addStructure, sideOfNormal, wallSurf } from "./structure";
import { addCrawl, addDoor, addEquip, addProps } from "./details";
import type { ChunkOut } from "./details";

export type Occ = [number, number, number, number, number, number, number];
export interface Stain { x: number; z: number; y: number; w: number; a: number }

export const yawOf = (dx: number, dz: number) => Math.atan2(-dz, dx);
const smoothstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class GB {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; tint: number[] = []; info: number[] = []; ex: number[] = []; idx: number[] = [];
  n = 0;
  surf = 0; col: V3 = [1, 1, 1]; p = 0; q = 0; w = 0; stain = 0; ex2 = 0; ao = 1; unit = false;
  aoFn: ((x: number, y: number, z: number, nx: number, ny: number, nz: number) => number) | null = null;
  set(surf: number, col: V3 = [1, 1, 1], p = 0, q = 0, w = 0) {
    this.surf = surf; this.col = col; this.p = p; this.q = q; this.w = w;
    this.aoFn = null; this.ao = 1; this.stain = 0; this.ex2 = 0; this.unit = false;
  }
  dirAO(dx: number, dy: number, dz: number, k = 0.5) {
    this.aoFn = (_x, _y, _z, nx, ny, nz) => 1 - k * Math.max(0, nx * dx + ny * dy + nz * dz);
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) {
    const a = this.aoFn ? this.aoFn(x, y, z, nx, ny, nz) : this.ao;
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, v);
    this.tint.push(this.col[0] * a, this.col[1] * a, this.col[2] * a);
    this.info.push(this.surf, this.p, this.q, this.w);
    this.ex.push(this.stain, this.ex2);
    this.n++;
  }
  quadN(a: V3, b: V3, c: V3, d: V3, nx: number, ny: number, nz: number) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * nx + cy * ny + cz * nz < 0) { const t = b; b = d; d = t; }
    const lu = this.unit ? 1 : Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const lv = this.unit ? 1 : Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const i = this.n;
    this.vert(a[0], a[1], a[2], nx, ny, nz, 0, 0); this.vert(b[0], b[1], b[2], nx, ny, nz, lu, 0);
    this.vert(c[0], c[1], c[2], nx, ny, nz, lu, lv); this.vert(d[0], d[1], d[2], nx, ny, nz, 0, lv);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mask = 63) {
    if (mask & 1) this.quadN([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], 1, 0, 0);
    if (mask & 2) this.quadN([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0);
    if (mask & 4) this.quadN([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], 0, 1, 0);
    if (mask & 8) this.quadN([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0);
    if (mask & 16) this.quadN([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1);
    if (mask & 32) this.quadN([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], 0, 0, -1);
  }
  ob(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, yaw = 0, roll = 0, pitch = 0, mask = 63) {
    const cr = Math.cos(roll), sr = Math.sin(roll), cp = Math.cos(pitch), sp = Math.sin(pitch), cy_ = Math.cos(yaw), sy = Math.sin(yaw);
    let X: V3 = [1, 0, 0], Y: V3 = [0, cr, sr], Z: V3 = [0, -sr, cr];
    X = [cp, sp, 0]; const Yp: V3 = [-sp * 1, cp * Y[1], cp * Y[2]]; Y = [Yp[0], Yp[1], Yp[2]];
    X = [cp, sp * cr, sp * sr]; Y = [-sp, cp * cr, cp * sr]; Z = [0, -sr, cr];
    const ry = (v: V3): V3 => [v[0] * cy_ + v[2] * sy, v[1], -v[0] * sy + v[2] * cy_];
    X = ry(X); Y = ry(Y); Z = ry(Z);
    const P = (a: number, b: number, c: number): V3 => [cx + X[0] * a + Y[0] * b + Z[0] * c, cy + X[1] * a + Y[1] * b + Z[1] * c, cz + X[2] * a + Y[2] * b + Z[2] * c];
    if (mask & 1) this.quadN(P(hx, -hy, -hz), P(hx, -hy, hz), P(hx, hy, hz), P(hx, hy, -hz), X[0], X[1], X[2]);
    if (mask & 2) this.quadN(P(-hx, -hy, -hz), P(-hx, -hy, hz), P(-hx, hy, hz), P(-hx, hy, -hz), -X[0], -X[1], -X[2]);
    if (mask & 4) this.quadN(P(-hx, hy, -hz), P(hx, hy, -hz), P(hx, hy, hz), P(-hx, hy, hz), Y[0], Y[1], Y[2]);
    if (mask & 8) this.quadN(P(-hx, -hy, -hz), P(hx, -hy, -hz), P(hx, -hy, hz), P(-hx, -hy, hz), -Y[0], -Y[1], -Y[2]);
    if (mask & 16) this.quadN(P(-hx, -hy, hz), P(hx, -hy, hz), P(hx, hy, hz), P(-hx, hy, hz), Z[0], Z[1], Z[2]);
    if (mask & 32) this.quadN(P(-hx, -hy, -hz), P(hx, -hy, -hz), P(hx, hy, -hz), P(-hx, hy, -hz), -Z[0], -Z[1], -Z[2]);
  }
  quadUV(a: V3, b: V3, c: V3, d: V3, nx: number, ny: number, nz: number) {
    const lu = this.unit ? 1 : Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const lv = this.unit ? 1 : Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const front = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz > 0;
    const i = this.n;
    this.vert(a[0], a[1], a[2], nx, ny, nz, 0, 0); this.vert(b[0], b[1], b[2], nx, ny, nz, lu, 0);
    this.vert(c[0], c[1], c[2], nx, ny, nz, lu, lv); this.vert(d[0], d[1], d[2], nx, ny, nz, 0, lv);
    if (front) this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); else this.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  segBox(a: V3, b: V3, w: number, h: number, mask = 63) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return;
    const hl = Math.hypot(dx, dz);
    this.ob((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, len / 2, h / 2, w / 2, yawOf(dx, dz), 0, Math.atan2(dy, hl || 1e-6), mask);
  }
  sweep(pts: V3[], r: number, seg = 10, capA = false, capB = false, uScale = 1) {
    const m = pts.length;
    if (m < 2) return;
    const T: V3[] = [];
    for (let i = 0; i < m; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(m - 1, i + 1)];
      let x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
      const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      T.push([x, y, z]);
    }
    const ref: V3 = Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let N: V3 = cross(ref, T[0]); N = norm(N);
    const base = this.n;
    let acc = 0;
    const Ns: V3[] = [], Bs: V3[] = [];
    for (let i = 0; i < m; i++) {
      if (i > 0) {
        const d = dot(N, T[i]);
        N = norm([N[0] - T[i][0] * d, N[1] - T[i][1] * d, N[2] - T[i][2] * d]);
        acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
      }
      const B = cross(T[i], N);
      Ns.push(N); Bs.push(B);
      for (let k = 0; k <= seg; k++) {
        const t = (k / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
        const nx = N[0] * c + B[0] * s, ny = N[1] * c + B[1] * s, nz = N[2] * c + B[2] * s;
        this.vert(pts[i][0] + nx * r, pts[i][1] + ny * r, pts[i][2] + nz * r, nx, ny, nz, acc * uScale, k / seg);
      }
    }
    const row = seg + 1;
    for (let i = 0; i < m - 1; i++) for (let k = 0; k < seg; k++) {
      const a = base + i * row + k, b = a + 1, c = a + row, d = c + 1;
      this.idx.push(a, b, c, b, d, c);
    }
    const cap = (i: number, sg: number) => {
      const c0 = this.n, p = pts[i];
      this.vert(p[0], p[1], p[2], T[i][0] * sg, T[i][1] * sg, T[i][2] * sg, 0.5, 0.5);
      for (let k = 0; k <= seg; k++) {
        const t = (k / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
        this.vert(p[0] + (Ns[i][0] * c + Bs[i][0] * s) * r, p[1] + (Ns[i][1] * c + Bs[i][1] * s) * r, p[2] + (Ns[i][2] * c + Bs[i][2] * s) * r, T[i][0] * sg, T[i][1] * sg, T[i][2] * sg, 0, 0);
      }
      for (let k = 0; k < seg; k++) { if (sg > 0) this.idx.push(c0, c0 + 1 + k, c0 + 2 + k); else this.idx.push(c0, c0 + 2 + k, c0 + 1 + k); }
    };
    if (capA) cap(0, -1);
    if (capB) cap(m - 1, 1);
  }
  disc(c: V3, dir: V3, r: number, len: number, seg = 10) {
    const d = norm(dir);
    this.sweep([c, [c[0] + d[0] * len, c[1] + d[1] * len, c[2] + d[2] * len]], r, seg, true, true);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("aTint", new THREE.Float32BufferAttribute(this.tint, 3));
    g.setAttribute("aInfo", new THREE.Float32BufferAttribute(this.info, 4));
    g.setAttribute("aEx", new THREE.Float32BufferAttribute(this.ex, 2));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    return g;
  }
}
export function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
export function dot(a: V3, b: V3) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
export function norm(a: V3): V3 { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

export function aoAt(occ: Occ[], px: number, py: number, pz: number, nx: number, ny: number, nz: number, shift: number): number {
  let ao = 1;
  for (let i = 0; i < occ.length; i++) {
    const o = occ[i];
    const ax = o[0], ay = o[1] - shift, az = o[2], dx = o[3] - ax, dy = o[4] - shift - ay, dz = o[5] - az;
    const l2 = dx * dx + dy * dy + dz * dz;
    let t = l2 > 1e-9 ? ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + dx * t - px, qy = ay + dy * t - py, qz = az + dz * t - pz;
    const dl = Math.hypot(qx, qy, qz);
    const surf = dl - o[6];
    const reach = 0.3 + o[6] * 1.8;
    if (surf >= reach) continue;
    const facing = dl > 1e-6 ? (qx * nx + qy * ny + qz * nz) / dl : 1;
    if (facing <= 0.05) continue;
    const f = 1 - Math.max(surf, 0) / reach;
    ao *= 1 - 0.66 * f * f * Math.min(1, facing * 1.4);
  }
  return ao;
}

const MATS: { surf: number; col: V3 }[] = [
  { surf: SURF.LAG, col: [0.68, 0.63, 0.52] }, { surf: SURF.PAINT, col: [0.46, 0.44, 0.39] }, { surf: SURF.PAINT, col: [0.44, 0.23, 0.11] },
  { surf: SURF.PAINT, col: [0.34, 0.18, 0.13] }, { surf: SURF.PAINT, col: [0.26, 0.28, 0.22] }, { surf: SURF.PAINT, col: [0.44, 0.35, 0.18] },
  { surf: SURF.PAINT, col: [0.3, 0.29, 0.25] }, { surf: SURF.CABLE, col: [0.09, 0.088, 0.082] },
  { surf: SURF.LAG, col: [0.6, 0.57, 0.5] }, { surf: SURF.LAG, col: [0.66, 0.5, 0.26] },
];

const len2 = (a: V2, b: V2) => Math.hypot(b[0] - a[0], b[1] - a[1]);
interface OffPath { pts: V2[]; nrm: V2[]; vend: number[]; vstart: number[]; vtype: number[] }
function offsetPath(ch: Chain, d: number, rf: number): OffPath {
  const P = ch.pts, N = ch.nrm, ns = N.length;
  const pts: V2[] = [], nrm: V2[] = [], vend: number[] = [], vstart: number[] = [], vtype: number[] = [];
  const dirs: V2[] = [];
  for (let q = 0; q < ns; q++) { const l = len2(P[q], P[q + 1]); dirs.push([(P[q + 1][0] - P[q][0]) / l, (P[q + 1][1] - P[q][1]) / l]); }
  const push = (p: V2, n: V2) => { const l = pts[pts.length - 1]; if (l && Math.hypot(l[0] - p[0], l[1] - p[1]) < 1e-4) return; pts.push(p); nrm.push(n); };
  for (let q = 0; q < ns; q++) {
    const u = dirs[q], n = N[q];
    let a: V2 = [P[q][0] + n[0] * d, P[q][1] + n[1] * d];
    let b: V2 = [P[q + 1][0] + n[0] * d, P[q + 1][1] + n[1] * d];
    if (q > 0 && vtype[q] === 1) { const v = dirs[q]; const nn = N[q - 1]; const C: V2 = [P[q][0] + (nn[0] + n[0]) * d, P[q][1] + (nn[1] + n[1]) * d]; a = [C[0] + v[0] * rf, C[1] + v[1] * rf]; }
    if (q < ns - 1) {
      const v = dirs[q + 1], n2 = N[q + 1];
      const convex = v[0] * n[0] + v[1] * n[1] < 0;
      vtype[q + 1] = convex ? 0 : 1;
      if (!convex) { const C: V2 = [P[q + 1][0] + (n[0] + n2[0]) * d, P[q + 1][1] + (n[1] + n2[1]) * d]; b = [C[0] - u[0] * rf, C[1] - u[1] * rf]; }
    }
    if (q > 0) vstart[q] = pts.length;
    push(a, n);
    push(b, n);
    if (q < ns - 1) {
      vend[q + 1] = pts.length - 1;
      const v = dirs[q + 1], n2 = N[q + 1];
      const S = 4;
      if (vtype[q + 1] === 0) {
        for (let s = 1; s < S; s++) {
          const th = (s / S) * Math.PI / 2, c = Math.cos(th), sn = Math.sin(th);
          const dx = n[0] * c + n2[0] * sn, dz = n[1] * c + n2[1] * sn;
          push([P[q + 1][0] + dx * d, P[q + 1][1] + dz * d], [dx, dz]);
        }
      } else {
        const C: V2 = [P[q + 1][0] + (n[0] + n2[0]) * d, P[q + 1][1] + (n[1] + n2[1]) * d];
        const O: V2 = [C[0] - u[0] * rf + v[0] * rf, C[1] - u[1] * rf + v[1] * rf];
        for (let s = 1; s < S; s++) {
          const th = (s / S) * Math.PI / 2, c = Math.cos(th), sn = Math.sin(th);
          const nx = n[0] * (1 - s / S) + n2[0] * (s / S), nz = n[1] * (1 - s / S) + n2[1] * (s / S);
          push([O[0] + rf * (-v[0] * c + u[0] * sn), O[1] + rf * (-v[1] * c + u[1] * sn)], norm2([nx, nz]));
        }
      }
    }
  }
  return { pts, nrm, vend, vstart, vtype };
}
const norm2 = (a: V2): V2 => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
function pathLen(p: V2[]) { let s = 0; for (let i = 1; i < p.length; i++) s += len2(p[i - 1], p[i]); return s; }
function cutFront(pts: V2[], nrm: V2[], L: number): boolean {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = len2(pts[i - 1], pts[i]);
    if (acc + l >= L) {
      const t = (L - acc) / l;
      const p: V2 = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
      pts.splice(0, i, p); nrm.splice(0, i, nrm[i]);
      return true;
    }
    acc += l;
  }
  return false;
}
function cutBack(pts: V2[], nrm: V2[], L: number): boolean {
  pts.reverse(); nrm.reverse();
  const ok = cutFront(pts, nrm, L);
  pts.reverse(); nrm.reverse();
  return ok;
}
function elbow(E: V2, u: V2, n: V2, d: number, rb: number): V2[] {
  const out: V2[] = [];
  const S = 4;
  for (let s = 0; s <= S; s++) {
    const th = (s / S) * Math.PI / 2, sn = Math.sin(th), c = Math.cos(th);
    out.push([E[0] + u[0] * rb * sn - n[0] * rb * (1 - c), E[1] + u[1] * rb * sn - n[1] * rb * (1 - c)]);
  }
  if (d > rb + 0.01) out.push([E[0] + u[0] * rb - n[0] * d, E[1] + u[1] * rb - n[1] * d]);
  return out;
}

interface Run { pts: V2[]; nrm: V2[]; endA: number; endB: number }
function laneRun(ch: Chain, spec: LaneSpec, onA: boolean, onB: boolean, okA: boolean, okB: boolean, flatEnds: boolean): Run | null {
  const rf = clamp(spec.r * 1.5 + 0.05, 0.15, 0.4);
  const off = offsetPath(ch, spec.d, rf);
  let pts = off.pts, nrm = off.nrm;
  const ns = ch.nrm.length;
  let sMode = 0, eMode = 0;
  if (onA && onB) { sMode = okA ? 0 : 1; eMode = okB ? 0 : 1; }
  else if (onA) {
    sMode = okA ? 0 : 1;
    if (ns < 2) return null;
    const idx = off.vend[1];
    pts = pts.slice(0, idx + 1); nrm = nrm.slice(0, idx + 1);
    if (off.vtype[1] === 1) {
      const u = norm2([pts[pts.length - 1][0] - pts[pts.length - 2][0], pts[pts.length - 1][1] - pts[pts.length - 2][1]]);
      const l = pts[pts.length - 1];
      pts.push([l[0] + u[0] * (rf + spec.d), l[1] + u[1] * (rf + spec.d)]); nrm.push(nrm[nrm.length - 1]); eMode = 2;
    } else eMode = 1;
  } else {
    eMode = okB ? 0 : 1;
    if (ns < 2) return null;
    const idx = off.vstart[ns - 1];
    pts = pts.slice(idx); nrm = nrm.slice(idx);
    if (off.vtype[ns - 1] === 1) {
      const u = norm2([pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]]);
      pts.unshift([pts[0][0] - u[0] * (rf + spec.d), pts[0][1] - u[1] * (rf + spec.d)]); nrm.unshift(nrm[0]); sMode = 2;
    } else sMode = 1;
  }
  pts = pts.map((p) => [p[0], p[1]] as V2);
  nrm = nrm.slice();
  const rb = Math.min(Math.max(spec.r * 1.5, 0.12), spec.d * (spec.r > 0.15 ? 0.98 : 0.9));
  const lead = flatEnds ? 0.12 : rb + 0.14;
  if (pathLen(pts) < lead * 2 + 0.3) return null;
  if (sMode === 1) {
    if (!cutFront(pts, nrm, lead)) return null;
    if (!flatEnds) {
      const u = norm2([pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]]);
      const el = elbow(pts[0], [-u[0], -u[1]], nrm[0], spec.d, rb).reverse();
      const n0 = nrm[0];
      pts.splice(0, 1, ...el); nrm.splice(0, 1, ...el.map(() => n0));
    }
  }
  if (eMode === 1) {
    if (!cutBack(pts, nrm, lead)) return null;
    if (!flatEnds) {
      const L = pts.length - 1;
      const u = norm2([pts[L][0] - pts[L - 1][0], pts[L][1] - pts[L - 1][1]]);
      const el = elbow(pts[L], u, nrm[L], spec.d, rb);
      const n0 = nrm[L];
      pts.splice(L, 1, ...el); nrm.splice(L, 1, ...el.map(() => n0));
    }
  }
  if (pathLen(pts) < 0.3) return null;
  return { pts, nrm, endA: sMode, endB: eMode };
}

export interface ChunkPart { geo: THREE.BufferGeometry; x: number; z: number }
export interface ChunkBuild { parts: ChunkPart[]; out: ChunkOut; tris: number }

const CONC_TINT = (c: Cell): V3 => {
  const v = 0.82 + 0.18 * hash01(c.i >> 2, c.j >> 2, 3);
  return [v, v * 0.995, v * 0.975];
};
const wallTint = (cell: Cell, surf: number): V3 => {
  const t = CONC_TINT(cell);
  if (surf === SURF.BRICK) return [0.95 * t[0], 0.93 * t[1], 0.9 * t[2]];
  if (surf === SURF.BLOCK) return [t[0] * 1.05, t[1] * 1.04, t[2] * 1.02];
  return t;
};

const PART = 2;
const PARTS = CHN / PART;
export class ChunkJob {
  private gbs = Array.from({ length: PARTS * PARTS }, () => new GB());
  private out: ChunkOut = { doors: [], boxes: [], equips: [], glows: [] };
  private next = 0;
  done = false;
  constructor(private world: World, private cx: number, private cz: number) {}
  step() {
    for (let n = 0; n < 3 && !this.done; n++) {
      const lx = this.next % CHN, lz = (this.next / CHN) | 0;
      const gb = this.gbs[((lz / PART) | 0) * PARTS + ((lx / PART) | 0)];
      buildCell(gb, this.world, this.world.cell(this.cx * CHN + lx, this.cz * CHN + lz), this.out);
      if (++this.next >= CHN * CHN) this.done = true;
    }
  }
  result(): ChunkBuild {
    const parts = this.gbs.map((gb, i) => ({
      geo: gb.geometry(),
      x: (this.cx * CHN + (i % PARTS) * PART + PART / 2) * CELL,
      z: (this.cz * CHN + ((i / PARTS) | 0) * PART + PART / 2) * CELL,
    }));
    return { parts, out: this.out, tris: this.gbs.reduce((s, g) => s + g.idx.length / 3, 0) };
  }
}

function buildCell(gb: GB, world: World, cell: Cell, out: ChunkOut) {
  const occ: Occ[] = [];
  const stains: Stain[] = [];
  wallLanes(gb, world, cell, occ, stains);
  ceilLanes(gb, world, cell, occ);
  addStructure(gb, cell, occ, out);
  shell(gb, world, cell, occ, stains);
  fixtureAndConduit(gb, cell, out);
  if (cell.equip) addEquip(gb, cell, out);
  if (cell.door) addDoor(gb, world, cell, out);
  if (cell.props.length) addProps(gb, cell, out);
  if (cell.crawl) addCrawl(gb, cell);
}

function wallLanes(gb: GB, world: World, cell: Cell, occ: Occ[], stains: Stain[]) {
  const cx = cell.cx, cz = cell.cz;
  const same = (x: LaneSpec | null, y: LaneSpec | null) => !!x && !!y && x.sig === y.sig && x.r === y.r && x.y === y.y && x.d === y.d && x.mat === y.mat && x.form === y.form;
  const pipesOf = (c: Cell, ch: Chain, k: number): { spec: LaneSpec; onA: boolean; onB: boolean }[] => {
    const lA = c.lanes[ch.sideA][k], lB = c.lanes[ch.sideB][k];
    if (lA && lB && same(lA, lB)) return [{ spec: lA, onA: true, onB: true }];
    const list: { spec: LaneSpec; onA: boolean; onB: boolean }[] = [];
    if (lA) list.push({ spec: lA, onA: true, onB: false });
    if (lB) list.push({ spec: lB, onA: false, onB: true });
    return list;
  };
  const continues = (arm: number, side: number, k: number, spec: LaneSpec) => {
    const nb = world.cell(cell.i + DX[arm], cell.j + DZ[arm]);
    if (!same(nb.lanes[side][k], spec)) return false;
    const back = (arm + 2) % 4;
    const far = (a: number, s: number) => same(world.cell(nb.i + DX[a], nb.j + DZ[a]).lanes[s][k], spec);
    return nb.chains.some((c) => pipesOf(nb, c, k).some((p) => {
      const meets = (p.onA && c.a === back && c.sideA === side) || (p.onB && c.b === back && c.sideB === side);
      return meets && !!laneRun(c, p.spec, p.onA, p.onB, far(c.a, c.sideA), far(c.b, c.sideB), spec.form === FORM.TRAY);
    }));
  };
  for (const ch of cell.chains) {
    for (let k = 0; k < LANE_N; k++) {
      for (const { spec, onA, onB } of pipesOf(cell, ch, k)) {
        const okA = onA && continues(ch.a, ch.sideA, k, spec), okB = onB && continues(ch.b, ch.sideB, k, spec);
        const subs: { s: LaneSpec; dy: number }[] = [];
        if (spec.form === FORM.CONDUIT) { const r = spec.r * 0.55; subs.push({ s: { ...spec, r }, dy: 0 }, { s: { ...spec, r, d: spec.d + 0.0 }, dy: -0.07 }, { s: { ...spec, r, d: spec.d + 0.065 }, dy: -0.035 }); }
        else subs.push({ s: spec, dy: 0 });
        for (const sb of subs) {
          const run = laneRun(ch, sb.s, onA, onB, okA, okB, spec.form === FORM.TRAY);
          if (!run) continue;
          const y = sb.s.y + sb.dy;
          if (spec.form === FORM.TRAY) emitWallTray(gb, cell, run, sb.s, y, occ);
          else emitWallPipe(gb, cell, run, sb.s, y, spec.form === FORM.CONDUIT ? 4 : 0, occ, stains, cx, cz);
        }
      }
    }
  }
}
function lift(cell: Cell, p: V2[], y: number): V3[] { return p.map((q) => [cell.cx + q[0], y, cell.cz + q[1]] as V3); }

function pushOcc(occ: Occ[], pts: V3[], r: number, extA: boolean, extB: boolean) {
  for (let i = 0; i < pts.length - 1; i++) {
    let a = pts[i], b = pts[i + 1];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (l < 0.2 && pts.length > 3 && i % 2) continue;
    if (i === 0 && extA) { const u = [(a[0] - b[0]) / l, (a[1] - b[1]) / l, (a[2] - b[2]) / l]; a = [a[0] + u[0] * 0.6, a[1] + u[1] * 0.6, a[2] + u[2] * 0.6]; }
    if (i === pts.length - 2 && extB) { const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]; b = [b[0] + u[0] * 0.6, b[1] + u[1] * 0.6, b[2] + u[2] * 0.6]; }
    occ.push([a[0], a[1], a[2], b[0], b[1], b[2], r]);
  }
}

function emitWallPipe(gb: GB, cell: Cell, run: Run, spec: LaneSpec, y: number, k: number, occ: Occ[], stains: Stain[], cx: number, cz: number) {
  const m = MATS[spec.mat];
  const wear = hash01(spec.sig, 7);
  const tint: V3 = [m.col[0] * (0.9 + 0.2 * hash01(spec.sig, 8)), m.col[1] * (0.9 + 0.2 * hash01(spec.sig, 8)), m.col[2] * (0.9 + 0.2 * hash01(spec.sig, 8))];
  const P3 = lift(cell, run.pts, y);
  const n0 = run.nrm[Math.floor(run.nrm.length / 2)];
  const r = spec.r;
  gb.set(m.surf, tint, wear, k, spec.mat === 2 ? 1 : 0);
  gb.dirAO(-n0[0], 0, -n0[1], 0.55);
  gb.sweep(P3, r, m.surf === SURF.CABLE ? 5 : r < 0.075 ? 6 : r < 0.15 ? 8 : 14, true, true, 1);
  pushOcc(occ, P3, r, run.endA === 0, run.endB === 0);
  const collar = (p: V3, n: V2, toward: boolean) => {
    gb.set(SURF.STEEL, [0.32, 0.32, 0.33], 0.5);
    const dir: V3 = toward ? [-n[0], 0, -n[1]] : [n[0], 0, n[1]];
    const c: V3 = toward ? [p[0] + n[0] * 0.035, p[1], p[2] + n[1] * 0.035] : p;
    gb.dirAO(-n[0], 0, -n[1], 0.4);
    gb.disc(c, dir, Math.min(r * 1.5 + 0.02, r + 0.07), 0.035, r > 0.15 ? 14 : 8);
  };
  const L = P3.length - 1;
  if (run.endA === 1 || run.endA === 2) collar(P3[0], run.nrm[0], true);
  if (run.endB === 1 || run.endB === 2) collar(P3[L], run.nrm[L], true);
  const lo = [cell.cx - CELL / 2, cell.cz - CELL / 2], hi = [cell.cx + CELL / 2, cell.cz + CELL / 2];
  const sp = spec.sp, phase = hash01(spec.sig, 9);
  for (let i = 0; i < P3.length - 1; i++) {
    const a = P3[i], b = P3[i + 1];
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz);
    if (l < 0.7) continue;
    const ax = Math.abs(dx) > Math.abs(dz) ? 0 : 2;
    if (Math.min(Math.abs(dx), Math.abs(dz)) > 0.02) continue;
    const u: V2 = [dx / l, dz / l];
    const n = run.nrm[i];
    const t0 = Math.min(a[ax], b[ax]) + 0.1, t1 = Math.max(a[ax], b[ax]) - 0.1;
    const sg = u[ax === 0 ? 0 : 1] > 0 ? 1 : -1;
    const cLo = ax === 0 ? lo[0] : lo[1], cHi = ax === 0 ? hi[0] : hi[1];
    for (let m = Math.floor(t0 / sp) - 1; m <= Math.ceil(t1 / sp); m++) {
      const t = (m + phase) * sp;
      if (t < t0 || t > t1 || t < cLo || t >= cHi) continue;
      const f = (t - a[ax]) / (b[ax] - a[ax]);
      const p: V3 = [a[0] + (b[0] - a[0]) * f, y, a[2] + (b[2] - a[2]) * f];
      bracket(gb, p, u, n, spec.d, r, k, spec.mat === 0);
      if (hash01(spec.sig, 10, m) < 0.45 && k !== 4) stains.push({ x: p[0] - n[0] * spec.d, z: p[2] - n[1] * spec.d, y: y - r * 0.4, w: 0.05 + 0.08 * hash01(spec.sig, 11, m), a: 0.35 + 0.5 * hash01(spec.sig, 12, m) });
    }
    if (m.surf === SURF.LAG) {
      const bs = 1.0;
      for (let q = Math.ceil((t0 + 0.2) / bs); q * bs < t1 - 0.2; q++) {
        const t = (q + phase * 0.5) * bs;
        if (t < cLo || t >= cHi || t < t0 || t > t1) continue;
        const f = (t - a[ax]) / (b[ax] - a[ax]);
        const p: V3 = [a[0] + (b[0] - a[0]) * f, y, a[2] + (b[2] - a[2]) * f];
        gb.set(SURF.STEEL, [0.45, 0.46, 0.47], 0.6, 0);
        gb.dirAO(-n[0], 0, -n[1], 0.4);
        gb.sweep([[p[0] - u[0] * 0.025, p[1], p[2] - u[1] * 0.025], [p[0] + u[0] * 0.025, p[1], p[2] + u[1] * 0.025]], r + 0.012, r > 0.15 ? 14 : 8, false, false);
      }
    } else if (r > 0.05 && k !== 4) {
      const fs = 2.6;
      for (let q = Math.ceil((t0 + 0.2) / fs); q * fs < t1 - 0.2; q++) {
        const t = (q + phase) * fs;
        if (t < cLo || t >= cHi || t < t0 || t > t1) continue;
        const f = (t - a[ax]) / (b[ax] - a[ax]);
        const p: V3 = [a[0] + (b[0] - a[0]) * f, y, a[2] + (b[2] - a[2]) * f];
        flange(gb, p, u, r, tint);
        const hv = hash01(spec.sig, 13, q);
        if (hv < 0.2 && r < 0.14) valve(gb, p, r, hv < 0.1 ? 0 : 1);
        else if (hv < 0.34 && r < 0.14) dial(gb, p, n, r);
        sg;
      }
    }
  }
  void cx; void cz;
}
function bracket(gb: GB, p: V3, u: V2, n: V2, d: number, r: number, k: number, lag: boolean) {
  gb.set(SURF.STEEL, [0.3, 0.3, 0.31], 0.7, 0);
  gb.dirAO(-n[0], 0, -n[1], 0.35);
  const yw = yawOf(u[0], u[1]), yn = yawOf(n[0], n[1]);
  const W: V3 = [p[0] - n[0] * d, p[1], p[2] - n[1] * d];
  gb.ob(W[0] + n[0] * 0.012, p[1] - r * 0.3, W[2] + n[1] * 0.012, 0.012, Math.min(0.14, r + 0.04), 0.035, yn);
  gb.ob(W[0] + n[0] * d * 0.5, p[1] - r - 0.02, W[2] + n[1] * d * 0.5, d * 0.5, 0.012, 0.03, yn);
  if (k !== 4 && !lag) gb.sweep([[p[0] - u[0] * 0.018, p[1], p[2] - u[1] * 0.018], [p[0] + u[0] * 0.018, p[1], p[2] + u[1] * 0.018]], r + 0.008, 7, false, false);
  else if (lag) gb.ob(p[0], p[1] + r + 0.004, p[2], 0.02, 0.004, 0.03, yw);
}
function flange(gb: GB, p: V3, u: V2, r: number, tint: V3) {
  gb.set(SURF.PAINT, [tint[0] * 0.8, tint[1] * 0.8, tint[2] * 0.8], 0.8, 0, 1);
  gb.ao = 0.9;
  const a: V3 = [p[0] - u[0] * 0.018, p[1], p[2] - u[1] * 0.018], b: V3 = [p[0] + u[0] * 0.018, p[1], p[2] + u[1] * 0.018];
  gb.sweep([a, b], r + 0.04, 10, true, true);
  const yw = yawOf(u[0], u[1]);
  for (let i = 0; i < 2; i++) {
    const t = (i / 2) * Math.PI * 2 + 0.4;
    const py = Math.cos(t) * (r + 0.03), pz = Math.sin(t) * (r + 0.03);
    gb.ob(p[0] - u[1] * pz * 0, p[1] + py, p[2], 0.014, 0.011, 0.011, yw);
    void pz;
  }
}
function valve(gb: GB, p: V3, r: number, kind: number) {
  const col: V3 = kind === 0 ? [0.42, 0.12, 0.09] : [0.2, 0.3, 0.22];
  gb.set(SURF.PAINT, col, 0.7, 0, 1);
  const top = p[1] + r;
  gb.sweep([[p[0], top, p[2]], [p[0], top + 0.14, p[2]]], 0.012, 6, true, true);
  const wy = top + 0.16, R = 0.1;
  const ring: V3[] = [];
  for (let i = 0; i <= 14; i++) { const t = (i / 14) * Math.PI * 2; ring.push([p[0] + Math.cos(t) * R, wy, p[2] + Math.sin(t) * R]); }
  gb.sweep(ring, 0.011, 6, true, true);
  for (let i = 0; i < 3; i++) gb.ob(p[0], wy, p[2], R, 0.006, 0.006, (i / 3) * Math.PI);
}
function dial(gb: GB, p: V3, n: V2, r: number) {
  gb.set(SURF.STEEL, [0.3, 0.3, 0.3], 0.5);
  const b: V3 = [p[0] + n[0] * r, p[1], p[2] + n[1] * r];
  const c: V3 = [b[0] + n[0] * 0.05, b[1], b[2] + n[1] * 0.05];
  gb.sweep([b, c], 0.012, 6, true, true);
  gb.disc(c, [n[0], 0, n[1]], 0.05, 0.03, 12);
  gb.set(SURF.DIAL, [1, 1, 1], hash01(Math.round(p[0] * 10), Math.round(p[2] * 10)));
  gb.unit = true;
  const f: V3 = [c[0] + n[0] * 0.031, c[1], c[2] + n[1] * 0.031];
  const tx = -n[1], tz = n[0];
  gb.quadN([f[0] - tx * 0.045, f[1] - 0.045, f[2] - tz * 0.045], [f[0] + tx * 0.045, f[1] - 0.045, f[2] + tz * 0.045], [f[0] + tx * 0.045, f[1] + 0.045, f[2] + tz * 0.045], [f[0] - tx * 0.045, f[1] + 0.045, f[2] - tz * 0.045], n[0], 0, n[1]);
}
function emitWallTray(gb: GB, cell: Cell, run: Run, spec: LaneSpec, y: number, occ: Occ[]) {
  const pts = run.pts;
  const P3 = lift(cell, pts, y);
  gb.set(SURF.STEEL, [0.36, 0.37, 0.37], 0.6, 0);
  const n0 = run.nrm[0];
  gb.dirAO(-n0[0], 0, -n0[1], 0.4);
  ladder(gb, P3, run.nrm.map((n) => [n[0], n[1]] as V2), 0.3, y, 0.6);
  gb.set(SURF.CABLE, [0.08, 0.08, 0.085]);
  for (const o of [-0.08, 0, 0.08]) {
    const cp = P3.map((p, i) => [p[0] + run.nrm[i][0] * o, y + 0.04 + (o === 0 ? 0.02 : 0), p[2] + run.nrm[i][1] * o] as V3);
    gb.sweep(cp, 0.016, 5, true, true);
  }
  pushOcc(occ, P3, 0.05, false, false);
  void spec;
}
function ladder(gb: GB, P3: V3[], lat: V2[], width: number, y: number, rungSp: number) {
  const hw = width / 2;
  for (let i = 0; i < P3.length - 1; i++) {
    const a = P3[i], b = P3[i + 1];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (l < 0.02) continue;
    for (const s of [-1, 1]) {
      const A: V3 = [a[0] + lat[i][0] * hw * s, y, a[2] + lat[i][1] * hw * s], B: V3 = [b[0] + lat[i + 1][0] * hw * s, y, b[2] + lat[i + 1][1] * hw * s];
      gb.segBox(A, B, 0.018, 0.07);
    }
    const nR = Math.max(1, Math.round(l / rungSp));
    for (let q = 0; q <= nR; q++) {
      const t = q / nR;
      if (i > 0 && q === 0) continue;
      const px = a[0] + (b[0] - a[0]) * t, pz = a[2] + (b[2] - a[2]) * t;
      const lx = lat[i][0], lz = lat[i][1];
      gb.ob(px, y - 0.025, pz, hw, 0.008, 0.012, yawOf(lx, lz), 0, 0, 55);
    }
  }
}

function connects(cell: Cell, arm: number): boolean {
  if (!cell.arms[arm]) return false;
  if (cell.n <= 2) return true;
  const ew = cell.arms[0] && cell.arms[2], ns = cell.arms[1] && cell.arms[3];
  if (ew) return arm === 0 || arm === 2;
  if (ns) return arm === 1 || arm === 3;
  return true;
}
function ceilLanes(gb: GB, world: World, cell: Cell, occ: Occ[]) {
  for (let c = 0; c < 4; c++) {
    const sp = cell.ceil[c];
    if (!sp) continue;
    const arms = [0, 1, 2, 3].filter((a) => connects(cell, a));
    if (!arms.length) continue;
    const okOf = (a: number) => {
      const nb = world.cell(cell.i + DX[a], cell.j + DZ[a]);
      const o = nb.ceil[c];
      return !!o && o.sig === sp.sig && connects(nb, (a + 2) % 4);
    };
    const e = CELL / 2, o = sp.o;
    const edgePt = (a: number): V2 => a === 0 ? [e, o] : a === 2 ? [-e, o] : a === 1 ? [o, e] : [o, -e];
    let raw: V2[], arA: number, arB: number;
    if (arms.length >= 2) {
      arA = arms[0]; arB = arms[1];
      const A = edgePt(arA), B = edgePt(arB);
      const perp = (arA % 2) !== (arB % 2);
      raw = perp ? [A, [arA % 2 === 0 ? o : A[0], arA % 2 === 0 ? A[1] : o] as V2, B] : [A, B];
      if (perp) raw[1] = arA % 2 === 0 ? [o, A[1]] : [A[0], o];
    } else {
      arA = arms[0]; arB = -1;
      const A = edgePt(arA);
      const dirv: V2 = [-DX[arA], -DZ[arA]];
      const run = CELL / 2 + cell.hw - 0.75;
      raw = [A, [A[0] + dirv[0] * run, A[1] + dirv[1] * run]];
    }
    const yc = cell.H - 0.12 - sp.r - sp.drop;
    let pts = fillet2(raw, 0.45);
    const nrm: V2[] = pts.map(() => [0, 0] as V2);
    const okA = okOf(arA), okB = arB >= 0 ? okOf(arB) : false;
    const rb = Math.max(0.15, sp.r * 1.4);
    const lead = sp.kind === 2 ? 0.12 : rb + 0.14;
    if (!okA) { if (!cutFront(pts, nrm, lead)) continue; }
    if (!okB) { if (!cutBack(pts, nrm, lead)) continue; }
    if (pathLen(pts) < 0.25) continue;
    const col = MATS[sp.mat];
    const P3 = lift(cell, pts, yc);
    if (sp.kind === 2) {
      const lat: V2[] = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; const l = norm2([b[0] - a[0], b[1] - a[1]]); return [-l[1], l[0]] as V2; });
      const yy = cell.H - 0.15;
      const T3 = lift(cell, pts, yy);
      gb.set(SURF.STEEL, [0.33, 0.34, 0.34], 0.7, 0);
      gb.dirAO(0, 1, 0, 0.35);
      ladder(gb, T3, lat, 0.32, yy, 0.6);
      gb.set(SURF.CABLE, [0.07, 0.07, 0.075]);
      for (const oo of [-0.09, 0, 0.09]) gb.sweep(T3.map((p, i) => [p[0] + lat[i][0] * oo, yy + 0.04, p[2] + lat[i][1] * oo] as V3), 0.017, 5, true, true);
      gb.set(SURF.STEEL, [0.3, 0.3, 0.31], 0.7, 0);
      for (let i = 0; i < T3.length - 1; i++) {
        const a = T3[i], b = T3[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]);
        for (let q = 0.4; q < l; q += 1.5) { const t = q / l; gb.ob(a[0] + (b[0] - a[0]) * t, (yy + cell.H) / 2, a[2] + (b[2] - a[2]) * t, 0.008, (cell.H - yy) / 2, 0.15, yawOf(lat[i][0], lat[i][1])); }
      }
      pushOcc(occ, T3, 0.1, okA, okB);
      continue;
    }
    gb.set(col.surf, [col.col[0] * (0.92 + 0.16 * hash01(sp.sig, 8)), col.col[1] * (0.92 + 0.16 * hash01(sp.sig, 8)), col.col[2] * (0.92 + 0.16 * hash01(sp.sig, 8))], hash01(sp.sig, 7), 8 + c, sp.mat === 2 ? 1 : 0);
    gb.dirAO(0, 1, 0, 0.5);
    const path3: V3[] = P3;
    const riserTop = cell.H;
    const addRiser = (end: number) => {
      const pi = end === 0 ? 0 : path3.length - 1;
      const E = path3[pi];
      const nb = end === 0 ? path3[1] : path3[path3.length - 2];
      let ux = E[0] - nb[0], uz = E[2] - nb[2];
      const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
      const rbb = Math.min(rb, riserTop - E[1] - 0.02);
      const arc: V3[] = [];
      for (let s = 1; s <= 6; s++) { const th = (s / 6) * Math.PI / 2; arc.push([E[0] + ux * rbb * Math.sin(th), E[1] + rbb * (1 - Math.cos(th)), E[2] + uz * rbb * Math.sin(th)]); }
      const last = arc[arc.length - 1];
      arc.push([last[0], riserTop, last[2]]);
      if (end === 0) path3.unshift(...arc.reverse()); else path3.push(...arc);
      return last;
    };
    let ra: V3 | null = null, rbp: V3 | null = null;
    if (!okA) ra = addRiser(0);
    if (!okB) rbp = addRiser(1);
    gb.sweep(path3, sp.r, sp.r < 0.08 ? 6 : sp.r < 0.11 ? 8 : 10, true, true);
    pushOcc(occ, path3, sp.r, okA, okB);
    gb.set(SURF.STEEL, [0.3, 0.3, 0.31], 0.6, 0);
    for (const p of [ra, rbp]) if (p) gb.disc([p[0], riserTop - 0.03, p[2]], [0, 1, 0], sp.r * 1.5 + 0.02, 0.03, 12);
    const lo = [cell.cx - CELL / 2, cell.cz - CELL / 2], hi = [cell.cx + CELL / 2, cell.cz + CELL / 2];
    for (let i = 0; i < P3.length - 1; i++) {
      const a = P3[i], b = P3[i + 1];
      const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz);
      if (l < 0.8 || Math.min(Math.abs(dx), Math.abs(dz)) > 0.02) continue;
      const ax = Math.abs(dx) > Math.abs(dz) ? 0 : 2;
      const t0 = Math.min(a[ax], b[ax]) + 0.1, t1 = Math.max(a[ax], b[ax]) - 0.1;
      const spc = 1.6, ph = hash01(sp.sig, 9);
      const u: V2 = [dx / l, dz / l];
      for (let m = Math.floor(t0 / spc) - 1; m <= Math.ceil(t1 / spc); m++) {
        const t = (m + ph) * spc;
        const cLo = ax === 0 ? lo[0] : lo[1], cHi = ax === 0 ? hi[0] : hi[1];
        if (t < t0 || t > t1 || t < cLo || t >= cHi) continue;
        const f = (t - a[ax]) / (b[ax] - a[ax]);
        const px = a[0] + dx * f, pz = a[2] + dz * f;
        gb.set(SURF.STEEL, [0.3, 0.3, 0.31], 0.7, 0);
        gb.ob(px, (yc + cell.H) / 2 + sp.r * 0.5, pz, 0.008, (cell.H - yc - sp.r) / 2 + sp.r * 0.5, 0.008, 0);
        gb.sweep([[px - u[0] * 0.02, yc, pz - u[1] * 0.02], [px + u[0] * 0.02, yc, pz + u[1] * 0.02]], sp.r + 0.01, 10, true, true);
        gb.ob(px, cell.H - 0.01, pz, 0.03, 0.01, 0.03, 0);
        if (col.surf === SURF.LAG && hash01(sp.sig, 14, m) < 0.8) {
          gb.set(SURF.STEEL, [0.45, 0.46, 0.47], 0.6, 0);
          const t2 = t + 0.5; const f2 = (t2 - a[ax]) / (b[ax] - a[ax]);
          if (t2 < t1 && t2 < cHi) { const qx = a[0] + dx * f2, qz = a[2] + dz * f2; gb.sweep([[qx - u[0] * 0.025, yc, qz - u[1] * 0.025], [qx + u[0] * 0.025, yc, qz + u[1] * 0.025]], sp.r + 0.012, 8, false, false); }
        }
      }
    }
  }
}
function fillet2(raw: V2[], rf: number): V2[] {
  if (raw.length < 3) return raw.map((p) => [p[0], p[1]] as V2);
  const out: V2[] = [raw[0]];
  for (let i = 1; i < raw.length - 1; i++) {
    const A = raw[i - 1], C = raw[i], B = raw[i + 1];
    const u = norm2([C[0] - A[0], C[1] - A[1]]), v = norm2([B[0] - C[0], B[1] - C[1]]);
    const r = Math.min(rf, len2(A, C) * 0.9, len2(C, B) * 0.9);
    const O: V2 = [C[0] - u[0] * r + v[0] * r, C[1] - u[1] * r + v[1] * r];
    const T1: V2 = [C[0] - u[0] * r, C[1] - u[1] * r];
    out.push(T1);
    for (let s = 1; s < 5; s++) {
      const th = (s / 5) * Math.PI / 2, c = Math.cos(th), sn = Math.sin(th);
      out.push([O[0] + r * (-v[0] * c + u[0] * sn), O[1] + r * (-v[1] * c + u[1] * sn)]);
    }
    out.push([C[0] + v[0] * r, C[1] + v[1] * r]);
  }
  out.push(raw[raw.length - 1]);
  return out;
}

function distToWalls(cell: Cell, lx: number, lz: number): number {
  let best = 9;
  for (const ch of cell.chains) for (let q = 0; q < ch.pts.length - 1; q++) {
    const a = ch.pts[q], b = ch.pts[q + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
    const t = clamp(((lx - a[0]) * dx + (lz - a[1]) * dz) / l2, 0, 1);
    best = Math.min(best, Math.hypot(a[0] + dx * t - lx, a[1] + dz * t - lz));
  }
  return best;
}
function stainAt(stains: Stain[], x: number, y: number, z: number): number {
  let s = 0;
  for (const st of stains) {
    if (y > st.y) continue;
    const dh = Math.hypot(x - st.x, z - st.z);
    if (dh > st.w * 2) continue;
    const f = (1 - dh / (st.w * 2)) * st.a * (0.55 + 0.45 * Math.min(1, (st.y - y) / 0.6)) * (1 - 0.35 * clamp((st.y - y) / st.y, 0, 1));
    if (f > s) s = f;
  }
  return s;
}

function grid(gb: GB, A: V3, B: V3, C: V3, D_: V3, nu: number, nv: number, n: V3, f: (x: number, y: number, z: number, i: number, j: number) => void, skip?: (cu: number, cv: number) => boolean) {
  const P = (u: number, v: number): V3 => [A[0] + (B[0] - A[0]) * u + (D_[0] - A[0]) * v, A[1] + (B[1] - A[1]) * u + (D_[1] - A[1]) * v, A[2] + (B[2] - A[2]) * u + (D_[2] - A[2]) * v];
  const lu = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), lv = Math.hypot(D_[0] - A[0], D_[1] - A[1], D_[2] - A[2]);
  void C;
  const flip = (() => { const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D_[0] - A[0], vy = D_[1] - A[1], vz = D_[2] - A[2]; return (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0; })();
  const base = gb.n;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const p = P(i / nu, j / nv);
    f(p[0], p[1], p[2], i, j);
    gb.vert(p[0], p[1], p[2], n[0], n[1], n[2], (i / nu) * lu, (j / nv) * lv);
  }
  const row = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (skip && skip((i + 0.5) / nu, (j + 0.5) / nv)) continue;
    const a = base + j * row + i, b = a + 1, c = a + row, d = c + 1;
    if (!flip) gb.idx.push(a, b, d, a, d, c); else gb.idx.push(a, d, b, a, c, d);
  }
}

function shell(gb: GB, world: World, cell: Cell, occ: Occ[], stains: Stain[]) {
  const { cx, cz, hw, H } = cell;
  const e = CELL / 2;
  const tint = CONC_TINT(cell);
  const walkTint: V3 = [0.88, 0.875, 0.85];
  const rects: [number, number, number, number][] = [[-hw, hw, -hw, hw]];
  if (cell.arms[0]) rects.push([hw, e, -hw, hw]);
  if (cell.arms[2]) rects.push([-e, -hw, -hw, hw]);
  if (cell.arms[1]) rects.push([-hw, hw, hw, e]);
  if (cell.arms[3]) rects.push([-hw, hw, -e, -hw]);
  const drainSide = cell.drain && cell.straight ? (cell.heavyL ? 0 : 1) : -1;
  for (const [x0, x1, z0, z1] of rects) {
    let strips: [number, number, number, number, boolean][] = [[x0, x1, z0, z1, false]];
    if (drainSide >= 0 && !(x0 === -hw && x1 === hw && z0 === -hw && z1 === hw)) {
      const isEW = cell.axis === 0;
      const sw = 0.3;
      if (isEW && z0 === -hw && z1 === hw) strips = drainSide === 0 ? [[x0, x1, -hw, -hw + sw, true], [x0, x1, -hw + sw, hw, false]] : [[x0, x1, -hw, hw - sw, false], [x0, x1, hw - sw, hw, true]];
      if (!isEW && x0 === -hw && x1 === hw) strips = drainSide === 0 ? [[hw - sw, hw, z0, z1, true], [-hw, hw - sw, z0, z1, false]] : [[-hw, -hw + sw, z0, z1, true], [-hw + sw, hw, z0, z1, false]];
    }
    for (const [a0, a1, b0, b1, ch] of strips) {
      if (a1 - a0 < 1e-3 || b1 - b0 < 1e-3) continue;
      const nu = Math.max(1, Math.round((a1 - a0) / 1.0)), nv = Math.max(1, Math.round((b1 - b0) / 1.0));
      gb.set(SURF.FLOOR, walkTint, ch ? 1 : TYPES[cell.type].plate ? 2 : 0, cell.black ? 1 : 0, 0);
      const y = ch ? -0.14 : 0;
      grid(gb, [cx + a0, y, cz + b1], [cx + a1, y, cz + b1], [cx + a1, y, cz + b0], [cx + a0, y, cz + b0], nu, nv, [0, 1, 0], (x, _y, z) => {
        const dw = distToWalls(cell, x - cx, z - cz);
        gb.ao = (ch ? 0.45 : 1) * (1 - 0.45 * (1 - smoothstep(0, 0.55, dw)));
      });
      if (ch) {
        gb.set(SURF.GRATE, [0.42, 0.42, 0.44], 0, 0, 0);
        gb.unit = false;
        gb.ao = 1;
        gb.quadN([cx + a0, -0.012, cz + b1], [cx + a1, -0.012, cz + b1], [cx + a1, -0.012, cz + b0], [cx + a0, -0.012, cz + b0], 0, 1, 0);
        gb.set(SURF.PAINT, [0.38, 0.24, 0.15], 0.8, 0, 1); gb.ao = 0.5;
        const horiz = cell.axis === 0;
        const t = (hash01(cell.i, cell.j, 91) - 0.5) * 3;
        if (horiz) gb.sweep([[cx + t, -0.085, cz + b0 - 0.01], [cx + t, -0.085, cz + b1 + 0.01]], 0.035, 8);
        else gb.sweep([[cx + a0 - 0.01, -0.085, cz + t], [cx + a1 + 0.01, -0.085, cz + t]], 0.035, 8);
        gb.set(SURF.FLOOR, [0.5, 0.48, 0.45], 1, 0, 0); gb.ao = 0.4;
        if (horiz) {
          const zin = drainSide === 0 ? cz + b1 : cz + b0;
          gb.quadN([cx + a0, -0.14, zin], [cx + a1, -0.14, zin], [cx + a1, 0, zin], [cx + a0, 0, zin], 0, 0, drainSide === 0 ? -1 : 1);
          for (const arm of [0, 2]) if (cell.arms[arm]) {
            const nb = world.cell(cell.i + DX[arm], cell.j);
            const cont = nb.straight && nb.axis === 0 && nb.drain && nb.heavyL === cell.heavyL;
            const xe = arm === 0 ? cx + e : cx - e;
            if (!cont) gb.quadN([xe, -0.14, cz + b0], [xe, -0.14, cz + b1], [xe, 0, cz + b1], [xe, 0, cz + b0], arm === 0 ? -1 : 1, 0, 0);
          }
        } else {
          const xin = drainSide === 0 ? cx + a0 : cx + a1;
          gb.quadN([xin, -0.14, cz + b0], [xin, -0.14, cz + b1], [xin, 0, cz + b1], [xin, 0, cz + b0], drainSide === 0 ? -1 : 1, 0, 0);
          for (const arm of [1, 3]) if (cell.arms[arm]) {
            const nb = world.cell(cell.i, cell.j + DZ[arm]);
            const cont = nb.straight && nb.axis === 1 && nb.drain && nb.heavyL === cell.heavyL;
            const ze = arm === 1 ? cz + e : cz - e;
            if (!cont) gb.quadN([cx + a0, -0.14, ze], [cx + a1, -0.14, ze], [cx + a1, 0, ze], [cx + a0, 0, ze], 0, 0, arm === 1 ? -1 : 1);
          }
        }
      }
    }
    {
      const nu = Math.max(1, Math.round((x1 - x0) / 0.6)), nv = Math.max(1, Math.round((z1 - z0) / 0.6));
      gb.set(SURF.CONC, [tint[0] * 0.9, tint[1] * 0.9, tint[2] * 0.9], hash01(cell.i, cell.j, 5), H, 0);
      grid(gb, [cx + x0, H, cz + z0], [cx + x1, H, cz + z0], [cx + x1, H, cz + z1], [cx + x0, H, cz + z1], nu, nv, [0, -1, 0], (x, y, z) => {
        const dw = distToWalls(cell, x - cx, z - cz);
        gb.ao = aoAt(occ, x, y, z, 0, -1, 0, 0) * (1 - 0.35 * (1 - smoothstep(0, 0.5, dw)));
        gb.stain = 0;
      });
    }
  }
  const doorHole = cell.door;
  for (const ch of cell.chains) for (let q = 0; q < ch.nrm.length; q++) {
    const a = ch.pts[q], b = ch.pts[q + 1], n = ch.nrm[q];
    const len = len2(a, b);
    if (len < 1e-3) continue;
    const dxw = (b[0] - a[0]) / len, dzw = (b[1] - a[1]) / len;
    const Pt = (s: number, y: number): V3 => [cx + a[0] + dxw * s, y, cz + a[1] + dzw * s];
    const surf = wallSurf(cell, sideOfNormal(n));
    gb.set(surf, wallTint(cell, surf), hash01(cell.i, cell.j, q + 3), H, 0);
    const vf = (x: number, y: number, z: number) => {
      let ao = aoAt(occ, x, y, z, n[0], 0, n[1], 0.1);
      ao *= 1 - 0.3 * (1 - smoothstep(0, 0.28, y)) - 0.25 * smoothstep(H - 0.3, H, y);
      gb.ao = ao;
      gb.stain = stainAt(stains, x, y, z);
    };
    const piece = (s0: number, s1: number, y0: number, y1: number) => {
      if (s1 - s0 < 1e-3 || y1 - y0 < 1e-3) return;
      grid(gb, Pt(s0, y0), Pt(s1, y0), Pt(s1, y1), Pt(s0, y1), Math.max(1, Math.round((s1 - s0) / 0.5)), Math.max(1, Math.round((y1 - y0) / 0.5)), [n[0], 0, n[1]], vf);
    };
    let hole: [number, number] | null = null;
    if (doorHole) {
      const isDoorWall = doorHole.axis === 0 ? (n[1] > 0.9 && a[1] < 0) : (n[0] > 0.9 && a[0] < 0);
      if (isDoorWall) {
        const tc = doorHole.axis === 0 ? cx + doorHole.off : cz + doorHole.off;
        const base = doorHole.axis === 0 ? cx + a[0] : cz + a[1], da = doorHole.axis === 0 ? dxw : dzw;
        const s0 = (tc - 0.45 - base) / da, s1 = (tc + 0.45 - base) / da;
        hole = [Math.max(0, Math.min(s0, s1)), Math.min(len, Math.max(s0, s1))];
      }
    }
    if (hole) { piece(0, hole[0], 0, H); piece(hole[1], len, 0, H); piece(hole[0], hole[1], 2.1, H); }
    else piece(0, len, 0, H);
  }
  for (let a = 0; a < 4; a++) {
    if (!cell.arms[a]) continue;
    const nb = world.cell(cell.i + DX[a], cell.j + DZ[a]);
    const px = DX[a] * e, pz = DZ[a] * e;
    const inX = -DX[a], inZ = -DZ[a];
    const lat: V2 = [-DZ[a], DX[a]];
    const at = (l: number, y: number): V3 => [cx + px + lat[0] * l, y, cz + pz + lat[1] * l];
    const stepSurf = wallSurf(cell, cell.heavyL ? 0 : 1);
    gb.set(stepSurf, wallTint(cell, stepSurf), 0.3, H, 0);
    gb.ao = 0.8;
    if (hw > nb.hw + 1e-3) {
      for (const s of [-1, 1]) gb.quadN(at(s * nb.hw, 0), at(s * hw, 0), at(s * hw, H), at(s * nb.hw, H), inX, 0, inZ);
    }
    if (H > nb.H + 1e-3) {
      const l = Math.min(hw, nb.hw);
      gb.quadN(at(-l, nb.H), at(l, nb.H), at(l, H), at(-l, H), inX, 0, inZ);
    }
  }
}

function fixtureAndConduit(gb: GB, cell: Cell, out: ChunkOut) {
  const { cx, cz, H } = cell;
  const e = CELL / 2;
  if (cell.crawl) return;
  gb.set(SURF.CABLE, [0.08, 0.08, 0.085]);
  gb.ao = 0.7;
  const lat = 0.09;
  for (let a = 0; a < 4; a++) {
    if (!cell.arms[a]) continue;
    const pts: V3[] = [];
    const px = -DZ[a] * lat, pz = DX[a] * lat;
    for (let s = 0; s <= 4; s++) {
      const t = s / 4;
      const sag = 0.05 * Math.sin(t * Math.PI);
      pts.push([cx + DX[a] * e * (1 - t) + px, H - 0.045 - sag, cz + DZ[a] * e * (1 - t) + pz]);
    }
    gb.sweep(pts, 0.011, 5);
  }
  gb.set(SURF.STEEL, [0.28, 0.29, 0.3], 0.6, 0);
  gb.ob(cx + 0.09, H - 0.05, cz, 0.07, 0.05, 0.06, 0);
  const f = cell.fix;
  if (!f) return;
  const ax = f.axis;
  const hy = f.y;
  const yaw = ax === 0 ? 0 : Math.PI / 2;
  const lamp: V3 = f.em ? [0.8, 0.06, 0.2] : f.cool ? [1, 0.985, 0.95] : [1, 0.64, 0.24];
  if (f.state === 0) {
    const gy = f.kind === LAMP.BULB ? hy - 0.16 : f.kind === LAMP.WALL ? hy : hy - 0.1;
    const k = f.em ? 0.35 : f.cool ? 0.3 : 0.42;
    out.glows.push({ x: f.x + f.nx * 0.1, y: gy, z: f.z + f.nz * 0.1, s: f.kind === LAMP.TUBE ? 0.75 : 0.62, r: lamp[0] * k, g: lamp[1] * k, b: lamp[2] * k });
  }
  if (f.kind === LAMP.WALL) {
    const tx = -f.nz, tz = f.nx;
    gb.set(SURF.STEEL, [0.26, 0.24, 0.21], 0.8, 0);
    gb.ob(f.x - f.nx * 0.09, hy, f.z - f.nz * 0.09, f.nx ? 0.04 : 0.1, 0.15, f.nx ? 0.1 : 0.04, 0);
    gb.set(SURF.FIX, lamp, f.state === 0 ? 1 : 0, f.id, 0);
    gb.disc([f.x - f.nx * 0.06, hy, f.z - f.nz * 0.06], [f.nx, 0, f.nz], 0.075, 0.07, 10);
    gb.set(SURF.STEEL, [0.18, 0.17, 0.15], 0.8, 0);
    for (const s of [-0.04, 0.04]) gb.ob(f.x + tx * s + f.nx * 0.025, hy, f.z + tz * s + f.nz * 0.025, 0.006, 0.11, 0.006, 0);
    gb.ob(f.x + f.nx * 0.025, hy, f.z + f.nz * 0.025, f.nx ? 0.006 : 0.09, 0.006, f.nx ? 0.09 : 0.006, 0);
    gb.set(SURF.CABLE, [0.08, 0.08, 0.08]);
    gb.sweep([[f.x - f.nx * 0.1, hy + 0.15, f.z - f.nz * 0.1], [f.x - f.nx * 0.1, H, f.z - f.nz * 0.1]], 0.012, 5);
    return;
  }
  gb.set(SURF.STEEL, [0.3, 0.3, 0.31], 0.6, 0);
  const lenT = f.kind === 0 ? 0.62 : 0;
  const sgn = ax === 0 ? [1, 0] : [0, 1];
  if (f.kind === 0) {
    const tilt = f.tilt;
    for (const s of [-1, 1]) {
      const hh = 0.1 + (s > 0 ? Math.max(0, tilt) : Math.max(0, -tilt)) * 0.3;
      gb.ob(f.x + sgn[0] * s * lenT * 0.85, H - hh / 2, f.z + sgn[1] * s * lenT * 0.85, 0.006, hh / 2, 0.006, 0);
    }
    gb.set(SURF.STEEL, [0.4, 0.4, 0.4], 0.7, 0);
    gb.ob(f.x, hy - 0.04, f.z, 0.64, 0.03, 0.055, yaw, 0, tilt);
    gb.set(SURF.FIX, lamp, f.state === 0 ? 1 : 0, f.id, f.cool ? 1 : 0);
    gb.ob(f.x, hy - 0.088, f.z, 0.58, 0.018, 0.018, yaw, 0, tilt);
    gb.set(SURF.STEEL, [0.35, 0.35, 0.36], 0.7, 0);
    for (let q = -5; q <= 5; q++) gb.ob(f.x + sgn[0] * q * 0.11, hy - 0.09, f.z + sgn[1] * q * 0.11, ax === 0 ? 0.004 : 0.05, 0.03, ax === 0 ? 0.05 : 0.004, 0, 0, 0);
    gb.ob(f.x, hy - 0.118, f.z, 0.62, 0.004, 0.004, yaw, 0, tilt);
    for (const s of [-0.05, 0.05]) gb.ob(f.x + (ax === 0 ? 0 : s), hy - 0.075, f.z + (ax === 0 ? s : 0), 0.62, 0.003, 0.003, yaw, 0, tilt);
    if (f.state !== 0) { gb.set(SURF.CABLE, [0.1, 0.1, 0.1]); }
  } else {
    gb.set(SURF.CABLE, [0.08, 0.08, 0.09]);
    gb.sweep([[f.x, H, f.z], [f.x, hy - 0.08, f.z]], 0.008, 5);
    gb.set(SURF.STEEL, [0.3, 0.3, 0.3], 0.5, 0);
    gb.disc([f.x, hy - 0.1, f.z], [0, 1, 0], 0.028, 0.06, 8);
    gb.set(SURF.FIX, lamp, f.state === 0 ? 1 : 0, f.id, 0);
    gb.disc([f.x, hy - 0.2, f.z], [0, 1, 0], 0.04, 0.1, 10);
    gb.set(SURF.STEEL, [0.35, 0.35, 0.35], 0.5, 0);
    for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; gb.ob(f.x + Math.cos(t) * 0.075, hy - 0.16, f.z + Math.sin(t) * 0.075, 0.003, 0.075, 0.003, 0); }
    gb.disc([f.x, hy - 0.095, f.z], [0, 1, 0], 0.08, 0.004, 10);
    gb.disc([f.x, hy - 0.24, f.z], [0, 1, 0], 0.08, 0.004, 10);
  }
}
export { hash32 };
