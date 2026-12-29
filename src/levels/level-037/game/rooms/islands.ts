import { shell } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "islands", name: "Island chain", kind: "islands", w: 32, d: 22, scale: 2, depth: 3, light: "shaft", ceil: "tall",
  build(k, c) {
    const bed = -4.5;
    k.mood = shafty(); k.mood.amb = [0.3, 0.38, 0.37]; k.mood.water = [0.02, 0.14, 0.16]; k.mood.dens = 0.016;
    shell(k, c, { bottom: bed, top: 9 });
    const pts = c.v === 0 ? [[-11, 1], [-7.5, -2], [-4, 1.5], [0, -1], [4, 2], [8, -1.5], [11.5, 0.5]] : c.v === 1 ? [[-10, -5], [-6, -1], [-2, 2], [1, -3], [5, 0], [7, 5], [11, 3]] : [[-11, 4], [-7, 5], [-3, 3], [0, 0], [3, -3], [7, -5], [11, -4], [0, 6], [0, -6]];
    pts.forEach(([x, z], i) => {
      const y = [-0.15, 0.1, -0.28, 0.6, -0.06, 1.3, -0.2, 0.3, -0.12][(i + c.v * 2) % 9];
      k.cyl(x, z, 0.8 + (i % 3) * 0.25, bed, y);
      if (i % 2 === 0) { k.disc(x, 8.992, z, 0.45, false, 1.2); k.light(x, 7.5, z, 0.75, 2.8); k.shaft([x, 9, z], [0.5, 0, 0], [0, 0, 0.5], [0.04, -1, 0.02], 0.7, true); }
    });
    k.supplies.push([k.ox + pts[3][0], 0.6, k.oz + pts[3][1]]);
  },
};
export default room;
