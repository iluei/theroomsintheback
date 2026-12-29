// Soft bounced light baked into vertices, with occlusion by walls and contact shading. Runs as a generator
// so streaming can stop after a time budget.
import type { Kit, Seg } from "./kit";

export class Grid {
  private map = new Map<number, number[]>();
  private stamp: Int32Array; private tick = 1;
  segs: Seg[] = [];
  constructor(kit: Kit) {
    const open = new Map<string, Seg>();
    for (const s of kit.segs) {
      const l = Math.hypot(s.bx - s.ax, s.bz - s.az); if (l < 1e-4) continue;
      const key = (x: number, z: number) => `${x.toFixed(3)},${z.toFixed(3)},${s.y0.toFixed(3)},${s.y1.toFixed(3)}`;
      const p = open.get(key(s.ax, s.az));
      if (p) {
        const cross = (p.bx - p.ax) * (s.bz - s.az) - (p.bz - p.az) * (s.bx - s.ax);
        if (Math.abs(cross) < 1e-5 && Math.hypot(s.bx - p.ax, s.bz - p.az) < 6) { open.delete(key(s.ax, s.az)); p.bx = s.bx; p.bz = s.bz; open.set(key(p.bx, p.bz), p); continue; }
      }
      const c = { ...s }; this.segs.push(c); open.set(key(c.bx, c.bz), c);
    }
    this.segs.forEach((s, i) => {
      for (let x = Math.floor(Math.min(s.ax, s.bx) / 2); x <= Math.floor(Math.max(s.ax, s.bx) / 2); x++)
        for (let z = Math.floor(Math.min(s.az, s.bz) / 2); z <= Math.floor(Math.max(s.az, s.bz) / 2); z++) {
          const k = x * 100003 + z; let a = this.map.get(k); if (!a) this.map.set(k, (a = [])); a.push(i);
        }
    });
    this.stamp = new Int32Array(this.segs.length);
  }
  near(x: number, z: number, r: number, f: (s: Seg) => void) {
    this.tick++;
    for (let i = Math.floor((x - r) / 2); i <= Math.floor((x + r) / 2); i++)
      for (let j = Math.floor((z - r) / 2); j <= Math.floor((z + r) / 2); j++) {
        const a = this.map.get(i * 100003 + j); if (!a) continue;
        for (const k of a) if (this.stamp[k] !== this.tick) { this.stamp[k] = this.tick; f(this.segs[k]); }
      }
  }
  blocked(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    this.tick++;
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), n = Math.ceil(len / 1.4) + 1;
    let px = 1e9, pz = 1e9;
    for (let s = 0; s <= n; s++) {
      const x = ax + (dx * s) / n, z = az + (dz * s) / n, i = Math.floor(x / 2), j = Math.floor(z / 2);
      if (i === px && j === pz) continue;
      px = i; pz = j;
      const list = this.map.get(i * 100003 + j); if (!list) continue;
      for (const k of list) {
        if (this.stamp[k] === this.tick) continue;
        this.stamp[k] = this.tick;
        const g = this.segs[k], ex = g.bx - g.ax, ez = g.bz - g.az, den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((g.ax - ax) * ez - (g.az - az) * ex) / den, u = ((g.ax - ax) * dz - (g.az - az) * dx) / den;
        if (t > 0.001 && t < 0.999 && u >= -0.001 && u <= 1.001) { const y = ay + (by - ay) * t; if (y > g.y0 && y < g.y1) return true; }
      }
    }
    return false;
  }
}

export function lightPoint(kit: Kit, grid: Grid, x: number, y: number, z: number, nx: number, ny: number, nz: number): [number, number, number] {
  const m = kit.mood;
  const up = 0.9 + 0.1 * ny;
  const raw = kit.ambFn ? kit.ambFn(x, z) : m.amb;
  const level = kit.big ? 0.065 : 0 * raw[0];
  const amb = [level * 1.06, level, level * 0.84];
  let r = amb[0] * up, g = amb[1] * up, b = amb[2] * up;
  const px = x + nx * 0.05, py = y + ny * 0.05, pz = z + nz * 0.05;
  for (const l of kit.lights) {
    const dx = l.x - px, dy = l.y - py, dz = l.z - pz, d = Math.hypot(dx, dy, dz) || 1;
    const q = d / l.r; if (q > 3.2) continue;
    const ndl = Math.max(0, (dx * nx + dy * ny + dz * nz) / d * 0.75 + 0.25);
    let k = (l.i * ndl) / (1 + q * q * 1.6); k *= Math.min(1, (3.2 - q) / 0.8);
    if (k < 0.012) continue;
    if (grid.blocked(px, py, pz, l.x, l.y, l.z)) k *= 0.04;
    r += l.c[0] * k * 1.2; g += l.c[1] * k * 1.2; b += l.c[2] * k * 1.2;
  }
  const soft = 0.7 / (1 + 0.8 * (r * 0.3 + g * 0.55 + b * 0.15));
  const lift = level > 0 ? level * (1 - soft) : 0;
  r = r * soft + lift; g = g * soft + lift; b = b * soft + lift * 0.84;
  let near = 1.2;
  grid.near(px, pz, 1.0, (s) => {
    if (y < s.y0 - 0.1 || y > s.y1 + 0.1) return;
    const ex = s.bx - s.ax, ez = s.bz - s.az, l2 = ex * ex + ez * ez || 1;
    if (Math.abs(ny) < 0.5 && Math.abs((ex * nx + ez * nz) / Math.sqrt(l2)) < 0.35) return;
    const t = Math.max(0, Math.min(1, ((px - s.ax) * ex + (pz - s.az) * ez) / l2));
    near = Math.min(near, Math.hypot(px - s.ax - ex * t, pz - s.az - ez * t));
  });
  let ao = 1 - 0.34 * Math.exp(-near / 0.3);
  if (Math.abs(ny) < 0.5) {
    const f = kit.floorUnder(x + nx * 0.15, z + nz * 0.15, y + 0.1);
    if (f > -1e8) ao *= 1 - 0.28 * Math.exp(-Math.max(0, y - f) / 0.3);
  }
  return [r * ao, g * ao, b * ao];
}

export function* bake(kit: Kit, grid: Grid, out: Float32Array, water: Float32Array) {
  const n = kit.emit.length, p = kit.pos, nm = kit.nor;
  for (let i = 0; i < n; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], nx = nm[i * 3], ny = nm[i * 3 + 1], nz = nm[i * 3 + 2];
    const c = kit.emit[i] > 0 ? [1, 1, 1] : lightPoint(kit, grid, x, y, z, nx, ny, nz);
    out[i * 3] = c[0]; out[i * 3 + 1] = c[1]; out[i * 3 + 2] = c[2];
    water[i] = kit.waterAt(x + nx * 0.06, z + nz * 0.06, y) ?? -99;
    if ((i & 63) === 63) yield;
  }
}
