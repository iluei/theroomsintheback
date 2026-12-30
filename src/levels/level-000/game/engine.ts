import { HeadMotion } from "../../../shared/player/head";
import { MANILA, buildManila, buildManilaDoor, findDoorWall, wallHolds } from "./manila";
import { torchClick } from "../../../shared/player/torch-click";
import { loadCharge, keepCharge } from "../../../shared/player/inventory";
import { tune, isLow } from "../../../shared/system/quality";
import { step as noclip } from "../../../shared/player/noclip";
import { trackCamera } from "../../../shared/system/dev-camera";
import { applyZoom } from "../../../shared/player/zoom";
import { Jump, stepStamina, CROUCH_EYE, CROUCH_SPEED, stepEye } from "../../../shared/player/move";
import { ExitSense } from "../../../shared/system/exit-sense";
import info from "../info";
import { isBlackoutChunk, isRedChunk, isExitChunk } from "./gen";
import * as THREE from "three";
import { C, N, CH, E, Z, LM_PAD, keyOf, floorDiv, RNG, hash32, Chunk } from "./core";
import { World } from "./world";
import { buildChunkGeometry, bakeLightmap, ChunkGeo } from "./mesher";
import { createShared, disposeShared, makeChunkMaterial, makePropMaterial, makeLightTexture, SharedUniforms } from "./visuals";
import { furniture, furnishing } from "./furniture";
import { AudioEngine, NearFixture, h21 } from "./audio";

export interface HudInfo {
  seed: number;
  cx: number;
  cz: number;
  x: number;
  z: number;
  zone: string;
  fps: number;
  chunksLoaded: number;
  chunksData: number;
  tris: number;
  shifts: number;
  surge: number;
  event: string;
  shiftNote: string;
  fade: number;
  fadeWhite: number;
  message: string; stamina: number; torch: number;
  coverEars: boolean;
  locked: boolean;
  dist: number;
  drawCalls: number;
}
export interface EngineCallbacks {
  onHud: (h: HudInfo) => void;
  onExit: () => void;
  onLoadProgress?: (p: number) => void;
}

interface Entry {
  cx: number;
  cz: number;
  geoV: number;
  lmV: number;
  group: THREE.Group | null;
  main: THREE.Mesh | null;
  water: THREE.Mesh | null;
  mats: THREE.ShaderMaterial[];
  tex: THREE.DataTexture | null;
  pendGeo: ChunkGeo | null;
  pendLm: Uint8Array | null;
  tris: number;
  props: THREE.Group | null;
}

const R_MESH = 2;
const R_KEEP = 3;
const R_DATA = 7;
const EYE = 1.62;
const RADIUS = 0.3;

export class Engine {
  private head = new HeadMotion();
  container: HTMLElement;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  private manila = buildManila();
  private back = { x: 0, z: 0, yaw: 0 };
  private seen = new Set<string>();
  private door = buildManilaDoor();
  private walked = 0;
  private doorAt = 0;
  camera: THREE.PerspectiveCamera;
  shared: SharedUniforms;
  world: World;
  seed: number;
  entries = new Map<string, Entry>();
  cb: EngineCallbacks;
  audio: AudioEngine | null = null;
  raf = 0;
  running = false;
  last = 0;
  time = 0;
  fpsAcc = 0;
  fpsN = 0;
  fps = 60;
  hudT = 0;

  px = 0;
  pz = 0;
  py = EYE;
  vx = 0;
  vz = 0;
  vy = 0;
  stamina = 1; private tired = false; private torch = loadCharge();
  yaw = 0;
  pitch = 0;
  keys = new Set<string>();
  locked = false;
  bobPhase = 0;
  stepDist = 0;
  falling = false;
  fade = 0;
  fadeWhite = 0;
  fadeDir = 0;
  pendingRespawn = -1;
  exiting = false;
  private devMode = false;
  message = "";
  messageT = 0;
  blackout = 0;
  redLevel = 0;
  visited = new Set<string>();
  nextShift = 9;
  shiftNote = "";
  shiftNoteT = 0;
  sealedAt = -1;
  lastZone = 0;
  coverEars = false;
  dragging = false;
  tmpV = new THREE.Vector3();

  figure: THREE.Group | null = null;
  figureLife = 0;
  figureSeen = 0;
  nextFigure = 160 + Math.random() * 200;
  figureMode = "";
  fixT = 0;
  rng: RNG;
  fallCount = 0;
  lastEventText = "";

  constructor(container: HTMLElement, seed: number, cb: EngineCallbacks) {
    this.container = container;
    this.seed = seed >>> 0;
    this.cb = cb;
    this.world = new World(this.seed);
    this.rng = new RNG(hash32(this.seed, 0xe9));
    this.renderer = new THREE.WebGLRenderer({ antialias: !isLow(), powerPreference: "high-performance", preserveDrawingBuffer: true });
    this.untune = tune(this.renderer);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setClearColor(0x000000);
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = "block";
    this.camera = new THREE.PerspectiveCamera(74, container.clientWidth / container.clientHeight, 0.04, 140);
    trackCamera(this.camera);
    this.camera.rotation.order = "YXZ";
    this.shared = createShared(this.renderer.capabilities.getMaxAnisotropy());
    this.scene.fog = new THREE.FogExp2(new THREE.Color(0.103, 0.095, 0.046), 0.021);
    this.bind();
  }

  async init() {
    const ch = this.world.chunk(0, 0);
    const cands = ch.leaves.filter((l) => !l.solid && !l.corridor && l.w >= 5 && l.h >= 5);
    cands.sort((a, b) => Math.abs(a.x + a.w / 2 - N / 2) + Math.abs(a.z + a.h / 2 - N / 2) - (Math.abs(b.x + b.w / 2 - N / 2) + Math.abs(b.z + b.h / 2 - N / 2)));
    const lf = cands[0] ?? ch.leaves.find((l) => !l.solid)!;
    this.placeAt((lf.x + lf.w / 2) * C, (lf.z + lf.h / 2) * C, true);
    const need = this.neededChunks();
    let n = 0;
    for (const [cx, cz] of need) {
      this.buildNow(cx, cz);
      n++;
      this.cb.onLoadProgress?.(n / need.length);
      if (n % 2 === 0) await new Promise((r) => setTimeout(r, 16));
      if (this.gone) return;
    }
  }

  devGoto(kind: number): boolean {
    const test = [isBlackoutChunk, isRedChunk, isExitChunk][kind - 1];
    const [pcx, pcz] = this.pcc();
    for (let r = 0; r < 80; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const cx = pcx + dx, cz = pcz + dz;
      if (!test(this.world.seed, cx, cz)) continue;
      this.world.chunk(cx, cz);
      let best: [number, number] | null = null, bd = 1e9;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const gi = cx * N + i, gj = cz * N + j;
        if (this.world.isSolid(gi, gj) || this.world.holeAt(gi, gj)) continue;
        const z = this.world.zoneAt(gi, gj);
        if ((kind === 1 && z !== Z.BLACKOUT) || (kind === 2 && z !== Z.RED)) continue;
        const d = Math.hypot(i - N / 2, j - N / 2);
        if (d < bd) { bd = d; best = [gi, gj]; }
      }
      if (!best) continue;
      this.placeAt((best[0] + 0.5) * C, (best[1] + 0.5) * C, true);
      for (const [a, b] of this.neededChunks()) this.buildNow(a, b);
      return true;
    }
    return false;
  }

  private seekManila(moved: number, unsafe: boolean) {
    const d = this.door;
    const hit = (x: number, z: number) => { const c = this.world.collide(x, z, RADIUS); return Math.hypot(c.x - x, c.z - z) > 0.01; };
    if (!this.doorAt) this.doorAt = 350 + (this.seed % 251);
    this.walked += moved;
    if (d.visible) {
      const gap = Math.hypot(this.px - d.position.x, this.pz - d.position.z);
      if (gap > 40 || !wallHolds(d, hit)) { d.visible = false; this.walked = this.doorAt - 40; }
      else if (gap < 0.8) {
        const out = d.rotation.y, x = d.position.x + Math.sin(out) * 1.4, z = d.position.z + Math.cos(out) * 1.4;
        d.visible = false; this.walked = 0; this.doorAt += 300;
        this.toManila();
        this.back = { x, z, yaw: out + Math.PI };
      }
    } else if (this.walked > this.doorAt && !unsafe) {
      const spot = findDoorWall(this.px, this.pz, this.yaw, hit);
      if (spot) {
        d.position.set(spot.x, this.world.floorY(spot.x, spot.z), spot.z); d.rotation.y = spot.face; d.visible = true;
        if (!d.parent) this.scene.add(d);
      }
    }
  }

  toManila() {
    if (this.manila.visible) return;
    this.scene.add(this.manila);
    this.back = { x: this.px, z: this.pz, yaw: this.yaw };
    this.manila.visible = true;
    this.teleport(MANILA.x, MANILA.z + 2.8, 0);
  }

  placeAt(x: number, z: number, pickYaw: boolean) {
    const col = this.world.collide(x, z, RADIUS);
    this.px = col.x; this.pz = col.z;
    this.vx = this.vz = 0;
    this.py = this.world.floorY(this.px, this.pz) + EYE;
    if (pickYaw) {
      let best = -1, by = 0;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        let d = 0;
        for (; d < 40; d += 1.2) if (!this.world.losClear(this.px, this.pz, this.px + Math.cos(a) * d, this.pz + Math.sin(a) * d)) break;
        if (d > best) { best = d; by = a; }
      }
      this.yaw = -by - Math.PI / 2 + Math.PI;
      this.yaw = -(by) - Math.PI / 2;
      this.pitch = 0;
    }
  }

  private bind() {
    const el = this.renderer.domElement;
    el.tabIndex = 0;
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("resize", this.onResize);
    document.addEventListener("pointerlockchange", this.onLock);
    document.addEventListener("mousemove", this.onMouse);
    el.addEventListener("mousedown", this.onDown);
    window.addEventListener("mouseup", this.onUp);
  }
  private jump = new Jump();
  private eye = EYE;
  private onKey = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.code === "KeyV") this.coverEars = true;
    if (e.code === "Backquote" && !e.repeat) this.devMode = !this.devMode;
    if (e.code === "Digit4" && !e.repeat && this.devMode) this.toFurniture();
    if (e.code === "Digit5" && !e.repeat && this.devMode) this.toFurniture(true);
    if (e.code === "Digit6" && !e.repeat && this.devMode) this.toManila();
    if (e.code === "KeyF" && !e.repeat && (this.torch > 0 || this.shared.uTorch.value)) { this.shared.uTorch.value = this.shared.uTorch.value ? 0 : 1; torchClick(!!this.shared.uTorch.value); }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === "KeyV") this.coverEars = false;
  };
  private onLock = () => { this.locked = document.pointerLockElement === this.renderer.domElement; };
  private onMouse = (e: MouseEvent) => {
    if (!this.locked && !this.dragging) return;
    this.yaw -= e.movementX * 0.0022;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - e.movementY * 0.0022));
  };
  private onDown = () => {
    if (!this.locked) {
      this.dragging = true;
      try { void this.renderer.domElement.requestPointerLock(); } catch { }
    }
    this.audio?.resume();
  };
  private onUp = () => { this.dragging = false; };
  private onResize = () => {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  lock() {
    this.audio?.resume();
    try { void this.renderer.domElement.requestPointerLock(); } catch { }
  }

  startAudio() {
    if (!this.audio) this.audio = new AudioEngine();
    this.audio.resume();
  }

  start() {
    this.running = true;
    this.last = performance.now();
    const loop = (t: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - this.last) / 1000);
      this.last = t;
      this.tick(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private pcc() { return [floorDiv(Math.floor(this.px / C), N), floorDiv(Math.floor(this.pz / C), N)]; }
  private neededChunks(): [number, number][] {
    const [pcx, pcz] = this.pcc();
    const out: [number, number][] = [];
    for (let dz = -R_MESH; dz <= R_MESH; dz++) for (let dx = -R_MESH; dx <= R_MESH; dx++) out.push([pcx + dx, pcz + dz]);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    out.sort((a, b) => this.pri(a, pcx, pcz, fx, fz) - this.pri(b, pcx, pcz, fx, fz));
    return out;
  }
  private pri(c: [number, number], pcx: number, pcz: number, fx: number, fz: number) {
    const dx = c[0] - pcx, dz = c[1] - pcz;
    return Math.hypot(dx, dz) - 0.35 * (dx * fx + dz * fz);
  }
  private entry(cx: number, cz: number): Entry {
    const k = keyOf(cx, cz);
    let e = this.entries.get(k);
    if (!e) {
      e = { cx, cz, geoV: -1, lmV: -1, group: null, main: null, water: null, mats: [], tex: null, props: null, pendGeo: null, pendLm: null, tris: 0 };
      this.entries.set(k, e);
    }
    return e;
  }
  private buildNow(cx: number, cz: number) {
    const ch = this.world.chunk(cx, cz);
    const e = this.entry(cx, cz);
    e.pendGeo = buildChunkGeometry(this.world, ch, this.seed);
    e.pendLm = bakeLightmap(this.world, ch);
    e.geoV = ch.version; e.lmV = ch.lightVersion;
    this.commit(e, ch);
  }
  private pump() {
    const need = this.neededChunks();
    for (const [cx, cz] of need) {
      const ch = this.world.chunk(cx, cz);
      const e = this.entry(cx, cz);
      const fresh = !e.group;
      if (fresh) {
        if (!e.pendGeo) { e.pendGeo = buildChunkGeometry(this.world, ch, this.seed); e.geoV = ch.version; return; }
        if (!e.pendLm) { e.pendLm = bakeLightmap(this.world, ch); e.lmV = ch.lightVersion; return; }
        this.commit(e, ch);
        return;
      }
      if (e.geoV !== ch.version) { e.pendGeo = buildChunkGeometry(this.world, ch, this.seed); e.geoV = ch.version; this.commit(e, ch); return; }
      if (e.lmV !== ch.lightVersion) { e.pendLm = bakeLightmap(this.world, ch); e.lmV = ch.lightVersion; this.commit(e, ch); return; }
    }
  }
  private commit(e: Entry, ch: Chunk) {
    if (!e.group) {
      if (!e.pendGeo || !e.pendLm) return;
      const org = new THREE.Vector2((ch.cx * N - LM_PAD) * C, (ch.cz * N - LM_PAD) * C);
      e.tex = makeLightTexture(e.pendLm);
      e.group = new THREE.Group();
      e.group.position.set(ch.cx * CH, 0, ch.cz * CH);
      const m = makeChunkMaterial(this.shared, e.tex, org, false);
      e.mats.push(m);
      if (e.pendGeo.main) { e.main = new THREE.Mesh(e.pendGeo.main, m); e.main.matrixAutoUpdate = false; e.main.updateMatrix(); e.group.add(e.main); }
      if (e.pendGeo.water) {
        const wm = makeChunkMaterial(this.shared, e.tex, org, true);
        e.mats.push(wm);
        e.water = new THREE.Mesh(e.pendGeo.water, wm);
        e.water.renderOrder = 2;
        e.group.add(e.water);
      }
      const pm = makePropMaterial(this.shared, e.tex, org);
      e.mats.push(pm);
      e.props = new THREE.Group();
      e.group.add(e.props);
      this.dress(e, ch, pm);
      e.group.updateMatrixWorld(true);
      this.scene.add(e.group);
      e.tris = e.pendGeo.tris;
      e.pendGeo = null; e.pendLm = null;
      return;
    }
    if (e.pendGeo) {
      e.main?.geometry.dispose();
      e.water?.geometry.dispose();
      if (e.pendGeo.main) { if (e.main) e.main.geometry = e.pendGeo.main; else { e.main = new THREE.Mesh(e.pendGeo.main, e.mats[0]); e.group!.add(e.main); } }
      if (e.pendGeo.water) { if (e.water) e.water.geometry = e.pendGeo.water; }
      e.tris = e.pendGeo.tris;
      e.pendGeo = null;
      this.dress(e, ch, e.mats[e.mats.length - 1] as THREE.ShaderMaterial);
    }
    if (e.pendLm && e.tex) {
      (e.tex.image.data as Uint8Array).set(e.pendLm);
      e.tex.needsUpdate = true;
      e.pendLm = null;
    }
  }
  private dress(e: Entry, ch: Chunk, mat: THREE.ShaderMaterial) {
    const g = e.props!;
    g.clear();
    for (const it of furnishing(this.world, ch).items) {
      if (it.kind.startsWith("arcade")) continue;
      const o = new THREE.Mesh(furniture(it.kind), mat);
      o.position.set(it.x - ch.cx * CH, it.y, it.z - ch.cz * CH);
      o.rotation.set(it.rx, it.ry, it.rz, "YXZ");
      g.add(o);
    }
    g.updateMatrixWorld(true);
  }
  toFurniture(arches = false) {
    const [pcx, pcz] = this.pcc();
    for (let pass = 0; pass < 2; pass++) {
      for (let r = 0; r < 24; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        for (const it of furnishing(this.world, this.world.chunk(pcx + dx, pcz + dz)).items) {
          const key = `${it.x.toFixed(1)},${it.z.toFixed(1)}`;
          if (it.kind.startsWith("arcade") !== arches || this.seen.has(key)) continue;
          this.seen.add(key);
          if (!arches) this.teleport(it.x, it.z + 1.9, 0);
          else if (it.ry === 0) this.teleport(it.x - 0.9, it.z + 1.5, -1.2);
          else this.teleport(it.x + 1.5, it.z - 0.9, Math.PI - 0.35);
          return;
        }
      }
      this.seen.clear();
    }
  }
  private unload(k: string) {
    const e = this.entries.get(k);
    if (!e) return;
    if (e.group) {
      this.scene.remove(e.group);
      e.main?.geometry.dispose();
      e.water?.geometry.dispose();
    }
    for (const m of e.mats) m.dispose();
    e.tex?.dispose();
    this.entries.delete(k);
  }
  private cull() {
    const [pcx, pcz] = this.pcc();
    for (const [k, e] of this.entries) if (Math.max(Math.abs(e.cx - pcx), Math.abs(e.cz - pcz)) > R_KEEP) this.unload(k);
    this.world.evict(pcx, pcz, R_DATA);
  }

  tick(dt: number) {
    this.time += dt;
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 0.5) { this.fps = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0; }
    this.updatePlayer(dt);
    this.pump();
    if (Math.floor(this.time * 2) !== Math.floor((this.time - dt) * 2)) this.cull();
    this.updateSystems(dt);
    if (this.locked) {
      keepCharge(this.torch);
      if (this.shared.uTorch.value) { this.torch = Math.max(0, this.torch - dt / 1500); if (!this.torch) this.shared.uTorch.value = 0; }
    }
    this.updateCamera();
    this.render();
    this.hudT += dt;
    if (this.hudT > 0.2) { this.hudT = 0; this.pushHud(); }
  }

  private updatePlayer(dt: number) {
    const w = this.world;
    if (this.fadeDir !== 0) {
      this.fade = Math.max(0, Math.min(1, this.fade + this.fadeDir * dt * (this.exiting ? 0.9 : 1.4)));
      if (this.fadeDir > 0 && this.fade >= 1 && this.pendingRespawn >= 0) {
        this.pendingRespawn -= dt;
        if (this.pendingRespawn <= 0) this.respawnElsewhere();
      }
      if (this.fadeDir < 0 && this.fade <= 0) this.fadeDir = 0;
    }
    if (this.exiting) { this.fadeWhite = Math.min(1, this.fadeWhite + dt * 0.9); if (this.fadeWhite >= 1) { this.running = false; this.cb.onExit(); } return; }
    const k = this.keys;
    const frozen = this.falling || this.fade > 0.98;
    let mx = 0, mz = 0;
    if (!frozen) {
      if (k.has("KeyW") || k.has("ArrowUp")) mz -= 1;
      if (k.has("KeyS") || k.has("ArrowDown")) mz += 1;
      if (k.has("KeyA")) mx -= 1;
      if (k.has("KeyD")) mx += 1;
      if (k.has("ArrowLeft")) this.yaw += dt * 1.8;
      if (k.has("ArrowRight")) this.yaw -= dt * 1.8;
    }
    if (!frozen && !this.falling) noclip(dt, { x: this.px, z: this.pz, vx: this.vx, vz: this.vz, yaw: this.yaw, keys: this.keys, dev: this.devMode, to: 1, solid: (x, z) => { const c = w.collide(x, z, RADIUS); return !c.exit && Math.hypot(c.x - x, c.z - z) > 0.01; } });
    const crouch = !frozen && k.has("KeyC");
    this.eye = stepEye(this.eye, crouch ? CROUCH_EYE : EYE, dt);
    const st = stepStamina(this.stamina, this.tired, !frozen && !crouch && (k.has("ShiftLeft") || k.has("ShiftRight")), Math.hypot(mx, mz) > 0, dt);
    this.stamina = st.stamina; this.tired = st.tired;
    const sprint = st.run;
    this.jump.step(!frozen && !crouch && k.has("Space"), dt);
    const len = Math.hypot(mx, mz) || 1;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const wx = (mx * cy + mz * sy) / len, wz = (-mx * sy + mz * cy) / len;
    const zone = w.zoneAtPos(this.px, this.pz);
    let speed = crouch ? CROUCH_SPEED : sprint ? 3.5 : 2.2;
    if (zone === Z.ARCH) speed *= 0.86;
    if (zone === Z.BLACKOUT) speed *= 0.82;
    if (zone === Z.RED) speed *= 0.72;
    const target = Math.hypot(mx, mz) > 0 ? speed : 0;
    const tx = wx * target, tz = wz * target;
    const acc = 1 - Math.exp(-dt * (target > 0 ? 9 : 11));
    this.vx += (tx - this.vx) * acc;
    this.vz += (tz - this.vz) * acc;
    const steps = Math.ceil(Math.hypot(this.vx, this.vz) * dt / 0.12) || 1;
    let moved = 0;
    for (let s = 0; s < steps; s++) {
      const nx = this.px + (this.vx * dt) / steps, nz = this.pz + (this.vz * dt) / steps;
      if (this.falling) {
        if (w.holeAtPos(nx, nz)) { this.px = nx; this.pz = nz; }
        continue;
      }
      const col = w.collide(nx, nz, RADIUS);
      moved += Math.hypot(col.x - this.px, col.z - this.pz);
      this.px = col.x; this.pz = col.z;
      if (col.exit && !this.exiting) {
        this.exiting = true;
        this.message = "";
      }
    }
    if (!this.falling && !frozen && w.holeAtPos(this.px, this.pz)) {
      this.falling = true; this.vy = 0;
      this.audio?.step(true, 1.4);
    }
    if (!this.manila.visible && !this.falling && !frozen) this.seekManila(moved, zone === Z.BLACKOUT || zone === Z.RED);
    if (this.manila.visible) {
      const dx = Math.abs(this.px - MANILA.x), dz = Math.abs(this.pz - MANILA.z);
      if (Math.max(dx, dz) > 3.55 && Math.min(dx, dz) < 0.45) { this.manila.visible = false; this.teleport(this.back.x, this.back.z, this.back.yaw); }
    }
    const floorY = w.floorY(this.px, this.pz);
    if (this.falling) {
      this.vy -= 14 * dt;
      this.py += this.vy * dt;
      if (this.py < -3.5 && this.fadeDir <= 0) { this.fadeDir = 1; this.pendingRespawn = 1.6; this.say("There was no bottom."); }
    } else {
      this.py += (floorY + this.eye - this.py) * Math.min(1, dt * 14);
    }
    const sp = moved / Math.max(dt, 1e-4);
    if (sp > 0.3 && !this.falling) {
      this.bobPhase += dt * (sprint ? 9.5 : 7.2);
      this.stepDist += moved;
      const sl = sprint ? 1.05 : 0.8;
      if (this.stepDist > sl) {
        this.stepDist = 0;
        this.audio?.step(zone === Z.BLACKOUT, sprint ? 1.2 : crouch ? 0.35 : 0.8);
      }
    }
    const [pcx, pcz] = this.pcc();
    this.visited.add(keyOf(pcx, pcz));
    const pch = w.chunk(pcx, pcz);
    pch.visited = true;
    const ci = Math.floor(this.px / C), cj = Math.floor(this.pz / C);
    const redHere = w.redAt(ci, cj);
    this.redLevel += (redHere - this.redLevel) * Math.min(1, dt * 0.7);
    const inRed = zone === Z.RED;
    if (pch.flavour === "red" && redHere > 0.7 && !pch.sealed) {
      if (w.trySealRed(pch, this.obs())) { this.sealedAt = this.time; }
    }
    if (this.sealedAt >= 0 && this.time - this.sealedAt > 170 && this.fadeDir <= 0 && inRed) {
      this.fadeDir = 1; this.pendingRespawn = 2.2; this.sealedAt = -1;
      this.say("I woke up somewhere else. I don't know how.");
    }
    this.lastZone = zone;
    this.blackout += ((zone === Z.BLACKOUT ? 1 : 0) - this.blackout) * Math.min(1, dt * 1.6);
  }

  private say(m: string) { this.message = m; this.messageT = 5; }

  private respawnElsewhere() {
    const w = this.world;
    const [pcx, pcz] = this.pcc();
    for (let attempt = 0; attempt < 40; attempt++) {
      const cx = pcx + this.rng.int(-6, 6), cz = pcz + this.rng.int(-6, 6);
      if (Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz)) < 3) continue;
      const ch = w.chunk(cx, cz);
      if (ch.flavour !== "normal") continue;
      const leaves = ch.leaves.filter((l) => !l.solid && !l.special && l.zone === Z.NORMAL && l.w >= 4 && l.h >= 4);
      if (!leaves.length) continue;
      const lf = this.rng.pick(leaves);
      const i = lf.x + Math.floor(lf.w / 2), j = lf.z + Math.floor(lf.h / 2);
      const c = j * N + i;
      if (ch.solid[c] || ch.hole[c] || ch.pillars.some((p) => p.ci === c)) continue;
      this.falling = false;
      this.placeAt((cx * N + i + 0.5) * C, (cz * N + j + 0.5) * C, false);
      this.yaw = this.rng.range(0, Math.PI * 2);
      this.fadeDir = -1;
      this.pendingRespawn = -1;
      this.sealedAt = -1;
      this.removeFigure();
      return;
    }
    this.falling = false; this.fadeDir = -1; this.pendingRespawn = -1;
  }

  private obs() {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    return { px: this.px, pz: this.pz, fx, fz, inBlackout: this.blackout > 0.5 };
  }

  private updateSystems(dt: number) {
    const w = this.world;
    const u = this.shared;
    u.uTime.value = this.time;
    u.uPlayer.value.set(this.px, this.py, this.pz);
    u.uBlack.value = this.blackout;
    u.uRedWorld.value = Math.min(1, this.redLevel * 1.2);
    const fadeAudio = 1 - this.fade;
    if (!this.falling && this.time > this.nextShift) {
      const ev = w.tryShift(...(this.shiftArgs()));
      const mins = this.time / 60;
      this.nextShift = this.time + Math.max(4, 14 - mins * 1.2) * this.rng.range(0.6, 1.4);
      if (ev) { this.shiftNote = `${ev.kind} @ ${ev.chunk}`; this.shiftNoteT = 6; }
    }
    if (this.messageT > 0) { this.messageT -= dt; if (this.messageT <= 0) this.message = ""; }
    if (this.shiftNoteT > 0) this.shiftNoteT -= dt;
    const a = this.audio;
    if (a) {
      this.fixT -= dt;
      if (this.fixT <= 0) { this.fixT = 0.4; a.setFixtures(this.nearFixtures()); }
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      a.update(dt, this.time, { x: this.px, y: this.py, z: this.pz, fx, fz, blackout: this.blackout, red: Math.min(1, this.redLevel), inRedRoom: this.lastZone === Z.RED, speed: Math.hypot(this.vx, this.vz) });
      a.master.gain.setTargetAtTime((this.coverEars ? 0.22 : 0.85) * fadeAudio, a.ctx.currentTime, 0.08);
      this.shared.uSurge.value = a.surge;
      if (a.lastEvent) { this.lastEventText = a.lastEvent; a.lastEvent = ""; }
    }
    this.updateFigure(dt);
    this.senseT -= dt;
    if (this.senseT <= 0) { this.senseT = 0.5; this.sense(); }
  }
  private senseT = 0;
  private exitSense = new ExitSense(info.nearExit.any);
  private said = new Set<string>();
  private exits = new Map<string, [number, number] | null>();
  private once(k: string, m: string) { if (!this.said.has(k) && !this.message) { this.said.add(k); this.say(m); } }
  private sense() {
    const [pcx, pcz] = this.pcc();
    const r = Math.ceil(110 / CH);
    let best = Infinity, ex = 0, ez = 0;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const cx = pcx + dx, cz = pcz + dz, key = keyOf(cx, cz);
      let p = this.exits.get(key);
      if (p === undefined) {
        const c = isExitChunk(this.world.seed, cx, cz) ? this.world.chunk(cx, cz).exitCell : null;
        p = c ? [(cx * N + c.i + 0.5) * C, (cz * N + c.j + 0.5) * C] : null;
        this.exits.set(key, p);
      }
      if (!p) continue;
      const d = Math.hypot(p[0] - this.px, p[1] - this.pz);
      if (d < best) { best = d; ex = p[0]; ez = p[1]; }
    }
    this.audio?.wallHum(best, ex, ez);
    const near = this.exitSense.check(best, this.time, !!this.message);
    if (near) this.say(near);
    if (this.lastZone === Z.BLACKOUT) this.once("bin", "No lights in here. I can't see my own hands.");
    if (this.lastZone === Z.RED) this.once("rin", "Everything is red. I don't think I should be in here.");
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, x = this.px + Math.cos(a) * 10, z = this.pz + Math.sin(a) * 10;
      if (!this.world.losClear(this.px, this.pz, x, z)) continue;
      const zn = this.world.zoneAtPos(x, z);
      if (zn === Z.BLACKOUT && this.lastZone !== zn) this.once("bn", "It just goes dark over there.");
      if (zn === Z.RED && this.lastZone !== zn) this.once("rn", "That room is red. The others aren't.");
    }
  }
  private shiftArgs(): [number, number, ReturnType<Engine["obs"]>, Set<string>] {
    const [pcx, pcz] = this.pcc();
    return [pcx, pcz, this.obs(), this.visited];
  }

  private nearFixtures(): NearFixture[] {
    const [pcx, pcz] = this.pcc();
    const list: NearFixture[] = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const c = this.world.chunks.get(keyOf(pcx + dx, pcz + dz));
      if (!c) continue;
      for (const f of c.fixtures) {
        const d = Math.hypot(f.x - this.px, f.z - this.pz);
        if (d > 22) continue;
        const ph = h21(Math.floor(f.x / CH), Math.floor(f.z / CH)) + (f.grp === 2 ? 0.37 : 0);
        list.push({ id: Math.round(f.x * 10) * 7919 + Math.round(f.z * 10), x: f.x, y: f.y, z: f.z, grp: f.grp, ph, inten: f.inten, los: false });
      }
    }
    list.sort((a, b) => Math.hypot(a.x - this.px, a.z - this.pz) - Math.hypot(b.x - this.px, b.z - this.pz));
    const out = list.slice(0, 6);
    for (const f of out) f.los = this.world.losClear(this.px, this.pz, f.x, f.z);
    return out;
  }

  private makeFigure() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x050403 });
    const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); };
    add(new THREE.BoxGeometry(0.42, 0.62, 0.2), 0, 1.3, 0);
    add(new THREE.SphereGeometry(0.115, 10, 8), 0, 1.78, 0.01);
    add(new THREE.BoxGeometry(0.14, 0.8, 0.14), -0.12, 0.45, 0);
    add(new THREE.BoxGeometry(0.14, 0.8, 0.14), 0.12, 0.45, 0);
    add(new THREE.BoxGeometry(0.09, 0.78, 0.09), -0.29, 1.2, 0);
    add(new THREE.BoxGeometry(0.09, 0.78, 0.09), 0.29, 1.2, 0);
    return g;
  }
  private removeFigure() {
    if (!this.figure) return;
    this.scene.remove(this.figure);
    this.figure.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    this.figure = null;
    this.figureMode = "";
  }
  private updateFigure(dt: number) {
    const w = this.world;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    if (this.figure) {
      this.figureLife += dt;
      const dx = this.figure.position.x - this.px, dz = this.figure.position.z - this.pz;
      const d = Math.hypot(dx, dz);
      const cos = (dx * fx + dz * fz) / d;
      const ang = Math.acos(Math.max(-1, Math.min(1, cos)));
      if (this.figureMode === "periph") {
        this.figure.position.x += -dz / d * 0.5 * dt; this.figure.position.z += dx / d * 0.5 * dt;
        if (ang < 0.42) this.figureSeen += dt;
      } else {
        if (ang < 0.3) this.figureSeen += dt;
      }
      this.figure.lookAt(this.px, 0, this.pz);
      const gone = this.figureSeen > (this.figureMode === "periph" ? 0.18 : 2.4) || d < (this.figureMode === "periph" ? 12 : 16) || this.figureLife > 14 || this.blackout > 0.3 || !w.losClear(this.px, this.pz, this.figure.position.x, this.figure.position.z);
      if (gone) { this.removeFigure(); this.nextFigure = this.time + this.rng.range(420, 1100); }
      return;
    }
    if (this.time < this.nextFigure || this.time < 150 || this.blackout > 0.1 || this.falling) return;
    this.nextFigure = this.time + 3;
    if (this.rng.chance(0.5)) {
      for (let a = 0; a < 10; a++) {
        const periph = this.rng.chance(0.65);
        const side = this.rng.chance(0.5) ? 1 : -1;
        const base = Math.atan2(fz, fx);
        const ang = periph ? base + side * this.rng.range(0.85, 1.35) : base + this.rng.range(-0.08, 0.08);
        const dist = periph ? this.rng.range(16, 32) : this.rng.range(26, 40);
        const tx = this.px + Math.cos(ang) * dist, tz = this.pz + Math.sin(ang) * dist;
        if (!w.losClear(this.px, this.pz, tx, tz)) continue;
        const ci = Math.floor(tx / C), cj = Math.floor(tz / C);
        if (w.isSolid(ci, cj) || w.holeAt(ci, cj)) continue;
        this.figure = this.makeFigure();
        this.figure.position.set(tx, w.floorY(tx, tz), tz);
        this.scene.add(this.figure);
        this.figureLife = 0; this.figureSeen = 0; this.figureMode = periph ? "periph" : "far";
        this.lastEventText = "a shape at the edge of sight";
        return;
      }
    }
  }

  private updateCamera() {
    this.camera.position.set(this.px, this.py + this.jump.y, this.pz);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.camera.updateMatrixWorld();
    this.head.apply(this.camera, this.jump.airborne, this.jump.y);
    this.camera.updateMatrixWorld();
    if (this.surgeShake() > 0) this.camera.position.y += (Math.random() - 0.5) * 0.004 * this.surgeShake();
  }
  private surgeShake() { return this.audio ? this.audio.surge : 0; }
  private render() {
    applyZoom(this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  private zoneName(z: number) { return z === Z.ARCH ? "Arch variation" : z === Z.BLACKOUT ? "Blackout Zone" : z === Z.RED ? "Red Room" : "Ordinary"; }
  private pushHud() {
    let tris = 0;
    for (const e of this.entries.values()) tris += e.tris;
    const [pcx, pcz] = this.pcc();
    this.cb.onHud({
      seed: this.seed, cx: pcx, cz: pcz, x: this.px, z: this.pz,
      zone: this.zoneName(this.lastZone), fps: this.fps,
      chunksLoaded: this.entries.size, chunksData: this.world.chunks.size, tris,
      shifts: this.world.shifts, surge: this.audio?.surge ?? 0,
      event: this.lastEventText, shiftNote: this.shiftNoteT > 0 ? this.shiftNote : "",
      fade: this.fade, fadeWhite: this.fadeWhite, message: this.message, stamina: this.stamina, torch: this.torch, coverEars: this.coverEars, locked: this.locked,
      dist: Math.hypot(this.px, this.pz), drawCalls: this.renderer.info.render.calls,
    });
  }

  teleport(x: number, z: number, yaw?: number, pitch = 0) {
    this.placeAt(x, z, false);
    if (yaw !== undefined) this.yaw = yaw;
    this.pitch = pitch;
  }
  gotoLeaf(pred: (l: Chunk["leaves"][number], c: Chunk) => boolean, maxR = 30): string {
    for (let rr = 0; rr <= maxR; rr++) for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== rr) continue;
      const c = this.world.chunk(dx, dz);
      for (const l of c.leaves) {
        if (!pred(l, c)) continue;
        let i = l.x + Math.floor(l.w / 2), j = l.z + Math.floor(l.h / 2);
        let found = false;
        for (let r2 = 0; r2 < 6 && !found; r2++) for (let b = -r2; b <= r2 && !found; b++) for (let a = -r2; a <= r2 && !found; a++) {
          const ii = i + a, jj = j + b;
          if (ii < l.x || jj < l.z || ii >= l.x + l.w || jj >= l.z + l.h) continue;
          const cc = jj * N + ii;
          if (c.solid[cc] || c.hole[cc] || c.pillars.some((p) => Math.abs(p.ci % N - ii) <= 0 && Math.floor(p.ci / N) === jj)) continue;
          i = ii; j = jj; found = true;
        }
        if (!found) continue;
        this.placeAt((c.cx * N + i + 0.5) * C, (c.cz * N + j + 0.5) * C, true);
        this.loadAll();
        return `${c.cx},${c.cz} ${l.module} @${this.px.toFixed(1)},${this.pz.toFixed(1)}`;
      }
    }
    return "none";
  }
  loadAll() {
    for (const [cx, cz] of this.neededChunks()) {
      const ch = this.world.chunk(cx, cz);
      const en = this.entry(cx, cz);
      if (!en.group || en.geoV !== ch.version || en.lmV !== ch.lightVersion) this.buildNow(cx, cz);
    }
    this.cull();
    const ci = Math.floor(this.px / C), cj = Math.floor(this.pz / C);
    this.lastZone = this.world.zoneAt(ci, cj);
    this.blackout = this.lastZone === Z.BLACKOUT ? 1 : 0;
    this.redLevel = this.world.redAt(ci, cj);
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  advance(frames = 30, dt = 0.05) { for (let k = 0; k < frames; k++) this.tick(dt); }
  async settle(frames = 40) {
    this.stop();
    this.advance(frames);
  }
  forceShift() {
    const [pcx, pcz] = this.pcc();
    const o = this.obs();
    o.px += 1000; o.pz += 1000;
    const far = { ...o, inBlackout: true };
    void far;
    return this.world.tryShift(pcx, pcz, { px: this.px, pz: this.pz, fx: -Math.sin(this.yaw), fz: -Math.cos(this.yaw), inBlackout: false }, this.visited);
  }

  private gone = false;
  private untune?: () => void;
  dispose() { this.untune?.();
    this.gone = true;
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("resize", this.onResize);
    document.removeEventListener("pointerlockchange", this.onLock);
    document.removeEventListener("mousemove", this.onMouse);
    window.removeEventListener("mouseup", this.onUp);
    if (document.pointerLockElement) document.exitPointerLock();
    for (const k of [...this.entries.keys()]) this.unload(k);
    this.removeFigure();
    this.audio?.dispose();
    disposeShared(this.shared);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
export { E };
