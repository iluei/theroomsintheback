import { archHole } from "../kit";
import { shell } from "../room";
import { green } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "arcade", name: "Submerged arcade", kind: "arcade", w: 22, d: 28, scale: 1, depth: 3, light: "green", ceil: "flat",
  build(k, c) {
    const { hw } = c, bed = -2.6, n = [5, 4, 6][c.v], span = (2 * hw) / n;
    k.mood = green(); k.mood.amb = [0.25, 0.37, 0.3];
    shell(k, c, { bottom: bed, top: 4 });
    for (const z of [-4.6, 4.6]) {
      k.thick([[-hw, z], [hw, z]], 0.5, bed, 1.5, Array.from({ length: n }, (_, i) => archHole((i + 0.5) * span, span - 0.5, bed, -0.9, 0.96)), { top: true });
      for (let i = 0; i < n; i++) k.light(-hw + (i + 0.5) * span, -1.7, z, 0.55, 1.7, [0.55, 1, 0.8]);
    }
    for (const z of [-10, 0, 10]) { k.disc(c.v === 1 ? 5 : -5, 3.992, z, 0.7, false, 1.2); k.light(c.v === 1 ? 5 : -5, 3.4, z, 0.8, 2.8); k.light(5, 3, z, 0.25, 2); }
    if (c.v === 2) for (const x of [-6, 6]) k.cyl(x, 0, 0.6, bed, -0.3);
  },
};
export default room;
