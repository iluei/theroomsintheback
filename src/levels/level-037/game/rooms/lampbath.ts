import { rect } from "../core";
import { archHole } from "../kit";
import { doorOps, landings, recess } from "../room";
import { green } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "lampbath", name: "Lamp-lit bath", kind: "bath", w: 26, d: 22, scale: 1, depth: 2, light: "green", ceil: "low",
  build(k, c) {
    const { hw, hd } = c, out = rect(-hw, -hd, hw, hd), s = c.v === 1 ? -1 : 1, top = 3.8;
    k.mood = green(); k.mood.amb = [0.32, 0.4, 0.34]; k.mood.water = [0.14, 0.34, 0.28];
    const pool = rect(s > 0 ? -hw + 3 : -2, -hd + 3, s > 0 ? 2 : hw - 3, hd - 3);
    const green1 = recess(k, c, s > 0 ? 0 : 2, c.v === 2 ? -6 : 5.5, (q) => archHole(q, 2.2, -0.05, 0.7, 0.7), 1.4, 0.35, -0.05);
    k.wall(out, -0.35, top, [...doorOps(c), green1]); k.floor(out, -0.35, [pool]); k.ceil(out, top); k.water(out);
    k.wall(pool, -1.5, -0.35); k.floor(pool, -1.5); landings(k, c, -0.35);
    k.box(s > 0 ? 3.2 : -hw + 3, -hd + 2.4, s > 0 ? hw - 3 : -3.2, hd - 2.4, -0.35, 0.1);
    const rows = [[-6, 0, 6], [-7, -2.4, 2.4, 7], [-4.5, 4.5]][c.v];
    for (const z of rows) { k.box(s * 2.4 - 0.45, z - 0.45, s * 2.4 + 0.45, z + 0.45, -0.35, top); k.box(-s * 6 - 0.45, z - 0.45, -s * 6 + 0.45, z + 0.45, -1.5, top); }
    for (const x of [-7.5, -1, 5.5]) for (const z of [-6, 2]) { k.disc(x + (c.v === 2 ? 1.5 : 0), top - 0.008, z + 1, 0.42, false, 1.25); k.light(x, top - 0.45, z + 1, 0.5, 1.9, [1, 0.95, 0.78]); }
    k.light(s * (hw + 0.7), 0.6, c.v === 2 ? -6 : 5.5, 0.4, 1.2, [0.4, 1, 0.55]);
    k.ladder(s > 0 ? 1.95 : -1.95, 3, -s, 0, -1.4, 0.45);
    k.supplies.push([k.ox + s * 7, 0.1, k.oz - 2]);
  },
};
export default room;
