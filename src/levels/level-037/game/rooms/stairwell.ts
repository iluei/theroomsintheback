import { rect } from "../core";
import { doorOps } from "../room";
import { green } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "stairwell", name: "Flooded stairwell", kind: "stairwell", w: 20, d: 20, scale: 0, depth: 3, light: "green", ceil: "tall",
  build(k, c) {
    const { hw, hd } = c, out = rect(-hw, -hd, hw, hd), W = [5.6, 6.2, 5][c.v], bed = -8, top = 14, s = c.v === 1 ? -1 : 1;
    k.mood = green(); k.mood.water = [0.02, 0.13, 0.11];
    const well = rect(-W, -W, W, W);
    k.wall(out, -0.35, top, doorOps(c)); k.floor(out, -0.35, [well]); k.ceil(out, top); k.water(out);
    k.wall(well, bed, -0.35); k.floor(well, bed);
    k.box(-1.6, -1.6, 1.6, 1.6, bed, -0.35);
    const a = W - 1.5, legs = [[-a, -W, a, -a, 0], [a, -a, W, a, 1], [-a, a, a, W, 2], [-W, -a, -a, a, 3]] as const;
    legs.forEach(([x0, z0, x1, z1, dir], i) => {
      const hi = -0.35 - i * 1.3, lo = hi - 1.3;
      k.stairs(x0, z0, x1, z1, (dir + 2) % 4, lo, hi, lo - 0.45, 8);
      const corner = [[a, -W], [a, a], [-W, a], [-W, -W]][i];
      k.box(corner[0], corner[1], corner[0] + 1.5, corner[1] + 1.5, lo - 0.45, lo, true);
    });
    k.stairs(s * (hw - 1.4) - 0.0 - (s > 0 ? 0 : 0), -5.6, s * (hw - 1.4) + s * 1.39, -2.4, 1, -0.35, 2.4, -0.35, 15);
    k.box(Math.min(s * (hw - 1.4), s * hw), -2.4, Math.max(s * (hw - 1.4), s * hw), 0.0 - 2.4 + 0.01, 2.0, 2.4, true);
    k.stairs(-5.6, -hd, -2.2, -hd + 1.39, 0, 3.4, 6.4, 3.1, 16);
    k.box(-2.2, -hd, 3, -hd + 1.39, 6.0, 6.4, true); k.box(3, -hd, 6, -hd + 1.39, 9.0, 9.4, true);
    k.shaft([0, top - 0.02, 0], [2.5, 0, 0], [0, 0, 2.5], [0.25, -1, 0.2], 0.7);
    k.glow(1.2, () => k.ceil(rect(-2.5, -2.5, 2.5, 2.5), top - 0.012));
    k.light(0, top - 1, 0, 1.4, 6); k.light(3, -4.5, 3, 0.6, 2.5, [0.5, 1, 0.85]); k.light(-7, 4, 7, 0.4, 3);
  },
};
export default room;
