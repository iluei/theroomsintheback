// Runs Level 8: streams the cave, moves the player, and everything that lives or falls in it.
import * as THREE from "three";
import { Cavers } from "./cavers";
import { Expeditions, populateSociety, PA_IDLE } from "./society";
import { findLostSpots } from "./lost";
import { Flood } from "./flood";
import { SIDE_CAVES, sideCaveSpot } from "./sidecaves";
import MeshWorker from "./worker?worker&inline";
import { RNG, clamp, hash32, lerp, smooth } from "./core";
import { STEP_UP, MAX_DOWN, World, CROUCH_H, STAND_H, type Collider, type Item, type Prop } from "./world";
import { CHUNK, chunksAround, meshChunk, type MeshData } from "./mesher";
import { makeShader, PALETTE, DARK, type Shader } from "./light";
import { Kit, buildProp, PropBaker, caveMaterial, chunkGeometry, glowworms, makeTextures, makeWater, waterMaterial, paintedFor, logoReady, litSign, pointCloud, sharedUniforms, type Shared, type Water } from "./visuals";
import { Sound } from "./audio";
import { INFO_HINTS, NEAR_EXIT } from "../info";
import { tune, isLow } from "../../../shared/system/quality";
import { trackCamera } from "../../../shared/system/dev-camera";
import { breathe, warmUp, type Report } from "../../../shared/system/load-step";
import { buildExitView } from "./exitview";
import { ExitSense } from "../../../shared/system/exit-sense";
import { NoRepeat } from "../../../shared/system/no-repeat";
import { applyZoom } from "../../../shared/player/zoom";
import { torchClick } from "../../../shared/player/torch-click";
import { Jump, stepStamina, stepEye, CROUCH_EYE, CROUCH_SPEED } from "../../../shared/player/move";
import { bag, full, hudItems, keepCharge, loadCharge, takenFrom } from "../../../shared/player/inventory";
import { step as noclipStep } from "../../../shared/player/noclip";
import { discover } from "../../../shared/outposts/outposts";
import { talkReady } from "../../../shared/people/talk";
import { almondBottleGeometry } from "../../../shared/objects/almond-bottle";
import { batteryPackGeometry } from "../../../shared/objects/battery-pack";
import { rationTinGeometry } from "../../../shared/objects/ration-tin";
import { LightGuides } from "../../../shared/entities/light-guides";
import { lamp, makeMoth } from "../../../shared/entities/creature-models";
import { Wrangler } from "../../../shared/entities/wrangler";
import { Crawler, TarHands, fishGeometry, ratGeometry, scorpionGeometry, spiderGeometry } from "../../../shared/entities/cave-creatures";

export interface HudState {
  msg: string; prompt: string; stamina: number; sanity: number; torch: number; items: { id: string; name: string; n: number }[];
  water?: { depth: string; zone: string; breath: number; timer: string; warn: string; banner: string };
  dev: boolean; status: string; sector: string; dead: string;
}
export interface Callbacks { onHud: (h: HudState) => void; onLock: (l: boolean) => void; onExit: (to: number) => void }

interface Chunk { lod: number; mesh: THREE.Mesh | null; drips: Float32Array | null; pending: number; have: number }
interface Spider { p: THREE.Vector3; home: THREE.Vector3; ph: number; size: number; chase: boolean; up: THREE.Vector3; yaw: number }
interface Nest { x: number; y: number; z: number; spiders: Spider[]; mesh: THREE.InstancedMesh; angry: boolean; calm?: boolean }

const WALK = 3.3, RUN = 5.4, DROP = 3.2;
const ZONE: Record<string, string> = { entrance: "The entrance lake", breakdown: "Breakdown chamber", mirror: "Mirror lake hall", nest: "Hollow Nest", base: "Harmouth base camp", void: "Floating-island void", rottnest: "Rottnest Jungle", movile: "New Movile Cave", handy: "Handyland", hive: "The Hive", shaft: "The shaft", sump: "Sump chamber", wild: "Unmapped cavern", small: "Side chamber", junction: "Passage", massive: "Great cavern", low: "Dripstone gallery" };
const EDGE: Record<string, string> = { tube: "Phreatic tube", canyon: "Vadose canyon", crawl: "Crawlway", rough: "Passage", lane: "Hyperspace Lane", exit: "The cut tunnel", loop: "Passage", path: "Path" };

export class Engine {
  devMode = false; private devSel = 0;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private untune: () => void;
  private world!: World;
  private shade!: Shader;
  private shared: Shared = sharedUniforms();
  private tex!: ReturnType<typeof makeTextures>;
  private rockMat!: THREE.ShaderMaterial;
  private propMat!: THREE.ShaderMaterial;
  private dynMats: THREE.ShaderMaterial[] = [];
  private workers: { w: Worker; busy: number }[] = [];
  private chunks = new Map<string, Chunk>();
  private queue: { key: string; cx: number; cy: number; cz: number; lod: number }[] = [];
  private results: { key: string; lod: number; data: MeshData | null }[] = [];
  private lastPlan = new THREE.Vector3(1e9, 0, 0);
  private waters: Water[] = [];
  private shadowRT: THREE.WebGLRenderTarget | null = null;
  private shadowCam = new THREE.PerspectiveCamera(74, 1, 0.25, 22);
  private depthMat = new THREE.MeshBasicMaterial({ colorWrite: false });

  private pos = { x: 0, y: 0, z: 0 };
  private yaw = 0; private pitch = 0.06; private roll = 0; private eye = 1.62; private bob = 0; private crouched = false;
  private vx = 0; private vz = 0;
  private jump = new Jump();
  private keys = new Set<string>();
  private paused = true; private disposed = false; private raf = 0; private last = 0; private time = 0; private hudT = 0; private ignoreMouse = 0;

  private stamina = 1; private tired = false; private sanity = 1; private health = 1; private cold = 0; private air = 1; private charge = 1; private torchOn = true;
  private inv = bag();
  private taken!: Set<string>;
  private suit = false; private heater = false;
  private msg = ""; private msgT = 0; private warn = ""; private warnT = 0; private banner = ""; private bannerT = 0; private dead = "";
  private camp = { x: 0, y: 0, z: 0, name: "the entrance shore" };
  private itemMeshes: { item: Item; mesh: THREE.Object3D }[] = [];
  private restocks: { item: Item; t: number }[] = [];
  private sense = new ExitSense(NEAR_EXIT);
  private norep = new NoRepeat();
  private hintT = 45;
  private sound: Sound | null = null;
  private guides!: LightGuides;
  private guidesLit = false;
  private node: string = "ent";
  private areaT = 0;
  private sector = ""; private zoneKind = ""; private roomSize = 1; private passage: string | null = null;
  private visited = new Set<string>();

  private male!: Wrangler; private female!: Wrangler; private distant!: Wrangler; private flyer!: Wrangler; private flyT = 60;
  private worm = { state: "idle" as "idle" | "rumble" | "hunt", t: 0, timer: 150, gaze: 0, node: "", seen: false };
  private nests: Nest[] = [];
  private crawlers: { c: Crawler; p: THREE.Vector3; home: THREE.Vector3; r: number; goal: THREE.Vector3; state: "roam" | "hunt" | "leave"; t: number; yaw: number; scuttle: boolean }[] = [];
  private tar: { hands: TarHands; p: THREE.Vector3; to: number; grab: number } | null = null;
  private moths: { g: THREE.Group; wings: THREE.Object3D[]; home: THREE.Vector3; ph: number; angry: number }[] = [];
  private rats: THREE.InstancedMesh | null = null;
  private ratData: { x: number; y: number; z: number; a: number; s: number }[] = [];
  private fishes: { mesh: THREE.InstancedMesh; list: { e: number; t: number; sp: number; side: number; y: number }[] }[] = [];
  private falling: { mesh: THREE.Object3D; p: THREE.Vector3; v: number; size: number; t: number; state: "float" | "warn" | "fall" | "down" }[] = [];
  private particles!: THREE.Points; private partVel: Float32Array = new Float32Array(0);
  private drops!: THREE.Points; private dropData: { x: number; y: number; z: number; v: number; floor: number }[] = [];
  private bolt: THREE.Mesh | null = null; private boltT = 12; private flash = 0; private figure: THREE.Group | null = null; private figureShown = 0;
  private aurora: THREE.Mesh[] = [];
  private rumbleShake = 0; private flood = { state: 0, t: 0, level: -20, water: null as Flood | null };
  private hiveEvent = 0; private loopCount = 0; private moviT = 0; private cerbT = 0; private cerbShot = 0; private slumT = 0; private rottAngry = false;
  private ownGeos: { dispose(): void }[] = [];

  constructor(private container: HTMLElement, private seed: number, private cb: Callbacks) {
    this.renderer = new THREE.WebGLRenderer({ antialias: !isLow(), powerPreference: "high-performance" });
    this.untune = tune(this.renderer);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.setClearColor(0x010304);
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(75, w / h, 0.05, 400);
    this.camera.rotation.order = "YXZ";
    trackCamera(this.camera);
    this.shadowCam.layers.set(1);
    this.bind();
  }

  async load(report: Report) {
    report(0.02);
    await breathe();
    await logoReady();
    if (this.disposed) return;
    this.world = new World(this.seed);
    this.shade = makeShader(this.world);
    this.tex = makeTextures();
    this.rockMat = caveMaterial(this.shared, this.tex.rock, 1, { side: THREE.DoubleSide });
    this.propMat = caveMaterial(this.shared, this.tex.rock, 0.3, { side: THREE.DoubleSide });
    this.rockPropMat = caveMaterial(this.shared, this.tex.rock, 0.3);
    this.taken = takenFrom(this.seed);
    this.charge = loadCharge();
    const sp = this.world.spawn;
    this.pos = { x: sp.x, y: this.world.floorAt(sp.x, sp.z, sp.y + 1), z: sp.z };
    this.yaw = sp.yaw;
    this.camp = { ...this.pos, name: "the entrance shore" };
    this.startWorkers();
    report(0.08);
    await this.buildProps(report);
    if (this.disposed) return;
    report(0.45);
    this.buildLife();
    const exitView = buildExitView(this.world, this.shared);
    this.scene.add(exitView.root); this.ownGeos.push(exitView);
    exitView.warm(this.renderer);
    await breathe();
    if (this.disposed) return;
    this.plan();
    const need = this.queue.length || 1;
    const started = performance.now();
    this.jobs = 12;
    while (this.queue.length || this.workers.some((w) => w.busy) || this.results.length) {
      this.pump(30);
      report(0.45 + 0.52 * clamp(1 - (this.queue.length + this.results.length) / need, 0, 1));
      await breathe();
      if (this.disposed) return;
      if (performance.now() - started > 120000) break;
    }
    this.jobs = 2;
    this.cameraSet();
    await warmUp(this.renderer, this.scene, this.camera);
    if (this.disposed) return;
    report(1);
    this.say("You surface from the lake, soaked and shivering.", 7);
    this.cold = 0.45;
    this.last = performance.now();
    this.loop();
  }

  private jobs = 2;
  private startWorkers() {
    const n = clamp((navigator.hardwareConcurrency || 2) - 1, 1, 3);
    try {
      for (let i = 0; i < n; i++) {
        const w = new MeshWorker(), slot = { w, busy: 0 };
        w.onmessage = (e) => {
          slot.busy--;
          const [key, lod] = [e.data.key.slice(0, -2), Number(e.data.key.slice(-1))];
          this.results.push({ key, lod, data: e.data.data });
        };
        w.onerror = () => { this.workers = this.workers.filter((s) => s !== slot); this.lastPlan.set(1e9, 0, 0); for (const c of this.chunks.values()) c.pending = -1; };
        w.postMessage({ seed: this.seed });
        this.workers.push(slot);
      }
    } catch { }
  }

  private lastYaw = 0;
  private plan() {
    const low = isLow(), near = low ? 22 : 34;
    const big = this.world.nodes.some((n) => n.rx > 50 && Math.hypot(this.pos.x - n.x, this.pos.z - n.z) < n.rx + 8);
    const far = (low ? 80 : 132) + (big ? (low ? 40 : 36) : 0);
    const { x, y, z } = this.pos;
    this.lastPlan.set(x, y, z);
    const list = chunksAround(x, y, z, far);
    const keep = new Set<string>();
    this.queue = [];
    for (const [cx, cy, cz, d] of list) {
      const key = cx + "," + cy + "," + cz;
      keep.add(key);
      let c = this.chunks.get(key);
      const lod = d < near + (c?.have === 0 ? 7 : 0) ? 0 : 1;
      if (!c) this.chunks.set(key, (c = { lod, mesh: null, drips: null, pending: -1, have: -1 }));
      c.lod = lod;
      if (c.have !== lod && c.pending !== lod && !(c.have >= 0 && !c.mesh && lod === 1)) this.queue.push({ key, cx, cy, cz, lod });
    }
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const score = (q: { cx: number; cy: number; cz: number }) => {
      const gap = (v: number, c: number) => Math.max(c * CHUNK - v, 0, v - (c + 1) * CHUNK);
      const dx = (q.cx + 0.5) * CHUNK - x, dz = (q.cz + 0.5) * CHUNK - z;
      return Math.hypot(gap(x, q.cx), gap(y + 1.6, q.cy), gap(z, q.cz)) + 0.12 * Math.hypot(dx, (q.cy + 0.5) * CHUNK - y, dz) - (2 * (dx * fx + dz * fz)) / (Math.hypot(dx, dz) || 1);
    };
    const first = (q: { key: string; cx: number; cy: number; cz: number }) => score(q) - (this.chunks.get(q.key)!.have < 0 && this.gap(q.cx, q.cy, q.cz) < 40 ? 1000 : 0);
    const order = new Map(this.queue.map((q) => [q.key, first(q)]));
    this.queue.sort((a, b) => order.get(a.key)! - order.get(b.key)!);
    this.lastYaw = this.yaw;
    for (const [key, c] of this.chunks) if (!keep.has(key)) {
      const [cx, , cz] = key.split(",").map(Number);
      if (Math.hypot((cx + 0.5) * CHUNK - x, (cz + 0.5) * CHUNK - z) > far + 30) { this.drop(c, key); this.chunks.delete(key); }
    }
  }
  private gap(cx: number, cy: number, cz: number) {
    const g = (v: number, c: number) => Math.max(c * CHUNK - v, 0, v - (c + 1) * CHUNK), p = this.pos;
    return Math.hypot(g(p.x, cx), g(p.y + 1.6, cy), g(p.z, cz));
  }
  private hole() {
    let dist = 99, key = "";
    for (const [k, c] of this.chunks) {
      if (c.have >= 0) continue;
      const [cx, cy, cz] = k.split(",").map(Number), d = this.gap(cx, cy, cz);
      if (d < dist) { dist = d; key = k; }
    }
    return { dist, key };
  }
  private rush(within: number, ms: number) {
    const t0 = performance.now();
    for (let h = this.hole(); h.key && h.dist < within && performance.now() - t0 < ms; h = this.hole()) {
      const c = this.chunks.get(h.key)!, [cx, cy, cz] = h.key.split(",").map(Number);
      this.commit(c, h.key, c.lod, meshChunk(this.world, this.shade, cx, cy, cz, c.lod));
      this.queue = this.queue.filter((q) => q.key !== h.key);
    }
  }
  private drop(c: Chunk, key: string) {
    if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; }
    this.world.removeColliders(key);
  }
  private pump(ms: number) {
    for (const s of this.workers) while (s.busy < this.jobs && this.queue.length) {
      const q = this.queue.shift()!, c = this.chunks.get(q.key);
      if (!c) continue;
      c.pending = q.lod; s.busy++;
      s.w.postMessage({ ...q, key: q.key + ":" + q.lod });
    }
    const t0 = performance.now();
    if (!this.workers.length) while (this.queue.length) {
      const q = this.queue.shift()!;
      this.results.push({ key: q.key, lod: q.lod, data: meshChunk(this.world, this.shade, q.cx, q.cy, q.cz, q.lod) });
      if (performance.now() - t0 > ms) break;
    }
    while (this.results.length) {
      const r = this.results.shift()!, c = this.chunks.get(r.key);
      if (c && (r.lod === c.lod || c.have < 0)) { this.commit(c, r.key, r.lod, r.data); if (r.lod !== c.lod) this.lastPlan.set(1e9, 0, 0); }
      // a result we no longer want must not leave its chunk marked "on the way", or it is never asked for again
      else if (c && c.pending === r.lod) { c.pending = -1; this.lastPlan.set(1e9, 0, 0); }
      if (performance.now() - t0 > ms) break;
    }
  }
  private commit(c: Chunk, key: string, lod: number, d: MeshData | null) {
    this.drop(c, key);
    c.have = lod; c.pending = -1;
    if (!d) return;
    const m = new THREE.Mesh(chunkGeometry(d), this.rockMat);
    m.matrixAutoUpdate = false;
    if (lod === 0) m.layers.enable(1);
    this.scene.add(m);
    c.mesh = m; c.drips = d.drips;
    this.world.addColliders(key, d.cols);
  }

  private rockPropMat!: THREE.ShaderMaterial;
  private paT = 25;
  private announce(text: string) {
    this.paT = 45 + Math.random() * 35;
    const m = this.world.props.find((q) => q.t === "pamast");
    if (!m || this.dead) return;
    const d = Math.hypot(this.pos.x - m.x, this.pos.z - m.z);
    if (d > 75) return;
    this.say(`PA: “${text}”`, 7);
    this.sound?.pa(text, [m.x, m.y + 4, m.z], clamp(1.15 - d / 75, 0, 1));
  }
  private cavers!: Cavers;
  private expeditions!: Expeditions;
  private lastAir = new THREE.Vector3();
  private keepCameraInAir() {
    const w = this.world, c = this.camera.position;
    for (let i = 0; i < 10; i++) {
      const f = w.field(c.x, c.y, c.z);
      if (f >= 0.26) break;
      const [nx, ny, nz] = w.normal(c.x, c.y, c.z, 0.15), step = Math.min(0.15, 0.27 - f);
      c.x += nx * step; c.y += ny * step; c.z += nz * step;
    }
    if (w.field(c.x, c.y, c.z) > 0.08) this.lastAir.copy(c);
    else if (this.lastAir.distanceTo(c) < 2) c.copy(this.lastAir);
  }
  private dyn(color: number[], side: THREE.Side = THREE.FrontSide) { const m = caveMaterial(this.shared, this.tex.rock, 0.5, { dyn: true, color, side }); this.dynMats.push(m); return m; }

  private async buildProps(report: Report) {
    const w = this.world, baker = new PropBaker(w, this.shade), blocks = new PropBaker(w, this.shade);
    let i = 0;
    const single = new Set(["floatrock", "island", "guard", "caver", "wretch"]);
    for (const p of w.props) {
      if (++i % 40 === 0) { report(0.08 + (0.36 * i) / w.props.length); await breathe(); if (this.disposed) return; }
      if (single.has(p.t)) continue;
      const kit = new Kit();
      const seed = p.t === "ladder" ? this.ventHeight(p) : p.t === "rubble" || p.t === "boulder" || p.t === "veilarch" ? hash32(Math.round(p.x * 9), Math.round(p.z * 9)) % 97 : Math.round(p.s ?? hash32(Math.round(p.x), Math.round(p.z)) % 7);
      if (p.t === "boulder" || p.t === "rubble") { buildProp(p.t, kit, seed); blocks.add(kit, p, p.s); continue; }
      if (buildProp(p.t, kit, seed) && kit.parts.length) {
        if (p.t === "floatrock" || p.t === "island" || p.t === "boulder") for (const part of kit.parts) part.col = [part.col[0] * 0.55, part.col[1] * 0.55, part.col[2] * 0.55];
        baker.add(kit, p);
      }
      for (const m of paintedFor(p)) { litSign(this.shared, this.shade, w, m); this.scene.add(m); this.ownGeos.push(m.geometry, m.material as THREE.Material); const t = (m.material as THREE.MeshBasicMaterial).map; if (t) this.ownGeos.push(t); }
    }
    this.buildRoad(baker);
    for (const mesh of blocks.finish(this.rockMat)) { this.scene.add(mesh); mesh.layers.enable(1); this.ownGeos.push(mesh.geometry); }
    for (const mesh of baker.finish(this.propMat, this.rockPropMat)) { this.scene.add(mesh); mesh.layers.enable(1); this.ownGeos.push(mesh.geometry); }
    const sm = new Map<string, THREE.SpriteMaterial>();
    const glow = (x: number, y: number, z: number, col: number[], s: number, o: number) => {
      const k = col.join() + o;
      let m = sm.get(k);
      if (!m) { m = new THREE.SpriteMaterial({ map: this.tex.glow, color: new THREE.Color(...(col.map((v) => Math.min(1, v * 0.8)) as [number, number, number])), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: o }); sm.set(k, m); this.ownGeos.push(m); }
      const sp = new THREE.Sprite(m); sp.position.set(x, y, z); sp.scale.setScalar(s); this.scene.add(sp);
    };
    for (const l of w.lights) {
      if (l.kind === "sky" || l.size <= 0) continue;
      glow(l.x, l.y, l.z, [l.r, l.g, l.b], l.size * 2, 0.6);
      glow(l.x, l.y, l.z, [l.r, l.g, l.b], l.size * 6, 0.05);
      if (l.kind === "glow" && l.size > 0.12) {
        const r = new RNG(hash32(Math.round(l.x), Math.round(l.z), 8)), pts: number[] = [];
        const [nx, ny, nz] = w.normal(l.x, l.y, l.z);
        for (let k = 0; k < 90; k++) {
          let x = l.x + r.range(-2.2, 2.2) * r.next(), y = l.y + r.range(-1.6, 1.6) * r.next(), z = l.z + r.range(-2.2, 2.2) * r.next();
          for (let q = 0; q < 5; q++) { const f = w.field(x, y, z) - 0.07; x -= nx * f * 0.8; y -= ny * f * 0.8; z -= nz * f * 0.8; }
          if (Math.abs(w.field(x, y, z) - 0.07) < 0.3) pts.push(x, y, z);
        }
        if (pts.length) { const c = pointCloud(pts, [l.r, l.g, l.b], 0.11, this.shared.uTime, k3(l.x)); this.scene.add(c); }
      }
    }
    function k3(v: number) { return Math.abs(Math.round(v * 3)) + 1; }
    for (let e = 0; e < w.edges.length; e++) if (w.edges[e].kind === "lane") for (const o of glowworms(w, e, this.shared.uTime)) this.scene.add(o);
    for (const item of w.items) {
      if (!this.taken.has(item.id)) this.spawnItem(item);
    }
  }
  private itemGeos = new Map<string, { g: THREE.BufferGeometry; m: THREE.ShaderMaterial }[]>();
  private itemMesh(kind: Item["kind"]) {
    let parts = this.itemGeos.get(kind);
    if (!parts) {
      const one = (g: THREE.BufferGeometry, c: number[]) => ({ g, m: this.dyn(c) });
      parts = kind === "almond" ? [one(almondBottleGeometry(), [0.75, 0.68, 0.5])] : kind === "battery" ? [one(batteryPackGeometry(), [0.35, 0.55, 0.3])] : kind === "food" ? [one(rationTinGeometry(), [0.6, 0.5, 0.3])]
        : kind === "bottle" ? [one(new THREE.CylinderGeometry(0.045, 0.05, 0.19, 10).translate(0, 0.095, 0), [0.25, 0.45, 0.45]), one(new THREE.CylinderGeometry(0.02, 0.028, 0.06, 8).translate(0, 0.22, 0), [0.25, 0.4, 0.4])]
        : kind === "bandage" ? [one(new THREE.CylinderGeometry(0.075, 0.075, 0.09, 14).translate(0, 0.075, 0).rotateZ(0), [0.85, 0.82, 0.75]), one(new THREE.TorusGeometry(0.05, 0.012, 5, 14).rotateX(Math.PI / 2).translate(0, 0.125, 0), [0.6, 0.1, 0.08])]
        : kind === "heater" ? [one(new THREE.BoxGeometry(0.3, 0.24, 0.16).translate(0, 0.14, 0), [0.45, 0.2, 0.05]), one(new THREE.TorusGeometry(0.09, 0.012, 5, 14, Math.PI).translate(0, 0.26, 0), [0.2, 0.2, 0.2]), one(new THREE.PlaneGeometry(0.22, 0.13).translate(0, 0.14, 0.085), [1.6, 0.45, 0.1])]
        : [one(new THREE.BoxGeometry(0.5, 0.09, 0.4).translate(0, 0.045, 0), [0.8, 0.25, 0.02]), one(new THREE.BoxGeometry(0.34, 0.07, 0.3).translate(0, 0.125, 0), [0.7, 0.2, 0.02]), one(new THREE.BoxGeometry(0.03, 0.012, 0.3).translate(0, 0.165, 0), [0.03, 0.03, 0.03])];
      this.itemGeos.set(kind, parts);
    }
    const g = new THREE.Group();
    for (const p of parts) g.add(new THREE.Mesh(p.g, p.m));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: 0x9fb8b0, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(0.55); halo.position.y = 0.15; g.add(halo);
    this.ownGeos.push(halo.material);
    return g;
  }
  private spawnItem(item: Item) {
    const g = this.itemMesh(item.kind);
    g.position.set(item.x, item.y, item.z);
    g.rotation.y = hash32(Math.round(item.x * 10), 2) % 7;
    this.scene.add(g);
    this.itemMeshes.push({ item, mesh: g });
  }
  private ventHeight(p: Prop) { return Math.max(6, (this.world.probe(p.x, p.y + 1, p.z, 1, 70) ?? p.y + 30) - p.y - 1.6); }

  private buildRoad(baker: PropBaker) {
    const w = this.world, road = w.route(["ent", "j1", "gallery", "brk", "mir", "nest", "void", "pre"]);
    const posts: number[][] = [];
    let acc = 0;
    for (let i = 1; i < road.length; i++) {
      const a = road[i - 1], b = road[i], L = Math.hypot(b[0] - a[0], b[2] - a[2]);
      acc += L;
      if (L < 0.5 || acc < 4.5) continue;
      acc = 0;
      const nd = w.nodeAt(b[0], b[2], 0.9);
      const over = (nd?.kind === "void" || nd?.kind === "mirror" || nd?.kind === "entrance") && w.edgeAt(b[0], b[2])?.kind !== "canyon";
      if (!over) continue;
      const side = nd!.kind === "void" ? [1.05, -1.05] : [1.55];
      for (const s of side) {
        const x = b[0] - ((b[2] - a[2]) / L) * s, z = b[2] + ((b[0] - a[0]) / L) * s;
        const y = w.floorAt(x, z, b[1] + 0.9);
        if (y < b[1] - 0.8 || y > b[1] + 1) continue;
        posts.push([x, y, z, s > 0 ? 1 : 0]);
      }
    }
    for (const side of [0, 1]) {
      const list = posts.filter((p) => p[3] === side);
      list.forEach((p, i) => {
        const kit = new Kit();
        kit.leg(0, 0, 0.95, [0.22, 0.14, 0.08], 0.04);
        const q = list[i + 1];
        if (q && Math.hypot(q[0] - p[0], q[2] - p[2]) < 7) {
          const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
          kit.curve([[0, 0.9, 0], [dx / 2, 0.9 + dy / 2 - 0.16, dz / 2], [dx, 0.9 + dy, dz]], 0.018, [0.42, 0.32, 0.18], 12);
        }
        baker.add(kit, { x: p[0], y: p[1], z: p[2], yaw: 0 });
      });
    }
    const lamps = w.props.filter((p) => p.t === "roadlamp" || p.t === "lamppost");
    for (let i = 1; i < lamps.length; i++) {
      const a = lamps[i - 1], b = lamps[i], d = Math.hypot(b.x - a.x, b.z - a.z);
      if (d > 34) continue;
      let clear = true;
      const pts: [number, number, number][] = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8, h = lerp(a.y + (a.t === "lamppost" ? 2.45 : 1.9), b.y + (b.t === "lamppost" ? 2.45 : 1.9), t) - Math.sin(t * Math.PI) * Math.min(0.55, d * 0.03);
        const pt: [number, number, number] = [lerp(0, b.x - a.x, t), h - a.y, lerp(0, b.z - a.z, t)];
        const wx = a.x + pt[0], wy = a.y + pt[1], wz = a.z + pt[2];
        if (w.field(wx, wy, wz) < 0.05 || w.props.some((q) => q.t === "boulder" && wy < q.y + (q.s ?? 1) * 1.2 && Math.hypot(wx - q.x, wz - q.z) < (q.s ?? 1) * 1.7)) clear = false;
        pts.push(pt);
      }
      if (!clear || w.edgeAt((a.x + b.x) / 2, (a.z + b.z) / 2)?.kind === "canyon" || w.edgeAt(a.x, a.z, 1)?.kind === "canyon") continue;
      const kit = new Kit(); kit.curve(pts, 0.012, [0.03, 0.03, 0.03], 20);
      baker.add(kit, { x: a.x, y: a.y, z: a.z, yaw: 0 });
    }
  }

  private buildLife() {
    const w = this.world, N = w.N;
    for (const l of w.lakes) {
      const water = makeWater(w, l, this.shared, 640);
      this.waters.push(water);
      this.scene.add(water.flat);
      if (water.mirror) this.scene.add(water.mirror);
    }
    const skin = this.dyn([0.2, 0.22, 0.2]);
    this.male = new Wrangler(skin); this.female = new Wrangler(this.dyn([0.24, 0.22, 0.2]), true); this.distant = new Wrangler(this.dyn([0.14, 0.17, 0.17]), false, 2.0, 70);
    this.scene.add(this.male.root, this.female.root, this.distant.root);
    this.flyer = new Wrangler(this.dyn([0.2, 0.23, 0.22])); this.scene.add(this.flyer.root);
    const kv = N.void, dead = new THREE.Group(), seg = new THREE.SphereGeometry(1.6, 14, 10);
    this.ownGeos.push(seg);
    for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(seg, skin); const t = i / 26; m.position.set(kv.x + kv.rx * 0.55 + t * 16, kv.y + 6 - t * 9 + Math.sin(i * 0.5) * 1.5, kv.z + 6 + Math.sin(i * 0.3) * 4); m.scale.setScalar(1 - t * 0.55); dead.add(m); }
    this.scene.add(dead);

    this.guides = new LightGuides(this.seed % 1000);
    this.scene.add(this.guides.root);

    const sg = spiderGeometry(), black = this.dyn([0.06, 0.045, 0.035]);
    this.ownGeos.push(sg);
    const rn = new RNG(hash32(this.seed, 55));
    const nest = (x: number, y: number, z: number, n: number, spread: number) => {
      const mesh = new THREE.InstancedMesh(sg, black, n);
      mesh.frustumCulled = false;
      const spiders: Spider[] = [];
      for (let i = 0; i < n; i++) {
        const home = new THREE.Vector3(x + rn.range(-spread, spread) * rn.next(), y + 1, z + rn.range(-spread, spread) * rn.next());
        home.y = w.floorAt(home.x, home.z, y + 1.5);
        spiders.push({ p: home.clone(), home, ph: rn.range(0, 20), size: 0.09 + rn.next() ** 3 * 0.34, chase: false, up: new THREE.Vector3(0, 1, 0), yaw: rn.range(0, 6) });
      }
      this.scene.add(mesh);
      this.nests.push({ x, y, z, spiders, mesh, angry: false });
    };
    nest(N.hive.x - 4, N.hive.y, N.hive.z + 3, 220, 11);
    nest(N.hive.x + 9, N.hive.y, N.hive.z - 9, 90, 7);
    {
      const t = N.tar, way = t.edges[0].pts, door = way.reduce((best, q) => (Math.abs(Math.hypot(q[0] - t.x, q[2] - t.z) - t.rx) < Math.abs(Math.hypot(best[0] - t.x, best[2] - t.z) - t.rx) ? q : best));
      const L = Math.hypot(door[0] - t.x, door[2] - t.z) || 1, dx = (door[0] - t.x) / L, dz = (door[2] - t.z) / L;
      for (const side of [-1, 1]) {
        nest(t.x - dz * side * t.rx * 0.72 - dx * 2, t.y, t.z + dx * side * t.rz * 0.72 - dz * 2, 24, 1.4);
        this.nests[this.nests.length - 1].calm = true;
      }
    }
    const giant = new THREE.Mesh(sg, black);
    const gx = N.hive.x - 14, gz = N.hive.z + 4;
    giant.position.set(gx, w.floorAt(gx, gz, N.hive.y + 2), gz); giant.scale.setScalar(2.6); giant.rotation.y = 1.5;
    this.scene.add(giant);
    const sc = scorpionGeometry(); this.ownGeos.push(sc);
    const scMesh = new THREE.InstancedMesh(sc, this.dyn([0.16, 0.08, 0.035]), 24), d = new THREE.Object3D();
    [N.brk, N.sump, N.slum, N.cerb].forEach((nd, k) => { for (let i = 0; i < 6; i++) { const x = nd.x + rn.range(-9, 9), z = nd.z + rn.range(-9, 9); d.position.set(x, w.floorAt(x, z, nd.y + 3), z); d.rotation.set(0, rn.range(0, 6), 0); d.scale.setScalar(0.18 + rn.next() * 0.16); d.updateMatrix(); scMesh.setMatrixAt(k * 6 + i, d.matrix); } });
    scMesh.computeBoundingSphere();
    this.scene.add(scMesh);

    const skinC = this.dyn([0.065, 0.05, 0.038]);
    for (const [nd, scuttle] of [[N.handy, true], [N.hive, false]] as const) {
      const c = new Crawler(skinC), p = new THREE.Vector3(nd.x + nd.rx * 0.4, 0, nd.z + nd.rz * 0.2);
      p.y = w.floorAt(p.x, p.z, nd.y + 3);
      c.g.position.copy(p);
      this.scene.add(c.g);
      this.crawlers.push({ c, p, home: new THREE.Vector3(nd.x, nd.y, nd.z), r: nd.rx * 0.7, goal: p.clone(), state: "roam", t: 0, yaw: 0, scuttle });
    }
    const ex = w.exits.find((e) => e.how === "tar")!;
    const pool = new THREE.CircleGeometry(2.1, 36).rotateX(-Math.PI / 2); this.ownGeos.push(pool);
    const tarMat = this.dyn([0.012, 0.009, 0.007]);
    const disc = new THREE.Mesh(pool, tarMat); disc.position.set(ex.x, ex.y + 0.07, ex.z); this.scene.add(disc);
    const rim = new THREE.TorusGeometry(2.15, 0.16, 6, 48).rotateX(Math.PI / 2);
    { const a = rim.getAttribute("position") as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) { const an = Math.atan2(a.getZ(i), a.getX(i)), k = 1 + Math.sin(an * 5) * 0.06 + Math.sin(an * 11) * 0.04; a.setXYZ(i, a.getX(i) * k, a.getY(i) * (0.7 + 0.5 * Math.sin(an * 7)), a.getZ(i) * k); } rim.computeVertexNormals(); } this.ownGeos.push(rim);
    const rimM = new THREE.Mesh(rim, this.dyn([0.02, 0.015, 0.01])); rimM.position.copy(disc.position); this.scene.add(rimM);
    const hands = new TarHands(tarMat); hands.g.position.set(ex.x, ex.y, ex.z); this.scene.add(hands.g);
    this.tar = { hands, p: new THREE.Vector3(ex.x, ex.y, ex.z), to: ex.to, grab: 0 };
    const lm = lamp();
    for (let i = 0; i < 7; i++) {
      const nd = i < 5 ? N.movile : N.handy;
      const m = makeMoth(lm), home = new THREE.Vector3(nd.x + rn.range(-18, 18), nd.y + rn.range(3, 6), nd.z + (i < 5 ? rn.range(8, 16) : rn.range(-20, 20)));
      m.g.position.copy(home); this.scene.add(m.g);
      this.moths.push({ g: m.g, wings: m.wings, home, ph: rn.range(0, 9), angry: 0 });
    }
    {
      const b = N.brk;
      this.cavers = new Cavers(w, this.shade, this.propMat, this.scene);
      findLostSpots(w, b).forEach((s, i) => this.cavers.add({ ...s, act: (["dangle", "idle", "chat"] as const)[i], lost: true }));
    }
    for (let i = 0; i < 3; i++) {
      const x = N.slum.x + [-5, 4, 1][i], z = N.slum.z + [2, -5, 6][i];
      this.cavers.add({ x, y: w.floorAt(x, z, N.slum.y + 2), z, yaw: i * 2.2, role: "wretch", act: "idle" });
    }
    populateSociety(w, this.cavers);
    for (const p of w.props) {
      if (p.t !== "guard" && p.t !== "caver") continue;
      const role = p.t === "guard" ? "meg" : "dead";
      this.cavers.add({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, role, act: "idle", pack: p.t === "guard" && (p.s ?? 0) % 2 === 0 });
    }
    this.expeditions = new Expeditions(w, this.cavers);
    const rg = ratGeometry(); this.ownGeos.push(rg);
    this.rats = new THREE.InstancedMesh(rg, this.dyn([0.16, 0.1, 0.08]), 90);
    this.rats.frustumCulled = false;
    for (let i = 0; i < 90; i++) {
      const x = N.rott.x + rn.range(-44, 44), z = N.rott.z + rn.range(-40, 40);
      const y = w.probe(x, N.rott.y + 22, z, 1, 60);
      if (y !== null) this.ratData.push({ x, y, z, a: rn.range(0, 6), s: rn.range(0.7, 1.3) });
    }
    this.scene.add(this.rats);
    const kinds = ["fish", "shrimp", "newt"] as const, pale = this.dyn([0.85, 0.72, 0.68]);
    const streams = w.edges.map((e, i) => ({ e, i })).filter((o) => o.e.stream);
    const marbles: number[] = [];
    kinds.forEach((k, ki) => {
      const geo = fishGeometry(k); this.ownGeos.push(geo);
      const mesh = new THREE.InstancedMesh(geo, pale, 30); mesh.frustumCulled = false;
      const list = Array.from({ length: 30 }, (_, i) => ({ e: streams[(i + ki) % streams.length].i, t: rn.next(), sp: rn.range(0.004, 0.02), side: rn.range(-0.4, 0.4), y: k === "fish" ? 0.18 : 0.05 }));
      this.scene.add(mesh); this.fishes.push({ mesh, list });
    });
    const wat = waterMaterial(this.shared, new THREE.Color(0.004, 0.03, 0.055));
    this.ownGeos.push(wat);
    for (const { e } of streams) {
      const v: number[] = [], idx: number[] = [];
      const off = (e.w / 2) * 0.45;
      for (let i = 0; i <= 60; i++) {
        const t = i / 60, dist = t * e.len;
        if (dist < 4 || dist > e.len - 4) continue;
        const a = w.onEdge(e, t, off), y = a.y + 0.34, n = v.length / 3;
        v.push(a.x + Math.cos(a.yaw) * 0.75, y, a.z - Math.sin(a.yaw) * 0.75, a.x - Math.cos(a.yaw) * 0.75, y, a.z + Math.sin(a.yaw) * 0.75);
        if (n > 1) idx.push(n - 2, n - 1, n, n - 1, n + 1, n);
        if (i % 4 === 0) marbles.push(a.x, a.y + 0.05, a.z);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeBoundingSphere();
      this.ownGeos.push(g);
      this.scene.add(new THREE.Mesh(g, wat));
    }
    this.scene.add(pointCloud(marbles, [0.5, 1.0, 1.2], 0.14, this.shared.uTime, 4));
    const rocks = w.props.filter((p) => p.t === "floatrock" || p.t === "island");
    const low = [0, 1].map((i) => { const x = N.brk.x - 12 + i * 22, z = N.brk.z - 6 + i * 12; return { t: "floatrock", x, y: w.floorAt(x, z, N.brk.y + 3) + 2.1, z, s: 0.75, yaw: i, r: 0, h: 0, sup: "floor" } as Prop; });
    rocks.push(...low);
    for (const p of rocks) {
      const kit = new Kit(); buildProp(p.t, kit, hash32(Math.round(p.x * 7), Math.round(p.z * 7)) % 89);
      const baker = new PropBaker(w, this.shade);
      baker.add(kit, { x: p.x, y: p.y, z: p.z, yaw: p.yaw }, p.s);
      const g = new THREE.Group(); g.position.set(p.x, p.y, p.z);
      for (const m of baker.finish(this.propMat)) { m.geometry.translate(-p.x, -p.y, -p.z); m.geometry.computeBoundingSphere(); g.add(m); this.ownGeos.push(m.geometry); }
      this.scene.add(g);
      this.falling.push({ mesh: g, p: g.position, v: 0, size: p.s ?? 1, t: 0, state: "float" });
    }
    const np = 500, pp = new Float32Array(np * 3);
    this.partVel = new Float32Array(np * 3);
    for (let i = 0; i < np; i++) { pp[i * 3] = rn.range(-9, 9); pp[i * 3 + 1] = rn.range(-4, 6); pp[i * 3 + 2] = rn.range(-9, 9); this.partVel[i * 3] = rn.range(-0.06, 0.06); this.partVel[i * 3 + 1] = rn.range(-0.05, 0.03); this.partVel[i * 3 + 2] = rn.range(-0.06, 0.06); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pp, 3));
    this.particles = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.028, map: this.tex.soft, color: 0x9ab4b8, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.particles.frustumCulled = false;
    this.scene.add(this.particles);
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(160 * 3), 3));
    this.drops = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.07, map: this.tex.soft, color: 0xbfe4ee, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.drops.frustumCulled = false;
    this.scene.add(this.drops);
    this.ownGeos.push(pg, dg, this.particles.material as THREE.Material, this.drops.material as THREE.Material);
    const mist = new THREE.SpriteMaterial({ map: this.tex.soft, color: 0x2c4448, transparent: true, opacity: 0.07, depthWrite: false });
    const haze = new THREE.SpriteMaterial({ map: this.tex.soft, color: 0x8a9018, transparent: true, opacity: 0.09, depthWrite: false });
    this.ownGeos.push(mist, haze);
    for (let i = 0; i < 60; i++) {
      const mv = i >= 36, l = w.lakes[i % Math.min(2, w.lakes.length)];
      const s = new THREE.Sprite(mv ? haze : mist);
      if (mv) s.position.set(N.movile.x + rn.range(-34, 34), N.movile.y + rn.range(0.5, 3), N.movile.z + rn.range(-20, 20));
      else s.position.set(l.x + rn.range(-l.rx, l.rx) * 0.7, l.level + 0.5, l.z + rn.range(-l.rz, l.rz) * 0.7);
      s.scale.set(rn.range(5, 10), rn.range(1, 2.4), 1);
      this.scene.add(s);
    }
    const hd = N.handy;
    for (let i = 0; i < 3; i++) {
      const g = new THREE.PlaneGeometry(90, 70, 40, 24).rotateX(Math.PI / 2);
      this.ownGeos.push(g);
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uTime: this.shared.uTime, uCol: { value: new THREE.Vector3(...[[0.03, 0.2, 0.13], [0.09, 0.05, 0.2], [0.04, 0.09, 0.11]][i]) }, uOff: { value: i * 2.7 } },
        vertexShader: `varying vec2 vUv; uniform float uTime, uOff; void main(){ vUv = uv; vec3 p = position; p.y += sin(p.x * 0.09 + uTime * 0.2 + uOff) * 2.5 + sin(p.z * 0.13 - uTime * 0.14) * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
        fragmentShader: `uniform float uTime, uOff; uniform vec3 uCol; varying vec2 vUv; void main(){ vec2 q = vUv * 6.0; float a = sin(q.x * 1.3 + uTime * 0.11 + uOff + sin(q.y * 1.7 + uTime * 0.07) * 1.8); float b = sin(q.y * 2.1 - uTime * 0.09 + sin(q.x * 2.3) * 1.3); float v = pow(max(0.0, a * b * 0.5 + 0.5), 3.0); float edge = smoothstep(0.5, 0.1, length(vUv - 0.5)); gl_FragColor = vec4(uCol * v * edge, 1.0); }`,
      });
      this.ownGeos.push(m);
      const sheet = new THREE.Mesh(g, m); sheet.position.set(hd.x, hd.y + 24 + i * 3, hd.z); this.scene.add(sheet); this.aurora.push(sheet);
    }
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) pts.push(new THREE.Vector3(rn.range(-2, 2), 24 - i * 2, rn.range(-2, 2)));
    const bg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0), 24, 0.09, 4);
    const bm = new THREE.MeshBasicMaterial({ color: 0xcfe0ff, fog: false });
    this.ownGeos.push(bg, bm);
    this.bolt = new THREE.Mesh(bg, bm); this.bolt.visible = false; this.scene.add(this.bolt);
    const fk = new Kit(); buildProp("guard", fk, 2);
    this.figure = new THREE.Group();
    const fm = new THREE.MeshBasicMaterial({ color: 0x000000 }); this.ownGeos.push(fm);
    for (const p of fk.parts) { this.figure.add(new THREE.Mesh(p.geo, fm)); this.ownGeos.push(p.geo); }
    this.figure.scale.set(1.3, 1.6, 1.3);
    const fx = hd.x + 14, fz = hd.z + 9;
    this.figure.position.set(fx, w.floorAt(fx, fz, hd.y + 6), fz);
    this.figure.visible = false; this.scene.add(this.figure);
    this.flood.water = new Flood(w, N.sump, this.shared); this.scene.add(this.flood.water.root); this.ownGeos.push(this.flood.water);
  }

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
    if (this.paused || this.dead || !this.world) return;
    if (this.devMode) {
      const dg = /^Digit([0-9])$/.exec(k);
      if (dg) { this.devGoto(Number(dg[1])); return; }
      if (k === "Minus") { this.devGoto(10); return; }
      if (k === "BracketRight" || k === "BracketLeft") {
        const n = SIDE_CAVES.length;
        this.devSel = (this.devSel + (k === "BracketRight" ? 1 : n - 1)) % n;
        this.say(`[ ] ${this.devSel + 1}/${n}: ${SIDE_CAVES[this.devSel][1]} (G to go)`);
        return;
      }
      if (k === "KeyG") { const s = sideCaveSpot(this.world, SIDE_CAVES[this.devSel][0]); this.teleport(s.x, s.z, s.y + 0.8, s.yaw, s.crouch); return; }
      if (k === "Equal") { this.summon(true); return; }
    }
    if (k === "KeyE") this.interact();
    if (k === "KeyF") { if (this.charge > 0.01 || this.torchOn) { this.torchOn = !this.torchOn; torchClick(this.torchOn); } else this.say("The torch is dead. It needs a battery pack."); }
    const id = ({ Digit1: "almond", Digit2: "food", Digit3: "flash", Digit4: "battery", Digit5: "bandage", Digit6: "bottle" } as Record<string, string>)[k];
    if (id) this.useItem(id);
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onBlur = () => { this.keys.clear(); this.vx = this.vz = 0; };
  private onResize = () => { const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight); this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); };
  private onClick = () => { if (!this.paused && !this.dead && this.world) this.interact(); };
  private onLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.paused = !locked; if (!locked) window.speechSynthesis?.cancel(); this.ignoreMouse = 4; this.keys.clear(); this.last = performance.now(); this.cb.onLock(locked);
    if (locked) this.cb.onHud(this.hud());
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
    if (!this.sound) { this.sound = new Sound(); this.guides?.attachAudio(this.sound.ctx, this.sound.out, this.sound.sfx); }
    this.sound.resume();
    try { void this.renderer.domElement.requestPointerLock(); } catch { }
  }
  wake() {
    if (!this.dead) return;
    this.dead = ""; this.health = 1; this.air = 1; this.cold = 0; this.sanity = Math.max(this.sanity, 0.6);
    Object.assign(this.pos, { x: this.camp.x, y: this.camp.y, z: this.camp.z }); this.snapFog = true;
    this.plunge = null; this.pitch = 0; this.roll = 0; this.eye = 1.62; this.male.stop(); this.worm.state = "idle"; this.worm.timer = 200;
    for (const n of this.nests) { n.angry = false; for (const s of n.spiders) { s.chase = false; s.p.copy(s.home); } }
    this.say(`You come round at ${this.camp.name}.`);
  }

  private say(t: string, secs = 5) { this.msg = t; this.msgT = secs; }
  private note(t: string, secs = 5) { if (this.norep.ok(t, this.time)) this.say(t, secs); }
  private alert(t: string, secs = 3) { this.warn = t; this.warnT = secs; }
  private hurt(amount: number, why: string) {
    this.health -= amount; this.sanity = Math.max(0, this.sanity - amount * 0.3);
    this.say(why, 3.5);
    if (this.health <= 0 && !this.dead) { this.dead = why; this.keys.clear(); }
  }

  private useItem(id: string) {
    const n = this.inv[id] ?? 0;
    if (n <= 0) return;
    if (id === "almond") { this.sanity = Math.min(1, this.sanity + 0.3); this.health = Math.min(1, this.health + 0.15); this.stamina = Math.min(1, this.stamina + 0.3); this.inv.bottle = Math.min(6, (this.inv.bottle ?? 0) + 1); this.sound?.gulp(); this.say("Almond Water. Cold, faintly bitter with minerals."); }
    else if (id === "food") { this.health = Math.min(1, this.health + 0.35); this.cold = Math.max(0, this.cold - 0.15); this.sound?.rustle(); this.say("You eat a ration. It was already going stale."); }
    else if (id === "battery") { if (this.charge > 0.92) return this.say("The torch is still nearly full."); this.charge = 1; this.sound?.rustle(); this.say("Fresh cells in the torch."); }
    else if (id === "bandage") { if (this.health > 0.95) return this.say("Nothing needs binding."); this.health = Math.min(1, this.health + 0.55); this.sound?.rustle(); this.say("You bind the cuts."); }
    else if (id === "bottle") {
      const l = this.world.waterAt(this.pos.x, this.pos.z);
      if (l === null || this.pos.y > l) return this.say("Stand in a pool to fill the bottle.");
      this.inv.almond = Math.min(6, (this.inv.almond ?? 0) + 1); this.sound?.gulp(); this.say("You fill the bottle with Almond Water.");
    } else return;
    this.inv[id] = n - 1;
  }

  private interact(dry = false): string {
    const { x, y, z } = this.pos, w = this.world;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const ahead = (ox: number, oz: number, reach: number) => { const dx = ox - x, dz = oz - z, d = Math.hypot(dx, dz); return d < reach && (d < 0.9 || (dx * fx + dz * fz) / d > 0.35); };
    for (let i = 0; i < this.itemMeshes.length; i++) {
      const it = this.itemMeshes[i].item;
      if (Math.abs(it.y - y) > 2 || !ahead(it.x, it.z, 2.2)) continue;
      const names = { almond: "Almond Water", battery: "Battery Pack", food: "Royal Ration", bandage: "Bandages", bottle: "Empty Bottle", suit: "Caving suit", heater: "Battery heater" };
      if (dry) return `E — take ${names[it.kind]}`;
      if (it.kind === "suit") { this.suit = true; this.say("You pull on the orange caving suit. Fleece inside; the cold backs off."); }
      else if (it.kind === "heater") { this.heater = true; this.say("A battery heater. It hums warm against your ribs."); }
      else {
        if (full(this.inv)) { this.say("You can't carry any more."); return ""; }
        this.inv[it.kind] = (this.inv[it.kind] ?? 0) + 1;
        this.say(`Taken: ${names[it.kind]}.`, 2.5);
      }
      this.sound?.rustle();
      if (it.restock) this.restocks.push({ item: it, t: 120 }); else this.taken.add(it.id);
      this.scene.remove(this.itemMeshes[i].mesh); this.itemMeshes.splice(i, 1);
      return "";
    }
    const cv = this.cavers.talkNear(this.pos.x, this.pos.z, this.yaw);
    if (cv?.lines) {
      if (dry) return "E — talk";
      if (talkReady()) { const line = cv.lines[Math.floor(this.time / 6) % cv.lines.length]; this.say(`“${line}”`, 6); this.sound?.talk([cv.x, cv.y + 1.5, cv.z], 3, line); }
      return "";
    }
    for (const p of w.props) {
      if (Math.abs(p.y - y) > 3 && p.sup !== "ceil") continue;
      if (p.text && p.t === "guard" && ahead(p.x, p.z, 2.4)) {
        if (dry) return "E — talk";
        if (talkReady()) { const i = hash32(Math.round(p.x), Math.floor(this.time / 6)) % p.text.length; this.say(`“${p.text[i]}”`, 6); this.sound?.talk([p.x, p.y + 1.5, p.z], p.s ?? 1, p.text[i]); }
        return "";
      }
      if (p.t === "kazoo" && ahead(p.x, p.z, 2.0)) { if (dry) return "E — look at the stone kazoo"; this.say("A little stone kazoo, set carefully where the fire keeps it warm. Nobody moves it.", 6); return ""; }
      if (p.t === "chimes" && ahead(p.x, p.z, 2.6)) {
        if (dry) return "E — touch the stone chimes";
        for (let i = 0; i < 3; i++) window.setTimeout(() => !this.disposed && this.sound?.chime([p.x, y + 1.8, p.z], Math.floor(Math.random() * 6)), i * 190 + Math.random() * 90);
        return "";
      }
      if (p.t === "caver" && ahead(p.x, p.z, 2.4)) { if (dry) return "E — look at him"; this.say("A caver, seated neatly. The dent in his skull matches the wall above. His pack lies open at his feet.", 7); return ""; }
      if (p.t === "campfire" && ahead(p.x, p.z, 2.4)) { if (dry) return "E — warm yourself"; this.cold = 0; this.sanity = Math.min(1, this.sanity + 0.15); this.say("You hold your hands to the fire until they ache."); return ""; }
      if ((p.t === "mushtree" || p.t === "shrooms") && ahead(p.x, p.z, 1.9)) {
        if (dry) return "E — break off a cap";
        if (!this.rottAngry) { this.rottAngry = true; this.say("The cap tears. Everything in the undergrowth stops. Then it turns toward you.", 6); this.nestAt(p.x, p.y, p.z, 70); }
        return "";
      }
    }
    for (const ex of w.exits) {
      if ((ex.how !== "use" && ex.how !== "noclip") || Math.abs(ex.y - y) > 3 || !ahead(ex.x, ex.z, 2.4)) continue;
      if (dry) return "E — " + ex.label;
      this.leave(ex.to);
      return "";
    }
    return "";
  }
  private leaving = false;
  private leave(to: number) {
    if (this.leaving) return;
    this.leaving = true; this.keys.clear();
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    this.cb.onExit(to);
    window.setTimeout(() => (this.leaving = false), 4000);
  }

  private nestAt(x: number, y: number, z: number, n: number) {
    const src = this.nests[0];
    if (!src) return;
    const mesh = new THREE.InstancedMesh(src.mesh.geometry, src.mesh.material, n);
    mesh.frustumCulled = false;
    const spiders: Spider[] = [];
    for (let i = 0; i < n; i++) { const a = i * 2.4, q = 3 + (i % 9) * 0.5; const home = new THREE.Vector3(x + Math.cos(a) * q, 0, z + Math.sin(a) * q); home.y = this.world.floorAt(home.x, home.z, y + 1.5); spiders.push({ p: home.clone(), home, ph: i, size: 0.12 + (i % 5) * 0.04, chase: true, up: new THREE.Vector3(0, 1, 0), yaw: a }); }
    this.scene.add(mesh);
    this.nests.push({ x, y, z, spiders, mesh, angry: true });
  }

  private teleport(x: number, z: number, from: number, yaw: number, crouch = false) {
    const w = this.world;
    let y = w.floorAt(x, z, from);
    outer: for (let r = 0; r < 8; r += 0.5) for (let a = 0; a < 6.3; a += 0.7) {
      const nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r;
      const g = w.stand(nx, w.floorAt(nx, nz, from), nz, crouch ? CROUCH_H : STAND_H);
      if (g !== null) { x = nx; z = nz; y = g; break outer; }
    }
    this.crouched = crouch; this.pos = { x, y, z }; this.yaw = yaw; this.pitch = 0.08; this.lastPlan.set(1e9, 0, 0); this.jump = new Jump(); this.snapFog = true; this.areaT = 0;
    this.plan(); this.rush(14, 1500);
  }
  devGoto(n: number) {
    const w = this.world, N = w.N;
    const face = (ax: number, az: number, bx: number, bz: number) => Math.atan2(-(bx - ax), -(bz - az));
    const edge = (a: string, b: string, t: number) => { const e = w.edgeBetween(a, b), p = w.onEdge(e, t), q = w.onEdge(e, Math.min(1, t + 6 / e.len)); this.teleport(p.x, p.z, p.y + 0.8, face(p.x, p.z, q.x, q.z)); };
    const room = (id: string, dx: number, dz: number, up = 3) => { const nd = N[id]; this.teleport(nd.x + dx, nd.z + dz, nd.y + up, face(nd.x + dx, nd.z + dz, nd.x, nd.z)); };
    if (n === 1) { const s = w.spawn; this.teleport(s.x, s.z, s.y + 1, s.yaw); }
    else if (n === 2) edge("ent", "j1", 0.56);
    else if (n === 3) edge("j1", "gallery", 0.4);
    else if (n === 4) room("brk", -5, -N.brk.rz * 0.55);
    else if (n === 5) edge("lane00", "lane01", 0.1);
    else if (n === 6) room("rott", -N.rott.rx * 0.7, -8, 6);
    else if (n === 7) room("movile", -N.movile.rx * 0.65, 0);
    else if (n === 8) room("handy", -N.handy.rx * 0.55, -N.handy.rz * 0.3, 5);
    else if (n === 9) room("hive", N.hive.rx * 0.55, 0);
    else if (n === 0) this.teleport(N.nest.x + 1, N.nest.z - 24, N.nest.y + 3, Math.PI);
    else if (n === 10) edge("pre", "exit", 0.2);
  }
  debug(x: number, z: number, from: number, yaw: number, pitch: number) { this.teleport(x, z, from, yaw); this.pitch = pitch; }
  get state() { return { pos: this.pos, yaw: this.yaw, world: this.world, queue: this.queue.length + this.results.length + this.workers.reduce((a, s) => a + s.busy, 0), calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles, geos: this.renderer.info.memory.geometries }; }

  private greatCaverns() {
    const p = this.camera.position;
    return this.world.nodes.filter((n) => n.kind !== "low" && Math.min(n.rx, n.rz) >= 18 && n.h >= 14)
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - a.rx - (Math.hypot(b.x - p.x, b.z - p.z) - b.rx)).slice(0, 4);
  }
  private flyover(dt: number, t: number) {
    this.flyer.update(dt, t);
    if (this.cavers) this.cavers.lookUp = this.flyer.active ? this.flyer.headPosition : null;
    if (this.flyer.active || (this.flyT -= dt) > 0) return;
    const p = this.camera.position, n = this.greatCaverns()[0];
    if (!n || Math.hypot(n.x - p.x, n.z - p.z) > n.rx + 15) { this.flyT = 5; return; }
    const y = n.y + n.h * 0.55, a = Math.random() * 6.28, dx = Math.cos(a), dz = Math.sin(a), r = Math.max(n.rx, n.rz) + 30;
    this.flyer.start([-1, -0.4, 0, 0.4, 1].map((k) => new THREE.Vector3((k ? n.x + (p.x - n.x) * (1 - Math.abs(k)) : p.x) + dx * r * k, y + Math.abs(k) * 4 - (k ? 0 : 3), (k ? n.z + (p.z - n.z) * (1 - Math.abs(k)) : p.z) + dz * r * k)), 11);
    this.sound?.rock([p.x, y, p.z], 2);
    this.flyT = 180 + Math.random() * 60;
    this.announce("Wrangler overhead. It is only passing. Stay where you are, lamps down, and let it go.");
  }

  private update(dt: number) {
    const w = this.world, p = this.pos, keys = this.keys;
    this.time += dt;
    this.debris(dt);
    for (let i = this.restocks.length - 1; i >= 0; i--) if ((this.restocks[i].t -= dt) <= 0) this.spawnItem(this.restocks.splice(i, 1)[0].item);
    const news = this.expeditions.update(dt);
    if (news) this.announce(news);
    else if ((this.paT -= dt) <= 0 && this.msgT <= 0) this.announce(PA_IDLE[Math.floor(Math.random() * PA_IDLE.length)]);
    this.cavers.update(dt, this.time, p);
    if (this.plunge) { this.fallStep(dt); return; }
    this.dip = Math.max(0, this.dip - dt * 0.9);
    if (this.dead) return;
    if ((this.areaT -= dt) <= 0) this.sense_area();
    const gravity = w.gravityAt(p.x, p.z);
    this.jump.gravity = gravity;
    const water = w.waterAt(p.x, p.z), depth = Math.max(0, (water ?? -99) - p.y, this.flood.level - p.y > 0 && this.node === "sump" ? this.flood.level - p.y : 0);
    const swim = depth > 1.3;
    const headroom = w.field(p.x, p.y + STAND_H - 0.15, p.z) > 0.2 && !w.colliderAt(p.x, p.z, p.y + 1.2, p.y + STAND_H);
    this.crouched = (keys.has("KeyC") && !swim) || (this.crouched && !headroom);
    let mx = 0, mz = 0;
    if (keys.has("KeyW")) mz += 1; if (keys.has("KeyS")) mz -= 1; if (keys.has("KeyD")) mx += 1; if (keys.has("KeyA")) mx -= 1;
    const moving = !!(mx || mz);
    const st = stepStamina(this.stamina, this.tired, !this.crouched && (keys.has("ShiftLeft") || keys.has("ShiftRight")), moving, dt);
    this.stamina = st.stamina; this.tired = st.tired;
    let speed = this.crouched ? CROUCH_SPEED : st.run ? RUN : WALK;
    speed *= clamp((this.hole().dist - 8) / 8, 0, 1);
    if (depth > 0.3) speed *= swim ? 0.45 : 0.7;
    const L = Math.hypot(mx, mz) || 1, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const tx = ((-s * mz + c * mx) / L) * speed * (moving ? 1 : 0), tz = ((-c * mz - s * mx) / L) * speed * (moving ? 1 : 0);
    this.vx += (tx - this.vx) * Math.min(1, dt * 12); this.vz += (tz - this.vz) * Math.min(1, dt * 12);
    const nearThin = w.exits.find((e) => e.how === "noclip")!;
    noclipStep(dt, { x: p.x, z: p.z, vx: this.vx, vz: this.vz, yaw: this.yaw, keys, to: 93, solid: (x, z) => w.field(x, p.y + 1, z) <= 0, refuse: Math.hypot(p.x - nearThin.x, p.z - nearThin.z) > 2.5, dev: this.devMode });
    const bx = p.x, bz = p.z, by = p.y;
    if (Math.hypot(this.vx, this.vz) > 0.05) w.move(p, this.vx * dt, this.vz * dt, this.crouched ? CROUCH_H : STAND_H, this.jump.y, this.dropLimit());
    if (by - p.y > MAX_DOWN) {
      const height = by - p.y;
      this.plunge = { top: by, land: p.y, v: 1, fatal: height > 6, spin: Math.random() < 0.5 ? 4 : -4 };
      p.y = by;
      return;
    }
    const travelled = Math.hypot(p.x - bx, p.z - bz);
    if (moving && speed > 0.1) {
      const ux = tx / speed, uz = tz / speed, y = p.y + this.jump.y;
      if ((p.x - bx) * ux + (p.z - bz) * uz < speed * dt * 0.6) {
        for (const d of [1.4, 1.0]) {
          const x = p.x + ux * d, z = p.z + uz * d, land = this.deepHole(x, y, z);
          if (land === null || this.deepHole(x + ux * 0.6, y, z + uz * 0.6) === null || this.deepHole(x - uz * 0.5, y, z + ux * 0.5) === null || this.deepHole(x + uz * 0.5, y, z - ux * 0.5) === null) continue;
          this.plunge = { top: y, land, v: 1, fatal: true, spin: Math.random() < 0.5 ? 4 : -4 };
          p.x = x; p.z = z; p.y = y;
          return;
        }
      }
    }
    if (moving && travelled < speed * dt * 0.2 && keys.has("Space")) {
      const ax = p.x + (tx / speed) * 0.6, az = p.z + (tz / speed) * 0.6;
      const top = w.stand(ax, p.y, az, CROUCH_H, DROP);
      if (top !== null && top > p.y + STEP_UP) { p.x = ax; p.z = az; this.eye = Math.max(0.3, this.eye - (top - p.y)); p.y = top; }
    }
    const ceil = w.probe(p.x, p.y + 1, p.z, 1, 6);
    const room = ceil === null ? 3 : Math.max(0, ceil - p.y - 1.75);
    this.jump.step(keys.has("Space") && !this.crouched && !swim, dt, room);
    this.eye = stepEye(this.eye, this.crouched ? CROUCH_EYE : 1.62, dt);
    if (swim && water !== null) this.eye = Math.max(this.eye, water + 0.28 - p.y);
    if (this.flood.level > p.y && this.node === "sump") this.eye = Math.max(this.eye, this.flood.level + 0.24 - p.y);
    const before = Math.floor(this.bob / Math.PI);
    this.bob += travelled * (st.run ? 2.1 : 2.6);
    if (Math.floor(this.bob / Math.PI) !== before && !this.jump.airborne) this.sound?.step(depth > 0.02 || Math.abs(by - p.y) < -1, this.crouched, st.run);
    if (depth > 0.5 && travelled > 0.02 && Math.random() < dt * 2) this.sound?.splash([p.x, p.y + depth, p.z], false);
    this.roll = lerp(this.roll, gravity !== 17 ? Math.sin(this.time * 0.3) * 0.035 : 0, Math.min(1, dt));
    if (gravity !== 17) this.note(gravity < 17 ? "Pebbles are drifting off the floor. You feel light." : "Your pack drags. The drips here fall like thrown stones.");

    this.survival(dt, depth, swim, moving);
    this.places(dt);
    this.creatures(dt, moving, st.run);
    this.hazards(dt);

    if (this.torchOn) {
      this.charge = Math.max(0, this.charge - dt / (this.heater ? 260 : 300));
      if (this.charge <= 0) { this.torchOn = false; torchClick(false); this.say("The torch dies. A battery pack would bring it back (key 4).", 6); }
      else if (this.charge < 0.16) this.note("The torch is failing. Entropy eats batteries here.");
    } else if (this.charge <= 0 && (this.inv.battery ?? 0) === 0) this.charge = Math.min(0.04, this.charge + dt * 0.001);
    keepCharge(this.charge);

    for (const ex of w.exits) if (ex.how === "walk" && Math.hypot(p.x - ex.x, p.z - ex.z) < 3) this.leave(ex.to);
    let ed = 1e9;
    for (const ex of w.exits) ed = Math.min(ed, Math.hypot(p.x - ex.x, p.z - ex.z, p.y - ex.y));
    const line = this.sense.check(ed, this.time, this.msgT > 0);
    if (line) this.say(line, 6);
    if ((this.hintT -= dt) <= 0) { this.hintT = 70 + Math.random() * 70; if (this.msgT <= 0) this.say(INFO_HINTS[Math.floor(Math.random() * INFO_HINTS.length)], 4); }

    const lp = w.edges.find((e) => e.kind === "loop")!;
    const a = w.along(lp, p.x, p.z), forward = -Math.sin(this.yaw) * -1;
    if (Math.abs(a.s) < 3 && a.t > 40 && a.t < 44 && forward > 0.8 && this.vx < -1 && this.loopCount < 2) {
      p.x += 16; this.loopCount++; this.camera.position.x += 16; this.lastPlan.x += 16;
    }
    if (a.t > 58 && Math.abs(a.s) < 3 && this.loopCount) { this.note("Marker #71. You passed #76 a while ago. Didn't you?"); }
  }

  private deepHole(x: number, y: number, z: number): number | null {
    const w = this.world;
    if (w.field(x, y + 1.3, z) <= 0.2) return null;
    const land = w.probe(x, y + 0.6, z, -1, 80);
    if (land === null || y - land < 6 || w.field(x, land - 0.4, z) > 0) return null;
    for (let h = y + 0.6; h > land + 0.6; h -= 0.5) if (w.field(x, h, z) <= 0) return null;
    return land;
  }

  private dropLimit() {
    const v = this.world.N.void;
    return Math.hypot((this.pos.x - v.x) / v.rx, (this.pos.z - v.z) / v.rz) < 1.25 ? 90 : DROP;
  }

  private sense_area() {
    this.areaT = 0.25;
    const { x, z } = this.pos, a = this.world.areaAt(x, z);
    const e = a.edge ?? (a.node?.kind === "junction" ? this.world.edgeAt(x, z) : null);
    const inRoom = a.node && a.node.kind !== "junction";
    this.node = inRoom ? a.node!.id : "";
    this.zoneKind = inRoom ? a.node!.kind : "";
    this.passage = inRoom ? null : (e?.kind ?? "rough");
    this.sector = inRoom ? ZONE[a.node!.kind] : EDGE[this.passage!];
    this.roomSize = inRoom ? clamp((Math.min(a.node!.rx, a.node!.rz) - 6) / 30, 0, 1) : this.passage === "crawl" ? 0 : this.passage === "canyon" ? 0.4 : 0.3;
    this.sound?.room(this.roomSize);
    const key = inRoom ? a.node!.kind : this.passage!;
    if (!this.visited.has(key)) {
      this.visited.add(key);
      const first: Record<string, string> = {
        tube: "The passage is a long stone eye, scoured smooth. Chalk marks overhead.", canyon: "The walls close in and climb out of sight. Something has cut a trough underfoot.", breakdown: "The roof has come down here. Some of the blocks never landed.",
        lane: "Blue stars. Thousands of them, breathing.", nest: "Lamps. Voices. The smell of soup. Hollow Nest.", rottnest: "A jungle under the earth. Look, but do not pick.", movile: "Rotten eggs on the air. Stay on the flagged path.",
        handy: "Wind, rain, a sky of cloud. The stone here has hands.", hive: "Web on everything. M.E.G. advice for this place is one word: pray.", mirror: "The water is so still that the cave goes down for ever.", void: "The floor falls away. Stay on the spine of rock.",
      };
      if (first[key]) this.say(first[key], 6);
    }
    if (this.node === "nest") { discover("hollow-nest"); this.camp = { ...this.pos, name: "Hollow Nest" }; }
    if (this.node === "base") { discover("harmouth-base"); this.camp = { ...this.pos, name: "the Harmouth base camp" }; }
    if (this.node === "camp4") this.camp = { ...this.pos, name: "Harmouth Camp 4" };
    const inLane = this.passage === "lane";
    if (inLane && !this.guidesLit) { const t = this.world.N.lane14; this.guides.lead(5, x, this.pos.y + 2, z, { x: t.x, z: t.z }); this.guidesLit = true; }
    if (!inLane && this.guidesLit && Math.hypot(x - this.world.N.lane21.x, z - this.world.N.lane21.z) > 80) { this.guides.dismiss(); this.guidesLit = false; }
  }

  private survival(dt: number, depth: number, swim: boolean, moving: boolean) {
    const camp = this.node === "nest" || this.node === "base" || this.node === "camp4";
    const warm = camp || this.world.props.some((pr) => pr.t === "campfire" && Math.hypot(pr.x - this.pos.x, pr.z - this.pos.z) < 3.5);
    const k = this.suit ? 0.25 : 1;
    if (depth > 0.25) this.cold = Math.min(1, this.cold + dt * k * (swim ? 0.035 : 0.008 * depth));
    else this.cold = Math.max(0, this.cold - dt * (warm ? 0.12 : this.heater ? 0.025 : this.suit ? 0.015 : 0.004));
    if (this.cold > 0.6) this.alert("You are shivering badly. Find a fire.", 1);
    if (this.cold >= 1) this.hurt(dt * 0.03, "The cold is taking you.");
    const dark = !(this.torchOn && this.charge > 0) && !camp;
    const safe = camp || this.node === "rottnest" || this.passage === "lane";
    this.sanity = clamp(this.sanity + dt * (safe ? 0.015 : dark ? -0.008 : -0.0006), 0, 1);
    if (this.sanity < 0.3) this.note("The dark is pressing on you. Almond Water, or a lamp.");
    if (!moving && this.health < 1 && camp) this.health = Math.min(1, this.health + dt * 0.02);
    let gas = false;
    if (this.node === "movile") {
      const mv = this.world.N.movile, off = Math.abs(this.pos.z - mv.z) > 3.2 && Math.abs(this.pos.x - mv.x) < 34;
      this.moviT += dt;
      if (off) this.note("You have left the flagged path. Something with wide wings has noticed.");
      if (this.moviT > 40) this.note("Your head is thick. The air here is poison. Do not stay.");
      if (this.moviT > 75) { gas = true; this.air = Math.max(0, this.air - dt * 0.025); }
      if (off) for (const m of this.moths) if (m.home.distanceTo(this.camera.position) < 16) m.angry = 4;
    } else this.moviT = Math.max(0, this.moviT - dt * 2);
    if (!gas) this.air = Math.min(1, this.air + dt * 0.12);
    if (gas && this.air < 0.55) this.alert("BAD AIR — get out", 1);
    if (gas && this.air <= 0) this.hurt(dt * 0.08, "You cannot breathe.");
  }

  private places(dt: number) {
    const w = this.world, p = this.pos, N = w.N;
    const ce = N.cerb, turret = Math.hypot(p.x - (ce.x - 5), p.z - ce.z);
    if (turret < 17) {
      if (!this.cerbT) this.sound?.talk([ce.x - 5, ce.y + 1.3, ce.z], 6);
      this.cerbT += dt;
      this.alert("“U.E.C. CERBERUS. NO VISITORS. TURN BACK.”", 1);
      if (this.cerbT > 5 && turret < 13 && (this.cerbShot -= dt) <= 0) { this.cerbShot = 1.3; this.sound?.shot9([ce.x - 5, ce.y + 1.3, ce.z]); this.hurt(0.34, "A crack from the turret. You are hit. Get away from the fence."); }
    } else this.cerbT = 0;
    if (this.node === "slum") {
      this.note("Soiled tents. Someone is watching your pockets.");
      if ((this.slumT += dt) > 14) {
        this.slumT = 0;
        const id = ["battery", "almond", "food", "bandage"].find((i) => (this.inv[i] ?? 0) > 0);
        if (id && Math.hypot(p.x - N.slum.x, p.z - N.slum.z) < 9) { this.inv[id] -= 1; this.sound?.rustle(); this.say("A hand in your pack. A Wretch scurries off with something of yours.", 5); }
      }
    }
    const su = N.sump, f = this.flood;
    if (this.node === "sump" && f.state === 0) { f.state = 1; f.t = 0; }
    if (f.state > 0) {
      f.t += dt;
      if (f.state === 1 && f.t > 6) { this.say("Water is seeping down the walls, and running. Look for high ground.", 6); f.state = 2; f.t = 0; }
      else if (f.state === 2 && f.t > 6) { f.state = 3; f.t = 0; this.banner = "THE CAVE IS FLOODING — climb the ledge (north)"; this.bannerT = 6; }
      else if (f.state === 3) { f.level = su.y - 0.9 + Math.min(2.7, f.t * 0.11); if (f.t > 40) { f.state = 4; f.t = 0; this.say("The water is going back where it came from."); } }
      else if (f.state === 4) { f.level = su.y + 1.8 - f.t * 0.2; if (f.level < su.y - 1) { f.state = 5; f.t = 0; f.level = -20; } }
      else if (f.state === 5 && f.t > 240) f.state = 0;
      const flow = f.state === 2 ? Math.min(0.7, f.t * 0.2) : f.state === 3 ? Math.max(0.35, 1 - Math.max(0, f.t - 24) / 16) : f.state === 4 ? Math.max(0, 0.35 - f.t * 0.05) : 0;
      f.water?.update(this.time, f.state === 3 || f.state === 4 ? f.level : -20, flow);
      this.sound?.set("flood", f.state === 2 ? 0.15 : f.state === 3 ? 0.5 : f.state === 4 ? 0.2 : 0);
    }
    if (this.node === "hive") {
      this.hiveEvent += dt;
      if (this.hiveEvent > 50 && this.hiveEvent < 100) { this.hiveEvent = 100; this.say("A distant rumble travels through the rock under your feet.", 5); this.rumbleShake = 4; }
      if (this.hiveEvent > 105 && this.hiveEvent < 200) {
        this.hiveEvent = 200;
        const hv = N.hive, c = this.crawlers[1];
        this.male.start([new THREE.Vector3(hv.x - 30, hv.y - 8, hv.z - 8), new THREE.Vector3(c.p.x - 6, c.p.y - 1, c.p.z), new THREE.Vector3(c.p.x, c.p.y + 2, c.p.z), new THREE.Vector3(c.p.x + 8, c.p.y + 9, c.p.z + 8), new THREE.Vector3(hv.x + 20, hv.y + 24, hv.z + 20)], 17);
        this.worm.state = "hunt"; this.worm.node = "hive"; this.worm.t = 0;
        c.state = "leave"; c.c.g.visible = false;
        this.sound?.screech([c.p.x, c.p.y + 1, c.p.z]); this.sound?.rock([c.p.x, c.p.y, c.p.z], 3);
        this.say("Something erupts into the chamber. A shriek. The crunch of bone.", 6);
      }
    }
  }

  summon(dev = false) {
    const w = this.world, p = this.pos;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), nd = w.nodeAt(p.x, p.z);
    if (!dev && (!nd || Math.min(nd.rx, nd.rz) < 24)) return false;
    this.worm = { state: "rumble", t: 0, timer: 320, gaze: 0, node: this.node, seen: this.worm.seen };
    let d = 8;
    while (d < 60 && w.field(p.x + fx * d, p.y + 5, p.z + fz * d) > 0) d += 1;
    const side = new THREE.Vector3(-fz, 0, fx), wall = new THREE.Vector3(p.x + fx * d, p.y + 5, p.z + fz * d);
    this.wormPath = [wall.clone().add(new THREE.Vector3(fx * 14, 0, fz * 14)), wall, new THREE.Vector3(p.x + fx * d * 0.55, p.y + 4, p.z + fz * d * 0.55).addScaledVector(side, 5),
      new THREE.Vector3(p.x + fx * 6, p.y + 3.4, p.z + fz * 6).addScaledVector(side, -4), new THREE.Vector3(p.x, p.y + 6, p.z).addScaledVector(side, -20), new THREE.Vector3(p.x - fx * 30, p.y + 12, p.z - fz * 30).addScaledVector(side, -34)];
    this.alert("THE ROCK IS GRINDING — get somewhere narrow", 6);
    this.say("Grit sifts from the roof. The pools are shivering.", 6);
    return true;
  }
  private wormPath: THREE.Vector3[] = [];
  private plunge: { top: number; land: number; v: number; fatal: boolean; spin: number } | null = null;
  private dip = 0;
  private fallStep(dt: number) {
    const f = this.plunge!, p = this.pos;
    f.v += 11 * dt; p.y = Math.max(f.land, p.y - f.v * dt);
    const k = clamp((f.top - p.y) / Math.max(0.1, f.top - f.land), 0, 1);
    if (f.fatal) {
      this.yaw += f.spin * dt * (1 - k);
      this.pitch = lerp(this.pitch, 1.5, Math.min(1, dt * (1 + k * 6)));
      this.roll = Math.sin(k * Math.PI) * 1.1;
    }
    if (p.y > f.land) return;
    this.plunge = null; this.vx = this.vz = 0; this.dip = 0.35;
    this.sound?.rock([p.x, p.y, p.z], f.fatal ? 3 : 1);
    if (f.fatal) { this.roll = 0; this.pitch = 1.5; this.eye = 0.25; this.hurt(9, "You fall. The roof of the cave is the last thing you see."); }
  }
  private bursts: { m: THREE.Object3D; v: THREE.Vector3; t: number; life: number; dust: boolean }[] = [];
  private breaches: { at: THREE.Vector3; t: number; next: number; size: number }[] = [];
  private inRock = new Map<Wrangler, boolean>();
  private rubbleGeo: THREE.BufferGeometry | null = null;
  private rubbleMat: THREE.Material | null = null;
  private burst(at: THREE.Vector3, size: number, rocks: number, dust: number) {
    this.rubbleGeo ??= new THREE.DodecahedronGeometry(1, 0); this.rubbleMat ??= this.dyn([0.22, 0.17, 0.12]);
    if (!this.ownGeos.includes(this.rubbleGeo)) this.ownGeos.push(this.rubbleGeo);
    const R = () => Math.random() - 0.5;
    const [nx, ny, nz] = this.world.normal(at.x, at.y, at.z, 0.6);
    for (let i = 0; i < rocks + dust && this.bursts.length < 260; i++) {
      const isDust = i >= rocks;
      const m: THREE.Object3D = isDust ? new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.soft, color: 0x5a4a38, transparent: true, opacity: 0.4, depthWrite: false })) : new THREE.Mesh(this.rubbleGeo, this.rubbleMat);
      m.position.set(at.x + R() * size * 1.6, at.y + R() * size * 1.6, at.z + R() * size * 1.6);
      m.scale.setScalar(isDust ? size * (0.8 + Math.random()) : size * (0.08 + Math.random() ** 2 * 0.35));
      const v = new THREE.Vector3(nx * 4 + R() * 6, ny * 4 + R() * 5 + 1.5, nz * 4 + R() * 6).multiplyScalar(isDust ? 0.35 : 1);
      this.scene.add(m); this.bursts.push({ m, v, t: 0, life: isDust ? 3 + Math.random() * 2 : 2.5 + Math.random(), dust: isDust });
    }
  }
  private passing = 0; private gritT = 0;
  private debris(dt: number) {
    this.passing = 0; this.gritT -= dt;
    for (const worm of [this.male, this.female, this.distant, this.flyer]) {
      if (!worm.active) { this.inRock.delete(worm); continue; }
      const near = 1 - worm.headPosition.distanceTo(this.camera.position) / 70;
      if (near > 0) {
        this.passing = Math.max(this.passing, near); this.rumbleShake = Math.max(this.rumbleShake, near * 0.35);
        if (this.gritT <= 0) {
          const at = worm.headPosition.clone();
          for (let i = 0; i < 30 && this.world.field(at.x, at.y, at.z) > 0; i++) at.y += 1;
          this.burst(at, worm.radius * 0.7, 6, 3);
        }
      }
      const h = worm.headPosition, rock = this.world.field(h.x, h.y, h.z) <= 0, was = this.inRock.get(worm);
      this.inRock.set(worm, rock);
      if (was === undefined || was === rock) continue;
      this.burst(h, worm.radius * 1.3, 45, 18);
      this.breaches.push({ at: h.clone(), t: 4, next: 0, size: worm.radius });
      this.sound?.rock([h.x, h.y, h.z], 4);
      if (h.distanceTo(this.camera.position) < 50) this.rumbleShake = Math.max(this.rumbleShake, 1);
    }
    if (this.gritT <= 0) this.gritT = 0.35;
    for (let i = this.breaches.length - 1; i >= 0; i--) {
      const b = this.breaches[i];
      b.t -= dt; b.next -= dt;
      if (b.next <= 0) { b.next = 0.25; this.burst(b.at, b.size, 4, 2); }
      if (b.t <= 0) this.breaches.splice(i, 1);
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const d = this.bursts[i];
      d.t += dt; d.v.y -= (d.dust ? 0.4 : 12) * dt;
      if (d.dust) { d.v.multiplyScalar(1 - dt * 0.8); d.m.scale.addScalar(dt * 1.2); (d.m as THREE.Sprite).material.opacity = 0.4 * (1 - d.t / d.life); }
      else { d.m.rotation.x += dt * 4; d.m.rotation.z += dt * 3; }
      d.m.position.addScaledVector(d.v, dt);
      if (d.t >= d.life) { this.scene.remove(d.m); if (d.dust) (d.m as THREE.Sprite).material.dispose(); this.bursts.splice(i, 1); }
    }
  }

  private creatures(dt: number, moving: boolean, running: boolean) {
    const w = this.world, p = this.pos, t = this.time, cam = this.camera.position, N = w.N;
    const wm = this.worm;
    this.flyover(dt, t); this.male.update(dt, t); this.female.update(dt, t); this.distant.update(dt, t);
    let grind = 0, rumble = 0;
    if (wm.state === "idle") {
      if (this.node && !["nest", "base", "camp4", "rottnest", "hive"].includes(this.node) && this.roomSize > 0.6 && t > 200) wm.timer -= dt;
      if (wm.timer <= 0 && !this.summon()) wm.timer = 40;
    } else if (wm.state === "rumble") {
      wm.t += dt; rumble = Math.min(1, wm.t / 3); grind = wm.t / 7; this.rumbleShake = Math.max(this.rumbleShake, 0.3);
      if (wm.t > 6.5) { wm.state = "hunt"; wm.t = 0; this.male.start(this.wormPath, 7); this.sound?.rock([this.wormPath[1].x, this.wormPath[1].y, this.wormPath[1].z], 4); }
    } else if (wm.state === "hunt") {
      wm.t += dt; rumble = 0.6; grind = 1;
      const head = this.male.headPosition;
      const out = this.passage !== null && this.node !== wm.node;
      if (!this.male.active) { wm.state = "idle"; wm.timer = 320; }
      else if (!out && wm.node !== "hive") {
        const to = head.clone().sub(cam), dist = to.length(), look = new THREE.Vector3(); this.camera.getWorldDirection(look);
        if (dist < 45 && look.dot(to.normalize()) > 0.93) {
          wm.gaze += dt;
          if (wm.gaze > 1.2) { this.alert("Its movement is hypnotic. LOOK AWAY.", 1); this.sanity = Math.max(0, this.sanity - dt * 0.09); }
          if (wm.gaze > 4) { this.yaw = lerp(this.yaw, Math.atan2(-(head.x - p.x), -(head.z - p.z)), dt * 2); }
        } else wm.gaze = Math.max(0, wm.gaze - dt * 2);
        if (this.male.distanceTo(cam) < 0.6) this.hurt(1, "The wrangler takes you. The last thing you see is that smile.");
      } else if (out) this.note("It cannot follow you into the narrows. The grinding moves on.");
    }
    this.sound?.set("rumble", Math.max(rumble, this.passing * 0.8) * 0.9);
    this.sound?.set("grind", Math.min(1, grind) * 0.8, this.male.active ? [this.male.headPosition.x, this.male.headPosition.y, this.male.headPosition.z] : this.wormPath[1] ? [this.wormPath[1].x, this.wormPath[1].y, this.wormPath[1].z] : undefined);
    if (!wm.seen && t > 35 && this.node === "ent") {
      wm.seen = true;
      const e = N.ent;
      this.distant.start([new THREE.Vector3(e.x - 70, e.y + 12, e.z + 36), new THREE.Vector3(e.x - 30, e.y + 17, e.z + 42), new THREE.Vector3(e.x, e.y + 13, e.z + 36), new THREE.Vector3(e.x + 20, e.y + 19, e.z + 44), new THREE.Vector3(e.x + 75, e.y + 12, e.z + 40)], 9);
      this.say("Far across the cavern, something long is moving between the formations.", 6);
      this.sound?.rock([e.x, e.y + 14, e.z + 40], 2);
    }
    if (this.node === "void" && !this.female.active && Math.random() < dt * 0.02) { const v = N.void; this.female.start([new THREE.Vector3(v.x - 46, v.y - 12, v.z), new THREE.Vector3(v.x - 18, v.y - 7, v.z + 10), new THREE.Vector3(v.x + 8, v.y - 9, v.z + 4), new THREE.Vector3(v.x + 46, v.y - 18, v.z - 6)], 2.4); this.note("Something with pincers is grazing on the walls below."); }
    if (this.female.active && this.torchOn && this.female.distanceTo(cam) < 16) this.female.speed = 11;

    let spiderAt: [number, number, number] | null = null;
    const dummy = new THREE.Object3D();
    const inWater = (w.waterAt(p.x, p.z) ?? -99) > p.y + 0.15;
    for (const n of this.nests) {
      const d = Math.hypot(p.x - n.x, p.z - n.z);
      n.mesh.visible = d < 60;
      if (!n.mesh.visible) continue;
      if (!n.calm && !n.angry && d < 6 && !this.crouched) { n.angry = true; for (const s of n.spiders) s.chase = Math.random() < 0.45; this.alert("The nest is awake. Water is refuge: most cannot swim.", 4); }
      if (n.angry && (d > 34 || inWater)) { n.angry = false; if (inWater) this.note("They stop at the water's edge."); }
      let bites = 0;
      n.spiders.forEach((s, i) => {
        s.ph += dt;
        const chasing = n.angry && s.chase;
        const goal = chasing ? new THREE.Vector3(p.x, p.y + 0.3, p.z) : s.home.clone().add(new THREE.Vector3(Math.sin(s.ph * 0.7 + i) * 0.8, 0, Math.cos(s.ph * 0.5 + i * 2) * 0.8));
        const to = goal.sub(s.p), L = to.length();
        if (L > 0.08 && (chasing || Math.sin(s.ph * 1.3 + i) > -0.2)) {
          const step = Math.min(L, (chasing ? 2.6 - s.size * 2 : 0.35) * dt);
          s.p.addScaledVector(to, step / L);
          s.yaw = Math.atan2(to.x, to.z);
          const f = w.field(s.p.x, s.p.y + 0.05, s.p.z);
          const [nx, ny, nz] = w.normal(s.p.x, s.p.y + 0.05, s.p.z, 0.2);
          s.p.x -= nx * (f - 0.05) * 0.8; s.p.y -= ny * (f - 0.05) * 0.8; s.p.z -= nz * (f - 0.05) * 0.8;
          s.up.set(nx, ny, nz);
        }
        if (chasing && Math.hypot(s.p.x - p.x, s.p.z - p.z) < 0.5 && Math.abs(s.p.y - p.y) < 1) bites++;
        dummy.position.copy(s.p);
        dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), s.up);
        dummy.rotateY(s.yaw);
        dummy.position.y += Math.abs(Math.sin(s.ph * 14)) * 0.01;
        dummy.scale.setScalar(s.size);
        dummy.updateMatrix();
        n.mesh.setMatrixAt(i, dummy.matrix);
      });
      n.mesh.instanceMatrix.needsUpdate = true;
      if (bites) this.hurt(dt * Math.min(0.2, bites * 0.03), "Teeth — the spiders are on you.");
      if (d < 18) spiderAt = [n.x, n.y + 0.3, n.z];
    }
    this.spiderAt = spiderAt;

    for (const cr of this.crawlers) {
      const d = cr.p.distanceTo(cam);
      if (cr.state === "leave") continue;
      cr.c.g.visible = d < 90;
      if (!cr.c.g.visible) continue;
      cr.t -= dt;
      const noisy = moving && !this.crouched && d < (running ? 26 : 15);
      if (noisy && cr.state !== "hunt") { cr.state = "hunt"; this.sound?.screech([cr.p.x, cr.p.y + 1, cr.p.z]); this.alert("It heard you. CROUCH and keep still.", 4); }
      if (cr.state === "hunt" && !noisy) { if (cr.t <= 0 || Math.hypot(cr.goal.x - cr.p.x, cr.goal.z - cr.p.z) < 1) { cr.state = "roam"; this.note("It sniffs, clicks, and loses you."); } }
      if (noisy) { cr.goal.set(p.x, p.y, p.z); cr.t = 3; }
      if (cr.state === "roam" && (cr.t <= 0 || Math.hypot(cr.goal.x - cr.p.x, cr.goal.z - cr.p.z) < 1)) {
        cr.t = 4 + Math.random() * 7;
        const a = Math.random() * 6.28, q = Math.random() * cr.r;
        cr.goal.set(cr.home.x + Math.cos(a) * q, cr.p.y, cr.home.z + Math.sin(a) * q);
        this.sound?.sniff([cr.p.x, cr.p.y + 1, cr.p.z]);
      }
      let speed = cr.state === "hunt" ? 4.3 : 1.2;
      if (cr.scuttle && cr.state === "roam") {
        const look = new THREE.Vector3(); this.camera.getWorldDirection(look);
        const seen = look.dot(cr.p.clone().setY(cr.p.y + 1).sub(cam).normalize()) > 0.8;
        speed = seen ? 7 : 1.4;
        if (seen) { const away = cr.p.clone().sub(cam).setY(0).normalize(); cr.goal.set(cr.p.x - away.z * 8 + away.x * 4, cr.p.y, cr.p.z + away.x * 8 + away.z * 4); }
        else if (d > 14) cr.goal.set(p.x + Math.sin(this.yaw) * 9, p.y, p.z + Math.cos(this.yaw) * 9);
      }
      const dx = cr.goal.x - cr.p.x, dz = cr.goal.z - cr.p.z, L = Math.hypot(dx, dz);
      let went = 0;
      if (L > 0.5) {
        const nx = cr.p.x + (dx / L) * speed * dt, nz = cr.p.z + (dz / L) * speed * dt, g = w.probe(nx, cr.p.y + 1.3, nz, -1, 3, 0.25);
        if (g !== null) { cr.p.set(nx, g, nz); cr.yaw = Math.atan2(dx, dz); went = Math.min(1, speed / 3); } else cr.t = 0;
      }
      cr.c.g.position.copy(cr.p); cr.c.g.rotation.y = cr.yaw; cr.c.animate(t, went);
      if (d < 2 && cr.state === "hunt") { this.hurt(0.4, "Four arms. It finds you by touch."); cr.state = "roam"; cr.t = 5; cr.goal.copy(cr.home); }
    }

    if (this.tar) {
      const tr = this.tar, d = Math.hypot(p.x - tr.p.x, p.z - tr.p.z);
      if (d < 30) {
        if (Math.random() < dt * 5) { this.sound?.bubble([tr.p.x + (Math.random() - 0.5) * 3, tr.p.y, tr.p.z + (Math.random() - 0.5) * 3]); this.addDrop(tr.p.x + (Math.random() - 0.5) * 3.4, tr.p.y + 0.05, tr.p.z + (Math.random() - 0.5) * 3.4, -0.9, tr.p.y); }
        if (d < 9) this.note("Black tar, steaming and slowly bubbling. Keep your distance.");
        if (d < 4.6) this.alert("Hands are rising out of the tar. BACK AWAY.", 1);
        tr.hands.update(dt, t, d < 4.6 ? 1 : 0, cam);
        if (d < 2.3) { tr.grab += dt; if (tr.grab > 1.1) { tr.grab = 0; this.say("Tar-covered hands drag you under.", 4); this.leave(tr.to); } } else tr.grab = 0;
      } else tr.hands.update(dt, t, 0, cam);
    }
    for (const m of this.moths) {
      const d = m.g.position.distanceTo(cam);
      m.g.visible = d < 70;
      if (!m.g.visible) continue;
      m.angry = Math.max(0, m.angry - dt);
      const goal = m.angry > 0 ? cam.clone() : m.home.clone().add(new THREE.Vector3(Math.sin(t * 0.4 + m.ph) * 5, Math.sin(t + m.ph) * 1.2, Math.cos(t * 0.3 + m.ph * 2) * 4));
      const before = m.g.position.clone();
      m.g.position.lerp(goal, Math.min(1, dt * (m.angry > 0 ? 0.9 : 0.6)));
      if (w.field(m.g.position.x, m.g.position.y, m.g.position.z) < 0.3) m.g.position.copy(before);
      m.g.rotation.y = Math.atan2(goal.x - before.x, goal.z - before.z);
      m.wings.forEach((wg, i) => (wg.rotation.z = (i ? 1 : -1) * Math.sin(t * 16 + m.ph) * 0.8));
      if (d < 14 && Math.random() < dt * 0.6) this.sound?.moth([m.g.position.x, m.g.position.y, m.g.position.z]);
      if (d < 0.9 && m.angry > 0) { m.angry = 0; this.hurt(0.18, "A deathmoth batters your face. She is guarding something."); }
    }
    if (this.rats) {
      const near = Math.hypot(p.x - N.rott.x, p.z - N.rott.z) < 130;
      this.rats.visible = near;
      if (near) {
        this.ratData.forEach((r, i) => {
          r.a += Math.sin(t * 0.7 + i) * dt * 2;
          if (Math.sin(t * 0.5 + i * 3) > 0) {
            const nx = r.x + Math.sin(r.a) * dt * 2, nz = r.z + Math.cos(r.a) * dt * 2, y = w.probe(nx, r.y - 1, nz, 1, 3, 0.3);
            if (y !== null) { r.x = nx; r.z = nz; r.y = y; } else r.a += 2.5;
          }
          dummy.position.set(r.x, r.y - 0.02, r.z); dummy.quaternion.identity(); dummy.rotation.set(Math.PI, r.a + Math.PI, 0); dummy.scale.setScalar(r.s * (Math.sin(t * 0.23 + i) > 0.9 ? 1.25 : 1)); dummy.updateMatrix();
          this.rats!.setMatrixAt(i, dummy.matrix);
          if (Math.random() < dt * 0.01) this.addDrop(r.x, r.y - 0.4, r.z, 0, w.probe(r.x, r.y - 1, r.z, -1, 70, 1) ?? r.y - 40);
        });
        this.rats.instanceMatrix.needsUpdate = true;
      }
    }
    this.fishes.forEach((f) => {
      const near = Math.hypot(p.x - N.lane12.x, p.z - N.lane12.z) < 70;
      f.mesh.visible = near;
      if (!near) return;
      f.list.forEach((o, i) => {
        o.t = (o.t + o.sp * dt * (1 + Math.sin(t * 2 + i)) ) % 1;
        const e = w.edges[o.e], tt = 4 / e.len + o.t * (1 - 8 / e.len);
        const d = tt * e.len; let k = 1; while (k < e.pts.length - 1 && e.cum[k] < d) k++;
        const a = e.pts[k - 1], b = e.pts[k], u = (d - e.cum[k - 1]) / (e.cum[k] - e.cum[k - 1] || 1), dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, side = (e.w / 2) * 0.45 + o.side + Math.sin(t * 3 + i) * 0.06;
        dummy.position.set(lerp(a[0], b[0], u) - (dz / L) * side, lerp(a[1], b[1], u) - 0.45 + o.y, lerp(a[2], b[2], u) + (dx / L) * side);
        dummy.quaternion.identity(); dummy.rotation.set(0, Math.atan2(dx, dz) + Math.sin(t * 9 + i) * 0.15, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
        f.mesh.setMatrixAt(i, dummy.matrix);
      });
      f.mesh.instanceMatrix.needsUpdate = true;
    });
    this.guides.update(dt, t, cam, (x, z) => w.floorAt(x, z, p.y + 1.5, 10));
  }
  private spiderAt: [number, number, number] | null = null;

  private addDrop(x: number, y: number, z: number, v: number, floor: number) { if (this.dropData.length < 160) this.dropData.push({ x, y, z, v, floor }); }

  private hazards(dt: number) {
    const w = this.world, p = this.pos;
    const c: Collider | null = w.colliderAt(p.x, p.z, p.y + 0.1, p.y + 1.4, 0.75);
    if (c?.sharp && c.y1 - p.y > 0.2) {
      const gap = Math.hypot(p.x - c.x, p.z - c.z) - c.r;
      if (gap < 0.75) this.note("Needle-sharp stone at knee height. Go carefully.", 2.5);
      if (gap < 0.34 && this.time > this.spikeT) { this.spikeT = this.time + 2.5; this.hurt(0.08, "A spike opens your shin."); this.sound?.grunt([p.x, p.y + 1.5, p.z]); }
    }
    for (const f of this.falling) {
      if (f.state === "float") {
        f.mesh.rotation.y += dt * 0.03;
        if (f.size < 1 && Math.hypot(p.x - f.p.x, p.z - f.p.z) < f.size + 0.7 && f.p.y - p.y < 3) { f.state = "warn"; f.t = 0; this.sound?.creak([f.p.x, f.p.y, f.p.z]); this.alert("The floating rock shudders — MOVE!", 2); }
      } else if (f.state === "warn") { f.t += dt; f.mesh.rotation.z = Math.sin(f.t * 40) * 0.05; if (f.t > 1.3) f.state = "fall"; }
      else if (f.state === "fall") {
        f.v += 17 * dt; f.p.y -= f.v * dt;
        const floor = w.floorAt(f.p.x, f.p.z, f.p.y + 0.5);
        if (Math.hypot(p.x - f.p.x, p.z - f.p.z) < f.size + 0.3 && f.p.y - p.y < 1.9 && f.p.y > p.y) this.hurt(0.5, "The rock comes down on you.");
        if (f.p.y - f.size * 0.45 <= floor) { f.p.y = floor + f.size * 0.4; f.state = "down"; this.sound?.rock([f.p.x, f.p.y, f.p.z], 3); this.rumbleShake = Math.max(this.rumbleShake, 0.8); w.addColliders("rock" + this.falling.indexOf(f), [{ x: f.p.x, z: f.p.z, y0: floor - 0.5, y1: f.p.y + f.size * 0.6, r: f.size * 0.7 }]); }
      }
    }
  }
  private spikeT = 0;
  private snapFog = true;

  private ambience(dt: number) {
    const w = this.world, p = this.camera.position, pal = w.areaAt(this.pos.x, this.pos.z).pal;
    const fog = this.shared.uFog.value as THREE.Color, t = PALETTE[pal].fog.map((v) => v * DARK.fog), k = this.snapFog ? 1 : Math.min(1, dt * 1.2);
    this.snapFog = false;
    fog.r += (t[0] - fog.r) * k; fog.g += (t[1] - fog.g) * k; fog.b += (t[2] - fog.b) * k;
    const tone = (v: number) => Math.pow(v / (1 + v * 0.42), 1 / 2.2);
    this.renderer.setClearColor(new THREE.Color().setRGB(tone(fog.r), tone(fog.g), tone(fog.b), THREE.SRGBColorSpace), 1);
    this.shared.uFogD.value = lerp(this.shared.uFogD.value as number, this.zoneKind === "movile" ? 0.026 : this.zoneKind === "hive" ? 0.03 : this.zoneKind === "rottnest" || this.zoneKind === "handy" ? 0.022 : 0.026, k);
    for (const m of this.dynMats) { const a = PALETTE[pal].amb; (m.uniforms.uAmb.value as THREE.Vector3).set(a[0] * DARK.amb, a[1] * DARK.amb, a[2] * DARK.amb); if (this.flash > 0.02) (m.uniforms.uAmb.value as THREE.Vector3).addScalar(this.flash * 0.6); }
    const attr = this.particles.geometry.getAttribute("position") as THREE.BufferAttribute, a = attr.array as Float32Array;
    const g = w.gravityAt(this.pos.x, this.pos.z), rise = g < 17 ? 0.25 : g > 17 ? -0.4 : this.zoneKind === "handy" ? -5 : 0;
    for (let i = 0; i < a.length; i += 3) {
      a[i] += (this.partVel[i] + (this.zoneKind === "handy" ? 0.8 : 0)) * dt; a[i + 1] += (this.partVel[i + 1] + rise) * dt; a[i + 2] += this.partVel[i + 2] * dt;
      if (a[i] - p.x > 9) a[i] -= 18; else if (p.x - a[i] > 9) a[i] += 18;
      if (a[i + 1] - p.y > 6) a[i + 1] -= 10; else if (p.y - a[i + 1] > 4) a[i + 1] += 10;
      if (a[i + 2] - p.z > 9) a[i + 2] -= 18; else if (p.z - a[i + 2] > 9) a[i + 2] += 18;
    }
    attr.needsUpdate = true;
    (this.particles.material as THREE.PointsMaterial).size = this.zoneKind === "handy" ? 0.05 : 0.028;
    if (Math.random() < dt * 14) {
      const near = [...this.chunks.values()].filter((c) => c.drips?.length && c.mesh?.geometry.boundingSphere && c.mesh.geometry.boundingSphere.center.distanceTo(p) < 24);
      const c = near[Math.floor(Math.random() * near.length)];
      if (c?.drips) { const i = Math.floor(Math.random() * (c.drips.length / 3)) * 3; const x = c.drips[i], y = c.drips[i + 1], z = c.drips[i + 2]; const fl = w.probe(x, y - 0.2, z, -1, 40, 0.6); if (fl !== null) this.addDrop(x, y, z, 0, Math.max(fl, w.waterAt(x, z) ?? -99)); }
    }
    const da = this.drops.geometry.getAttribute("position") as THREE.BufferAttribute;
    let n = 0;
    for (let i = this.dropData.length - 1; i >= 0; i--) {
      const d = this.dropData[i];
      d.v += w.gravityAt(d.x, d.z) * 0.6 * dt; d.y -= d.v * dt;
      if (d.v > 0 && d.y <= d.floor) {
        if (Math.hypot(d.x - p.x, d.z - p.z) < 16 && d.v > 1) { this.sound?.drip([d.x, d.floor, d.z], 0.8); for (let q = 0; q < 3; q++) this.addDrop(d.x + (Math.random() - 0.5) * 0.15, d.floor + 0.02, d.z + (Math.random() - 0.5) * 0.15, -0.8 - Math.random(), d.floor - 0.05); }
        this.dropData.splice(i, 1);
      }
    }
    for (const d of this.dropData) if (n < 160) da.setXYZ(n++, d.x, d.y, d.z);
    this.drops.geometry.setDrawRange(0, n); da.needsUpdate = true;
    const hd = w.N.handy, inHandy = Math.hypot(this.pos.x - hd.x, this.pos.z - hd.z) < 75;
    for (const s of this.aurora) s.visible = Math.hypot(this.pos.x - hd.x, this.pos.z - hd.z) < 72;
    this.flash = Math.max(0, this.flash - dt * 3);
    if (this.bolt) this.bolt.visible = this.flash > 0.35;
    if (inHandy && (this.boltT -= dt) <= 0) {
      this.boltT = 14 + Math.random() * 22; this.flash = 1;
      this.bolt!.position.set(hd.x + (Math.random() - 0.5) * 70, hd.y + 4, hd.z + (Math.random() - 0.5) * 60);
      if (this.figureShown === 0 && this.zoneKind === "handy") { this.figureShown = 1; this.figure!.visible = true; this.yawHintToFigure(); }
      else if (this.figureShown === 1) { this.figureShown = 2; this.figure!.visible = false; }
      const at: [number, number, number] = [this.bolt!.position.x, hd.y + 20, this.bolt!.position.z];
      window.setTimeout(() => !this.disposed && this.sound?.rock(at, 5), 400 + Math.random() * 900);
    }
    (this.scene.background as THREE.Color | null)?.setScalar(0);
    this.sound?.set("rain", inHandy ? 0.07 : 0);
    this.sound?.set("air", 0.04 + this.roomSize * 0.05);
    let wx = 0, wz = 0, wy = 0, wd = 1e9;
    for (const l of w.lakes) { const d = Math.hypot(this.pos.x - l.x, this.pos.z - l.z) - l.rx; if (d < wd) { wd = d; wx = l.x; wz = l.z; wy = l.level; } }
    if (this.passage === "lane") { wd = 0; wx = this.pos.x + 1.5; wz = this.pos.z; wy = this.pos.y; }
    this.sound?.set("water", wd < 26 ? (this.passage === "lane" ? 0.12 : 0.035) : 0, [wx, wy, wz]);
    if (this.rumbleShake > 0) this.rumbleShake = Math.max(0, this.rumbleShake - dt);
  }
  private yawHintToFigure() { this.say("Lightning. For a moment the whole forest of arms stands white — and someone among them.", 5); }

  private cameraSet() {
    const bob = Math.sin(this.bob) * 0.025, sh = this.rumbleShake > 0 ? Math.min(1, this.rumbleShake) : 0;
    this.camera.position.set(this.pos.x, this.pos.y + this.eye - this.dip + bob + this.jump.y, this.pos.z);
    this.keepCameraInAir();
    this.camera.rotation.set(this.pitch + (Math.random() - 0.5) * sh * 0.012, this.yaw + (Math.random() - 0.5) * sh * 0.008, this.roll);
    this.camera.updateMatrixWorld();
  }

  private render() {
    const cam = this.camera, torchOn = this.torchOn && this.charge > 0;
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const great = this.greatCaverns(), gv = this.shared.uGlow.value as THREE.Vector4[];
    gv.forEach((u, i) => { const n = great[i]; u.set(n?.x ?? 0, n?.y ?? 0, n?.z ?? 0, n ? Math.max(n.rx, n.rz) : 0); });
    const tp = (this.shared.uTorchPos.value as THREE.Vector3).copy(cam.position).addScaledVector(right, 0.32).addScaledVector(up, -0.28);
    if (this.world.field(tp.x, tp.y, tp.z) < 0.05) tp.copy(cam.position);
    (this.shared.uTorchDir.value as THREE.Vector3).copy(dir);
    const flick = this.charge < 0.16 && Math.random() < 0.09 ? 0.25 : 1;
    this.shared.uTorch.value = torchOn ? (0.55 + 0.45 * smooth(0, 0.3, this.charge)) * flick : 0;
    applyZoom(cam);
    const shadows = !isLow() && torchOn;
    this.shared.uShadowOn.value = 0;
    if (shadows) {
      if (!this.shadowRT) { this.shadowRT = new THREE.WebGLRenderTarget(768, 768, { depthTexture: new THREE.DepthTexture(768, 768) }); }
      this.shadowCam.position.copy(tp); this.shadowCam.quaternion.copy(cam.quaternion); this.shadowCam.updateMatrixWorld();
      this.shared.uShadow.value = null;
      this.scene.overrideMaterial = this.depthMat;
      this.depthMat.side = THREE.DoubleSide;
      const clear = this.renderer.getClearColor(new THREE.Color());
      this.renderer.setRenderTarget(this.shadowRT); this.renderer.clear(); this.renderer.render(this.scene, this.shadowCam); this.renderer.setRenderTarget(null);
      this.renderer.setClearColor(clear, 1);
      this.scene.overrideMaterial = null;
      this.shared.uShadow.value = this.shadowRT.depthTexture;
      (this.shared.uShadowMat.value as THREE.Matrix4).multiplyMatrices(this.shadowCam.projectionMatrix, this.shadowCam.matrixWorldInverse);
      this.shared.uShadowOn.value = 1;
    }
    let best: Water | null = null, bd = 80;
    for (const wt of this.waters) if (wt.mirror && !isLow()) { const d = Math.hypot(wt.lake.x - cam.position.x, wt.lake.z - cam.position.z); if (d < bd) { bd = d; best = wt; } }
    for (const wt of this.waters) { if (wt.mirror) wt.mirror.visible = wt === best; wt.flat.visible = wt !== best; }
    this.renderer.render(this.scene, cam);
  }

  private hud(): HudState {
    const w = this.world?.waterAt(this.pos.x, this.pos.z) ?? null;
    const depth = Math.max(0, w === null ? 0 : w - this.pos.y);
    const show = depth > 0.15 || this.air < 0.95 || this.warnT > 0 || this.bannerT > 0 || this.cold > 0.3;
    return {
      msg: this.msgT > 0 ? this.msg : "", prompt: this.world && !this.dead ? this.interact(true) : "", stamina: this.stamina, sanity: this.sanity, torch: this.charge, items: hudItems(this.inv),
      water: show ? { depth: depth > 0.15 ? depth.toFixed(1) + " m" : "", zone: this.sector, breath: this.air, timer: this.cold > 0.3 ? `Cold ${Math.round(this.cold * 100)}%` : "", warn: this.warnT > 0 ? this.warn : this.health < 0.45 ? "Badly hurt" : "", banner: this.bannerT > 0 ? this.banner : "" } : undefined,
      dev: this.devMode, sector: this.sector, dead: this.dead,
      status: `HP ${Math.round(this.health * 100)} · cold ${Math.round(this.cold * 100)} · air ${Math.round(this.air * 100)} · g ${this.world?.gravityAt(this.pos.x, this.pos.z)}\nside cave: ${SIDE_CAVES[this.devSel][1]}\ncalls ${this.renderer.info.render.calls} · tris ${(this.renderer.info.render.triangles / 1000) | 0}k · queue ${this.queue.length}`,
    };
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.frame(dt);
  };
  frame(dt: number) {
    if (this.lastPlan.distanceToSquared(new THREE.Vector3(this.pos.x, this.pos.y, this.pos.z)) > 16 || Math.abs(Math.atan2(Math.sin(this.yaw - this.lastYaw), Math.cos(this.yaw - this.lastYaw))) > 1.2) this.plan();
    this.rush(12, 4);
    this.pump(5);
    if (!this.paused) {
      this.update(dt);
      this.msgT -= dt; this.warnT -= dt; this.bannerT -= dt;
      this.shared.uTime.value = (this.shared.uTime.value as number) + dt;
      this.cameraSet();
      this.ambience(dt);
      const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
      this.sound?.listen(this.camera.position.x, this.camera.position.y, this.camera.position.z, dir.x, dir.y, dir.z);
      const people: [number, number, number][] = this.world.props.filter((p) => p.t === "guard" && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 22).map((p) => [p.x, p.y + 1.5, p.z]);
      const fire = this.world.props.find((p) => p.t === "campfire" && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 20);
      this.sound?.tickAmbient(dt, [this.pos.x, this.pos.y + 1.6, this.pos.z], { people, fire: fire ? [fire.x, fire.y + 0.4, fire.z] : null, drips: this.zoneKind === "entrance" || this.zoneKind === "mirror" || this.zoneKind === "handy", spiders: this.spiderAt, cold: this.cold, tired: this.tired, far: !people.length });
      if ((this.hudT -= dt) <= 0) { this.hudT = 0.1; this.cb.onHud(this.hud()); }
    } else this.cameraSet();
    this.render();
  }

  dispose() {
    this.untune();
    this.disposed = true; this.cavers?.dispose(); cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown); window.removeEventListener("keyup", this.onKeyUp); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.onResize);
    document.removeEventListener("pointerlockchange", this.onLockChange); document.removeEventListener("mousemove", this.onMouse); document.removeEventListener("visibilitychange", this.onBlur);
    this.renderer.domElement.removeEventListener("mousedown", this.onClick);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    for (const s of this.workers) s.w.terminate();
    this.workers = [];
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mt of mats) { const map = (mt as THREE.MeshBasicMaterial).map; map?.dispose(); mt.dispose(); }
    });
    for (const d of this.ownGeos) d.dispose();
    for (const parts of this.itemGeos.values()) for (const p of parts) p.g.dispose();
    for (const w of this.waters) w.mirror?.dispose();
    this.flyer?.dispose(); this.male?.dispose(); this.female?.dispose(); this.distant?.dispose(); this.guides?.dispose(); this.tar?.hands.dispose();
    for (const c of this.crawlers) c.c.dispose();
    this.shadowRT?.dispose(); this.depthMat.dispose();
    this.tex?.rock.dispose(); this.tex?.glow.dispose(); this.tex?.soft.dispose();
    this.sound?.dispose(); this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
