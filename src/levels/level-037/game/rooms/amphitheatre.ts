import { arc, rect, type P2 } from "../core";
import { doorOps, skylight } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "amphitheatre", name: "Stepped amphitheatre", kind: "steps", w: 28, d: 28, scale: 1, depth: 3, light: "shaft", ceil: "dome",
  build(k, c) {
    const { hw, hd } = c, out = rect(-hw, -hd, hw, hd), R = 12.6, n = [5, 4, 5][c.v], w = [1.7, 2.1, 1.5][c.v], drop = 0.36;
    k.mood = shafty(); k.mood.amb = [0.2, 0.27, 0.25];
    const off = c.v === 2 ? 2.2 : 0;
    const ring = (i: number): P2[] => arc(0, (off * i) / n, R - i * w, 0, Math.PI * 2, 144);
    k.wall(out, -0.35, 5.5, doorOps(c)); k.floor(out, -0.35, [ring(0)]); k.water(out);
    for (let i = 0; i < n; i++) {
      const y = -0.35 - drop * (i + 1);
      k.wall(ring(i), y, y + drop, [], { smooth: true });
      k.floor(ring(i), y, [ring(i + 1)]);
    }
    const low = -0.35 - drop * n;
    k.wall(ring(n), -5, low, [], { smooth: true }); k.floor(ring(n), -5);
    const eye = arc(0, 0, 3.2);
    k.ceil(out, 5.5, [arc(0, 0, 9)]);
    const N = arc(0, 0, 9);
    k.surface((u, v) => { const p = u >= 1 ? N[0] : N[Math.min(N.length - 1, Math.floor(u * N.length + 1e-6))], f = 1 - v * (1 - 3.2 / 9); return [p[0] * f, 5.5 + Math.sin(v * Math.PI / 2) * 3.4, p[1] * f]; }, N.length, 14, (p) => [-p[0], -6, -p[2]]);
    skylight(k, eye, 8.9, 1, 1.15, true);
    k.shaft([0, 8.9, 0], [3.2, 0, 0], [0, 0, 3.2], [0.28, -1, -0.2], 0.9, true);
    k.light(0, 8, 0, 1.3, 4.5); k.light(0, -3.5, off, 0.6, 2.2, [0.5, 1, 0.85]);
    for (const [x, z] of [[-11, -11], [11, 11]]) k.light(x, 4.4, z, 0.5, 3);
  },
};
export default room;
