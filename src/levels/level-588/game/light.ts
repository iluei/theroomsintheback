// Sunset lighting rig: one low warm sun with long shadows that follows the player on a coarse grid, plus violet sky fill.
import * as THREE from "three";
import { sunDir } from "./core";

export class Lighting {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  dir = new THREE.Vector3(...sunDir());
  private gx = 1e9;
  private gz = 1e9;
  constructor(private scene: THREE.Scene, shadowSize: number) {
    this.sun = new THREE.DirectionalLight(0xffa772, 3.4);
    this.sun.castShadow = true;
    const sc = this.sun.shadow;
    sc.mapSize.set(shadowSize, shadowSize);
    const E = 78;
    sc.camera.left = -E; sc.camera.right = E; sc.camera.top = E; sc.camera.bottom = -E;
    sc.camera.near = 1; sc.camera.far = 420;
    sc.bias = -0.0003; sc.normalBias = 0.05; sc.radius = 3;
    this.hemi = new THREE.HemisphereLight(0xc4b0ff, 0xffa8a0, 1.0);
    scene.add(this.sun, this.sun.target, this.hemi);
  }
  update(px: number, pz: number, dim: number): boolean {
    this.sun.intensity = 3.4 * (1 - 0.5 * dim);
    this.hemi.intensity = 1.0 * (1 - 0.35 * dim);
    const gx = Math.round(px / 10) * 10, gz = Math.round(pz / 10) * 10;
    if (gx === this.gx && gz === this.gz) return false;
    this.gx = gx; this.gz = gz;
    this.sun.target.position.set(gx, 4, gz);
    this.sun.position.set(gx + this.dir.x * 220, 4 + this.dir.y * 220, gz + this.dir.z * 220);
    this.sun.target.updateMatrixWorld();
    this.sun.updateMatrixWorld();
    return true;
  }
  dispose() {
    this.scene.remove(this.sun, this.sun.target, this.hemi);
    this.sun.shadow.map?.dispose();
    this.sun.dispose(); this.hemi.dispose();
  }
}
