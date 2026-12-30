// Chunk meshing + lightmap baking.
// Every wall is assembled from the same primitives: edge slabs (thickness T, centred on the grid
// line), vertex posts (T x T) that fill the corners, arch/door headers, and ceiling soffits.
// Slabs stop at the posts and posts only emit faces that are not covered by a slab, so no two
// surfaces overlap and there is nothing to z-fight. All texturing is world-space (see visuals.ts),
// so wallpaper keeps a constant scale on every wall and the carpet is one continuous sheet.
import * as THREE from "three";
import { C, N, CH, T, E, Z, SURF, FLOOR_MIN, DOOR_H, LM, LM_PAD, LM_W, WATER_Y, HOLE_DEPTH, Chunk, hash01 } from "./core";
import { World, ARCH_PIER } from "./world";
import { furnishing } from "./furniture";

type V3 = [number, number, number];

class GB {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  info: number[] = [];
  idx: number[] = [];
  constructor(public ox: number, public oz: number) {}
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, info: number[], uvs?: number[]) {
    const e1: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
    const flip = cx * n[0] + cy * n[1] + cz * n[2] < 0;
    const base = this.pos.length / 3;
    const vs = [a, b, c, d];
    for (let k = 0; k < 4; k++) {
      const v = vs[k];
      this.pos.push(v[0] - this.ox, v[1], v[2] - this.oz);
      this.nor.push(n[0], n[1], n[2]);
      this.uv.push(uvs ? uvs[k * 2] : 0, uvs ? uvs[k * 2 + 1] : 0);
      this.info.push(info[k * 4], info[k * 4 + 1], info[k * 4 + 2], info[k * 4 + 3]);
    }
    if (flip) this.idx.push(base, base + 3, base + 2, base, base + 2, base + 1);
    else this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  q1(a: V3, b: V3, c: V3, d: V3, n: V3, surf: number, zone = 0, red = 0, w = 0, uvs?: number[]) {
    const i = [surf, zone, red, w];
    this.quad(a, b, c, d, n, [...i, ...i, ...i, ...i], uvs);
  }
  geometry(): THREE.BufferGeometry | null {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute("aInfo", new THREE.BufferAttribute(new Float32Array(this.info), 4));
    g.setIndex(new THREE.BufferAttribute(this.pos.length / 3 > 65000 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

const WALLISH = (t: number) => t === E.WALL || t === E.EXIT || t === E.ARCH;
const ARCH_SPRING = 1.7;
const ARCH_SEG = 10;

function arcade(gb: GB, world: World, ch: Chunk, x: number, z: number, alongX: boolean, bays: number) {
  const P = (u: number, y: number, v: number): V3 => (alongX ? [x + u, y, z + v] : [x - v, y, z + u]);
  const Nm = (u: number, y: number, v: number): V3 => (alongX ? [u, y, v] : [-v, y, u]);
  const gi = Math.floor((x + (alongX ? 0.1 : 0)) / C), gj = Math.floor((z + (alongX ? 0 : 0.1)) / C);
  const zone = world.zoneAt(gi, gj), red = world.redAt(gi, gj), top = ch.ceil[(gj - ch.cz * N) * N + (gi - ch.cx * N)];
  const face = (a: V3, b: V3, c: V3, d: V3, n: V3, surf: number, uvs?: number[]) => gb.q1(a, b, c, d, n, surf, zone, red, 0, uvs);
  const box = (u0: number, u1: number, y0: number, y1: number, h: number, surf: number) => {
    for (const s of [-1, 1]) {
      face(P(u0, y0, s * h), P(u1, y0, s * h), P(u1, y1, s * h), P(u0, y1, s * h), Nm(0, 0, s), surf);
      const u = s < 0 ? u0 : u1;
      face(P(u, y0, -h), P(u, y0, h), P(u, y1, h), P(u, y1, -h), Nm(s, 0, 0), surf);
    }
    face(P(u0, y1, -h), P(u1, y1, -h), P(u1, y1, h), P(u0, y1, h), [0, 1, 0], surf);
  };
  const post = 0.11, half = 0.085, rail = 1.08, spring = 1.82, head = 2.38, rad = 0.43, seg = 24;
  for (let i = 0; i <= bays; i++) {
    box(i * C - post, i * C + post, FLOOR_MIN, top, post, SURF.ARCADE_POST);
    box(i * C - post - 0.015, i * C + post + 0.015, FLOOR_MIN, 0.1, post + 0.015, SURF.ARCADE_POST);
  }
  for (let i = 0; i < bays; i++) {
    const u0 = i * C + post, u1 = (i + 1) * C - post, uc = (i + 0.5) * C;
    for (const s of [-1, 1]) {
      face(P(u0, FLOOR_MIN, s * 0.06), P(u1, FLOOR_MIN, s * 0.06), P(u1, rail, s * 0.06), P(u0, rail, s * 0.06), Nm(0, 0, s), SURF.ARCADE_WALL);
      face(P(u0, spring, s * half), P(uc - rad, spring, s * half), P(uc - rad, head, s * half), P(u0, head, s * half), Nm(0, 0, s), SURF.ARCADE_WALL);
      face(P(uc + rad, spring, s * half), P(u1, spring, s * half), P(u1, head, s * half), P(uc + rad, head, s * half), Nm(0, 0, s), SURF.ARCADE_WALL);
    }
    box(u0, u1, rail, rail + 0.045, 0.085, SURF.ARCADE_POST);
    face(P(u0, spring, -half), P(uc - rad, spring, -half), P(uc - rad, spring, half), P(u0, spring, half), [0, -1, 0], SURF.ARCADE_POST);
    face(P(uc + rad, spring, -half), P(u1, spring, -half), P(u1, spring, half), P(uc + rad, spring, half), [0, -1, 0], SURF.ARCADE_POST);
    face(P(u0, head, -half), P(u1, head, -half), P(u1, head, half), P(u0, head, half), [0, 1, 0], SURF.ARCADE_POST);
    for (let k = 0; k < seg; k++) {
      const a = Math.PI * (1 - k / seg), b = Math.PI * (1 - (k + 1) / seg);
      const ua = uc + rad * Math.cos(a), ya = spring + rad * Math.sin(a), ub = uc + rad * Math.cos(b), yb = spring + rad * Math.sin(b);
      for (const s of [-1, 1]) face(P(ua, ya, s * half), P(ub, yb, s * half), P(ub, head, s * half), P(ua, head, s * half), Nm(0, 0, s), SURF.ARCADE_WALL);
      const mid = (a + b) / 2;
      face(P(ua, ya, -half), P(ub, yb, -half), P(ub, yb, half), P(ua, ya, half), Nm(-Math.cos(mid), -Math.sin(mid), 0), SURF.ARCADE_POST);
    }
    if (i % 3 === 1) for (const s of [-1, 1]) face(P(uc - 0.036, 0.25, s * 0.064), P(uc + 0.036, 0.25, s * 0.064), P(uc + 0.036, 0.365, s * 0.064), P(uc - 0.036, 0.365, s * 0.064), Nm(0, 0, s), SURF.OUTLET, [0, 0, 1, 0, 1, 1, 0, 1]);
  }
}

export interface ChunkGeo {
  main: THREE.BufferGeometry | null;
  water: THREE.BufferGeometry | null;
  tris: number;
}

export function buildChunkGeometry(world: World, ch: Chunk, seed: number): ChunkGeo {
  const ox = ch.cx * CH, oz = ch.cz * CH;
  const gb = new GB(ox, oz), wb = new GB(ox, oz);
  const gi0 = ch.cx * N, gj0 = ch.cz * N;
  const h = T / 2;

  const vy = new Float32Array((N + 1) * (N + 1));
  const vr = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    vy[j * (N + 1) + i] = world.vertexY(gi0 + i, gj0 + j);
    let s = 0, n = 0;
    for (let b = -1; b <= 0; b++) for (let a = -1; a <= 0; a++) {
      if (!world.isSolid(gi0 + i + a, gj0 + j + b)) { s += world.redAt(gi0 + i + a, gj0 + j + b); n++; }
    }
    vr[j * (N + 1) + i] = n ? s / n : 0;
  }
  const VY = (i: number, j: number) => vy[j * (N + 1) + i];

  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const c = j * N + i;
    if (ch.solid[c]) continue;
    const x0 = (gi0 + i) * C, x1 = x0 + C, z0 = (gj0 + j) * C, z1 = z0 + C;
    const zone = ch.zone[c];
    const y00 = VY(i, j), y10 = VY(i + 1, j), y11 = VY(i + 1, j + 1), y01 = VY(i, j + 1);
    const r00 = vr[j * (N + 1) + i], r10 = vr[j * (N + 1) + i + 1], r11 = vr[(j + 1) * (N + 1) + i + 1], r01 = vr[(j + 1) * (N + 1) + i];
    const cy = ch.ceil[c];
    gb.q1([x0, cy, z0], [x1, cy, z0], [x1, cy, z1], [x0, cy, z1], [0, -1, 0], SURF.CEIL, zone, ch.red[c] / 255);
    if (ch.hole[c]) {
      const nb: [number, number, number, V3, V3, V3, V3, V3][] = [
        [i - 1, j, 0, [x0, y01, z1], [x0, y00, z0], [x0, -HOLE_DEPTH, z0], [x0, -HOLE_DEPTH, z1], [1, 0, 0]],
        [i + 1, j, 0, [x1, y10, z0], [x1, y11, z1], [x1, -HOLE_DEPTH, z1], [x1, -HOLE_DEPTH, z0], [-1, 0, 0]],
        [i, j - 1, 0, [x0, y00, z0], [x1, y10, z0], [x1, -HOLE_DEPTH, z0], [x0, -HOLE_DEPTH, z0], [0, 0, 1]],
        [i, j + 1, 0, [x1, y11, z1], [x0, y01, z1], [x0, -HOLE_DEPTH, z1], [x1, -HOLE_DEPTH, z1], [0, 0, -1]],
      ];
      for (const [ni, nj, , a, b, cc, d, n] of nb) {
        if (!world.holeAt(gi0 + ni, gj0 + nj) && !world.isSolid(gi0 + ni, gj0 + nj)) {
          const ii = [SURF.HOLE, 0, 0, 0, SURF.HOLE, 0, 0, 0, SURF.HOLE, 0, 0, HOLE_DEPTH, SURF.HOLE, 0, 0, HOLE_DEPTH];
          gb.quad(a, b, cc, d, n, [SURF.HOLE, 0, 0, 0, SURF.HOLE, 0, 0, 0, SURF.HOLE, 0, 0, HOLE_DEPTH, SURF.HOLE, 0, 0, HOLE_DEPTH]);
          void ii;
        }
      }
      gb.q1([x0, -HOLE_DEPTH, z0], [x1, -HOLE_DEPTH, z0], [x1, -HOLE_DEPTH, z1], [x0, -HOLE_DEPTH, z1], [0, 1, 0], SURF.HOLE, 0, 0, HOLE_DEPTH);
      continue;
    }
    gb.quad([x0, y00, z0], [x1, y10, z0], [x1, y11, z1], [x0, y01, z1], [0, 1, 0],
      [SURF.FLOOR, zone, r00, 0, SURF.FLOOR, zone, r10, 0, SURF.FLOOR, zone, r11, 0, SURF.FLOOR, zone, r01, 0]);
    if (zone === Z.BLACKOUT && Math.min(y00, y10, y11, y01) < WATER_Y - 0.004) {
      wb.q1([x0, WATER_Y, z0], [x1, WATER_Y, z0], [x1, WATER_Y, z1], [x0, WATER_Y, z1], [0, 1, 0], SURF.WATER, zone);
    }
  }

  const cellFloor = (i: number, j: number) => !world.isSolid(i, j);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const gi = gi0 + i, gj = gj0 + j;
    for (const ax of [0, 1] as const) {
      const t = (ax === 0 ? ch.ev : ch.eh)[j * N + i];
      const aI = ax === 0 ? gi - 1 : gi, aJ = ax === 0 ? gj : gj - 1;
      const fa = cellFloor(aI, aJ), fb = cellFloor(gi, gj);
      const ya = fa ? world.ceilAt(aI, aJ) : 0, yb = fb ? world.ceilAt(gi, gj) : 0;
      const xc = gi * C, zc = gj * C;
      const P = (u: number, y: number, s: number): V3 => (ax === 1 ? [u, y, zc + s] : [xc + s, y, u]);
      const Nv = (s: number): V3 => (ax === 1 ? [0, 0, s] : [s, 0, 0]);
      const u0 = (ax === 1 ? gi * C : gj * C) + h, u1 = (ax === 1 ? (gi + 1) * C : (gj + 1) * C) - h;

      if (t === E.OPEN) {
        if (fa && fb && Math.abs(ya - yb) > 0.01) {
          const lo = Math.min(ya, yb), hi = Math.max(ya, yb);
          const ue0 = ax === 1 ? gi * C : gj * C, ue1 = ue0 + C;
          const toward = yb > ya ? 1 : -1;
          const zone = ch.zone[j * N + i];
          gb.q1(P(ue0, lo, 0), P(ue1, lo, 0), P(ue1, hi, 0), P(ue0, hi, 0), Nv(toward), SURF.SOFFIT, zone);
        }
        continue;
      }
      for (const side of [-1, 1] as const) {
        const f = side < 0 ? fa : fb;
        if (!f) continue;
        const cy = side < 0 ? ya : yb;
        const cI = side < 0 ? aI : gi, cJ = side < 0 ? aJ : gj;
        const zone = world.zoneAt(cI, cJ), red = world.redAt(cI, cJ);
        const n = Nv(side);
        const off = side * h;
        if (t === E.WALL || t === E.EXIT) {
          const surf = t === E.EXIT ? SURF.EXIT : SURF.WALL;
          gb.q1(P(u0, FLOOR_MIN, off), P(u1, FLOOR_MIN, off), P(u1, cy, off), P(u0, cy, off), n, surf, zone, red);
          if (t === E.WALL && zone !== Z.BLACKOUT && hash01(seed, gi, gj, ax * 2 + (side > 0 ? 1 : 0), 0x0c) < 0.032) {
            const uc = (u0 + u1) / 2 + (hash01(seed, gi, gj, ax, 0x0d) - 0.5) * 0.4;
            const ow = 0.036, oh = 0.058, od = 0.018, y0 = 0.3 - oh, y1 = 0.3 + oh;
            const so = off + side * od;
            gb.q1(P(uc - ow, y0, so), P(uc + ow, y0, so), P(uc + ow, y1, so), P(uc - ow, y1, so), n, SURF.OUTLET, zone, red, 0, [0, 0, 1, 0, 1, 1, 0, 1]);
            const sides: [number, number, number, number][] = [[uc - ow, y0, uc + ow, y0], [uc + ow, y0, uc + ow, y1], [uc + ow, y1, uc - ow, y1], [uc - ow, y1, uc - ow, y0]];
            for (const [ua, ya2, ub, yb2] of sides) {
              const dux = ub - ua, duy = yb2 - ya2;
              const nn: V3 = ax === 1 ? [duy !== 0 ? 0 : 0, 0, 0] : [0, 0, 0];
              void nn;
              const nl = Math.hypot(dux, duy);
              const pu = duy / nl, py = -dux / nl;
              const nrm: V3 = ax === 1 ? [pu, py, 0] : [0, py, pu];
              gb.q1(P(ua, ya2, off), P(ub, yb2, off), P(ub, yb2, so), P(ua, ya2, so), nrm, SURF.OUTLET, zone, red, 0, [-1, -1, -1, -1, -1, -1, -1, -1]);
            }
          }
        } else if (t === E.DOOR) {
          const top = cy;
          if (top > DOOR_H + 0.02) {
            const band = Math.min(top, DOOR_H + 0.1);
            gb.q1(P(u0, DOOR_H, off), P(u1, DOOR_H, off), P(u1, band, off), P(u0, band, off), n, SURF.TRIM, zone, red);
            if (top > band) gb.q1(P(u0, band, off), P(u1, band, off), P(u1, top, off), P(u0, top, off), n, SURF.WALL, zone, red);
          }
        } else if (t === E.ARCH) {
          const ua = u0 + ARCH_PIER, ub = u1 - ARCH_PIER, uc = (ua + ub) / 2, rr = (ub - ua) / 2;
          const apex = ARCH_SPRING + rr;
          const top = Math.max(cy, apex + 0.1);
          gb.q1(P(u0, FLOOR_MIN, off), P(ua, FLOOR_MIN, off), P(ua, top, off), P(u0, top, off), n, SURF.WALL, zone, red);
          gb.q1(P(ub, FLOOR_MIN, off), P(u1, FLOOR_MIN, off), P(u1, top, off), P(ub, top, off), n, SURF.WALL, zone, red);
          for (let k = 0; k < ARCH_SEG; k++) {
            const ka = ua + (2 * rr * k) / ARCH_SEG, kb = ua + (2 * rr * (k + 1)) / ARCH_SEG;
            const yA = ARCH_SPRING + Math.sqrt(Math.max(0, rr * rr - (ka - uc) ** 2)), yB = ARCH_SPRING + Math.sqrt(Math.max(0, rr * rr - (kb - uc) ** 2));
            gb.q1(P(ka, yA, off), P(kb, yB, off), P(kb, top, off), P(ka, top, off), n, SURF.WALL, zone, red);
          }
        }
      }
      if (t === E.DOOR) {
        const zone = fb ? world.zoneAt(gi, gj) : world.zoneAt(aI, aJ);
        gb.q1(P(u0, DOOR_H, -h), P(u1, DOOR_H, -h), P(u1, DOOR_H, h), P(u0, DOOR_H, h), [0, -1, 0], SURF.TRIM, zone);
      } else if (t === E.ARCH) {
        const zone = fb ? world.zoneAt(gi, gj) : world.zoneAt(aI, aJ);
        const ua = u0 + ARCH_PIER, ub = u1 - ARCH_PIER, uc = (ua + ub) / 2, rr = (ub - ua) / 2;
        const Nu = (nu: number, ny: number): V3 => (ax === 1 ? [nu, ny, 0] : [0, ny, nu]);
        gb.q1(P(ua, FLOOR_MIN, -h), P(ua, FLOOR_MIN, h), P(ua, ARCH_SPRING, h), P(ua, ARCH_SPRING, -h), Nu(1, 0), SURF.SOFFIT, zone);
        gb.q1(P(ub, FLOOR_MIN, -h), P(ub, FLOOR_MIN, h), P(ub, ARCH_SPRING, h), P(ub, ARCH_SPRING, -h), Nu(-1, 0), SURF.SOFFIT, zone);
        for (let k = 0; k < ARCH_SEG; k++) {
          const ka = ua + (2 * rr * k) / ARCH_SEG, kb = ua + (2 * rr * (k + 1)) / ARCH_SEG;
          const yA = ARCH_SPRING + Math.sqrt(Math.max(0, rr * rr - (ka - uc) ** 2)), yB = ARCH_SPRING + Math.sqrt(Math.max(0, rr * rr - (kb - uc) ** 2));
          const mu = (ka + kb) / 2, my = (yA + yB) / 2;
          let nu = -(yB - yA), ny = kb - ka;
          if (nu * (uc - mu) + ny * (ARCH_SPRING - my) < 0) { nu = -nu; ny = -ny; }
          const l = Math.hypot(nu, ny);
          gb.q1(P(ka, yA, -h), P(kb, yB, -h), P(kb, yB, h), P(ka, yA, h), Nu(nu / l, ny / l), SURF.SOFFIT, zone);
        }
      }
    }
  }

  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const gi = gi0 + i, gj = gj0 + j;
    const eE = world.edge(1, gi, gj), eW = world.edge(1, gi - 1, gj), eS = world.edge(0, gi, gj), eN = world.edge(0, gi, gj - 1);
    if (eE + eW + eS + eN === 0) continue;
    const vx = gi * C, vz = gj * C;
    const NE: [number, number] = [gi, gj - 1], SE: [number, number] = [gi, gj], NW: [number, number] = [gi - 1, gj - 1], SW: [number, number] = [gi - 1, gj];
    const faces: [number, [number, number], [number, number], V3][] = [
      [eE, NE, SE, [1, 0, 0]],
      [eW, NW, SW, [-1, 0, 0]],
      [eS, SW, SE, [0, 0, 1]],
      [eN, NW, NE, [0, 0, -1]],
    ];
    for (const [et, c1, c2, n] of faces) {
      if (WALLISH(et)) continue;
      const f1 = cellFloor(c1[0], c1[1]), f2 = cellFloor(c2[0], c2[1]);
      if (!f1 && !f2) continue;
      let top = Math.max(f1 ? world.ceilAt(c1[0], c1[1]) : 0, f2 ? world.ceilAt(c2[0], c2[1]) : 0);
      let surf: number = SURF.WALL;
      if (et === E.DOOR) { top = DOOR_H; surf = SURF.TRIM; }
      const src = f1 ? c1 : c2;
      const zone = world.zoneAt(src[0], src[1]), red = world.redAt(src[0], src[1]);
      let a: V3, b: V3, c: V3, d: V3;
      if (n[0] !== 0) {
        const x = vx + n[0] * h;
        a = [x, FLOOR_MIN, vz - h]; b = [x, FLOOR_MIN, vz + h]; c = [x, top, vz + h]; d = [x, top, vz - h];
      } else {
        const z = vz + n[2] * h;
        a = [vx - h, FLOOR_MIN, z]; b = [vx + h, FLOOR_MIN, z]; c = [vx + h, top, z]; d = [vx - h, top, z];
      }
      gb.q1(a, b, c, d, n, surf, zone, red);
    }
  }

  for (const p of ch.pillars) {
    const gi = Math.floor(p.x / C), gj = Math.floor(p.z / C);
    const top = world.ceilAt(gi, gj);
    const zone = world.zoneAt(gi, gj), red = world.redAt(gi, gj);
    const x0 = p.x - p.w / 2, x1 = p.x + p.w / 2, z0 = p.z - p.d / 2, z1 = p.z + p.d / 2;
    gb.q1([x0, FLOOR_MIN, z0], [x1, FLOOR_MIN, z0], [x1, top, z0], [x0, top, z0], [0, 0, -1], SURF.WALL, zone, red);
    gb.q1([x1, FLOOR_MIN, z0], [x1, FLOOR_MIN, z1], [x1, top, z1], [x1, top, z0], [1, 0, 0], SURF.WALL, zone, red);
    gb.q1([x1, FLOOR_MIN, z1], [x0, FLOOR_MIN, z1], [x0, top, z1], [x1, top, z1], [0, 0, 1], SURF.WALL, zone, red);
    gb.q1([x0, FLOOR_MIN, z1], [x0, FLOOR_MIN, z0], [x0, top, z0], [x0, top, z1], [-1, 0, 0], SURF.WALL, zone, red);
  }

  for (const f of ch.fixtures) {
    const gi = Math.floor(f.x / C), gj = Math.floor(f.z / C);
    const ceilY = world.ceilAt(gi, gj);
    const x0 = f.x - f.w / 2, x1 = f.x + f.w / 2, z0 = f.z - f.d / 2, z1 = f.z + f.d / 2;
    const fb = 0.026, y = ceilY - 0.02;
    const zone = world.zoneAt(gi, gj);
    const bx0 = x0 - 0.03, bx1 = x1 + 0.03, bz0 = z0 - 0.03, bz1 = z1 + 0.03, by = ceilY - 0.012;
    gb.q1([bx0, by, bz0], [bx1, by, bz0], [bx1, by, bz1], [bx0, by, bz1], [0, -1, 0], SURF.FIXTURE_FRAME, zone);
    gb.q1([bx0, by, bz0], [bx1, by, bz0], [bx1, ceilY, bz0], [bx0, ceilY, bz0], [0, 0, -1], SURF.FIXTURE_FRAME, zone);
    gb.q1([bx1, by, bz1], [bx0, by, bz1], [bx0, ceilY, bz1], [bx1, ceilY, bz1], [0, 0, 1], SURF.FIXTURE_FRAME, zone);
    gb.q1([bx0, by, bz1], [bx0, by, bz0], [bx0, ceilY, bz0], [bx0, ceilY, bz1], [-1, 0, 0], SURF.FIXTURE_FRAME, zone);
    gb.q1([bx1, by, bz0], [bx1, by, bz1], [bx1, ceilY, bz1], [bx1, ceilY, bz0], [1, 0, 0], SURF.FIXTURE_FRAME, zone);
    void fb;
    const inf = [SURF.FIXTURE, f.grp, f.inten, 0];
    gb.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, -1, 0], [...inf, ...inf, ...inf, ...inf], [0, 0, 1, 0, 1, 1, 0, 1]);
  }

  for (const it of furnishing(world, ch).items) if (it.kind.startsWith("arcade")) arcade(gb, world, ch, it.x, it.z, it.ry === 0, Number(it.kind.slice(6)));
  const main = gb.geometry(), water = wb.geometry();
  return { main, water, tris: (gb.idx.length + wb.idx.length) / 3 };
}

const MARGIN = 9;
const SZ = N + 2 * MARGIN;

export function bakeLightmap(world: World, ch: Chunk): Uint8Array {
  const gx0 = ch.cx * N - MARGIN, gz0 = ch.cz * N - MARGIN;
  const solid = new Uint8Array(SZ * SZ), ev = new Uint8Array(SZ * SZ + SZ + 1), eh = new Uint8Array(SZ * SZ + SZ + 1);
  const pil = new Int16Array(SZ * SZ).fill(-1);
  const rects: number[] = [];
  for (let j = 0; j < SZ; j++) for (let i = 0; i < SZ; i++) {
    const gi = gx0 + i, gj = gz0 + j;
    solid[j * SZ + i] = world.isSolid(gi, gj) ? 1 : 0;
    ev[j * SZ + i] = world.edge(0, gi, gj);
    eh[j * SZ + i] = world.edge(1, gi, gj);
  }
  const fixtures: { x: number; z: number; y: number; inten: number; grp: number }[] = [];
  const minX = gx0 * C, maxX = (gx0 + SZ) * C, minZ = gz0 * C, maxZ = (gz0 + SZ) * C;
  for (let cz = ch.cz - 1; cz <= ch.cz + 1; cz++) for (let cx = ch.cx - 1; cx <= ch.cx + 1; cx++) {
    const c = world.chunk(cx, cz);
    for (const f of c.fixtures) if (f.grp >= 0 && f.x > minX && f.x < maxX && f.z > minZ && f.z < maxZ) fixtures.push(f);
    for (const p of c.pillars) {
      const li = Math.floor(p.x / C) - gx0, lj = Math.floor(p.z / C) - gz0;
      if (li < 0 || lj < 0 || li >= SZ || lj >= SZ) continue;
      pil[lj * SZ + li] = rects.length / 4;
      rects.push(p.x - p.w / 2, p.z - p.d / 2, p.x + p.w / 2, p.z + p.d / 2);
    }
  }
  const vis = (x0: number, z0: number, x1: number, z1: number): number => {
    const dx = x1 - x0, dz = z1 - z0;
    let i = Math.floor(x0 / C) - gx0, j = Math.floor(z0 / C) - gz0;
    const ei = Math.floor(x1 / C) - gx0, ej = Math.floor(z1 / C) - gz0;
    if (i < 0 || j < 0 || i >= SZ || j >= SZ) return 0;
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const adx = Math.abs(dx), adz = Math.abs(dz);
    const tdx = adx > 1e-9 ? C / adx : Infinity, tdz = adz > 1e-9 ? C / adz : Infinity;
    let tx = adx > 1e-9 ? ((dx > 0 ? (i + gx0 + 1) * C - x0 : x0 - (i + gx0) * C) / adx) : Infinity;
    let tz = adz > 1e-9 ? ((dz > 0 ? (j + gz0 + 1) * C - z0 : z0 - (j + gz0) * C) / adz) : Infinity;
    let trans = 1;
    for (let n = 0; n < 60; n++) {
      const pk = pil[j * SZ + i];
      if (pk >= 0) {
        const bx0 = rects[pk * 4], bz0 = rects[pk * 4 + 1], bx1 = rects[pk * 4 + 2], bz1 = rects[pk * 4 + 3];
        let tmin = 0, tmax = 1;
        if (Math.abs(dx) > 1e-9) { const a = (bx0 - x0) / dx, b = (bx1 - x0) / dx; tmin = Math.max(tmin, Math.min(a, b)); tmax = Math.min(tmax, Math.max(a, b)); }
        else if (x0 < bx0 || x0 > bx1) tmax = -1;
        if (Math.abs(dz) > 1e-9) { const a = (bz0 - z0) / dz, b = (bz1 - z0) / dz; tmin = Math.max(tmin, Math.min(a, b)); tmax = Math.min(tmax, Math.max(a, b)); }
        else if (z0 < bz0 || z0 > bz1) tmax = -1;
        if (tmax >= tmin && tmax > 0) return 0;
      }
      if (i === ei && j === ej) break;
      let t: number;
      if (tx < tz) {
        const ii = sx > 0 ? i + 1 : i;
        t = ii < SZ ? ev[j * SZ + ii] : 0;
        i += sx; tx += tdx;
      } else {
        const jj = sz > 0 ? j + 1 : j;
        t = jj < SZ ? eh[jj * SZ + i] : 0;
        j += sz; tz += tdz;
      }
      if (t === E.WALL || t === E.EXIT) return 0;
      if (t === E.DOOR) trans *= 0.7;
      if (i < 0 || j < 0 || i >= SZ || j >= SZ) return 0;
      if (solid[j * SZ + i]) return 0;
    }
    return trans;
  };

  const out = new Uint8Array(LM_W * LM_W * 4);
  const texel = C / LM;
  const wx0 = (ch.cx * N - LM_PAD) * C, wz0 = (ch.cz * N - LM_PAD) * C;
  const R = 10.5, R2 = R * R;
  for (let tz = 0; tz < LM_W; tz++) for (let tx = 0; tx < LM_W; tx++) {
    const x = wx0 + (tx + 0.5) * texel, z = wz0 + (tz + 0.5) * texel;
    const ci = Math.floor(x / C) - gx0, cj = Math.floor(z / C) - gz0;
    const o = (tz * LM_W + tx) * 4;
    out[o + 3] = 255;
    if (ci < 0 || cj < 0 || ci >= SZ || cj >= SZ || solid[cj * SZ + ci]) continue;
    const pk = pil[cj * SZ + ci];
    if (pk >= 0 && x > rects[pk * 4] && x < rects[pk * 4 + 2] && z > rects[pk * 4 + 1] && z < rects[pk * 4 + 3]) continue;
    const acc = [0, 0, 0];
    for (const f of fixtures) {
      const dx = f.x - x, dz = f.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 > R2) continue;
      const hh = f.y - 1.2;
      const dd = d2 + hh * hh;
      let v = 1 / (1 + dd / 5.2);
      const fall = 1 - d2 / R2;
      v *= fall * fall;
      if (v < 0.01) continue;
      v *= vis(x, z, f.x, f.z);
      acc[f.grp] += v * f.inten;
    }
    out[o] = Math.min(255, acc[0] * 150);
    out[o + 1] = Math.min(255, acc[1] * 150);
    out[o + 2] = Math.min(255, acc[2] * 150);
  }
  return out;
}
