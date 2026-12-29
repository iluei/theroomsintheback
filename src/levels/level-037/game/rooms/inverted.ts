import { rect } from "../core";
import { doorOps } from "../room";
import { green } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "inverted", name: "Inverted steps", kind: "mirror", w: 20, d: 30, scale: 1, depth: 3, light: "green", ceil: "slot",
  build(k, c) {
    const { hw, hd } = c, out = rect(-hw, -hd, hw, hd), n = [6, 5, 7][c.v], run = [1.3, 1.6, 1.1][c.v], drop = 0.4, deep = -0.35 - drop * n, high = 8;
    k.mood = green(); k.mood.amb = [0.26, 0.36, 0.31];
    const pw = hw - 2.6, pl = n * run + 1.5;
    const pit = rect(-pw, -pl, pw, pl);
    k.wall(out, -0.35, high, doorOps(c)); k.floor(out, -0.35, [pit]); k.water(out);
    k.wall(pit, deep, -0.35); k.floor(pit, deep);
    for (let i = 0; i < n; i++) {
      const za = -pl + i * run, zb = za + run, y = -0.35 - drop * (i + 1), cy = 3.2 + (-0.35 - y);
      for (const s of [1, -1]) {
        const a = Math.min(s * za, s * zb), b = Math.max(s * za, s * zb);
        k.box(-pw, a, pw, b, deep, y);
        k.box(-pw, a, pw, b, cy, high, true);
      }
    }
    k.ceil(rect(-pw, -1.5, pw, 1.5), high);
    k.ceil(out, 3.2, [pit]); k.wall(pit, 3.2, high, [], { solid: false });
    k.glow(1.1, () => k.ceil(rect(-pw + 0.4, -0.5, pw - 0.4, 0.5), high - 0.01));
    k.light(0, high - 1, 0, 1.3, 4.5); k.light(0, deep + 0.6, 0, 0.7, 2.5, [0.5, 1, 0.85]);
    for (const s of [-1, 1]) for (const z of [-hd + 2.5, hd - 2.5]) k.light(s * (hw - 1), 2.8, z, 0.45, 2);
  },
};
export default room;
