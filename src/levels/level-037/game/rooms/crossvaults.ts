import { shell } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";
import { rect } from "../core";

const room: RoomDef = {
  id: "crossvaults", name: "Cross vaults", kind: "vaults", w: 24, d: 24, scale: 1, depth: 1, light: "shaft", ceil: "vault",
  build(k, c) {
    const { hw, hd } = c, n = [4, 3, 5][c.v], bay = (2 * hw) / n, spring = 2.55, rise = [1.7, 2.3, 1.3][c.v];
    k.mood = shafty(); k.mood.amb = [0.2, 0.27, 0.25];
    shell(k, c, { top: spring + rise, ceil: false });
    const top = spring + rise;
    k.ceil(rect(-hw, -hd, hw, hd), top);
    for (let i = 1; i < n; i++) {
      const at = -hw + i * bay;
      k.box(at - 0.25, -hd, at + 0.25, hd, top - 0.45, top);
      k.box(-hw, at - 0.25, hw, at + 0.25, top - 0.45, top);
      for (let j = 1; j < n; j++) k.box(at - 0.3, -hd + j * bay - 0.3, at + 0.3, -hd + j * bay + 0.3, -0.35, top - 0.45);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((i + j + c.v) % 2 === 0) {
      const x = -hw + (i + 0.5) * bay, z = -hd + (j + 0.5) * bay;
      k.disc(x, top - 0.02, z, 0.6, false, 1.2); k.lamp(x, top - 0.6, z, 1.1, 5);
    }
  },
};
export default room;
