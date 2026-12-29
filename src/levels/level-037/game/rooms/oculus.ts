import { arc, rect } from "../core";
import { shell, skylight } from "../room";
import { dim } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "oculus", name: "Oculus chamber", kind: "oculus", w: 30, d: 30, scale: 2, depth: 2, light: "dark", ceil: "tall",
  build(k, c) {
    const { hw, hd } = c, bed = -0.5, top = [13, 16, 11][c.v], R = [2.6, 1.9, 3.4][c.v];
    const at: [number, number] = [[0, 0], [-3.5, 2.5], [2.5, -3]][c.v] as [number, number];
    k.mood = dim(); k.mood.amb = [0.17, 0.23, 0.24]; k.mood.caustic = 1.2; k.mood.sun = [2.4, 2.5, 2.3];
    const eye = arc(at[0], at[1], R);
    shell(k, c, { bottom: bed, top, ceil: false });
    k.ceil(rect(-hw, -hd, hw, hd), top, [eye]); skylight(k, eye, top, 1.4, 1.2, true);
    k.shaft([at[0], top, at[1]], [R, 0, 0], [0, 0, R], [0.14, -1, 0.1], 1.25, true);
    k.light(at[0], top - 1.5, at[1], 0.55, 6); k.light(at[0] + 1.4, -0.2, at[1] + 1, 0.55, 4, [0.7, 1, 0.9]);
    for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) {
      const t = i * 5.6 + 2.8; if (Math.abs(t) < 2.4) continue;
      k.box(t - 0.3, s * hd - (s > 0 ? 0.6 : 0), t + 0.3, s * hd + (s < 0 ? 0.6 : 0), bed, top);
    }
    if (c.v === 1) k.cyl(at[0], at[1], 1.2, bed, -0.18);
    for (const d of c.doors) k.light([hw - 0.8, 0, -hw + 0.8, 0][d.side], 3.2, [0, hd - 0.8, 0, -hd + 0.8][d.side], 0.3, 2);
    for (let i = 0; i < 3; i++) k.drips.push([k.ox + at[0] + i * 0.7 - 0.7, top - 0.2, k.oz + at[1]]);
  },
};
export default room;
