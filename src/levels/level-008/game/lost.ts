import type { World } from "./world";

export interface Spot { x: number; y: number; z: number; yaw: number }

export function findLostSpots(w: World, b: { x: number; y: number; z: number; rx: number; rz: number; h: number }): Spot[] {
  const at = (x: number, z: number) => {
    for (let from = b.y + b.h * 0.6; from > b.y; from -= 1) {
      if (w.field(x, from, z) <= 0) continue;
      const g = w.floorAt(x, z, from);
      return g < from && w.stand(x, g, z, 3.2) !== null ? g : null;
    }
    return null;
  };
  let best: Spot[] = [], top = -Infinity;
  for (let x = b.x - b.rx; x <= b.x + b.rx; x += 1) for (let z = b.z - b.rz; z <= b.z + b.rz; z += 1) {
    const y = at(x, z);
    if (y === null || y <= top) continue;
    for (let k = 0; k < 8; k++) {
      const yaw = (k * Math.PI) / 4, fx = Math.sin(yaw), fz = Math.cos(yaw);
      const low = w.floorAt(x + fx * 0.7, z + fz * 0.7, y + 0.5);
      if (y - low < 0.8) continue;
      const rest: Spot[] = [];
      for (const side of [-1.3, 1.3]) {
        const px = x - fx * 0.9 + fz * side, pz = z - fz * 0.9 - fx * side, py = at(px, pz);
        if (py !== null && Math.abs(py - y) < 0.5) rest.push({ x: px, y: py, z: pz, yaw });
      }
      if (rest.length === 2) { best = [{ x, y, z, yaw }, ...rest]; top = y; break; }
    }
  }
  if (best.length) return best;
  return [0, 1, 2].map((i) => { const x = b.x + i * 1.4, z = b.z; return { x, y: w.floorAt(x, z, b.y + 2), z, yaw: 0 }; });
}
