import { arc, rect } from "../core";
import { shell, skylight } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "sphere", name: "Giant sphere", kind: "sphere", w: 28, d: 28, scale: 2, depth: 3, light: "sky", ceil: "tall",
  build(k, c) {
    const r = [8, 7, 9][c.v], bed = -3.2, top = [12, 14, 11][c.v];
    k.mood = sky(); k.mood.amb = [0.32, 0.38, 0.38];
    shell(k, c, { bottom: bed, top, ceil: false });
    const out = rect(-c.hw, -c.hd, c.hw, c.hd), slot = c.v === 1 ? arc(0, 0, 5) : rect(-c.hw + 2, -c.v * 2 - 2, c.hw - 2, -c.v * 2 + 0.5);
    k.ceil(out, top, [slot]); skylight(k, slot, top, 1.5, 1.15, c.v === 1);
    k.sphere(0, c.v === 2 ? 1.5 : 0, 0, r);
    k.shaft([0, top, c.v === 1 ? 0 : -c.v * 2 - 0.75], [c.v === 1 ? 5 : 11, 0, 0], [0, 0, c.v === 1 ? 5 : 1.25], [0.15, -1, 0.55], 0.55, c.v === 1);
    k.light(-6, top - 1, 6, 1.2, 6); k.light(9, 3, -9, 0.6, 4); k.light(0, -2.4, r + 1.5, 0.6, 3, [0.5, 1, 0.85]);
  },
};
export default room;
