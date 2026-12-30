import { HeadMotion } from "../../../shared/player/head";
import { torchClick } from "../../../shared/player/torch-click";
import { tune, isLow } from "../../../shared/system/quality";
import { smileTexture } from "../../../shared/entities/smiler";
import { discover } from "../../../shared/outposts/outposts";
import { trackCamera } from "../../../shared/system/dev-camera";
import { bag, hudItems, takenFrom, loadCharge, keepCharge } from "../../../shared/player/inventory";
import { step as noclip } from "../../../shared/player/noclip";
import { outskirts } from "../../../shared/outposts/outskirts";
import { applyZoom } from "../../../shared/player/zoom";
import { Jump, stepStamina, CROUCH_EYE, CROUCH_SPEED, stepEye } from "../../../shared/player/move";
import { NoRepeat } from "../../../shared/system/no-repeat";
import { ExitSense } from "../../../shared/system/exit-sense";
import info from "../info";
import { breathe, type Report } from "../../../shared/system/load-step";
import * as THREE from "three";
import { buildItemGeo } from "../../level-588/game/props";
import { B, BAY, C, CH, E, EYE, LM_PAD, N, PR, RNG, S, T, clamp, hash01, hash32, puddleAmount } from "./core";
import { World } from "./world";
import { Life } from "./people";
import { findSite, inCells, signs } from "./base";
import type { Chunk } from "./world";
import { GB, buildChunk, furnitureGeometry, type FurnCell } from "./mesher";
import type { MeshResult } from "./mesher";
import { Baker } from "./light";
import { createShared, makeChunkMaterial, makeLightTexture } from "./visuals";
import type { Shared } from "./visuals";
import { Sound } from "./audio";
import { HOUND_BITE, HOUND_BITE_HOLD } from "../../../shared/entities/creature-models";
import { makeNav } from "./nav";
import { buildHound, buildWorker } from "./creatures";
import type { Creature } from "./creatures";

export interface Item { id: string; name: string; n: number }
export interface HudState { stamina: number; sanity: number; items: Item[]; msg: string; prompt: string; torch: boolean; charge: number; corr: boolean; flick: boolean; fps: number; sector: string; pos: string; dev: boolean }
export interface Callbacks { onHud(h: HudState): void; onLevel2(): void; onDeath(): void; onLock(l: boolean): void }
export interface Opts { fast?: boolean; start?: [number, number, number] | null }

interface DoorObj { id: string; axis: 0 | 1; F: number; s0: number; hinge: 1 | -1; pivot: THREE.Group; angle: number; target: number; sgn: number; base: number; box: number[]; cx: number; cz: number; seen: boolean }
interface Crate { id: string; x: number; z: number; mesh: THREE.Mesh; opened: boolean; seen: boolean; gone: number; chunk: string; box: number[]; ang: number }
interface Entry { cx: number; cz: number; key: string; pendGeo: MeshResult | null; pendLm: Uint8Array | null; baker?: Baker; group?: THREE.Group; mesh?: THREE.Mesh; mat?: THREE.ShaderMaterial; tex?: THREE.DataTexture; doors: DoorObj[]; crates: Crate[]; workers: Worker[]; furn?: (FurnCell & { far: THREE.Mesh; near?: THREE.Mesh })[] }
const NEAR_IN = 16, NEAR_OUT = 24;
interface Worker { c: Creature; x: number; z: number; tapT: number; phase: number; bay: string }

const FIRST_EVENT = 360;
const SECTORS = ["Aquila", "Gild", "Gothic", "Ouroboros", "Garden", "Fabled"];
const WALK = 2.5, RUN = 5.2;

export class Engine {
  private head = new HeadMotion();
  world: World;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  scene = new THREE.Scene();
  shared: Shared;
  sound: Sound | null = null;
  entries = new Map<string, Entry>();
  private raf = 0;
  private last = 0;
  private keys = new Set<string>();
  yaw = -Math.PI / 2; pitch = 0;
  px = 26.25; pz = 26.25;
  vx = 0; vz = 0;
  t = 0;
  stamina = 100; sanity = 100; tired = false;
  paused = true;
  private stride = 0; private bob = 0; private moving = false; private stillT = 0;
  private items = bag();
  hasTorch = true; torchOn = false; private charge = loadCharge();
  private msg = ""; private msgT = 0;
  private hudT = 0; private frames = 0; private fpsT = 0; fps = 60;
  private doorGeo: THREE.BufferGeometry | null = null;
  private crateGeo: THREE.BufferGeometry | null = null;
  private frustum = new THREE.Frustum();
  private tmpM = new THREE.Matrix4();
  private entGroup = new THREE.Group();
  private stepQueue: number[] = [];
  flick = { state: "idle" as "idle" | "stutter" | "dark" | "restore", t: 0, dur: 0, next: 0, hall: 1, shown: false };
  private dirNext = FIRST_EVENT;
  private ent: { kind: "hound"; stage: "lurk" | "notice" | "chase" | "flee"; c: Creature; x: number; z: number; seenT: number; t: number; phase: number; goal?: [number, number]; snap?: number; rush?: boolean; stare?: number } | null = null;
  private route!: ReturnType<typeof makeNav>;
  private follow = { left: 0, last: -9, quiet: 0 };
  private noise = 0; private lastChase = -999;
  private smiler: { mesh: THREE.Mesh; t: number; dur: number } | null = null;
  private smilerTex: THREE.Texture | null = null;
  private dripT = 6; private clangT = 55 + Math.random() * 40;
  private crateT = 20; private gardenT = 0; private gardenMsg = false;
  private bites = 0; private lastBite = 0; private dead = false; private lvl2 = false; private fade = 1; private exitHint = false;
  private noRepeat = new NoRepeat();
  private exitSense = new ExitSense(info.nearExit.any);
  private lastBlendT = -9; private fogTarget = new THREE.Vector3(0.12, 0.13, 0.15); private fogDTarget = 0.02;
  private corr = false;
  private looted = new Set<string>();
  devMode = false;
  private jump = new Jump();
  private R = 2;
  private voidColor = new THREE.Color(0x000000);
  stepMs: number[] = [];
  private disposed = false;
  private onMouse: (e: MouseEvent) => void;
  private ignoreMouse = 3;

  constructor(private container: HTMLElement, public seed: number, private cb: Callbacks, private opts: Opts = {}) {
    this.looted = takenFrom(seed);
    this.world = new World(seed);
    this.renderer = new THREE.WebGLRenderer({ antialias: !isLow(), powerPreference: "high-performance" });
    this.untune = tune(this.renderer);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setClearColor(0x14161a);
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = "block";
    this.camera = new THREE.PerspectiveCamera(72, container.clientWidth / container.clientHeight, 0.08, 150);
    trackCamera(this.camera);
    this.camera.rotation.order = "YXZ";
    this.shared = createShared(this.renderer.capabilities.getMaxAnisotropy());
    this.scene.fog = new THREE.FogExp2(0x202428, 0.02);
    this.scene.background = new THREE.Color(0x14161a);
    this.scene.add(this.entGroup);
    const self = this;
    this.life = new Life(this.scene, { say: (m, secs) => this.say(m, secs), give: (id) => this.addItem(id), get sound() { return self.sound ?? null; }, taken: takenFrom(seed + 0.5), collide: (x, z, r) => this.world.collide(x, z, r, null), los: (a, b, c, d) => this.world.los(a, b, c, d) });
    const b = new URLSearchParams(location.search).has("base") ? findSite(seed) : null;
    if (b) {
      { this.px = (b.gi + 30) * C; this.pz = (b.gj - 5) * C; this.yaw = Math.PI; }
    }
    this.flick.next = opts.fast ? 25 : 270 + Math.random() * 200;
    if (opts.fast) this.dirNext = 20;
    if (opts.start) { this.px = opts.start[0]; this.pz = opts.start[1]; this.yaw = opts.start[2]; }
    [this.px, this.pz] = this.world.collide(this.px, this.pz, PR + 0.05, null);
    this.onMouse = (e) => this.mouse(e);
    this.bind();
    this.route = makeNav((x, z, r) => this.world.collide(x, z, r, null));
    this.buildSharedGeo();
  }
  async load(report: Report) {
    const need = this.neededChunks().length;
    let steps = 0, more = true;
    while (more && steps < 80) {
      const t0 = performance.now();
      while (more && steps < 80 && performance.now() - t0 < 30) { more = this.pump(true); steps++; }
      const built = this.neededChunks().filter(([x, z]) => this.entries.get(x + "," + z)?.group).length;
      report(Math.max(built / need, steps / 80));
      await breathe();
      if (this.disposed) return;
    }
    report(1);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private buildSharedGeo() {
    const d = new GB(this.world);
    d.mat(6, [0.5, 0.56, 0.54], 0, true);
    d.box(-0.04, 0, -0.03, 1.43, 2.16, 0.03, {});
    d.mat(6, [0.2, 0.2, 0.22], 0, true);
    d.box(0.15, 0.96, 0.03, 1.2, 1.02, 0.07, {}); d.box(0.15, 0.96, -0.07, 1.2, 1.02, -0.03, {});
    d.box(0.0, 0.005, 0.03, 1.38, 0.25, 0.045, {}); d.box(0.0, 0.005, -0.045, 1.38, 0.25, -0.03, {});
    this.doorGeo = d.geometry();
    const c = new GB(this.world);
    c.mat(7, [1.0, 0.82, 0.58], 0, true);
    c.box(-0.31, 0.06, -0.26, 0.31, 0.5, 0.26, {});
    c.mat(7, [0.62, 0.46, 0.3], 0, true);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.box(sx * 0.31 - 0.035, 0, sz * 0.26 - 0.035, sx * 0.31 + 0.035, 0.53, sz * 0.26 + 0.035, {});
    c.box(-0.33, 0.5, -0.28, 0.33, 0.54, -0.2, {}); c.box(-0.33, 0.5, 0.2, 0.33, 0.54, 0.28, {});
    this.crateGeo = c.geometry();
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
  private eye = EYE;
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const k = e.code;
    this.keys.add(k);
    if (this.paused) return;
    if (this.devMode && k === "Digit8") { const b = this.world.baseAt(Math.floor(this.px / C), Math.floor(this.pz / C)); if (b) this.life.raid(b, this.px, this.pz); return; }
    if (this.devMode && k === "Digit7") { this.gotoBase(); return; }
    if (this.devMode && k === "Digit9") { this.toggleFlicker(); return; }
    if (this.devMode && k === "Digit0") { const b = this.world.baseAt(Math.floor(this.px / C), Math.floor(this.pz / C)); if (b) this.life.expedition(b); return; }
    if (k === "Backquote") { this.devMode = !this.devMode; return; }
    if (this.devMode && /^Digit[1-6]$/.test(k)) { this.gotoSector(Number(k.slice(5)) - 1); return; }
    if (k === "KeyE") this.interact();
    if (k === "KeyF" && this.hasTorch && (this.charge > 0 || this.torchOn)) { this.torchOn = !this.torchOn; torchClick(this.torchOn); }
    if (k === "Digit1") this.useItem("almond");
    if (k === "Digit2") this.useItem("food");
    const other = ({ Digit3: "flash", Digit4: "battery", Digit5: "bandage", Digit6: "bottle" } as Record<string, string>)[k];
    if (other) this.useItem(other);
  };
  gotoBase() {
    const b = findSite(this.world.seed, Math.floor(this.px / C), Math.floor(this.pz / C));
    if (!b) { this.say("No Base Alpha found nearby.", 3); return; }
    this.removeEnt(); this.vx = this.vz = 0;
    this.px = (b.gi + 30) * C; this.pz = (b.gj - 5) * C; this.yaw = Math.PI;
    for (let q = 0; q < 200; q++) if (!this.pump(true)) break;
    this.prune(); this.detail(true); this.say("Base Alpha", 3);
  }

  gotoSector(s: number) {
    const w = this.world, ci = Math.floor(this.px / BAY), cj = Math.floor(this.pz / BAY);
    const fits = (i: number, j: number, n: number) => {
      for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) if (w.bayAt(i + x, j + y).sector !== s || w.isCorr(Math.floor((i + x) / (N / B)), Math.floor((j + y) / (N / B)))) return false;
      return true;
    };
    for (const n of [1, 0]) for (let r = 8; r < 300; r++) for (let a = 0; a < 48; a++) {
      const i = ci + Math.round(Math.cos(a / 48 * 6.283) * r), j = cj + Math.round(Math.sin(a / 48 * 6.283) * r);
      if (!fits(i, j, n)) continue;
      this.removeEnt(); this.vx = this.vz = 0;
      [this.px, this.pz] = w.collide(i * BAY + 2.2, j * BAY + 2.2, PR + 0.05, null);
      for (let q = 0; q < 200; q++) if (!this.pump(true)) break;
      this.prune(); this.detail(true); this.say(SECTORS[s], 3);
      return;
    }
    this.say("No " + SECTORS[s] + " found nearby.", 3);
  }
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onBlur = () => { this.keys.clear(); this.vx = this.vz = 0; };
  private onResize = () => {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  };
  private onClick = () => { if (!this.paused) this.interact(); };
  private onLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.paused = !locked && !this.opts.fast;
    this.ignoreMouse = 4;
    this.keys.clear();
    this.cb.onLock(locked);
  };
  lock() {
    const el = this.renderer.domElement;
    this.sound ??= new Sound();
    this.sound.resume();
    type PL = (o?: { unadjustedMovement?: boolean }) => Promise<void> | void;
    const req = el.requestPointerLock as unknown as PL;
    try {
      const r = req.call(el, { unadjustedMovement: true });
      if (r && typeof (r as Promise<void>).catch === "function") (r as Promise<void>).catch(() => { try { el.requestPointerLock(); } catch { } });
    } catch { try { el.requestPointerLock(); } catch { } }
  }
  private mouse(e: MouseEvent) {
    if (this.paused || document.pointerLockElement !== this.renderer.domElement) return;
    if (this.ignoreMouse > 0) { this.ignoreMouse--; return; }
    let dx = e.movementX, dy = e.movementY;
    if (!isFinite(dx) || !isFinite(dy) || Math.abs(dx) > 180 || Math.abs(dy) > 180) return;
    dx = clamp(dx, -90, 90); dy = clamp(dy, -90, 90);
    this.yaw -= dx * 0.0021;
    this.pitch = clamp(this.pitch - dy * 0.0021, -1.45, 1.45);
  }

  private neededChunks(): [number, number][] {
    const pcx = Math.floor(this.px / CH), pcz = Math.floor(this.pz / CH);
    const out: [number, number, number][] = [];
    for (let dz = -this.R; dz <= this.R; dz++) for (let dx = -this.R; dx <= this.R; dx++) {
      const cx = pcx + dx, cz = pcz + dz;
      const d = Math.hypot((cx + 0.5) * CH - this.px, (cz + 0.5) * CH - this.pz);
      out.push([cx, cz, d]);
    }
    out.sort((a, b) => a[2] - b[2]);
    return out.map((o) => [o[0], o[1]]);
  }
  private pump(initial = false): boolean {
    for (const [cx, cz] of this.neededChunks()) {
      const key = cx + "," + cz;
      let e = this.entries.get(key);
      if (!e) { e = { cx, cz, key, pendGeo: null, pendLm: null, doors: [], crates: [], workers: [] }; this.entries.set(key, e); }
      if (e.group) continue;
      const ch = this.world.chunk(cx, cz);
      if (!e.pendGeo) { const t0 = performance.now(); e.pendGeo = buildChunk(this.world, ch); this.stepMs.push(performance.now() - t0); return true; }
      if (!e.pendLm) {
        const t0 = performance.now();
        e.baker ??= new Baker(this.world, ch);
        e.baker.step(initial ? 64 : 12);
        if (e.baker.done) e.pendLm = e.baker.out;
        this.stepMs.push(performance.now() - t0);
        return true;
      }
      this.commit(e, ch);
      return true;
    }
    void initial;
    return false;
  }
  private commit(e: Entry, ch: Chunk) {
    const org = new THREE.Vector2((ch.cx * N - LM_PAD) * C, (ch.cz * N - LM_PAD) * C);
    e.tex = makeLightTexture(e.pendLm!);
    e.mat = makeChunkMaterial(this.shared, e.tex, org);
    e.group = new THREE.Group();
    e.mesh = new THREE.Mesh(e.pendGeo!.geo, e.mat);
    e.mesh.frustumCulled = false;
    e.group.add(e.mesh);
    e.furn = e.pendGeo!.furn.map((c) => ({ ...c, far: new THREE.Mesh(c.lo, e.mat!) }));
    for (const c of e.furn) e.group.add(c.far);
    e.pendGeo = null; e.pendLm = null;
    for (const d of ch.doors) this.makeDoor(e, d);
    this.scene.add(e.group);
    const bi0 = ch.cx * (N / B), bj0 = ch.cz * (N / B);
    for (let bj = bj0; bj < bj0 + N / B; bj++) for (let bi = bi0; bi < bi0 + N / B; bi++) {
      const bay = this.world.bayAt(bi, bj);
      if (bay.sector === S.GILD && hash01(this.seed, 0xc2a, bi, bj) < 0.17 && !bay.room) {
        const r = new RNG(hash32(this.seed, 0xc2b, bi, bj));
        const bx = bi * BAY + r.range(1.5, 6), bz = bj * BAY + r.range(1.5, 6);
        const n = r.int(2, 4);
        for (let k = 0; k < n; k++) this.addCrate(e, bx + r.range(-0.9, 0.9), bz + r.range(-0.9, 0.9), `g${bi},${bj},${k}`);
      }
      if (bay.worker) this.addWorker(e, bay.bi, bay.bj);
    }
  }
  private unload(e: Entry) {
    if (e.group) {
      this.scene.remove(e.group);
      e.mesh?.geometry.dispose(); e.mat?.dispose();
      for (const c of e.furn ?? []) { c.far.geometry.dispose(); c.near?.geometry.dispose(); } e.tex?.dispose();
      for (const w of e.workers) { this.entGroup.remove(w.c.group); w.c.dispose(); }
    }
    this.entries.delete(e.key);
  }
  private detail(all = false) {
    let next: { e: Entry; c: NonNullable<Entry["furn"]>[number]; d: number } | null = null;
    for (const e of this.entries.values()) for (const c of e.furn ?? []) {
      const d = Math.hypot(Math.max(c.x0 - this.px, 0, this.px - c.x1), Math.max(c.z0 - this.pz, 0, this.pz - c.z1));
      if (c.near && d > NEAR_OUT) { e.group!.remove(c.near); c.near.geometry.dispose(); c.near = undefined; c.far.visible = true; }
      else if (!c.near && d < NEAR_IN && (all || !next || d < next.d)) {
        if (all) this.fullModel(e, c);
        else next = { e, c, d };
      }
    }
    if (next) this.fullModel(next.e, next.c);
  }
  private fullModel(e: Entry, c: NonNullable<Entry["furn"]>[number]) {
    c.near = new THREE.Mesh(furnitureGeometry(this.world, c.parts, true), e.mat!);
    e.group!.add(c.near); c.far.visible = false;
  }
  private prune() {
    const pcx = Math.floor(this.px / CH), pcz = Math.floor(this.pz / CH);
    for (const e of [...this.entries.values()]) if (Math.abs(e.cx - pcx) > this.R + 1 || Math.abs(e.cz - pcz) > this.R + 1) this.unload(e);
    this.world.dropFar(pcx, pcz, this.R + 3);
  }

  private makeDoor(e: Entry, d: Chunk["doors"][number]) {
    const axis = d.axis;
    const F = axis === 0 ? d.gi * C : d.gj * C;
    const s0 = axis === 0 ? d.gj * C : d.gi * C;
    const base = axis === 0 ? (d.hinge === 1 ? -Math.PI / 2 : Math.PI / 2) : (d.hinge === 1 ? 0 : Math.PI);
    const pivot = new THREE.Group();
    const hs = d.hinge === 1 ? s0 + 0.06 : s0 + C - 0.06;
    pivot.position.set(axis === 0 ? F : hs, 0, axis === 0 ? hs : F);
    pivot.rotation.y = base;
    const m = new THREE.Mesh(this.doorGeo!, e.mat!);
    m.frustumCulled = false;
    pivot.add(m);
    e.group!.add(pivot);
    const box = axis === 0 ? [F - 0.05, s0, F + 0.05, s0 + C] : [s0, F - 0.05, s0 + C, F + 0.05];
    e.doors.push({ id: d.id, axis, F, s0, hinge: d.hinge, pivot, angle: 0, target: 0, sgn: 1, base, box, cx: e.cx, cz: e.cz, seen: false });
  }
  private openDoor(d: DoorObj, fromX: number, fromZ: number, amount = 1.75, silent = false) {
    const away = Math.sign(d.F - (d.axis === 0 ? fromX : fromZ)) || 1;
    const perp = (th: number) => (d.axis === 0 ? Math.cos(th) : -Math.sin(th));
    d.sgn = perp(d.base + 0.5) * away > 0 ? 1 : -1;
    d.target = amount;
    if (!silent) this.sound?.creak([d.axis === 0 ? d.F : d.s0 + 0.7, 1.2, d.axis === 0 ? d.s0 + 0.7 : d.F]);
  }
  private doorBoxes(): number[][] {
    const out: number[][] = [];
    for (const e of this.entries.values()) {
      if (Math.abs(e.cx * CH + CH / 2 - this.px) > CH * 1.2 || Math.abs(e.cz * CH + CH / 2 - this.pz) > CH * 1.2) continue;
      for (const d of e.doors) if (d.angle < 0.55) out.push(d.box);
      for (const c of e.crates) if (c.gone === 0) out.push(c.box);
    }
    return out;
  }
  private updateDoors(dt: number) {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    for (const e of this.entries.values()) for (const d of e.doors) {
      const mx = d.axis === 0 ? d.F : d.s0 + C / 2, mz = d.axis === 0 ? d.s0 + C / 2 : d.F;
      const dx = mx - this.px, dz = mz - this.pz, dd = Math.hypot(dx, dz);
      if (dd < 1.35 && d.target === 0 && d.angle < 0.4 && (dx * fx + dz * fz) / (dd + 1e-6) > 0.35 && this.moving) this.openDoor(d, this.px, this.pz);
      if (d.angle !== d.target) {
        const sp = d.target > d.angle ? 2.6 : 1.5;
        d.angle += Math.sign(d.target - d.angle) * Math.min(Math.abs(d.target - d.angle), sp * dt);
        d.pivot.rotation.y = d.base + d.sgn * d.angle;
      }
    }
  }

  private addCrate(e: Entry, x: number, z: number, id: string): Crate | null {
    if (this.looted.has(id) || !e.group) return null;
    if (this.allCrates().some((q) => Math.hypot(q.x - x, q.z - z) < 0.95)) return null;
    const [cx, cz] = this.world.collide(x, z, 0.45, null);
    if (Math.hypot(cx - x, cz - z) > 0.05) return null;
    const mesh = new THREE.Mesh(this.crateGeo!, e.mat!);
    const ang = hash01(this.seed, 0xcc, Math.round(x * 10), Math.round(z * 10)) * 3.14;
    mesh.position.set(x, 0, z); mesh.rotation.y = ang; mesh.frustumCulled = false;
    e.group.add(mesh);
    const c: Crate = { id, x, z, mesh, opened: false, seen: false, gone: 0, chunk: e.key, box: [x - 0.3, z - 0.3, x + 0.3, z + 0.3], ang };
    e.crates.push(c);
    return c;
  }
  private removeCrate(e: Entry, c: Crate) {
    e.group?.remove(c.mesh);
    e.crates = e.crates.filter((q) => q !== c);
  }
  private allCrates(): Crate[] { const o: Crate[] = []; for (const e of this.entries.values()) o.push(...e.crates); return o; }

  private isSeen(x: number, y: number, z: number, maxD = 70): boolean {
    const dx = x - this.px, dz = z - this.pz;
    if (dx * dx + dz * dz > maxD * maxD) return false;
    if (!this.frustum.containsPoint(new THREE.Vector3(x, y, z))) return false;
    return this.world.los(this.px, this.pz, x, z);
  }
  private updateCrates(dt: number) {
    this.crateT -= dt;
    const all = this.allCrates();
    for (const c of all) {
      const e = this.entries.get(c.chunk)!;
      const seen = this.isSeen(c.x, 0.3, c.z);
      if (seen) { c.seen = true; c.gone = 0; }
      else if (c.seen && !c.opened) {
        c.gone += dt;
        if (c.gone > 25 + (hash32(this.seed, c.id.length, Math.round(c.x)) % 60) && Math.hypot(c.x - this.px, c.z - this.pz) > 9) this.removeCrate(e, c);
      } else if (c.opened && !seen) { c.gone += dt; if (c.gone > 12) this.removeCrate(e, c); }
    }
    if (this.crateT <= 0 && this.flick.state === "idle" && !this.corr) {
      this.crateT = 35 + Math.random() * 60;
      if (all.length < 5) this.spawnCrate(1);
    }
  }
  spawnCrate(n: number) {
    for (let k = 0; k < n; k++) {
      for (let a = 0; a < 20; a++) {
        const ang = Math.random() * Math.PI * 2, d = 12 + Math.random() * 30;
        const x = this.px + Math.cos(ang) * d, z = this.pz + Math.sin(ang) * d;
        const e = this.entries.get(Math.floor(x / CH) + "," + Math.floor(z / CH));
        if (!e || !e.group || this.world.chunk(e.cx, e.cz).corr) continue;
        if (this.isSeen(x, 0.3, z, 90)) continue;
        const [wx, wz] = this.world.collide(x, z, 1.1, null);
        if (Math.hypot(wx - x, wz - z) < 0.01 && Math.random() < 0.7) continue;
        const id = "d" + Math.floor(this.t) + "," + a + "," + k;
        if (this.addCrate(e, x, z, id)) break;
      }
    }
  }
  private nearestCrate(): Crate | null {
    const fx = -Math.sin(this.yaw) * Math.cos(this.pitch), fz = -Math.cos(this.yaw) * Math.cos(this.pitch), fy = Math.sin(this.pitch);
    let best: Crate | null = null, bd = 2.6;
    for (const c of this.allCrates()) {
      if (c.opened) continue;
      const dx = c.x - this.px, dy = 0.3 - EYE, dz = c.z - this.pz;
      const d = Math.hypot(dx, dy, dz);
      if (d < bd && (dx * fx + dy * fy + dz * fz) / d > 0.86) { bd = d; best = c; }
    }
    return best;
  }
  private interact() {
    if (this.leaving >= 0) return;
    const door = this.usableExit();
    if (!door && this.life.use(this.world.baseAt(Math.floor(this.px / C), Math.floor(this.pz / C)), this.px, this.pz, this.yaw)) return;
    if (door) { this.leaving = 0; this.sound?.creak([door.x, 1.2, door.z]); return; }
    const c = this.nearestCrate();
    if (!c) return;
    c.opened = true; c.gone = 0;
    this.looted.add(c.id);
    const r = Math.random();
    const say = (m: string) => this.say(m, 4);
    if (r < 0.5) say(["Packing foam and splintered planks.", "Rusted bolts, a coil of wire.", "Nothing but sawdust.", "Empty. It smells of damp."][Math.floor(Math.random() * 4)]);
    else if (r < 0.68) { say(this.addItem("almond") ? "Almond Water." : "I can't carry any more."); }
    else if (r < 0.8) { say(this.addItem("food") ? "A sealed tin of Royal Rations." : "I can't carry any more."); }
    else if (r < 0.86 && !this.hasTorch) { this.hasTorch = true; say("A torch. It will draw attention in the halls."); }
    else if (r < 0.93) { this.sanity = Math.max(0, this.sanity - 3); this.stamina = Math.max(0, this.stamina - 12); say("Something in the crate cut my hand."); }
    else say("Yarn, and a pen with no ink.");
    const got = r >= 0.5 && r < 0.68 ? "almond" : r >= 0.68 && r < 0.8 ? "food" : null;
    if (got) {
      if (this.msg === "I can't carry any more.") { c.opened = false; this.looted.delete(c.id); return; }
      const m = new THREE.Mesh(buildItemGeo(got), new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x999999 }));
      m.position.y = 0.55; m.scale.setScalar(1.7); c.mesh.add(m);
    }
    this.sound?.pickup();
    c.mesh.scale.y = 0.85;
  }
  private addItem(id: string) {
    if (Object.values(this.items).reduce((a, n) => a + n, 0) >= 6) return false;
    this.items[id] = (this.items[id] ?? 0) + 1; return true;
  }
  private useItem(id: string) {
    if (!(this.items[id] > 0)) return;
    if (id === "battery") { this.items[id]--; this.charge = Math.min(1, this.charge + 0.6); this.say("New batteries in the torch."); return; }
    if (id !== "almond" && id !== "food") { this.say("Nothing here needs it.", 2.5); return; }
    this.items[id]--;
    if (id === "almond") { this.stamina = Math.min(100, this.stamina + 30); this.sanity = Math.min(100, this.sanity + 22); this.say("Sweet, and nutty. My head clears.", 4); }
    else { this.stamina = Math.min(100, this.stamina + 45); this.sanity = Math.min(100, this.sanity + 6); this.say("I eat. It is cold.", 3); }
  }
  private sayOnce(m: string, secs: number) { if (this.noRepeat.ok(m, this.t)) this.say(m, secs); }
  say(m: string, secs = 4) { this.msg = m; this.msgT = secs; }

  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0.0005, (now - this.last) / 1000));
    this.last = now;
    this.frames++; this.fpsT += dt;
    if (this.fpsT > 1) { this.fps = Math.round(this.frames / this.fpsT); this.frames = 0; this.fpsT = 0; }
    if (!this.paused && !this.dead && !this.lvl2) this.sim(dt);
    else this.shared.uTime.value += dt;
    this.applyCamera();
    applyZoom(this.camera);
    this.renderer.render(this.scene, this.camera);
  };
  private applyCamera() {
    this.camera.position.set(this.px, this.eye + this.jump.y, this.pz);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.head.apply(this.camera, this.jump.airborne, this.jump.y);
    this.camera.updateMatrixWorld();
    this.tmpM.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.tmpM);
    this.shared.uTorchDir.value.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  private sim(dt: number) {
    keepCharge(this.charge);
    if (this.torchOn) { this.charge = Math.max(0, this.charge - dt / 1500); if (!this.charge) { this.torchOn = false; this.say("The torch is dead."); } }
    this.t += dt * (this.opts.fast ? 1 : 1);
    this.shared.uTime.value += dt;
    const k = this.keys;
    let ix = 0, iz = 0;
    if (k.has("KeyW") || k.has("ArrowUp")) iz -= 1;
    if (k.has("KeyS") || k.has("ArrowDown")) iz += 1;
    if (k.has("KeyA") || k.has("ArrowLeft")) ix -= 1;
    if (k.has("KeyD") || k.has("ArrowRight")) ix += 1;
    const il = Math.hypot(ix, iz) || 1; ix /= il; iz /= il;
    noclip(dt, { x: this.px, z: this.pz, vx: this.vx, vz: this.vz, yaw: this.yaw, keys: this.keys, dev: this.devMode, to: 128, solid: (x, z) => { const c = this.world.collide(x, z, PR, null); return Math.hypot(c[0] - x, c[1] - z) > 0.01; }, refuse: inCells(this.world.baseAt(Math.floor(this.px / C), Math.floor(this.pz / C)), Math.floor(this.px / C), Math.floor(this.pz / C), 6) });
    const crouch = k.has("KeyC");
    this.eye = stepEye(this.eye, crouch ? CROUCH_EYE : EYE, dt);
    const wantRun = !crouch && (k.has("ShiftLeft") || k.has("ShiftRight")) && (ix !== 0 || iz !== 0);
    const st = stepStamina(this.stamina / 100, this.tired, wantRun, this.moving || wantRun, dt);
    this.stamina = st.stamina * 100; this.tired = st.tired; const run = st.run;
    this.jump.step(!crouch && k.has("Space"), dt);
    const slow = 1 - 0.12 * clamp(this.gardenT / 600, 0, 1);
    const sp = (crouch ? CROUCH_SPEED : run ? RUN : WALK) * slow;
    const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    const tvx = (ix * cs + iz * sn) * sp, tvz = (-ix * sn + iz * cs) * sp;
    const a = Math.min(1, dt * 9);
    this.vx += (tvx - this.vx) * a; this.vz += (tvz - this.vz) * a;
    const dyn = this.doorBoxes();
    const steps = Math.max(1, Math.ceil(Math.hypot(this.vx, this.vz) * dt / 0.12));
    let moved = 0;
    for (let s = 0; s < steps; s++) {
      const nx = this.px + (this.vx * dt) / steps, nz = this.pz + (this.vz * dt) / steps;
      const [cx, cz] = this.world.collide(nx, nz, PR, dyn);
      moved += Math.hypot(cx - this.px, cz - this.pz);
      this.px = cx; this.pz = cz;
    }
    this.moving = Math.hypot(this.vx, this.vz) > 0.4 && moved > 0.0005;
    const speedNow = moved / dt;
    if (this.moving) {
      this.stillT = 0;
      this.stride += moved; this.bob += moved * 5.2;
      const len = speedNow > 3.6 ? 1.75 : 1.2;
      if (this.stride > len) {
        this.stride = 0;
        const wet = !this.corr && puddleAmount(this.px, this.pz, this.world.wetnessAt(this.px, this.pz)) > 0.45;
        this.sound?.footstep(speedNow > 3.6, wet, null, crouch ? 0.4 : 1);
        if (speedNow > 3.6 && !this.corr) this.noise += 1.2;
        this.onStep();
      }
    } else this.stillT += dt;
    this.corr = this.world.chunk(Math.floor(this.px / CH), Math.floor(this.pz / CH)).corr;
    const t0 = performance.now(), budget = dt > 0.03 ? 4 : 8;
    while (this.pump() && performance.now() - t0 < budget);
    this.detail();
    this.pruneT -= dt;
    if (this.pruneT <= 0) { this.pruneT = 2; this.prune(); }
    this.updateDoors(dt);
    this.updateCrates(dt);
    this.updateFlicker(dt);
    this.updateStats(dt);
    this.updateDirector(dt);
    this.life.halls(dt, this.corr ? this.world.baseAt(Math.floor(this.px / C), Math.floor(this.pz / C)) : null, this.px, this.pz, this.yaw);
    this.life.update(dt, this.world.baseAt(Math.floor(this.px / C), Math.floor(this.pz / C)), this.px, this.pz, this.flick.state === "stutter" || this.flick.state === "dark");
    this.updateWorkers(dt);
    this.updateAmbience(dt);
    this.updateLook(dt);
    this.exitCheck(dt);
  }
  private pruneT = 2;
  
  private toggleFlicker() {
    const f = this.flick;
    if (f.state === "idle") { f.state = "stutter"; f.t = 0; this.sound?.lightsFail(); }
    else if (f.state !== "restore") { f.state = "restore"; f.t = 0; this.sound?.lightsOn(); }
  }
  private updateFlicker(dt: number) {
    const f = this.flick;
    f.t += dt;
    const fastK = this.opts.fast ? 0.3 : 1;
    if (f.state === "idle") {
      f.hall = 1;
      if (this.t > f.next && !this.corr && !this.ent) {
        f.state = "stutter"; f.t = 0; this.sound?.lightsFail();
      }
    } else if (f.state === "stutter") {
      const p = f.t / 2.2;
      f.hall = Math.random() < 0.55 - 0.5 * p ? (Math.random() < 0.5 ? 1 : 0.3) : 0.04;
      if (f.t > 2.2) { f.state = "dark"; f.t = 0; f.dur = (25 + Math.random() * 50) * (this.opts.fast ? 0.5 : 1); f.hall = 0; this.smilerDone = false; }
    } else if (f.state === "dark") {
      f.hall = 0;
      this.sanity = Math.max(0, this.sanity - (this.corr ? 0 : 0.28) * dt);
      if (f.t > f.dur) { f.state = "restore"; f.t = 0; this.sound?.lightsOn(); }
    } else {
      f.hall = Math.random() < 0.3 + 0.2 * f.t ? 1 : 0.05;
      if (f.t > 1.8) {
        f.state = "idle"; f.hall = 1; f.next = this.t + (420 + Math.random() * 420) * fastK;
        this.spawnCrate(3 + Math.floor(Math.random() * 3));
      }
    }
    const dark = f.state === "dark" || f.state === "stutter";
    const base = this.corr ? 0.06 : 0.042;
    const ambT = f.state === "dark" ? 0.021 : base;
    this.shared.uAmb.value += ((this.corr && !dark ? Math.max(ambT, 0.34) : ambT) - this.shared.uAmb.value) * Math.min(1, dt * (dark ? 6 : 2));
    this.shared.uHall.value = this.corr ? 1 : f.hall;
    if (this.sound) this.sound.update(dt, this.px, EYE, this.pz, this.yaw, this.corr, f.state === "dark" || f.state === "stutter" ? 0 : this.humFor());
    this.shared.uTorch.value = this.torchOn && this.hasTorch ? 1 : 0;
    if (this.torchOn && !this.corr) this.noise += 1.4 * dt;
  }
  private humFor() { const w = this.world.blend(this.px, this.pz).w; return 1 - 0.8 * w[S.GARDEN] + 0.25 * w[S.GILD]; }
  private smilerDone = true;

  private updateStats(dt: number) {
    const w = this.world.blend(this.px, this.pz);
    if (this.t - this.lastBlendT > 0.25) {
      this.lastBlendT = this.t;
      this.fogTarget.set(w.fog[0], w.fog[1], w.fog[2]); this.fogDTarget = w.fogD;
    }
    if (this.corr) { this.fogTarget.set(0.13, 0.135, 0.13); this.fogDTarget = 0.016; this.sanity = Math.min(100, this.sanity + 0.14 * dt); }
    else if (w.w[S.GARDEN] > 0.45) { this.gardenT += dt; this.sanity = Math.max(0, this.sanity - 0.05 * dt); if (this.gardenT > 150 && !this.gardenMsg) { this.gardenMsg = true; this.say("Your fingers feel stiff. Slow.", 5); } }
    else this.gardenT = Math.max(0, this.gardenT - dt * 0.3);
    const dark = this.flick.state === "dark";
    const fm = dark ? 0.14 : 1;
    const fc = this.shared.uFogCol.value;
    fc.x += (this.fogTarget.x * fm - fc.x) * Math.min(1, dt * 2); fc.y += (this.fogTarget.y * fm - fc.y) * Math.min(1, dt * 2); fc.z += (this.fogTarget.z * fm - fc.z) * Math.min(1, dt * 2);
    this.shared.uFogD.value += (this.fogDTarget - this.shared.uFogD.value) * Math.min(1, dt * 1.5);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.set(fc.x * 1.0, fc.y * 1.0, fc.z * 1.0); fog.density = this.shared.uFogD.value * 0.9;
    this.scene.background = this.voidColor;
    this.shared.uSan.value = clamp((60 - this.sanity) / 60, 0, 1) + clamp(this.gardenT / 900, 0, 0.4);
    this.noise = Math.max(0, this.noise - 0.45 * dt);
    if (this.sanity < 35 && Math.random() < dt * 0.1) this.sound?.thump();
    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) this.msg = ""; }
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.12;
      const c = this.nearestCrate();
      const items: Item[] = hudItems(this.items);
      this.cb.onHud({
        stamina: this.stamina, sanity: this.sanity, items, msg: this.msg, prompt: c || this.usableExit() || this.life.canUse(this.world.baseAt(Math.floor(this.px / C), Math.floor(this.pz / C)), this.px, this.pz, this.yaw) ? "E" : "", torch: this.hasTorch && this.torchOn, charge: this.charge, corr: this.corr,
        flick: this.flick.state !== "idle", fps: this.fps, sector: ["Aquila", "Gild", "Gothic", "Ouroboros", "Garden", "Fabled"][this.world.sectorAt(this.px, this.pz)],
        pos: `${this.px.toFixed(0)},${this.pz.toFixed(0)}`, dev: this.devMode,
      });
    }
  }
  private updateLook(dt: number) {
    for (const e of this.entries.values()) for (const d of e.doors) {
      if (d.angle < 0.05 && !d.seen) {
        const mx = d.axis === 0 ? d.F : d.s0 + C / 2, mz = d.axis === 0 ? d.s0 + C / 2 : d.F;
        if (this.isSeen(mx, 1.1, mz, 30)) d.seen = true;
      }
    }
    void dt;
  }

  private updateAmbience(dt: number) {
    if (!this.sound) return;
    const dark = this.flick.state === "dark" || this.flick.state === "stutter";
    this.dripT -= dt; this.clangT -= dt;
    if (this.dripT <= 0) {
      this.dripT = 9 + Math.random() * 18;
      if (!dark && !this.corr) {
        for (let a = 0; a < 8; a++) {
          const ang = Math.random() * 6.28, d = 4 + Math.random() * 12;
          const x = this.px + Math.cos(ang) * d, z = this.pz + Math.sin(ang) * d;
          if (puddleAmount(x, z, this.world.wetnessAt(x, z)) > 0.5) { this.sound.drip([x, 0.1, z]); break; }
        }
      }
    }
    if (this.clangT <= 0) {
      this.clangT = 45 + Math.random() * 75;
      if (!dark && !this.corr && !this.ent) {
        const ang = Math.random() * 6.28, d = 25 + Math.random() * 25;
        this.sound.clang([this.px + Math.cos(ang) * d, 3, this.pz + Math.sin(ang) * d]);
      }
    }
  }

  private onStep() {
    if (this.follow.left > 0 && this.sound) {
      this.follow.left--;
      this.follow.last = this.t;
      const behind = this.yaw + Math.PI + (Math.random() - 0.5) * 0.5;
      const x = this.px - Math.sin(behind) * -7, z = this.pz - Math.cos(behind) * -7;
      this.stepQueue.push(setTimeout(() => this.sound?.footstep(false, false, [x, 0.1, z], 0.7, "ambient"), 380) as unknown as number);
      if (this.follow.left === 0) { this.dirNext = this.t + 300 + Math.random() * 200; }
    }
  }
  private toldBase = false;
  private life!: Life;
  private signed = new Set<string>();
  private updateDirector(dt: number) {
    const gi = Math.floor(this.px / C), gj = Math.floor(this.pz / C), near = this.world.baseAt(gi, gj);
    if (near && !this.signed.has(near.gi + "," + near.gj)) { this.signed.add(near.gi + "," + near.gj); this.scene.add(signs(near));
      const L = 60 * C, x0 = near.gi * C, z0 = near.gj * C;
      const free = (x: number, z: number) => { const [a, b] = this.life.open(x, z); return Math.hypot(a - x, b - z) < 0.01; };
      for (const [u, v, ox, oz] of [[L / 2, -2, 0, -1], [L / 2, L + 2, 0, 1], [-2, L / 2, -1, 0], [L + 2, L / 2, 1, 0]]) this.scene.add(outskirts([x0 + u, z0 + v], [ox, oz], free, 40));
    }
    const inBase = inCells(near, gi, gj, 6);
    if (inCells(near, gi, gj, 0)) discover("base-alpha");
    if (inBase && !this.toldBase) { this.toldBase = true; this.say("M.E.G. Base Alpha. It is safe here.", 5); }
    if (inBase && near && this.ent) this.life.raid(near, this.ent.x, this.ent.z, true);
    if (this.corr || this.dead || inBase) { if (this.ent) this.removeEnt(); this.follow.left = 0; this.updateSmiler(dt); return; }
    const fastK = this.opts.fast ? 0.15 : 1;
    if (this.follow.left > 0 && this.stillT > 0.9 && this.t - this.follow.last < 3) {
      const x = this.px + Math.sin(this.yaw) * 6, z = this.pz + Math.cos(this.yaw) * 6;
      setTimeout(() => this.sound?.footstep(false, false, [x, 0.1, z], 0.6, "ambient"), 330);
      this.follow.left = 0; this.dirNext = this.t + (300 + Math.random() * 200) * fastK;
    }
    if (this.ent) { this.updateEnt(dt); return; }
    this.updateSmiler(dt);
    if (this.t > FIRST_EVENT * fastK && this.noise > 26 && this.t - this.lastChase > 240 * fastK && this.flick.state !== "restore" && !this.smiler) {
      this.startChase(); return;
    }
    if (this.t < this.dirNext || this.flick.state !== "idle" || this.follow.left > 0) return;
    const r = Math.random();
    if (r < 0.3) { this.follow.left = 9; this.follow.last = this.t; this.sayOnce("I feel followed.", 4); this.dirNext = this.t + 120; }
    else if (r < 0.7) { if (!this.startLurk()) this.dirNext = this.t + 25; }
    else if (r < 0.85) { this.doorAjar(); this.dirNext = this.t + (260 + Math.random() * 200) * fastK; }
    else { this.moveCrate(); this.dirNext = this.t + (240 + Math.random() * 200) * fastK; }
  }
  private doorAjar() {
    const cands: DoorObj[] = [];
    for (const e of this.entries.values()) for (const d of e.doors) {
      if (!d.seen || d.angle > 0.02 || d.target > 0) continue;
      const mx = d.axis === 0 ? d.F : d.s0 + C / 2, mz = d.axis === 0 ? d.s0 + C / 2 : d.F;
      const dd = Math.hypot(mx - this.px, mz - this.pz);
      if (dd < 10 || dd > 60) continue;
      if (this.isSeen(mx, 1.1, mz, 90)) continue;
      cands.push(d);
    }
    if (!cands.length) return;
    const d = cands[Math.floor(Math.random() * cands.length)];
    this.openDoor(d, d.axis === 0 ? d.F - 1 : 0, d.axis === 1 ? d.F - 1 : 0, 0.3, true);
  }
  private moveCrate() {
    for (const c of this.allCrates()) {
      if (c.opened || this.isSeen(c.x, 0.3, c.z, 90)) continue;
      const nx = c.x + (Math.random() - 0.5) * 3, nz = c.z + (Math.random() - 0.5) * 3;
      const [cx, cz] = this.world.collide(nx, nz, 0.5, null);
      if (Math.hypot(cx - nx, cz - nz) > 0.02) continue;
      c.x = nx; c.z = nz; c.mesh.position.set(nx, 0, nz); c.box = [nx - 0.3, nz - 0.3, nx + 0.3, nz + 0.3];
      this.sound?.slap([nx, 0.1, nz], 0.5);
      return;
    }
  }
  private pillarSpot(minD: number, maxD: number, hidden: boolean): { x: number; z: number; yaw: number } | null {
    const pcx = Math.floor(this.px / CH), pcz = Math.floor(this.pz / CH);
    const spots: { x: number; z: number; yaw: number }[] = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ch = this.world.chunk(pcx + dx, pcz + dz);
      if (ch.corr) continue;
      for (const p of ch.pillars) {
        const d = Math.hypot(p.x - this.px, p.z - this.pz);
        if (d < minD || d > maxD) continue;
        const ux = (this.px - p.x) / d, uz = (this.pz - p.z) / d;
        const sx = -uz, sz = ux;
        const off = Math.max(p.w, p.d) / 2 + 0.55;
        const x = p.x + sx * off, z = p.z + sz * off;
        if (!this.world.los(this.px, this.pz, x, z)) continue;
        const [cx, cz] = this.world.collide(x, z, 0.5, null);
        if (Math.hypot(cx - x, cz - z) > 0.02) continue;
        if (hidden && this.frustum.containsPoint(new THREE.Vector3(x, 0.8, z))) continue;
        spots.push({ x, z, yaw: Math.atan2(this.px - x, this.pz - z) });
      }
    }
    return spots.length ? spots[Math.floor(Math.random() * spots.length)] : null;
  }
  private startLurk(): boolean {
    const s = this.pillarSpot(24, 42, true);
    if (!s) return false;
    const c = buildHound();
    c.group.position.set(s.x, 0, s.z); c.group.rotation.y = Math.random() * 6.28;
    this.entGroup.add(c.group);
    this.ent = { kind: "hound", stage: "lurk", c, x: s.x, z: s.z, seenT: 0, t: 0, phase: 0 };
    return true;
  }
  private removeEnt() {
    if (!this.ent) return;
    this.entGroup.remove(this.ent.c.group); this.ent.c.dispose(); this.ent = null;
  }
  private startChase() {
    if (!this.startLurk()) return;
    const e = this.ent!;
    e.stage = "chase"; this.lastChase = this.t; this.noise = 0;
    this.sayOnce("Claws on the concrete, coming closer. Don't run.", 5);
    this.sound?.bark([e.x, 0.8, e.z], true);
  }
  private fleeEnt(line: string) {
    const e = this.ent!;
    e.stage = "flee"; e.t = 0; e.goal = undefined; e.snap = undefined; e.rush = false;
    this.sound?.claws([e.x, 0.1, e.z], 6, true);
    this.sayOnce(line, 4);
  }
  private fleeGoal(e: { x: number; z: number }): [number, number] {
    const away = Math.atan2(e.z - this.pz, e.x - this.px);
    let best: [number, number] = [e.x, e.z], score = -Infinity;
    for (let k = 0; k < 16; k++) {
      const a = away + (Math.random() - 0.5) * 2.6, r = 14 + Math.random() * 14;
      const x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r;
      const [cx, cz] = this.world.collide(x, z, 0.5, null);
      if (Math.hypot(cx - x, cz - z) > 0.02) continue;
      const q = Math.hypot(x - this.px, z - this.pz) - (this.world.los(this.px, this.pz, x, z) ? 8 : 0);
      if (q > score) { score = q; best = [x, z]; }
    }
    return best;
  }
  private stepEnt(tx: number, tz: number, step: number) {
    const e = this.ent!;
    const [wx, wz] = this.route(e, this.t, e.x, e.z, tx, tz, 0.4), dx = wx - e.x, dz = wz - e.z, d = Math.hypot(dx, dz);
    if (d < 0.05 || step <= 0) return 0;
    const go = Math.min(step, d), [nx, nz] = this.world.collide(e.x + (dx / d) * go, e.z + (dz / d) * go, 0.4, null);
    const moved = Math.hypot(nx - e.x, nz - e.z);
    e.x = nx; e.z = nz; e.c.group.position.set(nx, 0, nz); e.c.group.rotation.y = Math.atan2(dx, dz);
    const was = Math.floor(e.phase / Math.PI);
    e.phase += go * 3.2;
    if (Math.floor(e.phase / Math.PI) !== was) { this.sound?.claws([nx, 0.1, nz], 1); this.sound?.step([nx, 0.1, nz]); }
    e.c.limbs.forEach((l, i) => { l.rotation.x = Math.sin(e.phase + (i % 3 === 0 ? 0 : Math.PI)) * 0.7; });
    e.c.group.position.y = Math.abs(Math.sin(e.phase)) * 0.03;
    return moved;
  }
  private updateEnt(dt: number) {
    const e = this.ent!;
    e.t += dt;
    e.c.light?.(e.x + 0.6, e.z + 0.6);
    const dx = this.px - e.x, dz = this.pz - e.z, d = Math.hypot(dx, dz);
    const los = this.world.los(this.px, this.pz, e.x, e.z);
    const vis = los && this.frustum.containsPoint(new THREE.Vector3(e.x, 0.8, e.z));
    const running = (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight")) && this.keys.has("KeyW");
    if (e.stage === "lurk") {
      e.c.head.rotation.set(0.25 + Math.sin(e.t * 0.9) * 0.15, Math.sin(e.t * 0.37) * 0.5, 0);
      if (Math.floor(e.t / 9) !== Math.floor((e.t - dt) / 9)) {
        if (Math.random() < 0.5) this.sound?.growl([e.x, 0.7, e.z]); else this.sound?.claws([e.x, 0.1, e.z], 4);
      }
      if ((vis && d < 26) || (los && d < 10) || (running && d < 18)) {
        e.stage = "notice"; e.t = 0; this.sanity = Math.max(0, this.sanity - 2);
        this.sound?.growl([e.x, 0.7, e.z]); this.sayOnce("It's seen me.", 3);
      } else if (!vis && (e.t > 240 || d > 90)) { this.removeEnt(); this.dirNext = this.t + 120; }
      return;
    }
    if (e.stage === "notice") {
      e.c.head.rotation.set(0, 0, 0);
      e.c.group.rotation.y = Math.atan2(dx, dz);
      if (e.t > 1.4) { e.stage = "chase"; e.t = 0; this.lastChase = this.t; this.sound?.bark([e.x, 0.8, e.z]); }
      return;
    }
    if (e.stage === "flee") {
      if (!e.goal || Math.hypot(e.goal[0] - e.x, e.goal[1] - e.z) < 1) e.goal = this.fleeGoal(e);
      if (this.stepEnt(e.goal[0], e.goal[1], 6 * dt) < dt) e.goal = e.t % 0.6 < dt ? undefined : e.goal;
      if ((!vis && d > 18 && e.t > 1.5) || d > 55 || e.t > 20) { this.removeEnt(); this.dirNext = this.t + 360 + Math.random() * 240; }
      return;
    }
    e.c.head.rotation.set(0, 0, 0);
    e.seenT = los ? 0 : e.seenT + dt;
    if (e.seenT > 8 || d > 50 || e.t > 90) { this.fleeEnt("The claws move away."); return; }
    const watched = vis && -(dx * -Math.sin(this.yaw) + dz * -Math.cos(this.yaw)) / (d || 1) > 0.9;
    if (running && d < 16 && !e.rush) { e.rush = true; this.sound?.bark([e.x, 0.8, e.z]); this.sayOnce("It heard me run. I need to turn and face it.", 3); }
    e.stare = watched && !running ? (e.stare ?? 0) + dt : Math.max(0, (e.stare ?? 0) - dt);
    if (e.stare > (e.rush ? 2.5 : 3.5)) { e.stare = 0; this.fleeEnt("It breaks off and runs."); return; }
    if (e.snap !== undefined) {
      e.snap -= dt;
      if (e.snap <= 0) {
        e.snap = undefined;
        const [bx, bz] = this.world.collide(e.x - (dx / (d || 1)) * 5, e.z - (dz / (d || 1)) * 5, 0.4, null);
        e.x = bx; e.z = bz; e.c.group.position.set(bx, 0, bz);
      }
      return;
    }
    const sp = e.rush ? 3.9 : watched ? 0 : 2.2;
    this.stepEnt(this.px, this.pz, Math.min(sp * dt, Math.max(0, d - HOUND_BITE + 0.05)));
    e.c.group.rotation.y = Math.atan2(this.px - e.x, this.pz - e.z);
    if (Math.floor(e.t / 5) !== Math.floor((e.t - dt) / 5)) this.sound?.bark([e.x, 0.8, e.z], d > 15);
    if (d < HOUND_BITE && los) {
      this.bites = Math.max(0, this.bites - (this.t - this.lastBite) / 70) + 1; this.lastBite = this.t;
      if (this.bites > 2) { this.die(); return; }
      this.sayOnce("Teeth. Get away from it.", 3); this.sound?.growl([e.x, 0.7, e.z]);
      e.snap = HOUND_BITE_HOLD;
    }
  }
  private die() {
    this.dead = true;
    this.cb.onDeath();
  }
  private updateSmiler(dt: number) {
    const f = this.flick;
    if (!this.smiler && f.state === "dark" && !this.smilerDone && f.t > 10 && !this.corr && this.t > FIRST_EVENT * (this.opts.fast ? 0.1 : 1) && !this.ent) {
      this.smilerDone = true;
      if (Math.random() < 0.65) {
        for (let a = 0; a < 10; a++) {
          const ang = this.yaw + (Math.random() - 0.5) * 1.2, d = 9 + Math.random() * 8;
          const x = this.px - Math.sin(ang) * d, z = this.pz - Math.cos(ang) * d;
          if (!this.world.los(this.px, this.pz, x, z)) continue;
          this.smilerTex ??= smileTexture();
          const mat = new THREE.MeshBasicMaterial({ map: this.smilerTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false });
          const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), mat);
          mesh.position.set(x, 1.95, z);
          this.entGroup.add(mesh);
          this.smiler = { mesh, t: 0, dur: 3 + Math.random() * 2 };
          break;
        }
      }
    }
    const s = this.smiler;
    if (s) {
      s.t += dt;
      s.mesh.lookAt(this.px, 1.95, this.pz);
      const fl = Math.sin(s.t * 23) * Math.sin(s.t * 7.3 + 1) > 0.25 ? 0.15 : 1;
      const env = Math.min(1, s.t * 1.2) * Math.min(1, (s.dur - s.t) * 1.5);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, env) * fl * 0.8;
      if (s.t > s.dur || f.state !== "dark") {
        this.entGroup.remove(s.mesh); s.mesh.geometry.dispose(); (s.mesh.material as THREE.Material).dispose(); this.smiler = null;
        this.dirNext = Math.max(this.dirNext, this.t + 360);
      }
    }
  }

  private addWorker(e: Entry, bi: number, bj: number) {
    if (e.workers.length >= 1) return;
    const r = new RNG(hash32(this.seed, 0x77, bi, bj));
    const x = bi * BAY + r.range(2, 5.5), z = bj * BAY + r.range(2, 5.5);
    const [cx, cz] = this.world.collide(x, z, 0.6, null);
    if (Math.hypot(cx - x, cz - z) > 0.01) return;
    const c = buildWorker();
    c.group.position.set(x, 0, z);
    this.entGroup.add(c.group);
    e.workers.push({ c, x, z, tapT: r.range(0, 2), phase: r.range(0, 6), bay: bi + "," + bj });
  }
  private updateWorkers(dt: number) {
    for (const e of this.entries.values()) for (const w of e.workers) {
      const dx = this.px - w.x, dz = this.pz - w.z, d = Math.hypot(dx, dz);
      w.c.group.rotation.y = Math.atan2(-dx, -dz);
      w.phase += dt * 4;
      w.c.limbs[0].rotation.x = -1.2 + Math.sin(w.phase) * 0.5;
      w.c.limbs[2].rotation.x = -0.4 + Math.sin(w.phase * 0.5) * 0.1;
      w.c.group.visible = d > 8 && !this.corr;
      w.tapT -= dt;
      if (w.tapT <= 0) {
        w.tapT = Math.sin(w.phase * 0.3) > 0 ? 0.55 : 1.3;
        if (d > 11 && d < 55 && this.flick.state === "idle") this.sound?.tap([w.x, 1.3, w.z]);
      }
    }
  }

  private leaving = -1;
  private nearestExit() {
    let d = Infinity, door: Chunk["exits"][number] | null = null;
    for (const e of this.entries.values()) for (const x of this.world.chunk(e.cx, e.cz).exits) {
      const q = Math.hypot(x.x - this.px, x.z - this.pz);
      if (q < d) { d = q; door = x; }
    }
    return { d, door };
  }
  private usableExit() {
    const { d, door } = this.nearestExit();
    if (!door || d > 1.9) return null;
    const front = (this.px - door.x) * Math.cos(door.ang) + (this.pz - door.z) * Math.sin(door.ang);
    const facing = (-Math.sin(this.yaw) * (door.x - this.px) - Math.cos(this.yaw) * (door.z - this.pz)) / (d + 1e-6);
    return front > 0.1 && facing > 0.4 ? door : null;
  }
  private exitCheck(dt: number) {
    const { d, door } = this.nearestExit();
    const near = this.exitSense.check(d, this.t, this.msgT > 0);
    if (near) this.say(near, 5);
    if (this.corr && door?.kind === "corridor" && d < 45 && !this.exitHint) { this.exitHint = true; this.say("This corridor is taking longer to walk than it should.", 6); }
    else if (d > 90) this.exitHint = false;
    if (this.leaving >= 0) this.leaving += dt;
    this.fade = this.leaving < 0 ? this.fade + (1 - this.fade) * Math.min(1, dt * 1.5) : Math.max(0, 1 - this.leaving / 1.4);
    this.shared.uFade.value = this.dead ? 0 : this.fade;
    if (this.leaving >= 1.4 && !this.lvl2) { this.lvl2 = true; this.cb.onLevel2(); }
  }

  debug() {
    return {
      teleport: (x: number, z: number, yaw = this.yaw, pitch = 0) => {
        this.px = x; this.pz = z; this.yaw = yaw; this.pitch = pitch;
        [this.px, this.pz] = this.world.collide(this.px, this.pz, PR + 0.05, null);
        for (let i = 0; i < 200; i++) if (!this.pump()) break;
      },
      settle: () => { for (let i = 0; i < 300; i++) if (!this.pump()) break; this.prune(); this.detail(true); },
      flick: () => { this.flick.next = 0; },
      setT: (t: number) => { this.t = t; },
      spawnCrate: (n: number) => this.spawnCrate(n),
      sil: () => this.startLurk(),
      chase: () => this.startChase(),
      smiler: () => { this.smilerDone = false; },
      state: () => ({ px: this.px, pz: this.pz, t: this.t, flick: this.flick.state, sector: this.world.sectorAt(this.px, this.pz), corr: this.corr, entries: this.entries.size, ent: this.ent?.kind ?? null, crates: this.allCrates().length }),
      unpause: () => { this.paused = false; },
      scan: (x0: number, z0: number, step: number, n: number) => {
        const out: number[][] = [];
        for (let j = 0; j < n; j++) { const row: number[] = []; for (let i = 0; i < n; i++) row.push(this.world.sectorAt(x0 + i * step, z0 + j * step)); out.push(row); }
        return out;
      },
      timing: () => { const a = [...this.stepMs].sort((x, y) => x - y); return { n: a.length, med: a[a.length >> 1], max: a[a.length - 1] }; },
      corrSpot: (cx: number, cz: number) => {
        let best: number[] | null = null, bl = 0;
        for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) {
          const x = (cx * N + i + 0.5) * C, z = (cz * N + j + 0.5) * C;
          for (let a = 0; a < 4; a++) {
            const yaw = a * Math.PI / 2;
            let l = 0;
            while (l < 30 && this.world.los(x, z, x - Math.sin(yaw) * (l + 1.5), z - Math.cos(yaw) * (l + 1.5))) l += 1.5;
            if (l > bl) { bl = l; best = [x, z, yaw]; }
          }
        }
        return best;
      },
      dark: (t0 = 0) => { this.flick.state = "dark"; this.flick.t = t0; this.flick.dur = 1e9; this.smilerDone = false; this.t = Math.max(this.t, 400); },
      lookAtEnt: () => {
        const e = this.ent; if (!e) return null;
        const dx = e.x - this.px, dz = e.z - this.pz;
        this.yaw = Math.atan2(-dx, -dz); this.pitch = -0.02;
        return Math.hypot(dx, dz);
      },
      exitPos: (d: number) => [this.world.exitDir[0] * d, this.world.exitDir[1] * d],
      advance: (sec: number, keys: string[] = []) => {
        this.keys = new Set(keys);
        const n = Math.round(sec * 30);
        for (let i = 0; i < n; i++) { this.frustum.setFromProjectionMatrix(this.tmpM.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)); this.applyCamera(); this.sim(1 / 30); }
        this.keys.clear();
        return { px: this.px, pz: this.pz, corr: this.corr, lvl2: this.lvl2, dead: this.dead, ent: this.ent?.kind ?? null, smiler: !!this.smiler, flick: this.flick.state, sanity: this.sanity };
      },
      puddleSpot: (x0: number, z0: number) => {
        let best: number[] | null = null, bv = 0;
        for (let z = z0 - 120; z < z0 + 120; z += 1.5) for (let x = x0 - 120; x < x0 + 120; x += 1.5) {
          if (this.world.sectorAt(x, z) !== S.AQUILA) continue;
          let sum = 0;
          for (const [dx, dz] of [[0, 0], [2, 0], [4, 0], [6, 0], [8, 0], [10, 0], [2, 2], [4, -2], [6, 2]]) sum += puddleAmount(x + dx, z + dz, this.world.wetnessAt(x + dx, z + dz));
          if (sum > bv) { bv = sum; best = [x, z]; }
        }
        return best;
      },
      corrAt: (cx: number, cz: number) => this.world.isCorr(cx, cz),
      door: () => { for (const e of this.entries.values()) for (const d of e.doors) return { x: d.axis === 0 ? d.F : d.s0, z: d.axis === 0 ? d.s0 : d.F, axis: d.axis }; return null; },
      T,
      E,
    };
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
    for (const e of [...this.entries.values()]) this.unload(e);
    this.removeEnt();
    this.doorGeo?.dispose(); this.crateGeo?.dispose(); this.smilerTex?.dispose();
    this.shared.uConc.value.dispose(); this.shared.uWood.value.dispose();
    this.stepQueue.forEach((t) => clearTimeout(t));
    this.life.dispose();
    this.sound?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
