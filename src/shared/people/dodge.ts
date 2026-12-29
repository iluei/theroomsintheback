/** Keeps people out of each other: go straight if it is clear, otherwise weave to a side that has no person and no wall. */
export interface Body { x: number; z: number }
type Collide = (x: number, z: number) => [number, number];
const GAP = 0.6;
const SIDES = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9];

export const crowded = (me: Body, others: Iterable<Body>, x: number, z: number, gap = GAP) => {
  for (const o of others) if (o !== me) { const d = Math.hypot(o.x - x, o.z - z); if (d < gap && d < Math.hypot(o.x - me.x, o.z - me.z)) return true; }
  return false;
};

const chosen = new WeakMap<Body, { turn: number; until: number }>();

export function dodge(me: Body, others: Iterable<Body>, dx: number, dz: number, step: number, collide: Collide): [number, number] | null {
  const len = Math.hypot(dx, dz);
  if (!len) return null;
  const heading = Math.atan2(dx, dz);
  const free = (x: number, z: number) => { const [a, b] = collide(x, z); return Math.hypot(a - x, b - z) < 0.01; };
  const last = chosen.get(me), now = performance.now();
  for (const turn of last && last.until > now ? [last.turn, ...SIDES] : SIDES) {
    const ux = Math.sin(heading - turn), uz = Math.cos(heading - turn);
    const nx = me.x + ux * step, nz = me.z + uz * step, ahead = me.x + ux * 0.55, az = me.z + uz * 0.55;
    if (crowded(me, others, nx, nz) || crowded(me, others, ahead, az)) continue;
    if (!turn) return collide(nx, nz);
    if (!free(nx, nz) || !free(ahead, az)) continue;
    if (last?.turn !== turn || last.until <= now) chosen.set(me, { turn, until: now + 600 });
    return [nx, nz];
  }
  return null;
}
