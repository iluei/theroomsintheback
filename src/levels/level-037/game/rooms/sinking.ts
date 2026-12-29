import { rect } from "../core";
import { shell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "sinking", name: "Sinking ceiling", kind: "crawl", w: 12, d: 32, scale: 0, depth: 3, light: "sky", ceil: "curve",
  build(k, c) {
    const { hw, hd } = c, bed = -1.55, a = [-9, -8, -10][c.v], low = [0.5, 0.56, 0.48][c.v], b = -2.5;
    k.mood = sky(); k.mood.amb = [0.34, 0.4, 0.38];
    const h = (z: number) => (z >= b ? 3.2 + (c.v === 1 ? 0.8 : 1.6) * Math.max(0, (z - b) / (hd - b)) : 3.2 + (low - 3.2) * ((b - z) / (b - a)));
    shell(k, c, { bottom: bed, top: 8, ceil: false });
    k.height(-hw, b, hw, hd, (_x, z) => h(z));
    k.height(-hw, a, hw, b, (x, z) => h(z) + (c.v === 2 ? Math.abs(x / hw) * 0.5 * ((z - a) / (b - a)) : 0));
    k.strip([-hw, a], [hw, a], low, 7, 0, -1);
    k.ceil(rect(-hw, -hd, hw, a), 7);
    for (let z = b + 3; z < hd; z += 6) k.light(0, h(z) - 0.4, z, 0.7, 2.6);
    k.light(0, 6.4, (a - hd) / 2, 1.5, 4); k.light(0, 1.2, b - 2, 0.3, 2);
    k.shaft([hw - 0.02, 5, (a - hd) / 2], [0, 0, 1.6], [0, 1.2, 0], [-0.8, -0.55, 0.1], 0.8);
    if (c.v === 1) { k.cyl(-3, -hd + 4, 0.7, bed, 7, { top: false }); k.cyl(3, -hd + 4, 0.7, bed, 7, { top: false }); }
  },
};
export default room;
