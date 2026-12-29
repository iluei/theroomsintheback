import { arc, rect, type P2 } from "../core";
import { has, shell } from "../room";
import { green } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "organ", name: "Pipe organ hall", kind: "pipes", w: 20, d: 32, scale: 2, depth: 2, light: "green", ceil: "tall",
  build(k, c) {
    const { hw, hd } = c, top = 15, bed = -1.0;
    k.mood = green(); k.mood.amb = [0.25, 0.35, 0.3];
    shell(k, c, { bottom: bed, top });
    const r = [0.85, 1.1, 0.65][c.v];
    for (const s of [-1, 1]) {
      let i = 0;
      for (let z = -hd + r + 0.6; z < hd - r - 0.4; z += r * 2 + 0.12, i++) {
        if (has(c, s > 0 ? 0 : 2) && Math.abs(z) < 2.4 + r) continue;
        const h = c.v === 0 ? 3.5 + 8 * Math.abs(Math.sin(i * 0.62 + (s > 0 ? 0 : 1.4))) : c.v === 1 ? 4 + ((i * 3 + (s > 0 ? 0 : 2)) % 7) * 1.4 : 12.5 - Math.abs(z) * 0.62;
        const half = arc(s * hw, z, r, Math.PI / 2, Math.PI * 1.5, 40).map(([x, zz]): P2 => [s > 0 ? x : -hw - (x + hw), zz]);
        k.solid(half, bed, h, { smooth: false });
        if (i % 2 === 0) k.light(s * (hw - r - 0.8), h + 0.5, z, 0.3, 1.8);
      }
    }
    const skyP = rect(-1.4, -hd + 3, 1.4, hd - 3);
    k.shaft([0, top - 0.05, 0], [1.4, 0, 0], [0, 0, hd - 3], [[0.45, -0.4, 0.2][c.v], -1, 0.05], 0.55);
    k.glow(1.15, () => k.ceil(skyP, top - 0.02));
    for (let z = -10; z <= 10; z += 10) k.light(0, 11, z, 0.9, 5);
  },
};
export default room;
