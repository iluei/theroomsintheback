// Geometry builder: boxes, lathes and plates collected per (group, material), with a record of every face and box for the audit.
import * as THREE from "three";
import { ATLAS, ATLAS_SIZE, type RGB } from "./core";

export type Mat = "road" | "paving" | "brick" | "plaster" | "timber" | "stone" | "glass" | "tile" | "ceiling" | "vinyl" | "metal" | "wood" | "laminate" | "ceramic" | "dark"
  | "decal" | "sign" | "blade" | "lamp" | "shade" | "steel" | "roof" | "glow" | "floorwood";
export type Face = "+x" | "-x" | "+y" | "-y" | "+z" | "-z";
const FACES: Face[] = ["+x", "-x", "+y", "-y", "+z", "-z"];
interface Acc { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] }
export interface Quad { m: Mat; ax: number; c: number; sgn: number; lo: [number, number]; hi: [number, number]; obj: number; g?: string }
export interface Bx { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; obj: number; name: string; kind: "struct" | "prop" | "decal" | "ground"; group: string }
export interface Col { x0: number; z0: number; x1: number; z1: number; name: string; group: string }
export interface BoxOpts { skip?: Face[]; mats?: Partial<Record<Face, Mat>>; colors?: Partial<Record<Face, RGB>>; prop?: boolean; col?: boolean; name?: string; uvs?: Partial<Record<Face, [number, number, number, number]>> }

export const NOAUDIT_FLUSH: Mat[] = ["shade"];

export class Builder {
  acc = new Map<string, Acc>(); quads: Quad[] = []; boxes: Bx[] = []; cols: Col[] = [];
  group = ""; obj = 0; objName = ""; origins: Record<string, [number, number, number]> = {};
  newObj(name: string) { this.obj++; this.objName = name; }
  private A(m: Mat): Acc {
    const k = this.group + "|" + m; let a = this.acc.get(k);
    if (!a) { a = { pos: [], nor: [], uv: [], col: [], idx: [] }; this.acc.set(k, a); }
    return a;
  }
  private tri(a: Acc, p: number[][], n: number[][], uv: number[][], c: RGB, want?: number[]) {
    const base = a.pos.length / 3;
    for (let i = 0; i < p.length; i++) { a.pos.push(p[i][0], p[i][1], p[i][2]); a.nor.push(n[i][0], n[i][1], n[i][2]); a.uv.push(uv[i][0], uv[i][1]); a.col.push(c[0], c[1], c[2]); }
    const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    const g = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], w = want ?? n[0];
    if (g[0] * w[0] + g[1] * w[1] + g[2] * w[2] >= 0) a.idx.push(base, base + 1, base + 2); else a.idx.push(base, base + 2, base + 1);
  }
  face(m: Mat, ax: number, sgn: number, c: number, a0: number, a1: number, b0: number, b1: number, col: RGB, uvr?: [number, number, number, number]) {
    if (a1 - a0 < 1e-6 || b1 - b0 < 1e-6) return;
    const A = this.A(m), pt = (a: number, b: number) => { const p = [0, 0, 0]; p[ax] = c; p[(ax + 1) % 3] = a; p[(ax + 2) % 3] = b; return p; };
    const P = [pt(a0, b0), pt(a1, b0), pt(a1, b1), pt(a0, b1)], nn = [0, 0, 0]; nn[ax] = sgn;
    const uvOf = (p: number[]): number[] => {
      if (uvr) {
        let u: number, v: number;
        if (ax === 0) { u = sgn > 0 ? (b1 - p[2]) / (b1 - b0) : (p[2] - b0) / (b1 - b0); v = (p[1] - a0) / (a1 - a0); }
        else { u = sgn > 0 ? (p[0] - a0) / (a1 - a0) : (a1 - p[0]) / (a1 - a0); v = (p[1] - b0) / (b1 - b0); }
        return [uvr[0] + (uvr[2] - uvr[0]) * u, uvr[1] + (uvr[3] - uvr[1]) * v];
      }
      return ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[0], p[2]] : [p[0], p[1]];
    };
    const uv = P.map(uvOf);
    this.tri(A, [P[0], P[1], P[2]], [nn, nn, nn], [uv[0], uv[1], uv[2]], col, nn);
    this.tri(A, [P[0], P[2], P[3]], [nn, nn, nn], [uv[0], uv[2], uv[3]], col, nn);
    const lo: [number, number] = [a0, b0], hi: [number, number] = [a1, b1];
    this.quads.push({ m, ax, c, sgn, lo, hi, obj: this.obj, g: this.group });
  }
  box(m: Mat, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: RGB, o: BoxOpts = {}) {
    if (x1 < x0) [x0, x1] = [x1, x0]; if (y1 < y0) [y0, y1] = [y1, y0]; if (z1 < z0) [z0, z1] = [z1, z0];
    const skip = new Set<Face>(o.skip ?? []); if (y0 < 0.002) skip.add("-y");
    const fm = (f: Face) => o.mats?.[f] ?? m, fc = (f: Face) => o.colors?.[f] ?? col, fu = (f: Face) => o.uvs?.[f];
    if (!skip.has("+x")) this.face(fm("+x"), 0, 1, x1, y0, y1, z0, z1, fc("+x"), fu("+x"));
    if (!skip.has("-x")) this.face(fm("-x"), 0, -1, x0, y0, y1, z0, z1, fc("-x"), fu("-x"));
    if (!skip.has("+y")) this.face(fm("+y"), 1, 1, y1, z0, z1, x0, x1, fc("+y"), fu("+y"));
    if (!skip.has("-y")) this.face(fm("-y"), 1, -1, y0, z0, z1, x0, x1, fc("-y"), fu("-y"));
    if (!skip.has("+z")) this.face(fm("+z"), 2, 1, z1, x0, x1, y0, y1, fc("+z"), fu("+z"));
    if (!skip.has("-z")) this.face(fm("-z"), 2, -1, z0, x0, x1, y0, y1, fc("-z"), fu("-z"));
    this.boxes.push({ x0, y0, z0, x1, y1, z1, obj: this.obj, name: o.name ?? this.objName, kind: o.prop ? "prop" : "struct", group: this.group });
    if (o.col) this.cols.push({ x0, z0, x1, z1, name: o.name ?? this.objName, group: this.group });
  }
  plate(m: Mat, face: Face, c: number, h0: number, h1: number, y0: number, y1: number, rect: keyof typeof ATLAS | null, col: RGB = [1, 1, 1], o: { name?: string; thick?: number; uv?: [number, number, number, number] } = {}) {
    const t = o.thick ?? 0.008, s = face[0] === "+" ? 1 : -1, ax = face[1] === "x" ? 0 : 2;
    let uv = o.uv;
    if (!uv && rect) { const r = ATLAS[rect]; uv = [r[0] / ATLAS_SIZE, 1 - (r[1] + r[3]) / ATLAS_SIZE, (r[0] + r[2]) / ATLAS_SIZE, 1 - r[1] / ATLAS_SIZE]; }
    const front = c + s * t;
    if (ax === 0) this.face(m, 0, s, front, y0, y1, h0, h1, col, uv); else this.face(m, 2, s, front, h0, h1, y0, y1, col, uv);
    const bx = ax === 0 ? [Math.min(c, front), y0, h0, Math.max(c, front), y1, h1] : [h0, y0, Math.min(c, front), h1, y1, Math.max(c, front)];
    this.boxes.push({ x0: bx[0], y0: bx[1], z0: bx[2], x1: bx[3], y1: bx[4], z1: bx[5], obj: this.obj, name: o.name ?? this.objName + ":plate", kind: "decal", group: this.group });
  }
  lathe(m: Mat, cx: number, cz: number, y0: number, profile: [number, number][], col: RGB, o: { seg?: number; prop?: boolean; col?: boolean; name?: string; sx?: number; sz?: number } = {}) {
    const seg = o.seg ?? 14, A = this.A(m); let rmax = 0, ymin = 1e9, ymax = -1e9;
    for (const [r, h] of profile) { rmax = Math.max(rmax, r); ymin = Math.min(ymin, h); ymax = Math.max(ymax, h); }
    const sx = o.sx ?? 1, sz = o.sz ?? 1;
    for (let i = 0; i + 1 < profile.length; i++) {
      const [r0, h0] = profile[i], [r1, h1] = profile[i + 1];
      if (Math.abs(r0) < 1e-6 && Math.abs(r1) < 1e-6) continue;
      const dr = r1 - r0, dh = h1 - h0, ln = Math.hypot(dr, dh) || 1, nr = dh / ln, ny = -dr / ln;
      for (let k = 0; k < seg; k++) {
        const t0 = (k / seg) * Math.PI * 2, t1 = ((k + 1) / seg) * Math.PI * 2;
        const p = (r: number, h: number, t: number) => [cx + Math.cos(t) * r * sx, y0 + h, cz + Math.sin(t) * r * sz];
        const nv = (t: number) => [Math.cos(t) * nr, ny, Math.sin(t) * nr];
        const P = [p(r0, h0, t0), p(r0, h0, t1), p(r1, h1, t1), p(r1, h1, t0)], N = [nv(t0), nv(t1), nv(t1), nv(t0)];
        const uv = P.map((q) => [q[0] + q[2], q[1]]);
        this.tri(A, [P[0], P[1], P[2]], [N[0], N[1], N[2]], [uv[0], uv[1], uv[2]], col, N[0].map((v, j) => v + N[1][j]));
        this.tri(A, [P[0], P[2], P[3]], [N[0], N[2], N[3]], [uv[0], uv[2], uv[3]], col, N[0].map((v, j) => v + N[2][j]));
      }
    }
    const bb = { x0: cx - rmax * sx, y0: y0 + ymin, z0: cz - rmax * sz, x1: cx + rmax * sx, y1: y0 + ymax, z1: cz + rmax * sz };
    this.boxes.push({ ...bb, obj: this.obj, name: o.name ?? this.objName, kind: o.prop ? "prop" : "struct", group: this.group });
    if (o.col) this.cols.push({ x0: bb.x0, z0: bb.z0, x1: bb.x1, z1: bb.z1, name: o.name ?? this.objName, group: this.group });
  }
  cyl(m: Mat, cx: number, cz: number, y0: number, y1: number, r: number, col: RGB, o: { seg?: number; prop?: boolean; col?: boolean; name?: string } = {}) {
    this.lathe(m, cx, cz, y0, [[0, 0], [r, 0], [r, y1 - y0], [0, y1 - y0]], col, o);
  }
  ground(x0: number, z0: number, x1: number, z1: number, top = 0) {
    this.boxes.push({ x0, y0: top - 1, z0, x1, y1: top, z1, obj: -1, name: "ground", kind: "ground", group: "" });
  }
  tube(m: Mat, pts: number[][], r: number, col: RGB) {
    const A = this.A(m), curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...(p as [number, number, number])))), n = pts.length * 5;
    const g = new THREE.TubeGeometry(curve, n, r, 7, false), p = g.getAttribute("position"), q = g.getAttribute("normal"), ix = g.index!;
    for (let i = 0; i < ix.count; i += 3) { const v = [0, 1, 2].map((k) => ix.getX(i + k)); this.tri(A, v.map((j) => [p.getX(j), p.getY(j), p.getZ(j)]), v.map((j) => [q.getX(j), q.getY(j), q.getZ(j)]), [[0, 0], [1, 0], [1, 1]], col, [q.getX(v[0]), q.getY(v[0]), q.getZ(v[0])]); }
    g.dispose();
  }
  pad(m: Mat, outline: number[][], x0: number, x1: number, col: RGB) {
    const A = this.A(m), s = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: x1 - x0 - 0.06, bevelThickness: 0.03, bevelSize: 0.03, bevelOffset: -0.03, bevelSegments: 3 }), p = g.getAttribute("position"), q = g.getAttribute("normal");
    for (let i = 0; i < p.count; i += 3) { const v = [i, i + 1, i + 2]; this.tri(A, v.map((j) => [x0 + 0.03 + p.getZ(j), p.getY(j), p.getX(j)]), v.map((j) => [q.getZ(j), q.getY(j), q.getX(j)]), v.map((j) => [p.getZ(j), p.getY(j)]), col, [q.getZ(i), q.getY(i), q.getX(i)]); }
    g.dispose();
  }
  leaf(x: number, y: number, z: number, s: number, a: number, col: RGB) {
    const A = this.A("vinyl"), c = Math.cos(a) * s, d = Math.sin(a) * s, tip = [x + c * 0.4, y - s * 1.3, z + d * 0.4], l = [x - d * 0.6, y - s * 0.5, z + c * 0.6], r = [x + d * 0.6, y - s * 0.5, z - c * 0.6];
    for (const k of [1, -1]) for (const t of [[[x, y, z], l, tip], [[x, y, z], tip, r]]) this.tri(A, t, [[c * k, s * 0.5, d * k], [c * k, s * 0.5, d * k], [c * k, s * 0.5, d * k]], [[0, 0], [1, 0], [1, 1]], col);
  }
  warp(f: (x: number) => number) {
    for (const a of this.acc.values()) for (let i = 0; i < a.pos.length; i += 3) a.pos[i] = f(a.pos[i]);
    for (const o of Object.values(this.origins)) o[0] = f(o[0]);
  }
  geometries(): Map<string, THREE.BufferGeometry> {
    const out = new Map<string, THREE.BufferGeometry>();
    for (const [k, a] of this.acc) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(a.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(a.nor, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(a.uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(a.col, 3));
      const og = this.origins[k.split("|")[0]];
      if (og) { const P = g.getAttribute("position") as THREE.BufferAttribute; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) - og[0], P.getY(i) - og[1], P.getZ(i) - og[2]); }
      g.setIndex(a.idx); g.computeBoundingSphere(); g.computeBoundingBox(); out.set(k, g);
    }
    return out;
  }
}
export { FACES };
