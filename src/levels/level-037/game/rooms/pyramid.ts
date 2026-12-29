import { rect } from "../core";
import { shell } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "pyramid", name: "Pyramid ceiling", kind: "pyramid", w: 22, d: 22, scale: 1, depth: 2, light: "shaft", ceil: "pitch",
  build(k, c) {
    const { hw } = c, bed = -0.95, n = [9, 6, 12][c.v], dy = [0.75, 1.0, 0.65][c.v], y0 = 3;
    k.mood = shafty(); k.mood.amb = [0.22, 0.28, 0.27];
    shell(k, c, { bottom: bed, top: y0, ceil: false });
    const q = (i: number) => { const w = hw - (i * (hw - 1.1)) / n, off = c.v === 2 ? (i / n) * 3 : 0; return rect(-w + off, -w - off * 0.5, w + off, w - off * 0.5); };
    for (let i = 0; i < n; i++) { k.ceil(q(i), y0 + i * dy, [q(i + 1)]); k.wall(q(i + 1), y0 + i * dy, y0 + (i + 1) * dy, [], { solid: false }); }
    const apex = q(n), ax = (apex[0][0] + apex[2][0]) / 2, az = (apex[0][1] + apex[2][1]) / 2, H = y0 + n * dy;
    k.glow(1.25, () => k.ceil(apex, H));
    k.light(ax, H - 0.6, az, 2.2, 4.5);
    k.shaft([ax, H - 0.02, az], [1.1, 0, 0], [0, 0, 1.1], [0.2, -1, 0.15], 0.9);
    for (const [x, z] of [[-9, -9], [9, 9]]) k.light(x, 2.4, z, 0.35, 2.4);
    if (c.v !== 1) for (const [x, z] of [[-5, -5], [5, -5], [5, 5], [-5, 5]]) k.cyl(x, z, 0.35, bed, 0.05);
  },
};
export default room;
