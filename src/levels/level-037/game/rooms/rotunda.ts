import { arc, type P2 } from "../core";
import { archHole } from "../kit";
import { niche, roundShell, skylight, type RoomDef } from "../room";

// A round pool under a dome. Light does not come from the room but from the ring of arches around it.
const room: RoomDef = {
  id: "rotunda", name: "Domed rotunda", kind: "dome", w: 30, d: 30, scale: 1, depth: 3, light: "sky", ceil: "dome",
  build(k, c) {
    const r = 13, spring = 4.2, rise = [8, 7, 9][c.v], pr = [8.6, 8, 9.2][c.v], eye = 2.8, amax = Math.acos(eye / r);
    const off: P2 = [0, 0];
    const pool = arc(off[0], off[1], pr);
    k.mood = { amb: [0.34, 0.45, 0.39], fog: [0.09, 0.15, 0.13], dens: 0.014, caustic: 1, sun: [0.95, 1, 0.94], water: [0.03, 0.2, 0.15] };
    const count = [14, 12, 16][c.v], w = [3.0, 3.4, 2.6][c.v];
    const doorA = c.doors.map((d) => [0, Math.PI / 2, Math.PI, -Math.PI / 2][d.side]);
    const angles: number[] = [];
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5 * (c.v === 2 ? 1 : 0.35)) / count) * Math.PI * 2;
      if (doorA.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * r > w / 2 + 2.2)) angles.push(a);
    }
    const sOf = (a: number) => ((((a - Math.PI / 4) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * r;
    const make = (s: number) => archHole(s, w, -0.35, 1.9);
    const sh = roundShell(k, c, { r, bottom: -0.35, top: spring, openings: angles.map((a) => make(sOf(a) * 0.9999)), holes: [pool] });
    for (const a of angles) {
      const op = make(sOf(a) * 0.9999);
      niche(k, sh.at, op, 1.1, (p) => { const l = Math.hypot(p[0], p[1]); return [p[0] / l, p[1] / l]; }, 1.15);
      k.light(Math.cos(a) * (r - 0.7), 2.0, Math.sin(a) * (r - 0.7), 0.62, 2.4);
    }
    k.wall(pool, -2.6, -0.35, [], { smooth: true });
    k.floor(pool, -2.6);
    k.light(off[0] + pr * 0.55, -1.7, off[1] + pr * 0.3, 1.1, 3.4, [0.55, 1, 0.8]);
    const N = sh.circle.length;
    k.surface((u, v) => {
      const i = Math.min(N - 1, Math.floor(u * N + 1e-6)), p = u >= 1 ? sh.circle[0] : sh.circle[i];
      const a = v * amax, f = Math.cos(a);
      return [p[0] * f, spring + Math.sin(a) * rise, p[1] * f];
    }, N, 24, (p) => [-p[0], spring - p[1] - 1, -p[2]]);
    skylight(k, arc(0, 0, eye), spring + Math.sin(amax) * rise, 1.4, 1.3, true);
    k.ladder(off[0] + (c.v === 2 ? pr - 0.05 : -0.4), off[1] + (c.v === 2 ? 0 : pr - 0.05), c.v === 2 ? -1 : 0, c.v === 2 ? 0 : -1, -2.0, 0.65);
    for (const l of k.lights) l.i *= 0.35;
    k.supplies.push([k.ox - 10.6, -0.35, k.oz - 4]);
    for (let i = 0; i < 4; i++) k.drips.push([k.ox + c.rng.range(-5, 5), spring + rise - 1.5, k.oz + c.rng.range(-5, 5)]);
  },
};
export default room;
