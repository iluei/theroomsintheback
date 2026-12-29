import { rect } from "../core";
import { hole, ringHole } from "../kit";
import { doorOps, has } from "../room";
import { dim } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "portholes", name: "Porthole corridor", kind: "porthole", w: 20, d: 30, scale: 0, depth: 1, light: "dark", ceil: "low",
  build(k, c) {
    const { hw, hd } = c, X = 3, top = 3.3, bed = -3.6;
    k.mood = dim(); k.mood.amb = [0.16, 0.22, 0.21]; k.mood.caustic = 1.3; k.mood.water = [0.02, 0.16, 0.17];
    const out = rect(-hw, -hd, hw, hd);
    k.wall(out, -0.35, top, doorOps(c)); k.ceil(out, top);
    for (const s of [-1, 1]) {
      const x0 = Math.min(s * (X + 0.2), s * hw), x1 = Math.max(s * (X + 0.2), s * hw);
      const open = has(c, s > 0 ? 0 : 2);
      const rooms: [number, number][] = open ? [[-hd, -2], [2, hd]] : [[-hd, hd]];
      for (const [z0, z1] of rooms) { const q = rect(x0, z0, x1, z1); k.floor(q, bed); k.water(q, 0); k.wall(q, bed, -0.35); }
      const zs = [[-11, -7, -3, 3, 7, 11], [-10, -5, 5, 10], [-12, -9, -6, -3, 3, 6, 9, 12]][c.v];
      const r = [0.85, 1.15, 0.6][c.v];
      const ops = zs.map((z) => ringHole(z + hd, r, 0.5 + r));
      if (open) ops.push(hole(hd, 2.6, -0.35, 2.6));
      k.thick([[s * X, -hd], [s * X, hd]], 0.4, bed, top, ops.sort((a, b) => a.s - b.s), {});
      if (open) for (const z of [-1.55, 1.55]) k.thick([[s * (X + 0.2), z], [s * hw, z]], 0.4, bed, top, [], {});
      for (const z of zs) { k.light(s * (X + 3), -2, z, 1.1, 2.6, [0.55, 1, 0.9]); k.light(s * (X + 3), 2.7, z, 0.35, 1.8, [0.6, 0.9, 1]); }
      if (open) { k.floor(rect(x0 - 0.2, -1.35, x1, 1.35), -0.35); k.water(rect(x0 - 0.2, -1.35, x1, 1.35), 0); }
    }
    const mid = rect(-X - 0.2, -hd, X + 0.2, hd);
    k.floor(mid, -0.35); k.water(mid, 0);
    for (let z = -hd + 4; z < hd; z += 7) { k.disc(0, top - 0.008, z, 0.22, false, 1.15); k.light(0, 2.9, z, 0.4, 1.8); }
  },
};
export default room;
