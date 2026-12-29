import { arc } from "../core";
import { shell } from "../room";
import { green } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "vortex", name: "Vortex basin", kind: "vortex", w: 30, d: 30, scale: 1, depth: 2, light: "green", ceil: "dome",
  build(k, c) {
    const { hw, hd } = c, bed = -0.6, radii = [[3.6, 7, 10.4], [4.5, 9], [3, 5.6, 8.2, 10.8]][c.v];
    k.mood = green(); k.mood.amb = [0.28, 0.39, 0.33];
    shell(k, c, { bottom: bed, top: 8.5, ceil: false });
    k.height(-hw, -hd, hw, hd, (x, z) => 5 + 3.5 * Math.max(0, 1 - (x * x + z * z) / (15 * 15)), false, 0.7);
    radii.forEach((r, i) => {
      const gaps = i % 2 ? 2 : 1, a0 = i * 2.1 + c.v;
      for (let g = 0; g < gaps; g++) {
        const from = a0 + (g / gaps) * Math.PI * 2 + 1.2 / r, to = a0 + ((g + 1) / gaps) * Math.PI * 2 - 1.2 / r;
        k.thick(arc(0, 0, r, from, to), 0.45, bed, [0.95, 0.75, 0.55, 0.5][i] + (i === 0 ? 0.9 : 0), [], { smooth: true, top: true });
      }
    });
    k.cyl(0, 0, 0.8, bed, 0.1);
    k.disc(0, 8.48, 0, 1.4, false, 1.2); k.light(0, 7.3, 0, 1.6, 5);
    for (const [x, z] of [[-11, -11], [11, -11], [11, 11], [-11, 11]]) k.light(x, 4.2, z, 0.45, 3);
    k.light(0, -0.6, 2, 0.5, 2, [0.5, 1, 0.85]);
  },
};
export default room;
