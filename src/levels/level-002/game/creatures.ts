// Hound, Clump, Deathmoths and burst steam pipes with their shut-off valves.
import * as THREE from "three";
import { CELL, hash01 } from "./core";
import type { World } from "./world";
import { rnd, Lamp, lamp, lit, shadow, HOUND_BITE, HOUND_BITE_HOLD, makeHound, makeClump, makeMoth, puff } from "../../../shared/entities/creature-models";

export type Noise = "bark" | "growl" | "claws" | "step" | "crack" | "drag" | "moths";
export interface Ctx { world: World; px: number; pz: number; fx: number; fz: number; t: number; dt: number; running: boolean; torch: boolean; say: (m: string) => void; die: () => void; sound: (k: Noise, x: number, z: number) => void; push: (dx: number, dz: number) => void }

export class Creatures {
  group = new THREE.Group();
  private hu = lamp(); private cu = lamp(); private mu = lamp(); private vu = lamp();
  private hound = makeHound(this.hu); private clump = makeClump(this.cu);
  private moths = Array.from({ length: 24 }, () => makeMoth(this.mu));
  private voice = { bark: 0, growl: 0, claws: 0, crack: 0, drag: 0, moths: 0, step: 0 };
  private h = { on: false, x: 0, z: 0, wait: 150, stare: 0, flee: 0, rush: false };
  private c = { on: false, x: 0, z: 0, wait: 90 };
  private leak: { x: number; z: number; vx: number; vz: number } | null = null; private leakWait = 60;
  private valve = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 8, 20), lit(0x5c2416, this.vu));
  private steam: THREE.Points;
  private wall = 0.72;
  private bites = 0; private biteCool = 0; private huntT = 0;
  private bite(x: Ctx) {
    if (this.biteCool > 0) return false;
    this.biteCool = 2; this.bites += 1;
    if (this.bites > 2) x.die(); else x.say("Teeth. Get away from it.");
    return true;
  }
  constructor() {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(900), 3));
    this.steam = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x8d877a, size: 0.22, alphaMap: puff(), alphaTest: 0.02, transparent: true, opacity: 0.28, depthWrite: false }));
    for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32), this.valve.material); sp.rotation.z = (i * Math.PI) / 3; this.valve.add(sp); }
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.14).rotateX(Math.PI / 2), this.valve.material); stem.position.z = -0.07; this.valve.add(stem);
    this.steam.frustumCulled = false; this.hound.g.visible = this.clump.g.visible = this.steam.visible = this.valve.visible = false;
    this.hound.g.add(shadow(0.8, 1.9)); this.clump.g.add(shadow(1.7, 1.5));
    this.group.add(this.hound.g, this.clump.g, this.steam, this.valve, ...this.moths.map((m) => m.g));
  }
  private noise(x: Ctx, k: Noise, px: number, pz: number, every: number) {
    if ((this.voice[k] -= x.dt) > 0) return;
    this.voice[k] = every * rnd(0.85, 1.15); x.sound(k, px, pz);
  }
  private sees(x: Ctx, ax: number, az: number, bx: number, bz: number) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25);
    for (let i = 1; i < n; i++) if (!x.world.freeP(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, null)) return false;
    return true;
  }
  private spot(x: Ctx, min: number, ok: (q: ReturnType<World["cell"]>) => boolean) {
    return x.world.find(Math.floor(x.px / CELL), Math.floor(x.pz / CELL), (q) => { const d = Math.hypot(q.cx - x.px, q.cz - x.pz); return d > min && d < min + 14 && ok(q); }, 8);
  }
  private glow(x: Ctx, u: Lamp, px: number, pz: number) {
    const f = x.world.cellAt(px, pz).fix;
    if (f) u.pos.set(f.x, f.y, f.z); else u.pos.set(px, 2.2, pz);
    u.value = f && f.state === 0 ? Math.max(0.15, 1 - Math.hypot(f.x - px, f.z - pz) * 0.2) : 0.05;
    u.torch.value = x.torch ? 1 : 0;
  }
  interact(px: number, pz: number) {
    if (!this.leak || Math.hypot(this.valve.position.x - px, this.valve.position.z - pz) > 1.6) return false;
    this.leak = null; this.steam.visible = this.valve.visible = false; this.leakWait = rnd(90, 180); return true;
  }
  force(what: "hound" | "clump" | "leak", x: number, z: number, fx = 0, fz = 1) {
    if (what === "hound") Object.assign(this.h, { on: true, x, z, stare: 0, flee: 0, rush: false });
    else if (what === "clump") Object.assign(this.c, { on: true, x, z });
    else { this.leak = { x, z, vx: -fz, vz: fx }; const off = this.wall - 0.16; this.valve.position.set(x - fx * 1.3 + fz * off, 1.15, z - fz * 1.3 - fx * off); this.valve.rotation.y = Math.atan2(-fz, fx); this.steam.visible = this.valve.visible = true; }
  }
  update(x: Ctx) {
    const { t, dt } = x;
    this.biteCool -= dt; this.bites = Math.max(0, this.bites - dt / 70);
    const h = this.h;
    if (!h.on) {
      if ((h.wait -= dt) <= 0) { const q = this.spot(x, 14, (c) => !c.black); h.wait = 5; if (q) { this.force("hound", q.cx, q.cz); } }
    } else {
      const dx = x.px - h.x, dz = x.pz - h.z, d = Math.hypot(dx, dz) || 1;
      const watched = -(dx * x.fx + dz * x.fz) / d > 0.9 && d < 18 && this.sees(x, x.px, x.pz, h.x, h.z);
      h.stare = watched && !x.running ? h.stare + dt : Math.max(0, h.stare - dt);
      if (x.running && d < 16) h.rush = true;
      if (h.stare > (h.rush ? 2 : 4)) { h.flee = 3; h.stare = 0; h.rush = false; x.say("It backs away."); }
      this.huntT = h.on ? this.huntT + dt : 0;
      if (this.huntT > 75 && h.flee <= 0) { h.flee = 3; x.say("It gives up."); }
      const snap = this.biteCool - (2 - HOUND_BITE_HOLD);
      const sp = snap > 0 ? 0 : h.flee > 0 || this.biteCool > 0.6 ? -3 : h.rush ? 3.7 : watched ? 0 : 1.3;
      if (sp) {
        const a = x.world.cellAt(h.x, h.z), b = x.world.cellAt(x.px, x.pz);
        const n = x.world.nextToward(a.i, a.j, b.i, b.j);
        const c = n ? x.world.cell(n[0], n[1]) : null;
        let tx = c ? c.cx : x.px, tz = c ? c.cz : x.pz;
        if (c && Math.abs(c.cx === a.cx ? h.x - a.cx : h.z - a.cz) > 0.3) { tx = a.cx; tz = a.cz; }
        const l = Math.hypot(tx - h.x, tz - h.z) || 1, dir = Math.sign(sp);
        const step = dir > 0 ? Math.min(Math.abs(sp) * dt, Math.max(0, d - HOUND_BITE + 0.05)) : -Math.abs(sp) * dt;
        h.x += ((tx - h.x) / l) * step; h.z += ((tz - h.z) / l) * step;
        this.hound.g.rotation.y = Math.atan2(tx - h.x, tz - h.z);
      } else this.hound.g.rotation.y = Math.atan2(dx, dz);
      this.hound.legs.forEach((l, i) => (l.rotation.x = sp ? Math.sin(t * Math.abs(sp) * 4 + (i === 1 || i === 2 ? Math.PI : 0)) * 0.45 : 0));
      const stride = (time: number) => Math.floor((time * Math.abs(sp) * 4) / Math.PI);
      if (sp && d < 22 && stride(t) !== stride(t - dt)) x.sound("step", h.x, h.z);
      if (d < 30) this.noise(x, "bark", h.x, h.z, h.rush ? 3.5 : 8);
      if (sp && d < 30) this.noise(x, "claws", h.x, h.z, h.rush ? 0.8 : 2.2);
      const was = h.flee > 0; h.flee -= dt;
      if (d < HOUND_BITE && h.flee <= 0 && this.sees(x, x.px, x.pz, h.x, h.z) && this.bite(x)) x.sound("growl", h.x, h.z);
      if (d > 40 || (was && h.flee <= 0)) { h.on = false; h.wait = rnd(150, 300); }
    }
    this.hound.g.visible = h.on; this.hound.g.position.set(h.x, Math.sin(t * 2) * 0.01, h.z); this.glow(x, this.hu, h.x, h.z);
    const c = this.c;
    if (!c.on) {
      if ((c.wait -= dt) <= 0) { const q = this.spot(x, 12, (k) => k.n >= 3); c.wait = 8; if (q) this.force("clump", q.cx, q.cz); }
    } else {
      const d = Math.hypot(x.px - c.x, x.pz - c.z), near = d < 3.2;
      this.clump.arms.forEach((a, i) => { a.rotation.y = Math.sin(t * (near ? 9 : 1.1) + i * 1.7) * (near ? 0.3 : 0.08); a.rotation.z = Math.sin(t * (near ? 7 : 0.8) + i) * (near ? 0.2 : 0.04); });
      if (near && d > 0.1) { c.x += ((x.px - c.x) / d) * 0.9 * dt; c.z += ((x.pz - c.z) / d) * 0.9 * dt; }
      if (d < 14) this.noise(x, "crack", c.x, c.z, near ? 0.45 : 1.6);
      if (near) this.noise(x, "drag", c.x, c.z, 1.1);
      if (d < 0.8 && this.bite(x)) x.push(((x.px - c.x) / (d || 1)) * 0.9, ((x.pz - c.z) / (d || 1)) * 0.9);
      if (d > 35) { c.on = false; c.wait = rnd(100, 200); }
    }
    this.clump.g.visible = c.on; this.clump.g.position.set(c.x, 0, c.z); this.glow(x, this.cu, c.x, c.z);
    this.glow(x, this.vu, this.valve.position.x, this.valve.position.z); this.glow(x, this.mu, x.px, x.pz);
    let n = 0;
    const ci = Math.floor(x.px / CELL), cj = Math.floor(x.pz / CELL);
    for (let i = ci - 4; i <= ci + 4; i++) for (let j = cj - 4; j <= cj + 4; j++) {
      const f = x.world.cell(i, j).fix;
      if (!f || f.state !== 0 || hash01(i, j, 911) > 0.45) continue;
      for (let k = 0; k < 4 && n < this.moths.length; k++, n++) {
        const m = this.moths[n], a = t * (1.6 + k * 0.5) * (k % 2 ? -1 : 1) + k * 2 + i;
        const r = 0.16 + 0.1 * Math.sin(t * 2.3 + k * 4);
        m.g.visible = true; m.g.position.set(f.x + f.nx * 0.15 + Math.cos(a) * r, f.y - 0.08 + Math.sin(a * 2.7) * 0.09, f.z + f.nz * 0.15 + Math.sin(a) * r);
        m.g.rotation.y = -a + (k % 2 ? Math.PI : 0); m.wings.forEach((w, s) => (w.rotation.z = (s ? -1 : 1) * Math.sin(t * 38 + k) * 0.9));
      }
    }
    const close = this.moths.slice(0, n).map((m) => m.g.position).sort((a, b) => Math.hypot(a.x - x.px, a.z - x.pz) - Math.hypot(b.x - x.px, b.z - x.pz))[0];
    if (close && Math.hypot(close.x - x.px, close.z - x.pz) < 8) this.noise(x, "moths", close.x, close.z, 1.2);
    for (; n < this.moths.length; n++) this.moths[n].g.visible = false;
    const L = this.leak;
    if (!L) {
      if ((this.leakWait -= dt) <= 0) {
        const q = this.spot(x, 9, (k) => k.straight && !k.door);
        this.leakWait = 8;
        if (q) { let ax = q.axis === 0 ? 1 : 0, az = 1 - ax; if ((q.cx - x.px) * ax + (q.cz - x.pz) * az < 0) { ax = -ax; az = -az; } this.wall = q.hw; this.force("leak", q.cx, q.cz, ax, az); x.say("A pipe bursts somewhere ahead."); }
      }
      return;
    }
    const p = this.steam.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const k = (t * 1.7 + i * 0.618) % 1, s = (k - 0.5) * 2, j = Math.sin(i * 91.7) * 0.5 * k;
      p.setXYZ(i, L.x + L.vx * s + L.vz * j, 1.3 + Math.sin(i * 12.9) * 0.75 * k, L.z + L.vz * s + L.vx * j);
    }
    p.needsUpdate = true;
    const ax = L.vz, az = -L.vx, along = (x.px - L.x) * ax + (x.pz - L.z) * az, side = (x.px - L.x) * L.vx + (x.pz - L.z) * L.vz;
    if (Math.abs(along) < 0.6 && Math.abs(side) < 1.4) { const s = Math.sign(along) || 1; x.push(ax * s * (0.6 - Math.abs(along)), az * s * (0.6 - Math.abs(along))); x.say("Scalding steam. Find the red valve (E)."); }
    if (Math.hypot(x.px - L.x, x.pz - L.z) > 40) { this.leak = null; this.steam.visible = this.valve.visible = false; }
  }
}
