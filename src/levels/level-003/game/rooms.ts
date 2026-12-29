// Special rooms: a 0.4 m heightfield grid (collision, light occlusion, auto-built brick shell) plus hand-authored decor closures.
import { CHM, RES, RN, SURF as S, RNG, hash32, type LightSrc, type RoomKind, type V3 } from "./core";
import { GB } from "./gb";
import * as D from "./decor";
import { laySanct } from "./sanctum";

export interface RoomSpec { kind: RoomKind; variant: number; cx: number; cz: number; doors: number[]; seed: number; exitTo: "l4" | "l5" }
export const ROOM_SPAN: Record<RoomKind, { lo: number; hi: number; doorP: number }> = {
  gen: { lo: 2, hi: 5, doorP: 0.5 }, boil: { lo: 2, hi: 5, doorP: 0.45 }, asm: { lo: 1, hi: 6, doorP: 0.65 }, hall: { lo: 1, hi: 6, doorP: 0.55 },
  elev: { lo: 3, hi: 4, doorP: 0 }, sanct: { lo: 4, hi: 4, doorP: 0 },
};
export const F_FREE = 1, F_NOWALL = 2, F_GRATE = 4, F_NOCEIL = 8, F_PAVE = 16, F_PLATE = 32, F_TEMP = 64;

export interface Emitter { kind: string; x: number; y: number; z: number; r: number; col?: V3; I?: number; id?: number }
export interface ItemSpawn { id: string; x: number; y: number; z: number; key: string }
export interface Mover { x0: number; z0: number; x1: number; z1: number; y: number; speed: number; n: number; size: number }
export interface DynSpec { name: string; gb: GB; pivot: V3; mode: "spin" | "slide" | "leaf"; axis: V3; speed: number; amp: number; phase: number }
export interface WorkCtx { plan: RoomPlan; dyn(name: string, pivot: V3, mode: "spin" | "slide" | "leaf", axis: V3, speed: number, amp: number, phase?: number): GB }
export type Work = (g: GB, c: WorkCtx) => void;
interface Ramp { x0: number; z0: number; x1: number; z1: number; y0: number; y1: number; axis: 0 | 1 }
interface Deck { x0: number; z0: number; x1: number; z1: number; y: number }

export class RoomPlan {
  ox: number; oz: number;
  fl = new Float32Array(RN * RN); cl = new Float32Array(RN * RN); fg = new Uint8Array(RN * RN);
  ramps: Ramp[] = []; decks: Deck[] = [];
  lights: LightSrc[] = []; emit: Emitter[] = []; items: ItemSpawn[] = []; movers: Mover[] = [];
  work: Work[] = [];
  rng: RNG;
  wall = { surf: S.BRICK as number, tint: [0.34, 0.34, 0.33] as V3, bond: 0, soot: 0.3, seed: 0.3 };
  ceilTint: V3 = [0.5, 0.5, 0.48];
  lmH = 4.5;
  fog = 1;
  elevDoor: { x: number; z: number; fx: number; fz: number; cells: number[] } | null = null;
  elevOpen = false;
  nItem = 0;
  constructor(public spec: RoomSpec) {
    this.ox = spec.cx * CHM; this.oz = spec.cz * CHM;
    this.rng = new RNG(spec.seed);
  }
  idx(x: number, z: number) { return Math.floor(z / RES) * RN + Math.floor(x / RES); }
  private rng2(x0: number, z0: number, x1: number, z1: number): [number, number, number, number] {
    const c = (v: number, hi: number) => Math.max(0, Math.min(hi, Math.round(v / RES)));
    return [c(x0, RN), c(z0, RN), c(x1, RN), c(z1, RN)];
  }
  carve(x0: number, z0: number, x1: number, z1: number, f: number, c: number, flags = 0) {
    const [i0, j0, i1, j1] = this.rng2(x0, z0, x1, z1);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = j * RN + i; this.fl[k] = f; this.cl[k] = c; this.fg[k] = F_FREE | flags; }
  }
  floor(x0: number, z0: number, x1: number, z1: number, f: number) { const [i0, j0, i1, j1] = this.rng2(x0, z0, x1, z1); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) this.fl[j * RN + i] = f; }
  ceil(x0: number, z0: number, x1: number, z1: number, c: number) { const [i0, j0, i1, j1] = this.rng2(x0, z0, x1, z1); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) this.cl[j * RN + i] = c; }
  flag(x0: number, z0: number, x1: number, z1: number, flags: number, on = true) { const [i0, j0, i1, j1] = this.rng2(x0, z0, x1, z1); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { if (on) this.fg[j * RN + i] |= flags; else this.fg[j * RN + i] &= ~flags; } }
  block(x0: number, z0: number, x1: number, z1: number) { const [i0, j0, i1, j1] = this.rng2(x0, z0, x1, z1); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) this.fg[j * RN + i] = F_NOWALL; }
  add(w: Work) { this.work.push(w); }
  L(x: number, z: number, y: number, R: number, I: number, ch: 0 | 1 | 2 = 0) { this.lights.push({ x: this.ox + x, z: this.oz + z, y, R, I, ch }); }
  em(kind: string, x: number, y: number, z: number, r = 12, col?: V3, I = 0, id = 0) { this.emit.push({ kind, x: this.ox + x, y, z: this.oz + z, r, col, I, id }); }
  item(id: string, x: number, y: number, z: number) { this.items.push({ id, x: this.ox + x, y, z: this.oz + z, key: `${this.spec.cx},${this.spec.cz},${this.nItem++}` }); }

  free(wx: number, wz: number): boolean {
    const i = Math.floor((wx - this.ox) / RES), j = Math.floor((wz - this.oz) / RES);
    if (i < 0 || j < 0 || i >= RN || j >= RN) return false;
    const f = this.fg[j * RN + i];
    return (f & F_FREE) !== 0 && (f & F_TEMP) === 0;
  }
  lightFree(wx: number, wz: number): boolean {
    const i = Math.floor((wx - this.ox) / RES), j = Math.floor((wz - this.oz) / RES);
    if (i < 0 || j < 0 || i >= RN || j >= RN) return false;
    return (this.fg[j * RN + i] & F_FREE) !== 0;
  }
  floorAt(wx: number, wz: number, py: number): number {
    const x = wx - this.ox, z = wz - this.oz;
    const i = Math.floor(x / RES), j = Math.floor(z / RES);
    let best = i < 0 || j < 0 || i >= RN || j >= RN ? 0 : this.fl[j * RN + i];
    for (const d of this.decks) if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1 && d.y <= py + 0.6 && d.y > best) best = d.y;
    for (const r of this.ramps) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) {
      const t = r.axis === 1 ? (z - r.z0) / (r.z1 - r.z0) : (x - r.x0) / (r.x1 - r.x0);
      const y = r.y0 + (r.y1 - r.y0) * t;
      if (y <= py + 0.6 && y > best) best = y;
    }
    return best;
  }
  ceilAt(wx: number, wz: number, py: number): number {
    const x = wx - this.ox, z = wz - this.oz;
    const i = Math.floor(x / RES), j = Math.floor(z / RES);
    let c = i < 0 || j < 0 || i >= RN || j >= RN ? 3 : this.cl[j * RN + i];
    for (const d of this.decks) if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1 && d.y > py + 0.6) c = Math.min(c, d.y - 0.15);
    return c;
  }
  setElev(open: boolean) { this.elevOpen = open; if (this.elevDoor) for (const k of this.elevDoor.cells) { if (open) this.fg[k] &= ~F_TEMP; else this.fg[k] |= F_TEMP; } }
}

function shellWork(p: RoomPlan): Work[] {
  const N = RN, cs = RES;
  const fr = (k: number) => (p.fg[k] & F_FREE) !== 0 || ((p.fg[k] & F_NOWALL) !== 0 && p.cl[k] > p.fl[k]);
  const wallPass = (g: GB, kind: number) => {
    const W = p.wall;
    for (let dir = 0; dir < 4; dir++) {
      const horiz = dir % 2 === 0;
      for (let a = 0; a < N; a++) {
        let start = -1, lo = 0, hi = 0;
        const flush = (b: number) => {
          if (start < 0) return;
          const b0 = start * cs, b1 = b * cs;
          let line: number;
          if (horiz) line = dir === 0 ? (a + 1) * cs : a * cs; else line = dir === 1 ? (a + 1) * cs : a * cs;
          const nx = dir === 0 ? -1 : dir === 2 ? 1 : 0, nz = dir === 1 ? -1 : dir === 3 ? 1 : 0;
          const A: V3 = horiz ? [line, lo, b0] : [b0, lo, line], B: V3 = horiz ? [line, lo, b1] : [b1, lo, line];
          const C: V3 = horiz ? [line, hi, b1] : [b1, hi, line], Dd: V3 = horiz ? [line, hi, b0] : [b0, hi, line];
          if (kind === 0) {
            g.set(W.surf, W.tint, W.bond, W.seed, W.soot); g.cornerAO(lo, hi, 0.5);
            g.quadN(A, B, C, Dd, nx, 0, nz);
            if (hi - lo > 1.2) {
              g.set(S.CONC, [0.6, 0.58, 0.54], 3, 0.4, 0.4); g.aoFn = null;
              const t = 0.07;
              if (horiz) g.box(Math.min(line, line + nx * t), lo, b0, Math.max(line, line + nx * t), lo + 0.26, b1, 63 & ~(nx > 0 ? 2 : 1) & ~8 & ~32 & ~16);
              else g.box(b0, lo, Math.min(line, line + nz * t), b1, lo + 0.26, Math.max(line, line + nz * t), 63 & ~(nz > 0 ? 32 : 16) & ~8 & ~1 & ~2);
            }
          } else {
            g.set(kind === 1 ? S.CONC : S.CONC, kind === 1 ? [0.62, 0.6, 0.56] : [0.5, 0.49, 0.46], kind === 1 ? 3 : 2, 0.7, 0.5); g.aoFn = null;
            g.quadN(A, B, C, Dd, nx, 0, nz);
          }
          start = -1;
        };
        for (let b = 0; b <= N; b++) {
          let seg: [number, number] | null = null;
          if (b < N) {
            const i = horiz ? a : b, j = horiz ? b : a, k = j * N + i;
            if (fr(k)) {
              const ni = i + (dir === 0 ? 1 : dir === 2 ? -1 : 0), nj = j + (dir === 1 ? 1 : dir === 3 ? -1 : 0);
              const out = ni < 0 || nj < 0 || ni >= N || nj >= N;
              const nk = out ? -1 : nj * N + ni;
              if (kind === 0 && !out && !fr(nk)) seg = [p.fl[k], p.cl[k]];
              else if (!out && fr(nk)) {
                if (kind === 1 && p.fl[nk] > p.fl[k] + 0.004) seg = [p.fl[k], p.fl[nk]];
                else if (kind === 2 && p.cl[nk] < p.cl[k] - 0.004) seg = [p.cl[nk], p.cl[k]];
              }
            }
          }
          if (seg && start >= 0 && Math.abs(seg[0] - lo) < 0.002 && Math.abs(seg[1] - hi) < 0.002) continue;
          flush(b);
          if (seg) { start = b; lo = seg[0]; hi = seg[1]; }
        }
      }
    }
  };
  const flat = (g: GB, ceil: boolean) => {
    for (let j = 0; j < N; j++) {
      let start = -1, y = 0, key = -1;
      const flush = (i: number) => {
        if (start < 0) return;
        const x0 = start * cs, x1 = i * cs, z0 = j * cs, z1 = (j + 1) * cs;
        if (ceil) { g.set(S.CONC, p.ceilTint, 1, 0.5, 0.5); g.aoFn = null; g.quadN([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], 0, -1, 0); }
        else {
          if (key === 0) g.set(S.FLOOR, [1, 1, 1], 0, p.spec.seed % 100 / 100);
          else if (key === 4) g.set(S.GRATE, [1, 1, 1], 0, 0.3);
          else if (key === 16) g.set(S.FLOOR, [1, 1, 1], 3, 0.4);
          else g.set(S.FLOOR, [1, 1, 1], 2, 0.4);
          g.aoFn = null;
          g.quadN([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], 0, 1, 0);
        }
        start = -1;
      };
      for (let i = 0; i <= N; i++) {
        let ok = false, ny = 0, nk = 0;
        if (i < N) {
          const k = j * N + i, f = p.fg[k];
          ok = fr(k) && (ceil ? !(f & F_NOCEIL) : true);
          ny = ceil ? p.cl[k] : p.fl[k]; nk = f & (F_GRATE | F_PAVE | F_PLATE);
        }
        if (ok && start >= 0 && Math.abs(ny - y) < 0.002 && nk === key) continue;
        flush(i);
        if (ok) { start = i; y = ny; key = nk; }
      }
    }
  };
  return [(g) => wallPass(g, 0), (g) => { wallPass(g, 1); wallPass(g, 2); }, (g) => flat(g, false), (g) => flat(g, true)];
}

function doorways(p: RoomPlan, x0: number, z0: number, x1: number, z1: number, w = 0.8, ceilH = 2.4) {
  const d = p.spec.doors;
  for (let side = 0; side < 4; side++) {
    const idx = d[side];
    if (idx < 0) continue;
    const c = (idx + 0.5) * 4;
    if (side === 0) p.carve(x1 - 0.4, c - w, CHM, c + w, 0, ceilH);
    else if (side === 2) p.carve(0, c - w, x0 + 0.4, c + w, 0, ceilH);
    else if (side === 1) p.carve(c - w, z1 - 0.4, c + w, CHM, 0, ceilH);
    else p.carve(c - w, 0, c + w, z0 + 0.4, 0, ceilH);
    const [dx, dz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][side];
    const bx = side === 0 ? CHM : side === 2 ? 0 : c, bz = side === 1 ? CHM : side === 3 ? 0 : c;
    const lx = bx - dx * 2.2, lz = bz - dz * 2.2;
    p.L(lx, lz, 2.2, 4.5, 0.7, 0);
    p.add((g) => {
      D.bulb(g, lx, 2.28, lz, 1, 40 + side, 0.1);
      g.set(S.CONC, [0.45, 0.44, 0.42], 2, 0.3, 0.4);
      const t = 0.12, h0 = ceilH;
      if (side % 2 === 0) g.box(bx - dx * 0.6 - 0.1, h0, bz - w - t, bx - dx * 0.6 + 0.1, h0 + 0.18, bz + w + t, 63);
      else g.box(bx - w - t, h0, bz - dz * 0.6 - 0.1, bx + w + t, h0 + 0.18, bz - dz * 0.6 + 0.1, 63);
    });
  }
}

const LAMPCOL: V3 = [0.9, 0.95, 1.0];
function ceilingBeams(p: RoomPlan, x0: number, z0: number, x1: number, z1: number, y: number, step: number, axis: number) {
  p.add((g) => {
    g.set(S.CONC, [0.42, 0.41, 0.39], 2, 0.2, 0.5);
    for (let t = (axis === 0 ? x0 : z0) + step / 2; t < (axis === 0 ? x1 : z1); t += step) {
      if (axis === 0) g.box(t - 0.16, y - 0.4, z0, t + 0.16, y, z1, 63 & ~4); else g.box(x0, y - 0.4, t - 0.16, x1, y, t + 0.16, 63 & ~4);
    }
  });
}

function layGen(p: RoomPlan) {
  const v = p.spec.variant, r = p.rng;
  const X0 = 5.2, X1 = 26.8, Z0 = 6.8, Z1 = 25.2, CH = 4.1 + v * 0.3;
  p.carve(X0, Z0, X1, Z1, 0, CH);
  p.wall = { surf: S.BRICK, tint: v === 0 ? [0.36, 0.35, 0.34] : v === 1 ? [0.38, 0.25, 0.15] : [0.54, 0.42, 0.2], bond: 0, soot: 0.45, seed: 0.1 + v * 0.3 };
  p.ceilTint = [0.36, 0.35, 0.33]; p.lmH = 4.6;
  doorways(p, X0, Z0, X1, Z1);
  const gx = v === 2 ? 12.4 : 16, gz = v === 1 ? 17.4 : 15.6;
  const gx0 = gx - 4, gx1 = gx + 4, gz0 = gz - 2, gz1 = gz + 2;
  p.block(gx0, gz0, gx1, gz1);
  p.block(8.4, Z0, 20.4, Z0 + 0.9);
  p.block(X0, 12.0, X0 + 1.1, 18.4);
  p.block(X1 - 0.9, 10.0, X1, 17.2);
  p.flag(9, 21.2, 23, 22, F_GRATE);
  p.L(gx, gz, CH - 0.3, 8.5, 0.95, 0); p.L(X0 + 3, 21, 3.0, 5, 0.25, 0);
  p.em("gen", gx, 1.3, gz, 24); p.em("hum", 14, 1.8, Z0 + 0.6, 16); p.em("buzz", gx, CH - 0.3, gz, 14);
  const lamps: [number, number, V3, number][] = [[12.2, Z0 + 0.7, [1, 0.12, 0.06], 1], [13.2, Z0 + 0.7, [0.2, 1, 0.3], 0], [15.8, Z0 + 0.7, [1, 0.6, 0.1], 1], [gx1 - 0.6, gz0 - 0.05, [1, 0.1, 0.05], 1]];
  for (const l of lamps) { p.em("lamp", l[0], 1.9, l[1], 4, l[2], 0.5, l[3]); p.L(l[0], l[1] + 0.4, 1.9, 1.6, 0.14, 0); }
  p.add((g, c) => {
    g.ox = p.ox; g.oz = p.oz;
    g.set(S.CONC, [0.55, 0.54, 0.5], 3, 0.6, 0.6); g.box(gx0 - 0.1, 0, gz0 - 0.1, gx1 + 0.1, 0.55, gz1 + 0.1);
    D.bolts(g, gx0 + 0.2, 0.55, gz0 + 0.2, gx1 - 0.2, 0.55, gz1 - 0.2, 0.8);
    g.set(S.PAINT, D.PAINT.green, 0, 0.2, 0.55); g.box(gx0 + 1.6, 0.55, gz - 0.9, gx + 1.2, 1.55, gz + 0.9);
    for (let k = 0; k < 4; k++) { g.set(S.PAINT, [0.17, 0.25, 0.22], 0, 0.3, 0.5); g.box(gx0 + 1.9 + k * 0.62, 1.55, gz - 0.55, gx0 + 2.3 + k * 0.62, 2.1, gz + 0.55); g.set(S.STEEL, [0.2, 0.2, 0.2], 0, 0.5, 0.4); g.box(gx0 + 1.85 + k * 0.62, 2.1, gz - 0.6, gx0 + 2.35 + k * 0.62, 2.18, gz + 0.6); }
    g.set(S.PAINT, [0.14, 0.2, 0.18], 0, 0.1, 0.7); g.box(gx0 + 1.4, 0.4 + 0.15, gz - 1.0, gx + 1.3, 0.8, gz + 1.0);
    g.set(S.PAINT, [0.22, 0.28, 0.3], 0, 0.7, 0.35); g.lathe([gx + 1.2, 1.4, gz], [1, 0, 0], 2.5, 4, 24, (t) => 0.95 + 0.06 * Math.sin(t * 28), true, true);
    g.set(S.STEEL, [0.15, 0.15, 0.14], 0, 0.5, 0.5); g.box(gx + 2.2, 2.3, gz - 0.35, gx + 3.0, 2.8, gz + 0.35);
    g.set(S.PAINT, [0.3, 0.27, 0.24], 0, 0.9, 0.9); g.box(gx0 + 2.3, 2.18, gz - 0.2, gx0 + 2.7, 2.4, gz + 0.2); g.box(gx0 + 2.3, 2.4, gz - 0.2, gx0 + 2.7, CH, gz + 0.2);
    const fw = c.dyn("flywheel", [gx0 + 0.9, 1.5, gz], "spin", [1, 0, 0], 0.7, 0, 0);
    fw.set(S.STEEL, [0.17, 0.17, 0.16], 0, 0.3, 0.55);
    fw.lathe([gx0 + 0.65, 1.5, gz], [1, 0, 0], 0.5, 3, 28, (t) => (t < 0.15 || t > 0.85 ? 1.12 : 0.98), true, true);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; fw.sweep([[gx0 + 0.9, 1.5, gz], [gx0 + 0.9, 1.5 + Math.cos(a) * 0.95, gz + Math.sin(a) * 0.95]], 0.07, 5); }
    fw.disc([gx0 + 0.3, 1.5, gz], [1, 0, 0], 0.18, 1.2, 12);
    g.set(S.PAINT, [0.24, 0.27, 0.26], 0, 0.5, 0.45); g.box(8.4, 0, Z0, 20.4, 2.9, Z0 + 0.22);
    g.set(S.BRICK, p.wall.tint, 0, 0.5, 0.4); g.box(8.4, 2.9, Z0, 20.4, CH, Z0 + 0.05, 16);
    for (let k = 0; k < 6; k++) D.dial(g, 9.2 + k * 0.95, 2.2, Z0 + 0.225, 1, 0.17, r.next());
    for (const l of lamps) { g.set(S.LAMP, l[2], 1, 60 + l[3] * 3, l[3] ? 1 : 0); g.box(l[0] - 0.05, 1.85, Z0 + 0.22, l[0] + 0.05, 1.95, Z0 + 0.27); }
    for (let k = 0; k < 4; k++) {
      const sx = 9.0 + k * 1.2;
      g.set(S.CERAMIC, [0.3, 0.3, 0.28]); g.box(sx - 0.2, 0.9, Z0 + 0.22, sx + 0.2, 1.7, Z0 + 0.26);
      g.set(S.BRASS, [0.55, 0.36, 0.17]); g.box(sx - 0.14, 0.95, Z0 + 0.26, sx - 0.1, 1.6, Z0 + 0.3); g.box(sx + 0.1, 0.95, Z0 + 0.26, sx + 0.14, 1.6, Z0 + 0.3);
      const open = (k + v) % 3 !== 0;
      g.segBox([sx, 1.0, Z0 + 0.3], open ? [sx + 0.32, 1.4, Z0 + 0.5] : [sx, 1.58, Z0 + 0.3], 0.04, 0.012);
      g.set(S.WOOD, [0.15, 0.08, 0.05]); g.box(sx - 0.03, open ? 1.38 : 1.58, Z0 + 0.3, sx + 0.03, open ? 1.45 : 1.68, Z0 + 0.46);
    }
    for (let k = 0; k < 3; k++) { g.set(S.BRASS, [0.62, 0.34, 0.17]); g.box(8.6, 3.0 + k * 0.28, Z0 + 0.3, 20.2, 3.07 + k * 0.28, Z0 + 0.42); for (let q = 0; q < 8; q++) D.insulator(g, 9.2 + q * 1.5, 3.03 + k * 0.28, Z0 + 0.22, [0, 0, 1], 0.1); }
    g.set(S.STEEL, [0.2, 0.19, 0.17], 0, 0.7, 0.8); g.box(21.2, 0, Z0, 22.6, 0.08, Z0 + 0.5); g.box(21.3, 0, Z0, 21.4, 2.4, Z0 + 0.2); g.box(22.4, 0, Z0, 22.5, 2.4, Z0 + 0.2);
    for (let k = 0; k < 4; k++) D.cable(g, [21.6 + k * 0.2, 2.4, Z0 + 0.12], [21.65 + k * 0.2, 1.4 - k * 0.08, Z0 + 0.35], 0.05, 0.02, [0.04, 0.04, 0.04], 0.4);
    for (let k = 0; k < 5; k++) D.cable(g, [gx + 2.3 + k * 0.06, 2.6, gz + (k - 2) * 0.1], [12 + k * 0.4, 2.6, Z0 + 0.3], 0.6 + k * 0.1, 0.03, [0.04, 0.04, 0.045], 0);
    g.set(S.VOID, [1, 1, 1]); g.box(9, -0.5, 21.2, 23, -0.49, 22, 4);
    g.set(S.RUBBER, [0.03, 0.03, 0.03]); for (let k = 0; k < 3; k++) g.sweep([[9, -0.3 + k * 0.05, 21.4 + k * 0.2], [23, -0.3 + k * 0.05, 21.4 + k * 0.2]], 0.05, 6);
    g.set(S.WOOD, [0.34, 0.25, 0.16], 0, 0.4); g.box(X0, 0.82, 12.0, X0 + 1.05, 0.9, 18.4); for (const z of [12.1, 18.2]) g.box(X0 + 0.05, 0, z, X0 + 0.15, 0.82, z + 0.1), g.box(X0 + 0.9, 0, z, X0 + 1.0, 0.82, z + 0.1);
    g.set(S.STEEL, [0.2, 0.2, 0.2], 0, 0.5, 0.5); g.box(X0 + 0.5, 0.9, 13.0, X0 + 0.85, 1.05, 13.3); g.box(X0 + 0.55, 1.05, 13.08, X0 + 0.8, 1.2, 13.22);
    for (let k = 0; k < 7; k++) { g.set(S.STEEL, [0.25, 0.22, 0.2], 0, 0.5, 0.6); g.ob(X0 + 0.5, 0.92, 14.2 + k * 0.5, 0.2, 0.012, 0.015, r.range(-0.5, 0.5)); }
    g.set(S.PAINT, D.PAINT.red, 0, 0.3, 0.7); g.box(X0 + 0.2, 0.9, 17.2, X0 + 0.7, 1.15, 17.9);
    g.set(S.STEEL, [0.18, 0.2, 0.2], 0, 0.4, 0.4);
    for (const z of [10.0, 13.5, 17.1]) g.box(X1 - 0.9, 0, z, X1 - 0.84, 2.1, z + 0.1);
    for (let s = 0; s < 4; s++) { g.set(S.STEEL, [0.2, 0.2, 0.19], 0, 0.4, 0.5); g.box(X1 - 0.9, 0.3 + s * 0.55, 10.0, X1, 0.34 + s * 0.55, 17.2); }
    for (let s = 0; s < 4; s++) for (let k = 0; k < 4; k++) {
      const z = 10.5 + k * 1.7 + r.range(-0.2, 0.2);
      if (r.chance(0.3)) continue;
      if (s === 1 || (s === 3 && k % 2)) { for (let b = 0; b < 5; b++) D.bottle(g, X1 - 0.5, 0.34 + s * 0.55, z - 0.4 + b * 0.18); } else D.crate(g, X1 - 0.5, 0.34 + s * 0.55, z, 0.5, 0.4, 0.9, 0, r.int(0, 1), r);
    }
    D.bulb(g, gx, CH - 0.35, gz, 1, 7, 0.35);
    D.conduit(g, [[X0 + 0.2, CH - 0.25, 8], [X0 + 0.2, CH - 0.25, 24]], 0.025);
    D.cable(g, [X0 + 1, CH - 0.2, 20], [X0 + 2.5, CH - 0.2, 22.5], 0.05, 0.02, [0.04, 0.04, 0.04], 0);
    g.ex2 = 0.5; D.cable(g, [22, CH - 0.2, 12], [22, CH - 1.5, 12.2], 0.0, 0.02, [0.04, 0.04, 0.04], 0.6);
    g.set(S.DECAL, [1, 1, 1], 2, 0); g.quadUV([16, 2.1, Z0 + 0.3], [18.4, 2.1, Z0 + 0.3], [18.4, 3.3, Z0 + 0.3], [16, 3.3, Z0 + 0.3], 0, 0, 1);
    D.ebox(g, X0 + 0.06, 1.7, 9.5, 0.5, 0.6, 0.18, 0, r);
    g.set(S.DECAL, [1, 1, 1], 5, 1); g.quadUV([14, 1.0, Z1 - 0.01], [15.6, 1.0, Z1 - 0.01], [15.6, 2.2, Z1 - 0.01], [14, 2.2, Z1 - 0.01], 0, 0, -1);
  });
  ceilingBeams(p, X0, Z0, X1, Z1, CH, 3.2, 0);
  p.item("almond", X1 - 0.84, 1.44, 12); p.item("almond", X1 - 0.84, 1.44, 14.6); p.item("battery", 5.8, 0.92, 15.4); p.item("food", X1 - 0.84, 0.34, 16);
  if (v !== 1) p.item("lockpick", 5.9, 0.92, 13.4); else p.item("bandage", 5.9, 0.92, 13.4);
  p.item("almond", 7, 0.002, 24.4);
}

function layBoil(p: RoomPlan) {
  const v = p.spec.variant, r = p.rng;
  const X0 = 5.2, X1 = 26.8, Z0 = 5.2, Z1 = 26.8, CH = 5.2;
  p.carve(X0, Z0, X1, Z1, 0, CH);
  p.wall = { surf: S.BRICK, tint: v === 0 ? [0.3, 0.2, 0.15] : v === 1 ? [0.27, 0.22, 0.18] : [0.33, 0.27, 0.2], bond: 1, soot: 0.85, seed: 0.6 + v * 0.1 };
  p.ceilTint = [0.28, 0.27, 0.25]; p.lmH = 5.2;
  doorways(p, X0, Z0, X1, Z1);
  p.carve(8.4, 8.4, 23.6, 23.6, -0.27, CH); p.carve(8.8, 8.8, 23.2, 23.2, -0.53, CH); p.carve(9.2, 9.2, 22.8, 22.8, -0.8, CH);
  const bz = [12.9, 19.1], bx0 = 10.4, bx1 = 20.4;
  for (const z of bz) p.block(bx0 - 0.1, z - 1.6, 22.4, z + 1.6);
  p.flag(10.6, 14.6, 20.6, 17.4, F_GRATE);
  p.L(15.8, 16, 3.5, 9, 0.7, 0); p.L(23, 12.9, 0.8, 5.5, 1.0, 0); p.L(23, 19.1, 0.8, 5.5, 1.0, 0);
  p.em("boiler", 16, 1.5, 16, 22); p.em("pipe", 8, 2, 8, 14); p.em("pipe", 24, 2, 24, 14);
  p.em("fire", 22.5, 0.4, bz[0], 6, [1, 0.45, 0.12], 1.6); p.em("fire", 22.5, 0.4, bz[1], 6, [1, 0.45, 0.12], 1.6);
  p.em("sump", 15.8, -1.6, 16, 7, [1, 0.35, 0.08], 0.7);
  p.em("steam", 12.6, 0.3, 11, 6); p.em("steam", 18.4, 0.3, 20.8, 6); p.em("steam", 7, 1.8, 24.3, 6);
  p.add((g, c) => {
    g.ox = p.ox; g.oz = p.oz;
    for (const z of bz) {
      const cy = -0.8 + 0.8 + 1.5;
      g.set(S.BRICK, [0.34, 0.2, 0.14], 1, 0.7, 0.9); g.box(bx0, -0.8, z - 1.7, bx1 + 0.3, 0.55, z + 1.7);
      g.set(S.PAINT, [0.26, 0.2, 0.15], 0, 0.8 + z * 0.01, 0.85);
      g.lathe([bx0 - 0.2, cy + 0.05, z], [1, 0, 0], bx1 - bx0 + 0.6, 24, 28, (t) => 1.5 * Math.min(1, Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, Math.abs(t - 0.5) * 2 - 0.88) / 0.12, 2)))) * (1 + 0.012 * (Math.floor(t * 18) % 2)), true, true);
      g.set(S.STEEL, [0.17, 0.14, 0.11], 0, 0.5, 0.8);
      for (let k = 0; k < 6; k++) { const x = bx0 + 1 + k * 1.7; g.lathe([x, cy + 0.05, z], [1, 0, 0], 0.18, 2, 24, () => 1.54, true, true); }
      g.lathe([bx0 + 3, cy + 1.45, z], [0, 1, 0], 0.35, 4, 14, (t) => 0.3 + 0.05 * Math.sin(t * 6), true, true);
      g.set(S.BRASS, [0.55, 0.4, 0.15]); g.lathe([bx0 + 5.5, cy + 1.45, z], [0, 1, 0], 0.6, 6, 12, (t) => 0.08 + 0.1 * Math.sin(t * 3), true, true);
      g.set(S.BRICK, [0.3, 0.18, 0.12], 1, 0.4, 0.95); g.box(bx1 + 0.3, -0.8, z - 1.6, 22.2, 2.2, z + 1.6);
      g.set(S.PAINT, [0.1, 0.09, 0.08], 0, 0.5, 0.9); g.box(22.2, -0.4, z - 0.6, 22.32, 0.7, z + 0.6);
      g.set(S.FIRE, [1, 0.5, 0.14], 1, v); g.box(22.3, -0.25, z - 0.45, 22.34, 0.55, z + 0.45);
      g.set(S.STEEL, [0.15, 0.14, 0.13], 0, 0.5, 0.7); g.box(22.28, -0.28, z - 0.5, 22.34, -0.2, z + 0.5); g.box(22.28, 0.55, z - 0.5, 22.34, 0.6, z + 0.5);
      D.handwheel(g, 22.4, 0.9, z + 0.9, [1, 0, 0], 0.18, D.PAINT.red);
      g.set(S.SIGHT, [1, 1, 1], 0, 0.3); g.box(bx1 - 0.2, cy - 0.7, z - 1.58, bx1 - 0.05, cy + 0.5, z - 1.5);
      g.set(S.BRASS, [0.5, 0.36, 0.14]); g.box(bx1 - 0.25, cy + 0.5, z - 1.62, bx1, cy + 0.58, z - 1.48); g.box(bx1 - 0.25, cy - 0.78, z - 1.62, bx1, cy - 0.7, z - 1.48);
      D.dial(g, bx0 + 2, cy + 0.4, z - 1.5, 3, 0.2, r.next());
    }
    g.set(S.CONC, [0.3, 0.3, 0.3], 0, 0.5, 0.9); g.box(10.6, -2.6, 14.6, 20.6, -2.55, 17.4, 4);
    g.set(S.SLUDGE, [0.02, 0.02, 0.025], 0, 0.5); g.box(10.6, -1.7, 14.6, 20.6, -1.69, 17.4, 4);
    g.set(S.BRICK, [0.22, 0.15, 0.1], 1, 0.3, 1); g.box(10.5, -2.6, 14.6, 10.6, -0.8, 17.4); g.box(20.6, -2.6, 14.6, 20.7, -0.8, 17.4);
    g.set(S.STEEL, [0.15, 0.14, 0.12], 0, 0.5, 0.8); for (const z of [14.6, 17.3]) g.box(10.6, -0.9, z, 20.6, -0.8, z + 0.1);
    const bands = [1, 2, 3, 4];
    for (let k = 0; k < 5; k++) {
      const z = 11.5 + k * 2.2, y = 4.0 - (k % 3) * 0.35;
      D.pipe(g, [[bx0 + 5.5, 2.2, bz[k % 2]], [bx0 + 5.5, y, bz[k % 2]], [bx0 + 5.5, y, z], [X0 + 0.5, y, z], [X0 + 0.5, y - 0.5, z + 0.4]], 0.1 + (k % 2) * 0.03, bands[k % 4], 1.1);
    }
    D.pipe(g, [[23, 4.4, 8.4], [23, 4.4, 24], [X1 - 0.5, 4.4, 26]], 0.15, 2, 1.0);
    D.pipe(g, [[8, 0.2, 7.5], [8, 0.2, 25], [8.8, 0.2, 25.4]], 0.09, 1, 1.4);
    for (let k = 0; k < 4; k++) { const z = 9 + k * 4.2; D.handwheel(g, 8, 0.55 + 0.0, z, [0, 1, 0], 0.16, [0.6, 0.12, 0.08]); g.set(S.STEEL, [0.2, 0.2, 0.2]); g.disc([8, 0.2, z], [0, 1, 0], 0.03, 0.4, 6); }
    g.set(S.STEEL, [0.3, 0.26, 0.2], 0, 0.8, 0.7); g.box(12.5, 0.2, 10.95, 12.7, 0.4, 11.15);
    g.set(S.STEEL, [0.2, 0.18, 0.15], 0, 0.6, 0.8);
    for (let x = X0 + 2; x < X1; x += 4.6) { g.box(x - 0.15, CH - 0.5, Z0, x + 0.15, CH, Z1, 63 & ~4); D.bolts(g, x - 0.1, CH - 0.55, Z0 + 1, x + 0.1, CH, Z1 - 1, 1.2); }
    D.bulb(g, 15.8, 4.6, 16, 1, 3, 0.6); D.bulb(g, 7, 3.6, 10, 1, 4, 0.1);
    g.set(S.DECAL, [1, 1, 1], 1, 1); g.quadUV([X0 + 0.01, 1.2, 12], [X0 + 0.01, 1.2, 13.4], [X0 + 0.01, 2.4, 13.4], [X0 + 0.01, 2.4, 12], 1, 0, 0);
    c.plan.work.length;
  });
  ceilingBeams(p, X0, Z0, X1, Z1, CH, 4.6, 0);
  p.item("almond", 6.6, 0.002, 14); p.item("bandage", 6.5, 0.002, 24); p.item("food", 25.4, 0.002, 7.2); p.item("battery", 25.4, 0.002, 25);
  if (v === 2) p.item("flash", 16, -0.78, 16.0);
}

function layAsm(p: RoomPlan, hall: boolean) {
  const v = p.spec.variant, r = p.rng;
  const CH = hall ? 15.6 : 9.6 + v * 0.8;
  const Z0 = hall ? 6.4 : 1.6;
  p.carve(1.6, Z0, 30.4, 30.4, 0, CH);
  p.wall = hall
    ? { surf: S.BRICK, tint: [0.3, 0.22, 0.14], bond: 1, soot: 0.5, seed: 0.77 }
    : { surf: S.BRICK, tint: v === 0 ? [0.55, 0.55, 0.52] : v === 1 ? [0.44, 0.45, 0.46] : [0.6, 0.55, 0.46], bond: 0, soot: 0.25, seed: 0.2 + v * 0.2 };
  p.ceilTint = [0.3, 0.3, 0.3]; p.lmH = hall ? 7 : 6.5;
  doorways(p, 1.6, Z0, 30.4, 30.4);
  const cols: [number, number][] = [];
  for (const x of [8, 16, 24]) for (const z of [hall ? 13 : 8, hall ? 20 : 16, hall ? 27 : 24]) { if ((x * 7 + z * 3 + v) % 5 === 0 && !hall) continue; cols.push([x, z]); p.block(x - 0.25, z - 0.25, x + 0.25, z + 0.25); }
  if (!hall) {
    p.block(3.2, 10.7, 13.6, 11.7); p.block(18.4, 10.7, 28.8, 11.7); p.block(5.1, 14, 6.1, 29);
    p.block(20.9, 4.9, 21.2, 5.1); for (let z = 6; z < 27; z += 4) p.block(20.7, z, 21.3, z + 0.3);
    p.block(23.3, 23.7, 25.7, 25.3); p.block(2.0, 15.6, 3.6, 22.4);
    p.decks.push({ x0: 2.0, z0: 22.4, x1: 12.4, z1: 30.0, y: 4.6 }); p.ramps.push({ x0: 2.0, z0: 13.0, x1: 3.6, z1: 22.4, y0: 0, y1: 4.6, axis: 1 });
    p.movers.push({ x0: 3.4, z0: 11.2, x1: 13.4, z1: 11.2, y: 1.0, speed: 0.55, n: 5, size: 0.45 }, { x0: 18.6, z0: 11.2, x1: 28.6, z1: 11.2, y: 1.0, speed: 0.55, n: 5, size: 0.5 }, { x0: 21, z0: 5.4, x1: 21, z1: 26.6, y: 3.2, speed: 0.45, n: 8, size: 0.4 }, { x0: 5.6, z0: 29, x1: 5.6, z1: 14.4, y: 1.0, speed: 0.6, n: 5, size: 0.4 });
  }
  for (let x = 6; x <= 26; x += 10) for (let z = hall ? 12 : 6; z <= 28; z += hall ? 9 : 8) if (hash32(p.spec.seed, x, z) % 5 !== 0) p.L(x, z, 6, hall ? 9 : 8.5, hall ? 1.0 : 1.05, 1);
  p.em("conv", 11, 1.0, 11.2, 22); p.em("conv", 23, 1.0, 11.2, 20); p.em("press", 24.5, 3, 24.5, 20); p.em("hum", 16, 3, 16, 18);
  if (hall) { p.em("pipe", 8, 2, 28, 14); }
  p.add((g, c) => {
    g.ox = p.ox; g.oz = p.oz;
    for (const [x, z] of cols) {
      g.set(S.PAINT, [0.22, 0.26, 0.26], 0, 0.4 + (x + z) * 0.01, 0.5); g.box(x - 0.2, 0.2, z - 0.2, x + 0.2, CH, z + 0.2);
      g.set(S.STEEL, [0.2, 0.2, 0.19], 0, 0.5, 0.4); g.box(x - 0.4, 0, z - 0.4, x + 0.4, 0.2, z + 0.4); g.box(x - 0.28, CH - 0.2, z - 0.28, x + 0.28, CH, z + 0.28);
      D.bolts(g, x - 0.3, 0.2, z - 0.3, x + 0.3, 0.2, z + 0.3, 0.6);
    }
    g.set(S.STEEL, [0.17, 0.17, 0.16], 0, 0.6, 0.6);
    for (let z = Z0 + 3; z < 31; z += 6.4) { g.box(1.6, CH - 0.5, z - 0.12, 30.4, CH - 0.1, z + 0.12, 63 & ~4); for (let x = 3; x < 30; x += 3) g.segBox([x, CH - 0.5, z], [x + 1.5, CH - 2.0, z], 0.12, 0.12), g.segBox([x + 1.5, CH - 2.0, z], [x + 3, CH - 0.5, z], 0.12, 0.12); }
    let id = 0;
    for (let x = 6; x <= 26; x += 10) for (let z = hall ? 12 : 6; z <= 28; z += hall ? 9 : 8) { id++; const on = hash32(p.spec.seed, x, z) % 5 !== 0 ? 1 : 0; D.tube(g, x, hall ? 8 : 6.4, z, 0, 2.6, on, 100 + id, hall ? [1.0, 0.7, 0.4] : [0.8, 0.92, 1.0], hall ? 5 : 3); }
    if (!hall) for (const z of [5, 11, 17, 23]) {
      g.set(S.DECAL, [1, 1, 1], 10, 0); g.quadUV([1.6, 3.2, z - 1.0], [1.6, 3.2, z + 1.0], [1.6, 7.6, z + 1.0], [1.6, 7.6, z - 1.0], 1, 0, 0);
      g.set(S.STEEL, [0.15, 0.15, 0.15], 0, 0.5, 0.6); g.box(1.6, 3.1, z - 1.1, 1.8, 3.2, z + 1.1); g.box(1.6, 7.6, z - 1.1, 1.8, 7.7, z + 1.1); g.box(1.6, 3.1, z - 1.1, 1.8, 7.7, z - 1.0); g.box(1.6, 3.1, z + 1.0, 1.8, 7.7, z + 1.1);
    }
    if (hall) {
      const isl: [number, number][] = [[10, 16], [22, 19], [14, 26], [26, 11]];
      isl.forEach(([x, z], n) => {
        g.set(S.CONC, [0.4, 0.4, 0.38], 3, 0.5, 0.5); g.box(x - 2, 0, z - 1.4, x + 2, 0.25, z + 1.4);
        g.set(S.PAINT, D.PAINT.grey, 0, 0.3 + n * 0.1, 0.6);
        for (let k = 0; k < 3; k++) { g.box(x - 1.7 + k * 1.2, 0.25, z - 0.7, x - 0.9 + k * 1.2, 2.2, z + 0.7); for (let q = 0; q < 4; q++) D.insulator(g, x - 1.5 + k * 1.2 + q * 0.15, 2.2, z, [0, 1, 0], 0.4); }
        for (let q = 0; q < 4; q++) { g.set(S.STEEL, [0.2, 0.2, 0.2], 0, 0.5, 0.5); g.box(x + (q % 2) * 3.2 - 2.2, 0, z + 1.6 + (q > 1 ? 0.3 : 0), x + (q % 2) * 3.2 - 2.15, 2.4, z + 1.65 + (q > 1 ? 0.3 : 0)); }
        p.L(x, z, 6, 8.5, 1.0, n % 2 === 0 ? 0 : 1);
        D.bulb(g, x, 7.4 + n * 0.3, z, 1, 200 + n, 6.5);
      });
      g.set(S.WOOD, [0.3, 0.22, 0.14]); g.box(11.6, 0.0, 14.2, 13.2, 0.8, 14.9); g.box(12.0, 0.0, 15.4, 12.5, 0.5, 15.9);
      for (let k = 0; k < 6; k++) { const x0 = 1.6 + k * 4.8, x1 = x0 + 4.8; D.bars(g, 0, 6.4, x0 + 0.5, x1 - 0.5, 0, 4.2, 0.13, 0.6, 1.6); D.archRing(g, 0, 6.4, x0 + 0.5, x1 - 0.5, 4.2, 1.6, 0.3, 0.3); g.set(S.BRICK, [0.3, 0.22, 0.14], 1, 0.2, 0.6); g.box(x1 - 0.5, 0, 6.2, x1 + 0.5, 11.6 - 4, 6.6); }
      g.set(S.BRICK, [0.3, 0.22, 0.14], 1, 0.4, 0.6); g.box(1.6, 0, 6.2, 30.4, 6.4, 6.6, 63);
      g.set(S.BRICK, [0.3, 0.22, 0.14], 1, 0.5, 0.6); g.box(1.6, 4.2 + 1.6, 6.2, 30.4, CH, 6.6, 16);
      g.set(S.BRICK, [0.28, 0.2, 0.13], 1, 0.6, 0.8); g.box(1.6, 0, 1.0, 30.4, 14, 1.8, 16);
      g.set(S.BRICK, [0.62, 0.5, 0.2], 1, 0.7, 0.4); g.box(1.6, 5, 1.0, 30.4, 6.6, 1.8, 16); g.box(1.6, 9, 1.0, 30.4, 10.6, 1.8, 16);
      for (let k = 0; k < 14; k++) { const x = 3 + k * 2; g.set(S.LAMP, [1, 0.72, 0.38], k % 3 === 0 ? 1 : 0, 300 + k, 1); g.box(x, 7.3 + (k % 3) * 1.1, 1.82, x + 0.4, 8.1 + (k % 3) * 1.1, 1.85); g.set(S.VOID, [1, 1, 1]); g.box(x + 0.6, 2 + (k % 2), 1.82, x + 1.0, 3.6 + (k % 2), 1.85); }
      g.set(S.VOID, [1, 1, 1]); g.box(14, 0, 1.82, 18, 3.8, 1.86, 16);
      g.set(S.BRICK, [0.28, 0.2, 0.13], 1, 0.8, 0.8); g.box(1.6, 0, 1.8, 30.4, 0.01, 6.2, 4);
      for (let k = 0; k < 8; k++) { g.set(S.BRICK, [0.3, 0.22, 0.14], 1, 0.9, 0.5); g.box(1.6 + k * 4, 14, 1.0, 2.8 + k * 4, 14.9, 1.8, 63); }
      c.plan.work.length;
      return;
    }
    const conveyor = (x0: number, z0: number, x1: number, z1: number, y: number, w: number) => {
      const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), len = alongX ? x1 - x0 : z1 - z0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      g.set(S.PAINT, [0.5, 0.42, 0.1], 0, 0.3, 0.55);
      if (alongX) { g.box(x0, y - 0.35, z0 - w / 2, x1, y - 0.18, z0 + w / 2); g.box(x0, y - 0.18, z0 - w / 2 - 0.05, x1, y + 0.1, z0 - w / 2); g.box(x0, y - 0.18, z0 + w / 2, x1, y + 0.1, z0 + w / 2 + 0.05); }
      else { g.box(x0 - w / 2, y - 0.35, z0, x0 + w / 2, y - 0.18, z1); g.box(x0 - w / 2 - 0.05, y - 0.18, z0, x0 - w / 2, y + 0.1, z1); g.box(x0 + w / 2, y - 0.18, z0, x0 + w / 2 + 0.05, y + 0.1, z1); }
      g.set(S.BELT, [1, 1, 1], alongX ? 0 : 1, 0.5);
      if (alongX) g.box(x0, y - 0.18, z0 - w / 2, x1, y - 0.04, z0 + w / 2, 4); else g.box(x0 - w / 2, y - 0.18, z0, x0 + w / 2, y - 0.04, z1, 4);
      g.set(S.STEEL, [0.2, 0.2, 0.2], 0, 0.5, 0.5);
      for (let t = 0.3; t < len; t += 1.1) { if (alongX) g.box(x0 + t, 0, z0 - w / 2 - 0.04, x0 + t + 0.08, y - 0.35, z0 - w / 2 + 0.04), g.box(x0 + t, 0, z0 + w / 2 - 0.04, x0 + t + 0.08, y - 0.35, z0 + w / 2 + 0.04); }
      void mx; void mz;
    };
    conveyor(3.2, 11.2, 13.6, 11.2, 1.0, 1.0); conveyor(18.4, 11.2, 28.8, 11.2, 1.0, 1.0);
    conveyor(21, 5, 21, 27, 3.2, 0.9); conveyor(5.6, 14, 5.6, 29, 1.0, 0.9);
    for (let z = 6; z < 27; z += 4) { g.set(S.PAINT, [0.22, 0.26, 0.26], 0, 0.3, 0.6); g.box(20.7, 0, z, 21.3, 2.85, z + 0.12); g.box(20.7, 2.85, z, 21.3, 3.0, z + 0.12); }
    g.set(S.PAINT, [0.28, 0.3, 0.26], 0, 0.5, 0.7); g.lathe([8, 2.3, 11.2], [0, 1, 0], 2.2, 3, 4, (t) => 0.2 + 0.9 * t, false, false);
    g.set(S.SLUDGE, [0.02, 0.02, 0.02], 0, 0.3); g.sweep([[8, 4.5, 11.2], [8, CH, 11.2]], 0.22, 8, false, true);
    g.set(S.PAINT, [0.3, 0.12, 0.08], 0, 0.5, 0.6); g.box(23.0, 0, 23.4, 23.4, 5.2, 23.8); g.box(25.6, 0, 23.4, 26.0, 5.2, 23.8); g.box(23.0, 0, 25.2, 23.4, 5.2, 25.6); g.box(25.6, 0, 25.2, 26.0, 5.2, 25.6); g.box(22.9, 5.2, 23.3, 26.1, 5.9, 25.7);
    g.set(S.STEEL, [0.2, 0.2, 0.2], 0, 0.6, 0.5); g.box(23.4, 0.0, 23.7, 25.6, 1.0, 25.3);
    const pl = c.dyn("platen", [24.5, 3.5, 24.5], "slide", [0, 1, 0], 0.45, 0.5, 0);
    pl.set(S.STEEL, [0.24, 0.22, 0.2], 0, 0.5, 0.5); pl.box(23.6, 3.2, 23.9, 25.4, 3.8, 25.1); pl.set(S.STEEL, [0.2, 0.2, 0.2], 0, 0.5, 0.6); pl.box(24.3, 3.8, 24.3, 24.7, 5.2, 24.7);
    g.set(S.GRATE, [1, 1, 1], 0, 0.3); g.box(2.0, 4.5, 22.4, 12.4, 4.6, 30.0, 4);
    g.set(S.PAINT, [0.4, 0.38, 0.1], 0, 0.3, 0.5); g.box(2.0, 4.4, 22.4, 12.4, 4.5, 30.0, 63 & ~4);
    for (let k = 0; k < 24; k++) { const z = 13 + (k * 9.4) / 24, y = ((k + 1) * 4.6) / 24; g.set(S.GRATE, [1, 1, 1], 0, 0.3); g.box(2.0, y - 0.03, z, 3.6, y, z + 9.4 / 24, 4); g.set(S.STEEL, [0.2, 0.2, 0.19], 0, 0.5, 0.5); g.box(2.0, y - 0.18, z, 3.6, y - 0.03, z + 0.03, 16 | 32); }
    g.set(S.PAINT, [0.4, 0.38, 0.1], 0, 0.3, 0.5); g.segBox([2.0, 0.15, 13], [2.0, 4.55, 22.4], 0.08, 0.3); g.segBox([3.6, 0.15, 13], [3.6, 4.55, 22.4], 0.08, 0.3);
    for (const x of [2.05, 3.55]) { g.segBox([x, 1.0, 13], [x, 5.6, 22.4], 0.04, 0.04); }
    for (let x = 2.4; x < 12.4; x += 1.2) { g.box(x, 4.6, 29.9, x + 0.04, 5.6, 29.95); }
    g.box(2.0, 5.6, 29.9, 12.4, 5.65, 29.95); g.box(12.35, 4.6, 22.4, 12.4, 5.6, 30); g.box(12.35, 5.6, 22.4, 12.4, 5.65, 30);
    const R2 = new RNG2(p.spec.seed);
    const stacks = [[28, 4], [28.6, 18], [10, 20.5], [15, 7], [28.5, 28], [8.4, 27], [17, 28], [14.5, 14.5]];
    stacks.forEach(([x, z], n) => { for (let k = 0; k < 2 + (n % 3); k++) D.crate(g, x + (k % 2) * 0.1, k * 0.6, z, 1.1, 0.6, 0.8, 0.15 * k, n % 2, R2.r); });
    for (const [x, z] of [[3.4, 3.4], [29.5, 30], [12, 3.2]]) for (let k = 0; k < 40; k++) D.bottle(g, x + R2.r.range(-0.9, 0.9), 0, z + R2.r.range(-0.9, 0.9), r.chance(0.5), R2.r.range(0, 6));
    for (const [x, z, a] of [[8, 29, 0], [20, 3, 1], [26, 21, 0]] as [number, number, number][]) { void a; g.set(S.PAINT, [0.5, 0.5, 0.45], 0, 0.5, 0.2); g.box(x, 0, z, x + 1.0, 0.04, z + 1.0); for (let k = 0; k < 12; k++) D.bottle(g, x + 0.1 + (k % 4) * 0.25, 0.04, z + 0.1 + Math.floor(k / 4) * 0.3); }
    g.set(S.DECAL, [1, 1, 1], 4, 0); g.quadUV([16, 2.1, 30.38], [18.4, 2.1, 30.38], [18.4, 3.3, 30.38], [16, 3.3, 30.38], 0, 0, -1);
  });
  p.item("almond", 28.4, 0.002, 4.6); p.item("almond", 8.9, 0.002, 28.6); p.item("food", 12.6, 0.002, 2.8); p.item("food", 20, 0.002, 3.2);
  p.item("battery", 15.5, 0.002, 6.5); p.item("flash", 27, 0.002, 28.5); p.item("bandage", 4.2, 0.002, 4.6);
}
class RNG2 { r: RNG; constructor(s: number) { this.r = new RNG(s ^ 0x5bd1e995); } }

function layElev(p: RoomPlan) {
  const es = p.spec.doors.findIndex((d) => d >= 0);
  const f: [number, number] = es === 1 ? [0, -1] : es === 3 ? [0, 1] : es === 0 ? [-1, 0] : [1, 0];
  const rt: [number, number] = [-f[1], f[0]];
  const M = (u: number, v: number): [number, number] => [16 + f[0] * (v - 3) + rt[0] * u, 16 + f[1] * (v - 3) + rt[1] * u];
  const rect = (u0: number, u1: number, v0: number, v1: number): [number, number, number, number] => {
    const a = M(u0, v0), b = M(u1, v1);
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  };
  const CH = 2.9;
  let R = rect(-3, 3, 0, 6); p.carve(R[0], R[1], R[2], R[3], 0, CH);
  R = rect(-1.2, 1.2, 6, 7.8); p.carve(R[0], R[1], R[2], R[3], 0, 2.5);
  R = rect(-1.2, 1.2, 5.8, 6.2); const cabDoorCells: number[] = [];
  p.carve(R[0], R[1], R[2], R[3], 0, 2.5, F_TEMP);
  {
    const i0 = Math.round(R[0] / RES), i1 = Math.round(R[2] / RES), j0 = Math.round(R[1] / RES), j1 = Math.round(R[3] / RES);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) cabDoorCells.push(j * RN + i);
  }
  p.wall = { surf: S.BRICK, tint: [0.52, 0.5, 0.42], bond: 0, soot: 0.3, seed: 0.5 };
  p.ceilTint = [0.5, 0.5, 0.47]; p.lmH = 3.4;
  const c = (p.spec.doors[es] + 0.5) * 4;
  if (es === 1) p.carve(c - 0.8, 19, c + 0.8, CHM, 0, 2.4); else if (es === 3) p.carve(c - 0.8, 0, c + 0.8, 13, 0, 2.4); else if (es === 0) p.carve(19, c - 0.8, CHM, c + 0.8, 0, 2.4); else p.carve(0, c - 0.8, 13, c + 0.8, 0, 2.4);
  const bx = es === 0 ? CHM : es === 2 ? 0 : c, bz = es === 1 ? CHM : es === 3 ? 0 : c, dx = [1, 0, -1, 0][es], dz = [0, 1, 0, -1][es];
  p.L(bx - dx * 3, bz - dz * 3, 2.2, 5, 0.6, 1); p.L(bx - dx * 8, bz - dz * 8, 2.2, 5, 0.5, 0);
  const lm = M(0, 3); p.L(lm[0], lm[1], 2.6, 7, 1.0, 1);
  const eMid = M(0, 6.3);
  p.elevDoor = { x: p.ox + eMid[0], z: p.oz + eMid[1], fx: -f[0], fz: -f[1], cells: cabDoorCells };
  p.em("hum", lm[0], 2.5, lm[1], 10); p.em("buzz", lm[0], 2.7, lm[1], 10); p.em("elev", eMid[0], 1.2, eMid[1], 16);
  p.add((g, cx) => {
    g.ox = p.ox; g.oz = p.oz;
    const B = (u0: number, u1: number, y0: number, y1: number, v0: number, v1: number) => { const a = M(u0, v0), b = M(u1, v1); g.box(Math.min(a[0], b[0]), y0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), y1, Math.max(a[1], b[1])); };
    const yaw = Math.atan2(f[1], f[0]) * -1; void yaw;
    const lp = M(0, 3);
    D.tube(g, lp[0], CH - 0.05, lp[1], f[0] !== 0 ? 0 : 1, 1.4, 1, 77, [0.85, 0.95, 1.0], 0);
    g.set(S.PAINT, [0.3, 0.32, 0.3], 0, 0.5, 0.4); B(-2.8, -1.4, 0, 0.45, 1.2, 1.7); g.set(S.WOOD, [0.3, 0.22, 0.14]); B(-2.8, -1.4, 0.45, 0.5, 1.15, 1.75);
    g.set(S.PAINT, [0.45, 0.46, 0.44], 0, 0.3, 0.5); B(-1.25, -1.0, 0, 2.7, 5.95, 6.1); B(1.0, 1.25, 0, 2.7, 5.95, 6.1); B(-1.25, 1.25, 2.5, 2.7, 5.95, 6.1);
    const leafA = cx.dyn("elevL", [...M(-1, 6.0), 0] as unknown as V3, "leaf", [rt[0], 0, rt[1]], 0, -0.95, 0);
    leafA.set(S.PAINT, [0.52, 0.53, 0.5], 0, 0.8, 0.6);
    const mL = (u0: number, u1: number) => { const a = M(u0, 6.02), b = M(u1, 6.12); leafA.box(Math.min(a[0], b[0]), 0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), 2.5, Math.max(a[1], b[1])); };
    mL(-1.0, 0);
    const leafB = cx.dyn("elevR", [...M(1, 6.0), 0] as unknown as V3, "leaf", [rt[0], 0, rt[1]], 0, 0.95, 0);
    leafB.set(S.PAINT, [0.52, 0.53, 0.5], 0, 0.7, 0.6);
    { const a = M(0, 6.02), b = M(1.0, 6.12); leafB.box(Math.min(a[0], b[0]), 0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), 2.5, Math.max(a[1], b[1])); }
    g.set(S.PAINT, [0.42, 0.42, 0.4], 0, 0.9, 0.6); B(-1.0, 1.0, 0, 2.5, 7.55, 7.6); B(-1.05, -1.0, 0, 2.5, 6.0, 7.6); B(1.0, 1.05, 0, 2.5, 6.0, 7.6);
    g.set(S.LAMP, [1, 0.9, 0.7], 1, 78, 0); B(-0.3, 0.3, 2.44, 2.5, 6.6, 7.0);
    g.set(S.PAINT, [0.35, 0.36, 0.34], 0, 0.4, 0.3); const pn = M(1.6, 5.9); g.box(pn[0] - 0.12, 1.1, pn[1] - 0.12, pn[0] + 0.12, 1.5, pn[1] + 0.12);
    g.set(S.LAMP, [1.0, 0.4, 0.15], 1, 79, 0); const ps = M(1.6, 5.75); g.box(ps[0] - 0.05, 1.3, ps[1] - 0.05, ps[0] + 0.05, 1.38, ps[1] + 0.05);
    g.set(S.DECAL, [1, 1, 1], 4, 0); const s0 = M(-3, 3.2), s1 = M(-3, 4.4);
    g.quadUV([s0[0] + 0.01 * rt[0] * -1, 1.4, s0[1]], [s1[0], 1.4, s1[1]], [s1[0], 2.3, s1[1]], [s0[0], 2.3, s0[1]], -rt[0] * -1, 0, -rt[1] * -1);
    const a0 = M(3, 2.0), a1 = M(3, 3.6); g.set(S.DECAL, [1, 1, 1], 2, 1);
    g.quadUV([a0[0], 1.3, a0[1]], [a1[0], 1.3, a1[1]], [a1[0], 2.1, a1[1]], [a0[0], 2.1, a0[1]], -rt[0], 0, -rt[1]);
  });
  p.flag(...rect(-3, 3, 0, 6), F_PLATE);
  p.item("almond", ...(M(-2.5, 2.4) as [number, number]).flatMap((v, i) => (i === 0 ? [v, 0.02] : [v])) as [number, number, number]);
}

export function planRoom(spec: RoomSpec): RoomPlan {
  const p = new RoomPlan(spec);
  switch (spec.kind) {
    case "gen": layGen(p); break;
    case "boil": layBoil(p); break;
    case "asm": layAsm(p, false); break;
    case "hall": layAsm(p, true); break;
    case "elev": layElev(p); break;
    case "sanct": laySanct(p); break;
  }
  p.work = [...shellWork(p), ...p.work];
  void LAMPCOL; void hash32;
  return p;
}
