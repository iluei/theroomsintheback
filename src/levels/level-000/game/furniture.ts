import * as THREE from "three";
import { C, N, T, Z, Chunk, RNG, hash32 } from "./core";
import type { World } from "./world";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type V = [number, number, number];
const OAK = 0x6e4524, DARK = 0x4a2a14, WALNUT = 0x57331b, CLOTH = 0x7a6a3c, BRASS = 0xb08d42;

class Kit {
  parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: number, p: V = [0, 0, 0], r: V = [0, 0, 0], grain = 0.14) {
    const out = g.index ? g.toNonIndexed() : g;
    out.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1)));
    out.deleteAttribute("uv");
    const pos = out.getAttribute("position"), c = new THREE.Color(color), col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const k = 1 + Math.sin(x * 93 + Math.sin(y * 11) * 2 + z * 71) * grain * 0.5 + Math.sin(y * 37 + x * 13) * grain * 0.5;
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    out.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.parts.push(out);
  }
  slab(w: number, d: number, t: number, round: number, color: number, p: V, r: V = [0, 0, 0], grain = 0.14) {
    const s = new THREE.Shape(), x = w / 2, y = d / 2, k = Math.min(round, x, y);
    s.moveTo(-x + k, -y); s.lineTo(x - k, -y); s.quadraticCurveTo(x, -y, x, -y + k); s.lineTo(x, y - k); s.quadraticCurveTo(x, y, x - k, y);
    s.lineTo(-x + k, y); s.quadraticCurveTo(-x, y, -x, y - k); s.lineTo(-x, -y + k); s.quadraticCurveTo(-x, -y, -x + k, -y);
    const bevel = Math.min(t * 0.3, 0.012);
    const g = new THREE.ExtrudeGeometry(s, { depth: t - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, -(t - bevel * 2) / 2); g.rotateX(-Math.PI / 2);
    this.add(g, color, p, r, grain);
  }
  turned(h: number, rad: number, color: number, p: V, r: V = [0, 0, 0]) {
    const prof = [[0, 0], [0.6, 0], [0.75, 0.04], [0.55, 0.09], [0.8, 0.22], [1, 0.42], [0.65, 0.58], [0.95, 0.63], [0.6, 0.69], [0.85, 0.82], [1.1, 0.84], [1.1, 1], [0, 1]];
    this.add(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x * rad, y * h)), 12), color, p, r);
  }
  tube(pts: V[], rad: number, color: number, closed = false) {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), closed);
    this.add(new THREE.TubeGeometry(curve, 40, rad, 9, closed), color);
  }
  done() { const g = mergeGeometries(this.parts)!; for (const p of this.parts) p.dispose(); return g; }
}

function bentwoodChair() {
  const k = new Kit();
  k.add(new THREE.CylinderGeometry(0.21, 0.2, 0.035, 28), OAK, [0, 0.46, 0]);
  k.add(new THREE.TorusGeometry(0.208, 0.018, 10, 32), DARK, [0, 0.468, 0], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) {
    k.tube([[s * 0.19, 0, 0.2], [s * 0.16, 0.22, 0.155], [s * 0.14, 0.45, 0.13]], 0.019, DARK);
    k.tube([[s * 0.2, 0, -0.24], [s * 0.165, 0.24, -0.17], [s * 0.16, 0.48, -0.15]], 0.02, DARK);
  }
  k.tube([[-0.16, 0.45, -0.15], [-0.19, 0.7, -0.19], [-0.14, 0.89, -0.22], [0, 0.95, -0.23], [0.14, 0.89, -0.22], [0.19, 0.7, -0.19], [0.16, 0.45, -0.15]], 0.021, DARK);
  k.tube([[-0.09, 0.47, -0.17], [-0.11, 0.7, -0.2], [-0.06, 0.82, -0.22], [0, 0.84, -0.22], [0.06, 0.82, -0.22], [0.11, 0.7, -0.2], [0.09, 0.47, -0.17]], 0.013, OAK);
  k.add(new THREE.TorusGeometry(0.15, 0.012, 8, 32), DARK, [0, 0.19, -0.01], [Math.PI / 2, 0, 0]);
  return k.done();
}

function ladderChair() {
  const k = new Kit();
  k.slab(0.44, 0.42, 0.045, 0.05, OAK, [0, 0.46, 0]);
  for (const s of [-1, 1]) {
    k.turned(0.44, 0.026, DARK, [s * 0.18, 0, 0.17]);
    k.tube([[s * 0.19, 0, -0.21], [s * 0.18, 0.46, -0.18], [s * 0.18, 0.75, -0.21], [s * 0.18, 1.02, -0.25]], 0.023, DARK);
    k.add(new THREE.SphereGeometry(0.031, 12, 8), DARK, [s * 0.18, 1.035, -0.252]);
    k.add(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8), DARK, [s * 0.18, 0.17, -0.02], [Math.PI / 2, 0, 0]);
  }
  k.add(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8), DARK, [0, 0.14, 0.17], [0, 0, Math.PI / 2]);
  for (const [y, z] of [[0.66, -0.2], [0.8, -0.22], [0.94, -0.24]]) k.tube([[-0.18, y, z], [0, y + 0.015, z - 0.035], [0.18, y, z]], 0.022, OAK);
  return k.done();
}

function table() {
  const k = new Kit();
  k.slab(0.86, 0.66, 0.045, 0.07, WALNUT, [0, 0.755, 0]);
  for (const s of [-1, 1]) {
    k.slab(0.66, 0.025, 0.08, 0.008, DARK, [0, 0.69, s * 0.26]);
    k.slab(0.025, 0.46, 0.08, 0.008, DARK, [s * 0.35, 0.69, 0]);
    for (const t of [-1, 1]) k.turned(0.735, 0.038, DARK, [s * 0.35, 0, t * 0.26]);
  }
  k.slab(0.26, 0.012, 0.055, 0.01, WALNUT, [0, 0.69, 0.276]);
  k.add(new THREE.SphereGeometry(0.016, 10, 8), BRASS, [0, 0.69, 0.296], [0, 0, 0], 0);
  return k.done();
}

function armchair() {
  const k = new Kit();
  k.slab(0.7, 0.66, 0.2, 0.09, CLOTH, [0, 0.27, 0], [0, 0, 0], 0.2);
  k.slab(0.46, 0.52, 0.13, 0.08, CLOTH, [0, 0.43, 0.05], [0, 0, 0], 0.2);
  k.slab(0.64, 0.17, 0.56, 0.08, CLOTH, [0, 0.66, -0.27], [-0.13, 0, 0], 0.2);
  k.add(new THREE.CapsuleGeometry(0.085, 0.44, 6, 16), CLOTH, [0, 0.94, -0.3], [0, 0, Math.PI / 2], 0.2);
  for (const s of [-1, 1]) {
    k.slab(0.13, 0.56, 0.24, 0.05, CLOTH, [s * 0.3, 0.47, 0.02], [0, 0, 0], 0.2);
    k.add(new THREE.CapsuleGeometry(0.08, 0.48, 6, 16), CLOTH, [s * 0.31, 0.6, 0.02], [Math.PI / 2, 0, 0], 0.2);
    for (const t of [-1, 1]) k.turned(0.17, 0.035, DARK, [s * 0.28, 0, t * 0.26]);
  }
  return k.done();
}

function dresser() {
  const k = new Kit();
  k.slab(0.86, 0.42, 0.72, 0.015, WALNUT, [0, 0.49, 0]);
  k.slab(0.94, 0.48, 0.045, 0.03, DARK, [0, 0.875, 0]);
  k.slab(0.9, 0.45, 0.05, 0.02, DARK, [0, 0.135, 0]);
  for (const s of [-1, 1]) for (const t of [-1, 1]) k.turned(0.12, 0.04, DARK, [s * 0.38, 0, t * 0.16]);
  for (const y of [0.29, 0.51, 0.73]) {
    k.slab(0.76, 0.024, 0.18, 0.008, OAK, [0, y, 0.218]);
    for (const s of [-0.2, 0.2]) {
      k.add(new THREE.TorusGeometry(0.038, 0.007, 8, 16, Math.PI), BRASS, [s, y + 0.008, 0.242], [0, 0, Math.PI], 0);
      for (const e of [-0.038, 0.038]) k.add(new THREE.SphereGeometry(0.011, 8, 6), BRASS, [s + e, y + 0.008, 0.238], [0, 0, 0], 0);
    }
  }
  return k.done();
}

function stretch(g: THREE.BufferGeometry, from: number, to: number, by: number) {
  const out = g.clone(), p = out.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), inside = Math.max(0, Math.min(y, to) - from);
    p.setY(i, y + inside * (by - 1));
  }
  out.computeVertexNormals();
  return out;
}

export type Piece = "chair" | "ladder" | "table" | "armchair" | "dresser" | "tallBack" | "longLegs" | "tallTable" | "arcade6" | "arcade7" | "arcade8";

const made = new Map<Piece, THREE.BufferGeometry>();
export function furniture(kind: Piece): THREE.BufferGeometry {
  let g = made.get(kind);
  if (!g) {
    g = kind === "chair" ? bentwoodChair() : kind === "ladder" ? ladderChair() : kind === "table" ? table() : kind === "armchair" ? armchair() : kind === "dresser" ? dresser()
      : kind === "tallBack" ? stretch(furniture("ladder"), 0.5, 0.64, 9) : kind === "longLegs" ? stretch(furniture("chair"), 0.24, 0.43, 5) : stretch(furniture("table"), 0.2, 0.55, 3.2);
    made.set(kind, g);
  }
  return g;
}

export interface Placed { kind: Piece; x: number; y: number; z: number; rx: number; ry: number; rz: number }
export interface Scene { items: Placed[]; boxes: number[] }

const SETS = ["chair", "ladder", "table", "tipped", "armchair", "dresser", "tallBack", "longLegs", "tallTable", "sunk", "inWall"] as const;
const WALLED = new Set<string>(["armchair", "dresser", "inWall"]);
const cache = new WeakMap<Chunk, { version: number; scene: Scene }>();

function screen(w: World, ch: Chunk, scene: Scene) {
  const r = new RNG(hash32(w.seed, 0xa7c4, ch.cx, ch.cz));
  let arched = false;
  for (let a = 0; a < N && !arched; a += 3) for (let b = 0; b < N && !arched; b += 3) arched = w.zoneAt(ch.cx * N + a, ch.cz * N + b) === Z.ARCH;
  if (!r.chance(arched ? 0.16 : 0.03)) return;
  const free = (i: number, j: number) => !w.isSolid(i, j) && !w.holeAt(i, j) && (w.zoneAt(i, j) === Z.NORMAL || w.zoneAt(i, j) === Z.ARCH);
  for (let n = 0; n < 240; n++) {
    const bays = 8 - Math.floor(n / 80), along = r.chance(0.5);
    const u = r.int(1, N - bays - 2), v = r.int(1, N - 2);
    const i = ch.cx * N + (along ? u : v), j = ch.cz * N + (along ? v : u);
    const at = (s: number): [number, number] => (along ? [i + s, j] : [i, j + s]);
    let clear = true;
    for (let s = -1; s <= bays && clear; s++) {
      const [a, b] = at(s);
      clear = free(a, b) && !w.edge(1, a, b) && !w.edge(1, a, b + 1) && !w.edge(0, a, b) && !w.edge(0, a + 1, b);
    }
    const x = (i + (along ? 0 : 0.5)) * C, z = (j + (along ? 0.5 : 0)) * C, len = bays * C;
    const x1 = along ? x + len : x, z1 = along ? z : z + len;
    if (!clear || ch.pillars.some((p) => p.x > x - 1.2 && p.x < x1 + 1.2 && p.z > z - 1.2 && p.z < z1 + 1.2)) continue;
    scene.items.push({ kind: `arcade${bays}` as Piece, x, y: 0, z, rx: 0, ry: along ? 0 : -Math.PI / 2, rz: 0 });
    scene.boxes.push(x - 0.11, z - 0.11, x1 + 0.11, z1 + 0.11);
    return;
  }
}

function compose(w: World, ch: Chunk): Scene {
  const scene: Scene = { items: [], boxes: [] };
  screen(w, ch, scene);
  for (let q = 0; q < 4; q++) cluster(w, ch, scene, q);
  return scene;
}

function cluster(w: World, ch: Chunk, scene: Scene, q: number) {
  const r = new RNG(hash32(w.seed, 0xc4a1 + q, ch.cx, ch.cz));
  if (!r.chance(0.3)) return;
  const set = r.pick(SETS), walled = WALLED.has(set);
  const open = (i: number, j: number) => !w.isSolid(i, j) && !w.holeAt(i, j) && (w.zoneAt(i, j) === Z.NORMAL || w.zoneAt(i, j) === Z.ARCH);
  const bare = (i: number, j: number) => !w.edge(1, i, j) && !w.edge(1, i, j + 1) && !w.edge(0, i, j) && !w.edge(0, i + 1, j);
  for (let n = 0; n < 60; n++) {
    const half = N / 2, i = ch.cx * N + (q % 2) * half + r.int(1, half - 2), j = ch.cz * N + Math.floor(q / 2) * half + r.int(1, half - 2);
    const x = (i + 0.5) * C, z = (j + 0.5) * C;
    if (ch.pillars.some((p) => Math.abs(p.x - x) < p.w / 2 + C && Math.abs(p.z - z) < p.d / 2 + C)) continue;
    let clear = true;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (!open(i + a, j + b) || (!walled && !bare(i + a, j + b))) clear = false;
    if (walled) clear = open(i, j) && open(i, j + 1) && open(i - 1, j) && open(i + 1, j) && w.edge(1, i, j) === 1 && !w.edge(1, i, j + 1) && !w.edge(0, i, j) && !w.edge(0, i + 1, j);
    if (!clear) continue;
    const b = scene.boxes;
    if (b.some((_, k) => k % 4 === 0 && x > b[k] - 1.5 && z > b[k + 1] - 1.5 && x < b[k + 2] + 1.5 && z < b[k + 3] + 1.5)) continue;
    const yaw = r.range(0, Math.PI * 2), wall = j * C + T / 2;
    const put = (kind: Piece, px: number, pz: number, ry: number, half: number, y = 0, rx = 0, rz = 0) => {
      scene.items.push({ kind, x: px, y, z: pz, rx, ry, rz });
      if (half) scene.boxes.push(px - half, pz - half, px + half, pz + half);
    };
    if (set === "table") {
      const turn = r.int(0, 3) * (Math.PI / 2), dx = Math.sin(turn), dz = Math.cos(turn);
      put("table", x, z, turn, 0.36);
      put(r.chance(0.5) ? "chair" : "ladder", x + dx * 0.62, z + dz * 0.62, turn + Math.PI + r.range(-0.4, 0.4), 0.22);
      if (r.chance(0.4)) put("chair", x - dx * 0.75 + dz * 0.15, z - dz * 0.75 - dx * 0.15, turn + r.range(-0.9, 0.9), 0.22);
    } else if (set === "tipped") put(r.chance(0.5) ? "chair" : "ladder", x, z, yaw, 0.3, 0.22, 0, Math.PI / 2);
    else if (set === "sunk") put("chair", x, z, yaw, 0.24, -0.3, 0.12, 0.2);
    else if (set === "inWall") put("ladder", x, wall + 0.02, r.range(-0.7, 0.7), 0.24, 0.12, -0.25, r.range(-0.3, 0.3));
    else if (set === "armchair") put("armchair", x, wall + 0.42, r.range(-0.15, 0.15), 0.36);
    else if (set === "dresser") put("dresser", x, wall + 0.26, 0, 0.34);
    else put(set, x, z, yaw, set === "tallTable" ? 0.36 : 0.23);
    break;
  }
}

export function furnishing(w: World, ch: Chunk): Scene {
  let got = cache.get(ch);
  if (!got || got.version !== ch.version) cache.set(ch, (got = { version: ch.version, scene: compose(w, ch) }));
  return got.scene;
}
