// Wranglers (Entity 75): serpents as thick as a train with humanoid heads and white eyes. Male: a huge fixed smile. Female: pincers.
// Wiki: https://backrooms-wiki.wikidot.com/entity-75 (Stretchsterz, CC BY-SA 3.0). Needs only three; give it any material that supports instancing.
import * as THREE from "three";

type V3 = [number, number, number];
const SIDES = 20;

function spike(a: V3, b: V3, c: V3, r: number) {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b), new THREE.Vector3(...c));
  const g = new THREE.TubeGeometry(curve, 10, r, 7, false), p = g.getAttribute("position"), at = new THREE.Vector3();
  for (let i = 0; i <= 10; i++) {
    curve.getPointAt(i / 10, at);
    for (let j = 0; j <= 7; j++) { const n = i * 8 + j, k = 1 - i / 10; p.setXYZ(n, at.x + (p.getX(n) - at.x) * k, at.y + (p.getY(n) - at.y) * k, at.z + (p.getZ(n) - at.z) * k); }
  }
  return g;
}

function jawShell(R: number, up: 1 | -1) {
  const N = 22, M = 18, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, snout = 1 - Math.pow(t, 4) * 0.8;
    const w = R * (0.95 + 0.3 * Math.sin(Math.min(1, t * 1.7) * Math.PI) - 0.55 * t) * snout;
    const h = R * (up > 0 ? 0.8 - 0.45 * t + 0.22 * Math.exp(-((t - 0.38) ** 2) / 0.008) : 0.42 - 0.2 * t) * snout;
    for (let j = 0; j <= M; j++) {
      const outer = j <= 12, a = outer ? (j / 12) * Math.PI : Math.PI * (1 - (j - 12) / (M - 12));
      const scale = outer && j > 1 && j < 11 ? 1 + 0.045 * Math.sin(i * 2.3) * Math.sin(j * 2.1) : 1;
      pos.push(Math.cos(a) * w * scale, up * Math.sin(a) * (outer ? h : R * 0.08) * scale, t * R * 2.7);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const a = i * (M + 1) + j, b = a + M + 1;
    if (up > 0) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export class Wrangler {
  readonly root = new THREE.Group();
  readonly head = new THREE.Group();
  private lower = new THREE.Group();
  private body: THREE.Mesh;
  private rings: THREE.Vector3[] = [];
  private count = 0;
  private curve: THREE.CatmullRomCurve3 | null = null;
  private len = 0;
  s = 0; speed = 6; active = false;
  private disposables: { dispose(): void }[] = [];
  constructor(skin: THREE.Material, readonly female = false, readonly radius = female ? 1.3 : 2.3, private segments = 90) {
    const R = radius;
    const keep = <T extends { dispose(): void }>(x: T) => (this.disposables.push(x), x);
    const geo = keep(new THREE.BufferGeometry()), idx: number[] = [];
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(segments * (SIDES + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(segments * (SIDES + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < segments - 1; i++) for (let j = 0; j < SIDES; j++) { const a = i * (SIDES + 1) + j, b = a + SIDES + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    geo.setIndex(idx); geo.setDrawRange(0, 0);
    for (let i = 0; i < segments; i++) this.rings.push(new THREE.Vector3());
    this.body = new THREE.Mesh(geo, skin); this.body.frustumCulled = false;
    this.root.add(this.body);

    const bone = keep(new THREE.MeshBasicMaterial({ color: 0x77705c }));
    const maw = keep(new THREE.MeshBasicMaterial({ color: 0x120202, side: THREE.DoubleSide }));
    const eyes = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
    const put = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) => { keep(g); const o = new THREE.Mesh(g, m); parent.add(o); return o; };
    const upper = new THREE.Group(); upper.rotation.x = -0.12;
    this.lower.position.y = -R * 0.12;
    put(upper, jawShell(R, 1), skin); put(this.lower, jawShell(R, -1), skin);
    put(upper, new THREE.PlaneGeometry(R * 1.3, R * 2.2).rotateX(Math.PI / 2).translate(0, -R * 0.09, R * 1.2), maw);
    put(this.lower, new THREE.PlaneGeometry(R * 1.3, R * 2.2).rotateX(Math.PI / 2).translate(0, R * 0.09, R * 1.2), maw);
    put(this.head, new THREE.SphereGeometry(R * 1.02, 24, 16).scale(1, 0.8, 1), skin);
    for (const x of [-1, 1]) {
      const eye = put(upper, new THREE.SphereGeometry(R * 0.13, 12, 8).scale(1.5, 0.5, 1), eyes);
      eye.position.set(x * R * 0.74, R * 0.5, R * 1.12); eye.rotation.set(0, x * 0.75, x * 0.35);
      put(upper, spike([x * R * 0.3, R * 0.75, R * 1.55], [x * R * 0.95, R * 0.95, R * 0.9], [x * R * 1.35, R * 1.25, R * 0.1], R * 0.17), skin);
      put(this.head, spike([x * R * 0.55, R * 0.55, R * 0.2], [x * R * 1.1, R * 1.4, -R * 0.6], [x * R * 1.0, R * 1.5, -R * 2.1], R * 0.2), skin);
      for (let i = 0; i < 4; i++) put(this.head, spike([x * R * 0.85, R * (0.3 - i * 0.25), 0], [x * R * 1.5, R * (0.45 - i * 0.35), -R * 0.5], [x * R * 1.6, R * (0.4 - i * 0.45), -R * 1.4], R * 0.09), skin);
      put(upper, spike([x * R * 0.34, -R * 0.02, R * 2.3], [x * R * 0.46, -R * 0.55, R * 2.42], [x * R * 0.36, -R * 0.95, R * 2.15], R * 0.1), bone);
      for (let i = 0; i < (female ? 7 : 13); i++) {
        const t = 0.2 + (i / (female ? 7 : 13)) * 0.72, z = t * R * 2.7, w = x * R * (0.95 + 0.3 * Math.sin(Math.min(1, t * 1.7) * Math.PI) - 0.55 * t) * (1 - t ** 4 * 0.8) * 0.93;
        const l = R * (0.22 + 0.2 * ((i * 7) % 3) / 2);
        put(upper, spike([w, 0, z], [w * 1.04, -l * 0.6, z], [w * 0.95, -l, z - l * 0.3], R * 0.055), bone);
        put(this.lower, spike([w * 0.9, 0, z + R * 0.09], [w * 0.95, l * 0.5, z + R * 0.09], [w * 0.86, l * 0.8, z], R * 0.045), bone);
      }
      if (female) put(this.head, spike([x * R * 0.8, -R * 0.5, R * 0.5], [x * R * 2.1, -R * 0.7, R * 2.2], [x * R * 0.25, -R * 0.45, R * 3.3], R * 0.2), bone);
    }
    this.head.add(upper, this.lower);
    this.head.visible = false;
    this.root.add(this.head);
  }
  start(points: THREE.Vector3[], speed: number) {
    this.curve = new THREE.CatmullRomCurve3(points); this.len = this.curve.getLength();
    this.s = 0; this.speed = speed; this.active = true; this.head.visible = true;
  }
  stop() { this.active = false; this.head.visible = false; this.count = 0; this.body.geometry.setDrawRange(0, 0); }
  get headPosition() { return this.head.position; }
  distanceTo(p: THREE.Vector3) {
    if (!this.active) return 1e9;
    let best = this.head.position.distanceTo(p) - this.radius * 1.15;
    for (let i = 0; i < this.count; i += 2) best = Math.min(best, this.rings[i].distanceTo(p) - this.radius);
    return best;
  }
  update(dt: number, time: number) {
    if (!this.active || !this.curve) return;
    this.s += this.speed * dt;
    const R = this.radius, gap = R * 0.62, geo = this.body.geometry;
    const pos = geo.getAttribute("position") as THREE.BufferAttribute, nrm = geo.getAttribute("normal") as THREE.BufferAttribute;
    const c = new THREE.Vector3(), tan = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    let n = 0;
    for (let i = 0; i < this.segments; i++) {
      const s = this.s - i * gap;
      if (s < 0) break;
      if (s > this.len) continue;
      const u = s / this.len;
      this.curve.getPointAt(u, c); this.curve.getTangentAt(u, tan);
      side.crossVectors(Y, tan).normalize(); up.crossVectors(tan, side);
      const still = Math.min(1, i / 6);
      c.addScaledVector(side, Math.sin(s * 0.22 - time * 2.6) * R * 0.55 * still); c.y += Math.cos(s * 0.17 - time * 2) * R * 0.22 * still;
      this.rings[n].copy(c);
      const neck = 0.78 + 0.22 * Math.min(1, i / 9), k = R * neck * (1 - Math.pow(i / this.segments, 2.5) * 0.93);
      const plate = i % 2 ? 1 : 0.93;
      for (let j = 0; j <= SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
        const ridge = j === SIDES / 4 ? (i % 2 ? 1.55 : 1.05) : 1;
        const q = k * plate * ridge;
        const v = n * (SIDES + 1) + j;
        pos.setXYZ(v, c.x + side.x * x * q * 1.08 + up.x * y * q * 0.92, c.y + side.y * x * q * 1.08 + up.y * y * q * 0.92, c.z + side.z * x * q * 1.08 + up.z * y * q * 0.92);
        nrm.setXYZ(v, side.x * x + up.x * y, side.y * x + up.y * y, side.z * x + up.z * y);
      }
      n++;
    }
    this.count = n;
    geo.setDrawRange(0, Math.max(0, n - 1) * SIDES * 6); pos.needsUpdate = true; nrm.needsUpdate = true;
    const hu = Math.min(1, this.s / this.len);
    this.curve.getPointAt(hu, this.head.position);
    this.head.lookAt(this.curve.getTangentAt(Math.min(0.999, hu)).add(this.head.position));
    this.head.rotateZ(Math.sin(time * 1.4) * 0.14);
    this.lower.rotation.x = 0.28 + 0.2 * Math.max(0, Math.sin(time * 2.1));
    this.head.visible = this.s < this.len;
    if (this.s - this.segments * gap > this.len) this.stop();
  }
  watch(p: THREE.Vector3) { if (this.head.visible) this.head.lookAt(p); }
  dispose() { for (const d of this.disposables) d.dispose(); }
}
