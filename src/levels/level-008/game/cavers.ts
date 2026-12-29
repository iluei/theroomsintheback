// Jointed people: the Harmouth cavers and the Lost. Each one walks, sits, works, chats or looks about.
import * as THREE from "three";
import { Kit } from "../../../shared/objects/cave-props";
import { PALETTE } from "./light";
import { STAND_H, type World } from "./world";
import { dodge, type Body } from "../../../shared/people/dodge";
import { person, type Person } from "../../../shared/people/diner-people";

export type Act = "wander" | "idle" | "sit" | "dangle" | "chat" | "work" | "squad";
export interface CaverSpec { role?: Role; manual?: boolean; x: number; y: number; z: number; yaw: number; act: Act; home?: number; lost?: boolean; pack?: boolean; lines?: string[] }
type Light = (x: number, y: number, z: number, nx: number, ny: number, nz: number, amb: any, ao: number) => { r: number; g: number; b: number; fire: number };
type C = [number, number, number];
export type Role = "caver" | "scientist" | "cook" | "leader" | "meg" | "dead" | "wretch";
const JACKET: C[] = [[0.5, 0.13, 0.015], [0.05, 0.1, 0.22], [0.07, 0.13, 0.05], [0.32, 0.04, 0.03], [0.4, 0.27, 0.02], [0.08, 0.08, 0.11]];
const HELMET: C[] = [[0.75, 0.52, 0.03], [0.72, 0.72, 0.68], [0.6, 0.1, 0.02], [0.06, 0.2, 0.45]];
const PACK: C[] = [[0.22, 0.2, 0.11], [0.05, 0.09, 0.17], [0.3, 0.1, 0.02], [0.09, 0.11, 0.07]];
const DARK: C = [0.025, 0.025, 0.03], LEATHER: C = [0.12, 0.065, 0.03], STEEL: C = [0.35, 0.36, 0.38], ROPE: C = [0.5, 0.36, 0.14], HIVIS: C = [0.65, 0.68, 0.6], WHITE: C = [0.7, 0.72, 0.7], LAMP: C = [1, 0.95, 0.75];
type Bone = "hips" | "torso" | "head" | "sh0" | "sh1" | "el0" | "el1" | "th0" | "th1" | "kn0" | "kn1";
const BONES: Bone[] = ["hips", "torso", "head", "sh0", "sh1", "el0", "el1", "th0", "th1", "kn0", "kn1"];

function outfit(role: Role, v: number, pack: boolean): Record<Bone, Kit> {
  const K = Object.fromEntries(BONES.map((b) => [b, new Kit()])) as Record<Bone, Kit>;
  const { hips: h, torso: t, head: d } = K;
  const coat: C = role === "scientist" ? WHITE : role === "meg" ? [0.05, 0.09, 0.07] : role === "wretch" ? [0.09, 0.07, 0.045] : role === "leader" ? [0.14, 0.08, 0.035] : JACKET[v % 6];
  const trim: C = [coat[0] * 0.45, coat[1] * 0.45, coat[2] * 0.45];
  const geared = role === "caver" || role === "meg" || role === "leader" || role === "dead";
  t.add(new THREE.CylinderGeometry(0.183, 0.158, 0.46, 14, 1, true).scale(1, 1, 0.82), coat, 0, 0.29, 0);
  t.add(new THREE.TorusGeometry(0.07, 0.022, 6, 14), trim, 0, 0.55, 0.005, Math.PI / 2);
  t.box(0.012, 0.42, 0.008, STEEL, 0, 0.3, 0.147); t.add(new THREE.TorusGeometry(0.158, 0.013, 5, 18).scale(1, 0.82, 1), trim, 0, 0.065, 0, Math.PI / 2);
  for (const x of [-0.08, 0.08]) { t.box(0.085, 0.075, 0.018, trim, x, 0.32, 0.146); t.box(0.09, 0.018, 0.024, coat, x, 0.362, 0.147); }
  h.cyl(0.158, 0.158, 0.055, LEATHER, 0, 0.075, 0, 14); h.box(0.05, 0.04, 0.015, STEEL, 0, 0.075, 0.158);
  for (let i = 0; i < 2; i++) {
    K[`sh${i}` as Bone].ball(0.062, coat, 0, -0.02, 0, 1, 1.1, 1); K[`sh${i}` as Bone].cyl(0.053, 0.053, 0.035, role === "meg" || role === "caver" ? HIVIS : trim, 0, -0.14, 0, 10);
    const el = K[`el${i}` as Bone]; el.cyl(0.049, 0.046, 0.05, trim, 0, -0.245, 0, 10);
    if (geared) { el.ball(0.052, LEATHER, 0, -0.305, 0, 0.85, 1.15, 0.75); el.box(0.026, 0.05, 0.03, LEATHER, (i ? -1 : 1) * 0.035, -0.29, 0.015); }
    const kn = K[`kn${i}` as Bone];
    kn.cyl(0.07, 0.066, 0.17, LEATHER, 0, -0.37, 0, 12); kn.ball(0.07, LEATHER, 0, -0.45, 0.085, 0.82, 0.62, 1.45); kn.box(0.122, 0.028, 0.29, DARK, 0, -0.49, 0.045);
    kn.add(new THREE.TorusGeometry(0.069, 0.011, 5, 14), trim, 0, -0.29, 0, Math.PI / 2); for (let n = 0; n < 3; n++) kn.box(0.07, 0.008, 0.008, ROPE, 0, -0.33 - n * 0.035, 0.069);
    if (geared) { kn.ball(0.058, DARK, 0, -0.015, 0.045, 1, 1.15, 0.6); for (const y of [0.025, -0.055]) kn.add(new THREE.TorusGeometry(0.063, 0.007, 4, 12), LEATHER, 0, y, 0, Math.PI / 2); }
  }
  if (geared) {
    const hc = role === "leader" ? HELMET[1] : HELMET[(v * 3) % 4];
    d.add(new THREE.SphereGeometry(0.128, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.92, 1.08), hc, 0, 0.108, -0.006);
    d.add(new THREE.TorusGeometry(0.127, 0.011, 5, 24).scale(1, 1.08, 1), hc, 0, 0.11, -0.006, Math.PI / 2); d.box(0.03, 0.02, 0.21, trim, 0, 0.225, -0.01);
    d.box(0.075, 0.052, 0.035, DARK, 0, 0.155, 0.135); d.cyl(0.023, 0.026, 0.02, STEEL, 0, 0.155, 0.158, 12, Math.PI / 2); d.cyl(0.018, 0.018, 0.012, LAMP, 0, 0.155, 0.17, 12, Math.PI / 2, 0, 0, 3.4);
    d.box(0.07, 0.045, 0.035, DARK, 0, 0.14, -0.145);
    for (const x of [-1, 1]) d.rod([x * 0.105, 0.11, 0.02], [x * 0.03, -0.055, 0.075], 0.006, DARK);
    for (const x of [-0.095, 0.095]) t.box(0.034, 0.44, 0.022, DARK, x, 0.3, 0.158, -0.02, 0, x * 0.5); t.box(0.2, 0.026, 0.022, DARK, 0, 0.235, 0.168);
    t.box(0.055, 0.085, 0.035, DARK, -0.09, 0.4, 0.178); t.rod([-0.105, 0.44, 0.18], [-0.11, 0.55, 0.17], 0.005, DARK);
    for (const x of [-0.085, 0.085]) h.add(new THREE.TorusGeometry(0.086, 0.014, 5, 16), DARK, x, -0.07, 0, Math.PI / 2);
    for (let n = 0; n < 4; n++) h.add(new THREE.TorusGeometry(0.095 - n * 0.006, 0.012, 5, 18), ROPE, -0.19 - n * 0.008, -0.06, -0.01, 0, Math.PI / 2, 0);
    for (let n = 0; n < 3; n++) h.add(new THREE.TorusGeometry(0.024, 0.006, 4, 10).scale(0.75, 1.3, 1), n % 2 ? STEEL : HELMET[2], 0.07 + n * 0.03, 0.01, 0.16 - n * 0.022);
    h.box(0.07, 0.1, 0.06, PACK[v % 4], 0.175, 0.01, -0.01);
  }
  const SCARF: C[] = [[0.3, 0.07, 0.04], [0.05, 0.1, 0.2], [0.42, 0.34, 0.2], [0.11, 0.13, 0.06]];
  if ((geared && v % 2 === 0) || role === "cook") {
    const sc = SCARF[(v >> 1) % 4];
    t.add(new THREE.TorusGeometry(0.068, 0.034, 7, 16), sc, 0, 0.545, 0.008, Math.PI / 2);
    t.box(0.07, 0.2, 0.022, sc, 0.05, 0.45, 0.158, -0.06, 0, 0.22); t.box(0.075, 0.014, 0.024, LEATHER, 0.072, 0.36, 0.166, 0, 0, 0.22);
  }
  if (geared && v % 3 === 1) for (const x of [-0.043, 0.043]) { d.add(new THREE.TorusGeometry(0.028, 0.009, 6, 14), LEATHER, x, 0.185, 0.128, -0.35); d.cyl(0.021, 0.021, 0.008, [0.12, 0.3, 0.34], x, 0.185, 0.128, 12, Math.PI / 2 - 0.35, 0, 0, 0.5); }
  if (role !== "wretch" && role !== "dead" && v % 4 === 2) { t.box(0.04, 0.6, 0.014, LEATHER, 0, 0.29, 0.172, 0, 0, 0.62); h.box(0.15, 0.17, 0.08, SCARF[2], -0.2, -0.03, 0.03, 0, 0.25); h.box(0.156, 0.07, 0.086, LEATHER, -0.2, 0.035, 0.03, 0, 0.25); h.box(0.022, 0.03, 0.01, STEEL, -0.187, 0.01, 0.079); }
  if (geared && role !== "dead") { t.ball(0.022, v % 2 ? [0.2, 1, 0.45] : [1, 0.3, 0.1], 0.095, 0.47, 0.165, 1, 1.5, 0.7, 2.6); if (v % 3 === 0) { h.cyl(0.036, 0.04, 0.07, LAMP, 0.21, -0.11, 0.05, 8, 0, 0, 0, 2.4); h.cyl(0.046, 0.046, 0.014, DARK, 0.21, -0.07, 0.05, 8); h.cyl(0.046, 0.046, 0.014, DARK, 0.21, -0.15, 0.05, 8); h.rod([0.17, 0.06, 0.04], [0.21, -0.065, 0.05], 0.005, DARK); } }
  if (pack && role !== "wretch") {
    const pc = PACK[(v + 1) % 4], flap: C = [pc[0] * 0.65, pc[1] * 0.65, pc[2] * 0.65];
    t.cyl(0.14, 0.15, 0.36, pc, 0, 0.29, -0.235, 10); t.ball(0.142, flap, 0, 0.47, -0.235, 1, 0.55, 1); t.box(0.2, 0.15, 0.07, flap, 0, 0.21, -0.375);
    t.cyl(0.062, 0.062, 0.34, v % 2 ? [0.3, 0.07, 0.03] : [0.06, 0.16, 0.13], 0, 0.57, -0.24, 10, 0, 0, Math.PI / 2);
    for (const x of [-0.09, 0.09]) { t.box(0.022, 0.15, 0.02, DARK, x, 0.55, -0.175); t.box(0.02, 0.3, 0.012, DARK, x, 0.33, -0.381); t.box(0.026, 0.02, 0.016, STEEL, x, 0.3, -0.39); }
    t.cyl(0.035, 0.035, 0.19, STEEL, 0.175, 0.24, -0.24, 10); t.rod([-0.175, 0.12, -0.26], [-0.175, 0.62, -0.26], 0.012, LEATHER); t.box(0.02, 0.035, 0.17, STEEL, -0.175, 0.62, -0.25);
  }
  if (role === "scientist") {
    h.add(new THREE.CylinderGeometry(0.165, 0.2, 0.4, 14, 1, true, 0.35, Math.PI * 2 - 0.7), WHITE, 0, -0.15, 0);
    for (const x of [-0.04, 0.04]) d.add(new THREE.TorusGeometry(0.026, 0.004, 4, 14), DARK, x, 0.082, 0.112); d.box(0.03, 0.005, 0.005, DARK, 0, 0.086, 0.114); t.box(0.012, 0.07, 0.012, HELMET[3], -0.07, 0.37, 0.162);
  } else if (role === "cook") {
    t.box(0.22, 0.3, 0.012, WHITE, 0, 0.22, 0.16); h.box(0.27, 0.34, 0.012, WHITE, 0, -0.14, 0.17); d.cyl(0.098, 0.102, 0.11, WHITE, 0, 0.2, -0.01, 14); d.ball(0.108, WHITE, 0, 0.27, -0.01, 1, 0.55, 1);
  } else if (role === "leader") {
    h.add(new THREE.CylinderGeometry(0.165, 0.21, 0.42, 14, 1, true, 0.4, Math.PI * 2 - 0.8), coat, 0, -0.15, 0);
    for (let n = 0; n < 4; n++) t.ball(0.012, [0.6, 0.42, 0.08], 0.045, 0.16 + n * 0.095, 0.152); for (const x of [-1, 1]) d.rod([0, 0.03, 0.105], [x * 0.055, 0.015, 0.095], 0.011, [0.3, 0.27, 0.22], 0.003);
  } else if (role === "meg") {
    for (let i = 0; i < 2; i++) K[`sh${i}` as Bone].box(0.012, 0.07, 0.06, HELMET[1], (i ? 1 : -1) * 0.063, -0.08, 0);
  } else if (role === "wretch") {
    for (let n = 0; n < 9; n++) { const a = n * 0.7; h.box(0.05, 0.14 + (n % 3) * 0.06, 0.006, n % 2 ? coat : trim, Math.sin(a) * 0.17, -0.08 - (n % 3) * 0.02, Math.cos(a) * 0.14, 0, a, 0); }
    for (let n = 0; n < 7; n++) d.rod([Math.sin(n) * 0.08, 0.13, -0.05 + Math.cos(n * 2) * 0.05], [Math.sin(n) * 0.14, -0.06, -0.09], 0.012, DARK, 0.002);
  }
  return K;
}

export interface Caver extends CaverSpec { root: THREE.Group; rig: Person; j: Record<Bone, THREE.Object3D>; geos: THREE.BufferGeometry[]; glow: number[][]; ph: number; t: number; lit: number; fresh: boolean; wait: number; best: number; ghost: number; tries: number; goal: [number, number] | null; path: number[][]; i: number; moving: boolean; walking: boolean; gone: boolean }

const clampTurn = (a: number) => Math.max(-0.7, Math.min(0.7, a));

export class Cavers {
  readonly list: Caver[] = [];
  private cache = new Map<string, { g: THREE.BufferGeometry; glow: number[] }[]>();
  constructor(private w: World, private shade: Light, private mat: THREE.Material, private scene: THREE.Scene) {}

  add(s: CaverSpec): Caver {
    const n = this.list.length, role: Role = s.role ?? "caver", v = s.lost ? [0, 2, 5][n % 3] : n % 24, pack = !!s.pack || (role === "caver" && n % 3 === 0);
    const rig = person({ seed: v + 1, female: v % 3 === 1 }), root = rig.root;
    const hips = root.children[0], [torso, , th0, th1] = hips.children, [, , , head, sh0, sh1] = torso.children;
    head.rotation.order = "YXZ";
    const j: Record<Bone, THREE.Object3D> = { hips, torso, head, sh0, sh1, el0: sh0.children[1], el1: sh1.children[1], th0, th1, kn0: th0.children[1], kn1: th1.children[1] };
    const bones = new Set(Object.values(j));
    const loose: THREE.Mesh[][] = BONES.map((b) => {
      const found: THREE.Mesh[] = [];
      const walk = (o: THREE.Object3D) => { for (const c of o.children) { if (bones.has(c)) continue; if ((c as THREE.Mesh).isMesh) found.push(c as THREE.Mesh); else walk(c); } };
      walk(j[b]);
      return found;
    });
    const key = `${role}:${v}:${pack}`;
    let baked = this.cache.get(key);
    if (!baked) {
      const kit = outfit(role, v, pack), jacket = kit.torso.parts[0].col;
      baked = BONES.map((b, bi) => {
        const pos: number[] = [], nrm: number[] = [], col: number[] = [], ext: number[] = [], glow: number[] = [];
        const push = (geo: THREE.BufferGeometry, c: number[], gl: number) => {
          const src = geo.index ? geo.toNonIndexed() : geo, p = src.getAttribute("position"), q = src.getAttribute("normal");
          for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nrm.push(q.getX(i), q.getY(i), q.getZ(i)); col.push(c[0] * 255, c[1] * 255, c[2] * 255); ext.push(230, 40, 0, 0); glow.push(gl); }
          if (src !== geo) src.dispose();
        };
        loose[bi].forEach((m, mi) => {
          const mm = m.material as THREE.MeshStandardMaterial;
          if (mm.transparent) return;
          m.updateMatrix();
          const g = m.geometry.clone().applyMatrix4(m.matrix);
          const sleeve = b.startsWith("sh") || (b.startsWith("el") && mi === 0) || (b === "torso" && mi < 2);
          push(g, sleeve ? jacket : [mm.color.r, mm.color.g, mm.color.b].map((v) => Math.pow(v, 0.72)), 0); g.dispose();
        });
        for (const part of kit[b].parts) { push(part.geo, part.col, (part.glow ?? 0) * 0.3); part.geo.dispose(); }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
        g.setAttribute("aCol", new THREE.BufferAttribute(new Uint8Array(col), 3, true)); g.setAttribute("aExt", new THREE.BufferAttribute(new Uint8Array(ext), 4, true));
        g.computeBoundingSphere();
        return { g, glow };
      });
      this.cache.set(key, baked);
    }
    loose.forEach((l) => l.forEach((m) => m.removeFromParent()));
    rig.dispose();
    const geos: THREE.BufferGeometry[] = [];
    BONES.forEach((b, i) => {
      const src = baked![i].g, g = new THREE.BufferGeometry();
      for (const a of ["position", "normal", "aCol", "aExt"]) g.setAttribute(a, src.getAttribute(a));
      g.setAttribute("aLit", new THREE.BufferAttribute(new Uint16Array(src.getAttribute("position").count * 3), 3, true));
      g.boundingSphere = src.boundingSphere;
      j[b].add(new THREE.Mesh(g, this.mat)); geos.push(g);
    });
    root.position.set(s.x, s.y, s.z); root.rotation.y = s.yaw; root.visible = false;
    this.scene.add(root);
    const c: Caver = { ...s, root, rig, j, geos, glow: baked.map((e) => e.glow), ph: n * 1.7, t: (n % 7) * 0.6, lit: 0, fresh: true, wait: 0, best: 1e9, ghost: 0, tries: 0, goal: null, path: [], i: 0, moving: false, walking: false, gone: false };
    this.list.push(c);
    return c;
  }

  private relight(c: Caver) {
    const amb = PALETTE[this.w.areaAt(c.x, c.z).pal].amb, l = { r: 0.085, g: 0.075, b: 0.065 };
    for (const [nx, ny, nz] of [[0, 1, 0], [1, 0.3, 0], [-1, 0.3, 0], [0, 0.3, 1], [0, 0.3, -1]]) {
      const s = this.shade(c.x + nx * 0.25, c.y + 1.3, c.z + nz * 0.25, nx, ny, nz, amb, 0.9);
      l.r = Math.max(l.r, s.r + s.fire * 0.5); l.g = Math.max(l.g, s.g + s.fire * 0.22); l.b = Math.max(l.b, s.b + s.fire * 0.06);
    }
    c.geos.forEach((g, gi) => {
      const n = g.getAttribute("normal"), a = g.getAttribute("aLit") as THREE.BufferAttribute, out = a.array as Uint16Array;
      for (let i = 0; i < n.count; i++) {
        const k = (0.75 + 0.3 * n.getY(i) + 0.2 * n.getZ(i)) * 32767, e = c.glow[gi][i] * 32767;
        out[i * 3] = Math.min(65535, l.r * k + e); out[i * 3 + 1] = Math.min(65535, l.g * k + e); out[i * 3 + 2] = Math.min(65535, l.b * k + e);
      }
      a.needsUpdate = true;
    });
  }

  private bodies: Body[] = [];
  walkTo(c: Caver, x: number, z: number, speed: number, dt: number, must = false): boolean {
    const dx = x - c.x, dz = z - c.z, L = Math.hypot(dx, dz);
    if (L < 0.5) return false;
    const step = Math.min(L, speed * dt), bx = c.x, bz = c.z;
    const open = (px: number, pz: number): [number, number] => (this.w.stand(px, c.y, pz, STAND_H) === null ? [c.x, c.z] : [px, pz]);
    c.ghost -= dt;
    const next = c.ghost > 0 ? ([c.x + (dx / L) * step, c.z + (dz / L) * step] as [number, number]) : dodge(c, this.bodies, dx, dz, step, open);
    if (next) {
      const stuck = Math.hypot(next[0] - c.x, next[1] - c.z) < 1e-6;
      this.w.move(c, stuck ? (dx / L) * step : next[0] - c.x, stuck ? (dz / L) * step : next[1] - c.z, STAND_H);
    }
    const mx = c.x - bx, mz = c.z - bz, went = Math.hypot(mx, mz);
    c.moving = went > step * 0.15;
    const turn = (c.moving ? Math.atan2(mx, mz) : Math.atan2(dx, dz)) - c.yaw;
    c.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 7);
    const left = Math.hypot(x - c.x, z - c.z);
    if (left < c.best - 0.3) { c.best = left; c.wait = 0; c.tries = 0; return true; }
    if ((c.wait += dt) < (must ? 1.2 : 2.5)) return true;
    c.wait = 0; c.best = 1e9;
    if (must) {
      if (++c.tries > 2) { c.x = x; c.z = z; c.y = this.w.floorAt(x, z, c.y + 1.2); c.tries = 0; } else c.ghost = 1.5;
      return true;
    }
    return false;
  }

  update(dt: number, time: number, player: { x: number; z: number }) {
    const near = this.list.map((c) => ({ c, d: Math.hypot(c.x - player.x, c.z - player.z) })).filter((e) => !e.c.gone && !e.c.manual && e.d < 70).sort((a, b) => a.d - b.d).slice(0, 26);
    for (const c of this.list) if (!c.manual) c.root.visible = false;
    let budget = 3;
    this.step = dt;
    this.bodies = near.map((e) => e.c as Body);
    this.bodies.push(player);
    for (const { c, d } of near) {
      c.root.visible = true; c.moving = c.walking; c.t -= dt;
      if (c.act === "wander") {
        if (c.goal && !this.walkTo(c, c.goal[0], c.goal[1], 1.1, dt)) { c.goal = null; c.moving = false; c.t = 1 + Math.random() * 5; }
        if (!c.goal && c.t <= 0) { const a = Math.random() * 6.28, r = Math.random() * (c.home ?? 8); c.root.userData.hx ??= c.x; c.root.userData.hz ??= c.z; c.goal = [c.root.userData.hx + Math.cos(a) * r, c.root.userData.hz + Math.sin(a) * r]; c.best = 1e9; c.wait = 0; }
      }
      this.pose(c, time);
      c.root.position.set(c.x, c.y, c.z); c.root.rotation.y = c.yaw;
      if ((c.lit -= dt) <= 0 && (c.fresh || budget > 0 || d < 8)) { if (!c.fresh) budget--; c.fresh = false; c.lit = c.moving ? 0.3 : 2; this.relight(c); }
    }
  }

  lookUp: { x: number; y: number; z: number } | null = null;
  private step = 0;
  private pose(c: Caver, time: number) {
    const p = c.ph + time, j = c.j, still = c.role === "dead";
    const sit = !c.moving && (c.act === "sit" || c.act === "dangle" || still);
    c.rig.pose({
      t: p, speed: c.moving ? 1.1 : 0, phase: c.moving ? time * 5.5 + c.ph : 0, sit: sit ? 1 : 0, sitY: c.act === "dangle" || still ? -0.02 : 0.5, crouch: c.role === "wretch" ? 0.8 : 0,
      headYaw: still ? 0.5 : c.moving ? 0 : Math.sin(p * 0.6) * (c.act === "idle" || c.act === "dangle" ? 0.9 : 0.3),
      headPitch: still ? 0.55 : c.act === "work" ? 0.3 : c.act === "idle" ? Math.sin(p * 0.31) * 0.25 - 0.05 : 0.05, talk: c.act === "chat" || (sit && c.act === "sit") ? 1 : 0,
    });
    if (!c.moving) {
      const arm = (i: 0 | 1, sh: number, el: number) => { j[`sh${i}`].rotation.x = sh; j[`el${i}`].rotation.x = el; };
      if (c.act === "dangle" || still) {
        for (const i of [0, 1] as const) {
          const swing = still ? 0 : Math.sin(p * 2.3 + i * Math.PI) * 0.45;
          j[`th${i}`].rotation.x = -1.52; j[`kn${i}`].rotation.x = still ? 0.08 : 1.35 + swing;
          arm(i, still ? -0.25 : 0.25, still ? -0.3 : -0.1);
        }
      } else if (c.act === "work") { j.torso.rotation.x = 0.26; j.head.rotation.x = 0.1; arm(0, -0.75 - Math.sin(p * 3) * 0.15, -0.8); arm(1, -0.75 - Math.cos(p * 2.3) * 0.2, -0.85); }
      else if (c.act === "chat" && !sit) arm(1, -0.35 - Math.max(0, Math.sin(p * 1.7)) * 0.5, -0.9 + Math.sin(p * 4) * 0.3);
      else if (c.act === "idle" && Math.sin(p * 0.23) > 0.7) arm(1, -0.9, -2.0);
    }
    this.watch(c, sit, still);
  }

  private watch(c: Caver, sit: boolean, still: boolean) {
    const u = c.root.userData, dt = this.step, up = this.lookUp;
    const near = !!up && !still && Math.hypot(up.x - c.x, up.z - c.z) < 90;
    u.aim = Math.max(0, Math.min(1, (u.aim ?? 0) + (near ? dt : -dt) * 1.6));
    if (near && up) u.at = [up.x, up.y, up.z];
    if (!u.aim || !u.at) return;
    const [x, y, z] = u.at as number[], w = u.aim * u.aim * (3 - 2 * u.aim), stand = !sit && !c.moving;
    const to = Math.atan2(x - c.x, z - c.z);
    if (stand) c.yaw += Math.atan2(Math.sin(to - c.yaw), Math.cos(to - c.yaw)) * Math.min(1, dt * 5);
    const turn = Math.atan2(Math.sin(to - c.yaw), Math.cos(to - c.yaw)), flat = Math.hypot(x - c.x, z - c.z);
    const rise = Math.max(0, Math.atan2(y - c.y - 1.5, flat)), head = c.j.head;
    if (Math.abs(turn) < 1.6) {
      head.rotation.y += (clampTurn(turn) - head.rotation.y) * w;
      head.rotation.x += (-Math.min(0.55, rise * 0.75) - head.rotation.x) * w;
      head.rotation.z = 0;
    }
    if (!stand || Math.abs(turn) > 0.6) return;
    const side = 0.215, arm = c.j.sh1, lift = Math.PI / 2 + Math.atan2(y - c.y - 1.45, flat);
    arm.rotation.order = "YXZ";
    arm.rotation.x += (-lift - arm.rotation.x) * w;
    arm.rotation.y = (turn - Math.asin(Math.min(0.5, side / Math.max(flat, 0.5)))) * w;
    arm.rotation.z *= 1 - w;
    c.j.el1.rotation.x *= 1 - w;
  }

  talkNear(x: number, z: number, yaw: number) {
    return this.list.find((c) => c.root.visible && c.lines && Math.hypot(c.x - x, c.z - z) < 2.4 && (c.x - x) * -Math.sin(yaw) + (c.z - z) * -Math.cos(yaw) > 0);
  }
  still(spec: CaverSpec) { const c = this.add({ ...spec, manual: true }); c.root.visible = true; this.pose(c, 0); this.relight(c); return c.root; }
  dispose() { for (const c of this.list) { this.scene.remove(c.root); for (const g of c.geos) g.dispose(); } }
}
