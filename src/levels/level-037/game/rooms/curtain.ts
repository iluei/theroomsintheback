import { rect, type P2 } from "../core";
import { shell, skylight } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "curtain", name: "Curtain of water", kind: "curtain", w: 26, d: 22, scale: 1, depth: 2, light: "shaft", ceil: "pitch",
  build(k, c) {
    const { hw, hd } = c, bed = -1.0, top = 6.5, out = rect(-hw, -hd, hw, hd);
    k.mood = shafty(); k.mood.amb = [0.29, 0.36, 0.34];
    shell(k, c, { bottom: bed, top, ceil: false });
    const x = [-4.5, 0, 5][c.v] + (c.v === 1 ? 2.5 : 0), a: P2 = c.v === 2 ? [x - 2.5, -hd + 0.01] : [x, -hd + 0.01], b: P2 = c.v === 2 ? [x + 2.5, hd - 0.01] : [x, hd - 0.01];
    const slot: P2[] = [[a[0] - 0.22, a[1] + 0.3], [a[0] + 0.22, a[1] + 0.3], [b[0] + 0.22, b[1] - 0.3], [b[0] - 0.22, b[1] - 0.3]];
    k.ceil(out, top, [slot]); skylight(k, slot, top, 0.8, 0.55);
    k.falls.push({ a: [a[0], a[1] + 0.35], b: [b[0], b[1] - 0.35], top: top + 0.3, bot: 0 });
    for (let z = -8; z <= 8; z += 4) k.light(x + (c.v === 2 ? (z / hd) * 2.5 : 0), top - 0.3, z, 0.55, 2.4, [0.8, 1, 0.95]);
    for (const s of [-1, 1]) for (const z of [-6, 6]) { k.cyl(s * 8.5, z, 0.55, bed, top, { top: false }); }
    k.light(c.v === 2 ? 9 : -9, 5, 0, 0.8, 4);
    for (let z = -6; z <= 6; z += 6) k.light(x + 0.9 + (c.v === 2 ? (z / hd) * 2.5 : 0), 1.0, z, 0.55, 2, [0.7, 1, 0.92]);
    k.shaft([-hw + 0.02, 4.2, 4], [0, 0, 1], [0, 1.5, 0], [0.85, -0.5, -0.1], 0.8);
    k.panel([-hw + 0.03, 3], [-hw + 0.03, 5], 2.7, 5.7, 1, 0);
  },
};
export default room;
