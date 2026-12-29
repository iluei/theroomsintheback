import { torchClick } from "../../../shared/player/torch-click";
import { tune } from "../../../shared/system/quality";
import { bag, hudItems, ITEM_NAMES, stockOf, takenFrom } from "../../../shared/player/inventory";
import { loadCharge, keepCharge } from "../../../shared/player/inventory";
// Level 4 "Abandoned Office" engine: rendering, input, player, chunk streaming (per-frame time budget), doors, supplies, entities, exits.
import { trackCamera } from "../../../shared/system/dev-camera";
import { Jump, stepStamina, CROUCH_EYE, CROUCH_SPEED, stepEye } from "../../../shared/player/move";
import * as THREE from "three";
import { applyZoom } from "../../../shared/player/zoom";
import { ExitSense } from "../../../shared/system/exit-sense";
import { breathe, type Report } from "../../../shared/system/load-step";
import { BM, EYE, NEAR, PIT, PR, clamp, fdiv, hash32, hash01, type Box, type EngineCallbacks, type EngineOpts, type HudState, type RoomKind } from "./core";
import { World, type Plan } from "./world";
import { buildBlock, type Built, type Dyn, type ItemSpawn } from "./mesher";
import { Baker, LM_TEX } from "./light";
import { createShared, makeChunkMaterial, makeLightTexture, type Shared } from "./visuals";
import { Sound } from "./audio";
import info from "../info";
import { itemGeometry } from "./furnish";
import { Entity2 } from "../../../shared/entities/windows";
import { Hound } from "./hound";
import { Omega } from "./omega";
import { Duller, WallReach } from "../../../shared/entities/duller";

const NAMES: Record<string, string> = { ...ITEM_NAMES, ration: ITEM_NAMES.food };
const KIND_NAME: Record<RoomKind, string> = { open: "Open office", cubicle: "Cubicle floor", private: "Private office", meeting: "Meeting room", copy: "Copy room", break: "Break room", restroom: "Restroom", cooler: "Water cooler alcove", vending: "Vending nook", lobby: "Elevator lobby", shaft: "Elevator car", stair: "Stairwell", base: "M.E.G. Base Omega", cult: "Amor Incrementum", tbd: "T.B.D. room" };
const CARRY = 6;
interface DoorM { id: string; mesh: THREE.Mesh; cx: number; cz: number; ux: number; uz: number; sx: number; sz: number; open: number; target: number; block: Box; exit: boolean; bi: number; bj: number }
interface ElevM { id: string; mesh: THREE.Mesh; px: number; dir: number }
interface ItemM { key: string; id: string; mesh: THREE.Mesh; x: number; y: number; z: number }
interface Entry {
  bi: number; bj: number; key: string; baker?: Baker; group?: THREE.Group; mat?: THREE.ShaderMaterial; tex?: THREE.DataTexture;
  geos: THREE.BufferGeometry[]; doors: DoorM[]; elevs: ElevM[]; waters: { id: string; mesh: THREE.Mesh; base: number }[]; plugs: { id: string; mesh: THREE.Mesh }[]; items: ItemM[]; traps: string[];
}

export class Engine {
  private omega!: Omega;
  devMode = false;
  private jump = new Jump();
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera: THREE.PerspectiveCamera;
  private shared!: Shared; private world: World; private root = new THREE.Group();
  private entries = new Map<string, Entry>(); private gens = new Map<string, Generator<void, Built, void>>();
  private sound: Sound | null = null; private e2 = new Entity2(); private hounds = new Map<string, Hound>(); private dullers = new Map<string, Duller>(); private reach = new WallReach();
  private itemGeo = new Map<string, THREE.BufferGeometry>(); private itemMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private raf = 0; private disposed = false; private last = performance.now(); private fpsAcc = 0; private fpsN = 0; private fps = 60;
  private keys = new Set<string>(); paused = true; private ignoreMouse = 0; ready = false; private R = 2; private ratio = 1; private maxRatio = 1; private perfT = 0; private perfN = 0;
  px = 0; pz = 0; py = 0; private vx = 0; private vz = 0; yaw = 0; private pitch = 0; private eye = EYE; private crouch = false; private bob = 0; private stride = 0;
  private stamina = 1; private sanity = 0.85; private tired = false; private torchOn = false; private torch = loadCharge();
  private items = bag();
  private shellMat?: THREE.MeshBasicMaterial; private taken = new Set<string>(); private sealed = new Set<string>(); private exitTimers = new Map<string, number>(); private coolerUse = new Map<string, number>(); private vendStock = new Map<string, number>(); private fountainT = 0;
  private elevOpen = new Map<string, { v: number; target: number }>();
  private msg = ""; private msgT = 0; private prompt = ""; private hudT = 0; private tGame = 0; private pruneT = 0; private lastHint = -1e9; 
  private ending = false; private dead = false; private bites = 0; private biteT = 0; private nearVend: { x: number; z: number; d: number } | null = null; private nearBuzz: { x: number; z: number; d: number } | null = null; private auxT = 0;
  private exitSense = new ExitSense(info.nearExit.any);
  private flashT = 0;

  constructor(private container: HTMLElement, public seed: number, private cb: EngineCallbacks, private opts: EngineOpts = {}) {
    this.taken = takenFrom(seed); this.coolerUse = stockOf(seed, "cooler"); this.vendStock = stockOf(seed, "vend");
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: !!opts.debug });
    this.untune = tune(this.renderer);
    this.maxRatio = Math.min(window.devicePixelRatio || 1, 1.5) * (opts.quality ?? 1); this.ratio = this.maxRatio;
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h); this.renderer.setClearColor(0x08090a);
    this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    this.renderer.domElement.tabIndex = -1;
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(74, w / h, NEAR, 130); this.camera.rotation.order = "YXZ";
    trackCamera(this.camera);
    this.world = new World(seed);
    this.omega = new Omega(this.scene, this.world, {
      say: (m, s) => this.say(m, s), growl: (x, z) => this.sound?.houndGrowl([x, 0.7, z]), gunshot: (x, z) => this.sound?.gunshot([x, 1.4, z]), voice: (x, z, who, text) => this.sound?.murmur([x, 1.5, z], who, text), free: (x, z, r) => this.freeAt(x, z, r), los: (a, b, c, d) => this.los(a, b, c, d), built: (a, b) => this.world.builts.has(a + "," + b),
    });
    this.scene.add(this.root, this.e2.group, this.reach.group);
    this.bind();
    (window as unknown as { __l4?: Engine }).__l4 = this;
  }

  async load(report: Report) {
    this.shared = createShared(); report(0.03); await breathe();
    const sp = this.startPose();
    this.px = sp.x; this.pz = sp.z; this.yaw = sp.yaw; this.py = this.world.floorY(this.px, this.pz);
    this.R = 1;
    let guard = 0;
    while (!this.disposed && guard++ < 20000) {
      const t0 = performance.now(); let more = true;
      while (more && performance.now() - t0 < 24) more = this.pumpOne(true);
      const done = [...this.entries.values()].filter((e) => e.group).length;
      report(0.05 + 0.9 * Math.min(1, done / 9));
      if (!more) break;
      await breathe();
    }
    if (this.disposed) return;
    this.R = 2; this.ready = true; report(1);
    if (this.opts.entrance === "l283") this.say("You fall through the ceiling tiles and land hard on the carpet. Dust drifts down. Nothing else moves.", 7);
    else if (this.opts.entrance === "l3") this.say("The elevator doors close behind you. The lobby is quiet.", 5);
    else if (this.opts.entrance === "l5") this.say("You climb up out of the stairwell. The jazz fades below you.", 5);
    else if (this.opts.entrance === "l2") this.say("The blue door clicks shut behind you.", 5);
    this.cb.onHud(this.hud());
    this.loop();
  }
  private startPose(): { x: number; z: number; yaw: number } {
    if (this.opts.entrance === "l3") {
      const p = this.world.plan(this.world.elev[0], this.world.elev[1]), lob = p.rooms.find((r) => r.kind === "lobby");
      if (lob) return { x: (lob.X0 + lob.X1) / 2, z: lob.Z0 + 2.6, yaw: 0 };
    }
    if (this.opts.entrance === "l5") {
      const p = this.world.plan(this.world.exit5[0], this.world.exit5[1]), st = p.rooms.find((r) => r.kind === "stair");
      if (st) return { x: st.X0 + 1.2, z: st.Z0 + 4, yaw: Math.PI / 2 };
    }
    const s = this.world.spawn; return { x: s.x, z: s.z, yaw: s.yaw };
  }

  private bind() {
    const el = this.renderer.domElement;
    window.addEventListener("keydown", this.onKeyDown); window.addEventListener("keyup", this.onKeyUp); window.addEventListener("blur", this.onBlur); window.addEventListener("resize", this.onResize);
    document.addEventListener("pointerlockchange", this.onLockChange); document.addEventListener("mousemove", this.onMouse); document.addEventListener("visibilitychange", this.onBlur);
    el.addEventListener("mousedown", this.onClick);
  }
  private chat = 1;
  private onKeyDown = (e: KeyboardEvent) => {
    this.sound?.resume();
    if (e.repeat) return;
    const k = e.code; this.keys.add(k);
    if (k === "Backquote") { this.devMode = !this.devMode; e.preventDefault(); return; }
    if (this.paused || this.dead || this.ending) return;
    if (this.devMode && k === "KeyR") { this.omega.raid(this.px, this.pz); return; }
    if (this.devMode && /^(Digit\d|Minus|Equal|BracketLeft)$/.test(k)) { this.devGoto(k === "Minus" ? 11 : k === "Equal" ? 12 : k === "BracketLeft" ? 13 : Number(k.slice(5)) || 10); return; }
    if (k === "KeyE") this.interact();
    if (k === "KeyF") { if (this.torch > 0.04 || this.torchOn) { this.torchOn = !this.torchOn; torchClick(this.torchOn); } else this.say("The torch is dead. A battery pack would fix that."); }
    if (k === "Digit1") this.drink();
    if (k === "Digit2") this.eat();
    if ((k === "Digit3" && this.items.flash) || (k === "Digit5" && this.items.bandage)) this.say("Nothing here needs it.");
    if (k === "Digit6" && this.items.bottle) this.say("Empty. Fill it at a water cooler.");
    if (k === "Digit4") this.swapBattery();
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onBlur = () => { this.keys.clear(); this.vx = this.vz = 0; };
  private onResize = () => { const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight); this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); };
  private onClick = () => { if (!this.paused && !this.dead && !this.ending) this.interact(); };
  private onLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.paused = !locked; this.ignoreMouse = 4; this.keys.clear(); this.cb.onLock(locked);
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
    try { const r = (el.requestPointerLock as unknown as (o?: { unadjustedMovement?: boolean }) => Promise<void> | void).call(el, { unadjustedMovement: true }); if (r && typeof (r as Promise<void>).catch === "function") (r as Promise<void>).catch(() => { try { el.requestPointerLock(); } catch { } }); } catch { try { el.requestPointerLock(); } catch { } }
  }
  forceStart() { this.paused = false; this.sound ??= null; }

  private needed(): [number, number][] {
    const pb = fdiv(this.px, BM), pj = fdiv(this.pz, BM), out: [number, number, number][] = [];
    for (let dz = -this.R; dz <= this.R; dz++) for (let dx = -this.R; dx <= this.R; dx++) out.push([pb + dx, pj + dz, Math.hypot((pb + dx + 0.5) * BM - this.px, (pj + dz + 0.5) * BM - this.pz)]);
    return out.sort((a, b) => a[2] - b[2]).map((o) => [o[0], o[1]]);
  }
  private ensureBuilt(bi: number, bj: number): boolean {
    const key = bi + "," + bj;
    if (this.world.builts.has(key)) return true;
    let g = this.gens.get(key);
    if (!g) { g = buildBlock(this.world, bi, bj); this.gens.set(key, g); }
    const r = g.next();
    if (r.done) { this.world.builts.set(key, r.value); this.gens.delete(key); return true; }
    return false;
  }
  private pumpOne(initial = false): boolean {
    for (const [bi, bj] of this.needed()) {
      const key = bi + "," + bj;
      let e = this.entries.get(key);
      if (!e) { e = { bi, bj, key, geos: [], doors: [], elevs: [], waters: [], plugs: [], items: [], traps: [] }; this.entries.set(key, e); }
      if (e.group) continue;
      if (!this.ensureBuilt(bi, bj)) return true;
      const nb: Built[] = [];
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!this.ensureBuilt(bi + dx, bj + dz)) return true; nb.push(this.world.builts.get(bi + dx + "," + (bj + dz))!); }
      if (!e.baker) { e.baker = new Baker(bi, bj, nb); return true; }
      if (!e.baker.done) { e.baker.step(initial ? 1000 : 2.5); return true; }
      this.commit(e); return true;
    }
    return false;
  }
  private itemGeometry(id: string) {
    let g = this.itemGeo.get(id);
    if (!g) { g = itemGeometry(id).geometry(); this.itemGeo.set(id, g); }
    return g;
  }
  private commit(e: Entry) {
    const b = this.world.builts.get(e.key)!, bk = e.baker!;
    e.tex = makeLightTexture(bk.out, bk.N);
    e.mat = makeChunkMaterial(this.shared, e.tex, bk.x0, bk.z0, bk.N * LM_TEX);
    const g = new THREE.Group(); e.group = g;
    const geo = b.gb.geometry(); e.geos.push(geo); g.add(new THREE.Mesh(geo, e.mat));
    const plan = this.world.plan(e.bi, e.bj);
    for (const d of b.dyn) {
      const dg = d.gb.geometry(); e.geos.push(dg);
      const mesh = new THREE.Mesh(dg, e.mat); mesh.position.set(d.px, d.py, d.pz); g.add(mesh);
      if (d.kind === "door") {
        const door = plan.doors.find((q) => q.id === d.id)!, ax = d.data.axis, hinge = d.data.hinge, sw = d.data.swing;
        const et = ax === 0 ? [1, 0] : [0, 1], en = ax === 0 ? [0, 1] : [1, 0];
        const cx = ax === 0 ? d.px - hinge * 0.45 : d.px, cz = ax === 0 ? d.pz : d.pz - hinge * 0.45;
        const blk = b.doorBlocks.find((q) => q.id === d.id)!.box;
        const dm: DoorM = { id: d.id, mesh, cx, cz, ux: -hinge * et[0], uz: -hinge * et[1], sx: sw * en[0], sz: sw * en[1], open: 0, target: 0, block: blk, exit: door.kind === "exit", bi: e.bi, bj: e.bj };
        this.poseDoor(dm); e.doors.push(dm);
      } else if (d.kind === "elev") { e.elevs.push({ id: d.id, mesh, px: d.px, dir: d.data.dir }); if (!this.elevOpen.has(d.id)) this.elevOpen.set(d.id, { v: 0, target: 0 }); }
      else if (d.kind === "water") { const act = b.acts.find((a) => a.id === d.id); if (act && !this.coolerUse.has(d.id)) this.coolerUse.set(d.id, act.stock); e.waters.push({ id: d.id, mesh, base: d.data.level }); mesh.scale.y = this.waterScale(d.id, d.data.level);
        const sg = new THREE.CylinderGeometry(0.14, 0.14, 0.39, 16, 1, true); e.geos.push(sg);
        this.shellMat ??= new THREE.MeshBasicMaterial({ color: 0x8fa6bd, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
        const shell = new THREE.Mesh(sg, this.shellMat); shell.position.set(d.px, d.py + 0.195, d.pz); g.add(shell);
      }
      else if (d.kind === "plug") { mesh.visible = this.sealed.has(d.id); e.plugs.push({ id: d.id, mesh }); }
    }
    for (const it of b.items) if (!this.taken.has(it.key)) this.addItemMesh(e, it);
    for (const t of b.traps) { this.e2.add(t); e.traps.push(t.id); }
    for (const a of b.acts) if (a.kind === "vend" && !this.vendStock.has(a.id)) this.vendStock.set(a.id, a.stock);
    this.root.add(g);
    b.gb.pos = []; b.gb.nor = []; b.gb.col = []; b.gb.aux = []; b.gb.uv = []; for (const d of b.dyn) { d.gb.pos = []; d.gb.nor = []; d.gb.col = []; d.gb.aux = []; d.gb.uv = []; }
    e.baker = undefined;
    this.spawnEntities(e, b);
  }
  private addItemMesh(e: Entry, it: ItemSpawn) {
    const mesh = new THREE.Mesh(this.itemGeometry(it.id), e.mat!); mesh.position.set(it.x, it.y, it.z); mesh.rotation.y = (hash32(Math.round(it.x * 10), Math.round(it.z * 10)) % 628) / 100;
    e.group!.add(mesh); e.items.push({ key: it.key, id: it.id, mesh, x: it.x, y: it.y, z: it.z });
  }
  private spawnEntities(e: Entry, b: Built) {
    const dBase = Math.max(Math.abs(e.bi - this.world.baseB[0]), Math.abs(e.bj - this.world.baseB[1])), far = Math.max(Math.abs(e.bi), Math.abs(e.bj));
    if (b.spots.length < 2) return;
    if (dBase >= 4 && far >= 4 && this.hounds.size < 1 && hash01(this.seed, e.bi, e.bj, 77) < 0.04) {
      const s = b.spots[hash32(this.seed, e.bi, e.bj, 78) % b.spots.length], h = new Hound(s.x, s.z); this.hounds.set(e.key, h); this.scene.add(h.mesh);
    }
    if (far >= 3 && this.dullers.size < 1 && hash01(this.seed, e.bi, e.bj, 79) < 0.1) {
      const s = b.spots[hash32(this.seed, e.bi, e.bj, 80) % b.spots.length];
      if (Math.hypot(s.x - this.px, s.z - this.pz) > 18) { const d = new Duller(s.x, s.z); this.dullers.set(e.key, d); this.scene.add(d.group); }
    }
  }
  private unload(e: Entry) {
    if (e.group) { this.root.remove(e.group); for (const g of e.geos) g.dispose(); e.mat?.dispose(); e.tex?.dispose(); for (const t of e.traps) this.e2.remove(t); this.world.builts.delete(e.key); } // commit() emptied its geometry buffers, so it must be rebuilt next time
    const h = this.hounds.get(e.key); if (h) { this.scene.remove(h.mesh); h.dispose(); this.hounds.delete(e.key); }
    const d = this.dullers.get(e.key); if (d) { this.scene.remove(d.group); d.dispose(); this.dullers.delete(e.key); }
    this.entries.delete(e.key);
  }
  private prune() {
    const pb = fdiv(this.px, BM), pj = fdiv(this.pz, BM);
    for (const e of [...this.entries.values()]) if (Math.abs(e.bi - pb) > this.R + 1 || Math.abs(e.bj - pj) > this.R + 1) this.unload(e);
    for (const k of [...this.gens.keys()]) { const [a, b] = k.split(",").map(Number); if (Math.abs(a - pb) > this.R + 2 || Math.abs(b - pj) > this.R + 2) this.gens.delete(k); }
    this.world.prune(pb, pj, this.R + 2);
  }
  settle(max = 6000) { let n = 0; while (n++ < max && this.pumpOne(true)); }

  private boxesNear(x: number, z: number, r: number): Box[] {
    const out: Box[] = [], bi = fdiv(x, BM), bj = fdiv(z, BM);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const b = this.world.builts.get(bi + di + "," + (bj + dj)); if (!b) continue;
      for (const c of b.cols) if (c.x1 > x - r && c.x0 < x + r && c.z1 > z - r && c.z0 < z + r) out.push(c);
      for (const d of b.doorBlocks) { const dm = this.doorById(d.id); if ((!dm || dm.open < 0.55 || this.sealed.has(d.id)) && d.box.x1 > x - r && d.box.x0 < x + r && d.box.z1 > z - r && d.box.z0 < z + r) out.push(d.box); }
      for (const c of b.carCols) { const o = this.elevOpen.get(c.id); if (!o || o.v < 0.8) { if (c.box.x1 > x - r && c.box.x0 < x + r && c.box.z1 > z - r && c.box.z0 < z + r) out.push(c.box); } }
    }
    return out;
  }
  private doorById(id: string): DoorM | undefined { for (const e of this.entries.values()) for (const d of e.doors) if (d.id === id) return d; return undefined; }
  collide(x: number, z: number, nx: number, nz: number, r: number): [number, number] {
    const dx = nx - x, dz = nz - z, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.07));
    const boxes = this.boxesNear((x + nx) / 2, (z + nz) / 2, Math.hypot(dx, dz) + r + 1);
    let cx = x, cz = z;
    for (let s = 0; s < n; s++) {
      cx += dx / n; cz += dz / n;
      for (let it = 0; it < 3; it++) for (const b of boxes) {
        const px = clamp(cx, b.x0, b.x1), pz = clamp(cz, b.z0, b.z1), ex = cx - px, ez = cz - pz, d2 = ex * ex + ez * ez;
        if (d2 >= r * r) continue;
        if (d2 > 1e-10) { const d = Math.sqrt(d2), p = r - d; cx += (ex / d) * p; cz += (ez / d) * p; }
        else { const l = cx - b.x0, rr = b.x1 - cx, t = cz - b.z0, bt = b.z1 - cz, m = Math.min(l, rr, t, bt); if (m === l) cx = b.x0 - r; else if (m === rr) cx = b.x1 + r; else if (m === t) cz = b.z0 - r; else cz = b.z1 + r; }
      }
    }
    return [cx, cz];
  }
  private squares = new WeakMap<object, { n: number; at: Map<number, Box[]> }>();
  private squaresOf(b: { cols: Box[] }) {
    let s = this.squares.get(b);
    if (s && s.n === b.cols.length) return s.at;
    s = { n: b.cols.length, at: new Map() }; this.squares.set(b, s);
    for (const c of b.cols) for (let i = Math.floor(c.x0); i <= Math.floor(c.x1); i++) for (let j = Math.floor(c.z0); j <= Math.floor(c.z1); j++) {
      const k = i * 65536 + j, list = s.at.get(k);
      if (list) list.push(c); else s.at.set(k, [c]);
    }
    return s.at;
  }
  freeAt(x: number, z: number, r = PR): boolean {
    const hits = (c: Box) => { const px = clamp(x, c.x0, c.x1), pz = clamp(z, c.z0, c.z1); return (x - px) ** 2 + (z - pz) ** 2 < r * r * 0.98; };
    const bi = fdiv(x, BM), bj = fdiv(z, BM);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const b = this.world.builts.get(bi + di + "," + (bj + dj)); if (!b) continue;
      const at = this.squaresOf(b);
      for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++) for (let j = Math.floor(z - r); j <= Math.floor(z + r); j++) if (at.get(i * 65536 + j)?.some(hits)) return false;
      for (const d of b.doorBlocks) if (hits(d.box)) { const dm = this.doorById(d.id); if (!dm || dm.open < 0.55 || this.sealed.has(d.id)) return false; }
      for (const c of b.carCols) if (hits(c.box)) { const o = this.elevOpen.get(c.id); if (!o || o.v < 0.8) return false; }
    }
    return !!this.world.roomAt(x, z);
  }
  los(x0: number, z0: number, x1: number, z1: number): boolean {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.35));
    for (let i = 1; i < n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n, b = this.world.builts.get(fdiv(x, BM) + "," + fdiv(z, BM));
      if (!b) return false;
      for (const c of b.cols) if (c.h >= 1.7 && x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) return false;
    }
    return true;
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now; this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    this.frame(dt, now / 1000);
  };
  frame(dt: number, tsec: number) {
    if (!this.ready) return;
    if (!this.paused) this.update(dt); else this.stream(dt);
    this.shared.uTime.value = tsec;
    const bob = Math.sin(this.bob) * (this.crouch ? 0.008 : 0.02);
    this.camera.position.set(this.px, this.py + this.eye + bob + this.jump.y, this.pz);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.camera.fov = 74 - this.e2.focus * 8; this.camera.updateProjectionMatrix();
    applyZoom(this.camera);
    this.camera.updateMatrixWorld();
    this.shared.uCam.value.copy(this.camera.position);
    const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir); this.shared.uTorchDir.value.copy(dir);
    this.shared.uTorch.value = this.torchOn && this.torch > 0 ? (this.torch < 0.12 && Math.random() < 0.08 ? 0 : 1) : 0;
    this.shared.uFocus.value = this.e2.focus;
    this.animate(dt);
    if (!this.paused) this.adapt(dt);
    this.renderer.render(this.scene, this.camera);
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.1; this.cb.onHud(this.hud()); }
  }
  private stream(dt: number) {
    const p0 = performance.now(), budget = dt > 0.03 ? 2 : 5;
    do { if (!this.pumpOne(false)) break; } while (performance.now() - p0 < budget);
  }
  private adapt(dt: number) {
    this.perfT += dt; this.perfN++;
    if (this.perfT < 2) return;
    const fps = this.perfN / this.perfT; this.perfT = 0; this.perfN = 0;
    let r = this.ratio;
    if (fps < 34) r = Math.max(0.5, r - 0.15); else if (fps > 56) r = Math.min(this.maxRatio, r + 0.1);
    if (Math.abs(r - this.ratio) > 0.01) { this.ratio = r; this.renderer.setPixelRatio(r); this.onResize(); }
  }
  private say(m: string, t = 4.5) { this.msg = m; this.msgT = t; }
  private carried() { return Object.values(this.items).reduce((a, b) => a + b, 0); }
  private hud(): HudState {
    const items = hudItems(this.items);
    const r = this.ready ? this.world.roomAt(this.px, this.pz) : null;
    return {
      msg: this.msgT > 0 ? this.msg : "", prompt: this.prompt, stamina: this.stamina, sanity: this.sanity, torch: this.torch, items,
      dev: this.devMode ? "DEV  1 spawn  2 water cooler  3 vending  4 blacked-out windows  5 trap window  6 stairwell  7 elevator  8 Base Omega  9 far room  0 Amor Incrementum  - T.B.D.  = window hall  [ dark cubicles" : "",
      sector: r ? `Wing ${String(r.wing.no).padStart(2, "0")} - ${KIND_NAME[r.kind]}` : "Office", pos: `${this.px.toFixed(1)}, ${this.pz.toFixed(1)}  seed ${this.seed}`, fps: this.fps,
    };
  }

  private update(dt: number) {
    this.tGame += dt; this.msgT -= dt; this.biteT -= dt; this.fountainT -= dt; this.flashT -= dt;
    const kd = (c: string) => this.keys.has(c);
    if (!this.dead && !this.ending) {
      const want = (kd("KeyW") ? 1 : 0) - (kd("KeyS") ? 1 : 0), side = (kd("KeyD") ? 1 : 0) - (kd("KeyA") ? 1 : 0), moving = want !== 0 || side !== 0;
      this.crouch = kd("KeyC");
      const st = stepStamina(this.stamina, this.tired, !this.crouch && (kd("ShiftLeft") || kd("ShiftRight")), moving, dt);
      if (st.tired && !this.tired) this.say("Out of breath. A drink would help.");
      this.stamina = st.stamina; this.tired = st.tired; const run = st.run;
      this.jump.step(!this.crouch && kd("Space"), dt);
      let speed = this.crouch ? CROUCH_SPEED : run ? 4.0 : 2.3; if (this.tired) speed *= 0.75;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      let tx = fx * want + rx * side, tz = fz * want + rz * side; const l = Math.hypot(tx, tz); if (l > 0) { tx = (tx / l) * speed; tz = (tz / l) * speed; }
      const k = Math.min(1, dt * (moving ? 9 : 12)); this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k;
      const ox = this.px, oz = this.pz, r = this.collide(this.px, this.pz, this.px + this.vx * dt, this.pz + this.vz * dt, PR);
      this.px = r[0]; this.pz = r[1];
      const fl = this.world.floorY(this.px, this.pz); this.py += (fl - this.py) * Math.min(1, dt * 14); if (Math.abs(fl - this.py) < 0.002) this.py = fl;
      const moved = Math.hypot(this.px - ox, this.pz - oz); this.stride += moved; this.bob += Math.hypot(this.vx, this.vz) * dt * 2.6;
      if (this.stride > (run ? 1.9 : 1.45)) { this.stride = 0; this.sound?.footstep(this.surface(), run ? 1 : this.crouch ? 2 : 0); }
      this.eye = stepEye(this.eye, this.crouch ? CROUCH_EYE : EYE, dt);
    }
    if (this.pull >= 0) {
      this.pull += dt;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      const w = this.e2.hold({ x: this.px + fx * 0.42 + Math.cos(this.yaw) * 0.14, y: this.py + this.eye - 0.3, z: this.pz + fz * 0.42 - Math.sin(this.yaw) * 0.14 }, this.px, this.pz, this.tGame);
      if (w && this.pull > 0.12) {
        const k = Math.min(1, dt * (4 + this.pull * 18));
        this.px += (w.x + w.nx * 0.06 - this.px) * k; this.pz += (w.z + w.nz * 0.06 - this.pz) * k; this.eye += (w.y - this.py - this.eye) * k;
        const a = Math.atan2(w.nx, w.nz) - this.yaw; this.yaw += Math.atan2(Math.sin(a), Math.cos(a)) * k;
      }
    }
    this.sanity = Math.min(1, this.sanity + dt * 0.004);
    keepCharge(this.torch);
    if (this.torchOn) { this.torch = Math.max(0, this.torch - dt / 900); if (this.torch <= 0) { this.torchOn = false; this.say("The torch gives out."); } }
    this.stream(dt);
    this.pruneT -= dt; if (this.pruneT <= 0) { this.pruneT = 1; this.prune(); }
    this.doors(dt); this.elevators(dt); this.exitLogic(dt);
    this.omega.update(dt, this.px, this.pz); this.interactPrompt(); this.entities(dt); this.ambient(dt); this.speech(dt);
    if (this.biteT <= 0 && this.bites > 0 && this.tGame % 30 < dt) this.bites = Math.max(0, this.bites - 1);
  }
  private surface(): number {
    const r = this.world.roomAt(this.px, this.pz); if (!r) return 0;
    if (r.kind === "stair") return 2;
    return r.kind === "restroom" || r.kind === "lobby" || r.kind === "break" || r.kind === "shaft" ? 1 : 0;
  }

  private poseDoor(d: DoorM) {
    const th = d.open * 1.75, dx = d.ux * Math.cos(th) + d.sx * Math.sin(th), dz = d.uz * Math.cos(th) + d.sz * Math.sin(th);
    d.mesh.rotation.y = Math.atan2(-dz, dx);
  }
  private doors(dt: number) {
    for (const e of this.entries.values()) for (const d of e.doors) {
      const npc = this.omega.bodies.some((b) => Math.abs(b.x - d.cx) < 1.5 && Math.abs(b.z - d.cz) < 1.5);
      if (Math.abs(d.cx - this.px) > 6 && d.open === 0 && !npc) continue;
      const dist = npc ? 0 : Math.hypot(d.cx - this.px, d.cz - this.pz), sealed = this.sealed.has(d.id);
      const prev = d.target;
      if (sealed) d.target = 0; else if (dist < 1.9) d.target = 1; else if (dist > 2.8) d.target = 0;
      if (prev !== d.target) { if (d.target) this.sound?.doorOpen([d.cx, 1, d.cz]); }
      const wasOpen = d.open;
      if (d.open < d.target) d.open = Math.min(d.target, d.open + dt * 3); else if (d.open > d.target) d.open = Math.max(d.target, d.open - dt * 0.55);
      if (wasOpen > 0 && d.open === 0) this.sound?.doorClose([d.cx, 1, d.cz]);
      if (d.open !== wasOpen) this.poseDoor(d);
      d.mesh.visible = !sealed;
    }
    for (const e of this.entries.values()) for (const p of e.plugs) p.mesh.visible = this.sealed.has(p.id);
  }
  private elevators(dt: number) {
    for (const e of this.entries.values()) for (const l of e.elevs) {
      const s = this.elevOpen.get(l.id)!; if (!s) continue;
      if (s.v !== s.target) { s.v += Math.sign(s.target - s.v) * Math.min(Math.abs(s.target - s.v), dt * 0.5); }
      l.mesh.position.x = l.px + l.dir * s.v * 0.5;
    }
  }
  private nearestCar(): { id: string; x: number; z: number; d: number } | null {
    let best: { id: string; x: number; z: number; d: number } | null = null;
    for (const e of this.entries.values()) {
      for (const l of e.elevs) { if (l.dir !== 1) continue; const lz = l.mesh.position.z, d = Math.hypot(l.px - this.px, lz - this.pz); if (d < 3 && (!best || d < best.d)) best = { id: l.id, x: l.px, z: lz, d }; }
    }
    return best;
  }
  private exitLogic(dt: number) {
    if (this.ending || this.dead) return;
    const r = this.world.roomAt(this.px, this.pz);
    if (r && r.kind === "stair" && r.exit && this.py < PIT + 0.15 && this.px > r.X1 - 0.6) this.takeExit(r.exit.kind, "You push through the service door and keep going down. The air changes.");
    if (r && r.kind === "shaft" && this.pz < (r.Z0 + r.Z1) / 2) { const car = [...this.elevOpen.values()].some((v) => v.v > 0.5); if (car) { this.sound?.elevator([this.px, 1, this.pz], false); this.takeExit("l3", "The doors close. The car drops with a long, soft hum.", 4); this.sound?.descend(); } }
    const pb = fdiv(this.px, BM), pj = fdiv(this.pz, BM);
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const p = this.world.plan(pb + di, pj + dj);
      for (const x of p.exits) {
        if (!x.eph || this.sealed.has(x.doorId)) continue;
        const d = p.doors.find((q) => q.id === x.doorId); if (!d) continue;
        const ex = d.axis === 0 ? d.c : d.L, ez = d.axis === 0 ? d.L : d.c, dist = Math.hypot(ex - this.px, ez - this.pz);
        const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), facing = ((ex - this.px) * fx + (ez - this.pz) * fz) / Math.max(dist, 0.01);
        const visible = dist < 7 || (facing > 0.3 && dist < 40 && this.los(this.px, this.pz, ex, ez));
        const t = visible ? 0 : (this.exitTimers.get(x.id) ?? 0) + dt; this.exitTimers.set(x.id, t);
        if (t > 60) { this.sealed.add(x.doorId); this.exitTimers.delete(x.id); }
      }
    }
  }
  private takeExit(kind: string, line: string, delay = 2.5) {
    if (this.ending) return;
    this.ending = true; this.say(line, delay + 1); if (kind !== "l3") this.sound?.stairsDown();
    window.setTimeout(() => { if (!this.disposed) this.cb.onExit(kind); }, delay * 1000);
  }

  private facingDot(x: number, z: number) { const dx = x - this.px, dz = z - this.pz, d = Math.hypot(dx, dz) || 1; return (dx * -Math.sin(this.yaw) + dz * -Math.cos(this.yaw)) / d; }
  private nearestItem(): ItemM | null {
    let best: ItemM | null = null, bd = 2.0;
    for (const e of this.entries.values()) for (const m of e.items) { const d = Math.hypot(m.x - this.px, m.z - this.pz); if (d < bd && Math.abs(m.y - this.py) < 1.6 && (d < 0.8 || this.facingDot(m.x, m.z) > 0.55)) { bd = d; best = m; } }
    return best;
  }
  private nearestAct() {
    let best: { a: Built["acts"][number]; d: number } | null = null;
    const bi = fdiv(this.px, BM), bj = fdiv(this.pz, BM);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const b = this.world.builts.get(bi + di + "," + (bj + dj)); if (b) for (const a of b.acts) { const d = Math.hypot(a.x - this.px, a.z - this.pz); if (d < a.r && this.facingDot(a.x, a.z) > 0.4 && (!best || d < best.d)) best = { a, d }; } }
    return best;
  }
  private waterScale(id: string, base: number) { const s0 = this.coolerStock0(id), u = this.coolerUse.get(id) ?? 0; return s0 <= 0 ? 0.03 : Math.max(0.03, (base * u) / s0); }
  private coolerStock0(id: string) { const [a, b] = id.split(",").slice(0, 2); const bl = this.world.builts.get(a + "," + b); return bl?.acts.find((x) => x.id === id)?.stock ?? 0; }
  private interactPrompt() {
    this.prompt = "";
    const it = this.nearestItem();
    if (it) { this.prompt = this.carried() >= CARRY ? `Hands full (${CARRY})` : "E  Take " + NAMES[it.id]; return; }
    const car = this.nearestCar();
    if (car && this.facingDot(car.x, car.z) > 0.5) { const s = this.elevOpen.get(car.id); this.prompt = s && s.target ? "E  Close the lift doors" : "E  Call the lift"; return; }
    if (this.omega.canTalk(this.px, this.pz, this.yaw)) { this.prompt = "E  Talk"; return; }
    const a = this.nearestAct();
    if (a) {
      if (a.a.kind === "cooler") this.prompt = this.items.bottle ? "E  Fill your bottle" : "E  Take a cup of water";
      else if (a.a.kind === "fountain") this.prompt = "E  Drink";
      else this.prompt = "E  Use the vending machine";
    }
  }
  private interact() {
    if (!this.nearestItem() && this.omega.talk(this.px, this.pz, this.yaw)) return;
    const it = this.nearestItem();
    if (it) {
      if (this.carried() >= CARRY) { this.say("Hands full. Drink or eat something first."); return; }
      this.items[it.id] = (this.items[it.id] ?? 0) + 1; this.taken.add(it.key);
      for (const e of this.entries.values()) { const i = e.items.indexOf(it); if (i >= 0) { e.group!.remove(it.mesh); e.items.splice(i, 1); } }
      this.sound?.pickup(); this.say("Took " + NAMES[it.id] + ".", 2.5); return;
    }
    const car = this.nearestCar();
    if (car && this.facingDot(car.x, car.z) > 0.5) {
      const s = this.elevOpen.get(car.id)!; s.target = s.target ? 0 : 1; this.sound?.elevator([car.x, 1.2, car.z], !!s.target);
      this.say(s.target ? "The lift doors grind apart. Cold, dry air from the shaft." : "The doors slide shut."); return;
    }
    const q = this.nearestAct();
    if (!q) return;
    const a = q.a, pos: [number, number, number] = [a.x, 1, a.z];
    if (a.kind === "cooler") {
      const u = this.coolerUse.get(a.id) ?? 0;
      if (u <= 0) { this.sound?.gurgle(pos); this.say("Empty. The jug sucks at air and gurgles.", 3); return; }
      if (this.items.bottle) {
        if (this.carried() >= CARRY + 0) { }
        this.items.bottle--; if (!this.items.bottle) delete this.items.bottle; this.items.almond = (this.items.almond ?? 0) + 1; this.coolerUse.set(a.id, u - 1);
        this.sound?.fill(pos); this.say("The bottle fills. Cold, and faintly sweet when you smell it.", 4);
      } else { this.coolerUse.set(a.id, u - 1); this.stamina = Math.min(1, this.stamina + 0.25); this.sound?.drink(); this.say("You drink a paper cup of Almond Water. Cold."); }
      for (const e of this.entries.values()) for (const w of e.waters) if (w.id === a.id) w.mesh.scale.y = this.waterScale(a.id, w.base);
    } else if (a.kind === "fountain") {
      if (this.fountainT > 0) return; this.fountainT = 3;
      this.stamina = Math.min(1, this.stamina + 0.35); this.sanity = Math.min(1, this.sanity + 0.02); this.tired = false; this.sound?.drink(); this.say("The fountain runs cold. It tastes faintly of almonds.");
    } else {
      const n = this.vendStock.get(a.id) ?? 0;
      if (n <= 0) { this.sound?.noop(pos); this.say("Nothing left but empty spirals.", 3); return; }
      if (this.carried() >= CARRY) { this.say("Hands full."); return; }
      this.vendStock.set(a.id, n - 1);
      const id = hash32(this.seed, Math.round(a.x * 3), Math.round(a.z * 3), n) % 10 < 6 ? "almond" : "ration";
      this.items[id] = (this.items[id] ?? 0) + 1; this.sound?.vend(pos); this.say("The machine shudders and drops " + (id === "almond" ? "a bottle of Almond Water" : "a Royal Ration") + ".", 4);
    }
  }
  private drink() {
    if (!(this.items.almond > 0)) { this.say("No Almond Water to drink."); return; }
    this.items.almond--; if (!this.items.almond) { delete this.items.almond; this.items.bottle = (this.items.bottle ?? 0) + 1; }
    else this.items.bottle = (this.items.bottle ?? 0) + 1;
    this.stamina = Math.min(1, this.stamina + 0.55); this.sanity = Math.min(1, this.sanity + 0.1); this.tired = false; this.sound?.drink(); this.say("Almond Water. The tiredness lifts a little.");
  }
  private eat() {
    if (!(this.items.ration > 0)) return;
    this.items.ration--; if (!this.items.ration) delete this.items.ration;
    this.stamina = Math.min(1, this.stamina + 0.3); this.sanity = Math.min(1, this.sanity + 0.12); this.sound?.drink(); this.say("A Royal Ration. Dry, filling, strangely comforting.");
  }
  private swapBattery() {
    if (!(this.items.battery > 0)) { this.say("No battery pack."); return; }
    this.items.battery--; if (!this.items.battery) delete this.items.battery; this.torch = 1; this.sound?.click(); this.say("You clip a fresh battery pack into the torch.");
  }

  private entities(dt: number) {
    const t = this.tGame;
    this.e2.update({
      px: this.px, pz: this.pz, yaw: this.yaw, dt, t, sound: this.sound, say: (m, s) => this.say(m, s),
      nudge: (d) => { this.yaw += d; },
      grabbed: () => this.die("A hand closes round your wrist. It is gentle. The window is warm, and so quiet. You are here.", true),
      displace: () => this.displace(),
    });
    this.sanity = Math.max(0, this.sanity - (this.e2.nearest < 5 ? dt * 0.02 : 0));
    const hctx = {
      px: this.px, pz: this.pz, dt, t, crouch: this.crouch, torch: this.torchOn && this.torch > 0, sound: this.sound, los: (a: number, b: number, c: number, d: number) => this.los(a, b, c, d), collide: (x: number, z: number, nx: number, nz: number, r: number) => this.collide(x, z, nx, nz, r),
      say: (m: string, s?: number) => this.say(m, s),
      bite: () => { this.bites++; this.biteT = 30; this.stamina = Math.max(0, this.stamina - 0.4); this.sanity = Math.max(0, this.sanity - 0.2); if (this.bites >= 3) this.die("The Hound drags you down. You have no strength left to get up."); else this.say("Something huge hits you and bites. You are bleeding and winded. It backs off, for now.", 5); },
    };
    for (const h of this.hounds.values()) h.update(hctx);
    if (this.omega.inside(this.px, this.pz)) for (const [key, h] of this.hounds) {
      if (!h.hunting || Math.hypot(h.x - this.px, h.z - this.pz) > 30 || !this.omega.raid(this.px, this.pz, [h.x, h.z])) continue;
      this.scene.remove(h.mesh); h.dispose(); this.hounds.delete(key);
    }
    const dctx = {
      px: this.px, pz: this.pz, dt, t, sound: this.sound, hasAlmond: (this.items.almond ?? 0) > 0, otherItems: (this.items.ration ?? 0) + (this.items.battery ?? 0) + (this.items.bottle ?? 0), crouch: this.crouch, moving: Math.hypot(this.vx, this.vz) > 0.3,
      los: hctx.los, collide: hctx.collide, say: hctx.say,
      wallNear: (x: number, z: number) => {
        let best: { x: number; z: number; nx: number; nz: number } | null = null, bd = 0.8;
        for (const b of this.boxesNear(x, z, 1.2)) { if (b.h < 2.2) continue; const px = clamp(x, b.x0, b.x1), pz = clamp(z, b.z0, b.z1), d = Math.hypot(x - px, z - pz); if (d < bd && d > 0) { bd = d; best = { x: px, z: pz, nx: (x - px) / d, nz: (z - pz) / d }; } }
        return best;
      },
      steal: () => { const ids = ["ration", "battery", "bottle"].filter((k) => this.items[k] > 0); if (!ids.length) return null; const k = ids[Math.floor(Math.random() * ids.length)]; this.items[k]--; if (!this.items[k]) delete this.items[k]; return NAMES[k].toLowerCase(); },
    };
    for (const [k, d] of [...this.dullers]) { d.update(dctx); if (d.done) { this.scene.remove(d.group); d.dispose(); this.dullers.delete(k); } }
    this.reach.update(dctx, this.dullers.values(), (x, z) => this.boxesNear(x, z, 0.5).some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1));
  }
  private pull = -1;
  private die(line: string, grabbed = false) {
    if (this.dead) return; this.dead = true; this.say(line, 6); this.sound?.growl([this.px, 1, this.pz]);
    if (grabbed) this.pull = 0;
    window.setTimeout(() => { if (!this.disposed) this.cb.onDeath(); }, grabbed ? 900 : 3500);
  }
  private displace() {
    this.say("The wall folds like paper. The floor lets go of you. You are somewhere else.", 6);
    const pb = fdiv(this.px, BM), pj = fdiv(this.pz, BM), a = hash32(this.seed, Math.floor(this.tGame)) % 8, ang = (a / 8) * 6.283;
    const tb = pb + Math.round(Math.cos(ang) * 4), tj = pj + Math.round(Math.sin(ang) * 4);
    const p = this.world.plan(tb, tj), rooms = p.rooms.filter((r) => r.kind !== "shaft" && r.kind !== "stair" && r.area > 8);
    const r = rooms[hash32(this.seed, tb, tj, Math.floor(this.tGame)) % rooms.length];
    this.teleport((r.X0 + r.X1) / 2, (r.Z0 + r.Z1) / 2, this.yaw);
  }

  private ambient(dt: number) {
    if (!this.sound) return;
    if (this.sound.broken) { this.sound.dispose(); this.sound = new Sound(); this.sound.resume(); }
    this.auxT -= dt;
    if (this.auxT <= 0) {
      this.auxT = 0.5; this.nearVend = null; this.nearBuzz = null;
      const bi = fdiv(this.px, BM), bj = fdiv(this.pz, BM);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const b = this.world.builts.get(bi + di + "," + (bj + dj)); if (!b) continue;
        for (const a of b.acts) if (a.kind === "vend") { const d = Math.hypot(a.x - this.px, a.z - this.pz); if (!this.nearVend || d < this.nearVend.d) this.nearVend = { x: a.x, z: a.z, d }; }
        for (const l of b.buzz) { const d = Math.hypot(l.x - this.px, l.z - this.pz); if (!this.nearBuzz || d < this.nearBuzz.d) this.nearBuzz = { x: l.x, z: l.z, d }; }
        for (const a of b.acts) if (a.kind === "cooler" && Math.hypot(a.x - this.px, a.z - this.pz) < 14 && Math.random() < 0.08) this.sound.gurgle([a.x, 1.1, a.z]);
      }
    }
    const r = this.world.roomAt(this.px, this.pz);
    const size = r ? clamp(r.area / 90, 0, 1) : 0.3;
    if ((this.chat -= dt) < 0) {
      this.chat = 1.2 + Math.random() * 2;
      const near = this.omega.bodies.filter((b) => Math.hypot(b.x - this.px, b.z - this.pz) < 14);
      if (near.length) { const b = near[Math.floor(Math.random() * near.length)]; this.sound.murmur([b.x, 1.5, b.z], b); }
    }
    this.sound.update(dt, this.px, this.py + this.eye, this.pz, this.yaw, this.nearVend, this.nearBuzz, size, !!r && (r.kind === "stair" || r.kind === "restroom"));
  }
  private nearestExitDist(): number {
    let best = Infinity; const pb = fdiv(this.px, BM), pj = fdiv(this.pz, BM);
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const p: Plan = this.world.plan(pb + di, pj + dj);
      for (const x of p.exits) { if (this.sealed.has(x.doorId)) continue; const d = p.doors.find((q) => q.id === x.doorId); if (!d) continue; best = Math.min(best, Math.hypot((d.axis === 0 ? d.c : d.L) - this.px, (d.axis === 0 ? d.L : d.c) - this.pz)); }
    }
    return best;
  }
  private speech(dt: number) {
    void dt;
    if (this.msgT > 0 || this.ending || this.dead || this.tGame <= 25 || this.tGame - this.lastHint <= 90) return;
    const line = this.exitSense.check(this.nearestExitDist(), this.tGame, false);
    if (line) { this.say(line, 6); this.lastHint = this.tGame; }
  }

  teleport(x: number, z: number, yaw = this.yaw) {
    let px = x, pz = z;
    this.px = x; this.pz = z; this.settleNear();
    if (!this.freeAt(px, pz)) outer: for (let r = 0.3; r < 4; r += 0.3) for (let a = 0; a < 12; a++) { const tx = x + Math.cos(a * 0.5236) * r, tz = z + Math.sin(a * 0.5236) * r; if (this.freeAt(tx, tz)) { px = tx; pz = tz; break outer; } }
    this.px = px; this.pz = pz; this.py = this.world.floorY(px, pz); this.vx = this.vz = 0; this.yaw = yaw; this.pitch = 0;
    for (const e of this.entries.values()) for (const d of e.doors) { d.open = 0; d.target = 0; this.poseDoor(d); }
    this.settleNear();
  }
  private settleNear() { for (let n = 0; n < 6000 && this.pumpOne(true); n++); }
  private devGoto(n: number) {
    const find = (pred: (p: Plan) => { x: number; z: number; yaw: number } | null): { x: number; z: number; yaw: number } | null => {
      const pb = fdiv(this.px, BM), pj = fdiv(this.pz, BM); let best: { x: number; z: number; yaw: number } | null = null, bd = 1e9;
      for (let dj = -6; dj <= 6; dj++) for (let di = -6; di <= 6; di++) { const r = pred(this.world.plan(pb + di, pj + dj)); if (r) { const d = Math.hypot(r.x - this.px, r.z - this.pz); if (d < bd && d > 3) { bd = d; best = r; } } }
      return best;
    };
    let t: { x: number; z: number; yaw: number } | null = null;
    if (n === 1) t = this.world.spawn;
    else if (n === 2 || n === 3) {
      const want = n === 2 ? "cooler" : "vend"; let best: { x: number; z: number; yaw: number } | null = null, bd = 1e9;
      for (const b of this.world.builts.values()) for (const a of b.acts) if (a.kind === want) { const d = Math.hypot(a.x - this.px, a.z - this.pz); if (d < bd && d > 3) { bd = d; best = { x: a.x + a.nx * 2.2, z: a.z + a.nz * 2.2, yaw: Math.atan2(a.nx, a.nz) }; } }
      t = best;
    }
    else if (n === 4 || n === 5) {
      let best: { x: number; z: number; yaw: number } | null = null, bd = 1e9;
      for (const b of this.world.builts.values()) {
        if (n === 5) for (const s of b.traps) { const d = Math.hypot(s.x - this.px, s.z - this.pz); if (d < bd && d > 3) { bd = d; best = { x: s.x + s.nx * 5.5, z: s.z + s.nz * 5.5, yaw: Math.atan2(s.nx, s.nz) }; } }
        if (n === 4) for (const w of this.world.plan(b.bi, b.bj).wins) if (!w.trap) { const mx = w.axis === 1 ? w.L : (w.a + w.b) / 2, mz = w.axis === 0 ? w.L : (w.a + w.b) / 2, nx = w.axis === 1 ? w.boardSide : 0, nz = w.axis === 0 ? w.boardSide : 0, d = Math.hypot(mx - this.px, mz - this.pz); if (d < bd && d > 3) { bd = d; best = { x: mx + nx * 3.5, z: mz + nz * 3.5, yaw: Math.atan2(nx, nz) }; } }
      }
      t = best;
    }
    else if (n === 6) t = find((p) => { const r = p.rooms.find((q) => q.kind === "stair"); return r ? { x: r.X0 + 1.2, z: r.Z1 - 1.2, yaw: -Math.PI / 2 } : null; });
    else if (n === 7) t = find((p) => { const r = p.rooms.find((q) => q.kind === "lobby"); return r ? { x: (r.X0 + r.X1) / 2, z: r.Z0 + 2.8, yaw: 0 } : null; });
    else if (n === 8) { const p = this.world.plan(this.world.baseB[0], this.world.baseB[1]), r = p.rooms.find((q) => q.kind === "base"); if (r) t = { x: (r.X0 + r.X1) / 2, z: (r.Z0 + r.Z1) / 2, yaw: 0 }; }
    else if (n === 9) { const p = this.world.plan(fdiv(this.px, BM) + 5, fdiv(this.pz, BM) - 4), r = p.rooms.find((q) => q.kind === "open" || q.kind === "meeting" || q.kind === "private"); if (r) t = { x: (r.X0 + r.X1) / 2, z: (r.Z0 + r.Z1) / 2, yaw: 1 }; }
    else if (n === 10 || n === 11) {
      const kind: RoomKind = n === 10 ? "cult" : "tbd";
      t = find((p) => { const r = p.rooms.find((q) => q.kind === kind); return r ? { x: (r.X0 + r.X1) / 2, z: (r.Z0 + r.Z1) / 2, yaw: 0 } : null; });
    }
    else if (n === 12 || n === 13) {
      t = find((p) => { const r = p.rooms.find((q) => (n === 12 ? q.kind === "open" && q.sub === 1 : q.kind === "cubicle" && q.sub === 2)); return r ? { x: r.X0 + 1.5, z: r.Z0 + 1.5, yaw: Math.atan2(r.X0 - r.X1, r.Z0 - r.Z1) } : null; });
    }
    if (!t) { this.say("None in range."); return; }
    this.teleport(t.x, t.z, t.yaw);
  }
  setLook(yaw: number, pitch = 0) { this.yaw = yaw; this.pitch = pitch; }
  setTorch(on: boolean) { this.torchOn = on; }
  getWorld() { return this.world; }
  info() { return { px: this.px, pz: this.pz, py: this.py, chunks: [...this.entries.values()].filter((e) => e.group).length, geos: this.renderer.info.memory.geometries, tex: this.renderer.info.memory.textures, tris: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls, sealed: [...this.sealed] }; }
  step(dt: number) { if (!this.ready) return; this.update(dt); this.animate(dt); }
  setKeys(codes: string[]) { this.keys = new Set(codes); }
  say2(m: string) { this.say(m); }
  state() { return { items: { ...this.items }, stamina: this.stamina, sanity: this.sanity, msg: this.msg, ending: this.ending, dead: this.dead }; }
  giveItems(o: Record<string, number>) { Object.assign(this.items, o); }

  private animate(dt: number) {
    for (const e of this.entries.values()) for (const m of e.items) m.mesh.position.y = m.y + 0.004 * Math.sin(this.tGame * 2 + m.x);
    void dt;
  }

  private untune?: () => void;
  dispose() { this.untune?.();
    this.disposed = true; cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown); window.removeEventListener("keyup", this.onKeyUp); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.onResize);
    document.removeEventListener("pointerlockchange", this.onLockChange); document.removeEventListener("mousemove", this.onMouse); document.removeEventListener("visibilitychange", this.onBlur);
    this.renderer.domElement.removeEventListener("mousedown", this.onClick);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    for (const e of [...this.entries.values()]) this.unload(e);
    for (const h of this.hounds.values()) h.dispose(); for (const d of this.dullers.values()) d.dispose();
    this.e2.dispose(); this.reach.dispose(); this.omega.dispose();
    for (const g of this.itemGeo.values()) g.dispose(); this.itemMat.dispose();
    this.shared?.atlas.dispose();
    this.sound?.dispose(); this.renderer.dispose(); this.renderer.domElement.remove();
    if ((window as unknown as { __l4?: Engine }).__l4 === this) delete (window as unknown as { __l4?: Engine }).__l4;
  }
}
export type { Dyn };
