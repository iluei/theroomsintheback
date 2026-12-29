import { rect } from "../core";
import { shell } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "monolith", name: "Monolith pool", kind: "monolith", w: 30, d: 30, scale: 2, depth: 3, light: "shaft", ceil: "tall",
  build(k, c) {
    const { hw, hd } = c, bed = -4, top = 15;
    k.mood = shafty(); k.mood.amb = [0.24, 0.3, 0.31]; k.mood.water = [0.015, 0.1, 0.13];
    shell(k, c, { bottom: bed, top });
    const w = [5, 3.2, 6][c.v], t = [1.6, 2.6, 1.1][c.v], h = [10, 12.5, 8][c.v], lean = [3.2, -2.5, 4.5][c.v], yaw = [0.45, -0.7, 0.15][c.v];
    const P = (i: number, j: number, m: number): [number, number, number] => { const x = i * w, z = j * t + lean * m, y = bed + (h - bed) * m + (i > 0 ? m * 1.2 : 0); return [x * Math.cos(yaw) - z * Math.sin(yaw), y, x * Math.sin(yaw) + z * Math.cos(yaw)]; };
    const face = (a: [number, number, number][], n: [number, number, number]) => k.surface((u, v) => [0, 1, 2].map((d) => (a[0][d] * (1 - u) + a[1][d] * u) * (1 - v) + (a[2][d] * (1 - u) + a[3][d] * u) * v) as [number, number, number], 16, 24, () => n);
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    for (const j of [-1, 1]) face([P(-1, j, 0), P(1, j, 0), P(-1, j, 1), P(1, j, 1)], [-sn * j, -0.2 * j, cs * j]);
    for (const i of [-1, 1]) face([P(i, -1, 0), P(i, 1, 0), P(i, -1, 1), P(i, 1, 1)], [cs * i, 0, sn * i]);
    face([P(-1, -1, 1), P(1, -1, 1), P(-1, 1, 1), P(1, 1, 1)], [0, 1, 0]);
    const m = -bed / (h - bed), foot = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => P(i, j, m));
    for (let i = 0; i < 4; i++) { const a = foot[i], b = foot[(i + 1) % 4]; k.segs.push({ ax: k.ox + a[0], az: k.oz + a[2], bx: k.ox + b[0], bz: k.oz + b[2], y0: bed, y1: 3 }); }
    const slot = rect(-hw + 2, hd - 7, hw - 2, hd - 5);
    k.glow(1.2, () => k.ceil(slot, top - 0.015));
    k.shaft([0, top - 0.02, hd - 6], [hw - 2, 0, 0], [0, 0, 1], [0.15, -1, -0.5], 0.8);
    k.light(-6, top - 1, 8, 1.7, 7); k.light(9, 5, -9, 0.55, 4); k.light(0, -2.5, -6, 0.6, 3, [0.5, 1, 0.85]);
  },
};
export default room;
