import { shell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "lounge", name: "Sunken lounge", kind: "lounge", w: 24, d: 22, scale: 1, depth: 1, light: "sky", ceil: "low",
  build(k, c) {
    const { hw, hd } = c;
    k.mood = sky(); k.mood.amb = [0.46, 0.5, 0.46];
    shell(k, c, { top: 3.2 });
    const bench = (x0: number, z0: number, x1: number, z1: number) => k.box(x0, z0, x1, z1, -0.35, 0.09);
    const spots = c.v === 0 ? [[-6.5, -5.5], [6.5, -5.5], [-6.5, 5.5], [6.5, 5.5]] : c.v === 1 ? [[-7, 0.5], [0, -6], [7, 0.5], [0, 6]] : [[-6, -5.5], [0, 0], [6, 5.5]];
    spots.forEach(([x, z], i) => {
      bench(x - 2.4, z - 2.4, x + 2.4, z - 1.8); bench(x - 2.4, z - 1.8, x - 1.8, z + 1.8);
      if (i % 2) bench(x + 1.8, z - 1.8, x + 2.4, z + 1.8); else bench(x - 2.4, z + 1.8, x + 0.8, z + 2.4);
      if ((i + c.v) % 2) k.cyl(x, z, 0.75, -0.35, 0.34); else k.box(x - 0.8, z - 0.6, x + 0.8, z + 0.6, -0.35, 0.3);
      k.disc(x, 3.192, z, 0.3, false, 1.2); k.light(x, 2.6, z, 0.7, 1.9, [1, 0.97, 0.9]);
    });
    k.thick([[-hw - 0.06, 0], [-9.6, 0]], 0.3, -0.35, 1.3, [], { top: true }); if (c.v !== 1) k.thick([[0, -hd + 2.2], [0, -4]], 0.3, -0.35, 1.3, [], { top: true });
    k.supplies.push([k.ox + spots[0][0], 0.34, k.oz + spots[0][1]]);
  },
};
export default room;
