// Small and mid-sized cave life: spiders, scorpions, the four-armed blind camo crawler, hands of tar, rats, eyeless fish.
// Needs only three. Every builder returns geometry or a group; the caller supplies materials.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

function bar(a: number[], b: number[], r0: number, r1: number, seg = 5) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, L, seg).translate(0, L / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate(a[0], a[1], a[2]);
}
const blob = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 9, 7).scale(sx, sy, sz).translate(x, y, z);

export function spiderGeometry() {
  const parts: THREE.BufferGeometry[] = [blob(0.2, 0, 0.24, -0.2, 1, 0.85, 1.25), blob(0.12, 0, 0.22, 0.09, 1, 0.75, 1.1), blob(0.03, -0.045, 0.27, 0.2), blob(0.03, 0.045, 0.27, 0.2)];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const a = -0.95 + i * 0.63, c = Math.cos(a), sn = Math.sin(a);
      const k = [s * c * 0.36, 0.42, sn * 0.36 + 0.02], f = [s * c * 0.62, 0, sn * 0.66];
      parts.push(bar([s * 0.08, 0.23, 0.08 - i * 0.04], k, 0.032, 0.022), bar(k, f, 0.022, 0.006));
    }
    parts.push(bar([s * 0.05, 0.19, 0.18], [s * 0.06, 0.08, 0.27], 0.022, 0.006));
  }
  return mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
}

export function scorpionGeometry() {
  const parts: THREE.BufferGeometry[] = [blob(0.16, 0, 0.1, 0, 0.9, 0.5, 1.4)];
  let p = [0, 0.12, -0.2];
  for (let i = 1; i <= 5; i++) { const a = i * 0.55, q = [0, 0.12 + Math.sin(a * 0.75) * 0.34, -0.2 - Math.sin(a) * 0.28]; parts.push(bar(p, q, 0.055 - i * 0.006, 0.05 - i * 0.006), blob(0.052 - i * 0.005, q[0], q[1], q[2])); p = q; }
  parts.push(bar(p, [0, p[1] - 0.09, p[2] + 0.12], 0.025, 0.002));
  for (const s of [-1, 1]) {
    parts.push(bar([s * 0.09, 0.1, 0.16], [s * 0.26, 0.11, 0.3], 0.03, 0.025), bar([s * 0.26, 0.11, 0.3], [s * 0.19, 0.1, 0.46], 0.025, 0.02), blob(0.065, s * 0.18, 0.1, 0.5, 0.7, 0.5, 1.3), bar([s * 0.14, 0.1, 0.52], [s * 0.13, 0.1, 0.66], 0.018, 0.002), bar([s * 0.22, 0.1, 0.52], [s * 0.17, 0.1, 0.66], 0.018, 0.002));
    for (let i = 0; i < 4; i++) { const z = 0.08 - i * 0.08; parts.push(bar([s * 0.1, 0.1, z], [s * 0.26, 0.17, z - i * 0.02], 0.016, 0.012), bar([s * 0.26, 0.17, z - i * 0.02], [s * 0.36, 0, z - i * 0.05], 0.012, 0.004)); }
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()))!;
}

export function ratGeometry() {
  const parts: THREE.BufferGeometry[] = [blob(0.13, 0, 0.12, 0, 0.8, 0.8, 1.5), blob(0.08, 0, 0.15, 0.22, 0.85, 0.85, 1.2), blob(0.035, -0.05, 0.23, 0.2, 1, 1, 0.3), blob(0.035, 0.05, 0.23, 0.2, 1, 1, 0.3), bar([0, 0.1, -0.18], [0.07, 0.04, -0.36], 0.022, 0.012), bar([0.07, 0.04, -0.36], [-0.02, 0.03, -0.55], 0.012, 0.003)];
  for (const x of [-0.07, 0.07]) for (const z of [-0.1, 0.12]) parts.push(bar([x, 0.1, z], [x * 1.3, 0, z + 0.03], 0.022, 0.01));
  return mergeGeometries(parts.map((g) => g.toNonIndexed()))!;
}

export function fishGeometry(kind: "fish" | "shrimp" | "newt") {
  const parts: THREE.BufferGeometry[] = [];
  if (kind === "fish") parts.push(blob(0.07, 0, 0, 0, 0.45, 0.8, 1.9), new THREE.ConeGeometry(0.05, 0.1, 4).rotateX(Math.PI / 2).scale(0.15, 1.2, 1).translate(0, 0, -0.17));
  else if (kind === "shrimp") { for (let i = 0; i < 5; i++) parts.push(blob(0.028 - i * 0.003, 0, -i * i * 0.0025, -i * 0.032)); for (const x of [-1, 1]) parts.push(bar([x * 0.01, 0.01, 0.02], [x * 0.06, 0.05, 0.14], 0.003, 0.001, 3), bar([x * 0.015, -0.01, -0.03], [x * 0.04, -0.045, -0.02], 0.004, 0.002, 3)); }
  else { parts.push(blob(0.035, 0, 0, 0, 0.9, 0.6, 2.6), blob(0.028, 0, 0.004, 0.1, 1, 0.8, 1.2), bar([0, 0, -0.08], [0.02, 0, -0.22], 0.018, 0.003)); for (const x of [-1, 1]) for (const z of [-0.05, 0.05]) parts.push(bar([x * 0.02, 0, z], [x * 0.075, -0.02, z + 0.025], 0.008, 0.003, 4)); }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()))!;
}

export class Crawler {
  readonly g = new THREE.Group();
  private limbs: THREE.Group[] = [];
  private head = new THREE.Group();
  private geos: THREE.BufferGeometry[] = [];
  constructor(skin: THREE.Material) {
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry) => { this.geos.push(geo); const m = new THREE.Mesh(geo, skin); parent.add(m); return m; };
    add(this.g, bar([0, 0.75, -0.7], [0, 1.05, 0.45], 0.13, 0.22, 10)); add(this.g, blob(0.36, 0, 1.06, 0.38, 1.15, 0.95, 1.1)); add(this.g, blob(0.24, 0, 0.76, -0.66, 1.1, 0.9, 1.1)); add(this.g, blob(0.19, 0, 0.9, -0.2, 1, 1, 1.5));
    for (const x of [-1, 1]) for (let i = 0; i < 5; i++) add(this.g, bar([x * 0.06, 1.2 - i * 0.04, 0.55 - i * 0.14], [x * (0.4 - i * 0.025), 0.86 - i * 0.02, 0.5 - i * 0.14], 0.035, 0.018, 5));
    for (let i = 0; i < 14; i++) add(this.g, blob(0.07 + (i % 3) * 0.035, Math.sin(i * 2.4) * 0.27, 1.02 + Math.cos(i * 1.7) * 0.2, -0.1 + Math.sin(i * 1.3) * 0.55));
    for (let i = 0; i < 9; i++) add(this.g, bar([0, 0.92 + i * 0.033, -0.65 + i * 0.13], [0, 1.14 + i * 0.033, -0.72 + i * 0.13], 0.035, 0.003, 5));
    this.head.position.set(0, 1.12, 0.78); this.g.add(this.head);
    add(this.head, blob(0.2, 0, 0, 0.1, 0.85, 0.75, 1.35)); add(this.head, blob(0.13, 0, -0.1, 0.2, 0.9, 0.45, 1.3));
    for (let i = 0; i < 8; i++) add(this.head, bar([-0.09 + i * 0.026, -0.05, 0.34], [-0.09 + i * 0.026, -0.13, 0.36], 0.012, 0.001, 4));
    for (const x of [-0.05, 0.05]) add(this.head, blob(0.03, x, 0.02, 0.36));
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1, front = i < 2 ? 1 : -1;
      const l = new THREE.Group(); l.position.set(side * 0.22, front > 0 ? 1.0 : 0.78, front > 0 ? 0.4 : -0.6);
      const elbow = [side * 0.55, 0.35, front * 0.2], hand = [side * 0.72, -l.position.y + 0.03, front * 0.55];
      add(l, bar([0, 0, 0], elbow, 0.14, 0.065, 8)); add(l, blob(0.095, elbow[0], elbow[1], elbow[2])); add(l, blob(0.1, elbow[0] * 0.4, elbow[1] * 0.4, elbow[2] * 0.4, 1, 1.4, 1)); add(l, bar(elbow, hand, 0.075, 0.042, 8)); add(l, blob(0.07, hand[0], hand[1] + 0.02, hand[2], 1.2, 0.6, 1.2));
      for (let f = -1; f <= 1; f++) add(l, bar(hand, [hand[0] + side * 0.08 + f * 0.07, hand[1] - 0.02, hand[2] + 0.2], 0.022, 0.003, 4));
      this.g.add(l); this.limbs.push(l);
    }
  }
  animate(time: number, moving: number) {
    this.limbs.forEach((l, i) => { const ph = time * (3 + moving * 7) + (i === 0 || i === 3 ? 0 : Math.PI); l.rotation.x = Math.sin(ph) * 0.45 * moving; l.position.y = (i < 2 ? 1 : 0.78) + Math.max(0, Math.cos(ph)) * 0.12 * moving; });
    this.head.rotation.y = Math.sin(time * 1.7) * 0.7 * (1 - moving * 0.6); this.head.rotation.x = Math.sin(time * 6.3) * 0.07;
  }
  dispose() { for (const g of this.geos) g.dispose(); }
}

export class TarHands {
  readonly g = new THREE.Group();
  private arms: THREE.Group[] = [];
  private geo: THREE.BufferGeometry;
  private rise = 0;
  constructor(tar: THREE.Material, count = 6) {
    const parts: THREE.BufferGeometry[] = [bar([0, -0.3, 0], [0.04, 0.5, 0], 0.085, 0.055, 8), bar([0.04, 0.5, 0], [0, 1.0, 0.14], 0.055, 0.04, 8), blob(0.07, 0, 1.06, 0.16, 1, 1.2, 0.5)];
    for (let i = 0; i < 4; i++) { const x = -0.048 + i * 0.032; parts.push(bar([x, 1.11, 0.16], [x * 1.9, 1.22, 0.21], 0.017, 0.013), bar([x * 1.9, 1.22, 0.21], [x * 2.1, 1.24, 0.3], 0.013, 0.006)); }
    parts.push(bar([0.05, 1.03, 0.16], [0.14, 1.09, 0.22], 0.022, 0.015), bar([0.14, 1.09, 0.22], [0.15, 1.15, 0.29], 0.015, 0.007));
    this.geo = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
    for (let i = 0; i < count; i++) {
      const a = new THREE.Group(); a.add(new THREE.Mesh(this.geo, tar));
      const an = i * 2.4, q = 0.4 + (i % 3) * 0.45; a.position.set(Math.cos(an) * q, -1.4, Math.sin(an) * q); this.arms.push(a); this.g.add(a);
    }
  }
  update(dt: number, time: number, want: number, target: THREE.Vector3) {
    this.rise += (want - this.rise) * Math.min(1, dt * 1.5);
    this.arms.forEach((a, i) => {
      a.position.y = -1.4 + this.rise * (1.3 + 0.2 * Math.sin(time * 2 + i));
      a.rotation.order = "YXZ";
      a.rotation.y = Math.atan2(target.x - this.g.position.x - a.position.x, target.z - this.g.position.z - a.position.z) + Math.sin(time + i) * 0.3;
      a.rotation.x = 0.25 + this.rise * 0.3 + Math.sin(time * 1.6 + i * 2) * 0.18;
    });
    this.g.visible = this.rise > 0.02;
  }
  dispose() { this.geo.dispose(); }
}
