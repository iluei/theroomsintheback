// Detail builders: equipment bays, doors (frame, reveal, vestibule, leaf), clutter props, crawlspace wires.
import * as THREE from "three";
import { D, RNG, SURF, hash01, hash32 } from "./core";
import type { V3 } from "./core";
import type { Cell, Door } from "./world";
import { GB, yawOf, norm } from "./mesher";
import type { World } from "./world";

export interface DoorInst { door: Door; cell: Cell; hinge: V3; baseYaw: number; sign: number }
export interface BoxInst { id: string; x: number; y: number; z: number; loot: string }
export interface EquipInst { x: number; z: number; silent: boolean }
export interface Glow { x: number; y: number; z: number; s: number; r: number; g: number; b: number }
export interface ChunkOut { doors: DoorInst[]; boxes: BoxInst[]; equips: EquipInst[]; glows: Glow[] }

interface Frame { x0: number; z0: number; n: [number, number]; al: [number, number] }
export function wallFrame(cell: Cell, side: number): Frame {
  const { cx, cz, hw } = cell;
  if (cell.axis === 0) return side === 0 ? { x0: cx, z0: cz - hw, n: [0, 1], al: [1, 0] } : { x0: cx, z0: cz + hw, n: [0, -1], al: [1, 0] };
  return side === 0 ? { x0: cx + hw, z0: cz, n: [-1, 0], al: [0, 1] } : { x0: cx - hw, z0: cz, n: [1, 0], al: [0, 1] };
}

export function fillet3(pts: V3[], rf: number): V3[] {
  if (pts.length < 3) return pts;
  const out: V3[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const A = pts[i - 1], C = pts[i], B = pts[i + 1];
    const la = Math.hypot(C[0] - A[0], C[1] - A[1], C[2] - A[2]), lb = Math.hypot(B[0] - C[0], B[1] - C[1], B[2] - C[2]);
    const r = Math.min(rf, la * 0.5, lb * 0.5);
    const T1: V3 = [C[0] + (A[0] - C[0]) * r / la, C[1] + (A[1] - C[1]) * r / la, C[2] + (A[2] - C[2]) * r / la];
    const T2: V3 = [C[0] + (B[0] - C[0]) * r / lb, C[1] + (B[1] - C[1]) * r / lb, C[2] + (B[2] - C[2]) * r / lb];
    for (let s = 0; s <= 6; s++) {
      const t = s / 6, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t;
      out.push([a * T1[0] + b * C[0] + c * T2[0], a * T1[1] + b * C[1] + c * T2[1], a * T1[2] + b * C[2] + c * T2[2]]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function addEquip(gb: GB, cell: Cell, out: ChunkOut) {
  const eq = cell.equip!;
  const F = wallFrame(cell, eq.side);
  const t = eq.off, H = cell.H;
  const P = (u: number, y: number, d: number): V3 => [F.x0 + F.al[0] * (t + u) + F.n[0] * d + (F.al[0] === 0 ? (cell.cx - F.x0) * 0 : 0), y, F.z0 + F.al[1] * (t + u) + F.n[1] * d];
  const base = (): V3 => (cell.axis === 0 ? [cell.cx + t, 0, F.z0] : [F.x0, 0, cell.cz + t]);
  const yaw = yawOf(F.al[0], F.al[1]);
  const wallDir: V3 = [-F.n[0], 0, -F.n[1]];
  const rng = new RNG(eq.seed);
  const b = base();
  out.equips.push({ x: b[0] + F.n[0] * 0.4, z: b[2] + F.n[1] * 0.4, silent: cell.dist === D.BROWN });
  const O = (u: number, y: number, d: number, hu: number, hy: number, hd: number) => gb.ob(P(u, y, d)[0], y, P(u, y, d)[2], hu, hy, hd, yaw);
  const pipeTo = (pts: V3[], r: number, col: V3, surf: number = SURF.PAINT) => {
    gb.set(surf, col, rng.next(), 0, 0); gb.dirAO(wallDir[0], 0, wallDir[2], 0.4);
    gb.sweep(fillet3(pts, Math.max(0.15, r * 2)), r, 12);
  };
  const kind = eq.kind;
  gb.set(SURF.CONC, [0.7, 0.7, 0.68], 0.5, H, 0); gb.dirAO(wallDir[0], 0, wallDir[2], 0.3);
  O(0, 0.05, 0.35, 0.85, 0.05, 0.35);
  if (kind === 0) {
    gb.set(SURF.PAINT, [0.34, 0.38, 0.35], 0.6, 0, 0); gb.dirAO(wallDir[0], 0, wallDir[2], 0.5);
    O(0, 1.05, 0.2, 0.55, 0.95, 0.2);
    gb.set(SURF.STEEL, [0.15, 0.16, 0.16], 0.5, 0);
    O(0, 1.05, 0.405, 0.005, 0.9, 0.005); O(-0.27, 1.05, 0.405, 0.004, 0.9, 0.004); O(0.27, 1.05, 0.405, 0.004, 0.9, 0.004);
    for (let i = 0; i < 7; i++) O(0.0, 0.45 + i * 0.045, 0.41, 0.2, 0.012, 0.006);
    O(0.4, 1.05, 0.42, 0.012, 0.07, 0.02);
    for (let i = 0; i < 3; i++) { gb.set(SURF.FIX, i === 1 ? [0.4, 1, 0.5] : [1, 0.2, 0.15], 0.0, 0, 0); O(-0.35 + i * 0.07, 1.62, 0.41, 0.014, 0.014, 0.004); }
    pipeTo([P(0.25, 2.0, 0.2), P(0.25, H - 0.12, 0.2), P(0.25, H - 0.12, 0.0)], 0.04, [0.08, 0.08, 0.085], SURF.CABLE);
    pipeTo([P(0.55, 0.5, 0.1), P(0.75, 0.5, 0.06), P(0.9, 0.5, 0.0)], 0.03, [0.3, 0.3, 0.31]);
  } else if (kind === 1) {
    gb.set(SURF.PAINT, [0.2, 0.3, 0.3], 0.5, 0, 0); gb.dirAO(wallDir[0], 0, wallDir[2], 0.4);
    gb.sweep([P(-0.1, 0.55, 0.45), P(0.55, 0.55, 0.45)], 0.2, 14, true, true);
    gb.set(SURF.PAINT, [0.36, 0.2, 0.16], 0.5, 0, 1);
    gb.sweep([P(-0.55, 0.55, 0.45), P(-0.12, 0.55, 0.45)], 0.27, 16, true, true);
    gb.set(SURF.STEEL, [0.3, 0.3, 0.32], 0.7, 0);
    gb.sweep([P(-0.34, 0.55, 0.45), P(-0.34, 1.0, 0.45)], 0.1, 12, true, false);
    for (let i = 0; i < 3; i++) gb.sweep([P(0.1 + i * 0.12, 0.55, 0.45), P(0.12 + i * 0.12, 0.55, 0.45)], 0.215, 14, true, true);
    pipeTo([P(-0.34, 1.0, 0.45), P(-0.34, 1.6, 0.45), P(-0.34, 1.6, 0.0)], 0.1, [0.42, 0.43, 0.44]);
    pipeTo([P(-0.45, 0.55, 0.45), P(-0.45, 0.35, 0.3), P(-1.0, 0.35, 0.3), P(-1.0, 0.35, 0.0)], 0.07, [0.4, 0.22, 0.14]);
  } else if (kind === 2) {
    gb.set(SURF.PAINT, [0.3, 0.32, 0.3], 0.5, 0, 0); gb.dirAO(wallDir[0], 0, wallDir[2], 0.45);
    gb.sweep([P(0, 0.1, 0.55), P(0, H - 0.4, 0.55)], 0.42, 18, true, true);
    gb.sweep([P(0, H - 0.4, 0.55), P(0, H - 0.3, 0.55)], 0.32, 18, true, true);
    gb.set(SURF.STEEL, [0.26, 0.26, 0.27], 0.8, 0);
    for (let i = 0; i < 4; i++) gb.sweep([P(0, 0.5 + i * ((H - 1.2) / 3), 0.55), P(0, 0.54 + i * ((H - 1.2) / 3), 0.55)], 0.435, 18, true, true);
    O(0.0, 1.2, 0.99, 0.02, 0.6, 0.012);
    gb.set(SURF.FIX, [0.2, 0.3, 0.2], 0, 0, 0); O(0.0, 1.0, 0.995, 0.008, 0.35, 0.004);
    pipeTo([P(0.42, 1.8, 0.55), P(0.7, 1.8, 0.4), P(0.7, 1.8, 0.0)], 0.06, [0.42, 0.43, 0.44]);
    pipeTo([P(0, H - 0.3, 0.55), P(0, H - 0.1, 0.55), P(0, H - 0.1, 0.0)], 0.08, [0.78, 0.76, 0.68], SURF.LAG);
  } else if (kind === 3) {
    gb.set(SURF.PAINT, [0.55, 0.56, 0.54], 0.5, 0, 0); gb.dirAO(wallDir[0], 0, wallDir[2], 0.45);
    O(0, 1.55, 0.3, 0.55, 0.4, 0.3);
    gb.set(SURF.STEEL, [0.12, 0.12, 0.13], 0.5, 0);
    for (let i = 0; i < 8; i++) O(-0.2, 1.3 + i * 0.07, 0.605, 0.3, 0.012, 0.01);
    gb.sweep([P(0.38, 1.55, 0.6), P(0.38, 1.55, 0.63)], 0.09, 14, true, true);
    O(0, 0.7, 0.3, 0.5, 0.5, 0.26);
    gb.set(SURF.PAINT, [0.3, 0.31, 0.3], 0.5, 0, 0);
    O(0, 0.7, 0.3, 0.5, 0.5, 0.26);
    pipeTo([P(0, 1.95, 0.3), P(0, H - 0.05, 0.3)], 0.22, [0.5, 0.5, 0.48]);
  } else {
    gb.set(SURF.PAINT, [0.22, 0.24, 0.23], 0.5, 0, 0); gb.dirAO(wallDir[0], 0, wallDir[2], 0.4);
    O(0, 1.45, 0.07, 0.62, 0.62, 0.07);
    for (let i = 0; i < 4; i++) {
      const dc = P(-0.4 + i * 0.27, 1.75, 0.145);
      gb.set(SURF.STEEL, [0.3, 0.3, 0.3], 0.5, 0); gb.disc(dc, [F.n[0], 0, F.n[1]], 0.075, 0.012, 14);
      gb.set(SURF.DIAL, [1, 1, 1], rng.next()); gb.unit = true;
      const f = P(-0.4 + i * 0.27, 1.75, 0.16);
      const tx = F.al[0], tz = F.al[1];
      gb.quadN([f[0] - tx * 0.065, f[1] - 0.065, f[2] - tz * 0.065], [f[0] + tx * 0.065, f[1] - 0.065, f[2] + tz * 0.065], [f[0] + tx * 0.065, f[1] + 0.065, f[2] + tz * 0.065], [f[0] - tx * 0.065, f[1] + 0.065, f[2] - tz * 0.065], F.n[0], 0, F.n[1]);
    }
    gb.set(SURF.STEEL, [0.12, 0.12, 0.12], 0.4, 0);
    for (let i = 0; i < 6; i++) O(-0.45 + i * 0.18, 1.2, 0.16, 0.02, 0.05, 0.02);
    pipeTo([P(0.3, 2.07, 0.07), P(0.3, H - 0.1, 0.07), P(0.3, H - 0.1, 0.0)], 0.03, [0.09, 0.09, 0.095], SURF.CABLE);
    pipeTo([P(-0.3, 0.83, 0.07), P(-0.3, 0.4, 0.07), P(-0.3, 0.4, 0.0)], 0.03, [0.09, 0.09, 0.095], SURF.CABLE);
  }
}

const VH = 2.35;
export function addDoor(gb: GB, world: World, cell: Cell, out: ChunkOut) {
  const d = cell.door!;
  void world;
  const hw = cell.hw;
  const x0 = cell.cx - hw, z0 = cell.cz - hw;
  const uc = (d.axis === 0 ? cell.cx : cell.cz) + d.off;
  const mk = (u: number, y: number, dd: number): V3 => (d.axis === 0 ? [u, y, z0 - dd] : [x0 - dd, y, u]);
  const nv = (du: number, dy: number, dd: number): V3 => (d.axis === 0 ? [du, dy, -dd] : [-dd, dy, du]);
  const Q = (a: V3, b: V3, c: V3, e: V3, n: V3) => gb.quadN(a, b, c, e, n[0], n[1], n[2]);
  const oh = 2.1, ow = 0.45, rev = 0.22, vw = 0.8, vd = 0.97;
  const brick = cell.dist === D.BRICK;
  const wallCol: V3 = brick ? [0.82, 0.79, 0.74] : [0.86, 0.84, 0.78];
  gb.set(brick ? SURF.BRICK : SURF.CONC, wallCol, 0.4, cell.H, 0);
  gb.ao = 0.75;
  Q(mk(uc - ow, 0, 0), mk(uc - ow, 0, rev), mk(uc - ow, oh, rev), mk(uc - ow, oh, 0), nv(1, 0, 0));
  Q(mk(uc + ow, 0, 0), mk(uc + ow, 0, rev), mk(uc + ow, oh, rev), mk(uc + ow, oh, 0), nv(-1, 0, 0));
  Q(mk(uc - ow, oh, 0), mk(uc + ow, oh, 0), mk(uc + ow, oh, rev), mk(uc - ow, oh, rev), nv(0, -1, 0));
  gb.set(SURF.PAINT, [d.color[0] * 0.8, d.color[1] * 0.8, d.color[2] * 0.8], 0.6, 0, 0);
  gb.ao = 0.9;
  const yw = d.axis === 0 ? 0 : Math.PI / 2;
  const tc = (u: number, y: number, hu: number, hy: number) => { const p = mk(u, y, -0.015); gb.ob(p[0], p[1], p[2], d.axis === 0 ? hu : 0.02, hy, d.axis === 0 ? 0.02 : hu, 0); void yw; };
  tc(uc - ow - 0.03, oh / 2 + 0.03, 0.035, oh / 2 + 0.03); tc(uc + ow + 0.03, oh / 2 + 0.03, 0.035, oh / 2 + 0.03); tc(uc, oh + 0.04, ow + 0.065, 0.035);
  gb.set(SURF.STEEL, [0.3, 0.3, 0.3], 0.5, 0);
  const sp = mk(uc, 0.012, rev / 2);
  gb.ob(sp[0], sp[1], sp[2], d.axis === 0 ? ow : rev / 2, 0.012, d.axis === 0 ? rev / 2 : ow, 0);
  const dark = d.locked;
  gb.set(dark ? SURF.VOID : SURF.VEST, [0.8, 0.78, 0.72], d.kind === "plain" ? 0.2 : 0.5, 0, 0);
  gb.ao = 1;
  const Hv = VH;
  const vf = (u0: number, u1: number, y0: number, y1: number, dd: number, n: V3) => Q(mk(u0, y0, dd), mk(u1, y0, dd), mk(u1, y1, dd), mk(u0, y1, dd), n);
  vf(uc - vw, uc - ow, 0, Hv, rev, nv(0, 0, 1)); vf(uc + ow, uc + vw, 0, Hv, rev, nv(0, 0, 1)); vf(uc - ow, uc + ow, oh, Hv, rev, nv(0, 0, 1));
  vf(uc - vw, uc + vw, 0, Hv, vd, nv(0, 0, -1));
  Q(mk(uc - vw, 0, rev), mk(uc + vw, 0, rev), mk(uc + vw, 0, vd), mk(uc - vw, 0, vd), nv(0, 1, 0));
  Q(mk(uc - vw, Hv, rev), mk(uc + vw, Hv, rev), mk(uc + vw, Hv, vd), mk(uc - vw, Hv, vd), nv(0, -1, 0));
  Q(mk(uc - vw, 0, rev), mk(uc - vw, 0, vd), mk(uc - vw, Hv, vd), mk(uc - vw, Hv, rev), nv(1, 0, 0));
  Q(mk(uc + vw, 0, rev), mk(uc + vw, 0, vd), mk(uc + vw, Hv, vd), mk(uc + vw, Hv, rev), nv(-1, 0, 0));
  const hinge = mk(uc - ow, 0, 0.15);
  out.doors.push({ door: d, cell, hinge, baseYaw: d.axis === 0 ? 0 : -Math.PI / 2, sign: d.axis === 0 ? 1 : -1 });
}
export function doorOpenYaw(inst: DoorInst, phi: number) { return inst.baseYaw + phi * inst.sign; }

export function makeLeaf(d: Door): THREE.BufferGeometry {
  const gb = new GB();
  const W = 0.89, Hh = 2.095, T = 0.025;
  gb.set(SURF.DOOR, d.color, d.style, d.exit, hash01(d.seed, 3));
  gb.ex2 = d.window ? 1 : 0;
  const uv = (pts: V3[], uvs: number[][], n: V3) => {
    const a = pts[0], b = pts[1], c = pts[2];
    const cx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const cy = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const cz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const ord = cx * n[0] + cy * n[1] + cz * n[2] >= 0 ? [0, 1, 2, 3] : [0, 3, 2, 1];
    const i = gb.n;
    for (const k of ord) gb.vert(pts[k][0], pts[k][1], pts[k][2], n[0], n[1], n[2], uvs[k][0], uvs[k][1]);
    void i;
    gb.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const front: V3[] = [[0, 0.02, T], [W, 0.02, T], [W, Hh, T], [0, Hh, T]];
  uv(front, [[0, 0.02], [W, 0.02], [W, Hh], [0, Hh]], [0, 0, 1]);
  gb.p = d.style; gb.q = d.exit;
  uv([[0, 0.02, -T], [W, 0.02, -T], [W, Hh, -T], [0, Hh, -T]], [[W, 0.02], [0, 0.02], [0, Hh], [W, Hh]], [0, 0, -1]);
  gb.q = 0;
  const side = (p: V3[], n: V3) => uv(p, [[0, 0], [1, 0], [1, 1], [0, 1]], n);
  gb.ex2 = 0;
  side([[W, 0.02, -T], [W, 0.02, T], [W, Hh, T], [W, Hh, -T]], [1, 0, 0]);
  side([[0, 0.02, -T], [0, 0.02, T], [0, Hh, T], [0, Hh, -T]], [-1, 0, 0]);
  side([[0, Hh, -T], [W, Hh, -T], [W, Hh, T], [0, Hh, T]], [0, 1, 0]);
  side([[0, 0.02, -T], [W, 0.02, -T], [W, 0.02, T], [0, 0.02, T]], [0, -1, 0]);
  gb.set(SURF.STEEL, [0.22, 0.22, 0.22], 0.7, 0);
  for (const s of [-1, 1]) {
    gb.ob(W - 0.08, 1.02, s * (T + 0.02), 0.012, 0.05, 0.012, 0);
    gb.ob(W - 0.1, 1.07, s * (T + 0.045), 0.06, 0.01, 0.01, 0);
    gb.ob(W - 0.08, 1.2, s * (T + 0.006), 0.03, 0.05, 0.004, 0);
  }
  if (d.exit) for (const s of [-1, 1]) { gb.ob(0.33, 2.0, s * (T + 0.028), 0.13, 0.028, 0.026, 0); gb.ob(0.5, 2.045, s * (T + 0.04), 0.1, 0.007, 0.007, 0); }
  for (const y of [0.3, 1.1, 1.8]) gb.ob(0.012, y, T + 0.006, 0.014, 0.05, 0.007, 0);
  return gb.geometry();
}

export function addProps(gb: GB, cell: Cell, out: ChunkOut) {
  const F = wallFrame(cell, cell.propSide);
  const H = cell.H;
  void H;
  for (const pr of cell.props) {
    const rng = new RNG(pr.seed);
    const P = (u: number, y: number, d: number): V3 => [F.x0 + F.al[0] * (pr.t + u) + F.n[0] * d, y, F.z0 + F.al[1] * (pr.t + u) + F.n[1] * d];
    const yaw = yawOf(F.al[0], F.al[1]) + pr.rot * 0.5;
    const wd: V3 = [-F.n[0], 0, -F.n[1]];
    const O = (u: number, y: number, d: number, hu: number, hy: number, hd: number, rot = 0, roll = 0) => { const p = P(u, y, d); gb.ob(p[0], p[1], p[2], hu, hy, hd, yaw + rot, roll); };
    gb.dirAO(wd[0], 0, wd[2], 0.4);
    switch (pr.kind) {
      case "box": case "crate": {
        const w = rng.range(0.38, 0.6), h = rng.range(0.28, 0.5), dd = rng.range(0.3, 0.46);
        const wood = pr.kind === "crate";
        gb.set(wood ? SURF.WOOD : SURF.CARD, wood ? [0.55, 0.45, 0.3] : [0.62, 0.5, 0.36], rng.next(), 0, 0); gb.dirAO(wd[0], 0, wd[2], 0.45);
        O(0, h / 2, dd / 2 + 0.03, w / 2, h / 2, dd / 2);
        if (!wood) { gb.set(SURF.CARD, [0.35, 0.28, 0.2], 0.1, 0, 0); O(0, h + 0.002, dd / 2 + 0.03, 0.012, 0.002, dd / 2); }
        if (rng.next() < 0.4) { gb.set(wood ? SURF.WOOD : SURF.CARD, wood ? [0.5, 0.42, 0.28] : [0.66, 0.54, 0.4], rng.next(), 0, 0); O(0.02, h + 0.17, dd / 2 + 0.03, w / 2 - 0.05, 0.17, dd / 2 - 0.03, 0.15); }
        const p = P(0, h * 0.6, dd / 2 + 0.03);
        out.boxes.push({ id: pr.id, x: p[0], y: h * 0.6, z: p[2], loot: pr.loot });
        break;
      }
      case "barrel": {
        const cols: V3[] = [[0.2, 0.28, 0.4], [0.3, 0.14, 0.1], [0.12, 0.12, 0.13], [0.25, 0.32, 0.22]];
        const c = cols[pr.seed % 4];
        const p = P(0, 0, 0.32);
        gb.set(SURF.PAINT, c, rng.next(), 0, 1);
        gb.sweep([[p[0], 0.0, p[2]], [p[0], 0.88, p[2]]], 0.29, 16, true, true);
        gb.set(SURF.STEEL, [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], 0.8, 0);
        for (const y of [0.1, 0.44, 0.78]) gb.sweep([[p[0], y, p[2]], [p[0], y + 0.03, p[2]]], 0.298, 16, true, true);
        gb.sweep([[p[0], 0.88, p[2]], [p[0], 0.9, p[2]]], 0.3, 16, true, true);
        break;
      }
      case "trolley": {
        gb.set(SURF.STEEL, [0.3, 0.32, 0.3], 0.7, 0); gb.dirAO(wd[0], 0, wd[2], 0.4);
        O(0, 0.32, 0.36, 0.55, 0.018, 0.3);
        gb.set(SURF.WOOD, [0.5, 0.4, 0.28], 0.4, 0, 0); O(0, 0.35, 0.36, 0.53, 0.012, 0.28);
        gb.set(SURF.STEEL, [0.12, 0.12, 0.12], 0.4, 0);
        for (const [u, d] of [[-0.45, 0.12], [-0.45, 0.6], [0.45, 0.12], [0.45, 0.6]]) { const p = P(u, 0.1, d); gb.sweep([[p[0] - F.n[0] * 0.015, p[1], p[2] - F.n[1] * 0.015], [p[0] + F.n[0] * 0.015, p[1], p[2] + F.n[1] * 0.015]].map((q) => q as V3), 0.09, 10, true, true); }
        const h0 = P(-0.55, 0.3, 0.36), h1 = P(-0.58, 1.0, 0.36);
        gb.sweep([h0, h1], 0.012, 6, true, true);
        const k = rng.next();
        if (k < 0.5) { gb.set(SURF.CARD, [0.6, 0.48, 0.34], 0.2, 0, 0); O(0.1, 0.58, 0.36, 0.28, 0.21, 0.24, 0.2); }
        else if (k < 0.8) { gb.set(SURF.STEEL, [0.2, 0.2, 0.22], 0.9, 0); gb.sweep([P(0.15, 0.36, 0.36), P(0.15, 0.5, 0.36)], 0.12, 10, true, true); O(-0.2, 0.42, 0.36, 0.18, 0.06, 0.1); }
        break;
      }
      case "ladder": {
        gb.set(SURF.STEEL, [0.45, 0.46, 0.46], 0.5, 0);
        for (const s of [-0.22, 0.22]) { O(s, 0.75, 0.28, 0.017, 0.76, 0.012, 0, 0.2); }
        for (let i = 0; i < 5; i++) O(0, 0.3 + i * 0.28, 0.3 - i * 0.045, 0.22, 0.01, 0.045, 0, 0.0);
        break;
      }
      case "toolbox": {
        gb.set(SURF.PAINT, rng.next() < 0.5 ? [0.5, 0.15, 0.1] : [0.3, 0.32, 0.3], rng.next(), 0, 1);
        O(0, 0.1, 0.16, 0.22, 0.1, 0.1, 0.3);
        gb.set(SURF.STEEL, [0.4, 0.4, 0.4], 0.5, 0); O(0, 0.215, 0.16, 0.12, 0.012, 0.012, 0.3);
        break;
      }
      case "chair": {
        gb.set(SURF.STEEL, [0.28, 0.3, 0.3], 0.6, 0);
        O(0, 0.44, 0.24, 0.2, 0.012, 0.2); O(0, 0.7, 0.07, 0.2, 0.18, 0.008, 0, -0.12);
        for (const [u, d] of [[-0.18, 0.08], [0.18, 0.08], [-0.18, 0.4], [0.18, 0.4]]) O(u, 0.22, d, 0.008, 0.22, 0.008);
        break;
      }
      case "wood": {
        gb.set(SURF.WOOD, [0.55, 0.44, 0.3], rng.next(), 0, 0);
        for (let i = 0; i < 6; i++) O(rng.range(-0.1, 0.1), 0.03 + (i % 3) * 0.055, 0.28 + rng.range(-0.05, 0.05), 0.55, 0.025, 0.07, rng.range(-0.12, 0.12));
        break;
      }
      case "cord": {
        gb.set(SURF.CABLE, rng.next() < 0.5 ? [0.55, 0.38, 0.08] : [0.12, 0.12, 0.12]);
        const pts: V3[] = [];
        for (let i = 0; i < 9; i++) pts.push(P(-1 + i * 0.25, 0.016, 0.25 + 0.6 * Math.sin(i * 1.3 + pr.seed) * 0.5 + 0.35));
        gb.dirAO(0, 0, 0, 0); gb.ao = 0.9; gb.aoFn = null;
        gb.sweep(pts, 0.014, 6);
        break;
      }
      case "scrap": {
        gb.set(SURF.CARD, [0.8, 0.78, 0.7], 0.9, 0, 0); gb.ao = 0.9;
        for (let i = 0; i < 5; i++) { const p = P(rng.range(-0.8, 0.8), 0.004 + i * 0.001, rng.range(0.2, 1.1)); const a = rng.range(0, 6.28), s = rng.range(0.05, 0.11); gb.quadN([p[0] + Math.cos(a) * s, p[1], p[2] + Math.sin(a) * s], [p[0] - Math.sin(a) * s, p[1], p[2] + Math.cos(a) * s], [p[0] - Math.cos(a) * s, p[1], p[2] - Math.sin(a) * s], [p[0] + Math.sin(a) * s, p[1], p[2] - Math.cos(a) * s], 0, 1, 0); }
        break;
      }
      case "glass": {
        gb.set(SURF.STEEL, [0.65, 0.75, 0.75], 0.9, 0); gb.ao = 1;
        for (let i = 0; i < 9; i++) { const p = P(rng.range(-0.5, 0.5), 0.003, rng.range(0.4, 1.2)); const a = rng.range(0, 6.28), s = rng.range(0.012, 0.03); gb.quadN([p[0] + Math.cos(a) * s, p[1], p[2] + Math.sin(a) * s], [p[0] - Math.sin(a) * s * 0.5, p[1] + 0.004, p[2] + Math.cos(a) * s * 0.5], [p[0] - Math.cos(a) * s, p[1], p[2] - Math.sin(a) * s], [p[0], p[1] + 0.002, p[2]], 0, 1, 0); }
        break;
      }
    }
  }
}

export function addCrawl(gb: GB, cell: Cell) {
  const rng = new RNG(hash32(cell.i, cell.j, 777));
  const H = cell.H;
  const cols: V3[] = [[0.07, 0.07, 0.075], [0.12, 0.1, 0.09], [0.2, 0.08, 0.07], [0.1, 0.12, 0.1]];
  for (let i = 0; i < 26; i++) {
    const x = cell.cx + rng.range(-2.4, 2.4) * (cell.arms[0] || cell.arms[2] ? 1 : 0.5) + (cell.arms[0] || cell.arms[2] ? 0 : rng.range(-0.8, 0.8));
    const z = cell.cz + rng.range(-2.4, 2.4) * (cell.arms[1] || cell.arms[3] ? 1 : 0.5) + (cell.arms[1] || cell.arms[3] ? 0 : rng.range(-0.8, 0.8));
    const low = rng.range(0.35, 1.0);
    const pts: V3[] = [];
    for (let s = 0; s <= 5; s++) { const t = s / 5; pts.push([x + Math.sin(t * 3 + i) * 0.12, H - t * (H - low), z + Math.cos(t * 2.3 + i * 2) * 0.12]); }
    gb.set(SURF.CABLE, rng.pick(cols));
    gb.ao = 0.8;
    gb.sweep(pts, rng.range(0.008, 0.02), 4);
  }
  gb.set(SURF.STEEL, [0.3, 0.3, 0.3], 0.5, 0);
  void norm;
}
