import { makeHound, lamp } from "../../../shared/entities/creature-models";
import * as THREE from "three";

/** Smooth lofted tube along a Catmull-Rom path with an elliptical, varying cross-section. */
export function loft(points: [number, number, number][], radius: (t: number) => number, ring = 10, steps = 18, flat = 1): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "centripetal");
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const ref = new THREE.Vector3(0, 1, 0);
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const p = curve.getPoint(t), tan = curve.getTangent(t).normalize();
    const r0 = Math.abs(tan.dot(ref)) > 0.95 ? new THREE.Vector3(1, 0, 0) : ref;
    const u = new THREE.Vector3().crossVectors(tan, r0).normalize();
    const v = new THREE.Vector3().crossVectors(tan, u).normalize();
    const r = Math.max(0.0015, radius(t));
    for (let k = 0; k <= ring; k++) {
      const a = (k / ring) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const n = u.clone().multiplyScalar(c / flat).add(v.clone().multiplyScalar(sn)).normalize();
      const q = p.clone().add(u.clone().multiplyScalar(c * r * flat)).add(v.clone().multiplyScalar(sn * r));
      pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z);
    }
  }
  for (let s = 0; s < steps; s++) for (let k = 0; k < ring; k++) {
    const a = s * (ring + 1) + k, b = a + 1, c = a + ring + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
const taper = (mid: number, ends = 0.25) => (t: number) => mid * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, ends + (1 - 2 * ends) * t))), 0.55);

export interface Creature { group: THREE.Group; limbs: THREE.Group[]; head: THREE.Object3D; dispose(): void; light?(x: number, z: number): void; }

function skin(color = 0x0b0c0e) { return new THREE.MeshBasicMaterial({ color, fog: true }); }

function limb(parts: [number, number, number][][], radii: number[], mat: THREE.Material, geos: THREE.BufferGeometry[], origin: [number, number, number]): THREE.Group {
  const g = new THREE.Group();
  g.position.set(...origin);
  parts.forEach((pts, i) => {
    const rel = pts.map((p) => [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]] as [number, number, number]);
    const geo = loft(rel, taper(radii[i], 0.12), 8, 10);
    geos.push(geo);
    g.add(new THREE.Mesh(geo, mat));
  });
  return g;
}

export function buildHound(glow = 0.45): Creature {
  const u = lamp(), h = makeHound(u);
  u.value = glow; u.fk.value = 0.012; u.rim.value = 1; h.g.traverse((o) => { o.frustumCulled = false; });
  return {
    group: h.g, limbs: h.legs, head: new THREE.Object3D(),
    light: (x: number, z: number) => u.pos.set(x, 2.4, z),
    dispose() { h.g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); },
  };
}

export function buildWorker(): Creature {
  const mat = skin(0x0a0b0d);
  const geos: THREE.BufferGeometry[] = [];
  const group = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, parent: THREE.Object3D = group) => { geos.push(geo); parent.add(new THREE.Mesh(geo, mat)); };
  add(loft([[0, 0.95, 0], [0, 1.2, 0.0], [0, 1.45, 0.01], [0, 1.58, 0.0]], (t) => 0.15 + 0.06 * Math.sin(Math.PI * t * 0.9), 12, 12, 1.2));
  add(loft([[0, 1.55, 0], [0, 1.62, 0.0], [0, 1.67, 0.0]], taper(0.06, 0.05), 8, 4));
  const head = new THREE.Group(); head.position.set(0, 1.76, 0); group.add(head);
  add(loft([[0, -0.1, 0], [0, 0.0, 0], [0, 0.11, 0]], (t) => 0.095 * Math.sin(Math.PI * (0.1 + 0.8 * t)) + 0.01, 10, 8, 0.9), head);
  const limbs: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const arm = limb([[[sx * 0.2, 1.5, 0], [sx * 0.27, 1.22, 0.02]], [[sx * 0.27, 1.22, 0.02], [sx * 0.25, 1.0, 0.12], [sx * 0.22, 0.88, 0.2]]], [0.04, 0.032], mat, geos, [sx * 0.2, 1.5, 0]);
    limbs.push(arm); group.add(arm);
    const leg = limb([[[sx * 0.09, 0.95, 0], [sx * 0.1, 0.5, 0.01]], [[sx * 0.1, 0.5, 0.01], [sx * 0.1, 0.05, 0.0]]], [0.075, 0.05], mat, geos, [sx * 0.09, 0.95, 0]);
    limbs.push(leg); group.add(leg);
  }
  return { group, limbs, head, dispose() { geos.forEach((g) => g.dispose()); mat.dispose(); } };
}
