import { type P2 } from "../core";
import { archHole, hole } from "../kit";
import { shell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "windowwall", name: "Window wall", kind: "vista", w: 26, d: 28, scale: 1, depth: 2, light: "sky", ceil: "flat",
  build(k, c) {
    const { hw, hd } = c, bed = -0.9;
    k.mood = sky(); k.mood.amb = [0.3, 0.36, 0.35];
    shell(k, c, { bottom: bed, top: 7 });
    const flip = c.v === 1 ? -1 : 1, a: P2 = [1.9 * flip, -hd], b: P2 = [hw * flip, -2.6];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [5, 3, 7][c.v], ops = [];
    for (let i = 0; i < n; i++) { const s = ((i + 0.5) / n) * len; ops.push(c.v === 2 ? archHole(s, len / n - 0.7, 0.8, 4.2) : hole(s, len / n - (c.v ? 0.9 : 0.6), 0.75, c.v === 1 ? 5.6 : 4.6)); }
    k.thick([a, b], 0.5, bed, 7, ops, {});
    const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
    for (let i = 0; i < 4; i++) k.cyl(flip * (6 + i * 1.7), -hd + 2.5 + i * 0.6, 0.35, bed, 7, { top: false });
    k.stairs(flip > 0 ? hw - 5 : -hw, -hd + 0.01, flip > 0 ? hw : -hw + 5, -hd + 2, flip > 0 ? 0 : 2, -0.3, 3, bed, 12);
    k.light(flip * (hw - 3), 6, -hd + 3, 1.7, 3.5, [1, 0.93, 0.75]);
    void nx; void nz;
    k.light(-flip * 5, 6.4, 4, 0.9, 4.5);
    for (const z of [-5.5, 1, 7.5]) { k.box(-flip * 6.6 - 0.5, z - 0.5, -flip * 6.6 + 0.5, z + 0.5, bed, 7); k.light(-flip * 9, 5.5, z, 0.3, 2); }
    k.shaft([-flip * (hw - 0.02), 4.5, 5], [0, 0, 1.8], [0, 1.2, 0], [flip * 0.85, -0.5, -0.2], 0.7);
    k.panel([-flip * (hw - 0.03), 3.2], [-flip * (hw - 0.03), 6.8], 3.3, 5.7, flip, 0);
  },
};
export default room;
