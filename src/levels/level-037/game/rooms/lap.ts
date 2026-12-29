import { rect } from "../core";
import { has, shell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "lap", name: "Lap hall", kind: "lap", w: 16, d: 32, scale: 1, depth: 2, light: "sky", ceil: "curve",
  build(k, c) {
    const { hw, hd } = c, bed = [-1.2, -1.05, -1.25][c.v], lanes = [4, 3, 5][c.v];
    k.mood = sky(); k.mood.dens = 0.05; k.mood.fog = [0.01, 0.03, 0.035];
    const north = has(c, 3);
    k.ambFn = (_x, z) => { const f = 0.04 + Math.max(0, Math.min(1, (z - k.oz + hd - 3) / (hd * 1.6))); return [0.46 * f, 0.5 * f, 0.47 * f]; };
    const spring = 2.9;
    shell(k, c, { bottom: bed, top: spring + 2.2, ceil: false });
    k.height(-hw, -hd, hw, hd, (x) => spring + 2.2 * (1 - (x / hw) ** 2), false, 0.7);
    k.tone(-0.7, () => {
      for (let i = 1; i < lanes; i++) { const x = -5 + (10 * i) / lanes; k.ghost(() => k.floor(rect(x - 0.13, -hd + (north ? 2.2 : 0.1), x + 0.13, hd - 2.4), bed + 0.012)); }
    });
    for (const s of [-1, 1]) for (const [a, b] of [[-hd + 2.4, -2.6], [2.6, hd - 2.4]]) k.box(s * hw - (s > 0 ? 1.4 : 0), a, s * hw + (s < 0 ? 1.4 : 0), b, bed, 0.1);
    for (let z = hd - 3; z > 0; z -= 5) { k.light(0, spring + 1.7, z, 0.85, 2.8); k.glow(1.15, () => k.ghost(() => k.ceil(rect(-0.14, z - 1.4, 0.14, z + 1.4), spring + 2.19))); }
  },
};
export default room;
