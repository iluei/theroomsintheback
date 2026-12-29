// Geometry helpers, furniture and supply item models for Level 588.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FLOOR_Y } from "./core";
import type { ItemType } from "./world";

export type RGB = [number, number, number];
export const rgb = (hex: number): RGB => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export const WHITE: RGB = [1, 1, 1];
export const PAL = {
  rose: rgb(0xe99ab4), cream: rgb(0xffe9da), lav: rgb(0xb7a0e8), peach: rgb(0xf7b79c), mint: rgb(0xa4dccb),
  blush: rgb(0xf6c4d2), plum: rgb(0x9a74c4), sand: rgb(0xf3d2b8), teal: rgb(0x7fcfc4), gold: rgb(0xe7c487),
};

const _e = new THREE.Euler(), _q = new THREE.Quaternion();
export function M(x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0): THREE.Matrix4 {
  _e.set(rx, ry, rz, "YXZ"); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(sx, sy, sz));
}

export class Geo {
  parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, m: THREE.Matrix4 | null = null, col: RGB = WHITE, crease = false) {
    let c: THREE.BufferGeometry = g;
    if (g.index) { c = g.toNonIndexed(); g.dispose(); }
    if (crease) c = toCreasedNormals(c, 0.45);
    if (m) c.applyMatrix4(m);
    for (const k of Object.keys(c.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") c.deleteAttribute(k);
    const n = c.attributes.position.count;
    if (!c.attributes.uv) c.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { cols[i * 3] = col[0]; cols[i * 3 + 1] = col[1]; cols[i * 3 + 2] = col[2]; }
    c.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    this.parts.push(c);
  }
  get empty() { return this.parts.length === 0; }
  build(): THREE.BufferGeometry | null {
    if (!this.parts.length) return null;
    const g = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return g;
  }
}

export interface Placer {
  addL(g: THREE.BufferGeometry, m: THREE.Matrix4, col?: RGB, crease?: boolean): void;
  box(lx: number, lz: number, hx: number, hz: number, ang: number, y0: number, y1: number): void;
  spot(lx: number, y: number, lz: number): void;
}
const rb = (x: number, y: number, z: number, r = 0.025) => new RoundedBoxGeometry(x, y, z, 2, Math.min(r, x / 2.01, y / 2.01, z / 2.01));
const cyl = (rt: number, rb2: number, h: number, seg = 14) => new THREE.CylinderGeometry(rt, rb2, h, seg);
const yawPt = (px: number, pz: number, ry: number): [number, number] => [px * Math.cos(ry) + pz * Math.sin(ry), -px * Math.sin(ry) + pz * Math.cos(ry)];

export function deckChair(p: Placer, x: number, z: number, rot: number, s = 1, col: RGB = PAL.rose, ex: { rx?: number; rz?: number; y?: number } = {}) {
  const base = M(x, ex.y ?? 0, z, rot, s, s, s, ex.rx ?? 0, ex.rz ?? 0);
  const part = (g: THREE.BufferGeometry, lm: THREE.Matrix4, c: RGB) => p.addL(g, base.clone().multiply(lm), c);
  part(rb(0.72, 0.07, 0.62), M(0.15, 0.32, 0), col);
  part(rb(0.98, 0.07, 0.62), M(-0.47, 0.71, 0, 0, 1, 1, 1, 0, -0.96), col);
  part(rb(0.5, 0.06, 0.6), M(0.64, 0.26, 0, 0, 1, 1, 1, 0, 0.22), col);
  for (const [lx, lz] of [[0.38, 0.27], [0.38, -0.27], [-0.14, 0.27], [-0.14, -0.27]]) part(rb(0.06, 0.3, 0.06, 0.02), M(lx, 0.15, lz), PAL.cream);
  part(rb(0.06, 0.06, 0.64, 0.02), M(0.38, 0.3, 0), PAL.cream);
  if (!ex.rx && !ex.rz) { const [cx, cz] = yawPt(0.0, 0, rot); p.box(x + cx * s, z + cz * s, 0.95 * s, 0.34 * s, rot, 0, 0.8 * s); }
}

export function cradle(p: Placer, x: number, z: number, rot: number, s = 1, col: RGB = PAL.lav) {
  const base = M(x, 0, z, rot, s);
  const part = (g: THREE.BufferGeometry, lm: THREE.Matrix4, c: RGB, crease = false) => p.addL(g, base.clone().multiply(lm), c, crease);
  const R = 0.8, tube = 0.035, half = 0.56;
  for (const ex of [-0.52, 0.52]) {
    part(new THREE.TorusGeometry(R, tube, 8, 24, half * 2), M(ex, R + tube, 0, Math.PI / 2, 1, 1, 1, 0, -Math.PI / 2 - half), PAL.cream);
  }
  const board = (h: number) => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.22, 0.06); sh.lineTo(0.22, 0.06); sh.lineTo(0.33, h - 0.14);
    sh.quadraticCurveTo(0.3, h, 0, h); sh.quadraticCurveTo(-0.3, h, -0.33, h - 0.14);
    sh.closePath();
    return new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false, curveSegments: 10 });
  };
  part(board(0.86), M(-0.555, 0, 0, Math.PI / 2), col, true);
  part(board(0.6), M(0.485, 0, 0, Math.PI / 2), col, true);
  part(rb(1.02, 0.045, 0.48, 0.012), M(0, 0.2, 0), col);
  for (const side of [-1, 1]) {
    part(rb(1.02, 0.267, 0.045, 0.012), M(0, 0.33, side * 0.26, 0, 1, 1, 1, side * 0.227), col);
    part(cyl(0.028, 0.028, 1.02, 10), M(0, 0.46, side * 0.29, 0, 1, 1, 1, 0, Math.PI / 2), PAL.cream);
  }
  part(rb(0.98, 0.1, 0.44, 0.03), M(0, 0.27, 0), PAL.cream);
  part(rb(0.22, 0.07, 0.34, 0.03), M(-0.34, 0.35, 0), PAL.blush);
  part(rb(0.56, 0.05, 0.47, 0.02), M(0.2, 0.33, 0), PAL.rose);
  p.box(x, z, 0.6 * s, 0.46 * s, rot, 0, 0.86 * s);
}

export function carpetRound(p: Placer, x: number, z: number, r: number, a: RGB, b: RGB, c: RGB) {
  const flat = (g: THREE.BufferGeometry, col: RGB) => p.addL(g, M(x, FLOOR_Y + 0.025, z, 0, 1, 1, 1, -Math.PI / 2), col);
  flat(new THREE.CircleGeometry(r * 0.28, 40), a);
  flat(new THREE.RingGeometry(r * 0.28, r * 0.5, 40), b);
  flat(new THREE.RingGeometry(r * 0.5, r * 0.68, 40), a);
  flat(new THREE.RingGeometry(r * 0.68, r * 0.9, 40), c);
  flat(new THREE.RingGeometry(r * 0.9, r, 40), b);
  p.addL(new THREE.CylinderGeometry(r, r, 0.025, 40, 1, true), M(x, FLOOR_Y + 0.0125, z), b);
}
function rrShape(w: number, d: number, r: number): THREE.Shape {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
export function carpetRect(p: Placer, x: number, z: number, rot: number, w: number, d: number, a: RGB, b: RGB) {
  const outer = rrShape(w, d, 0.25), inner = rrShape(w - 0.7, d - 0.7, 0.12);
  outer.holes.push(new THREE.Path(inner.getPoints(8).reverse()));
  const m = M(x, FLOOR_Y, z, rot, 1, 1, 1, -Math.PI / 2);
  p.addL(new THREE.ExtrudeGeometry(outer, { depth: 0.03, bevelEnabled: false, curveSegments: 6 }), m, b);
  p.addL(new THREE.ExtrudeGeometry(rrShape(w - 0.7, d - 0.7, 0.12), { depth: 0.03, bevelEnabled: false, curveSegments: 6 }), m, a);
}

export function table(p: Placer, x: number, z: number, rot: number, s = 1, col: RGB = PAL.cream, nSpots = 3) {
  const base = M(x, 0, z, rot, s);
  const part = (g: THREE.BufferGeometry, lm: THREE.Matrix4, c: RGB) => p.addL(g, base.clone().multiply(lm), c);
  part(rb(1.5, 0.07, 0.85, 0.03), M(0, 0.75, 0), col);
  for (const [lx, lz] of [[0.64, 0.34], [0.64, -0.34], [-0.64, 0.34], [-0.64, -0.34]]) part(cyl(0.042, 0.05, 0.72, 10), M(lx, 0.36, lz), PAL.cream);
  part(rb(1.3, 0.04, 0.05, 0.015), M(0, 0.2, 0.34), PAL.cream);
  p.box(x, z, 0.76 * s, 0.44 * s, rot, 0, 0.8 * s);
  const offs: [number, number][] = [[-0.45, 0.1], [0.05, -0.12], [0.5, 0.08]];
  for (let i = 0; i < nSpots; i++) { const [ox, oz] = yawPt(offs[i][0] * s, offs[i][1] * s, rot); p.spot(x + ox, 0.785 * s, z + oz); }
}

export function chest(p: Placer, x: number, z: number, rot: number, s = 1, col: RGB = PAL.peach) {
  const base = M(x, 0, z, rot, s);
  const part = (g: THREE.BufferGeometry, lm: THREE.Matrix4, c: RGB) => p.addL(g, base.clone().multiply(lm), c);
  part(rb(0.95, 0.5, 0.56, 0.05), M(0, 0.25, 0), col);
  part(rb(1.0, 0.12, 0.6, 0.05), M(0, 0.56, 0), PAL.cream);
  part(rb(0.12, 0.5, 0.58, 0.03), M(0.3, 0.25, 0), PAL.gold);
  part(rb(0.12, 0.5, 0.58, 0.03), M(-0.3, 0.25, 0), PAL.gold);
  p.box(x, z, 0.5 * s, 0.31 * s, rot, 0, 0.64 * s);
  p.spot(x, 0.62 * s, z);
}

export function shelf(p: Placer, x: number, z: number, rot: number, s = 1, col: RGB = PAL.cream) {
  const base = M(x, 0, z, rot, s);
  const part = (g: THREE.BufferGeometry, lm: THREE.Matrix4, c: RGB) => p.addL(g, base.clone().multiply(lm), c);
  for (const sx of [-0.56, 0.56]) part(rb(0.06, 1.5, 0.4, 0.02), M(sx, 0.75, 0), col);
  part(rb(1.14, 1.48, 0.03, 0.01), M(0, 0.75, -0.185), PAL.blush);
  for (const y of [0.04, 0.5, 0.95, 1.4]) part(rb(1.14, 0.05, 0.38, 0.015), M(0, y, 0), col);
  p.box(x, z, 0.6 * s, 0.22 * s, rot, 0, 1.5 * s);
  for (const [lx, y] of [[-0.3, 0.525], [0.3, 0.975], [0.0, 1.425]]) { const [ox, oz] = yawPt(lx * s, 0, rot); p.spot(x + ox, y * s, z + oz); }
}

export function bed(p: Placer, x: number, z: number, rot: number, s = 1, spots = true, mat: RGB = PAL.rose) {
  const base = M(x, 0, z, rot, s);
  const part = (g: THREE.BufferGeometry, lm: THREE.Matrix4, c: RGB) => p.addL(g, base.clone().multiply(lm), c);
  part(rb(2.15, 0.3, 1.22, 0.06), M(0, 0.15, 0), PAL.cream);
  part(rb(2.0, 0.22, 1.1, 0.09), M(0.02, 0.4, 0), mat);
  part(rb(0.52, 0.14, 0.78, 0.06), M(-0.7, 0.58, 0), PAL.cream);
  part(rb(1.1, 0.06, 1.14, 0.03), M(0.42, 0.52, 0), PAL.lav);
  part(rb(0.1, 1.0, 1.24, 0.04), M(-1.1, 0.6, 0), PAL.blush);
  part(rb(0.1, 0.55, 1.24, 0.04), M(1.1, 0.4, 0), PAL.blush);
  p.box(x, z, 1.12 * s, 0.64 * s, rot, 0, 0.9 * s);
  if (spots) for (const [lx, lz] of [[0.6, 0.25], [0.2, -0.28], [-0.2, 0.2]]) { const [ox, oz] = yawPt(lx * s, lz * s, rot); p.spot(x + ox, 0.55 * s, z + oz); }
}

export function column(p: Placer, x: number, z: number, h: number, r: number, col: RGB = WHITE) {
  const prof = [[r * 1.45, 0], [r * 1.3, 0.12], [r, 0.4], [r * 0.9, h * 0.5], [r * 0.95, h - 0.7], [r * 1.25, h - 0.28], [r * 1.5, h - 0.1], [r * 1.5, h]].map(([rr, y]) => new THREE.Vector2(rr, y));
  p.addL(new THREE.LatheGeometry(prof, 20), M(x, -0.6, z), col);
  p.box(x, z, r * 1.2, r * 1.2, 0, -1, h);
}

export function bench(p: Placer, x: number, z: number, rot: number, len = 2.2, col: RGB = PAL.lav) {
  const base = M(x, 0, z, rot);
  const part = (g: THREE.BufferGeometry, lm: THREE.Matrix4, c: RGB) => p.addL(g, base.clone().multiply(lm), c);
  part(rb(len, 0.08, 0.5, 0.035), M(0, 0.42, 0), col);
  for (const sx of [-len / 2 + 0.2, len / 2 - 0.2]) part(rb(0.1, 0.4, 0.46, 0.03), M(sx, 0.2, 0), PAL.cream);
  p.box(x, z, len / 2, 0.27, rot, 0, 0.5);
}

export function pouf(p: Placer, x: number, z: number, s = 1, col: RGB = PAL.lav) {
  const sp = new THREE.SphereGeometry(0.42, 20, 12);
  p.addL(sp, M(x, 0.26 * s, z, 0, s, 0.62 * s, s), col);
  p.box(x, z, 0.4 * s, 0.4 * s, 0, 0, 0.45 * s);
}

import { almondBottleGeometry } from "../../../shared/objects/almond-bottle";
import { batteryPackGeometry } from "../../../shared/objects/battery-pack";
export function buildItemGeo(type: ItemType): THREE.BufferGeometry {
  const g = new Geo();
  const at = (geo: THREE.BufferGeometry, y: number, c: RGB, x = 0, z = 0) => g.add(geo, M(x, y, z), c);
  if (type === "almond") return almondBottleGeometry();
  if (type === "battery") return batteryPackGeometry();
  if (type === "food") {
    at(cyl(0.043, 0.043, 0.079, 18), 0.0425, rgb(0xe7b46a));
    at(cyl(0.0465, 0.0465, 0.012, 18), 0.006, rgb(0xd8dae0));
    at(cyl(0.0465, 0.0465, 0.012, 18), 0.079, rgb(0xd8dae0));
    at(cyl(0.0446, 0.0446, 0.04, 18), 0.042, rgb(0xd9697c));
  } else {
    at(cyl(0.04, 0.04, 0.04, 20), 0.02, rgb(0xfff7f0));
    at(cyl(0.042, 0.042, 0.012, 20), 0.02, rgb(0xf08aa0));
    g.add(rb(0.09, 0.004, 0.035, 0.002), M(0.07, 0.003, 0.02, 0.4), rgb(0xfff7f0));
  }
  return g.build()!;
}
