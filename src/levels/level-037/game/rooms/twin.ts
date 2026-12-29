import { rect } from "../core";
import { doorOps, landings } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "twin", name: "Twin canals", kind: "channels", w: 18, d: 30, scale: 0, depth: 2, light: "shaft", ceil: "slot",
  build(k, c) {
    const { hw, hd } = c, s = c.v === 1 ? -1 : 1, hi = [0.62, 0.62, 0.55][c.v], top = [5.5, 7, 4.6][c.v];
    k.mood = shafty(); k.mood.amb = [0.25, 0.31, 0.29];
    const out = rect(-hw, -hd, hw, hd), deep = rect(-s * 6 - 2.2, -hd + 3, -s * 6 + 2.2, hd - 3);
    k.wall(out, -0.35, top, doorOps(c)); k.floor(out, -0.35, [deep]); k.ceil(out, top); k.water(out);
    k.wall(deep, -2.3, -0.35); k.floor(deep, -2.3); landings(k, c, -0.35);
    const x0 = Math.min(s * 2, s * 6.2), x1 = Math.max(s * 2, s * 6.2), L = hd - 5;
    for (const x of [x0, x1]) k.thick([[x, -L], [x, L]], 0.22, -0.35, hi, [], { top: true });
    for (const z of [-L, L]) k.thick([[x0 + 0.11, z], [x1 - 0.11, z]], 0.22, -0.35, hi - 0.004, [], { top: true });
    k.water(rect(x0 + 0.11, -L + 0.11, x1 - 0.11, L - 0.11), hi - 0.1, [], -0.36);
    k.stairs(x0 + 0.12, -L - 1.6, x1 - 0.12, -L - 0.12, 1, -0.35, hi, -0.35, 4); k.stairs(x0 + 0.12, -L + 0.12, x1 - 0.12, -L + 1.6, 3, -0.35, hi, -0.35, 4);
    k.thick([[s * 0.4, -hd + 3], [s * 0.4, -2.5]], 0.25, -0.35, top, [], {}); k.thick([[s * 0.4, 2.5], [s * 0.4, hd - 3]], 0.25, -0.35, top, [], {});
    for (let z = -9; z <= 9; z += 6) { k.shaft([s * (hw - 0.02), top - 1.6, z], [0, 0, 0.5], [0, 0.7, 0], [-s * 0.85, -0.55, 0], 0.9); k.panel([s * (hw - 0.03), z - 0.5], [s * (hw - 0.03), z + 0.5], top - 2.3, top - 0.9, -s, 0); k.light(s * (hw - 1), top - 1.3, z, 0.65, 2.2); k.light(-s * 6, -1.6, z, 0.3, 1.8, [0.5, 1, 0.85]); }
    k.light(-s * 4, top - 0.6, 0, 0.35, 3);
  },
};
export default room;
