import { HeadMotion } from "../../../shared/player/head";
import { tune, isLow } from "../../../shared/system/quality";
import { spreadExits } from "./exits";
import { trackCamera } from "../../../shared/system/dev-camera";
import * as THREE from "three";
import { EYE, PR, RNG, SHIFT_SECONDS, SLOPE_MAX, clamp, hash32, lerp, smooth, type Surface } from "./core";
import { World, type Circle, type Site, type Supply } from "./world";
import { Streamer } from "./terrain";
import { addPx, makeUniforms, particleMaterial, skyMaterial, terrainMaterial, vegMaterial, burstMaterial, silhouetteMaterial, type Uniforms } from "./materials";
import { makeLeafAtlas, makeNoiseTexture } from "./textures";
import { solidRadius } from "./solid";
import { LANDMARK_TREE, trunkRadius } from "./geometry";
import { Level16Audio } from "./audio";
import { CROUCH_EYE, CROUCH_SPEED, Jump, stepEye, stepStamina } from "../../../shared/player/move";
import { breathe, warmUp, type Report } from "../../../shared/system/load-step";
import { ExitSense } from "../../../shared/system/exit-sense";
import { LightGuides } from "../../../shared/entities/light-guides";
import { bag, hudItems, takenFrom } from "../../../shared/player/inventory";
import { almondBottleGeometry } from "../../../shared/objects/almond-bottle";
import { applyZoom } from "../../../shared/player/zoom";
import info from "../info";

export interface HudState {
  msg: string; prompt: string; stamina: number; sanity: number; cold: number; health: number; items: { id: string; name: string; n: number }[];
  dev: boolean; sector: string; pos: string; fps: number; fade: number; progress: number;
}
export interface EngineCallbacks { onHud(h: HudState): void; onLock(l: boolean): void; onExit(to: number): void; onDeath(): void }

const LOW_G = 5.65;

export class Engine {
  private head = new HeadMotion();
  devMode = false; forceRun = false;
  world: World;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera: THREE.PerspectiveCamera;
  private U: Uniforms; private streamer!: Streamer; private sky: THREE.Mesh; private island: THREE.Mesh;
  private noise: THREE.DataTexture; private leaf: THREE.CanvasTexture;
  private nearMat: THREE.ShaderMaterial; private farMat: THREE.ShaderMaterial; private vegMat: THREE.ShaderMaterial;
  private holdMats = [new THREE.MeshBasicMaterial({ color: 0x3a3022 }), new THREE.MeshBasicMaterial({ color: 0x2b2a1c })];
  private holdCapGeo = new THREE.SphereGeometry(1, 8, 6);
  private burstMat: THREE.ShaderMaterial | null = null;
  private bottleGeo = almondBottleGeometry();
  private bottleMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private prevColorMgmt = THREE.ColorManagement.enabled;
  private guides = new LightGuides(1); private audio = new Level16Audio();
  private raf = 0; private last = 0; private disposed = false; private locked = false;
  px = 0; pz = 0; py = 0; yaw = 0; pitch = 0; private vx = 0; private vz = 0; private eye = EYE; private stamina = 1; private tired = false;
  private jump = new Jump(LOW_G); private health = 1; private sanity = 1; cold = 0; private wasAir = false; private stride = 0; private bob = 0; private shake = 0;
  private keys = new Set<string>(); private pressed = new Set<string>();
  time = 0; u = 0; mode: "A" | "B" = "A"; shift = { on: false, t: 0, dir: 1, hurt: false, said: new Set<number>() };
  private nextShift: number; shiftIndex = 0; private epi = new THREE.Vector2(); private dayStart: number;
  private exitA!: Site; private exitB!: Site; private sense: ExitSense;
  private inv = bag(); private taken: Set<string>;
  private supplyMeshes = new Map<string, THREE.Group>(); private holds = new THREE.Group(); private bursts = new THREE.Group(); private burstU = { value: 0 };
  private msg = ""; private msgUntil = 0; private prompt = ""; private lastHud = 0; private fps = 60; private frames = 0; private fpsT = 0;
  private climb: { i: number; t: number; from: THREE.Vector3; to: THREE.Vector3; yaw: number } | null = null; private fade = 0; private fadeTarget = 0; private leaving = 0;
  private padTime = 0; private coldSaid = 0; private hintAt = 60; private guideAt = 0; private padRefresh = 0; private bState = 0; private surf: Surface = "litter";
  private riverNear = 0; private sheltered = false; private breathAt = 0;
  private P: { pts: THREE.Points; n: number; pos: Float32Array; d: Float32Array; c: Float32Array; vel: Float32Array; life: Float32Array; max: Float32Array } | null = null;
  private pCursor = 0;

  constructor(private host: HTMLElement, private seed: number, private cb: EngineCallbacks, opts: { debug?: boolean } = {}) {
    THREE.ColorManagement.enabled = false;
    this.world = new World(seed);
    const rng = new RNG(hash32(seed, 8));
    this.nextShift = 71; this.dayStart = rng.range(0, 780);
    this.taken = takenFrom(seed);
    this.renderer = new THREE.WebGLRenderer({ antialias: !isLow(), powerPreference: "high-performance", preserveDrawingBuffer: !!opts.debug });
    this.untune = tune(this.renderer);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.cssText = "width:100%;height:100%;display:block";
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 4500);
    trackCamera(this.camera);
    const noise = makeNoiseTexture(seed % 1000), leaf = makeLeafAtlas();
    this.noise = noise; this.leaf = leaf;
    this.U = makeUniforms(noise, leaf);
    this.U.uFordPh.value = this.world.fordPh;
    this.U.uFlow.value = new THREE.Vector2(-this.world.sr, this.world.cr);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 32, 16), skyMaterial(this.U)); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.scene.add(this.sky);
    const hill = new THREE.SphereGeometry(1, 28, 10); hill.scale(330, 62, 240);
    this.island = new THREE.Mesh(hill, silhouetteMaterial(this.U));
    const [ix, iz] = this.world.fromTS(1500, 380); this.island.position.set(ix, -34, iz); this.island.rotation.y = this.world.ar; this.scene.add(this.island);
    this.nearMat = terrainMaterial(this.U, false); this.farMat = terrainMaterial(this.U, true); this.vegMat = vegMaterial(this.U);
    this.streamer = new Streamer(this.scene, this.world, this.nearMat, this.farMat, this.vegMat);
    this.scene.add(this.holds, this.bursts, this.guides.root);
    this.makeParticles();
    this.exitsA = this.pickExit(false); this.exitsB = this.pickExit(true); this.exitA = this.exitsA[0]; this.exitB = this.exitsB[0];
    this.sense = new ExitSense(info.nearExit["46"] ?? info.nearExit.any);
    this.buildHolds();
    this.px = 0; this.pz = 0; this.yaw = this.world.yawToward(this.world.cr, this.world.sr);
    this.py = this.world.groundY(0, 0, 0);
    addEventListener("resize", this.onResize); addEventListener("keydown", this.onKey); addEventListener("keyup", this.onKeyUp);
    document.addEventListener("pointerlockchange", this.onLockChange); document.addEventListener("mousemove", this.onMouse);
    this.renderer.domElement.addEventListener("click", this.onClick);
    this.onResize();
    (window as unknown as { __l16?: Engine }).__l16 = this;
  }

  async load(report: Report) {
    report(0.05); await breathe();
    if (this.disposed) return;
    const t0 = performance.now(); let target = 1;
    for (;;) {
      if (this.disposed) return;
      this.streamer.update(this.px, this.pz, 14, false);
      const left = this.streamer.pending(); target = Math.max(target, left + 1);
      report(0.08 + 0.8 * (1 - left / target));
      if (left === 0 && this.streamer.readyAround(this.px, this.pz, 3)) break;
      if (performance.now() - t0 > 40000) break;
      await breathe();
    }
    if (this.disposed) return;
    this.applyLook(); this.updateUniforms(0);
    report(0.92);
    await warmUp(this.renderer, this.scene, this.camera);
    if (this.disposed) return;
    report(1);
    this.last = performance.now();
    const loop = (now: number) => { if (this.disposed) return; this.raf = requestAnimationFrame(loop); this.frame(now); };
    this.raf = requestAnimationFrame(loop);
  }
  lock() { this.audio.start(); this.audio.attach(this.guides); this.renderer.domElement.requestPointerLock?.(); }
  private untune?: () => void;
  dispose() { this.untune?.();
    this.disposed = true; cancelAnimationFrame(this.raf);
    removeEventListener("resize", this.onResize); removeEventListener("keydown", this.onKey); removeEventListener("keyup", this.onKeyUp);
    document.removeEventListener("pointerlockchange", this.onLockChange); document.removeEventListener("mousemove", this.onMouse);
    this.renderer.domElement.removeEventListener("click", this.onClick);
    this.renderer.domElement.style.filter = ""; this.renderer.domElement.style.transform = "";
    if (document.pointerLockElement) document.exitPointerLock();
    this.audio.dispose(); this.guides.dispose(); this.streamer.dispose();
    this.sky.geometry.dispose(); (this.sky.material as THREE.Material).dispose();
    this.island.geometry.dispose(); (this.island.material as THREE.Material).dispose();
    for (const c of [...this.holds.children]) { this.holds.remove(c); const g = (c as THREE.Mesh).geometry; if (g && g !== this.holdCapGeo) g.dispose(); }
    for (const c of [...this.bursts.children]) { this.bursts.remove(c); (c as THREE.Mesh).geometry?.dispose(); }
    for (const g of this.supplyMeshes.values()) this.scene.remove(g);
    this.supplyMeshes.clear();
    if (this.P) { this.P.pts.geometry.dispose(); (this.P.pts.material as THREE.Material).dispose(); this.P = null; }
    this.holdMats.forEach((m) => m.dispose()); this.holdCapGeo.dispose();
    this.burstMat?.dispose(); this.bottleGeo.dispose(); this.bottleMat.dispose();
    this.nearMat.dispose(); this.farMat.dispose(); this.vegMat.dispose(); this.noise.dispose(); this.leaf.dispose();
    THREE.ColorManagement.enabled = this.prevColorMgmt;
    this.renderer.dispose(); this.renderer.domElement.remove();
    if ((window as unknown as { __l16?: Engine }).__l16 === this) delete (window as unknown as { __l16?: Engine }).__l16;
  }

  private onResize = () => {
    const w = this.host.clientWidth || innerWidth, h = this.host.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    addPx(this.U, (h * this.renderer.getPixelRatio() * 0.5) / Math.tan((this.camera.fov * Math.PI) / 360));
    if (this.U.uPx) this.U.uPx.value = (h * this.renderer.getPixelRatio() * 0.5) / Math.tan((this.camera.fov * Math.PI) / 360);
  };
  private onClick = () => { if (!this.locked) this.lock(); };
  private onLockChange = () => { this.locked = document.pointerLockElement === this.renderer.domElement; this.cb.onLock(this.locked); if (!this.locked) { this.keys.clear(); } };
  private onMouse = (e: MouseEvent) => {
    if (!this.locked || this.climb) return;
    this.yaw -= e.movementX * 0.0022; this.pitch = clamp(this.pitch - e.movementY * 0.0022, -1.5, 1.5);
  };
  private onKey = (e: KeyboardEvent) => {
    if (e.repeat) return;
    if (e.code === "Backquote") { this.devMode = !this.devMode; return; }
    this.keys.add(e.code); this.pressed.add(e.code);
    if (["Space", "ArrowUp", "ArrowDown"].includes(e.code) && this.locked) e.preventDefault();
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };

  private say(text: string, secs = 7, force = false) { if (this.shift?.on && !force) return; this.msg = text; this.msgUntil = this.time + secs; this.msgReal = performance.now() + secs * 1000; }
  private msgReal = 0;
  private ground(x: number, z: number) { return this.world.groundY(x, z, this.u); }
  frostAt(x: number, z: number) { return this.world.frost(x, z, this.u, this.epi.x, this.epi.y); }
  private exitsA: Site[] = []; private exitsB: Site[] = [];
  private pickExit(sand: boolean): Site[] { return spreadExits(this.world, this.seed, sand); }
  private trackExits() {
    if (this.climb || this.leaving !== 0) return;
    const near = (list: Site[], cur: Site, x: (q: Site) => number, z: (q: Site) => number) => {
      const d = (q: Site) => Math.hypot(x(q) - this.px, z(q) - this.pz), best = list.reduce((m, q) => (d(q) < d(m) ? q : m), cur);
      return d(best) < d(cur) - 10 ? best : cur;
    };
    const a = near(this.exitsA, this.exitA, (q) => q.x, (q) => q.z), b = near(this.exitsB, this.exitB, (q) => q.px, (q) => q.pz);
    if (a === this.exitA && b === this.exitB) return;
    const newTree = a !== this.exitA; this.exitA = a; this.exitB = b;
    if (newTree) this.buildHolds();
    this.sense.reset(); this.refreshPads(true);
  }
  exitPos() { return this.mode === "A" ? { x: this.exitA.x, z: this.exitA.z } : { x: this.exitB.px, z: this.exitB.pz }; }
  private buildHolds() {
    for (const c of [...this.holds.children]) { this.holds.remove(c); const g = (c as THREE.Mesh).geometry; if (g && g !== this.holdCapGeo) g.dispose(); }
    const sx = this.exitA, base = this.ground(sx.x, sx.z), scale = sx.treeH / 26;
    for (let v = 0; v < 4; v++) {
      const pts: THREE.Vector3[] = [], rad = 0.11 - v * 0.015, mat = this.holdMats[v % 2];
      for (let k = 0; k <= 24; k++) {
        const y = k * 0.75, th = 0.5 + (v - 1.5) * 0.28 + Math.sin(y * (0.5 + v * 0.13) + v * 2) * 0.22;
        const r = trunkRadius({ ...LANDMARK_TREE, seed: 3 }, y / scale, th + sx.ang) * scale + 0.14;
        pts.push(new THREE.Vector3(sx.x + Math.cos(th) * r, base + y, sx.z + Math.sin(th) * r));
      }
      this.holds.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, rad, 6), mat));
      for (const end of [pts[0], pts[pts.length - 1]]) {
        const cap = new THREE.Mesh(this.holdCapGeo, mat); cap.position.copy(end); cap.scale.setScalar(rad); this.holds.add(cap);
      }
    }
    this.U.uSandTree.value.set(this.exitA.x, this.exitA.z, 1);
  }
  teleport(x: number, z: number, yaw?: number, pitch?: number) {
    this.px = x; this.pz = z; this.py = this.ground(x, z); this.vx = this.vz = 0; if (yaw !== undefined) this.yaw = yaw; if (pitch !== undefined) this.pitch = pitch;
  }
  viewpoint(n: number): { x: number; z: number; yaw: number; pitch: number } {
    const w = this.world;
    if (n === 1) { const v = w.vista(); return { x: v.x, z: v.z, yaw: w.yawToward(w.cr, w.sr) + 0.1, pitch: -0.07 }; }
    if (n === 2) {
      for (let k = 0; k < 24; k++) {
        const a = w.ar + Math.PI * 0.5 + (k % 2 ? 1 : -1) * Math.floor(k / 2) * 0.25, x = Math.cos(a) * 100, z = Math.sin(a) * 100;
        if (w.riverDist(x, z) > 22 && w.slopeAt(x, z) < 0.35 && w.blade(x, z).out > 25 && !w.padAt(x, z, 16)) return { x, z, yaw: w.yawToward(Math.cos(a), Math.sin(a)) + 0.4, pitch: 0.02 };
      }
      return { x: 100, z: 0, yaw: 0, pitch: 0 };
    }
    const sites = w.sitesNear(0, 0, 260).filter((s) => w.riverDist(s.x, s.z) > 30).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    const s = sites[0] ?? w.sitesNear(0, 0, 900)[0];
    for (let k = 0; k < 16; k++) {
      const a = k * 0.4, x = s.x + Math.cos(a) * 52, z = s.z + Math.sin(a) * 52;
      if (w.blade(x, z).out > 20 && w.riverDist(x, z) > 8 && w.slopeAt(x, z) < 0.5 && !w.padAt(x, z, 10)) return { x, z, yaw: w.yawToward(s.x - x, s.z - z), pitch: 0.34 };
    }
    return { x: s.x + 52, z: s.z, yaw: w.yawToward(-1, 0), pitch: 0.34 };
  }
  setClock(phase: number) { this.dayStart = phase * 780 - this.time; }
  settle() { for (let i = 0; i < 4; i++) this.streamer.update(this.px, this.pz, 1e9, true); this.refreshPads(true); }
  goView(n: number) { const v = this.viewpoint(n); this.teleport(v.x, v.z, v.yaw, v.pitch); }
  setState(b: boolean) { this.shift.on = false; this.mode = b ? "B" : "A"; this.u = b ? 1 : 0; this.epi.set(this.px, this.pz); this.py = this.ground(this.px, this.pz); }
  setShift(p: number, dir: number = 1) {
    if (!this.shift.on) this.startShift(dir > 0 ? 1 : -1);
    this.shift.t = p * SHIFT_SECONDS; this.forceRun = true;
  }

  startShift(dir: 1 | -1 = this.mode === "A" ? 1 : -1) {
    if (this.shift.on) return;
    this.shift = { on: true, t: 0, dir, hurt: false, said: new Set() };
    this.epi.set(this.px, this.pz);
    this.sense.reset(); this.refreshPads(true);
    this.makeBursts(dir);
    this.shiftIndex++;
  }
  private makeBursts(dir: number) {
    this.cinema(-1);
      for (const c of [...this.bursts.children]) { this.bursts.remove(c); (c as THREE.Mesh).geometry.dispose(); }
    if (dir < 0) return;
    const w = this.world, rocks = this.streamer.boulders(this.px, this.pz, 150).filter((b) => w.blade(b.x, b.z).out > 22 && w.riverDist(b.x, b.z) > 10).slice(0, 7);
    const mat = (this.burstMat ??= burstMaterial(this.U, this.burstU));
    for (const b of rocks) {
      const pts: THREE.Vector3[] = []; let x = b.x, z = b.z, ok = true;
      for (let i = 0; i < 46 && ok; i++) {
        pts.push(new THREE.Vector3(x, w.baseH(x, z) + 0.14, z));
        const gx = w.baseH(x + 1, z) - w.baseH(x - 1, z), gz = w.baseH(x, z + 1) - w.baseH(x, z - 1), l = Math.hypot(gx, gz) || 1;
        x -= (gx / l) * 1.5 + (w.riverDist(x, z) < 6 ? 0 : 0); z -= (gz / l) * 1.5;
        if (w.blade(x, z).out < 6) ok = false;
      }
      if (pts.length < 6) continue;
      const pos: number[] = [], uv: number[] = [], idx: number[] = [];
      pts.forEach((p, i) => {
        const t = i / (pts.length - 1), n = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]); const sx = -n.z, sz = n.x, l = Math.hypot(sx, sz) || 1, hw = lerp(0.7, 1.6, t);
        for (const s of [-1, 1]) { pos.push(p.x + (sx / l) * hw * s, w.baseH(p.x + (sx / l) * hw * s, p.z + (sz / l) * hw * s) + 0.14, p.z + (sz / l) * hw * s); uv.push(s * 0.5 + 0.5, t); }
        if (i < pts.length - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
      });
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.renderOrder = 3; this.bursts.add(m);
    }
  }
  private cinema(t: number) {
    const cv = this.renderer.domElement;
    const on = t >= 0;
    const peak = on ? smooth(22, 34, t) * (1 - smooth(48, 58, t)) : 0;
    if (on) this.shake = Math.max(this.shake, smooth(8, 30, t) * (1 - smooth(48, 58, t)) * 0.9);
    const w = Math.sin(t * 13) * Math.sin(t * 3.7);
    cv.style.filter = peak > 0.01 ? `contrast(${1 + 0.25 * peak}) saturate(${1 - 0.4 * peak}) hue-rotate(${w * 14 * peak}deg) blur(${Math.abs(w) * 1.6 * peak}px)` : "";
    cv.style.transform = peak > 0.01 ? `scale(${1 + 0.04 * peak}) skewX(${w * 1.2 * peak}deg)` : "";
  }

  private stepShift(dt: number) {
    const s = this.shift; s.t += dt; const p = clamp(s.t / SHIFT_SECONDS, 0, 1), toB = s.dir > 0;
    const ph = smooth(0.3, 0.92, p); this.u = toB ? ph : 1 - ph;
    if (s.t >= 1.5 && !s.said.has(0)) { s.said.add(0); this.say("I have a feeling something is changing.", 6, true); }
    this.cinema(s.t);
    if (s.t > 16 && !s.said.has(-1)) { s.said.add(-1); this.guides.gather(5, this.px, this.py + this.eye, this.pz); }
    if (s.t > 52 && !s.said.has(-2)) { s.said.add(-2); this.guides.dismiss(); }
    this.burstU.value = toB ? smooth(0.3, 0.7, p) : 0;
    if (s.t >= SHIFT_SECONDS) {
      s.on = false; this.mode = toB ? "B" : "A"; this.u = toB ? 1 : 0; this.nextShift = this.time + new RNG(hash32(this.seed, 9, this.shiftIndex)).range(120, 240);
      this.guideAt = this.time + 25; this.sense.reset(); this.refreshPads(true);
      for (const c of [...this.bursts.children]) { this.bursts.remove(c); (c as THREE.Mesh).geometry.dispose(); }
    }
    const b = this.world.blade(this.px, this.pz);
    if (s.dir > 0 && s.t > 17 && b.out < 1.5) {
      const e = 1.2, gx = this.world.blade(this.px + e, this.pz).out - this.world.blade(this.px - e, this.pz).out, gz = this.world.blade(this.px, this.pz + e).out - this.world.blade(this.px, this.pz - e).out, gl = Math.hypot(gx, gz) || 1;
      this.px += (gx / gl) * 9 * dt; this.pz += (gz / gl) * 9 * dt;
      if (!s.hurt) { s.hurt = true; this.health = Math.max(0.05, this.health - 0.18); this.shake = 1; this.say("The ground throws you clear.", 5); }
    }
  }

  private applyLook() {
    const U = this.U, w = this.shift.on ? (this.shift.dir > 0 ? smooth(0.55, 1, this.shift.t / SHIFT_SECONDS) : 1 - smooth(0.55, 1, this.shift.t / SHIFT_SECONDS)) : (this.mode === "B" ? 1 : 0);
    this.bState = w;
    const phase = ((this.time + this.dayStart) % 780) / 780, el = 0.32 * Math.sin(phase * Math.PI * 2), az = phase * Math.PI * 2 * 0.5 + this.world.ar;
    const day = smooth(-0.05, 0.12, el), night = 1 - smooth(-0.12, 0.05, el);
    const vv = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const mix3 = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t);
    const sunB = vv(Math.cos(az) * Math.cos(Math.max(el, 0.12)), Math.max(el, 0.12), Math.sin(az) * Math.cos(Math.max(el, 0.12))).normalize();
    U.uSunDir.value.copy(mix3(vv(0.25, 0.1, -0.95).normalize(), sunB, w)).normalize();
    U.uSunCol.value.copy(mix3(vv(0.2, 0.28, 0.4).multiplyScalar(0.55), mix3(vv(0.03, 0.05, 0.1), vv(0.55, 0.55, 0.54), day), w));
    U.uAmbSky.value.copy(mix3(vv(0.3, 0.43, 0.6).multiplyScalar(1.6), mix3(vv(0.16, 0.24, 0.36), vv(0.48, 0.56, 0.68), day), w));
    U.uAmbGnd.value.copy(mix3(vv(0.2, 0.31, 0.4), mix3(vv(0.07, 0.11, 0.19), vv(0.28, 0.36, 0.5), day), w));
    U.uHaze.value.copy(mix3(vv(0.3, 0.45, 0.63), mix3(vv(0.07, 0.12, 0.19), vv(0.58, 0.69, 0.82), day), w));
    U.uFogD.value = lerp(0.014, 0.0022, w); U.uFogK.value = lerp(0.07, 0.05, w); U.uFogY.value = lerp(6, 4, w); U.uFogBase.value = lerp(0.0016, 0.0011, w);
    U.uMixG.value = w; U.uDay.value = day; U.uNight.value = night * w;
  }
  private updateUniforms(dt: number) {
    const U = this.U; U.uTime.value += dt; U.uU.value = this.u; U.uEpi.value.copy(this.epi);
    const p = this.shift.on ? this.shift.t / SHIFT_SECONDS : 0;
    U.uProg.value = p; U.uCrack.value = this.shift.on ? smooth(0.12, 0.3, p) * (1 - smooth(0.45, 0.6, p)) : 0;
    this.sky.position.copy(this.camera.position);
  }
  private refreshPads(force = false) {
    if (!force && this.time < this.padRefresh) return; this.padRefresh = this.time + 0.5;
    const arr = this.U.uPads.value as THREE.Vector4[], sites = this.world.sitesNear(this.px, this.pz, 260).sort((a, b) => Math.hypot(a.px - this.px, a.pz - this.pz) - Math.hypot(b.px - this.px, b.pz - this.pz));
    for (let i = 0; i < 10; i++) { const s = sites[i]; if (s) arr[i].set(s.px, s.pz, this.exitsB.some((q) => q.id === s.id) ? 1 : 0, 1); else arr[i].set(0, 0, 0, 0); }
  }

  private makeParticles() {
    const n = 900, pos = new Float32Array(n * 3), d = new Float32Array(n * 4), c = new Float32Array(n * 3), vel = new Float32Array(n * 3), life = new Float32Array(n), max = new Float32Array(n);
    const rng = new RNG(5);
    for (let i = 0; i < 260; i++) {
      pos.set([rng.range(-14, 14), rng.range(-2, 14), rng.range(-14, 14)], i * 3); d.set([0.035, 0, 0, 0.5], i * 4); c.set([0.62, 0.75, 0.9], i * 3); vel[i * 3 + 1] = -rng.range(0.5, 1.0);
    }
    for (let i = 260; i < 310; i++) {
      pos.set([rng.range(-16, 16), rng.range(-1, 12), rng.range(-16, 16)], i * 3); d.set([0.28, 1, rng.range(0, 6), 0.8], i * 4); c.set([0.1, 0.22, 0.17], i * 3); vel[i * 3 + 1] = -rng.range(0.25, 0.45); life[i] = rng.range(0, 6);
    }
    for (let i = 420; i < 700; i++) {
      pos.set([rng.range(-16, 16), rng.range(-1, 10), rng.range(-16, 16)], i * 3); d.set([0.05, 2, 0, 0], i * 4); c.set([0.85, 0.95, 1], i * 3); vel[i * 3 + 1] = -rng.range(0.05, 0.2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aD", new THREE.BufferAttribute(d, 4)); g.setAttribute("aC", new THREE.BufferAttribute(c, 3));
    const pts = new THREE.Points(g, particleMaterial(this.U)); pts.frustumCulled = false; pts.renderOrder = 10; this.scene.add(pts);
    this.P = { pts, n, pos, d, c, vel, life, max };
  }
  private puff(x: number, y: number, z: number, n: number, col: [number, number, number], speed: number, size: number, life: number, breath = false) {
    const P = this.P!;
    for (let k = 0; k < n; k++) {
      const i = breath ? 700 + ((this.pCursor++ % 200)) : 310 + ((this.pCursor++ % 110));
      const a = Math.random() * 6.28, s = speed * (0.4 + Math.random() * 0.6);
      P.pos.set([x, y, z], i * 3);
      P.vel.set(breath ? [Math.cos(this.yaw + Math.PI / 2) * -0 + (-Math.sin(this.yaw)) * speed, 0.12 + Math.random() * 0.1, -Math.cos(this.yaw) * speed] : [Math.cos(a) * s, 0.8 + Math.random() * speed, Math.sin(a) * s], i * 3);
      P.d.set([size * (0.7 + Math.random() * 0.6), breath ? 2 : (this.bState > 0.5 ? 2 : 1), Math.random() * 6.28, breath ? 0.32 : 0.8], i * 4);
      P.c.set(col, i * 3); P.life[i] = life; P.max[i] = life;
    }
  }
  private stepParticles(dt: number) {
    const P = this.P!, A = 1 - this.bState, B = this.bState, cx = this.px, cz = this.pz, cy = this.py;
    const wrap = (i: number, rx: number, ry0: number, ry1: number) => {
      let dx = P.pos[i * 3] - cx, dz = P.pos[i * 3 + 2] - cz;
      if (dx > rx) P.pos[i * 3] -= 2 * rx; else if (dx < -rx) P.pos[i * 3] += 2 * rx;
      if (dz > rx) P.pos[i * 3 + 2] -= 2 * rx; else if (dz < -rx) P.pos[i * 3 + 2] += 2 * rx;
      if (P.pos[i * 3 + 1] < cy + ry0) P.pos[i * 3 + 1] += ry1 - ry0; else if (P.pos[i * 3 + 1] > cy + ry1) P.pos[i * 3 + 1] -= ry1 - ry0;
      dx = 0; dz = 0;
    };
    const t = this.U.uTime.value;
    for (let i = 0; i < 260; i++) {
      P.pos[i * 3 + 1] += P.vel[i * 3 + 1] * dt; P.pos[i * 3] += Math.sin(t * 0.5 + i) * 0.04 * dt; wrap(i, 14, -2, 14); P.d[i * 4 + 3] = 0.55 * A * (1 - this.shake * 0);
    }
    for (let i = 260; i < 310; i++) {
      P.pos[i * 3 + 1] += P.vel[i * 3 + 1] * dt; P.pos[i * 3] += Math.sin(t * 0.7 + i * 1.3) * 0.35 * dt; P.pos[i * 3 + 2] += Math.cos(t * 0.6 + i) * 0.3 * dt;
      P.d[i * 4 + 2] += dt * (0.6 + (i % 5) * 0.2); wrap(i, 16, -1, 12); P.d[i * 4 + 3] = 0.85 * A;
    }
    for (let i = 420; i < 700; i++) { P.pos[i * 3 + 1] += P.vel[i * 3 + 1] * dt; P.pos[i * 3] += Math.sin(t * 0.3 + i) * 0.1 * dt; wrap(i, 16, -1, 10); P.d[i * 4 + 3] = (0.35 + 0.65 * Math.abs(Math.sin(t * 1.7 + i))) * B * 0.8; }
    const lowg = this.bState > 0.5 ? 5 : 1.5;
    for (let i = 310; i < 420; i++) {
      if (P.life[i] <= 0) { P.d[i * 4 + 3] = 0; continue; }
      P.life[i] -= dt; P.vel[i * 3 + 1] -= lowg * dt;
      P.pos[i * 3] += P.vel[i * 3] * dt; P.pos[i * 3 + 1] += P.vel[i * 3 + 1] * dt; P.pos[i * 3 + 2] += P.vel[i * 3 + 2] * dt;
      const gy = this.world.baseH(P.pos[i * 3], P.pos[i * 3 + 2]) + 0.04;
      if (P.pos[i * 3 + 1] < gy) { P.pos[i * 3 + 1] = gy; P.vel[i * 3] *= 0.8; P.vel[i * 3 + 2] *= 0.8; P.vel[i * 3 + 1] = 0; }
      P.d[i * 4 + 3] = 0.85 * Math.min(1, P.life[i] / 0.8);
    }
    for (let i = 700; i < 900; i++) {
      if (P.life[i] <= 0) { P.d[i * 4 + 3] = 0; continue; }
      P.life[i] -= dt; P.pos[i * 3] += P.vel[i * 3] * dt; P.pos[i * 3 + 1] += P.vel[i * 3 + 1] * dt; P.pos[i * 3 + 2] += P.vel[i * 3 + 2] * dt;
      const k = 1 - P.life[i] / P.max[i]; P.d[i * 4] = 0.16 + k * 0.35; P.d[i * 4 + 3] = 0.3 * Math.sin(Math.min(1, k * 1.4) * Math.PI);
    }
    (P.pts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true; (P.pts.geometry.attributes.aD as THREE.BufferAttribute).needsUpdate = true; (P.pts.geometry.attributes.aC as THREE.BufferAttribute).needsUpdate = true;
  }

  private frame(now: number) {
    const dt = Math.min(0.05, Math.max(0.0005, (now - this.last) / 1000)); this.last = now;
    this.frames++; this.fpsT += dt; if (this.fpsT >= 1) { this.fps = Math.round(this.frames / this.fpsT); this.frames = 0; this.fpsT = 0; }
    const playing = this.locked || this.forceRun;
    if (playing) this.simulate(dt);
    else this.pressed.clear();
    this.streamer.update(this.px, this.pz, playing ? 3.5 : 8);
    this.applyLook(); this.updateUniforms(playing ? dt : 0);
    const eyeY = this.py + this.eye + this.jump.y;
    const sh = this.shake * 0.05;
    if (this.climb) { } else {
      this.camera.position.set(this.px + (Math.random() - 0.5) * sh, eyeY + (Math.random() - 0.5) * sh, this.pz + (Math.random() - 0.5) * sh);
      this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
      this.head.apply(this.camera, this.jump.airborne, this.jump.y);
    }
    this.camera.updateMatrixWorld();
    if (playing) applyZoom(this.camera);
    this.U.uTime.value = this.U.uTime.value;
    this.renderer.render(this.scene, this.camera);
    if (now - this.lastHud > 100) { this.lastHud = now; this.pushHud(); }
  }

  private simulate(dt: number) {
    this.time += dt; this.shake = Math.max(0, this.shake - dt * 1.5);
    const w = this.world;
    if (this.climb) this.stepClimb(dt);
    else this.stepPlayer(dt);
    if (!this.shift.on && this.time >= this.nextShift && !this.climb && this.leaving === 0) this.startShift();
    if (this.shift.on) this.stepShift(dt);
    this.sanity = Math.max(0, Math.min(1, this.sanity + dt * (this.cold > 0.3 ? -0.006 : -0.0008)));
    const F = this.frostAt(this.px, this.pz), here = Math.max(F, this.mode === "B" && !this.shift.on ? 1 : 0);
    this.sheltered = here > 0.5 && w.sheltered(this.px, this.pz);
    if (here > 0.5) this.cold = clamp(this.cold + (this.sheltered ? -0.012 : 0.0036) * dt, 0, 1);
    else this.cold = clamp(this.cold - 0.012 * dt, 0, 1);
    for (const [lv, text] of [[0.3, "Your fingertips have gone quiet. A hollow in the ice, or the foot of a glacier, would be out of the wind."], [0.55, "The cold is in your chest now. Find shelter before it is in your thinking."], [0.8, "You cannot stop shaking. Almond Water helps. Shelter helps more."]] as [number, string][])
      if (this.cold > lv && this.coldSaid < lv) { this.coldSaid = lv; this.say(text, 9); }
    if (this.cold < 0.2) this.coldSaid = 0;
    if (this.cold > 0.85) this.health = Math.max(0, this.health - 0.01 * dt); else if (this.cold < 0.3 && this.health < 1) this.health = Math.min(1, this.health + 0.008 * dt);
    if (this.health <= 0) { this.health = 0.0001; this.forceRun = false; this.cb.onDeath(); }
    this.fade += (this.fadeTarget - this.fade) * Math.min(1, dt * 1.4);
    if (this.leaving > 0) { this.leaving -= dt; if (this.leaving <= 0) { this.leaving = -1; this.cb.onExit(46); } }
    this.stepParticles(dt); this.stepSupplies(); this.refreshPads();
    this.stepGuides(dt); this.stepSense(); this.stepAudio(dt);
    if (this.time > this.hintAt && this.mode === "A" && !this.shift.on && this.time > this.msgUntil + 4) { this.hintAt = this.time + 140 + Math.random() * 80; this.say(info.hints[Math.floor(Math.random() * info.hints.length)], 8); }
    if (this.cold > 0.05 || this.bState > 0.4) {
      this.breathAt -= dt;
      if (this.breathAt <= 0) { this.breathAt = 3.2 + Math.random(); const f = (this.bState > 0.4 ? 1 : 0.6); this.puff(this.px - Math.sin(this.yaw) * 0.4, this.py + this.eye + this.jump.y - 0.12, this.pz - Math.cos(this.yaw) * 0.4, Math.round(6 * f), [0.9, 0.95, 1], 0.55, 0.2, 1.8, true); }
    }
    this.pressed.clear();
  }

  private stepPlayer(dt: number) {
    const k = this.keys, w = this.world;
    const crouch = k.has("KeyC"), fwd = (k.has("KeyW") ? 1 : 0) - (k.has("KeyS") ? 1 : 0), str = (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0);
    const moving = fwd !== 0 || str !== 0;
    const st = stepStamina(this.stamina, this.tired, k.has("ShiftLeft") && !crouch, moving, dt); this.stamina = st.stamina; this.tired = st.tired;
    const speed = crouch ? CROUCH_SPEED : st.run ? 5.8 : 3.5;
    let ax = 0, az = 0;
    if (moving) { const l = Math.hypot(fwd, str), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); ax = ((-sy * fwd + cy * str) / l) * speed; az = ((-cy * fwd - sy * str) / l) * speed; }
    const a = 1 - Math.exp(-dt * (moving ? 9 : 12));
    this.vx += (ax - this.vx) * a; this.vz += (az - this.vz) * a;
    const dx = this.vx * dt, dz = this.vz * dt, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2));
    const Fnow = this.frostAt(this.px, this.pz), circles = this.streamer.circlesNear(this.px, this.pz);
    for (let i = 0; i < n; i++) {
      const sx = dx / n, sz = dz / n; const tryMove = (mx: number, mz: number) => {
        const nx = this.px + mx, nz = this.pz + mz, len = Math.hypot(mx, mz);
        if (len < 1e-6) return true;
        if ((this.ground(nx, nz) - this.ground(this.px, this.pz)) / len > SLOPE_MAX) return false;
        if (w.blocked(nx, nz, Fnow) && !w.blocked(this.px, this.pz, Fnow)) return false;
        this.px = nx; this.pz = nz; return true;
      };
      if (!tryMove(sx, sz)) { if (!tryMove(sx, 0)) tryMove(0, sz); }
      for (const c of circles) {
        if (!c.keep && this.world.sink(this.frostAt(c.x, c.z)) > 0.3) continue;
        const ddx = this.px - c.x, ddz = this.pz - c.z, d = Math.hypot(ddx, ddz), R = solidRadius(c, ddx, ddz) + PR;
        if (d < R) { const kx = d > 1e-4 ? ddx / d : 1, kz = d > 1e-4 ? ddz / d : 0; this.px = c.x + kx * R; this.pz = c.z + kz * R; }
      }
    }
    if (w.blocked(this.px, this.pz, Fnow)) {
      const e = 1, gx = w.riverDist(this.px + e, this.pz) - w.riverDist(this.px - e, this.pz), gz = w.riverDist(this.px, this.pz + e) - w.riverDist(this.px, this.pz - e), gl = Math.hypot(gx, gz) || 1;
      this.px += (gx / gl) * 4 * dt; this.pz += (gz / gl) * 4 * dt; this.cold = clamp(this.cold + 0.04 * dt, 0, 1);
      if (!this.shift.hurt) { this.say("The river has frozen around your legs. You drag yourself out.", 6); this.health = Math.max(0.05, this.health - 0.1); this.shift.hurt = true; }
    }
    this.py = this.ground(this.px, this.pz);
    this.eye = stepEye(this.eye, crouch ? CROUCH_EYE : EYE, dt);
    this.jump.gravity = this.bState > 0.5 ? 17 : LOW_G;
    const want = this.pressed.has("Space") && !crouch;
    this.jump.step(want, dt, 3.6);
    if (want && this.jump.airborne) { this.audio.land(this.surf, 0.3); }
    const air = this.jump.airborne;
    if (this.wasAir && !air) this.land();
    this.wasAir = air;
    const sp = Math.hypot(this.vx, this.vz);
    this.surf = this.surfaceHere();
    if (sp > 0.3 && !air) {
      this.bob += sp * dt * 2.2; this.stride += sp * dt;
      if (this.stride > (st.run ? 2.2 : crouch ? 1.2 : 1.65)) { this.stride = 0; this.audio.step(this.surf, st.run, crouch); }
    }
    if (this.pressed.has("KeyE")) this.use();
    if (this.pressed.has("Digit1") && !this.devMode) this.drink();
    if (!this.devMode) this.useOther();
    if (this.devMode) this.devKeys();
    this.stepExitCheck(dt);
  }
  private surfaceHere(): Surface {
    for (const c of this.streamer.circlesNear(this.px, this.pz)) if (c.kind === "log" && Math.hypot(this.px - c.x, this.pz - c.z) < c.r + 0.8) return "wood";
    return this.world.surface(this.px, this.pz, this.frostAt(this.px, this.pz));
  }
  private land() {
    const s = this.surf, litter = s === "litter" || s === "moss" || s === "mud";
    this.audio.land(s, 1);
    if (litter) this.puff(this.px, this.py + 0.08, this.pz, 34, [0.2, 0.24, 0.2], 1.7, 0.2, 3.6);
    else if (s === "snow" || s === "ice" || s === "floe") this.puff(this.px, this.py + 0.08, this.pz, 26, [0.9, 0.95, 1], 1.4, 0.2, 2.6);
    else if (s === "water") this.puff(this.px, this.py + 0.08, this.pz, 22, [0.55, 0.7, 0.85], 1.8, 0.12, 1.6);
    else if (s === "sand") this.puff(this.px, this.py + 0.08, this.pz, 24, [0.7, 0.58, 0.38], 1.3, 0.16, 2.4);
    else this.puff(this.px, this.py + 0.08, this.pz, 10, [0.4, 0.45, 0.5], 1.2, 0.1, 1.4);
  }

  private nearestSupply(): { s: Supply; d: number } | null {
    let best: { s: Supply; d: number } | null = null;
    for (const s of this.world.suppliesNear(this.px, this.pz, 4)) { if (this.taken.has(s.id)) continue; const d = Math.hypot(s.x - this.px, s.z - this.pz); if (!best || d < best.d) best = { s, d }; }
    return best;
  }
  private full() { return Object.values(this.inv).reduce((a, n) => a + n, 0) >= 6; }
  private use() {
    const sup = this.nearestSupply();
    if (sup && sup.d < 2.4) { if (this.full()) { this.say("Hands full. Drink one first.", 3); return; } this.taken.add(sup.s.id); this.inv.almond = (this.inv.almond || 0) + 1; this.say("Almond Water. Whoever left it did not need it any more, or meant you to find it.", 6); this.audio.land("wood", 0.2); this.removeSupply(sup.s.id); return; }
    if (this.canClimb() && !this.shift.on) this.startClimb();
  }
  private useOther() {
    const id = ({ Digit2: "food", Digit3: "flash", Digit4: "battery", Digit5: "bandage", Digit6: "bottle" } as Record<string, string>)[[...this.pressed].find((k) => k.startsWith("Digit")) ?? ""];
    if (!id || !(this.inv[id] > 0)) return;
    if (id !== "food") return this.say("Nothing here needs it.", 3);
    this.inv.food--; this.stamina = 1; this.tired = false; this.health = Math.min(1, this.health + 0.2);
    this.say("You eat a ration.", 3);
  }
  private drink() {
    if (!(this.inv.almond > 0)) return;
    this.inv.almond--; this.sanity = Math.min(1, this.sanity + 0.4); this.health = Math.min(1, this.health + 0.35); this.cold = Math.max(0, this.cold - 0.25); this.stamina = 1; this.tired = false;
    this.say("Almond Water. It tastes of almonds and of a warmer room.", 5);
  }
  private canClimb() { return this.mode === "A" && !this.shift.on && Math.hypot(this.px - this.exitA.x, this.pz - this.exitA.z) < this.exitA.trunkR * 1.3 + 5.5; }
  private startClimb() {
    this.climb = { i: 0, t: 0, from: this.camera.position.clone(), to: this.camera.position.clone(), yaw: this.yaw }; this.say("The vines hold. Sand sifts down from above.", 4); this.audio.land("sand", 0.3);
  }
  private stepClimb(dt: number) {
    const c = this.climb!, s = this.exitA;
    c.t += dt;
    const H = 15, rise = Math.min(H, Math.max(0, c.t - 0.8) * 1.6), y = rise + Math.sin(rise * 4.2) * 0.09, scale = s.treeH / 26;
    const r = trunkRadius({ ...LANDMARK_TREE, seed: 3 }, y / scale, 0.5 + s.ang) * scale + 1.0;
    const to = new THREE.Vector3(s.x + Math.cos(0.5) * r, this.ground(s.x, s.z) + y + 1.4, s.z + Math.sin(0.5) * r);
    this.camera.position.lerpVectors(c.from, to, smooth(0, 0.8, c.t));
    this.yaw = this.world.yawToward(s.x - to.x, s.z - to.z); this.pitch = 0.45; this.camera.rotation.set(this.pitch, this.yaw, Math.sin(rise * 2.1) * 0.025, "YXZ");
    const hand = Math.floor(rise / 0.75); if (hand > c.i) { c.i = hand; this.audio.step("wood", false, true); }
    if (rise >= H && this.leaving === 0) { this.fadeTarget = 1; this.leaving = 1.6; }
  }
  private stepExitCheck(dt: number) {
    this.prompt = "";
    if (this.shift.on) { this.padTime = 0; if (this.mode === "A" && Math.hypot(this.px - this.exitA.x, this.pz - this.exitA.z) < this.exitA.trunkR * 1.3 + 5.5) this.prompt = "The vines are moving. Wait for the land to settle."; return; }
    const sup = this.nearestSupply();
    if (sup && sup.d < 2.4) { this.prompt = this.full() ? "Hands full (6)" : "E  take Almond Water"; }
    else if (this.canClimb()) this.prompt = "E  climb the vines";
    if (this.mode === "B") {
      const s = this.exitB, ca = 0.9928, sa = 0.12, dx = this.px - s.px, dz = this.pz - s.pz, rx = dx * ca - dz * sa, rz = dx * sa + dz * ca;
      if (Math.hypot(rx, rz) < 5 && !this.jump.airborne) {
        this.padTime += dt; this.prompt = "stand on the sand " + "·".repeat(Math.min(5, Math.floor(this.padTime * 2)));
        if (this.padTime > 2.6 && this.leaving === 0) { this.say("The ice hums under the sand. It lets you through.", 4); this.fadeTarget = 1; this.leaving = 1.8; }
      } else this.padTime = Math.max(0, this.padTime - dt * 2);
    }
  }
  private supplyY(s: Supply) { return this.world.baseH(s.x, s.z); }
  private stepSupplies() {
    const near = this.world.suppliesNear(this.px, this.pz, 90), ids = new Set<string>();
    for (const s of near) {
      if (this.taken.has(s.id)) continue; ids.add(s.id);
      if (!this.supplyMeshes.has(s.id)) {
        const g = new THREE.Group();
        const bottle = new THREE.Mesh(this.bottleGeo, this.bottleMat);
        bottle.rotation.y = s.z; g.add(bottle);
        g.position.set(s.x, this.supplyY(s) - 0.01, s.z); g.rotation.y = s.x; this.scene.add(g); this.supplyMeshes.set(s.id, g);
      }
    }
    for (const [id, g] of this.supplyMeshes) if (!ids.has(id)) { this.scene.remove(g); this.supplyMeshes.delete(id); }
  }
  private removeSupply(id: string) { const g = this.supplyMeshes.get(id); if (g) { this.scene.remove(g); this.supplyMeshes.delete(id); } }

  private stepGuides(dt: number) {
    this.guides.update(dt, this.time, { x: this.px, y: this.py + this.eye, z: this.pz }, (x, z) => this.world.baseH(x, z));
    if (this.mode === "B" && !this.shift.on && !this.guides.active && this.time > this.guideAt) {
      const sups = this.world.suppliesNear(this.px, this.pz, 260).filter((s) => !this.taken.has(s.id)).sort((a, b) => Math.hypot(a.x - this.px, a.z - this.pz) - Math.hypot(b.x - this.px, b.z - this.pz));
      const toSupply = sups.length > 0 && (this.inv.almond || 0) < 2 && Math.random() < 0.65;
      const tgt = toSupply ? { x: sups[0].x, z: sups[0].z } : { x: this.exitB.px, z: this.exitB.pz };
      const a = Math.random() * 6.28, n = 5 + Math.floor(Math.random() * 3);
      this.guides.lead(n, this.px + Math.cos(a) * 18, this.py + 2.4, this.pz + Math.sin(a) * 18, tgt);
      if (Math.random() < 0.4) this.guides.lead(3 + Math.floor(Math.random() * 2), this.px + Math.cos(a + 1) * 30, this.py + 2.4, this.pz + Math.sin(a + 1) * 30, tgt);
      this.guideAt = this.time + 80 + Math.random() * 50;
      this.say(toSupply ? "Lights, again. They drift off toward something low and dark in the snow." : "Lights, again, in a crowd this time. They are going somewhere with purpose, and not quickly.", 7);
    }
  }
  private stepSense() {
    if (this.shift.on) return;
    this.trackExits();
    const e = this.exitPos(), line = this.sense.check(Math.hypot(e.x - this.px, e.z - this.pz), this.time, this.time < this.msgUntil);
    if (line) this.say(line, 8);
  }
  private stepAudio(dt: number) {
    const p = this.shift.on ? this.shift.t / SHIFT_SECONDS : 0, toB = this.shift.dir > 0;
    const w = this.world;
    this.riverNear = clamp(1 - (w.riverDist(this.px, this.pz) - 3) / 55, 0, 1);
    const silenced = this.shift.on ? (toB ? Math.min(6, Math.floor(this.shift.t / 2)) : 6 - Math.min(6, Math.floor(Math.max(0, this.shift.t - 30) / 3))) : this.mode === "B" ? 6 : 0;
    this.audio.update(dt, { shiftT: this.shift.on ? this.shift.t : -1, toB, mixB: this.bState, silenced, riverNear: this.riverNear, grind: this.shift.on ? smooth(0.15, 0.4, p) * (1 - smooth(0.85, 1, p)) : 0, sheltered: this.sheltered, cold: this.cold, x: this.px, y: this.py + this.eye, z: this.pz, yaw: this.yaw, rise: this.shift.on && p > 0.3 && p < 0.8 && toB, onFloe: this.surf === "floe" });
  }

  private devKeys() {
    const P = (c: string) => this.pressed.has(c);
    if (P("Digit1")) this.teleport(0, 0, this.world.yawToward(this.world.cr, this.world.sr), 0);
    if (P("Digit2")) this.goView(1);
    if (P("Digit3")) this.goView(2);
    if (P("Digit4")) this.goView(3);
    if (P("Digit5")) this.startShift();
    if (P("Digit6")) { this.setState(this.mode === "A"); this.say("[dev] state flipped instantly", 3); }
    if (P("Digit7")) { const e = this.exitPos(), a = this.mode === "A" ? this.exitA.ang + 1.1 : 0; this.teleport(e.x + (this.mode === "A" ? Math.cos(a) * 6 : 0), e.z + (this.mode === "A" ? Math.sin(a) * 6 : 0), this.world.yawToward(e.x - this.px, e.z - this.pz), 0.1); }
    if (P("Digit8")) { const s = this.world.suppliesNear(this.px, this.pz, 600).find((q) => !this.taken.has(q.id)); if (s) this.teleport(s.x + 2.5, s.z, this.world.yawToward(-1, 0), -0.3); }
    if (P("Digit9")) { this.guideAt = 0; this.guides.clear(); if (this.mode === "A") this.guides.gather(5, this.px, this.py + 1.6, this.pz); }
    if (P("Digit0")) { this.time += 120; this.nextShift -= 0; }
    if (P("KeyG")) this.nextShift = this.time + 1;
    if (P("KeyK")) this.cold = clamp(this.cold + 0.3, 0, 1);
  }

  private pushHud() {
    const msg = performance.now() < this.msgReal ? this.msg : "";
    const st = this.streamer.stats();
    const b = this.world.blade(this.px, this.pz);
    this.cb.onHud({
      msg, prompt: this.prompt || (this.padTime > 0 ? "" : ""), stamina: this.stamina, sanity: this.sanity, cold: this.cold, health: this.health, items: hudItems(this.inv), dev: this.devMode, fade: this.fade,
      progress: this.padTime / 2.6,
      sector: `${this.mode} u=${this.u.toFixed(2)} shift=${this.shift.on ? this.shift.t.toFixed(0) + "s" : "in " + Math.max(0, this.nextShift - this.time).toFixed(0) + "s"} #${this.shiftIndex} exitA=${Math.hypot(this.exitA.x - this.px, this.exitA.z - this.pz).toFixed(0)}m exitB=${Math.hypot(this.exitB.px - this.px, this.exitB.pz - this.pz).toFixed(0)}m chunks=${st.chunks} tris=${(st.tris / 1000).toFixed(0)}k q=${st.queue} stream=${this.streamer.lastMs.toFixed(1)}ms blade=${b.out.toFixed(0)}`,
      pos: `${this.px.toFixed(0)}, ${this.py.toFixed(1)}, ${this.pz.toFixed(0)} ${this.surf}`, fps: this.fps,
    });
  }
  circlesDebug(): Circle[] { return this.streamer.circlesNear(this.px, this.pz); }
}
