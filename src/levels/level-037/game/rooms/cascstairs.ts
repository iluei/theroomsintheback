import { rect } from "../core";
import { shell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "cascstairs", name: "Cascading stairs", kind: "cascsteps", w: 22, d: 28, scale: 2, depth: 1, light: "sky", ceil: "pitch",
  build(k, c) {
    const { hw, hd } = c, n = [9, 7, 11][c.v], rise = 0.17, run = [0.75, 1.0, 0.62][c.v], W = [6, 7.5, 5][c.v], crest = -0.35 + n * rise;
    k.mood = sky(); k.mood.amb = [0.38, 0.45, 0.44]; k.mood.caustic = 0.8;
    shell(k, c, { top: 9, ceil: false });
    k.height(-hw, -hd, hw, hd, (_x, z) => 9 - 3.2 * Math.abs(z / hd), false, 0.6);
    const flat = 1.6;
    for (let i = 0; i < n; i++) {
      const y = -0.35 + (i + 1) * rise, yy = Math.abs(y) < 0.04 ? 0.05 : y;
      for (const s of [1, -1]) {
        const za = flat + (n - 1 - i) * run, zb = za + run, z0 = Math.min(s * za, s * zb), z1 = Math.max(s * za, s * zb);
        k.box(-W, z0, W, z1, -0.35, yy);
        if (yy > 0.02) { k.water(rect(-W, z0, W, z1), yy + 0.035, [], yy - 0.02); k.falls.push({ a: [-W, s * zb + s * 0.02], b: [W, s * zb + s * 0.02], top: yy + 0.03, bot: yy - rise }); }
      }
    }
    k.box(-W, -flat, W, flat, -0.35, crest); k.water(rect(-W, -flat, W, flat), crest + 0.035, [], crest - 0.02);
    k.falls.splice(0, k.falls.length > 4 ? k.falls.length - 4 : 0);
    for (const s of [-1, 1]) for (const z of [-9, -4.5, 4.5, 9]) k.cyl(s * (W + 2.2), z, 0.4, -0.35, 9 - 3.2 * Math.abs(z / hd) + 0.02, { top: false });
    k.shaft([-hw + 0.02, 5, 0], [0, 0, 5], [0, 1.2, 0], [0.8, -0.55, 0], 0.8); k.panel([-hw + 0.03, -5], [-hw + 0.03, 5], 3.8, 6.2, 1, 0);
    for (const z of [-7, 7]) k.light(3, 6, z, 0.9, 4.5);
  },
};
export default room;
