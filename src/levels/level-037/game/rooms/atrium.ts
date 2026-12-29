import { arc, rect } from "../core";
import { hole } from "../kit";
import { recess, shell, skylight } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "atrium", name: "Great atrium", kind: "atrium", w: 28, d: 28, scale: 2, depth: 2, light: "sky", ceil: "tall",
  build(k, c) {
    const { hw, hd } = c, out = rect(-hw, -hd, hw, hd), top = [19, 23, 17][c.v], bed = -1.05;
    k.mood = sky(); k.mood.amb = [0.36, 0.4, 0.4]; k.mood.dens = 0.012;
    const doorsHigh = [[3, -6, 7], [0, 5, 11], [2, -5, 9], [1, 7, 13]] as const;
    const ops = doorsHigh.slice(0, 2 + c.v).map(([side, t, y]) => recess(k, c, side, t, (s) => hole(s, 1.6, y, y + 2.6), 1.6, 0, y));
    const skyP = c.v === 1 ? arc(0, 0, 6) : rect(-5, c.v === 2 ? -11 : -4, 5, c.v === 2 ? 11 : 4);
    shell(k, c, { bottom: bed, top, ceil: false, extra: ops });
    k.ceil(out, top, [skyP]); skylight(k, skyP, top, 2.5, 1.2, c.v === 1);
    const n = [3, 4, 2][c.v];
    for (let i = 0; i < n; i++) {
      const t = 4.5 + (i * (hw - 6.5)) / Math.max(1, n - 1);
      for (const sg of [-1, 1]) {
        if (c.v === 2) { k.box(t * sg - 0.5, -hd, t * sg + 0.5, -hd + 6.5 - i * 1.4, bed, top); k.box(t * sg - 0.5, hd - 3.5 - i, t * sg + 0.5, hd, bed, top); }
        else { k.box(-hw, t * sg - 0.4, -hw + 5 - i * 0.8, t * sg + 0.4, bed, top - i * 2.5, false); k.box(hw - 3 - i * 0.6, t * sg - 0.4, hw, t * sg + 0.4, bed, top); }
      }
    }
    k.shaft([0, top + 0.1, 0], [c.v === 1 ? 5 : 4.6, 0, 0], [0, 0, c.v === 2 ? 9 : 3.6], [0.38, -1, 0.25], 0.85, c.v === 1);
    k.light(0, top - 1, 0, 1.5, 9); k.light(-6, 5, 6, 0.35, 4);
  },
};
export default room;
