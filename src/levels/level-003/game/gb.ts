// Geometry builder: merged quads with per-vertex surface info, plus lathes, sweeps, extrusions and height grids.
import * as THREE from "three";
import type { V3 } from "./core";

export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const yawOf = (dx: number, dz: number) => Math.atan2(-dz, dx);

export class GB {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; tint: number[] = []; info: number[] = []; ex: number[] = []; idx: number[] = [];
  n = 0;
  surf = 0; col: V3 = [1, 1, 1]; p = 0; q = 0; w = 0; stain = 0; ex2 = 0; ao = 1; unit = false;
  aoFn: ((x: number, y: number, z: number, nx: number, ny: number, nz: number) => number) | null = null;
  ox = 0; oy = 0; oz = 0;
  set(surf: number, col: V3 = [1, 1, 1], p = 0, q = 0, w = 0) {
    this.surf = surf; this.col = col; this.p = p; this.q = q; this.w = w;
    this.aoFn = null; this.ao = 1; this.stain = 0; this.ex2 = 0; this.unit = false;
    return this;
  }
  dirAO(dx: number, dy: number, dz: number, k = 0.5) {
    this.aoFn = (_x, _y, _z, nx, ny, nz) => 1 - k * Math.max(0, nx * dx + ny * dy + nz * dz);
  }
  cornerAO(y0: number, y1: number, k = 0.55) {
    this.aoFn = (_x, y) => 1 - k * Math.max(Math.max(0, 1 - (y - y0) / 0.9) ** 2 * 0.8, Math.max(0, 1 - (y1 - y) / 0.7) ** 2);
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) {
    const a = this.aoFn ? this.aoFn(x, y, z, nx, ny, nz) : this.ao;
    this.pos.push(x + this.ox, y + this.oy, z + this.oz); this.nor.push(nx, ny, nz); this.uv.push(u, v);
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
  quadUV(a: V3, b: V3, c: V3, d: V3, nx: number, ny: number, nz: number, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const front = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz > 0;
    const i = this.n;
    this.vert(a[0], a[1], a[2], nx, ny, nz, u0, v0); this.vert(b[0], b[1], b[2], nx, ny, nz, u1, v0);
    this.vert(c[0], c[1], c[2], nx, ny, nz, u1, v1); this.vert(d[0], d[1], d[2], nx, ny, nz, u0, v1);
    if (front) this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); else this.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  quad2(a: V3, b: V3, c: V3, d: V3, nx: number, ny: number, nz: number) { this.quadN(a, b, c, d, nx, ny, nz); this.quadN(a, b, c, d, -nx, -ny, -nz); }
  tri(a: V3, b: V3, c: V3) {
    const n = norm(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
    const i = this.n;
    this.vert(a[0], a[1], a[2], n[0], n[1], n[2], 0, 0); this.vert(b[0], b[1], b[2], n[0], n[1], n[2], 1, 0); this.vert(c[0], c[1], c[2], n[0], n[1], n[2], 0, 1);
    this.idx.push(i, i + 1, i + 2);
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
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    let X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1];
    X = [cp, sp, 0]; Y = [-sp, cp, 0];
    const Y2: V3 = [Y[0] * cr, Y[1] * cr, Y[2] * cr + sr], Z2: V3 = [-Y[0] * sr, -Y[1] * sr, -Y[2] * sr + cr];
    Y = Y2; Z = Z2;
    const ry = (v: V3): V3 => [v[0] * cyw + v[2] * syw, v[1], -v[0] * syw + v[2] * cyw];
    X = ry(X); Y = ry(Y); Z = ry(Z);
    const P = (a: number, b: number, c: number): V3 => [cx + X[0] * a + Y[0] * b + Z[0] * c, cy + X[1] * a + Y[1] * b + Z[1] * c, cz + X[2] * a + Y[2] * b + Z[2] * c];
    if (mask & 1) this.quadN(P(hx, -hy, -hz), P(hx, -hy, hz), P(hx, hy, hz), P(hx, hy, -hz), X[0], X[1], X[2]);
    if (mask & 2) this.quadN(P(-hx, -hy, -hz), P(-hx, -hy, hz), P(-hx, hy, hz), P(-hx, hy, -hz), -X[0], -X[1], -X[2]);
    if (mask & 4) this.quadN(P(-hx, hy, -hz), P(hx, hy, -hz), P(hx, hy, hz), P(-hx, hy, hz), Y[0], Y[1], Y[2]);
    if (mask & 8) this.quadN(P(-hx, -hy, -hz), P(hx, -hy, -hz), P(hx, -hy, hz), P(-hx, -hy, hz), -Y[0], -Y[1], -Y[2]);
    if (mask & 16) this.quadN(P(-hx, -hy, hz), P(hx, -hy, hz), P(hx, hy, hz), P(-hx, hy, hz), Z[0], Z[1], Z[2]);
    if (mask & 32) this.quadN(P(-hx, -hy, -hz), P(hx, -hy, -hz), P(hx, hy, -hz), P(-hx, hy, -hz), -Z[0], -Z[1], -Z[2]);
  }
  segBox(a: V3, b: V3, w: number, h: number, mask = 63) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return;
    const hl = Math.hypot(dx, dz);
    this.ob((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, len / 2, h / 2, w / 2, yawOf(dx, dz), 0, Math.atan2(dy, hl || 1e-6), mask);
  }
  sweep(pts: V3[], r: number | ((i: number) => number), seg = 10, capA = false, capB = false, uScale = 1) {
    const m = pts.length;
    if (m < 2) return;
    const rr = typeof r === "number" ? () => r : r;
    const T: V3[] = [];
    for (let i = 0; i < m; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(m - 1, i + 1)];
      T.push(norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]));
    }
    const ref: V3 = Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let N: V3 = norm(cross(ref, T[0]));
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
      const ri = rr(i);
      for (let k = 0; k <= seg; k++) {
        const t = (k / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
        const nx = N[0] * c + B[0] * s, ny = N[1] * c + B[1] * s, nz = N[2] * c + B[2] * s;
        this.vert(pts[i][0] + nx * ri, pts[i][1] + ny * ri, pts[i][2] + nz * ri, nx, ny, nz, acc * uScale, k / seg);
      }
    }
    const row = seg + 1;
    for (let i = 0; i < m - 1; i++) for (let k = 0; k < seg; k++) {
      const a = base + i * row + k, b = a + 1, c = a + row, d = c + 1;
      this.idx.push(a, b, c, b, d, c);
    }
    const cap = (i: number, sg: number) => {
      const c0 = this.n, p = pts[i], ri = rr(i);
      this.vert(p[0], p[1], p[2], T[i][0] * sg, T[i][1] * sg, T[i][2] * sg, 0.5, 0.5);
      for (let k = 0; k <= seg; k++) {
        const t = (k / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
        this.vert(p[0] + (Ns[i][0] * c + Bs[i][0] * s) * ri, p[1] + (Ns[i][1] * c + Bs[i][1] * s) * ri, p[2] + (Ns[i][2] * c + Bs[i][2] * s) * ri, T[i][0] * sg, T[i][1] * sg, T[i][2] * sg, 0, 0);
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
  lathe(c: V3, axis: V3, len: number, ny: number, nt: number, rad: (t: number, th: number) => number, capTop = false, capBot = false, vScale = 1) {
    const A = norm(axis);
    const U = norm(cross(A, Math.abs(A[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), W = cross(A, U);
    const P = (t: number, th: number): V3 => {
      const r = rad(t, th), co = Math.cos(th), si = Math.sin(th);
      return [c[0] + A[0] * len * t + (U[0] * co + W[0] * si) * r, c[1] + A[1] * len * t + (U[1] * co + W[1] * si) * r, c[2] + A[2] * len * t + (U[2] * co + W[2] * si) * r];
    };
    const base = this.n, e = 1e-3;
    for (let a = 0; a <= ny; a++) {
      const t = a / ny;
      for (let k = 0; k <= nt; k++) {
        const th = (k / nt) * Math.PI * 2, p = P(t, th);
        const pt = P(Math.min(1, t + e), th), pm = P(Math.max(0, t - e), th), ph = P(t, th + e), pl = P(t, th - e);
        let n = norm(cross([ph[0] - pl[0], ph[1] - pl[1], ph[2] - pl[2]], [pt[0] - pm[0], pt[1] - pm[1], pt[2] - pm[2]]));
        const rx = (U[0] * Math.cos(th) + W[0] * Math.sin(th)), ry = (U[1] * Math.cos(th) + W[1] * Math.sin(th)), rz = (U[2] * Math.cos(th) + W[2] * Math.sin(th));
        if (n[0] * rx + n[1] * ry + n[2] * rz < 0) n = [-n[0], -n[1], -n[2]];
        this.vert(p[0], p[1], p[2], n[0], n[1], n[2], (k / nt) * rad(t, th) * 6.2832, t * len * vScale);
      }
    }
    const row = nt + 1;
    for (let a = 0; a < ny; a++) for (let k = 0; k < nt; k++) {
      const i0 = base + a * row + k, i1 = i0 + 1, i2 = i0 + row, i3 = i2 + 1;
      const p0 = [this.pos[i0 * 3], this.pos[i0 * 3 + 1], this.pos[i0 * 3 + 2]], p1 = [this.pos[i1 * 3], this.pos[i1 * 3 + 1], this.pos[i1 * 3 + 2]], p2 = [this.pos[i2 * 3], this.pos[i2 * 3 + 1], this.pos[i2 * 3 + 2]];
      const fn = cross([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]]);
      const sn = [this.nor[i0 * 3], this.nor[i0 * 3 + 1], this.nor[i0 * 3 + 2]];
      if (fn[0] * sn[0] + fn[1] * sn[1] + fn[2] * sn[2] >= 0) this.idx.push(i0, i1, i2, i1, i3, i2); else this.idx.push(i0, i2, i1, i1, i2, i3);
    }
    const cap = (t: number, sg: number) => {
      const c0 = this.n, p0 = P(t, 0), cc: V3 = [c[0] + A[0] * len * t, c[1] + A[1] * len * t, c[2] + A[2] * len * t];
      void p0;
      this.vert(cc[0], cc[1], cc[2], A[0] * sg, A[1] * sg, A[2] * sg, 0.5, 0.5);
      for (let k = 0; k <= nt; k++) { const p = P(t, (k / nt) * Math.PI * 2); this.vert(p[0], p[1], p[2], A[0] * sg, A[1] * sg, A[2] * sg, 0, 0); }
      for (let k = 0; k < nt; k++) { if (sg > 0) this.idx.push(c0, c0 + 1 + k, c0 + 2 + k); else this.idx.push(c0, c0 + 2 + k, c0 + 1 + k); }
    };
    if (capTop) cap(1, 1);
    if (capBot) cap(0, -1);
  }
  extrude(pts: [number, number][], o: V3, ux: V3, uy: V3, depth: number) {
    const n = norm(cross(ux, uy));
    const P = (p: [number, number], z: number): V3 => [o[0] + ux[0] * p[0] + uy[0] * p[1] + n[0] * z, o[1] + ux[1] * p[0] + uy[1] * p[1] + n[1] * z, o[2] + ux[2] * p[0] + uy[2] * p[1] + n[2] * z];
    let cx = 0, cy = 0;
    for (const p of pts) { cx += p[0]; cy += p[1]; }
    cx /= pts.length; cy /= pts.length;
    const c: [number, number] = [cx, cy];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const f = this.n;
      for (const q of [c, a, b]) { const p = P(q, depth); this.vert(p[0], p[1], p[2], n[0], n[1], n[2], q[0], q[1]); }
      this.idx.push(f, f + 1, f + 2);
      const ex = b[0] - a[0], ey = b[1] - a[1];
      const sn = norm([ux[0] * ey - uy[0] * ex, ux[1] * ey - uy[1] * ex, ux[2] * ey - uy[2] * ex]);
      const sa = P(a, 0), sb = P(b, 0), ta = P(a, depth), tb = P(b, depth);
      this.quadN(sa, sb, tb, ta, sn[0], sn[1], sn[2]);
    }
    const last = this.idx.length;
    void last;
  }
  grid(x0: number, z0: number, x1: number, z1: number, nx: number, nz: number, f: (x: number, z: number) => number, flip = false) {
    const base = this.n;
    const e = 0.02;
    for (let b = 0; b <= nz; b++) for (let a = 0; a <= nx; a++) {
      const x = x0 + ((x1 - x0) * a) / nx, z = z0 + ((z1 - z0) * b) / nz, y = f(x, z);
      const gx = (f(x + e, z) - f(x - e, z)) / (2 * e), gz = (f(x, z + e) - f(x, z - e)) / (2 * e);
      let n = norm([-gx, 1, -gz]);
      if (flip) n = [-n[0], -n[1], -n[2]];
      this.vert(x, y, z, n[0], n[1], n[2], x, z);
    }
    const row = nx + 1;
    for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) {
      const i0 = base + b * row + a, i1 = i0 + 1, i2 = i0 + row, i3 = i2 + 1;
      if (flip) this.idx.push(i0, i1, i2, i1, i3, i2); else this.idx.push(i0, i2, i1, i1, i2, i3);
    }
  }
  geometry(): THREE.BufferGeometry {
    separateCoplanar(this.pos, this.idx);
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

function separateCoplanar(pos: number[], idx: number[]) {
  const done = new Uint8Array(pos.length / 3);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    if (len < 1e-4 || Math.max(ax, ay, az) < 0.999 * len) continue;
    const off = Math.min(10, Math.max(0, 5 - Math.log2(len))) * 0.0007 + ((idx[t] >> 2) % 4) * 0.0003;
    for (let k = 0; k < 3; k++) {
      const v = idx[t + k];
      if (done[v]) continue;
      done[v] = 1;
      pos[v * 3] += (nx / len) * off; pos[v * 3 + 1] += (ny / len) * off; pos[v * 3 + 2] += (nz / len) * off;
    }
  }
}
