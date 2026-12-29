// Incremental lightmap baker: ceiling lamps -> floor-plan texture. Light stops at walls (ray march over a rasterised occupancy grid).
// RGB = light colour (value / 100 * 255 scale, see shader), A = ambient occlusion from distance to walls.
import { BM } from "./core";
import type { Built, LightSrc } from "./mesher";

export const LM_TEX = 0.4;
const OCC = 0.2;
export const MARGIN = 8;
const GAIN = 64;

export class Baker {
  N: number; size: number; x0: number; z0: number;
  out: Uint8Array;
  done = false;
  private on: number; private occ: Uint8Array; private valid: Uint8Array; private raw: Float32Array; private ao: Float32Array;
  private phase = 0; private row = 0; private lights: LightSrc[];
  constructor(bi: number, bj: number, builts: Built[]) {
    this.size = BM + 2 * MARGIN; this.x0 = bi * BM - MARGIN; this.z0 = bj * BM - MARGIN;
    this.N = Math.ceil(this.size / LM_TEX);
    this.out = new Uint8Array(this.N * this.N * 4);
    this.on = Math.ceil(this.size / OCC);
    this.occ = new Uint8Array(this.on * this.on);
    this.valid = new Uint8Array(this.N * this.N); this.raw = new Float32Array(this.N * this.N * 3); this.ao = new Float32Array(this.N * this.N).fill(1);
    this.lights = [];
    for (const b of builts) {
      for (const l of b.lights) if (l.x > this.x0 - l.R && l.x < this.x0 + this.size + l.R && l.z > this.z0 - l.R && l.z < this.z0 + this.size + l.R) this.lights.push(l);
      for (const c of b.cols) {
        if (c.h < 1.75) continue;
        const i0 = Math.max(0, Math.floor((c.x0 - this.x0) / OCC)), i1 = Math.min(this.on - 1, Math.floor((c.x1 - this.x0) / OCC));
        const j0 = Math.max(0, Math.floor((c.z0 - this.z0) / OCC)), j1 = Math.min(this.on - 1, Math.floor((c.z1 - this.z0) / OCC));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.occ[j * this.on + i] = 1;
      }
    }
  }
  step(ms: number) {
    const t0 = performance.now();
    while (!this.done && performance.now() - t0 < ms) this.work();
  }
  private blocked(x: number, z: number): boolean {
    const i = Math.floor((x - this.x0) / OCC), j = Math.floor((z - this.z0) / OCC);
    if (i < 0 || j < 0 || i >= this.on || j >= this.on) return false;
    return this.occ[j * this.on + i] === 1;
  }
  private work() {
    const N = this.N;
    if (this.phase === 0) {
      const r1 = Math.min(N, this.row + 4);
      for (let j = this.row; j < r1; j++) for (let i = 0; i < N; i++) {
        const x = this.x0 + (i + 0.5) * LM_TEX, z = this.z0 + (j + 0.5) * LM_TEX, o = (j * N + i) * 3;
        if (this.blocked(x, z)) continue;
        this.valid[j * N + i] = 1;
        let r = 0, g = 0, b = 0;
        for (const l of this.lights) {
          const dx = l.x - x, dz = l.z - z, d2 = dx * dx + dz * dz, R2 = l.R * l.R;
          if (d2 > R2) continue;
          const dd = d2 + (l.y - 1.0) * (l.y - 1.0), fall = 1 - d2 / R2;
          const v = (1 / (1 + dd / 5)) * fall * fall * l.I;
          if (v < 0.012) continue;
          const d = Math.sqrt(d2), steps = Math.max(1, Math.floor(d / 0.16));
          let vis = true;
          for (let s = 1; s < steps; s++) { const t = s / steps; if (this.blocked(x + dx * t, z + dz * t)) { vis = false; break; } }
          if (vis) { r += v * l.c[0]; g += v * l.c[1]; b += v * l.c[2]; }
        }
        this.raw[o] = r; this.raw[o + 1] = g; this.raw[o + 2] = b;
        let blk = 0;
        for (let a = 0; a < 8; a++) { const ca = Math.cos(a * 0.7854), sa = Math.sin(a * 0.7854); if (this.blocked(x + ca * 0.2, z + sa * 0.2)) blk += 1; if (this.blocked(x + ca * 0.45, z + sa * 0.45)) blk += 0.6; if (this.blocked(x + ca * 0.8, z + sa * 0.8)) blk += 0.3; }
        this.ao[j * N + i] = 1 - Math.min(0.55, (blk / 15.2) * 0.9);
      }
      this.row = r1;
      if (r1 >= N) { this.phase = 1; this.row = 0; }
      return;
    }
    for (let pass = 0; pass < 3; pass++) {
      const nv = new Uint8Array(this.valid);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        if (this.valid[j * N + i]) continue;
        let a = 0, b = 0, c = 0, ao = 0, n = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= N || jj >= N || !this.valid[jj * N + ii]) continue;
          const q = (jj * N + ii) * 3; a += this.raw[q]; b += this.raw[q + 1]; c += this.raw[q + 2]; ao += this.ao[jj * N + ii]; n++;
        }
        if (n) { const q = (j * N + i) * 3; this.raw[q] = a / n; this.raw[q + 1] = b / n; this.raw[q + 2] = c / n; this.ao[j * N + i] = ao / n; nv[j * N + i] = 1; }
      }
      this.valid = nv;
    }
    for (let k = 0; k < N * N; k++) {
      this.out[k * 4] = Math.min(255, this.raw[k * 3] * GAIN); this.out[k * 4 + 1] = Math.min(255, this.raw[k * 3 + 1] * GAIN);
      this.out[k * 4 + 2] = Math.min(255, this.raw[k * 3 + 2] * GAIN); this.out[k * 4 + 3] = Math.min(255, this.ao[k] * 255);
    }
    this.done = true;
  }
}
