// Scenery built from the reference pictures: a thick lavender meadow, pink clouds,
// the great arch at the border zone, and a bed left on the shore.
import * as THREE from "three";
import { RNG, hash01 } from "./core";
import type { World } from "./world";

const STEP = 0.55, RADIUS = 26, MAX = 6000;

export class Scenery {
  private group = new THREE.Group();
  private clouds = new THREE.Group();
  private grass: THREE.InstancedMesh;
  private owned: { dispose(): void }[] = [];
  private lx = Infinity; private lz = Infinity;

  constructor(private scene: THREE.Scene, private world: World) {
    this.grass = this.buildGrass();
    this.buildClouds();
    this.buildShore();
    scene.add(this.group, this.clouds, this.grass);
  }

  private own<T extends { dispose(): void }>(x: T): T { this.owned.push(x); return x; }

  private buildGrass() {
    const r = new RNG(5882), pos: number[] = [], col: number[] = [];
    const base = new THREE.Color(0x9a6a9c), tip = new THREE.Color(0xe7b0d8);
    for (let i = 0; i < 12; i++) {
      const a = r.range(0, 6.28), d = r.range(0, 0.16), x = Math.cos(a) * d, z = Math.sin(a) * d;
      const h = r.range(0.05, 0.13), lean = r.range(0.01, 0.05), w = 0.009;
      const px = -Math.sin(a) * w, pz = Math.cos(a) * w;
      pos.push(x - px, 0, z - pz, x + px, 0, z + pz, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
      col.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b);
    }
    const g = this.own(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 }, () => [0, 1, 0]).flat(), 3));
    const m = this.own(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal = normalize(vNormal);"); };
    const mesh = new THREE.InstancedMesh(g, m, MAX);
    mesh.frustumCulled = false; mesh.count = 0; mesh.receiveShadow = true;
    return mesh;
  }

  private fillGrass(px: number, pz: number) {
    const w = this.world, o = new THREE.Object3D(), tint = new THREE.Color(), n = Math.ceil(RADIUS / STEP);
    const ci = Math.round(px / STEP), cj = Math.round(pz / STEP);
    let k = 0;
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
      const x = (i + hash01(1, i, j) - 0.5) * STEP, z = (j + hash01(2, i, j) - 0.5) * STEP;
      const d = Math.hypot(x - px, z - pz);
      if (d > RADIUS || k >= MAX) continue;
      const patch = Math.sin(x * 0.11 + 1.3) * Math.sin(z * 0.13) + 0.6 * Math.sin((x + z) * 0.057);
      if (patch < 0.15 + hash01(3, i, j) * 0.35) continue;
      if (w.inPoolCourt(x, z) || w.onFloor(x, z) || w.poolAt(x, z, 1) || w.coastRatio(x, z) > 0.975) continue;
      o.position.set(x, w.heightAt(x, z) - 0.01, z);
      o.rotation.y = hash01(4, i, j) * 6.28;
      o.scale.setScalar((0.7 + hash01(5, i, j) * 0.6) * Math.min(1, (RADIUS - d) / 7));
      o.updateMatrix();
      this.grass.setMatrixAt(k, o.matrix);
      this.grass.setColorAt(k, tint.setHSL(0.8 + hash01(6, i, j) * 0.08, 0.3, 0.72 + hash01(7, i, j) * 0.2));
      k++;
    }
    this.grass.count = k;
    this.grass.instanceMatrix.needsUpdate = true;
    if (this.grass.instanceColor) this.grass.instanceColor.needsUpdate = true;
  }

  private buildClouds() {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d")!, fade = x.createRadialGradient(32, 32, 4, 32, 32, 31);
    fade.addColorStop(0, "rgba(255,255,255,1)"); fade.addColorStop(0.6, "rgba(255,255,255,0.75)"); fade.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = fade; x.fillRect(0, 0, 64, 64);
    const map = this.own(new THREE.CanvasTexture(c)); map.colorSpace = THREE.SRGBColorSpace;
    const mats = [0xe88bb4, 0xf6a8c2, 0xffc6d2].map((color) => this.own(new THREE.SpriteMaterial({ map, color, fog: false, depthWrite: false, opacity: 0.85 })));
    const r = new RNG(5883);
    for (let n = 0; n < 9; n++) {
      const a = (n / 9) * 6.28 + r.range(-0.3, 0.3), dist = 380, y = r.range(70, 150), size = r.range(34, 60);
      for (let i = 0; i < 26; i++) {
        const u = r.range(-1, 1), lift = r.range(0, 1) * (1 - u * u);
        const s = new THREE.Sprite(mats[Math.min(2, Math.floor(lift * 3))]);
        s.position.set(Math.cos(a) * dist - Math.sin(a) * u * size * 1.0, y + lift * size * 0.6, Math.sin(a) * dist + Math.cos(a) * u * size * 1.0);
        s.scale.setScalar(size * r.range(0.6, 1.1));
        this.clouds.add(s);
      }
    }
  }

  private buildShore() {
    const w = this.world, R = w.islandRadius(0), x = R - 16, y = w.heightAt(x, 0);
    const clay = this.own(new THREE.MeshLambertMaterial({ color: 0xb983a8 }));
    const linen = this.own(new THREE.MeshLambertMaterial({ color: 0xe6d3d8 }));
    const throwMat = this.own(new THREE.MeshLambertMaterial({ color: 0xc0389a }));
    const add = (g: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number, ry = 0) => {
      const mesh = new THREE.Mesh(this.own(g), m);
      mesh.position.set(px, py, pz); mesh.rotation.y = ry; mesh.castShadow = true; mesh.receiveShadow = true;
      this.group.add(mesh);
    };
    const solid = (cx: number, cz: number, hx: number, hz: number, h: number) => w.addBox({ x: cx, z: cz, hx, hz, c: 1, s: 0, y0: y - 1, y1: y + h });
    const wall = new THREE.Shape();
    wall.moveTo(-9, -1); wall.lineTo(-4, -1); wall.lineTo(-4, 4.5); wall.absarc(0, 4.5, 4, Math.PI, 0, true);
    wall.lineTo(4, -1); wall.lineTo(9, -1); wall.lineTo(9, 11.5); wall.lineTo(-9, 11.5); wall.closePath();
    add(new THREE.ExtrudeGeometry(wall, { depth: 1.2, bevelEnabled: false, curveSegments: 32 }), clay, x - 0.6, y, 0, Math.PI / 2);
    solid(x, -6.5, 0.6, 2.5, 11.5); solid(x, 6.5, 0.6, 2.5, 11.5);
    const bx = x + 7, bz = 1.5, by = w.heightAt(bx, bz);
    add(new THREE.BoxGeometry(2.3, 0.35, 1.7), linen, bx, by + 0.17, bz);
    add(new THREE.BoxGeometry(2.1, 0.25, 1.6), linen, bx + 0.05, by + 0.47, bz);
    add(new THREE.BoxGeometry(0.2, 1.1, 1.75), linen, bx - 1.2, by + 0.55, bz);
    for (const side of [-0.4, 0.4]) add(new THREE.BoxGeometry(0.45, 0.18, 0.65), linen, bx - 0.8, by + 0.68, bz + side);
    add(new THREE.BoxGeometry(0.7, 0.06, 1.74), throwMat, bx + 0.45, by + 0.62, bz);
    solid(bx, bz, 1.25, 0.9, 0.7);
  }

  update(px: number, pz: number) {
    this.clouds.position.set(px, 0, pz);
    if (Math.hypot(px - this.lx, pz - this.lz) < 3) return;
    this.lx = px; this.lz = pz;
    this.fillGrass(px, pz);
  }

  dispose() {
    this.scene.remove(this.group, this.clouds, this.grass);
    this.grass.dispose();
    for (const o of this.owned) o.dispose();
  }
}
