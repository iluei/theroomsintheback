import { arc } from "../core";
import { rect, type P2 } from "../core";
import { shell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "domes", name: "Low dome field", kind: "domes", w: 30, d: 30, scale: 1, depth: 1, light: "sky", ceil: "dome",
  build(k, c) {
    const { hw, hd } = c, n = [6, 4, 8][c.v], bay = (2 * hw) / n, spring = 2.75, rise = [0.9, 1.5, 0.65][c.v];
    k.mood = sky(); k.mood.amb = [0.38, 0.45, 0.43];
    shell(k, c, { top: spring, ceil: false });
    const holes: P2[][] = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = -hw + (i + 0.5) * bay, z = -hd + (j + 0.5) * bay, ring = arc(x, z, bay * 0.44, 0, Math.PI * 2, 96);
      holes.push(ring);
      k.surface((u, v) => { const p = ring[u >= 1 ? 0 : Math.min(95, Math.floor(u * 96 + 1e-6))], a = (v * Math.PI) / 2, f = Math.cos(a); return [x + (p[0] - x) * f, spring + Math.sin(a) * rise, z + (p[1] - z) * f]; }, 96, 12, (p) => [x - p[0], spring - 1 - p[1], z - p[2]]);
      if ((i + j) % 2 === 0) k.drips.push([k.ox + x, spring + rise - 0.05, k.oz + z]);
      if ((i * 3 + j + c.v) % 5 === 0) { k.disc(x, spring + rise - 0.015, z, 0.3, false, 1.2); k.light(x, spring + 0.2, z, 0.8, 2.4); }
    }
    k.ceil(rect(-hw, -hd, hw, hd), spring, holes);
    for (let i = 2; i < n - 1; i += 2) for (let j = 2; j < n - 1; j += 2) k.cyl(-hw + i * bay, -hd + j * bay, 0.16, -0.35, spring, { top: false });
  },
};
export default room;
