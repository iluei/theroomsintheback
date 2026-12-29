// Procedural geometry for plants, trees, rocks and logs. All vertex data: position, normal, uv and aV = (tint rgb, kind).
// kind: 0 bark, 1 broad leaf, 2 fern frond, 3 compound leaf spray, 4 vine, 5 rock
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RNG, hash01 } from "./core";

type RGB = [number, number, number];
class GB {
  p: number[] = []; n: number[] = []; uv: number[] = []; v: number[] = []; idx: number[] = [];
  get count() { return this.p.length / 3; }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, t: RGB, kind: number) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, w); this.v.push(t[0], t[1], t[2], kind); return this.count - 1;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("aV", new THREE.Float32BufferAttribute(this.v, 4));
    g.setIndex(this.idx); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const jitter = (t: RGB, r: RNG, a = 0.12): RGB => { const k = 1 + (r.next() - 0.5) * 2 * a; return [t[0] * k, t[1] * k * (1 + (r.next() - 0.5) * a), t[2] * k]; };

function tube(gb: GB, pts: THREE.Vector3[], radii: number[], sides: number, tint: RGB, kind = 0, vScale = 0.25) {
  const base = gb.count; let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const t = (i === 0 ? pts[1].clone().sub(pts[0]) : i === pts.length - 1 ? pts[i].clone().sub(pts[i - 1]) : pts[i + 1].clone().sub(pts[i - 1])).normalize();
    const ref = Math.abs(t.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
    const a = new THREE.Vector3().crossVectors(t, ref).normalize(), b = new THREE.Vector3().crossVectors(t, a);
    if (i > 0) len += pts[i].distanceTo(pts[i - 1]);
    for (let s = 0; s <= sides; s++) {
      const th = (s / sides) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
      const nx = a.x * c + b.x * sn, ny = a.y * c + b.y * sn, nz = a.z * c + b.z * sn;
      gb.vert(pts[i].x + nx * radii[i], pts[i].y + ny * radii[i], pts[i].z + nz * radii[i], nx, ny, nz, s / sides, len * vScale, tint, kind);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < sides; s++) {
    const a = base + i * (sides + 1) + s, b = a + 1, c = a + sides + 1, d = c + 1;
    gb.quad(a, c, d, b);
  }
}

function card(gb: GB, o: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, w: number, h: number, tint: RGB, kind: number) {
  const n = new THREE.Vector3().crossVectors(right, up).normalize();
  const c = [[-0.5, 0, 0, 0], [0.5, 0, 1, 0], [0.5, 1, 1, 1], [-0.5, 1, 0, 1]];
  const base = gb.count;
  for (const [x, y, u, v] of c) gb.vert(o.x + right.x * x * w + up.x * y * h, o.y + right.y * x * w + up.y * y * h, o.z + right.z * x * w + up.z * y * h, n.x, n.y, n.z, u, v, tint, kind);
  gb.quad(base, base + 1, base + 2, base + 3);
}
function ribbon(gb: GB, pts: THREE.Vector3[], widths: number[], side: THREE.Vector3[] | THREE.Vector3, tint: RGB, kind: number) {
  const base = gb.count;
  for (let i = 0; i < pts.length; i++) {
    const sd = Array.isArray(side) ? side[i] : side;
    const t = (i === pts.length - 1 ? pts[i].clone().sub(pts[i - 1]) : pts[i + 1].clone().sub(pts[Math.max(0, i - 1)])).normalize();
    const n = new THREE.Vector3().crossVectors(sd, t).normalize();
    for (const [s, u] of [[-0.5, 0], [0.5, 1]]) gb.vert(pts[i].x + sd.x * s * widths[i], pts[i].y + sd.y * s * widths[i], pts[i].z + sd.z * s * widths[i], n.x, n.y, n.z, u, i / (pts.length - 1), tint, kind);
  }
  for (let i = 0; i < pts.length - 1; i++) gb.quad(base + i * 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2 + 2);
}

export interface TreeP { H: number; r0: number; fin: number; nFin: number; branches: number; vines: number; lod: number; seed: number; lean?: number }
export const MID_TREE: Omit<TreeP, "lod" | "seed"> = { H: 26, r0: 0.78, fin: 0.42, nFin: 5, branches: 7, vines: 5 };
export const LANDMARK_TREE: Omit<TreeP, "lod" | "seed"> = { H: 26, r0: 1.45, fin: 0.38, nFin: 6, branches: 10, vines: 8, lean: 0 };

const BARK: RGB = [0.34, 0.3, 0.27], LEAF: RGB = [0.1, 0.25, 0.19], VINE: RGB = [0.1, 0.24, 0.17];
export function trunkRadius(p: Pick<TreeP, "H" | "r0" | "fin" | "nFin" | "seed">, y: number, th: number) {
  const ph = (p.seed % 628) / 100;
  const fin = 1 + p.fin * Math.exp(-y / 3.2) * Math.pow(Math.max(0, Math.cos(p.nFin * th + ph)), 3);
  return p.r0 * (1 - 0.55 * (y / p.H)) * (1 + 0.55 * Math.exp(-y / 2.0)) * fin;
}
const ROOT = 5;
export function buildTree(p: TreeP): THREE.BufferGeometry {
  const gb = new GB(), r = new RNG(p.seed * 31 + 7), ph = (p.seed % 628) / 100;
  const sides = p.lod === 0 ? 14 : 6, rings = p.lod === 0 ? 16 : 6;
  const trunkTop = p.H * 0.8;
  const base = gb.count;
  const lean = p.lean ?? 1;
  for (let k = -1; k <= rings; k++) {
    const y = k < 0 ? -ROOT : trunkTop * Math.pow(k / rings, 1.5), ry = Math.max(0, y);
    const cx = Math.sin(y / p.H * 2.2 + ph) * 0.5 * lean, cz = Math.cos(y / p.H * 1.7 + ph) * 0.5 * lean;
    for (let s = 0; s <= sides; s++) {
      const th = (s / sides) * Math.PI * 2, rad = trunkRadius(p, ry, th);
      gb.vert(cx + Math.cos(th) * rad, y, cz + Math.sin(th) * rad, Math.cos(th), 0.25, Math.sin(th), s / sides, y * 0.25, jitter(BARK, r, 0.05), 0);
    }
  }
  for (let k = 0; k <= rings; k++) for (let s = 0; s < sides; s++) { const a = base + k * (sides + 1) + s; gb.quad(a, a + sides + 1, a + sides + 2, a + 1); }
  const top = V(Math.sin(trunkTop / p.H * 2.2 + ph) * 0.5 * lean, trunkTop, Math.cos(trunkTop / p.H * 1.7 + ph) * 0.5 * lean);
  const cluster = (o: THREE.Vector3, dir: THREE.Vector3, size: number, cards: number) => {
    const tint = jitter(LEAF, r, 0.18);
    for (let c = 0; c < cards; c++) {
      const up = dir.clone().add(V(r.range(-0.5, 0.5), r.range(-0.1, 0.6), r.range(-0.5, 0.5))).normalize();
      const right = new THREE.Vector3().crossVectors(up, V(r.range(-1, 1), 0.2, r.range(-1, 1))).normalize();
      card(gb, o, right, up, size, size * 0.85, tint, 3);
    }
  };
  const nb = p.lod === 0 ? p.branches : Math.ceil(p.branches / 2);
  for (let i = 0; i < nb; i++) {
    const th = ph + (i / nb) * Math.PI * 2 + r.range(-0.3, 0.3), y0 = p.H * r.range(0.5, 0.78), L = p.H * r.range(0.2, 0.34);
    const dir = V(Math.cos(th), 0, Math.sin(th));
    const bx = Math.sin(y0 / p.H * 2.2 + ph) * 0.5 * lean, bz = Math.cos(y0 / p.H * 1.7 + ph) * 0.5 * lean;
    const r0 = trunkRadius(p, y0, th) * 0.5;
    const pts: THREE.Vector3[] = [], rr: number[] = [];
    const seg = p.lod === 0 ? 4 : 2;
    for (let k = 0; k <= seg; k++) { const t = k / seg; pts.push(V(bx + dir.x * L * t, y0 + L * (0.55 * t + 0.1 * Math.sin(t * 3)) , bz + dir.z * L * t)); rr.push(Math.max(0.06, r0 * (1 - 0.8 * t))); }
    if (p.lod === 0) tube(gb, pts, rr, 5, BARK, 0, 0.3);
    const end = pts[pts.length - 1];
    const csz = p.H * (p.lod === 0 ? 0.34 : 0.5);
    if (p.lod === 0) { cluster(pts[2], dir, csz * 0.8, 3); cluster(end, dir.clone().setY(0.5).normalize(), csz, 4); } else cluster(end.clone().sub(V(0, 1, 0)), dir.clone().setY(0.4).normalize(), csz, 4);
    if (p.lod === 0 && i < p.vines) {
      for (let v = 0; v < 2; v++) {
        const o = pts[1 + (v % 2)].clone(), len = r.range(5, 11), vp: THREE.Vector3[] = [], w: number[] = [];
        for (let k = 0; k <= 5; k++) { vp.push(V(o.x + Math.sin(k * 1.1 + i) * 0.15, o.y - len * (k / 5), o.z + Math.cos(k + i) * 0.15)); w.push(0.7); }
        const side = V(Math.cos(th + 1.57), 0, Math.sin(th + 1.57));
        ribbon(gb, vp, w, side, jitter(VINE, r, 0.2), 4);
        ribbon(gb, vp, w, V(Math.cos(th), 0, Math.sin(th)), jitter(VINE, r, 0.2), 4);
      }
    }
  }
  cluster(top, V(0, 1, 0), p.H * (p.lod === 0 ? 0.36 : 0.55), p.lod === 0 ? 5 : 4);
  return gb.build();
}

export function buildHero(): THREE.BufferGeometry {
  const gb = new GB(), r = new RNG(5151);
  const tint: RGB = [0.02, 0.03, 0.04];
  const grow = (o: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const pts = [o.clone()], rr = [rad];
    const bend = V(r.range(-0.2, 0.2), r.range(-0.05, 0.1), r.range(-0.2, 0.2));
    for (let k = 1; k <= 3; k++) { const d = dir.clone().add(bend.clone().multiplyScalar(k * 0.4)).normalize(); pts.push(pts[k - 1].clone().addScaledVector(d, len / 3)); rr.push(Math.max(0.012, rad * (1 - 0.45 * k / 3))); }
    tube(gb, pts, rr, depth > 2 ? 5 : 4, tint, 0, 0.5);
    const end = pts[3];
    if (depth === 0) {
      for (let c = 0; c < 2; c++) {
        const up = dir.clone().add(V(r.range(-0.6, 0.6), r.range(-0.2, 0.5), r.range(-0.6, 0.6))).normalize();
        card(gb, end, new THREE.Vector3().crossVectors(up, V(r.range(-1, 1), 0.3, r.range(-1, 1))).normalize(), up, 1.1, 0.9, [0.03, 0.06, 0.07], 3);
      }
      return;
    }
    const nc = depth > 3 ? 3 : 2 + (r.chance(0.4) ? 1 : 0);
    for (let c = 0; c < nc; c++) {
      const sp = V(r.range(-1, 1), r.range(-0.3, 0.7), r.range(-1, 1)).normalize().multiplyScalar(0.62);
      const nd = dir.clone().add(sp).normalize();
      grow(end.clone().addScaledVector(dir, -len * 0.1 * c), nd, len * r.range(0.66, 0.8), rad * 0.62, depth - 1);
    }
  };
  grow(V(0, -0.6, 0), V(0.35, 1, -0.12).normalize(), 3.4, 0.2, 5);
  return gb.build();
}

export function buildFern(seed: number): THREE.BufferGeometry {
  const gb = new GB(), r = new RNG(seed);
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r.range(-0.2, 0.2), L = r.range(1.1, 1.7), lift = r.range(0.9, 1.5);
    const pts: THREE.Vector3[] = [], w: number[] = [], sd: THREE.Vector3[] = [];
    const dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a));
    for (let k = 0; k <= 4; k++) { const t = k / 4; pts.push(V(dir.x * L * t * 0.9, 0.05 + lift * (t - 0.62 * t * t) * 0.9, dir.z * L * t * 0.9)); w.push(0.62 * Math.sin(Math.PI * Math.pow(t, 0.7)) + 0.1); sd.push(side); }
    ribbon(gb, pts, w, sd, jitter([0.12, 0.3, 0.22], r, 0.15), 2);
  }
  return gb.build();
}
export function buildLeafPlant(seed: number): THREE.BufferGeometry {
  const gb = new GB(), r = new RNG(seed);
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r.range(-0.3, 0.3), L = r.range(1.6, 2.3), lift = r.range(1.2, 1.9);
    const dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a));
    const pts: THREE.Vector3[] = [], w: number[] = [], sd: THREE.Vector3[] = [];
    for (let k = 0; k <= 4; k++) { const t = k / 4; pts.push(V(dir.x * L * t * 0.8, 0.05 + lift * (t - 0.5 * t * t), dir.z * L * t * 0.8)); w.push(1.0 * Math.sin(Math.PI * Math.pow(Math.max(t, 0.04), 0.8)) + 0.05); sd.push(side.clone().applyAxisAngle(dir, Math.sin(t * 2 + i) * 0.35)); }
    ribbon(gb, pts, w, sd, jitter([0.1, 0.27, 0.2], r, 0.15), 1);
  }
  return gb.build();
}

export function buildBoulder(seed: number): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 3);
  g.deleteAttribute("normal"); g.deleteAttribute("uv");
  g = mergeVertices(g, 1e-4);
  const pos = g.getAttribute("position") as THREE.BufferAttribute, r = new RNG(seed);
  const o = [r.range(0, 9), r.range(0, 9), r.range(0, 9)];
  const hn = (x: number, y: number, z: number) => hash01(Math.round(x * 9 + o[0] * 9), Math.round(y * 9 + o[1] * 9), Math.round(z * 9 + o[2] * 9), seed);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const d = 1 + 0.16 * Math.sin(x * 2.1 + o[0]) * Math.cos(z * 1.9 + o[1]) + 0.12 * Math.sin(y * 3.1 + x * 1.3 + o[2]) + 0.03 * (hn(x, y, z) - 0.5);
    pos.setXYZ(i, x * d * (1 + 0.2 * Math.sin(o[0])), y * d * 0.72, z * d * (1 + 0.2 * Math.cos(o[1])));
  }
  g.computeVertexNormals();
  const n = pos.count, v = new Float32Array(n * 4), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { v[i * 4] = 0.5 + 0.3 * (hn(pos.getX(i), 0, pos.getZ(i)) - 0.5); v[i * 4 + 1] = 0.5; v[i * 4 + 2] = 0.5; v[i * 4 + 3] = 5; uv[i * 2] = pos.getX(i); uv[i * 2 + 1] = pos.getZ(i); }
  g.setAttribute("aV", new THREE.BufferAttribute(v, 4)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}
export function buildLog(seed: number): THREE.BufferGeometry {
  const gb = new GB(), r = new RNG(seed), sides = 9, segs = 6;
  const base = gb.count;
  for (let k = 0; k <= segs; k++) {
    const x = k / segs - 0.5;
    for (let s = 0; s <= sides; s++) {
      const th = (s / sides) * Math.PI * 2, rad = 1 + 0.12 * Math.sin(th * 3 + k * 1.7 + seed) + 0.06 * Math.sin(k * 2.3 + th);
      gb.vert(x, Math.cos(th) * rad, Math.sin(th) * rad, 0, Math.cos(th), Math.sin(th), s / sides, k / segs * 3, jitter([0.3, 0.26, 0.23], r, 0.05), 0);
    }
  }
  for (let k = 0; k < segs; k++) for (let s = 0; s < sides; s++) { const a = base + k * (sides + 1) + s; gb.quad(a, a + 1, a + sides + 2, a + sides + 1); }
  for (const [x, nx] of [[-0.5, -1], [0.5, 1]]) {
    const c = gb.vert(x, 0, 0, nx, 0, 0, 0.5, 0.5, [0.2, 0.17, 0.14], 0), b = gb.count;
    for (let s = 0; s <= sides; s++) { const th = (s / sides) * Math.PI * 2; gb.vert(x, Math.cos(th), Math.sin(th), nx, 0, 0, 0.5, 0.5, [0.2, 0.17, 0.14], 0); }
    for (let s = 0; s < sides; s++) nx > 0 ? gb.tri(c, b + s, b + s + 1) : gb.tri(c, b + s + 1, b + s);
  }
  return gb.build();
}

export function instAttr(arr: Float32Array) { return new THREE.InstancedBufferAttribute(arr, 4); }
