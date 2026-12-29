import { arc, rect } from "../core";
import { doorOps, skylight } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "spiral", name: "Spiral ramp", kind: "ramp", w: 28, d: 28, scale: 1, depth: 3, light: "shaft", ceil: "tall",
  build(k, c) {
    const { hw, hd } = c, out = rect(-hw, -hd, hw, hd), r1 = [9.5, 10.5, 8.6][c.v], r0 = r1 - [3.4, 3.2, 3.8][c.v], bed = -6, sweep = Math.PI * [1.75, 1.5, 1.85][c.v];
    const a0 = [0, Math.PI, Math.PI / 2][c.v], rim = arc(0, 0, r1, 0, Math.PI * 2, 160);
    k.mood = shafty(); k.mood.water = [0.02, 0.12, 0.13];
    k.wall(out, -0.35, 8, doorOps(c)); k.floor(out, -0.35, [rim]); k.ceil(out, 8, [arc(0, 0, 4)]); skylight(k, arc(0, 0, 4), 8, 1.5, 1.15, true); k.water(out);
    k.wall(rim, bed, -0.35, [], { smooth: true }); k.floor(rim, bed);
    const hy = (t: number) => -0.4 - 3.1 * t;
    k.surface((u, v) => { const a = a0 + u * sweep, r = r0 + (r1 - r0) * v; return [Math.cos(a) * r, hy(u), Math.sin(a) * r]; }, 180, 6, () => [0, 1, 0]);
    k.surface((u, v) => { const a = a0 + u * sweep; return [Math.cos(a) * r0, bed + (hy(u) - bed) * v, Math.sin(a) * r0]; }, 180, 8, (p) => [-p[0], 0, -p[2]]);
    for (let i = 0; i < 90; i++) {
      const p = a0 + (i / 90) * sweep, q = a0 + ((i + 1) / 90) * sweep;
      k.floors.push(k.patch([[Math.cos(p) * r0, Math.sin(p) * r0], [Math.cos(p) * r1, Math.sin(p) * r1], [Math.cos(q) * r1, Math.sin(q) * r1], [Math.cos(q) * r0, Math.sin(q) * r0]], hy((i + 0.5) / 90)));
    }
    const ri = r0 - 0.35;
    k.surface((u, v) => { const a = a0 + u * sweep; return [Math.cos(a) * ri, bed + (hy(u) - bed) * v, Math.sin(a) * ri]; }, 180, 8, (p) => [-p[0], 0, -p[2]]);
    k.surface((u, v) => { const a = a0 + u * sweep, r = ri + (r0 - ri) * v; return [Math.cos(a) * r, hy(u), Math.sin(a) * r]; }, 180, 1, () => [0, 1, 0]);
    k.strip([Math.cos(a0) * ri, Math.sin(a0) * ri], [Math.cos(a0) * r1, Math.sin(a0) * r1], bed, hy(0), Math.sin(a0), -Math.cos(a0));
    const e = a0 + sweep;
    k.strip([Math.cos(e) * ri, Math.sin(e) * ri], [Math.cos(e) * r0, Math.sin(e) * r0], bed, hy(1), -Math.sin(e), Math.cos(e));
    k.strip([Math.cos(e) * r0, Math.sin(e) * r0], [Math.cos(e) * r1, Math.sin(e) * r1], bed, hy(1), -Math.sin(e), Math.cos(e));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.3; k.cyl(Math.cos(a) * (r1 + 1.6), Math.sin(a) * (r1 + 1.6), 0.45, -0.35, 8, { top: false }); }
    k.shaft([0, 9.4, 0], [4, 0, 0], [0, 0, 4], [0.35, -1, 0.3], 0.8, true);
    k.light(0, 7, 0, 1.4, 5); k.light(0, -5, 0, 0.6, 3, [0.5, 1, 0.85]); k.light(-11, 5, 11, 0.4, 3);
  },
};
export default room;
