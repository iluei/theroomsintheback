import { rect } from "../core";
import { has, shell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "ribs", name: "Rib vault", kind: "ribs", w: 20, d: 30, scale: 1, depth: 2, light: "sky", ceil: "curve",
  build(k, c) {
    const { hw, hd } = c, bed = -1.05, spring = 0.9, rise = [7, 5.6, 8.4][c.v], point = c.v === 2 ? 1.4 : 1;
    k.mood = sky(); k.mood.amb = [0.34, 0.41, 0.4];
    shell(k, c, { bottom: bed, top: spring + rise, ceil: false });
    const prof = (a: number, inset: number): [number, number] => { const ca = Math.cos(a), sa = Math.sin(a); return [(hw - inset) * Math.sign(ca) * Math.pow(Math.abs(ca), point), spring + (rise - inset) * Math.pow(Math.max(0, sa), 0.9)]; };
    k.surface((u, v) => { const [x, y] = prof(u * Math.PI, 0.02); return [x, y, -hd + 2 * hd * v]; }, 96, 40, (p) => [-p[0], -(p[1] - spring) - 0.5, 0]);
    const gap = [4.6, 6.4, 3.7][c.v];
    for (let z = -Math.floor((hd - 3) / gap) * gap; z < hd - 2; z += gap) {
      const zz = z + gap / 2 > hd - 1 ? z : z + gap / 2;
      k.surface((u, v) => { const [x, y] = prof(u * Math.PI, 0.6); return [x, y, zz - 0.25 + 0.5 * v]; }, 96, 2, (p) => [-p[0], -(p[1] - spring) - 0.5, 0]);
      for (const s of [-1, 1]) k.surface((u, v) => { const [x, y] = prof(u * Math.PI, 0.6 * v); return [x, y, zz + s * 0.25]; }, 96, 2, () => [0, 0, s]);
      for (const s of [-1, 1]) { const x0 = Math.min(s * hw, s * (hw - 0.6)); if (!has(c, s > 0 ? 0 : 2) || Math.abs(zz) > 2.3) k.box(x0, zz - 0.25, x0 + 0.6, zz + 0.25, bed, spring); }
    }
    k.glow(1.2, () => k.ghost(() => k.ceil(rect(-0.3, -hd + 0.5, 0.3, hd - 0.5), spring + rise - 0.07)));
    k.shaft([0, spring + rise - 0.03, 0], [0.3, 0, 0], [0, 0, hd], [0.45, -1, 0], 0.7);
    for (let z = -10; z <= 10; z += 6.6) k.light(0, spring + rise - 1.4, z, 1.0, 4);
  },
};
export default room;
