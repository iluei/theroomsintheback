import { shell } from "../room";
import { dim } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "walkway", name: "Floating walkway", kind: "walkway", w: 30, d: 30, scale: 2, depth: 3, light: "dark", ceil: "tall",
  build(k, c) {
    const { hw, hd } = c, bed = -10;
    k.mood = dim(); k.mood.amb = [0.13, 0.18, 0.18]; k.mood.water = [0.01, 0.075, 0.08];
    shell(k, c, { bottom: bed, top: 9 });
    const slab = (x0: number, z0: number, x1: number, z1: number, i: number) => { k.cyl((x0 + x1) / 2, (z0 + z1) / 2, 0.12 + i * 0.0007, bed, -0.62 - i * 0.003, { top: false }); k.box(Math.min(x0, x1) - 0.45, Math.min(z0, z1) - 0.45, Math.max(x0, x1) + 0.45, Math.max(z0, z1) + 0.45, -0.62 - i * 0.003, -0.3 + i * 0.002, true); };
    c.doors.forEach((d, di) => {
      const p = [[hw, 0], [0, hd], [-hw, 0], [0, -hd]][d.side], ax = -Math.sign(p[0]), az = -Math.sign(p[1]);
      const off = [3.5, -4, 5][c.v];
      const pts = [[p[0] + ax * 1.6, p[1] + az * 1.6], [p[0] + ax * 5, p[1] + az * 5], [p[0] + ax * 5 + Math.abs(az) * off, p[1] + az * 5 + Math.abs(ax) * off], [p[0] + ax * 10 + Math.abs(az) * off, p[1] + az * 10 + Math.abs(ax) * off], [ax * 2 * 0 + Math.abs(az) * off, az * 0 + Math.abs(ax) * off], [0, 0]];
      for (let i = 0; i < pts.length - 1; i++) slab(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], di * 6 + i);
      k.light(p[0] + ax * 2, 3, p[1] + az * 2, 0.8, 2.6);
    });
    k.disc(0, 8.992, 0, 1, false, 1.2); k.light(0, 7, 0, 1.3, 4.5); k.shaft([0, 9, 0], [1, 0, 0], [0, 0, 1], [0.05, -1, 0.02], 1.2, true);
    for (const [x, z] of [[-10, -10], [10, 10], [-10, 10]]) k.light(x, 1.4, z, 0.35, 2.4, [0.55, 1, 0.85]);
  },
};
export default room;
