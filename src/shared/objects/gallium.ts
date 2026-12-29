import * as THREE from "three";

/** The orange gallium patch: a rare way into Level 16 (this game's placement, not canon). One roll per region, fixed by the seed. */
export class Gallium {
  near = false;
  private spots = new Map<string, [number, number] | null>();
  private mesh: THREE.Mesh;
  constructor(scene: THREE.Scene, private seed: number, private chance: number) {
    const geo = new THREE.CircleGeometry(0.6, 40); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position as THREE.BufferAttribute, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)), k = i ? 0.75 + 0.18 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 7) : 0;
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
      col.set(i ? [0.62, 0.22, 0.02] : [1, 0.66, 0.22], i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.mesh.visible = false; scene.add(this.mesh);
  }
  private roll(key: string) {
    let h = this.seed ^ 0x6a11;
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x5bd1e995);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  }
  update(t: number, px: number, pz: number, key: string | null, floor: (x: number, z: number) => number, collide: (x: number, z: number, nx: number, nz: number) => [number, number]): boolean {
    this.near = false; this.mesh.visible = false;
    if (key === null || this.roll(key) >= this.chance) return false;
    let s = this.spots.get(key), fresh = false;
    if (s === undefined) {
      let best = 0; s = null;
      for (let d = 0; d < 8; d++) {
        let x = px, z = pz;
        for (let n = 0; n < 40; n++) { const [nx, nz] = collide(x, z, x + Math.cos(d * 0.785) * 0.25, z + Math.sin(d * 0.785) * 0.25); if (Math.hypot(nx - x, nz - z) < 0.2) break; x = nx; z = nz; }
        const len = Math.hypot(x - px, z - pz); if (len > best && len > 3) { best = len; s = [x, z]; }
      }
      if (!s) return false;
      this.spots.set(key, s); fresh = true;
    }
    if (!s) return false;
    this.mesh.visible = true; this.mesh.position.set(s[0], floor(s[0], s[1]) + 0.015, s[1]);
    this.mesh.scale.set(1 + 0.04 * Math.sin(t * 1.7), 1, 1 + 0.04 * Math.cos(t * 2.3));
    this.near = Math.hypot(s[0] - px, s[1] - pz) < 1.3;
    return fresh;
  }
}
