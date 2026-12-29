import { rect } from "../core";
import { doorOps } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "waterline", name: "Waterline gallery", kind: "waterline", w: 24, d: 28, scale: 1, depth: 0, light: "shaft", ceil: "flat",
  build(k, c) {
    const { hw, hd } = c, deck = 0.05, top = 1.22, wy = 1.1, P = [1.7, 2.3, 1.45][c.v];
    k.mood = shafty(); k.mood.amb = [0.3, 0.37, 0.35];
    const out = rect(-hw, -hd, hw, hd);
    k.wall(out, -0.35, 5, doorOps(c)); k.floor(out, -0.35); k.ceil(out, 5);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x0 = Math.min(sx * P, sx * (hw - 0.02)), x1 = Math.max(sx * P, sx * (hw - 0.02)), z0 = Math.min(sz * P, sz * (hd - 0.02)), z1 = Math.max(sz * P, sz * (hd - 0.02));
      for (const z of [z0 + 0.12, z1 - 0.12]) k.thick([[x0, z], [x1, z]], 0.24, -0.35, top, [], { top: true });
      for (const x of [x0 + 0.12, x1 - 0.12]) k.thick([[x, z0 + 0.24], [x, z1 - 0.24]], 0.24, -0.35, top - 0.004, [], { top: true });
      k.water(rect(x0 + 0.24, z0 + 0.24, x1 - 0.24, z1 - 0.24), wy, [], -0.36);
      k.light(sx * 6, 0.1, sz * 7, 0.6, 2.4, [0.5, 1, 0.85]);
      if (c.v !== 1) k.cyl(sx * 7, sz * 8, 0.55, -0.35, 5, { top: false });
    }
    k.box(-P + 0.02, -hd + 1.4, P - 0.02, hd - 1.4, -0.35, deck);
    k.water(rect(-P, -hd, P, hd), 0, [], -99); k.water(rect(-hw, -P, -P, P), 0); k.water(rect(P, -P, hw, P), 0);
    for (let z = -10; z <= 10; z += 5) { k.shaft([0, 5, z], [P * 0.6, 0, 0], [0, 0, 0.45], [0.35, -1, 0.2], 0.85); k.glow(1.2, () => k.ceil(rect(-P * 0.6, z - 0.45, P * 0.6, z + 0.45), 4.99)); k.light(0, 4.4, z, 0.6, 2.4); }
  },
};
export default room;
