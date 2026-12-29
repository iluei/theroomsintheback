// Incremental lightmap baker. Light stops at walls (ray-march over a rasterised occupancy grid).
// Channels: R = warm tungsten, G = cool fluorescent, B = sodium. A = 255.
import { CHM, CHN, DISTRICTS, type LightSrc } from "./core";
import { World } from "./world";

export const LM_TEX = 0.4;
const OCC = 0.2;
const MARGIN = 12;

export interface BakeRegion { x0: number; z0: number; size: number }

export class Baker {
  N: number;
  out: Uint8Array;
  done = false;
  private on: number;
  private occ: Uint8Array;
  private valid: Uint8Array;
  private raw: Float32Array;
  private phase = 0;
  private row = 0;
  private lights: LightSrc[];
  constructor(private reg: BakeRegion, private solid: (x: number, z: number) => boolean, lights: LightSrc[]) {
    this.N = Math.ceil(reg.size / LM_TEX);
    this.out = new Uint8Array(this.N * this.N * 4);
    this.on = Math.ceil(reg.size / OCC);
    this.occ = new Uint8Array(this.on * this.on);
    this.valid = new Uint8Array(this.N * this.N);
    this.raw = new Float32Array(this.N * this.N * 3);
    this.lights = lights.filter((l) => l.x > reg.x0 - l.R && l.x < reg.x0 + reg.size + l.R && l.z > reg.z0 - l.R && l.z < reg.z0 + reg.size + l.R);
  }
  step(ms: number) {
    const t0 = performance.now();
    while (!this.done && performance.now() - t0 < ms) this.work();
  }
  private blocked(x: number, z: number): boolean {
    const i = Math.floor((x - this.reg.x0) / OCC), j = Math.floor((z - this.reg.z0) / OCC);
    if (i < 0 || j < 0 || i >= this.on || j >= this.on) return true;
    return this.occ[j * this.on + i] === 1;
  }
  private work() {
    const { x0, z0 } = this.reg;
    if (this.phase === 0) {
      const r1 = Math.min(this.on, this.row + 8);
      for (let j = this.row; j < r1; j++) for (let i = 0; i < this.on; i++) this.occ[j * this.on + i] = this.solid(x0 + (i + 0.5) * OCC, z0 + (j + 0.5) * OCC) ? 1 : 0;
      this.row = r1;
      if (r1 >= this.on) { this.phase = 1; this.row = 0; }
      return;
    }
    if (this.phase === 1) {
      const N = this.N;
      const r1 = Math.min(N, this.row + 3);
      for (let j = this.row; j < r1; j++) for (let i = 0; i < N; i++) {
        const x = x0 + (i + 0.5) * LM_TEX, z = z0 + (j + 0.5) * LM_TEX;
        const o = (j * N + i) * 3;
        if (this.blocked(x, z)) continue;
        this.valid[j * N + i] = 1;
        const acc = [0, 0, 0];
        for (const l of this.lights) {
          const dx = l.x - x, dz = l.z - z, d2 = dx * dx + dz * dz, R2 = l.R * l.R;
          if (d2 > R2) continue;
          const fall = 1 - d2 / R2;
          const v = (1 / (1 + d2 / 3.2)) * fall * fall * l.I;
          if (v < 0.01) continue;
          const d = Math.sqrt(d2), steps = Math.max(1, Math.floor(d / 0.2));
          let vis = 1;
          for (let s = 1; s < steps; s++) { const t = s / steps; if (this.blocked(x + dx * t, z + dz * t)) { vis = 0; break; } }
          if (vis) acc[l.ch] += v;
        }
        this.raw[o] = acc[0]; this.raw[o + 1] = acc[1]; this.raw[o + 2] = acc[2];
      }
      this.row = r1;
      if (r1 >= N) { this.phase = 2; this.row = 0; }
      return;
    }
    const N = this.N;
    for (let pass = 0; pass < 3; pass++) {
      const nv = new Uint8Array(this.valid);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        if (this.valid[j * N + i]) continue;
        let w = 0, c = 0, m = 0, n = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= N || jj >= N || !this.valid[jj * N + ii]) continue;
          const q = (jj * N + ii) * 3; w += this.raw[q]; c += this.raw[q + 1]; m += this.raw[q + 2]; n++;
        }
        if (n) { const q = (j * N + i) * 3; this.raw[q] = w / n; this.raw[q + 1] = c / n; this.raw[q + 2] = m / n; nv[j * N + i] = 1; }
      }
      this.valid = nv;
    }
    for (let k = 0; k < N * N; k++) {
      this.out[k * 4] = Math.min(255, this.raw[k * 3] * 150);
      this.out[k * 4 + 1] = Math.min(255, this.raw[k * 3 + 1] * 150);
      this.out[k * 4 + 2] = Math.min(255, this.raw[k * 3 + 2] * 150);
      this.out[k * 4 + 3] = 255;
    }
    this.done = true;
  }
}

export function chunkRegion(cx: number, cz: number): BakeRegion { return { x0: cx * CHM - MARGIN, z0: cz * CHM - MARGIN, size: CHM + 2 * MARGIN }; }
export function chunkLights(world: World, cx: number, cz: number): LightSrc[] {
  const out: LightSrc[] = [];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const plan = world.plan(cx + dx, cz + dz);
    if (plan) { out.push(...plan.lights); continue; }
    for (let lz = 0; lz < CHN; lz++) for (let lx = 0; lx < CHN; lx++) {
      const c = world.cell((cx + dx) * CHN + lx, (cz + dz) * CHN + lz);
      const l = c.lamp;
      if (!l || l.state === 2) continue;
      const k = DISTRICTS[c.dist].lamp;
      const ch = l.kind === "bulb" || l.kind === "tungsten" ? 0 : l.kind === "sodium" ? 2 : 1;
      void k;
      out.push({ x: l.x, z: l.z, y: l.y, R: l.kind === "bulb" ? 6.5 : 8, I: (l.state === 1 ? 0.8 : 1.0) * (l.kind === "bulb" ? 1.0 : 1.15) * (c.chamber >= 0 ? 1.15 : 1), ch });
    }
  }
  return out;
}
