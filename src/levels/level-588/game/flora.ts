// Lavender ground plants (instanced 3D shapes, streamed one chunk per frame) and pink-violet trees.
import * as THREE from "three";
import { RNG, hash32, hash01, vnoise } from "./core";
import { Geo, M, rgb } from "./props";
import type { RGB } from "./props";
import type { World } from "./world";

const sph = (r: number, w = 7, h = 5) => new THREE.SphereGeometry(r, w, h);
const cyl = (rt: number, rb: number, h: number, seg = 5) => new THREE.CylinderGeometry(rt, rb, h, seg);
const STEM: RGB = rgb(0x8d7fa6), STEM_D: RGB = rgb(0x6d6089);
const LAV: RGB[] = [rgb(0xb79af0), rgb(0xa98be6), rgb(0xc7aef7), rgb(0x9f86df), rgb(0xd2bcfa)];

export function buildPlantProtos(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const r = new RNG(5881);
  { const g = new Geo();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.28 + r.range(-0.3, 0.3), d = r.range(0.01, 0.05), h = r.range(0.18, 0.3), tilt = r.range(0.1, 0.4);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      g.add(cyl(0.003, 0.0055, h, 3), M(x + Math.cos(a) * h * 0.2, h / 2, z + Math.sin(a) * h * 0.2, -a, 1, 1, 1, 0, -tilt), STEM);
      for (let k = 0; k < 2; k++) { const hh = h * (0.78 + k * 0.14); g.add(sph(0.018 - k * 0.004, 5, 3), M(x + Math.cos(a) * hh * (0.2 + 0.25 * tilt), hh, z + Math.sin(a) * hh * (0.2 + 0.25 * tilt), 0, 1, 2, 1), LAV[(i + k) % 5]); }
    }
    out.push(g.build()!); }
  { const g = new Geo();
    g.add(sph(0.11, 8, 5), M(0, 0.04, 0, 0, 1, 0.55, 1), rgb(0x9d86d6));
    for (let i = 0; i < 6; i++) { const a = r.range(0, 6.28), e = r.range(0.3, 1.2); g.add(sph(0.034, 5, 3), M(Math.cos(a) * Math.cos(e) * 0.095, 0.04 + Math.sin(e) * 0.07, Math.sin(a) * Math.cos(e) * 0.095, 0, 1, 0.8, 1), LAV[i % 5]); }
    out.push(g.build()!); }
  { const g = new Geo();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28 + r.range(-0.2, 0.2), pitch = r.range(0.5, 1.0);
      g.add(sph(1, 5, 3), M(Math.cos(a) * 0.05, 0.03 + pitch * 0.03, Math.sin(a) * 0.05, -a, 0.075, 0.014, 0.024, 0, pitch), i % 2 ? rgb(0xa58fe0) : rgb(0xb9a3ee)); }
    out.push(g.build()!); }
  { const g = new Geo();
    for (let i = 0; i < 4; i++) { const a = r.range(0, 6.28), d = r.range(0.0, 0.07), h = r.range(0.08, 0.2);
      g.add(cyl(0.0035, 0.005, h, 3), M(Math.cos(a) * d, h / 2, Math.sin(a) * d), STEM);
      g.add(sph(0.032 + r.range(0, 0.012), 6, 4), M(Math.cos(a) * d, h + 0.01, Math.sin(a) * d), LAV[i % 5]); }
    out.push(g.build()!); }
  { const g = new Geo();
    g.add(cyl(0.004, 0.007, 0.16, 3), M(0, 0.08, 0), STEM_D);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28, e = 0.6 + (i % 2) * 0.35, L = 0.075;
      g.add(cyl(0.0024, 0.003, L, 3), M(Math.cos(a) * L * 0.5 * Math.sin(e), 0.16 + L * 0.5 * Math.cos(e) * 0.7, Math.sin(a) * L * 0.5 * Math.sin(e), -a, 1, 1, 1, 0, -e * 0.9), STEM);
      g.add(sph(0.016, 5, 3), M(Math.cos(a) * L * Math.sin(e), 0.16 + L * Math.cos(e) * 0.7, Math.sin(a) * L * Math.sin(e)), LAV[i % 5]); }
    out.push(g.build()!); }
  { const g = new Geo();
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 4 + ring; i++) {
      const n = 4 + ring, a = (i / n) * 6.28 + ring * 0.4, rr = 0.03 + ring * 0.025, pitch = 0.3 + (2 - ring) * 0.45;
      g.add(sph(1, 4, 3), M(Math.cos(a) * rr, 0.03 + (2 - ring) * 0.025, Math.sin(a) * rr, -a, 0.05 - ring * 0.008, 0.013, 0.032 - ring * 0.004, 0, pitch), ring === 2 ? rgb(0xc9b2f8) : ring === 1 ? rgb(0xad94ea) : rgb(0x9a82d8)); }
    out.push(g.build()!); }
  return out;
}

const CELL = 32;
interface Chunk { key: string; meshes: THREE.InstancedMesh[]; n: number }
export class Plants {
  private chunks = new Map<string, Chunk>();
  private rng = new RNG(1);
  radius = 56;
  count = 0;
  constructor(private scene: THREE.Scene, private world: World, private protos: THREE.BufferGeometry[], private mat: THREE.Material) {}
  step(px: number, pz: number, all = false): boolean {
    const pcx = Math.floor(px / CELL), pcz = Math.floor(pz / CELL);
    const R = Math.ceil(this.radius / CELL) + 1;
    const want: [number, number, number][] = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const cx = pcx + dx, cz = pcz + dz;
      const d = Math.hypot((cx + 0.5) * CELL - px, (cz + 0.5) * CELL - pz);
      if (d < this.radius + CELL * 0.5) want.push([cx, cz, d]);
    }
    want.sort((a, b) => a[2] - b[2]);
    for (const [cx, cz] of want) {
      const key = cx + "," + cz;
      if (this.chunks.has(key)) continue;
      this.chunks.set(key, this.build(cx, cz, key));
      return true;
    }
    for (const [k, c] of this.chunks) {
      const [cx, cz] = k.split(",").map(Number);
      if (Math.hypot((cx + 0.5) * CELL - px, (cz + 0.5) * CELL - pz) > this.radius + CELL * 2.2) { this.drop(c); this.chunks.delete(k); return true; }
    }
    void all;
    return false;
  }
  private build(cx: number, cz: number, key: string): Chunk {
    const w = this.world, rng = this.rng;
    const sp = 0.82;
    const per: THREE.Matrix4[][] = this.protos.map(() => []);
    const cols: THREE.Color[][] = this.protos.map(() => []);
    const x0 = cx * CELL, z0 = cz * CELL;
    const n = Math.floor(CELL / sp);
    let total = 0;
    const col = new THREE.Color();
    for (let j = 0; j < n && total < 520; j++) for (let i = 0; i < n && total < 520; i++) {
      const h1 = hash01(w.seed, cx * 1000 + i, cz * 1000 + j, 1), h2 = hash01(w.seed, cx * 1000 + i, cz * 1000 + j, 2);
      const x = x0 + (i + h1) * sp, z = z0 + (j + h2) * sp;
      const d = w.plantDensity(x, z);
      if (d < 0.05 || hash01(w.seed, cx * 1000 + i, cz * 1000 + j, 3) > d * 0.95) continue;
      if (w.blocked(x, z, 0.2) || w.inPoolCourt(x, z)) continue;
      const y = w.heightAt(x, z);
      if (y < -0.2) continue;
      rng["s"] = hash32(w.seed, cx * 1000 + i, cz * 1000 + j, 4);
      const region = vnoise(x * 0.07, z * 0.07, 33);
      const primary = Math.floor(region * this.protos.length * 0.999);
      const k = rng.next() < 0.62 ? primary : rng.int(0, this.protos.length - 1);
      const s = rng.range(0.8, 1.45);
      per[k].push(M(x, y - 0.01, z, rng.range(0, 6.28), s, s * rng.range(0.85, 1.25), s));
      col.setHSL(0.74 + rng.range(-0.035, 0.035), rng.range(0.35, 0.6), rng.range(0.62, 0.8));
      cols[k].push(col.clone());
      total++;
    }
    const meshes: THREE.InstancedMesh[] = [];
    per.forEach((arr, k) => {
      if (!arr.length) return;
      const im = new THREE.InstancedMesh(this.protos[k], this.mat, arr.length);
      arr.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, cols[k][i]); });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      im.receiveShadow = true;
      this.scene.add(im); meshes.push(im);
    });
    this.count += total;
    return { key, meshes, n: total };
  }
  private drop(c: Chunk) { this.count -= c.n; for (const m of c.meshes) { this.scene.remove(m); m.dispose(); } }
  dispose() { for (const c of this.chunks.values()) this.drop(c); this.chunks.clear(); }
}

function tubeGeo(pts: THREE.Vector3[], radii: number[], seg = 8): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pts.length; i++) {
    const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize();
    const ref = Math.abs(t.dot(up)) > 0.95 ? new THREE.Vector3(1, 0, 0) : up;
    const n1 = new THREE.Vector3().crossVectors(t, ref).normalize(), n2 = new THREE.Vector3().crossVectors(t, n1).normalize();
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2, nx = n1.x * Math.cos(a) + n2.x * Math.sin(a), ny = n1.y * Math.cos(a) + n2.y * Math.sin(a), nz = n1.z * Math.cos(a) + n2.z * Math.sin(a);
      pos.push(pts[i].x + nx * radii[i], pts[i].y + ny * radii[i], pts[i].z + nz * radii[i]); nor.push(nx, ny, nz);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) {
    const a = i * seg + k, b = i * seg + ((k + 1) % seg), c = a + seg, d = b + seg;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  const p = g.attributes.position, n = g.attributes.normal;
  const A = new THREE.Vector3().fromBufferAttribute(p, idx[0]), B = new THREE.Vector3().fromBufferAttribute(p, idx[1]), C = new THREE.Vector3().fromBufferAttribute(p, idx[2]);
  const fn = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A));
  if (fn.dot(new THREE.Vector3().fromBufferAttribute(n, idx[0])) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); }
  return g;
}
function frond(len: number, wid: number, droop: number): THREE.BufferGeometry {
  const rows = 22, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const s = i / rows;
    const cx = s * len, cy = Math.sin(s * 1.4) * len * 0.22 - droop * s * s * len * 0.6;
    const notch = i % 2 ? 0.62 : 1.0;
    const w = wid * Math.sin(Math.PI * Math.pow(s, 0.75)) * notch + 0.01 + 0.12 * Math.max(0, 1 - s * 4);
    const th = 0.028 * (1 - s * 0.6);
    const ring: [number, number, number, number, number, number][] = [
      [cx, cy + th, 0, 0, 1, 0], [cx, cy, w, 0, 0.2, 1], [cx, cy - th, 0, 0, -1, 0], [cx, cy, -w, 0, 0.2, -1],
    ];
    for (const r of ring) { pos.push(r[0], r[1], r[2]); const l = Math.hypot(r[3], r[4], r[5]); nor.push(r[3] / l, r[4] / l, r[5] / l); }
  }
  for (let i = 0; i < rows; i++) for (let k = 0; k < 4; k++) {
    const a = i * 4 + k, b = i * 4 + ((k + 1) % 4), c = a + 4, d = b + 4;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  const p = g.attributes.position;
  const A = new THREE.Vector3().fromBufferAttribute(p, idx[0]), B = new THREE.Vector3().fromBufferAttribute(p, idx[1]), C = new THREE.Vector3().fromBufferAttribute(p, idx[2]);
  const fn = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A));
  const nn = new THREE.Vector3(nor[0], nor[1], nor[2]);
  if (fn.dot(nn) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); }
  return g;
}

export function buildTree(kind: number, seed: number, height: number): THREE.BufferGeometry {
  const r = new RNG(seed), g = new Geo();
  const trunkCol = rgb(kind ? 0xd79ab2 : 0x9b6d8d);
  const lean = r.range(-0.9, 0.9), leanA = r.range(0, 6.28);
  const pts: THREE.Vector3[] = [], radii: number[] = [];
  const H = height * (kind ? 0.8 : 0.62);
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, bend = (kind ? 2.2 : 1.1) * t * t * lean;
    pts.push(new THREE.Vector3(Math.cos(leanA) * bend, t * H - 0.8, Math.sin(leanA) * bend));
    radii.push((kind ? 0.2 : 0.42) * (1 - 0.55 * t) * (1 + 0.8 * Math.pow(1 - t, 6)));
  }
  g.add(tubeGeo(pts, radii, 9), null, trunkCol);
  const top = pts[pts.length - 1];
  if (kind === 0) {
    const n = 22, R = 3.9 * (height / 11);
    for (let i = 0; i < n; i++) {
      const a = r.range(0, 6.28), e = r.range(-0.2, 1.0), d = r.range(0.3, 1) * R;
      const cx = top.x + Math.cos(a) * Math.cos(e) * d, cy = top.y + 0.9 * R * 0.7 + Math.sin(e) * d * 0.85, cz = top.z + Math.sin(a) * Math.cos(e) * d;
      const rad = r.range(1.1, 2.0) * (height / 11);
      const end = new THREE.Vector3(cx, cy, cz), mid = top.clone().lerp(end, 0.5);
      mid.y -= 0.25;
      g.add(tubeGeo([top.clone().setY(top.y - 0.4), mid, end], [0.17, 0.11, 0.05], 6), null, trunkCol);
      const geo = new THREE.IcosahedronGeometry(rad, 2);
      const pa = geo.attributes.position;
      const base = new THREE.Color().setHSL(r.range(0.84, 0.97), r.range(0.45, 0.65), r.range(0.58, 0.7));
      const cols = new Float32Array(pa.count * 3);
      const ph = r.range(0, 9);
      for (let v = 0; v < pa.count; v++) {
        const x = pa.getX(v), y = pa.getY(v), z = pa.getZ(v), l = Math.hypot(x, y, z);
        const dn = 1 + 0.2 * (Math.sin(3.1 * x / rad * 2 + ph) + Math.sin(2.7 * y / rad * 2 + 1.9 * x / rad) + Math.sin(3.7 * z / rad * 2 + 2.3 * y / rad)) / 3;
        pa.setXYZ(v, (x / l) * rad * dn * 1.1, (y / l) * rad * dn * 0.85, (z / l) * rad * dn * 1.1);
        const shade = 0.78 + 0.3 * ((y / l) * 0.5 + 0.5);
        cols[v * 3] = base.r * shade; cols[v * 3 + 1] = base.g * shade * 0.95; cols[v * 3 + 2] = base.b * shade;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      g.add(geo, M(cx, cy, cz), WHITE_MARK, false);
      const part = g.parts[g.parts.length - 1], cc = part.attributes.color as THREE.BufferAttribute;
      const baseCols = cols;
      for (let q = 0; q < cc.count; q++) cc.setXYZ(q, baseCols[q * 3 % baseCols.length], baseCols[(q * 3 + 1) % baseCols.length], baseCols[(q * 3 + 2) % baseCols.length]);
    }
  } else {
    g.add(new THREE.SphereGeometry(0.3, 12, 8), M(top.x, top.y - 0.1, top.z), trunkCol);
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + r.range(-0.2, 0.2), len = r.range(3.0, 4.1), dr = r.range(0.4, 1.0);
      const col = i % 2 ? rgb(0xf08cc2) : rgb(0xe07bd0);
      g.add(frond(len, 0.5, dr), M(top.x, top.y - 0.1, top.z, -a, 1, 1, 1, 0, 0.45 + r.range(-0.15, 0.2)), col);
    }
    for (let i = 0; i < 4; i++) g.add(new THREE.SphereGeometry(0.2, 8, 6), M(top.x + r.range(-0.2, 0.2), top.y - 0.4, top.z + r.range(-0.2, 0.2)), rgb(0xb06a98));
  }
  return g.build()!;
}
const WHITE_MARK: RGB = [1, 1, 1];
