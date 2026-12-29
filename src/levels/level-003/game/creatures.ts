// Entities. Hounds hide, bark and herd; Clumps are large and quick and cannot fit slots; Smilers drift closer when unseen and are
// repelled by flashing light; Deathmoth swarms go for light. All keep out of Sanctums. No gore: the screen simply goes out.
import * as THREE from "three";
import { HOUND_BITE, HOUND_BITE_HOLD, makeHound, makeClump, makeMoth, lamp } from "../../../shared/entities/creature-models";
import { CELL, CHN, CHM, DX, DZ, clamp, hash32, RNG, type V3 } from "./core";
import type { World } from "./world";
import type { Shared } from "./visuals";

export interface CCtx {
  world: World; gates: Set<number>; px: number; pz: number; fx: number; fz: number; t: number; dt: number; torchOn: boolean; toggles: number; flashed: boolean;
  running: boolean; crouch: boolean; inSanct: boolean; lightAt(x: number, z: number): number; seed: number;
  say(m: string): void; hit(kind: string, dmg: number): void; sound: Sound3; hush: number;
}
export interface Sound3 { bark(p: [number, number, number], far: boolean): void; claws(p: [number, number, number], n: number, fast: boolean): void; growl(p: [number, number, number]): void; step(p: [number, number, number]): void; thump(p: [number, number, number], big: boolean): void; wet(p: [number, number, number]): void; smiler(p: [number, number, number], l: number): void; moths(p: [number, number, number], l: number): void; breath(p: [number, number, number], g?: number): void }

type Kind = "hound" | "clump" | "smiler" | "moth";
interface Cr {
  id: number; kind: Kind; obj: THREE.Object3D; mats: THREE.ShaderMaterial[]; x: number; z: number; yaw: number; state: string; st: number; pack: number; cool: number; speed: number;
  path: [number, number] | null; pathT: number; legs: THREE.Mesh[]; phase: number; seen: number; bark: number; vis: number; away: number; age: number; cowed: number; snap?: number; goal: [number, number]; cell: string; lamp?: ReturnType<typeof lamp>; parts: THREE.Object3D[];
}

export class Creatures {
  group = new THREE.Group();
  list: Cr[] = [];
  private nextId = 1; private spawnT = 40; private houndRest = 0; private scares = new Map<number, number>(); private bites = 0; private biteCool = 0;
  private ptsMat: THREE.ShaderMaterial;
  private geos: THREE.BufferGeometry[] = [];
  private smileGeo: THREE.BufferGeometry;
  constructor(shared: Shared) {
    this.ptsMat = new THREE.ShaderMaterial({
      uniforms: { uFade: shared.uFade, uFar: shared.uFar, uSize: { value: 40 }, uCol: { value: new THREE.Vector3(0.9, 0.85, 0.7) }, uA: { value: 1 } } as unknown as Record<string, THREE.IUniform>,
      vertexShader: `uniform float uSize; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uSize / max(0.5, -mv.z); }`,
      fragmentShader: `precision highp float; uniform float uFade, uA; uniform vec3 uCol; void main(){ vec2 q = gl_PointCoord - 0.5; float a = max(0.0, 1.0 - length(q) * 2.0); gl_FragColor = vec4(uCol * a * a * uA * uFade, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const p: number[] = [];
    for (let k = 0; k < 26; k++) { const a = -1.05 + (2.1 * k) / 25; p.push(Math.sin(a) * 0.38, 1.55 - Math.cos(a) * 0.22 + 0.2, 0); }
    for (let k = 0; k < 5; k++) { p.push(-0.2 - 0.0 + k * 0.012 - 0.06, 1.95, 0); p.push(0.2 + k * 0.012 - 0.0, 1.95, 0); }
    this.smileGeo = new THREE.BufferGeometry(); this.smileGeo.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    this.geos.push(this.smileGeo);
  }
  dispose() { for (const c of [...this.list]) this.remove(c); for (const g of this.geos) g.dispose(); this.ptsMat.dispose(); }
  private remove(c: Cr) {
    this.group.remove(c.obj);
    if (c.kind !== "smiler") c.obj.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    this.list.splice(this.list.indexOf(c), 1);
  }
  private spawn(kind: Kind, x: number, z: number, pack = 0): Cr {
    const id = this.nextId++, mats: THREE.ShaderMaterial[] = [], parts: THREE.Object3D[] = [];
    let obj: THREE.Object3D; const legs: THREE.Mesh[] = [];
    const u = kind === "smiler" ? undefined : lamp();
    if (kind === "hound") { const h = makeHound(u!); obj = h.g; parts.push(...h.legs); }
    else if (kind === "clump") { const m = makeClump(u!); obj = m.g; obj.scale.setScalar(1.5); parts.push(...m.arms); }
    else if (kind === "smiler") { obj = new THREE.Points(this.smileGeo, this.ptsMat); (obj as THREE.Points).frustumCulled = false; }
    else {
      const swarm = new THREE.Group(), n = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) { const m = makeMoth(u!); m.g.scale.setScalar(2); swarm.add(m.g); parts.push(m.g); }
      obj = swarm;
    }
    obj.position.set(x, 0, z);
    this.group.add(obj);
    const c: Cr = { id, kind, obj, mats, x, z, yaw: 0, state: kind === "hound" ? "hide" : kind === "smiler" ? "watch" : kind === "moth" ? "drift" : "patrol", st: 0, pack, cool: 0, speed: 0, path: null, pathT: 0, legs, phase: Math.random() * 6, seen: 0, bark: 3 + Math.random() * 5, vis: 1, away: 0, age: 0, cowed: 0, goal: [x, z], cell: "", lamp: u, parts };
    this.list.push(c);
    return c;
  }
  private sanct(w: World, x: number, z: number) { const s = w.roomSpecAt(Math.floor(x / CHM), Math.floor(z / CHM)); return !!s && s.kind === "sanct"; }
  private steer(c: Cr, w: World, gx: number, gz: number, speed: number, dt: number, gates: Set<number>, size: number) {
    c.pathT -= dt;
    if (c.cell !== Math.floor(c.x / CELL) + "," + Math.floor(c.z / CELL)) { c.cell = Math.floor(c.x / CELL) + "," + Math.floor(c.z / CELL); c.pathT = 0; }
    const ci = Math.floor(c.x / CELL), cj = Math.floor(c.z / CELL), gi = Math.floor(gx / CELL), gj = Math.floor(gz / CELL);
    if (c.pathT <= 0) { c.pathT = 0.4; c.path = null; if (ci !== gi || cj !== gj) { const n = w.nextToward(ci, cj, gi, gj, gates, size, 600); if (n) c.path = [(n[0] + 0.5) * CELL, (n[1] + 0.5) * CELL]; } }
    let tx = gx, tz = gz;
    if (c.path && (ci !== gi || cj !== gj)) { tx = c.path[0]; tz = c.path[1]; }
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    const s = Math.min(d, speed * dt), nx = c.x + (dx / d) * s, nz = c.z + (dz / d) * s;
    if (this.sanct(w, nx, nz)) return;
    const ok = (x: number, z: number) => w.freeP(x, z, gates) || w.lightFree(x, z);
    if (ok(nx, nz)) { c.x = nx; c.z = nz; } else if (ok(nx, c.z)) c.x = nx; else if (ok(c.x, nz)) c.z = nz; else { c.x += (dx / d) * s * 0.2; c.z += (dz / d) * s * 0.2; }
    c.yaw = Math.atan2(-dx, -dz);
  }
  update(k: CCtx) {
    const { world: w, dt, px, pz } = k;
    this.biteCool -= dt; this.bites = Math.max(0, this.bites - dt / 70);
    this.spawnT -= dt; this.houndRest -= dt;
    if (this.spawnT <= 0 && !k.inSanct) {
      this.spawnT = 14 + Math.random() * 10;
      const have = (kind: Kind) => this.list.filter((c) => c.kind === kind).length;
      const rr = new RNG(hash32(k.seed, Math.floor(k.t)));
      const reach = w.reach(Math.floor(px / CELL), Math.floor(pz / CELL), 16, k.gates, 1).filter((r) => r.d >= 7).filter((r) => { const c = w.cell(r.i, r.j); return c.kind !== 2 && !w.los(px, pz, c.cx, c.cz); });
      if (reach.length) {
        const pick = () => reach[rr.int(0, reach.length - 1)];
        const roll = rr.next();
        if (roll < 0.42 && have("hound") === 0 && this.houndRest <= 0) { const a = pick(), pk = this.nextId, n = 2 + (rr.chance(0.5) ? 1 : 0); for (let i = 0; i < n; i++) { const c = w.cell(a.i, a.j); this.spawn("hound", c.cx + rr.range(-0.5, 0.5), c.cz + rr.range(-0.5, 0.5), pk); } }
        else if (roll < 0.66 && have("smiler") < 1) { const dark = reach.filter((r) => w.cell(r.i, r.j).zone >= 2); if (dark.length) { const a = dark[rr.int(0, dark.length - 1)], c = w.cell(a.i, a.j); this.spawn("smiler", c.cx, c.cz); } }
        else if (roll < 0.78 && have("clump") < 1 && k.t > 150) { const a = pick(), c = w.cell(a.i, a.j); this.spawn("clump", c.cx, c.cz); }
        else if (roll < 0.9 && have("moth") < 1) { const a = pick(), c = w.cell(a.i, a.j); this.spawn("moth", c.cx, c.cz); }
      }
    }
    if (k.t < 60) return;
    const [fx, fz] = [k.fx, k.fz];
    for (const c of [...this.list]) {
      const dx = c.x - px, dz = c.z - pz, dist = Math.hypot(dx, dz);
      if (dist > 130 || (k.inSanct && dist > 25)) { this.remove(c); continue; }
      const los = dist < 40 && w.los(px, pz, c.x, c.z);
      const facing = (dx * fx + dz * fz) / (dist || 1) > 0.88;
      const lit = k.lightAt(c.x, c.z);
      const P: [number, number, number] = [c.x, 0.7, c.z];
      c.phase += dt * 6;
      if (c.lamp) { c.lamp.value = clamp(lit * 2.2, 0.08, 1); c.lamp.pos.set(c.x, 2.4, c.z); c.lamp.torch.value = k.torchOn ? 1 : 0; }
      let light = new THREE.Vector3(Math.min(1, lit * 2.2) * 0.9 + 0.02, Math.min(1, lit * 2.0) * 0.8 + 0.02, Math.min(1, lit * 1.8) * 0.6 + 0.02);
      for (const m of c.mats) (m.uniforms.uLit.value as THREE.Vector3).copy(light);
      light = light.clone();
      if (c.kind === "hound") {
        c.bark -= dt;
        c.age += dt;
        if (c.state !== "flee" && (c.age > 75 || (this.scares.get(c.pack) ?? 0) >= 2)) {
          for (const o of this.list) if (o.kind === "hound" && o.pack === c.pack) { o.state = "flee"; o.st = 0; }
          this.houndRest = 120; k.say("The pack loses its nerve. Claws move away."); k.sound.claws(P, 6, true);
        }
        const afraid = k.torchOn && facing && los && dist < 14;
        if (c.state === "flee") {
          c.obj.visible = los && dist < 30; c.speed = 5;
          this.steer(c, w, c.x + dx, c.z + dz, 5, dt, k.gates, 1); c.st += dt;
          if (c.st > 20 || (c.st > 2 && (!los || dist > 30))) { this.remove(c); continue; }
        } else if (c.state === "hide") {
          c.obj.visible = los && dist < 22; c.speed = 0;
          if (c.bark <= 0) { c.bark = 6 + Math.random() * 8; k.sound.bark([c.x, 0.8, c.z], true); this.list.filter((o) => o.pack === c.pack && o !== c).forEach((o) => { if (Math.random() < 0.7) o.bark = Math.min(o.bark, 1.4 + Math.random()); }); }
          c.st += dt;
          if (c.st > 14 + c.pack % 7 && !k.inSanct) { c.state = "herd"; c.st = 0; }
          if (dist < 7 && !k.torchOn) { c.state = "rush"; c.st = 0; k.say("Claws on concrete, close."); k.sound.claws(P, 5, true); }
        } else if (c.state === "herd") {
          c.obj.visible = los && dist < 26;
          const idx = this.list.filter((o) => o.pack === c.pack).indexOf(c);
          const back = idx % 2 === 0;
          const tx = px + (back ? -fx : fx) * 18, tz = pz + (back ? -fz : fz) * 18;
          this.steer(c, w, tx, tz, 3.4, dt, k.gates, 1); c.speed = 3.4;
          if (c.bark <= 0) { c.bark = 3 + Math.random() * 4; k.sound.bark([c.x, 0.8, c.z], dist > 15); }
          c.st += dt;
          if (c.st > 16 || (dist < 9 && !afraid)) { c.state = "rush"; c.st = 0; k.sound.claws(P, 6, true); }
        } else {
          c.obj.visible = true;
          if (afraid) {
            if (c.cowed <= 0) {
              const far = w.reach(Math.floor(c.x / CELL), Math.floor(c.z / CELL), 6, k.gates, 1).map((r) => w.cell(r.i, r.j)).sort((p, q) => Math.hypot(q.cx - px, q.cz - pz) - Math.hypot(p.cx - px, p.cz - pz))[0];
              c.goal = far ? [far.cx, far.cz] : [c.x + dx, c.z + dz]; c.pathT = 0;
            }
            c.cowed = 1; c.away += dt;
          } else c.away = Math.max(0, c.away - dt * 0.5);
          c.cowed -= dt;
          if (c.cowed > 0) { this.steer(c, w, c.goal[0], c.goal[1], 2.6, dt, k.gates, 1); c.speed = 2.6; }
          else if (dist > HOUND_BITE) { this.steer(c, w, px, pz, Math.min(4.5, (dist - HOUND_BITE + 0.05) / dt), dt, k.gates, 1); c.speed = 4.5; }
          else c.speed = 0;
          if (c.away > 2) { this.scares.set(c.pack, (this.scares.get(c.pack) ?? 0) + 1); c.state = "hide"; c.st = 0; c.away = 0; c.cowed = 0; }
          if (c.cowed <= 0 && dist <= HOUND_BITE && los && this.biteCool <= 0) { c.snap = HOUND_BITE_HOLD; this.biteCool = 1.8; this.bites += 1; k.hit("hound", 0.3); k.sound.growl(P); k.say("Teeth. Get away from it."); if (this.bites >= 3) k.hit("die", 1); }
          c.st += dt; if (c.st > 28 && dist > 12) { c.state = "hide"; c.st = 0; }
          if (this.list.length && Math.random() < dt * 0.9) k.sound.claws(P, 3, true);
        }
        const stride = (ph: number) => Math.floor((ph * 1.4) / Math.PI);
        if (c.speed > 0.1 && dist < 22 && stride(c.phase) !== stride(c.phase - dt * 6)) k.sound.step([c.x, 0.1, c.z]);
        c.obj.position.set(c.x, 0, c.z); c.obj.rotation.y = c.speed > 0.1 ? c.yaw + Math.PI : Math.atan2(-dx, -dz);
        if (c.snap) { c.snap = Math.max(0, c.snap - dt); c.obj.rotation.y = Math.atan2(-dx, -dz); }
        c.parts.forEach((l, i) => { l.rotation.x = c.speed > 0.1 ? Math.sin(c.phase * 1.4 + (i === 1 || i === 2 ? Math.PI : 0)) * 0.45 : 0; });
      } else if (c.kind === "clump") {
        c.bark -= dt;
        c.obj.visible = dist < 30;
        const noisy = k.running && dist < 26 && k.hush < 0.5;
        if (c.state === "patrol") {
          c.speed = 1.6;
          if (c.pathT <= 0 && !c.path) { const t = w.reach(Math.floor(c.x / CELL), Math.floor(c.z / CELL), 8, k.gates, 2); const g = t[Math.floor(Math.random() * t.length)]; c.path = [(g.i + 0.5) * CELL, (g.j + 0.5) * CELL]; c.pathT = 1; }
          if (c.path) this.steer(c, w, c.path[0], c.path[1], 1.6, dt, k.gates, 2);
          if (c.path && Math.hypot(c.path[0] - c.x, c.path[1] - c.z) < 0.6) c.path = null;
          if (noisy || (los && dist < 12)) { c.state = "chase"; c.st = 0; k.say("Something heavy is moving fast."); }
        } else {
          c.speed = 5.2; this.steer(c, w, px, pz, 5.2, dt, k.gates, 2);
          c.st += dt; if (!los && !noisy && c.st > 8) { c.state = "patrol"; c.path = null; }
          if (dist < 1.8 && this.biteCool <= 0) { this.biteCool = 2.2; this.bites += 1.5; k.hit("clump", 0.45); k.say("It is on you."); if (this.bites >= 3) k.hit("die", 1); }
        }
        if (c.bark <= 0) { c.bark = c.state === "chase" ? 0.45 : 1.6; k.sound.thump(P, true); if (Math.random() < 0.4) k.sound.wet(P); }
        const climb = c.state === "chase" && dist < 6 ? 0.6 : 0;
        c.obj.position.set(c.x, climb * 1.2, c.z); c.obj.rotation.y = c.yaw; c.parts.forEach((a, i) => { a.rotation.y = Math.sin(c.phase + i * 1.7) * 0.25; a.rotation.z = Math.sin(c.phase * 0.8 + i) * 0.15; });
      } else if (c.kind === "smiler") {
        c.obj.visible = !k.inSanct;
        const o = c.obj as THREE.Points; o.position.set(c.x, 0, c.z); o.lookAt(px, 1.6, pz);
        const seeing = los && facing;
        this.ptsMat.uniforms.uA.value = clamp(1 - lit * 2.5, 0.0, 1) * (c.vis);
        if (k.flashed || k.toggles >= 3) { c.state = "flee"; c.st = 0; k.say("It recoils from the light."); }
        if (c.state === "watch") {
          if (!seeing && dist > 2.2) { const s = 1.1 * (dist < 8 ? 1.3 : 1); this.steer(c, w, px, pz, s, dt, k.gates, 1); }
          if (dist < 14 && Math.random() < dt * 0.5) k.sound.smiler(P, clamp(1 - dist / 14, 0.2, 1));
          if (dist < 2.2) { c.st += dt; this.ptsMat.uniforms.uA.value = 1; if (c.st > 2.5 && this.biteCool <= 0) { this.biteCool = 3; this.bites += 1; k.hit("smiler", 0.5); k.say("It is grinning. Look away from the dark."); if (this.bites >= 3) k.hit("die", 1); } } else c.st = Math.max(0, c.st - dt);
          if (lit > 0.4) c.vis = Math.max(0.0, c.vis - dt * 0.8); else c.vis = Math.min(1, c.vis + dt * 0.5);
        } else {
          this.steer(c, w, c.x + dx * 2, c.z + dz * 2, 3.4, dt, k.gates, 1); c.vis = Math.max(0, c.vis - dt * 0.9); c.st += dt;
          if (c.st > 6) this.remove(c);
        }
      } else {
        c.obj.visible = true;
        const sees = k.torchOn && los && dist < 12;
        const tgtX = sees ? px : c.x + Math.cos(c.phase * 0.1) * 2, tgtZ = sees ? pz : c.z + Math.sin(c.phase * 0.13) * 2;
        if (k.flashed) { c.state = "scatter"; c.st = 0; }
        if (c.state === "scatter") { this.steer(c, w, c.x + dx, c.z + dz, 4, dt, k.gates, 0); c.st += dt; if (c.st > 5) this.remove(c); }
        else if (sees) { this.steer(c, w, tgtX, tgtZ, 2.6, dt, k.gates, 0); }
        else this.steer(c, w, tgtX, tgtZ, 0.7, dt, k.gates, 0);
        c.obj.position.set(c.x, 1.4, c.z);
        c.parts.forEach((m, i) => {
          const a = k.t * (1.6 + i * 0.4) * (i % 2 ? -1 : 1) + i * 2;
          m.position.set(Math.cos(a) * 0.45, Math.sin(a * 2.3) * 0.22, Math.sin(a) * 0.45); m.rotation.y = -a + (i % 2 ? Math.PI : 0);
          m.children.slice(0, 2).forEach((wg, j) => { wg.rotation.z = (j ? -1 : 1) * Math.sin(k.t * 38 + i) * 0.9; });
        });
        if (dist < 20 && Math.random() < dt * 2.5) k.sound.moths([c.x, 1.4, c.z], clamp(1 - dist / 20, 0.15, 1));
        if (dist < 1.8 && k.torchOn) { k.hit("moth", dt); }
      }
      void CHN; void DX; void DZ; void (hash32 as unknown);
    }
  }
}
export type { V3 };
