import { arc, rect, type P2 } from "../core";
import { doorOps, landings } from "../room";
import { green } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "lagoon", name: "Column lagoon", kind: "columns", w: 28, d: 28, scale: 1, depth: 3, light: "green", ceil: "flat",
  build(k, c) {
    const { hw, hd } = c, out = rect(-hw, -hd, hw, hd);
    k.mood = green(); k.mood.amb = [0.36, 0.45, 0.39]; k.mood.fog = [0.18, 0.3, 0.25];
    const R = [8.4, 7.6, 9][c.v], lobes = [3, 4, 2][c.v];
    const pool: P2[] = Array.from({ length: 128 }, (_, i) => { const a = (i / 128) * Math.PI * 2, r = R + 1.5 * Math.sin(a * lobes + c.v * 2); return [Math.cos(a) * r, Math.sin(a) * r]; });
    k.wall(out, -0.35, 4.4, doorOps(c)); k.floor(out, -0.35, [pool]); k.ceil(out, 4.4); k.water(out);
    k.wall(pool, -2.4, -0.35, [], { smooth: true }); k.floor(pool, -2.4); landings(k, c, -0.35);
    k.cyl(c.v === 1 ? 1.5 : 0, -0.5, 2.3, -2.4, 0.08);
    const path = (r: number) => arc(-5.4, -0.5, r, c.v === 2 ? Math.PI : 0, c.v === 2 ? Math.PI * 1.62 : Math.PI * 0.62, 40);
    if (c.v !== 1) k.solid([...path(4.4), ...path(3.2).reverse()], -2.4, 0.04);
    for (let i = 0; i < [8, 6, 10][c.v]; i++) {
      const a = ((i + 0.5) / [8, 6, 10][c.v]) * Math.PI * 2 + c.v * 0.3, r = R + (i % 2 ? 2.6 : -1.9);
      k.cyl(Math.cos(a) * r, Math.sin(a) * r, i % 2 ? 0.75 : 1.0, -2.4, 4.4, { top: false });
    }
    k.cyl(c.v === 1 ? 1.5 : 0, -0.5, 0.8, 0.08, 4.4, { top: false });
    k.ladder(R + 0.9 - 0.15, 0.4, -1, 0, -1.8, 0.45);
    for (const [x, z] of [[-9, -9], [9, -7], [-6, 9]]) k.light(x, 3.9, z, 0.8, 3.6);
    k.light(3, -1.8, 3, 0.7, 3, [0.5, 1, 0.85]);
    k.supplies.push([k.ox + 0, 0.08, k.oz + 1.2]);
  },
};
export default room;
