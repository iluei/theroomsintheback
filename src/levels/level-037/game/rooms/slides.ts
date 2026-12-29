import { rect } from "../core";
import { hole } from "../kit";
import { doorOps, has, landings, recess } from "../room";
import { warm } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "slides", name: "Triple-slide hall", kind: "slide", w: 22, d: 20, scale: 1, depth: 3, light: "warm", ceil: "flat",
  build(k, c) {
    const { hw, hd } = c, out = rect(-hw, -hd, hw, hd), north = has(c, 3), s = c.v === 1 && !north ? -1 : 1;
    k.mood = warm();
    const pool = rect(north ? -10.2 : -7.5, -hd + 1.2, 6.5, c.v === 2 ? 5.5 : 4);
    const nook = recess(k, c, 3, s * 8.6, (q) => hole(q, 2.2, 2.3, 4.7), 2.5, 0);
    k.wall(out, -0.35, 5.6, [...doorOps(c), nook]); k.floor(out, -0.35, [pool]); k.ceil(out, 5.6); k.water(out);
    k.wall(pool, -1.9, -0.35); k.floor(pool, -1.9); landings(k, c, -0.35);
    if (c.v === 1) k.cyl(8, 6, 0.45, -0.35, 5.6, { top: false });
    for (const x of north ? [-8.7, -6.1, -3.5] : [-4.4, -1.6, 1.2].map((v) => v - (c.v === 2 ? 1 : 0))) {
      const path = (t: number): [number, number, number] => [x, 0.75 + 2.6 * t * t, -hd + 4.2 - 4.4 * t];
      k.tube(path, 1.15, 28, false, 72, 0, Math.PI * 2, false);
      k.tube(path, 0.95, 28, true, 72);
      k.surface((u, v) => { const a = u * Math.PI * 2, r = 0.95 + 0.2 * v; return [x + Math.cos(a) * r, 0.75 + Math.sin(a) * r, -hd + 4.2]; }, 72, 2, () => [0, 0, 1]);
      k.segs.push({ ax: k.ox + x - 1.15, az: k.oz - hd + 4.2, bx: k.ox + x + 1.15, bz: k.oz - hd + 4.2, y0: -0.4, y1: 1.9 });
      for (const e of [-1.15, 1.15]) k.segs.push({ ax: k.ox + x + e, az: k.oz - hd, bx: k.ox + x + e, bz: k.oz - hd + 4.2, y0: -0.4, y1: 1.9 });
      k.light(x, 1.6, -hd + 5.2, 0.45, 1.8, [1, 0.72, 0.4]);
    }
    const x0 = s * 8.6 - 1.1;
    k.stairs(x0, -hd + 0.01, x0 + 2.2, -hd + 5.6, 3, -0.35, 2.3, -0.35, 15);
    k.floors.push(k.patch(rect(x0, -hd - 2.5, x0 + 2.2, -hd + 0.02), 2.3));
    k.tube((t) => [-3 * s, t < 0.5 ? -0.9 + t * 3.6 : 0.9 - (t - 0.5) * 0.2, (c.v === 2 ? 5.5 : 4) + 0.3 - t * 2.2], 0.035, 24, false, 12);
    k.shaft([hw - 0.02, 3.4, 4], [0, 0, 2.6], [0, 1.4, 0], [-0.9, -0.42, -0.2], 0.9);
    k.light(6, 4.8, 3, 1.0, 4, [1, 0.8, 0.5]); k.light(-7, 4.8, 5, 0.5, 4, [1, 0.75, 0.45]);
    k.supplies.push([k.ox + s * 6.5, -0.35, k.oz + 7]);
  },
};
export default room;