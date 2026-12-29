import { rect } from "../core";
import { archHole } from "../kit";
import { arcSteps, shell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "archcanal", name: "Arched canal corridor", kind: "corridor", w: 12, d: 32, scale: 1, depth: 2, light: "sky", ceil: "vault",
  build(k, c) {
    const { hw, hd } = c, W = 3.6, spring = 2.6, rise = [3.6, 2.6, 4.4][c.v], bed = -1.0;
    k.mood = sky(); k.mood.amb = [0.38, 0.44, 0.41]; k.mood.fog = [0.2, 0.3, 0.27]; k.mood.dens = 0.018;
    shell(k, c, { bottom: bed, top: spring + rise, ceil: false });
    k.height(-W, -hd, W, hd, (x) => spring + rise * Math.sqrt(Math.max(0, 1 - (x / W) ** 2)));
    k.ceil(rect(-hw, -hd, -W, hd), spring); k.ceil(rect(W, -hd, hw, hd), spring);
    const bays = [[-11, -6, 0, 6, 11], [-12.5, -8.5, -4.5, 0, 4.5, 8.5, 12.5], [-9.5, 0, 9.5]][c.v], bw = c.v === 1 ? 2.8 : 3.4;
    for (const s of [-1, 1]) {
      k.thick([[s * W, -hd], [s * W, hd]], 0.45, bed, spring + 0.02, bays.map((z) => archHole(z + hd, bw, bed, spring - bw / 2 - 0.15)), {});
      for (let i = 0; i < bays.length; i += 2) k.light(s * (hw - 0.6), 2.2, bays[i] + 0.4, 0.6, 1.7);
    }
    for (let z = -hd + 4; z < hd; z += 8) k.light(0, spring + rise - 0.6, z, 0.55, 3);
    const s = c.v === 1 ? -1 : 1;
    arcSteps(k, s * hw, 6 + c.v, 0.7, 2.1, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 1.5 : -Math.PI / 2, -0.35, 1.45, bed, 10);
  },
};
export default room;
