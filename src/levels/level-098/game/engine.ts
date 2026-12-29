import { torchClick } from "../../../shared/player/torch-click";
import { tune, isLow } from "../../../shared/system/quality";
// Level 98 engine: the looping street, the diner, the metal door, copies of you, familiar people, residents, exits.
import { trackCamera } from "../../../shared/system/dev-camera";
import { talkReady } from "../../../shared/people/talk";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { bag, hudItems } from "../../../shared/player/inventory";
import { loadCharge, keepCharge } from "../../../shared/player/inventory";
import { applyZoom } from "../../../shared/player/zoom";
import { stepStamina, stepEye, CROUCH_EYE, CROUCH_SPEED, Jump } from "../../../shared/player/move";
import { step as noclip } from "../../../shared/player/noclip";
import { ExitSense } from "../../../shared/system/exit-sense";
import { breathe, warmUp, type Report } from "../../../shared/system/load-step";
import { discover } from "../../../shared/outposts/outposts";
import { loadNum, storeNum } from "../../../shared/saving/save";
import { person, type Person } from "../../../shared/people/diner-people";
import { patron } from "./patron";
import info from "../info";
import { EYE, HALF, L, NEAR, PR, SLOTS, clamp, hash01, hash32, wrapZ, type EngineCallbacks, type HudState } from "./core";
import { buildSegment, circleFree, variantsFor, type Segment } from "./world";
import { createShared, FOG_COLOR, MOON_DIR, type Shared } from "./visuals";
import { Sound } from "./audio";
import type { Mat } from "./mesher";

const RES_NAMES = ["Marge", "Walt", "June", "Otis", "Ruth"];
const RES_LINES: string[][] = [
  ["Evening. Pull up a seat, the coffee's always hot.", "I've been here since... well. Longer than the menu has.", "The restrooms are down the corridor. Some of us never come back from them. In a good way, I think."],
  ["You look like you walked a long way. Sit, sit.", "Don't mind the clatter from the kitchen. Nobody's back there. Nobody ever is.", "The alley at the far end of the street goes somewhere else. I'd go in daylight, if we had any."],
  ["Oh! A new face. Stay as long as you like.", "Some folks leave. Some stay. The seats are warm either way.", "If you sit a while, people turn up. Don't chase them. They don't like being chased."],
  ["Welcome in. Eggs are on, though I've never seen who cooks them.", "That door you came through only stays open a minute. Everyone forgets until it's too late.", "The music? I almost know it. Every night I almost know it."],
  ["There you are. Sorry, I know you, don't I? It'll come to me.", "The street is the same all the way down. Count the lamp posts if you don't believe me.", "Take the booth by the window if you want. The view repeats, but it's pleasant."],
];
const GREET = ["Evening. Come on in.", "Door's open. Come in, sit down.", "Well, look who's here."];
const MURMUR = ["and then he said it was fine", "yes the usual please", "no I don't think so", "it was a long time ago", "pass the sugar down", "I'll have another cup"];
const GARBLE = ["come sit with us it has been so long", "do you remember the house by the water", "you said you would call", "we kept your seat", "it is late, stay a while"];
const SECTORS = (x: number, z: number) => (x < -6.75 && Math.abs(z) < 7.3 && x > -15 ? "Downtown Diner" : x < -15 ? (Math.abs(z - 2.15) < 1.6 || Math.abs(z - 7.15) < 1.6 ? "Bathroom" : "Back corridor") : x > 6.5 && x < 22.6 ? "Alley" : "Street");

interface Res { p: Person; x: number; z: number; yaw: number; sit: boolean; sitY: number; name: string; lines: string[]; li: number; col?: { x0: number; z0: number; x1: number; z1: number; name: string; group: string }; talk: number; spot: number }
interface Fam { p: Person; spot: number; a: number; t: number; say: number }

export class Engine {
  devMode = false;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera: THREE.PerspectiveCamera;
  private seg!: Segment; private shared!: Shared; private sound: Sound | null = null;
  private slots: { g: THREE.Group; doorPivot: THREE.Group[]; variants: Map<string, THREE.Mesh[]>; glass: THREE.Mesh[] }[] = [];
  private geos: THREE.BufferGeometry[] = []; private lights: { l: THREE.PointLight; base: number; slot: number }[] = [];
  private moon!: THREE.DirectionalLight; private torchLight!: THREE.SpotLight; private hemi!: THREE.HemisphereLight;
  private raf = 0; private disposed = false; private ready = false; private last = performance.now(); private fpsAcc = 0; private fpsN = 0; private fps = 60;
  private keys = new Set<string>(); private paused = true; private ignoreMouse = 0;
  private px = 5; private pz = -21.7; private py = 0.15; private vx = 0; private vz = 0; private yaw = 0; private pitch = 0; private eye = EYE;
  private crouch = false; private stride = 0; private bob = 0; private walked = 0; private speedNow = 0; private jump = new Jump();
  private stamina = 1; private sanity = 1; private tired = false; private torchOn = false; private torch = loadCharge();
  private items = bag();
  private msg = ""; private msgT = 0; private prompt = ""; private hudT = 0; private tGame = 0; private tReal = 0;
  private ratio = 1; private maxRatio = 1; private perfT = 0; private perfN = 0;
  private pass = 0; private variantOn = new Set<string>(); private colsActive: { x0: number; z0: number; x1: number; z1: number }[] = [];
  private doorAngle = 0; private doorClosing = false; private doorShut = false; private doorWarned = false; private doorT = 0; private doorCreakT = 0; private forceClose = false;
  private ending = false; private overlay: HTMLDivElement; private cap: HTMLDivElement;
  private seated = -1; private seatT = 0; private seatYaw = 0; private sitCount = 0; private summoned = false; private summonAt = 12; private standing: { x: number; z: number } | null = null;
  private copies: Person[] = []; private lamps: THREE.Group[] = []; private composer?: EffectComposer; private sizeNow = new THREE.Vector2(); private sizeWas = new THREE.Vector2(); private res: Res[] = []; private allRes: Res[] = []; private fams: Fam[] = []; private resSpots = new Set<number>(); private famSpots = new Set<number>();
  private blink = { t: -1, k: 1 }; private murmurT = 5; private greeted = false; private discoveredDiner = false;
  private steam: THREE.Points[] = []; private steamPos = new Float32Array(44 * 3); private steamGeo!: THREE.BufferGeometry; private steamMat!: THREE.PointsMaterial;
  private exitSense = { 6: new ExitSense(info.nearExit["6"]), 103: new ExitSense(info.nearExit["103"]), 5: new ExitSense(info.nearExit["5"]) };
  private bathTimer = 0;

  constructor(private container: HTMLElement, public seed: number, private cb: EngineCallbacks, opts: { from?: number } = {}) {
    void opts;
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.untune = tune(this.renderer);
    this.maxRatio = Math.min(window.devicePixelRatio || 1, 1.25); this.ratio = this.maxRatio;
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h); this.renderer.setClearColor(FOG_COLOR);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.25;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%"; container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(74, w / h, NEAR, 270); this.camera.rotation.order = "YXZ";
    trackCamera(this.camera);
    this.scene.fog = new THREE.FogExp2(FOG_COLOR, 0.011);
    this.overlay = document.createElement("div"); this.overlay.style.cssText = "position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity 2.2s ease;display:flex;align-items:center;justify-content:center;z-index:5";
    this.cap = document.createElement("div"); this.cap.style.cssText = "color:#d8d2c0;font:italic 18px 'Sorts Mill Goudy', serif;text-align:center;max-width:560px;padding:0 24px;opacity:0;transition:opacity 1.2s ease 0.6s"; this.overlay.appendChild(this.cap);
    container.appendChild(this.overlay);
    this.bind(); (window as unknown as { __l98?: Engine }).__l98 = this;
  }

  async load(report: Report) {
    report(0.03); await breathe();
    this.shared = createShared(this.renderer); this.scene.environment = this.shared.env; this.scene.environmentIntensity = 0.55; this.scene.add(this.shared.sky);
    report(0.15); await breathe(); if (this.disposed) return;
    this.seg = buildSegment(this.seed); this.doorAngle = this.seg.door.openAngle; this.geos = [...this.seg.geos.values()];
    report(0.3); await breathe(); if (this.disposed) return;
    this.hemi = new THREE.HemisphereLight(0x5a6c9c, 0x2a2018, 1.5); this.scene.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0xa8bcff, 2.6); this.moon.castShadow = false;
    const sc = this.moon.shadow.camera; sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 1; sc.far = 180; this.moon.shadow.bias = -0.0005; this.moon.shadow.normalBias = 0.04;
    this.scene.add(this.moon, this.moon.target);
    this.torchLight = new THREE.SpotLight(0xfff0d0, 0, 28, 0.55, 0.55, 1.6); this.torchLight.position.set(0, 0, 0); this.camera.add(this.torchLight, this.torchLight.target); this.torchLight.target.position.set(0, 0, -1); this.scene.add(this.camera);
    this.buildSlots(); this.buildLamps(); report(0.5); await breathe(); if (this.disposed) return;
    this.buildPeople(); this.buildParticles(); report(0.7); await breathe(); if (this.disposed) return;
    this.applyVariants(); this.teleport(this.seg.spawn.x, this.seg.spawn.z, this.seg.spawn.yaw); this.pitch = this.seg.spawn.pitch;
    this.frame(0.016, 0); report(0.85); await warmUp(this.renderer, this.scene, this.camera);
    if (this.disposed) return;
    this.ready = true; report(1); this.cb.onHud(this.hud()); this.loop();
  }
  private buildLamps() {
    const iron = new THREE.MeshStandardMaterial({ color: 0x0c0a08, roughness: 0.6 }), glass = new THREE.MeshBasicMaterial({ color: 0xffb04a, fog: false, toneMapped: false });
    glass.color.multiplyScalar(3.5);
    const arm = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 4.7, 0), new THREE.Vector3(-0.45, 4.98, 0), new THREE.Vector3(-0.8, 4.65, 0)]), 16, 0.035, 6);
    const body = new THREE.CylinderGeometry(0.24, 0.14, 0.45, 6), roof = new THREE.ConeGeometry(0.3, 0.22, 6);
    for (let i = 0; i < 7; i++) {
      const g = new THREE.Group(), a = new THREE.Mesh(arm, iron), b = new THREE.Mesh(body, glass), c = new THREE.Mesh(roof, iron), l = new THREE.PointLight(0xff9a2a, 150, 34, 1.9);
      b.position.set(-0.8, 4.38, 0); c.position.set(-0.8, 4.72, 0); l.position.set(-1.6, 4.0, 0);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 4.75, 8), iron), foot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.4, 8), iron);
      post.position.y = 2.37; foot.position.y = 0.2;
      g.add(a, b, c, l, post, foot); this.scene.add(g); this.lamps.push(g);
    }
  }
  private buildSlots() {
    const mats = this.shared.mats;
    for (const i of SLOTS) {
      const g = new THREE.Group(); g.position.z = i * L; const slot = { g, doorPivot: [] as THREE.Group[], variants: new Map<string, THREE.Mesh[]>(), glass: [] as THREE.Mesh[] };
      const near = Math.abs(i) <= 1;
      for (const [key, geo] of this.seg.geos) {
        const [grp, mat] = key.split("|");
        let material: THREE.Material = mats[mat as Mat];
        if (grp === "glassD") material = near ? this.shared.glassNear : this.shared.glassFar;
        const m = new THREE.Mesh(geo, material); m.castShadow = near && grp !== "glassD" && mat !== "sign" && mat !== "blade" && mat !== "lamp" && mat !== "glass"; m.receiveShadow = mat !== "sign" && mat !== "lamp" && mat !== "blade";
        if (grp === "glassD") { m.castShadow = false; m.receiveShadow = false; m.renderOrder = 2; }
        if (grp === "door") {
          let pv = slot.doorPivot[0]; if (!pv) { pv = new THREE.Group(); pv.position.set(this.seg.door.hinge[0], 0, this.seg.door.hinge[1]); g.add(pv); slot.doorPivot.push(pv); } pv.add(m);
        } else if (grp.startsWith("v:")) { const id = grp.slice(2); (slot.variants.get(id) ?? slot.variants.set(id, []).get(id)!).push(m); g.add(m); }
        else g.add(m);
      }
      this.scene.add(g); this.slots.push(slot);
      if (near) {
        for (const ld of this.seg.lights) {
          if (i !== 0 && ld.kind === "rear") continue;
          const l = new THREE.PointLight(ld.color, ld.intensity * 1.7, ld.dist * 1.3, 2); l.position.set(ld.x, ld.y, ld.z + i * L);
          if (i !== 0 && ld.kind === "int" && ld.z > 0) continue;
          if (i !== 0 && ld.kind === "int") l.position.z = i * L;
          if (i !== 0 && ld.kind === "ext" && ld.z > 0) continue;
          if (i !== 0 && ld.kind === "ext") l.position.z = i * L;
          if (ld.kind === "int") { if (i !== 0) continue; l.castShadow = true; l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.004; l.shadow.normalBias = 0.05; }
          this.scene.add(l); this.lights.push({ l, base: ld.intensity * (i !== 0 && ld.kind !== "sign" ? 2.4 : 1.7), slot: i });
        }
      }
    }
  }
  private buildPeople() {
    for (let k = 0; k < 4; k++) { const p = person({ seed: 4242 + this.seed % 97, female: false }); this.scene.add(p.root); this.copies.push(p); }
    const visits = loadNum("l98:visits", 0); storeNum("l98:visits", visits + 1);
    const n = 3 + (hash32(this.seed, visits) % 3);
    const spots = this.seg.spots, cand: { kind: "spot" | "stand"; i: number }[] = [];
    const pickSpots = [spots.findIndex((s) => s.kind === "booth" && s.booth === 0 && s.side === 1), spots.findIndex((s) => s.kind === "booth" && s.booth === 0 && s.side === 0), spots.findIndex((s) => s.kind === "stool" && Math.abs(s.z + 3.7) < 0.1),
      spots.findIndex((s) => s.kind === "stool" && Math.abs(s.z + 1.5) < 0.1), spots.findIndex((s) => s.kind === "booth" && s.booth === 5 && s.side === 0), spots.findIndex((s) => s.kind === "stool" && Math.abs(s.z - 0.7) < 0.1)];
    for (const i of pickSpots) if (i >= 0) cand.push({ kind: "spot", i });
    cand.push({ kind: "stand", i: 0 });
    const order = cand.map((c, i) => ({ c, h: hash32(this.seed, visits, i) })).sort((a, b) => a.h - b.h).map((o) => o.c).slice(0, n);
    order.forEach((c, k) => {
      const p = patron(100 + k * 17 + this.seed % 31, c.kind === "spot"); this.scene.add(p.root);
      const r: Res = { p, x: 0, z: 0, yaw: 0, sit: true, sitY: 0.5, name: RES_NAMES[k], lines: RES_LINES[k], li: 0, talk: 0, spot: -1 };
      if (c.kind === "spot") { const s = spots[c.i]; r.x = s.x; r.z = s.z; r.yaw = s.yaw; r.sitY = s.seatY; r.spot = c.i; this.resSpots.add(c.i); }
      else { r.x = -12.9; r.z = 4.4; r.yaw = Math.PI / 2 * 1 + 0.2; r.sit = false; r.col = { x0: r.x - 0.25, z0: r.z - 0.25, x1: r.x + 0.25, z1: r.z + 0.25, name: "resident", group: "" }; }
      p.root.position.set(r.x, 0, r.z); p.root.rotation.y = r.yaw + Math.PI; p.pose({ sit: r.sit ? 1 : 0, sitY: r.sitY, t: k });
      this.allRes.push(r);
    });
    this.applyPatrons();
  }
  private applyPatrons() {
    const on = this.pass === 0 || hash32(this.seed, this.pass, 98) % 5 === 0;
    this.res = on ? this.allRes : [];
    this.resSpots.clear();
    for (const r of this.allRes) { r.p.root.visible = on; if (on && r.spot >= 0) this.resSpots.add(r.spot); }
  }
  private buildParticles() {
    this.steamGeo = new THREE.BufferGeometry(); this.steamGeo.setAttribute("position", new THREE.BufferAttribute(this.steamPos, 3));
    this.steamMat = new THREE.PointsMaterial({ map: this.shared.sprite, size: 0.55, color: 0xe8e4dc, transparent: true, opacity: 0.1, depthWrite: false, sizeAttenuation: true });
    for (const i of [-1, 0, 1]) { const s = new THREE.Points(this.steamGeo, this.steamMat); s.frustumCulled = false; s.position.z = i * L; this.scene.add(s); this.steam.push(s); }
  }
  private applyVariants() {
    this.variantOn = variantsFor(this.seed, this.pass);
    for (const s of this.slots) { const idx = this.slots.indexOf(s), slotI = SLOTS[idx], on = variantsFor(this.seed, this.pass + slotI); for (const [id, meshes] of s.variants) for (const m of meshes) m.visible = on.has(id); }
    this.applyPatrons();
    this.colsActive = this.seg.cols.filter((c) => !c.group.startsWith("v:") || this.variantOn.has(c.group.slice(2)));
  }

  private bind() {
    const el = this.renderer.domElement;
    window.addEventListener("keydown", this.onKeyDown); window.addEventListener("keyup", this.onKeyUp); window.addEventListener("blur", this.onBlur); window.addEventListener("resize", this.onResize);
    document.addEventListener("pointerlockchange", this.onLockChange); document.addEventListener("mousemove", this.onMouse); document.addEventListener("visibilitychange", this.onBlur); el.addEventListener("mousedown", this.onClick);
  }
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return; this.sound?.resume(); const k = e.code; this.keys.add(k);
    if (k === "Backquote") { this.devMode = !this.devMode; e.preventDefault(); return; }
    if (this.paused || this.ending) return;
    if (this.devMode && /^Digit[1-7]$/.test(k)) { this.dev(Number(k.slice(5))); return; }
    if (k === "KeyE") this.interact();
    const slot = ["Digit1", "Digit2", "Digit4", "Digit5"].indexOf(k);
    if (slot >= 0 && !this.devMode) this.useItem(["almond", "food", "battery", "bandage"][slot]);
    if (k === "KeyF" && (this.torch > 0.02 || this.torchOn)) { this.torchOn = !this.torchOn; torchClick(this.torchOn); }
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onBlur = () => { this.keys.clear(); this.vx = this.vz = 0; };
  private onResize = () => { const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight); this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); };
  private onClick = () => { if (!this.paused && !this.ending) this.interact(); };
  private onLockChange = () => { const locked = document.pointerLockElement === this.renderer.domElement; this.paused = !locked; this.ignoreMouse = 4; this.keys.clear(); this.cb.onLock(locked); };
  private onMouse = (e: MouseEvent) => {
    if (this.paused || document.pointerLockElement !== this.renderer.domElement) return;
    if (this.ignoreMouse > 0) { this.ignoreMouse--; return; }
    let dx = e.movementX, dy = e.movementY; if (!isFinite(dx) || !isFinite(dy) || Math.abs(dx) > 180 || Math.abs(dy) > 180) return;
    dx = clamp(dx, -90, 90); dy = clamp(dy, -90, 90);
    this.yaw -= dx * 0.0021; this.pitch = clamp(this.pitch - dy * 0.0021, -1.4, 1.4);
    if (this.seated >= 0) { const d = ((this.yaw - this.seatYaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; this.yaw = this.seatYaw + clamp(d, -1.3, 1.3); this.pitch = clamp(this.pitch, -0.9, 0.9); }
  };
  lock() {
    const el = this.renderer.domElement; this.sound ??= new Sound(this.seed); this.sound.resume();
    const req = el.requestPointerLock as unknown as (o?: { unadjustedMovement?: boolean }) => Promise<void> | void;
    try { const r = req.call(el, { unadjustedMovement: true }); if (r && typeof (r as Promise<void>).catch === "function") (r as Promise<void>).catch(() => { try { el.requestPointerLock(); } catch { } }); } catch { try { el.requestPointerLock(); } catch { } }
  }
  setTorch(on: boolean) { this.torchOn = on; }

  private loop = () => {
    if (this.disposed || !this.ready) return; this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    this.frame(dt, now / 1000);
  };
  frame(dt: number, tsec: number) {
    this.tReal = tsec;
    if (!this.paused && !this.ending) this.update(dt); else if (this.ending) this.updateWorld(dt);
    else this.updateWorld(dt * 0.2);
    const bob = Math.sin(this.bob) * (this.crouch ? 0.006 : 0.02) * Math.min(1, this.speedNow / 2);
    this.camera.position.set(this.px, this.py + this.eye + bob + this.jump.y, this.pz);
    this.camera.rotation.y = this.yaw; this.camera.rotation.x = this.pitch; this.camera.rotation.z = 0; this.camera.updateMatrixWorld();
    this.shared.sky.position.copy(this.camera.position);
    const snap = 76 / 2048, sx = Math.round(this.px / snap) * snap, sz = Math.round(this.pz / snap) * snap;
    this.moon.target.position.set(sx, 0, sz); this.moon.position.set(sx + MOON_DIR.x * 100, MOON_DIR.y * 100, sz + MOON_DIR.z * 100); this.moon.target.updateMatrixWorld();
    this.torchLight.intensity = this.torchOn && this.torch > 0 ? 55 : 0;
    applyZoom(this.camera);
    if (isLow()) { this.cullLights(); if (this.frameN++ % 4 === 0) this.renderer.shadowMap.needsUpdate = true; this.renderer.render(this.scene, this.camera); }
    else {
      if (!this.composer) {
        this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }));
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.composer.addPass(new OutputPass());
      }
      const csz = this.renderer.getSize(this.sizeNow);
      if (!csz.equals(this.sizeWas)) { this.sizeWas.copy(csz); this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(csz.x, csz.y); }
      this.cullLights();
      if (this.frameN++ % 4 === 0) this.renderer.shadowMap.needsUpdate = true;
      this.composer.render();
    }
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.1; this.cb.onHud(this.hud()); }
  }
  private cullLights() {
    if (!this.pool.length) this.pool = [...this.lights.map((x) => x.l), ...this.lamps.map((g) => g.children.find((c) => c instanceof THREE.PointLight) as THREE.PointLight)].filter((l) => !l.castShadow);
    const reach = (l: THREE.PointLight) => l.getWorldPosition(this.tmp).distanceTo(this.camera.position) - l.distance;
    this.pool.map((l) => [reach(l), l] as const).sort((a, b) => a[0] - b[0]).forEach(([, l], i) => { l.visible = i < 6; });
  }
  private frameN = 0; private pool: THREE.PointLight[] = []; private tmp = new THREE.Vector3();
  private adapt(dt: number) {
    this.perfT += dt; this.perfN++; if (this.perfT < 2) return;
    const fps = this.perfN / this.perfT; this.perfT = 0; this.perfN = 0; let r = this.ratio;
    if (fps < 40) r = Math.max(0.55, r - 0.2); else if (fps > 56) r = Math.min(this.maxRatio, r + 0.1);
    if (Math.abs(r - this.ratio) > 0.01) { this.ratio = r; this.renderer.setPixelRatio(r); this.onResize(); }
  }
  private useItem(id: string) {
    if (!(this.items[id] > 0)) return;
    this.items[id]--; if (this.items[id] <= 0) delete this.items[id];
    if (id === "almond") { this.stamina = Math.min(1, this.stamina + 0.6); this.sanity = Math.min(1, this.sanity + 0.06); this.tired = false; this.say("Almond Water. Cold, and faintly sweet."); }
    else if (id === "food") { this.stamina = Math.min(1, this.stamina + 0.3); this.sanity = Math.min(1, this.sanity + 0.08); this.say("You eat. It helps more than it should."); }
    else if (id === "battery") { this.torch = Math.min(1, this.torch + 0.6); this.say("New batteries in the torch."); }
    else { this.sanity = Math.min(1, this.sanity + 0.04); this.say("You patch yourself up, though nothing here would hurt you."); }
    this.sound?.click();
  }
  private say(m: string, t = 4.5) { this.msg = m; this.msgT = t; }
  private hud(): HudState {
    return { stamina: this.stamina, sanity: this.sanity, items: hudItems(this.items), msg: this.msgT > 0 ? this.msg : "", prompt: this.prompt, torch: this.torch, fps: this.fps, dev: this.devMode,
      pos: `${this.px.toFixed(1)}, ${this.pz.toFixed(1)}  pass ${this.pass}  seed ${this.seed}`, sector: SECTORS(this.px, this.pz) };
  }

  private update(dt: number) {
    this.tGame += dt; this.msgT -= dt;
    const kd = (c: string) => this.keys.has(c);
    if (this.seated < 0 && !this.standing) {
      const want = (kd("KeyW") ? 1 : 0) - (kd("KeyS") ? 1 : 0), side = (kd("KeyD") ? 1 : 0) - (kd("KeyA") ? 1 : 0), moving = want !== 0 || side !== 0;
      this.crouch = kd("KeyC");
      const st = stepStamina(this.stamina, this.tired, !this.crouch && (kd("ShiftLeft") || kd("ShiftRight")), moving, dt);
      if (st.tired && !this.tired) this.say("Out of breath.", 3);
      this.stamina = st.stamina; this.tired = st.tired;
      this.jump.step(!this.crouch && kd("Space"), dt);
      let speed = this.crouch ? CROUCH_SPEED : st.run ? 4.1 : 2.3; if (this.tired) speed *= 0.75;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      let tx = fx * want + rx * side, tz = fz * want + rz * side; const l = Math.hypot(tx, tz); if (l > 0) { tx = (tx / l) * speed; tz = (tz / l) * speed; }
      const k = Math.min(1, dt * (moving ? 9 : 12)); this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k;
      noclip(dt, { x: this.px, z: this.pz, vx: this.vx, vz: this.vz, yaw: this.yaw, keys: this.keys, to: 0, solid: () => false, dev: this.devMode });
      const ox = this.px, oz = this.pz; this.move(this.vx * dt, this.vz * dt);
      const d = Math.hypot(this.px - ox, this.pz - oz); this.walked += d; this.stride += d; this.speedNow = d / Math.max(dt, 1e-4); this.bob += this.speedNow * dt * 2.6;
      if (this.stride > (st.run ? 1.9 : 1.45)) { this.stride = 0; const fl = this.seg.floorY(this.px, this.pz), inD = this.px < -6.75; this.sound?.step(inD ? 1 : fl > 0.1 ? 2 : 0, st.run, this.crouch); }
      this.eye = stepEye(this.eye, this.crouch ? CROUCH_EYE : EYE, dt);
    } else if (this.seated >= 0) {
      const sp = this.seg.spots[this.seated]; this.eye = stepEye(this.eye, sp.eye, dt); this.speedNow = 0; this.stamina = Math.min(1, this.stamina + dt * 0.25); this.crouch = false;
      this.px += (sp.x - this.px) * Math.min(1, dt * 5); this.pz += (sp.z - this.pz) * Math.min(1, dt * 5);
    } else if (this.standing) { this.px += (this.standing.x - this.px) * Math.min(1, dt * 6); this.pz += (this.standing.z - this.pz) * Math.min(1, dt * 6); this.eye = stepEye(this.eye, EYE, dt); if (Math.hypot(this.standing.x - this.px, this.standing.z - this.pz) < 0.05) this.standing = null; }
    if (this.pz > HALF) { this.pz -= L; this.pass++; this.applyVariants(); } else if (this.pz < -HALF) { this.pz += L; this.pass--; this.applyVariants(); }
    const fl = this.seg.floorY(this.px, this.pz); this.py += (fl - this.py) * Math.min(1, dt * 12);
    this.updateWorld(dt);
    this.adapt(dt);
  }
  private move(dx: number, dz: number) {
    const dyn = this.dynCols();
    const solve = (x: number, z: number) => {
      for (let it = 0; it < 3; it++) for (const list of [this.colsActive, dyn]) for (const c of list) {
        if (x < c.x0 - PR || x > c.x1 + PR || z < c.z0 - PR || z > c.z1 + PR) continue;
        const nx = clamp(x, c.x0, c.x1), nz = clamp(z, c.z0, c.z1), ddx = x - nx, ddz = z - nz, d2 = ddx * ddx + ddz * ddz;
        if (d2 >= PR * PR) continue;
        if (d2 > 1e-9) { const d = Math.sqrt(d2); x = nx + (ddx / d) * PR; z = nz + (ddz / d) * PR; }
        else { const l = x - c.x0, r = c.x1 - x, t = z - c.z0, b = c.z1 - z, m = Math.min(l, r, t, b); if (m === l) x = c.x0 - PR; else if (m === r) x = c.x1 + PR; else if (m === t) z = c.z0 - PR; else z = c.z1 + PR; }
      }
      return [x, z] as const;
    };
    const [x, z] = solve(this.px + dx, this.pz + dz);
    this.px = clamp(x, -18.6, 17.8); this.pz = z;
  }
  private dynCols() {
    const out: { x0: number; z0: number; x1: number; z1: number }[] = [];
    if (this.doorAngle > 0.08) for (const k of [-1, 0, 1]) { const [hx, hz] = this.seg.door.hinge, a = this.doorAngle, ex = hx - Math.sin(a) * 1.0, ez = hz + k * L + Math.cos(a) * 1.0; out.push({ x0: Math.min(hx, ex) - 0.04, x1: Math.max(hx, ex) + 0.04, z0: Math.min(hz + k * L, ez) - 0.04, z1: Math.max(hz + k * L, ez) + 0.04 }); }
    for (const r of this.res) if (r.col) out.push(r.col);
    return out;
  }
  private nearestCopyZ(z: number) { return this.pz + wrapZ(z - this.pz); }

  private updateWorld(dt: number) {
    const t = this.tReal || this.tGame, sd = this.seg;
    const inDiner = this.px < -6.75 && this.px > -15 && Math.abs(this.pz) < 7.3;
    if (inDiner && !this.discoveredDiner) { this.discoveredDiner = true; discover("l98-patrons"); }
    if (!this.paused && !this.ending) {
      if (inDiner || this.px < -15) this.sanity = Math.min(1, this.sanity + dt * (this.seated >= 0 ? 0.006 : 0.0025)); else this.sanity = Math.max(0.35, this.sanity - dt * 0.0006);
      keepCharge(this.torch);
      if (this.torchOn) this.torch = Math.max(0, this.torch - dt / 1500);
    }
    const fog = this.scene.fog as THREE.FogExp2;
    this.hemi.color.set(0x5a3c1c); this.hemi.groundColor.set(0x120a05); this.hemi.intensity = 0.45; this.moon.intensity = 0.18; this.scene.environmentIntensity = 0.16;
    fog.color.set(FOG_COLOR); fog.density = 0.017;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.domElement.style.filter = "sepia(0.55) saturate(1.15)";
    const along = this.pass * L, first = Math.round((this.pz + along) / 40) - 3;
    this.lamps.forEach((g, i) => { g.position.z = (first + i) * 40 + 14 - along;
      const west = (first + i) & 1; g.position.x = west ? -4.09 : 4.09; g.rotation.y = west ? Math.PI : 0;
      const dx = this.px - g.position.x, dz = this.pz - g.position.z, d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 0.35) { this.px = g.position.x + (dx / d) * 0.35; this.pz = g.position.z + (dz / d) * 0.35; } });
    this.updateDoor(dt);
    if (this.blink.t >= 0) { this.blink.t += dt; const b = this.blink.t; this.blink.k = b < 0.18 ? 1 - b / 0.18 : b < 1.35 ? 0.02 : b < 1.85 ? 0.02 + (b - 1.35) / 0.5 * 0.98 : 1; if (b > 1.9) { this.blink.t = -1; this.blink.k = 1; } }
    const flick = 1 - 0.025 * (Math.sin(t * 7.1) * Math.sin(t * 3.3 + 1) > 0.6 ? 1 : 0);
    const lk = this.blink.k * flick;
    for (const L2 of this.lights) L2.l.intensity = L2.base * lk;
    for (const m of this.shared.lampMats) m.color.setScalar(0.04 + 1.6 * lk * (m === this.shared.mats.lamp || inDiner ? 1 : 0.5));
    (this.shared.glassFar as THREE.MeshBasicMaterial).color.setRGB(1.0 * lk, 0.86 * lk, 0.55 * lk);
    const seatedSp = this.seated >= 0 ? sd.spots[this.seated] : null;
    const crouchK = clamp((EYE - this.eye) / (EYE - CROUCH_EYE), 0, 1);
    this.copies.forEach((p, i) => {
      const k = [-1, 1, -2, 2][i], zz = this.pz + k * L;
      p.root.position.set(this.px, seatedSp ? 0 : this.py, zz); p.root.rotation.y = this.yaw + Math.PI;
      p.pose({ phase: this.walked * Math.PI / 0.72, speed: this.speedNow, crouch: seatedSp ? 0 : crouchK, sit: seatedSp ? 1 : 0, sitY: seatedSp ? seatedSp.seatY : 0.5, headPitch: -this.pitch * 0.8, headYaw: 0, t });
    });
    const lookAt = (r: { x: number; z: number }) => Math.atan2(this.px - r.x, this.pz - r.z);
    for (const r of this.res) {
      const d = Math.hypot(this.px - r.x, this.pz - r.z), toP = lookAt(r) - (r.yaw + Math.PI);
      const norm = ((toP + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      r.talk = Math.max(0, r.talk - dt);
      r.p.pose({ sit: r.sit ? 1 : 0, sitY: r.sitY, headYaw: d < 6 ? clamp(norm, -1.0, 1.0) * 0.8 : Math.sin(t * 0.3 + r.x) * 0.2, headPitch: 0.03, talk: r.talk > 0 ? 1 : 0.0, t: t + r.x });
    }
    if (inDiner && !this.paused) {
      this.murmurT -= dt; if (this.murmurT <= 0 && this.res.length) { this.murmurT = 5 + Math.random() * 8; const r = this.res[Math.floor(Math.random() * this.res.length)]; r.talk = 2.2; this.sound?.speak([r.x, 1.3, r.z], MURMUR[Math.floor(Math.random() * MURMUR.length)], "murmur", r.p.root.rotation.y > 0 ? 190 : 120); }
      if (!this.greeted && Math.hypot(this.px + 8.5, this.pz) < 3.5) { this.greeted = true; const r = this.res[0]; if (r) { r.talk = 2.5; this.say(`${r.name}: "${GREET[hash32(this.seed) % GREET.length]}"`, 5); this.sound?.speak([r.x, 1.4, r.z], GREET[hash32(this.seed) % GREET.length], "clear", 130); } }
    }
    this.updateFamiliar(dt, t);
    if (this.seated >= 0 && !this.paused) {
      this.seatT += dt;
      if (!this.summoned && this.seatT > this.summonAt) { this.summoned = true; if (hash01(this.seed, this.sitCount, 77) < 0.78) this.summon(); }
    }
    if (!this.ending && !this.paused) for (const b of sd.diner.baths) if (Math.hypot(this.px - b.x, this.pz - b.z) < b.r) { this.bathTimer += dt; if (this.bathTimer > 0.4) this.leave(103, "The bathroom door swings shut behind you. The tile hums under your feet, and the light goes pale."); } 
    if (!this.paused && !this.ending && this.px > sd.alley.x && Math.abs(this.pz - sd.alley.z) < 0.55) this.leave(6, "The alley narrows and turns. You walk out onto a street you almost recognise.");
    this.prompt = this.paused ? "" : this.computePrompt();
    if (!this.paused && !this.ending) this.exitLines();
    this.audio(dt, inDiner); this.particles(t);
  }
  private exitLines() {
    const spots: [number, number, number, boolean][] = [[2, -23.75, 5, !this.doorShut && this.doorAngle > 0.3], [16.9, 22, 6, true], [-16.6, 4.65, 103, true]];
    let best: [number, number, number, boolean] | null = null, bd = 1e9;
    for (const s of spots) { if (!s[3]) continue; const d = Math.hypot(s[0] - this.px, wrapZ(s[1] - this.pz)); if (d < bd) { bd = d; best = s; } }
    if (!best) return;
    const es = this.exitSense[best[2] as 5 | 6 | 103], line = es.check(bd, this.tGame, this.msgT > 0);
    if (line) this.say(line, 5);
  }
  private updateDoor(dt: number) {
    const open0 = this.seg.door.openAngle;
    if (!this.doorClosing && !this.doorShut) {
      this.doorT += dt;
      if (!this.doorWarned && this.doorT > 38 && this.doorAngle > 0.3) { this.doorWarned = true; this.say("Somewhere behind you, the metal door's hinges begin to cry. It won't stay open much longer.", 7); this.sound?.creak(this.doorPos(), 0.12); }
      if (this.doorT > 60 || this.forceClose) { this.doorClosing = true; this.doorCreakT = 0; }
    }
    if (this.doorClosing) {
      this.doorAngle = Math.max(0, this.doorAngle - dt * (open0 / 6.5) * (0.6 + 0.8 * (this.doorAngle / open0)));
      this.doorCreakT -= dt; if (this.doorCreakT <= 0) { this.doorCreakT = 0.7 + Math.random() * 0.9; this.sound?.creak(this.doorPos(), 0.16); }
      if (this.doorAngle <= 0) { this.doorAngle = 0; this.doorClosing = false; this.doorShut = true; this.sound?.thud(this.doorPos()); this.say("The metal door slams shut. There is no handle on this side.", 6); }
    }
    for (const s of this.slots) for (const pv of s.doorPivot) pv.rotation.y = -this.doorAngle;
  }
  private doorPos(): [number, number, number] { return [2.1, 1.2, this.nearestCopyZ(this.seg.door.zc)]; }

  private facing(x: number, z: number) { const dx = x - this.px, dz = z - this.pz, d = Math.hypot(dx, dz) || 1; return (dx * -Math.sin(this.yaw) + dz * -Math.cos(this.yaw)) / d; }
  private target(): { kind: "door" | "seat" | "res" | "stand"; i: number; d: number } | null {
    let best: { kind: "door" | "seat" | "res" | "stand"; i: number; d: number } | null = null;
    const take = (k: "door" | "seat" | "res" | "stand", i: number, d: number) => { if (!best || d < best.d) best = { kind: k, i, d }; };
    if (this.seated >= 0) return { kind: "stand", i: this.seated, d: 0 };
    const dz = wrapZ(this.seg.door.zc - this.pz), dd = Math.hypot(2 - this.px, dz);
    if (dd < 1.9 && this.facing(2, this.pz + dz) > 0.25) take("door", 0, dd);
    this.seg.spots.forEach((s, i) => { if (this.resSpots.has(i) || this.famSpots.has(i)) return; const d = Math.hypot(s.x - this.px, s.z - this.pz); if (d < 1.55 && this.facing(s.x, s.z) > 0.35) take("seat", i, d + 0.1); });
    this.res.forEach((r, i) => { const d = Math.hypot(r.x - this.px, r.z - this.pz); if (d < 2.4 && this.facing(r.x, r.z) > 0.55) take("res", i, d); });
    return best;
  }
  private computePrompt(): string {
    if (this.ending) return "";
    const t = this.target(); if (!t) return "";
    if (t.kind === "stand") return "E  Stand up";
    if (t.kind === "seat") return "E  Sit down";
    if (t.kind === "res") return `E  Talk to ${this.res[t.i].name}`;
    return this.doorShut || this.doorAngle < 0.3 ? "The metal door is shut. It has no handle on this side." : "E  Go back through the metal door";
  }
  private interact() {
    const t = this.target(); if (!t) return;
    if (t.kind === "stand") this.stand();
    else if (t.kind === "seat") this.sit(t.i);
    else if (t.kind === "res") { if (!talkReady()) return; const r = this.res[t.i], line = r.lines[r.li++ % r.lines.length]; r.talk = 4.5; this.say(`${r.name}: "${line}"`, 7); const dur = this.sound?.speak([r.x, 1.4, r.z], line, "clear", r.p.root.rotation.y !== 0 && t.i % 2 ? 195 : 118) ?? 3; r.talk = dur; }
    else if (!this.doorShut && this.doorAngle > 0.3) this.leave(5, "You step back through the metal door. It swings shut behind you.");
    else { this.say("It's shut. There is no handle on this side.", 3); this.sound?.thud(this.doorPos()); }
  }
  private sit(i: number) {
    const s = this.seg.spots[i]; this.seated = i; this.seatT = 0; this.summoned = false; this.sitCount++; this.summonAt = 9 + hash01(this.seed, this.sitCount, 5) * 8; this.seatYaw = s.yaw;
    this.yaw = s.yaw; this.pitch = 0; this.vx = this.vz = 0; this.sound?.squeak(); this.say("You sit. The seat is warm, as if someone just left.", 4);
  }
  private stand() {
    const i = this.seated; if (i < 0) return; const st = this.seg.stands[i]; this.standing = { x: st.x, z: st.z }; this.seated = -1; this.sound?.squeak();
  }
  private summon() {
    const spots = this.seg.spots, me = this.seated >= 0 ? spots[this.seated] : null, ref = me ? { x: me.x, z: me.z } : { x: this.px, z: this.pz };
    const free = spots.map((s, i) => ({ s, i })).filter(({ s, i }) => s.kind === "booth" && !this.resSpots.has(i) && !this.famSpots.has(i) && i !== this.seated)
      .sort((a, b) => (Math.hypot(a.s.x - ref.x, a.s.z - ref.z) + (me && a.s.booth === me.booth ? 6 : 0)) - (Math.hypot(b.s.x - ref.x, b.s.z - ref.z) + (me && b.s.booth === me.booth ? 6 : 0)));
    for (let k = this.fams.length - 1; k >= 0; k--) this.removeFam(k);
    const n = 1 + (hash32(this.seed, this.sitCount, 6) % 3);
    for (const { s, i } of free.slice(0, n)) {
      const p = person({ seed: 900 + i * 13 + this.sitCount * 7, blur: true, female: (i + this.sitCount) % 2 === 0 }); this.scene.add(p.root); p.root.position.set(s.x, 0, s.z); p.root.rotation.y = s.yaw + Math.PI; p.pose({ sit: 1, sitY: s.seatY }); p.fade(0);
      this.fams.push({ p, spot: i, a: 0, t: 0, say: 1.5 + Math.random() * 2 }); this.famSpots.add(i);
    }
    if (this.fams.length) this.say("Someone has slid into a booth nearby. You almost know them.", 5);
  }
  private updateFamiliar(dt: number, t: number) {
    for (let k = this.fams.length - 1; k >= 0; k--) {
      const f = this.fams[k], s = this.seg.spots[f.spot]; f.t += dt; f.a = Math.min(1, f.a + dt * 0.7); f.p.fade(f.a * (0.92 + 0.08 * Math.sin(t * 3 + k)));
      const d = Math.hypot(this.px - s.x, this.pz - s.z);
      f.p.pose({ sit: 1, sitY: s.seatY, talk: 1, t: t + k * 2, headYaw: clamp(Math.atan2(this.px - s.x, this.pz - s.z) - (s.yaw + Math.PI), -1, 1) * 0.6 });
      f.say -= dt; if (f.say <= 0 && f.a > 0.8 && d < 14) { f.say = 4 + Math.random() * 4; this.sound?.speak([s.x, 1.25, s.z], GARBLE[Math.floor(Math.random() * GARBLE.length)], "garbled", k % 2 ? 105 : 190); }
      if (this.seated < 0 && d < 2.0 && f.a > 0.5 && this.blink.t < 0 && !this.ending) { this.vanishAll(); break; }
      if (f.t > 75) this.removeFam(k);
    }
  }
  private vanishAll() {
    this.blink.t = 0; this.sound?.buzz(1.9); this.sanity = Math.max(0.3, this.sanity - 0.04);
    window.setTimeout(() => { if (this.disposed) return; for (let k = this.fams.length - 1; k >= 0; k--) this.removeFam(k); }, 360);
    this.say("The lights blink off. When they hum back on, the booths are empty.", 5);
  }
  private removeFam(k: number) { const f = this.fams[k]; if (!f) return; this.scene.remove(f.p.root); f.p.dispose(); this.famSpots.delete(f.spot); this.fams.splice(k, 1); }

  private leave(to: number, caption: string) {
    if (this.ending) return; this.ending = true; this.cap.textContent = caption; this.say(caption, 6);
    requestAnimationFrame(() => { this.overlay.style.opacity = "1"; this.cap.style.opacity = "1"; });
    window.setTimeout(() => { if (!this.disposed) this.cb.onExit(to); }, 3600);
  }

  private audio(dt: number, inDiner: boolean) {
    if (!this.sound) return; if (this.sound.broken) { this.sound.dispose(); this.sound = new Sound(this.seed); this.sound.resume(); }
    const zr = (z: number) => this.nearestCopyZ(z);
    let indoor = inDiner ? 1 : this.px < -15 ? 0.8 : 0; if (!indoor && this.px < -3.5 && this.px > -6.7 && Math.abs(wrapZ(this.pz)) < 6) indoor = 0.12;
    const hatch = Math.hypot(this.px + 12.8, this.pz + 3);
    this.sound.update(dt, this.px, this.py + this.eye, this.pz, this.yaw, indoor, inDiner ? hatch : 20, { jukebox: [-13.9, 1.2, zr(2.9)], kitchen: [-14, 1.7, zr(-3)], stove: [-14.3, 1, zr(-3.1)] }, 0);
  }
  private particles(t: number) {
    for (let i = 0; i < 44; i++) { const ph = (t * 0.22 + i * 0.0233 * 10) % 1, h = hash01(i, 5); this.steamPos[i * 3] = -14.3 + ph * (1.5 + h * 0.6); this.steamPos[i * 3 + 1] = 0.98 + ph * (0.8 + h * 0.5); this.steamPos[i * 3 + 2] = -3.1 + Math.sin(i * 7.3 + t * 0.5) * 0.35 * ph + (h - 0.5) * 0.5; }
    (this.steamGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true; this.steamMat.opacity = 0.09 * this.blink.k;
  }

  teleport(x: number, z: number, yaw: number) { this.px = x; this.pz = z; this.yaw = yaw; this.pitch = 0; this.vx = this.vz = 0; this.py = this.seg.floorY(x, z); this.seated = -1; this.standing = null; }
  private dev(n: number) {
    const tp = this.seg.teleports;
    if (n === 1) this.teleport(...(tp.spawn as [number, number, number]));
    else if (n === 2) this.teleport(...(tp.diner as [number, number, number]));
    else if (n === 3) this.teleport(...(tp.booth as [number, number, number]));
    else if (n === 4) this.teleport(...(tp.bathroom as [number, number, number]));
    else if (n === 5) this.teleport(...(tp.alley as [number, number, number]));
    else if (n === 6) { this.summoned = true; this.summon(); }
    else if (n === 7) this.forceClose = true;
  }
  devCommand(n: number) { this.dev(n); }
  advance(sec: number, dt = 0.05) { for (let t = 0; t < sec; t += dt) { this.tReal += dt; this.update(dt); } }
  interactNow() { this.interact(); }
  forceActive() { this.paused = false; this.sound ??= null; }
  sitNearest() { let b = -1, bd = 9; this.seg.spots.forEach((s, i) => { const d = Math.hypot(s.x - this.px, s.z - this.pz); if (d < bd && !this.resSpots.has(i)) { bd = d; b = i; } }); if (b >= 0) this.sit(b); }
  look(yaw: number, pitch = 0) { this.yaw = yaw; this.pitch = pitch; }
  state() { return { px: this.px, pz: this.pz, pass: this.pass, doorAngle: this.doorAngle, seated: this.seated, fams: this.fams.length, res: this.res.length, tGame: this.tGame, calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles, geos: this.renderer.info.memory.geometries, tex: this.renderer.info.memory.textures, lights: this.lights.length, blink: this.blink.t }; }
  getSeg() { return this.seg; }
  press(code: string, down = true) { if (down) this.keys.add(code); else this.keys.delete(code); }
  circleFree(x: number, z: number) { return circleFree(this.seg.cols, x, z, PR - 0.005, this.variantOn); }
  yawNow() { return this.yaw; }

  private untune?: () => void;
  dispose() { this.untune?.();
    this.disposed = true; cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown); window.removeEventListener("keyup", this.onKeyUp); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.onResize);
    document.removeEventListener("pointerlockchange", this.onLockChange); document.removeEventListener("mousemove", this.onMouse); document.removeEventListener("visibilitychange", this.onBlur);
    this.renderer.domElement.removeEventListener("mousedown", this.onClick);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    for (const p of [...this.copies, ...this.allRes.map((r) => r.p), ...this.fams.map((f) => f.p)]) p.dispose();
    for (const g of this.geos) g.dispose();
    this.shared?.disposables.forEach((d) => d.dispose()); this.shared?.glassNear.dispose(); this.shared?.glassFar.dispose(); this.shared?.env.dispose();
    this.steamGeo?.dispose(); this.steamMat?.dispose();
    for (const l of this.lights) l.l.dispose(); this.moon?.shadow.map?.dispose();
    this.sound?.dispose(); this.composer?.dispose(); this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
    if ((window as unknown as { __l98?: Engine }).__l98 === this) delete (window as unknown as { __l98?: Engine }).__l98;
  }
}
