import { arc, rect, type P2 } from "../core";
import { archHole } from "../kit";
import { doorOps, landings, recess } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "halfmoon", name: "Half-moon pool", kind: "halfmoon", w: 28, d: 26, scale: 2, depth: 3, light: "shaft", ceil: "tall",
  build(k, c) {
    const { hw, hd } = c, bed = -3, top = 13.5, R = [10, 8.5, 11.5][c.v], out = rect(-hw, -hd, hw, hd);
    k.mood = shafty(); k.mood.amb = [0.31, 0.39, 0.38];
    const win = recess(k, c, 3, 0, (s) => archHole(s, R * 2, 2.9, 2.91, R - 0.4), 1.2, 1.15, 2.9);
    const pool: P2[] = arc(0, -hd + 2.6, R, 0, Math.PI, 96);
    k.wall(out, -0.35, top, [...doorOps(c), win]); k.floor(out, -0.35, [pool]); k.ceil(out, top); k.water(out);
    k.wall(pool, bed, -0.35, [], { smooth: false }); k.floor(pool, bed); landings(k, c, -0.35);
    for (let i = 1; i < 4 + c.v; i++) { const x = -R + (2 * R * i) / (4 + c.v); k.ghost(() => k.box(x - 0.12, -hd - 0.5, x + 0.12, -hd - 0.3, 2.9, 2.9 + (R - 0.4) * Math.sqrt(1 - (x / R) ** 2))); }
    k.shaft([0, 6, -hd + 0.01], [R * 0.8, 0, 0], [0, 2.6, 0], [0.05, -0.55, 1], 0.45);
    for (const x of [-6, 0, 6]) k.light(x, 6, -hd + 2.5, 0.9, 4);
    k.light(0, -2, -hd + 7, 0.5, 3, [0.5, 1, 0.85]);
    if (c.v === 2) for (const s of [-1, 1]) k.cyl(s * 9, 7, 0.7, -0.35, top, { top: false });
  },
};
export default room;
