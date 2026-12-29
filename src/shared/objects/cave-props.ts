// Cave-camp and cave-dressing props built from many shaped parts. Needs only three; no textures, no DOM.
// Origin at floor level, facing +z. Anything that stands on the ground reaches 0.3 m BELOW it, so uneven rock never leaves a gap.
import * as THREE from "three";

export interface Part { geo: THREE.BufferGeometry; col: [number, number, number]; glow?: number; wet?: number; one?: boolean }
type C = [number, number, number];
const WOOD: C = [0.2, 0.12, 0.06], DARKWOOD: C = [0.11, 0.065, 0.035], METAL: C = [0.22, 0.23, 0.24], RUST: C = [0.23, 0.09, 0.035], CANVAS: C = [0.24, 0.22, 0.14],
  ORANGE: C = [0.7, 0.2, 0.02], ROPE: C = [0.36, 0.28, 0.16], BLACK: C = [0.025, 0.025, 0.028], CLOTH: C = [0.07, 0.11, 0.07], SKIN: C = [0.45, 0.25, 0.16], STONE: C = [0.3, 0.29, 0.27],
  WHITE: C = [0.72, 0.72, 0.68], BRASS: C = [0.55, 0.38, 0.1];

export class Kit {
  parts: Part[] = [];
  private faces = new Map<string, number[][]>();
  private planes(g: THREE.BufferGeometry) {
    const n = g.index ? g.toNonIndexed() : g, a = n.getAttribute("position"), out: [string, number[]][] = [];
    for (let i = 0; i < a.count; i += 3) {
      const ux = a.getX(i + 1) - a.getX(i), uy = a.getY(i + 1) - a.getY(i), uz = a.getZ(i + 1) - a.getZ(i), vx = a.getX(i + 2) - a.getX(i), vy = a.getY(i + 2) - a.getY(i), vz = a.getZ(i + 2) - a.getZ(i);
      const c = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], L = Math.hypot(c[0], c[1], c[2]);
      if (L < 1e-6) continue;
      const ax = c.findIndex((v) => Math.abs(v) / L > 0.9999);
      if (ax < 0) continue;
      const get = (v: number, k: number) => (k === 0 ? a.getX(v) : k === 1 ? a.getY(v) : a.getZ(v));
      const o = [(ax + 1) % 3, (ax + 2) % 3], lo = o.map((k) => Math.min(get(i, k), get(i + 1, k), get(i + 2, k))), hi = o.map((k) => Math.max(get(i, k), get(i + 1, k), get(i + 2, k)));
      out.push([ax + ":" + Math.sign(c[ax]) + ":" + Math.round(get(i, ax) * 1000), [...lo, ...hi]]);
    }
    if (n !== g) n.dispose();
    return out;
  }
  private push(p: Part) {
    let mine = this.planes(p.geo);
    const clash = () => mine.some(([key, r]) => this.faces.get(key)?.some((q) => Math.min(q[2], r[2]) - Math.max(q[0], r[0]) > 0.01 && Math.min(q[3], r[3]) - Math.max(q[1], r[1]) > 0.01));
    for (let i = 0; i < 24 && clash(); i++) { p.geo.translate(0.0017, 0.0023, 0.0019); mine = this.planes(p.geo); }
    for (const [key, r] of mine) { const l = this.faces.get(key); if (l) l.push(r); else this.faces.set(key, [r]); }
    this.parts.push(p);
  }
  add(geo: THREE.BufferGeometry, col: C, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, glow = 0, wet = 0) {
    geo.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz))); geo.translate(x, y, z);
    this.push({ geo, col, glow, wet });
  }
  box(w: number, h: number, d: number, col: C, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, glow = 0) { this.add(new THREE.BoxGeometry(w, h, d), col, x, y, z, rx, ry, rz, glow); }
  cyl(r0: number, r1: number, h: number, col: C, x = 0, y = 0, z = 0, seg = 10, rx = 0, ry = 0, rz = 0, glow = 0) { this.add(new THREE.CylinderGeometry(r0, r1, h, seg), col, x, y, z, rx, ry, rz, glow); }
  ball(r: number, col: C, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, glow = 0) { this.add(new THREE.SphereGeometry(r, 12, 8).scale(sx, sy, sz), col, x, y, z, 0, 0, 0, glow); }
  rod(a: C, b: C, r: number, col: C, r2 = r, seg = 7) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    const g = new THREE.CylinderGeometry(r2, r, L, seg).translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate(a[0], a[1], a[2]);
    this.push({ geo: g, col });
  }
  curve(pts: C[], r: number, col: C, seg = 16, glow = 0) {
    this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 6, false), col, 0, 0, 0, 0, 0, 0, glow);
  }
  leg(x: number, z: number, top: number, col: C = DARKWOOD, r = 0.035) { this.rod([x, -0.3, z], [x, top, z], r, col); }
}

function sheet(k: Kit, nu: number, nv: number, at: (u: number, v: number) => C, out: C, inner: C) {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.getAttribute("position"), uv = g.getAttribute("uv");
  for (let i = 0; i < p.count; i++) { const q = at(uv.getX(i), uv.getY(i)); p.setXYZ(i, q[0], q[1], q[2]); }
  g.computeVertexNormals();
  const b = g.clone(), bp = b.getAttribute("position"), n = b.getAttribute("normal"), ix = b.getIndex()!.array as Uint16Array;
  for (let i = 0; i < bp.count; i++) bp.setXYZ(i, bp.getX(i) - n.getX(i) * 0.012, bp.getY(i) - n.getY(i) * 0.012, bp.getZ(i) - n.getZ(i) * 0.012);
  for (let i = 0; i < ix.length; i += 3) { const q = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = q; }
  b.computeVertexNormals();
  k.add(g, out); k.add(b, inner);
  for (const p of k.parts.slice(-2)) p.one = true;
}

export function rockGeometry(seed: number, detail = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1.35, detail > 1 ? 4 : detail), p = g.getAttribute("position");
  const rnd = (i: number) => { const v = Math.sin(seed * 91.7 + i * 47.3) * 43758.5453; return v - Math.floor(v); };
  const axes = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const planes = axes.map((a, i) => ({ n: new THREE.Vector3(a[0] + (rnd(i) - 0.5) * 0.7, a[1] + (rnd(i + 9) - 0.5) * 0.45, a[2] + (rnd(i + 18) - 0.5) * 0.7).normalize(), d: 0.6 + rnd(i + 27) * 0.34 }));
  for (let i = 0; i < 4; i++) planes.push({ n: new THREE.Vector3(rnd(i + 40) - 0.5, rnd(i + 50) - 0.5, rnd(i + 60) - 0.5).normalize(), d: 0.78 + rnd(i + 70) * 0.22 });
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (let k = 0; k < 2; k++) for (const pl of planes) { const e = v.dot(pl.n) - pl.d; if (e > 0) v.addScaledVector(pl.n, -e); }
    const h = Math.sin(v.x * 7.1 + seed) * Math.sin(v.y * 8.3 + 1) * Math.sin(v.z * 6.7 + 2), step = Math.sin(v.y * 17 + v.x * 2) > 0.3 ? 0.035 : 0;
    v.multiplyScalar(1 + h * 0.09 - step);
    p.setXYZ(i, v.x * 1.25, v.y * 0.78, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function person(k: Kit, kind: "guard" | "child" | "caver" | "wretch", seed: number) {
  const s = kind === "child" ? 0.64 : 1;
  const coat: C = kind === "wretch" ? [0.1, 0.08, 0.06] : kind === "child" ? [0.28, 0.08, 0.07] : seed % 3 === 0 ? ORANGE : seed % 3 === 1 ? CLOTH : [0.1, 0.09, 0.13];
  const P = (x: number, y: number, z: number): C => [x * s, y * s, z * s];
  if (kind === "caver") {
    for (const x of [-0.14, 0.14]) { k.rod([x, 0.14, 0], [x * 1.4, 0.3, 0.45], 0.095, BLACK, 0.075); k.rod([x * 1.4, 0.3, 0.45], [x * 1.8, 0.07, 0.8], 0.07, BLACK); k.box(0.11, 0.2, 0.13, DARKWOOD, x * 1.8, 0.09, 0.84); k.rod([x, 0.14, 0], [x, -0.3, 0], 0.08, BLACK); }
    k.rod([0, 0.12, 0], [0, 0.68, -0.14], 0.17, ORANGE, 0.19); k.ball(0.12, SKIN, 0.06, 0.88, -0.11, 1, 1.15, 1); k.ball(0.13, [0.5, 0.42, 0.06], 0.07, 0.95, -0.12, 1, 0.65, 1);
    for (const x of [-1, 1]) { k.rod([x * 0.19, 0.62, -0.12], [x * 0.3, 0.3, 0.04], 0.055, ORANGE); k.rod([x * 0.3, 0.3, 0.04], [x * 0.2, 0.1, 0.28], 0.045, ORANGE); k.ball(0.045, SKIN, x * 0.2, 0.1, 0.29); }
    k.box(0.34, 0.4, 0.2, CANVAS, 0.6, 0.18, 0.3, 0, 0.3, 0); k.box(0.3, 0.14, 0.23, DARKWOOD, 0.6, 0.36, 0.3, 0, 0.3, 0); k.box(0.1, 0.4, 0.05, CANVAS, 0.6, -0.1, 0.3);
    return;
  }
  for (const x of [-0.11, 0.11]) {
    k.rod(P(x, 0.1, 0), P(x * 1.05, 0.5, 0.02), 0.065 * s, BLACK, 0.075 * s); k.rod(P(x * 1.05, 0.5, 0.02), P(x * 0.9, 0.92, 0), 0.075 * s, BLACK, 0.09 * s);
    k.box(0.12 * s, 0.16 * s, 0.24 * s, DARKWOOD, x * s, 0.07 * s, 0.04 * s); k.rod([x * s, 0.02, 0], [x * s, -0.3, 0], 0.05 * s, DARKWOOD);
  }
  k.add(new THREE.CylinderGeometry(0.19 * s, 0.15 * s, 0.6 * s, 10).scale(1, 1, 0.7), coat, 0, 1.2 * s, 0);
  k.ball(0.19 * s, coat, 0, 1.47 * s, 0, 1.1, 0.55, 0.72); k.cyl(0.16 * s, 0.17 * s, 0.09 * s, DARKWOOD, 0, 0.93 * s, 0);
  k.cyl(0.05 * s, 0.06 * s, 0.1 * s, SKIN, 0, 1.56 * s, 0);
  k.ball(0.115 * s, SKIN, 0, 1.69 * s, 0, 0.95, 1.12, 1);
  for (const x of [-0.04, 0.04]) k.ball(0.014 * s, BLACK, x * s, 1.71 * s, 0.108 * s);
  k.ball(0.022 * s, SKIN, 0, 1.675 * s, 0.115 * s); k.box(0.05 * s, 0.008 * s, 0.01 * s, [0.2, 0.06, 0.05], 0, 1.635 * s, 0.108 * s);
  if (kind === "child") { k.ball(0.135 * s, [0.62, 0.45, 0.14], 0, 1.73 * s, -0.025 * s, 1.05, 1, 1); for (const x of [-0.11, 0.11]) k.rod(P(x, 1.72, -0.04), P(x * 1.4, 1.5, -0.03), 0.04 * s, [0.62, 0.45, 0.14], 0.015); }
  else if (kind === "guard") { k.ball(0.135 * s, [0.55, 0.4, 0.05], 0, 1.76 * s, 0, 1, 0.68, 1.08); k.cyl(0.035, 0.04, 0.05, WHITE, 0, 1.79 * s, 0.14 * s, 8, Math.PI / 2, 0, 0, 2.4); }
  else k.ball(0.14, [0.07, 0.06, 0.05], 0, 1.71, -0.03, 1, 1, 1);
  for (const x of [-1, 1]) {
    const bend = seed % 2 && x > 0 ? 0.25 : 0.02;
    k.rod(P(x * 0.22, 1.45, 0), P(x * 0.28, 1.14, 0.02), 0.06 * s, coat, 0.052 * s); k.rod(P(x * 0.28, 1.14, 0.02), P(x * 0.27, 0.86 + bend, 0.06 + bend), 0.045 * s, coat);
    k.ball(0.045 * s, SKIN, x * 0.27 * s, (0.83 + bend) * s, (0.07 + bend) * s, 0.8, 1.2, 1);
  }
  if (kind === "guard") { k.box(0.3, 0.34, 0.16, CANVAS, 0, 1.24, -0.19); k.rod([-0.14, 1.46, 0.12], [0.12, 1.0, 0.13], 0.018, ROPE); }
}

const TEMPLE: C = [0.34, 0.3, 0.24];

export function buildProp(t: string, k: Kit, seed: number): boolean {
  switch (t) {
    case "guard": case "child": case "caver": case "wretch": person(k, t, seed); break;
    case "welcome": {
      for (const x of [-0.85, 0.85]) { k.leg(x, -0.03, 1.75, DARKWOOD, 0.055); k.rod([x, 0.3, -0.03], [x, -0.1, -0.4], 0.03, DARKWOOD); }
      k.box(2.1, 1.1, 0.06, WOOD, 0, 1.3, 0); k.box(2.2, 0.07, 0.09, DARKWOOD, 0, 1.87, 0); k.box(2.2, 0.07, 0.09, DARKWOOD, 0, 0.73, 0);
      for (const x of [-0.95, 0.95]) for (const y of [0.85, 1.75]) k.ball(0.022, METAL, x, y, 0.04);
      for (let i = 0; i < 7; i++) { const a = i / 6; k.rod([-1.08, 1.9 - a * 0.55, 0.05 + i * 0.007], [-1.05 + a * 0.6, 1.9, 0.056 + i * 0.007], 0.0022, [0.45, 0.45, 0.43]); }
      break;
    }
    case "marker": {
      k.leg(0, 0, 1.15, METAL, 0.032); k.cyl(0.09, 0.13, 0.12, STONE, 0, 0.02, 0, 7);
      k.box(0.46, 0.34, 0.035, [0.33, 0.35, 0.28], 0, 1.2, 0, 0, 0, (seed % 10) / 60 - 0.08); k.ball(0.04, [0.5, 0.45, 0.15], 0, 1.4, 0, 1, 1, 1, 1.5);
      break;
    }
    case "board": {
      for (const x of [-0.5, 0.5]) k.leg(x, -0.03, 1.5, WOOD, 0.04);
      k.box(1.3, 0.72, 0.04, WOOD, 0, 1.22, -0.005); k.box(1.36, 0.05, 0.06, DARKWOOD, 0, 1.6, 0);
      break;
    }
    case "arrow": { const c: C = [0.75, 0.55, 0.08]; k.box(0.09, 0.3, 0.55, c, 0, -0.135, -0.05); k.box(0.09, 0.3, 0.3, c, 0.085, -0.135, 0.2, 0, -0.72, 0); k.box(0.09, 0.3, 0.3, c, -0.085, -0.135, 0.2, 0, 0.72, 0); break; }
    case "roadlamp": case "lamppost": {
      const h = t === "lamppost" ? 2.45 : 1.9;
      k.leg(0, 0, h - 0.12, DARKWOOD, 0.045); for (let i = 0; i < 3; i++) k.rod([Math.cos(i * 2.1) * 0.25, -0.58, Math.sin(i * 2.1) * 0.25], [0, 0.45, 0], 0.018, METAL);
      k.rod([0, h - 0.14, 0], [0, h + 0.14, 0], 0.012, METAL); k.cyl(0.07, 0.085, 0.17, [1, 0.62, 0.2], 0, h - 0.02, 0, 8, 0, 0, 0, 3.2);
      for (let i = 0; i < 4; i++) { const a = i * 1.571; k.rod([Math.cos(a) * 0.095, h - 0.12, Math.sin(a) * 0.095], [Math.cos(a) * 0.095, h + 0.09, Math.sin(a) * 0.095], 0.006, METAL); }
      k.cyl(0.02, 0.13, 0.08, RUST, 0, h + 0.12, 0, 8); k.cyl(0.11, 0.11, 0.025, METAL, 0, h - 0.12, 0, 8);
      break;
    }
    case "lantern": {
      k.cyl(0.08, 0.09, 0.04, METAL, 0, 0.02, 0); k.cyl(0.055, 0.065, 0.13, [1, 0.62, 0.2], 0, 0.1, 0, 8, 0, 0, 0, 3); k.cyl(0.02, 0.085, 0.06, RUST, 0, 0.2, 0, 8); k.curve([[-0.05, 0.22, 0], [0, 0.32, 0], [0.05, 0.22, 0]], 0.006, METAL, 8);
      break;
    }
    case "gate": {
      k.rod([-3.3, 3.05, 0], [3.4, 3.05, 0], 0.07, DARKWOOD); k.box(4.7, 0.98, 0.035, WOOD, 0, 3.65, 0);
      for (const x of [-1.9, 1.9]) { k.rod([x, 3.05, 0], [x, 3.18, 0], 0.03, DARKWOOD); k.box(0.1, 0.12, 0.17, DARKWOOD, x, 3.05, 0); }
      break;
    }
    case "kazoo": {
      k.add(rockGeometry(seed + 5, 0).scale(0.3, 0.3, 0.26), STONE, 0, 0.05, 0);
      k.rod([-0.11, 0.335, 0], [0.11, 0.335, 0], 0.03, [0.55, 0.52, 0.46], 0.018); k.cyl(0.02, 0.022, 0.03, [0.4, 0.37, 0.32], -0.02, 0.37, 0, 8); k.cyl(0.011, 0.011, 0.006, BLACK, -0.02, 0.387, 0, 8);
      break;
    }
    case "pamast": {
      k.leg(0, 0, 4.3, METAL, 0.06); k.box(0.3, 0.4, 0.18, [0.13, 0.17, 0.09], 0, 1.35, 0.11); k.box(0.2, 0.03, 0.01, BLACK, 0, 1.45, 0.205); k.ball(0.022, [1, 0.15, 0.08], 0.08, 1.24, 0.2, 1, 1, 1, 3);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.5708 + 0.4, x = Math.sin(a), z = Math.cos(a), y = i % 2 ? 3.85 : 4.1;
        k.rod([0, y, 0], [x * 0.2, y, z * 0.2], 0.025, METAL); k.rod([x * 0.18, y, z * 0.18], [x * 0.55, y, z * 0.55], 0.05, [0.62, 0.62, 0.58], 0.19); k.rod([x * 0.553, y, z * 0.553], [x * 0.56, y, z * 0.56], 0.14, BLACK);
      }
      k.curve([[0.05, 3.85, 0.05], [0.09, 2.6, 0.07], [0.03, 1.55, 0.09]], 0.012, BLACK, 12);
      for (let i = 0; i < 3; i++) k.rod([0, 3.4, 0], [Math.cos(i * 2.1) * 1.1, -0.1, Math.sin(i * 2.1) * 1.1], 0.007, ROPE);
      break;
    }
    case "gatepost": {
      k.leg(0, 0, 3.1, DARKWOOD, 0.13); k.cyl(0.15, 0.15, 0.08, METAL, 0, 2.6, 0); k.cyl(0.09, 0.12, 0.2, [1, 0.6, 0.2], 0, 3.2, 0, 8, 0, 0, 0, 2.6); k.cyl(0.02, 0.17, 0.12, RUST, 0, 3.36, 0, 8);
      for (let i = 0; i < 3; i++) k.cyl(0.14, 0.14, 0.04, ROPE, 0, 0.5 + i * 0.06, 0);
      break;
    }
    case "campfire": {
      for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283; k.add(rockGeometry(i + seed, 0).scale(0.14, 0.15, 0.14), STONE, Math.cos(a) * 0.62, 0.0, Math.sin(a) * 0.62); }
      for (let i = 0; i < 5; i++) { const a = i * 1.26; k.rod([Math.cos(a) * 0.45, 0.02, Math.sin(a) * 0.45], [-Math.cos(a) * 0.12, 0.2, -Math.sin(a) * 0.12], 0.05, DARKWOOD); }
      for (let i = 0; i < 9; i++) k.ball(0.07, [1, 0.3, 0.03], Math.sin(i * 2.4) * 0.22, 0.02, Math.cos(i * 2.4) * 0.22, 1, 0.6, 1, 2.5);
      for (let i = 0; i < 6; i++) k.add(new THREE.ConeGeometry(0.075, 0.32 + (i % 3) * 0.14, 5), [1, 0.5, 0.06], Math.sin(i * 1.9) * 0.14, 0.25 + (i % 3) * 0.06, Math.cos(i * 1.9) * 0.14, 0, i, Math.sin(i) * 0.2, 3);
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; k.rod([Math.cos(a) * 0.82, -0.3, Math.sin(a) * 0.82], [0, 1.5, 0], 0.022, METAL); }
      k.rod([0, 1.5, 0], [0, 0.93, 0], 0.008, METAL); k.cyl(0.24, 0.18, 0.28, BLACK, 0, 0.72, 0, 14); k.add(new THREE.TorusGeometry(0.24, 0.018, 6, 18), METAL, 0, 0.86, 0, Math.PI / 2);
      k.cyl(0.22, 0.22, 0.02, [0.35, 0.17, 0.05], 0, 0.84, 0, 14); k.curve([[-0.24, 0.86, 0], [0, 1.08, 0], [0.24, 0.86, 0]], 0.008, METAL);
      for (const [x, z] of [[1.15, 0.2], [-0.5, 1.1], [-0.9, -0.7]]) { k.cyl(0.2, 0.22, 0.3, WOOD, x, 0.15, z, 9); k.cyl(0.17, 0.2, 0.3, DARKWOOD, x, -0.14, z, 9); }
      break;
    }
    case "tent": case "slumtent": {
      const worn = t === "slumtent";
      const col: C = worn ? [0.13, 0.1, 0.06] : seed % 2 ? CANVAS : [0.07, 0.15, 0.2];
      const sag = worn ? 0.32 : 0.06;
      for (const side of [-1, 1]) {
        const g = new THREE.PlaneGeometry(2.1, 1.75, 8, 5), p = g.getAttribute("position");
        for (let i = 0; i < p.count; i++) {
          const u = p.getX(i) / 2.1 + 0.5, v = p.getY(i) / 1.75 + 0.5;
          p.setXYZ(i, side * (1 - v) * 1.0 + side * Math.sin(v * 3.14) * -sag * 0.4, v * 1.35 - Math.sin(u * 3.14) * sag * v - (v === 0 ? 0.25 : 0), (u - 0.5) * 2.1);
        }
        g.computeVertexNormals(); k.add(g, col);
        const inner = g.clone().scale(0.97, 0.97, 0.99); const ix = inner.getIndex()!; const a = ix.array as Uint16Array; for (let i = 0; i < a.length; i += 3) { const q = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = q; } inner.computeVertexNormals(); k.add(inner, [col[0] * 0.5, col[1] * 0.5, col[2] * 0.5]);
        for (const p of k.parts.slice(-2)) p.one = true;
      }
      k.rod([0, 1.36, -1.12], [0, 1.36, 1.12], 0.025, DARKWOOD);
      for (const z of [-1.06, 1.06]) { k.leg(0, z, 1.36, DARKWOOD, 0.028); for (const x of [-1, 1]) { k.rod([0, 1.34, z], [x * 1.3, -0.12, z * 1.3], 0.006, ROPE); k.rod([x * 1.3, -0.25, z * 1.3], [x * 1.3, 0.08, z * 1.3], 0.018, METAL); } }
      k.box(1.5, 0.12, 1.8, worn ? [0.09, 0.07, 0.05] : [0.3, 0.1, 0.06], 0, 0.03, 0); k.box(0.5, 0.14, 0.3, [0.4, 0.38, 0.3], 0, 0.12, -0.65);
      if (worn) { for (let i = 0; i < 9; i++) k.box(0.1 + (i % 3) * 0.06, 0.08, 0.14, i % 2 ? RUST : [0.2, 0.18, 0.12], Math.sin(i * 2.3) * 1.3, -0.01, Math.cos(i * 1.7) * 1.4, 0, i, 0); k.box(0.45, 0.012, 0.4, [0.06, 0.04, 0.02], 0.55, 0.64, 0.2, 0, 0, -0.93); }
      break;
    }
    case "fieldtent": {
      const arch = seed === 0, col: C = arch ? [0.46, 0.34, 0.2] : seed === 1 ? [0.13, 0.17, 0.09] : [0.3, 0.23, 0.13];
      const dim = (m: number): C => [col[0] * m, col[1] * m, col[2] * m];
      const ripple = (a: number, b: number) => Math.sin(a * 23 + b * 7) * 0.008;
      if (arch) {
        const rib = (t: number, z: number, grow = 0): C => [Math.cos(t) * (2.75 + grow), Math.pow(Math.max(0, Math.sin(t)), 0.65) * (2.85 + grow) - (grow ? 0 : 0.02), z];
        sheet(k, 24, 16, (u, v) => { const t = u * Math.PI, z = -2.15 + v * 4.3, sag = -Math.abs(Math.sin(v * Math.PI * 4)) * 0.06 + ripple(u, v); const p = rib(t, z, sag); if (u === 0 || u === 1) p[1] = -0.25; return p; }, col, dim(0.55));
        for (let i = 0; i <= 4; i++) k.curve([0, 0.04, 0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.88, 0.96, 1].map((u) => rib(u * Math.PI, -2.15 + i * 1.075, 0.025)), 0.028, dim(0.7), 28);
        const top = (x: number) => rib(Math.acos(Math.max(-1, Math.min(1, x / 2.75))), 0)[1];
        sheet(k, 24, 6, (u, v) => { const x = -2.73 + u * 5.46; return [x, -0.25 + v * (top(x) + 0.23), -2.1 + ripple(u, v)]; }, dim(0.9), dim(0.5));
        for (const side of [-1, 1]) sheet(k, 8, 6, (u, v) => { const x = side * (1.5 + u * 1.23); return [x, -0.25 + v * (top(x) + 0.23), 2.1 + ripple(u, v)]; }, col, dim(0.5));
        sheet(k, 12, 3, (u, v) => { const x = -1.5 + u * 3; return [x, 2.15 + v * (top(x) - 2.17), 2.1 + ripple(u, v)]; }, col, dim(0.5));
        k.cyl(0.13, 0.13, 2.9, dim(0.8), 0, 2.12, 2.17, 12, 0, 0, Math.PI / 2);
        for (const x of [-0.9, 0.9]) k.box(0.05, 0.3, 0.3, BLACK, x, 2.12, 2.17);
        for (const side of [-1, 1]) for (const z of [-1.07, 0.02, 1.1]) {
          const t = side > 0 ? 0.3 : Math.PI - 0.3, p = rib(t, z, 0.015);
          k.box(0.04, 0.5, 0.56, dim(0.75), p[0], p[1], z, 0, 0, side * 0.2); k.box(0.03, 0.4, 0.46, [0.03, 0.04, 0.05], p[0] + side * 0.02, p[1], z, 0, 0, side * 0.2);
          k.box(0.015, 0.4, 0.02, dim(0.75), p[0] + side * 0.045, p[1], z, 0, 0, side * 0.2);
          k.cyl(0.05, 0.05, 0.6, dim(0.85), p[0] - side * 0.01, p[1] + 0.33, z, 8, Math.PI / 2);
        }
      } else {
        const rafters = 3, sagAt = (v: number) => Math.abs(Math.sin(v * Math.PI * rafters));
        for (const side of [-1, 1]) {
          sheet(k, 18, 8, (u, v) => [side * (2.6 - sagAt(u) * 0.07 * Math.sin(v * Math.PI) + ripple(u, v)), -0.22 + v * 1.97, -2 + u * 4], col, dim(0.5));
          sheet(k, 18, 8, (u, v) => [side * (2.72 - v * 2.72), 1.72 + v * 1.3 - sagAt(u) * 0.09 * Math.sin(v * Math.PI) + ripple(u, v), -2.1 + u * 4.2], dim(1.12), dim(0.6));
          for (let i = 0; i <= rafters; i++) { const z = -2 + (i * 4) / rafters; k.leg(side * 2.64, z, 1.72, METAL, 0.035); k.rod([side * 2.68, 1.73, z], [0, 3.03, z], 0.028, METAL);
            k.rod([side * 2.68, 1.7, z], [side * 3.45, -0.05, z], 0.008, ROPE); k.rod([side * 3.45, -0.3, z], [side * 3.52, 0.14, z], 0.022, METAL); }
          for (const z of [-0.67, 0.67]) { k.box(0.02, 0.42, 0.5, [0.03, 0.04, 0.05], side * 2.63, 1.15, z); k.box(0.035, 0.05, 0.6, dim(0.75), side * 2.65, 1.39, z); }
        }
        const roof = (x: number) => 1.72 + (1 - Math.abs(x) / 2.7) * 1.29;
        sheet(k, 20, 6, (u, v) => { const x = -2.6 + u * 5.2; return [x, -0.22 + v * (roof(x) + 0.2), -2.02 + ripple(u, v)]; }, dim(0.92), dim(0.5));
        sheet(k, 16, 3, (u, v) => { const x = -2.1 + u * 4.2; return [x, 2.0 + v * (roof(x) - 2.02), 2.02 + ripple(u, v)]; }, col, dim(0.5));
        for (const side of [-1, 1]) {
          sheet(k, 6, 8, (u, v) => { const pinch = Math.exp(-((v - 0.45) ** 2) * 22); return [side * (2.6 - u * (0.55 - pinch * 0.3)), -0.2 + v * 2.2, 2.05 + Math.sin(u * 16) * 0.04]; }, col, dim(0.6));
          k.box(0.3, 0.05, 0.14, ROPE, side * 2.48, 0.8, 2.06);
        }
        k.rod([0, 3.03, -2.1], [0, 3.03, 2.1], 0.035, METAL);
        if (seed === 2) {
          sheet(k, 12, 6, (u, v) => [-2.3 + u * 4.6, 2.02 + v * 0.24 - Math.sin(u * Math.PI) * 0.07 * v + ripple(u, v), 2.03 + v * 1.75], dim(1.15), dim(0.65));
          for (const x of [-2.25, 2.25]) { k.leg(x, 3.75, 2.26, METAL, 0.028); k.rod([x, 2.26, 3.75], [x * 1.25, -0.05, 4.5], 0.008, ROPE); k.rod([x * 1.25, -0.3, 4.5], [x * 1.27, 0.14, 4.56], 0.022, METAL); }
        }
      }
      k.box(4.9, 0.05, 3.9, [0.07, 0.08, 0.06], 0, -0.01, 0);
      k.rod([0, 2.95, 0.3], [0, 2.49, 0.3], 0.008, BLACK); k.ball(0.09, [1, 0.95, 0.8], 0, 2.4, 0.3, 1, 1, 1, 2.5);
      if (seed === 0) {
        for (const x of [-1.2, 1.2]) { k.box(1.8, 0.05, 0.7, WHITE, x, 0.9, -1.35); for (const u of [-0.8, 0.8]) for (const z of [-1.62, -1.08]) k.leg(x + u, z, 0.88, METAL, 0.022); }
        for (let i = 0; i < 9; i++) { const x = -1.9 + i * 0.2; k.cyl(0.03, 0.06, 0.18, i % 2 ? [0.2, 0.5, 0.35] : [0.5, 0.25, 0.1], x, 1.02, -1.45, 8, 0, 0, 0, 0.3); }
        k.box(0.2, 0.05, 0.26, BLACK, 0.8, 0.95, -1.35); k.rod([0.8, 0.95, -1.43], [0.8, 1.3, -1.38], 0.025, METAL); k.rod([0.8, 1.3, -1.38], [0.8, 1.15, -1.22], 0.035, BLACK);
        k.box(0.55, 0.36, 0.04, BLACK, 1.6, 1.2, -1.55); k.box(0.5, 0.31, 0.01, [0.2, 0.8, 0.6], 1.6, 1.2, -1.525, 0, 0, 0, 1.2); k.rod([1.6, 0.92, -1.55], [1.6, 1.04, -1.55], 0.02, BLACK);
        for (let i = 0; i < 8; i++) k.ball(0.09 + (i % 3) * 0.03, STONE, -1.75 + i * 0.5, 1.75, -1.82, 1, 0.8, 0.7); k.box(4.2, 0.04, 0.28, WOOD, 0, 1.62, -1.83); for (const x of [-2.05, 0, 2.05]) k.leg(x, -1.92, 1.61, METAL, 0.02);
      } else for (const x of [-1.7, 0, 1.7]) { k.box(0.9, 0.12, 1.9, [0.28, 0.1, 0.06], x, 0.35, -0.85); k.box(0.7, 0.1, 0.35, WHITE, x, 0.46, -1.55); k.box(0.94, 0.06, 1.1, dim(0.8), x, 0.43, -0.45); for (const u of [-0.4, 0.4]) for (const z of [-1.7, 0]) k.leg(x + u, z, 0.3, METAL, 0.02); }
      break;
    }
    case "marquee": {
      const xs = [-7.5, -2.5, 2.5, 7.5], dip = (u: number) => Math.abs(Math.sin(u * Math.PI * 3));
      const canvas: C = [0.3, 0.26, 0.15], under: C = [0.2, 0.17, 0.1];
      for (const x of xs) { for (const z of [-4, 4]) { k.leg(x, z, 3, METAL, 0.06); k.rod([x, 3, z], [x, 3.75, 0], 0.035, METAL); } }
      for (const z of [-4, 4]) k.rod([-7.5, 3, z], [7.5, 3, z], 0.035, METAL);
      for (const s of [-1, 1]) {
        sheet(k, 36, 8, (u, v) => [-7.65 + u * 15.3, 2.98 + v * 0.82 - dip(u) * 0.14 * Math.sin(v * Math.PI * 0.9) + Math.sin(u * 90 + v * 6) * 0.01, s * 4.25 * (1 - v)], canvas, under);
        sheet(k, 60, 2, (u, v) => [-7.65 + u * 15.3, 2.98 - (1 - v) * (0.24 + Math.abs(Math.sin(u * Math.PI * 30)) * 0.09), s * (4.26 + Math.sin(u * 70) * 0.02)], canvas, under);
        for (const x of [-7.5, 7.5]) { k.rod([x, 3, s * 4], [x * 1.12, -0.05, s * 4.9], 0.01, ROPE); k.rod([x * 1.12, -0.3, s * 4.9], [x * 1.13, 0.15, s * 4.96], 0.025, METAL); }
      }
      for (let i = 0; i < 9; i++) { const x = -7 + i * 1.75; k.ball(0.08, [1, 0.8, 0.4], x, 3.05, 0, 1, 1, 1, 2.5); }
      k.curve(Array.from({ length: 17 }, (_, i): C => [-7.5 + i * 0.9375, i % 2 ? 3.14 : 3.2, 0]), 0.012, BLACK, 48);
      break;
    }
    case "counter": {
      k.box(3.4, 0.1, 0.8, WOOD, 0, 1.0, 0); k.box(3.3, 1.2, 0.08, DARKWOOD, 0, 0.35, 0.34);
      for (const x of [-1.1, -0.2]) { k.cyl(0.3, 0.26, 0.4, METAL, x, 1.25, 0, 14); k.cyl(0.27, 0.27, 0.02, [0.4, 0.2, 0.05], x, 1.45, 0, 14); }
      for (let i = 0; i < 6; i++) k.cyl(0.13, 0.09, 0.06, WHITE, 0.55 + (i % 3) * 0.4, 1.08 + Math.floor(i / 3) * 0.07, 0, 12);
      break;
    }
    case "gearrack": {
      for (const x of [-1, 1]) k.leg(x, 0, 1.75, METAL, 0.035);
      for (const y of [0.5, 1.1, 1.7]) k.box(2.1, 0.04, 0.4, WOOD, 0, y, 0);
      for (let i = 0; i < 5; i++) { const x = -0.8 + i * 0.4; k.ball(0.14, i % 2 ? WHITE : [0.7, 0.5, 0.04], x, 1.78, 0, 1, 0.75, 1.1); k.box(0.3, 0.38, 0.2, i % 2 ? CANVAS : [0.08, 0.16, 0.3], x, 1.32, 0); k.add(new THREE.TorusGeometry(0.13, 0.035, 6, 14), i % 2 ? ORANGE : ROPE, x, 0.68, 0.05); }
      break;
    }
    case "backpack": k.box(0.36, 0.5, 0.24, seed % 2 ? CANVAS : [0.08, 0.16, 0.3], 0, 0.24, 0, -0.1); k.box(0.34, 0.14, 0.27, DARKWOOD, 0, 0.52, -0.03); k.add(new THREE.TorusGeometry(0.13, 0.03, 6, 14), ORANGE, 0, 0.27, 0.15); break;
    case "bunk": {
      for (const x of [-0.45, 0.45]) for (const z of [-0.95, 0.95]) k.leg(x, z, 1.55, DARKWOOD, 0.045);
      for (const y of [0.38, 1.2]) { for (const x of [-0.45, 0.45]) k.box(0.06, 0.1, 1.9, WOOD, x, y, 0); for (let i = 0; i < 8; i++) k.box(0.9, 0.025, 0.14, WOOD, 0, y - 0.04, -0.84 + i * 0.24); k.box(0.82, 0.12, 1.75, [0.28, 0.27, 0.22], 0, y + 0.06, 0); k.box(0.86, 0.06, 1.1, [0.2, 0.07, 0.05], 0, y + 0.14, 0.3); k.ball(0.18, WHITE, 0, y + 0.16, -0.66, 1.6, 0.5, 1); }
      for (let i = 0; i < 4; i++) k.rod([0.47, 0.3 + i * 0.28, 0.65], [0.47, 0.3 + i * 0.28, 0.95], 0.014, METAL);
      break;
    }
    case "shower": {
      for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) k.leg(x, z, 2.1, DARKWOOD, 0.04);
      k.cyl(0.33, 0.33, 0.5, [0.1, 0.18, 0.3], 0, 2.34, 0, 14); for (const y of [2.16, 2.34, 2.52]) k.add(new THREE.TorusGeometry(0.335, 0.012, 5, 20), METAL, 0, y, 0, Math.PI / 2);
      k.rod([0, 2.1, 0], [0, 1.85, 0], 0.018, METAL); k.cyl(0.02, 0.09, 0.06, METAL, 0, 1.83, 0); for (const z of [-0.6, 0.6]) k.rod([-0.6, 2.07, z], [0.6, 2.07, z], 0.03, WOOD); for (const x of [-0.6, 0.6]) k.rod([x, 2.07, -0.6], [x, 2.07, 0.6], 0.03, WOOD); k.box(1.2, 0.05, 0.1, WOOD, 0, 2.07, 0);
      for (let i = 0; i < 7; i++) k.box(0.16, 1.45, 0.025, CANVAS, -0.5 + i * 0.165, 1.15, -0.62, 0, Math.sin(i * 2.5) * 0.3, 0);
      for (let i = 0; i < 7; i++) k.box(0.025, 1.45, 0.16, CANVAS, -0.62, 1.15, -0.5 + i * 0.165, 0, Math.sin(i * 2.5) * 0.3, 0);
      for (let i = 0; i < 6; i++) k.box(1.1, 0.04, 0.14, WOOD, 0, 0.02, -0.45 + i * 0.18);
      break;
    }
    case "suits": {
      for (const x of [-1.2, 1.2]) { k.leg(x, 0, 1.95, WOOD, 0.045); k.rod([x, 0.5, 0], [x, -0.3, 0.45], 0.025, WOOD); k.rod([x, 0.5, 0], [x, -0.3, -0.45], 0.025, WOOD); }
      k.rod([-1.3, 1.92, 0], [1.3, 1.92, 0], 0.025, WOOD);
      for (let i = 0; i < 4; i++) {
        const x = -0.85 + i * 0.57, c: C = i === 2 ? [0.55, 0.4, 0.04] : ORANGE;
        k.curve([[x - 0.1, 1.79, 0], [x, 1.95, 0], [x + 0.1, 1.79, 0]], 0.01, METAL, 8); k.add(new THREE.CylinderGeometry(0.19, 0.15, 0.55, 9).scale(1, 1, 0.45), c, x, 1.5, 0);
        for (const s of [-1, 1]) { k.rod([x + s * 0.16, 1.72, 0], [x + s * 0.25, 1.18, 0.02], 0.055, c, 0.035); k.rod([x + s * 0.08, 1.24, 0], [x + s * 0.11, 0.62, 0.02], 0.075, c, 0.05); k.box(0.08, 0.05, 0.08, BLACK, x + s * 0.11, 0.62, 0.02); }
        k.box(0.012, 0.5, 0.012, BLACK, x, 1.5, 0.09); k.box(0.3, 0.05, 0.2, BLACK, x, 1.28, 0);
      }
      break;
    }
    case "trade": case "bench": case "cafe": {
      const w = t === "cafe" ? 2 : 1.7;
      for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) for (const z of [-0.3, 0.3]) k.leg(x, z, 0.86, DARKWOOD, 0.035);
      for (let i = 0; i < 4; i++) k.box(w, 0.05, 0.19, WOOD, 0, 0.88, -0.3 + i * 0.2);
      for (const z of [-0.3, 0.3]) k.box(w - 0.16, 0.07, 0.04, DARKWOOD, 0, 0.78, z);
      if (t === "cafe") {
        for (const z of [-0.75, 0.75]) { for (const x of [-0.8, 0.8]) k.leg(x, z, 0.47, DARKWOOD, 0.03); k.box(1.8, 0.05, 0.25, WOOD, 0, 0.48, z); }
        for (let i = 0; i < 4; i++) { k.cyl(0.11, 0.07, 0.07, WHITE, -0.7 + i * 0.46, 0.94, (i % 2) * 0.3 - 0.15, 12); k.box(0.015, 0.008, 0.16, METAL, -0.55 + i * 0.46, 0.91, (i % 2) * 0.3 - 0.15, 0, 0.5, 0); }
      } else if (t === "bench") {
        k.cyl(0.07, 0.1, 0.03, METAL, -0.5, 0.92, 0); k.rod([-0.5, 0.92, 0], [-0.52, 1.18, -0.05], 0.016, METAL); k.rod([-0.52, 1.18, -0.05], [-0.4, 1.3, 0.07], 0.035, BLACK); k.cyl(0.06, 0.06, 0.015, METAL, -0.42, 1.03, 0.05);
        for (let i = 0; i < 5; i++) { k.cyl(0.035, 0.035, 0.18, [0.25, 0.4, 0.42], 0.1 + i * 0.12, 1.0, -0.2, 9, 0, 0, 0, 0.12); k.cyl(0.03, 0.03, 0.03, DARKWOOD, 0.1 + i * 0.12, 1.11, -0.2); }
        k.box(0.4, 0.012, 0.3, WHITE, 0.25, 0.912, 0.12, 0, 0.3, 0); k.cyl(0.05, 0.12, 0.18, [0.3, 0.5, 0.35], 0.66, 1.0, 0.1, 10, 0, 0, 0, 0.2);
      } else {
        for (let i = 0; i < 6; i++) { k.box(0.16, 0.1 + (i % 3) * 0.05, 0.14, [[0.3, 0.1, 0.06], [0.1, 0.2, 0.12], [0.3, 0.25, 0.1]][i % 3] as C, -0.65 + i * 0.25, 0.97 + (i % 3) * 0.025, (i % 2) * 0.2 - 0.1, 0, i * 0.4, 0); k.box(0.17, 0.015, 0.03, ROPE, -0.65 + i * 0.25, 1.03 + (i % 3) * 0.05, (i % 2) * 0.2 - 0.1, 0, i * 0.4, 0); }
        for (const x of [-0.85, 0.85]) k.leg(x, -0.42, 2.1, WOOD, 0.035); k.box(1.9, 0.04, 0.8, [0.3, 0.08, 0.04], 0, 2.13, -0.12, 0.25, 0, 0);
      }
      break;
    }
    case "mapwall": case "survey": case "portrait": {
      const w = t === "mapwall" ? 2.3 : t === "survey" ? 1.6 : 0.8;
      for (const x of [-w / 2, w / 2]) { k.leg(x, -0.04, t === "portrait" ? 1.9 : 2.15, DARKWOOD, 0.045); k.rod([x, 0.7, -0.04], [x, -0.3, -0.5], 0.028, DARKWOOD); }
      if (t === "portrait") { k.box(w + 0.1, 1.05, 0.05, DARKWOOD, 0, 1.45, -0.03); for (const y of [0.91, 1.99]) k.box(w + 0.22, 0.08, 0.09, BRASS, 0, y, 0); for (const x of [-w / 2 - 0.07, w / 2 + 0.07]) k.box(0.08, 1.1, 0.09, BRASS, x, 1.45, 0); }
      else { k.box(w, 1.3, 0.05, WOOD, 0, 1.45, -0.02); k.box(w + 0.12, 0.06, 0.08, DARKWOOD, 0, 2.12, 0); }
      break;
    }
    case "radio": {
      for (const x of [-0.5, 0.5]) for (const z of [-0.25, 0.25]) k.leg(x, z, 0.74, METAL, 0.022);
      k.box(1.15, 0.05, 0.62, WOOD, 0, 0.76, 0); k.box(0.55, 0.3, 0.3, [0.09, 0.12, 0.08], -0.2, 0.94, -0.05); for (let i = 0; i < 4; i++) { k.cyl(0.028, 0.028, 0.04, BLACK, -0.38 + i * 0.12, 0.86, 0.11, 10, Math.PI / 2); }
      k.box(0.3, 0.09, 0.015, [0.2, 0.9, 0.4], -0.22, 1.0, 0.105, 0, 0, 0, 1.2); k.rod([0.02, 1.09, -0.15], [0.3, 1.9, -0.2], 0.008, METAL, 0.003);
      k.curve([[0.08, 0.9, 0.1], [0.3, 0.8, 0.22], [0.33, 0.82, 0.05]], 0.01, BLACK); k.box(0.07, 0.05, 0.14, BLACK, 0.34, 0.82, 0.03);
      k.add(new THREE.TorusGeometry(0.09, 0.015, 6, 14, Math.PI), BLACK, 0.3, 0.83, -0.18); for (const x of [0.21, 0.39]) k.ball(0.045, BLACK, x, 0.83, -0.18, 0.7, 1, 1);
      break;
    }
    case "crates": {
      const crate = (x: number, y: number, z: number, s: number, ry: number) => {
        k.box(s, s * 0.75, s, WOOD, x, y, z, 0, ry, 0);
        const c = Math.cos(ry), sn = Math.sin(ry), h = s / 2 + 0.008;
        for (const [lx, lz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box(0.07, s * 0.77, 0.07, DARKWOOD, x + (lx * c + lz * sn) * (h - 0.03), y, z + (-lx * sn + lz * c) * (h - 0.03), 0, ry, 0);
        k.box(s * 1.03, 0.045, s * 1.03, DARKWOOD, x, y + s * 0.385, z, 0, ry, 0);
      };
      crate(-0.3, 0.18, 0, 0.62, 0.2); crate(0.42, 0.12, 0.15, 0.55, -0.35); crate(-0.2, 0.6, 0.02, 0.45, 0.5); k.box(0.5, 0.3, 0.5, DARKWOOD, -0.3, -0.15, 0, 0, 0.2, 0); k.box(0.45, 0.3, 0.45, DARKWOOD, 0.42, -0.15, 0.15, 0, -0.35, 0);
      break;
    }
    case "jars": {
      for (const x of [-0.6, 0.6]) for (const z of [-0.18, 0.18]) k.leg(x, z, 1.6, DARKWOOD, 0.03);
      for (const y of [0.4, 0.95, 1.5]) { k.box(1.3, 0.04, 0.42, WOOD, 0, y, 0); for (let i = 0; i < 6; i++) { const x = -0.52 + i * 0.21; k.cyl(0.07, 0.07, 0.2, [0.22, 0.34, 0.2], x, y + 0.12, 0, 10, 0, 0, 0, 0.1); k.cyl(0.075, 0.075, 0.035, METAL, x, y + 0.235, 0); k.ball(0.032, [0.45, 0.35, 0.25], x, y + 0.1, 0.045, 1, 1.5, 0.7); } }
      break;
    }
    case "ropes": {
      for (const x of [-1, 1]) { k.leg(x, 0, 1.8, DARKWOOD, 0.05); k.rod([x, 0.4, 0], [x, -0.3, 0.4], 0.03, DARKWOOD); }
      k.rod([-1.1, 1.75, 0], [1.1, 1.75, 0], 0.035, WOOD);
      for (let i = 0; i < 4; i++) { const x = -0.7 + i * 0.47; for (let q = 0; q < 4; q++) k.add(new THREE.TorusGeometry(0.19 - q * 0.008, 0.017, 6, 20), i % 2 ? ROPE : [0.3, 0.06, 0.05], x, 1.55, 0.02 + q * 0.012, 0, q * 0.1, 0); k.box(0.03, 0.1, 0.09, METAL, x, 1.74, 0.02); }
      break;
    }
    case "door": {
      for (const x of [-0.58, 0.58]) { k.leg(x, 0, 2.25, DARKWOOD, 0.075); }
      k.rod([-0.66, 2.22, 0], [0.66, 2.22, 0], 0.075, DARKWOOD);
      for (let i = 0; i < 5; i++) k.box(0.196, 2.15, 0.06, [0.12, 0.2, 0.19], -0.4 + i * 0.2, 1.07, 0);
      for (const y of [0.45, 1.65]) { k.box(1.0, 0.1, 0.02, METAL, 0, y, 0.045); for (let i = 0; i < 5; i++) k.ball(0.014, BRASS, -0.4 + i * 0.2, y, 0.062); }
      k.ball(0.045, BRASS, 0.34, 1.05, 0.085); k.cyl(0.055, 0.055, 0.012, METAL, 0.34, 1.05, 0.04, 10, Math.PI / 2);
      for (let i = 0; i < 8; i++) k.add(rockGeometry(i + 3).scale(0.34, 0.45, 0.3), STONE, (i % 2 ? 1 : -1) * 0.9, 0.1 + Math.floor(i / 2) * 0.62, -0.12);
      break;
    }
    case "flag": k.leg(0, 0, 0.75, METAL, 0.012); k.box(0.2, 0.13, 0.008, ORANGE, 0.11, 0.68, 0, 0, 0, -0.06, 0.5); break;
    case "ladder": {
      const top = seed;
      for (const x of [-0.24, 0.24]) k.rod([x, -0.3, 0], [x, top, 0], 0.022, ROPE);
      for (let y = 0.3; y < top - 0.3; y += 0.34) { k.rod([-0.27, y, 0], [0.27, y, 0], 0.022, WOOD); for (const x of [-0.24, 0.24]) k.ball(0.033, ROPE, x, y, 0); }
      k.add(new THREE.TorusGeometry(0.6, 0.11, 8, 20), RUST, 0, top, 0, Math.PI / 2); k.add(new THREE.CylinderGeometry(0.55, 0.55, 2.4, 16, 1, true), RUST, 0, top + 1.1, 0); k.add(new THREE.CircleGeometry(0.56, 16), BLACK, 0, top + 0.3, 0, Math.PI / 2);
      break;
    }
    case "tarpool": break;
    case "arch": break;
    case "silver": {
      for (let i = 0; i < 26; i++) k.add(rockGeometry(i + 40, 0).scale(0.22, 0.5, 0.12), [0.75, 0.78, 0.82], Math.cos(i * 2.4) * (0.6 + (i % 3) * 0.14), 0.3 + Math.abs(Math.sin(i * 1.7)) * 0.9, Math.sin(i * 2.4) * (0.6 + (i % 3) * 0.14), 0, i, 0, 0.45);
      break;
    }
    case "thinwall": {
      for (let i = 0; i < 9; i++) k.curve([[Math.sin(i * 2.1) * 0.6, Math.cos(i * 1.3) * 0.8, 0], [Math.sin(i * 3.7) * 0.35, Math.cos(i * 2.9) * 0.5, 0.03], [Math.sin(i) * 0.15, Math.sin(i * 1.9) * 0.25, 0]], 0.007, [0.35, 0.6, 0.7], 10, 0.55);
      break;
    }
    case "glyph": {
      const g: C = [0.9, 0.08, 0.45];
      k.add(new THREE.TorusGeometry(0.42, 0.018, 5, 32), g, 0, 0, 0, 0, 0, 0, 2); k.add(new THREE.TorusGeometry(0.3, 0.012, 5, 3), g, 0, 0, 0, 0, 0, 0.5, 2);
      for (let i = 0; i < 7; i++) { const a = i * 0.897; k.rod([Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], [Math.cos(a + 1.9) * 0.55, Math.sin(a + 1.9) * 0.55, 0], 0.011, g); }
      k.ball(0.06, g, 0, 0, 0, 1, 1.6, 0.4, 2);
      break;
    }
    case "chalk": {
      const c: C = [0.62, 0.62, 0.58];
      k.curve([[-0.45, 0, 0], [-0.1, -0.005, 0.06], [0.45, 0, 0]], 0.012, c, 10); k.curve([[0.25, 0, 0.18], [0.46, -0.004, 0], [0.25, 0, -0.18]], 0.012, c, 8);
      if (seed % 2) k.add(new THREE.TorusGeometry(0.13, 0.011, 4, 18), c, -0.65, 0, 0, Math.PI / 2); else for (let i = 0; i < 3; i++) k.rod([-0.62 - i * 0.09, 0, -0.13], [-0.56 - i * 0.09, 0, 0.13], 0.011, c);
      break;
    }
    case "web": {
      const c: C = [0.5, 0.5, 0.48];
      for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; k.rod([0, 0.6, 0], [Math.cos(a) * 1.2, -0.55, Math.sin(a) * 1.2], 0.004, c); }
      for (let q = 1; q < 6; q++) for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, b = ((i + 1) / 9) * 6.283, f = q / 6, y = 0.6 - 0.85 * f; k.rod([Math.cos(a) * 1.2 * f, y, Math.sin(a) * 1.2 * f], [Math.cos(b) * 1.2 * f, y - 0.02, Math.sin(b) * 1.2 * f], 0.0028, c); }
      for (let i = 0; i < 5; i++) k.ball(0.06, [0.4, 0.4, 0.36], Math.sin(i * 2.3) * 0.5, 0.2 + (i % 2) * 0.1, Math.cos(i * 2.3) * 0.5, 0.8, 1.5, 0.8);
      break;
    }
    case "mat": {
      for (let i = 0; i < 16; i++) k.add(new THREE.SphereGeometry(1, 10, 6).scale(0.3 + (i % 4) * 0.2, 0.09, 0.3 + ((i + 2) % 4) * 0.18), i % 3 ? [0.3, 0.34, 0.03] : [0.5, 0.42, 0.04], Math.sin(i * 2.4) * (i % 5) * 0.42, -0.04, Math.cos(i * 2.4) * (i % 5) * 0.42, 0, i, 0, i % 3 ? 0.04 : 0.14, 0.9);
      break;
    }
    case "boulder": {
      const tone = 0.8 + (seed % 7) * 0.06, c = (r: number, g: number, b: number): C => [r * tone, g * tone, b * tone];
      k.add(rockGeometry(seed, seed % 3 ? 1 : 2), c(0.19, 0.165, 0.13), 0, 0.26, 0, ((seed % 5) - 2) * 0.16, 0, ((seed % 7) - 3) * 0.11);
      for (let i = 0; i < 6; i++) { const a = i * 1.1 + seed, s = 0.18 + ((i * 7 + seed) % 5) * 0.07; k.add(rockGeometry(seed + i * 3, 1).scale(s, s * 0.7, s), c(0.15 + (i % 3) * 0.025, 0.13 + (i % 3) * 0.022, 0.1), Math.cos(a) * (0.95 + (i % 3) * 0.2), -0.04, Math.sin(a) * (0.9 + (i % 2) * 0.25), a, a * 2, a * 0.5); }
      break;
    }
    case "rubble": {
      for (let i = 0; i < 4; i++) { const s = 0.07 + ((i * 5 + seed) % 4) * 0.05; k.add(rockGeometry(seed + i, 0).scale(s * 1.2, s * 0.75, s), [0.17 + (i % 3) * 0.025, 0.15 + (i % 3) * 0.02, 0.115], Math.sin(i * 2.4 + seed) * 0.3 * (i ? 1 : 0), 0.01, Math.cos(i * 1.7 + seed) * 0.3 * (i ? 1 : 0), i, i * 2 + seed, i * 0.6); }
      break;
    }
    case "floatrock": case "island": k.add(rockGeometry(seed, 2), [0.18, 0.17, 0.15]); if (t === "island") for (let i = 0; i < 7; i++) k.add(new THREE.ConeGeometry(0.07 + (i % 3) * 0.03, 0.4 + (i % 4) * 0.2, 6), [0.42, 0.44, 0.42], Math.sin(i * 2.4) * 0.6, -0.66 - (i % 4) * 0.07, Math.cos(i * 2.4) * 0.45, Math.PI); break;
    case "mushtree": {
      const caps: C[] = [[0.55, 0.12, 0.95], [0.05, 0.85, 0.75], [1, 0.4, 0.05]], c = caps[seed % 3];
      const trunk = (x: number, z: number, h: number, r: number) => {
        k.curve([[x, -0.3, z], [x + 0.12, h * 0.35, z], [x - 0.1, h * 0.7, z + 0.08], [x, h, z]], r, [0.42, 0.38, 0.34], 14);
        const cap = new THREE.LatheGeometry([new THREE.Vector2(0.02, 0.55), new THREE.Vector2(0.45, 0.5), new THREE.Vector2(0.85, 0.3), new THREE.Vector2(1.05, 0), new THREE.Vector2(0.9, 0.02), new THREE.Vector2(0.35, 0.12), new THREE.Vector2(0.02, 0.12)], 20);
        const s = h * 0.34; k.add(cap.scale(s, s, s), c, x, h - 0.1, z, 0, 0, 0, 0.35);
        for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; k.rod([x + Math.cos(a) * r, h - 0.1 + 0.11 * s, z + Math.sin(a) * r], [x + Math.cos(a) * s * 0.92, h - 0.08 + 0.02 * s, z + Math.sin(a) * s * 0.92], 0.014, [c[0] * 1.3, c[1] * 1.3, c[2] * 1.3], 0.01, 4); }
        for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.25 + (i % 3) * 0.2; k.ball(0.07 * s, WHITE, x + Math.cos(a) * s * q, h - 0.1 + s * (0.56 - q * q * 0.34), z + Math.sin(a) * s * q, 1, 0.5, 1, 0.4); }
        k.add(new THREE.TorusGeometry(r * 1.7, r * 0.3, 5, 14), [0.5, 0.45, 0.4], x - 0.06, h * 0.72, z + 0.06, Math.PI / 2);
      };
      trunk(0, 0, 4.6, 0.24); trunk(0.9, 0.5, 2.3, 0.11); trunk(-0.7, 0.65, 1.3, 0.07);
      break;
    }
    case "shrooms": {
      const caps: C[] = [[0.55, 0.12, 0.95], [0.05, 0.85, 0.75], [1, 0.4, 0.05]];
      for (let i = 0; i < 13; i++) { const x = Math.sin(i * 2.4) * (i % 5) * 0.24, z = Math.cos(i * 2.4) * (i % 5) * 0.24, h = 0.12 + ((i * 7) % 5) * 0.09; k.rod([x, -0.65, z], [x + Math.sin(i) * 0.04, h, z], 0.018, [0.4, 0.38, 0.34]); k.add(new THREE.SphereGeometry(0.05 + h * 0.2, 10, 5, 0, 6.3, 0, 1.6).scale(1, 0.75, 1), caps[(seed + (i % 4 ? 0 : 1)) % 3], x + Math.sin(i) * 0.04, h, z, 0, 0, 0, 0.55); }
      break;
    }
    case "fern": {
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7, L = 0.55 + (i % 3) * 0.18, pts: C[] = [[0, -0.2, 0], [Math.cos(a) * L * 0.35, 0.38, Math.sin(a) * L * 0.35], [Math.cos(a) * L * 0.75, 0.45, Math.sin(a) * L * 0.75], [Math.cos(a) * L, 0.28, Math.sin(a) * L]];
        k.curve(pts, 0.009, [0.05, 0.18, 0.05], 8);
        for (let q = 1; q < 7; q++) { const f = q / 7, x = Math.cos(a) * L * f, z = Math.sin(a) * L * f, y = 0.1 + Math.sin(f * 2.6) * 0.36; for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(1, 5, 3).scale(0.022, 0.006, 0.09 * (1 - f * 0.6)), [0.04, 0.2, 0.08], x - Math.sin(a) * s * 0.07, y, z + Math.cos(a) * s * 0.07, 0, -a, 0); }
      }
      break;
    }
    case "vent": {
      const h = 0.5 + (seed % 5) * 0.35;
      k.add(new THREE.CylinderGeometry(0.2, 0.2, h + 0.5, 10, 1, true), RUST, 0, -h / 2 + 0.25, 0); k.add(new THREE.CylinderGeometry(0.15, 0.15, h + 0.5, 10, 1, true).scale(-1, 1, 1), BLACK, 0, -h / 2 + 0.25, 0);
      k.add(new THREE.TorusGeometry(0.21, 0.035, 6, 14), METAL, 0, -h, 0, Math.PI / 2); k.add(new THREE.CircleGeometry(0.16, 12), BLACK, 0, -h + 0.1, 0, Math.PI / 2);
      break;
    }
    case "temple": {
      for (let i = 0; i < 3; i++) { const r = 5 - i * 0.55; k.cyl(r, r + 0.15, i ? 0.35 : 0.9, TEMPLE, 0, i ? 0.17 + i * 0.35 : -0.1, 0, 8); }
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39, x = Math.cos(a) * 3.2, z = Math.sin(a) * 3.2; k.cyl(0.36, 0.4, 0.22, TEMPLE, x, 1.15, z, 10); k.cyl(0.2, 0.25, 3.2, WHITE, x, 2.85, z, 10); for (let q = 0; q < 4; q++) k.add(new THREE.TorusGeometry(0.235 - q * 0.01, 0.014, 4, 12), TEMPLE, x, 1.6 + q * 0.8, z, Math.PI / 2); k.cyl(0.38, 0.24, 0.25, TEMPLE, x, 4.55, z, 10); }
      k.add(new THREE.TorusGeometry(3.2, 0.25, 5, 8), TEMPLE, 0, 4.85, 0, Math.PI / 2, 0, 0.39);
      k.add(new THREE.ConeGeometry(3.9, 1.9, 8), [0.22, 0.09, 0.08], 0, 5.95, 0, 0, 0.39); k.ball(0.3, BRASS, 0, 7.1, 0, 1, 1, 1, 0.8);
      k.cyl(0.5, 0.7, 0.9, TEMPLE, 0, 1.45, 0, 8);
      for (const x of [-0.13, 0.13]) k.ball(0.17, [1, 0.3, 0.45], x, 2.35, 0, 1, 1, 0.7, 2); k.add(new THREE.ConeGeometry(0.27, 0.34, 4), [1, 0.3, 0.45], 0, 2.13, 0, Math.PI, 0.78, 0, 2);
      break;
    }
    case "drill": {
      for (const x of [-0.8, 0.8]) { k.box(0.34, 0.34, 2.4, BLACK, x, 0.1, 0); for (let i = 0; i < 6; i++) k.cyl(0.19, 0.19, 0.38, RUST, x, 0.1, -1 + i * 0.4, 10, 0, 0, Math.PI / 2); k.box(0.2, 0.35, 0.3, BLACK, x, -0.18, 0); }
      k.box(1.4, 0.6, 1.8, RUST, 0, 0.6, -0.1); k.box(0.9, 0.8, 0.8, [0.45, 0.3, 0.05], 0, 1.28, -0.55); k.box(0.7, 0.35, 0.02, BLACK, 0, 1.4, -0.14);
      k.rod([0, 0.9, 0.5], [0, 2.1, 1.7], 0.14, RUST); k.rod([0, 0.8, 0.9], [0, 1.6, 1.3], 0.06, METAL);
      for (let i = 0; i < 5; i++) k.add(new THREE.ConeGeometry(0.34 - i * 0.055, 0.22, 10), METAL, 0, 2.1 + i * 0.11, 1.7 + i * 0.11, Math.PI / 4);
      k.cyl(0.09, 0.09, 0.7, METAL, 0.55, 1.2, -0.9);
      break;
    }
    case "cart": {
      for (const x of [-0.45, 0.45]) { k.rod([x, -0.02, -1.6], [x, -0.02, 1.6], 0.04, RUST); for (const z of [-0.45, 0.45]) { k.cyl(0.19, 0.19, 0.09, METAL, x, 0.2, z, 12, 0, 0, Math.PI / 2); k.cyl(0.06, 0.06, 0.11, BLACK, x, 0.2, z, 8, 0, 0, Math.PI / 2); } }
      for (let i = 0; i < 6; i++) k.box(1.3, 0.3, 0.14, DARKWOOD, 0, -0.17, -1.45 + i * 0.58);
      k.box(1, 0.06, 1.3, RUST, 0, 0.42, 0); for (const x of [-0.52, 0.52]) k.box(0.05, 0.62, 1.34, RUST, x, 0.72, 0, 0, 0, x * -0.22); for (const z of [-0.66, 0.66]) k.box(1.1, 0.62, 0.05, RUST, 0, 0.72, z);
      for (let i = 0; i < 9; i++) k.add(rockGeometry(i + 60, 0).scale(0.18, 0.18, 0.18), i % 3 ? [0.2, 0.3, 0.24] : [0.5, 0.2, 0.08], Math.sin(i * 2.4) * 0.3, 0.9, Math.cos(i * 1.7) * 0.4);
      break;
    }
    case "hut": {
      for (const x of [-1.3, 1.3]) for (const z of [-1, 1]) k.leg(x, z, 2.1, DARKWOOD, 0.08);
      for (let i = 0; i < 12; i++) { const x = -1.2 + i * 0.218; if (i !== 5 && i !== 6) k.box(0.2, 2.2 - (i % 4) * 0.08, 0.06, i % 3 ? DARKWOOD : WOOD, x, 0.85, 1.0, 0, 0, Math.sin(i * 3) * 0.04); k.box(0.2, 2.3, 0.06, DARKWOOD, x, 0.85, -1.0); }
      for (let i = 0; i < 9; i++) for (const x of [-1.3, 1.3]) k.box(0.06, 2.3, 0.2, i % 4 ? DARKWOOD : WOOD, x, 0.85, -0.86 + i * 0.215);
      for (const s of [-1, 1]) k.box(2.9, 0.06, 1.4, RUST, 0, 2.42, s * 0.55, s * 0.48, 0, 0);
      for (const z of [-1, 1]) k.rod([-1.4, 2.1, z], [1.4, 2.1, z], 0.06, DARKWOOD);
      break;
    }
    case "headframe": {
      for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) k.rod([x, -0.3, z], [x * 0.35, 6, z * 0.35], 0.11, DARKWOOD);
      for (const y of [1.5, 3, 4.5]) { const s = 1.2 - (y / 6) * 0.78; for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { k.rod([a[0] * s, y, a[1] * s], [b[0] * s, y, b[1] * s], 0.05, WOOD); k.rod([a[0] * s, y, a[1] * s], [b[0] * (s - 0.19), y + 1.5, b[1] * (s - 0.19)], 0.03, WOOD); } }
      k.box(1.1, 0.12, 1.1, DARKWOOD, 0, 6, 0); k.add(new THREE.TorusGeometry(0.5, 0.06, 8, 20), RUST, 0, 6.6, 0); for (let i = 0; i < 4; i++) k.rod([0, 6.6, 0], [Math.cos(i * 1.57) * 0.5, 6.6 + Math.sin(i * 1.57) * 0.5, 0], 0.025, RUST); for (const x of [-0.3, 0.3]) k.rod([x, 6, 0], [0, 6.6, 0], 0.05, METAL); k.rod([0.5, 6.6, 0], [0.5, 1, 0], 0.012, METAL); k.box(0.5, 0.4, 0.5, RUST, 0.5, 0.8, 0);
      break;
    }
    case "fence": {
      for (const x of [-1.15, 1.15]) k.leg(x, 0, 2.2, METAL, 0.04);
      for (let i = 0; i < 12; i++) k.rod([-1.1 + i * 0.2, 0.08, 0], [-1.1 + i * 0.2, 2.0, 0], 0.012, METAL);
      for (const y of [0.15, 1.9]) k.rod([-1.15, y, 0], [1.15, y, 0], 0.025, METAL);
      for (let i = 0; i < 24; i++) k.add(new THREE.TorusGeometry(0.09, 0.006, 4, 8), METAL, -1.15 + i * 0.1, 2.18, 0, 0, 0.9 * (i % 2 ? 1 : -1), 0);
      break;
    }
    case "owlsign": k.leg(0, 0, 1.4, METAL, 0.03); k.box(0.7, 0.7, 0.03, WHITE, 0, 1.45, 0); break;
    case "turret": {
      for (let i = 0; i < 3; i++) { const a = i * 2.094; k.rod([Math.cos(a) * 0.55, -0.3, Math.sin(a) * 0.55], [0, 0.95, 0], 0.035, METAL); }
      k.cyl(0.16, 0.19, 0.2, BLACK, 0, 1.0, 0, 12); k.box(0.38, 0.3, 0.55, [0.1, 0.1, 0.11], 0, 1.26, 0); for (const x of [-0.08, 0.08]) { k.cyl(0.035, 0.035, 0.6, BLACK, x, 1.24, 0.5, 8, Math.PI / 2); k.cyl(0.05, 0.05, 0.06, METAL, x, 1.24, 0.8, 8, Math.PI / 2); }
      k.ball(0.05, [1, 0.03, 0.03], 0, 1.34, 0.29, 1, 1, 1, 3); k.box(0.2, 0.22, 0.3, CLOTH, 0.3, 1.18, -0.05);
      break;
    }
    case "veilarch": {
      for (const x of [-1.2, 1.2]) for (let i = 0; i < 5; i++) k.add(rockGeometry(seed + i + x * 7, 1).scale(0.33, 0.42, 0.34), [0.16, 0.14, 0.15], x + Math.sin(i * 2) * 0.05, 0.02 + i * 0.55, 0);
      for (let i = 0; i < 9; i++) { if (seed % 2 && i > 5) continue; const a = (i / 8) * Math.PI; k.add(rockGeometry(i + 30, 1).scale(0.33, 0.28, 0.3), [0.14, 0.12, 0.14], -Math.cos(a) * 1.2, 2.45 + Math.sin(a) * 0.85, 0, 0, 0, Math.PI / 2 - a); }
      k.ball(0.07, [0.7, 0.02, 0.3], -1.2, 1.6, 0.34, 1, 2, 0.4, 2);
      break;
    }
    case "violin": case "guitar": {
      const s = t === "violin" ? 0.7 : 1;
      k.cyl(0.16, 0.24, 0.5, STONE, 0, 0.12, 0, 7);
      for (const [y, r] of [[0.55, 0.26], [0.92, 0.2]]) k.add(new THREE.CylinderGeometry(r, r, 0.14, 18).scale(1, 1, s), [0.4, 0.34, 0.24], 0, y * (1 - (1 - s) * 0.2), 0, Math.PI / 2);
      k.box(0.1 * s, 0.75, 0.06, [0.28, 0.22, 0.15], 0, 1.35, 0.01); k.box(0.16 * s, 0.17, 0.07, [0.35, 0.3, 0.22], 0, 1.77, 0.01);
      for (let i = 0; i < 4; i++) k.rod([-0.045 + i * 0.03, 0.5, 0.085], [-0.03 + i * 0.02, 1.72, 0.052], 0.003, WHITE);
      if (t === "guitar") k.add(new THREE.TorusGeometry(0.075, 0.012, 6, 16), BLACK, 0, 0.72, 0.078);
      break;
    }
    case "trombone": {
      k.cyl(0.14, 0.24, 0.55, STONE, 0, 0.1, 0, 7); const c: C = [0.46, 0.4, 0.26];
      k.curve([[-0.6, 1.0, 0], [0.45, 1.0, 0], [0.62, 0.9, 0], [0.45, 0.8, 0], [-0.5, 0.8, 0]], 0.028, c, 40); k.curve([[-0.35, 1.0, 0], [-0.45, 1.16, 0], [-0.1, 1.2, 0], [0.45, 1.2, 0]], 0.028, c, 30);
      k.add(new THREE.CylinderGeometry(0.17, 0.03, 0.3, 16, 1, true), c, 0.6, 1.2, 0, 0, 0, -Math.PI / 2); k.rod([0, 0.3, 0], [0, 0.82, 0], 0.035, STONE);
      break;
    }
    case "bongos": for (const [x, r] of [[-0.2, 0.19], [0.22, 0.24]]) { k.cyl(r, r * 0.68, 0.55, [0.38, 0.3, 0.2], x, 0.45, 0, 16); k.cyl(r * 1.03, r * 1.03, 0.04, [0.55, 0.5, 0.4], x, 0.74, 0, 16); k.cyl(r * 0.6, r * 0.9, 0.5, STONE, x, -0.02, 0, 7); } break;
    case "toilet": {
      k.cyl(0.19, 0.13, 0.46, STONE, 0, 0.1, 0, 12); k.cyl(0.28, 0.18, 0.18, [0.6, 0.58, 0.52], 0, 0.4, 0.03, 16);
      k.add(new THREE.TorusGeometry(0.22, 0.055, 8, 22).scale(1, 1.18, 1), [0.68, 0.66, 0.6], 0, 0.52, 0.04, Math.PI / 2); k.add(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 18).scale(1, 1, 1.15), [0.66, 0.64, 0.58], 0, 0.78, -0.22, 1.35); k.box(0.4, 0.4, 0.16, STONE, 0, 0.66, -0.34);
      break;
    }
    case "chimes": {
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047, x = Math.cos(a) * 0.4, z = Math.sin(a) * 0.4, len = 1 + (i % 3) * 0.25;
        for (let q = 0; q < 7; q++) k.add(new THREE.TorusGeometry(0.04, 0.012, 5, 8), STONE, x, 0.1 - q * 0.085, z, 0, q % 2 ? 1.57 : 0, 0);
        k.cyl(0.045, 0.055, len, [0.55, 0.5, 0.38], x, -0.5 - len / 2, z, 8);
      }
      break;
    }
    default: return false;
  }
  return true;
}
