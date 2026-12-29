import { shell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "bowl", name: "Bowl room", kind: "bowl", w: 28, d: 28, scale: 1, depth: 3, light: "sky", ceil: "dome",
  build(k, c) {
    const { hw, hd } = c, R = [12, 10, 13][c.v], D = [2.4, 1.9, 3.0][c.v], ox = c.v === 1 ? 2.5 : 0;
    k.mood = sky(); k.mood.amb = [0.42, 0.48, 0.45];
    shell(k, c, { bottom: -0.35, top: 6, floor: false, ceil: false });
    k.height(-hw, -hd, hw, hd, (x, z) => -0.35 - D * Math.max(0, 1 - ((x - ox) ** 2 + z * z) / (R * R)), true, 0.5);
    k.height(-hw, -hd, hw, hd, (x, z) => 4.2 + 2.6 * Math.max(0, 1 - (x * x + z * z) / (14 * 14)), false, 0.7);
    if (c.v === 2) for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(sx * 10.8, sz * 10.8, 0.5, -0.35, 6.3, { top: false });
    k.light(ox, -1.2, 0, 1.0, 3.2, [0.6, 1, 0.9]); k.mood.water = [0.09, 0.36, 0.3];
    k.disc(ox, 6.68, 0, 2.2, false, 1.2); k.light(ox, 5.6, 0, 1.5, 6);
    for (const [x, z] of [[-11, -11], [11, 11]]) k.light(x, 3.5, z, 0.4, 3);
  },
};
export default room;
