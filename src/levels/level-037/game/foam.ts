// Sea foam, as in Level 7: short-lived stamps the water shader breaks up with noise.
import * as THREE from "three";
export const FOAM = 32;
interface Stamp { x: number; z: number; r: number; r1: number; a: number; life: number; age: number }
export const foamUniforms = { uFoam: { value: Array.from({ length: FOAM }, () => new THREE.Vector4()) }, uFoamN: { value: 0 } };

export class Foam {
  private stamps: Stamp[] = [];
  add(x: number, z: number, r: number, a: number, life: number, r1: number) {
    if (this.stamps.length >= FOAM) this.stamps.shift();
    this.stamps.push({ x, z, r, r1, a, life, age: 0 });
  }
  step(dt: number) {
    for (const s of this.stamps) s.age += dt;
    this.stamps = this.stamps.filter((s) => s.age < s.life);
    foamUniforms.uFoamN.value = this.stamps.length;
    this.stamps.forEach((s, i) => foamUniforms.uFoam.value[i].set(s.x, s.z, s.r + (s.r1 - s.r) * Math.min(1, s.age / (s.life * 0.5)), s.a * Math.pow(1 - s.age / s.life, 1.4) * Math.min(1, s.age * 8 + 0.2)));
  }
  clear() { this.stamps = []; foamUniforms.uFoamN.value = 0; }
}
