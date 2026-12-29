import { hole } from "../kit";
import { shell } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "chambers", name: "Square-door chambers", kind: "chambers", w: 30, d: 30, scale: 1, depth: 1, light: "shaft", ceil: "flat",
  build(k, c) {
    const { hw, hd } = c, top = 4.4, t = [4.4, 5, 3.9][c.v];
    k.mood = shafty(); k.mood.amb = [0.38, 0.43, 0.39]; k.mood.sun = [1.25, 1.15, 0.9];
    shell(k, c, { top });
    const W = 2.2;
    const cuts = [-hw, -t - 0.6, t + 0.6, hw];
    for (const [li, line] of [cuts[1], cuts[2]].entries()) for (const axis of [0, 1]) {
      const ops = [0, 1, 2].map((j) => hole((cuts[j] + cuts[j + 1]) / 2 + hw + (j === 1 ? 0 : ((li + j + c.v) % 2 ? 1.6 : -1.6)), W, -0.35, 3.1));
      if ((li + axis + c.v) % 3 === 0) ops.splice(c.v === 0 ? 2 : 0, 1);
      k.thick(axis ? [[line, -hd], [line, hd]] : [[-hw, line], [hw, line]], 0.5, -0.35, top, ops, {});
    }
    for (const side of [0, 1, 2, 3] as const) {
      if (side % 2 === c.v % 2) continue;
      const at = (side < 2 ? 1 : -1) * 9.5;
      const p: [number, number] = side === 0 ? [hw - 0.02, at] : side === 1 ? [at, hd - 0.02] : side === 2 ? [-hw + 0.02, at] : [at, -hd + 0.02];
      const tx = side % 2 ? 1.1 : 0, tz = side % 2 ? 0 : 1.1;
      k.glow(0.035, () => k.strip([p[0] - tx, p[1] - tz], [p[0] + tx, p[1] + tz], -0.35, 3.1, side === 0 ? -1 : side === 2 ? 1 : 0, side === 1 ? -1 : side === 3 ? 1 : 0));
    }
    const mids = [(cuts[0] + cuts[1]) / 2, 0, (cuts[2] + cuts[3]) / 2];
    mids.forEach((x, i) => mids.forEach((z, j) => {
      const h = (i * 3 + j + c.v) % 4;
      if (h < 3) { k.light(x, top - 0.5, z, 0.35 + h * 0.2, 2.2); k.shaft([x, top, z], [1.1 + h * 0.2, 0, 0], [0, 0, 0.9], [0.5 - h * 0.35, -1, 0.35], 0.75); }
    }));
  },
};
export default room;
