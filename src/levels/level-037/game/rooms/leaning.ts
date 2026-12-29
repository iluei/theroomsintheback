import { rect } from "../core";
import { shell } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "leaning", name: "Leaning hall", kind: "slot", w: 18, d: 30, scale: 1, depth: 2, light: "shaft", ceil: "slot",
  build(k, c) {
    const { hw, hd } = c, bed = -1.05, high = [12, 10, 14][c.v], gap = [0.6, 1.1, 0.4][c.v], spring = 2.7;
    k.mood = shafty(); k.mood.amb = [0.23, 0.3, 0.28];
    shell(k, c, { bottom: bed, top: high, ceil: false });
    const skew = c.v === 1 ? 2.5 : 0;
    for (const s of [-1, 1]) k.surface((u, v) => [s * hw + (skew + s * gap - s * hw) * v, spring + (high - spring) * v, -hd + u * 2 * hd], 44, 18, () => [-s, -0.5, 0]);
    for (const s of [-1, 1]) k.ceil(rect(s < 0 ? -hw : hw - 0.01, -hd, s < 0 ? -hw + 0.01 : hw, hd), spring);
    k.glow(1.25, () => k.ceil(rect(skew - gap, -hd, skew + gap, hd), high));
    k.shaft([skew, high - 0.05, 0], [gap, 0, 0], [0, 0, hd], [0.32, -1, 0.05], 0.85);
    for (let z = -hd + 4; z < hd; z += 7) k.light(skew, high - 1.5, z, 0.9, 4.5);
    if (c.v !== 1) for (let z = -9; z <= 9; z += 6) if (z !== 0 && z !== 3) k.cyl(c.v ? 2.5 : -2.5, z, 0.4, bed, -0.12);
  },
};
export default room;
