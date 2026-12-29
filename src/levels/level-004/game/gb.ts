// Small geometry builder. Attributes: position, normal, color, aux(surface id, parameter), uv.
import * as THREE from "three";
import type { V3 } from "./core";

export const F_PX = 1, F_NX = 2, F_PY = 4, F_NY = 8, F_PZ = 16, F_NZ = 32, F_ALL = 63;

export class GB {
  pos: number[] = []; nor: number[] = []; col: number[] = []; aux: number[] = []; uv: number[] = [];
  surf = 1; color: V3 = [1, 1, 1]; param = 0;
  set(surf: number, color: V3, param = 0) { this.surf = surf; this.color = color; this.param = param; return this; }
  get count() { return this.pos.length / 3; }
  private vert(p: V3, n: V3, u = 0, v = 0) {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]);
    this.col.push(this.color[0], this.color[1], this.color[2]); this.aux.push(this.surf, this.param); this.uv.push(u, v);
  }
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, uvs?: [number, number][]) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
    const u = uvs ?? [[0, 0], [1, 0], [1, 1], [0, 1]];
    if (cx * n[0] + cy * n[1] + cz * n[2] >= 0) {
      this.vert(a, n, ...u[0]); this.vert(b, n, ...u[1]); this.vert(c, n, ...u[2]);
      this.vert(a, n, ...u[0]); this.vert(c, n, ...u[2]); this.vert(d, n, ...u[3]);
    } else {
      this.vert(a, n, ...u[0]); this.vert(c, n, ...u[2]); this.vert(b, n, ...u[1]);
      this.vert(a, n, ...u[0]); this.vert(d, n, ...u[3]); this.vert(c, n, ...u[2]);
    }
  }
  poly(pts: V3[], n: V3) {
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[0], b = pts[i], c = pts[i + 1];
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
      if (Math.abs(cx) + Math.abs(cy) + Math.abs(cz) < 1e-12) continue;
      if (cx * n[0] + cy * n[1] + cz * n[2] >= 0) { this.vert(a, n); this.vert(b, n); this.vert(c, n); } else { this.vert(a, n); this.vert(c, n); this.vert(b, n); }
    }
  }
  private bf: { s: number; ax: number; o: number; p: number; a0: number; a1: number; b0: number; b1: number }[] = [];
  private rec(ax: number, o: number, p: number, a0: number, a1: number, b0: number, b1: number) { this.bf.push({ s: this.count, ax, o, p, a0, a1, b0, b1 }); }
  cull() {
    const by = new Map<string, number[]>();
    this.bf.forEach((f, i) => { const k = f.ax + ":" + Math.round(f.p * 1e4); let l = by.get(k); if (!l) { l = []; by.set(k, l); } l.push(i); });
    const dead = new Set<number>(), E = 1e-7;
    const inside = (a: (typeof this.bf)[number], b: (typeof this.bf)[number]) => a.a0 >= b.a0 - E && a.a1 <= b.a1 + E && a.b0 >= b.b0 - E && a.b1 <= b.b1 + E;
    for (const l of by.values()) {
      if (l.length < 2) continue;
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
        const A = this.bf[l[i]], B = this.bf[l[j]];
        if (dead.has(l[i]) || dead.has(l[j])) continue;
        if (inside(B, A)) dead.add(l[j]); else if (inside(A, B)) dead.add(l[i]);
      }
    }
    if (!dead.size) return;
    const starts = new Set<number>([...dead].map((i) => this.bf[i].s));
    const nv = this.pos.length / 3, drop = new Uint8Array(nv);
    for (const s of starts) for (let k = 0; k < 6; k++) drop[s + k] = 1;
    const filt = (arr: number[], w: number) => { const out: number[] = []; for (let v = 0; v < nv; v++) if (!drop[v]) for (let k = 0; k < w; k++) out.push(arr[v * w + k]); return out; };
    this.pos = filt(this.pos, 3); this.nor = filt(this.nor, 3); this.col = filt(this.col, 3); this.aux = filt(this.aux, 2); this.uv = filt(this.uv, 2);
    this.bf = [];
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, faces = F_ALL) {
    if (Math.abs(y0) < 1e-9) faces &= ~F_NY;
    if (Math.abs(y1 - 2.7) < 1e-9) faces &= ~F_PY;
    if (faces & F_PX) { this.rec(0, 1, x1, z0, z1, y0, y1); this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]); }
    if (faces & F_NX) { this.rec(0, -1, x0, z0, z1, y0, y1); this.quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [-1, 0, 0]); }
    if (faces & F_PY) { this.rec(1, 1, y1, x0, x1, z0, z1); this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0]); }
    if (faces & F_NY) { this.rec(1, -1, y0, x0, x1, z0, z1); this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]); }
    if (faces & F_PZ) { this.rec(2, 1, z1, x0, x1, y0, y1); this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]); }
    if (faces & F_NZ) { this.rec(2, -1, z0, x0, x1, y0, y1); this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1]); }
  }
  cyl(cx: number, cz: number, y0: number, y1: number, r0: number, r1: number, seg = 14, top = true, bottom = true) {
    if (Math.abs(y0) < 1e-9) bottom = false;
    if (Math.abs(y1 - 2.7) < 1e-9) top = false;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const am = (a0 + a1) / 2, nn: V3 = [Math.cos(am), 0, Math.sin(am)];
      this.quad([cx + c0 * r0, y0, cz + s0 * r0], [cx + c1 * r0, y0, cz + s1 * r0], [cx + c1 * r1, y1, cz + s1 * r1], [cx + c0 * r1, y1, cz + s0 * r1], nn);
      if (top && r1 > 0) this.poly([[cx, y1, cz], [cx + c0 * r1, y1, cz + s0 * r1], [cx + c1 * r1, y1, cz + s1 * r1]], [0, 1, 0]);
      if (bottom && r0 > 0) this.poly([[cx, y0, cz], [cx + c0 * r0, y0, cz + s0 * r0], [cx + c1 * r0, y0, cz + s1 * r0]], [0, -1, 0]);
    }
  }
  private tri(p: V3[], n: V3[]) {
    const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (Math.hypot(c[0], c[1], c[2]) < 1e-10) return;
    const out = c[0] * (n[0][0] + n[1][0] + n[2][0]) + c[1] * (n[0][1] + n[1][1] + n[2][1]) + c[2] * (n[0][2] + n[1][2] + n[2][2]) >= 0;
    for (const i of out ? [0, 1, 2] : [0, 2, 1]) this.vert(p[i], n[i]);
  }
  soft(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r = 0.03) {
    const c = Math.min(r, (x1 - x0) * 0.3, (y1 - y0) * 0.3, (z1 - z0) * 0.3), lo = [x0, y0, z0], hi = [x1, y1, z1], floor = Math.abs(y0) < 1e-9;
    const P = (s: number[], k: number): V3 => [0, 1, 2].map((i) => (s[i] ? hi[i] : lo[i]) + (i === k ? 0 : s[i] ? -c : c)) as V3;
    const N = (s: number[], axes: number[]): V3 => { const n: V3 = [0, 0, 0], l = Math.sqrt(axes.length); for (const k of axes) n[k] = (s[k] ? 1 : -1) / l; return n; };
    const at = (k: number, e: number, i: number, a: number, j: number, b: number) => { const s = [0, 0, 0]; s[k] = e; s[i] = a; s[j] = b; return s; };
    for (let k = 0; k < 3; k++) {
      const [i, j] = [0, 1, 2].filter((n) => n !== k);
      for (const e of [0, 1]) {
        if (floor && k === 1 && !e) continue;
        const s = [at(k, e, i, 0, j, 0), at(k, e, i, 1, j, 0), at(k, e, i, 1, j, 1), at(k, e, i, 0, j, 1)];
        this.quad(P(s[0], k), P(s[1], k), P(s[2], k), P(s[3], k), N(s[0], [k]));
      }
      for (const a of [0, 1]) for (const b of [0, 1]) {
        const s = [at(k, 0, i, a, j, b), at(k, 1, i, a, j, b)];
        this.quad(P(s[0], i), P(s[1], i), P(s[1], j), P(s[0], j), N(s[0], [i, j]));
      }
    }
    for (let m = 0; m < 8; m++) { const s = [m & 1, (m >> 1) & 1, (m >> 2) & 1]; if (floor && !s[1]) continue; const n = N(s, [0, 1, 2]); this.tri([P(s, 0), P(s, 1), P(s, 2)], [n, n, n]); }
  }
  lathe(cx: number, cz: number, prof: [number, number][], seg = 12, caps = true) {
    const at = (r: number, y: number, a: number): V3 => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    for (let k = 0; k + 1 < prof.length; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
        const na: V3 = [Math.cos(a) * nr, ny, Math.sin(a) * nr], nb: V3 = [Math.cos(b) * nr, ny, Math.sin(b) * nr];
        this.tri([at(r0, y0, a), at(r0, y0, b), at(r1, y1, b)], [na, nb, nb]);
        this.tri([at(r0, y0, a), at(r1, y1, b), at(r1, y1, a)], [na, nb, na]);
      }
    }
    for (const [[r, y], up] of [[prof[0], -1], [prof[prof.length - 1], 1]] as [[number, number], number][]) {
      if (!caps || r <= 0 || (up < 0 && Math.abs(y) < 1e-9)) continue;
      for (let i = 0; i < seg; i++) this.poly([[cx, y, cz], at(r, y, (i / seg) * Math.PI * 2), at(r, y, ((i + 1) / seg) * Math.PI * 2)], [0, up, 0]);
    }
  }
  tube(a: V3, b: V3, r: number, seg = 8, caps = true) {
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d);
    if (len < 1e-4) return;
    d[0] /= len; d[1] /= len; d[2] /= len;
    const up: V3 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u: V3 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]], ul = Math.hypot(...u);
    u[0] /= ul; u[1] /= ul; u[2] /= ul;
    const v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const n = (i: number): V3 => { const t = (i / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s]; };
    const p = (o: V3, m: V3): V3 => [o[0] + m[0] * r, o[1] + m[1] * r, o[2] + m[2] * r];
    for (let i = 0; i < seg; i++) {
      const n0 = n(i), n1 = n(i + 1);
      this.tri([p(a, n0), p(a, n1), p(b, n1)], [n0, n1, n1]); this.tri([p(a, n0), p(b, n1), p(b, n0)], [n0, n1, n0]);
      if (caps) { this.poly([a, p(a, n0), p(a, n1)], [-d[0], -d[1], -d[2]]); this.poly([b, p(b, n0), p(b, n1)], d); }
    }
  }
  append(o: GB) {
    this.pos.push(...o.pos); this.nor.push(...o.nor); this.col.push(...o.col); this.aux.push(...o.aux); this.uv.push(...o.uv);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("aux", new THREE.Float32BufferAttribute(this.aux, 2));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

export class Frame {
  constructor(public gb: GB, public ox: number, public oz: number, public tx: number, public tz: number, public nx: number, public nz: number) {}
  w(u: number, v: number): [number, number] { return [this.ox + this.tx * u + this.nx * v, this.oz + this.tz * u + this.nz * v]; }
  rect(u0: number, v0: number, u1: number, v1: number): [number, number, number, number] {
    const a = this.w(u0, v0), b = this.w(u1, v1);
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  }
  box(u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, omit = "") {
    const r = this.rect(u0, v0, u1, v1);
    let faces = F_ALL;
    const clr = (dx: number, dz: number, bit: number) => { void dx; void dz; faces &= ~bit; };
    const dirTo = (lu: number, lv: number): number => {
      const dx = this.tx * lu + this.nx * lv, dz = this.tz * lu + this.nz * lv;
      return Math.abs(dx) > 0.5 ? (dx > 0 ? F_PX : F_NX) : (dz > 0 ? F_PZ : F_NZ);
    };
    if (omit.includes("b")) clr(0, 0, dirTo(0, -1));
    if (omit.includes("f")) clr(0, 0, dirTo(0, 1));
    if (omit.includes("l")) clr(0, 0, dirTo(-1, 0));
    if (omit.includes("r")) clr(0, 0, dirTo(1, 0));
    if (omit.includes("d")) faces &= ~F_NY;
    if (omit.includes("t")) faces &= ~F_PY;
    this.gb.box(r[0], y0, r[1], r[2], y1, r[3], faces);
    return r;
  }
  soft(u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, r = 0.03) {
    const q = this.rect(u0, v0, u1, v1); this.gb.soft(q[0], y0, q[1], q[2], y1, q[3], r);
  }
  lathe(u: number, v: number, prof: [number, number][], seg = 12, caps = true) { const p = this.w(u, v); this.gb.lathe(p[0], p[1], prof, seg, caps); }
  tube(a: V3, b: V3, r: number, seg = 8, caps = true) {
    const p = this.w(a[0], a[2]), q = this.w(b[0], b[2]); this.gb.tube([p[0], a[1], p[1]], [q[0], b[1], q[1]], r, seg, caps);
  }
  cyl(u: number, v: number, y0: number, y1: number, r0: number, r1: number, seg = 14, top = true, bottom = true) {
    const p = this.w(u, v); this.gb.cyl(p[0], p[1], y0, y1, r0, r1, seg, top, bottom);
  }
}
