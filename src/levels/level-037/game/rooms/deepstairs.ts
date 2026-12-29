import { rect } from "../core";
import { doorOps } from "../room";
import { dim } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "deepstairs", name: "Deep stairs", kind: "stairs", w: 22, d: 28, scale: 1, depth: 3, light: "dark", ceil: "pitch",
  build(k, c) {
    const { hw, hd } = c, out = rect(-hw, -hd, hw, hd), bed = [-7, -8, -6][c.v], pw = [7, 6, 7.6][c.v];
    k.mood = dim(); k.mood.water = [0.01, 0.09, 0.085]; k.mood.amb = [0.19, 0.25, 0.23]; k.light(0, 2.5, -4, 0.9, 4);
    const pit = rect(-pw, -hd + 3.2, pw, hd - 3.2);
    k.wall(out, -0.35, 5, doorOps(c)); k.floor(out, -0.35, [pit]); k.water(out);
    k.wall(pit, bed, -0.35); k.floor(pit, bed);
    k.height(-hw, -hd, hw, hd, (x) => 5 - 2.1 * Math.abs(x / hw), false, 0.6);
    const z0 = -hd + 3.2, z1 = hd - (c.v === 2 ? 6 : 9);
    k.stairs(-pw, z0, c.v === 1 ? 1 : pw, z1, 3, bed + 0.3, -0.35, bed, 28);
    if (c.v === 1) k.box(1, z0, pw, z0 + 2, bed, -0.35);
    k.light(0, 3.8, -hd + 4, 1.25, 4.5); k.light(0, 3.8, 1, 0.8, 4);
    for (const s of [-1, 1]) { k.light(s * (hw - 1), 2.4, hd - 4, 0.3, 2); k.cyl(s * (pw + 1.4), 0, 0.3, -0.35, 4, { top: false }); }
  },
};
export default room;
