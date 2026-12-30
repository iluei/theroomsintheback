import { HeadMotion } from "../../../shared/player/head";
import { torchClick } from "../../../shared/player/torch-click";
import { tune } from "../../../shared/system/quality";
import { talkReady } from "../../../shared/people/talk";
import { trackCamera } from "../../../shared/system/dev-camera";
import { discover } from "../../../shared/outposts/outposts";
import { Gallium } from "../../../shared/objects/gallium";
import { bag, hudItems, ITEM_NAMES, takenFrom } from "../../../shared/player/inventory";
import { loadCharge, keepCharge } from "../../../shared/player/inventory";
import { batteryPackGeometry } from "../../../shared/objects/battery-pack";
import { applyZoom } from "../../../shared/player/zoom";
import { almondBottleGeometry } from "../../../shared/objects/almond-bottle";
import * as THREE from "three";
import { Builder, Baker, LightIndex, Occ, Part, createShared, haloGeometry, makeHaloMaterial, makeMaterial, type Shared } from "./gfx";
import { World, type Unit } from "./world";
import { Creatures } from "./creatures";
import { Crew, type Post } from "./crew";
import { RoomWorld, auditRoom } from "./rooms";
import { hash32 } from "./core";
import { isWide, type ArmKind } from "./hotel";
import { Sound } from "./audio";
import { disposeTextures, type TexId } from "./tex";
import { P, clamp, emptyLayout, hash01, type EngineCallbacks, type EngineOpts, type ExitSpec, type HudState, type Layout, type Ramp, type Rect } from "./core";
import { ExitSense } from "../../../shared/system/exit-sense";
import { CROUCH_EYE, CROUCH_SPEED, Jump, stepEye, stepStamina } from "../../../shared/player/move";
import { breathe, warmUp } from "../../../shared/system/load-step";
import info from "../info";


const MOVE = { walk: 2.3, run: 4.2, radius: 0.27, eye: 1.62 };
interface Entry { key: string; unit: Unit; parts: Part[]; bakers: Baker[]; stage: 0 | 1 | 2; group?: THREE.Group; geos: THREE.BufferGeometry[]; halo?: THREE.Points; center: [number, number]; radius: number }
interface Local { rects: Rect[]; ramps: Ramp[] }

export class Engine {
  private head = new HeadMotion();
  devMode = false; seed: number;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera: THREE.PerspectiveCamera;
  private sh: Shared = createShared(); private mats = new Map<TexId, THREE.ShaderMaterial>(); private haloMat: THREE.ShaderMaterial; private haloMatBlue: THREE.ShaderMaterial;
  private world: World; private hotel: World; private entries = new Map<string, Entry>(); private root = new THREE.Group();
  private creatures = new Creatures(); private crew = new Crew(); private sound: Sound | null = null;
  private raf = 0; private disposed = false; private last = performance.now(); private fpsAcc = 0; private fpsN = 0; private fps = 60; private hudT = 0;
  private keys = new Set<string>(); private paused = true; private ignoreMouse = 0; private ready = false;
  px = 0; pz = 11; py = 0; private vx = 0; private vz = 0; yaw = 0; pitch = 0; private eye: number = MOVE.eye; private crouch = false; private jump = new Jump();
  private stamina = 1; private tired = false; private sanity = 1; private torchOn = false; private torch = loadCharge(); private bob = 0; private stride = 0;
  private msg = ""; private msgT = 0; private prompt = ""; private tGame = 0; private fade = { v: 0, to: 1, speed: 1.2, then: null as (() => void) | null };
  private ending = false; private rest = false; private returnPos: { x: number; z: number; yaw: number } | null = null; private loadP = 0;
  private locals = new Map<string, Local>(); private stash: { entries: Map<string, Entry>; root: THREE.Group } | null = null; private grandN = 0; private armN: Record<string, number> = {}; private ratio = 1; private maxRatio = 1; private perfT = 0; private perfN = 0; private lightCache = new Map<string, number>();
  private step = 0;
  private sense = new ExitSense(info.nearExit.any);
  constructor(private container: HTMLElement, seed: number, private cb: EngineCallbacks, private opts: EngineOpts = {}) {
    this.seed = seed | 0 || 1; this.taken = takenFrom(this.seed);
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: !!opts.debug });
    this.untune = tune(this.renderer);
    this.maxRatio = Math.min(window.devicePixelRatio || 1, 1.5); this.ratio = this.maxRatio;
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h); this.renderer.setClearColor(0x0c0704);
    this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%"; container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(74, w / h, 0.12, 130); this.camera.rotation.order = "YXZ";
    trackCamera(this.camera);
    this.haloMat = makeHaloMaterial(this.sh); this.haloMatBlue = makeHaloMaterial(this.sh, [1, 0.5, 0.2]);
    this.hotel = new World(this.seed, "hotel"); this.world = this.hotel;
    this.scene.add(this.root); this.scene.add(this.creatures.group); this.scene.add(this.crew.group);
    this.applyLook(); const s = this.world.spawn(); this.px = s.x; this.pz = s.z; this.yaw = s.yaw;
    this.bind(); (window as unknown as { __l5?: Engine }).__l5 = this;
  }
  private applyLook() { const l = this.world.look; this.sh.uFog.value.setRGB(l.fog[0], l.fog[1], l.fog[2]); this.sh.uFogD.value = l.fogD; this.sh.uAmb.value.setRGB(0, 0, 0); this.sh.uExp.value = l.exp; this.renderer.setClearColor(new THREE.Color(l.fog[0], l.fog[1], l.fog[2])); }
  private mat(t: TexId) { let m = this.mats.get(t); if (!m) { m = makeMaterial(t, this.sh); this.mats.set(t, m); } return m; }
  async load() {
    const need0 = this.world.needed(this.px, this.pz, 1);
    this.fade.v = 0;
    while (!this.disposed) {
      const t0 = performance.now(); let did = true;
      while (did && performance.now() - t0 < 40) did = this.pump(true);
      const done = need0.filter((k) => this.entries.get(k)?.stage === 2).length;
      this.loadP = (done / need0.length) * 0.92; this.cb.onProgress(this.loadP);
      if (done >= need0.length) break; await breathe();
    }
    if (this.disposed) return;
    await warmUp(this.renderer, this.scene, this.camera); if (this.disposed) return; await this.prime(); if (this.disposed) return; this.ready = true; this.fade.v = 0; this.fade.to = 1; this.fade.speed = 0.9; this.cb.onProgress(1);
    this.loop();
  }
  private async prime() {
    this.sh.uFade.value = 1; const y0 = this.yaw;
    this.camera.position.set(this.px, this.py + MOVE.eye, this.pz); this.camera.updateMatrixWorld();
    this.renderer.compile(this.scene, this.camera);
    for (let k = 0; k < 4; k++) { this.camera.rotation.set(0, y0 + (k * Math.PI) / 2, 0); this.camera.updateMatrixWorld(); this.renderer.render(this.scene, this.camera); this.cb.onProgress(0.92 + (k + 1) * 0.02); await breathe(); }
    this.camera.rotation.set(0, y0, 0);
  }
  private units() { return this.world.needed(this.px, this.pz, 1); }
  private pump(burst = false): boolean {
    const t0 = performance.now();
    for (const key of this.units()) {
      let e = this.entries.get(key);
      if (!e) { const u = this.world.unit(key); e = { key, unit: u, parts: [], bakers: [], stage: 0, geos: [], center: [(u.bounds[0] + u.bounds[2]) / 2, (u.bounds[1] + u.bounds[3]) / 2], radius: Math.hypot(u.bounds[2] - u.bounds[0], u.bounds[3] - u.bounds[1]) / 2 }; this.entries.set(key, e); }
      if (e.stage === 2) continue;
      if (e.stage === 0) {
        if (e.parts.length < e.unit.parts.length) {
          const part = new Part(0, 0, 0), b = new Builder(false, emptyLayout()); b.begin(part); e.unit.parts[e.parts.length](b); e.parts.push(part);
        }
        if (e.parts.length >= e.unit.parts.length) {
          const bd = e.unit.bounds, keys = this.world.near(bd[0] - 12, bd[1] - 12, bd[2] + 12, bd[3] + 12), rects: Rect[] = [], lights = [];
          for (const k of keys) { const L = this.world.layout(k); rects.push(...L.rects); lights.push(...L.lights); }
          const occ = new Occ(bd[0] - 14, bd[1] - 14, Math.max(bd[2] - bd[0], bd[3] - bd[1]) + 28); occ.fill(rects);
          const li = new LightIndex(lights), amb = this.world.look.amb;
          e.bakers = e.parts.map((p) => new Baker(p, li, occ, amb)); e.stage = 1;
        }
      } else if (e.stage === 1) {
        const bk = e.bakers.find((x) => !x.done);
        if (bk) bk.step(burst ? 24 : 4);
        if (!e.bakers.find((x) => !x.done)) this.commit(e);
      }
      return true;
    }
    void t0; return false;
  }
  private commit(e: Entry) {
    e.group = new THREE.Group();
    for (const bk of e.bakers) for (const { tex, geo } of bk.geometries()) { const m = new THREE.Mesh(geo, this.mat(tex)); e.group.add(m); e.geos.push(geo); }
    const L = this.world.layout(e.key);
    if (L.flames.length) { const g = haloGeometry(L.flames); e.halo = new THREE.Points(g, this.world.zone === "hotel" ? this.haloMat : this.haloMatBlue); e.halo.frustumCulled = false; e.group.add(e.halo); e.geos.push(g); }
    e.parts = []; e.bakers = []; e.stage = 2; this.root.add(e.group);
  }
  private unload(e: Entry) { if (e.group) this.root.remove(e.group); for (const g of e.geos) g.dispose(); this.entries.delete(e.key); }
  private prune() {
    const keep = new Set(this.world.needed(this.px, this.pz, 1));
    for (const e of [...this.entries.values()]) if (!keep.has(e.key)) this.unload(e);
    this.world.prune(this.px, this.pz); if (this.locals.size > 60) this.locals.clear(); if (this.lightCache.size > 4000) this.lightCache.clear();
  }
  private local(x: number, z: number): Local {
    const k = Math.floor(x / 8) + "," + Math.floor(z / 8); let l = this.locals.get(k);
    if (!l) { const rects: Rect[] = [], ramps: Ramp[] = []; for (const key of this.world.near(Math.floor(x / 8) * 8 - 4, Math.floor(z / 8) * 8 - 4, Math.floor(x / 8) * 8 + 12, Math.floor(z / 8) * 8 + 12)) { const L = this.world.layout(key); rects.push(...L.rects); ramps.push(...L.ramps); } l = { rects, ramps }; this.locals.set(k, l); }
    return l;
  }
  free(x: number, z: number, r: number): boolean { for (const q of this.local(x, z).rects) if (x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r) return false; return true; }
  los(x0: number, z0: number, x1: number, z1: number): boolean { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.6); for (let s = 1; s < n; s++) { const t = s / n; if (!this.free(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, 0.02)) return false; } return true; }
  floorAt(x: number, z: number): number {
    let y = 0; for (const r of this.local(x, z).ramps) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) { const t = r.axis === 0 ? (x - r.x0) / (r.x1 - r.x0) : (z - r.z0) / (r.z1 - r.z0); y = Math.max(y, r.y0 + (r.y1 - r.y0) * t); }
    return y;
  }
  lightAt(x: number, y: number, z: number): number {
    const k = Math.round(x * 2) + "," + Math.round(z * 2); const c = this.lightCache.get(k); if (c !== undefined) return c;
    let s = 0; for (const key of this.world.near(x - 9, z - 9, x + 9, z + 9)) for (const l of this.world.layout(key).lights) { const dx = l.x - x, dz = l.z - z, dy = l.y - y, d2 = dx * dx + dy * dy + dz * dz; if (d2 < l.R * l.R) { const w = 1 - d2 / (l.R * l.R); s += (l.I / (d2 + 0.55)) * w * w; } }
    this.lightCache.set(k, s); return s;
  }
  private findFree(x: number, z: number, r = 0.4): [number, number] {
    if (this.free(x, z, r)) return [x, z];
    for (let rad = 0.25; rad < 6; rad += 0.25) for (let a = 0; a < 16; a++) { const t = (a / 16) * 6.283, nx = x + Math.cos(t) * rad, nz = z + Math.sin(t) * rad; if (this.free(nx, nz, r)) return [nx, nz]; }
    return [x, z];
  }
  private bind() {
    const el = this.renderer.domElement;
    window.addEventListener("keydown", this.onKeyDown); window.addEventListener("keyup", this.onKeyUp); window.addEventListener("blur", this.onBlur); window.addEventListener("resize", this.onResize);
    document.addEventListener("pointerlockchange", this.onLock); document.addEventListener("mousemove", this.onMouse); el.addEventListener("mousedown", this.onClick);
  }
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return; this.sound?.resume(); const k = e.code; this.keys.add(k);
    if (k === "Backquote") { this.devMode = !this.devMode; return; }
    if (this.paused || this.ending || !this.ready) return;
    if (this.devMode && /^Digit[0-9]$/.test(k)) { this.devGoto(Number(k.slice(5)) || 10); return; }
    if (this.devMode && (k === "Minus" || k === "Equal")) { this.devGoto(k === "Minus" ? 11 : 12); return; }
    if (k === "KeyE") { if (this.gallium?.near) { this.ending = true; this.say("It climbs your fingers, warm as blood.", 3); this.fade.to = 0; this.fade.speed = 0.6; this.fade.then = () => this.cb.onTravel(16); } else if (this.pick) this.take(); else this.interact(); }
    if (k === "Digit1") this.use("almond"); if (k === "Digit4") this.use("battery"); if (k === "Digit2") this.use("food");
    if (["Digit3", "Digit5", "Digit6"].includes(k)) this.say("Nothing here needs it.", 2.5);
    if (k === "KeyF" && (this.torch > 0.05 || this.torchOn)) { this.torchOn = !this.torchOn; torchClick(this.torchOn); }
    if (k === "Space") e.preventDefault();
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onBlur = () => { this.keys.clear(); this.vx = this.vz = 0; };
  private onResize = () => { const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight); this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.sh.uPx.value = h / (2 * Math.tan((74 * Math.PI) / 360)) * this.ratio; };
  private onClick = () => { if (!this.paused && !this.ending) this.interact(); };
  private onLock = () => { const l = document.pointerLockElement === this.renderer.domElement; this.paused = !l && !this.opts.fast; this.ignoreMouse = 4; this.keys.clear(); this.cb.onLock(l); };
  private onMouse = (e: MouseEvent) => {
    if (this.paused || (document.pointerLockElement !== this.renderer.domElement)) return; if (this.ignoreMouse > 0) { this.ignoreMouse--; return; }
    let dx = e.movementX, dy = e.movementY; if (!isFinite(dx) || !isFinite(dy) || Math.abs(dx) > 180 || Math.abs(dy) > 180) return;
    dx = clamp(dx, -90, 90); dy = clamp(dy, -90, 90); this.yaw -= dx * 0.0021; this.pitch = clamp(this.pitch - dy * 0.0021, -1.45, 1.45);
  };
  enableAudio() { this.sound ??= new Sound(); this.sound.resume(); }
  lock() {
    const el = this.renderer.domElement; this.enableAudio();
    try { const r = (el.requestPointerLock as unknown as (o?: object) => Promise<void> | void).call(el, { unadjustedMovement: true }); if (r && (r as Promise<void>).catch) (r as Promise<void>).catch(() => { try { el.requestPointerLock(); } catch { } }); } catch { try { el.requestPointerLock(); } catch { } }
  }
  private stairClimb: { x0: number; z0: number; x1: number; z1: number; rise: number; t: number; fx: number; fz: number; to: number } | null = null;
  private climbStep(dt: number) {
    const c = this.stairClimb; if (!c || this.paused) return;
    c.t += dt;
    const align = Math.min(1, c.t / 0.5), up = Math.max(0, Math.min(1, (c.t - 0.5) / 3));
    this.px = up > 0 ? c.x0 + (c.x1 - c.x0) * up : c.fx + (c.x0 - c.fx) * align;
    this.pz = up > 0 ? c.z0 + (c.z1 - c.z0) * up : c.fz + (c.z0 - c.fz) * align;
    this.py = c.rise * up;
    const face = Math.atan2(c.x0 - c.x1, c.z0 - c.z1), turn = Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw));
    this.yaw += turn * Math.min(1, dt * 6); this.pitch += (0.2 - this.pitch) * Math.min(1, dt * 4);
    const was = this.bob; this.bob += up > 0 && up < 1 ? dt * 11 : 0;
    if (Math.floor(this.bob / (Math.PI * 2)) !== Math.floor(was / (Math.PI * 2))) this.sound?.step("stone", false);
    if (up > 0.6) { this.fade.to = 0; this.fade.speed = 1; }
    if (up >= 1 && this.fade.v <= 0.02) { this.stairClimb = null; this.cb.onTravel(c.to); }
  }
  say(m: string, t = 4) { this.msg = m; this.msgT = t; }
  private loop = () => {
    if (this.disposed) return; this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    this.frame(dt, now / 1000);
  };
  frame(dt: number, t: number) {
    if (!this.paused && !this.ending) this.update(dt); else this.slice(dt);
    this.climbStep(dt);
    this.fadeStep(dt); this.sh.uFade.value = this.fade.v; this.sh.uTime.value = t;
    this.camera.position.set(this.px, this.py + this.eye + this.jump.y, this.pz); this.camera.rotation.set(this.pitch, this.yaw, 0); this.camera.updateMatrixWorld();
    if (!this.ending) this.head.apply(this.camera, this.jump.airborne, this.jump.y);
    this.sh.uCam.value.copy(this.camera.position); const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir); this.sh.uTdir.value.copy(dir); this.sh.uTorch.value = this.torchOn ? 1 : 0; this.sh.uSan.value = 1 - this.sanity;
    const f = this.sh.uF.value; for (let g = 0; g < 6; g++) f[g] = 1 + 0.07 * Math.sin(t * (1.3 + g * 0.37) + g * 2.1) + 0.045 * Math.sin(t * (2.9 + g * 0.53) + g * 5.3) + 0.025 * Math.sin(t * (7.1 + g) + g);
    f[6] = Math.sin(t * 0.7 + 1) > 0.96 ? 0.82 + 0.1 * Math.sin(t * 40) : 1 + 0.015 * Math.sin(t * 100); f[7] = 1;
    this.cull(); this.creatureStep(dt);
    if (!this.paused) this.adapt(dt);
    applyZoom(this.camera); this.water(t);
    this.renderer.render(this.scene, this.camera);
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.1; this.cb.onHud(this.hud()); }
  }
  private jets: THREE.Points[] = []; private pools: THREE.Mesh[] = [];
  private items = bag(); private taken = new Set<string>(); private pick: { key: string; id: "almond" | "battery" } | null = null; private drops: Record<string, THREE.Mesh> = {};
  private water(t: number) {
    const near = [...this.world.near(this.px - 30, this.pz - 30, this.px + 30, this.pz + 30)].flatMap((k) => this.world.layout(k).emit.filter((e) => e.kind === "fountain"))
      .sort((a, b) => Math.hypot(a.x - this.px, a.z - this.pz) - Math.hypot(b.x - this.px, b.z - this.pz));
    for (let n = 0; n < 2; n++) {
      let p = this.jets[n]; const e = near[n];
      if (!e) { if (p) p.visible = false; if (this.pools[n]) this.pools[n].visible = false; continue; }
      if (!p) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(900 * 3), 3));
        p = this.jets[n] = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfe4ea, size: 0.035, transparent: true, opacity: 0.7, depthWrite: false })); p.frustumCulled = false; this.scene.add(p); }
      let m = this.pools[n];
      if (!m) { const g = new THREE.RingGeometry(0.2, 1, 64, 14); g.rotateX(-Math.PI / 2); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
        m = this.pools[n] = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.82 })); m.frustumCulled = false; this.scene.add(m); }
      { const k = e.y - 0.21; m.visible = true; m.position.set(e.x, 0.47, e.z); m.scale.set(k, 1, k);
        const v = m.geometry.attributes.position as THREE.BufferAttribute, c = m.geometry.attributes.color as THREE.BufferAttribute;
        for (let i = 0; i < v.count; i++) { const x = v.getX(i) * k, z = v.getZ(i) * k, d = Math.hypot(x, z);
          const h = Math.sin(d * 14 - t * 5) * 0.6 * Math.exp(-Math.abs(d - e.y * 0.7) * 1.5) + Math.sin(x * 6 + t * 1.7) * Math.sin(z * 7 - t * 2.1) * 0.5;
          v.setY(i, h * 0.022); const q = Math.max(0, h); c.setXYZ(i, 0.03 + q * 0.22, 0.09 + q * 0.3, 0.09 + q * 0.3); }
        v.needsUpdate = c.needsUpdate = true; }
      p.visible = true; const a = p.geometry.attributes.position as THREE.BufferAttribute, R = e.y;
      for (let i = 0; i < 900; i++) {
        const ang = (i % 24) / 24 * 6.2832 + Math.sin(i * 7.3) * 0.06, u = (t * 1.3 + i * 0.6180339) % 1;
        if (i < 620) { const r = R * (0.5 + 0.2 * u); a.setXYZ(i, e.x + Math.cos(ang) * r, 1.62 + 0.35 * u - 1.51 * u * u, e.z + Math.sin(ang) * r); }
        else { const r = R * 0.7 + Math.sin(i * 3.1) * 0.12 * u, w = i * 2.4; a.setXYZ(i, e.x + Math.cos(ang) * r + Math.cos(w) * 0.1 * u, 0.46 + 0.5 * u * (1 - u), e.z + Math.sin(ang) * r + Math.sin(w) * 0.1 * u); }
      }
      a.needsUpdate = true;
    }
  }
  private findPickup() {
    this.pick = null; for (const m of Object.values(this.drops)) m.visible = false;
    const zone = this.world.zone, i = Math.round(this.px / P), j = Math.round(this.pz / P);
    let id: "almond" | "battery", key: string, x: number, z: number;
    if (zone === "hotel" && this.world.placeAt(this.px, this.pz) === "Dining Hall") { id = "almond"; key = `a${i},${j}`; x = i * P; z = j * P; }
    else if (zone === "boiler") { const bi = Math.floor(this.px / 24), bj = Math.floor(this.pz / 24); if (hash01(this.seed, bi, bj) > 0.15) return; id = "battery"; key = `b${bi},${bj}`; x = bi * 24 + 12; z = bj * 24 + 12; }
    else return;
    if (this.taken.has(key)) return;
    const rects = [...this.world.near(x - 14, z - 14, x + 14, z + 14)].flatMap((k) => this.world.layout(k).rects);
    for (let n = 1; n < 120; n++) {
      const qx = x + Math.cos(n * 2.4) * n * 0.09, qz = z + Math.sin(n * 2.4) * n * 0.09;
      if (rects.some((q) => qx > q.x0 - 0.35 && qx < q.x1 + 0.35 && qz > q.z0 - 0.35 && qz < q.z1 + 0.35)) continue;
      const m = this.drops[id] ??= (() => { const d = new THREE.Mesh(id === "almond" ? almondBottleGeometry() : batteryPackGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true })); this.scene.add(d); return d; })();
      m.visible = true; m.position.set(qx, this.py, qz);
      if (Math.hypot(qx - this.px, qz - this.pz) < 1.3) this.pick = { key, id };
      return;
    }
  }
  private take() {
    const p = this.pick!; if (Object.values(this.items).reduce((a, n) => a + n, 0) >= 6) { this.say("You can't carry any more.", 3); return; }
    this.items[p.id] = (this.items[p.id] ?? 0) + 1; this.taken.add(p.key); this.pick = null; this.say(`Picked up: ${ITEM_NAMES[p.id]}`, 3);
  }
  private use(id: "almond" | "battery" | "food") {
    if (!(this.items[id] > 0)) return;
    this.items[id]--; if (!this.items[id]) delete this.items[id];
    if (id === "almond") { this.sanity = Math.min(1, this.sanity + 0.4); this.stamina = 1; this.tired = false; this.say("Almond Water. Your head clears.", 4); }
    else if (id === "food") { this.stamina = 1; this.tired = false; this.say("You eat a ration.", 3); }
    else { this.torch = 1; this.say("Fresh batteries in the torch.", 4); }
  }
  private slice(dt: number) { const p0 = performance.now(), budget = dt > 0.03 ? 3 : 7; do { if (!this.pump()) break; } while (performance.now() - p0 < budget); }
  private cull() {
    for (const e of this.entries.values()) {
      if (!e.group) continue; const d = Math.hypot(e.center[0] - this.px, e.center[1] - this.pz) - e.radius; e.group.visible = d < 92;
      if (!e.group.visible) continue;
      for (const c of e.group.children) { const m = c as THREE.Mesh; const bs = m.geometry.boundingSphere; if (bs) m.visible = m === (e.halo as unknown as THREE.Mesh) || Math.hypot(bs.center.x - this.px, bs.center.z - this.pz) - bs.radius < 88; }
    }
  }
  private adapt(dt: number) {
    this.perfT += dt; this.perfN++; if (this.perfT < 2) return; const fps = this.perfN / this.perfT; this.perfT = 0; this.perfN = 0; let r = this.ratio;
    if (fps < 42) r = Math.max(0.6, r - 0.15); else if (fps > 57) r = Math.min(this.maxRatio, r + 0.1);
    if (Math.abs(r - this.ratio) > 0.01) { this.ratio = r; this.renderer.setPixelRatio(r); this.onResize(); }
  }
  private fadeStep(dt: number) { const f = this.fade; if (f.v !== f.to) { f.v += Math.sign(f.to - f.v) * Math.min(Math.abs(f.to - f.v), f.speed * dt); if (f.v === f.to && f.then) { const th = f.then; f.then = null; th(); } } }
  private update(dt: number) {
    this.tGame += dt; this.msgT -= dt; const kd = (c: string) => this.keys.has(c);
    const want = (kd("KeyW") ? 1 : 0) - (kd("KeyS") ? 1 : 0), side = (kd("KeyD") ? 1 : 0) - (kd("KeyA") ? 1 : 0), moving = want !== 0 || side !== 0;
    const boiler = this.world.zone === "boiler";
    this.crouch = kd("KeyC");
    const st = stepStamina(this.stamina, this.tired, (kd("ShiftLeft") || kd("ShiftRight")) && !this.crouch, moving, dt);
    this.stamina = st.stamina; this.tired = st.tired; const run = st.run;
    const speed = this.crouch ? CROUCH_SPEED : run ? MOVE.run : MOVE.walk;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let tx = fx * want + rx * side, tz = fz * want + rz * side; const l = Math.hypot(tx, tz); if (l > 0) { tx = (tx / l) * speed; tz = (tz / l) * speed; }
    const k = Math.min(1, dt * (moving ? 9 : 12)); this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k;
    const ox = this.px, oz = this.pz, nx = this.px + this.vx * dt, nz = this.pz + this.vz * dt, r = MOVE.radius;
    if (this.free(nx, nz, r)) { this.px = nx; this.pz = nz; } else if (this.free(nx, this.pz, r)) { this.px = nx; this.vz = 0; } else if (this.free(this.px, nz, r)) { this.pz = nz; this.vx = 0; } else { this.vx = this.vz = 0; if (!this.free(this.px, this.pz, r * 0.6)) { const f = this.findFree(this.px, this.pz, r); this.px = f[0]; this.pz = f[1]; } }
    const fl = this.floorAt(this.px, this.pz);
    this.py = fl > this.py ? Math.min(fl, this.py + dt * 5) : Math.max(fl, this.py - dt * 6);
    this.jump.step(kd("Space") && !this.crouch, dt);
    this.stride += Math.hypot(this.px - ox, this.pz - oz); this.bob += Math.hypot(this.vx, this.vz) * dt * 2.6;
    if (this.stride > (run ? 1.9 : 1.45) && !this.jump.airborne) { this.stride = 0; this.sound?.step(boiler ? "grate" : this.stoneHere() ? "stone" : "carpet", run); }
    this.eye = stepEye(this.eye, this.crouch ? CROUCH_EYE : MOVE.eye, dt);
    this.rest = false; for (const key of this.world.near(this.px - 8, this.pz - 8, this.px + 8, this.pz + 8)) for (const m of this.world.layout(key).marks) if (m.kind === "rest" && Math.hypot(m.x - this.px, m.z - this.pz) < m.r) this.rest = true;
    const dark = this.lightAt(this.px, 1.5, this.pz) < 0.05 && !this.torchOn;
    this.findPickup(); if (this.pick) this.say(`E: take ${ITEM_NAMES[this.pick.id]}`, 0.2);
    if (this.rest) this.sanity = Math.min(1, this.sanity + dt * 0.02); else this.sanity = Math.max(0, this.sanity - dt * ((boiler ? 0.0028 : 0.0007) + (dark ? 0.0015 : 0)));
    keepCharge(this.torch);
    if (this.torchOn) this.torch = Math.max(0, this.torch - dt / 900); if (this.torch <= 0) this.torchOn = false;
    if (this.step % 30 === 0) { let best = 1e9; for (const key of this.world.near(this.px - 120, this.pz - 120, this.px + 120, this.pz + 120)) for (const x of this.world.layout(key).exits) if (x.kind === "level") best = Math.min(best, Math.hypot(x.x - this.px, x.z - this.pz)); const line = this.sense.check(best, this.tGame, this.msgT > 0); if (line) this.say(line, 5); }
    this.stream(dt); this.step++; if (this.step % 90 === 0) this.prune();
    this.promptStep(); this.galliumStep(); if (this.gallium!.near) this.prompt = "E  touch the orange liquid"; this.audio(dt);
    if (this.px !== this.px) { this.px = 0; this.pz = 0; }
  }
  private stream(dt: number) { this.slice(dt); }
  private stoneHere() { const i = Math.round(this.px / P), j = Math.round(this.pz / P), s = this.world.zone === "hotel" ? this.world.hubSpec(i, j) : null; return !!s && (Math.abs(this.px - s.ox) > s.hx - 2.6 || Math.abs(this.pz - s.oz) > s.hz - 2.6) && Math.abs(this.px - s.ox) <= s.hx && Math.abs(this.pz - s.oz) <= s.hz; }
  exitNear(): ExitSpec | null {
    let best: ExitSpec | null = null, bd = 1e9;
    for (const key of this.world.near(this.px - 4, this.pz - 4, this.px + 4, this.pz + 4)) for (const x of this.world.layout(key).exits) { const d = Math.hypot(x.x - this.px, x.z - this.pz); if (d < x.r && d < bd && Math.abs((x.y ?? 0) - this.py) < 1.4) { bd = d; best = x; } }
    return best;
  }
  private gallium?: Gallium;
  private galliumStep() {
    this.gallium ??= new Gallium(this.scene, this.seed, 0.2);
    const free = (x: number, z: number, nx: number, nz: number): [number, number] => this.world.near(nx - 2, nz - 2, nx + 2, nz + 2) && [...this.world.near(nx - 2, nz - 2, nx + 2, nz + 2)].some((k) => this.world.layout(k).rects.some((q) => nx > q.x0 - 0.35 && nx < q.x1 + 0.35 && nz > q.z0 - 0.35 && nz < q.z1 + 0.35)) ? [x, z] : [nx, nz];
    const key = this.world.zone === "boiler" ? `${Math.floor(this.px / 40)},${Math.floor(this.pz / 40)}` : null;
    if (this.gallium.update(performance.now() / 1000, this.px, this.pz, key, () => this.py, free)) this.say("Something warm and orange is pooling where no pipe leaks.", 5);
  }
  private post(): Post | null {
    if (this.world.zone !== "hotel") return null;
    const s = this.world.hubSpec(Math.round(this.px / P), Math.round(this.pz / P));
    return s.kind === "outpost" && s.sub === "meg" ? { key: `${s.i},${s.j}`, ox: s.ox, oz: s.oz, arms: [0, 1, 2, 3].filter((d) => s.arms[d]) } : null;
  }
  private gift(): boolean {
    if (Object.values(this.items).reduce((a, n) => a + n, 0) >= 6) return false;
    this.items.almond = (this.items.almond ?? 0) + 1; return true;
  }
  private chat = 1;
  private voice(who: { x: number; z: number }, text?: string) {
    const dx = who.x - this.px, dz = who.z - this.pz, d = Math.hypot(dx, dz) || 1;
    this.sound?.talk(Math.max(0, 1 - d / 14), (dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)) / d, who, text);
  }
  private promptStep() { const x = this.exitNear(); if (x) { this.prompt = "E  " + x.label; return; } const p = this.crew.near(this.px, this.pz) ?? this.creatures.nearPerson(this.px, this.pz); this.prompt = p ? "E  Talk to " + p : ""; }
  interact() {
    const x = this.exitNear();
    if (x?.climb) {
      this.ending = true; this.prompt = ""; this.vx = this.vz = 0;
      this.stairClimb = { ...x.climb, t: 0, fx: this.px, fz: this.pz, to: x.to };
      return;
    }
    if (x) {
      const door = x.kind === "room" || (x.kind === "hotel" && this.world.zone === "room");
      if (door) this.sound?.door(); else if (x.kind === "boiler" || (x.kind === "hotel" && this.world.zone === "boiler")) this.sound?.ironDoor(); else this.sound?.chime();
      this.ending = true; this.fade.to = 0; this.fade.speed = door ? 3.2 : 0.9;
      this.fade.then = () => {
        if (x.kind === "level") { this.say("..."); this.cb.onTravel(x.to); return; }
        if (x.kind === "room") { this.enterRoom(x); return; }
        if (x.kind === "hotel" && this.world.zone === "room") { this.leaveRoom(); return; }
        if (x.kind === "boiler") { this.returnPos = { x: x.x, z: x.z, yaw: this.yaw }; this.switchZone("boiler"); } else this.switchZone("hotel");
      };
      return;
    }
    if ((this.crew.near(this.px, this.pz) ?? this.creatures.nearPerson(this.px, this.pz)) && !talkReady()) return;
    const t = this.crew.talk(this.px, this.pz, () => this.gift()) ?? this.creatures.talk(this.px, this.pz); if (t) { this.say(t.name + ": " + t.line, 7); this.voice(t.who, t.line); }
  }
  private enterRoom(x: ExitSpec) {
    this.returnPos = { x: x.x, z: x.z, yaw: this.yaw + Math.PI };
    this.stash = { entries: this.entries, root: this.root }; this.root.visible = false;
    this.entries = new Map(); this.root = new THREE.Group(); this.scene.add(this.root);
    const room = new RoomWorld(this.seed, hash32(this.seed, Math.round(x.x * 4), Math.round(x.z * 4)), x.to);
    this.world = room; this.locals.clear(); this.lightCache.clear();
    const p = room.spawn(); this.px = p.x; this.pz = p.z; this.yaw = p.yaw; this.pitch = 0; this.py = 0; this.vx = this.vz = 0;
    this.settle(4000); this.arrive(room.title);
  }
  private leaveRoom() {
    for (const e of [...this.entries.values()]) this.unload(e);
    this.scene.remove(this.root);
    if (this.stash) { this.entries = this.stash.entries; this.root = this.stash.root; this.root.visible = true; this.stash = null; }
    this.world = this.hotel; this.locals.clear(); this.lightCache.clear();
    const p = this.returnPos ?? this.hotel.spawn(); this.px = p.x; this.pz = p.z; this.yaw = p.yaw; this.pitch = 0; this.py = 0; this.vx = this.vz = 0;
    this.arrive("");
  }
  private arrive(msg: string) { this.ending = false; this.prompt = ""; this.fade.to = 1; this.fade.speed = 2.4; this.say(msg, msg ? 3 : 0); }
  private switchZone(zone: "hotel" | "boiler") {
    for (const e of [...this.entries.values()]) this.unload(e); this.locals.clear(); this.lightCache.clear();
    this.world = zone === "hotel" ? this.hotel : new World(this.seed, "boiler"); this.applyLook(); this.creatures.group.clear();
    let p = this.world.spawn(); if (zone === "hotel" && this.returnPos) p = this.returnPos;
    this.ready = false; this.paused = true;
    const need = this.world.needed(p.x, p.z, 1); this.px = p.x; this.pz = p.z; this.yaw = p.yaw; this.pitch = 0; this.py = 0; this.vx = this.vz = 0;
    const finish = () => {
      const f = this.findFree(this.px, this.pz, 0.45); this.px = f[0]; this.pz = f[1];
      this.ready = true; this.paused = !!document.pointerLockElement ? false : !this.opts.fast; this.ending = false; this.fade.to = 1; this.fade.speed = 0.9;
      if (document.pointerLockElement === this.renderer.domElement) this.paused = false;
      this.say(zone === "boiler" ? "The air is thick and hot. Almond Water drips from the pipes." : "The hotel again. Still no one.", 5);
    };
    const run = async () => { for (let n = 0; n < 4000 && !this.disposed; n++) { const t0 = performance.now(); let did = true; while (did && performance.now() - t0 < 30) did = this.pump(true); if (need.every((k) => this.entries.get(k)?.stage === 2)) break; await breathe(); } if (!this.disposed) finish(); };
    void run();
  }
  private creatureStep(dt: number) {
    this.creatures.group.visible = this.crew.group.visible = this.world.zone !== "room";
    if (!this.ready || this.paused || this.world.zone === "room") return;
    const here = this.world.placeAt(this.px, this.pz);
    if (here === "M.E.G. Outpost 'House Keeping'") discover("house-keeping");
    const nests: { x: number; y: number; z: number }[] = [], npcs = [];
    for (const key of this.world.near(this.px - 50, this.pz - 50, this.px + 50, this.pz + 50)) { const L = this.world.layout(key); for (const m of L.marks) if (m.kind === "nest") nests.push({ x: m.x, y: 4.2, z: m.z }); npcs.push(...L.npcs); }
    this.creatures.update({
      px: this.px, pz: this.pz, py: this.py, dt, t: this.tGame, torchOn: this.torchOn, yaw: this.yaw, zone: this.world.zone === "boiler" ? "boiler" : "hotel", free: (x, z, r) => this.free(x, z, r), los: (a, b, c, d) => this.los(a, b, c, d),
      light: (x, y, z) => this.lightAt(x, y, z), nests, npcs, seed: this.seed, say: (m) => this.say(m),
      hit: (_k, amt) => { this.sanity = Math.max(0, this.sanity - amt); this.stamina = Math.max(0, this.stamina - amt * 2); if (this.sanity <= 0.001) this.collapse(); else this.say("Something soft and dry beats against your face. Deathmoths.", 3); },
      flutter: () => this.sound?.flutter(),
    });
    this.crew.update({
      px: this.px, pz: this.pz, dt, t: this.tGame, torchOn: this.torchOn, post: this.post(), npcs,
      free: (x, z, r) => this.free(x, z, r), light: (x, y, z) => this.lightAt(x, y, z), say: (m) => this.say(m, 5),
      chime: () => this.sound?.chime(), flutter: () => this.sound?.flutter(),
    });
  }
  private collapse() {
    if (this.ending) return; this.ending = true; this.say("The wings are everywhere. Then nothing.", 3); this.fade.to = 0; this.fade.speed = 0.7;
    this.fade.then = () => this.cb.onDeath();
  }
  private audio(dt: number) {
    if (!this.sound) return; if (this.sound.broken) return;
    let gramo = 99, buzz = 99, party = 99, steam = 99, furnace = 99;
    for (const key of this.world.near(this.px - 16, this.pz - 16, this.px + 16, this.pz + 16)) for (const m of this.world.layout(key).emit) {
      const d = Math.hypot(m.x - this.px, m.z - this.pz); if (d > 20) continue;
      if (m.kind === "gramophone") gramo = Math.min(gramo, d); else if (m.kind === "buzz") buzz = Math.min(buzz, d); else if (m.kind === "party") party = Math.min(party, d); else if (m.kind === "steam") steam = Math.min(steam, d); else if (m.kind === "furnace") furnace = Math.min(furnace, d);
    }
    if ((this.chat -= dt) <= 0) {
      this.chat = 0.6 + Math.random() * 1.8;
      const near = [...this.crew.awake(), ...this.creatures.awake()].filter((m) => Math.hypot(m.x - this.px, m.z - this.pz) < 12);
      if (near.length) this.voice(near[Math.floor(Math.random() * near.length)]);
    }
    this.sound.babble(this.crew.chatter(this.px, this.pz));
    this.sound.update(dt, { zone: this.world.zone === "boiler" ? "boiler" : "hotel", gramo, buzz, party, steam, furnace, sanity: this.sanity, moving: Math.hypot(this.vx, this.vz) > 0.3 });
  }
  private hud(): HudState {
    return { items: hudItems(this.items), stamina: this.stamina, sanity: this.sanity, torch: this.torch, msg: this.msgT > 0 ? this.msg : "", prompt: this.prompt, place: this.ready ? this.world.placeAt(this.px, this.pz) : "Loading", fps: this.fps, fade: this.fade.v, pos: `${this.px.toFixed(1)}, ${this.pz.toFixed(1)}  seed ${this.seed}`, dev: this.devMode, tired: this.tired, torchOn: this.torchOn, zone: this.world.zone, loaded: this.ready, rest: this.rest, lines: "" };
  }
  teleport(x: number, z: number, yaw = 0) { const f = this.findFree(x, z, 0.4); this.px = f[0]; this.pz = f[1]; this.py = this.floorAt(f[0], f[1]); this.vx = this.vz = 0; this.yaw = yaw; this.pitch = 0; this.slice(0.1); }
  settle(ms = 20000) { const t0 = performance.now(); while (performance.now() - t0 < ms) { let any = false; for (let n = 0; n < 50; n++) any = this.pump(true) || any; if (!any && this.units().every((k) => this.entries.get(k)?.stage === 2)) break; } }
  private findGrand(theme: number): { x: number; z: number; yaw: number } | null {
    for (let r = 1; r < 14; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { if (Math.max(Math.abs(a), Math.abs(c)) !== r) continue; const s = this.hotel.hubSpec(a, c); if (s.kind === "grand" && s.theme === theme) return { x: s.ox, z: s.oz + 19, yaw: 0 }; }
    return null;
  }
  private armSpot(kind: ArmKind): { x: number; z: number; yaw: number } | null {
    for (let r = 0; r < 12; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) {
      if (Math.max(Math.abs(a), Math.abs(c)) !== r) continue;
      for (const d of [0, 1]) if (this.hotel.edgeOpen(a, c, d) && this.hotel.armOf(a, c, d) === kind) {
        const ox = a * P, oz = c * P, lo = this.hotel.hubSpec(a, c); const off = (d === 0 ? lo.hx : lo.hz) + 8;
        return d === 0 ? { x: ox + off, z: oz, yaw: Math.PI / 2 } : { x: ox, z: oz + off, yaw: 0 };
      }
    }
    return null;
  }
  devGoto(n: number) {
    const hot = () => { if (this.world.zone === "room") this.leaveRoom(); if (this.world.zone !== "hotel") { this.returnPos = null; this.switchZone("hotel"); } };
    const go = (p: { x: number; z: number; yaw: number } | null, label: string) => { if (!p) { this.say("None found."); return; } this.teleport(p.x, p.z, p.yaw); this.say(label, 3); };
    if (n === 1) { hot(); go({ x: 0, z: 9, yaw: 0 }, "Grand Lobby"); }
    else if (n === 2) { hot(); go(this.armSpot("gallery"), "Gallery hall"); }
    else if (n === 3) { hot(); go(this.armSpot("guest"), "Guest corridor"); }
    else if (n === 4) { hot(); const p = this.hotel.find("beverly"); go(p, "The Beverly Room"); }
    else if (n === 10) { hot(); for (let k = 0; k < 5; k++) { const th = this.grandN++ % 5, p = this.findGrand(th); if (p) { go(p, this.hotel.placeAt(p.x, p.z - 16)); break; } } }
    else if (n === 11 || n === 12) { hot(); const list: ArmKind[] = n === 11 ? ["arcade", "portrait", "library", "gallery"] : ["walnut", "sage", "service", "guest"]; const kind = list[(this.armN[n] = (this.armN[n] ?? -1) + 1) % 4]; go(this.armSpot(kind), isWide(kind) ? "Wide hall" : "Corridor"); }
    else if (n === 5) { if (this.world.zone === "room") this.leaveRoom(); if (this.world.zone === "boiler") go({ x: 0, z: 10, yaw: Math.PI }, "Boiler cellar"); else { this.returnPos = { x: this.px, z: this.pz, yaw: this.yaw }; this.switchZone("boiler"); } }
    else if (n === 6) { if (this.world.zone !== "boiler") { this.returnPos = { x: this.px, z: this.pz, yaw: this.yaw }; this.switchZone("boiler"); window.setTimeout(() => this.teleport(32 + 12, 0, Math.PI / 2), 1500); } else this.teleport(32 + 12, 0, Math.PI / 2); }
    else if (n === 7 || n === 8) { hot(); const p = this.hotel.find(n === 7 ? "stairs" : "elevator"); if (p) { const exits = this.world.layout(this.world.hubKey(Math.round(p.x / P), Math.round(p.z / P))).exits; const e = exits[0]; go({ x: p.x, z: p.z, yaw: e ? Math.atan2(-(e.x - p.x), -(e.z - p.z)) : 0 }, n === 7 ? "Stairs (Level 4)" : "Elevator (Level 3)"); } else this.say("None found."); }
    else if (n === 9) { hot(); const p = this.hotel.find("hk"); if (p) { const e = this.world.layout(this.world.hubKey(Math.round(p.x / P), Math.round(p.z / P))).exits[0]; go({ x: p.x, z: p.z, yaw: e ? Math.atan2(-(e.x - p.x), -(e.z - p.z)) : 0 }, "House Keeping"); } }
  }
  audit(seed = this.seed, radius = 7): { seed: number; nodes: number; exits: Record<string, number>; problems: string[] } {
    const w = new World(seed, "hotel"), problems: string[] = [], exits: Record<string, number> = {}; let nodes = 0;
    const freeIn = (rects: Rect[], x: number, z: number, r: number) => !rects.some((q) => x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r);
    const seen = new Set<string>(["0,0"]), q: [number, number][] = [[0, 0]];
    for (let h = 0; h < q.length; h++) { const [i, j] = q[h]; for (const [d, di, dj, ei, ej, ed] of [[0, 1, 0, i, j, 0], [1, 0, 1, i, j, 1], [2, -1, 0, i - 1, j, 0], [3, 0, -1, i, j - 1, 1]] as number[][]) { void d; if (!w.edgeOpen(ei, ej, ed)) continue; const k = i + di + "," + (j + dj); if (!seen.has(k) && Math.max(Math.abs(i + di), Math.abs(j + dj)) <= radius) { seen.add(k); q.push([i + di, j + dj]); } } }
    for (let i = -radius; i <= radius; i++) for (let j = -radius; j <= radius; j++) {
      nodes++; if (!seen.has(i + "," + j)) problems.push(`node ${i},${j} not connected to origin`);
      const hk = w.hubKey(i, j), L = w.layout(hk), spec = w.hubSpec(i, j);
      for (const e of L.exits) { const id = e.kind === "room" ? "room" : e.kind + ":" + e.to; exits[id] = (exits[id] ?? 0) + 1; if (!freeIn(L.rects, e.x, e.z, 0.4)) problems.push(`exit ${e.label} at ${i},${j} blocked for the player radius`); }
      for (let d = 0; d < 4; d++) if (spec.arms[d]) {
        const dx = [1, 0, -1, 0][d], dz = [0, 1, 0, -1][d], a = d % 2 === 0 ? spec.hx : spec.hz;
        for (let s = a + 0.5; s > 2.8; s -= 0.5) if (!freeIn(L.rects, spec.ox + dx * s, spec.oz + dz * s, 0.35)) { problems.push(`hub ${i},${j} (${spec.kind}) arm ${d} axis blocked at ${s}`); break; }
      }
      for (const dd of [0, 1]) if (w.edgeOpen(i, j, dd)) { const L2 = w.layout(w.armKey(i, j, dd)); for (const e of L2.exits) { exits.room = (exits.room ?? 0) + 1; if (!freeIn(L2.rects, e.x, e.z, 0.34)) problems.push(`${e.label} in arm ${i},${j},${dd} blocked`); const bad = auditRoom(seed, hash32(seed, Math.round(e.x * 4), Math.round(e.z * 4))); if (bad) problems.push(bad); } const u = w.unit(w.armKey(i, j, dd)), b = u.bounds; const len = dd === 0 ? b[2] - b[0] : b[3] - b[1]; for (let s = 0.5; s < len; s += 0.5) { const x = dd === 0 ? b[0] + s : (b[0] + b[2]) / 2, z = dd === 0 ? (b[1] + b[3]) / 2 : b[1] + s; if (!freeIn(L2.rects, x, z, 0.35)) { problems.push(`arm ${i},${j},${dd} centre line blocked at ${s}`); break; } } }
    }
    const b = new World(seed, "boiler");
    for (let i = -radius; i <= radius; i++) for (let j = -radius; j <= radius; j++) { const L = b.layout(b.hubKey(i, j)); for (const e of L.exits) { exits[e.kind + ":" + e.to + "(boiler)"] = (exits[e.kind + ":" + e.to + "(boiler)"] ?? 0) + 1; if (!freeIn(L.rects, e.x, e.z, 0.4)) problems.push(`boiler exit ${e.label} at ${i},${j} blocked`); } }
    return { seed, nodes, exits, problems };
  }
  setView(yaw: number, pitch = 0) { this.yaw = yaw; this.pitch = pitch; }
  setTorch(on: boolean) { this.torchOn = on; }
  skipFade() { this.fade.v = 1; this.fade.to = 1; this.ready = true; this.paused = false; }
  info() { return { px: this.px, pz: this.pz, tris: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls, geos: this.renderer.info.memory.geometries, tex: this.renderer.info.memory.textures, units: [...this.entries.values()].filter((e) => e.stage === 2).length, fps: this.fps }; }
  getWorld() { return this.world; }
  private untune?: () => void;
  dispose() { this.untune?.();
    if (this.stash) { for (const e of this.stash.entries.values()) for (const g of e.geos) g.dispose(); this.stash = null; }
    this.disposed = true; cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown); window.removeEventListener("keyup", this.onKeyUp); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.onResize);
    document.removeEventListener("pointerlockchange", this.onLock); document.removeEventListener("mousemove", this.onMouse); this.renderer.domElement.removeEventListener("mousedown", this.onClick);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    for (const e of [...this.entries.values()]) this.unload(e);
    for (const m of this.mats.values()) m.dispose(); this.haloMat.dispose(); this.haloMatBlue.dispose(); disposeTextures();
    this.creatures.dispose(); this.crew.dispose(); this.sound?.dispose(); this.renderer.dispose(); this.renderer.domElement.remove();
    if ((window as unknown as { __l5?: Engine }).__l5 === this) delete (window as unknown as { __l5?: Engine }).__l5;
  }
}
export type { Layout };
void hash01;
