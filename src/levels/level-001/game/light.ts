import { C, E, LM, LM_PAD, LM_W, N } from "./core";
import type { Chunk, Fixture } from "./world";
import { World } from "./world";

const MARGIN = 12;
const SZ = N + 2 * MARGIN;

export class Baker {
  out = new Uint8Array(LM_W * LM_W * 4);
  done = false;
  private row = 0;
  private fn: (r0: number, r1: number) => void;
  constructor(world: World, ch: Chunk) { this.fn = setup(world, ch, this.out); }
  step(rows = 16) { const r1 = Math.min(LM_W, this.row + rows); this.fn(this.row, r1); this.row = r1; if (r1 >= LM_W) this.done = true; }
}

function setup(world: World, ch: Chunk, out: Uint8Array): (r0: number, r1: number) => void {
  const gx0 = ch.cx * N - MARGIN, gz0 = ch.cz * N - MARGIN;
  const ev = new Uint8Array(SZ * SZ + SZ + 1), eh = new Uint8Array(SZ * SZ + SZ + 1);
  const pil = new Int16Array(SZ * SZ).fill(-1);
  const rects: number[] = [];
  for (let j = 0; j < SZ; j++) for (let i = 0; i < SZ; i++) {
    ev[j * SZ + i] = world.edge(0, gx0 + i, gz0 + j);
    eh[j * SZ + i] = world.edge(1, gx0 + i, gz0 + j);
  }
  const minX = gx0 * C, maxX = (gx0 + SZ) * C, minZ = gz0 * C, maxZ = (gz0 + SZ) * C;
  const fixtures: (Fixture & { R2: number; s2: number })[] = [];
  for (let cz = ch.cz - 1; cz <= ch.cz + 1; cz++) for (let cx = ch.cx - 1; cx <= ch.cx + 1; cx++) {
    const c = world.chunk(cx, cz);
    for (const f of c.fixtures) {
      if (f.x < minX || f.x > maxX || f.z < minZ || f.z > maxZ) continue;
      const hh = Math.max(0.5, f.y - 1.2);
      const R = f.kind === 4 ? 3.2 : f.kind === 2 ? 8 : Math.min(17, 9 + hh * 1.5);
      fixtures.push({ ...f, R2: R * R, s2: f.kind === 4 ? 1.2 : 2.4 + 0.7 * hh * hh });
    }
    for (const p of c.pillars) {
      const li = Math.floor(p.x / C) - gx0, lj = Math.floor(p.z / C) - gz0;
      const k = p.kind === 1 ? 0.8 : 1;
      for (let dj = -1; dj <= 0; dj++) for (let di = -1; di <= 0; di++) {
        const ii = li + di, jj = lj + dj;
        if (ii < 0 || jj < 0 || ii >= SZ || jj >= SZ) continue;
        if (pil[jj * SZ + ii] < 0) { pil[jj * SZ + ii] = rects.length / 4; rects.push(p.x - (p.w / 2) * k, p.z - (p.d / 2) * k, p.x + (p.w / 2) * k, p.z + (p.d / 2) * k); }
      }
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
    for (let n = 0; n < 70; n++) {
      const pk = pil[j * SZ + i];
      if (pk >= 0) {
        const bx0 = rects[pk * 4], bz0 = rects[pk * 4 + 1], bx1 = rects[pk * 4 + 2], bz1 = rects[pk * 4 + 3];
        let tmin = 0, tmax = 1;
        if (adx > 1e-9) { const a = (bx0 - x0) / dx, b = (bx1 - x0) / dx; tmin = Math.max(tmin, Math.min(a, b)); tmax = Math.min(tmax, Math.max(a, b)); }
        else if (x0 < bx0 || x0 > bx1) tmax = -1;
        if (adz > 1e-9) { const a = (bz0 - z0) / dz, b = (bz1 - z0) / dz; tmin = Math.max(tmin, Math.min(a, b)); tmax = Math.min(tmax, Math.max(a, b)); }
        else if (z0 < bz0 || z0 > bz1) tmax = -1;
        if (tmax >= tmin && tmax > 0) return 0;
      }
      if (i === ei && j === ej) break;
      let t: number;
      if (tx < tz) { const ii = sx > 0 ? i + 1 : i; t = ev[j * SZ + ii]; i += sx; tx += tdx; }
      else { const jj = sz > 0 ? j + 1 : j; t = eh[jj * SZ + i]; j += sz; tz += tdz; }
      if (t === E.WALL || t >= E.WALLD) return 0;
      if (t === E.DOOR) trans *= 0.55;
      if (i < 0 || j < 0 || i >= SZ || j >= SZ) return 0;
    }
    return trans;
  };

  const texel = C / LM;
  const wx0 = (ch.cx * N - LM_PAD) * C, wz0 = (ch.cz * N - LM_PAD) * C;
  return (r0: number, r1: number) => {
  for (let tz = r0; tz < r1; tz++) for (let tx = 0; tx < LM_W; tx++) {
    const x = wx0 + (tx + 0.5) * texel, z = wz0 + (tz + 0.5) * texel;
    const o = (tz * LM_W + tx) * 4;
    out[o + 3] = 255;
    const acc = [0, 0, 0];
    for (const f of fixtures) {
      const dx = f.x - x, dz = f.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 > f.R2) continue;
      let v = 1 / (1 + d2 / f.s2);
      const fall = 1 - d2 / f.R2;
      v *= fall * fall;
      if (v < 0.012) continue;
      v *= vis(x, z, f.x, f.z);
      acc[f.grp] += v * f.inten;
    }
    out[o] = Math.min(255, acc[0] * 120);
    out[o + 1] = Math.min(255, acc[1] * 140);
    out[o + 2] = Math.min(255, acc[2] * 120);
  }
  };
}
