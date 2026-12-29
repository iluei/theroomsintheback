import { rect } from "../core";
import { shell } from "../room";
import { green } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "forest", name: "Low forest", kind: "posts", w: 26, d: 26, scale: 1, depth: 0, light: "green", ceil: "low",
  build(k, c) {
    const { hw, hd } = c, gap = [1.9, 2.4, 1.6][c.v], top = 2.6, soffit = 2.12, deck = rect(-hw + 2, -hd + 2, hw - 2, hd - 2);
    k.mood = green(); k.mood.caustic = 0.3; k.mood.amb = [0.3, 0.4, 0.33];
    shell(k, c, { top, water: -0.31 });
    k.solid(deck, -0.35, 0.05);
    k.solid(rect(-hw + 3, -hd + 3, hw - 3, hd - 3), soffit, top, { bottom: true, top: false });
    let i = 0;
    for (let x = -hw + 3.4; x < hw - 3.2; x += gap, i++) for (let z = -hd + 3.4, j = 0; z < hd - 3.2; z += gap, j++) {
      if (c.v === 0 && (Math.abs(x) < 0.9 || Math.abs(z) < 0.9)) continue;
      const ox = c.v === 1 ? (j % 2) * gap * 0.5 : c.rng.range(-0.25, 0.25), oz = c.v === 1 ? 0 : c.rng.range(-0.25, 0.25);
      if (c.v === 2 && Math.hypot(x, z) < 3.2) continue;
      k.box(x + ox - 0.11, z + oz - 0.11, x + ox + 0.11, z + oz + 0.11, 0.05, soffit);
      if ((i * 7 + j * 3) % 17 === 0) { k.disc(x + gap / 2, soffit - 0.008, z + gap / 2, 0.22, false, 1.15); k.light(x + gap / 2, soffit - 0.3, z + gap / 2, 0.6, 1.5); }
    }
    for (const d of c.doors) k.light([hw - 1, 0, -hw + 1, 0][d.side], 2.3, [0, hd - 1, 0, -hd + 1][d.side], 0.35, 1.8);
  },
};
export default room;
