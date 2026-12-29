import { rect, type P2 } from "../core";
import { archHole } from "../kit";
import { shell } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "aqueduct", name: "Aqueduct crossing", kind: "bridge", w: 30, d: 30, scale: 2, depth: 2, light: "shaft", ceil: "tall",
  build(k, c) {
    const { hw, hd } = c, floorY = -1.0, y = 2.3, top = [9, 10, 8][c.v];
    k.mood = shafty(); k.mood.amb = [0.27, 0.34, 0.31];
    shell(k, c, { bottom: floorY, top });
    const lanes = c.v === 0 ? [{ z: false, at: -5 }, { z: true, at: 4 }] : c.v === 1 ? [{ z: false, at: -6 }, { z: false, at: 6 }] : [{ z: true, at: -5 }, { z: true, at: 5 }];
    for (const [i, l] of lanes.entries()) {
      const P = (t: number, o: number): P2 => (l.z ? [l.at + o, t] : [t, l.at + o]);
      const H = l.z ? hd : hw, deck = y - 0.3 + i * 0.004;
      const q = [P(-H, -1), P(H, 1)], box = rect(q[0][0], q[0][1], q[1][0], q[1][1]);
      k.floor(box, deck); k.ceil(box, deck - 0.35); k.water(box, deck + 0.2, [], deck);
      for (const o of [-0.9, 0.9]) k.thick([P(-H, o), P(H, o)], 0.2, deck - 0.35, deck + 0.34, [], { top: true });
      k.thick([P(-H, 0), P(H, 0)], 0.7, floorY, deck - 0.35, [4, 12, 20, 28].map((s) => archHole(s * (H / 16), 5.4, floorY, -0.2, 1.7)), {});
    }
    const L = lanes[0], o = L.at + 1.21;
    if (L.z) k.stairs(o, 4, o + 1.4, 11, 3, -0.35, y - 0.3, floorY, 15); else k.stairs(4, o, 11, o + 1.4, 2, -0.35, y - 0.3, floorY, 15);
    for (const [x, z] of [[-9, 9], [9, -10], [-10, -11], [8, 9]]) k.light(x, top - 1.2, z, 0.8, 4.5);
    k.light(0, 0.6, 0, 0.45, 3);
    k.shaft([-hw + 0.02, top - 2.5, -2], [0, 0, 3], [0, 1.2, 0], [0.8, -0.6, 0.15], 0.8);
    k.panel([-hw + 0.03, -5], [-hw + 0.03, 1], top - 3.7, top - 1.3, 1, 0);
  },
};
export default room;
