import { arc, rect, type P2 } from "../core";
import { shell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "shallows", name: "Endless shallows", kind: "shallows", w: 32, d: 32, scale: 2, depth: 1, light: "sky", ceil: "flat",
  build(k, c) {
    const { hw, hd } = c, top = [6, 4.6, 7.5][c.v], out = rect(-hw, -hd, hw, hd), at: P2 = [[0, 0], [3.5, -2.5], [-3, 3]][c.v] as P2;
    k.mood = sky(); k.mood.amb = [0.6, 0.65, 0.62]; k.mood.water = [0.12, 0.42, 0.36]; k.mood.dens = 0.012; k.mood.caustic = 0.75;
    const hole1 = arc(at[0], at[1], 0.75);
    shell(k, c, { top, ceil: false });
    k.ceil(out, top, [hole1]); k.wall(hole1, top, top + 4, [], { smooth: true, solid: false }); k.glow(0.04, () => k.ceil(hole1, top + 4));
    k.ladder(at[0], at[1], 0, 1, -0.35, top + 2.4);
    k.ladders.pop();
    for (let x = -10; x <= 10; x += 10) for (let z = -10; z <= 10; z += 10) { k.light(x, top - 0.4, z, 0.45, 3.5); if (x || z) k.disc(x, top - 0.008, z, c.v === 1 ? 1.4 : 0.7, false, 1.15); }
  },
};
export default room;
