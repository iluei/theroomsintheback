// Level 4 hound behaviour: very rare, far from the base, warns before it charges. Model and voice are the main game's.
import * as THREE from "three";
import { HOUND_BITE, HOUND_BITE_HOLD, makeHound, lamp } from "../../../shared/entities/creature-models";
import type { Sound } from "./audio";

export interface HoundCtx {
  px: number; pz: number; dt: number; t: number; crouch: boolean; torch: boolean; sound: Sound | null;
  los(x0: number, z0: number, x1: number, z1: number): boolean;
  collide(x: number, z: number, nx: number, nz: number, r: number): [number, number];
  say(m: string, t?: number): void;
  bite(): void;
}
export class Hound {
  mesh: THREE.Group; private legs: THREE.Group[]; private light = lamp(); private stride = 0; x: number; z: number; yaw = 0; private state: "idle" | "warn" | "charge" | "flee" = "idle"; private t = 0; private home: [number, number]; private wander = 0; private wa = 0; private snap = 0;
  constructor(x: number, z: number) {
    this.x = x; this.z = z; this.home = [x, z];
    const m = makeHound(this.light); this.mesh = m.g; this.legs = m.legs; this.light.value = 0.7;
    this.mesh.position.set(x, 0, z);
  }
  get hunting() { return this.state !== "idle"; }
  update(c: HoundCtx) {
    const dx = c.px - this.x, dz = c.pz - this.z, d = Math.hypot(dx, dz), seen = d < 16 && c.los(this.x, this.z, c.px, c.pz);
    this.t -= c.dt;
    const ox = this.x, oz = this.z;
    if (this.state === "idle") {
      this.wander -= c.dt; if (this.wander <= 0) { this.wander = 2 + Math.random() * 4; this.wa = Math.random() * 6.28; }
      this.move(c, Math.cos(this.wa) * 0.9, Math.sin(this.wa) * 0.9, c.dt);
      if (Math.hypot(this.x - this.home[0], this.z - this.home[1]) > 12) this.wa = Math.atan2(this.home[1] - this.z, this.home[0] - this.x);
      if (seen && d < (c.crouch ? 8 : 14)) { this.state = "warn"; this.t = 2.0; c.sound?.houndGrowl([this.x, 0.7, this.z]); c.say("Claws on the floor somewhere ahead. Something big has noticed you.", 3); }
    } else if (this.state === "warn") {
      this.yaw = Math.atan2(dx, dz);
      if (!seen && this.t < 1) { this.state = "idle"; } else if (this.t <= 0) { this.state = "charge"; c.sound?.houndBark([this.x, 0.7, this.z]); c.sound?.houndClaws([this.x, 0.1, this.z]); }
    } else if (this.snap > 0) {
      this.snap -= c.dt; this.yaw = Math.atan2(dx, dz);
    } else if (this.state === "charge") {
      this.yaw = Math.atan2(dx, dz); const sp = Math.min(5.2, Math.max(0, d - HOUND_BITE + 0.05) / Math.max(c.dt, 1e-3));
      if (sp > 0) this.move(c, dx / (d || 1) * sp, dz / (d || 1) * sp, c.dt);
      if (d <= HOUND_BITE && c.los(this.x, this.z, c.px, c.pz)) { c.bite(); this.snap = HOUND_BITE_HOLD; this.state = "flee"; this.t = 6; }
      if (d > 30) this.state = "idle";
    } else {
      this.move(c, -dx / (d || 1) * 4, -dz / (d || 1) * 4, c.dt);
      if (this.t <= 0) this.state = "idle";
    }
    const moved = Math.hypot(this.x - ox, this.z - oz); this.stride += moved;
    if (this.stride > 0.7) { this.stride = 0; c.sound?.houndStep([this.x, 0.1, this.z]); }
    const speed = moved / Math.max(c.dt, 1e-3);
    this.legs.forEach((l, i) => (l.rotation.x = moved > 1e-4 ? Math.sin(c.t * speed * 4 + (i === 1 || i === 2 ? Math.PI : 0)) * 0.45 : 0));
    this.mesh.position.set(this.x, 0, this.z); this.mesh.rotation.y = this.yaw;
    this.light.pos.set(this.x, 2.6, this.z); this.light.torch.value = c.torch ? 1 : 0;
  }
  private move(c: HoundCtx, vx: number, vz: number, dt: number) {
    const r = c.collide(this.x, this.z, this.x + vx * dt, this.z + vz * dt, 0.35);
    if (r[0] === this.x && r[1] === this.z) this.wa += 1.6;
    this.x = r[0]; this.z = r[1];
    if (vx || vz) this.yaw = Math.atan2(vx, vz);
  }
  dispose() { this.mesh.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
}
