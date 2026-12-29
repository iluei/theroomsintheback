import { archHole, hole, keyHole, ringHole } from "../kit";
import { shell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "maze", name: "Doorway maze", kind: "maze", w: 24, d: 24, scale: 1, depth: 1, light: "sky", ceil: "flat",
  build(k, c) {
    const { hw } = c, top = 4.2;
    k.mood = sky(); k.mood.amb = [0.34, 0.4, 0.38];
    shell(k, c, { top });
    const sight = [-1.5, 2.5, -4][c.v];
    const zs = [-7.5, -3.6, 3.6, 7.5];
    zs.forEach((z, i) => {
      const ops = [];
      for (let j = 0; j < 5; j++) {
        const x = sight + (j - 2) * 4.4 + (j === 2 ? 0 : ((i * 13 + j * 7) % 3 - 1) * 0.7), t = (i * 3 + j * 5 + c.v) % 4, s = x + hw;
        if (Math.abs(x) > hw - 1.6) continue;
        ops.push(j === 2 || t === 0 ? archHole(s, 1.6, -0.35, 1.6) : t === 1 ? ringHole(s, 1.25, 0.85) : t === 2 ? hole(s, 0.75, -0.35, 3.4) : keyHole(s, 0.95, 1.55, 0.9, -0.35));
      }
      k.thick([[-hw, z], [hw, z]], 0.18, -0.35, top, ops.sort((p, q) => p.s - q.s), {});
    });
    for (const s of [-1, 1]) {
      const x = s * [5.4, 6.8, 4.6][c.v];
      k.thick([[x, zs[1] + 0.09], [x, zs[2] - 0.09]], 0.18, -0.35, top, [s > 0 ? ringHole(3.5, 1.4, 0.9) : archHole(3.5, 2, -0.35, 1.5)], {});
    }
    for (const [i, z] of [-10, -5.5, 0, 5.5, 10].entries()) k.light(i % 2 ? 6 : -6, 3.8, z, 0.62, 2.6);
    k.shaft([0, top - 0.02, 0], [1.2, 0, 0], [0, 0, 1.2], [0.4, -1, 0.2], 0.6);
    k.disc(0, top - 0.008, 0, 1.2, false, 1.15);
  },
};
export default room;
