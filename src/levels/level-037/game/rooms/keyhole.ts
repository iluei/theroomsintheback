import { keyHole } from "../kit";
import { shell } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "keyhole", name: "Keyhole passages", kind: "keyhole", w: 16, d: 30, scale: 0, depth: 2, light: "shaft", ceil: "flat",
  build(k, c) {
    const { hw, hd } = c, bed = -1.25, zs = [[-9, -4.5, 3.2, 8.5], [-10, -6.5, -3, 3.2, 8], [-8, 3.2, 10]][c.v];
    k.mood = shafty(); k.mood.amb = [0.26, 0.31, 0.27];
    shell(k, c, { bottom: bed, top: 5.2 });
    const fy = (z: number) => -0.35 - 0.3 * Math.max(0, 3 - Math.floor(Math.abs(z) / 3.4));
    for (let i = 0; i < 4; i++) for (const s of [1, -1]) { const a = s * i * 3.4, b = s * Math.min(hd - 0.01, i === 3 ? hd : (i + 1) * 3.4); if (i < 3 || fy(a) > bed) k.box(-hw, Math.min(a, b), hw, Math.max(a, b), bed, fy((a + b) / 2) - 0.02); }
    zs.forEach((z, i) => {
      const off = [0, 1.6, -1.6, 0.8, -0.8][(i + c.v) % 5];
      k.thick([[-hw, z], [hw, z]], 0.45, bed, 5.2, [keyHole(hw + off, 1.45 + (i % 2) * 0.25, 1.55, 1.25, fy(z) - 0.02)], {});
      k.light(off, 4.6, z + 1.6, 0.65, 2);
      if (i % 2 === 0) k.shaft([hw - 0.02, 4, z + 2], [0, 0, 0.4], [0, 0.9, 0], [-0.8, -0.6, 0], 0.8);
    });
    void hd;
  },
};
export default room;
