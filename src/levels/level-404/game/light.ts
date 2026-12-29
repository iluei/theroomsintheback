// Incremental shadow baker: long, low-sun shadows into a per-chunk texture. Texels sit on a global 0.5 m lattice, so chunk borders match exactly.
import { CH, MOUND, SUN, moundProfile } from "./core";
import type { World } from "./world";

export const SH_TEX = 0.5, SH_N = Math.round(CH / SH_TEX) + 2;
const REACH = 70;
type Box = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; wrong: boolean };

export class ShadowBaker {
  out = new Uint8Array(SH_N * SH_N);
  done = false; private row = 0; private boxes: Box[] = []; private ox: number; private oz: number; private nearMound: boolean;
  constructor(private w: World, cx: number, cz: number) {
    this.ox = cx * CH - SH_TEX; this.oz = cz * CH - SH_TEX;
    const x0 = this.ox, z0 = this.oz, x1 = x0 + SH_N * SH_TEX, z1 = z0 + SH_N * SH_TEX;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const c of w.chunk(cx + i, cz + j).casters) {
      const dx = c.wrong ? -SUN[0] : SUN[0], dz = c.wrong ? -SUN[2] : SUN[2];
      const rx0 = Math.min(c.x0, c.x0 - dx * REACH * 0.5), rx1 = Math.max(c.x1, c.x1 - dx * REACH * 0.5), rz0 = Math.min(c.z0, c.z0 - dz * REACH * 0.5), rz1 = Math.max(c.z1, c.z1 - dz * REACH * 0.5);
      if (rx1 < x0 || rx0 > x1 || rz1 < z0 || rz0 > z1) continue;
      this.boxes.push(c);
    }
    this.nearMound = Math.hypot(x0 + 16 - MOUND.x, z0 + 16 - MOUND.z) < MOUND.R + 80;
  }
  step(ms: number) {
    const t0 = performance.now();
    while (!this.done && performance.now() - t0 < ms) this.rows(1);
  }
  private rows(n: number) {
    for (let r = 0; r < n && this.row < SH_N; r++, this.row++) {
      const z = this.oz + (this.row + 0.5) * SH_TEX;
      const near = this.boxes.filter((c) => { const end = z + (c.wrong ? -SUN[2] : SUN[2]) * REACH; return Math.max(z, end) >= c.z0 && Math.min(z, end) <= c.z1; });
      for (let i = 0; i < SH_N; i++) this.out[this.row * SH_N + i] = this.texel(this.ox + (i + 0.5) * SH_TEX, z, near);
    }
    if (this.row >= SH_N) this.done = true;
  }
  private texel(x: number, z: number, boxes: Box[]): number {
    const y = this.w.ground(x, z) + 0.05;
    for (const b of boxes) {
      const sx = b.wrong ? -SUN[0] : SUN[0], sz = b.wrong ? -SUN[2] : SUN[2], sy = SUN[1];
      let t0 = 0, t1 = REACH;
      const ax = (o: number, d: number, lo: number, hi: number) => {
        if (Math.abs(d) < 1e-6) return o >= lo && o <= hi;
        let a = (lo - o) / d, c = (hi - o) / d; if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, c); return t0 <= t1;
      };
      if (ax(x, sx, b.x0, b.x1) && ax(y, sy, b.y0, b.y1) && ax(z, sz, b.z0, b.z1)) return 255;
    }
    if (this.nearMound) for (let s = 1.5; s < 46; s += 2) {
      const px = x + SUN[0] * s, pz = z + SUN[2] * s, d = Math.hypot(px - MOUND.x, pz - MOUND.z);
      if (d < MOUND.R && y + SUN[1] * s < MOUND.H * moundProfile(d / MOUND.R) - 0.2) return 255;
    }
    return 0;
  }
}
