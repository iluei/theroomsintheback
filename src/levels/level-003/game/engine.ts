import { HeadMotion } from "../../../shared/player/head";
import { torchClick } from "../../../shared/player/torch-click";
import { tune } from "../../../shared/system/quality";
import { Gallium } from "../../../shared/objects/gallium";
import { trackCamera } from "../../../shared/system/dev-camera";
import { bag, hudItems, ITEM_NAMES, takenFrom } from "../../../shared/player/inventory";
import { loadCharge, keepCharge } from "../../../shared/player/inventory";
import { applyZoom } from "../../../shared/player/zoom";
import { Jump, stepStamina , CROUCH_EYE, CROUCH_SPEED, stepEye } from "../../../shared/player/move";
import { NoRepeat } from "../../../shared/system/no-repeat";
import { ExitSense } from "../../../shared/system/exit-sense";
import info from "../info";
import { almondBottleGeometry } from "../../../shared/objects/almond-bottle";
import { batteryPackGeometry } from "../../../shared/objects/battery-pack";
import { rationTinGeometry } from "../../../shared/objects/ration-tin";
import { breathe, type Report, warmUp } from "../../../shared/system/load-step";
import * as THREE from "three";
import { CELL, CHM, DISTRICTS, EYE, EYE_CROUCH, NEAR, PR, PR_SQ, ROOM_NAMES, SURF as S, clamp, hash32, type HudState, type EngineCallbacks, type EngineOpts, type RoomKind } from "./core";
import { World } from "./world";
import { ChunkJob, type ChunkBuild, type GateSpec } from "./mesher";
import { Baker, LM_TEX, chunkLights, chunkRegion } from "./light";
import { createShared, makeChunkMaterial, makeGlowGeometry, makeGlowMaterial, makeLightTexture, makePointsMaterial, FAR, NDL, type Shared } from "./visuals";
import { Sound, type VoiceReq } from "./audio";
import { Creatures } from "./creatures";
import { GB } from "./gb";
import type { DynSpec, Emitter, ItemSpawn, Mover, RoomPlan } from "./rooms";

const ITEM_KEYS = ["almond", "food", "flash", "battery", "bandage"];
const CARRY = 6;
const VOICE: Record<string, string> = { hum: "hum", buzz: "buzz", pipe: "pipe", sump: "pipe", boiler: "boiler", conv: "conv", gen: "gen", steam: "steam", fire: "fire", press: "press", elev: "elev", hall: "hall" };
const VOICE_R: Record<string, number> = { hum: 20, buzz: 14, pipe: 16, sump: 12, boiler: 30, conv: 26, gen: 32, steam: 12, fire: 14, press: 24, elev: 18, hall: 40 };

interface GateM { spec: GateSpec; mesh: THREE.Mesh; open: number; target: number }
interface DynM { spec: DynSpec; mesh: THREE.Mesh }
interface MoverM { m: Mover; meshes: THREE.Mesh[]; ox: number; oz: number }
interface Entry {
  cx: number; cz: number; key: string; job?: ChunkJob; res?: ChunkBuild; baker?: Baker; group?: THREE.Group;
  parts: { mesh: THREE.Mesh; x: number; z: number }[]; mat?: THREE.ShaderMaterial; tex?: THREE.DataTexture; glow?: THREE.Mesh;
  lm?: { data: Uint8Array; n: number; x0: number; z0: number }; plan?: RoomPlan | null; emits: Emitter[]; gates: GateM[]; dyn: DynM[]; movers: MoverM[];
  itemMeshes: { key: string; mesh: THREE.Mesh; it: ItemSpawn }[]; geos: THREE.BufferGeometry[];
}
interface Flash { x: number; y: number; z: number; col: [number, number, number]; I: number; life: number; max: number }

export class Engine {
  private head = new HeadMotion();
  devMode = false;
  private jump = new Jump();
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera: THREE.PerspectiveCamera;
  private shared: Shared; private world: World; private glowMat: THREE.ShaderMaterial; private chunkRoot = new THREE.Group();
  private entries = new Map<string, Entry>();
  private sound: Sound | null = null; private creatures: Creatures;
  private raf = 0; private disposed = false; private last = performance.now(); private fpsAcc = 0; private fpsN = 0; private fps = 60;
  private keys = new Set<string>(); private paused = true; private ignoreMouse = 0;
  private px = 14; private pz = 14; private py = 0; private vx = 0; private vz = 0; private yaw = 0; private pitch = 0; private eye = EYE; private pr = PR;
  private crouch = false; private bob = 0; private stride = 0; private roll = 0;
  private stamina = 1; private sanity = 1; private tired = false; private torchOn = false; private torch = loadCharge(); private heat = 0.4; private scald = 0;
  private items = bag();
  private taken = new Set<string>(); private openGates = new Set<number>();
  private msg = ""; private msgT = 0; private prompt = ""; private hudT = 0; private tGame = 0; private dirT = 0;
  private fade = { v: 0, to: 1, speed: 1.2, then: null as (() => void) | null };
  private R = 2; private ratio = 1; private maxRatio = 1; private perfT = 0; private perfN = 0;
  private dead = false; private ending = false; private ready = false; private flashT = 0; private flashPulse = 0; private toggles: number[] = [];
  private flashes: Flash[] = []; private haz = new Map<string, { t: number; ph: number }>(); private gen = new Map<string, { t: number; ph: number; blown: boolean; entered: number }>();
  private dust: THREE.Points; private steam: THREE.Points; private dustPos: Float32Array; private steamPos: Float32Array; private steamA: Float32Array; private steamMat: THREE.ShaderMaterial; private dustMat: THREE.ShaderMaterial;
  private itemGeo = new Map<string, THREE.BufferGeometry>();
  private roomHere: RoomPlan | null = null; private sanctHere = false;
  private halluT = 40; private creakT = 20; private emitterT = 0; private crackT = 3;
  private elevTimer = 0; bites = 0;

  constructor(private container: HTMLElement, public seed: number, private cb: EngineCallbacks, private opts: EngineOpts = {}) {
    this.taken = takenFrom(seed);
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: !!opts.debug });
    this.untune = tune(this.renderer);
    this.maxRatio = Math.min(window.devicePixelRatio || 1, 1.5) * (opts.quality ?? 1); this.ratio = this.maxRatio;
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h); this.renderer.setClearColor(0x000000);
    this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(74, w / h, NEAR, 100); this.camera.rotation.order = "YXZ";
    trackCamera(this.camera);
    this.shared = createShared(); this.world = new World(seed);
    this.glowMat = makeGlowMaterial(this.shared);
    this.scene.add(this.chunkRoot);
    this.creatures = new Creatures(this.shared); this.scene.add(this.creatures.group);
    this.dustPos = new Float32Array(110 * 3); const da = new Float32Array(110);
    for (let i = 0; i < 110; i++) { this.dustPos[i * 3] = (Math.random() - 0.5) * 12; this.dustPos[i * 3 + 1] = Math.random() * 3; this.dustPos[i * 3 + 2] = (Math.random() - 0.5) * 12; da[i] = 0.3 + Math.random() * 0.7; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(this.dustPos, 3)); dg.setAttribute("aA", new THREE.BufferAttribute(da, 1));
    this.dustMat = makePointsMaterial(this.shared, false); this.dust = new THREE.Points(dg, this.dustMat); this.dust.frustumCulled = false; this.scene.add(this.dust);
    this.steamPos = new Float32Array(60 * 3); this.steamA = new Float32Array(60);
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(this.steamPos, 3)); sg.setAttribute("aA", new THREE.BufferAttribute(this.steamA, 1));
    this.steamMat = makePointsMaterial(this.shared, true); this.steam = new THREE.Points(sg, this.steamMat); this.steam.frustumCulled = false; this.scene.add(this.steam);
    this.buildItemGeos();
    const sp = opts.spawn ?? this.world.spawn().map((c) => (c + 0.5) * CELL) as [number, number];
    this.px = sp[0]; this.pz = sp[1]; this.yaw = -Math.PI / 2;
    this.bind();
    (window as unknown as { __l3?: Engine }).__l3 = this;
  }
  async load(report: Report) {
    while (!this.ready) {
      this.preload();
      const built = [...this.entries.values()].filter((e) => e.group).length;
      report(built / 9);
      await breathe();
      if (this.disposed) return;
    }
    report(0.99);
    await warmUp(this.renderer, this.scene, this.camera);
    if (this.disposed) return;
    report(1);
    this.cb.onHud(this.hud());
    this.loop();
  }

  private buildItemGeos() {
    const mk = (id: string, f: (g: GB) => void) => { const g = new GB(); f(g); const o = g.geometry(); this.itemGeo.set(id, o); };
    mk("almond", (g) => {
      const src = almondBottleGeometry(), p = src.attributes.position, n = src.attributes.normal, c = src.attributes.color;
      for (let i = 0; i < p.count; i++) {
        g.set(S.PAINT, [c.getX(i), c.getY(i), c.getZ(i)], 0, 0.3, 0.05);
        g.idx.push(g.n);
        g.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), 0, 0);
      }
      src.dispose();
    });
    mk("food", (g) => {
      const src = rationTinGeometry(), p = src.attributes.position, n = src.attributes.normal, c = src.attributes.color;
      for (let i = 0; i < p.count; i++) {
        g.set(S.PAINT, [c.getX(i), c.getY(i), c.getZ(i)], 0, 0.3, 0.1);
        g.idx.push(g.n);
        g.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), 0, 0);
      }
      src.dispose();
    });
    mk("battery", (g) => {
      const src = batteryPackGeometry(), p = src.attributes.position, n = src.attributes.normal, c = src.attributes.color;
      for (let i = 0; i < p.count; i++) {
        g.set(S.PAINT, [c.getX(i), c.getY(i), c.getZ(i)], 0, 0.4, 0.05);
        g.idx.push(g.n);
        g.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), 0, 0);
      }
      src.dispose();
    });
    mk("bandage", (g) => { g.set(S.PAPER, [0.9, 0.88, 0.8], 0, 0.5); g.lathe([0, 0, 0], [0, 1, 0], 0.06, 1, 14, () => 0.045, true, true); g.set(S.PAINT, [0.7, 0.1, 0.08], 0, 0.5, 0.0); g.box(-0.012, 0.02, 0.04, 0.012, 0.04, 0.05); });
    mk("flash", (g) => { g.set(S.PAINT, [0.15, 0.17, 0.2], 0, 0.5, 0.2); g.box(-0.06, 0, -0.04, 0.06, 0.07, 0.04); g.set(S.LAMP, [1, 1, 0.9], 1, 9, 0); g.box(-0.03, 0.03, 0.04, 0.03, 0.06, 0.045); g.set(S.STEEL, [0.4, 0.4, 0.4]); g.box(0.0, 0.07, -0.01, 0.02, 0.09, 0.01); });
    mk("lockpick", (g) => { g.set(S.STEEL, [0.5, 0.5, 0.52], 0, 0.5, 0.0); for (let k = 0; k < 3; k++) g.box(-0.04 + k * 0.03, 0, -0.07 - k * 0.0, -0.035 + k * 0.03, 0.006, 0.07 + k * 0.01); g.set(S.WOOD, [0.2, 0.1, 0.06]); g.box(-0.05, 0, -0.1, 0.04, 0.012, -0.065); });
  }
  private headroom(x: number, z: number) { const r = PR + 0.04, w = this.world; return Math.min(w.ceilAt(x, z, this.py), w.ceilAt(x + r, z, this.py), w.ceilAt(x - r, z, this.py), w.ceilAt(x, z + r, this.py), w.ceilAt(x, z - r, this.py)) - this.py; }
  private carried() { return Object.values(this.items).reduce((a, b) => a + b, 0); }
  private say(m: string, t = 4) { this.msg = m; this.msgT = t; }
  private noRepeat = new NoRepeat();
  private exitSense = new ExitSense(info.nearExit.any);

  private bind() {
    const el = this.renderer.domElement;
    window.addEventListener("keydown", this.onKeyDown); window.addEventListener("keyup", this.onKeyUp); window.addEventListener("blur", this.onBlur); window.addEventListener("resize", this.onResize);
    document.addEventListener("pointerlockchange", this.onLockChange); document.addEventListener("mousemove", this.onMouse); document.addEventListener("visibilitychange", this.onBlur);
    el.addEventListener("mousedown", this.onClick);
  }
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    this.sound?.resume();
    const k = e.code; this.keys.add(k);
    if (k === "Backquote") { this.devMode = !this.devMode; e.preventDefault(); return; }
    if (this.paused || this.dead || this.ending) return;
    if (this.devMode && /^Digit[0-9]$/.test(k)) { this.devGoto(Number(k.slice(5))); return; }
    if (k === "KeyE") this.interact();
    if (k === "KeyF") { if (this.torch > 0 || this.torchOn) { this.torchOn = !this.torchOn; torchClick(this.torchOn); const t = performance.now(); this.toggles.push(t); this.toggles = this.toggles.filter((x) => t - x < 1600); } }
    const idx = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5"].indexOf(k);
    if (idx >= 0) this.useItem(ITEM_KEYS[idx]);
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onBlur = () => { this.keys.clear(); this.vx = this.vz = 0; };
  private onResize = () => { const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight); this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); };
  private onClick = () => { if (!this.paused && !this.dead && !this.ending) this.interact(); };
  private onLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.paused = !locked && !this.opts.fast; this.ignoreMouse = 4; this.keys.clear(); this.cb.onLock(locked);
  };
  private onMouse = (e: MouseEvent) => {
    if (this.paused || document.pointerLockElement !== this.renderer.domElement) return;
    if (this.ignoreMouse > 0) { this.ignoreMouse--; return; }
    let dx = e.movementX, dy = e.movementY;
    if (!isFinite(dx) || !isFinite(dy) || Math.abs(dx) > 180 || Math.abs(dy) > 180) return;
    dx = clamp(dx, -90, 90); dy = clamp(dy, -90, 90);
    this.yaw -= dx * 0.0021; this.pitch = clamp(this.pitch - dy * 0.0021, -1.45, 1.45);
  };
  lock() {
    const el = this.renderer.domElement;
    this.sound ??= new Sound(); this.sound.resume();
    type PL = (o?: { unadjustedMovement?: boolean }) => Promise<void> | void;
    const req = el.requestPointerLock as unknown as PL;
    try { const r = req.call(el, { unadjustedMovement: true }); if (r && typeof (r as Promise<void>).catch === "function") (r as Promise<void>).catch(() => { try { el.requestPointerLock(); } catch { } }); } catch { try { el.requestPointerLock(); } catch { } }
  }

  private needed(): [number, number][] {
    const pcx = Math.floor(this.px / CHM), pcz = Math.floor(this.pz / CHM);
    const out: [number, number, number][] = [];
    for (let dz = -this.R; dz <= this.R; dz++) for (let dx = -this.R; dx <= this.R; dx++) { const cx = pcx + dx, cz = pcz + dz; out.push([cx, cz, Math.hypot((cx + 0.5) * CHM - this.px, (cz + 0.5) * CHM - this.pz)]); }
    return out.sort((a, b) => a[2] - b[2]).map((o) => [o[0], o[1]]);
  }
  private pump(initial = false): boolean {
    for (const [cx, cz] of this.needed()) {
      const key = cx + "," + cz;
      let e = this.entries.get(key);
      if (!e) { e = { cx, cz, key, parts: [], emits: [], gates: [], dyn: [], movers: [], itemMeshes: [], geos: [] }; this.entries.set(key, e); }
      if (e.group) continue;
      if (!e.job) e.job = new ChunkJob(this.world, cx, cz);
      if (!e.job.done) { e.job.step(); return true; }
      if (!e.res) { e.res = e.job.result(); return true; }
      if (!e.baker) { const w = this.world; e.baker = new Baker(chunkRegion(cx, cz), (x, z) => !w.lightFree(x, z), chunkLights(w, cx, cz)); return true; }
      if (!e.baker.done) { e.baker.step(initial ? 1000 : 3); return true; }
      this.commit(e); return true;
    }
    return false;
  }
  private commit(e: Entry) {
    const reg = chunkRegion(e.cx, e.cz), b = e.baker!, res = e.res!;
    e.lm = { data: b.out, n: b.N, x0: reg.x0, z0: reg.z0 };
    e.tex = makeLightTexture(b.out, b.N);
    e.plan = res.plan;
    e.mat = makeChunkMaterial(this.shared, e.tex, new THREE.Vector2(reg.x0, reg.z0), b.N * LM_TEX, res.plan ? res.plan.lmH : 3.6);
    e.group = new THREE.Group();
    e.parts = res.parts.map((p) => { const mesh = new THREE.Mesh(p.geo, e.mat!); e.group!.add(mesh); e.geos.push(p.geo); return { mesh, x: p.x, z: p.z }; });
    const o = res.out;
    if (o.glows.length) { const g = makeGlowGeometry(o.glows); e.glow = new THREE.Mesh(g, this.glowMat); e.glow.frustumCulled = false; e.group.add(e.glow); e.geos.push(g); }
    e.emits = o.emit;
    for (const gs of o.gates) {
      const geo = gs.gb.geometry(); e.geos.push(geo);
      const mesh = new THREE.Mesh(geo, e.mat); mesh.position.set(gs.pivot[0], 0, gs.pivot[2]); e.group.add(mesh);
      const open = this.openGates.has(gs.key) ? 1 : 0;
      const gm: GateM = { spec: gs, mesh, open, target: open }; mesh.rotation.y = gs.sign * open * 1.75; e.gates.push(gm);
    }
    const ox = res.plan ? res.plan.ox : 0, oz = res.plan ? res.plan.oz : 0;
    for (const ds of o.dyn) {
      const geo = ds.gb.geometry(); e.geos.push(geo);
      const mesh = new THREE.Mesh(geo, e.mat); mesh.position.set(ox + ds.pivot[0], ds.pivot[1], oz + ds.pivot[2]); e.group.add(mesh); e.dyn.push({ spec: ds, mesh });
    }
    if (o.movers.length) {
      const bg = new GB(); bg.set(S.CARD, [0.55, 0.42, 0.28], 0, 0.3); bg.box(-0.5, 0, -0.5, 0.5, 1, 0.5); const geo = bg.geometry(); e.geos.push(geo);
      for (const m of o.movers) { const meshes: THREE.Mesh[] = []; for (let i = 0; i < m.n; i++) { const me = new THREE.Mesh(geo, e.mat); me.scale.set(m.size, m.size * 0.7, m.size); e.group.add(me); meshes.push(me); } e.movers.push({ m, meshes, ox: 0, oz: 0 }); }
    }
    for (const it of o.items) {
      if (this.taken.has(it.key)) continue;
      const geo = this.itemGeo.get(it.id); if (!geo) continue;
      const mesh = new THREE.Mesh(geo, e.mat); mesh.position.set(it.x, it.y, it.z); mesh.rotation.y = (hash32(it.x * 10, it.z * 10) % 100) / 16; e.group.add(mesh); e.itemMeshes.push({ key: it.key, mesh, it });
    }
    e.job = undefined; e.baker = undefined; e.res = undefined;
    this.chunkRoot.add(e.group);
  }
  private unload(e: Entry) {
    if (e.group) { this.chunkRoot.remove(e.group); for (const g of e.geos) g.dispose(); e.mat?.dispose(); e.tex?.dispose(); }
    this.entries.delete(e.key);
  }
  private prune() {
    const pcx = Math.floor(this.px / CHM), pcz = Math.floor(this.pz / CHM);
    for (const e of [...this.entries.values()]) if (Math.abs(e.cx - pcx) > this.R + 1 || Math.abs(e.cz - pcz) > this.R + 1) this.unload(e);
    this.world.prune(Math.floor(this.px / CELL), Math.floor(this.pz / CELL));
  }
  private cull() { for (const e of this.entries.values()) for (const p of e.parts) p.mesh.visible = Math.hypot(p.x - this.px, p.z - this.pz) < (e.plan ? 62 : 52); }
  private adapt(dt: number) {
    this.perfT += dt; this.perfN++;
    if (this.perfT < 2) return;
    const fps = this.perfN / this.perfT; this.perfT = 0; this.perfN = 0;
    let r = this.ratio;
    if (fps < 42) r = Math.max(0.6, r - 0.2); else if (fps > 57) r = Math.min(this.maxRatio, r + 0.1);
    if (Math.abs(r - this.ratio) > 0.01) { this.ratio = r; this.renderer.setPixelRatio(r); this.onResize(); }
  }
  private lightAt(x: number, z: number): number {
    const e = this.entries.get(Math.floor(x / CHM) + "," + Math.floor(z / CHM));
    if (!e || !e.lm) return 0.3;
    const i = Math.floor((x - e.lm.x0) / LM_TEX), j = Math.floor((z - e.lm.z0) / LM_TEX);
    if (i < 0 || j < 0 || i >= e.lm.n || j >= e.lm.n) return 0.3;
    const o = (j * e.lm.n + i) * 4;
    return (e.lm.data[o] + e.lm.data[o + 1] + e.lm.data[o + 2]) / 255;
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (this.opts.debug) { this.hudT -= 0.016; if (this.hudT <= 0) { this.hudT = 0.2; this.cb.onHud(this.hud()); } return; }
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now; this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    this.frame(dt, now / 1000);
  };
  frame(dt: number, tsec: number) {
    if (!this.ready) this.preload();
    else if (!this.paused) this.update(dt); else this.stream(dt);
    this.stepFade(dt);
    this.shared.uFade.value = this.ready ? this.fade.v : 0;
    this.shared.uTime.value = tsec;
    this.camera.position.set(this.px, this.py + this.eye + this.jump.y, this.pz);
    this.camera.rotation.y = this.yaw; this.camera.rotation.x = this.pitch; this.camera.rotation.z = this.roll;
    this.head.scale = this.pr < 0.2 ? 0.3 : 1;
    this.head.apply(this.camera, this.jump.airborne, this.jump.y);
    this.camera.updateMatrixWorld();
    if (!this.paused) this.adapt(dt);
    this.cull(); this.animateWorld(dt, tsec);
    const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir); (this.shared.uTorchDir.value as THREE.Vector3).copy(dir);
    const flick = this.torch < 0.2 ? (Math.random() < 0.06 ? 0 : 1) : 1;
    this.shared.uTorch.value = this.torchOn && this.torch > 0 && flick ? 1 : 0;
    this.shared.uSan.value = 1 - this.sanity; this.shared.uHeat.value = this.heat;
    this.shared.uFlash.value = this.flashT;
    applyZoom(this.camera);
    this.renderer.render(this.scene, this.camera);
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.1; this.cb.onHud(this.hud()); }
  }
  private preload() {
    const t0 = performance.now();
    let any = true;
    while (any && performance.now() - t0 < 30) any = this.pump(true);
    const need = [[0, 0]].every(() => { const e = this.entries.get(Math.floor(this.px / CHM) + "," + Math.floor(this.pz / CHM)); return !!e?.group; });
    const near = [...this.entries.values()].filter((e) => e.group).length >= 9;
    if (need && (near || !any)) { this.ready = true; this.fade.v = 0; this.fade.to = 1; this.fade.speed = 1.0; }
  }
  private stream(dt: number) {
    const p0 = performance.now(), budget = dt > 0.03 ? 3 : 6;
    do { if (!this.pump(false)) break; } while (performance.now() - p0 < budget);
  }
  private stepFade(dt: number) {
    const f = this.fade;
    if (f.v !== f.to) { f.v += Math.sign(f.to - f.v) * Math.min(Math.abs(f.to - f.v), f.speed * dt); if (f.v === f.to && f.then) { const th = f.then; f.then = null; th(); } }
  }
  private hud(): HudState {
    const items = hudItems(this.items);
    const c = this.world.cellAt(this.px, this.pz);
    const sector = !this.ready ? "Loading" : c.kind === 2 ? ROOM_NAMES[c.nroom!.kind as RoomKind] : c.kind === 1 ? "Pocket behind bars" : DISTRICTS[c.dist].name;
    return {
      stamina: this.stamina, sanity: this.sanity, items, msg: this.msgT > 0 ? this.msg : "", prompt: this.prompt, torch: this.torch, fps: this.fps, sector,
      pos: `${this.px.toFixed(1)}, ${this.pz.toFixed(1)}  seed ${this.seed}`, dev: this.devMode ? "DEV  1 gen  2 assembly  3 boiler  4 sanctum  5 elevator  6 great hall  7 pocket  8 squeeze  9 gate" : "",
      crouch: this.crouch, fade: this.fade.v, mode: c.kind === 2 ? "room" : "tunnel",
    };
  }

  private update(dt: number) {
    this.tGame += dt; this.msgT -= dt;
    const kd = (c: string) => this.keys.has(c);
    const c = this.world.cellAt(this.px, this.pz);
    this.roomHere = c.kind === 2 ? this.world.plan(c.nroom!.cx, c.nroom!.cz) : null;
    this.sanctHere = !!c.nroom && c.nroom.kind === "sanct";
    const kindHere = c.nroom?.kind;
    const hs = kindHere === "boil" ? 1 : kindHere === "gen" ? 0.75 : kindHere === "asm" ? 0.62 : kindHere === "hall" ? 0.5 : kindHere === "sanct" ? 0.15 : kindHere === "elev" ? 0.3 : DISTRICTS[c.dist].heat;
    this.heat += (hs - this.heat) * Math.min(1, dt * 0.3);
    if (!this.dead && !this.ending) {
      const want = (kd("KeyW") ? 1 : 0) - (kd("KeyS") ? 1 : 0), side = (kd("KeyD") ? 1 : 0) - (kd("KeyA") ? 1 : 0), moving = want !== 0 || side !== 0;
      const sq = this.world.squeezeAt(this.px, this.pz);
      const head = this.headroom(this.px, this.pz);
      this.crouch = kd("KeyC");
      const st = stepStamina(this.stamina, this.tired, !this.crouch && !sq.sq && head > 1.75 && (kd("ShiftLeft") || kd("ShiftRight")), moving, dt);
      if (st.tired && !this.tired) this.say("Out of breath.");
      this.stamina = st.stamina; this.tired = st.tired; const run = st.run;
      this.jump.step(!this.crouch && !sq.sq && kd("Space"), dt, head - this.eye - 0.15);
      const stoop = head < 1.8 && head >= 1.35, low = head < 1.35;
      let speed = this.crouch ? CROUCH_SPEED : run ? 4.1 : 2.3;
      if (stoop) speed *= 0.8; if (low || sq.sq) speed = Math.min(speed, sq.sq ? 0.8 : 1.0);
      if (this.tired) speed *= 0.75;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      let tx = fx * want + rx * side, tz = fz * want + rz * side;
      const l = Math.hypot(tx, tz); if (l > 0) { tx = (tx / l) * speed; tz = (tz / l) * speed; }
      const k = Math.min(1, dt * (moving ? 9 : 12)); this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k;
      const wantR = sq.sq ? PR_SQ : PR;
      if (wantR > this.pr) { if (this.world.circleFree(this.px, this.pz, wantR, this.openGates)) this.pr = Math.min(wantR, this.pr + dt * 0.6); } else this.pr = Math.max(wantR, this.pr - dt * 0.8);
      const ox = this.px, oz = this.pz;
      const nx = this.px + this.vx * dt, nz = this.pz + this.vz * dt;
      const headN = this.headroom(nx, nz);
      if (headN < 1.35 && !this.crouch && head >= 1.35) { this.say("Too low. Hold C to crouch."); this.vx = this.vz = 0; }
      else if (headN < 0.98) { this.vx = this.vz = 0; }
      else {
        const r = this.world.collide(this.px, this.pz, nx, nz, this.pr, this.openGates); this.px = r[0]; this.pz = r[1];
        if (this.world.freeP(this.px, this.pz, this.openGates)) this.safe = [this.px, this.pz];
        else if (Math.hypot(this.safe[0] - this.px, this.safe[1] - this.pz) < 1.5) { this.px = this.safe[0]; this.pz = this.safe[1]; }
      }
      const fl = this.world.floorAt(this.px, this.pz, this.py);
      if (fl > this.py) this.py = Math.min(fl, this.py + dt * 4.5); else this.py = Math.max(fl, this.py - dt * 6);
      const sp = Math.hypot(this.vx, this.vz);
      this.stride += Math.hypot(this.px - ox, this.pz - oz); this.bob += sp * dt * (sq.sq ? 2.2 : 2.6);
      const stepLen = run ? 1.9 : sq.sq ? 0.9 : 1.45;
      if (this.stride > stepLen) {
        this.stride = 0; const mode = sq.sq ? 3 : run ? 1 : this.crouch || low ? 2 : 0;
        this.sound?.footstep(this.stepSurface(), mode);
      }
      const maxEye = Math.max(0.78, this.headroom(this.px, this.pz) - 0.14);
      const eyeT = Math.min(low ? EYE_CROUCH : this.crouch ? CROUCH_EYE : EYE, maxEye);
      this.eye = Math.min(stepEye(this.eye, eyeT, dt), maxEye);
      const wantRoll = sq.sq ? (sq.axis === 0 ? 0.1 : -0.1) : 0; this.roll += (wantRoll - this.roll) * Math.min(1, dt * 4);
      void rz;
    }
    const pl = this.lightAt(this.px, this.pz), dark = pl < 0.08;
    const narrow = c.kind === 0 && c.zone >= 2 && c.ed.some((e) => e && e.aw < 1);
    if (this.sanctHere) this.sanity = Math.min(1, this.sanity + dt * 0.025);
    else if (dark) this.sanity = Math.max(0, this.sanity - dt * (this.torchOn ? 0.0008 : narrow ? 0.0055 : 0.0032));
    else if (pl > 0.35) this.sanity = Math.min(1, this.sanity + dt * 0.0016);
    keepCharge(this.torch);
    if (this.torchOn && this.torch > 0.12) this.torch = Math.max(0.12, this.torch - dt / 1500);
    this.flashT = Math.max(0, this.flashT - dt * 2.4); this.flashPulse = Math.max(0, this.flashPulse - dt);
    if (this.scald > 0) { this.scald -= dt; this.stamina = Math.max(0, this.stamina - dt * 0.05); }
    this.stream(dt);
    this.dirT -= dt; if (this.dirT <= 0) { this.dirT = 1; this.prune(); }
    this.shared.uAmb.value = this.sanctHere ? 0.02 : 0.012;
    this.hazards(dt); this.interactPrompt();
    if (!this.dead && !this.ending && this.ready) {
      const [fx, fz] = [-Math.sin(this.yaw), -Math.cos(this.yaw)];
      const now = performance.now(); this.toggles = this.toggles.filter((t) => now - t < 1600);
      this.creatures.update({
        world: this.world, gates: this.openGates, px: this.px, pz: this.pz, fx, fz, t: this.tGame, dt, torchOn: this.torchOn, toggles: this.toggles.length, flashed: this.flashPulse > 0,
        running: (kd("ShiftLeft") || kd("ShiftRight")) && Math.hypot(this.vx, this.vz) > 3, crouch: this.crouch, inSanct: this.sanctHere, lightAt: (x, z) => this.lightAt(x, z), seed: this.seed,
        say: (m) => { if (this.noRepeat.ok(m, this.tGame)) this.say(m); }, hush: this.crouch ? 1 : 0,
        hit: (kind, dmg) => this.onHit(kind, dmg),
        sound: { bark: (p, far) => this.sound?.bark(p, far), claws: (p, n, f) => this.sound?.claws(p, n, f), growl: (p) => this.sound?.growl(p), thump: (p, b) => this.sound?.thump(p, b), wet: (p) => this.sound?.wet(p), smiler: (p, l) => this.sound?.smiler(p, l), moths: (p, l) => this.sound?.moths(p, l), step: (p) => this.sound?.step(p), breath: (p, g) => this.sound?.breath(p, g) },
      });
    }
    this.unease(dt); this.audio(dt);
    if (this.elevTimer > 0) { this.elevTimer -= dt; }
    this.checkExit();
    const lift = this.world.nearestElevator(Math.floor(this.px / CELL), Math.floor(this.pz / CELL));
    const line = this.exitSense.check(lift ? Math.hypot(lift[0] - this.px, lift[1] - this.pz) : Infinity, this.tGame, this.msgT > 0 || this.ending);
    if (line) this.say(line, 5);
  }
  private safe: [number, number] = [14, 14];
  private stepSurface() {
    const c = this.world.cellAt(this.px, this.pz);
    if (c.kind === 2) { const k = c.nroom!.kind; return k === "sanct" ? 3 : k === "elev" ? 4 : k === "boil" && this.py < -0.7 ? 1 : k === "asm" && this.py > 1 ? 1 : 0; }
    if (c.chamber === 4) return 1;
    return 0;
  }
  private onHit(kind: string, dmg: number) {
    if (kind === "die") { this.die(); return; }
    this.stamina = Math.max(0, this.stamina - dmg * 0.8); this.sanity = Math.max(0, this.sanity - dmg * 0.12);
    if (kind === "moth") { this.torch = Math.max(Math.min(this.torch, 0.12), this.torch - dmg * 0.01); return; }
    this.sound?.scorch(); this.vx = this.vz = 0;
  }
  private die() {
    if (this.dead) return; this.dead = true; this.say("Nothing is left to hear.", 6);
    this.fade.to = 0; this.fade.speed = 0.7; this.fade.then = () => { this.cb.onDeath(); };
  }

  private facingDot(x: number, z: number) { const dx = x - this.px, dz = z - this.pz, d = Math.hypot(dx, dz) || 1; return (dx * -Math.sin(this.yaw) + dz * -Math.cos(this.yaw)) / d; }
  private nearestItem(): { e: Entry; i: number; d: number } | null {
    let best: { e: Entry; i: number; d: number } | null = null;
    for (const e of this.entries.values()) e.itemMeshes.forEach((m, i) => {
      const d = Math.hypot(m.it.x - this.px, m.it.z - this.pz);
      if (d < 1.9 && Math.abs(m.it.y - this.py) < 1.2 && this.facingDot(m.it.x, m.it.z) > 0.45 && (!best || d < best.d)) best = { e, i, d };
    });
    return best;
  }
  private gallium?: Gallium;
  private interactPrompt() {
    this.prompt = "";
    this.gallium ??= new Gallium(this.scene, this.seed, 0.35);
    const room = this.roomHere?.spec, boil = room?.kind === "boil" ? `${room.cx},${room.cz}` : null;
    if (this.gallium.update(performance.now() / 1000, this.px, this.pz, boil, (x, z) => this.world.floorAt(x, z, this.py), (x, z, nx, nz) => this.world.collide(x, z, nx, nz, this.pr, this.openGates))) this.say("Something warm and orange is pooling where no pipe leaks.");
    if (this.gallium.near) { this.prompt = "E  touch the orange liquid"; return; }
    const it = this.nearestItem();
    if (it) { const m = it.e.itemMeshes[it.i]; this.prompt = this.carried() >= CARRY ? "Hands full (" + CARRY + ")" : "E  Take " + ITEM_NAMES[m.it.id]; return; }
    const g = this.world.gateNear(this.px, this.pz, this.openGates);
    if (g && this.facingDot(g.x, g.z) > 0.5) { this.prompt = this.items.lockpick ? "E  Pick the lock" : "A chained gate. It needs a lockpick."; return; }
    const ed = this.roomHere?.elevDoor;
    if (ed && Math.hypot(ed.x - this.px, ed.z - this.pz) < 3.2) this.prompt = this.roomHere!.elevOpen ? "The lift is open. Step inside." : "E  Call the lift";
  }
  private interact() {
    if (this.gallium?.near) { this.say("It climbs your fingers, warm as blood."); this.fade.to = 0; this.fade.speed = 0.6; this.fade.then = () => this.cb.onExit("l16"); return; }
    const it = this.nearestItem();
    if (it) {
      const m = it.e.itemMeshes[it.i];
      if (this.carried() >= CARRY) { this.say("Hands full. Drop something by using it."); return; }
      this.items[m.it.id] = (this.items[m.it.id] ?? 0) + 1; this.taken.add(m.key); it.e.group!.remove(m.mesh); it.e.itemMeshes.splice(it.i, 1);
      this.sound?.pickup(); this.say("Took " + ITEM_NAMES[m.it.id] + ".", 2.5); return;
    }
    const g = this.world.gateNear(this.px, this.pz, this.openGates);
    if (g && this.facingDot(g.x, g.z) > 0.5) {
      if (!this.items.lockpick) { this.sound?.locked([g.x, 1, g.z]); this.say("Locked. The chain is old but the lock is not."); return; }
      this.sound?.lockpick([g.x, 1, g.z], 8); this.say("Working the lock...", 3);
      const key = g.e.key; window.setTimeout(() => { if (this.disposed) return; this.openGates.add(key); for (const e of this.entries.values()) for (const gm of e.gates) if (gm.spec.key === key) gm.target = 1; this.sound?.gate([g.x, 1, g.z], true); this.say("The gate swings open."); }, 1800);
      return;
    }
    const ed = this.roomHere?.elevDoor;
    if (ed && Math.hypot(ed.x - this.px, ed.z - this.pz) < 3.2 && !this.roomHere!.elevOpen) { this.roomHere!.setElev(true); this.sound?.elevator(true); this.say("The doors grind apart. The lift is cold and dry."); }
  }
  private useItem(id: string) {
    if (!(this.items[id] > 0)) return;
    const take = () => { this.items[id]--; if (this.items[id] <= 0) delete this.items[id]; };
    if (id === "almond") { take(); this.stamina = Math.min(1, this.stamina + 0.6); this.sanity = Math.min(1, this.sanity + 0.06); this.tired = false; this.sound?.drink(); this.say("Almond Water. Cold, and faintly sweet."); }
    else if (id === "food") { take(); this.stamina = Math.min(1, this.stamina + 0.3); this.sanity = Math.min(1, this.sanity + 0.08); this.sound?.eat(); this.say("You eat. It helps more than it should."); }
    else if (id === "battery") { take(); this.torch = Math.min(1, this.torch + 0.6); this.sound?.click(); this.say("New batteries in the torch."); }
    else if (id === "bandage") { take(); this.scald = 0; this.bites = 0; this.sanity = Math.min(1, this.sanity + 0.04); this.sound?.bandage(); this.say("You wrap the burn. The heat is easier to bear."); }
    else if (id === "flash") { take(); this.flashT = 1; this.flashPulse = 0.6; this.sound?.flash([this.px, 1.5, this.pz]); this.say("The flash device goes off. Everything flinches.", 3); this.flashes.push({ x: this.px, y: 1.6, z: this.pz, col: [1, 1, 0.9], I: 3, life: 0.5, max: 0.5 }); }
  }

  private emitList(): Emitter[] { const o: Emitter[] = []; for (const e of this.entries.values()) for (const m of e.emits) if (Math.abs(m.x - this.px) < 40 && Math.abs(m.z - this.pz) < 40) o.push(m); return o; }
  private hazards(dt: number) {
    const ems = this.emitList();
    for (const m of ems) {
      const key = m.kind + Math.round(m.x * 2) + "," + Math.round(m.z * 2);
      const d = Math.hypot(m.x - this.px, m.z - this.pz);
      if (m.kind === "wire" || m.kind === "outlet") {
        let h = this.haz.get(key); if (!h) { h = { t: 2 + (hash32(m.x * 7, m.z * 7) % 700) / 100, ph: 0 }; this.haz.set(key, h); }
        h.t -= dt;
        if (h.t <= 0) {
          if (h.ph === 0) { h.ph = 1; h.t = m.kind === "wire" ? 1.5 : 1.1; this.sound?.spit([m.x, m.y, m.z]); }
          else if (h.ph === 1) {
            h.ph = 0; h.t = 5 + (hash32(m.x, m.z) % 600) / 100 + Math.random() * 4;
            this.flashes.push({ x: m.x, y: m.y + 0.2, z: m.z, col: [0.7, 0.8, 1], I: m.kind === "wire" ? 1.6 : 0.6, life: 0.18, max: 0.18 });
            if (m.kind === "wire") { this.sound?.arc([m.x, m.y, m.z]); if (d < 1.15) { this.onHit("wire", 0.5); this.say("The wire arcs and throws you back."); const dx = this.px - m.x, dz = this.pz - m.z, l = Math.hypot(dx, dz) || 1; const r = this.world.collide(this.px, this.pz, this.px + (dx / l) * 1.0, this.pz + (dz / l) * 1.0, this.pr, this.openGates); this.px = r[0]; this.pz = r[1]; } }
            else this.sound?.crackle([m.x, m.y, m.z], 4);
          }
        } else if (h.ph === 1 && Math.random() < dt * 14) { this.flashes.push({ x: m.x, y: m.y, z: m.z, col: [0.8, 0.85, 1], I: 0.4, life: 0.07, max: 0.07 }); }
      } else if (m.kind === "steam" && d < 0.9 && this.scald <= 0 && Math.abs(m.y - this.py - 1) < 1.5) { this.scald = 8; this.stamina = Math.max(0, this.stamina - 0.15); this.say("A hot pipe. The skin on your arm stings."); this.sound?.scorch(); }
      else if (m.kind === "gen") this.generator(m, d, dt, key);
    }
    this.flashes = this.flashes.filter((f) => (f.life -= dt) > 0);
  }
  private generator(m: Emitter, d: number, dt: number, key: string) {
    let g = this.gen.get(key); if (!g) { g = { t: 0, ph: 0, blown: false, entered: -1 }; this.gen.set(key, g); }
    if (g.blown) return;
    if (d < 20) { if (g.entered < 0) g.entered = this.tGame; } else if (g.ph === 0) g.entered = -1;
    if (g.ph === 0 && g.entered >= 0 && this.tGame - g.entered > 40 + (hash32(m.x, m.z) % 50)) { g.ph = 1; g.t = 0; this.say("The generator is straining. The needle is in the red."); }
    if (g.ph === 1) {
      g.t += dt; const s = clamp(g.t / 8, 0, 1);
      if (Math.random() < dt * (1 + s * 6)) { this.sound?.crackle([m.x, m.y + 1, m.z], 3); this.flashes.push({ x: m.x, y: m.y + 1, z: m.z, col: [1, 0.3, 0.2], I: 1.0 * s, life: 0.1, max: 0.1 }); }
      if (g.t > 3 && Math.random() < dt * 0.6) this.sound?.genWarn([m.x, m.y, m.z], s);
      this.shared.uTime.value += 0;
      if (g.t > 8) {
        g.ph = 2; g.blown = true; this.sound?.explode([m.x, m.y, m.z]); this.flashT = d < 12 ? 1 : 0.3; this.flashes.push({ x: m.x, y: m.y + 1, z: m.z, col: [1, 0.6, 0.2], I: 3.5, life: 1.2, max: 1.2 });
        if (d < 7) { this.onHit("blast", 0.7); const dx = this.px - m.x, dz = this.pz - m.z, l = Math.hypot(dx, dz) || 1; const r = this.world.collide(this.px, this.pz, this.px + (dx / l) * 2, this.pz + (dz / l) * 2, this.pr, this.openGates); this.px = r[0]; this.pz = r[1]; this.say("The generator went up. You were far enough to walk away."); }
        else this.say("A generator blows somewhere close.");
      }
    }
    this.genStrain = g.ph === 1 ? clamp(g.t / 8, 0, 1) : 0; this.genBlown = g.blown;
  }
  private genStrain = 0; private genBlown = false;
  private unease(dt: number) {
    if (!this.sound) return;
    const c = this.world.cellAt(this.px, this.pz);
    this.halluT -= dt; this.creakT -= dt; this.crackT -= dt; this.emitterT -= dt;
    const hot = c.kind === 0 && c.zone >= 2, narrow = hot && c.ed.some((e) => e && e.aw < 1.1);
    if (this.halluT <= 0 && !this.sanctHere) {
      this.halluT = (narrow ? 22 : hot ? 45 : 90) + Math.random() * 30;
      const a = Math.random() * 6.28, r = 5 + Math.random() * 6, p: [number, number, number] = [this.px + Math.cos(a) * r, 1.4, this.pz + Math.sin(a) * r];
      if (hot && this.sanity < 0.9) { if (Math.random() < 0.5) this.sound.whisper(p); else this.sound.cry(p); this.sanity = Math.max(0, this.sanity - 0.01); }
      else if (Math.random() < 0.4) this.sound.bark(p, true);
    }
    if (this.creakT <= 0) { this.creakT = 14 + Math.random() * 26; const a = Math.random() * 6.28; this.sound.tick([this.px + Math.cos(a) * 6, 2, this.pz + Math.sin(a) * 6]); }
    if (this.crackT <= 0) { this.crackT = 3 + Math.random() * 9; const em = this.emitList().filter((m) => m.kind === "hum" || m.kind === "buzz" || m.kind === "outlet"); if (em.length) { const m = em[Math.floor(Math.random() * em.length)]; if (Math.random() < 0.5) this.sound.crackle([m.x, m.y, m.z]); else this.sound.relay([m.x, m.y, m.z]); } }
    for (const m of this.emitList()) if (m.kind === "drip" && Math.random() < dt * 0.25) this.sound.drip([m.x, 0.1, m.z]);
  }
  private audio(dt: number) {
    if (!this.sound) return;
    if (this.sound.broken) { this.sound.dispose(); this.sound = new Sound(); this.sound.resume(); }
    const reqs: VoiceReq[] = [];
    for (const m of this.emitList()) {
      const kind = VOICE[m.kind]; if (!kind) continue;
      if (m.kind === "gen" && this.genBlown) continue;
      const d = Math.hypot(m.x - this.px, m.z - this.pz), R = VOICE_R[m.kind] ?? 16;
      if (d > R) continue;
      const los = this.world.los(this.px, this.pz, m.x, m.z);
      reqs.push({ kind, x: m.x, y: m.y, z: m.z, occ: los ? 0 : 0.85, dist: d, k: (1 - d / R) * (m.kind === "gen" ? 1 + this.genStrain : 1) });
    }
    reqs.sort((a, b) => a.dist - b.dist);
    const c = this.world.cellAt(this.px, this.pz);
    let sp = [0.9, 0.2, 0];
    if (c.kind === 2) { const k = c.nroom!.kind; sp = k === "sanct" ? [0, 0.1, 1.3] : k === "asm" || k === "hall" ? [0, 0.1, 1] : k === "elev" ? [0.4, 0.5, 0] : [0.1, 0.9, 0.1]; }
    else { const e0 = this.world.squeezeAt(this.px, this.pz); const lx = Math.abs(this.px - c.cx), lz = Math.abs(this.pz - c.cz); const inArm = Math.max(lx, lz) > c.hw; sp = e0.sq ? [1.1, 0, 0] : c.chamber >= 0 ? [0.2, 0.7, 0.3] : inArm ? [0.9, 0.2, 0] : [0.6, 0.5, 0]; }
    this.sound.update(dt, this.px, this.py + this.eye, this.pz, this.yaw, reqs, sp, this.sanctHere ? 0.3 : 1, this.genStrain);
  }
  private checkExit() {
    const ed = this.roomHere?.elevDoor;
    if (!ed || !this.roomHere!.elevOpen || this.ending || this.dead) return;
    const cx = ed.x - ed.fx * 0.9, cz = ed.z - ed.fz * 0.9;
    if (Math.hypot(cx - this.px, cz - this.pz) < 0.75) {
      this.ending = true; this.say("The doors close. The lift starts to go down.", 8);
      this.sound?.elevator(false); this.sound?.elevatorDescend();
      this.fade.to = 0; this.fade.speed = 0.35; const to = this.roomHere!.spec.exitTo;
      this.fade.then = () => this.cb.onExit(to);
    }
  }

  private devGoto(n: number) {
    const kinds: Record<number, RoomKind> = { 1: "gen", 2: "asm", 3: "boil", 4: "sanct", 5: "elev", 6: "hall" };
    const pcx = Math.floor(this.px / CHM), pcz = Math.floor(this.pz / CHM);
    if (kinds[n]) {
      const s = this.world.roomsNear(pcx, pcz, 14, kinds[n])[0];
      if (!s) { this.say("No such room in range."); return; }
      const at: Record<string, [number, number, number]> = { gen: [14, 23.5, 0], asm: [16, 29, 0], boil: [16, 25.5, 0], sanct: [18, 24.2, 0], elev: [16, 16, 0], hall: [16, 29, 0] };
      const a = at[s.kind];
      this.teleport(s.cx * CHM + a[0], s.cz * CHM + a[1], a[2]);
    } else if (n === 7 || n === 8 || n === 9) {
      const want = n === 7 ? (c: ReturnType<World["cellAt"]>) => c.kind === 1 : n === 8 ? (c: ReturnType<World["cellAt"]>) => c.ed.some((e) => e && e.type === 2) : (c: ReturnType<World["cellAt"]>) => c.ed.some((e) => e && e.bars === 2);
      for (let r = 0; r < 60; r++) for (let a = -r; a <= r; a++) for (const [di, dj] of [[a, -r], [a, r], [-r, a], [r, a]]) {
        const ci = Math.floor(this.px / CELL) + di, cj = Math.floor(this.pz / CELL) + dj, c = this.world.cell(ci, cj);
        if (c.kind !== 2 && want(c)) { const d = n === 7 ? c.arms.findIndex(Boolean) : c.ed.findIndex((e) => e && (n === 8 ? e.type === 2 : e.bars === 2)); const dd = d < 0 ? 0 : d; this.teleport(c.cx - [1, 0, -1, 0][dd] * 1.4, c.cz - [0, 1, 0, -1][dd] * 1.4, Math.atan2(-[1, 0, -1, 0][dd] * -1, 0) * 0 + [-Math.PI / 2, Math.PI, Math.PI / 2, 0][dd]); return; }
      }
      this.say("None nearby.");
    }
  }
  teleport(x: number, z: number, yaw = 0) { this.px = x; this.pz = z; this.py = this.world.floorAt(x, z, 0); this.vx = this.vz = 0; this.yaw = yaw; this.pitch = 0; this.safe = [x, z]; for (let i = 0; i < 4; i++) this.pump(true); }
  settle(max = 4000) { let n = 0; while (n++ < max && this.pump(true)); }
  info() { return { px: this.px, pz: this.pz, py: this.py, chunks: [...this.entries.values()].filter((e) => e.group).length, tris: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls, geos: this.renderer.info.memory.geometries, tex: this.renderer.info.memory.textures }; }
  devJump(n: number) { this.devGoto(n); }
  skipFade() { this.fade.v = 1; this.fade.to = 1; this.ready = true; }
  get yaw0() { return this.yaw; }
  setLook(yaw: number, pitch = 0) { this.yaw = yaw; this.pitch = pitch; }
  setTorch(on: boolean) { this.torchOn = on; }
  getWorld() { return this.world; }

  private animateWorld(dt: number, t: number) {
    const cp = this.camera.position;
    for (const e of this.entries.values()) {
      if (!e.group) continue;
      for (const g of e.gates) { if (g.open !== g.target) { g.open += Math.sign(g.target - g.open) * Math.min(Math.abs(g.target - g.open), dt * 0.7); g.mesh.rotation.y = g.spec.sign * g.open * 1.75; } }
      for (const d of e.dyn) {
        const s = d.spec;
        if (s.mode === "spin") d.mesh.rotation.set(s.axis[0] * t * s.speed, s.axis[1] * t * s.speed, s.axis[2] * t * s.speed);
        else if (s.mode === "slide") { const o = Math.sin(t * s.speed + s.phase) * s.amp; d.mesh.position.set(e.plan!.ox + s.pivot[0] + s.axis[0] * o, s.pivot[1] + s.axis[1] * o, e.plan!.oz + s.pivot[2] + s.axis[2] * o); }
        else if (s.mode === "leaf") { const open = e.plan?.elevOpen ? 1 : 0; const cur = (d.mesh.userData.o ?? 0) as number; const n = cur + Math.sign(open - cur) * Math.min(Math.abs(open - cur), dt * 0.5); d.mesh.userData.o = n; const o = n * s.amp; d.mesh.position.set(e.plan!.ox + s.pivot[0] + s.axis[0] * o, s.pivot[1], e.plan!.oz + s.pivot[2] + s.axis[2] * o); }
      }
      for (const mv of e.movers) {
        const m = mv.m, L = Math.hypot(m.x1 - m.x0, m.z1 - m.z0), ox = e.plan!.ox, oz = e.plan!.oz;
        mv.meshes.forEach((me, i) => { const u = (((t * m.speed + (i * L) / m.n) % L) + L) % L / L; me.position.set(ox + m.x0 + (m.x1 - m.x0) * u, m.y - 0.04, oz + m.z0 + (m.z1 - m.z0) * u); me.rotation.y = i * 0.7; });
      }
    }
    const cand: { x: number; y: number; z: number; r: number; c: [number, number, number]; d: number }[] = [];
    const add = (x: number, y: number, z: number, r: number, c: [number, number, number], I: number) => { const d = Math.hypot(x - cp.x, z - cp.z); if (d < r + 14) cand.push({ x, y, z, r, c: [c[0] * I, c[1] * I, c[2] * I], d }); };
    for (const m of this.emitList()) {
      if (m.I && m.col) { let I = m.I; if (m.kind === "fire") I *= 0.8 + 0.3 * Math.sin(t * 9 + (m.id ?? 0) * 3) * Math.sin(t * 5.3 + 1); else if (m.kind === "lamp" && m.id) I *= 0.5 + 0.5 * (Math.sin(t * 3 + m.x) > 0.3 ? 1 : 0.3); add(m.x, m.y, m.z, m.r, m.col, I); }
      if (m.kind === "gen" && this.genStrain > 0) add(m.x, m.y + 1.5, m.z, 7, [1, 0.15, 0.08], this.genStrain * (0.5 + 0.5 * Math.sin(t * 14)));
    }
    for (const f of this.flashes) add(f.x, f.y, f.z, 8, f.col, f.I * (f.life / f.max));
    cand.sort((a, b) => a.d - b.d);
    const dl = this.shared.uDL.value as THREE.Vector4[], dc = this.shared.uDC.value as THREE.Vector3[];
    for (let i = 0; i < NDL; i++) { const c = cand[i]; if (c) { dl[i].set(c.x, c.y, c.z, c.r); dc[i].set(c.c[0], c.c[1], c.c[2]); } else dl[i].w = 0; }
    const lp = this.lightAt(this.px, this.pz);
    this.dustMat.uniforms.uSize.value = 20 + lp * 60;
    for (let i = 0; i < 110; i++) {
      const o = i * 3;
      this.dustPos[o] += Math.sin(t * 0.2 + i) * 0.1 * dt; this.dustPos[o + 1] += Math.sin(t * 0.3 + i * 2) * 0.05 * dt - 0.02 * dt; this.dustPos[o + 2] += Math.cos(t * 0.25 + i) * 0.1 * dt;
      for (const k of [0, 2]) { if (this.dustPos[o + k] > 6) this.dustPos[o + k] -= 12; if (this.dustPos[o + k] < -6) this.dustPos[o + k] += 12; }
      if (this.dustPos[o + 1] < 0) this.dustPos[o + 1] += 3;
    }
    this.dust.position.set(cp.x, Math.max(0, this.py), cp.z);
    const leaks = this.emitList().filter((m) => m.kind === "steam").slice(0, 4);
    for (let i = 0; i < 60; i++) {
      const L = leaks[i % Math.max(1, leaks.length)];
      if (!L) { this.steamA[i] = 0; continue; }
      const ph = (t * 0.55 + i * 0.173) % 1;
      this.steamPos[i * 3] = L.x + Math.sin(i * 7.3) * 0.15 * ph * 3; this.steamPos[i * 3 + 1] = L.y + ph * 1.6; this.steamPos[i * 3 + 2] = L.z + Math.cos(i * 3.1) * 0.15 * ph * 3;
      this.steamA[i] = (1 - ph) * Math.min(1, ph * 6) * 0.9;
    }
    (this.steam.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true; (this.steam.geometry.getAttribute("aA") as THREE.BufferAttribute).needsUpdate = true;
    (this.dust.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    this.steam.position.set(0, 0, 0);
    void FAR;
  }

  private untune?: () => void;
  dispose() { this.untune?.();
    this.disposed = true; cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown); window.removeEventListener("keyup", this.onKeyUp); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.onResize);
    document.removeEventListener("pointerlockchange", this.onLockChange); document.removeEventListener("mousemove", this.onMouse); document.removeEventListener("visibilitychange", this.onBlur);
    this.renderer.domElement.removeEventListener("mousedown", this.onClick);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    for (const e of [...this.entries.values()]) this.unload(e);
    this.creatures.dispose(); this.glowMat.dispose();
    this.dust.geometry.dispose(); this.dustMat.dispose(); this.steam.geometry.dispose(); this.steamMat.dispose();
    for (const g of this.itemGeo.values()) g.dispose();
    this.sound?.dispose(); this.renderer.dispose(); this.renderer.domElement.remove();
    if ((window as unknown as { __l3?: Engine }).__l3 === this) delete (window as unknown as { __l3?: Engine }).__l3;
  }
}
export type { ItemSpawn };
