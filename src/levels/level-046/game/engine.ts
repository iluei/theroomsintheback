import { torchClick } from "../../../shared/player/torch-click";
import { tune, isLow } from "../../../shared/system/quality";
import { talkReady } from "../../../shared/people/talk";
import { trackCamera } from "../../../shared/system/dev-camera";
import { discover } from "../../../shared/outposts/outposts";
import { OPEN_W } from "./world";
import { step as noclip, focused } from "../../../shared/player/noclip";
// Level 46 engine: rendering, input, player, chunk streaming, cycle of states, sandstorms, spirits, exits, audio feed, teardown.
import * as THREE from "three";
import { bag, hudItems, ITEM_NAMES, stockOf, takenFrom } from "../../../shared/player/inventory";
import { loadCharge, keepCharge } from "../../../shared/player/inventory";
import { applyZoom } from "../../../shared/player/zoom";
import { Jump, stepStamina, CROUCH_EYE, CROUCH_SPEED, stepEye } from "../../../shared/player/move";
import { NoRepeat } from "../../../shared/system/no-repeat";
import { ExitSense } from "../../../shared/system/exit-sense";
import { breathe, type Report, warmUp } from "../../../shared/system/load-step";
import { almondBottleGeometry } from "../../../shared/objects/almond-bottle";
import { batteryPackGeometry } from "../../../shared/objects/battery-pack";
import { createSandSpirit, type SandSpirit } from "../../../shared/entities/sand-spirit";
import info from "../info";
import { CH, Cycle, EYE, MirrorTalk, NEAR, PR, clamp, hash32, lerp, smooth, type EngineCallbacks, type HudState, type Site, type State, STORM_WARN } from "./core";
import { World, G_NORMAL } from "./world";
import { TerrainJob, buildIsleTop, buildMirror, buildOasis, buildRuinSteps, buildSlab, sandFall, type RuinGeo } from "./mesher";
import { ENVS, envAt, sunDir, withStorm, type Env } from "./light";
import { NSTEPS, createDrift, createPost, createShared, createSky, createStormWall, type Shared } from "./visuals";
import { Sound } from "./audio";
import { Base, SPRING_R } from "./base";
import type { Plate } from "./ruins";

const CARRY = 6, RADIUS = 5.3, PRELOAD = 2.6, FOV = 74;
const lin = (v: number) => Math.pow(clamp(v, 0, 1), 2.2);
const setCol = (c: THREE.Color, v: [number, number, number]) => c.setRGB(lin(v[0]), lin(v[1]), lin(v[2]));

interface Entry {
  key: string; cx: number; cz: number; terrain: TerrainJob; stage: number; sites: Site[]; queue: Site[]; cur?: { it: Generator<void, RuinGeo, void>; site: Site };
  group: THREE.Group; geos: THREE.BufferGeometry[]; done: boolean;
  items: { key: string; mesh: THREE.Mesh; x: number; y: number; z: number }[];
  slabs: { mesh: THREE.Mesh; base: number; sl: { phase: number; top: number } }[];
  lamps: { x: number; y: number; z: number; kind: string }[];
}
interface Spirit { x: number; z: number; sp: SandSpirit; cd: number; dying: number; speed: number; ph: number; rise: number; home?: boolean; turn?: number; claimed?: boolean; hit?: number }

export class Engine {
  devMode = false;
  private jump = new Jump();
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera: THREE.PerspectiveCamera;
  private shared: Shared; private world: World; private cycle: Cycle; private chunkRoot = new THREE.Group();
  private entries = new Map<string, Entry>();
  private sound: Sound | null = null;
  private base: Base | null = null;
  private climb: "" | "ladder" | "deck" = ""; private rung = 0;
  private raf = 0; private disposed = false; private last = performance.now(); private fpsAcc = 0; private fpsN = 0; private fps = 60;
  private keys = new Set<string>(); private paused = true; private ignoreMouse = 0; private ready = false; private ending = false;
  private px = 0; private pz = 0; private py = 0; private vx = 0; private vz = 0; private yaw = 0; private pitch = 0; private eye = EYE;
  private crouch = false; private bob = 0; private stride = 0; private stamina = 1; private sanity = 1; private tired = false; private torchOn = false; private torch = loadCharge();
  private items = bag();
  private taken = new Set<string>(); private barrels = stockOf(0, "l46barrels");
  private msg = ""; private msgT = 0; private prompt = ""; private hudT = 0; private t = 0; private noRepeat = new NoRepeat();
  private sun: THREE.DirectionalLight; private hemi: THREE.HemisphereLight; private lamp: THREE.PointLight; private torchLight: THREE.SpotLight;
  private sky: ReturnType<typeof createSky>; private sand: ReturnType<typeof createDrift>; private grains: ReturnType<typeof createDrift>; private wall: ReturnType<typeof createStormWall>;
  private post = createPost(); private rt: THREE.WebGLRenderTarget; private breath: ReturnType<typeof createDrift>;
  private drift = new THREE.Vector3(); private grainDrift = new THREE.Vector3(); private az = 0.9;
  private env: Env = ENVS.dawn; private stormK = 0; private devStorm = false; private devStormT = 0; private stormSeen = -1; private stormEnded = true;
  private exposure = 0; private exposeMsg = 0; private blackT = 0; private blackPhase = 0; private fade = 1; private warned = new Set<string>(); private lastState: State | "" = "";
  private spirits: Spirit[] = []; private spawnT = 3; private spiritMeshScale = 600;
  private steps: { x: number; z: number; age: number; yaw: number }[] = []; private stepAcc = 0; private stepSide = 1;
  private geoItems = new Map<string, THREE.BufferGeometry>();
  private mirrorTalk = new MirrorTalk(); private lastScratch = -99;
  private exit149: ExitSense; private exit588: ExitSense; private waterCd = 0;
  private puffs: { p: THREE.Vector3; v: THREE.Vector3; age: number }[] = []; private puffT = 2; private puffPts!: THREE.Points; private puffPos = new Float32Array(14 * 3); private puffA = new Float32Array(14);

  constructor(private container: HTMLElement, public seed: number, private cb: EngineCallbacks) {
    this.taken = takenFrom(seed); this.barrels = stockOf(seed, "l46barrels");
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.untune = tune(this.renderer);
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h); this.renderer.setClearColor(0x000000);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(FOV, w / h, NEAR, 1600); this.camera.rotation.order = "YXZ";
    trackCamera(this.camera);
    this.rt = new THREE.WebGLRenderTarget(w * ratio, h * ratio, { type: THREE.HalfFloatType, samples: isLow() ? 0 : 4, depthBuffer: true });
    this.shared = createShared(); this.world = new World(seed); this.cycle = new Cycle(seed);
    this.az = (hash32(seed, 4620) / 4294967296) * Math.PI * 2;
    this.scene.fog = new THREE.Fog(0xcccccc, 40, 300); this.scene.add(this.chunkRoot);
    this.sky = createSky(); this.scene.add(this.sky.mesh);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x886644, 1); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera; sc.left = -80; sc.right = 80; sc.top = 80; sc.bottom = -80; sc.near = 1; sc.far = 420;
    this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.06; this.scene.add(this.sun, this.sun.target);
    this.lamp = new THREE.PointLight(0xffaa55, 0, 32, 1.6); this.scene.add(this.lamp);
    this.torchLight = new THREE.SpotLight(0xffe2b0, 0, 45, 0.55, 0.6, 1.2); this.scene.add(this.torchLight, this.torchLight.target);
    this.sand = createDrift(1300, [40, 14, 40], 0.05, 0xe8c890); this.grains = createDrift(260, [26, 10, 26], 0.05, 0xf2d9a8); this.breath = createDrift(1, [1, 1, 1], 0.2, 0xffffff);
    this.scene.add(this.sand.pts, this.grains.pts);
    { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.puffPos, 3)); g.setAttribute("aA", new THREE.BufferAttribute(this.puffA, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uScale: { value: 600 } },
        vertexShader: "attribute float aA; uniform float uScale; varying float vA; void main(){ vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vA = aA; gl_PointSize = clamp(0.22 * uScale / max(-mv.z, 0.1), 2.0, 34.0); }",
        fragmentShader: "varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA; if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.85, 0.9, 1.0), a); }" });
      this.puffPts = new THREE.Points(g, m); this.puffPts.frustumCulled = false; this.puffPts.renderOrder = 7; this.scene.add(this.puffPts); }
    this.wall = createStormWall(); this.scene.add(this.wall.mesh); this.wall.mesh.visible = false;
    this.mk("almond", almondBottleGeometry()); this.mk("battery", batteryPackGeometry());
    this.exit149 = new ExitSense(info.nearExit["149"]); this.exit588 = new ExitSense(info.nearExit["588"]);
    this.px = 0; this.pz = 0; this.py = this.world.height(0, 0); this.yaw = this.world.spawnYaw;
    this.bind();
    (window as unknown as { __l46?: Engine }).__l46 = this;
  }
  private mk(id: string, g: THREE.BufferGeometry) { this.geoItems.set(id, g); }
  getWorld() { return this.world; }

  async load(report: Report) {
    this.base ??= new Base(this.world, this.world.plan(this.world.temple), this.shared, {
      splash: (x, y, z) => this.sound?.splash({ x, y, z }),
      chatter: (x, y, z, who, text) => this.sound?.chatter({ x, y, z }, who, text),
      pa: (text, _d, x, z) => this.sound?.pa(text, x, z),
      show: (text, secs) => { if (this.msgT > 0 || this.paused) return false; this.say(text, secs); return true; },
    });
    this.scene.add(this.base.group);
    let guard = 0;
    while (!this.ready && guard++ < 4000) {
      const t0 = performance.now();
      while (performance.now() - t0 < 40 && !this.ready) this.pump(true);
      this.checkReady();
      const need = this.needed(PRELOAD), done = need.filter((n) => this.entries.get(n.key)?.done).length;
      report(Math.min(0.97, done / Math.max(1, need.length)));
      await breathe();
      if (this.disposed) return;
    }
    this.updateEnv(0.016); this.syncCamera();
    report(0.98);
    await warmUp(this.renderer, this.scene, this.camera);
    if (this.disposed) return;
    report(1);
    this.cb.onHud(this.hud());
    this.loop();
  }
  private checkReady() { if (this.needed(PRELOAD).every((n) => this.entries.get(n.key)?.done)) this.ready = true; }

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
    if (k === "Escape" && !this.paused) { this.pause(); return; }
    if (this.paused || this.ending) return;
    if (this.devMode && /^Digit[0-9]$/.test(k)) { this.devGoto(Number(k.slice(5))); return; }
    if (k === "KeyE") this.interact();
    if (k === "KeyF") this.setTorch(!this.torchOn);
    const idx = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6"].indexOf(k);
    if (idx >= 0) this.useItem(["almond", "food", "flash", "battery", "bandage", "bottle"][idx]);
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onBlur = () => { this.keys.clear(); this.vx = this.vz = 0; };
  private onResize = () => {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.rt.samples = isLow() ? 0 : 4; this.rt.dispose(); this.rt.setSize(w * this.renderer.getPixelRatio(), h * this.renderer.getPixelRatio());
  };
  // "free" = playing without pointer lock (sandboxed frames, or the browser's short re-lock cooldown): drag to look
  private free = false;
  private get locked() { return document.pointerLockElement === this.renderer.domElement; }
  private tryLock() { try { const r = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined; r?.catch(() => {}); } catch { } }
  private onClick = () => { if (this.paused || this.ending) return; if (this.locked) this.interact(); else this.tryLock(); };
  private pause() {
    this.free = false; this.paused = true; this.keys.clear(); this.vx = this.vz = 0; this.cb.onLock(false);
    if (this.locked) document.exitPointerLock();
  }
  private onLockChange = () => {
    if (this.locked) { this.free = false; this.paused = false; this.ignoreMouse = 2; this.cb.onLock(true); }
    else if (!this.free && !this.paused) this.pause();
  };
  private onMouse = (e: MouseEvent) => {
    if (this.paused || (!this.locked && !(this.free && e.buttons & 1))) return;
    if (this.ignoreMouse > 0) { this.ignoreMouse--; return; }
    let dx = e.movementX, dy = e.movementY;
    if (!isFinite(dx) || !isFinite(dy) || Math.abs(dx) > 180 || Math.abs(dy) > 180) return;
    dx = clamp(dx, -90, 90); dy = clamp(dy, -90, 90);
    this.yaw -= dx * 0.0021; this.pitch = clamp(this.pitch - dy * 0.0021, -1.45, 1.45);
  };
  lock() {
    this.sound ??= new Sound(); this.sound.resume();
    (document.activeElement as HTMLElement | null)?.blur(); window.focus();
    this.tryLock();
    window.setTimeout(() => {
      if (this.disposed || !this.paused || this.locked) return;
      this.free = true; this.paused = false; this.cb.onLock(true); this.say("Drag to look. Click to capture the mouse. Esc pauses.", 6);
    }, 250);
  }
  setTorch(on: boolean) { if (on && this.torch <= 0.03) { this.say("The torch is dead. It needs a battery pack (4)."); return; } if (on !== this.torchOn) { this.torchOn = on; torchClick(on); } }
  private say(m: string, t = 4) { this.msg = m; this.msgT = t; }

  private needed(radius = RADIUS) {
    const pcx = Math.floor(this.px / CH), pcz = Math.floor(this.pz / CH), out: { cx: number; cz: number; key: string; d: number }[] = [];
    const R = Math.ceil(radius);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const cx = pcx + dx, cz = pcz + dz, d = Math.hypot((cx + 0.5) * CH - this.px, (cz + 0.5) * CH - this.pz);
      if (d <= radius * CH) out.push({ cx, cz, key: cx + "," + cz, d });
    }
    return out.sort((a, b) => a.d - b.d);
  }
  private pump(initial = false): boolean {
    for (const n of this.needed()) {
      let e = this.entries.get(n.key);
      if (e?.done) continue;
      if (!e) { e = { key: n.key, cx: n.cx, cz: n.cz, terrain: new TerrainJob(this.world, n.cx, n.cz), stage: 0, sites: [], queue: [], group: new THREE.Group(), geos: [], done: false, items: [], slabs: [], lamps: [] }; this.entries.set(n.key, e); }
      this.stepEntry(e, initial);
      return true;
    }
    return false;
  }
  private stepEntry(e: Entry, _initial: boolean) {
    void _initial;
    if (e.stage === 0) {
      e.terrain.step();
      if (e.terrain.done) {
        const m = new THREE.Mesh(e.terrain.geo!, this.shared.terrain); m.receiveShadow = true; e.group.add(m); e.geos.push(e.terrain.geo!);
        if (e.terrain.debris) { const d = new THREE.Mesh(e.terrain.debris, this.shared.props); d.receiveShadow = true; e.group.add(d); e.geos.push(e.terrain.debris); }
        e.queue = this.world.sitesInChunk(e.cx, e.cz); e.stage = 1;
      }
      return;
    }
    if (e.cur) {
      const r = e.cur.it.next();
      if (r.done) { this.commitRuin(e, e.cur.site, r.value); e.cur = undefined; }
      return;
    }
    const s = e.queue.shift();
    if (!s) { e.done = true; this.chunkRoot.add(e.group); return; }
    if (s.type === "ruin") { this.world.plan(s); e.cur = { it: buildRuinSteps(this.world.plan(s), this.world, false), site: s }; }
    else if (s.type === "oasis") this.buildOasisSite(e, s);
    else if (s.type === "mirror") this.buildMirrorSite(e, s);
    else this.buildLowg(e, s);
  }
  private add(e: Entry, geo: THREE.BufferGeometry, mat: THREE.Material, shadow = false, recv = true) {
    const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = recv; e.group.add(m); e.geos.push(geo); return m;
  }
  private commitRuin(e: Entry, s: Site, g: RuinGeo) {
    const plan = this.world.plan(s);
    this.add(e, g.solid, this.shared.wall, true);
    this.add(e, g.props, this.shared.props, true);
    if (g.plates) this.add(e, g.plates, this.shared.plate, false);
    if (g.glow) this.add(e, g.glow, this.shared.glow, false, false);
    for (const l of g.lights) e.lamps.push({ ...l, kind: "lamp" });
    if (plan.flag) {
      const f = plan.flag, gy = this.world.height(f.x, f.z), cg = new THREE.PlaneGeometry(3.2, 2.0, 16, 4); cg.translate(1.6, 0, 0);
      const m = this.add(e, cg, this.shared.cloth, false); m.position.set(f.x + 0.07, gy + f.h - 1.15, f.z); m.rotation.y = 0;
      if (s.base && this.base) {
        const back = cg.clone(), uv = back.attributes.uv as THREE.BufferAttribute, nr = back.attributes.normal as THREE.BufferAttribute, ix = back.index!;
        for (let i = 0; i < uv.count; i++) { uv.setX(i, 1 - uv.getX(i)); nr.setZ(i, -nr.getZ(i)); }
        for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
        this.base.flagMat.side = THREE.FrontSide; m.material = this.base.flagMat; this.add(e, back, this.base.flagMat, false).position.copy(m.position);
      }
    }
    if (plan.fire) { }
    for (const it of plan.items) {
      if (this.taken.has(it.key)) continue;
      const geo = this.geoItems.get(it.id)!, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
      const mesh = new THREE.Mesh(geo, mat); mesh.position.set(it.x, it.y, it.z); mesh.rotation.y = (hash32(Math.round(it.x * 10), Math.round(it.z * 10)) % 628) / 100; mesh.castShadow = true; e.group.add(mesh);
      e.items.push({ key: it.key, mesh, x: it.x, y: it.y, z: it.z });
    }
  }
  private buildOasisSite(e: Entry, s: Site) {
    const info = this.world.oasisInfo(s), g = buildOasis(info, this.world);
    this.add(e, g.solid, this.shared.props, true); this.add(e, g.leaves, this.shared.leaf, true); this.add(e, g.water, this.shared.water, false, false);
  }
  private buildMirrorSite(e: Entry, s: Site) {
    const m = this.world.mirrorInfo(s), g = buildMirror(s.seed);
    const pane = this.add(e, g.pane, this.shared.mirror, false, false), body = this.add(e, g.body, this.shared.mirrorBody, true, true);
    for (const o of [pane, body]) { o.position.set(m.x, m.ground, m.z); o.rotation.y = s.yaw; }
    e.lamps.push({ x: m.x + m.nx * 1.5, y: m.ground + 1.8, z: m.z + m.nz * 1.5, kind: "mirror" });
  }
  private buildLowg(e: Entry, s: Site) {
    const l = this.world.lowgInfo(s);
    l.slabs.forEach((sl, i) => {
      const geo = buildSlab(sl.r, sl.thick, hash32(s.seed, i)), m = this.add(e, geo, this.shared.sand, true);
      m.position.set(sl.x, sl.top, sl.z);
        const f = sandFall(sl.r, sl.thick, hash32(s.seed, i), this.shared.uTime); m.add(f); geo.addEventListener("dispose", () => { f.geometry.dispose(); (f.material as THREE.Material).dispose(); });
        e.slabs.push({ mesh: m, base: sl.top, sl });
    });
    const body = this.add(e, buildSlab(l.isle.r * 1.2, l.isle.thick, hash32(s.seed, 99), 1.6), this.shared.sand, true); body.position.set(l.isle.x, l.isle.top - 0.06, l.isle.z);
      const fall = sandFall(l.isle.r * 1.15, l.isle.thick, s.seed, this.shared.uTime); body.add(fall); body.geometry.addEventListener("dispose", () => { fall.geometry.dispose(); (fall.material as THREE.Material).dispose(); });
    const top = this.add(e, buildIsleTop(l, this.world), this.shared.sand, true); top.position.set(l.isle.x, l.isle.top, l.isle.z);
  }
  private unload(e: Entry) {
    this.chunkRoot.remove(e.group);
    for (const g of e.geos) g.dispose();
    for (const it of e.items) (it.mesh.material as THREE.Material).dispose();
    e.terrain.geo = null; this.entries.delete(e.key);
  }
  private prune() {
    for (const e of [...this.entries.values()]) if (Math.hypot((e.cx + 0.5) * CH - this.px, (e.cz + 0.5) * CH - this.pz) > (RADIUS + 1.2) * CH) this.unload(e);
    this.world.prune(this.px, this.pz);
  }
  private stream(dt: number) {
    const p0 = performance.now(), budget = dt > 0.03 ? 2 : 5;
    do { if (!this.pump()) break; } while (performance.now() - p0 < budget);
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now; this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    this.frame(dt);
  };
  frame(dt: number) {
    if (!this.paused && !this.ending) this.update(dt); else this.stream(dt);
    if (this.paused) this.updateEnv(0);
    this.render(dt);
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.1; this.cb.onHud(this.hud()); }
  }
  private syncCamera() {
    const bob = Math.sin(this.bob) * 0.02;
    this.camera.position.set(this.px, this.py + this.jump.y + this.eye + bob, this.pz);
    this.camera.rotation.y = this.yaw; this.camera.rotation.x = this.pitch; this.camera.updateMatrixWorld();
  }
  private render(dt: number) {
    this.syncCamera(); applyZoom(this.camera);
    const cp = this.camera.position, sh = this.shared;
    sh.uTime.value = this.t; sh.uWind.value = this.world.windAngle;
    const sd = sunDir(this.env.sunEl, this.az), snap = 160 / 2048, tx = Math.round(this.px / snap) * snap, tz = Math.round(this.pz / snap) * snap;
    this.sun.target.position.set(tx, this.py, tz); this.sun.position.set(tx + sd[0] * 200, this.py + sd[1] * 200, tz + sd[2] * 200); this.sun.target.updateMatrixWorld();
    this.sky.mesh.position.copy(cp); this.sky.mat.uniforms.uSun.value.set(sd[0], sd[1], sd[2]); this.sky.mat.uniforms.uTime.value = this.t;
    (this.shared.water.uniforms.uSun.value as THREE.Vector3).set(sd[0], sd[1], sd[2]);
    const wa = this.stormK > 0.02 ? this.stormDir : this.world.windAngle, wind = (2 + 5 * this.windStrength() + 15 * this.stormK);
    this.drift.x += Math.cos(wa) * wind * dt; this.drift.z += Math.sin(wa) * wind * dt; this.drift.y += 0.2 * dt;
    const u = this.sand.mat.uniforms; u.uCam.value.copy(cp); u.uDrift.value.copy(this.drift); u.uAlpha.value = 0.16 * this.windStrength() + 0.7 * this.stormK; u.uSize.value = 0.04 + 0.025 * this.stormK;
    u.uScale.value = this.spiritMeshScale; (u.uColor.value as THREE.Color).copy(this.scene.fog!.color).multiplyScalar(1.5 - 0.6 * this.stormK);
    const lg = this.world.lowgAt(this.px, this.pz), lk = lg ? lg.k : 0;
    this.grainDrift.y += 0.35 * dt; this.grainDrift.x += 0.2 * dt;
    const g = this.grains.mat.uniforms; g.uCam.value.copy(cp); g.uDrift.value.copy(this.grainDrift); g.uAlpha.value = lk * 0.8; g.uScale.value = this.spiritMeshScale; g.uSize.value = 0.05;
    const st = this.stormInfo(), wm = this.wall.mesh;
    if (st.warn > 0 && st.k < 0.99 && !(st.active && this.t - st.t0 > 3)) {
      wm.visible = true; const dist = lerp(1300, 12, st.warn) ;
      this.wall.mat.uniforms.uMenace.value = smooth(0.35, 0.95, st.warn);
      this.wall.mat.uniforms.uFar.value = 1 - smooth(0.05, 0.8, st.warn); setCol(this.wall.mat.uniforms.uHaze.value, this.env.horizon); wm.position.set(cp.x - Math.cos(st.dir) * dist, this.py - 8, cp.z - Math.sin(st.dir) * dist);
      wm.rotation.y = Math.atan2(Math.cos(st.dir), Math.sin(st.dir)); this.wall.mat.uniforms.uTime.value = this.t;
      this.wall.mat.uniforms.uAlpha.value = st.active ? clamp(1 - (this.t - st.t0) / 3, 0, 1) : smooth(0, 0.3, st.warn) * (this.devStorm ? smooth(0, 8, this.t - this.devStormT) : 1);
      const lum = clamp(0.2 * this.env.fog[0] + 0.7 * this.env.fog[1] + 0.1 * this.env.fog[2], 0.3, 1);
      (this.wall.mat.uniforms.uColor.value as THREE.Color).setRGB(lin(0.78 * lum * 1.1), lin(0.5 * lum * 1.1), lin(0.28 * lum * 1.1));
    } else wm.visible = false;
    this.shake = Math.max(0, this.shake - dt / 2.5);
    this.camera.rotation.z = Math.sin(this.t * 37) * Math.sin(this.t * 23) * 0.05 * this.shake * this.shake;
    for (const s of this.spirits) { const gy = this.world.height(s.x, s.z); const up = s.rise * s.rise * (3 - 2 * s.rise); s.sp.object.position.set(s.x, gy - 2.4 * (1 - up), s.z); s.sp.update(this.t + s.ph); s.sp.setScale(this.spiritMeshScale); }
    this.base?.setScale(this.spiritMeshScale);
    let best: { x: number; y: number; z: number; kind: string } | null = null, bd = 80;
    for (const e of this.entries.values()) for (const l of e.lamps) { const d = Math.hypot(l.x - cp.x, l.z - cp.z); if (d < bd) { bd = d; best = l; } }
    if (best) { this.lamp.position.set(best.x, best.y, best.z); if (best.kind === "mirror") { this.lamp.color.setRGB(lin(1), lin(0.55), lin(0.7)); this.lamp.intensity = 14 * (1 - smooth(8, 30, bd)); } else { this.lamp.color.setRGB(lin(1), lin(0.62), lin(0.3)); this.lamp.intensity = 70 * (1 - this.env.sunI / 4.2) * (1 - smooth(20, 70, bd) * 0.6) * (0.9 + 0.1 * Math.sin(this.t * 11) * Math.sin(this.t * 7.3)); } } else this.lamp.intensity = 0;
    const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
    this.torchLight.position.copy(cp); this.torchLight.target.position.copy(cp).add(dir.multiplyScalar(10)); this.torchLight.target.updateMatrixWorld();
    this.torchLight.intensity = this.torchOn && this.torch > 0.02 ? 60 * (this.torch < 0.15 ? (Math.random() < 0.08 ? 0 : 0.7) : 1) : 0;
    const pm = this.post.mat.uniforms, size = new THREE.Vector2(); this.renderer.getSize(size);
    const horizon = 0.5 - 0.5 * Math.tan(this.pitch) / (Math.tan(FOV * Math.PI / 360) / this.camera.zoom);
    const heatK = smooth(0.5, 1.1, this.env.sunEl) * (1 - this.env.moon), out = this.sheltered ? 0.25 : 1;
    pm.uTime.value = this.t; pm.uShimmer.value = heatK * out * (1 - this.stormK); pm.uHorizon.value = horizon; pm.uExposure.value = this.env.exposure; pm.uStorm.value = this.stormK; pm.uAspect.value = size.x / size.y;
    pm.uHeat.value = this.env.moon > 0.5 ? 0 : this.exposure; pm.uCold.value = this.env.moon > 0.5 ? this.exposure : 0; pm.uFade.value = this.fade;
    this.shared.uFrost.value = smooth(0.4, 1, this.env.moon) * 0.9;
    this.renderer.setRenderTarget(this.rt); this.renderer.clear(); this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null); pm.tDiffuse.value = this.rt.texture; this.renderer.render(this.post.scene, this.post.cam);
    this.spiritMeshScale = (size.y * this.renderer.getPixelRatio()) / (2 * Math.tan(FOV * Math.PI / 360) / this.camera.zoom);
  }
  private stormDir = 0; private shake = 0;
  private stormInfo() {
    if (this.devStorm) {
      const t0 = this.devStormT + STORM_WARN * 0.75, w = clamp(1 - (t0 - this.t) / STORM_WARN, 0, 1);
      return this.t < t0 ? { k: 0.25 * clamp((w - 0.7) / 0.3, 0, 1) ** 2, warn: w, dir: this.stormDir, active: false, t0, t1: t0 + 1e9 }
        : { k: Math.min(1, 0.25 + (this.t - t0) / 6), warn: 1, dir: this.stormDir, active: true, t0, t1: t0 + 1e9 };
    }
    const s = this.cycle.storm(this.t); if (s.warn > 0 || s.k > 0) this.stormDir = s.dir; return s;
  }
  private windStrength() { const c = this.cycle.at(this.t); return c.state === "day" ? 0.5 : c.state === "night" ? 0.7 : 0.35; }
  private sheltered = false; private roofed = false; private inOasis = false;

  private updateEnv(dt: number) {
    void dt;
    const c = this.cycle.at(this.t), prev = c.index > 0 ? this.cycle.segs[c.index - 1].state : null;
    let env = envAt(c.state, prev, c.next, c.warn, c.since);
    const st = this.stormInfo(); this.stormK = st.k; env = withStorm(env, st.k);
    this.env = env;
    const sc = this.scene.fog as THREE.Fog; setCol(sc.color, env.fog); sc.near = env.fogNear; sc.far = env.fogFar;
    const u = this.sky.mat.uniforms; setCol(u.uZenith.value, env.zenith); setCol(u.uHorizon.value, env.horizon); setCol(u.uSunCol.value, env.sunCol); u.uStars.value = env.stars; u.uMoon.value = env.moon; u.uStorm.value = st.k;
    setCol(this.sun.color, env.sunCol); this.sun.intensity = env.sunI; setCol(this.hemi.color, env.hemiSky); setCol(this.hemi.groundColor, env.hemiGnd); this.hemi.intensity = env.hemiI;
    setCol(this.shared.water.uniforms.uSkyH.value, env.horizon); setCol(this.shared.water.uniforms.uSkyZ.value, env.zenith); setCol(this.shared.water.uniforms.uSunCol.value, env.sunCol);
    const lum = 0.2 * env.fog[0] + 0.7 * env.fog[1] + 0.1 * env.fog[2], tone = new THREE.Color();
    if (lum > 0.22) tone.setRGB(lin(0.42), lin(0.24), lin(0.12)); else tone.setRGB(lin(0.75), lin(0.62), lin(0.5));
    for (const s of this.spirits) s.sp.setTone(tone);
  }

  private hud(): HudState {
    const c = this.cycle.at(this.t), st = this.stormInfo();
    return {
      stamina: this.stamina, sanity: this.sanity, torch: this.torch, msg: this.msgT > 0 ? this.msg : "", prompt: this.prompt, items: hudItems(this.items), fps: this.fps,
      pos: `${this.px.toFixed(0)}, ${this.pz.toFixed(0)}  seed ${this.seed}`, dev: this.devMode,
      status: `${c.state} · next ${c.next} in ${Math.round(c.left)}s · storm ${st.k.toFixed(2)} · exposure ${(this.exposure * 100).toFixed(0)}%`,
    };
  }

  private update(dt: number) {
    this.t += dt; this.msgT -= dt; this.waterCd -= dt;
    const kd = (c: string) => this.keys.has(c);
    this.updateEnv(dt);
    const cyc = this.cycle.at(this.t), st = this.stormInfo();
    const shelter = this.world.shelterAt(this.px, this.pz), oasis = this.world.inOasis(this.px, this.pz);
    this.sheltered = !!shelter; this.inOasis = !!oasis; this.roofed = !!shelter && this.isRoofed(shelter);
    if (this.blackT <= 0 && this.climb === "ladder" && this.base) {
      const T = this.base.tower(), dir = (kd("KeyW") ? 1 : 0) - (kd("KeyS") ? 1 : 0);
      this.crouch = false; this.jump.y = 0; this.vx = this.vz = 0; this.eye = stepEye(this.eye, EYE, dt);
      this.rung = Math.max(0, Math.min(T.top - T.ground, this.rung + dir * 2 * dt));
      [this.px, this.pz] = T.foot; this.py = T.ground + this.rung;
      if (dir > 0 && this.rung >= T.top - T.ground) { this.climb = "deck"; [this.px, this.pz] = T.deck; }
      else if (dir < 0 && this.rung <= 0) this.climb = "";
    } else if (this.blackT <= 0) {
      const want = (kd("KeyW") ? 1 : 0) - (kd("KeyS") ? 1 : 0), side = (kd("KeyD") ? 1 : 0) - (kd("KeyA") ? 1 : 0), moving = want !== 0 || side !== 0;
      this.crouch = kd("KeyC");
      const st2 = stepStamina(this.stamina, this.tired, !this.crouch && (kd("ShiftLeft") || kd("ShiftRight")), moving, dt * (1 - 0.5 * this.exposure));
      if (st2.tired && !this.tired) this.say("Out of breath.");
      this.stamina = st2.stamina; this.tired = st2.tired; const run = st2.run;
      const g = this.world.gravityAt(this.px, this.pz); this.jump.gravity = g;
      this.jump.step(!this.crouch && kd("Space"), dt);
      let speed = this.crouch ? CROUCH_SPEED : run ? 4.1 : 2.3; if (this.tired) speed *= 0.75;
      const Y = this.py + this.jump.y;
      const wading = this.inOasis && this.world.height(this.px, this.pz) < (oasis ? this.world.oasisInfo(oasis).level : -1e9);
      if (wading) speed *= 0.7;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      let tx = fx * want + rx * side, tz = fz * want + rz * side; const l = Math.hypot(tx, tz); if (l > 0) { tx = tx / l * speed; tz = tz / l * speed; }
      const k = Math.min(1, dt * (moving ? 9 : 12)); this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k;
      const ox = this.px, oz = this.pz, nx = this.px + this.vx * dt, nz = this.pz + this.vz * dt;
      if (this.mirrorLogic(ox, oz, nx, nz, dt)) return;
      const free = (x: number, z: number) => this.climb === "deck" || !this.world.blocked(x, z, PR, Y);
      if (free(nx, nz)) { this.px = nx; this.pz = nz; } else if (free(nx, this.pz)) this.px = nx; else if (free(this.px, nz)) this.pz = nz; else { this.vx = this.vz = 0; }
      const T = this.climb === "deck" ? this.base?.tower() : null;
      if (T) [this.px, this.pz] = T.clamp(this.px, this.pz);
      const fl = T ? T.top : this.world.floorAt(this.px, this.pz, this.py + this.jump.y, this.t);
      if (this.jump.airborne) {
        if (this.py + this.jump.y <= fl + 0.02 && this.jump.speed <= 0) { const hard = this.jump.speed < -4; this.py = fl; this.jump.y = 0; if (hard) this.sound?.land(); }
      } else if (fl > this.py) this.py = Math.min(fl, this.py + dt * 6);
      else if (this.py - fl > 0.35) { this.jump.y = this.py - fl; this.py = fl; } else this.py = fl;
      const sp = Math.hypot(this.vx, this.vz), moved = Math.hypot(this.px - ox, this.pz - oz);
      this.stride += moved; this.stepAcc += moved; this.bob += sp * dt * 2.6;
      const stepLen = run ? 1.9 : 1.45;
      if (this.stride > stepLen && !this.jump.airborne) { this.stride = 0; this.sound?.footstep(wading ? 2 : shelter ? 1 : 0, run ? 1 : this.crouch ? 2 : 0); }
      if (this.stepAcc > 0.78 && !this.jump.airborne && !shelter) { this.stepAcc = 0; this.addStep(); }
      this.eye = stepEye(this.eye, this.crouch ? CROUCH_EYE : EYE, dt);
    } else this.blackout(dt);
    this.base?.update(dt, this.px, this.pz, { warn: st.warn, active: st.active, coming: this.t < st.t0 }, cyc.state);
    this.isleCheck();
    this.exposureStep(dt, cyc, st);
    this.stateMessages(cyc, st);
    this.interactPrompt();
    this.spiritsStep(dt, st);
    if (this.sheltered && this.exposure < 0.3) this.sanity = Math.min(1, this.sanity + dt * 0.004);
    keepCharge(this.torch);
    if (this.torchOn) this.torch = Math.max(0, this.torch - dt / 900); if (this.torch <= 0 && this.torchOn) { this.torchOn = false; this.say("The torch dies."); }
    for (const s of this.steps) s.age += dt;
    this.pushSteps();
    this.stream(dt); if (Math.floor(this.t) !== Math.floor(this.t - dt) && Math.floor(this.t) % 2 === 0) this.prune();
    this.audio(dt, cyc, st); this.breathStep(dt);
    const nl = this.world.lowgs.reduce((m, s) => Math.min(m, Math.hypot(s.x - this.px, s.z - this.pz)), 1e9), nm = this.world.mirrors.reduce((m, s) => Math.min(m, Math.hypot(this.world.mirrorInfo(s).x - this.px, this.world.mirrorInfo(s).z - this.pz)), 1e9);
    const busy = this.msgT > 0 || this.ending;
    const line = this.exit588.check(nm, this.t, busy) ?? this.exit149.check(nl, this.t, busy);
    if (line) this.say(line, 5);
  }
  private isRoofed(s: Site): boolean { const p = this.world.plan(s); return p.kind === "hall" || (p.kind === "temple" && !!p.sanctum && this.px > p.sanctum.x0 && this.px < p.sanctum.x1 && this.pz > p.sanctum.z0 && this.pz < p.sanctum.z1) || p.kind === "tower" || p.kind === "rock"; }
  private addStep() {
    const hx = this.vx, hz = this.vz, l = Math.hypot(hx, hz) || 1, nx = hx / l, nz = hz / l;
    this.stepSide *= -1;
    const s = { x: this.px - nz * 0.13 * this.stepSide * -1, z: this.pz + nx * 0.13 * this.stepSide * -1, age: 0, yaw: Math.atan2(nx, nz) };
    this.steps.push(s); if (this.steps.length > NSTEPS) this.steps.shift();
  }
  private pushSteps() {
    const arr = this.shared.uSteps.value;
    for (let i = 0; i < NSTEPS; i++) { const s = this.steps[i]; if (s && s.age < 55) arr[i].set(s.x, s.z, s.age / 55, s.yaw); else arr[i].set(0, 0, 9, 0); }
  }
  private exposureStep(dt: number, cyc: ReturnType<Cycle["at"]>, st: ReturnType<Engine["stormInfo"]>) {
    const hot = cyc.state === "day", cold = cyc.state === "night", safe = this.sheltered || this.inOasis;
    const harsh = (hot || cold) && !safe;
    if (harsh) this.exposure = Math.min(1, this.exposure + dt / 190 * (1 + 0.5 * this.stormK));
    else this.exposure = Math.max(0, this.exposure - dt / (safe ? 22 : 60));
    if (this.stormK > 0.3 && !safe) { this.stamina = Math.max(0, this.stamina - dt * 0.012 * this.stormK); this.sanity = Math.max(0, this.sanity - dt * 0.0016 * this.stormK); }
    if (this.exposure > 0.6) this.sanity = Math.max(0, this.sanity - dt * 0.0015);
    const lv = this.exposure > 0.85 ? 3 : this.exposure > 0.55 ? 2 : this.exposure > 0.25 ? 1 : 0;
    if (lv > this.exposeMsg) {
      this.exposeMsg = lv;
      const A = hot ? ["", "The heat presses down on you. Look for shade.", "Your head pounds. The air burns. Get inside a ruin.", "You are about to collapse from the heat."] : ["", "The cold bites through your clothes. Look for cover.", "Your fingers are going numb. Get inside a ruin.", "You are about to collapse from the cold."];
      this.say(A[lv], 5);
    } else if (lv < this.exposeMsg) { this.exposeMsg = lv; if (lv === 0 && safe) this.say("The air eases. You can breathe again.", 3.5); }
    if (this.exposure >= 1 && this.blackT <= 0) {
      this.blackT = 1; this.blackPhase = 0; this.say(hot ? "Heat stroke. You black out." : "Hypothermia. You black out.", 6); this.sound?.blackout();
    }
    void st;
  }
  private blackout(dt: number) {
    if (this.blackPhase === 0) { this.fade = Math.max(0, this.fade - dt / 2.2); if (this.fade <= 0) { this.blackPhase = 1; this.blackT = 1.6; this.wakeInRuin(); } }
    else if (this.blackPhase === 1) { this.blackT -= dt; if (this.blackT <= 0) { this.blackPhase = 2; this.blackT = 1; } }
    else { this.fade = Math.min(1, this.fade + dt / 2.5); if (this.fade >= 1) { this.blackT = 0; this.blackPhase = 0; } }
  }
  private wakeInRuin() {
    const r = this.world.ruinsNear(this.px, this.pz, 1400).filter((s) => s.kind !== "temple" || true)[0];
    if (r) { const p = this.world.plan(r), rm = p.rooms[p.rooms.length - 1], c = this.world.freeSpot((rm.x0 + rm.x1) / 2, (rm.z0 + rm.z1) / 2); this.teleport(c[0], c[1], this.yaw); }
    this.exposure = 0.4; this.exposeMsg = 1; this.stamina = 0.5; this.sanity = Math.max(0, this.sanity - 0.08);
    this.say("You wake inside a ruin. Someone must have dragged you, or you crawled. The air is bearable here.", 7);
  }
  private stateMessages(cyc: ReturnType<Cycle["at"]>, st: ReturnType<Engine["stormInfo"]>) {
    if (this.lastState !== cyc.state) {
      if (this.lastState) this.say(cyc.state === "day" ? "Day. The heat outside is lethal. Stay in the ruins." : cyc.state === "night" ? "Night. The cold outside is lethal. Stay in the ruins." : "Dawn. The air is bearable. Explore now.", 6);
      this.lastState = cyc.state;
    }
    const idx = cyc.index;
    if (cyc.next !== "dawn") {
      if (cyc.left <= 50 && !this.warned.has(idx + "a")) { this.warned.add(idx + "a"); this.say(cyc.next === "day" ? "The wind is dropping and the sky is turning white-hot. Day is coming. Find a ruin." : "The sun is sinking fast and the wind is turning cold. Night is coming. Find a ruin.", 8); }
      else if (cyc.left <= 22 && !this.warned.has(idx + "b")) { this.warned.add(idx + "b"); this.say(cyc.next === "day" ? "The air is already shimmering." : "Frost is starting to form on the stone.", 5); }
    }
    if (st.warn > 0 && !st.active && this.stormSeen !== st.t0 && this.stormEnded) { this.stormSeen = st.t0; this.stormEnded = false; this.say("A wall of sand is rising on the horizon. A sandstorm is coming. Take cover, or stand by an oasis.", 8); }
    if (st.active && this.stormSeen === st.t0 && !this.warned.has("s" + st.t0)) { this.warned.add("s" + st.t0); this.shake = this.sheltered ? 0.5 : 1; this.say("The sandstorm is on you. Sand Spirits are out. Stay under cover.", 6); }
    if (!st.active && st.k > 0 && st.warn >= 1 && this.stormSeen === st.t0 && !this.warned.has("e" + st.t0)) { this.warned.add("e" + st.t0); this.say("The storm is passing.", 4); this.stormEnded = true; }
  }

  private mirrorLogic(ox: number, oz: number, nx: number, nz: number, dt: number): boolean {
    let prompt = "", touching = false;
    for (const s of this.world.mirrors) {
      const p = this.world.mirrorProbe(s, ox, oz, nx, nz, this.py + this.jump.y);
      if (p.d > 60) continue;
      if (this.mirrorTalk.check(s.id, p.d)) this.say("That mirror feels noclippable.", 5);
      const glass = Math.abs(p.lx) < OPEN_W / 2 + 0.15 && Math.abs(p.lz) < 0.7;
      if (p.d < 3) prompt = focused() ? "Touch the glass, press C and keep moving" : "T  focus, to noclip the mirror";
      if (glass) touching = true;
      if (p.rim && this.t - this.lastScratch > 10) { this.lastScratch = this.t; this.sanity = Math.max(0, this.sanity - 0.01); this.say("The jagged glass scratches you.", 3); this.sound?.scratch(); }
    }
    this.mirrorPrompt = prompt;
    const moving = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].some((k) => this.keys.has(k));
    if (!touching || !focused() || !moving) this.slip = 0;
    else if (this.keys.has("KeyC") || this.slip > 0) {
      if (this.slip === 0) this.say("The glass gives. Keep moving.", 1.5);
      if ((this.slip += dt) > 0.5 && !this.ending) { this.slip = 0; this.leave(588); return true; }
    }
    noclip(dt, { x: this.px, z: this.pz, vx: touching ? 0 : this.vx, vz: touching ? 0 : this.vz, yaw: this.yaw, keys: this.keys, to: 0, dev: false, solid: (x, z) => this.world.blocked(x, z, PR, this.py) });
    return false;
  }
  private mirrorPrompt = ""; private slip = 0;
  private leave(to: number) {
    this.ending = true; this.keys.clear(); this.vx = this.vz = 0;
    this.say(to === 588 ? "You slip through the mirror." : "The sand here weighs nothing. You step onto the isle.", 4);
    this.cb.onExit(to);
  }
  private isleCheck() {
    for (const s of this.world.lowgs) {
      const l = this.world.lowgInfo(s);
      if (Math.hypot(this.px - l.isle.x, this.pz - l.isle.z) < l.isle.r - 0.8 && this.py >= l.isle.top - 0.6 && !this.jump.airborne && !this.ending) this.leave(149);
    }
  }

  private carried() { return Object.values(this.items).reduce((a, b) => a + b, 0); }
  private facingDot(x: number, z: number) { const dx = x - this.px, dz = z - this.pz, d = Math.hypot(dx, dz) || 1; return (dx * -Math.sin(this.yaw) + dz * -Math.cos(this.yaw)) / d; }
  private nearestItem(): { e: Entry; i: number; d: number } | null {
    let best: { e: Entry; i: number; d: number } | null = null;
    for (const e of this.entries.values()) for (let i = 0; i < e.items.length; i++) {
      const m = e.items[i], d = Math.hypot(m.x - this.px, m.z - this.pz);
      if (d < 1.9 && Math.abs(m.y - this.py) < 1.5 && this.facingDot(m.x, m.z) > 0.4 && (!best || d < best.d)) best = { e, i, d };
    }
    return best;
  }
  private waterSpot(): { kind: "oasis" | "barrel"; id: string } | null {
    for (const s of this.world.oasesNear(this.px, this.pz, 30)) { const o = this.world.oasisInfo(s); if (Math.hypot(this.px - o.x, this.pz - o.z) < o.shoreR + 3.6) return { kind: "oasis", id: s.id }; }
    if (this.base && this.base.springDist(this.px, this.pz) < SPRING_R + 2.2) return { kind: "oasis", id: "spring" };
    const t = this.world.temple, p = this.world.plan(t);
    if (Math.hypot(this.px - t.x, this.pz - t.z) < 40) for (const b of p.barrels) if (Math.hypot(this.px - b.x, this.pz - b.z) < 2.3) { const id = `${Math.round(b.x)},${Math.round(b.z)}`; return { kind: "barrel", id }; }
    return null;
  }
  private interactPrompt() {
    this.prompt = this.mirrorPrompt;
    if (this.prompt) return;
    const tw = this.towerUse();
    if (tw) { this.prompt = tw.prompt; return; }
    const it = this.nearestItem();
    if (it) { const m = it.e.items[it.i]; void m; this.prompt = this.carried() >= CARRY ? "Hands full (" + CARRY + ")" : "E  Take Battery Pack"; return; }
    const w = this.waterSpot();
    if (!w && this.base?.nearest(this.px, this.pz)) { this.prompt = "E  Talk"; return; }
    if (w) { const left = w.kind === "barrel" ? (this.barrels.get(w.id) ?? 4) : 1; this.prompt = left <= 0 ? "The barrel is empty." : this.carried() >= CARRY ? "Hands full (" + CARRY + ")" : w.kind === "oasis" ? "E  Fill a bottle with Almond Water" : "E  Take Almond Water from the barrel"; }
  }
  private towerUse(): { prompt: string; go(): void } | null {
    const b = this.base; if (!b) return null;
    if (this.climb === "ladder") return { prompt: "W  climb up · S  climb down", go: () => {} };
    const T = b.tower(), at = this.climb ? T.deck : T.foot;
    if (Math.hypot(this.px - at[0], this.pz - at[1]) < 1.1 && (this.climb || Math.abs(this.py - T.ground) < 1)) {
      const down = this.climb === "deck";
      return { prompt: down ? "E  Climb down" : "E  Climb the ladder", go: () => {
        this.climb = "ladder"; this.rung = down ? T.top - T.ground - 0.05 : 0.05; this.yaw = T.yaw; this.jump.y = 0;
        [this.px, this.pz] = T.foot; this.py = T.ground + this.rung;
      } };
    }
    if (!this.climb && b.ration(this.px, this.pz)) return { prompt: "E  Take your water ration", go: () => {
      if (this.carried() >= CARRY) { this.say("Hands full. Use something first."); return; }
      b.ration(this.px, this.pz, true); this.items.almond = (this.items.almond ?? 0) + 1; this.sound?.fill(); this.say("A guard hands you a full bottle.", 6);
    } };
    return null;
  }
  private interact() {
    const tw = this.towerUse();
    if (tw) { tw.go(); return; }
    const it = this.nearestItem();
    if (it) {
      const m = it.e.items[it.i];
      if (this.carried() >= CARRY) { this.say("Hands full. Use something first."); return; }
      this.items.battery = (this.items.battery ?? 0) + 1; this.taken.add(m.key); it.e.group.remove(m.mesh); (m.mesh.material as THREE.Material).dispose(); it.e.items.splice(it.i, 1);
      this.sound?.pickup(); this.say("Took " + ITEM_NAMES.battery + ".", 2.5); return;
    }
    const w = this.waterSpot(), who = !w && this.base?.nearest(this.px, this.pz);
    if (who && this.base) { if (!talkReady()) return; this.say(this.base.speak(who), 5); return; }
    if (w && this.waterCd <= 0) {
      if (this.carried() >= CARRY) { this.say("Hands full. Use something first."); return; }
      if (w.kind === "barrel") { const left = this.barrels.get(w.id) ?? 4; if (left <= 0) { this.say("The barrel is empty."); return; } this.barrels.set(w.id, left - 1); }
      this.items.almond = (this.items.almond ?? 0) + 1; this.waterCd = 1.2; this.sound?.fill(); this.say(w.kind === "oasis" ? "You fill a bottle. The water smells faintly of almonds." : "You take a bottle of Almond Water.", 3);
    }
  }
  private useItem(id: string) {
    if (!(this.items[id] > 0)) return;
    const take = () => { this.items[id]--; if (this.items[id] <= 0) delete this.items[id]; };
    if (id === "almond") {
      const hit = this.spirits.find((s) => s.dying === 0 && Math.hypot(s.x - this.px, s.z - this.pz) < 4 && this.facingDot(s.x, s.z) > 0.6);
      take();
      if (!hit && this.base?.throwAt(this.px, this.pz, -Math.sin(this.yaw), -Math.cos(this.yaw))) { this.sound?.splash({ x: this.px, y: this.py + 1, z: this.pz }); this.say("You throw the Almond Water. A Sand Spirit at the gate collapses.", 4); return; }
      if (hit) { hit.dying = 0.001; this.sound?.throwWater({ x: hit.x, y: 1, z: hit.z }); this.say("You throw the Almond Water. The Sand Spirit collapses into dust.", 4); this.sanity = Math.min(1, this.sanity + 0.03); return; }
      this.stamina = Math.min(1, this.stamina + 0.5); this.tired = false; this.exposure = Math.max(0, this.exposure - 0.25); this.sanity = Math.min(1, this.sanity + 0.03); this.sound?.drink(); this.say("Almond Water. Cold, and faintly sweet.");
    } else if (id === "battery") { take(); this.torch = Math.min(1, this.torch + 0.7); this.sound?.switch(); this.say("New battery in the torch."); }
    else if (id === "bottle") { const w = this.waterSpot(); if (w && w.kind === "oasis") { take(); this.items.almond = (this.items.almond ?? 0) + 1; this.sound?.fill(); this.say("You fill the empty bottle."); } else this.say("Nothing to fill it with here."); }
  }

  private raidT = 3; private raidN = 0;
  private steer(s: Spirit, gx: number, gz: number, step: number) {
    const dx = gx - s.x, dz = gz - s.z, d = Math.hypot(dx, dz);
    if (d < 0.8) return;
    const head = Math.atan2(dz, dx), side = s.turn || (s.ph > 10 ? 1 : -1);
    const free = (a: number, r: number) => { const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r; return !this.world.spiritBlocked(x, z) && !this.world.blocked(x, z, 0.4, this.world.height(x, z)); };
    if (free(head, Math.min(2.5, d))) { s.turn = 0; s.x += (dx / d) * step; s.z += (dz / d) * step; return; }
    for (let i = 1; i <= 11; i++) {
      const a = head + side * i * 0.28;
      if (free(a, 1.6) && free(a, 0.6)) { s.turn = side; s.x += Math.cos(a) * step; s.z += Math.sin(a) * step; return; }
    }
    s.turn = -side;
  }
  private spiritsStep(dt: number, st: ReturnType<Engine["stormInfo"]>) {
    const storm = st.active && st.k > 0.7, safe = this.sheltered || this.inOasis;
    this.spawnT -= dt;
    const want = storm ? 2 + (hash32(this.seed, Math.round(st.t0)) % 2) : 0;
    if (storm && this.spawnT <= 0 && this.spirits.filter((s) => s.dying === 0 && !s.home).length < want) {
      this.spawnT = 4 + Math.random() * 3;
      for (let tries = 0; tries < 12; tries++) {
        const a = Math.random() * Math.PI * 2, d = 26 + Math.random() * 14, x = this.px + Math.cos(a) * d, z = this.pz + Math.sin(a) * d;
        if (this.world.spiritBlocked(x, z)) continue;
        const sp = createSandSpirit(this.spirits.length + 1 + Math.floor(Math.random() * 90)); this.scene.add(sp.object);
        this.spirits.push({ x, z, sp, cd: 0, dying: 0, speed: 2.3 + Math.random() * 0.6, ph: Math.random() * 20, rise: 0 }); sp.object.position.set(x, -100, z); break;
      }
    }
    const tp = this.world.temple, away = Math.hypot(tp.x - this.px, tp.z - this.pz);
    this.raidT -= dt;
    if (storm && away < 90 && this.raidT <= 0 && this.spirits.filter((s) => s.home && !s.dying).length < 5) {
      this.raidT = 2 + Math.random() * 2;
      const a = (this.raidN++ * 2.4) % 6.283, r = 32 + Math.random() * 8, x = tp.x + Math.cos(a) * r, z = tp.z + Math.sin(a) * r;
      if (!this.world.spiritBlocked(x, z)) {
        const sp = createSandSpirit(100 + this.raidN); sp.setScale(this.spiritMeshScale); this.scene.add(sp.object); sp.object.position.set(x, -100, z);
        this.spirits.push({ x, z, sp, cd: 0, dying: 0, speed: 1.9 + Math.random() * 0.6, ph: Math.random() * 20, rise: 0, home: true });
      }
    }
    this.base?.attackers(this.spirits);
    for (const s of [...this.spirits]) {
      if (s.hit && s.hit > 0 && !s.dying && (s.hit -= dt) <= 0) { s.dying = 0.001; this.sound?.splash({ x: s.x, y: this.world.height(s.x, s.z) + 1.1, z: s.z }); }
      if (!storm && s.dying === 0 && st.k < 0.35) s.dying = 0.001;
      if (s.dying > 0) { s.dying += dt; (s.sp.object.material as THREE.ShaderMaterial).uniforms.uFade.value = Math.max(0, 1 - s.dying / 0.9); s.sp.object.scale.y = 1 + s.dying * 0.4; if (s.dying > 0.9) { this.scene.remove(s.sp.object); s.sp.dispose(); this.spirits.splice(this.spirits.indexOf(s), 1); } continue; }
      if (s.rise < 1) { s.rise = Math.min(1, s.rise + dt / 2.8); continue; }
      s.cd -= dt;
      const dx = this.px - s.x, dz = this.pz - s.z, d = Math.hypot(dx, dz) || 1;
      if (s.home ? away > 150 : d > 70) { this.scene.remove(s.sp.object); s.sp.dispose(); this.spirits.splice(this.spirits.indexOf(s), 1); continue; }
      if (s.cd > 0 && d < 5) { s.x -= dx / d * dt * 3; s.z -= dz / d * dt * 3; continue; }
      let gx = this.px, gz = this.pz;
      if (s.home && this.base && (safe || this.climb || d > 16)) {
        const [g1, g2] = this.base.gates(), g = Math.hypot(g1[0] - s.x, g1[1] - s.z) < Math.hypot(g2[0] - s.x, g2[1] - s.z) ? g1 : g2;
        gx = g[0]; gz = g[1];
      }
      this.steer(s, gx, gz, s.speed * dt);
      if (d < 1.4 && s.cd <= 0 && !safe && !this.climb) {
        s.cd = 4.5; this.sanity = Math.max(0, this.sanity - 0.12); this.stamina = Math.max(0, this.stamina - 0.3);
        const kx = this.px + dx / d * 0, kz = this.pz + dz / d * 0; void kx; void kz;
        const pdx = -dx / d, pdz = -dz / d, tx = this.px + pdx * 1.6, tz = this.pz + pdz * 1.6;
        if (!this.world.blocked(tx, tz, PR, this.py)) { this.px = tx; this.pz = tz; }
        this.sound?.sandHit(); if (this.noRepeat.ok("spirit", this.t)) this.say("A Sand Spirit claws at you. Water would disperse it.", 4);
      }
    }
    if (this.sanity <= 0 && this.blackT <= 0) { this.blackT = 1; this.blackPhase = 0; this.say("Your mind gives out. You black out.", 6); this.sanity = 0.15; this.exposure = Math.max(this.exposure, 0.2); }
  }
  private breathStep(dt: number) {
    const cold = this.env.moon > 0.5 && !this.roofed;
    this.puffT -= dt;
    if (cold && this.puffT <= 0 && !this.jump.airborne) {
      this.puffT = 2.2 + Math.random() * 0.8 - Math.min(1, Math.hypot(this.vx, this.vz) / 4) * 0.8;
      const d = new THREE.Vector3(); this.camera.getWorldDirection(d);
      this.puffs.push({ p: this.camera.position.clone().addScaledVector(d, 0.35).add(new THREE.Vector3(0, -0.12, 0)), v: d.clone().multiplyScalar(0.45).add(new THREE.Vector3(0, 0.18, 0)), age: 0 }); if (this.puffs.length > 14) this.puffs.shift();
    }
    for (const p of this.puffs) { p.age += dt; p.p.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - dt * 0.7); }
    this.puffs = this.puffs.filter((p) => p.age < 2.2);
    for (let i = 0; i < 14; i++) { const p = this.puffs[i]; if (p) { this.puffPos[i * 3] = p.p.x; this.puffPos[i * 3 + 1] = p.p.y; this.puffPos[i * 3 + 2] = p.p.z; this.puffA[i] = Math.sin(Math.min(1, p.age / 2.2) * Math.PI) * 0.14; } else { this.puffPos[i * 3 + 1] = -1000; this.puffA[i] = 0; } }
    const g = this.puffPts.geometry; (g.attributes.position as THREE.BufferAttribute).needsUpdate = true; (g.attributes.aA as THREE.BufferAttribute).needsUpdate = true;
    (this.puffPts.material as THREE.ShaderMaterial).uniforms.uScale.value = this.spiritMeshScale;
  }

  private audio(dt: number, cyc: ReturnType<Cycle["at"]>, st: ReturnType<Engine["stormInfo"]>) {
    if (Math.hypot(this.world.temple.x - this.px, this.world.temple.z - this.pz) < 24) discover("desert-rose");
    if (!this.sound) return;
    const o = this.world.oasesNear(this.px, this.pz, 60)[0], oi = o ? this.world.oasisInfo(o) : null;
    const tp = this.world.temple, dBase = Math.hypot(tp.x - this.px, tp.z - this.pz);
    const near = <T extends Site>(l: T[]) => l.reduce<T | null>((b, s) => (!b || Math.hypot(s.x - this.px, s.z - this.pz) < Math.hypot(b.x - this.px, b.z - this.pz) ? s : b), null);
    const mir = near(this.world.mirrors), lg = near(this.world.lowgs);
    const mi = mir ? this.world.mirrorInfo(mir) : null;
    const dm = mi ? Math.hypot(mi.x - this.px, mi.z - this.pz) : 999, dl = lg ? Math.hypot(lg.x - this.px, lg.z - this.pz) : 999, dw = oi ? Math.hypot(oi.x - this.px, oi.z - this.pz) : 999;
    const plan = this.world.plan(tp), fire = plan.fire!;
    const wind = cyc.state === "day" ? 0.45 : cyc.state === "night" ? 0.6 : 0.35;
    this.sound.update(dt, { x: this.px, y: this.py + this.eye, z: this.pz, yaw: this.yaw }, {
      wind: wind + 0.15 * smooth(0.5, 1, cyc.warn), cold: cyc.state === "night" ? 1 : 0, storm: Math.max(st.k, 0.55 * st.warn ** 3), indoor: this.sheltered ? (this.roofed ? 1 : 0.6) : 0, lowg: this.world.lowgAt(this.px, this.pz)?.k ?? 0,
      dist: { water: dw, base: dBase, mirror: dm, lowg: dl },
    }, {
      water: oi && dw < 60 ? { x: oi.x, y: oi.level, z: oi.z } : undefined, base: dBase < 80 ? { x: fire.x, y: 1.2, z: fire.z } : undefined,
      mirror: mi && dm < 30 ? { x: mi.x, y: mi.ground + 1.6, z: mi.z } : undefined, lowg: lg && dl < 60 ? { x: lg.x, y: this.py + 3, z: lg.z } : undefined,
      spirits: this.spirits.filter((s) => s.dying === 0).map((s) => ({ x: s.x, z: s.z, d: Math.hypot(s.x - this.px, s.z - this.pz) })).concat(this.base?.spirits(this.px, this.pz) ?? []).sort((a, b) => a.d - b.d),
    });
  }

  private devGoto(n: number) {
    const w = this.world, here = [this.px, this.pz] as const;
    if (n === 1) { const r = w.ruinsNear(here[0], here[1], 900).find((s) => s.kind !== "temple"); if (r) { const p = w.plan(r), rm = p.rooms[0]; const c = w.freeSpot((rm.x0 + rm.x1) / 2, (rm.z0 + rm.z1) / 2); const d = p.doors[0]; this.teleport(c[0], c[1], d ? Math.atan2(d.nx, d.nz) : 0); } }
    else if (n === 2) { const t = w.temple, p = w.plan(t), s = p.sanctum!, c = w.freeSpot((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2); this.teleport(c[0], c[1], 0); }
    else if (n === 3) { const p = w.plan(w.temple), f = p.fire!, c = w.freeSpot(f.x + 3, f.z + 3); this.teleport(c[0], c[1], Math.atan2(f.x - c[0], f.z - c[1]) + Math.PI); }
    else if (n === 4) { const o = w.oasesNear(here[0], here[1], 3000)[0], oi = w.oasisInfo(o), a = Math.atan2(here[1] - o.z, here[0] - o.x), c = w.freeSpot(o.x + Math.cos(a) * (oi.shoreR + 2.2), o.z + Math.sin(a) * (oi.shoreR + 2.2)); this.teleport(c[0], c[1], Math.atan2(c[0] - o.x, c[1] - o.z)); }
    else if (n === 5) { const s = w.mirrors.reduce((b, m) => (Math.hypot(m.x - here[0], m.z - here[1]) < Math.hypot(b.x - here[0], b.z - here[1]) ? m : b)); const m = w.mirrorInfo(s); this.teleport(m.x + m.nx * 8, m.z + m.nz * 8, s.yaw); }
    else if (n === 6) { const s = w.lowgs.reduce((b, m) => (Math.hypot(m.x - here[0], m.z - here[1]) < Math.hypot(b.x - here[0], b.z - here[1]) ? m : b)); const a = Math.atan2(here[1] - s.z, here[0] - s.x), c = w.freeSpot(s.x + Math.cos(a) * 46, s.z + Math.sin(a) * 46); this.teleport(c[0], c[1], Math.atan2(c[0] - s.x, c[1] - s.z)); }
    else if (n === 7 || n === 8 || n === 9) { this.t = this.cycle.seek(this.t, n === 7 ? "dawn" : n === 8 ? "day" : "night") + 3; this.exposure = 0; this.exposeMsg = 0; this.say("State: " + (n === 7 ? "Dawn" : n === 8 ? "Day" : "Night")); }
    else if (n === 0) { this.devStorm = !this.devStorm; this.devStormT = this.t; this.say(this.devStorm ? "Sandstorm on" : "Sandstorm off"); }
  }
  teleport(x: number, z: number, yaw = 0) {
    this.climb = "";
    this.px = x; this.pz = z; this.py = this.world.floorAt(x, z, this.world.height(x, z) + 1, this.t); this.jump.y = 0; this.vx = this.vz = 0; this.yaw = yaw; this.pitch = 0;
    for (let i = 0; i < 6; i++) this.pump(true);
  }
  settle(max = 4000) { let n = 0; while (n++ < max && this.pump(true)); }
  forceRun() { this.paused = false; this.ready = true; }
  setLook(yaw: number, pitch = 0) { this.yaw = yaw; this.pitch = pitch; }
  setState(s: State | "storm" | "calm") { if (s === "storm") { this.devStorm = true; this.devStormT = this.t; } else if (s === "calm") this.devStorm = false; else this.t = this.cycle.seek(this.t, s) + 3; }
  info() { return { px: this.px, pz: this.pz, py: this.py, t: this.t, chunks: [...this.entries.values()].filter((e) => e.done).length, calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles, geos: this.renderer.info.memory.geometries, items: this.items, exposure: this.exposure, spirits: this.spirits.length, msg: this.msg }; }

  private untune?: () => void;
  dispose() { this.untune?.();
    this.disposed = true; cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown); window.removeEventListener("keyup", this.onKeyUp); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.onResize);
    document.removeEventListener("pointerlockchange", this.onLockChange); document.removeEventListener("mousemove", this.onMouse); document.removeEventListener("visibilitychange", this.onBlur);
    this.renderer.domElement.removeEventListener("mousedown", this.onClick);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    for (const e of [...this.entries.values()]) this.unload(e);
    for (const s of this.spirits) s.sp.dispose();
    for (const g of this.geoItems.values()) g.dispose();
    this.puffPts.geometry.dispose(); (this.puffPts.material as THREE.Material).dispose(); this.sand.pts.geometry.dispose(); this.sand.mat.dispose(); this.grains.pts.geometry.dispose(); this.grains.mat.dispose(); this.breath.pts.geometry.dispose(); this.breath.mat.dispose();
    this.sky.mesh.geometry.dispose(); this.sky.mat.dispose(); this.wall.mesh.geometry.dispose(); this.wall.mat.dispose(); this.post.mat.dispose(); this.rt.dispose();
    const sh = this.shared; for (const m of [sh.terrain, sh.sand, sh.wall, sh.props, sh.leaf, sh.glow, sh.plate, sh.cloth, sh.water, sh.mirror, sh.mirrorBody]) m.dispose(); sh.plateTex.dispose();
    this.sun.shadow.map?.dispose();
    this.base?.dispose(); this.sound?.dispose(); this.renderer.dispose(); this.renderer.domElement.remove();
    if ((window as unknown as { __l46?: Engine }).__l46 === this) delete (window as unknown as { __l46?: Engine }).__l46;
  }
}
export { G_NORMAL };
export type { Plate };
