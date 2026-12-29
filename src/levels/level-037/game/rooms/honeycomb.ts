import { type P2 } from "../core";
import { shell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "honeycomb", name: "Honeycomb baths", kind: "cells", w: 30, d: 30, scale: 1, depth: 1, light: "sky", ceil: "low",
  build(k, c) {
    const { hw, hd } = c, R = [2.6, 3.1, 2.25][c.v], w = Math.sqrt(3) * R;
    k.mood = sky(); k.mood.amb = [0.45, 0.5, 0.47];
    shell(k, c, { top: 3.3 });
    const done = new Set<string>(), rim = 0.12;
    let n = 0;
    for (let row = -6; row <= 6; row++) for (let col = -6; col <= 6; col++) {
      const x = col * w + (row & 1 ? w / 2 : 0), z = row * 1.5 * R;
      if (Math.abs(x) > hw - w * 0.5 - 1.6 || Math.abs(z) > hd - R - 1.6) continue;
      const v: P2[] = Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; return [x + Math.cos(a) * R, z + Math.sin(a) * R]; });
      for (let i = 0; i < 6; i++) {
        const a = v[i], b = v[(i + 1) % 6], key = `${Math.round((a[0] + b[0]) * 5)},${Math.round((a[1] + b[1]) * 5)}`;
        if (done.has(key)) continue;
        done.add(key);
        if (c.rng.chance(0.14)) continue;
        k.thick([a, b], 0.22, -0.35, rim - (n % 3) * 0.004, [], { top: true });
        k.cyl(a[0], a[1], 0.17, -0.35, rim + 0.012 + (i % 2) * 0.003);
      }
      if (++n % 4 === 1) { k.disc(x, 3.292, z, 0.55, false, 1.15); k.light(x, 2.9, z, 0.75, 2.2); }
      else if (n % 4 === 3) k.cyl(x, z, 0.3, -0.35, 3.3, { top: false });
    }
  },
};
export default room;
