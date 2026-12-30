import { HeadMotion } from "../../../shared/player/head";
import { torchClick } from "../../../shared/player/torch-click";
import { tune, isLow } from "../../../shared/system/quality";
import { Gallium } from "../../../shared/objects/gallium";
import { trackCamera } from "../../../shared/system/dev-camera";
import { bag, hudItems, ITEM_NAMES, takenFrom } from "../../../shared/player/inventory";
import { loadCharge, keepCharge } from "../../../shared/player/inventory";
import { applyZoom } from "../../../shared/player/zoom";
import { Jump, stepStamina, CROUCH_EYE, CROUCH_SPEED, stepEye } from "../../../shared/player/move";
import { NoRepeat } from "../../../shared/system/no-repeat";
import { ExitSense } from "../../../shared/system/exit-sense";
import info from "../info";
import { breathe, type Report, warmUp } from "../../../shared/system/load-step";
import { Creatures } from "./creatures";
import * as THREE from "three";
import { buildItemGeo } from "../../level-588/game/props";
import { CELL, CHM, CHN, DIST_NAMES, DX, DZ, EYE, EYE_CROUCH, NEAR, PR, clamp, hash01, smooth } from "./core";
import type { EngineCallbacks, EngineOpts, HudState } from "./core";
import { World } from "./world";
import type { Cell } from "./world";
import { ChunkJob } from "./mesher";
import type { ChunkBuild } from "./mesher";
import { makeLeaf } from "./details";
import type { BoxInst, DoorInst, EquipInst } from "./details";
import { Baker, LM_TEX, chunkLights, chunkRegion } from "./light";
import { buildRoom, roomFree } from "./rooms";
import type { RoomBuild } from "./rooms";
import { FOG_D, createShared, makeChunkMaterial, makeGlowGeometry, makeGlowMaterial, makeLightTexture } from "./visuals";
import { TYPES } from "./styles";
import type { Shared } from "./visuals";
import { Sound } from "./audio";
import { Smiler } from "./entity";

interface DoorMesh { inst: DoorInst; pivot: THREE.Group; geo: THREE.BufferGeometry; phi: number; target: number; go?: boolean }
interface Entry {
  cx: number; cz: number; key: string;
  job?: ChunkJob; res?: ChunkBuild; baker?: Baker;
  group?: THREE.Group; parts?: { mesh: THREE.Mesh; x: number; z: number }[]; glow?: THREE.Mesh; mat?: THREE.ShaderMaterial; tex?: THREE.Texture;
  lm?: { data: Uint8Array; n: number; x0: number; z0: number };
  doors: DoorMesh[]; boxes: BoxInst[]; equips: EquipInst[];
}
interface RoomState {
  rb: RoomBuild; group: THREE.Group; mat: THREE.ShaderMaterial; tex: THREE.Texture; lm: { data: Uint8Array; n: number };
  back: { x: number; z: number; yaw: number }; inst: DoorInst;
}

export class Engine {
  private head = new HeadMotion();
  devMode = false;
  private jump = new Jump();
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private world: World;
  private shared: Shared;
  private chunkRoot = new THREE.Group();
  private entries = new Map<string, Entry>();
  private R = 1;
  private glowMat!: THREE.ShaderMaterial;
  private ratio = 1; private maxRatio = 1; private perfT = 0; private perfN = 0;
  private sound: Sound | null = null;
  private smiler = new Smiler();
  creatures = new Creatures();
  private raf = 0;
  private disposed = false;
  private keys = new Set<string>();
  private paused = true;
  private ignoreMouse = 4;
  private px = 0; private pz = 0; private vx = 0; private vz = 0; private yaw = 0; private pitch = 0;
  private eye = EYE; private crouch = false; private bob = 0; private stride = 0;
  private stamina = 1; private sanity = 1; private tired = false;
  private items = bag();
  private torchOn = false; private torch = loadCharge();
  private openDoors = new Set<number>();
  private searched = new Set<string>();
  private msg = ""; private msgT = 0; private prompt = "";
  private hudT = 0; private fpsAcc = 0; private fpsN = 0; private fps = 60;
  private tGame = 0; private last = performance.now();
  private fade = { v: 1, to: 1, speed: 2, then: null as null | (() => void) };
  private transition = false;
  private mode: "tunnel" | "room" = "tunnel";
  private room: RoomState | null = null;
  private dripT = 6; private knockT = 70; private lastEvent = 0; private dirT = 0;
  private sm = { st: 0, x: 0, z: 0, t: 0, vis: 0, cool: 0, watch: 0, light: 0 };
  private dead = false;
  private voidAway = 0;
  private lastCell: Cell | null = null;
  private safe: [number, number] = [0, 0];
  private tourType = 0;

  constructor(containerEl: HTMLElement, seed: number, private cb: EngineCallbacks, private opts: EngineOpts = {}) {
    this.searched = takenFrom(seed);
    this.container = containerEl;
    this.renderer = new THREE.WebGLRenderer({ antialias: !opts.debug && !isLow(), powerPreference: "high-performance", preserveDrawingBuffer: !!opts.debug });
    this.untune = tune(this.renderer);
    this.ratio = this.maxRatio = Math.min(window.devicePixelRatio || 1, opts.quality ?? 1.5);
    this.renderer.setPixelRatio(this.ratio);
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%;background:#000";
    this.container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(74, w / h, NEAR, 140);
    trackCamera(this.camera);
    this.camera.rotation.order = "YXZ";
    this.scene.background = new THREE.Color(0x000000);
    this.shared = createShared(this.renderer.capabilities.getMaxAnisotropy());
    this.world = new World(seed);
    this.glowMat = makeGlowMaterial(this.shared);
    this.scene.add(this.creatures.group, this.chunkRoot, this.smiler.group, this.camera);
    this.R = (opts.quality ?? 1.5) > 1.2 ? 1 : 1;
    const c0 = this.world.cell(0, 0);
    this.px = c0.cx; this.pz = c0.cz;
    const arm = [0, 1, 2, 3].find((a) => c0.arms[a]) ?? 0;
    this.yaw = Math.atan2(-DX[arm], -DZ[arm]);
    if (opts.spawn) { this.px = opts.spawn[0]; this.pz = opts.spawn[1]; this.yaw = opts.spawn[2]; }
    this.bind();
    this.fade.v = 0; this.fade.to = 1; this.fade.speed = 0.8;
    this.paused = !opts.fast;
    if (opts.debug) (window as unknown as { __l2: Engine }).__l2 = this;
  }
  async load(report: Report) {
    const need = this.needed().length;
    let steps = 0, more = true;
    while (more && steps < 400) {
      const t0 = performance.now();
      while (more && steps < 400 && performance.now() - t0 < 30) { more = this.pump(true); steps++; }
      const built = this.needed().filter(([x, z]) => this.entries.get(x + "," + z)?.group).length;
      report(Math.max(built / need, steps / 400));
      await breathe();
      if (this.disposed) return;
    }
    report(0.99);
    await warmUp(this.renderer, this.scene, this.camera);
    if (this.disposed) return;
    report(1);
    this.loop();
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
    if (k === "Backquote") { this.devMode = !this.devMode; e.preventDefault(); return; }
    if (this.paused || this.transition) return;
    if (this.devMode && /^Digit[0-9]$/.test(k)) { this.devGoto(Number(k.slice(5))); return; }
    if (k === "KeyE") this.interact();
    if (k === "KeyF" && (this.torch > 0 || this.torchOn)) { this.torchOn = !this.torchOn; torchClick(this.torchOn); }
    if (k === "Digit1") this.useItem("almond");
    if (k === "Digit2") this.useItem("food");
    const other = ({ Digit3: "flash", Digit4: "battery", Digit5: "bandage", Digit6: "bottle" } as Record<string, string>)[k];
    if (other) this.useItem(other);
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onBlur = () => { this.keys.clear(); this.vx = this.vz = 0; };
  private onResize = () => {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  };
  private onClick = () => { if (!this.paused && !this.transition) this.interact(); };
  private onLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.paused = !locked && !this.opts.fast;
    this.ignoreMouse = 4;
    this.keys.clear();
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
    this.sound ??= new Sound();
    this.sound.resume();
    type PL = (o?: { unadjustedMovement?: boolean }) => Promise<void> | void;
    const req = el.requestPointerLock as unknown as PL;
    try {
      const r = req.call(el, { unadjustedMovement: true });
      if (r && typeof (r as Promise<void>).catch === "function") (r as Promise<void>).catch(() => { try { el.requestPointerLock(); } catch { } });
    } catch { try { el.requestPointerLock(); } catch { } }
  }

  private needed(): [number, number][] {
    const pcx = Math.floor(this.px / CHM), pcz = Math.floor(this.pz / CHM);
    const out: [number, number, number][] = [];
    for (let dz = -this.R; dz <= this.R; dz++) for (let dx = -this.R; dx <= this.R; dx++) {
      const cx = pcx + dx, cz = pcz + dz;
      out.push([cx, cz, Math.hypot((cx + 0.5) * CHM - this.px, (cz + 0.5) * CHM - this.pz)]);
    }
    out.sort((a, b) => a[2] - b[2]);
    return out.map((o) => [o[0], o[1]]);
  }
  private pump(initial = false): boolean {
    for (const [cx, cz] of this.needed()) {
      const key = cx + "," + cz;
      let e = this.entries.get(key);
      if (!e) { e = { cx, cz, key, doors: [], boxes: [], equips: [] }; this.entries.set(key, e); }
      if (e.group) continue;
      if (!e.job) e.job = new ChunkJob(this.world, cx, cz);
      if (!e.job.done) { e.job.step(); return true; }
      if (!e.res) { e.res = e.job.result(); return true; }
      if (!e.baker) {
        const w = this.world;
        e.baker = new Baker(chunkRegion(cx, cz), (x, z) => !w.lightFree(x, z), chunkLights(w, cx, cz));
        return true;
      }
      if (!e.baker.done) { e.baker.step(initial ? 1000 : 4); return true; }
      this.commit(e);
      return true;
    }
    return false;
  }
  private commit(e: Entry) {
    const reg = chunkRegion(e.cx, e.cz), b = e.baker!;
    e.lm = { data: b.out, n: b.N, x0: reg.x0, z0: reg.z0 };
    e.tex = makeLightTexture(b.out, b.N);
    e.mat = makeChunkMaterial(this.shared, e.tex, new THREE.Vector2(reg.x0, reg.z0), b.N * LM_TEX);
    e.group = new THREE.Group();
    e.parts = e.res!.parts.map((p) => { const mesh = new THREE.Mesh(p.geo, e.mat!); e.group!.add(mesh); return { mesh, x: p.x, z: p.z }; });
    if (e.res!.out.glows.length) { e.glow = new THREE.Mesh(makeGlowGeometry(e.res!.out.glows), this.glowMat); e.glow.frustumCulled = false; e.group.add(e.glow); }
    e.doors = e.res!.out.doors.map((inst) => {
      const geo = makeLeaf(inst.door);
      const m = new THREE.Mesh(geo, e.mat!);
      const pivot = new THREE.Group();
      pivot.position.set(inst.hinge[0], 0, inst.hinge[2]);
      pivot.add(m);
      const open = this.openDoors.has(inst.door.key);
      const dm: DoorMesh = { inst, pivot, geo, phi: open ? 1 : 0, target: open ? 1 : 0 };
      pivot.rotation.y = inst.baseYaw + dm.phi * inst.sign;
      e.group!.add(pivot);
      return dm;
    });
    e.boxes = e.res!.out.boxes; e.equips = e.res!.out.equips;
    e.job = undefined; e.baker = undefined; e.res = undefined;
    this.chunkRoot.add(e.group);
  }
  private unload(e: Entry) {
    if (e.group) {
      this.chunkRoot.remove(e.group);
      for (const p of e.parts ?? []) p.mesh.geometry.dispose();
      e.glow?.geometry.dispose(); e.mat?.dispose(); e.tex?.dispose();
      for (const d of e.doors) d.geo.dispose();
    }
    this.entries.delete(e.key);
  }
  private prune() {
    const pcx = Math.floor(this.px / CHM), pcz = Math.floor(this.pz / CHM);
    for (const e of [...this.entries.values()]) if (Math.abs(e.cx - pcx) > this.R + 1 || Math.abs(e.cz - pcz) > this.R + 1) this.unload(e);
    this.world.prune(Math.floor(this.px / CELL), Math.floor(this.pz / CELL));
  }
  private cull() {
    for (const e of this.entries.values()) for (const p of e.parts ?? []) p.mesh.visible = Math.hypot(p.x - this.px, p.z - this.pz) < 47;
  }
  private adapt(dt: number) {
    this.perfT += dt; this.perfN++;
    if (this.perfT < 2) return;
    const fps = this.perfN / this.perfT;
    this.perfT = 0; this.perfN = 0;
    let r = this.ratio;
    if (fps < 42) r = Math.max(0.6, r - 0.2); else if (fps > 57) r = Math.min(this.maxRatio, r + 0.1);
    if (Math.abs(r - this.ratio) > 0.01) { this.ratio = r; this.renderer.setPixelRatio(r); this.onResize(); }
  }
  private headroom(x: number, z: number) { const r = PR + 0.04, w = this.world; return Math.min(w.ceilingAt(x, z), w.ceilingAt(x + r, z), w.ceilingAt(x - r, z), w.ceilingAt(x, z + r), w.ceilingAt(x, z - r)); }
  private lightAt(x: number, z: number): number {
    if (this.mode === "room" && this.room) {
      const n = this.room.lm.n, i = Math.floor(x / LM_TEX), j = Math.floor(z / LM_TEX);
      if (i < 0 || j < 0 || i >= n || j >= n) return 0;
      const o = (j * n + i) * 4;
      return (this.room.lm.data[o] + this.room.lm.data[o + 1]) / 255;
    }
    const e = this.entries.get(Math.floor(x / CHM) + "," + Math.floor(z / CHM));
    if (!e || !e.lm) return 0.3;
    const i = Math.floor((x - e.lm.x0) / LM_TEX), j = Math.floor((z - e.lm.z0) / LM_TEX);
    if (i < 0 || j < 0 || i >= e.lm.n || j >= e.lm.n) return 0.3;
    const o = (j * e.lm.n + i) * 4;
    return (e.lm.data[o] + e.lm.data[o + 1]) / 255;
  }

  private say(m: string, t = 3) { this.msg = m; this.msgT = t; }
  private noRepeat = new NoRepeat();
  private exitSense: Record<number, ExitSense> = {
    1: new ExitSense(info.nearExit["1"]),
    3: new ExitSense(info.nearExit["3"]),
    4: new ExitSense(info.nearExit["4"]),
  };
  private senseExits() {
    const best: Record<number, number> = { 1: Infinity, 3: Infinity, 4: Infinity };
    for (const e of this.entries.values()) for (const dm of e.doors) {
      const x = dm.inst.door.exit;
      if (x) best[x] = Math.min(best[x], Math.hypot(dm.inst.cell.cx - this.px, dm.inst.cell.cz - this.pz));
    }
    for (const k of [1, 3, 4]) {
      const line = this.exitSense[k].check(best[k], this.tGame, this.msgT > 0);
      if (line) this.say(line, 4);
    }
  }
  private fadeTo(v: number, speed: number, then: (() => void) | null = null) { this.fade.to = v; this.fade.speed = speed; this.fade.then = then; }
  private useItem(id: string) {
    if ((this.items[id] ?? 0) <= 0) { this.say("I don't have any."); return; }
    if (id !== "almond" && id !== "food" && id !== "battery") { this.say("Nothing here needs it."); return; }
    this.items[id]--;
    if (id === "battery") { this.torch = 1; this.say("Fresh batteries. The torch is bright again."); this.sound?.click(); }
    else if (id === "almond") { this.sanity = Math.min(1, this.sanity + 0.3); this.stamina = 1; this.say("Almond Water. My head clears."); this.sound?.drink(); }
    else { this.stamina = Math.min(1, this.stamina + 0.4); this.sanity = Math.min(1, this.sanity + 0.08); this.say("I eat. It is cold and salty."); this.sound?.drink(); }
  }
  private forward(): [number, number] { return [-Math.sin(this.yaw), -Math.cos(this.yaw)]; }
  private doorCenter(inst: DoorInst): [number, number] {
    const c = inst.cell, d = inst.door;
    return d.axis === 0 ? [c.cx + d.off, c.cz - c.hw] : [c.cx - c.hw, c.cz + d.off];
  }

  private gallium?: Gallium;
  private interact() {
    if (this.dead) return;
    if (this.gallium?.near && !this.transition) { this.transition = true; this.say("It climbs your fingers, warm as blood."); this.fadeTo(0, 0.6, () => this.cb.onExit("l16")); return; }
    if (this.mode === "tunnel" && this.creatures.interact(this.px, this.pz)) { this.say("The steam dies down."); return; }
    const [fx, fz] = this.forward();
    if (this.mode === "room" && this.room) {
      const rb = this.room.rb;
      const dd = Math.hypot(rb.door[0] - this.px, rb.door[1] - this.pz);
      const dot = ((rb.door[0] - this.px) * fx + (rb.door[1] - this.pz) * fz) / (dd || 1);
      if (dd < 2.2 && dot > 0.3) { this.leaveRoom(); return; }
      for (const b of rb.boxes) if (this.tryBox(b, fx, fz)) return;
      return;
    }
    let best: { kind: string; d: number; ref: unknown } | null = null;
    for (const e of this.entries.values()) {
      for (const dm of e.doors) {
        const [dx, dz] = this.doorCenter(dm.inst);
        const d = Math.hypot(dx - this.px, dz - this.pz);
        const dot = ((dx - this.px) * fx + (dz - this.pz) * fz) / (d || 1);
        if (d < 2.3 && dot > 0.5 && (!best || d < best.d)) best = { kind: "door", d, ref: dm };
      }
      for (const b of e.boxes) {
        const d = Math.hypot(b.x - this.px, b.z - this.pz);
        const dot = ((b.x - this.px) * fx + (b.z - this.pz) * fz) / (d || 1);
        if (d < 2.0 && dot > 0.6 && !this.searched.has(b.id) && (!best || d < best.d)) best = { kind: "box", d, ref: b };
      }
    }
    if (!best) return;
    if (best.kind === "box") { this.tryBox(best.ref as BoxInst, fx, fz); return; }
    const dm = best.ref as DoorMesh;
    const d = dm.inst.door;
    if (d.locked) { this.say("Locked."); this.sound?.locked(null); return; }
    if (dm.target < 0.5) { dm.target = 1; this.openDoors.add(d.key); this.sound?.creak([dm.pivot.position.x, 1.2, dm.pivot.position.z]); }
    dm.go = true;
  }
  private tryBox(b: BoxInst, fx: number, fz: number): boolean {
    const d = Math.hypot(b.x - this.px, b.z - this.pz);
    const dot = ((b.x - this.px) * fx + (b.z - this.pz) * fz) / (d || 1);
    if (d > 2.0 || dot < 0.6 || this.searched.has(b.id)) return false;
    if (b.loot === "shut") { this.say("Painted shut."); this.sound?.locked(null); return true; }
    if (b.loot && b.loot !== "battery" && Object.values(this.items).reduce((a, n) => a + n, 0) >= 6) { this.say("I can't carry any more."); return true; }
    this.searched.add(b.id);
    this.sound?.pickup();
    if (b.loot === "battery") { this.torch = 1; this.say("Old batteries. The torch is bright again."); }
    else if (b.loot) { this.items[b.loot] = (this.items[b.loot] ?? 0) + 1; this.say("Found " + ITEM_NAMES[b.loot] + ".");
      const m = new THREE.Mesh(buildItemGeo(b.loot as "almond" | "food"), new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x999999 })); m.position.set(b.x, b.y + 0.25, b.z); m.scale.setScalar(1.7); this.scene.add(m);
      setTimeout(() => { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }, 2500); }
    else this.say(hash01(b.x * 7, b.z * 3) < 0.5 ? "Empty." : "Nothing useful.");
    return true;
  }
  private computePrompt() {
    this.gallium ??= new Gallium(this.scene, this.world.seed, 0.15);
    const tunnel = this.mode === "tunnel" ? `${Math.floor(this.px / 60)},${Math.floor(this.pz / 60)}` : null;
    if (this.gallium.update(performance.now() / 1000, this.px, this.pz, tunnel, () => 0, (x, z, nx, nz) => this.world.collide(x, z, nx, nz, PR, this.openDoors))) this.say("Something warm and orange is pooling where no pipe leaks.");
    this.prompt = "";
    const [fx, fz] = this.forward();
    if (this.mode === "room" && this.room) {
      const rb = this.room.rb;
      const dd = Math.hypot(rb.door[0] - this.px, rb.door[1] - this.pz);
      const dot = ((rb.door[0] - this.px) * fx + (rb.door[1] - this.pz) * fz) / (dd || 1);
      if (dd < 2.2 && dot > 0.3) { this.prompt = "E  Leave"; return; }
      for (const b of rb.boxes) { const d = Math.hypot(b.x - this.px, b.z - this.pz); if (d < 2 && !this.searched.has(b.id) && ((b.x - this.px) * fx + (b.z - this.pz) * fz) / (d || 1) > 0.6) { this.prompt = "E  Search"; return; } }
      return;
    }
    let bd = 9;
    for (const e of this.entries.values()) {
      for (const dm of e.doors) {
        const [dx, dz] = this.doorCenter(dm.inst);
        const d = Math.hypot(dx - this.px, dz - this.pz);
        const dot = ((dx - this.px) * fx + (dz - this.pz) * fz) / (d || 1);
        if (d < 2.3 && dot > 0.5 && d < bd) { bd = d; this.prompt = dm.inst.door.locked ? "E  Try the door" : "E  Open"; }
      }
      for (const b of e.boxes) {
        const d = Math.hypot(b.x - this.px, b.z - this.pz);
        if (d < 2 && d < bd && !this.searched.has(b.id) && ((b.x - this.px) * fx + (b.z - this.pz) * fz) / (d || 1) > 0.6) { bd = d; this.prompt = b.loot === "shut" ? "E  Try the door" : "E  Search"; }
      }
    }
  }

  private enterDoor(inst: DoorInst) {
    if (this.transition) return;
    const d = inst.door;
    this.transition = true;
    if (d.exit) { this.fadeTo(0, 1.6, () => { this.cb.onExit(d.exit === 3 ? "l3" : d.exit === 4 ? "l4" : "l1"); }); return; }
    this.fadeTo(0, 4, () => { this.switchToRoom(inst); this.fadeTo(1, 2.2, () => { this.transition = false; }); });
  }
  private switchToRoom(inst: DoorInst) {
    const d = inst.door, c = inst.cell;
    const rb = buildRoom(d.kind, d.seed);
    const baker = new Baker({ x0: 0, z0: 0, size: 64 }, (x, z) => !roomFree(rb, x, z), rb.lights);
    while (!baker.done) baker.step(1000);
    const tex = makeLightTexture(baker.out, baker.N);
    const mat = makeChunkMaterial(this.shared, tex, new THREE.Vector2(0, 0), baker.N * LM_TEX);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(rb.geo, mat));
    this.scene.add(group);
    this.chunkRoot.visible = false;
    const [dx, dz] = this.doorCenter(inst);
    const nx = d.axis === 0 ? 0 : 1, nz = d.axis === 0 ? 1 : 0;
    const near = c.ins[d.axis === 0 ? 3 : 2], far = c.ins[d.axis === 0 ? 1 : 0], out = (near + 2 * c.hw - far) / 2;
    const back = { x: dx + nx * out, z: dz + nz * out, yaw: Math.atan2(-nx, -nz) + Math.PI };
    this.room = { rb, group, mat, tex, lm: { data: baker.out, n: baker.N }, back, inst };
    this.mode = "room";
    this.px = rb.spawn[0]; this.pz = rb.spawn[1]; this.yaw = rb.spawn[2]; this.pitch = 0; this.vx = this.vz = 0;
    this.sound?.setSpace(rb.isVoid ? "void" : d.kind === "packing" ? "packing" : "room");
    this.smiler.group.visible = false; this.sm.st = 0; this.voidAway = 0;
    this.shared.uFogD.value = rb.kind === "packing" ? 0.02 : rb.isVoid ? 0.03 : 0.035;
    this.shared.uAmb.value = rb.isVoid ? 0.0 : 0.045;
    this.say(rb.isVoid ? "" : "", 0);
  }
  private leaveRoom() {
    if (!this.room || this.transition) return;
    this.transition = true;
    this.fadeTo(0, 4, () => {
      const r = this.room!;
      this.scene.remove(r.group); r.rb.geo.dispose(); r.mat.dispose(); r.tex.dispose();
      this.room = null; this.mode = "tunnel";
      this.chunkRoot.visible = true;
      this.px = r.back.x; this.pz = r.back.z; this.safe = [r.back.x, r.back.z]; this.yaw = r.back.yaw; this.vx = this.vz = 0;
      this.sound?.setSpace("tunnel");
      this.openDoors.delete(r.inst.door.key);
      for (const e of this.entries.values()) for (const dm of e.doors) if (dm.inst.door.key === r.inst.door.key) { dm.phi = dm.target = 0; dm.go = false; dm.pivot.rotation.y = dm.inst.baseYaw; }
      this.shared.uFogD.value = FOG_D; this.shared.uAmb.value = 0.006;
      this.sm.st = 0; this.sm.cool = Math.max(this.sm.cool, 60);
      this.fadeTo(1, 2.5, () => { this.transition = false; });
    });
  }

  private scanChunks(pred: (cx: number, cz: number) => Cell | null, maxR = 40): Cell | null {
    const c0x = Math.floor(this.px / CHM), c0z = Math.floor(this.pz / CHM);
    for (let r = 1; r <= maxR; r++) for (let a = -r; a <= r; a++) for (const [dx, dz] of [[a, -r], [a, r], [-r, a], [r, a]]) {
      const cell = pred(c0x + dx, c0z + dz);
      if (cell) return cell;
    }
    return null;
  }
  private teleportCell(c: Cell, yaw = 0, label = "") {
    this.px = c.cx; this.pz = c.cz; this.yaw = yaw; this.pitch = 0; this.vx = this.vz = 0;
    this.sm.st = 0;
    for (let i = 0; i < 600; i++) if (!this.pump(true)) break;
    this.prune();
    if (label) this.say(label, 3);
  }
  devGoto(n: number) {
    if (this.mode !== "tunnel") return;
    const w = this.world;
    const straight = (cx: number, cz: number, pred: (c: Cell) => boolean): Cell | null => {
      for (let lz = 0; lz < CHN; lz++) for (let lx = 0; lx < CHN; lx++) { const c = w.cell(cx * CHN + lx, cz * CHN + lz); if (pred(c)) return c; }
      return null;
    };
    if (n >= 1 && n <= 5) {
      const t = n - 1;
      const c = this.scanChunks((cx, cz) => (w.distChunk(cx, cz) === t ? straight(cx, cz, (q) => q.straight && !q.crawl && !q.black) : null), 60);
      if (c) this.teleportCell(c, c.axis === 0 ? -Math.PI / 2 : 0, DIST_NAMES[t]); else this.say("None nearby.");
    } else if (n === 6) {
      const b = w.findBlackout(Math.floor(this.px / CELL), Math.floor(this.pz / CELL));
      if (b) { const c = w.cell(b[0], b[1]); this.teleportCell(c, 0, "Dead circuit"); } else this.say("No dead circuit nearby.");
    } else if (n === 7 || n === 8 || n === 0) {
      const kind = n === 7 ? "exit3" : n === 8 ? "void" : "storage";
      const c = this.scanChunks((cx, cz) => straight(cx, cz, (q) => !!q.door && q.door.kind === kind), 30);
      if (c) this.teleportCell(c, c.axis === 0 ? 0 : Math.PI / 2, kind === "exit3" ? "Door to Level 3" : kind === "void" ? "Void room door" : "Storage door"); else this.say("None nearby.");
    } else {
      const t = this.tourType++ % TYPES.length;
      const c = this.scanChunks((cx, cz) => straight(cx, cz, (q) => q.type === t && q.straight && !q.crawl && !q.black && !!q.fix && q.fix.state === 0), 40);
      if (c) this.teleportCell(c, c.axis === 0 ? -Math.PI / 2 : 0, TYPES[t].name); else this.say("None nearby.");
    }
  }

  private direct(dt: number) {
    const t = this.tGame;
    const here = [this.px, 1.2, this.pz] as [number, number, number];
    const offs = (min: number, max: number): [number, number, number] => {
      const a = hash01(Math.floor(t * 13), 3) * 6.283, r = min + hash01(Math.floor(t * 7), 9) * (max - min);
      const x = this.px + Math.cos(a) * r, z = this.pz + Math.sin(a) * r;
      return [x, 0.1, z];
    };
    this.dripT -= dt;
    if (this.dripT <= 0) { this.dripT = 7 + Math.random() * 12; this.sound?.drip(offs(2, 9)); }
    if (this.mode !== "tunnel") return;
    this.knockT -= dt;
    const calm = t - this.lastEvent;
    if (this.knockT <= 0 && calm > 20) { this.knockT = 40 + Math.random() * 80; this.sound?.knock(offs(8, 22)); this.lastEvent = t - 10; }
    void here;
  }
  private updateSmiler(dt: number) {
    const s = this.sm, t = this.tGame;
    if (this.dead) return;
    s.cool = Math.max(0, s.cool - dt);
    const pl = this.lightAt(this.px, this.pz);
    const inDark = pl < 0.1 && !this.torchOn;
    const [fx, fz] = this.forward();
    if (this.mode === "room" && this.room?.rb.isVoid) {
      const dd = Math.hypot(this.px - this.room.rb.door[0], this.pz - this.room.rb.door[1]);
      if (dd > 15) this.voidAway += dt; else this.voidAway = Math.max(0, this.voidAway - dt * 2);
      if (dd > 15) this.sanity = Math.max(0, this.sanity - 0.012 * dt);
      if (this.voidAway > 8 && s.st === 0 && s.cool <= 0) {
        const a = Math.atan2(this.room.rb.door[0] - this.px, this.room.rb.door[1] - this.pz) + Math.PI + (Math.random() - 0.5) * 1.2;
        s.x = this.px + Math.sin(a) * 11; s.z = this.pz + Math.cos(a) * 11; s.st = 3; s.vis = 0; s.t = 0;
        this.sound?.smiler([s.x, 1.5, s.z], 1);
      }
      if (dd < 9 && s.st) { s.st = 0; s.cool = 40; }
    } else if (this.mode === "tunnel") {
      if (t > 210 && s.st === 0 && s.cool <= 0 && t - this.lastEvent > 80 && (inDark || Math.random() < 0.0008 * dt * 60)) {
        s.st = 1; s.t = 18 + Math.random() * 25; this.lastEvent = t;
        const c = this.world.find(Math.floor(this.px / CELL), Math.floor(this.pz / CELL), (q) => Math.hypot(q.cx - this.px, q.cz - this.pz) > 18 && Math.hypot(q.cx - this.px, q.cz - this.pz) < 28, 6);
        if (c) this.sound?.smiler([c.cx, 1.5, c.cz], 1);
      } else if (s.st === 1) {
        s.t -= dt;
        if (s.t <= 0) {
          let ci = Math.floor(this.px / CELL), cj = Math.floor(this.pz / CELL), found = false;
          for (let step = 0; step < 6 && !found; step++) {
            const cell = this.world.cell(ci, cj);
            let bestA = -1, bestD = -2;
            for (let a = 0; a < 4; a++) { if (!cell.arms[a]) continue; const dot = DX[a] * fx + DZ[a] * fz; if (dot > bestD) { bestD = dot; bestA = a; } }
            if (bestA < 0 || bestD < -0.2) break;
            ci += DX[bestA]; cj += DZ[bestA];
            const nc = this.world.cell(ci, cj);
            const dd = Math.hypot(nc.cx - this.px, nc.cz - this.pz);
            if (step >= 2 && dd > 12 && this.lightAt(nc.cx, nc.cz) < 0.06) { s.x = nc.cx; s.z = nc.cz; found = true; }
          }
          if (found) { s.st = 2; s.t = 0; s.watch = 6 + Math.random() * 8; s.vis = 0; } else { s.st = 0; s.cool = 70; }
        }
      }
    }
    if (s.st >= 2) {
      const dx = this.px - s.x, dz = this.pz - s.z, dist = Math.hypot(dx, dz);
      s.light = this.lightAt(s.x, s.z);
      const dark = 1 - smooth(0.05, 0.22, s.light);
      if (this.torchOn && dist < 16) {
        const dot = (-dx * fx - dz * fz) / (dist || 1);
        if (dot > 0.985) { s.st = 0; s.cool = 200; s.vis = 0; this.sanity = Math.max(0, this.sanity - 0.04); this.smiler.group.visible = false; return; }
      }
      if (s.st === 2) {
        s.watch -= dt;
        if (s.watch <= 0 || dist < 7) { if (inDark || this.sanity < 0.5) s.st = 3; else { s.st = 0; s.cool = 120; s.vis = 0; return; } }
      } else if (s.st === 3) {
        if (pl > 0.3 && this.mode === "tunnel") { s.t += dt; if (s.t > 7) { s.st = 0; s.cool = 150; s.vis = 0; return; } }
        else {
          s.t = 0;
          const sp = this.mode === "room" ? 1.5 : 1.7;
          if (this.mode === "tunnel") {
            const nx = this.world.nextToward(Math.floor(s.x / CELL), Math.floor(s.z / CELL), Math.floor(this.px / CELL), Math.floor(this.pz / CELL), 400);
            const tx = nx ? (nx[0] + 0.5) * CELL : this.px, tz = nx ? (nx[1] + 0.5) * CELL : this.pz;
            const l = Math.hypot(tx - s.x, tz - s.z) || 1;
            if (this.lightAt(s.x + ((tx - s.x) / l) * 1.5, s.z + ((tz - s.z) / l) * 1.5) < 0.3) { s.x += ((tx - s.x) / l) * sp * dt; s.z += ((tz - s.z) / l) * sp * dt; }
          } else { s.x += (dx / (dist || 1)) * sp * dt; s.z += (dz / (dist || 1)) * sp * dt; }
          if (dist < 1.3 && (pl < 0.25 || this.mode === "room")) { this.die(); return; }
        }
      }
      if (dist < 20) this.sanity = Math.max(0, this.sanity - 0.006 * dt * (s.st === 3 ? 3 : 1));
      s.vis = Math.min(1, s.vis + dt * 0.5);
      this.smiler.place(s.x, s.z);
      this.smiler.update(this.camera, t, s.vis * dark);
    } else this.smiler.update(this.camera, t, 0);
  }
  private die() {
    if (this.dead) return;
    this.dead = true; this.transition = true;
    this.fadeTo(0, 2.2, () => { this.cb.onDeath(); });
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (this.opts.debug) { this.hudT -= 0.016; if (this.hudT <= 0) { this.hudT = 0.2; this.cb.onHud(this.hud()); } return; }
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    if (!this.paused) this.update(dt);
    this.stepFade(dt);
    this.shared.uFade.value = this.fade.v;
    this.shared.uTime.value = now / 1000;
    this.camera.position.set(this.px, this.eye + this.jump.y, this.pz);
    this.camera.rotation.y = this.yaw; this.camera.rotation.x = this.pitch;
    this.head.apply(this.camera, this.jump.airborne, this.jump.y);
    this.camera.updateMatrixWorld();
    if (!this.paused) this.adapt(dt);
    this.cull();
    const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
    this.shared.uTorchDir.value.copy(dir);
    const flick = this.torch < 0.2 ? (Math.random() < 0.06 ? 0 : 1) : 1;
    this.shared.uTorch.value = this.torchOn && this.torch > 0 && flick ? 1 : 0;
    this.shared.uSan.value = 1 - this.sanity;
    applyZoom(this.camera);
    this.renderer.render(this.scene, this.camera);
    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = 0.1; this.cb.onHud(this.hud()); }
  };
  private stepFade(dt: number) {
    const f = this.fade;
    if (f.v !== f.to) {
      f.v += Math.sign(f.to - f.v) * Math.min(Math.abs(f.to - f.v), f.speed * dt);
      if (f.v === f.to && f.then) { const th = f.then; f.then = null; th(); }
    }
  }
  private hud(): HudState {
    const items = hudItems(this.items);
    const c = this.lastCell;
    return {
      stamina: this.stamina, sanity: this.sanity, items, msg: this.msgT > 0 ? this.msg : "", prompt: this.prompt, torch: this.torch, fps: this.fps,
      sector: this.mode === "room" ? "Room: " + (this.room?.rb.kind ?? "") : c ? DIST_NAMES[c.dist] + " / " + TYPES[c.type].name + (c.black ? " (dead circuit)" : "") : "",
      pos: `${this.px.toFixed(1)}, ${this.pz.toFixed(1)}  cell ${Math.floor(this.px / CELL)},${Math.floor(this.pz / CELL)}`,
      dev: this.devMode ? "DEV  1-5 districts  6 dead circuit  7 L3 door  8 void door  0 storage door  9 next tunnel type" : "",
      crouch: this.crouch, fade: this.fade.v, mode: this.mode,
    };
  }
  private update(dt: number) {
    this.tGame += dt;
    if (this.mode === "tunnel") this.senseExits();
    this.msgT -= dt;
    const kd = (c: string) => this.keys.has(c);
    if (!this.dead && !this.transition || this.mode === "room" && !this.transition) {
      const want = (kd("KeyW") ? 1 : 0) - (kd("KeyS") ? 1 : 0), side = (kd("KeyD") ? 1 : 0) - (kd("KeyA") ? 1 : 0);
      const moving = want !== 0 || side !== 0;
      this.crouch = kd("KeyC") || (this.crouch && this.mode === "tunnel" && this.headroom(this.px, this.pz) < 1.85);
      const st = stepStamina(this.stamina, this.tired, !this.crouch && (kd("ShiftLeft") || kd("ShiftRight")), moving, dt);
      this.stamina = st.stamina; this.tired = st.tired; const run = st.run;
      this.jump.step(!this.crouch && kd("Space"), dt, this.mode === "tunnel" ? this.world.ceilingAt(this.px, this.pz) - this.eye - 0.15 : Infinity);
      const speed = this.crouch ? CROUCH_SPEED : run ? 4.1 : 2.3;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      let tx = fx * want + rx * side, tz = fz * want + rz * side;
      const l = Math.hypot(tx, tz);
      if (l > 0) { tx = (tx / l) * speed; tz = (tz / l) * speed; }
      const k = Math.min(1, dt * (moving ? 9 : 12));
      this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k;
      const nx = this.px + this.vx * dt, nz = this.pz + this.vz * dt;
      if (this.mode === "tunnel") {
        if (this.headroom(nx, nz) < 1.85 && !this.crouch) { this.say("Too low. Hold C to crouch."); this.vx = this.vz = 0; }
        else {
          const r = this.world.collide(this.px, this.pz, nx, nz, PR, this.openDoors);
          this.px = r[0]; this.pz = r[1];
          if (this.world.freeP(this.px, this.pz, this.openDoors)) this.safe = [this.px, this.pz];
          else if (Math.hypot(this.safe[0] - this.px, this.safe[1] - this.pz) < 1.5) { this.px = this.safe[0]; this.pz = this.safe[1]; }
        }
      } else if (this.room) {
        const rb = this.room.rb;
        const ok = (x: number, z: number) => { if (!roomFree(rb, x, z)) return false; for (let a = 0; a < 8; a++) if (!roomFree(rb, x + Math.cos(a * 0.785) * PR, z + Math.sin(a * 0.785) * PR)) return false; return true; };
        if (ok(nx, nz)) { this.px = nx; this.pz = nz; } else if (ok(nx, this.pz)) this.px = nx; else if (ok(this.px, nz)) this.pz = nz;
      }
      const sp = Math.hypot(this.vx, this.vz);
      this.stride += sp * dt;
      this.bob += sp * dt * 2.6;
      const stepLen = run ? 1.9 : 1.45;
      if (this.stride > stepLen) { this.stride = 0; this.sound?.footstep(run, this.crouch, 0); }
      const low = this.mode === "tunnel" ? this.headroom(this.px, this.pz) - 0.14 : Infinity;
      this.eye = stepEye(this.eye, this.crouch ? Math.min(CROUCH_EYE, Math.max(EYE_CROUCH, low)) : EYE, dt);
      if (this.crouch) this.eye = Math.min(this.eye, low);
    }
    const pl = this.lightAt(this.px, this.pz);
    const dark = pl < 0.08;
    if (dark) this.sanity = Math.max(0, this.sanity - dt * (this.torchOn ? 0.0007 : 0.0035));
    else if (pl > 0.35) this.sanity = Math.min(1, this.sanity + dt * 0.0016);
    keepCharge(this.torch);
    if (this.torchOn && this.torch > 0.12) this.torch = Math.max(0.12, this.torch - dt / 1500);
    if (this.mode === "tunnel") {
      const p0 = performance.now(), budget = dt > 0.03 ? 4 : 8;
      while (this.pump(false) && performance.now() - p0 < budget);
      this.dirT -= dt;
      if (this.dirT <= 0) { this.dirT = 1; this.prune(); }
      this.lastCell = this.world.cellAt(this.px, this.pz);
      for (const e of this.entries.values()) for (const dm of e.doors) {
        if (dm.phi !== dm.target) {
          dm.phi += Math.sign(dm.target - dm.phi) * Math.min(Math.abs(dm.target - dm.phi), dt * 1.8);
          dm.pivot.rotation.y = dm.inst.baseYaw + dm.phi * dm.inst.sign;
        }
        if (dm.target > 0.5 && !this.transition) {
          const c = dm.inst.cell, d = dm.inst.door;
          const depth = d.axis === 0 ? (c.cz - c.hw) - this.pz : (c.cx - c.hw) - this.px;
          const lat = d.axis === 0 ? Math.abs(this.px - (c.cx + d.off)) : Math.abs(this.pz - (c.cz + d.off));
          const near = depth > -2.4 && depth < 1.1 && lat < 1.6;
          const inside = depth > 0.62 && depth < 1.1 && lat < 0.75;
          if (!near) dm.go = false;
          if ((dm.go && dm.phi > 0.95) || inside) { dm.go = false; this.enterDoor(dm.inst); }
        }
      }
      this.shared.uHeat.value = this.lastCell.dist === 1 ? 1.2 : 1;
      this.shared.uAmb.value = 0.006;
    }
    this.computePrompt(); if (this.gallium?.near) this.prompt = "E  touch the orange liquid";
    this.direct(dt);
    this.updateSmiler(dt);
    this.creatures.group.visible = this.mode === "tunnel";
    if (this.mode === "tunnel" && !this.dead && !this.transition) {
      const [fx, fz] = this.forward();
      this.creatures.update({ world: this.world, px: this.px, pz: this.pz, fx, fz, t: this.tGame, dt, torch: this.torchOn,
        running: (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight")) && Math.hypot(this.vx, this.vz) > 3,
        say: (m) => { if (this.noRepeat.ok(m, this.tGame)) this.say(m); }, sound: (k, x, z) => { const p: [number, number, number] = [x, 0.6, z]; if (k === "bark") this.sound?.bark(p, Math.hypot(x - this.px, z - this.pz) > 15); else if (k === "growl") this.sound?.growl(p); else if (k === "claws") this.sound?.claws(p, 5); else if (k === "step") this.sound?.step(p); else if (k === "crack") this.sound?.thump(p); else if (k === "drag") this.sound?.wet(p); else this.sound?.moths(p, Math.max(0.15, 1 - Math.hypot(x - this.px, z - this.pz) / 20)); }, die: () => this.die(), push: (dx, dz) => { this.px += dx; this.pz += dz; this.vx = this.vz = 0; } });
    }
    if (this.sound) {
      const machines: { x: number; z: number; silent: boolean }[] = [];
      if (this.mode === "tunnel") for (const e of this.entries.values()) for (const q of e.equips) if (Math.abs(q.x - this.px) < 35 && Math.abs(q.z - this.pz) < 35) machines.push(q);
      const brown = this.mode === "tunnel" && this.lastCell?.dist === 4;
      const beacon: [number, number, number] | null = this.mode === "room" && this.room?.rb.isVoid ? [this.room.rb.door[0], 1.2, this.room.rb.door[1]] : null;
      this.sound.update(dt, this.px, this.eye, this.pz, this.yaw, brown ? 0.35 : 1, machines, beacon);
    }
  }

  qaGoto(x: number, z: number, yaw: number, pitch = 0) {
    this.px = x; this.pz = z; this.yaw = yaw; this.pitch = pitch; this.vx = this.vz = 0;
    for (let i = 0; i < 800; i++) if (!this.pump(true)) break;
    this.prune();
    for (let i = 0; i < 400; i++) if (!this.pump(true)) break;
    this.lastCell = this.world.cellAt(x, z);
    this.fade.v = 1; this.fade.to = 1;
  }
  qaWorld() { return this.world; }
  qaSet(o: { torch?: boolean; time?: number; sanity?: number }) { if (o.torch !== undefined) this.torchOn = o.torch; if (o.time !== undefined) this.tGame = o.time; if (o.sanity !== undefined) this.sanity = o.sanity; }
  qaOpenDoorNear() { for (const e of this.entries.values()) for (const dm of e.doors) { dm.target = 1; dm.phi = 1; dm.pivot.rotation.y = dm.inst.baseYaw + dm.inst.sign; this.openDoors.add(dm.inst.door.key); } }
  qaStats() {
    let tris = 0, chunks = 0;
    let visible = 0;
    this.cull();
    for (const e of this.entries.values()) if (e.parts) { chunks++; for (const p of e.parts) { const n = (p.mesh.geometry.index?.count ?? 0) / 3; tris += n; if (p.mesh.visible) visible += n; } }
    const by: Record<number, number> = {};
    for (const e of this.entries.values()) for (const p of e.parts ?? []) {
      const info = p.mesh.geometry.getAttribute("aInfo"), ix = p.mesh.geometry.index!;
      for (let i = 0; i < ix.count; i += 3) { const s = info.getX(ix.getX(i)); by[s] = (by[s] ?? 0) + 1; }
    }
    return { tris, visible, chunks, calls: this.renderer.info.render.calls, by };
  }
  qaWinding() {
    let bad = 0, total = 0;
    for (const e of this.entries.values()) for (const part of e.parts ?? []) {
      const g = part.mesh.geometry, p = g.getAttribute("position"), n = g.getAttribute("normal"), ix = g.index!;
      for (let i = 0; i < ix.count; i += 3) {
        const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2);
        const ux = p.getX(b) - p.getX(a), uy = p.getY(b) - p.getY(a), uz = p.getZ(b) - p.getZ(a);
        const vx = p.getX(c) - p.getX(a), vy = p.getY(c) - p.getY(a), vz = p.getZ(c) - p.getZ(a);
        const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
        if (cx * cx + cy * cy + cz * cz < 1e-12) continue;
        total++;
        const d = cx * (n.getX(a) + n.getX(b) + n.getX(c)) + cy * (n.getY(a) + n.getY(b) + n.getY(c)) + cz * (n.getZ(a) + n.getZ(b) + n.getZ(c));
        if (d < 0) bad++;
      }
    }
    return { bad, total };
  }
  qaTick(n: number, dt = 0.05) { for (let i = 0; i < n; i++) { this.update(dt); this.stepFade(dt); } }
  qaSmiler(dist: number) { const [fx, fz] = this.forward(); Object.assign(this.sm, { st: 2, x: this.px + fx * dist, z: this.pz + fz * dist, watch: 999, vis: 1, cool: 0 }); this.tGame = Math.max(this.tGame, 300); }
  qaSetYaw(y: number) { this.yaw = y; }
  qaMode() { return { mode: this.mode, px: this.px, pz: this.pz, fade: this.fade.v, dead: this.dead }; }
  qaRender() { this.camera.position.set(this.px, this.eye, this.pz); this.camera.rotation.y = this.yaw; this.camera.rotation.x = this.pitch; this.camera.updateMatrixWorld(); this.shared.uFade.value = 1; this.cull(); this.renderer.render(this.scene, this.camera); }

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
    if (this.room) { this.room.rb.geo.dispose(); this.room.mat.dispose(); this.room.tex.dispose(); }
    this.smiler.dispose();
    this.glowMat.dispose();
    this.shared.uConc.value.dispose();
    this.sound?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    if ((window as unknown as { __l2?: Engine }).__l2 === this) delete (window as unknown as { __l2?: Engine }).__l2;
  }
}
