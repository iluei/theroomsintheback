import { HeadMotion } from "../../../shared/player/head";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CH, FLOOR, RADIUS, EYE, clamp, lerp, smooth, hash01, blendLook, districtWeights, districtAt, DISTRICTS, type HudState, type Item, type Look } from "./core";
import { World, fx, fz, type House, type Lamp, type Lot, type Tree } from "./world";
import { BOUGH, Grid, chunkSteps, type Arr, type ChunkMesh, type Door } from "./mesher";
import { U, LAMPS, WINS, CANOPY, skyMesh } from "./light";
import { Mirror, WATER_LAYER } from "./mirror";
import { Art } from "./visuals";
import { Sound, type Surface } from "./audio";
import info from "../info";
import { breathe, warmUp, type Report } from "../../../shared/system/load-step";
import { ExitSense } from "../../../shared/system/exit-sense";
import { NoRepeat } from "../../../shared/system/no-repeat";
import { trackCamera } from "../../../shared/system/dev-camera";
import { isLow, tune } from "../../../shared/system/quality";
import { CROUCH_EYE, CROUCH_SPEED, Jump, stepEye, stepStamina } from "../../../shared/player/move";
import { applyZoom } from "../../../shared/player/zoom";
import { torchClick } from "../../../shared/player/torch-click";
import { bag, hudItems, keepCharge, loadCharge, takenFrom } from "../../../shared/player/inventory";
import { step as noclipStep, type NoclipFrame } from "../../../shared/player/noclip";
import { almondBottleGeometry } from "../../../shared/objects/almond-bottle";
import { batteryPackGeometry } from "../../../shared/objects/battery-pack";
import { rationTinGeometry } from "../../../shared/objects/ration-tin";
import { WatcherBeam } from "../../../shared/entities/watcher-beam";
import { makeBurnedStrider, makeDeadSwimmer, makeStrider, makeSwimmer, makeWatcher, type LimbGoal, type Skin, type Strider, type StriderPose, type Swimmer, type Watcher } from "../../../shared/entities/neighborhood-watch";
import { Storm } from "./storm";
import { MANGLED_SIZE, makeMangled, type Mangled } from "../../../shared/entities/mangled";

export interface Callbacks { onHud(h: HudState): void; onLock(locked: boolean): void; onExit(to: number): void }

const WALK = 2.0, RUN = 4.6, REACH = 2.2, RC = 3;
const WATCH_AFTER = 75, FIRST_STRIDER = 80, FIRST_WATCHER = 180, MANGLED_AFTER = 480;

interface LotView { lot: Lot; build: Map<string, Arr> | null; int: THREE.Group | null; blind: THREE.Group | null; x: number; z: number }
interface Chunk {
  key: string; cx: number; cz: number; job: Generator<void, ChunkMesh> | null; mesh: ChunkMesh | null;
  group: THREE.Group | null; detail: THREE.Group | null; near: THREE.Group | null; far: THREE.Group | null;
  lots: LotView[]; lamps: Lamp[]; trees: Tree[];
}
interface DoorState { d: Door; open: number; want: number; pivot: THREE.Group; chunk: string }
const ARM = 3.6, RING = 1.6;
const LASH = 0.5, MISS = 0.4, HOLD = 0.9, LUNGE = 4.2, STARE = 4.5;
interface Opening { x: number; z: number; cy: number; y: number; nx: number; nz: number; w: number; sx: number; sz: number }
interface Hunter { gait?: number; patrol?: number; lane?: number; slam?: THREE.Vector3; kind: "strider"; m: Strider; x: number; y: number; z: number; yaw: number; state: "roam" | "alert" | "chase" | "search" | "leave" | "reach"; t: number; see: number; lx: number; lz: number; speed: number; said: boolean; bang: number; win?: Opening; got: number; cool: number; climb: number; going?: boolean; stoop: number; miss?: boolean }
interface Wet { m: Swimmer; x: number; y: number; z: number; yaw: number; state: "stir" | "crawl" | "latch" | "flee"; path?: THREE.Vector3[]; t: number; indoorsT: number; site: string }

export class Engine {
  private head = new HeadMotion();
  devMode = false;
  private renderer!: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera!: THREE.PerspectiveCamera;
  private untune: (() => void) | null = null;
  private art!: Art; private sky!: THREE.Mesh;
  private world: World;
  private grid = new Grid();
  private chunks = new Map<string, Chunk>();
  private doors = new Map<string, DoorState>();
  private itemMeshes = new Map<string, { m: THREE.Mesh; it: Item; chunk: string }>();
  private itemGeo = new Map<string, THREE.BufferGeometry>();
  private taken: Set<string>;
  private sound: Sound | null = null;
  private disposed = false; private raf = 0; private last = 0; private acc = 0;
  px = 0.85; py = 0; pz = 0; yaw = Math.PI; pitch = 0.02;
  private vx = 0; private vz = 0; private eye = EYE; private jump = new Jump(); private stamina = 1; private tired = false; private crouch = false;
  private sanity = 1; private torch = loadCharge(); private torchOn = false; private items = bag(); private bob = 0; private stride = 0; private camY = 0;
  private keys = new Set<string>(); private paused = true; private ignoreMouse = 4;
  private hidden: House["wardrobes"][number] | null = null;
  private house: House | null = null; private deep = false;
  private msg = ""; private msgT = 0; private prompt = ""; private hudT = 0; private said = new NoRepeat();
  private time = 0; private hintAt = 70; private shake = 0;
  private dead = ""; private dying: { cause: string; title: string; t: number } | null = null;
  private leaving: { to: number; t: number; line: string } | null = null;
  private exitSense: ExitSense; private signsSeen = new Set<number>(); private rearm = 0;
  private lit: Lamp[] = []; private sprites: THREE.Sprite[] = []; private farGlow!: THREE.Points; private look!: Look; private lampTimer = 0;
  private flickers = new Map<string, number>(); private nearLamp = 1e9; private buzzAt: [number, number, number] | null = null;
  private moths!: THREE.Points; private drips!: THREE.Points; private dripV: { x: number; y: number; z: number; v: number; floor: number; wait: number }[] = [];
  private mists: THREE.Sprite[] = []; private motes!: THREE.Points; private moteT = 0;
  private leaves: THREE.Mesh[] = []; private gust = { t: 9, x: 0, z: 0, dx: 0, dz: 0 };
  private swings: { g: THREE.Group; x: number; y: number; z: number; amp: number; chunk: string }[] = [];
  private skin!: Skin;
  private mirror: Mirror | null = null;
  private reflect() {
    this.camera.updateMatrixWorld();
    const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    const ball = new THREE.Sphere();
    const near = [...this.chunks.values()].some((c) => c.group && this.world.chunk(c.cx, c.cz).puddles.some((p) => {
      if (Math.hypot(p.x - this.px, p.z - this.pz) >= 35) return false;
      ball.center.set(p.x, this.world.height(p.x, p.z), p.z); ball.radius = Math.max(p.rx, p.rz) + 0.5;
      return view.intersectsSphere(ball);
    }));
    U.uReflOn.value = 0;
    if (this.mirror && !isLow() && near && !this.house) { this.mirror.render(this.renderer, this.scene, this.camera); U.uReflOn.value = 1; }
  }
  private hunters: Hunter[] = []; private nextStrider = FIRST_STRIDER;
  private watcher: { m: Watcher; x: number; z: number; y: number; dir: number; t: number; lock: number; glow: THREE.Sprite; beam: WatcherBeam; aim: THREE.Vector3; lane: number; path: number } | null = null;
  private nextWatcher = FIRST_WATCHER;
  private feed: { el: HTMLCanvasElement; g: CanvasRenderingContext2D; t: number; blots: { x: number; y: number; r: number; at: number }[] } | null = null;
  private wets: Wet[] = []; private wetCool = new Map<string, number>(); private shaken = 0; private hurt = false;
  private watched = false; private near = 1e9;
  private mangled: { m: Mangled; t: number; x: number; z: number; voices: number; grab: number; dir: number; lane: number; dist: number; pz: number } | null = null;
  private storm: Storm | null = null;
  private fling: { t: number; from: THREE.Vector3; high: THREE.Vector3; land: THREE.Vector3; black: HTMLDivElement | null } | null = null; private clearAir = 0;
  private mangledAt: number;
  private craters: THREE.Group[] = [];

  constructor(private container: HTMLElement, private seed: number, private cb: Callbacks, private from?: number) {
    this.world = new World(seed);
    this.taken = takenFrom(seed);
    this.exitSense = new ExitSense(info.nearExit.any);
    this.mangledAt = MANGLED_AFTER + hash01(seed, 5) * 150;
  }

  async load(report: Report) {
    const low = isLow();
    this.renderer = new THREE.WebGLRenderer({ antialias: !low, powerPreference: "high-performance" });
    this.untune = tune(this.renderer);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.setSize(Math.max(1, this.container.clientWidth), Math.max(1, this.container.clientHeight));
    this.container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(72, Math.max(1, this.container.clientWidth) / Math.max(1, this.container.clientHeight), 0.12, 420);
    this.camera.rotation.order = "YXZ";
    this.camera.layers.enable(WATER_LAYER);
    this.mirror = new Mirror();
    trackCamera(this.camera);
    report(0.02);
    await breathe();
    if (this.disposed) return;
    this.art = new Art();
    this.sky = skyMesh(); this.scene.add(this.sky);
    this.skin = (g, color, glow) => {
      const c = new THREE.Color(color), n = g.getAttribute("position").count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
      g.setAttribute("tint", g.getAttribute("color") ?? new THREE.BufferAttribute(a, 3)); g.setAttribute("aux", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      return new THREE.Mesh(g, this.art.mats.get(glow ? "glow" : "enamel")!);
    };
    this.makeAir();
    if (this.from === 5 || this.from === 7) {
      const h = this.world.lot(0, 1, 1)?.house;
      if (h) { const d = h.plan.doors[0]; this.px = fx(h.frame, d.at, -1.2); this.pz = fz(h.frame, d.at, -1.2); this.py = FLOOR; this.yaw = Math.atan2(h.frame.zx, h.frame.zz); }
    } else { this.px = this.world.X(0, 0); this.pz = 0; }
    this.camY = this.py;
    const want = this.wanted();
    let done = 0;
    const first = want.filter(([cx, cz]) => Math.hypot((cx + 0.5) * CH - this.px, (cz + 0.5) * CH - this.pz) < CH * 3.2);
    for (const [cx, cz] of first) {
      while (!this.advance(cx, cz)) { if (this.disposed) return; }
      report(0.05 + (0.85 * ++done) / first.length);
      await breathe();
      if (this.disposed) return;
    }
    this.look = blendLook(districtWeights(this.px, this.pz, this.seed));
    this.updateLamps(0); this.updateLook(1); this.updateVisibility(); this.placeCamera(0);
    report(0.95);
    await warmUp(this.renderer, this.scene, this.camera);
    if (this.disposed) return;
    this.bind();
    report(1);
    this.cb.onHud(this.hud());
    this.last = performance.now();
    this.loop();
    (window as unknown as { __l9?: Engine }).__l9 = this;
  }

  private makeAir() {
    const pts = (n: number, size: number, color: number, opacity: number, additive = false) => {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ map: this.art.glow, size, color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
      p.frustumCulled = false; this.scene.add(p); return p;
    };
    this.moths = pts(36, 0.11, 0xcfc8b0, 0.85);
    this.drips = pts(70, 0.05, 0xa8c8d0, 0.55, true);
    this.motes = pts(40, 0.16, 0x9a968c, 0.0);
    this.farGlow = pts(140, 4.0, 0xffffff, 0.9, true);
    this.farGlow.geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(140 * 3), 3));
    (this.farGlow.material as THREE.PointsMaterial).vertexColors = true;
    for (let i = 0; i < 70; i++) this.dripV.push({ x: 0, y: -10, z: 0, v: 0, floor: 0, wait: Math.random() * 4 });
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.art.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.visible = false; s.renderOrder = 4; this.scene.add(s); this.sprites.push(s);
    }
    for (let i = 0; i < (isLow() ? 8 : 18); i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.art.soft, transparent: true, depthWrite: false, opacity: 0.1 }));
      s.position.set(Math.random() * 50 - 25, 0.6, Math.random() * 50 - 25); s.scale.set(10 + Math.random() * 10, 1.6 + Math.random() * 1.6, 1); s.renderOrder = 3;
      this.scene.add(s); this.mists.push(s);
    }
    for (const [k, g] of [["almond", almondBottleGeometry()], ["battery", batteryPackGeometry()], ["food", rationTinGeometry(false)]] as const) this.itemGeo.set(k, this.art.adopt(g));
    const roll = new THREE.CylinderGeometry(0.045, 0.045, 0.07, 14).translate(0, 0.035, 0);
    roll.setAttribute("color", new THREE.BufferAttribute(new Float32Array(roll.getAttribute("position").count * 3).fill(0.72), 3));
    this.itemGeo.set("bandage", this.art.adopt(roll));
  }

  private wanted(): [number, number][] {
    const pcx = Math.floor(this.px / CH), pcz = Math.floor(this.pz / CH), out: [number, number, number][] = [];
    for (let dx = -RC; dx <= RC; dx++) for (let dz = -RC; dz <= RC; dz++) out.push([pcx + dx, pcz + dz, Math.hypot((pcx + dx + 0.5) * CH - this.px, (pcz + dz + 0.5) * CH - this.pz)]);
    return out.sort((a, b) => a[2] - b[2]).map((o) => [o[0], o[1]]);
  }
  private advance(cx: number, cz: number): boolean {
    const key = cx + "," + cz;
    let c = this.chunks.get(key);
    if (!c) { c = { key, cx, cz, job: chunkSteps(this.world, cx, cz), mesh: null, group: null, detail: null, near: null, far: null, lots: [], lamps: [], trees: [] }; this.chunks.set(key, c); }
    if (c.group) return true;
    if (c.job) {
      const r = c.job.next();
      if (r.done) { c.mesh = r.value; c.job = null; }
      return false;
    }
    this.commit(c);
    return true;
  }
  private commit(c: Chunk) {
    const m = c.mesh!, data = this.world.chunk(c.cx, c.cz);
    c.lamps = data.lamps; c.trees = data.trees;
    const group = new THREE.Group(), shell = m.layers.get("shell"), detail = m.layers.get("detail");
    if (shell) group.add(this.art.meshes(shell));
    c.detail = detail ? this.art.meshes(detail) : new THREE.Group(); group.add(c.detail);
    c.near = this.art.forest(data.trees, false); c.far = this.art.forest(data.trees, true); group.add(c.near, c.far);
    c.lots = data.lots.map((lot) => {
      const h = lot.house, i = m.layers.get("int:" + lot.key), b = m.layers.get("blind:" + lot.key);
      const blind = b ? this.art.meshes(b) : null;
      if (blind) group.add(blind);
      return { lot, build: i ?? null, int: null, blind, x: h ? fx(h.frame, h.plan.W / 2, h.plan.D / 2) : lot.xf, z: h ? fz(h.frame, h.plan.W / 2, h.plan.D / 2) : lot.zc };
    });
    this.scene.add(group); c.group = group;
    this.grid.add(c.key, m.solids, m.walks);
    for (const d of m.doors) this.addDoor(d, c);
    for (const it of m.items) {
      if (this.taken.has(it.id) || this.itemMeshes.has(it.id)) continue;
      const mesh = new THREE.Mesh(this.itemGeo.get(it.kind)!, this.art.mats.get("enamel")!);
      mesh.position.set(it.x, it.y, it.z); group.add(mesh);
      this.itemMeshes.set(it.id, { m: mesh, it, chunk: c.key });
    }
    for (const s of m.swing) {
      const g = new THREE.Group(); g.position.set(s.x, s.y, s.z); g.rotation.y = Math.atan2(-s.az, s.ax);
      const metal = this.skin(new THREE.CylinderGeometry(0.008, 0.008, 1.55, 5), 0x8a8a86), m2 = this.skin(new THREE.CylinderGeometry(0.008, 0.008, 1.55, 5), 0x8a8a86);
      metal.position.set(-0.24, -0.775, 0); m2.position.set(0.24, -0.775, 0);
      const seat = this.skin(new THREE.BoxGeometry(0.56, 0.035, 0.22), 0x7a4a30); seat.position.y = -1.56;
      g.add(metal, m2, seat); group.add(g);
      this.swings.push({ g, x: s.x, y: s.y, z: s.z, amp: 0.4, chunk: c.key });
    }
  }
  private unload(c: Chunk) {
    if (c.group) {
      this.scene.remove(c.group);
      const shared = new Set(this.itemGeo.values());
      const trees = new Set<THREE.Object3D>(); c.near?.traverse((o) => trees.add(o));
      c.group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
        else if (o instanceof THREE.Mesh && !trees.has(o) && !shared.has(o.geometry)) o.geometry.dispose();
      });
    }
    this.grid.remove(c.key);
    for (const [id, d] of this.doors) if (d.chunk === c.key) { this.grid.remove("door:" + id); this.doors.delete(id); }
    for (const [id, i] of this.itemMeshes) if (i.chunk === c.key) this.itemMeshes.delete(id);
    this.swings = this.swings.filter((s) => s.chunk !== c.key);
    this.chunks.delete(c.key);
  }
  private stream() {
    const pcx = Math.floor(this.px / CH), pcz = Math.floor(this.pz / CH);
    for (const c of this.chunks.values()) if (Math.abs(c.cx - pcx) > RC + 1 || Math.abs(c.cz - pcz) > RC + 1) { this.unload(c); break; }
    const t0 = performance.now();
    for (const [cx, cz] of this.wanted()) {
      const c = this.chunks.get(cx + "," + cz);
      if (c?.group) continue;
      while (!this.advance(cx, cz) && performance.now() - t0 < 5);
      if (performance.now() - t0 >= 5) return;
    }
  }
  private updateVisibility() {
    const view = clamp(2.0 / Math.max(0.008, U.uDens.value), 90, 160);
    for (const c of this.chunks.values()) {
      if (!c.group) continue;
      const dx = Math.max(0, Math.abs(this.px - (c.cx + 0.5) * CH) - CH / 2), dz = Math.max(0, Math.abs(this.pz - (c.cz + 0.5) * CH) - CH / 2), d = Math.hypot(dx, dz);
      c.group.visible = d < view;
      c.detail!.visible = d < (isLow() ? 14 : 30);
      c.near!.visible = d < 32; c.far!.visible = d >= 32;
      for (const l of c.lots) {
        const near = Math.hypot(l.x - this.px, l.z - this.pz) < 24;
        if (near && l.build) { l.int = this.art.meshes(l.build); c.group.add(l.int); l.build = null; }
        if (l.int) l.int.visible = near;
        if (l.blind) l.blind.visible = !near;
      }
    }
  }

  private addDoor(d: Door, c: Chunk) {
    const pivot = new THREE.Group(); pivot.position.set(d.hx, d.y, d.hz);
    pivot.rotation.y = Math.atan2(-d.az, d.ax);
    const parts: THREE.BufferGeometry[] = [];
    const part = (w: number, h: number, t: number, x: number, y: number, z: number, color: number) => {
      parts.push((this.skin(new THREE.BoxGeometry(w, h, t).translate(x, y, z), color).geometry));
    };
    const col = d.to53 ? 0x5a2420 : [0x4a3424, 0x2c4038, 0x5a5a54, 0x3a2430][Math.floor(hash01(Math.floor(d.hx), Math.floor(d.hz)) * 4)];
    part(d.w - 0.012, 2.085, 0.044, d.w / 2, 1.047, 0, col);
    for (const s of [-1, 1]) {
      for (const [y, h] of [[0.55, 0.7], [1.5, 0.82]]) for (const x of [0.27, d.w - 0.27]) part(0.24, h, 0.012, x, y, s * 0.028, col + 0x0c0a08);
      part(0.05, 0.05, 0.05, d.w - 0.09, 1.02, s * 0.047, 0xb09858);
      part(0.04, 0.13, 0.008, d.w - 0.09, 1.02, s * 0.026, 0x8a7440);
    }
    pivot.add(new THREE.Mesh(mergeGeometries(parts)!, this.art.mats.get("paint")!));
    for (const p of parts) p.dispose();
    c.group!.add(pivot);
    const st: DoorState = { d, open: 0, want: 0, pivot, chunk: c.key };
    this.doors.set(d.id, st);
    this.doorSolid(st);
  }
  private doorSolid(st: DoorState) {
    const d = st.d;
    this.grid.remove("door:" + d.id);
    if (st.open > 0.35) return;
    const x = [d.hx, d.hx + d.ax * d.w], z = [d.hz, d.hz + d.az * d.w];
    this.grid.add("door:" + d.id, [{ x0: Math.min(...x) - 0.03, y0: d.y, z0: Math.min(...z) - 0.03, x1: Math.max(...x) + 0.03, y1: d.y + 2.1, z1: Math.max(...z) + 0.03 }], []);
  }
  private stepDoors(dt: number) {
    for (const st of this.doors.values()) {
      if (st.open === st.want) continue;
      const before = st.open;
      st.open = st.want > st.open ? Math.min(st.want, st.open + dt * 1.8) : Math.max(st.want, st.open - dt * 2.4);
      const d = st.d, base = Math.atan2(-d.az, d.ax);
      const sign = Math.sign(d.ix * -Math.sin(base) + d.iz * -Math.cos(base)) || 1;
      st.pivot.rotation.y = base + sign * st.open * (Math.PI / 2);
      if ((before > 0.35) !== (st.open > 0.35)) this.doorSolid(st);
    }
  }

  private bind() {
    const el = this.renderer.domElement;
    window.addEventListener("keydown", this.onKeyDown); window.addEventListener("keyup", this.onKeyUp); window.addEventListener("blur", this.onBlur); window.addEventListener("resize", this.onResize);
    document.addEventListener("pointerlockchange", this.onLockChange); document.addEventListener("mousemove", this.onMouse); document.addEventListener("visibilitychange", this.onBlur);
    el.addEventListener("mousedown", this.onClick);
  }
  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.code;
    if (k === "Space" || k.startsWith("Arrow")) e.preventDefault();
    if (e.repeat) return;
    this.sound?.resume();
    this.keys.add(k);
    if (k === "Backquote") { this.devMode = !this.devMode; this.cb.onHud(this.hud()); e.preventDefault(); return; }
    if (this.paused || this.dead || this.dying) return;
    if (this.devMode && ["KeyU", "KeyO"].includes(k)) { this.devSpawn(k); return; }
    if (this.devMode && /^Digit[0-9]$/.test(k)) { this.devGoto(Number(k.slice(5))); return; }
    if (k === "KeyE") this.interact();
    if (k === "KeyF" && (this.torchOn || this.torch > 0.005)) { this.torchOn = !this.torchOn; torchClick(this.torchOn); }
    else if (k === "KeyF") this.say("The torch is dead. It needs a battery pack.", 3);
    if (k === "Space" && this.wets.some((w) => w.state === "latch")) { this.shaken++; this.shake = 0.4; this.sound?.play("splash"); }
    const use: Record<string, string> = { Digit1: "almond", Digit2: "food", Digit4: "battery", Digit5: "bandage" };
    if (use[k]) this.useItem(use[k]);
    if ((k === "Digit3" && this.items.flash) || (k === "Digit6" && this.items.bottle)) this.say("Nothing here needs it.", 3);
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onBlur = () => { this.keys.clear(); this.vx = this.vz = 0; };
  private onResize = () => { const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight); this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); };
  private onClick = () => { if (!this.paused && !this.dead && !this.dying) this.interact(); };
  private onLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.paused = !locked; this.ignoreMouse = 4; this.keys.clear(); this.vx = this.vz = 0;
    if (locked) this.sound?.resume(); else this.sound?.suspend();
    this.cb.onLock(locked);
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
    this.sound ??= new Sound(); this.sound.resume();
    try { const r = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | void; if (r) r.catch(() => {  }); } catch {  }
  }

  private say(line: string, secs = 4) { this.msg = line; this.msgT = secs; }
  private warn(line: string, secs = 4) { if (this.said.ok(line, this.time)) this.say(line, secs); }

  private useItem(id: string) {
    if (!(this.items[id] > 0)) return;
    if (id === "almond") { this.sanity = Math.min(1, this.sanity + 0.35); this.say("Almond water. Your head clears."); }
    else if (id === "food") { this.stamina = 1; this.tired = false; this.sanity = Math.min(1, this.sanity + 0.1); this.say("A royal ration. Cold, and very good."); }
    else if (id === "battery") { if (this.torch > 0.97) return this.say("The torch is still full."); this.torch = 1; this.say("Fresh pack in the torch."); }
    else if (id === "bandage") { if (!this.hurt) return this.say("Nothing needs binding."); this.hurt = false; this.say("You bind the welts. They stop dragging at you."); }
    this.items[id] = this.items[id] - 1;
    this.sound?.play("cloth", null, 0.7);
  }

  private target(): { prompt: string; act: () => void } | null {
    if (this.hidden) return { prompt: "Step out", act: () => this.leaveHide() };
    const ex = this.px, ey = this.py + this.eye, ez = this.pz;
    const dx = -Math.sin(this.yaw) * Math.cos(this.pitch), dy = Math.sin(this.pitch), dz = -Math.cos(this.yaw) * Math.cos(this.pitch);
    let best: { prompt: string; act: () => void } | null = null, score = 0.55;
    const consider = (x: number, y: number, z: number, max: number, prompt: string, act: () => void, check = true) => {
      const vx = x - ex, vy = y - ey, vz = z - ez, flat = Math.hypot(vx, vz), d = Math.hypot(flat, vy);
      if (flat > max || Math.abs(y - this.py - 0.9) > 1.6) return;
      const dot = (vx * dx + vy * dy + vz * dz) / (d || 1);
      const s = dot - flat * 0.08;
      if (s <= score || (check && !this.grid.sight(ex, ey, ez, x, y + 0.08, z, true))) return;
      score = s; best = { prompt, act };
    };
    for (const { it, m } of this.itemMeshes.values()) if (m.visible) consider(it.x, it.y, it.z, REACH, "Take " + { almond: "Almond Water", battery: "Battery Pack", food: "Royal Ration", bandage: "Bandages" }[it.kind], () => this.take(it));
    for (const st of this.doors.values()) {
      const d = st.d, c = Math.cos(st.open * 1.5708), s = Math.sin(st.open * 1.5708);
      const x = d.hx + (d.ax * c + d.ix * s) * d.w * 0.6, z = d.hz + (d.az * c + d.iz * s) * d.w * 0.6;
      consider(x, d.y + 1.1, z, 2.0, st.want ? "Close door" : d.to53 ? "Open door — the handle is warm" : "Open door", () => this.useDoor(st), false);
    }
    for (const c of this.chunks.values()) for (const l of c.lots) for (const w of l.lot.house?.wardrobes ?? []) consider(w.x, w.y + 1.1, w.z, 1.7, "Hide in wardrobe", () => this.hide(w), false);
    return best;
  }
  private interact() { if (!this.leaving) this.target()?.act(); }
  private take(it: Item) {
    const have = this.items[it.kind] ?? 0;
    if (Object.values(this.items).reduce((a, n) => a + (n || 0), 0) >= 6) return this.say("You cannot carry any more.");
    this.items[it.kind] = have + 1; this.taken.add(it.id);
    const e = this.itemMeshes.get(it.id);
    if (e) { e.m.removeFromParent(); this.itemMeshes.delete(it.id); }
    this.sound?.play("pickup");
    this.say({ almond: "Almond Water.", battery: "A battery pack.", food: "A royal ration tin.", bandage: "A roll of bandage." }[it.kind], 2.5);
  }
  private useDoor(st: DoorState) {
    const d = st.d;
    if (st.want && Math.abs((this.px - d.hx) * d.ix + (this.pz - d.hz) * d.iz) < 1.25 && Math.abs((this.px - d.hx) * d.ax + (this.pz - d.hz) * d.az - d.w / 2) < 0.8) return this.say("You are standing in the doorway.", 2);
    st.want = st.want ? 0 : 1;
    this.sound?.play(d.id.endsWith("back") ? "screen" : "door", [d.hx, d.y + 1, d.hz]);
    if (d.to53 && st.want && this.time >= this.rearm) this.leaving = { to: 53, t: 1.3, line: "Behind the door there is no hallway. Damp black stone goes back further than the house does." };
  }
  private hide(w: House["wardrobes"][number]) {
    this.hidden = w; this.px = w.x; this.pz = w.z; this.py = w.y; this.camY = w.y; this.yaw = w.yaw; this.pitch = 0; this.vx = this.vz = 0; this.torchOn = false;
    this.sound?.play("door", [w.x, w.y, w.z], 0.4);
  }
  private leaveHide() {
    const w = this.hidden!;
    this.hidden = null; this.px = w.outX; this.pz = w.outZ; this.sound?.play("door", [w.x, w.y, w.z], 0.4);
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.frame(dt);
  };
  frame(dt: number) {
    if (this.disposed) return;
    this.stream();
    if (!this.paused && !this.dead) this.update(dt);
    U.uTime.value += dt;
    this.acc += dt;
    this.lampTimer -= dt;
    if (this.lampTimer <= 0) { this.lampTimer = 0.1; this.updateLamps(0.1); this.updateSurroundings(); }
    this.updateLook(dt);
    this.animate(dt);
    this.updateVisibility();
    this.placeCamera(dt);
    if (this.fling) this.stepFling(this.paused ? 0 : dt);
    applyZoom(this.camera);
    this.reflect();
    this.renderer.render(this.scene, this.camera);
    this.drawStorm(this.paused || this.dead ? 0 : dt);
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.1; this.cb.onHud(this.hud()); }
  }

  private update(dt: number) {
    this.time += dt;
    this.msgT -= dt; if (this.msgT <= 0) this.msg = "";
    if (this.dying) {
      this.dying.t -= dt; this.shake = Math.max(this.shake, this.dying.title === "Battered" ? 0.8 : 0.1);
      const s = this.hunters.find((q) => q.got > 0);
      if (s) {
        s.m.update(U.uTime.value, 0, this.strike(s, dt));
        const k = this.shake * 0.05;
        this.camera.position.set(this.px + (Math.random() - 0.5) * k, this.camY + this.eye + (Math.random() - 0.5) * k, this.pz);
        const face = Math.atan2(this.px - s.x, this.pz - s.z);
        this.yaw += Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw)) * Math.min(1, dt * 8);
        this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
        this.pitch *= 1 - Math.min(1, dt * 4);
      }
      if (this.dying.title === "Watched") this.stare(dt);
      if (this.dying.t <= 0) { this.dead = this.dying.title + "|" + this.dying.cause; this.dying = null; document.exitPointerLock(); }
      return;
    }
    if (this.leaving) {
      this.say(this.leaving.line, 1); this.leaving.t -= dt;
      if (this.leaving.t <= 0) { const to = this.leaving.to; this.leaving = null; this.rearm = this.time + 10; this.paused = true; this.keys.clear(); document.exitPointerLock(); this.cb.onExit(to); return; }
    }
    const k = this.keys, noclipping = this.world.thinAt(this.px, this.pz) && this.py < 0.2;
    const nf: NoclipFrame = { x: this.px, z: this.pz, vx: this.vx, vz: this.vz, yaw: this.yaw, keys: k, to: 60, refuse: !noclipping, dev: this.devMode, solid: (x, z) => this.grid.blocked(x, this.py, z, 1.7, 0.05) };
    noclipStep(dt, nf);
    this.px = nf.x; this.pz = nf.z; this.vx = nf.vx; this.vz = nf.vz;
    if (noclipping) this.warn("The asphalt here feels thin, like the skin on cooled soup.");

    const latched = this.wets.some((w) => w.state === "latch");
    const low = this.grid.blocked(this.px, this.py, this.pz, 1.75, RADIUS * 0.95);
    this.crouch = k.has("KeyC") || (this.crouch && low);
    let ix = 0, iz = 0;
    if (!this.hidden) {
      if (k.has("KeyW") || k.has("ArrowUp")) iz += 1;
      if (k.has("KeyS") || k.has("ArrowDown")) iz -= 1;
      if (k.has("KeyD") || k.has("ArrowRight")) ix += 1;
      if (k.has("KeyA") || k.has("ArrowLeft")) ix -= 1;
    }
    const moving = ix !== 0 || iz !== 0;
    const st = stepStamina(this.stamina, this.tired, (k.has("ShiftLeft") || k.has("ShiftRight")) && !this.crouch, moving, dt);
    this.stamina = st.stamina; this.tired = st.tired;
    const speed = this.crouch ? CROUCH_SPEED : (st.run ? RUN : WALK) * (latched ? 0.25 : 1) * (this.hurt ? 0.85 : 1);
    const len = Math.hypot(ix, iz) || 1, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const tx = ((c * ix - s * iz) / len) * speed, tz = ((-s * ix - c * iz) / len) * speed;
    const a = Math.min(1, dt * 11);
    this.vx += (tx - this.vx) * a; this.vz += (tz - this.vz) * a;
    if (!this.hidden) {
      const h = this.crouch ? 1.18 : 1.75, hop = this.jump.y;
      const free = (x: number, z: number) => !this.grid.blocked(x, this.py + hop * 0.6, z, h, RADIUS);
      const n = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vz) * dt) / 0.08));
      for (let q = 0; q < n; q++) {
        const nx = this.px + (this.vx * dt) / n, nz = this.pz + (this.vz * dt) / n;
        if (free(nx, this.pz)) this.px = nx; else this.vx = 0;
        if (free(this.px, nz)) this.pz = nz; else this.vz = 0;
      }
      const fl = this.grid.floor(this.px, this.pz, this.py, this.world.height(this.px, this.pz));
      this.py = fl.y < this.py - 0.02 ? Math.max(fl.y, this.py - dt * 5) : fl.y;
      this.jump.step(k.has("Space") && !this.crouch && !latched, dt, this.house ? 0.75 : Infinity);
      const travelled = Math.hypot(this.vx, this.vz);
      this.bob += travelled * dt * 3.5;
      this.stride += travelled * dt;
      if (travelled > 0.4 && this.jump.y === 0 && this.stride > (st.run ? 1.85 : this.crouch ? 0.9 : 1.1)) { this.stride = 0; this.sound?.step(this.surface(fl.wood), this.crouch ? 0.4 : st.run ? 1 : 0.7); }
    }
    this.eye = stepEye(this.eye, this.crouch ? CROUCH_EYE : EYE, dt);
    this.stepDoors(dt);

    if (this.torchOn) { this.torch = Math.max(0, this.torch - dt / 420); if (this.torch <= 0) { this.torchOn = false; this.say("The torch gives out. It needs a battery pack.", 4); } }
    keepCharge(this.torch);

    const lampNear = this.nearLamp < 9;
    let ds = lampNear ? 0.012 : this.deep ? 0.008 : this.torchOn ? 0 : -0.0022;
    if (this.watched) ds = -0.05;
    this.sanity = clamp(this.sanity + ds * dt, 0.02, 1);
    if (this.sanity < 0.25) this.warn("The dark is full of the feeling of being looked at.");

    if (this.time > this.hintAt && !this.msg) { this.hintAt = this.time + 80 + Math.random() * 60; this.say(info.hints[Math.floor(Math.random() * info.hints.length)], 4); }
    this.updateExits();
    this.updateWatch(dt);
    this.updateMangled(dt);
    const t = this.target();
    this.prompt = t ? `E / click — ${t.prompt}` : "";
  }

  private surface(wood: boolean | null): Surface {
    if (wood === true) return "wood";
    if (wood === false) return "stone";
    const d = this.world.roadDist(this.px, this.pz);
    if (d < 3.35) return "asphalt";
    if (d < 4.55) return "stone";
    for (const c of this.chunks.values()) if (c.group) for (const p of this.world.chunk(c.cx, c.cz).paths) if (this.px > p.x0 && this.px < p.x1 && this.pz > p.z0 && this.pz < p.z1) return p.kind === "stone" ? "stone" : "gravel";
    return d < 7 && Math.sin(this.px * 1.7) * Math.sin(this.pz * 1.3) > 0.2 ? "leaves" : "grass";
  }

  private updateExits() {
    if (this.time < this.rearm) return;
    const x = this.px, z = this.pz;
    let best = 1e9;
    for (const e of this.world.exits) best = Math.min(best, Math.hypot(e.x - x, e.z - z));
    const line = this.exitSense.check(best, this.time, !!this.msg);
    if (line) this.say(line, 5);
    for (const c of this.chunks.values()) if (c.group) for (const s of this.world.chunk(c.cx, c.cz).signs) {
      if (s.kind === "plate" || Math.hypot(s.x - x, s.z - z) > 7) continue;
      if (s.kind !== "end") {
        if (!this.signsSeen.has(s.n)) { this.signsSeen.add(s.n); this.warn(s.n < 3 ? "A street sign with no street on it. Only an arrow." : "Another arrow. They want you to keep going this way.", 4); }
      } else if (!this.leaving && Math.hypot(s.x - x, s.z - z) < 4) {
        if (this.signsSeen.size >= 4) this.leaving = { to: 11, t: 2.5, line: "Every arrow agrees. Past the last sign the kerb keeps going, and there are windows lit, many storeys up." };
        else this.warn("Arrows in every direction. You have not been following them.", 4);
      }
    }
    for (const e of this.world.exits) {
      if (this.leaving) break;
      if (e.to === 10 && Math.abs(z - e.z) < 16) {
        if (x > e.x - 18 && x < e.x + 25) this.warn("The walkway just stops. Past it the lawn has gone to tall, dry crop.", 5);
        if (x > e.x && x < e.x + 25) this.leaving = { to: 10, t: 2.5, line: "The grass is over your head now. When you turn round there are no lamps behind you, only field." };
      }
      if (e.to === 113 && Math.abs(z - e.z) < 9) {
        if (x < e.x + 60 && x > e.x) this.warn("The town is behind you. The lines overhead are humming, and nothing here has power.", 5);
        if (x <= e.x && x > e.x - 30) this.leaving = { to: 113, t: 2.2, line: "The pylons go on over country that has no houses in it at all." };
      }
      if (e.to === 283) {
        const tube = this.tubeAt();
        if (tube) {
          const lx = (x - tube.ox) * tube.xx + (z - tube.oz) * tube.xz, lz = (x - tube.ox) * tube.zx + (z - tube.oz) * tube.zz;
          if (lz > 0 && lz < 1.6 && lx > 2.0 && lx < 3.4 && this.crouch) this.leaving = { to: 283, t: 1.6, line: "The white windows slide past. The tube goes on far longer than the frame that holds it." };
          else if (Math.hypot(lx - 1.7, lz - 0.8) < 7) this.warn("A play tube, its little windows lit white. Small enough to crawl through (C).", 5);
        }
      }
    }
  }
  private tubeAt() { for (const c of this.chunks.values()) if (c.mesh?.tube) return c.mesh.tube.frame; return null; }

  private updateLamps(dt: number) {
    const all: { l: Lamp; d: number }[] = [];
    for (const c of this.chunks.values()) if (c.group) for (const l of c.lamps) if (l.state) all.push({ l, d: Math.hypot(l.hx - this.px, l.hz - this.pz) });
    all.sort((a, b) => a.d - b.d);
    const power = (l: Lamp) => {
      if (l.state === 1) return 1;
      let v = this.flickers.get(l.key) ?? 1;
      const t = U.uTime.value + l.phase, slot = Math.floor(t / 3.7), r = hash01(slot, Math.floor(l.phase * 100));
      const target = r < 0.35 ? 0.02 : r < 0.65 ? (hash01(Math.floor(t * 14), slot) < 0.45 ? 0.08 : 0.9) : 1;
      v = lerp(v, target, dt ? 0.75 : 1);
      this.flickers.set(l.key, v);
      return v;
    };
    this.nearLamp = 1e9; this.buzzAt = null;
    const lc = this.look.lamp;
    this.lit = all.slice(0, LAMPS).map((a) => a.l);
    for (let i = 0; i < LAMPS; i++) {
      const a = all[i];
      if (!a) { U.uLampCol.value[i].set(0, 0, 0); continue; }
      const w = districtWeights(a.l.x, a.l.z, this.seed), look = blendLook(w);
      const swallow = this.swallowed(a.l);
      const k = power(a.l) * 4.6 * look.power * (1 - smooth(70, 100, a.d)) * swallow;
      U.uLampPos.value[i].set(a.l.hx, a.l.hy + this.world.height(a.l.x, a.l.z) - 0.1, a.l.hz);
      U.uLampCol.value[i].set(look.lamp[0] * k, look.lamp[1] * k, look.lamp[2] * k);
      if (k > 0.5) { this.nearLamp = Math.min(this.nearLamp, a.d); if (a.d < 14 && !this.buzzAt) this.buzzAt = [a.l.hx, a.l.hy, a.l.hz]; }
    }
    this.sprites.forEach((s, i) => {
      const a = all[i];
      s.visible = !!a && a.d < 110;
      if (!s.visible) return;
      const look = blendLook(districtWeights(a.l.x, a.l.z, this.seed)), p = power(a.l) * this.swallowed(a.l);
      s.position.set(a.l.hx, a.l.hy - 0.04 + this.world.height(a.l.x, a.l.z), a.l.hz);
      s.scale.setScalar(1.8 + a.d * 0.03 + look.scatter * 0.7);
      (s.material as THREE.SpriteMaterial).color.setRGB(lerp(look.lamp[0], 1, 0.35), lerp(look.lamp[1], 1, 0.35), lerp(look.lamp[2], 1, 0.35));
      s.material.opacity = p;
    });
    const pos = this.farGlow.geometry.getAttribute("position") as THREE.BufferAttribute, col = this.farGlow.geometry.getAttribute("color") as THREE.BufferAttribute;
    let n = 0;
    for (let i = this.sprites.length; i < all.length && n < 140; i++) if (all[i].d >= 110) { const l = all[i].l; pos.setXYZ(n, l.hx, l.hy, l.hz); const f = 0.5 * this.swallowed(l); col.setXYZ(n, lc[0] * f, lc[1] * f, lc[2] * f); n++; }
    const pcx = Math.floor(this.px / CH), pcz = Math.floor(this.pz / CH);
    for (let a = -5; a <= 5 && n < 140; a++) for (let b = -5; b <= 5 && n < 140; b++) {
      if (Math.max(Math.abs(a), Math.abs(b)) <= RC) continue;
      for (const l of this.world.chunk(pcx + a, pcz + b).lamps) if (l.state === 1 && n < 140) { pos.setXYZ(n, l.hx, l.hy, l.hz); col.setXYZ(n, lc[0] * 0.3, lc[1] * 0.3, lc[2] * 0.3); n++; }
    }
    this.farGlow.geometry.setDrawRange(0, n); pos.needsUpdate = col.needsUpdate = true;
    (this.farGlow.material as THREE.PointsMaterial).size = 2.2;
  }
  private swallowed(l: Lamp) {
    const m = this.mangled;
    if (!m || m.t < 14) return 1;
    const front = 95 - (m.t - 14) * 5.5, d = Math.hypot(l.x - m.x, l.z - m.z);
    const lift = smooth(68, 78, m.t);
    return lerp(smooth(front - 8, front + 8, 95 - d) > 0.5 ? 0.04 : 1, 1, lift);
  }

  private updateSurroundings() {
    let house: House | null = null, win: House | null = null, wd = 14;
    for (const c of this.chunks.values()) for (const l of c.lots) {
      const h = l.lot.house;
      if (!h) continue;
      const u = (this.px - h.frame.ox) * h.frame.xx + (this.pz - h.frame.oz) * h.frame.xz, v = (this.px - h.frame.ox) * h.frame.zx + (this.pz - h.frame.oz) * h.frame.zz;
      if (u > 0 && u < h.plan.W && v > 0 && v < h.plan.D) house = h;
      const d = Math.hypot(l.x - this.px, l.z - this.pz);
      if (d < wd) { wd = d; win = h; }
    }
    this.house = house;
    const slots = U.uWin.value;
    let n = 0;
    if (win) {
      const h = win;
      for (const w of h.windows) {
        if (n >= WINS) break;
        const off = w.c < 0.01 ? 0.3 : -0.3;
        const u = w.axis === "u" ? w.c + off : w.at, v = w.axis === "u" ? w.at : w.c + off;
        slots[n++].set(fx(h.frame, u, v), h.frame.y + FLOOR + w.f * 2.75 + w.sill + w.h * 0.6, fz(h.frame, u, v), 1);
      }
    }
    for (; n < WINS; n++) slots[n].set(0, -100, 0, 0);
    this.deep = false;
    if (house) {
      const h = house, ey = this.py + 1.2;
      this.deep = !h.windows.some((w) => {
        const off = w.c < 0.01 ? -0.6 : 0.6, u = w.axis === "u" ? w.c + off : w.at, v = w.axis === "u" ? w.at : w.c + off;
        const x = fx(h.frame, u, v), z = fz(h.frame, u, v);
        return Math.hypot(x - this.px, z - this.pz) < 6 && this.grid.sight(this.px, ey, this.pz, x, h.frame.y + FLOOR + w.f * 2.75 + w.sill + 0.5, z);
      });
    }
    const trees: { t: Tree; d: number }[] = [];
    for (const c of this.chunks.values()) if (c.group) for (const t of c.trees) if (t.kind === 1 || t.kind === 2) { const d = Math.hypot(t.x - this.px, t.z - this.pz); if (d < 55) trees.push({ t, d }); }
    trees.sort((a, b) => a.d - b.d);
    U.uCanopy.value.forEach((v, i) => { if (i === 0) return void v.set(BOUGH.x, BOUGH.y, BOUGH.z, BOUGH.r); const e = trees[i - 1]; if (e && i < CANOPY) v.set(e.t.x, e.t.y + 4.6 * e.t.s, e.t.z, (e.t.kind === 1 ? 3.3 : 1.9) * e.t.s); else v.set(0, 0, 0, 0); });
  }

  private updateLook(dt: number) {
    const want = blendLook(districtWeights(this.px, this.pz, this.seed));
    this.look = want;
    const m = this.mangled, thick = m ? smooth(14, 30, m.t) * (1 - smooth(100, 122, m.t)) * (1 - this.clearAir * 0.8) : 0;
    const k = Math.min(1, dt * 2);
    const ease = (v: THREE.Vector3, c: number[]) => v.set(lerp(v.x, c[0], k), lerp(v.y, c[1], k), lerp(v.z, c[2], k));
    ease(U.uFogCol.value, [lerp(want.fog[0], 0.006, thick), lerp(want.fog[1], 0.006, thick), lerp(want.fog[2], 0.007, thick)]);
    ease(U.uAmb.value, want.amb.map((v) => v * (1 + this.clearAir * 3))); ease(U.uSide.value, want.side); ease(U.uSky.value, [want.sky[0] * (1 - thick * 0.7), want.sky[1] * (1 - thick * 0.7), want.sky[2] * (1 - thick * 0.7)]);
    U.uDens.value = lerp(U.uDens.value, lerp(want.density, 0.032, thick) * (1 - this.clearAir * 0.6), k);
    U.uScatter.value = lerp(U.uScatter.value, want.scatter, k);
    U.uWinCol.value.set(want.amb[0] * 2.6 + want.lamp[0] * 0.01, want.amb[1] * 2.6 + want.lamp[1] * 0.01, want.amb[2] * 2.6 + want.lamp[2] * 0.01);
    U.uInside.value = lerp(U.uInside.value, this.house ? 1 : 0, Math.min(1, dt * 4));
  }

  private placeCamera(dt: number) {
    this.camY = dt ? lerp(this.camY, this.py, Math.min(1, dt * 14)) : this.py;
    this.shake = Math.max(0, this.shake - dt * 1.4);
    const sx = (Math.random() - 0.5) * this.shake * 0.05, sy = (Math.random() - 0.5) * this.shake * 0.05;
    this.camera.position.set(this.px + sx, this.camY + (this.hidden ? 1.5 : this.eye) + this.jump.y + sy, this.pz);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.head.scale = this.hidden ? 0 : 1;
    this.head.apply(this.camera, this.jump.airborne, this.jump.y);
    this.camera.updateMatrixWorld();
    this.camera.getWorldDirection(U.uTorchDir.value);
    U.uTorchPos.value.copy(this.camera.position);
    const stutter = this.near < 22 && Math.random() < 0.35 * (1 - this.near / 30);
    U.uTorch.value = this.torchOn ? (stutter ? 0.05 : this.torch < 0.12 ? 0.45 + Math.random() * 0.2 : 1) : 0;
    if (stutter && this.torchOn && Math.random() < 0.08) this.sound?.play("crackle", null, 0.5);
  }

  private animate(dt: number) {
    const t = U.uTime.value, cam = this.camera.position;
    const fwdx = -Math.sin(this.yaw), fwdz = -Math.cos(this.yaw);
    const mp = this.moths.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < 36; i++) {
      const l = this.lit[i % 3];
      if (!l) { mp.setXYZ(i, 0, -50, 0); continue; }
      const a = t * (2.2 + (i % 5) * 0.5) + i * 1.7, r = 0.18 + 0.34 * Math.abs(Math.sin(t * 0.7 + i));
      mp.setXYZ(i, l.hx + Math.cos(a) * r, l.hy - 0.2 + Math.sin(a * 1.7 + i) * 0.22, l.hz + Math.sin(a * 0.9) * r);
    }
    mp.needsUpdate = true;
    const dp = this.drips.geometry.getAttribute("position") as THREE.BufferAttribute;
    this.dripV.forEach((d, i) => {
      if (d.wait > 0) {
        d.wait -= dt;
        if (d.wait <= 0) {
          d.x = this.px + (Math.random() - 0.5) * 18; d.z = this.pz + (Math.random() - 0.5) * 18; d.y = 2.4 + Math.random() * 3; d.v = 0;
          d.floor = this.grid.floor(d.x, d.z, 0.5, this.world.height(d.x, d.z)).y;
          if (this.house) d.y = -10;
        }
      } else {
        d.v += 9.8 * dt; d.y -= d.v * dt;
        if (d.y <= d.floor + 0.02) {
          if (Math.random() < 0.2 && Math.hypot(d.x - this.px, d.z - this.pz) < 7) this.sound?.play(this.world.roadDist(d.x, d.z) < 3.3 ? "plop" : "drip", [d.x, d.floor, d.z], 0.7);
          d.y = -10; d.wait = 0.4 + Math.random() * 3;
        }
      }
      dp.setXYZ(i, d.x, d.y, d.z);
    });
    dp.needsUpdate = true;
    const gu = this.gust;
    gu.t += dt;
    if (gu.t > 14 && Math.random() < dt / 6 && !this.house) {
      const a = Math.random() * 6.28;
      gu.t = 0; gu.x = this.px - Math.sin(this.yaw) * 6 + Math.cos(a) * 2; gu.z = this.pz - Math.cos(this.yaw) * 6 + Math.sin(a) * 2; gu.dx = Math.cos(a + 2); gu.dz = Math.sin(a + 2);
      this.sound?.play("settle", [gu.x, 0, gu.z], 0.15);
    }
    if (!this.leaves.length) for (let i = 0; i < 7; i++) { const m = this.skin(new THREE.PlaneGeometry(0.11, 0.08).rotateX(-Math.PI / 2), 0x8a5a20); this.scene.add(m); this.leaves.push(m); }
    this.leaves.forEach((m, i) => {
      const k = Math.min(1.6, gu.t), x = gu.x + gu.dx * k * (1 - k * 0.3) * (1.6 + (i % 3) * 0.3) + Math.sin(i * 2.3) * 0.5, z = gu.z + gu.dz * k * (1 - k * 0.3) * (1.6 + (i % 4) * 0.2) + Math.cos(i * 1.7) * 0.5;
      m.visible = gu.t < 1.8;
      if (m.visible) m.position.set(x, this.grid.floor(x, z, 0.3, this.world.height(x, z)).y + 0.07 + Math.abs(Math.sin(k * 9 + i)) * 0.09 * (1.6 - k), z);
      m.rotation.set(Math.sin(k * 11 + i) * 0.7 * (1.6 - k), k * 5 + i, 0);
    });
    const fc = this.look.fog, lc = this.look.lamp;
    this.mists.forEach((s, i) => {
      s.position.x += dt * (0.18 + (i % 3) * 0.07); s.position.z += dt * 0.05 * ((i % 2) * 2 - 1);
      if (Math.abs(s.position.x - this.px) > 32) s.position.x = this.px - Math.sign(s.position.x - this.px) * 30;
      if (Math.abs(s.position.z - this.pz) > 32) s.position.z = this.pz - Math.sign(s.position.z - this.pz) * 30;
      s.position.y = this.world.height(s.position.x, s.position.z) + 0.55 + (i % 4) * 0.18;
      const d = Math.hypot(s.position.x - cam.x, s.position.z - cam.z);
      let glow = 0;
      for (const l of this.lit.slice(0, 5)) glow = Math.max(glow, 1 - Math.hypot(l.hx - s.position.x, l.hz - s.position.z) / 18);
      (s.material as THREE.SpriteMaterial).color.setRGB(fc[0] * 3 + lc[0] * glow * 0.16, fc[1] * 3 + lc[1] * glow * 0.16, fc[2] * 3 + lc[2] * glow * 0.16);
      s.material.opacity = (this.house ? 0 : 0.2) * smooth(3, 10, d) * (1 - smooth(22, 32, d));
    });
    for (const s of this.swings) {
      const dx = s.x - this.px, dz = s.z - this.pz, d = Math.hypot(dx, dz), seen = d < 30 && (dx * fwdx + dz * fwdz) / (d || 1) > 0.6;
      s.amp = seen ? Math.max(0, s.amp - dt * 0.22) : d < 30 ? Math.min(0.42, s.amp + dt * 0.5) : s.amp;
      s.g.rotation.x = Math.sin(t * 2.6 + s.x) * s.amp;
    }
    const cold = this.mangled && this.mangled.t > 6 && this.mangled.t < 72;
    const bp = this.motes.geometry.getAttribute("position") as THREE.BufferAttribute;
    this.moteT = (this.moteT + dt / 3.2) % 1;
    const m = this.motes.material as THREE.PointsMaterial;
    m.opacity = cold && this.moteT < 0.4 ? 0.2 * (1 - this.moteT / 0.4) : 0;
    m.size = 0.1 + this.moteT * 0.5;
    for (let i = 0; i < 40; i++) {
      const q = 0.35 + this.moteT * 1.1 + (i % 7) * 0.03;
      bp.setXYZ(i, cam.x + fwdx * q + Math.sin(i * 2.1) * this.moteT * 0.25, cam.y - 0.16 + Math.cos(i * 1.3) * 0.08 * (0.3 + this.moteT) + this.moteT * 0.1, cam.z + fwdz * q + Math.cos(i * 2.7) * this.moteT * 0.25);
    }
    bp.needsUpdate = true;
    if (this.sound && !this.paused) {
      if (Math.random() < dt / 9 && this.house) this.sound.play("settle", [this.px + (Math.random() - 0.5) * 7, this.py + 2.6, this.pz + (Math.random() - 0.5) * 7], 0.6);
      const quiet = this.near < 45 || (!!this.mangled && this.mangled.t < 74);
      this.sound.update(cam.x, cam.y, cam.z, this.yaw, this.house ? 1 : 0, !quiet, this.buzzAt, this.house ? 0.35 : 1);
    }
  }

  private die(title: string, cause: string, secs = 1.4) { if (!this.dying && !this.dead) { this.dying = { title, cause, t: secs }; this.say(cause, secs + 1); this.vx = this.vz = 0; } }
  private headY() { return this.py + (this.crouch ? CROUCH_EYE : EYE); }
  private onArrival() { return Math.abs(this.px) < 30 && this.pz > -20 && this.pz < 95 && this.time < WATCH_AFTER + 30; }

  private corpses = new Map<string, THREE.Group>();
  private updateCorpses() {
    for (const c of this.chunks.values()) if (c.group) for (const p of this.world.chunk(c.cx, c.cz).props) {
      if (p.prop !== "burnedStrider" && p.prop !== "deadSwimmer") continue;
      const big = p.prop === "burnedStrider", h = big ? 1.5 : 0.45, f = p.frame;
      const x = f.ox + (f.xx + f.zx) * h, z = f.oz + (f.xz + f.zz) * h, key = `${x},${z}`;
      if (this.corpses.has(key)) continue;
      const group = big ? makeBurnedStrider(this.skin) : makeDeadSwimmer(this.skin);
      group.position.set(x, f.y + 0.062, z); group.rotation.y = x + z; this.scene.add(group);
      group.traverse((o) => { if (o instanceof THREE.Mesh && o.material === this.art.mats.get("enamel")) o.material = this.art.mats.get("plain")!; });
      this.corpses.set(key, group);
    }
    for (const [key, group] of this.corpses) if (Math.hypot(group.position.x - this.px, group.position.z - this.pz) > 160) {
      this.scene.remove(group); group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.corpses.delete(key);
    }
  }
  private updateWatch(dt: number) {
    this.updateCorpses();
    this.near = 1e9; this.watched = false;
    if (this.time > this.nextStrider && !this.hunters.length && !this.watcher && !this.onArrival()) {
      if (this.spawnStrider(70, Math.random() < 0.8)) {
        this.nextWatcher = Math.max(this.nextWatcher, this.time + 60);
        if (this.time > 420 && Math.random() < 0.4) this.spawnStrider(85, Math.random() < 0.8);
      }
    }
    if (this.time > this.nextWatcher && !this.watcher && !this.hunters.length && !this.onArrival()) { if (this.spawnWatcher()) this.nextStrider = Math.max(this.nextStrider, this.time + 60); }
    this.updateStriders(dt);
    this.updateWatcher(dt);
    this.updateSwimmers(dt);
  }
  private veil(body: THREE.Object3D, v: number) {
    if (body.userData.veil === undefined) body.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.onBeforeRender = (_r, _s, _c, _g, m) => { U.uVeil.value = body.userData.veil; (m as THREE.ShaderMaterial).uniformsNeedUpdate = true; };
      o.onAfterRender = (_r, _s, _c, _g, m) => { U.uVeil.value = 0; (m as THREE.ShaderMaterial).uniformsNeedUpdate = true; };
    });
    body.userData.veil = v;
  }
  private spawnStrider(dist = 70, patrol = false) {
    if (patrol) {
      const lane = Math.round(this.px / 92), ahead = -Math.cos(this.yaw) >= 0 ? 1 : -1;
      {
        const off = dist + 14, side = ahead, z = this.pz + ahead * off, x = this.world.X(lane, z), y = this.roofAt(x, z);
        const m = makeStrider(this.skin); m.group.position.set(x, y, z); this.scene.add(m.group); this.veil(m.group, 1);
        this.hunters.push({ kind: "strider", m, x, y, z, yaw: side > 0 ? Math.PI : 0, state: "roam", t: 75, see: 0, lx: x, lz: z - side * 12, speed: 0, said: false, bang: 0, got: 0, cool: 0, climb: 0, stoop: 0, patrol: -side, lane });
        return true;
      }
    }
    const walking = Math.hypot(this.vx, this.vz) > 1;
    if (walking) dist += 12;
    const a = this.yaw + Math.PI + (Math.random() - 0.5) * 1.6;
    const x = this.px + Math.sin(a) * dist, z = this.pz + Math.cos(a) * dist, y = this.roofAt(x, z);
    const m = makeStrider(this.skin); m.group.position.set(x, y, z); this.scene.add(m.group); this.veil(m.group, 1);
    this.hunters.push({ kind: "strider", m, x, y, z, yaw: 0, state: "roam", t: 75, see: 0, lx: x, lz: z, speed: 0, said: false, bang: 0, got: 0, cool: 0, climb: 0, stoop: 0 });
    return true;
  }
  private roofAt(x: number, z: number) {
    for (const c of this.chunks.values()) for (const l of c.lots) {
      const h = l.lot.house;
      if (!h || Math.hypot(l.x - x, l.z - z) > 9) continue;
      const u = (x - h.frame.ox) * h.frame.xx + (z - h.frame.oz) * h.frame.xz, v = (x - h.frame.ox) * h.frame.zx + (z - h.frame.oz) * h.frame.zz;
      if (u > -0.4 && u < h.plan.W + 0.4 && v > -0.4 && v < h.plan.D + 0.4) return h.frame.y + FLOOR + h.plan.storeys * 2.75 + 0.3 + h.plan.pitch * Math.min(v, h.plan.D - v);
    }
    return this.world.height(x, z);
  }
  private opening(h: House, fromX: number, fromZ: number, keep?: Opening): Opening | null {
    let best: Opening | null = null, score = 1e9;
    for (const w of h.windows) {
      const floorY = h.frame.y + FLOOR + w.f * 2.75;
      if (Math.abs(floorY - this.py) > 1.4) continue;
      const o = w.c < 0.01 ? -1 : 1, nx = o * (w.axis === "u" ? h.frame.xx : h.frame.zx), nz = o * (w.axis === "u" ? h.frame.xz : h.frame.zz);
      const u = w.axis === "u" ? w.c : w.at, v = w.axis === "u" ? w.at : w.c, x = fx(h.frame, u, v), z = fz(h.frame, u, v), cy = floorY + w.sill + w.h / 2;
      const inX = x - nx * 0.3, inZ = z - nz * 0.3;
      if (Math.hypot(this.px - x, this.pz - z) > ARM + 0.6 || !this.grid.sight(inX, cy, inZ, this.px, this.py + 1.1, this.pz)) continue;
      const k = Math.hypot(this.px - x, this.pz - z) * 3 + Math.hypot(x - fromX, z - fromZ) - (keep && keep.x === x && keep.z === z ? 30 : 0);
      if (k < score) { score = k; best = { x, z, cy, nx, nz, w: w.w, sx: x + nx * RING, sz: z + nz * RING, y: w.f ? floorY - 0.1 : this.world.height(x + nx * RING, z + nz * RING) }; }
    }
    return best;
  }
  private around(h: House, x: number, z: number, gx: number, gz: number): [number, number] {
    const f = h.frame, W = h.plan.W, D = h.plan.D;
    const local = (px: number, pz: number) => [(px - f.ox) * f.xx + (pz - f.oz) * f.xz, (px - f.ox) * f.zx + (pz - f.oz) * f.zz];
    const world = (u: number, v: number): [number, number] => [fx(f, u, v), fz(f, u, v)];
    const [u, v] = local(x, z);
    let [a, b] = local(gx, gz);
    const lo = -RING, hiU = W + RING, hiV = D + RING, inside = (p: number, q: number, m: number) => p > lo + m && p < hiU - m && q > lo + m && q < hiV - m;
    const out = (p: number, q: number): [number, number] => {
      const gaps = [p - lo, hiU - p, q - lo, hiV - q], i = gaps.indexOf(Math.min(...gaps));
      return i === 0 ? [lo, q] : i === 1 ? [hiU, q] : i === 2 ? [p, lo] : [p, hiV];
    };
    if (inside(a, b, 0.02)) [a, b] = out(a, b);
    if (inside(u, v, 0.2)) return world(...out(u, v));
    const sees = (p: number, q: number, r: number, t: number) => { for (let k = 1; k < 24; k++) if (inside(p + ((r - p) * k) / 24, q + ((t - q) * k) / 24, 0.2)) return false; return true; };
    if (sees(u, v, a, b)) return world(a, b);
    const corners = [[lo, lo], [hiU, lo], [hiU, hiV], [lo, hiV]];
    const far = corners.map(([p, q]) => (sees(p, q, a, b) ? Math.hypot(a - p, b - q) : 1e9));
    for (let pass = 0; pass < 2; pass++) corners.forEach(([p, q], i) => { for (const j of [(i + 1) % 4, (i + 3) % 4]) far[i] = Math.min(far[i], far[j] + Math.hypot(corners[j][0] - p, corners[j][1] - q)); });
    let best = corners[0], cost = 1e10;
    corners.forEach((c, i) => {
      const step = Math.hypot(c[0] - u, c[1] - v), k = step + far[i];
      if (step > 0.3 && k < cost && sees(u, v, c[0], c[1])) { cost = k; best = c; }
    });
    return world(best[0], best[1]);
  }
  private strike(h: Hunter, dt: number): StriderPose {
    const was = h.t, w = h.win;
    h.t += dt;
    const t = h.t, hit = (at: number) => was < at && t >= at;
    if (was === 0) { h.miss = Math.random() < MISS; h.slam = undefined; }
    if (w) {
      const k = Math.min(1, dt * 12);
      h.x = lerp(h.x, w.sx, k); h.z = lerp(h.z, w.sz, k); h.y = lerp(h.y, w.y, k);
    }
    h.m.group.position.set(h.x, h.y, h.z);
    const chest = new THREE.Vector3(this.px, this.py + 1.1, this.pz);
    const side = new THREE.Vector3(Math.cos(h.yaw), 0, -Math.sin(h.yaw)), ahead = new THREE.Vector3(Math.sin(h.yaw), 0, Math.cos(h.yaw));
    const mouth = w ? new THREE.Vector3(w.x, w.cy, w.z) : new THREE.Vector3(h.x, h.y + 1.7, h.z).addScaledVector(ahead, 0.8);
    const hold = (s: number) => w ? mouth.clone().addScaledVector(side, s * w.w * 0.5).addScaledVector(side, -s * 0.06).setY(w.cy - 0.25) : new THREE.Vector3(h.x, h.y, h.z).addScaledVector(side, s * 1.4).addScaledVector(ahead, 1.1);
    const cocked = (s: number) => new THREE.Vector3(h.x, h.y + 3.8, h.z).addScaledVector(side, s * 1.3).addScaledVector(ahead, w ? -0.2 : 0.3);
    if (hit(0.18)) { this.shake = Math.max(this.shake, 0.35); this.sound?.play("bang", [mouth.x, mouth.y, mouth.z], 1.4); }
    const slap = smooth(0.06, 0.2, t) ** 2;
    const tips = [1, -1].map((s) => cocked(s).lerp(hold(s), slap));
    const goals: LimbGoal[] = tips.map((tip, n) => w && slap > 0.95 ? { i: n + 1, via: tip, tip: tip.clone().addScaledVector(ahead, 0.4).addScaledVector(side, n ? 0.08 : -0.08) } : { i: n + 1, tip });
    const open = (w ? this.grid.sight(mouth.x - w.nx * 0.3, mouth.y, mouth.z - w.nz * 0.3, chest.x, chest.y, chest.z) : this.grid.sight(mouth.x, mouth.y, mouth.z, chest.x, chest.y, chest.z)) && !this.hidden;
    const far = mouth.distanceTo(chest), range = w ? ARM + 1.2 : LUNGE + 2;
    if (!h.got) {
      const k = smooth(0.15, LASH, t);
      const aim = chest.clone();
      if (h.miss) aim.addScaledVector(side, 1.1).setY(this.py + 0.2);
      const tip = h.slam?.clone() ?? mouth.clone().lerp(aim, k * Math.min(1, range / far));
      if (!open) tip.copy(mouth).addScaledVector(ahead, 0.8);
      goals.push({ i: 0, tip, via: w ? mouth : undefined });
      if (t >= LASH) {
        if (!h.miss && open && far <= range && !this.dying && !this.dead) { h.got = t; this.shake = 1; this.sound?.play("thud"); this.die("Battered", "A Strider's limb closes round you, drags you to it and beats you against the wall.", 1.7); }
        else {
          if (!h.slam) {
            h.slam = tip.clone();
            if (h.miss && open) { this.shake = 0.7; this.sound?.play("thud", [tip.x, tip.y, tip.z], 1.4); this.say("The limb slams down right beside you. Run!", 2); }
          }
          if (t >= LASH + HOLD) { h.state = "chase"; h.t = 1.5; h.cool = 1.1; h.win = undefined; h.slam = undefined; }
        }
      }
    } else {
      const e = t - h.got, drag = smooth(0, 0.3, e) * 0.9;
      const stop = w ? new THREE.Vector3(w.x - w.nx * 0.6, 0, w.z - w.nz * 0.6) : new THREE.Vector3(h.x, 0, h.z).addScaledVector(ahead, 1.5);
      if (e < 0.35) { this.px = lerp(this.px, stop.x, drag * dt * 10); this.pz = lerp(this.pz, stop.z, drag * dt * 10); }
      for (const beat of [0.3, 0.7, 1.1]) if (e - dt < beat && e >= beat) { this.shake = 1; this.pitch = beat === 0.7 ? 0.5 : -0.6; this.sound?.play("thud"); }
      const swing = e > 0.3 ? Math.abs(Math.sin((e - 0.3) * 7.85)) : 0;
      goals.push({ i: 0, tip: new THREE.Vector3(this.px, this.py + 0.9 + swing * 0.5, this.pz), via: w ? mouth.clone().setY(mouth.y + swing * 0.25) : undefined });
      this.camY = this.py + swing * 0.35;
    }
    return { rear: smooth(0, 0.12, t) * (1 - slap * 0.8), limbs: goals };
  }
  private updateStriders(dt: number) {
    for (let i = this.hunters.length - 1; i >= 0; i--) {
      const h = this.hunters[i];
      const dx = this.px - h.x, dz = this.pz - h.z, d = Math.hypot(dx, dz);
      this.near = Math.min(this.near, d);
      h.gait = (h.gait ?? 0) - dt;
      if (h.speed > 0.5 && h.gait <= 0 && d < 40) { h.gait = clamp(2 / h.speed, 0.26, 0.8); this.sound?.play("rustle", [h.x, h.y + 1, h.z], h.state === "chase" ? 1.3 : 0.9); }
      const eyeY = h.y + 2.5 - h.stoop;
      const facing = (Math.sin(h.yaw) * dx + Math.cos(h.yaw) * dz) / (d || 1);
      const lightSeen = this.torchOn && d < 34;
      const calm = h.patrol && h.state === "roam";
      const range = lightSeen ? 85 : this.crouch ? (calm ? 22 : 30) : (calm ? 42 : 65);
      const sees = !this.hidden && !this.deep && d < range && (facing > 0.15 || lightSeen || d < 8 || h.state !== "roam") && this.grid.sight(h.x, eyeY, h.z, this.px, this.headY() - 0.15, this.pz);
      if (sees) { h.lx = this.px; h.lz = this.pz; }
      if (h.state !== "reach") h.t -= dt;
      let goalX = h.lx, goalZ = h.lz, speed = 0, pose: StriderPose = {};
      h.cool -= dt;
      const home = this.house, over = this.dying || this.dead;
      if (h.state === "roam") {
        const before = h.see;
        h.see = clamp(h.see + (sees ? dt * (d < 8 ? 2 : h.patrol ? 0.5 : 0.7) : -dt * 0.5), 0, 1);
        if (before === 0 && h.see > 0) this.say("Something on long limbs has turned its eye your way. Break its line of sight.", 3);
        if (h.patrol) { if (!sees) { h.lz = h.z + h.patrol * 12; h.lx = this.world.X(h.lane!, h.lz); } }
        else if (Math.hypot(h.lx - h.x, h.lz - h.z) < 3 || h.bang <= 0) { h.bang = 7; const a = Math.random() * 6.28; h.lx = this.px + Math.cos(a) * (14 + Math.random() * 16); h.lz = this.pz + Math.sin(a) * (14 + Math.random() * 16); }
        h.bang -= dt; goalX = h.lx; goalZ = h.lz; speed = 2.6;
        if (h.y > 2 && d < 40 && Math.random() < dt * 0.35) this.sound?.play("creak", [h.x, h.y + 1, h.z]);
        if (d < 26) this.warn("Something rustles, high up, where nothing should be moving.");
        if (h.see >= 1) { h.state = "alert"; h.t = 1.9; this.sound?.play("rustle", [h.x, h.y + 1.5, h.z], 1.4); this.say("It has seen you. It is about to charge: get indoors!", 4); }
        else if (h.t <= 0) { h.state = "leave"; h.t = 8; }
      } else if (h.state === "alert") {
        speed = 0; this.watched = true;
        if (h.t <= 0) { h.state = "chase"; h.t = 3; }
      } else if (h.state === "chase") {
        speed = 8.5; this.watched = sees;
        if (sees) h.t = 1.2;
        const win = home && !this.hidden && !this.deep && (sees || d < 12) ? this.opening(home, h.x, h.z, h.win) : null;
        h.win = win ?? undefined;
        if (win) { goalX = win.sx; goalZ = win.sz; h.t = 1.2; }
        const there = win ? Math.hypot(win.sx - h.x, win.sz - h.z) < 1.8 && Math.abs(h.y - win.y) < 2.5 : !home && sees && d < LUNGE;
        if (there && h.cool <= 0 && !over) {
          h.state = "reach"; h.t = 0; h.got = 0;
          this.sound?.play("creak", [h.x, h.y + 1.5, h.z], 1.3);
          this.say(win ? "It is at the window. Get away from that side of the room!" : "The limbs draw back to strike. Move!", 3);
        }
        else if (h.t <= 0 || this.hidden || this.deep) { h.state = "search"; h.t = 10; h.bang = 1.5; this.say("It has lost sight of you. Stay where you are.", 4); }
      } else if (h.state === "reach") {
        this.watched = true;
        pose = this.strike(h, dt);
      } else if (h.state === "search") {
        h.bang -= dt;
        speed = Math.hypot(h.lx - h.x, h.lz - h.z) > 4.5 ? 4 : 0;
        if (h.bang <= 0 && d < 30) { h.bang = 1.6 + Math.random() * 2; this.sound?.play(Math.random() < 0.5 ? "bang" : "creak", [h.x, h.y + 1.5, h.z]); }
        if (!speed) h.yaw += dt * 1.1;
        if (sees) { h.state = "chase"; h.t = 1.2; this.say("It has found you again!", 2); }
        else if (h.t <= 0) { h.state = "leave"; h.t = 9; }
      } else {
        goalX = h.x * 2 - this.px; goalZ = h.z * 2 - this.pz; speed = 6;
        if (h.t <= 0 || d > 90) h.going = true;
        if (h.going && h.m.group.userData.veil >= 1) {
          this.scene.remove(h.m.group); h.m.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
          this.hunters.splice(i, 1); this.nextStrider = this.time + 28 + Math.random() * 40;
          continue;
        }
      }
      let face = h.yaw;
      const atWindow = h.state === "reach" && h.win;
      if (h.state !== "reach") {
        const [tx, tz] = home ? this.around(home, h.x, h.z, goalX, goalZ) : [goalX, goalZ];
        const gx = tx - h.x, gz = tz - h.z, g = Math.hypot(gx, gz), arrive = home && h.state === "chase" ? 0.15 : 1.6;
        if (speed && g > arrive) {
          const step = Math.min(speed * dt, g), nx = h.x + (gx / g) * step, nz = h.z + (gz / g) * step;
          face = Math.atan2(gx, gz);
          if (this.roofAt(nx, nz) - h.y < 1.2) { h.x = nx; h.z = nz; h.climb = 0; } else h.climb = this.roofAt(nx, nz);
        } else {
          speed = 0; h.climb = 0;
          if (h.state === "chase" && home) face = Math.atan2(dx, dz);
          else if (h.state !== "search" && h.state !== "roam") face = Math.atan2(dx, dz);
        }
      } else face = atWindow ? Math.atan2(-h.win!.nx, -h.win!.nz) : Math.atan2(dx, dz);
      h.yaw += Math.atan2(Math.sin(face - h.yaw), Math.cos(face - h.yaw)) * Math.min(1, dt * 9);
      h.speed = speed;
      const perch = home && (h.state === "chase" || atWindow) ? h.win : undefined;
      const near = perch && Math.hypot(perch.sx - h.x, perch.sz - h.z) < 0.6;
      const ground = near ? perch!.y : h.climb || this.roofAt(h.x, h.z);
      const climbRate = h.state === "chase" || atWindow ? 14 : 5;
      h.y += clamp(ground - h.y, -climbRate * dt, climbRate * dt);
      const cling = near && perch!.y > this.world.height(h.x, h.z) + 0.5;
      pose.surface = (x, z) => this.roofAt(x, z);
      h.stoop += ((atWindow || (perch && Math.hypot(perch.sx - h.x, perch.sz - h.z) < 2.5) ? 1 : 0) - h.stoop) * Math.min(1, dt * 4);
      pose.stoop = h.stoop;
      if (cling || h.climb) pose.wall = cling ? 1.5 : 1.1;
      h.m.group.position.set(h.x, h.y, h.z); h.m.group.rotation.y = h.yaw;
      if (h.state !== "leave") h.going = false;
      this.veil(h.m.group, clamp(h.m.group.userData.veil + (h.going ? dt / 5 : -dt / 7), 0, 1));
      h.m.update(U.uTime.value, speed, pose);
    }
  }

  private spawnWatcher(dist = 95) {
    const lane = Math.round(this.px / 92), ahead = -Math.cos(this.yaw) >= 0 ? 1 : -1;
    const z = this.pz + ahead * dist;
    const x = this.world.X(lane, z);
    const m = makeWatcher(this.skin); this.scene.add(m.group); this.veil(m.group, 1);
    const beam = new WatcherBeam(this.art.glow); this.scene.add(beam.group);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.art.glow, color: 0xbfe4ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(3.4); this.scene.add(glow);
    this.watcher = { m, x, z, y: this.world.height(x, z) + 10, dir: Math.sign(this.pz - z) || 1, t: 140, lock: 0, glow, beam, aim: new THREE.Vector3(0, -1, 0), lane, path: 0 };
    return true;
  }
  private updateWatcher(dt: number) {
    const w = this.watcher;
    if (!w) { U.uBeam.value = 0; return; }
    w.t -= dt; w.path += dt;
    const leaving = w.t <= 0 && Math.hypot(this.px - w.x, this.pz - w.z) > 55;
    this.veil(w.m.group, clamp(w.m.group.userData.veil + (leaving ? dt / 6 : -dt / 9), 0, 1));
    const shown = 1 - w.m.group.userData.veil;
    const dx = this.px - w.x, dz = this.pz - w.z, flat = Math.hypot(dx, dz);
    this.near = Math.min(this.near, flat);
    const d = w.m.group;
    d.position.set(w.x, (w.y += ((this.house && flat < 30 ? this.py + 2.6 : this.world.height(w.x, w.z) + 10) - w.y) * Math.min(1, dt))  + Math.sin(w.path * 0.5) * 0.35, w.z);
    const eye = d.position;
    const head = new THREE.Vector3(this.px, this.headY() - 0.1, this.pz);
    const to = head.clone().sub(eye), range = to.length();
    to.normalize();
    const yaw = (w.dir > 0 ? 0 : Math.PI) + Math.sin(w.path * 0.42) * 1.5;
    const sweep = new THREE.Vector3(Math.sin(yaw), -0.45 - Math.sin(w.path * 0.9) * 0.17, Math.cos(yaw)).normalize();
    const half = 0.3 - 0.23 * Math.min(1, w.lock / 1.5);
    const clear = (x: number, y: number, z: number) => !this.hidden && !this.deep && this.grid.sight(eye.x, eye.y, eye.z, x, y, z);
    const vis = [0.1, -0.7, -1.45].map((o) => clear(this.px, head.y + o, this.pz));
    const sx = -dz / (flat || 1) * 0.22, sz = dx / (flat || 1) * 0.22;
    const atGlass = !!this.house && !this.crouch && [-1, 0, 1].some((k) => clear(this.px + sx * k, head.y + 0.1, this.pz + sz * k));
    const inBeam = (range < 46 && w.aim.angleTo(to) < 0.31 && vis.some(Boolean)) || (atGlass && range < 32 && w.aim.angleTo(to) < 0.7);
    if (w.lock > 0 || inBeam) {
      const seen = atGlass ? 3 : vis.filter(Boolean).length;
      if (seen && range < 50) {
        this.watched = true;
        if (w.lock === 0) this.say("You are being watched. Get out of the light.", 3);
        w.lock += dt * (seen === 3 ? 1 : 0.35);
        if (seen === 3) this.warn("The light is narrowing on you. Get something solid between you and it!", 3);
        else this.warn("Part of you is behind cover. It cannot take you like that.", 3);
        if (seen < 3) w.lock = Math.min(w.lock, 1.3);
        w.aim.lerp(to, Math.min(1, dt * 6)).normalize();
        if (w.lock >= 1.5 && seen === 3) { this.startStare(); }
      } else w.lock = Math.max(0, w.lock - dt * 1.6);
    } else w.aim.lerp(sweep, Math.min(1, dt * 1.8)).normalize();
    if (w.lock <= 0.01) {
      const done = w.t <= 0;
      if (done) w.dir = Math.sign(w.z - this.pz) || 1;
      w.z += w.dir * (done ? 4 : 1.3) * dt;
      w.x = lerp(w.x, this.world.X(w.lane, w.z), Math.min(1, dt));
      if (!done && (w.z - this.pz) * w.dir > 90) w.dir *= -1;
    }
    w.m.update(U.uTime.value);
    d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), w.aim);
    const pupil = eye.clone().addScaledVector(w.aim, w.m.radius * 1.1);
    w.glow.position.copy(pupil);
    const front = w.aim.dot(this.camera.position.clone().sub(eye).normalize());
    w.glow.material.opacity = (0.25 + 0.75 * clamp(front, 0, 1)) * shown * shown; w.glow.scale.setScalar(1.4 + w.lock * 1.6);
    const end = pupil.clone();
    let len = 0;
    while (len < 42) {
      const next = pupil.clone().addScaledVector(w.aim, len + 1.5);
      if (next.y < this.world.height(next.x, next.z) || !this.grid.sight(end.x, end.y, end.z, next.x, next.y, next.z)) break;
      end.copy(next); len += 1.5;
    }
    w.beam.update(pupil, w.aim, Math.max(2, len), half, Math.min(1, w.lock / 1.5), U.uTime.value, len < 42);
    U.uBeamPos.value.copy(pupil); U.uBeamDir.value.copy(w.aim); U.uBeamCos.value = Math.cos(half); U.uBeam.value = (1.2 + w.lock * 2) * shown;
    w.beam.group.visible = shown > 0.6;
    if (flat < 60) this.warn("A pale light is sweeping the walls. Something huge is floating over the street, and it makes no sound.", 5);
    if (leaving && shown <= 0) this.removeWatcher();
  }
  private startStare() {
    const w = this.watcher;
    if (!w || this.dying || this.dead) return;
    this.die("Watched", "The light closes on you and stays. Black spreads over everything you can see.", STARE);
    const el = document.createElement("canvas"); el.width = 480; el.height = 270;
    el.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
    this.renderer.domElement.after(el);
    const blots = Array.from({ length: 230 }, (_, i) => {
      const q = i / 230, a = Math.random() * 6.283, rim = q < 0.6 ? 1.15 - q * 0.9 - Math.random() * 0.25 : Math.random();
      return { x: 240 + Math.cos(a) * rim * 250, y: 135 + Math.sin(a) * rim * 145, r: 3 + q * q * 34 + Math.random() * 6, at: 0.7 + q * 3.1 };
    });
    this.feed = { el, g: el.getContext("2d")!, t: 0, blots };
  }
  private stare(dt: number) {
    const f = this.feed, w = this.watcher;
    if (!f || !w) return;
    f.t += dt;
    const d = w.m.group, head = new THREE.Vector3(this.px, this.headY() - 0.25, this.pz);
    const look = head.clone().sub(d.position), range = look.length();
    look.normalize(); w.aim.copy(look);
    d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), look);
    w.m.update(U.uTime.value);
    const pupil = d.position.clone().addScaledVector(look, w.m.radius * 1.1);
    w.glow.position.copy(pupil); w.glow.scale.setScalar(3); w.glow.material.opacity = 1;
    w.beam.update(pupil, look, Math.max(2, range - 1), 0.07, 1, U.uTime.value, false);
    U.uBeamPos.value.copy(pupil); U.uBeamDir.value.copy(look); U.uBeamCos.value = Math.cos(0.09); U.uBeam.value = 4;
    const to = d.position.clone().sub(this.camera.position), turn = Math.min(1, dt * 4);
    const yaw = Math.atan2(-to.x, -to.z);
    this.yaw += Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * turn;
    this.pitch += (Math.atan2(to.y, Math.hypot(to.x, to.z)) - this.pitch) * turn;
    const clean = smooth(0.1, 1.2, f.t);
    this.renderer.domElement.style.filter = `contrast(${1 + clean * 0.18}) brightness(${1 + clean * 0.2}) saturate(${1 + clean * 0.2})`;
    const g = f.g;
    g.fillStyle = "#000";
    for (const b of f.blots) {
      const age = f.t - b.at;
      if (age < 0 || age > 0.5) continue;
      const r = b.r * (0.35 + age * 1.3);
      for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(b.x + (Math.random() - 0.5) * r * 1.8, b.y + (Math.random() - 0.5) * r * 1.8, r * (0.15 + Math.random() * 0.45), 0, 6.283); g.fill(); }
    }
    if (f.t > 3.7) { g.globalAlpha = smooth(3.7, STARE - 0.1, f.t) * 0.5; g.fillRect(0, 0, 480, 270); g.globalAlpha = 1; }
  }
  private endStare() {
    this.feed?.el.remove(); this.feed = null;
    this.renderer.domElement.style.filter = "";
  }
  private removeWatcher() {
    const w = this.watcher;
    if (!w) return;
    this.scene.remove(w.m.group, w.glow, w.beam.group);
    w.m.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    w.glow.material.dispose(); w.beam.dispose();
    this.watcher = null; U.uBeam.value = 0; this.nextWatcher = this.time + 90 + Math.random() * 80;
  }

  private updateSwimmers(dt: number) {
    if (this.time > WATCH_AFTER && this.wets.length === 0 && !this.onArrival()) {
      const sites: { key: string; x: number; y: number; z: number }[] = [];
      const ccx = Math.floor(this.px / CH), ccz = Math.floor(this.pz / CH);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const c = this.chunks.get(ccx + a + "," + (ccz + b));
        if (!c?.group) continue;
        for (const p of this.world.chunk(c.cx, c.cz).puddles) if (!p.thin && hash01(this.seed, Math.round(p.x), Math.round(p.z), 9) < 0.11) sites.push({ key: "p" + Math.round(p.x) + Math.round(p.z), x: p.x, y: 0.02, z: p.z });
        for (const t of c.mesh!.tubs) if (hash01(this.seed, Math.round(t.x), Math.round(t.z), 9) < 0.14) sites.push({ key: "t" + t.from, x: t.x, y: t.y, z: t.z });
      }
      for (const s of sites) {
        const d = Math.hypot(s.x - this.px, s.z - this.pz);
        if (d > 7 || (this.wetCool.get(s.key) ?? 0) > this.time) continue;
        this.wetCool.set(s.key, this.time + 150);
        const n = 1 + Math.floor(hash01(this.seed, Math.floor(this.time / 60), s.x | 0) * 3);
        for (let i = 0; i < n; i++) {
          const m = makeSwimmer(this.skin); this.scene.add(m.group);
          const x = s.x + (i - (n - 1) / 2) * 0.55, z = s.z + (i % 2) * 0.4;
          m.group.position.set(x, s.y - 0.5, z);
          this.wets.push({ m, x, y: s.y, z, yaw: 0, state: "stir", t: 2.6 + i * 0.7, indoorsT: 0, site: s.key });
        }
        this.sound?.play("gurgle", [s.x, s.y, s.z]);
        this.warn("Rings spread across still water, and nothing is dripping into it.", 4);
        break;
      }
    }
    for (let i = this.wets.length - 1; i >= 0; i--) {
      const w = this.wets[i];
      const dx = this.px - w.x, dz = this.pz - w.z, d = Math.hypot(dx, dz);
      this.near = Math.min(this.near, d);
      w.t -= dt;
      let moving = false;
      if (w.state === "stir") {
        if (Math.random() < dt * 1.2) this.sound?.play("plop", [w.x, w.y, w.z]);
        if (w.t <= 0) { w.state = "crawl"; w.t = 40; this.sound?.play("splash", [w.x, w.y, w.z]); }
      } else if (w.state === "flee") {
        const to = w.path![0], ex = to.x - w.x, ez = to.z - w.z, e = Math.hypot(ex, ez), step = 2.8 * dt;
        if (e > 0.01) w.yaw = Math.atan2(ex, ez);
        if (e <= step) { w.x = to.x; w.z = to.z; w.y = to.y; w.path!.shift(); }
        else { w.x += (ex / e) * step; w.z += (ez / e) * step; w.y += clamp(to.y - w.y, -dt * 3, dt * 3); }
        moving = true;
        for (const st of this.doors.values()) if (Math.abs(st.d.y - w.y) < 1 && Math.hypot(st.d.hx + st.d.ax * st.d.w / 2 - w.x, st.d.hz + st.d.az * st.d.w / 2 - w.z) < 1.3) st.want = 1;
        if (!w.path!.length) {
          if (!this.hunters.length) { this.spawnStrider(34); const h = this.hunters[0]; if (h) { h.lx = this.px; h.lz = this.pz; h.state = "search"; h.t = 18; } }
          this.removeWet(i); continue;
        }
      } else if (w.state === "crawl") {
        const sees = !this.hidden && d < 16 && this.grid.sight(w.x, w.y + 0.35, w.z, this.px, this.py + 0.8, this.pz);
        const home = this.houseOf(w.x, w.z);
        if (home) {
          if (sees && this.house === home) {
            w.yaw = Math.atan2(dx, dz); w.indoorsT += dt;
            if (w.indoorsT > 0.6) {
              const path = this.wayOut(home, w.x, w.y, w.z);
              if (path) { w.state = "flee"; w.path = path; this.sound?.play("splash", [w.x, w.y, w.z]); this.say("The small one turns and scuttles for the door. It is going to fetch something. Move!", 5); }
              else w.indoorsT = 0;
            }
          }
        } else if (sees) {
          const nx = w.x + (dx / (d || 1)) * 1.05 * dt, nz = w.z + (dz / (d || 1)) * 1.05 * dt;
          const fl = this.grid.floor(nx, nz, w.y, this.world.height(nx, nz)).y;
          if (!this.grid.blocked(nx, fl - 0.3, nz, 0.9, 0.2)) { w.x = nx; w.z = nz; w.y = fl; moving = true; }
          w.yaw = Math.atan2(dx, dz);
          if (d < 0.6 && Math.abs(w.y - this.py) < 1 && !this.wets.some((q) => q.state === "latch")) { w.state = "latch"; w.t = 5; this.shaken = 0; this.sound?.play("splash"); this.say("It has your leg and it is dragging you down! Jump (Space) to shake it off!", 5); }
        }
        if (w.state === "crawl" && (w.t <= 0 || d > 28)) { this.removeWet(i); continue; }
      } else {
        this.watched = true; w.x = this.px - Math.sin(this.yaw) * 0.45; w.z = this.pz - Math.cos(this.yaw) * 0.45; w.y = this.py; moving = true;
        if (this.shaken >= 3) { w.state = "crawl"; w.t = 2; this.hurt = true; w.x -= Math.sin(this.yaw) * 1.6; w.z -= Math.cos(this.yaw) * 1.6; this.say("You kick it loose. Your leg is welted; a bandage would help.", 4); }
        else if (w.t <= 0) this.die("Drowned", "The Swimmer drags you down into a hand's depth of water and holds you there.", 1.3);
      }
      const rise = w.state === "stir" ? -0.45 + Math.max(0, 1 - w.t / 2.6) * 0.3 : 0;
      w.m.group.position.set(w.x, w.y + rise, w.z); w.m.group.rotation.y = w.yaw;
      w.m.update(U.uTime.value * (w.state === "flee" ? 2.2 : 1), moving);
    }
  }

  private removeWet(i: number) {
    const g = this.wets[i].m.group; this.scene.remove(g); g.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.wets.splice(i, 1);
  }

  private houseOf(x: number, z: number): House | null {
    for (const c of this.chunks.values()) for (const l of c.lots) {
      const h = l.lot.house;
      if (!h) continue;
      const f = h.frame, u = (x - f.ox) * f.xx + (z - f.oz) * f.xz, v = (x - f.ox) * f.zx + (z - f.oz) * f.zz;
      if (u > 0 && u < h.plan.W && v > 0 && v < h.plan.D) return h;
    }
    return null;
  }

  private wayOut(h: House, x: number, y: number, z: number): THREE.Vector3[] | null {
    const f = h.frame, G = 0.2, R = 0.16, out = -(h.setback + 2);
    const doors = [...this.doors.values()];
    for (const st of doors) this.grid.remove("door:" + st.d.id);
    const V = (px: number, pz: number) => (px - f.ox) * f.zx + (pz - f.oz) * f.zz;
    const floor = (px: number, pz: number, py: number) => this.grid.floor(px, pz, py, this.world.height(px, pz)).y;
    const free = (px: number, pz: number, py: number) => !this.grid.blocked(px, py - 0.25, pz, 0.85, R);
    const key = (p: THREE.Vector3) => Math.round(p.x / G) + "," + Math.round(p.z / G) + "," + Math.round(p.y / 0.6);
    const queue: THREE.Vector3[] = [], from: number[] = [], seen = new Set<string>();
    const add = (p: THREE.Vector3, parent: number) => { const k = key(p); if (!seen.has(k)) { seen.add(k); queue.push(p); from.push(parent); } };
    for (let r = 0.3; r <= 1.4 && !queue.length; r += 0.2) for (let a = 0; a < 16; a++) {
      const px = x + Math.cos(a * Math.PI / 8) * r, pz = z + Math.sin(a * Math.PI / 8) * r, py = floor(px, pz, y - 0.4);
      if (free(px, pz, py) && this.grid.sight(x, py + 1.4, z, px, py + 1.4, pz)) add(new THREE.Vector3(px, py, pz), -1);
    }
    let end = -1;
    for (let q = 0; q < queue.length && q < 24000; q++) {
      const p = queue[q];
      if (V(p.x, p.z) < out) { end = q; break; }
      for (const [ax, az] of [[G, 0], [-G, 0], [0, G], [0, -G]]) {
        const px = p.x + ax, pz = p.z + az;
        const u = (px - f.ox) * f.xx + (pz - f.oz) * f.xz, v = V(px, pz);
        if (u < -5 || u > h.plan.W + 5 || v < out - 1 || v > h.plan.D + 1) continue;
        const py = floor(px, pz, p.y);
        if (p.y - py > 0.5 || !free(px, pz, py)) continue;
        add(new THREE.Vector3(px, py, pz), q);
      }
    }
    for (const st of doors) this.doorSolid(st);
    if (end < 0) return null;
    const path: THREE.Vector3[] = [];
    for (let q = end; q >= 0; q = from[q]) path.push(queue[q]);
    return path.reverse();
  }

  private startMangled() {
    const dir = -Math.cos(this.yaw) >= 0 ? 1 : -1, lane = Math.round(this.px / 92);
    const m = makeMangled(); this.scene.add(m.group); m.group.visible = false; m.arm(null, 0, 0);
    this.mangled = { m, t: 0, x: 0, z: 0, voices: 34, grab: 0, dir, lane, dist: 300, pz: this.pz };
    this.walkMangled(0);
  }
  private walkMangled(dt: number) {
    const m = this.mangled!;
    if (m.t < 55) m.dist = lerp(300, 75, smooth(6, 55, m.t));
    else if (m.t < 88) { m.dist -= dt * 0.35; }
    else m.dist += dt * 7 * smooth(88, 94, m.t);
    if (m.t < 45) m.pz = this.pz;
    m.z = m.pz + m.dir * m.dist; m.x = this.world.X(m.lane, m.z);
    m.m.group.position.set(m.x, 0, m.z);
    m.m.group.rotation.y = (m.dir > 0 ? Math.PI : 0) + (m.t > 88 ? Math.PI * smooth(88, 98, m.t) : 0);
  }
  private stepMangled(dt: number) {
    const m = this.mangled!;
    const shown = smooth(12, 34, m.t) * (1 - smooth(104, 124, m.t));
    if (m.m.update(U.uTime.value, dt, shown, (x, z) => this.world.height(x, z)) && shown > 0.2) {
      const near = clamp(1 - Math.hypot(this.px - m.x, this.pz - m.z) / 200, 0.1, 1);
      this.shake = Math.max(this.shake, near * 0.7); this.sound?.play("thud", [m.x, 0, m.z], 1 + near * 2);
    }
  }
  private updateMangled(dt: number) {
    if (!this.mangled) {
      if (this.time > this.mangledAt && !this.onArrival() && !this.watcher) { this.startMangled(); }
      return;
    }
    const m = this.mangled, was = m.t;
    m.t += dt;
    const passed = (s: number) => was < s && m.t >= s;
    if (passed(1)) this.say("The crickets have all stopped.", 4);
    if (passed(7)) this.say("The air turns sharply cold. You can see your breath.", 5);
    if (passed(14)) this.say("Far down the street something is walking, taller than the clouds. Get indoors.", 6);
    if (m.t > m.voices && m.t < 100) { m.voices = m.t + 4 + Math.random() * 4; this.sound?.play("mangled", [m.x, 20, m.z], 2.4); }
    this.walkMangled(dt); this.stepMangled(dt);
    const hunting = m.t > 45 && m.t < 92;
    if (hunting && !this.house && !this.hidden) {
      const before = m.grab;
      m.grab += dt;
      if (before < 2 && m.grab >= 2) { this.say("Something long is reaching down out of the cloud. Get inside!", 5); this.sound?.play("mangled", [this.px, 8, this.pz], 2); }
      if (m.grab > 7.5) this.startFling();
    } else m.grab = Math.max(0, m.grab - dt * 2);
    m.m.arm(m.grab > 2 ? this.reachTip(clamp((m.grab - 2) / 5.5, 0, 1)) : null, 0, U.uTime.value);
    if (passed(100)) this.say("It is wandering off. The fog is lifting.", 4);
    if (m.t > 125) { this.crater(m.x, m.pz + m.dir * 62); this.endMangled(); this.mangledAt = this.time + 420 + Math.random() * 300; }
  }
  private reachTip(k: number) {
    const m = this.mangled!, high = new THREE.Vector3(lerp(m.x, this.px, 0.5), 34 * MANGLED_SIZE, lerp(m.z, this.pz, 0.5));
    return high.lerp(new THREE.Vector3(this.px - Math.sin(this.yaw) * 2.2, this.py + 2, this.pz - Math.cos(this.yaw) * 2.2), k * k);
  }
  private startFling() {
    const m = this.mangled;
    if (!m || this.dying || this.dead) return;
    this.die("Thrown", "It has you.", 8);
    const from = new THREE.Vector3(this.px, this.headY(), this.pz);
    const high = new THREE.Vector3(lerp(this.px, m.x, 0.4), 46, lerp(this.pz, m.z, 0.4));
    const away = new THREE.Vector3(this.px - m.x, 0, this.pz - m.z).normalize();
    const land = new THREE.Vector3(this.px + away.x * 12, 0, this.pz + away.z * 12); land.y = this.roofAt(land.x, land.z) + 1.3;
    this.fling = { t: 0, from, high, land, black: null };
    this.sound?.play("mangled", [this.px, 4, this.pz], 3);
  }
  private stepFling(dt: number) {
    const f = this.fling, m = this.mangled;
    if (!f || !m) return;
    f.t += dt; m.t = Math.min(m.t + dt, 90);
    this.stepMangled(dt);
    const t = f.t, cam = this.camera, p = new THREE.Vector3();
    const toward = (v: THREE.Vector3) => Math.atan2(-(v.x - p.x), -(v.z - p.z));
    const body = new THREE.Vector3(m.x, 38 * MANGLED_SIZE, m.z);
    let pitch = 0, yaw = 0, roll = 0;
    if (t < 4.4) {
      const up = smooth(1.1, 3.7, t), back = smooth(3.7, 4.4, t);
      p.lerpVectors(f.from, f.high, up * up * (3 - 2 * up));
      p.addScaledVector(new THREE.Vector3().subVectors(f.high, body).setY(0).normalize(), -back * 6); p.y += back * 5;
      yaw = toward(body) + Math.sin(t * 5) * 0.12;
      pitch = Math.atan2(body.y - p.y, Math.hypot(body.x - p.x, body.z - p.z)) * (1 - 0.3 * up) - up * (1 - back) * 0.25 + Math.sin(t * 7) * 0.08;
      roll = Math.sin(t * 3.3) * 0.25 * up;
      this.shake = Math.max(this.shake, t < 1.1 ? 1 : 0.5);
      const grabbed = smooth(0.1, 1.0, t);
      const hold = p.clone().add(new THREE.Vector3(0, -0.55, 0));
      m.m.arm(this.reachTip(1).lerp(hold, grabbed), grabbed, U.uTime.value);
    } else {
      const k = clamp((t - 4.4) / 2.6, 0, 1), start = f.high.clone().addScaledVector(new THREE.Vector3().subVectors(f.high, body).setY(0).normalize(), -6).setY(f.high.y + 5);
      p.lerpVectors(start, f.land, k);
      p.y = lerp(start.y, f.land.y, k * k) + Math.sin(k * Math.PI) * 9;
      const spin = t - 4.4, settle = smooth(0.62, 0.85, k);
      yaw = toward(body) + spin * 7.5; pitch = spin * 10.5; roll = spin * 8.5;
      const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
      yaw = toward(f.land) + wrap(yaw - toward(f.land)) * (1 - settle);
      pitch = lerp(wrap(pitch), -1.45, settle); roll = wrap(roll) * (1 - settle);
      this.shake = 1;
      m.m.arm(t < 5.2 ? f.high.clone().lerp(body, smooth(4.4, 5.2, t)) : null, 0, U.uTime.value);
      if (k >= 1 && !f.black) {
        f.black = document.createElement("div");
        f.black.style.cssText = "position:absolute;inset:0;background:#000;pointer-events:none";
        cam.getWorldPosition(new THREE.Vector3()); this.renderer.domElement.after(f.black);
        this.msg = ""; this.msgT = 0; this.sound?.play("thud", null, 3);
      }
    }
    this.clearAir = smooth(1, 3, t);
    const j = this.shake * 0.06;
    cam.position.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, (Math.random() - 0.5) * j));
    cam.rotation.set(pitch, yaw, roll);
    cam.updateMatrixWorld();
    U.uTorch.value = 0;
  }
  private endFling() { this.fling?.black?.remove(); this.fling = null; this.clearAir = 0; }
  private drawStorm(dt: number) {
    const m = this.mangled;
    if (!m) return;
    const amount = smooth(8, 30, m.t) * (1 - smooth(102, 124, m.t)) * (1 - this.clearAir * 0.82) * (this.house ? 0.35 : 1);
    this.storm ??= new Storm();
    const core = new THREE.Vector3(m.x, 0, m.z);
    if (this.storm.render(this.renderer, this.scene, this.camera, core, U.uTime.value, amount, dt)) this.sound?.play("bang", [lerp(this.px, m.x, 0.3), 30, lerp(this.pz, m.z, 0.3)], 2.5);
  }
  private endMangled() {
    const m = this.mangled;
    if (!m) return;
    this.scene.remove(m.m.group); m.m.dispose(); this.mangled = null;
  }
  private crater(x: number, z: number) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const hole = this.skin(new THREE.CircleGeometry(2.3, 30).rotateX(-Math.PI / 2), 0x020202); hole.position.y = 0.075; g.add(hole);
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * 6.283, r = 2.3 + Math.random() * 0.8, s = 0.14 + Math.random() * 0.4;
      const b = this.skin(new THREE.DodecahedronGeometry(s, 0), 0x1c1e1e); b.position.set(Math.cos(a) * r, s * 0.25, Math.sin(a) * r); b.rotation.set(Math.random() * 3, Math.random() * 3, 0); b.scale.y = 0.55; g.add(b);
    }
    this.scene.add(g); this.craters.push(g);
    if (this.craters.length > 4) { const old = this.craters.shift()!; this.scene.remove(old); old.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
  }

  private clearEntities() {
    this.endStare(); this.endFling();
    this.removeWatcher(); this.endMangled();
    for (const h of this.hunters) { this.scene.remove(h.m.group); h.m.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
    for (const w of this.wets) { this.scene.remove(w.m.group); w.m.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
    this.hunters = []; this.wets = []; this.near = 1e9; this.watched = false;
  }
  teleport(x: number, z: number, yaw = this.yaw) {
    this.hidden = null; this.leaving = null; this.rearm = 0; this.vx = this.vz = 0; this.yaw = yaw; this.pitch = 0.03;
    for (const [cx, cz] of [[Math.floor(x / CH), Math.floor(z / CH)], [Math.floor(x / CH) - 1, Math.floor(z / CH)], [Math.floor(x / CH), Math.floor(z / CH) + 1], [Math.floor(x / CH), Math.floor(z / CH) - 1], [Math.floor(x / CH) + 1, Math.floor(z / CH)]]) while (!this.advance(cx, cz));
    for (let r = 0; r < 6; r += 0.35) for (let a = 0; a < 6.28; a += 0.5) {
      const nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r, y = this.grid.floor(nx, nz, this.world.height(nx, nz) + 0.4, this.world.height(nx, nz)).y;
      if (!this.grid.blocked(nx, y, nz, 1.75, RADIUS + 0.05)) { this.px = nx; this.pz = nz; this.py = this.camY = y; this.lampTimer = 0; return; }
    }
    this.px = this.world.X(Math.round(x / 92), z); this.pz = z; this.py = this.camY = 0; this.lampTimer = 0;
  }
  findLot(type: Lot["type"]): Lot | null {
    for (let r = 0; r < 40; r++) for (let i = -r; i <= r; i++) for (let k = -r * 3 - 3; k <= r * 3 + 3; k++) for (const s of [-1, 1]) {
      if (Math.max(Math.abs(i), Math.ceil(Math.abs(k) / 3)) !== r) continue;
      const l = this.world.lot(i, k, s);
      if (l?.type === type) return l;
    }
    return null;
  }
  devGoto(n: number) {
    const w = this.world;
    const house = (type: Lot["type"]) => {
      const h = this.findLot(type)?.house;
      if (!h) return;
      const d = h.plan.doors[0];
      this.teleport(fx(h.frame, d.at, -4.5), fz(h.frame, d.at, -4.5), Math.atan2(-h.frame.zx, -h.frame.zz));
    };
    if (n === 1) { this.teleport(w.X(0, 0), 0, Math.PI); this.say("1 · Teal lane (arrival)"); }
    const lamp = (i: number, z0: number, back: number, turn: number) => {
      let best: Lamp | null = null;
      for (let cz = Math.floor((z0 - 100) / CH); cz <= Math.floor((z0 + 100) / CH); cz++) for (const cx of [Math.floor(w.X(i, z0) / CH) - 1, Math.floor(w.X(i, z0) / CH), Math.floor(w.X(i, z0) / CH) + 1])
        for (const l of w.chunk(cx, cz).lamps) if (l.state === 1 && l.key.startsWith(`l${i},`) && (!best || Math.abs(l.z - z0) < Math.abs(best.z - z0))) best = l;
      const z = best ? best.z - back : z0;
      this.teleport(w.X(i, z), z, turn);
    };
    if (n === 2) { lamp(0, 225, 17, Math.PI); this.say("2 · Amber fog"); }
    if (n === 3) { lamp(-2, 8, 17, Math.PI); this.say("3 · White lamps in the woods"); }
    if (n === 4) { lamp(2, 40, 15, Math.PI); this.say("4 · Houses in the mist"); }
    if (n === 5) { const e = w.exits.find((q) => q.to === 283)!; this.teleport(e.x + 9, e.z - 1, Math.PI / 2 - 0.1); this.say("5 · Playground"); }
    if (n === 6) { const e = w.exits.find((q) => q.to === 113)!; this.teleport(e.x + 140, e.z + 1.5, Math.PI / 2); this.say("6 · Power-line corridor"); }
    if (n === 7) { const e = w.exits.find((q) => q.to === 10)!; this.teleport(e.x - 21, e.z, -Math.PI / 2); this.say("7 · Walkway into the fields"); }
    if (n === 8) { house("hill"); this.say("8 · Lone house up the gravel drive"); }
    if (n === 9) {
      const h = this.findLot("clipped")?.house;
      if (h) { const x = fx(h.frame, h.plan.W + 7, -4), z = fz(h.frame, h.plan.W + 7, -4); this.teleport(x, z, Math.atan2(-(fx(h.frame, h.plan.W - 1, 3) - x), -(fz(h.frame, h.plan.W - 1, 3) - z))); }
      this.say("9 · Clipped houses");
    }
    if (n === 0) { if (this.mangled) this.endMangled(); else this.startMangled(); }
  }
  summon(what: "strider" | "watcher", dist?: number) {
    if (what === "strider") this.spawnStrider(dist); else { this.removeWatcher(); this.spawnWatcher(dist); }
  }
  private devSpawn(k: string) {
    if (k === "KeyO") {
      if (!this.mangled) this.startMangled();
      const m = this.mangled!; m.t = 55; m.dist = 75; m.pz = this.pz; this.walkMangled(0); this.stepMangled(0); this.startFling();
    } else { this.clearEntities(); this.nextStrider = this.time + 300; this.nextWatcher = this.time + 300; this.say("Dev: entities cleared.", 2); }
  }
  respawn() {
    this.clearEntities(); this.dead = ""; this.dying = null; this.sanity = 1; this.stamina = 1; this.tired = false; this.hurt = false; this.msg = "";
    this.time = Math.min(this.time, 60); this.nextStrider = FIRST_STRIDER; this.nextWatcher = FIRST_WATCHER; this.mangledAt = Math.max(this.mangledAt, MANGLED_AFTER);
    this.teleport(this.world.X(0, 0), 0, Math.PI);
    this.cb.onHud(this.hud());
  }
  private hud(): HudState {
    const mm = `${Math.floor(this.time / 60)}:${String(Math.floor(this.time % 60)).padStart(2, "0")}`;
    const info2 = this.renderer?.info.render;
    return {
      msg: this.msg, prompt: this.prompt, stamina: this.stamina, sanity: this.sanity, torch: this.torch,
      items: hudItems(this.items), dev: this.devMode, dead: this.dead,
      status: `${DISTRICTS[districtAt(this.px, this.pz, this.seed)]} · ${mm} · draws ${info2?.calls ?? 0} · tris ${info2?.triangles ?? 0} · nearest exit ${Math.round(Math.min(...this.world.exits.map((e) => Math.hypot(e.x - this.px, e.z - this.pz))))} m`,
    };
  }
  testRun() { this.paused = false; }
  get state() { return { x: this.px, y: this.py, z: this.pz, time: this.time, dead: this.dead, msg: this.msg, chunks: this.chunks.size, geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures, calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles, exits: this.world.exits, hunters: this.hunters.map((h) => [h.state, Math.round(h.x), Math.round(h.z)]), watcher: this.watcher && [Math.round(this.watcher.x), Math.round(this.watcher.z), this.watcher.lock] }; }
  set clock(t: number) { this.time = t; }
  set look_(v: [number, number]) { this.yaw = v[0]; this.pitch = v[1]; }

  dispose() {
    this.storm?.dispose();
    this.endStare(); this.endFling();
    this.untune?.();
    this.disposed = true; cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown); window.removeEventListener("keyup", this.onKeyUp); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.onResize);
    document.removeEventListener("pointerlockchange", this.onLockChange); document.removeEventListener("mousemove", this.onMouse); document.removeEventListener("visibilitychange", this.onBlur);
    if (this.renderer) {
    this.mirror?.dispose();
      this.renderer.domElement.removeEventListener("mousedown", this.onClick);
      if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    }
    if (this.art) {
      this.clearEntities();
      for (const c of [...this.chunks.values()]) this.unload(c);
      this.scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) { o.geometry.dispose(); const m = o.material as THREE.Material; m.dispose(); }
        else if (o instanceof THREE.Sprite) o.material.dispose();
      });
      for (const g of this.itemGeo.values()) g.dispose();
      this.art.dispose();
    }
    this.sound?.dispose(); this.sound = null;
    this.renderer?.dispose(); this.renderer?.domElement.remove();
    const g = window as unknown as { __l9?: Engine };
    if (g.__l9 === this) delete g.__l9;
  }
}
