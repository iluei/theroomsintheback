import { shell } from "../room";
import { glowy } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "underlit", name: "Under-lit hall", kind: "hall", w: 24, d: 30, scale: 1, depth: 3, light: "glow", ceil: "flat",
  build(k, c) {
    const { hd } = c, bed = -2.6;
    k.mood = glowy(); k.mood.amb = [0.1, 0.16, 0.16];
    shell(k, c, { bottom: bed, top: [4.2, 3.4, 5][c.v] });
    k.noWindows = true;
    const cols = c.v === 1 ? [-6, 0, 6] : [-7, 7];
    for (const x of cols) for (let z = -hd + 4; z < hd - 2; z += c.v === 2 ? 7 : 4.6) {
      k.disc(x, bed + 0.02, z, c.v === 2 ? 1.3 : 0.8, true, 1.15);
      k.lamp(x, bed + 0.7, z, 1.2, 4, [0.55, 1, 0.9]);
    }
    if (c.v === 0) { for (const z of [-10, -5, 0, 5, 10]) k.box(-0.2, z - 0.2, 0.2, z + 0.2, bed, -0.65); for (let z = -8; z <= 8; z += 8) k.box(-3.3, z - 0.2, -2.9, z + 0.2, bed, -0.65); k.box(-1.1, -hd + 2.2, 1.1, hd - 2.2, -0.65, -0.3, true); for (let z = -8; z <= 8; z += 8) k.box(-3.5, z - 0.5, -1.1, z + 0.5, -0.65, -0.3, true); }
    if (c.v === 1) for (let z = -hd + 5; z < hd - 4; z += 6) k.cyl(z % 4 > 0 ? 2.6 : -2.6, z, 1.1, bed, -0.25);
    if (c.v === 2) {
      k.box(-1.1, -hd + 2.2, 1.1, hd - 2.2, -0.65, -0.3, true);
      for (const x of [-3.6, 3.6]) for (let z = -hd + 6; z < hd - 4; z += 6) { k.cyl(x, z, 0.45, bed, 5); k.lamp(x * 0.6, -1.3, z, 0.8, 3.5, [0.55, 1, 0.9]); }
    }
  },
};
export default room;
