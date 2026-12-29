import { shell } from "../room";
import { dim } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "moat", name: "Ring moat", kind: "moat", w: 30, d: 30, scale: 1, depth: 3, light: "dark", ceil: "dome",
  build(k, c) {
    const { hd } = c, bed = -5, R = [5.5, 4.6, 6.4][c.v];
    k.mood = dim(); k.mood.amb = [0.13, 0.18, 0.18]; k.mood.water = [0.008, 0.07, 0.07];
    shell(k, c, { bottom: bed, top: 8 });
    k.cyl(0, 0, R, bed, 0.06);
    const n = [10, 8, 12][c.v];
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; k.cyl(Math.cos(a) * (R - 0.8), Math.sin(a) * (R - 0.8), 0.28, 0.06, 3.4, { top: false }); }
    const rr = R - 0.4;
    k.surface((u, v) => { const a = u * Math.PI * 2, r = rr * (1 - v); return [Math.cos(a) * r, 3.4 + Math.sin((v * Math.PI) / 2) * 1.8, Math.sin(a) * r]; }, 144, 14, (p) => [-p[0], -3, -p[2]]);
    k.surface((u, v) => { const a = u * Math.PI * 2, r = (rr + 0.25 * (1 - v)) * (1 - v); return [Math.cos(a) * r, 3.4 + Math.sin((v * Math.PI) / 2) * 2.2, Math.sin(a) * r]; }, 144, 14, (p) => [p[0], 3, p[2]]);
    k.surface((u, v) => { const a = u * Math.PI * 2, r = rr + 0.25 * v; return [Math.cos(a) * r, 3.4, Math.sin(a) * r]; }, 144, 1, () => [0, -1, 0]);
    k.disc(0, 5.18, 0, 0.5, false, 1.2);
    k.light(0, 4.4, 0, 1.35, 3.2, [1, 0.95, 0.8]);
    if (c.v === 1) for (const z of [R + 1.5, R + 4]) k.cyl(0, z, 0.2, bed, -0.65, { top: false });
    if (c.v === 1) k.box(-0.55, R - 0.2, 0.55, hd - 2.2, -0.65, -0.3, true);
    for (const [x, z] of [[-13, -13], [13, -13], [13, 13], [-13, 13]]) k.light(x, 4, z, 0.35, 3, [0.7, 0.9, 1]);
  },
};
export default room;
