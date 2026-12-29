import { rect } from "../core";
import { shell } from "../room";
import { dim } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "chimney", name: "Chimney shaft", kind: "chimney", w: 8, d: 8, scale: 0, depth: 2, light: "dark", ceil: "tall",
  build(k, c) {
    const { hw, hd } = c, top = [30, 24, 36][c.v], bed = -1.1;
    k.mood = dim(); k.mood.amb = [0.14, 0.19, 0.18]; k.mood.dens = 0.012; k.mood.sun = [1.3, 1.35, 1.25];
    const out = rect(-hw, -hd, hw, hd);
    shell(k, c, { bottom: bed, top, ceil: false });
    k.glow(1.25, () => k.ceil(out, top));
    k.light(0, top - 2, 0, 3, 9); k.light(0, top * 0.55, 0, 1.0, 6); k.light(0, 4, 0, 0.45, 3);
    for (let i = 0, y = 4; y < top - 3; i++, y += 2.8) { const s = i % 4; const x = [-hw, hw - 1.6, hw - 0.5, -hw][s], z = [-hd, -hd, hd - 1.6, hd - 0.5][s]; k.box(x, z, x + (s % 2 === 0 ? 1.6 : 0.5), z + (s % 2 === 0 ? 0.5 : 1.6), y, y + 0.25, true); }
    k.shaft([0, top - 0.02, 0], [1.6, 0, 0], [0, 0, 1.6], [0.05, -1, 0.03], 0.6);
    if (c.v === 1) k.box(-0.5, -0.5, 0.5, 0.5, bed, -0.2);
  },
};
export default room;
