// Per-type architecture: joists, ducts, bulkhead frames, ledges, risers, pillars, painted doors, signs, valve wheels.
import { CELL, D, DX, DZ, SURF, hash01, hash32 } from "./core";
import type { V2, V3 } from "./core";
import type { Cell } from "./world";
import { LANE_N } from "./world";
import { FORM, TYPES, WALL } from "./styles";
import { wallFrame } from "./details";
import type { ChunkOut } from "./details";
import type { GB, Occ } from "./mesher";

const E2 = CELL / 2;
export const sideOfNormal = (n: V2) => (n[1] > 0.5 ? 0 : n[1] < -0.5 ? 1 : n[0] < -0.5 ? 0 : 1);
export const wallSurf = (cell: Cell, side: number) => {
  const ty = TYPES[cell.type];
  const heavy = cell.heavyL ? 0 : 1;
  const w = side === heavy ? ty.wallA : ty.wallB;
  return w === WALL.BRICK ? SURF.BRICK : w === WALL.BLOCK ? SURF.BLOCK : SURF.CONC;
};

interface Seg { a: V2; u: V2; n: V2; len: number; side: number; door: boolean }
function segments(cell: Cell): Seg[] {
  const out: Seg[] = [];
  for (const ch of cell.chains) for (let q = 0; q < ch.nrm.length; q++) {
    const a = ch.pts[q], b = ch.pts[q + 1], n = ch.nrm[q];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.05) continue;
    const side = sideOfNormal(n);
    const d = cell.door;
    const door = !!d && (d.axis === 0 ? n[1] > 0.9 && a[1] < 0 : n[0] > 0.9 && a[0] < 0);
    out.push({ a, u: [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n, len, side, door });
  }
  return out;
}
function along(cell: Cell, s: Seg, sp: number, phase: number, margin: number): number[] {
  const ax = Math.abs(s.u[0]) > 0.5 ? 0 : 1;
  const w0 = (ax === 0 ? cell.cx : cell.cz) + s.a[ax], dir = s.u[ax];
  const lo = Math.min(w0, w0 + dir * s.len) + margin, hi = Math.max(w0, w0 + dir * s.len) - margin;
  const out: number[] = [];
  for (let m = Math.ceil((lo - phase) / sp); m * sp + phase < hi; m++) out.push((m * sp + phase - w0) * dir);
  return out;
}
const at = (cell: Cell, s: Seg, t: number, y: number, d: number): V3 => [cell.cx + s.a[0] + s.u[0] * t + s.n[0] * d, y, cell.cz + s.a[1] + s.u[1] * t + s.n[1] * d];
const yaw = (u: V2) => Math.atan2(-u[1], u[0]);

function wheel(gb: GB, c: V3, u: V2, R: number) {
  gb.set(SURF.PAINT, [0.55, 0.07, 0.05], 0.3, 0, 0);
  const ring: V3[] = [];
  for (let i = 0; i <= 16; i++) { const t = (i / 16) * Math.PI * 2; ring.push([c[0] + u[0] * Math.cos(t) * R, c[1] + Math.sin(t) * R, c[2] + u[1] * Math.cos(t) * R]); }
  gb.sweep(ring, R * 0.11, 6);
  for (let i = 0; i < 3; i++) { const t = (i / 3) * Math.PI; gb.segBox([c[0] - u[0] * Math.cos(t) * R, c[1] - Math.sin(t) * R, c[2] - u[1] * Math.cos(t) * R], [c[0] + u[0] * Math.cos(t) * R, c[1] + Math.sin(t) * R, c[2] + u[1] * Math.cos(t) * R], R * 0.1, R * 0.1); }
}

export function addStructure(gb: GB, cell: Cell, occ: Occ[], out: ChunkOut) {
  if (cell.crawl) return;
  const ty = TYPES[cell.type];
  const { cx, cz, hw, H } = cell;
  const segs = segments(cell);
  const heavy = cell.heavyL ? 0 : 1;

  if (ty.beams) {
    gb.set(SURF.CONC, [0.62, 0.6, 0.55], hash01(cell.i, cell.j, 33), H, 0);
    const sp = 0.625;
    for (let a = 0; a < 4; a++) {
      if (!cell.arms[a]) continue;
      for (let t = (Math.floor(hw / sp) + 0.5) * sp; t < E2; t += sp) {
        const x = cx + DX[a] * t, z = cz + DZ[a] * t;
        gb.ao = 0.85;
        gb.box(x - (DX[a] ? 0.05 : hw), H - 0.14, z - (DX[a] ? hw : 0.05), x + (DX[a] ? 0.05 : hw), H, z + (DX[a] ? hw : 0.05), 59);
      }
    }
    const ax = cell.arms[0] || cell.arms[2] ? 0 : 1;
    for (let t = -Math.floor(hw / sp) + 0.5; t * sp < hw; t++) {
      const x = cx + (ax === 0 ? t * sp : 0), z = cz + (ax === 1 ? t * sp : 0);
      gb.box(x - (ax === 0 ? 0.05 : hw), H - 0.14, z - (ax === 0 ? hw : 0.05), x + (ax === 0 ? 0.05 : hw), H, z + (ax === 0 ? hw : 0.05), 59);
    }
  }

  if (ty.duct) {
    const o = 0.5, y = H - 0.22;
    for (let a = 0; a < 4; a++) {
      if (!cell.arms[a]) continue;
      const off: V2 = a % 2 === 0 ? [0, o] : [o, 0];
      const p = (t: number): V3 => [cx + off[0] + DX[a] * t, y, cz + off[1] + DZ[a] * t];
      const t0 = (a % 2 === 0 ? DX[a] : DZ[a]) * o - 0.3;
      gb.set(SURF.STEEL, [0.5, 0.49, 0.45], 0.25, 0); gb.dirAO(0, 1, 0, 0.3);
      gb.segBox(p(t0), p(E2), 0.6, 0.34);
      gb.set(SURF.STEEL, [0.36, 0.35, 0.33], 0.4, 0);
      for (let t = 0.62; t < E2; t += 1.25) gb.segBox(p(t - 0.025), p(t + 0.025), 0.66, 0.39);
      gb.set(SURF.VOID);
      gb.segBox([p(1.25)[0] - DX[a] * 0.2, y - 0.172, p(1.25)[2] - DZ[a] * 0.2], [p(1.25)[0] + DX[a] * 0.2, y - 0.172, p(1.25)[2] + DZ[a] * 0.2], 0.4, 0.006, 8);
      occ.push([p(0)[0], y, p(0)[2], p(E2)[0], y, p(E2)[2], 0.25]);
    }
  }

  if (ty.portal) {
    for (let a = 0; a < 4; a++) {
      if (!cell.arms[a]) continue;
      const lat: V2 = [-DZ[a], DX[a]];
      const P = (l: number, t: number, y: number): V3 => [cx + DX[a] * t + lat[0] * l, y, cz + DZ[a] * t + lat[1] * l];
      const t = E2 - 0.09, yw = yaw([DX[a], DZ[a]]);
      gb.set(SURF.CONC, [0.74, 0.72, 0.66], 0.6, H, 0); gb.ao = 0.85;
      for (const s of [-1, 1]) { const q = P(s * (hw - 0.065), t, H / 2); gb.ob(q[0], q[1], q[2], 0.09, H / 2, 0.065, yw); }
      const l = P(0, t, H - 0.13);
      gb.ob(l[0], l[1], l[2], 0.09, 0.13, hw - 0.12, yw);
    }
  }

  for (const s of segs) {
    if (s.door) continue;
    const onHeavy = s.side === heavy;
    const equipHere = !!cell.equip && cell.equip.side === s.side;
    if (ty.ledge && onHeavy && !equipHere) {
      gb.set(SURF.CONC, [0.84, 0.79, 0.68], hash01(cell.i, cell.j, 41), H, 0); gb.ao = 0.85;
      const c = at(cell, s, s.len / 2, 0.25, 0.16);
      gb.ob(c[0], c[1], c[2], s.len / 2, 0.25, 0.16, yaw(s.u), 0, 0, 55);
      gb.ao = 0.95;
      const lip = at(cell, s, s.len / 2, 0.535, 0.18);
      gb.ob(lip[0], lip[1], lip[2], s.len / 2, 0.035, 0.18, yaw(s.u), 0, 0, 55);
      const A = at(cell, s, 0, 0.4, 0.2), B = at(cell, s, s.len, 0.4, 0.2);
      occ.push([A[0], 0.1, A[2], B[0], 0.1, B[2], 0.3]);
    }
    if (!equipHere) {
      const foot = ty.ledge && onHeavy ? 0.37 : 0.03;
      for (let n = 0; n < s.len * 7; n++) {
        const h = (k: number) => hash01(Math.round((cx + s.a[0]) * 8) + n * 31, Math.round((cz + s.a[1]) * 8) + s.side, 300 + k);
        const big = h(0) > 0.93, r = big ? 0.03 + h(1) * 0.035 : 0.006 + h(1) * 0.018;
        const q = at(cell, s, h(2) * s.len, r * 0.45, foot + r + h(3) * h(3) * 0.14);
        gb.set(SURF.CONC, [0.78, 0.7, 0.55], h(4), H, 0); gb.ao = 0.8;
        gb.ob(q[0], q[1], q[2], r * (1 + h(5)), r * 0.55, r, h(6) * 3.14);
      }
    }
    if (ty.risers && !equipHere) {
      for (const t of along(cell, s, 1.25, s.side * 0.6 + 0.2, 0.22)) {
        const key = hash32(Math.round((cx + s.a[0] + s.u[0] * t) * 4), Math.round((cz + s.a[1] + s.u[1] * t) * 4), 5);
        const r = 0.045 + (key % 4) * 0.012, d = r + 0.05;
        const rust = (key >> 3) % 3;
        gb.set(SURF.PAINT, rust === 0 ? [0.4, 0.2, 0.1] : rust === 1 ? [0.5, 0.42, 0.28] : [0.36, 0.3, 0.24], 0.9, 0, 1);
        gb.dirAO(-s.n[0], 0, -s.n[1], 0.5);
        const foot = at(cell, s, t, 0, d), top = at(cell, s, t, H, d);
        const bent = (key >> 6) % 4 === 0;
        if (bent) { const y = 1.7 + ((key >> 9) % 5) * 0.12; gb.sweep([foot, at(cell, s, t, y - 0.12, d), at(cell, s, t, y - 0.03, d * 0.7), at(cell, s, t, y, 0)], r, 8); }
        else gb.sweep([foot, top], r, 8);
        occ.push([foot[0], 0, foot[2], top[0], bent ? 1.7 : H, top[2], r]);
        gb.set(SURF.STEEL, [0.28, 0.25, 0.22], 0.8, 0);
        for (const y of [0.55, 1.5]) gb.sweep([at(cell, s, t, y - 0.025, d), at(cell, s, t, y + 0.025, d)], r + 0.012, 8, true, true);
        if ((key >> 12) % 5 === 0) wheel(gb, at(cell, s, t, 1.22, d + r + 0.05), s.u, 0.11);
      }
    }
    if (ty.pillars && !equipHere) {
      for (const t of along(cell, s, 2.5, 1.25, 0.3)) {
        const c = at(cell, s, t, H / 2, 0.3);
        gb.set(SURF.CONC, [0.82, 0.79, 0.72], 0.4, H, 0); gb.ao = 0.92;
        gb.ob(c[0], c[1], c[2], 0.2, H / 2, 0.2, yaw(s.u));
        gb.set(SURF.PAINT, [0.55, 0.4, 0.08], 0.5, 0, 0);
        gb.ob(c[0], 0.3, c[2], 0.208, 0.3, 0.208, yaw(s.u), 0, 0, 51);
        occ.push([c[0], 0, c[2], c[0], H, c[2], 0.22]);
      }
    }
  }

  if (!cell.straight || cell.spawn) return;
  const lowOn = (side: number) => { for (let k = 0; k < LANE_N; k++) { const l = cell.lanes[side][k]; if (l && l.y - l.r < 2.15 && l.form !== FORM.CONDUIT) return true; } return false; };
  const free = (side: number) => !lowOn(side) && !(cell.door && cell.door.side === side) && !(cell.equip && cell.equip.side === side) && !(cell.props.length && cell.propSide === side);

  if (ty.decor && hash01(cell.i, cell.j, 201) < ty.decor) {
    const sides = [0, 1].filter((s) => free(s) && !(ty.ledge && s === heavy));
    for (const side of sides) {
      if (sides.length === 2 && hash01(cell.i, cell.j, 202 + side) < 0.35) continue;
      const F = wallFrame(cell, side);
      const t = (hash01(cell.i, cell.j, 205 + side) - 0.5) * 2.4;
      const P = (u: number, y: number, d: number): V3 => [F.x0 + F.al[0] * (t + u) + F.n[0] * d, y, F.z0 + F.al[1] * (t + u) + F.n[1] * d];
      const white = cell.type === 1;
      const col: V3 = white ? [0.8, 0.79, 0.72] : [0.36, 0.38, 0.34];
      gb.set(SURF.DOOR, col, hash32(cell.i, cell.j, 208) % 3, 0, hash01(cell.i, cell.j, 209));
      gb.quadUV(P(-0.45, 0, 0.018), P(0.45, 0, 0.018), P(0.45, 2.08, 0.018), P(-0.45, 2.08, 0.018), F.n[0], 0, F.n[1]);
      gb.set(SURF.PAINT, [col[0] * 0.75, col[1] * 0.75, col[2] * 0.75], 0.5, 0, 0);
      const yw = yaw(F.al);
      for (const u of [-0.49, 0.49]) { const q = P(u, 1.08, 0.03); gb.ob(q[0], q[1], q[2], 0.04, 1.08, 0.03, yw); }
      const top = P(0, 2.13, 0.03); gb.ob(top[0], top[1], top[2], 0.53, 0.045, 0.03, yw);
      gb.set(SURF.STEEL, [0.16, 0.16, 0.16], 0.6, 0);
      const h = P(0.32, 1.04, 0.045); gb.ob(h[0], h[1], h[2], 0.05, 0.015, 0.02, yw);
      const c = P(0, 1.1, 0.05);
      out.boxes.push({ id: `shut${cell.i},${cell.j},${side}`, x: c[0], y: 1.1, z: c[2], loot: "shut" });
    }
  } else if ((cell.type === 0 || cell.type === 3 || cell.type === 4) && hash01(cell.i, cell.j, 211) < 0.14) {
    const side = [0, 1].find(free);
    if (side !== undefined) {
      const F = wallFrame(cell, side);
      const c: V3 = [F.x0 + F.n[0] * 0.14, 1.2, F.z0 + F.n[1] * 0.14];
      gb.set(SURF.STEEL, [0.25, 0.22, 0.2], 0.9, 0);
      gb.sweep([[F.x0, 1.2, F.z0], c], 0.03, 8, false, true);
      wheel(gb, c, F.al, 0.24);
    }
  }

  if (cell.exitSign) {
    const ax = cell.axis;
    const w = 0.24, y0 = H - 0.5, y1 = H - 0.32;
    gb.set(SURF.STEEL, [0.3, 0.3, 0.3], 0.5, 0);
    for (const s of [-0.18, 0.18]) gb.ob(cx + (ax === 1 ? s : 0), (y1 + H) / 2, cz + (ax === 0 ? s : 0), 0.006, (H - y1) / 2, 0.006, 0);
    gb.ob(cx, (y0 + y1) / 2, cz, ax === 0 ? 0.02 : w + 0.015, (y1 - y0) / 2 + 0.015, ax === 0 ? w + 0.015 : 0.02, 0);
    gb.set(SURF.SIGN, [1, 1, 1], 0, 0, 0);
    for (const s of [-1, 1]) {
      const n: V2 = ax === 0 ? [s, 0] : [0, s];
      const u: V2 = [n[1], -n[0]];
      const P = (a: number, y: number): V3 => [cx + n[0] * 0.022 + u[0] * a, y, cz + n[1] * 0.022 + u[1] * a];
      gb.unit = true;
      gb.quadUV(P(-w, y0), P(w, y0), P(w, y1), P(-w, y1), n[0], 0, n[1]);
    }
    out.glows.push({ x: cx, y: (y0 + y1) / 2, z: cz, s: 0.45, r: 0.5, g: 0.05, b: 0.03 });
  }
  void D;
}
