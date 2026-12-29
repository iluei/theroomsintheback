import { shell } from "../room";
import { green } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "cylinders", name: "Cylinder forest", kind: "cylinders", w: 24, d: 26, scale: 1, depth: 2, light: "green", ceil: "tall",
  build(k, c) {
    const { hw, hd } = c, bed = -1.05, top = 9;
    k.mood = green(); k.mood.amb = [0.29, 0.4, 0.33];
    shell(k, c, { bottom: bed, top });
    for (let i = 0; i < [13, 10, 17][c.v]; i++) {
      const along = c.v === 1 ? i % 2 === 0 : c.v === 2 ? false : true;
      const stub = i < 3, r = stub ? c.rng.range(0.4, 0.6) : c.rng.range(0.35, 0.85);
      const y = stub ? 0.1 + i * 0.25 : i < 6 ? c.rng.range(1.7, 2.6) + r : c.rng.range(3.6, 7.8);
      const span = along ? hd : hw, other = along ? hw : hd;
      let t = -span + 2.6 + ((i * 4.7 + c.v * 1.3) % (2 * span - 5.2));
      if (stub && Math.abs(t) < 3.4) t += t < 0 ? -3.4 : 3.4;
      const from = -other, to = stub ? -other * 0.3 : other;
      const P = (u: number): [number, number, number] => (along ? [from + u * (to - from), y, t] : [t, y, from + u * (to - from)]);
      k.tube(P, r, 30, false, 64);
      if (stub) for (const e of [-r * 0.9, r * 0.9, 0]) k.segs.push(along ? { ax: k.ox + from, az: k.oz + t + e, bx: k.ox + to, bz: k.oz + t + e, y0: y - r, y1: y + r } : { ax: k.ox + t + e, az: k.oz + from, bx: k.ox + t + e, bz: k.oz + to, y0: y - r, y1: y + r });
      if (stub) k.segs.push(along ? { ax: k.ox + to, az: k.oz + t - r, bx: k.ox + to, bz: k.oz + t + r, y0: y - r, y1: y + r } : { ax: k.ox + t - r, az: k.oz + to, bx: k.ox + t + r, bz: k.oz + to, y0: y - r, y1: y + r });
    }
    for (const [x, z] of [[-8, -8], [8, -6], [-6, 9], [7, 8]]) k.light(x, 8.3, z, 0.85, 4);
    k.shaft([-hw + 0.02, 6, 0], [0, 0, 4], [0, 1.5, 0], [0.8, -0.55, 0.2], 0.8); k.panel([-hw + 0.03, -4], [-hw + 0.03, 4], 4.5, 7.5, 1, 0);
  },
};
export default room;
