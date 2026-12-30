import { HeadMotion } from "../../../shared/player/head";
import { torchClick } from "../../../shared/player/torch-click";
import { tune, isLow } from "../../../shared/system/quality";
import { bag, hudItems, takenFrom, loadCharge, keepCharge } from "../../../shared/player/inventory";
import { trackCamera } from "../../../shared/system/dev-camera";
import { step as noclip } from "../../../shared/player/noclip";
import { Scenery } from "./scenery";
import { stepStamina, CROUCH_EYE, CROUCH_SPEED, stepEye, takeJump } from "../../../shared/player/move";
import { applyZoom } from "../../../shared/player/zoom";
import { ExitSense } from "../../../shared/system/exit-sense";
import info from "../info";
import { breathe, type Report } from "../../../shared/system/load-step";
import * as THREE from "three";
import { EYE, PLAYER_H, PR, SEA_Y, clamp, lerp, smooth, sunDir } from "./core";
import { Plants, buildPlantProtos, buildTree } from "./flora";
import { Lighting } from "./light";
import { buildStruct } from "./mesher";
import type { StructMesh } from "./mesher";
import { buildItemGeo } from "./props";
import { Sound } from "./audio";
import {
  buildSea, buildTerrain, createShared, makeCurtainMaterial, makeEnvMap, makeFloraMaterial, makePatchTexture, makeSkyMaterial,
  makeSurfaceMaterial, makeTileMaterial, makeTileTexture, makeWaterMaterial, makeWhiteTile, setPools,
} from "./visuals";
import type { Shared } from "./visuals";
import { ITEM_NAMES, World } from "./world";
import type { ItemDef, ItemType, StructDef } from "./world";

export interface HudState {
  stamina: number;
  sanity: number;
  items: { id: string; name: string; n: number }[];
  msg: string;
  prompt: string;
  torch: number;
  fps: number;
  sector: string;
  pos: [number, number, number];
  dev: { on: boolean; lines: string[] };
}
export interface EngineCallbacks { onHud(h: HudState): void; onExit(to: "l37"): void; onDeath(): void; onLock(locked: boolean): void }
export interface EngineOpts { fast?: boolean; manual?: boolean; shadowSize?: number; pixelRatio?: number; debug?: boolean }

const ITEM_ORDER: ItemType[] = ["almond", "food", "battery", "bandage"];
const PER_TYPE = 4, TOTAL = 6;
const DIVE_SECONDS = 3;

export class Engine {
  private head = new HeadMotion();
  private lamp = new THREE.SpotLight(0xfff2d8, 0, 24, 0.46, 0.85, 1.1);
  devMode = false;
  private world: World;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private shared: Shared;
  private light: Lighting;
  private plants!: Plants;
  private scenery?: Scenery;
  private sound: Sound | null = null;
  private sky: THREE.Mesh;
  private overlay!: THREE.Mesh;
  private overlayMat!: THREE.ShaderMaterial;
  private fog = new THREE.FogExp2(0xf0a8cf, 0.0034);
  private disposables: { dispose(): void }[] = [];
  private itemMeshes = new Map<string, THREE.Mesh>();
  private itemGeo = new Map<ItemType, THREE.BufferGeometry>();
  private itemMat!: THREE.MeshStandardMaterial;
  private structMeshes: StructMesh[] = [];
  private keys = new Set<string>();
  private yaw = 0; private pitch = 0;
  private px = 0; private py = 0; private pz = 0;
  private vx = 0; private vz = 0; private vy = 0;
  private air = false; private swim = false; private under = false;
  private camY = 1.62; private eyeH = EYE;
  private paused: boolean;
  private torch = loadCharge();
  private ignoreMouse = 4;
  private raf = 0; private last = performance.now();
  private disposed = false;
  private stepDist = 0;
  private stamina = 1; private tired = false; private sanity = 100; private time = 0;
  private inv = bag();
  private used = new Set<string>();
  private lastPicked: ItemType | null = null;
  private msg = ""; private msgT = 0;
  private hintShown = false;
  private diveT = 0; private exitT = -1; private exited = false;
  private retT = -1; private retDone = false;
  private fpsAcc = 0; private fpsN = 0; private fps = 60; private hudT = 0;
  private dim = 0;
  private devIdx = new Map<string, number>();
  private prompt = "";
  private target: ItemDef | null = null;
  private tileTexW!: THREE.Texture;

  constructor(private container: HTMLElement, seed: number, private cb: EngineCallbacks, private opts: EngineOpts = {}) {
    this.used = takenFrom(seed);
    this.paused = !opts.fast;
    this.world = new World(seed);
    const sunV = new THREE.Vector3(...sunDir());

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: !isLow(), powerPreference: "high-performance" }));
    this.untune = tune(r);
    r.setPixelRatio(opts.pixelRatio ?? Math.min(window.devicePixelRatio || 1, 1.5));
    r.setSize(container.clientWidth || 800, container.clientHeight || 600);
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;
    r.domElement.style.cssText = "display:block;width:100%;height:100%;outline:none";
    container.appendChild(r.domElement);
    this.camera = new THREE.PerspectiveCamera(74, (container.clientWidth || 800) / (container.clientHeight || 600), 0.15, 9000);
    trackCamera(this.camera);
    this.scene.add(this.camera);
    this.lamp.position.set(0.12, -0.12, 0);
    this.lamp.target.position.set(0, 0, -6);
    this.camera.add(this.lamp, this.lamp.target);
    this.scene.fog = this.fog;

    const sh = (this.shared = createShared(sunV));
    this.scene.environment = makeEnvMap(r, sunV);
    this.scene.environmentIntensity = 0.9;
    const skyMat = makeSkyMaterial(sh);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat);
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    this.disposables.push(skyMat, this.sky.geometry);
    this.light = new Lighting(this.scene, opts.shadowSize ?? 4096);

  }

  async load(report: Report) {
    const w = this.world, sh = this.shared, r = this.renderer, opts = this.opts;
    const next = async (p: number) => { report(p); await breathe(); return !this.disposed; };
    if (!(await next(0.05))) return;

    for (const [i, s] of w.structs.entries()) {
      this.structMeshes.push(buildStruct(w, s));
      if (!(await next(0.05 + 0.35 * ((i + 1) / w.structs.length)))) return;
    }
    w.placeItems();
    setPools(sh, w);
    const org = new THREE.Vector3(-420, -420, 840);
    sh.uPatchOrg.value.copy(org);
    sh.uPatch.value = makePatchTexture(w, org);
    this.disposables.push(sh.uPatch.value);

    if (!(await next(0.45))) return;

    const groundMat = makeSurfaceMaterial(sh, { ground: true });
    const structMat = makeSurfaceMaterial(sh, { vertexColors: true });
    const tileTex = makeTileTexture();
    const tileMat = makeTileMaterial(sh, tileTex);
    const poolWater = makeWaterMaterial(sh, false);
    const seaWater = makeWaterMaterial(sh, true);
    const curtainMat = makeCurtainMaterial(sh);
    const floraMat = makeFloraMaterial(false, 0.14);
    const treeMat = makeFloraMaterial(true, 0.1);
    const cloudMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: new THREE.Color(0xffb6e2), emissiveIntensity: 0.55 });
    this.itemMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, emissive: new THREE.Color(0xffd0ec), emissiveIntensity: 0.22 });
    this.tileTexW = makeWhiteTile();
    this.disposables.push(groundMat, structMat, tileTex, tileMat, poolWater, seaWater, curtainMat, floraMat, treeMat, cloudMat, this.itemMat, this.tileTexW);

    const ground = new THREE.Mesh(buildTerrain(w), groundMat);
    ground.receiveShadow = true; ground.frustumCulled = false;
    const sea = new THREE.Mesh(buildSea(w), seaWater);
    sea.renderOrder = 3; sea.frustumCulled = false;
    sea.position.y = 0;
    this.scene.add(ground, sea);
    this.disposables.push(ground.geometry, sea.geometry);

    for (const m of this.structMeshes) {
      if (m.solid) { const me = new THREE.Mesh(m.solid, structMat); me.castShadow = true; me.receiveShadow = true; this.scene.add(me); this.disposables.push(m.solid); }
      if (m.tile) { const me = new THREE.Mesh(m.tile, tileMat); me.receiveShadow = true; this.scene.add(me); this.disposables.push(m.tile); }
      if (m.water) { const me = new THREE.Mesh(m.water, poolWater); me.renderOrder = 2; this.scene.add(me); this.disposables.push(m.water); }
      if (m.cloud) { const me = new THREE.Mesh(m.cloud, cloudMat); this.scene.add(me); this.disposables.push(m.cloud); }
    }
    if (!(await next(0.65))) return;
    for (const c of w.curtains) {
      const g = new THREE.PlaneGeometry(c.w, c.h, 14, 40);
      const p = g.attributes.position, hang = new Float32Array(p.count).fill(1);
      if (c.arch) {
        const rad = c.w / 2;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), v = p.getY(i) / c.h + 0.5;
          const top = c.h - rad + Math.sqrt(Math.max(0, rad * rad - x * x));
          p.setY(i, v * top - c.h / 2);
          hang[i] = smooth(0, 0.9, rad - Math.abs(x));
        }
      }
      g.setAttribute("hang", new THREE.BufferAttribute(hang, 1));
      const me = new THREE.Mesh(g, curtainMat);
      me.position.set(c.x, c.y + c.h / 2, c.z); me.rotation.y = c.ang; me.renderOrder = 4; me.receiveShadow = false;
      this.scene.add(me); this.disposables.push(g);
    }
    for (const t of w.trees) {
      const g = buildTree(t.kind, t.seed, t.h);
      const me = new THREE.Mesh(g, treeMat);
      me.position.set(t.x, w.heightAt(t.x, t.z), t.z); me.rotation.y = (t.seed % 628) / 100;
      me.castShadow = true; me.receiveShadow = true;
      this.scene.add(me); this.disposables.push(g);
    }
    for (const t of ITEM_ORDER) { const g = buildItemGeo(t); this.itemGeo.set(t, g); this.disposables.push(g); }
    for (const u of this.used) if (u.startsWith("drop:")) w.items.push(JSON.parse(u.slice(5)));
    for (const it of w.items) { it.taken = this.used.has(it.id); if (!it.taken) this.addItemMesh(it); }

    if (!(await next(0.8))) return;
    const protos = buildPlantProtos();
    this.disposables.push(...protos);
    this.plants = new Plants(this.scene, w, protos, floraMat);
    this.scenery = new Scenery(this.scene, w);

    if (!(await next(0.9))) return;
    this.overlayMat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, fog: false,
      uniforms: { uColor: { value: new THREE.Vector3(0, 0, 0) }, uAlpha: { value: 0 }, uTile: { value: 0 }, uAspect: { value: 1 }, uTex: { value: this.tileTexW } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uAlpha, uTile, uAspect; uniform sampler2D uTex;
        void main(){ vec3 t = texture2D(uTex, vUv * vec2(uAspect, 1.0) * 3.0).rgb; vec3 c = mix(uColor, t * 1.02, uTile); gl_FragColor = vec4(c, uAlpha); }`,
    });
    this.overlay = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.overlayMat);
    this.overlay.frustumCulled = false; this.overlay.renderOrder = 9999;
    this.scene.add(this.overlay);
    this.disposables.push(this.overlay.geometry, this.overlayMat);

    const s0 = w.structs[0];
    const [sx, sz] = w.toWorld(s0, 0, 26);
    this.px = sx; this.pz = sz; this.py = w.groundAt(sx, sz); this.yaw = s0.rot; this.pitch = -0.04; this.camY = this.py + EYE;
    for (let i = 0; i < 60; i++) if (!this.plants.step(this.px, this.pz)) break;
    this.scenery.update(this.px, this.pz);
    this.light.update(this.px, this.pz, 0);
    r.shadowMap.needsUpdate = true;
    this.say("Quiet. Nothing here wants anything from me.", 6);

    this.bind();
    if (opts.debug) (window as unknown as { __l588?: Engine }).__l588 = this;
    report(1);
    this.last = performance.now();
    if (!opts.manual) this.raf = requestAnimationFrame(this.frame);
  }

  private addItemMesh(it: ItemDef) {
    const me = new THREE.Mesh(this.itemGeo.get(it.type)!, this.itemMat);
    me.position.set(it.x, it.y, it.z); me.rotation.y = it.rot; me.scale.setScalar(it.type === "battery" ? 1.15 : 1.7);
    me.castShadow = true; this.scene.add(me);
    this.itemMeshes.set(it.id, me);
  }
  private count(t: ItemType) { return this.inv[t] ?? 0; }
  private total() { return Object.values(this.inv).reduce((a, n) => a + n, 0); }
  private say(m: string, secs = 3) { this.msg = m; this.msgT = secs; }
  private exitSense = new ExitSense(info.nearExit.any);
  private pickup(it: ItemDef) {
    if (this.total() >= TOTAL) { this.say("My hands are full.", 2.5); return; }
    if (this.count(it.type) >= PER_TYPE) { this.say(`You cannot carry more ${ITEM_NAMES[it.type]}.`, 2.5); return; }
    it.taken = true; this.used.add(it.id);
    const me = this.itemMeshes.get(it.id);
    if (me) { this.scene.remove(me); this.itemMeshes.delete(it.id); }
    this.inv[it.type] = this.count(it.type) + 1;
    this.lastPicked = it.type;
    this.sound?.pickup();
    this.say(`${ITEM_NAMES[it.type]}. It weighs almost nothing.`, 3);
  }
  private setDown() {
    let t = this.lastPicked && this.count(this.lastPicked) > 0 ? this.lastPicked : null;
    if (!t) for (const k of ITEM_ORDER) if (this.count(k) > 0) { t = k; break; }
    if (!t) { this.say("I'm carrying nothing.", 2); return; }
    this.inv[t] = this.count(t) - 1;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const x = this.px + fx * 0.9, z = this.pz + fz * 0.9;
    const pool = this.world.poolAt(x, z, 0.1);
    const nx = pool ? this.px : x, nz = pool ? this.pz : z;
    const it: ItemDef = { id: "d" + Date.now() + t, type: t, x: nx, y: Math.max(this.world.groundAt(nx, nz), this.py), z: nz, rot: this.yaw, taken: false };
    this.world.items.push(it); this.used.add("drop:" + JSON.stringify(it));
    this.addItemMesh(it);
    this.sound?.setdown();
    this.say(`You set down the ${(t === "food" ? ITEM_NAMES[t] : ITEM_NAMES[t].toLowerCase())}.`, 2.5);
  }
  private useItem(t: ItemType) {
    if (this.count(t) <= 0) { this.say(`No ${(t === "food" ? ITEM_NAMES[t] : ITEM_NAMES[t].toLowerCase())}.`, 1.8); return; }
    if (t === "almond") {
      this.inv[t] = this.count(t) - 1; this.stamina = 1; this.sanity = Math.min(100, this.sanity + 12);
      this.sound?.use("drink"); this.say("Almond water. Cool and faintly sweet.", 3);
    } else if (t === "food") {
      this.inv[t] = this.count(t) - 1; this.stamina = Math.min(1, this.stamina + 0.5); this.sanity = Math.min(100, this.sanity + 6);
      this.sound?.use("eat"); this.say("Plain, and enough.", 3);
    } else if (t === "battery") {
      this.inv[t] = this.count(t) - 1; this.torch = Math.min(1, this.torch + 0.6); this.say("New batteries in the torch.", 2.5);
    }
    else { this.sound?.use("none"); this.say("I have nothing to bandage.", 2.5); }
  }
  private interact() {
    if (this.target && !this.target.taken) this.pickup(this.target);
  }

  private bind() {
    const el = this.renderer.domElement;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    window.addEventListener("resize", this.onResize);
    document.addEventListener("pointerlockchange", this.onLockChange);
    document.addEventListener("mousemove", this.onMouse);
    document.addEventListener("visibilitychange", this.onBlur);
    el.addEventListener("mousedown", this.onClick);
  }
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const k = e.code;
    this.keys.add(k);
    if (this.paused) return;
    if (k === "Backquote") { this.devMode = !this.devMode; return; }
    if (this.devMode && /^Digit[1-9]$/.test(k)) { this.devGoto(Number(k.slice(5))); return; }
    if (k === "KeyE") this.interact();
    if (k === "KeyF" && (this.torch > 0 || this.lamp.intensity)) { this.lamp.intensity = this.lamp.intensity ? 0 : 12; torchClick(this.lamp.intensity > 0); }
    if (k === "KeyQ") this.setDown();
    if (k === "Digit1") this.useItem("almond");
    if (k === "Digit2") this.useItem("food");
    if (k === "Digit4") this.useItem("battery");
    if (k === "Digit5") this.useItem("bandage");
    if ((k === "Digit3" && this.inv.flash) || (k === "Digit6" && this.inv.bottle)) this.say("Nothing here needs it.", 2.5);
    if (k === "Space" && !this.keys.has("KeyC") && !this.air && !this.swim && !this.exited && takeJump()) { this.vy = 5.2; this.air = true; }
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onBlur = () => { this.keys.clear(); this.vx = this.vz = 0; };
  private onResize = () => {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  };
  private onClick = () => { if (!this.paused) this.interact(); };
  private onLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.paused = !locked && !this.opts.fast;
    this.ignoreMouse = 4;
    this.keys.clear(); this.vx = this.vz = 0;
    this.cb.onLock(locked);
  };
  private onMouse = (e: MouseEvent) => {
    if (this.paused || document.pointerLockElement !== this.renderer.domElement) return;
    if (this.ignoreMouse > 0) { this.ignoreMouse--; return; }
    let dx = e.movementX, dy = e.movementY;
    if (!isFinite(dx) || !isFinite(dy) || Math.abs(dx) > 180 || Math.abs(dy) > 180) return;
    dx = clamp(dx, -90, 90); dy = clamp(dy, -90, 90);
    this.yaw -= dx * 0.0021;
    this.pitch = clamp(this.pitch - dy * 0.0021, -1.45, 1.45);
  };
  lock() {
    const el = this.renderer.domElement;
    try { this.sound ??= new Sound(); this.sound.resume(); } catch { this.sound = null; }
    type PL = (o?: { unadjustedMovement?: boolean }) => Promise<void> | void;
    const req = el.requestPointerLock as unknown as PL;
    try {
      const rr = req.call(el, { unadjustedMovement: true });
      if (rr && typeof (rr as Promise<void>).catch === "function") (rr as Promise<void>).catch(() => { try { el.requestPointerLock(); } catch { } });
    } catch { try { el.requestPointerLock(); } catch { } }
  }

  private devGoto(n: number) {
    const w = this.world;
    const kinds = ["pool", "house", "pavilion", "tower", "porch", "pyramid"] as const;
    const front: Record<string, number> = { pool: 22, house: 24, pavilion: 18, tower: 16, porch: 17, pyramid: 48 };
    if (n >= 1 && n <= 6) {
      const k = kinds[n - 1];
      const list = w.structs.filter((s) => s.kind === k);
      const i = ((this.devIdx.get(k) ?? -1) + 1) % list.length;
      this.devIdx.set(k, i);
      const s = list[i], [x, z] = w.toWorld(s, 0, front[k]);
      this.teleport(x, z, s.rot, -0.05);
      this.say(`${s.name} #${s.id}`, 2.5);
    } else if (n === 7) {
      const a = (this.devIdx.get("coast") ?? 0) + 1; this.devIdx.set("coast", a);
      const ang = a * 1.3 + 0.5, rr = w.islandRadius(ang) * 0.97;
      this.teleport(Math.cos(ang) * rr, Math.sin(ang) * rr, Math.atan2(-Math.cos(ang), -Math.sin(ang)), -0.02);
      this.say("Coast", 2);
    } else if (n === 8) { const [x, z] = w.toWorld(w.structs[0], 0, 26); this.teleport(x, z, w.structs[0].rot, -0.04); }
    else if (n === 9) { const p = w.pools[(this.devIdx.get("pool") ?? 0) % w.pools.length]; this.devIdx.set("pool", (this.devIdx.get("pool") ?? 0) + 1); this.teleport(p.x, p.z, 0, 0); }
  }
  teleport(x: number, z: number, yaw: number, pitch = 0) {
    [x, z] = this.world.collide(x, z, PR + 0.05, 0, PLAYER_H);
    this.px = x; this.pz = z; this.yaw = yaw; this.pitch = pitch; this.vx = this.vz = this.vy = 0;
    this.swim = false; this.air = false;
    const g = this.world.groundAt(x, z), wl = this.world.waterLevelAt(x, z);
    this.py = g; this.camY = g + EYE;
    if (wl !== null && wl - g > 1.3) { this.swim = true; this.py = wl - 1.35; this.camY = this.py + EYE; }
    this.plants.step(x, z);
    this.scenery?.update(x, z);
    if (this.light.update(x, z, 0)) this.renderer.shadowMap.needsUpdate = true;
  }
  debugState() {
    const i = this.renderer.info;
    return { x: this.px, y: this.py, z: this.pz, yaw: this.yaw, swim: this.swim, under: this.under, diveT: this.diveT, exited: this.exited, items: this.total(), calls: i.render.calls, tris: i.render.triangles, plants: this.plants.count, fps: this.fps };
  }
  debugKey(code: string, down: boolean) { if (down) this.onKeyDown({ code, repeat: false } as KeyboardEvent); else this.keys.delete(code); }
  debugLook(yaw: number, pitch: number) { this.yaw = yaw; this.pitch = pitch; }
  debugRender(frames = 1) { for (let i = 0; i < frames; i++) this.step(0.016); }
  debugSim(frames: number) { for (let i = 0; i < frames; i++) { this.time += 0.016; this.update(0.016); this.plants.step(this.px, this.pz); this.shared.uTime.value += 0.016; this.updateVisuals(0.016); } }
  debugItems() { return this.world.items.filter((i) => !i.taken).map((i) => ({ id: i.id, type: i.type, x: i.x, y: i.y, z: i.z })); }
  debugStructs(): StructDef[] { return this.world.structs; }

  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0.0005, (now - this.last) / 1000));
    this.last = now;
    this.step(dt);
  };
  private step(dt: number) {
    if (!this.paused) { this.time += dt; this.update(dt); }
    this.plants.step(this.px, this.pz);
    this.scenery?.update(this.px, this.pz);
    this.shared.uTime.value += dt;
    this.updateVisuals(dt);
    applyZoom(this.camera);
    this.renderer.render(this.scene, this.camera);
    this.fpsAcc += dt; this.fpsN++;
    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = 0.12; this.fps = this.fpsN / Math.max(this.fpsAcc, 1e-3); this.fpsAcc = 0; this.fpsN = 0; this.emitHud(); }
  }

  private update(dt: number) {
    keepCharge(this.torch);
    if (this.lamp.intensity) { this.torch = Math.max(0, this.torch - dt / 1500); if (!this.torch) { this.lamp.intensity = 0; this.say("The torch is dead.", 2.5); } }
    const w = this.world, k = this.keys;
    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) this.msg = ""; }
    const coast = w.coastRatio(this.px, this.pz);
    if (this.retT < 0 && coast > 1.3 && !this.exited) { this.retT = 0; this.retDone = false; }
    if (this.retT >= 0) {
      this.retT += dt;
      if (this.retT > 1.4 && !this.retDone) {
        this.retDone = true;
        const a = Math.atan2(this.pz, this.px), rr = w.islandRadius(a) * 0.93;
        this.teleport(Math.cos(a) * rr, Math.sin(a) * rr, Math.atan2(Math.cos(a), Math.sin(a)), -0.02);
        this.say("The tide turns me gently back.", 4);
      }
      if (this.retT > 3.2) this.retT = -1;
    }
    if (this.exitT >= 0) {
      this.exitT += dt;
      if (this.exitT > 2.2 && !this.exited) { this.exited = true; this.cb.onExit("l37"); }
      this.vx *= 0.9; this.vz *= 0.9;
    }
    const locked = this.exitT >= 0;
    const fw = (k.has("KeyW") ? 1 : 0) - (k.has("KeyS") ? 1 : 0), st = (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0);
    const wl0 = w.waterLevelAt(this.px, this.pz), g0 = w.groundAt(this.px, this.pz);
    const wading = wl0 !== null && !this.swim && wl0 - g0 > 0.25;
    if (!this.swim && !this.air) noclip(dt, { x: this.px, z: this.pz, vx: this.vx, vz: this.vz, yaw: this.yaw, keys: this.keys, dev: this.devMode, to: 48, solid: (x, z) => { const c = this.world.collide(x, z, PR, this.py + 0.02, this.py + PLAYER_H); return Math.hypot(c[0] - x, c[1] - z) > 0.01; } });
    const wantCrouch = k.has("KeyC") && !this.swim;
    const wantDive = k.has("KeyC") && this.swim;
    const moving = (fw !== 0 || st !== 0) && !locked;
    const run = k.has("ShiftLeft") || k.has("ShiftRight");
    const sta = stepStamina(this.stamina, this.tired, run && !wantCrouch && !this.swim, moving, dt);
    this.stamina = sta.stamina; this.tired = sta.tired; const canRun = sta.run;
    const speed = (this.swim ? 2.1 : wantCrouch ? CROUCH_SPEED : canRun ? 6.2 : 3.5) * (wading ? 0.68 : 1);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let wx = -sy * fw + cy * st, wz = -cy * fw - sy * st;
    const wl = Math.hypot(wx, wz);
    if (wl > 0) { wx /= wl; wz /= wl; }
    const accel = this.swim ? 4 : this.air ? 2.5 : 13;
    const kk = 1 - Math.exp(-accel * dt);
    this.vx += (wx * speed - this.vx) * kk; this.vz += (wz * speed - this.vz) * kk;
    this.eyeH = stepEye(this.eyeH, wantCrouch ? CROUCH_EYE : EYE, dt);

    const ox = this.px, oz = this.pz, oy = this.py;
    let nx = this.px + this.vx * dt, nz = this.pz + this.vz * dt;
    const hgt = wantCrouch ? 1.2 : PLAYER_H;
    [nx, nz] = w.collide(nx, nz, PR, this.py + 0.02, this.py + hgt);
    let gnd = w.groundAt(nx, nz);
    const wlN = w.waterLevelAt(nx, nz);
    if (this.swim) {
      if (gnd > this.py + 0.6) {
        const surf = wlN === null ? SEA_Y : wlN;
        if (gnd <= surf + 0.75 && this.py > surf - 1.9 && moving && !wantDive) { this.py = gnd; this.swim = false; this.air = false; this.vy = 0; }
        else { nx = ox; nz = oz; gnd = w.groundAt(nx, nz); }
      }
    } else if (!this.air && gnd > this.py + 0.55) { nx = ox; nz = oz; gnd = w.groundAt(nx, nz); }
    this.px = nx; this.pz = nz;

    const wlHere = w.waterLevelAt(this.px, this.pz);
    const depth = wlHere === null ? 0 : wlHere - gnd;
    if (!this.swim) {
      if (wlHere !== null && depth > 1.3 && this.py < wlHere - 0.5) {
        this.swim = true;
        const power = clamp(-this.vy / 7, 0.25, 1);
        this.sound?.splash(this.air ? power : 0.35);
        this.vy *= 0.3; this.air = false;
      } else if (this.air) {
        this.vy -= 17 * dt; this.py += this.vy * dt;
        if (this.py <= gnd && this.vy <= 0) { this.py = gnd; this.vy = 0; this.air = false; if (!(wlHere !== null && depth > 0.3)) this.footstepNow(); }
      } else {
        const diff = gnd - this.py;
        if (diff < -0.4) { this.air = true; this.vy = 0; }
        else this.py += diff * Math.min(1, dt * 22);
        if (Math.abs(gnd - this.py) < 0.002) this.py = gnd;
      }
    }
    if (this.swim) {
      if (wlHere === null || depth < 1.15) { this.swim = false; this.air = false; this.py = Math.max(gnd, this.py); this.vy = 0; }
      else {
        let ty = wlHere - 1.35;
        if (wantDive || this.diveT > 0.01 && wantDive) ty = gnd;
        else if (k.has("Space")) ty = wlHere - 0.9;
        const want = clamp((ty - this.py) * 3.4, -1.9, 1.5);
        this.vy += (want - this.vy) * Math.min(1, dt * 6);
        this.py = Math.max(gnd, this.py + this.vy * dt);
      }
    }
    const eyeY = this.py + (this.swim ? EYE : this.eyeH);
    const wlEye = w.waterLevelAt(this.px, this.pz);
    const wasUnder = this.under;
    this.under = wlEye !== null && eyeY < wlEye - 0.02;
    if (this.under && !wasUnder) { this.sound?.dive(); this.sound?.setUnderwater(true); }
    if (!this.under && wasUnder) { this.sound?.setUnderwater(false); this.sound?.surfaceBreath(); }
    const inPool = !!w.poolAt(this.px, this.pz, 0);
    if (inPool && this.swim && !this.hintShown) { this.hintShown = true; this.say("Hold C to dive. Stay under.", 5); }
    if (this.exitT < 0) {
      if (this.under && inPool && wantDive) {
        this.diveT += dt;
        if (this.diveT >= DIVE_SECONDS) { this.exitT = 0; this.say("", 0); }
      } else this.diveT = Math.max(0, this.diveT - dt * 2);
    }

    let pool = Infinity;
    for (const p of w.pools) pool = Math.min(pool, Math.max(0, Math.hypot(p.x - this.px, p.z - this.pz) - p.rmax * 0.7));
    const line = this.exitT < 0 ? this.exitSense.check(pool, this.time, this.msgT > 0) : null;
    if (line) this.say(line, 5);

    const dmx = this.px - ox, dmz = this.pz - oz, dm = Math.hypot(dmx, dmz);
    if (!this.air && !this.swim && dm > 0 && Math.abs(this.py - oy) < 0.5) {
      this.stepDist += dm;
      const stride = canRun ? 2.5 : wantCrouch ? 1.2 : 1.8;
      if (this.stepDist > stride) { this.stepDist = 0; this.footstepNow(); }
    }
    const sunny = !w.underRoof(this.px, this.pz) && !this.under;
    if (sunny) this.sanity = Math.min(100, this.sanity + 0.7 * dt);
    else if (this.time > 480) this.sanity = Math.max(0, this.sanity - 0.03 * dt);
    if (this.time > 900 && !sunny) this.sanity = Math.max(0, this.sanity - 0.02 * dt);
    this.dim = smooth(1.0, 1.28, coast);

    this.target = null; this.prompt = "";
    if (!locked) {
      const fx = -Math.sin(this.yaw) * Math.cos(this.pitch), fy = Math.sin(this.pitch), fz = -Math.cos(this.yaw) * Math.cos(this.pitch);
      const ex = this.px, ey = this.py + this.eyeH, ez = this.pz;
      let best = 0.975;
      for (const it of w.items) {
        if (it.taken) continue;
        const dx = it.x - ex, dy = it.y + 0.12 - ey, dz = it.z - ez, d = Math.hypot(dx, dy, dz);
        if (d > 3.2) continue;
        const c = (dx * fx + dy * fy + dz * fz) / d;
        if (c > best) { best = c; this.target = it; }
      }
      if (this.target) this.prompt = `E  Pick up ${ITEM_NAMES[this.target.type]}`;
      else if (this.diveT > 0.5) this.prompt = "Stay under…";
    }
  }

  private footstepNow() {
    const w = this.world;
    const wl = w.waterLevelAt(this.px, this.pz);
    const g = w.groundAt(this.px, this.pz);
    const kind = wl !== null && wl - g > 0.2 ? "wade" : w.poolAt(this.px, this.pz, 0.6) ? "tile" : w.onFloor(this.px, this.pz) ? "floor" : "ground";
    this.sound?.footstep(kind, this.keys.has("ShiftLeft") || this.keys.has("ShiftRight"));
  }

  private updateVisuals(dt: number) {
    const cam = this.camera;
    const targetY = this.py + (this.swim ? EYE : this.eyeH);
    this.camY += (targetY - this.camY) * Math.min(1, dt * 18);
    if (Math.abs(targetY - this.camY) < 0.002) this.camY = targetY;
    cam.position.set(this.px, this.camY, this.pz);
    cam.rotation.order = "YXZ"; cam.rotation.set(this.pitch, this.yaw, 0);
    cam.updateMatrixWorld();
    this.head.scale = this.swim ? 0 : 1; this.head.apply(cam, this.air, this.py);
    this.sky.position.copy(cam.position);
    const d = this.dim;
    const base = new THREE.Color(0xf2a9cf).lerp(new THREE.Color(0x70548f), d * 0.75);
    this.shared.uDim.value = d;
    if (this.under) { this.fog.color.set(0x9ccfd6); this.fog.density = 0.032; }
    else { this.fog.color.copy(base); this.fog.density = 0.0034 + d * 0.003; }
    if (this.light.update(this.px, this.pz, d)) this.renderer.shadowMap.needsUpdate = true;
    const u = this.overlayMat.uniforms;
    let a = 0, tile = 0;
    const col = u.uColor.value as THREE.Vector3;
    if (this.under) { col.set(0.6, 0.86, 0.88); a = 0.16; }
    if (this.retT >= 0) {
      const f = this.retT < 1.4 ? smooth(0, 1.3, this.retT) : 1 - smooth(1.6, 3.0, this.retT);
      col.set(0.06, 0.03, 0.12); a = Math.max(a, f);
    }
    if (this.exitT >= 0) {
      const f = smooth(0.1, 2.0, this.exitT);
      col.set(1, 1, 1); a = lerp(a, 1, f); tile = smooth(0.8, 1.9, this.exitT);
    }
    u.uAlpha.value = a; u.uTile.value = tile; u.uAspect.value = cam.aspect;
    this.overlay.visible = a > 0.002;
  }

  private emitHud() {
    const items = hudItems(this.inv);
    const s = this.world.structAt(this.px, this.pz);
    const coast = this.world.coastRatio(this.px, this.pz);
    const sector = this.world.poolAt(this.px, this.pz, 0) ? "Pool" : s ? s.name : coast > 1 ? "The sea" : coast > 0.9 ? "The coast" : "The open land";
    const lines = this.devMode ? [`1-6 Struct types · 7 Coast
8 Spawn · 9 Pool`] : [];
    this.cb.onHud({
      stamina: this.stamina, sanity: this.sanity, items, msg: this.msg, prompt: this.prompt, torch: this.torch, fps: this.fps, sector,
      pos: [this.px, this.py, this.pz], dev: { on: this.devMode, lines },
    });
  }

  private untune?: () => void;
  dispose() { this.untune?.();
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown); window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.onResize);
    document.removeEventListener("pointerlockchange", this.onLockChange); document.removeEventListener("mousemove", this.onMouse);
    document.removeEventListener("visibilitychange", this.onBlur);
    this.renderer.domElement.removeEventListener("mousedown", this.onClick);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    this.plants?.dispose();
    this.scenery?.dispose();
    this.light.dispose();
    for (const d of this.disposables) { try { d.dispose(); } catch { } }
    (this.scene.environment as THREE.Texture | null)?.dispose();
    this.sound?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    const g = window as unknown as { __l588?: Engine };
    if (g.__l588 === this) delete g.__l588;
  }
}
