import { roundShell, skylight } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "tower", name: "Slide tower", kind: "shaft", w: 20, d: 20, scale: 0, depth: 2, light: "shaft", ceil: "tall",
  build(k, c) {
    const r = 8, top = [20, 24, 17][c.v];
    k.mood = shafty(); k.mood.amb = [0.3, 0.35, 0.32]; k.mood.water = [0.06, 0.24, 0.18]; k.mood.dens = 0.009;
    const sh = roundShell(k, c, { r, bottom: -1.0, top });
    skylight(k, sh.circle, top, 0.6, 1.2, true);
    const n = [2, 3, 1][c.v];
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 + 0.9, turns = [1.6, 1.15, 2.3][c.v];
      const path = (t: number): [number, number, number] => { const a = a0 + t * turns * Math.PI * 2, rr = r - 1.0 - (t > 0.85 ? (t - 0.85) * 14 : 0) + (t < 0.08 ? ((0.08 - t) / 0.08) * 1.8 : 0); return [Math.cos(a) * rr, 0.55 + (top - 3) * Math.pow(1 - t, 1.25), Math.sin(a) * rr]; };
      k.tube(path, 0.75, 260, false, 64, 0, Math.PI * 2, false);
      k.tube(path, 0.62, 260, true, 48);
      for (const [a, b] of [[0.03, 0.055], [0.975, 1]]) k.tube((t) => path(a + (b - a) * t), 0.92, 8, false, 64);
      for (const t of [0, 1]) k.ring(path, t, 0.62, 0.75);
      for (const t of [0.03, 0.055, 0.975, 1]) k.ring(path, t, 0.75, 0.92);
      for (let t = 0.12; t < 0.82; t += 0.1) { const p = path(t), l = Math.hypot(p[0], p[2]); k.tube((u) => [p[0] * (1 + (u * (r - l)) / l), p[1] - 0.8 - (1 - u) * 0.02 + u * 0.1, p[2] * (1 + (u * (r - l)) / l)], 0.1, 4, false, 12); }
      for (let j = 0; j <= 60; j++) { const p = path(0.7 + 0.3 * (j / 60)); if (p[1] < 3) k.circles.push({ x: p[0] + k.ox, z: p[2] + k.oz, r: 0.7, y0: p[1] - 0.75, y1: p[1] + 0.75 }); }
    }
    for (let y = 3; y < top; y += 5) k.light(Math.cos(y) * 3, y, Math.sin(y) * 3, 0.55, 3.6, [1, 0.97, 0.9]);
    k.light(0, top - 1.5, 0, 1.6, 6);
    for (let y = 2.5; y < top - 2; y += 4) for (const a of [0, 2.1, 4.2]) k.lamp(Math.cos(a + y) * 4, y, Math.sin(a + y) * 4, 0.55, 5);
    k.cyl(0, 0, [0.9, 1.5, 0.6][c.v], -1.0, c.v === 2 ? top : 0.06, { top: c.v !== 2 });
  },
};
export default room;
