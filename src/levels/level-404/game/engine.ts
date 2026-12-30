import { HeadMotion } from "../../../shared/player/head";
import { torchClick } from "../../../shared/player/torch-click";
import { tune } from "../../../shared/system/quality";
import { trackCamera } from "../../../shared/system/dev-camera";
import * as THREE from "three";
import { step as noclip } from "../../../shared/player/noclip";
import { makeGlitch } from "../../../ENDINGS/glitch";
import { bag, hudItems, ITEM_NAMES } from "../../../shared/player/inventory";
import { applyZoom } from "../../../shared/player/zoom";
import { Jump, stepStamina, CROUCH_EYE, CROUCH_SPEED, stepEye } from "../../../shared/player/move";
import { breathe, warmUp, type Report } from "../../../shared/system/load-step";
import { CH, DNAMES, EYE, FOG_END, MINI, MOUND, NEAR, PR, SUN, clamp, districtAt, edgeDist, edgeR, hash01, hash32, smooth, type EngineCallbacks, type HudState } from "./core";
import { World, topAt, type Feat, type Solid } from "./world";
import { buildChunk, type Built } from "./mesher";
import { SH_N, SH_TEX, ShadowBaker } from "./light";
import { createShared, makeAtlas, makeFigureTexture, makeMotes, makeScreenTexture, makeShadowTexture, makeSky, makeSkyFloor, makeSolidMaterial, makeTerrainMaterial, type Shared } from "./visuals";
import { Sound } from "./audio";
import { FrozenPanel } from "./illusions";

const R_LOAD = 4, PARTS_STUT = 0.9, FALL = 11;
const FALL_LINES: [number, string][] = [[2.4, "you are still falling."], [4.6, "she laughed in hexadecimal and took your hand."], [6.8, "aren't you happy? aren't you excited?"], [8.8, "come home."]];
interface Entry {
  cx: number; cz: number; key: string; built?: Built; baker?: ShadowBaker; group?: THREE.Group; geos: THREE.BufferGeometry[]; mats: THREE.Material[]; texs: THREE.Texture[];
  feats: Feat[]; gates: { id: string; mesh: THREE.Mesh; base: number }[]; anams: { id: string; mat: THREE.ShaderMaterial; mesh: THREE.Mesh }[]; stuts: { mesh: THREE.Mesh; k: number; id: string }[]; screens: { draw: (on: boolean) => void }[]; emits: { kind: string; x: number; y: number; z: number }[];
}
const SCREEN_LINES = ["> hello?", "> nothing is saved here.", "> nothing needs to be.", "> you can stay as long as", "> the day stays nice.", "> "];
const DISTRICT_LINES = ["", "the rooms here have been cut open, and still they hold.", "things finish themselves as you come close.", "the ground ahead is only an idea of ground."];

export class Engine {
  private head = new HeadMotion();
  devMode = false; reduce = false;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera: THREE.PerspectiveCamera; private root = new THREE.Group();
  private sh: Shared; private world: World; private matSolid: THREE.ShaderMaterial; private matCursor: THREE.ShaderMaterial; private glassMat: THREE.MeshBasicMaterial;
  private sky: THREE.Mesh; private skyFloor: THREE.Mesh; private skyFig: THREE.Group; private motes: ReturnType<typeof makeMotes>; private youFig: THREE.Group;
  private heavy = false;
  private kept = new Map<string, THREE.Material>();
  private entries = new Map<string, Entry>(); private pinned = new Map<string, number>();
  private sound: Sound | null = null; private raf = 0; private disposed = false; private last = performance.now(); private fps = 60; private fpsAcc = 0; private fpsN = 0;
  private keys = new Set<string>(); private paused = true; private ignoreMouse = 0; private ready = false; private testMode = false;
  private px = 0; private py = 0; private pz = 0; private vx = 0; private vz = 0; private vy = 0; private yaw = 0; private pitch = 0; private eye = EYE; private bob = 0; private stride = 0;
  private stamina = 1; private tired = false; private sanity = 1; private crouch = false; private torchOn = false; private jump = new Jump();
  private items = bag();
  private msg = ""; private msgT = 0; private prompt = ""; private hudT = 0; private tGame = 0; private idleT = 0; private seenDistrict = 0; private edgeMsg = 0;
  private motion = 0; private yawRate = 0; private lastYaw = 0; private lastPitch = 0; private upV = new THREE.Vector3(0, 1, 0);
  private falling = false; private fallT = 0; private ended = false; private fallLine = 0; private fx: ReturnType<typeof makeGlitch> | null = null;
  private orbitAcc = new Map<string, number>(); private orbitPrev = new Map<string, number>(); private orbitCool = 0; private towerCool = 0;
  private gateOpen = new Map<string, number>(); private anamHold = new Map<string, number>(); private anamMorph = new Map<string, number>(); private anamLocked = new Set<string>();
  private zoom: { t: number; px: number; pz: number; py: number } | null = null; private stutT = 0; private stutStep = 0; private blinkT = 0;
  private hist: { t: number; x: number; z: number }[] = []; private shadow: THREE.Mesh; private shadowGo = { on: false, t: 0, x: 0, z: 0, dx: 0, dz: 0, next: 60 };
  private gaius: THREE.Mesh; private gaiusState = { vis: 0, t: 70, x: 0, z: 0, up: false, life: 0 };
  private post: { rtA: THREE.WebGLRenderTarget; rtB: THREE.WebGLRenderTarget[]; scene: THREE.Scene; cam: THREE.OrthographicCamera; mat: THREE.ShaderMaterial; copy: THREE.ShaderMaterial; quad: THREE.Mesh; i: number; valid: boolean } | null = null;
  private smear = 0; private pruneT = 1;
  private panel!: FrozenPanel; private snap: string | null = null;

  constructor(private container: HTMLElement, public seed: number, private cb: EngineCallbacks) {
    this.testMode = /[?&]test\b/.test(location.search);
    try { this.reduce = localStorage.getItem("l404:reduce") === "1" || (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches && localStorage.getItem("l404:reduce") !== "0"); } catch { }
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.untune = tune(this.renderer);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); this.renderer.setSize(w, h); this.renderer.setClearColor(0xe6e8ea);
    this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%"; container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(74, w / h, NEAR, 560); this.camera.rotation.order = "YXZ";
    trackCamera(this.camera);
    this.sh = createShared(); this.world = new World(seed);
    this.sh.uEdgeP.value.set(...this.world.edgeP); this.sh.uAtlas.value = makeAtlas();
    this.matSolid = makeSolidMaterial(this.sh); this.matCursor = makeSolidMaterial(this.sh, { double: true, blink: true });
    this.glassMat = new THREE.MeshBasicMaterial({ color: 0xe9f1f3, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
    this.sky = makeSky(this.sh); this.scene.add(this.sky); this.skyFloor = makeSkyFloor(this.sh); this.scene.add(this.skyFloor);
    this.scene.add(this.root);
    this.panel = new FrozenPanel(this.scene, this.camera); this.scene.add(this.camera);
    this.motes = makeMotes(170); this.scene.add(this.motes.pts);
    const figMat = new THREE.MeshBasicMaterial({ color: 0x3b3d44, transparent: true, opacity: 1 });
    const mkFig = () => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.9, 4, 10), figMat); b.position.y = 0.95; const hd = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), figMat); hd.position.y = 1.65; g.add(b, hd); return g; };
    this.youFig = mkFig(); this.youFig.visible = false; this.scene.add(this.youFig);
    this.skyFig = mkFig(); this.skyFig.scale.setScalar(5); this.skyFig.visible = false; this.scene.add(this.skyFig);
    const sg = new THREE.PlaneGeometry(0.9, 3.4, 4, 10), sc = document.createElement("canvas"); sc.width = 32; sc.height = 128;
    const sx = sc.getContext("2d")!; const grd = sx.createLinearGradient(0, 0, 0, 128); grd.addColorStop(0, "rgba(40,44,52,0.62)"); grd.addColorStop(1, "rgba(40,44,52,0.05)"); sx.fillStyle = grd; sx.beginPath(); sx.arc(16, 12, 7, 0, 7); sx.fill(); sx.fillRect(9, 20, 14, 52); sx.fillRect(9, 72, 5, 50); sx.fillRect(18, 72, 5, 50);
    this.shadow = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.shadow.frustumCulled = false; this.shadow.renderOrder = 2; this.scene.add(this.shadow);
    const gm = new THREE.MeshBasicMaterial({ map: makeFigureTexture(true), transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0 });
    this.gaius = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.9), gm); this.gaius.visible = false; this.scene.add(this.gaius);
    this.root.matrixAutoUpdate = true;
    this.px = 0; this.pz = -35.5; this.yaw = 0; this.pitch = 0.12;
    this.bind();
    (window as unknown as { __l404?: Engine }).__l404 = this;
  }
  setReduce(b: boolean) { this.reduce = b; try { localStorage.setItem("l404:reduce", b ? "1" : "0"); } catch { } this.say(b ? "The glitches settle. Everything moves more gently." : "The glitches come back to full strength."); }
  getWorld() { return this.world; }
  async load(report: Report) {
    this.py = this.world.floorAt(this.px, this.pz, 0.5);
    while (!this.ready) { this.preload(); const need = this.needed(); report(0.95 * need.filter(([x, z]) => this.entries.get(x + "," + z)?.group).length / need.length); await breathe(); if (this.disposed) return; }
    report(0.97); await warmUp(this.renderer, this.scene, this.camera); if (this.disposed) return;
    report(1); this.cb.onHud(this.hud()); this.loop();
    if (this.testMode) { this.paused = false; }
  }
  lock() {
    this.sound ??= new Sound(); this.sound.resume();
    try { this.renderer.domElement.requestPointerLock(); } catch { }
  }

  private bind() {
    window.addEventListener("keydown", this.onKeyDown); window.addEventListener("keyup", this.onKeyUp); window.addEventListener("blur", this.onBlur); window.addEventListener("resize", this.onResize);
    document.addEventListener("pointerlockchange", this.onLockChange); document.addEventListener("mousemove", this.onMouse); document.addEventListener("visibilitychange", this.onBlur);
    this.renderer.domElement.addEventListener("mousedown", this.onClick);
  }
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return; this.sound?.resume(); const k = e.code; this.keys.add(k);
    if (k === "Backquote") { this.devMode = !this.devMode; e.preventDefault(); this.cb.onHud(this.hud()); this.hudT = 0.1; return; }
    if (this.paused || this.ending()) return;
    if (this.devMode && /^Digit[1-9]$/.test(k)) { this.devGoto(Number(k.slice(5))); return; }
    if (k === "KeyF") { torchClick(true); this.say("The torch clicks. Nothing. It has never been dark here."); }
    if (k === "KeyG") this.setReduce(!this.reduce);
    if (k === "KeyE") this.interact();
    const idx = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6"].indexOf(k);
    if (idx >= 0 && !this.devMode) this.useItem(["almond", "food", "flash", "battery", "bandage", "bottle"][idx]);
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onBlur = () => { this.keys.clear(); this.vx = this.vz = 0; };
  private onResize = () => { const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight); this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.post = null; };
  private onClick = () => { if (!this.paused && !this.ending()) this.interact(); };
  private onLockChange = () => { const locked = document.pointerLockElement === this.renderer.domElement; this.paused = !locked && !this.testMode; this.ignoreMouse = 4; this.keys.clear(); this.cb.onLock(locked); };
  private onMouse = (e: MouseEvent) => {
    if (this.paused || document.pointerLockElement !== this.renderer.domElement) return;
    if (this.ignoreMouse > 0) { this.ignoreMouse--; return; }
    let dx = e.movementX, dy = e.movementY; if (!isFinite(dx) || !isFinite(dy) || Math.abs(dx) > 180 || Math.abs(dy) > 180) return;
    dx = clamp(dx, -90, 90); dy = clamp(dy, -90, 90);
    this.yaw -= dx * 0.0021; this.pitch = clamp(this.pitch - dy * 0.0021, -1.45, 1.45);
  };
  private ending() { return this.falling || this.ended || !!this.zoom; }
  private say(m: string, t = 4.5) { this.msg = m; this.msgT = t; }

  private needed(): [number, number][] {
    const pcx = Math.floor(this.px / CH), pcz = Math.floor(this.pz / CH), out: [number, number, number][] = [];
    for (let dz = -R_LOAD; dz <= R_LOAD; dz++) for (let dx = -R_LOAD; dx <= R_LOAD; dx++) { const cx = pcx + dx, cz = pcz + dz; if (Math.hypot(Math.max(cx * CH - this.px, 0, this.px - (cx + 1) * CH), Math.max(cz * CH - this.pz, 0, this.pz - (cz + 1) * CH)) > FOG_END + 8) continue; out.push([cx, cz, Math.hypot((cx + 0.5) * CH - this.px, (cz + 0.5) * CH - this.pz)]); }
    for (const k of this.pinned.keys()) { const [a, b] = k.split(",").map(Number); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push([a + i, b + j, 0]); }
    return out.sort((a, b) => a[2] - b[2]).map((o) => [o[0], o[1]]);
  }
  private pump(big = false): boolean {
    for (const [cx, cz] of this.needed()) {
      const key = cx + "," + cz; let e = this.entries.get(key);
      if (!e) { e = { cx, cz, key, geos: [], mats: [], texs: [], feats: [], gates: [], anams: [], stuts: [], screens: [], emits: [] }; this.entries.set(key, e); }
      if (e.group) continue;
      if (!e.built) { e.built = buildChunk(this.world, cx, cz); this.heavy = true; return true; }
      if (!e.baker) {
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (!this.world.hasChunk(cx + i, cz + j)) { this.world.chunk(cx + i, cz + j); return true; }
      }
      if (!e.baker) { e.baker = new ShadowBaker(this.world, cx, cz); return true; }
      if (!e.baker.done) { e.baker.step(big ? 8 : 2.5); return true; }
      this.commit(e); this.heavy = true; return true;
    }
    return false;
  }
  private geo(buf: { pos: number[]; nor: number[]; col: number[]; aux: number[]; uv: number[]; alt: number[]; idx: number[] }): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(buf.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(buf.nor, 3)); g.setAttribute("aCol", new THREE.Float32BufferAttribute(buf.col, 3));
    g.setAttribute("aAux", new THREE.Float32BufferAttribute(buf.aux, 4)); g.setAttribute("uv", new THREE.Float32BufferAttribute(buf.uv, 2)); g.setAttribute("aAlt", new THREE.Float32BufferAttribute(buf.alt, 3));
    g.setIndex(buf.idx); g.computeBoundingSphere(); if (g.boundingSphere) g.boundingSphere.radius += 24;
    return g;
  }
  private commit(e: Entry) {
    const b = e.built!, cd = this.world.chunk(e.cx, e.cz), grp = new THREE.Group();
    const tex = makeShadowTexture(e.baker!.out, SH_N); e.texs.push(tex);
    if (b.terrain) {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(b.terrain.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(b.terrain.nor, 3)); g.setAttribute("aMem", new THREE.BufferAttribute(b.terrain.aux, 2)); g.setIndex(new THREE.BufferAttribute(b.terrain.idx, 1));
      g.computeBoundingSphere(); if (g.boundingSphere) g.boundingSphere.radius += 24;
      const m = makeTerrainMaterial(this.sh, tex, new THREE.Vector3(e.cx * CH - SH_TEX, e.cz * CH - SH_TEX, SH_N * SH_TEX)); e.geos.push(g); e.mats.push(m); grp.add(new THREE.Mesh(g, m));
    }
    if (b.main.idx.length) { const g = this.geo(b.main); e.geos.push(g); grp.add(new THREE.Mesh(g, this.matSolid)); }
    for (const [name, buf] of b.parts) {
      if (!buf.idx.length) continue; const g = this.geo(buf); e.geos.push(g);
      if (name === "glass") { grp.add(new THREE.Mesh(g, this.glassMat)); continue; }
      if (name === "screen") { const s = makeScreenTexture(SCREEN_LINES, true); e.texs.push(s.tex); const m = new THREE.MeshBasicMaterial({ map: s.tex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); e.mats.push(m); grp.add(new THREE.Mesh(g, m)); e.screens.push({ draw: s.draw }); continue; }
      if (name === "cursor") { const me = new THREE.Mesh(g, this.matCursor); grp.add(me); continue; }
      if (name.startsWith("anam:")) { const m = makeSolidMaterial(this.sh, { morph: true, double: true }); e.mats.push(m); const me = new THREE.Mesh(g, m); grp.add(me); e.anams.push({ id: name, mat: m, mesh: me }); if (this.anamLocked.has(name)) { m.uniforms.uMorph.value = 1; this.world.dynOpen.set(name, 0); } continue; }
      const me = new THREE.Mesh(g, this.matSolid); grp.add(me);
      if (name.startsWith("gate:")) { g.computeBoundingBox(); e.gates.push({ id: name.slice(5), mesh: me, base: g.boundingBox!.min.y }); }
      else if (name.startsWith("stut:")) e.stuts.push({ mesh: me, k: Number(name.split(":")[2]), id: name });
    }
    e.feats = cd.feats; e.emits = cd.emits;
    e.built = undefined; e.baker = undefined; e.group = grp; this.root.add(grp);
  }
  private unload(e: Entry) {
    if (e.group) { this.root.remove(e.group); for (const g of e.geos) g.dispose(); for (const m of e.mats) { const k = (m as THREE.ShaderMaterial).vertexShader ?? m.type; if (this.kept.has(k)) m.dispose(); else this.kept.set(k, m); } for (const t of e.texs) t.dispose(); }
    this.entries.delete(e.key);
  }
  private prune() {
    const pcx = Math.floor(this.px / CH), pcz = Math.floor(this.pz / CH);
    for (const e of [...this.entries.values()]) {
      let keep = Math.abs(e.cx - pcx) <= R_LOAD + 1 && Math.abs(e.cz - pcz) <= R_LOAD + 1;
      for (const k of this.pinned.keys()) { const [a, b] = k.split(",").map(Number); if (Math.abs(e.cx - a) <= 2 && Math.abs(e.cz - b) <= 2) keep = true; }
      if (!keep) this.unload(e);
    }
    this.world.prune(pcx, pcz, R_LOAD + 4);
  }
  private preload() {
    const t0 = performance.now(); let any = true;
    while (any && performance.now() - t0 < 24) any = this.pump(true);
    if (!any) this.ready = true;
  }

  private loop = () => {
    if (this.disposed) return; this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    this.fpsAcc += dt; this.fpsN++; if (this.fpsAcc > 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    this.frame(dt, now / 1000);
  };
  frame(dt: number, tsec: number) {
    if (!this.paused) this.update(dt); else this.stream();
    this.sh.uTime.value = tsec;
    const reduce = this.reduce ? 1 : 0; this.sh.uReduce.value = reduce;
    const illu = (0.65 + 0.7 * (1 - this.sanity)) * (this.reduce ? 0.45 : 1); this.sh.uIllu.value = illu + (this.falling && !this.reduce ? this.fallT * 0.5 : 0);
    this.sh.uTorch.value += ((this.torchOn ? 1 : 0) - this.sh.uTorch.value) * Math.min(1, dt * 6);
    this.pose(dt); this.animate(dt, tsec);
    const walking = Math.hypot(this.vx, this.vz) > 0.15;
    if (this.devMode && !this.paused) this.panel.update(dt, walking); else this.panel.idle(dt, walking);
    applyZoom(this.camera);
    this.renderFrame(dt);
    if (this.zoom && this.zoom.t > 2.96 && !this.snap) { try { this.snap = this.renderer.domElement.toDataURL("image/jpeg", 0.88); } catch { this.snap = null; } }
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.1; this.cb.onHud(this.hud()); }
  }
  private stream() { const t0 = performance.now(); do { this.heavy = false; if (!this.pump()) break; } while (!this.heavy && performance.now() - t0 < 4); }
  private hud(): HudState {
    const d = districtAt(this.seed, this.px, this.pz);
    return { stamina: this.stamina, sanity: this.sanity, items: hudItems(this.items), msg: this.msgT > 0 ? this.msg : "", prompt: this.prompt, torch: 1, fps: this.fps, sector: DNAMES[d], pos: `${this.px.toFixed(0)}, ${this.pz.toFixed(0)}  seed ${this.seed}`, dev: this.devMode, crouch: this.crouch, reduce: this.reduce, district: d };
  }

  private pose(dt: number) {
    this.camera.position.set(this.px, this.py + this.eye + this.jump.y, this.pz);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, "YXZ"));
    const up = this.gravityUp(); this.upV.lerp(up, Math.min(1, dt * 3)).normalize();
    const qt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.upV);
    this.camera.quaternion.copy(qt.multiply(q));
    if (this.zoom) { const z = this.zoom, s = this.zoomScale(); this.root.scale.setScalar(s); this.root.position.set(z.px * (1 - s), z.py * (1 - s), z.pz * (1 - s)); }
    else { this.root.scale.setScalar(1); this.root.position.set(0, 0, 0); }
    const k = this.falling ? clamp(this.fallT / (FALL - 2), 0, 1) * (this.reduce ? 0.25 : 1) : 0, fov = 74 + k * k * (55 + 12 * Math.sin(this.fallT * 9));
    if (k > 0) {
      const sx = 1 + k * k * 0.5 * Math.sin(this.fallT * 7), sy = 1 + k * k * 4, sz = 1 + k * k * 0.5 * Math.cos(this.fallT * 5);
      this.root.scale.set(sx, sy, sz); this.root.position.set(this.px * (1 - sx), this.py * (1 - sy), this.pz * (1 - sz));
      this.camera.rotateZ(Math.sin(this.fallT * 2.3) * k * 1.2);
    }
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.camera.updateMatrixWorld();
    this.head.scale = this.reduce ? 0.4 : 1;
    if (!this.falling && !this.zoom) this.head.apply(this.camera, this.jump.airborne, this.jump.y);
  }
  private zoomScale() { const u = clamp(this.zoom!.t / 3.0, 0, 1), e = u * u * (3 - 2 * u); return Math.pow(MINI.scale, e); }
  private gravityUp(): THREE.Vector3 {
    for (const e of this.entries.values()) for (const f of e.feats) if (f.type === "ramp") {
      const s = this.rampSolid(e, f.solidId); if (!s || !s.ramp) continue;
      if (this.px < s.x0 - 0.2 || this.px > s.x1 + 0.2 || this.pz < s.z0 - 0.2 || this.pz > s.z1 + 0.2) continue;
      if (Math.abs(topAt(s, this.px, this.pz) - this.py) > 0.35) continue;
      const a = s.ramp.axis === 0 ? 0 : 1, u = clamp(((a === 0 ? this.px - s.x0 : this.pz - s.z0)) / (a === 0 ? s.x1 - s.x0 : s.z1 - s.z0), 0.001, 1), L = a === 0 ? s.x1 - s.x0 : s.z1 - s.z0;
      const un = s.ramp.dir > 0 ? u : 1 - u, dh = (s.ramp.H * s.ramp.p * Math.pow(un, s.ramp.p - 1)) / L * s.ramp.dir;
      const n = a === 0 ? new THREE.Vector3(-dh, 1, 0) : new THREE.Vector3(0, 1, -dh); return n.normalize().lerp(new THREE.Vector3(0, 1, 0), 0.25).normalize();
    }
    return new THREE.Vector3(0, 1, 0);
  }
  private rampSolid(e: Entry, id: string): Solid | undefined { return this.world.chunk(e.cx, e.cz).solids.find((s) => s.id === id); }

  private update(dt: number) {
    this.tGame += dt; this.msgT -= dt; this.orbitCool -= dt; this.towerCool -= dt;
    const kd = (c: string) => this.keys.has(c), W = this.world;
    const frozen = this.falling || this.ended || !!this.zoom;
    const want = frozen ? 0 : (kd("KeyW") ? 1 : 0) - (kd("KeyS") ? 1 : 0), side = frozen ? 0 : (kd("KeyD") ? 1 : 0) - (kd("KeyA") ? 1 : 0), moving = want !== 0 || side !== 0;
    this.crouch = !frozen && kd("KeyC");
    const st = stepStamina(this.stamina, this.tired, !this.crouch && (kd("ShiftLeft") || kd("ShiftRight")), moving, dt);
    if (st.tired && !this.tired) this.say("Out of breath. The air is easy, though.");
    this.stamina = st.stamina; this.tired = st.tired;
    const grounded = this.py <= W.floorAt(this.px, this.pz, this.py) + 0.05;
    this.jump.step(!frozen && !this.crouch && kd("Space") && grounded, dt);
    let speed = this.crouch ? CROUCH_SPEED : st.run ? 4.1 : 2.3; if (this.tired) speed *= 0.75;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let tx = fx * want + rx * side, tz = fz * want + rz * side; const l = Math.hypot(tx, tz); if (l > 0) { tx = (tx / l) * speed; tz = (tz / l) * speed; }
    const k = Math.min(1, dt * (moving ? 9 : 12)); this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k;
    if (!frozen) noclip(dt, { x: this.px, z: this.pz, vx: this.vx, vz: this.vz, yaw: this.yaw, keys: this.keys, to: 0, solid: () => false, dev: this.devMode });
    let bx = 0, bz = 0, onBelt = false;
    for (const e of this.entries.values()) for (const f of e.feats) if (f.type === "belt" && this.px > f.x0 && this.px < f.x1 && this.pz > f.z0 && this.pz < f.z1) { bx = f.dx * f.speed * (this.reduce ? 0.5 : 1); bz = f.dz * f.speed * (this.reduce ? 0.5 : 1); onBelt = true; }
    const ox = this.px, oz = this.pz;
    if (!this.falling) this.move(this.px + (this.vx + bx) * dt, this.pz + (this.vz + bz) * dt);
    else { this.px += this.vx * dt * 0.3; this.pz += this.vz * dt * 0.3; }
    const fl = W.floorAt(this.px, this.pz, this.py);
    if (this.falling) this.fallStep(dt);
    else if (fl >= this.py - 0.001) { this.py = Math.min(fl, this.py + 8 * dt + 0.0); if (fl - this.py < 0.0005) this.py = fl; this.vy = 0; }
    else if (this.py - fl < 0.25) { this.py = Math.max(fl, this.py - 6 * dt); this.vy = 0; }
    else { this.vy -= 17 * dt; this.py += this.vy * dt; if (this.py <= fl) { this.py = fl; this.vy = 0; } if (fl < -200 && this.py < -2.5) { this.falling = true; this.fallT = 0; this.sound?.fall(); this.say("There is nothing below the ground.", 6); } }
    const mv = Math.hypot(this.px - ox, this.pz - oz); this.stride += mv; this.bob += Math.hypot(this.vx, this.vz) * dt * 2.6;
    if (this.stride > (st.run ? 1.9 : 1.45)) { this.stride = 0; const d = districtAt(this.seed, this.px, this.pz); this.sound?.footstep(onBelt ? 1 : this.memFloor(), st.run, 0.1 + 0.07 * d + (1 - this.sanity) * 0.15); }
    const eyeT = this.crouch ? CROUCH_EYE : EYE; this.eye = stepEye(this.eye, eyeT, dt);
    const d = districtAt(this.seed, this.px, this.pz);
    this.idleT = moving ? 0 : this.idleT + dt;
    this.sanity = clamp(this.sanity + (this.idleT > 4 ? 0.006 : -0.0009 * (1 + d * 0.4)) * dt, 0.25, 1);
    this.illusions(dt);
    this.stream();
    this.pruneT -= dt; if (this.pruneT <= 0) { this.pruneT = 1; this.prune(); }
    this.prompt = ""; const dEdge = edgeDist(W.edgeP, this.px, this.pz);
    if (d !== this.seenDistrict) { this.seenDistrict = d; if (DISTRICT_LINES[d]) this.say(DISTRICT_LINES[d], 6); }
    if (dEdge < 60 && this.edgeMsg === 0) { this.edgeMsg = 1; this.say("The ground thins ahead. Whatever is past it, it is not a way out.", 7); }
    if (dEdge > 140) this.edgeMsg = 0;
    const comp = this.nearEmit("fan"), swing = this.nearEmit("swing"), belt = onBelt ? 1 : 0;
    this.sound?.update(dt, this.px, this.py + this.eye, this.pz, this.yaw, { edge: clamp(1 - dEdge / 90, 0, 1), illu: this.sh.uIllu.value, district: d, fan: comp ? clamp(1 - comp[3] / 12, 0, 1) : 0, belt, computer: null, swing: swing ? [swing[0], swing[1], swing[2]] : null });
    if (this.sound?.broken) { this.sound = new Sound(); }
    this.yawRate = (this.yaw - this.lastYaw) / Math.max(dt, 1e-3); const pr = (this.pitch - this.lastPitch) / Math.max(dt, 1e-3); this.lastYaw = this.yaw; this.lastPitch = this.pitch;
    const m = clamp(mv / Math.max(dt, 1e-3) / 2.3 * 0.7 + Math.abs(this.yawRate) / 1.5 + Math.abs(pr) / 2, 0, 1);
    this.motion += (m - this.motion) * Math.min(1, dt * (m > this.motion ? 8 : 2.5)); this.sh.uMotion.value = this.motion;
    this.smear += ((this.reduce ? 0 : clamp((Math.abs(this.yawRate) - 1.4) / 2.2, 0, 1)) - this.smear) * Math.min(1, dt * 6);
  }
  private fallStep(dt: number) {
    this.fallT += dt;
    const t = this.fallT, k = clamp(t / (FALL - 2), 0, 1), m = this.reduce ? 0.3 : 1;
    this.vy = Math.max(-13, this.vy - 17 * dt); this.py += this.vy * dt;
    this.pitch += (1.15 * Math.sin(t * 0.55) - this.pitch) * Math.min(1, dt * 1.4);
    this.yaw += dt * k * k * 2.6 * m;
    this.fx ??= makeGlitch(this.renderer.domElement, this.container);
    this.fx.set(k * k * 0.9 + 0.1, this.reduce, smooth(FALL - 2.5, FALL - 0.3, t));
    const line = FALL_LINES[this.fallLine]; if (line && t > line[0]) { this.fallLine++; this.say(line[1], 2); }
    if (t > FALL && !this.ended) { this.ended = true; this.cb.onEnding(); }
  }
  private memFloor(): number { const [t, w] = this.world.memAt(this.px, this.pz); return w > 0.5 ? (t === 1 ? 1 : t === 2 ? 2 : 0) : 0; }
  private nearEmit(kind: string): [number, number, number, number] | null {
    let best: [number, number, number, number] | null = null;
    for (const e of this.entries.values()) for (const m of e.emits) if (m.kind === kind) { const d = Math.hypot(m.x - this.px, m.z - this.pz); if (d < 30 && (!best || d < best[3])) best = [m.x, m.y, m.z, d]; }
    return best;
  }
  private move(nx: number, nz: number) {
    const W = this.world, py = this.py;
    if (!W.blocked(nx, nz, PR, py)) { this.px = nx; this.pz = nz; return; }
    if (!W.blocked(nx, this.pz, PR, py)) { this.px = nx; return; }
    if (!W.blocked(this.px, nz, PR, py)) { this.pz = nz; return; }
    this.vx *= 0.5; this.vz *= 0.5;
  }

  private illusions(dt: number) {
    const W = this.world, cam = this.camera;
    const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
    for (const e of this.entries.values()) for (const f of e.feats) {
      if (f.type === "orbit") {
        const dx = this.px - f.x, dz = this.pz - f.z, r = Math.hypot(dx, dz);
        if (r > 40) continue;
        const th = Math.atan2(dz, dx);
        if (r > 2.0 && r < 6.8) {
          const prev = this.orbitPrev.get(f.id); let acc = this.orbitAcc.get(f.id) ?? 0;
          if (prev !== undefined) { let d = th - prev; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; acc += d; }
          this.orbitPrev.set(f.id, th); this.orbitAcc.set(f.id, acc);
          if (Math.abs(acc) > Math.PI && f.ok) this.pinned.set(Math.floor(f.tx / CH) + "," + Math.floor(f.tz / CH), 5);
          if (Math.abs(acc) > Math.PI * 2 - 0.15 && f.ok && this.orbitCool <= 0) {
            const x = f.tx + dx, z = f.tz + dz; this.orbitAcc.set(f.id, 0); this.orbitCool = 6;
            this.teleport(x, z); this.sound?.whoosh(1.8, false); this.say("The pillar is the same pillar. Everything around it has changed.", 6); return;
          }
        } else if (r > 7.5) { this.orbitAcc.set(f.id, 0); this.orbitPrev.delete(f.id); }
      } else if (f.type === "tower") {
        const gy = W.terrainY(f.x, f.z);
        if (this.towerCool <= 0 && Math.hypot(this.px - f.bx, this.pz - f.bz) < 1.0 && this.py > gy + f.H - 0.3) { this.py -= f.H; this.towerCool = 1.5; this.say("The stairs end where they began.", 5); this.sound?.whoosh(0.9, false); }
      } else if (f.type === "gate") {
        const dx = f.x - this.px, dz = f.z - this.pz, d = Math.hypot(dx, dz), id = f.id.slice(0, -1);
        let tgt = 0; const key = id + "A";
        if (d < 45) { const dir = new THREE.Vector3(dx, 0, dz).normalize(), seen = fwd.clone().setY(0).normalize().dot(dir) > 0.66 || d < 1.4; tgt = seen ? 1 : 0; }
        const inside = this.px > f.x - 1.9 && this.px < f.x + 1.9 && this.pz > f.z - 1.9 && this.pz < f.z + 1.9;
        if (inside) tgt = 1;
        let o = this.gateOpen.get(key) ?? 0; o += clamp(tgt - o, -dt * 0.7, dt * 1.8); this.gateOpen.set(key, o); W.dynOpen.set(id + "A", o);
      } else if (f.type === "anam") {
        const need = -f.yaw; let dyaw = ((this.yaw - need + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        const ok = Math.hypot(this.px - f.vx, this.pz - f.vz) < 0.55 && Math.abs(dyaw) < 0.14 && Math.abs(this.pitch) < 0.3, h = (this.anamHold.get(f.id) ?? 0);
        if (this.anamLocked.has(f.part)) continue;
        this.anamHold.set(f.id, ok ? h + dt : Math.max(0, h - dt * 2));
        if (h > 0.9) { this.anamLocked.add(f.part); W.dynOpen.set(f.part, 0); this.say(f.shape === "door" ? "Pieces that never belonged together. From here they were a door." : "From this one spot, she was a shape. Now she stays that way.", 7); this.sound?.whoosh(2.2, true); }
      } else if (f.type === "mini" && !this.zoom) {
        if (Math.hypot(this.px - f.x, this.pz - f.z) < 0.95 && Math.abs(this.py - (W.terrainY(f.x, f.z) + MOUND.H / MINI.scale)) < 0.5) { this.zoom = { t: 0, px: this.px, pz: this.pz, py: this.py }; this.sound?.whoosh(3.0, true); }
      }
    }
    for (const [k, v] of this.pinned) { if (v - dt <= 0) this.pinned.delete(k); else this.pinned.set(k, v - dt); }
    if (this.zoom) {
      this.zoom.t += dt;
      if (this.zoom.t >= 3.0) { const z = this.zoom; const nx = MOUND.x + MINI.scale * (z.px - MINI.x), nz = MOUND.z + MINI.scale * (z.pz - MINI.z); this.zoom = null; this.showSnap(); this.px = nx; this.pz = nz; this.py = W.floorAt(nx, nz, 99); this.vx = this.vz = 0; for (let i = 0; i < 3; i++) this.pump(true); }
    }
  }
  private showSnap() {
    const src = this.snap; this.snap = null; const host = this.renderer.domElement.parentElement;
    if (!src || !host) return;
    const img = document.createElement("img"); img.src = src;
    img.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:5;opacity:1;transition:opacity 1100ms ease-out";
    host.appendChild(img);
    requestAnimationFrame(() => requestAnimationFrame(() => { img.style.opacity = "0"; }));
    window.setTimeout(() => img.remove(), 1400);
  }
  teleport(x: number, z: number, yaw = this.yaw, pitch = 0) {
    this.panel.clear();
    this.px = x; this.pz = z; this.yaw = yaw; this.pitch = pitch; this.vx = this.vz = 0; this.vy = 0; this.falling = false; this.fallT = 0;
    this.py = this.world.floorAt(x, z, 99); this.hist.length = 0;
    const cx = Math.floor(x / CH), cz = Math.floor(z / CH), t0 = performance.now();
    while (!this.entries.get(cx + "," + cz)?.group && performance.now() - t0 < 150 && this.pump(true)) { }
    this.py = this.world.floorAt(x, z, 99); this.prune();
  }

  private interact() { }
  private useItem(id: string) {
    if (!(this.items[id] > 0)) return;
    const take = () => { this.items[id]--; if (this.items[id] <= 0) delete this.items[id]; };
    if (id === "almond") { take(); this.stamina = Math.min(1, this.stamina + 0.6); this.sanity = Math.min(1, this.sanity + 0.08); this.say("Almond Water. It tastes like a day you half remember."); }
    else if (id === "food") { take(); this.stamina = Math.min(1, this.stamina + 0.3); this.sanity = Math.min(1, this.sanity + 0.06); this.say("You eat. For a moment the edges of things sharpen."); }
    else if (id === "bandage") { take(); this.sanity = Math.min(1, this.sanity + 0.05); this.say("You have nothing to bandage. You hold it anyway, and feel steadier."); }
    else if (id === "flash") this.say("The flash device only hums here. Nothing in this place wants to be lit twice.");
    else if (id === "battery") this.say("The torch here does not run down.");
    else if (id === "bottle") this.say("There is nothing to fill it with. Maybe that is why it feels light.");
    void ITEM_NAMES;
  }

  private animate(dt: number, t: number) {
    const cp = this.camera.position, W = this.world, r = Math.hypot(this.px, this.pz), illu = this.sh.uIllu.value;
    this.sky.position.copy(cp);
    (this.sky.material as THREE.ShaderMaterial).uniforms.uTear.value = clamp((r - 250) / 800, 0, 1) * (0.5 + 0.5 * illu);
    const amt = smooth(720, 930, r); this.skyFloor.visible = amt > 0.01; (this.skyFloor.material as THREE.ShaderMaterial).uniforms.uAmt.value = amt * 0.95;
    this.skyFig.visible = amt > 0.05 && !this.zoom;
    if (this.skyFig.visible) { this.skyFig.position.set(this.px, cp.y + 7 + 72 - 1, this.pz); this.skyFig.rotation.set(Math.PI, this.yaw + Math.PI, 0); this.skyFig.children.forEach((c) => { ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = amt * 0.8; }); }
    const m = this.motes, n = 170, dts = this.reduce ? 0.35 : 1;
    for (let i = 0; i < n; i++) {
      const o = i * 3, s = m.seed[i];
      m.pos[o] += Math.sin(t * 0.17 + i) * 0.12 * dt * dts; m.pos[o + 1] += (0.05 + 0.1 * s) * dt * dts; m.pos[o + 2] += Math.cos(t * 0.21 + i * 1.3) * 0.12 * dt * dts;
      if (m.pos[o + 1] > 12) m.pos[o + 1] -= 12;
      for (const k of [0, 2]) { if (m.pos[o + k] > 18) m.pos[o + k] -= 36; if (m.pos[o + k] < -18) m.pos[o + k] += 36; }
    }
    (m.pts.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true; m.pts.position.set(cp.x, Math.max(0, this.py - 1.5), cp.z); m.pts.visible = !this.zoom;
    this.matCursor.uniforms.uBlink.value = this.reduce ? 1 : 0.5 + 0.5 * Math.sin(t * 2.0);
    for (const e of this.entries.values()) {
      for (const g of e.gates) { const o = this.gateOpen.get(g.id) ?? 0, s = 1 - 0.94 * o; g.mesh.scale.y = s; g.mesh.position.y = g.base * (1 - s); }
      for (const a of e.anams) { const lk = this.anamLocked.has(a.id); let mv = this.anamMorph.get(a.id) ?? (lk ? 1 : 0); mv = lk ? Math.min(1, mv + dt / 2.4) : 0; this.anamMorph.set(a.id, mv); a.mat.uniforms.uMorph.value = mv; }
      for (const s of e.stuts) { if (this.reduce) { s.mesh.position.set(0, 0, 0); continue; } const q = Math.floor(t / PARTS_STUT + s.k * 1.7), h = hash32(q, s.k, 7); s.mesh.position.set(((h % 5) - 2) * 0.22, ((h >> 4) % 3 - 1) * 0.15, (((h >> 8) % 5) - 2) * 0.22); }
    }
    this.stutT += dt; void this.stutStep;
    this.blinkT -= dt; if (this.blinkT <= 0) { this.blinkT = 0.7; const on = Math.floor(t / 0.7) % 2 === 0 || this.reduce; for (const e of this.entries.values()) for (const s of e.screens) s.draw(on); }
    let wf: Feat | null = null, wd = 1e9;
    for (const e of this.entries.values()) for (const f of e.feats) if (f.type === "window") { const d = Math.hypot(f.x - this.px, f.z - this.pz); if (d < wd) { wd = d; wf = f; } }
    this.youFig.visible = false;
    if (wf && wf.type === "window" && wd < 16 && !this.zoom) {
      const dn = (this.px - wf.x) * wf.nx + (this.pz - wf.z) * wf.nz, fx = this.px - 2 * dn * wf.nx, fz = this.pz - 2 * dn * wf.nz;
      if (Math.abs(dn) > 1.2) { this.youFig.visible = true; this.youFig.position.set(fx, W.terrainY(fx, fz), fz); this.youFig.rotation.y = this.yaw; }
    }
    this.updateShadow(dt, t); this.updateGaius(dt, t);
    void FOG_END; void hash01; void edgeR; void SUN;
  }
  private updateShadow(dt: number, t: number) {
    const W = this.world, S = this.shadowGo; this.hist.push({ t, x: this.px, z: this.pz }); while (this.hist.length > 2 && this.hist[0].t < t - 12) this.hist.shift();
    const lag = this.reduce ? 1.2 : clamp(2 + this.tGame * 0.025, 2, 6);
    let sx = this.px, sz = this.pz; for (const h of this.hist) { if (h.t >= t - lag) { sx = h.x; sz = h.z; break; } }
    S.next -= dt;
    if (!S.on && S.next <= 0 && !this.reduce && this.tGame > 40) { S.on = true; S.t = 0; S.x = sx; S.z = sz; const a = Math.atan2(this.pz, this.px) + (Math.random() - 0.5) * 0.6; S.dx = Math.cos(a); S.dz = Math.sin(a); }
    if (S.on) { S.t += dt; S.x += S.dx * 1.4 * dt; S.z += S.dz * 1.4 * dt; sx = S.x; sz = S.z; if (S.t > 16 || Math.hypot(this.px - sx, this.pz - sz) < 2.0) { S.on = false; S.next = 70 + Math.random() * 50; } }
    this.shadow.visible = !this.zoom && !this.falling && Math.hypot(sx - this.px, sz - this.pz) > 0.4;
    const geo = this.shadow.geometry as THREE.PlaneGeometry, pos = geo.getAttribute("position") as THREE.BufferAttribute, sxz = [-SUN[0], -SUN[2]], sl = Math.hypot(sxz[0], sxz[1]), ux = sxz[0] / sl, uz = sxz[1] / sl;
    for (let i = 0; i < pos.count; i++) { const u = pos.getX(i), v = pos.getY(i) + 1.7; const x = sx + ux * v - uz * u, z = sz + uz * v + ux * u; pos.setXYZ(i, x, W.terrainY(x, z) + 0.035, z); }
    pos.needsUpdate = true; geo.computeBoundingSphere();
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = this.reduce ? 0.7 : 1;
  }
  private updateGaius(dt: number, t: number) {
    const G = this.gaiusState, mat = this.gaius.material as THREE.MeshBasicMaterial; G.t -= dt;
    if (!G.up && G.t <= 0 && !this.zoom && !this.falling) {
      const a = -this.yaw + (Math.random() - 0.5) * 0.9, d = 34 + Math.random() * 12, x = this.px + Math.sin(-a + Math.PI) * 0 + (-Math.sin(this.yaw + (Math.random() - 0.5) * 0.9)) * d, z = this.pz + (-Math.cos(this.yaw + (Math.random() - 0.5) * 0.9)) * d;
      if (this.world.ground(x, z) > -50 && !this.world.blocked(x, z, 0.5, this.world.ground(x, z)) && this.entries.get(Math.floor(x / CH) + "," + Math.floor(z / CH))?.group) { G.up = true; G.x = x; G.z = z; G.life = 0; this.sound?.laugh([x, 1.5, z]); } else G.t = 3;
    }
    if (G.up) {
      G.life += dt; const d = Math.hypot(G.x - this.px, G.z - this.pz);
      const goal = d < 13 || G.life > 55 ? 0 : 1; G.vis += clamp(goal - G.vis, -dt * 0.9, dt * 0.5);
      if (goal === 0 && G.vis <= 0) { G.up = false; G.t = 80 + Math.random() * 60; this.sanity = Math.max(0.25, this.sanity - 0.02); }
      this.gaius.visible = G.vis > 0.01; mat.opacity = G.vis * 0.85; this.gaius.position.set(G.x, this.world.terrainY(G.x, G.z) + 0.95, G.z); this.gaius.rotation.y = Math.atan2(this.px - G.x, this.pz - G.z);
    } else this.gaius.visible = false;
    void t;
  }

  private renderFrame(dt: number) {
    void dt;
    const W = this.world, dEdge = edgeDist(W.edgeP, this.px, this.pz), edge = clamp(1 - dEdge / 70, 0, 1) * (this.reduce ? 0.3 : 1), amt = clamp(this.smear * 0.85 * this.sh.uIllu.value, 0, 0.9);
    if (amt < 0.01 && edge < 0.02) { this.post && (this.post.valid = false); this.renderer.render(this.scene, this.camera); return; }
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (!this.post) {
      const mk = () => new THREE.WebGLRenderTarget(size.x, size.y, { depthBuffer: false });
      const rtA = new THREE.WebGLRenderTarget(size.x, size.y, { depthBuffer: true });
      const vs = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
      const mat = new THREE.ShaderMaterial({ vertexShader: vs, uniforms: { tScene: { value: null }, tPrev: { value: null }, uAmt: { value: 0 }, uOff: { value: 0 }, uEdge: { value: 0 }, uRes: { value: new THREE.Vector2(size.x, size.y) }, uValid: { value: 0 }, uTime: { value: 0 } },
        fragmentShader: `varying vec2 vUv; uniform sampler2D tScene, tPrev; uniform float uAmt, uOff, uEdge, uValid, uTime; uniform vec2 uRes;
float h(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec2 blk = floor(vUv * uRes / vec2(36.0, 22.0)); float hb = h(blk);
  float row = floor(vUv.y * 90.0); float tear = uEdge * (h(vec2(row, 3.0)) - 0.5) * 0.02;
  vec3 cur = texture2D(tScene, vUv + vec2(tear, 0.0)).rgb;
  vec2 off = vec2(uOff * (0.4 + hb), 0.0);
  vec3 prev = texture2D(tPrev, vUv + off).rgb;
  float w = uAmt * smoothstep(0.15, 0.85, hb) * uValid;
  gl_FragColor = vec4(mix(cur, prev, w * 0.82), 1.0);
}` , depthTest: false, depthWrite: false });
      const copy = new THREE.ShaderMaterial({ vertexShader: vs, uniforms: { t: { value: null } }, fragmentShader: `varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }`, depthTest: false, depthWrite: false });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; const sc = new THREE.Scene(); sc.add(quad);
      this.post = { rtA, rtB: [mk(), mk()], scene: sc, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mat, copy, quad, i: 0, valid: false };
    }
    const P = this.post; this.renderer.setRenderTarget(P.rtA); this.renderer.render(this.scene, this.camera);
    const prev = P.rtB[P.i], out = P.rtB[1 - P.i];
    P.mat.uniforms.tScene.value = P.rtA.texture; P.mat.uniforms.tPrev.value = prev.texture; P.mat.uniforms.uAmt.value = amt; P.mat.uniforms.uOff.value = clamp(-this.yawRate * 0.012, -0.12, 0.12); P.mat.uniforms.uEdge.value = edge; P.mat.uniforms.uValid.value = P.valid ? 1 : 0;
    P.quad.material = P.mat; this.renderer.setRenderTarget(out); this.renderer.render(P.scene, P.cam);
    P.copy.uniforms.t.value = out.texture; P.quad.material = P.copy; this.renderer.setRenderTarget(null); this.renderer.render(P.scene, P.cam);
    P.i = 1 - P.i; P.valid = true;
  }

  private devGoto(n: number) {
    const W = this.world, find = (type: "tower" | "orbit" | "anam"): Feat | null => {
      const pcx = Math.floor(this.px / CH), pcz = Math.floor(this.pz / CH), list: [number, number, number][] = [];
      for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) if (W.plan(pcx + i, pcz + j).kind === type) list.push([pcx + i, pcz + j, Math.hypot((pcx + i + 0.5) * CH - this.px, (pcz + j + 0.5) * CH - this.pz)]);
      for (const [cx, cz] of list.sort((a, b) => a[2] - b[2])) for (const f of W.chunk(cx, cz).feats) if (f.type === type && Math.hypot(("vx" in f ? f.vx : "x" in f ? f.x : 0) - this.px, ("vz" in f ? f.vz : "z" in f ? f.z : 0) - this.pz) > 12) return f;
      return null;
    };
    const go = (r: number) => { const a = hash01(this.seed, 5) * 6.28; this.teleport(Math.cos(a) * r, Math.sin(a) * r, 0); };
    if (n === 1) this.teleport(0, -35.5, 0, 0.12); else if (n === 2) this.teleport(MOUND.x - 9, MOUND.z + 2, -1.57);
    else if (n === 3) go(230); else if (n === 4) go(520); else if (n === 5) go(860);
    else if (n === 6) { const a = hash01(this.seed, 5) * 6.28, e = edgeR(W.edgeP, a) - 14; this.teleport(Math.cos(a) * e, Math.sin(a) * e, Math.atan2(-Math.cos(a), -Math.sin(a))); }
    else { const f = find(n === 7 ? "tower" : n === 8 ? "orbit" : "anam"); if (f) { const x = "x" in f ? f.x : (f as { vx: number }).vx, z = "z" in f ? f.z : (f as { vz: number }).vz; this.teleport(x + (n === 7 ? 0 : 5), z + (n === 7 ? 8 : 5), 0); } else this.say("None nearby."); }
  }
  info() { return { px: this.px, py: this.py, pz: this.pz, chunks: [...this.entries.values()].filter((e) => e.group).length, calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles, geos: this.renderer.info.memory.geometries, tex: this.renderer.info.memory.textures, sanity: this.sanity }; }
  setLook(yaw: number, pitch = 0) { this.yaw = yaw; this.pitch = pitch; }
  settle(max = 3000) { let n = 0; while (n++ < max && this.pump(true)); }
  walk(dx: number, dz: number) { this.move(this.px + dx, this.pz + dz); this.py = this.world.floorAt(this.px, this.pz, this.py); }
  lockAnam(id: string) { this.anamLocked.add(id); this.world.dynOpen.set(id, 0); }
  pos() { return { x: this.px, z: this.pz, y: this.py, yaw: this.yaw, pitch: this.pitch }; }
  allFeats(): Feat[] { const o: Feat[] = []; for (const e of this.entries.values()) o.push(...e.feats); return o; }

  private untune?: () => void;
  dispose() { this.untune?.();
    this.disposed = true; cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown); window.removeEventListener("keyup", this.onKeyUp); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.onResize);
    document.removeEventListener("pointerlockchange", this.onLockChange); document.removeEventListener("mousemove", this.onMouse); document.removeEventListener("visibilitychange", this.onBlur);
    this.renderer.domElement.removeEventListener("mousedown", this.onClick);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    for (const e of [...this.entries.values()]) this.unload(e);
    this.matSolid.dispose(); this.matCursor.dispose(); this.glassMat.dispose(); this.motes.pts.geometry.dispose(); (this.motes.pts.material as THREE.Material).dispose();
    this.shadow.geometry.dispose(); (this.shadow.material as THREE.Material).dispose(); this.gaius.geometry.dispose(); (this.gaius.material as THREE.Material).dispose();
    (this.sky.material as THREE.Material).dispose(); this.sky.geometry.dispose(); (this.skyFloor.material as THREE.Material).dispose(); this.skyFloor.geometry.dispose();
    if (this.post) { this.post.rtA.dispose(); this.post.rtB.forEach((r) => r.dispose()); this.post.mat.dispose(); this.post.copy.dispose(); }
    this.sound?.dispose(); this.fx?.dispose(); this.renderer.dispose(); this.renderer.domElement.remove();
    if ((window as unknown as { __l404?: Engine }).__l404 === this) delete (window as unknown as { __l404?: Engine }).__l404;
  }
}
