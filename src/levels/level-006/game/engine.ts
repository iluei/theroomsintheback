import { HeadMotion } from "../../../shared/player/head";
import { torchClick } from "../../../shared/player/torch-click";
import * as THREE from "three";
import { tune } from "../../../shared/system/quality";
import { trackCamera } from "../../../shared/system/dev-camera";
import { applyZoom } from "../../../shared/player/zoom";
import { Jump, stepStamina, CROUCH_SPEED, CROUCH_EYE, stepEye } from "../../../shared/player/move";
import { ExitSense } from "../../../shared/system/exit-sense";
import { bag, hudItems } from "../../../shared/player/inventory";
import { loadCharge, keepCharge } from "../../../shared/player/inventory";
import { breathe, warmUp, type Report } from "../../../shared/system/load-step";
import { loadNum, storeNum } from "../../../shared/saving/save";
import info from "../info";
import { CH, HW, PR, clamp, fdiv, hash01, smooth, lerp } from "./core";
import { World, type Field, type Loc, type Poly } from "./world";
import { Sound, type SB, type Voice } from "./audio";
import { SenseCanvas, binsFor, type ArcDraw } from "./senses";
import { drawDevMap } from "./devmap";

export interface HudState {
  stamina: number; sanity: number; torch: number; torchOn: boolean; items: { id: string; name: string; n: number }[];
  msg: string; prompt: string; fps: number; dev: boolean; devText: string;
}
export interface Callbacks { onHud(h: HudState): void; onLock(l: boolean): void; onExit(to: number): void }
export interface Opts { test?: boolean; from?: number; fast?: boolean }

interface Ev { t0: number; env: (t: number) => number; dur: number }
interface Walker { a: number; b: number | undefined; u: number; speed: number; stopAt: number; stepT: number; arrived: boolean; left: number; charge?: number }
export interface Src {
  id: string; kind: string; loc: Loc; vol: number; range: number; v: Voice;
  cont?: (t: number) => number; contKind?: "waves" | "drain";
  gen?: () => SB; interval?: () => number; nextEv: number; ev: Ev[];
  hallu: boolean; expires?: number; tag?: string; walker?: Walker; mimic?: { d0: number; left: number };
  boost: number; level: number; vis: number; theta: number; dist: number; path?: number[]; fixed?: boolean;
}

const G = 1.25;
const THRESH = 0.01;
const atten = (d: number, R: number) => (d >= R ? 0 : Math.pow(1 - d / R, 1.4) / (1 + d / 9));
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class Engine {
  private head = new HeadMotion();
  private untune: (() => void) | null = null;
  devMode = false;
  world: World; sound: Sound | null = null;
  private renderer: THREE.WebGLRenderer | null = null; private scene = new THREE.Scene(); private camera: THREE.PerspectiveCamera;
  private overlay: HTMLCanvasElement; private sense: SenseCanvas; private mapCanvas: HTMLCanvasElement;
  private raf = 0; private disposed = false; private last = performance.now(); private fpsAcc = 0; private fpsN = 0; private fps = 60;
  private keys = new Set<string>(); paused = true; private ignoreMouse = 0;
  px = 0; pz = 0; yaw = 0; pitch = 0; private vx = 0; private vz = 0; private eye = 1.62; private jump = new Jump(); private crouch = false;
  private stamina = 1; private tired = false; sanity = 1; private torchOn = false; private torch = loadCharge(); private items = bag();
  private stride = 0; private t = 0;
  private flash = new Array(8).fill(0); private hold = new Array(8).fill(0); private lastContact = -9; private touchedTip = -9;
  src = new Map<string, Src>(); field: Field | null = null; private fieldKey = -1; private fieldT = -9; private fieldDirty = true; private nextStatic = 0;
  arcs: ArcDraw[] = []; private hush = 0; private duck = 1; private heard: string[] = [];
  private rushDone = false; private halluT = 12; private mimicT = 200; private silentFor = 0;
  private msg = ""; private msgT = 0; private sub = ""; private subT = 0; private prompt = ""; private hudT = 0; private said = new Map<string, number>();
  private ending: { to: number; t: number; dur: number } | null = null; private exitSense = new ExitSense(info.nearExit["7"]);
  private nearList: { kind: "quiet" | "door" | "lm"; node?: number }[] = []; private nearChunk = "";
    private qs = { near: false, silenced: false, prevD: 0, boostT: 0, nextPlea: 2 };
  private sw: { t: number; outcome: "nothing" | "610"; no: number } | null = null; private lastPress = -999; private swCover = 0; private swWhite = 0;
  private presses: number; forceOutcome: "auto" | "nothing" | "610" = "auto"; private pruneT = 0; private seedKey: string;

  constructor(private container: HTMLElement, public seed: number, private cb: Callbacks, private opts: Opts = {}) {
    this.world = new World(seed, !!opts.test);
    this.seedKey = "l6.presses." + seed + (opts.test ? "t" : "");
    this.presses = loadNum(this.seedKey, 0);
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "low-power" });
      this.untune = tune(this.renderer);
      this.renderer.setPixelRatio(1); this.renderer.setSize(w, h); this.renderer.setClearColor(0x000000);
      this.renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;background:#000";
      container.appendChild(this.renderer.domElement);
    } catch { this.renderer = null; }
    this.camera = new THREE.PerspectiveCamera(74, w / h, 0.05, 50); this.camera.rotation.order = "YXZ";
    trackCamera(this.camera);
    this.overlay = document.createElement("canvas"); this.overlay.dataset.testid = "sense";
    this.overlay.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:auto;background:#000";
    container.appendChild(this.overlay); this.sense = new SenseCanvas(this.overlay);
    this.mapCanvas = document.createElement("canvas"); this.mapCanvas.width = 420; this.mapCanvas.height = 420;
    this.mapCanvas.style.cssText = "position:absolute;left:8px;top:8px;width:420px;height:420px;display:none;z-index:5;pointer-events:none;border:1px solid #444";
    container.appendChild(this.mapCanvas);
    const [sx, sz] = this.world.nodeXZ(this.world.spawnNode), nb = this.world.neighbors(this.world.spawnNode)[0];
    this.px = sx; this.pz = sz;
    if (nb) { const [nx, nz] = this.world.nodeXZ(nb[0]); this.yaw = Math.atan2(-(nx - sx), -(nz - sz)); }
    this.bind();
    (window as unknown as { __l6?: Engine }).__l6 = this;
  }
  async load(report: Report) {
    for (let r = 0; r < 5; r++) { this.world.prefetch(this.px, this.pz, 30); report((r + 1) / 6); await breathe(); if (this.disposed) return; }
    if (this.renderer) await warmUp(this.renderer, this.scene, this.camera);
    if (this.disposed) return;
    report(1);
    const from = this.opts.from;
    this.say(from === 5 ? "The hatch shuts above you. Then nothing." : from === 4 ? "The stairs end. The dark does not." : "Everything went dark and quiet at once.", 5);
    this.sayOnce("intro", "No light here. Red at the screen edge is touch. White at the edge is sound, on the side it comes from. Hold Q to feel for the walls with your hands. Far knocking leads down.", 14);
    this.cb.onHud(this.hud()); this.loop();
  }

  private say(m: string, t = 4) { this.msg = m; this.msgT = t; }
  private sayOnce(key: string, m: string, t = 4, gap = 1e9) { const l = this.said.get(key) ?? -1e9; if (this.t - l < gap) return; this.said.set(key, this.t); this.say(m, t); }

  private bind() {
    window.addEventListener("keydown", this.onKeyDown); window.addEventListener("keyup", this.onKeyUp); window.addEventListener("blur", this.onBlur); window.addEventListener("resize", this.onResize);
    document.addEventListener("pointerlockchange", this.onLockChange); document.addEventListener("mousemove", this.onMouse); document.addEventListener("visibilitychange", this.onBlur);
    this.overlay.addEventListener("mousedown", this.onClick);
  }
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    this.sound?.resume();
    const k = e.code; this.keys.add(k);
    if (k === "Escape" && this.drag && !this.paused) { this.paused = true; this.keys.clear(); this.sound?.suspend(); this.cb.onLock(false); return; }
    if (k === "Space") e.preventDefault();
    if (k === "Backquote") { this.devMode = !this.devMode; this.mapCanvas.style.display = this.devMode ? "block" : "none"; e.preventDefault(); return; }
    if (this.paused || this.ending) return;
    if (this.devMode) { if (this.devKey(k)) return; }
    if (k === "KeyE") this.interact();
    if (k === "KeyF") this.toggleTorch();
    this.useCarried(k);
  };
  private useCarried(k: string) {
    const id = ({ Digit1: "almond", Digit2: "food", Digit3: "flash", Digit4: "battery", Digit5: "bandage", Digit6: "bottle" } as Record<string, string>)[k];
    if (!id || !(this.items[id] > 0)) return;
    if (id !== "almond" && id !== "food") return this.say("Nothing here needs it.", 2.5);
    this.items[id]--; if (!this.items[id]) delete this.items[id];
    this.stamina = 1; this.tired = false;
    if (id === "almond") this.sanity = Math.min(1, this.sanity + 0.35);
    this.say(id === "almond" ? "Almond Water. Your head clears." : "You eat a ration.", 3);
  }
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onBlur = () => { this.keys.clear(); this.vx = this.vz = 0; };
  private onResize = () => {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.renderer?.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.sense.resize();
  };
  private onClick = () => { };
  private onLockChange = () => {
    const locked = document.pointerLockElement === this.overlay;
    if (locked) this.drag = false;
    this.paused = !locked && !this.opts.fast; this.ignoreMouse = 4; this.keys.clear(); this.vx = this.vz = 0;
    if (this.paused) this.sound?.suspend(); else this.sound?.resume();
    this.cb.onLock(locked);
  };
  private onMouse = (e: MouseEvent) => {
    if (this.paused || (document.pointerLockElement !== this.overlay && !(this.drag && e.buttons & 1))) return;
    if (this.ignoreMouse > 0) { this.ignoreMouse--; return; }
    let dx = e.movementX, dy = e.movementY;
    if (!isFinite(dx) || !isFinite(dy) || Math.abs(dx) > 180 || Math.abs(dy) > 180) return;
    dx = clamp(dx, -90, 90); dy = clamp(dy, -90, 90);
    this.yaw -= dx * 0.0021; this.pitch = clamp(this.pitch - dy * 0.0021, -1.45, 1.45);
  };
  lock() {
    this.ensureSound();
    try { void (this.overlay.requestPointerLock() as unknown as Promise<void> | undefined)?.catch(() => { }); } catch { }
    setTimeout(() => {
      if (this.disposed || document.pointerLockElement === this.overlay) return;
      this.drag = true; this.paused = false; this.keys.clear(); window.focus(); this.cb.onLock(true);
    }, 350);
  }
  private drag = false;
  begin() { this.paused = false; this.ensureSound(); this.opts.fast = true; }
  private toggleTorch() {
    if (!this.torchOn && this.torch <= 0) return;
    this.torchOn = !this.torchOn; torchClick(this.torchOn);
    if (this.torchOn) this.sayOnce("torch", "The torch is warm. You can't see it.", 4, 20);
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
    if (!this.paused) { this.t += dt; this.update(dt); }
    this.camera.position.set(this.px, this.eye + this.jump.y, this.pz);
    this.camera.rotation.y = this.yaw; this.camera.rotation.x = this.pitch; this.camera.updateMatrixWorld();
    this.head.apply(this.camera, this.jump.airborne, this.jump.y);
    applyZoom(this.camera);
    try { this.renderer?.render(this.scene, this.camera); } catch { }
    const touch = this.flash.map((f, i) => Math.max(f, this.hold[i]));
    this.sense.draw({ touch, arcs: this.arcs, cover: this.swCover, white: this.swWhite });
    if (this.devMode) drawDevMap(this.mapCanvas, this);
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.1; this.cb.onHud(this.hud()); }
  }
  advance(n: number, dt = 1 / 30) { for (let i = 0; i < n; i++) this.frame(dt); }
  senseState() { return { touch: this.flash.map((f, i) => Math.max(f, this.hold[i])), arcs: this.arcs.map((a) => ({ ...a })), src: [...this.src.values()].map((s) => ({ id: s.id, kind: s.kind, level: s.vis, dist: s.dist, theta: s.theta, hallu: s.hallu })) }; }
  private hud(): HudState {
    const sd = this.world.pathToStair(this.nearNode());
    return {
      stamina: this.stamina, sanity: this.sanity, torch: this.torch, torchOn: this.torchOn, items: hudItems(this.items),
      msg: this.subT > 0 ? this.sub : this.msgT > 0 ? this.msg : "", prompt: this.prompt, fps: this.fps, dev: this.devMode,
      devText: `seed ${this.seed}${this.opts.test ? " (test maze)" : ""}\n${this.px.toFixed(1)}, ${this.pz.toFixed(1)}  yaw ${(this.yaw * 57.3).toFixed(0)}\nstairwell: ${Math.round(Math.hypot(...this.stairDelta()))} m away · route ≈ ${Number.isFinite(sd) ? Math.round(sd) : "?"} m\nsources ${this.src.size} · arcs ${this.arcs.length} · voices ${this.sound?.voiceCount ?? 0}\npresses ${this.presses}\nSwitch: ${this.forceOutcome}`,
      
    };
  }
  private stairDelta(): [number, number] {
    const W = this.world, far = (k: number) => { const [x, z] = W.nodeXZ(k); return Math.hypot(x - this.px, z - this.pz); };
    W.stair = W.stairs.reduce((a, b) => (far(b) < far(a) ? b : a));
    const [x, z] = W.nodeXZ(W.stair); return [x - this.px, z - this.pz]; }
  private nearNode(): number { const n = this.world.nearest(this.px, this.pz); if (!n) return 0; return n.s < n.poly.len / 2 ? n.poly.a : n.poly.b; }

  private update(dt: number) {
    this.msgT -= dt; this.subT -= dt;
    if (this.ending) { this.stepEnding(dt); this.hearing(dt); return; }
    const kd = (c: string) => this.keys.has(c);
    const want = (kd("KeyW") ? 1 : 0) - (kd("KeyS") ? 1 : 0), side = (kd("KeyD") ? 1 : 0) - (kd("KeyA") ? 1 : 0), moving = want !== 0 || side !== 0;
    this.crouch = kd("KeyC");
    const st = stepStamina(this.stamina, this.tired, !this.crouch && (kd("ShiftLeft") || kd("ShiftRight")), moving, dt);
    this.stamina = st.stamina; this.tired = st.tired;
    const was = this.jump.airborne; this.jump.step(!this.crouch && kd("Space"), dt);
    if (was && !this.jump.airborne) this.sound?.own(this.sound.thud(), 0.35, 1.5);
    let speed = this.crouch ? CROUCH_SPEED : st.run ? 4.1 : 2.3; if (this.tired) speed *= 0.75;
    const reaching = kd("KeyQ");
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let tx = fx * want + rx * side, tz = fz * want + rz * side; const l = Math.hypot(tx, tz);
    if (l > 0) { tx = (tx / l) * speed; tz = (tz / l) * speed; }
    const k = Math.min(1, dt * (moving ? 9 : 12)); this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k;
    const ox = this.px, oz = this.pz, nx = ox + this.vx * dt, nz = oz + this.vz * dt, out: [number, number] = [nx, nz];
    this.world.resolve(nx, nz, out, PR);
    const bx = nx - out[0], bz = nz - out[1], bl = Math.hypot(bx, bz);
    this.px = out[0]; this.pz = out[1];
    if (bl / dt > 0.15 && bl > 1e-5) {
      const nxn = bx / bl, nzn = bz / bl, vin = this.vx * nxn + this.vz * nzn;
      if (vin > 0) { this.vx -= vin * nxn; this.vz -= vin * nzn; }
      this.contact(nxn, nzn, bl / dt, fx, fz, rx, rz);
    }
    this.stride += Math.hypot(this.px - ox, this.pz - oz);
    const stepLen = st.run ? 1.9 : this.crouch ? 1.5 : 1.45;
    if (this.stride > stepLen) {
      this.stride = 0;
      if (this.sound && !this.jump.airborne) this.sound.own(this.sound.step(), this.crouch ? 0.16 : st.run ? 0.42 : 0.28, 0.9 + Math.random() * 0.2);
      if (Math.random() < 0.12) this.noteHeard("step");
    }
    this.eye = stepEye(this.eye, this.crouch ? CROUCH_EYE : 1.62, dt);
    for (let b = 0; b < 8; b++) { this.flash[b] *= Math.exp(-dt / 0.22); if (this.flash[b] < 0.005) this.flash[b] = 0; this.hold[b] = Math.max(0, this.hold[b] - dt / 0.8); }
    keepCharge(this.torch);
    if (this.torchOn && this.torch > 0.1) this.torch = Math.max(0.1, this.torch - dt / 1500);
    if (reaching) this.feel(fx, fz, rx, rz);
    this.world.prefetch(this.px, this.pz, 1.2);
    this.pruneT -= dt; if (this.pruneT <= 0) { this.pruneT = 2; this.world.prune(this.px, this.pz); }
    this.refreshNear();
    this.hearing(dt); this.unease(dt); this.setPieces(dt);
    const [dx, dz] = this.stairDelta();
    const line = this.exitSense.check(Math.hypot(dx, dz), this.t, this.msgT > 0 || this.subT > 0);
    if (line) this.say(line, 6);
  }

  private contact(nx: number, nz: number, speed: number, fx: number, fz: number, rx: number, rz: number) {
    const theta = Math.atan2(nx * rx + nz * rz, nx * fx + nz * fz);
    const [b0, w0, b1, w1] = binsFor(theta), impact = this.t - this.lastContact > 0.15;
    const f = clamp(0.55 + speed / 4, 0.55, 1);
    if (impact) { this.flash[b0] = Math.max(this.flash[b0], f * w0); this.flash[b1] = Math.max(this.flash[b1], f * w1); }
    this.hold[b0] = Math.max(this.hold[b0], 0.35 * w0); this.hold[b1] = Math.max(this.hold[b1], 0.35 * w1);
    if (impact && speed > 1.2 && this.sound) { this.sound.own(this.sound.thud(), clamp(speed / 4.2, 0.2, 1)); this.noteHeard("thud"); }
    this.lastContact = this.t;
    const tip = this.tipHere(); if (tip) this.touchedTip = this.t;
  }
  private feel(fx: number, fz: number, rx: number, rz: number) {
    for (const [bin, dx, dz] of [[0, fx, fz], [2, rx, rz], [6, -rx, -rz]] as const) {
      let d = 0.1; while (d <= 1.6 && this.world.free(this.px + dx * d, this.pz + dz * d, 0)) d += 0.1;
      if (d <= 1.6) this.hold[bin] = Math.max(this.hold[bin], lerp(0.7, 0.2, clamp((d - 0.25) / 1.25, 0, 1)));
    }
  }

  private ensureSound(): Sound {
    if (!this.sound) this.sound = new Sound();
    this.sound.resume(); return this.sound;
  }
  private noteHeard(tag: string) { if (this.heard[this.heard.length - 1] !== tag) { this.heard.push(tag); if (this.heard.length > 8) this.heard.shift(); } }
  private addSrc(s: Omit<Src, "v" | "ev" | "boost" | "level" | "vis" | "theta" | "dist" | "nextEv" | "hallu"> & Partial<Pick<Src, "hallu" | "nextEv">>): Src | null {
    if (!this.sound) return null;
    const v = this.sound.voice(), o: Src = { ev: [], boost: 1, level: 0, vis: 0, theta: 0, dist: 999, nextEv: this.t + rand(0.3, 2.5), hallu: false, ...s, v };
    this.src.set(o.id, o);
    if (o.contKind) this.sound.startLoop(v, o.contKind);
    return o;
  }
  private removeSrc(id: string) { const s = this.src.get(id); if (!s) return; this.sound?.free(s.v); this.src.delete(id); }
  private fire(s: Src, sb: SB) {
    this.sound?.fire(s.v, sb); s.ev.push({ t0: this.t, env: sb.env, dur: sb.dur });
    if (s.level > 0.03 && s.tag && !s.mimic) this.noteHeard(s.tag);
  }
  private syncStatic() {
    if (!this.sound) return;
    const want = new Set<string>(), cx = fdiv(this.px, CH), cz = fdiv(this.pz, CH), W = this.world;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const f = W.feat(cx + a, cz + b);
      for (const lm of f.landmarks) {
        const id = "lm:" + lm.node; want.add(id);
        if (this.src.has(id)) continue;
        const ph = hash01(this.seed, 5, lm.node) * 20;
        if (lm.kind === "drip") this.addSrc({ id, kind: "drip", loc: { node: lm.node }, vol: 1.0, range: 40, gen: () => this.sound!.drip(), interval: () => rand(1.8, 6.5), tag: "drip" });
        else if (lm.kind === "drain") this.addSrc({ id, kind: "drain", loc: { node: lm.node }, vol: 0.7, range: 42, contKind: "drain", cont: (t) => 0.8 + 0.2 * Math.sin(t * 0.9 + ph), tag: "drain" });
      }
      if (f.door !== null) {
        const id = "door:" + f.door; want.add(id);
        if (!this.src.has(id)) this.addSrc({ id, kind: "tick", loc: { node: f.door }, vol: 0.9, range: 45, gen: () => this.sound!.tick(), interval: () => rand(14, 32), tag: "tick" });
      }
      if (f.quiet !== null) {
        const id = "quiet:" + f.quiet; want.add(id);
        if (!this.src.has(id)) {
          const p = W.neighbors(f.quiet)[0][1];
          this.addSrc({ id, kind: "plea", loc: { poly: p, s: p.a === f.quiet ? 2.4 : p.len - 2.4 }, vol: 1.0, range: 50, tag: "plea", nextEv: this.t + 1 });
        }
      }
    }
    const sd = Math.hypot(...this.stairDelta());
    if (sd < 190) {
      const sid = "stair:" + W.stair; want.add(sid);
      if (!this.src.has(sid)) this.addSrc({ id: sid, kind: "waves", loc: { node: W.stair }, vol: 1.2, range: 90, contKind: "waves", cont: (t) => 0.1 + 0.9 * Math.pow(Math.sin(Math.PI * (t / 10.5 + 0.2)), 2), tag: "waves" });
    }
    for (const [id, s] of this.src) if (s.fixed === undefined && !s.hallu && !want.has(id) && !s.expires) this.removeSrc(id);
  }
  private quietSrc(): Src | null { for (const s of this.src.values()) if (s.kind === "plea") return s; return null; }

  private hearing(dt: number) {
    const W = this.world, t = this.t;
    if (!this.sound) { this.arcs = []; return; }
    if (this.sound.broken) { this.sound.dispose(); this.sound = null; this.sound = this.ensureSound(); for (const s of this.src.values()) s.v = this.sound!.voice(); }
    this.nextStatic -= dt; if (this.nextStatic <= 0) { this.nextStatic = 0.5; this.syncStatic(); }
    const n = W.nearest(this.px, this.pz), key = n ? n.poly.key : -1;
    if (this.fieldDirty || key !== this.fieldKey || t - this.fieldT > 0.35) { if (!this.field || t - this.fieldT > 0.08 || this.fieldDirty) { this.field = W.field(this.px, this.pz, 180); this.fieldKey = key; this.fieldT = t; this.fieldDirty = false; } }
    const f = this.field;
    this.arcs = [];
    const hushT = this.sw ? 1 : 0; this.hush += (hushT - this.hush) * Math.min(1, dt * (hushT ? 8 : 2));
    let duck = 1; const q = this.quietSrc();
    if (q && f) {
      const r = W.routeLoc(f, q.loc, this.px, this.pz); const d = r ? r.dist : Infinity;
      duck = smooth(24, 62, d);
      const qs = this.qs;
      if (d < 20) qs.near = true;
      if (qs.near && d > 38 && !qs.silenced) { qs.silenced = true; qs.near = false; this.sound.cut(q.v); q.ev.length = 0; this.subT = 0; }
      if (qs.silenced && d < 24) qs.silenced = false;
      const trend = (d - qs.prevD) / Math.max(dt, 1e-3); qs.prevD = d;
      qs.boostT = trend > 0.4 && d > 6 && d < 36 && qs.near ? Math.min(4, qs.boostT + dt) : Math.max(0, qs.boostT - dt * 2);
      q.boost = 1 + 0.9 * clamp(qs.boostT / 3, 0, 1);
      if (!qs.silenced && !this.sw && t >= q.nextEv && d < 46) { this.fire(q, this.sound.whisper()); q.nextEv = t + rand(4.5, 7.5); if (d < 30) { this.sub = "Please. Flip it. It's right there."; this.subT = 3.2; } }
      else if (t >= q.nextEv) q.nextEv = t + 1;
    }
    this.duck += (duck - this.duck) * Math.min(1, dt * 4);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let loudest = 0;
    for (const s of [...this.src.values()]) {
      if (s.expires !== undefined && t > s.expires) { this.removeSrc(s.id); continue; }
      if (s.walker) this.stepWalker(s, dt);
      if (s.mimic && this.checkMimic(s)) continue;
      const r = f ? W.routeLoc(f, s.loc, this.px, this.pz) : null;
      s.dist = r ? r.dist : 999;
      let d = 0;
      if (r && r.dist < s.range) {
        if (s.gen && t >= s.nextEv && !this.sw) { this.fire(s, s.gen()); if (s.mimic) s.mimic.left--; s.nextEv = t + (s.interval ? s.interval() : 3); }
        else if (s.gen && t >= s.nextEv) s.nextEv = t + 1;
        d = atten(r.dist, s.range);
      } else if (s.gen && t >= s.nextEv) s.nextEv = t + 1;
      const dk = s.kind === "plea" ? 1 - this.hush : this.duck * (1 - this.hush);
      let pulse: number;
      if (s.cont) pulse = s.cont(t); else { s.ev = s.ev.filter((e) => t - e.t0 < e.dur); pulse = 0; for (const e of s.ev) pulse = Math.max(pulse, e.env(t - e.t0)); }
      const gainConst = s.vol * d * dk * s.boost;
      s.level = pulse * gainConst; s.vis = Math.max(s.level, s.vis * Math.exp(-dt / 0.14));
      if (r) {
        const dx = r.tx - this.px, dz = r.tz - this.pz;
        if (Math.hypot(dx, dz) > 1e-3) s.theta = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
      }
      const behind = 0.6 + 0.4 * (0.5 + 0.5 * Math.cos(s.theta));
      const cutoff = (700 + 9000 * Math.pow(Math.max(0, 1 - s.dist / s.range), 2)) * behind;
      const audible = gainConst * (s.cont ? 2.6 : 1) * G;
      this.sound.mix(s.v, audible * (s.cont ? s.cont(t) : 1), Math.sin(s.theta) * 0.95, cutoff);
      if (s.vis >= THRESH) { this.arcs.push({ theta: s.theta, level: s.vis }); if (!s.hallu) loudest = Math.max(loudest, s.vis); }
      if (this.devMode && r && f) s.path = this.pathPoints(f, s.loc);
      else s.path = undefined;
    }
    this.beaconStep(dt);
    if (!this.rushDone && this.t >= 69 && !this.sw) this.rush();
    this.switchArcs(dt);
    this.silentFor = loudest < 0.03 ? this.silentFor + dt : 0;
  }
  private beacon: { v: Voice; s: SB; t: number } | null = null; private beaconWait = 4;
  private beaconStep(dt: number) {
    const W = this.world, snd = this.sound!, k = this.nearNode(), left = W.pathToStair(k);
    if (!this.beacon) {
      this.beaconWait -= dt;
      if (this.beaconWait > 0 || this.sw || left < 60 || !Number.isFinite(left)) return;
      this.beacon = { v: snd.voice(), s: snd.farKnock(), t: 0 }; snd.fire(this.beacon.v, this.beacon.s);
    }
    const b = this.beacon; b.t += dt;
    if (b.t >= b.s.dur || this.sw) { snd.free(b.v); this.beacon = null; this.beaconWait = left < 150 ? 9 : 13; return; }
    let best: [number, number] | null = null, bestD = left;
    for (const [, p] of W.neighbors(k)) {
      const d = W.pathToStair(p.a === k ? p.b : p.a);
      if (d < bestD) { bestD = d; best = W.pointAt(p, p.a === k ? 2.4 : p.len - 2.4) as [number, number]; }
    }
    if (!best) return;
    const dx = best[0] - this.px, dz = best[1] - this.pz, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const theta = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz), e = b.s.env(b.t);
    snd.mix(b.v, 0.8, Math.sin(theta) * 0.95, 1400);
    if (e * 0.55 >= THRESH) this.arcs.push({ theta, level: e * 0.55 });
  }
  private pathPoints(f: Field, loc: Loc): number[] {
    const W = this.world; let node = loc.node;
    if (node === undefined) { const p = loc.poly!; node = (f.dist.get(p.a) ?? 1e9) + loc.s! < (f.dist.get(p.b) ?? 1e9) + (p.len - loc.s!) ? p.a : p.b; }
    const pts: number[] = []; let guard = 0;
    for (let k: number | undefined = node; k !== undefined && guard++ < 400; k = f.prev.get(k)) { const [x, z] = W.nodeXZ(k); pts.push(x, z); }
    if (loc.poly) { const [x, z] = W.pointAt(loc.poly, loc.s!); pts.unshift(x, z); }
    pts.push(this.px, this.pz);
    return pts;
  }

  private unease(dt: number) {
    if (!this.sound || this.sw || !this.field) return;
    this.sanity = clamp(this.sanity + (this.silentFor > 8 ? -0.0016 : 0.003) * dt, 0, 1);
    const rate = 1 + (1 - this.sanity) * 2.2;
    this.halluT -= dt * rate; this.mimicT -= dt;
    if (this.halluT <= 0) {
      this.halluT = rand(25, 50);
      if (this.duck > 0.95) this.hallucinate();
    }
    if (this.mimicT <= 0) { this.mimicT = rand(300, 560); if (this.duck > 0.95 && this.heard.length >= 2) this.mimic(); }
  }
  private pick(lo: number, hi: number): number | null {
    const f = this.field; if (!f) return null;
    const c: number[] = []; for (const [k, d] of f.dist) if (d >= lo && d <= hi) c.push(k);
    return c.length ? c[Math.floor(Math.random() * c.length)] : null;
  }
  hallucinate(kind?: string) {
    const r = Math.random(), k = kind ?? (r < 0.45 ? "scuttle" : r < 0.85 ? "whisper" : "steps");
    if (!this.sound || !this.field) return;
    const id = "h:" + this.t.toFixed(2);
    if (k === "steps") {
      const a = this.pick(42, 80); if (a === null) return;
      const stopAt = Math.random() < 0.6 ? rand(5, 9) : rand(1.6, 3);
      this.addSrc({ id, kind: "steps", loc: { node: a }, vol: 0.85, range: 70, hallu: true, tag: "hstep", walker: { a, b: this.field.prev.get(a), u: 0, speed: rand(1.35, 1.7), stopAt, stepT: 0.3, arrived: false, left: 6 + Math.floor(Math.random() * 7) }, expires: this.t + 140 });
      return;
    }
    const near = k === "scuttle" ? this.pick(9, 24) : this.pick(5, 16);
    if (near === null) return;
    const sb = k === "scuttle" ? this.sound.scuttle() : this.sound.whisper();
    const s = this.addSrc({ id, kind: k, loc: { node: near }, vol: k === "scuttle" ? 0.8 : 0.7, range: 40, hallu: true, tag: k, nextEv: 1e9, expires: this.t + sb.dur + 0.8 });
    if (s) { s.level = 0.1; this.fire(s, sb); }
  }
  private rush() {
    const a = this.pick(24, 34) ?? this.pick(16, 60);
    if (a === null || !this.sound || !this.field) return;
    this.rushDone = true;
    this.addSrc({ id: "rush:" + this.t.toFixed(2), kind: "steps", loc: { node: a }, vol: 1.0, range: 90, hallu: true, tag: "hstep", walker: { a, b: this.field.prev.get(a), u: 0, speed: 1.5, stopAt: 3, stepT: 0.2, arrived: false, left: 999, charge: 2 }, expires: this.t + 40 });
  }
  mimic() {
    const tag = this.heard[Math.floor(Math.random() * (this.heard.length - 1))] ?? "drip";
    const a = this.pick(26, 48); if (a === null || !this.sound) return;
    const gen = (): SB => { const S = this.sound!; return tag === "drip" ? S.drip() : tag === "tick" ? S.tick() : tag === "thud" ? S.thud() : tag === "step" || tag === "hstep" ? S.step() : tag === "click" ? S.click() : tag === "plea" ? S.whisper() : S.drip(); };
    const d0 = this.field!.dist.get(a)!;
    this.addSrc({ id: "m:" + this.t.toFixed(2), kind: "mimic", loc: { node: a }, vol: 0.9, range: 60, hallu: true, tag, gen, interval: () => (tag === "step" || tag === "hstep" ? rand(0.5, 0.65) : rand(1.5, 4)), mimic: { d0, left: tag === "step" || tag === "hstep" ? 7 : 4 + Math.floor(Math.random() * 3) }, expires: this.t + 60, nextEv: this.t + 1.2 });
  }
  private checkMimic(s: Src): boolean {
    const m = s.mimic!;
    if ((s.dist > m.d0 + 14 && s.dist < 998) || s.dist < 10 || m.left <= 0 && this.t > s.nextEv) { this.sound?.cut(s.v); this.removeSrc(s.id); return true; }
    return false;
  }
  private stepWalker(s: Src, dt: number) {
    const w = s.walker!, W = this.world, f = this.field;
    if (w.arrived || !f) return;
    if (s.dist <= w.stopAt) { w.arrived = true; s.expires = this.t + 1.2; return; }
    if (w.charge !== undefined && w.speed < 11) {
      w.charge -= dt;
      if (w.charge <= 0) { w.speed = 11; w.stepT = 0; s.boost = 1.7; }
    }
    w.u += w.speed * dt;
    let p = w.b === undefined ? null : W.polyBetween(w.a, w.b);
    while (p && w.u >= p.len) {
      w.u -= p.len; w.a = w.b!; w.b = f.prev.get(w.a);
      if (w.b === undefined) { w.arrived = true; s.expires = this.t + 1.2; p = null; break; }
      p = W.polyBetween(w.a, w.b);
    }
    if (p) s.loc = { poly: p, s: p.a === w.a ? w.u : p.len - w.u }; else s.loc = { node: w.a };
    w.stepT -= dt;
    if (w.stepT <= 0 && this.sound) { this.fire(s, this.sound.step()); w.stepT = w.speed > 7 ? rand(0.15, 0.18) : rand(0.56, 0.66); if (--w.left <= 0) { w.arrived = true; s.expires = this.t + 1.2; } }
  }

  private refreshNear() {
    const cx = fdiv(this.px, CH), cz = fdiv(this.pz, CH), key = cx + "," + cz;
    if (key === this.nearChunk) return;
    this.nearChunk = key; this.nearList = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const f = this.world.feat(cx + a, cz + b);
      if (f.quiet !== null) this.nearList.push({ kind: "quiet", node: f.quiet });
      if (f.door !== null) this.nearList.push({ kind: "door", node: f.door });
    }
  }
  private tipHere(): { kind: "stair" | "door" | "quiet"; node: number } | null {
    const W = this.world, near = (k: number, r = 1.35) => { const [x, z] = W.nodeXZ(k); return Math.hypot(x - this.px, z - this.pz) < r; };
    if (near(W.stair, 9.5)) return { kind: "stair", node: W.stair };
    for (const n of this.nearList) if (n.node !== undefined && near(n.node)) return { kind: n.kind as "door" | "quiet", node: n.node };
    return null;
  }
  private setPieces(dt: number) {
    const tip = this.tipHere();
    this.prompt = "";
    if (tip?.kind === "stair") { this.stairExit(); return; }
    if (tip && this.t - this.touchedTip < 1.8) {
      if (tip.kind === "door") { this.prompt = "E  Cold metal. A door"; this.sayOnce("coldwall", "The wall is cold here. It is not concrete.", 4, 30); }
      else if (!this.sw) this.prompt = this.t - this.lastPress < 60 && this.presses > 0 ? "Something like a switch. It does not move yet" : "E  Something like a switch";
    }
    void dt;
  }
  private interact() {
    const tip = this.tipHere();
    if (!tip || this.t - this.touchedTip >= 1.8) return;
    if (tip.kind === "door") { this.ending = { to: 129, t: 0, dur: 2.6 }; this.sound?.own(this.sound.click(), 0.5); this.say("The handle burns with cold. The door gives.", 5); return; }
    if (tip.kind === "quiet" && !this.sw) {
      if (this.t - this.lastPress < 60 && this.presses > 0) { this.say("It does not move. Not yet."); return; }
      this.pressSwitch();
    }
  }
  private pressSwitch() {
    this.presses++; storeNum(this.seedKey, this.presses); this.lastPress = this.t;
    const auto = hash01(this.seed, 610, this.presses) < 0.35 ? "610" : "nothing";
    const outcome = this.forceOutcome === "auto" ? auto : this.forceOutcome;
    this.sw = { t: 0, outcome, no: this.presses }; this.sound?.own(this.sound!.click(), 0.7); this.noteHeard("click");
    this.msgT = 0; this.subT = 0; this.prompt = "";
    const q = this.quietSrc(); if (q && this.sound) { this.sound.cut(q.v); q.ev.length = 0; }
  }
  private switchArcs(dt: number) {
    const sw = this.sw; if (!sw || !this.sound) { this.swCover = 0; if (!this.ending) this.swWhite = 0; this.swVoice(0); return; }
    sw.t += dt;
    const t = sw.t; let level = 0;
    if (t >= 2 && t < 10) { const u = (t - 2) / 8; level = 0.012 + 0.75 * u * u; }
    else if (t >= 10 && sw.outcome === "610") {
      const u = clamp((t - 10) / 3, 0, 1); level = 0.76 + 0.9 * u; this.swCover = smooth(0, 1, u);
      if (t >= 13) this.swWhite = smooth(0, 1, (t - 13) / 3.2);
      if (t >= 16.4 && !this.ending) { this.ending = { to: 610, t: 0, dur: 0.5 }; }
    } else if (t >= 10 && sw.outcome === "nothing") {
      if (t >= 20 && !this.swAgain) { this.swAgain = true; const q = this.quietSrc(); if (q) { q.ev.length = 0; this.sound.cut(q.v); this.fire(q, this.sound.whisper()); this.sub = "...again."; this.subT = 2.4; } }
      if (t >= 24) { this.sw = null; this.swAgain = false; }
    }
    if (level > 0) for (let k = 0; k < 8; k++) this.arcs.push({ theta: (k * Math.PI) / 4, level });
    this.swVoice(level);
  }
  private swAgain = false; private swVoiceV: Voice | null = null;
  private swVoice(level: number) {
    if (!this.sound) return;
    if (!this.swVoiceV) { if (level <= 0) return; this.swVoiceV = this.sound.voice(); this.sound.startLoop(this.swVoiceV, "swell"); }
    if (level <= 0) { this.sound.cut(this.swVoiceV); return; }
    this.sound.mix(this.swVoiceV, level * G * 0.9, 0, 3000 + 6000 * level);
  }
  private stairExit() {
    if (this.ending) return;
    this.ending = { to: 7, t: 0, dur: 3 }; this.say("A step down. Then another. The sound of waves is under your feet.", 6);
  }
  private stepEnding(dt: number) {
    const e = this.ending!; e.t += dt;
    if (this.sound) this.sound.master.gain.setTargetAtTime(e.to === 610 ? 0.9 : Math.max(0, 0.9 * (1 - e.t / e.dur)), this.sound.now, 0.05);
    if (e.t >= e.dur) { const to = e.to; this.ending = null; this.paused = true; this.cb.onExit(to); }
  }

  private devKey(k: string): boolean {
    const W = this.world;
    const go = (s: { x: number; z: number; yaw: number } | null) => { if (s) this.teleport(s.x, s.z, s.yaw); return true; };
    if (k === "Digit1") return go(W.spotBefore(W.stair, 9));
    if (k === "Digit2") { const f = W.find("door", this.px, this.pz); return go(f?.node !== undefined ? W.spotBefore(f.node, 6) : null) || true; }
    if (k === "Digit3") { const f = W.find("quiet", this.px, this.pz); return go(f?.node !== undefined ? W.spotBefore(f.node, 30) : null) || true; }
    if (k === "Digit4") { this.rush(); this.say("Running footsteps"); return true; }
    if (k === "Digit5") { const [x, z] = W.nodeXZ(W.spawnNode); return go({ x, z, yaw: this.yaw }); }
    if (k === "KeyY") { this.forceOutcome = this.forceOutcome === "auto" ? "nothing" : this.forceOutcome === "nothing" ? "610" : "auto"; this.say("Switch outcome: " + this.forceOutcome); return true; }
    if (k === "KeyH") { this.hallucinate("steps"); return true; }
    if (k === "KeyJ") { if (this.heard.length < 2) this.heard.push("drip", "thud"); this.mimic(); return true; }
    if (k === "KeyK") { this.hallucinate(); return true; }
    return false;
  }
  teleport(x: number, z: number, yaw = this.yaw) {
    const n = this.world.nearest(x, z);
    if (n) { x = n.qx; z = n.qz; }
    this.px = x; this.pz = z; this.yaw = yaw; this.pitch = 0; this.vx = this.vz = 0; this.fieldDirty = true; this.nearChunk = "";
    for (const s of [...this.src.values()]) if (s.hallu) this.removeSrc(s.id);
    this.world.prefetch(x, z, 50);
  }
  setLook(yaw: number, pitch = 0) { this.yaw = yaw; this.pitch = pitch; }
  testSource(node: number, kind: "drip" | "waves" = "drip"): Src | null {
    return kind === "drip"
      ? this.addSrc({ id: "test:" + node, kind: "drip", loc: { node }, vol: 1, range: 60, gen: () => this.sound!.drip(), interval: () => 1.2, hallu: false, fixed: true })
      : this.addSrc({ id: "test:" + node, kind: "waves", loc: { node }, vol: 1.2, range: 90, contKind: "waves", cont: (t) => 0.1 + 0.9 * Math.pow(Math.sin(Math.PI * (t / 10.5 + 0.2)), 2), fixed: true });
  }
  clearTestSources() { for (const s of [...this.src.values()]) if (s.id.startsWith("test:")) this.removeSrc(s.id); }
  poly(): Poly | null { return this.world.nearest(this.px, this.pz)?.poly ?? null; }
  get hw() { return HW; }

  dispose() {
    this.untune?.();
    this.disposed = true; cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown); window.removeEventListener("keyup", this.onKeyUp); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.onResize);
    document.removeEventListener("pointerlockchange", this.onLockChange); document.removeEventListener("mousemove", this.onMouse); document.removeEventListener("visibilitychange", this.onBlur);
    this.overlay.removeEventListener("mousedown", this.onClick);
    if (document.pointerLockElement === this.overlay) document.exitPointerLock();
    this.sound?.dispose(); this.renderer?.dispose(); this.renderer?.domElement.remove(); this.overlay.remove(); this.mapCanvas.remove();
    if ((window as unknown as { __l6?: Engine }).__l6 === this) delete (window as unknown as { __l6?: Engine }).__l6;
  }
}
