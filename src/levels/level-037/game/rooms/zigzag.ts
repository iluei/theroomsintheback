import { rect, type P2 } from "../core";
import { doorOps } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "zigzag", name: "Zigzag trench", kind: "trench", w: 30, d: 22, scale: 1, depth: 3, light: "shaft", ceil: "pitch",
  build(k, c) {
    const { hw, hd } = c, out = rect(-hw, -hd, hw, hd), bed = -3.2, W = [1.3, 1.7, 1.0][c.v], amp = [3.2, 2.4, 4][c.v], teeth = [4, 6, 3][c.v];
    k.mood = shafty(); k.mood.amb = [0.24, 0.29, 0.27]; k.mood.water = [0.02, 0.15, 0.15];
    const X = hw - 2.4;
    const line: P2[] = Array.from({ length: teeth + 1 }, (_, i) => [-X + (2 * X * i) / teeth, i === 0 || i === teeth ? 0 : (i % 2 ? amp : -amp)]);
    const up: P2[] = line.map(([x, z]) => [x, z - W]), down: P2[] = line.map(([x, z]) => [x, z + W]);
    const trench: P2[] = [...up, ...[...down].reverse()];
    k.wall(out, -0.35, 6.5, doorOps(c)); k.floor(out, -0.35, [trench]); k.water(out);
    k.wall(trench, bed, -0.35); k.floor(trench, bed);
    k.ceil(out, 6.5);
    const E = hd - 2.3;
    k.solid([[-X, -E], [X, -E], ...[...up].reverse()], -0.35, 0.12);
    k.solid([...down, [X, E], [-X, E]], -0.35, 0.12);
    for (let i = 1; i < teeth; i++) { const [x] = line[i]; k.disc(x, 6.492, 0, 0.35, false, 1.15); k.light(x, 6, i % 2 ? -amp : amp, 0.7, 3); }
    k.light(0, -2, 0, 0.5, 2.5, [0.5, 1, 0.85]);
    k.shaft([-4, 6.49, -hd + 1], [6, 0, 0], [0, 0, 0.35], [0.1, -1, 0.75], 0.9);
    k.shaft([5, 6.49, 2], [0.35, 0, 0], [0, 0, 5], [-0.6, -1, 0], 0.8);
  },
};
export default room;
