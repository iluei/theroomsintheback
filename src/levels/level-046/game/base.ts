// M.E.G. Base "Desert Rose": nomad-dressed staff and guards, the spring and its pumps, supplies, the roofed research room,
// the PA, the expedition team, and the bucket line that keeps Sand Spirits out during storms.
// Everything is laid out in the temple's local frame, so it follows the temple's rotation and mirroring.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import logoUrl from "../../../ui/meg-logo.png";
import { Tr, BASE_SOLIDS, SPRING, SPRING_R, PA_AT, TOWER, type RuinPlan } from "./ruins";
export { SPRING_R };
import type { World } from "./world";
import type { Shared } from "./visuals";

type P2 = [number, number];
type C = [number, number, number];
export const PA_RANGE = 60;

function paint(g: THREE.BufferGeometry, c: C) {
  const col = new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  g.deleteAttribute("uv");
  return g;
}
class Kit {
  list: THREE.BufferGeometry[] = [];
  private put(g: THREE.BufferGeometry, x: number, y: number, z: number, c: C, rx = 0, ry = 0, rz = 0) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); g.translate(x, y, z);
    this.list.push(paint(g.index ? g.toNonIndexed() : g, c));
  }
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, c: C, ry = 0, rx = 0, rz = 0) { this.put(new THREE.BoxGeometry(sx, sy, sz), x, y, z, c, rx, ry, rz); }
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, c: C, seg = 10, rx = 0, rz = 0, open = false) { this.put(new THREE.CylinderGeometry(r1, r0, h, seg, 1, open), x, y, z, c, rx, 0, rz); }
  ball(x: number, y: number, z: number, r: number, c: C, sx = 1, sy = 1, sz = 1) { const g = new THREE.SphereGeometry(r, 8, 6); g.scale(sx, sy, sz); this.put(g, x, y, z, c); }
  ring(x: number, y: number, z: number, r: number, t: number, c: C, rx = Math.PI / 2) { this.put(new THREE.TorusGeometry(r, t, 4, 12), x, y, z, c, rx); }
  rock(x: number, y: number, z: number, r: number, c: C, ry: number, sy = 0.7) { const g = new THREE.DodecahedronGeometry(r, 0); g.scale(1.25, sy, 0.9); this.put(g, x, y, z, c, 0, ry, 0); }
  leaf(a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, c: C) { const g = new THREE.BufferGeometry().setFromPoints([a, b, d, a, d, b]); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(12), 2)); g.computeVertexNormals(); this.put(g, 0, 0, 0, c); }
  tube(a: THREE.Vector3, b: THREE.Vector3, r: number, c: C) {
    const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    this.put(g, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, c);
    this.ball(b.x, b.y, b.z, r * 1.25, c);
  }
  mesh(mat: THREE.Material) {
    const g = mergeGeometries(this.list)!; this.list.forEach((q) => q.dispose()); this.list = [];
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true;
    return m;
  }
}

interface Look { robe: C; wrap: C; scarf: C; trim: C; guard?: boolean }
const CIV: Look[] = [
  { robe: [0.78, 0.68, 0.5], wrap: [0.9, 0.86, 0.74], scarf: [0.56, 0.2, 0.14], trim: [0.36, 0.22, 0.12] },
  { robe: [0.2, 0.26, 0.42], wrap: [0.14, 0.2, 0.36], scarf: [0.24, 0.34, 0.55], trim: [0.7, 0.52, 0.24] },
  { robe: [0.55, 0.36, 0.24], wrap: [0.8, 0.62, 0.38], scarf: [0.78, 0.72, 0.6], trim: [0.24, 0.16, 0.1] },
  { robe: [0.4, 0.42, 0.28], wrap: [0.72, 0.68, 0.52], scarf: [0.44, 0.3, 0.18], trim: [0.66, 0.5, 0.26] },
  { robe: [0.86, 0.82, 0.72], wrap: [0.6, 0.22, 0.16], scarf: [0.88, 0.84, 0.74], trim: [0.3, 0.3, 0.32] },
  { robe: [0.44, 0.2, 0.2], wrap: [0.2, 0.16, 0.16], scarf: [0.8, 0.58, 0.28], trim: [0.72, 0.6, 0.4] },
];
const GUARD: Look = { robe: [0.6, 0.5, 0.33], wrap: [0.24, 0.25, 0.22], scarf: [0.32, 0.34, 0.24], trim: [0.2, 0.14, 0.09], guard: true };
const SKIN: C[] = [[0.78, 0.57, 0.42], [0.6, 0.41, 0.28], [0.44, 0.29, 0.2], [0.86, 0.66, 0.52]];

interface Body { root: THREE.Group; legs: THREE.Group[]; arms: THREE.Group[]; torso: THREE.Group; bucket: THREE.Group; water: THREE.Mesh; pistol: THREE.Object3D | null; lap: THREE.Object3D }
function makeBody(look: Look, skin: C, mat: THREE.Material): Body {
  const root = new THREE.Group(), torso = new THREE.Group(), k = new Kit(), dark = (c: C, f = 0.72): C => [c[0] * f, c[1] * f, c[2] * f];
  const boot: C = [0.24, 0.16, 0.1];
  const legs = [-1, 1].map((s) => {
    k.cyl(0, -0.22, 0, 0.085, 0.1, 0.46, dark(look.robe, 0.6)); k.cyl(0, -0.62, 0, 0.065, 0.085, 0.36, dark(look.robe, 0.55));
    k.cyl(0, -0.76, 0, 0.085, 0.08, 0.2, boot); k.ball(0, -0.855, 0.05, 0.085, boot, 1, 0.65, 1.6); k.box(0, -0.9, 0.05, 0.16, 0.03, 0.29, dark(boot));
    for (const y of [-0.7, -0.78]) k.ring(0, y, 0, 0.084, 0.009, look.trim);
    const g = new THREE.Group(); g.add(k.mesh(mat)); g.position.set(s * 0.11, 0.92, 0); root.add(g); return g;
  });
  k.cyl(0, 0.76, 0, 0.31, 0.2, 0.56, look.robe, 14, 0, 0, true);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; k.box(Math.sin(a) * 0.255, 0.74, Math.cos(a) * 0.255, 0.035, 0.52, 0.02, dark(look.robe, i % 2 ? 0.86 : 1.08), a, -0.19); }
  k.ring(0, 0.49, 0, 0.308, 0.014, look.trim);
  k.cyl(0, 1.2, 0, 0.2, 0.23, 0.36, look.robe, 14); k.ball(0, 1.37, 0, 0.23, look.robe, 1.05, 0.5, 0.72);
  for (const s of [-1, 1]) k.box(s * 0.13, 1.2, 0.175, 0.11, 0.38, 0.05, dark(look.trim, 1.15), 0, -0.08);
  k.cyl(0, 1.02, 0, 0.215, 0.215, 0.1, look.scarf, 14); k.box(0.1, 0.88, 0.235, 0.09, 0.24, 0.025, look.scarf, 0.15, -0.14);
  k.box(-0.24, 0.93, 0.02, 0.1, 0.17, 0.19, look.trim); k.box(-0.3, 0.96, 0.02, 0.012, 0.03, 0.05, [0.75, 0.62, 0.3]);
  k.tube(new THREE.Vector3(-0.22, 0.99, 0.13), new THREE.Vector3(0.14, 1.42, 0.14), 0.014, dark(look.trim));
  k.ball(0.22, 0.9, -0.08, 0.085, [0.4, 0.27, 0.15], 0.8, 1.3, 0.7); k.cyl(0.22, 1.03, -0.08, 0.022, 0.022, 0.06, [0.2, 0.14, 0.09]);
  if (look.guard) {
    for (let i = 0; i < 9; i++) k.cyl(-0.15 + i * 0.037, 1.36 - i * 0.04, 0.215, 0.012, 0.009, 0.055, [0.72, 0.56, 0.26], 6, 0, -0.7);
    k.box(0.25, 0.9, 0.07, 0.07, 0.17, 0.11, [0.16, 0.11, 0.07]);
  }
  k.cyl(0, 1.45, 0, 0.06, 0.06, 0.09, skin); k.ball(0, 1.58, 0, 0.125, skin, 0.92, 1.1, 0.95);
  for (const s of [-1, 1]) { k.ball(s * 0.043, 1.6, 0.112, 0.017, [0.95, 0.94, 0.9]); k.ball(s * 0.043, 1.6, 0.126, 0.009, [0.1, 0.07, 0.05]); k.box(s * 0.045, 1.628, 0.118, 0.052, 0.011, 0.018, [0.16, 0.1, 0.06], 0, 0, s * -0.12); }
  k.cyl(0, 1.565, 0.128, 0.022, 0.012, 0.055, dark(skin, 0.93), 6, -0.2);
  k.ball(0, 1.665, -0.018, 0.145, look.wrap, 1.04, 0.72, 1.06);
  k.ring(0, 1.665, -0.01, 0.146, 0.014, look.trim); k.ring(0, 1.695, -0.014, 0.135, 0.012, dark(look.trim));
  for (const s of [-1, 0, 1]) k.box(s * 0.095, 1.52, -0.135 + Math.abs(s) * 0.035, 0.1, 0.34, 0.022, dark(look.wrap, s ? 0.9 : 1), s * -0.5, 0.1);
  for (const s of [-1, 1]) k.box(s * 0.133, 1.56, -0.02, 0.022, 0.24, 0.13, look.wrap, 0, 0, s * 0.08);
  k.cyl(0, 1.525, 0.006, 0.108, 0.13, 0.085, look.scarf, 14, 0, 0, true); k.ring(0, 1.47, 0, 0.108, 0.036, look.scarf); k.ring(0, 1.445, 0.012, 0.13, 0.03, dark(look.scarf, 0.85));
  k.box(0.1, 1.27, 0.2, 0.11, 0.34, 0.03, look.scarf, 0.3, -0.12, 0.12);
  for (let i = 0; i < 4; i++) k.box(0.062 + i * 0.027, 1.08, 0.222, 0.012, 0.07, 0.012, look.trim);
  for (const s of [-1, 1]) { k.ring(s * 0.048, 1.685, 0.133, 0.029, 0.01, [0.2, 0.18, 0.16], -0.25); k.ball(s * 0.048, 1.685, 0.131, 0.026, [0.35, 0.55, 0.6], 1, 1, 0.3); }
  torso.add(k.mesh(mat)); root.add(torso);
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  for (const sd of [-1, 1]) {
    const hip = at(sd * 0.11, 0.6, 0), knee = at(sd * 0.36, 0.55, 0.27), foot = at(-sd * 0.13, 0.52 + sd * 0.015, 0.36 + sd * 0.05);
    k.tube(hip, knee, 0.095, dark(look.robe, 0.8)); k.tube(knee, foot, 0.07, dark(look.robe, 0.6));
    k.ball(foot.x, foot.y, foot.z, 0.08, boot, 1.5, 0.7, 1);
  }
  const lap = k.mesh(mat); lap.visible = false; root.add(lap);
  const bucket = new THREE.Group();
  let water!: THREE.Mesh, pistol: THREE.Object3D | null = null;
  const arms = [-1, 1].map((s) => {
    k.ball(0, 0, 0, 0.085, look.robe); k.cyl(0, -0.15, 0, 0.055, 0.075, 0.3, look.robe); k.cyl(0, -0.4, 0.02, 0.052, 0.06, 0.24, look.robe, 10, -0.14);
    k.ring(0, -0.5, 0.033, 0.052, 0.013, look.trim); k.ball(0, -0.56, 0.04, 0.046, skin, 0.85, 1.15, 0.9); k.cyl(-s * 0.036, -0.55, 0.065, 0.013, 0.01, 0.05, skin, 6, 0.5);
    const g = new THREE.Group(); g.add(k.mesh(mat)); g.position.set(s * 0.27, 1.34, 0); g.rotation.z = s * 0.09; torso.add(g); return g;
  });
  k.cyl(0, -0.19, 0, 0.11, 0.15, 0.26, [0.48, 0.5, 0.52], 14, 0, 0, true); k.cyl(0, -0.32, 0, 0.11, 0.11, 0.015, [0.4, 0.42, 0.44], 14);
  for (const y of [-0.29, -0.07]) k.ring(0, y, 0, y < -0.2 ? 0.114 : 0.148, 0.01, [0.3, 0.3, 0.32]);
  const h = new THREE.TorusGeometry(0.148, 0.007, 5, 16, Math.PI); h.translate(0, -0.07, 0); k.list.push(paint(h.toNonIndexed(), [0.22, 0.2, 0.18]));
  h.dispose();
  bucket.add(k.mesh(mat));
  k.cyl(0, -0.1, 0, 0.136, 0.14, 0.012, [0.35, 0.62, 0.72], 14); water = k.mesh(mat); bucket.add(water);
  bucket.position.set(0, -0.55, 0.05); arms[1].add(bucket); bucket.visible = false;
  if (look.guard) {
    const metal: C = [0.13, 0.13, 0.15];
    k.box(0, -0.57, 0.11, 0.04, 0.05, 0.17, metal); k.box(0, -0.615, 0.055, 0.035, 0.09, 0.045, [0.26, 0.17, 0.1], 0, 0.25); k.cyl(0, -0.565, 0.21, 0.012, 0.012, 0.04, metal, 8, Math.PI / 2);
    k.box(0, -0.54, 0.18, 0.008, 0.012, 0.012, metal); k.ring(0, -0.605, 0.095, 0.022, 0.005, metal, 0);
    pistol = k.mesh(mat); arms[1].add(pistol);
  }
  return { root, legs, arms, torso, bucket, water, pistol, lap };
}

const NODES: Record<string, P2> = {
  w: [-17, 3], a: [-10, 3.5], b: [-3.5, 3.8], c: [3.5, 3.8], d: [10, 3.5], e: [17, 3.8],
  f: [-9.5, 8.8], g: [-3, 9.8], h: [3, 9.8], i: [9.5, 8.8],
  s: [0, 12.6], sg: [0, 14.3], so: [0, 19], so2: [3, 34],
  eg: [20.3, 4], eo: [24, 4], sp: [26, 3.4],
  hall: [0, 1.8], door: [0, -2.4], lab: [0, -6.4], lw: [-4.8, -8.7], le: [4.8, -8.6],
  tw: [-16.8, -5], sw: [-17.6, -8], te: [12.8, -5],
};
const EDGES = ["w-a", "a-b", "b-c", "c-d", "d-e", "a-f", "b-g", "c-h", "d-i", "f-g", "h-i", "g-s", "h-s", "s-sg", "sg-so", "so-so2", "e-eg", "eg-eo", "eo-sp", "b-hall", "c-hall", "hall-door", "door-lab", "lab-lw", "lab-le", "w-tw", "tw-sw", "d-te"];
const LINKS: Record<string, string[]> = {};
for (const e of EDGES) { const [a, b] = e.split("-"); (LINKS[a] ??= []).push(b); (LINKS[b] ??= []).push(a); }
function route(from: string, to: string): string[] {
  const prev: Record<string, string> = { [from]: "" }, q = [from];
  while (q.length) { const n = q.shift()!; for (const m of LINKS[n] ?? []) if (!(m in prev)) { prev[m] = n; q.push(m); } }
  const out: string[] = [];
  for (let n = to; n && n !== from; n = prev[n]) out.unshift(n);
  return out;
}
const HOMES = ["w", "a", "b", "c", "d", "f", "g", "h", "i", "lw", "le", "sp", "e", "tw", "te", "s"];

const CHAT = ["Pump two is coughing again.", "Count the water barrels before dusk.", "The scrolls mention the Ancient Ones twice on this page.", "Who left sand in the keyboard?", "Scarf up, the wind is turning.", "Wanderer came through. Gave them water.", "Those crates go under cover.", "I copied that symbol wrong. Again.", "Keep the buckets full, always."];
const SAY_CIV = ["\"Welcome to Desert Rose. Drink first, talk after.\"", "\"We are about twenty here. Feels like fewer on storm days.\"", "\"The scrolls are in the roofed room. The machines too. Sand eats everything else.\"", "\"Liquid breaks a Sand Spirit. That is why every bucket stays full.\"", "\"The spring keeps us alive. The pumps keep the spring useful.\""];
const SAY_GUARD = ["\"Pistol is for other things. Spirits get the bucket.\"", "\"Storm comes, I holster this and grab water.\"", "\"Stay inside the walls if the sky turns brown.\""];
const PA_IDLE = ["Water ration check at the spring. Bring your own flask.", "Research team, the translation notes are due under the roof by nightfall.", "Lost: one blue scarf. Return it to the map table.", "Pump crew, pressure check on the east line.", "Reminder. All electronics stay under the roof."];

export interface BaseHost {
  splash(x: number, y: number, z: number): void;
  chatter(x: number, y: number, z: number, who: object, text: string): void;
  pa(text: string, dist: number, x: number, z: number): void;
  show(text: string, secs: number): boolean;
}
type Job = "civ" | "guard" | "team";
type EventId = "ration" | "shade" | "fire" | "stars";
const OPENING: Record<EventId, string> = {
  ration: "Midday water ration at the east trough. One bottle each.",
  shade: "The sun is at its worst. Get under the sails.",
  fire: "The cold is here. Everyone to the fire for the scroll reading.",
  stars: "Clear sky tonight. Star reading, everyone outside.",
};
interface Npc { stuck?: number; spot: P2 | null; body: Body; job: Job; x: number; z: number; node: string; path: string[]; wait: number; speed: number; yaw: number; phase: number; post: P2 | null; gate: 0 | 1; full: boolean; act: number; talk: number; off: P2 }
export interface Foe { x: number; z: number; rise: number; dying: number; claimed?: boolean; hit?: number }
const GATES: { posts: P2[]; fill: P2; spawn: P2; way: P2[] }[] = [
  { posts: [[-1, 14], [1, 14], [-2.4, 13.4], [2.2, 12.8], [0, 13]], fill: [3.4, 13.4], spawn: [0, 34], way: [[0, 19], [0, 14.9]] },
  { posts: [[20.6, 3.3], [20.6, 4.8], [19.6, 2.4], [19.4, 5.4], [19, 4]], fill: [19.4, 6.8], spawn: [36, 9], way: [[25, 5.5], [21.4, 4]] },
];

export class Base {
  readonly group = new THREE.Group();
  private tr: Tr;
  private npcs: Npc[] = [];
  private foes: Foe[] = [];
  private drops: { p: THREE.Vector3; v: THREE.Vector3; age: number }[] = [];
  private dropPos = new Float32Array(360 * 3);
  private dropGeo = new THREE.BufferGeometry();
  private own: { dispose(): void }[] = [];
  private flagTex: THREE.CanvasTexture;
  readonly flagMat: THREE.MeshStandardMaterial;
  private stormPhase: "calm" | "warn" | "storm" = "calm";
  private paT = 25; private teamT = 70; private teamState: "home" | "out" | "back" = "home"; private t = 0;
  private queued = ""; private queuedT = 0;
  private cx: number; private cz: number;
  private event: EventId | null = null; private eventT = 8; private turn = { day: 0, night: 0 }; private lastSky = ""; private served = false;
  private macs: THREE.Mesh[] = []; private macT = 4;
  private sails = new THREE.Group(); private meteors = new THREE.Group();

  constructor(private world: World, plan: RuinPlan, private shared: Shared, private host: BaseHost) {
    const s = plan.site;
    this.tr = new Tr(s.yaw, (s.seed & 1) === 1, s.x, s.z);
    this.cx = s.x; this.cz = s.z;
    const cv = document.createElement("canvas"); cv.width = 640; cv.height = 400;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#1d2a33"; g.fillRect(0, 0, 640, 400); g.fillStyle = "#b5892f"; g.fillRect(0, 0, 640, 26); g.fillRect(0, 374, 640, 26);
    this.flagTex = new THREE.CanvasTexture(cv); this.flagTex.colorSpace = THREE.SRGBColorSpace;
    const img = new Image();
    img.onload = () => { g.drawImage(img, 70, 76, 500, 248); this.flagTex.needsUpdate = true; };
    img.src = logoUrl;
    this.flagMat = new THREE.MeshStandardMaterial({ map: this.flagTex, roughness: 0.9, side: THREE.DoubleSide });
    this.flagMat.onBeforeCompile = shared.cloth.onBeforeCompile;
    this.own.push(this.flagTex, this.flagMat);
    this.buildSet();
    this.buildPeople();
    this.buildTower();
    this.dropGeo.setAttribute("position", new THREE.BufferAttribute(this.dropPos.fill(-999), 3));
    const dm = new THREE.PointsMaterial({ color: 0x9fdcf0, size: 0.09, transparent: true, opacity: 0.9, depthWrite: false });
    const pts = new THREE.Points(this.dropGeo, dm); pts.frustumCulled = false; this.group.add(pts);
    this.own.push(this.dropGeo, dm);
  }
  private w(p: P2): P2 { return this.tr.p(p[0], p[1]); }
  private y(x: number, z: number) { return this.world.height(x, z); }
  private v(lx: number, up: number, lz: number) { const [x, z] = this.tr.p(lx, lz); return new THREE.Vector3(x, this.y(x, z) + up, z); }
  private face(dx: number, dz: number) { const a = this.tr.p(0, 0), b = this.tr.p(dx, dz); return Math.atan2(b[0] - a[0], b[1] - a[1]); }

  private buildSet() {
    const k = new Kit(), glow = new Kit(), wet = new Kit();
    const wood: C = [0.46, 0.31, 0.17], woodD: C = [0.3, 0.2, 0.11], iron: C = [0.24, 0.24, 0.26], canvas: C = [0.8, 0.7, 0.5], red: C = [0.58, 0.2, 0.13], brass: C = [0.74, 0.58, 0.28];
    const box = (lx: number, up: number, lz: number, sx: number, sy: number, sz: number, c: C, yaw = 0, kit = k) => { const p = this.v(lx, up, lz); kit.box(p.x, p.y, p.z, sx, sy, sz, c, this.face(Math.sin(yaw), Math.cos(yaw))); };
    const cyl = (lx: number, up: number, lz: number, r0: number, r1: number, h: number, c: C, seg = 10, kit = k) => { const p = this.v(lx, up, lz); kit.cyl(p.x, p.y, p.z, r0, r1, h, c, seg); };
    const crate = (lx: number, up: number, lz: number, s: number, yaw: number) => {
      box(lx, up + s / 2, lz, s, s, s, wood, yaw);
      for (const e of [0.04, s - 0.04]) box(lx, up + e, lz, s + 0.04, 0.07, s + 0.04, woodD, yaw);
      for (const a of [-1, 1]) for (const b of [-1, 1]) box(lx + (a * Math.cos(yaw) + b * Math.sin(yaw)) * s / 2, up + s / 2, lz + (-a * Math.sin(yaw) + b * Math.cos(yaw)) * s / 2, 0.08, s + 0.02, 0.08, woodD, yaw);
      box(lx + Math.sin(yaw) * (s / 2 + 0.012), up + s * 0.55, lz + Math.cos(yaw) * (s / 2 + 0.012), s * 0.5, s * 0.18, 0.01, canvas, yaw);
    };
    for (const [x, z, , h] of BASE_SOLIDS.slice(4, 12)) {
      if (h > 1) { crate(x - 0.45, 0, z, 0.85, 0.08); crate(x + 0.47, 0, z + 0.1, 0.8, -0.12); crate(x, 0.85, z, h > 1.5 ? 0.8 : 0.4, 0.3); cyl(x + 0.3, 0.3, z - 0.75, 0.28, 0.22, 0.6, canvas, 9); cyl(x + 0.3, 0.64, z - 0.75, 0.08, 0.05, 0.12, woodD, 7); }
      else crate(x, 0, z, 0.8, 0.4);
    }
    for (let i = 0; i < 7; i++) for (const [x, z] of [[-13 + i * 0.55, -0.1], [9.6 + i * 0.5, -0.15]] as P2[]) { if (i % 3 === 2) continue; cyl(x, 0.22, z, 0.13, 0.22, 0.44, [0.68, 0.38, 0.22]); cyl(x, 0.5, z, 0.22, 0.09, 0.14, [0.68, 0.38, 0.22]); cyl(x, 0.62, z, 0.07, 0.1, 0.09, [0.52, 0.28, 0.16]); }

    const desk = (x: number, z: number, side: number, screens: number) => {
      box(x, 0.78, z, 0.85, 0.07, 1.5, wood);
      for (const a of [-0.36, 0.36]) for (const b of [-0.68, 0.68]) box(x + a, 0.38, z + b, 0.07, 0.76, 0.07, woodD);
      for (let i = 0; i < screens; i++) {
        const zz = z + (i - (screens - 1) / 2) * 0.66, f = -side, cx = x + side * 0.18;
        const beige: C = [0.82, 0.77, 0.64], shade: C = [0.62, 0.58, 0.48], black: C = [0.07, 0.08, 0.08];
        box(cx, 0.85, zz, 0.36, 0.06, 0.38, shade); box(cx, 1.13, zz, 0.36, 0.5, 0.4, beige); box(cx - f * 0.04, 1.4, zz, 0.26, 0.04, 0.34, beige);
        box(cx + f * 0.182, 1.2, zz, 0.008, 0.28, 0.33, shade); box(cx + f * 0.187, 1.2, zz, 0.006, 0.23, 0.28, black);
        box(cx + f * 0.184, 0.97, zz + 0.07, 0.008, 0.016, 0.15, black); box(cx + f * 0.184, 0.97, zz - 0.13, 0.008, 0.03, 0.03, [0.3, 0.55, 0.3]);
        const lit = new Kit(), p = this.v(cx + f * 0.193, 1.2, zz);
        lit.box(p.x, p.y, p.z, 0.004, 0.21, 0.26, [0.72, 0.86, 0.9], this.face(0, 1));
        const sm = lit.mesh(this.shared.glow); sm.castShadow = false; sm.visible = this.macs.length % 3 !== 2; this.macs.push(sm); this.own.push(sm.geometry); this.group.add(sm);
        box(x - side * 0.14, 0.83, zz, 0.17, 0.035, 0.38, beige);
        for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) box(x - side * (0.09 + r * 0.045), 0.852, zz - 0.155 + c * 0.044, 0.032, 0.01, 0.034, shade);
        box(x - side * 0.14, 0.83, zz + 0.27, 0.11, 0.035, 0.07, beige);
      }
      box(x - side * 0.1, 0.83, z + 0.66, 0.28, 0.02, 0.2, [0.9, 0.86, 0.72], 0.3); cyl(x, 0.88, z - 0.66, 0.045, 0.05, 0.11, red);
      box(x - side * 0.75, 0.46, z, 0.44, 0.06, 0.44, woodD); box(x - side * 0.96, 0.74, z, 0.06, 0.5, 0.44, woodD);
      for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) box(x - side * 0.75 + a, 0.22, z + b, 0.05, 0.44, 0.05, iron);
    };
    desk(-6.4, -9.8, -1, 2); desk(-6.4, -7.6, -1, 1); desk(6.4, -9.8, 1, 2);
    box(6.4, 1.0, -7.4, 0.7, 2.0, 0.8, iron);
    for (let i = 0; i < 9; i++) { box(6.04, 0.2 + i * 0.2, -7.4, 0.02, 0.15, 0.7, [0.12, 0.12, 0.13]); for (let j = 0; j < 3; j++) box(6.02, 0.2 + i * 0.2, -7.66 + j * 0.09, 0.01, 0.025, 0.025, (i + j) % 4 ? [0.3, 1, 0.45] : [1, 0.65, 0.2], 0, glow); }
    box(-6.5, 0.45, -5.3, 1.2, 0.7, 0.75, [0.66, 0.55, 0.14]); box(-6.5, 0.07, -5.3, 1.35, 0.12, 0.85, iron); cyl(-6.2, 0.9, -5.3, 0.16, 0.16, 0.24, iron); cyl(-6.85, 0.95, -5.3, 0.05, 0.05, 0.34, iron);
    for (let i = 0; i < 6; i++) box(-7.05 + i * 0.16, 0.45, -4.91, 0.08, 0.4, 0.02, iron);
    for (let i = 0; i < 4; i++) { box(-5.5 + i * 0.3, 0.18, -4.95, 0.24, 0.34, 0.34, [0.16, 0.2, 0.3]); box(-5.5 + i * 0.3, 0.38, -4.95, 0.05, 0.05, 0.05, brass); }
    const cable = (pts: P2[]) => { for (let i = 1; i < pts.length; i++) k.tube(this.v(pts[i - 1][0], 0.03, pts[i - 1][1]), this.v(pts[i][0], 0.03, pts[i][1]), 0.022, [0.06, 0.06, 0.07]); };
    cable([[-6.5, -5.7], [-7.2, -6.6], [-7.2, -9.8], [-6.8, -9.8]]); cable([[-7.2, -10.6], [-6, -11.2], [6, -11.2], [7.1, -10], [6.8, -9.8]]); cable([[7.1, -10], [6.8, -7.6]]);
    box(0, 0.8, -9.6, 2.0, 0.1, 0.9, woodD); for (const a of [-0.85, 0.85]) box(a, 0.38, -9.6, 0.14, 0.76, 0.7, woodD);
    for (let i = 0; i < 5; i++) { const x = -0.75 + i * 0.37; box(x, 0.86, -9.6, 0.26, 0.01, 0.5, [0.86, 0.76, 0.52], i * 0.13); for (const z of [-9.86, -9.34]) { const p = this.v(x, 0.88, z); k.cyl(p.x, p.y, p.z, 0.035, 0.035, 0.32, [0.7, 0.56, 0.34], 8, 0, Math.PI / 2); } }

    box(7.2, 0.78, 0.9, 1.7, 0.08, 1.1, wood); for (const a of [-0.75, 0.75]) for (const b of [-0.45, 0.45]) box(7.2 + a, 0.38, 0.9 + b, 0.09, 0.76, 0.09, woodD);
    box(7.2, 0.83, 0.9, 1.35, 0.01, 0.85, [0.88, 0.8, 0.58]); for (let i = 0; i < 6; i++) box(6.7 + i * 0.2, 0.845, 0.7 + (i % 3) * 0.17, 0.09, 0.012, 0.05, i % 2 ? red : [0.2, 0.3, 0.45], i);
    for (const a of [-1.1, 1.1]) for (const b of [-0.9, 0.9]) cyl(7.2 + a, 1.25, 0.9 + b, 0.05, 0.04, 2.5, woodD, 7);
    for (let i = 0; i < 8; i++) box(6.1 + i * 0.31, 2.52 - Math.sin((i + 0.5) / 8 * Math.PI) * 0.12, 0.9, 0.31, 0.035, 2.0, i % 2 ? red : canvas);

    for (const [x, z, c] of [[-2.6, 7.4, red], [2.6, 7.6, [0.2, 0.28, 0.44]], [0, 5.4, [0.62, 0.4, 0.18]]] as [number, number, C][]) {
      box(x, 0.02, z, 1.4, 0.015, 2.0, c); for (const e of [-0.85, -0.6, 0.6, 0.85]) box(x, 0.032, z + e, 1.36, 0.008, 0.07, canvas);
      box(x, 0.12, z + 0.3, 0.45, 0.18, 0.45, brass, 0.4);
    }
    for (let i = 0; i < 3; i++) { const a = i * 2.094; k.tube(this.v(Math.cos(a) * 0.8, 0, 7.5 + Math.sin(a) * 0.8), this.v(0, 1.55, 7.5), 0.028, iron); }
    k.tube(this.v(0, 1.55, 7.5), this.v(0, 1.05, 7.5), 0.012, iron); cyl(0, 0.85, 7.5, 0.2, 0.3, 0.34, iron, 14); cyl(0, 1.03, 7.5, 0.31, 0.31, 0.03, iron, 14);

    const bag = (x: number, up: number, z: number, along: boolean) => { const p = this.v(x, up, z), q = this.tr.p(along ? 1 : 0, along ? 0 : 1), o = this.tr.p(0, 0); k.ball(p.x, p.y, p.z, 0.2, [0.68, 0.57, 0.38], Math.abs(q[0] - o[0]) > 0.5 ? 1.9 : 1, 0.65, Math.abs(q[1] - o[1]) > 0.5 ? 1.9 : 1); };
    for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { bag(s * (1.9 + i * 0.7 + r * 0.35), 0.13 + r * 0.24, 17, true); bag(23.4, 0.13 + r * 0.24, 4 + s * (1.8 + i * 0.7 + r * 0.35), false); }
    const banner = (x: number, z: number) => {
      box(x, 3.6, z, 1.1, 0.08, 0.08, woodD); box(x, 2.6, z, 0.95, 1.9, 0.03, red); box(x, 2.6, z + 0.02, 0.6, 1.5, 0.012, canvas);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + r * 0.45, d = 0.19 - r * 0.065; const p = this.v(x + Math.cos(a) * d, 2.65 + Math.sin(a) * d, z + 0.032 + r * 0.004); k.ball(p.x, p.y, p.z, 0.085 - r * 0.018, r % 2 ? [0.82, 0.4, 0.34] : red, 1, 1, 0.14); }
    };
    banner(-4.4, 16.18); banner(4.4, 16.18);
    const lantern = (x: number, up: number, z: number) => { cyl(x, up, z, 0.09, 0.09, 0.2, [1, 0.72, 0.32], 8, glow); cyl(x, up + 0.14, z, 0.13, 0.03, 0.09, brass, 8); cyl(x, up - 0.13, z, 0.07, 0.11, 0.05, brass, 8); };
    for (const x of [-1.8, 1.8]) { box(x, 3.3, 16.3, 0.07, 0.07, 0.45, iron); lantern(x, 3.0, 16.45); }
    for (const [ax, az, bx, bz] of [[-10.5, -1, -14, 14.8], [10.5, -1, 14, 14.8]]) {
      const a = this.v(ax, 4.2, az), b = this.v(bx, 4.6, bz);
      for (const p of [a, b]) k.cyl(p.x, p.y - 2.2, p.z, 0.06, 0.05, 4.5, woodD, 7);
      let prev = a.clone();
      for (let i = 1; i <= 16; i++) {
        const q = a.clone().lerp(b, i / 16); q.y -= Math.sin((i / 16) * Math.PI) * 0.55; k.tube(prev, q, 0.008, woodD); prev = q;
        if (i % 4 === 2) { k.ball(q.x, q.y - 0.14, q.z, 0.09, brass); glow.ball(q.x, q.y - 0.14, q.z, 0.095, [1, 0.76, 0.38], 1, 0.7, 1); }
        else if (i < 16) k.cyl(q.x, q.y - 0.15, q.z, 0.001, 0.11, 0.28, i % 2 ? red : canvas, 4);
      }
    }

    const [sx, sz] = SPRING;
    cyl(sx, 0.1, sz, SPRING_R, SPRING_R, 0.2, [0.16, 0.42, 0.46], 28, wet);
    for (const [n, rad, up, size] of [[24, 0.28, 0.1, 0.34], [21, 0.14, 0.33, 0.25]]) for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + up, p = this.v(sx + Math.cos(a) * (SPRING_R + rad), up, sz + Math.sin(a) * (SPRING_R + rad)), t = 0.04 * Math.sin(i * 7.3);
      k.rock(p.x, p.y, p.z, size + t, [0.6 + t, 0.47 + t, 0.33 + t], -a + Math.PI / 2 + t * 4);
    }
    for (const [a, h, lean] of [[0.5, 5.2, 0.7], [1.9, 4.1, -0.5], [5.4, 4.7, 0.5]]) {
      const bx = sx + Math.cos(a) * 4.4, bz = sz + Math.sin(a) * 4.4, at = (t: number) => { const q = this.v(bx, t * h - 0.1, bz); q.x += lean * t * t; return q; };
      for (let i = 0; i < 16; i++) { const p = at((i + 0.5) / 16), r = 0.2 - i * 0.005; k.cyl(p.x, p.y, p.z, r * 0.85, r * 1.15, h / 16 + 0.03, i % 2 ? [0.45, 0.32, 0.18] : [0.37, 0.26, 0.15], 8); }
      const top = at(1); k.ball(top.x, top.y, top.z, 0.24, [0.3, 0.36, 0.12], 1, 1.3, 1);
      for (let f = 0; f < 13; f++) {
        const fa = (f / 13) * 6.283 + a, len = 2.4 + (f % 3) * 0.35, rise = f % 2 ? 1.0 : 0.55, dx = Math.cos(fa), dz = Math.sin(fa);
        const pt = (t: number, side: number) => { const w = 0.42 * Math.sin(Math.PI * Math.min(0.96, t * 0.9 + 0.05)) * side; return new THREE.Vector3(top.x + dx * len * t - dz * w, top.y + rise * Math.sin(t * 2.6) - t * t * 1.1 - Math.abs(w) * 0.45, top.z + dz * len * t + dx * w); };
        for (let i = 0; i < 10; i++) {
          const t = i / 10, u = (i + 1) / 10, green: C = [0.24 + t * 0.12, 0.42 + t * 0.1, 0.13];
          k.tube(pt(t, 0), pt(u, 0), 0.018, [0.42, 0.44, 0.18]);
          for (const sd of [-1, 1]) k.leaf(pt(t, 0), pt(u + 0.07, sd), pt(u, 0), green);
        }
      }
      for (let c = 0; c < 6; c++) k.ball(top.x + Math.cos(c) * 0.2, top.y - 0.25 - (c % 2) * 0.1, top.z + Math.sin(c) * 0.2, 0.1, [0.66, 0.36, 0.08], 1, 1.4, 1);
    }
    for (let i = 0; i < 60; i++) { const a = i * 2.4, d = SPRING_R + 0.5 + (i % 5) * 0.14, x = sx + Math.cos(a) * d, z = sz + Math.sin(a) * d; if (x < sx - 2.5) continue; const p = this.v(x, 0.25 + (i % 4) * 0.05, z); k.cyl(p.x, p.y, p.z, 0.025, 0.002, 0.55 + (i % 4) * 0.1, [0.36, 0.5, 0.18], 4, Math.sin(i) * 0.25, Math.cos(i) * 0.25); }
    const green: C = [0.24, 0.4, 0.34], pipe: C = [0.4, 0.36, 0.32];
    box(27, 0.08, 6, 1.5, 0.16, 1.2, [0.5, 0.46, 0.4]); cyl(27, 0.55, 6, 0.3, 0.3, 0.8, green, 14); cyl(27, 1.02, 6, 0.33, 0.2, 0.16, green, 14); box(27.45, 0.4, 6, 0.55, 0.42, 0.45, iron);
    for (let i = 0; i < 5; i++) box(27.28 + i * 0.09, 0.4, 6, 0.03, 0.5, 0.52, iron);
    k.tube(this.v(26.6, 0.5, 5.7), this.v(26.6, 1.25, 5.7), 0.035, iron); k.tube(this.v(26.6, 1.25, 5.7), this.v(25.9, 1.05, 5.7), 0.035, iron);
    { const p = this.v(27, 0.75, 6.34); k.cyl(p.x, p.y, p.z, 0.11, 0.11, 0.06, brass, 14, Math.PI / 2); k.ring(p.x, p.y + 0.4, p.z, 0.15, 0.025, red, 0); }
    const run = (pts: [number, number, number][]) => { for (let i = 1; i < pts.length; i++) { const a = this.v(pts[i - 1][0], pts[i - 1][1], pts[i - 1][2]), b = this.v(pts[i][0], pts[i][1], pts[i][2]); k.tube(a, b, 0.085, pipe); k.ball(a.x, a.y, a.z, 0.11, pipe); k.ball(b.x, b.y, b.z, 0.11, iron); } };
    run([[29, 0.3, 3], [27.8, 0.12, 6]]); run([[27, 0.3, 6], [24, 0.12, 5.3], [21, 0.12, 5.2], [19.9, 0.12, 8], [19.9, 0.75, 8]]); run([[19.9, 0.12, 8], [18.5, 0.12, 14.6], [5.2, 0.12, 14.6], [5.2, 0.75, 14.2]]);
    for (const [x, z] of [[4.6, 13.9], [19.4, 8]] as P2[]) {
      box(x, 0.12, z, 1.3, 0.1, 0.75, woodD); for (const s of [-1, 1]) { box(x + s * 0.62, 0.4, z, 0.09, 0.55, 0.75, wood); box(x, 0.4, z + s * 0.34, 1.3, 0.55, 0.09, wood); }
      box(x, 0.58, z, 1.18, 0.04, 0.6, [0.22, 0.52, 0.6], 0, wet);
      for (let i = 0; i < 3; i++) { cyl(x - 0.95, 0.14 + i * 0.08, z - 0.3 + i * 0.3, 0.11, 0.15, 0.26, [0.48, 0.5, 0.52], 12); }
    }
    const horn = (p: THREE.Vector3, yaw: number) => {
      const dx = Math.sin(yaw), dz = Math.cos(yaw), a = p.clone(), b = p.clone().add(new THREE.Vector3(dx * 0.55, -0.06, dz * 0.55));
      const g = new THREE.CylinderGeometry(0.27, 0.07, a.distanceTo(b), 14, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      k.list.push(paint(g.toNonIndexed(), [0.72, 0.7, 0.62])); g.dispose(); k.ball(a.x, a.y, a.z, 0.11, iron);
    };
    const [px, pz] = PA_AT;
    cyl(px, 3, pz, 0.11, 0.07, 6, iron, 10); box(px, 1.3, pz + 0.14, 0.34, 0.46, 0.14, green);
    for (let i = 0; i < 4; i++) horn(this.v(px, 5.6, pz), i * Math.PI / 2);
    horn(this.v(0, 4.9, 16.2), this.face(0, 1)); horn(this.v(22.6, 4.3, 4), this.face(1, 0));

    this.group.add(k.mesh(this.shared.props));
    const gm = glow.mesh(this.shared.glow); gm.castShadow = false; this.group.add(gm); this.own.push(gm.geometry);
    const wm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.88 });
    const water = wet.mesh(wm); water.castShadow = false; this.group.add(water); this.own.push(wm, water.geometry);
    this.own.push((this.group.children[0] as THREE.Mesh).geometry);
  }

  private buildTower() {
    const k = new Kit(), { x, z, half, h } = TOWER, base = this.y(...this.w([x, z]));
    const wood: C = [0.44, 0.29, 0.16], dark: C = [0.29, 0.19, 0.1];
    const v = (lx: number, up: number, lz: number) => { const [a, b] = this.w([lx, lz]); return new THREE.Vector3(a, base + up, b); };
    const beam = (a: number[], b: number[], r: number, c: C = dark) => k.tube(v(a[0], a[1], a[2]), v(b[0], b[1], b[2]), r, c);
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    q.forEach(([a, b], i) => {
      const [c, d] = q[(i + 1) % 4], p = (s: number, t: number, up: number) => [x + s * 1.35, up, z + t * 1.35];
      beam(p(a, b, -0.2), p(a, b, h + 2.4), 0.13, wood);
      beam(p(a, b, 0.2), p(c, d, h - 0.2), 0.04);
      if (i !== 1) for (const up of [h + 0.55, h + 1.05]) beam(p(a, b, up), p(c, d, up), 0.045);
      const roof = new THREE.BufferGeometry().setFromPoints([v(x + a * 1.8, h + 2.4, z + b * 1.8), v(x + c * 1.8, h + 2.4, z + d * 1.8), v(x, h + 3.4, z)]);
      roof.computeVertexNormals(); k.list.push(paint(roof, i % 2 ? [0.78, 0.66, 0.46] : [0.58, 0.2, 0.13]));
    });
    for (let i = 0; i < 10; i++) beam([x - half, h - 0.1, z - 1.35 + i * 0.3], [x + half, h - 0.1, z - 1.35 + i * 0.3], 0.09, wood);
    for (const s of [-0.32, 0.32]) beam([x + half + 0.08, -0.1, z + s], [x + half + 0.08, h + 1.2, z + s], 0.05, wood);
    for (let up = 0.3; up < h; up += 0.3) beam([x + half + 0.08, up, z - 0.32], [x + half + 0.08, up, z + 0.32], 0.028);
    const m = k.mesh(this.shared.props); this.group.add(m); this.own.push(m.geometry);
    const s = new Kit();
    for (const [sx, sz] of [[-5, 4.5], [4.5, 9]]) {
      const pt = (a: number, b: number, up: number) => this.v(sx + a, up, sz + b);
      const c = [pt(-3, -2.2, 3.6), pt(3, -2.2, 3.1), pt(3, 2.2, 3.6), pt(-3, 2.2, 3.1)];
      const g = new THREE.BufferGeometry().setFromPoints([c[0], c[1], c[2], c[0], c[2], c[3]]);
      g.computeVertexNormals(); s.list.push(paint(g, [0.84, 0.74, 0.54]));
      for (const p of c) s.tube(p, new THREE.Vector3(p.x, this.y(p.x, p.z), p.z), 0.025, dark);
    }
    const sm = s.mesh(this.shared.props); this.sails.add(sm); this.own.push(sm.geometry);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4, p = new THREE.Vector3(this.cx + Math.cos(a) * 130, 110 + (i % 3) * 18, this.cz + Math.sin(a) * 130);
      pts.push(p, p.clone().add(new THREE.Vector3(-11, 7, -5)));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts), lm = new THREE.LineBasicMaterial({ color: 0xdfe8ff, fog: false });
    this.meteors.add(new THREE.LineSegments(g, lm)); this.own.push(g, lm);
    this.sails.visible = this.meteors.visible = false; this.group.add(this.sails, this.meteors);
  }
  private startEvent(e: EventId, px: number, pz: number) {
    this.event = e; this.eventT = 90; this.served = false; this.announce(OPENING[e], px, pz);
    this.sails.visible = e === "shade"; this.meteors.visible = e === "stars";
    let k = 0;
    for (const n of this.npcs) {
      if (n.job === "team") continue;
      const i = k++; if (n.job === "guard" && i % 2) continue;
      let spot: P2, node: string;
      if (e === "ration") { spot = [18.2 - i * 0.75, 6.4 - (i % 2) * 0.25]; node = "e"; }
      else if (e === "shade") { const l = i % 2 === 0; spot = [(l ? -6.5 : 3) + (i % 5) * 0.9, (l ? 4 : 8.6) + (i % 3) * 0.6]; node = l ? "b" : "h"; }
      else if (e === "fire") { const a = (i / 11) * 6.283; spot = [Math.cos(a) * 2.3, 7.5 + Math.sin(a) * 2.3]; node = spot[0] < 0 ? "g" : "h"; }
      else { spot = [-15.8 + (i % 4) * 0.8, 6.8 + Math.floor(i / 4) * 0.8]; node = "a"; }
      n.spot = spot; n.wait = 0; this.goTo(n, node);
    }
  }
  private endEvent() {
    this.event = null; this.sails.visible = this.meteors.visible = false;
    for (const n of this.npcs) if (n.spot) { n.spot = null; n.path = []; n.wait = 1 + Math.random() * 5; }
  }
  private events(dt: number, px: number, pz: number, sky: string) {
    if (sky !== this.lastSky) { this.lastSky = sky; if (this.event) this.endEvent(); this.eventT = 8; }
    this.eventT -= dt;
    if (this.eventT > 0) return;
    if (this.event) { this.endEvent(); this.eventT = 40; this.announce("That is all. Back to your posts.", px, pz); }
    else if (sky === "day") this.startEvent(this.turn.day++ % 2 ? "shade" : "ration", px, pz);
    else if (sky === "night") this.startEvent(this.turn.night++ % 2 ? "stars" : "fire", px, pz);
  }
  ration(px: number, pz: number, take = false) {
    const [x, z] = this.w([19.4, 8]);
    if (this.event !== "ration" || this.served || Math.hypot(px - x, pz - z) > 2.6) return false;
    if (take) this.served = true;
    return true;
  }
  tower() {
    const { x, z, half, h } = TOWER, ground = this.y(...this.w([x, z]));
    const a = this.w([x - half + 0.3, z - half + 0.3]), b = this.w([x + half - 0.3, z + half - 0.3]);
    const lim = (v: number, i: number) => Math.max(Math.min(a[i], b[i]), Math.min(Math.max(a[i], b[i]), v));
    return { ground, top: ground + h, foot: this.w([x + half + 0.45, z]), deck: this.w([x + half - 0.45, z]), yaw: this.face(1, 0),
      clamp: (px: number, pz: number): P2 => [lim(px, 0), lim(pz, 1)] };
  }

  private buildPeople() {
    const add = (look: Look, job: Job, node: string, i: number, gate: 0 | 1, off: P2 = [0, 0]) => {
      const body = makeBody(look, SKIN[i % SKIN.length], this.shared.props), [lx, lz] = NODES[node];
      this.group.add(body.root);
      const [wx, wz] = this.w([lx + off[0], lz + off[1]]);
      body.root.position.set(wx, this.y(wx, wz), wz);
      body.root.traverse((o) => { if (o instanceof THREE.Mesh) this.own.push(o.geometry); });
      this.npcs.push({ spot: null, body, job, x: lx + off[0], z: lz + off[1], node, path: [], wait: i * 0.7, speed: 0.9 + (i % 4) * 0.12, yaw: 0, phase: i, post: null, gate, full: true, act: 0, talk: 3 + i * 1.9, off });
    };
    ["g", "h", "lw", "le", "sp", "a", "d", "w"].forEach((n, i) => add(CIV[i % CIV.length], "civ", n, i, i % 2 as 0 | 1, [(i % 3 - 1) * 0.3, ((i + 1) % 3 - 1) * 0.25]));
    ["sg", "eg", "b", "c"].forEach((n, i) => add(GUARD, "guard", n, i + 1, i % 2 as 0 | 1));
    for (let i = 0; i < 3; i++) add({ ...CIV[(i + 2) % CIV.length], guard: i === 0 }, "team", "f", i + 2, 0, [i * 0.8 - 0.8, i % 2 * 0.6]);
  }

  dist(px: number, pz: number) { return Math.hypot(px - this.cx, pz - this.cz); }
  springDist(px: number, pz: number) { const [x, z] = this.w(SPRING); return Math.hypot(px - x, pz - z); }
  spirits(px: number, pz: number) { return this.foes.filter((f) => !f.dying).map((f) => { const [x, z] = this.w([f.x, f.z]); return { x, z, d: Math.hypot(x - px, z - pz) }; }); }
  throwAt(px: number, pz: number, dirX: number, dirZ: number) {
    for (const f of this.foes) {
      const [x, z] = this.w([f.x, f.z]), dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
      if (!f.dying && d < 4.5 && (dx * dirX + dz * dirZ) / (d || 1) > 0.6) { f.dying = 0.001; return true; }
    }
    return false;
  }
  nearest(px: number, pz: number): { guard: boolean; who: object } | null {
    for (const n of this.npcs) { if (!n.body.root.visible) continue; const [x, z] = this.w([n.x, n.z]); if (Math.hypot(px - x, pz - z) < 2) return { guard: n.job === "guard", who: n }; }
    return null;
  }
  speak(n: { guard: boolean; who: object }) {
    const list = n.guard ? SAY_GUARD : SAY_CIV, line = list[Math.floor(Math.random() * list.length)], a = n.who as Npc, [x, z] = this.w([a.x, a.z]);
    a.wait = Math.max(a.wait, 4); this.host.chatter(x, this.y(x, z) + 1.6, z, a, line); return line;
  }

  private announce(text: string, px: number, pz: number) {
    const [x, z] = this.w(PA_AT), d = Math.hypot(px - x, pz - z);
    this.paT = Math.max(this.paT, 30);
    if (d >= PA_RANGE) return;
    this.host.pa(text, d, x, z);
    this.queued = "PA: " + text; this.queuedT = 14;
  }
  private goTo(n: Npc, node: string) { n.stuck = 0; n.path = n.path.length ? [n.path[0], ...route(n.path[0], node)] : route(n.node, node); }

  update(dt: number, px: number, pz: number, storm: { warn: number; active: boolean; coming: boolean }, sky: string) {
    this.t += dt;
    const near = this.dist(px, pz) < 150;
    this.group.visible = this.dist(px, pz) < 320;
    const phase = storm.active ? "storm" : storm.warn > 0 && storm.coming ? "warn" : "calm";
    if (phase !== this.stormPhase) {
      if (phase === "warn") { this.announce("Attention, Desert Rose. Sandstorm on the horizon. Fill every bucket. Expedition team, come home.", px, pz); if (this.teamState === "out") this.recall(); }
      else if (phase === "storm") { this.announce("The sandstorm is on us. All hands to the gates with water. Do not let the spirits inside.", px, pz); this.muster(); }
      else if (this.stormPhase === "storm") { this.announce("Sandstorm has passed. Stand down, refill the troughs, check the pumps.", px, pz); this.standDown(); }
      if (phase !== "calm" && this.event) this.endEvent();
      this.stormPhase = phase;
    }
    if (this.queued) { this.queuedT -= dt; if (this.host.show(this.queued, 6) || this.queuedT <= 0) this.queued = ""; }
    if (phase === "calm") {
      this.paT -= dt; if (this.paT <= 0) { this.announce(PA_IDLE[Math.floor(Math.random() * PA_IDLE.length)], px, pz); this.paT = 55 + Math.random() * 45; }
      if (this.stormPhase === "calm") this.events(dt, px, pz, sky);
      this.expedition(dt, px, pz);
    } else if (phase === "storm") { this.paT -= dt; if (this.paT <= 0) this.announce("Storm still blowing. Keep the buckets moving. Everyone else stay under the roof.", px, pz); }
    if (!near) return;
    this.macT -= dt;
    if (this.macT <= 0 && this.macs.length) { this.macT = 3 + Math.random() * 6; const m = this.macs[Math.floor(Math.random() * this.macs.length)]; m.visible = !m.visible; }
    for (const n of this.npcs) this.npcStep(n, dt, px, pz);
    this.dropStep(dt);
  }
  private muster() {
    const count = [0, 0];
    for (const n of this.npcs) {
      if (!n.body.root.visible) continue;
      if (n.job === "civ" && (n.node === "lw" || n.node === "le")) { if (Math.random() < 0.5) continue; }
      const g = n.gate, i = count[g]++;
      if (i >= GATES[g].posts.length) continue;
      n.post = GATES[g].posts[i]; n.full = true; n.act = 0; n.wait = 0;
      this.goTo(n, g ? "eg" : "s");
    }
  }
  private standDown() { for (const n of this.npcs) { if (!n.post) continue; n.post = null; n.node = n.gate ? "eg" : "s"; n.path = []; n.wait = 1 + Math.random() * 4; } }
  private recall() { this.teamState = "back"; for (const n of this.npcs) if (n.job === "team") { n.body.root.visible = true; n.wait = 0; this.goTo(n, "f"); } this.teamT = 90; }
  private expedition(dt: number, px: number, pz: number) {
    const team = this.npcs.filter((n) => n.job === "team");
    this.teamT -= dt;
    if (this.teamState === "home" && this.teamT <= 0) {
      this.teamState = "out"; this.teamT = 100;
      team.forEach((n, i) => { n.wait = i * 1.2; this.goTo(n, "so2"); });
      this.announce("Expedition team is heading out to survey the ruins. Gate, mark them out.", px, pz);
    } else if (this.teamState === "out" && this.teamT <= 0) {
      this.announce("Expedition team is returning through the south gate.", px, pz); this.recall();
    } else if (this.teamState === "back" && team.every((n) => !n.path.length)) { this.teamState = "home"; this.teamT = 120 + Math.random() * 80; }
    if (this.teamState === "out") for (const n of team) if (n.node === "so2" && !n.path.length) n.body.root.visible = false;
  }

  setScale(_px: number) {}
  gates(): P2[] { return [this.w([0, 17.8]), this.w([24.3, 4])]; }
  attackers(list: Foe[]) { this.foes = list; }

  private npcStep(n: Npc, dt: number, px: number, pz: number) {
    let sitting = false;
    let goal: P2 | null = null, speed = n.speed, aim: number | null = null, throwing = 0, filling = false;
    const defending = !!n.post;
    if (defending) speed = 2.6;
    if (n.path.length) {
      const [x, z] = NODES[n.path[0]];
      goal = [x + n.off[0], z + n.off[1]];
      if (Math.hypot(goal[0] - n.x, goal[1] - n.z) < 0.5) { n.node = n.path.shift()!; goal = null; }
    } else if (defending) {
      const gate = GATES[n.gate];
      if (n.act > 0) {
        n.act -= dt; throwing = 1 - n.act / 0.8; aim = this.face(gate.way[1][0] - n.x, gate.way[1][1] - n.z);
      } else if (!n.full) {
        const q = Math.max(0, gate.posts.indexOf(n.post!)), at: P2 = [gate.fill[0] - (q % 3) * 0.75 + (n.gate ? 0.6 : 0), gate.fill[1] - Math.floor(q / 3) * 0.75];
        const d = Math.hypot(at[0] - n.x, at[1] - n.z);
        if (d > 0.35 && (n.stuck ?? 0) < 2) goal = at;
        else { n.wait += dt; filling = true; if (n.wait > 1.4) { n.full = true; n.wait = 0; n.stuck = 0; } }
      } else if (Math.hypot(n.post![0] - n.x, n.post![1] - n.z) > 0.2) goal = n.post;
      else {
        const [wx, wz] = this.w([n.x, n.z]), foe = this.foes.find((f) => !f.dying && !f.claimed && f.rise >= 1 && Math.hypot(f.x - wx, f.z - wz) < 6.5);
        aim = foe ? Math.atan2(foe.x - wx, foe.z - wz) : this.face(gate.way[0][0] - n.x, gate.way[0][1] - n.z);
        if (foe) { foe.claimed = true; n.act = 0.8; n.full = false; n.wait = 0; n.stuck = 0; this.splash(n, foe); }
      }
    } else if (n.spot) {
      if (Math.hypot(n.spot[0] - n.x, n.spot[1] - n.z) > 0.2) goal = n.spot;
      else if (this.event === "fire") { sitting = true; aim = this.face(-n.x, 7.5 - n.z); }
    } else if (n.wait > 0) n.wait -= dt;
    else if (n.job !== "team") {
      const pool = n.job === "guard" ? ["sg", "eg", "a", "d", "g", "h", "w", "e"] : HOMES;
      this.goTo(n, pool[Math.floor(Math.random() * pool.length)]);
      n.wait = 3 + Math.random() * 8;
    }
    let moving = false;
    const left = goal ? Math.hypot(goal[0] - n.x, goal[1] - n.z) : 9;
    if (goal) n.stuck = left < 1.2 ? (n.stuck ?? 0) + dt : 0;
    if (goal && (n.stuck ?? 0) >= 2) { if (n.path.length) { n.node = n.path.shift()!; n.stuck = 0; } goal = null; }
    if (goal) {
      const dx = goal[0] - n.x, dz = goal[1] - n.z, d = Math.hypot(dx, dz);
      if (d > 0.01) {
        let hx = dx / d, hz = dz / d; const fx = hx, fz = hz;
        for (const o of this.npcs) {
          if (o === n || !o.body.root.visible || d < 1.2) continue;
          const ox = o.x - n.x, oz = o.z - n.z, od = Math.hypot(ox, oz);
          if (od > 0.01 && od < 1.5 && ox * fx + oz * fz > 0) { const k = (1.5 - od) * 0.9; hx += -fz * k - (ox / od) * k * 0.5; hz += fx * k - (oz / od) * k * 0.5; }
        }
        const l = Math.hypot(hx, hz) || 1, s = Math.min(d, speed * dt); n.x += (hx / l) * s; n.z += (hz / l) * s; aim = this.face(hx, hz); moving = true;
      }
    }
    for (const o of this.npcs) {
      if (!moving || o === n || !o.body.root.visible) continue;
      const ox = n.x - o.x, oz = n.z - o.z, od = Math.hypot(ox, oz);
      if (od > 0.001 && od < 0.55) { const k = (0.55 - od) / od; n.x += ox * k; n.z += oz * k; }
    }
    const [x, z] = this.w([n.x, n.z]), dp = Math.hypot(px - x, pz - z);
    if (!moving && !defending && dp < 2.5) aim = Math.atan2(px - x, pz - z);
    if (aim !== null) { let d = aim - n.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); n.yaw += d * Math.min(1, dt * 8); }
    const b = n.body, shade = dp < 22;
    if (b.root.userData.shade !== shade) { b.root.userData.shade = shade; b.root.traverse((o) => { o.castShadow = shade; }); }
    b.root.position.set(x, this.y(x, z) - (sitting ? 0.46 : 0), z); b.root.rotation.y = n.yaw;
    if (moving) n.phase += dt * speed * 4.6;
    const sw = moving ? Math.sin(n.phase) : 0;
    b.lap.visible = sitting; b.legs[0].visible = b.legs[1].visible = !sitting;
    b.legs[0].rotation.x = sw * 0.55; b.legs[1].rotation.x = -sw * 0.55;
    b.arms[0].rotation.x = sitting ? -0.5 : -sw * 0.4;
    b.bucket.visible = defending; if (b.pistol) b.pistol.visible = !defending;
    b.water.visible = n.full;
    const th = throwing ? (throwing < 0.35 ? throwing / 0.35 * 0.7 : 0.7 - (throwing - 0.35) / 0.65 * 2.6) : 0;
    b.arms[1].rotation.x = sitting ? -0.5 : throwing ? th : defending ? -0.15 + sw * 0.12 : sw * 0.4;
    if (throwing) b.arms[0].rotation.x = th * 0.8;
    b.torso.rotation.x = filling ? 0.55 : throwing > 0.35 ? 0.25 : 0;
    const lean = b.torso.rotation.x;
    b.torso.position.set(0, 0.92 * (1 - Math.cos(lean)), -0.92 * Math.sin(lean));
    n.talk -= dt;
    if (n.talk <= 0 && b.root.visible) {
      n.talk = 9 + Math.random() * 16;
      if (dp < 18) this.host.chatter(x, this.y(x, z) + 1.6, z, n, defending ? "More water! Here comes another!" : CHAT[Math.floor(Math.random() * CHAT.length)]);
    }
  }
  private splash(n: Npc, f: Foe) {
    const [x, z] = this.w([n.x, n.z]), [fx, fz] = [f.x, f.z];
    const from = new THREE.Vector3(x, this.y(x, z) + 1.2, z), to = new THREE.Vector3(fx, this.y(fx, fz) + 1.1, fz), flight = 0.45;
    for (let i = 0; i < 70; i++) {
      const v = to.clone().sub(from).divideScalar(flight); v.y += 4.9 * flight;
      v.x += (Math.random() - 0.5) * 1.6; v.y += (Math.random() - 0.5) * 1.4; v.z += (Math.random() - 0.5) * 1.6;
      this.drops.push({ p: from.clone(), v, age: -0.25 - Math.random() * 0.08 });
    }
    if (this.drops.length > 360) this.drops.splice(0, this.drops.length - 360);
    f.hit = 0.7;
  }
  private dropStep(dt: number) {
    for (const d of this.drops) { d.age += dt; if (d.age > 0) { d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt); } }
    this.drops = this.drops.filter((d) => d.age < 0.75);
    for (let i = 0; i < 360; i++) { const d = this.drops[i]; this.dropPos.set(d && d.age > 0 ? [d.p.x, d.p.y, d.p.z] : [0, -999, 0], i * 3); }
    this.dropGeo.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.foes = [];
    for (const o of this.own) o.dispose();
    this.group.removeFromParent();
  }
}
