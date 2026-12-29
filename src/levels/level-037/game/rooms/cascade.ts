import { rect } from "../core";
import { hole } from "../kit";
import { shell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "cascade", name: "Terraced cascade", kind: "cascade", w: 22, d: 30, scale: 1, depth: 1, light: "sky", ceil: "pitch",
  build(k, c) {
    const { hw, hd } = c, n = [4, 3, 5][c.v], L = 16 / n, x0 = c.v === 1 ? -3 : -5, x1 = c.v === 1 ? 7 : 4, rise = 0.42;
    k.mood = sky(); k.mood.amb = [0.4, 0.47, 0.45];
    shell(k, c, { top: 9.5, ceil: false });
    k.height(-hw, -hd, hw, hd, (_x, z) => 4.6 + 4.6 * ((hd - z) / (2 * hd)), false, 0.8);
    for (let i = 0; i < n; i++) {
      const za = 8 - (i + 1) * L, zb = 8 - i * L, base = -0.35 + rise * (i + 1) - 0.3, rimY = base + 0.45, wy = base + 0.32;
      k.box(x0, za, x1, zb, -0.35, base);
      k.water(rect(x0 + 0.2, za + 0.2, x1 - 0.2, zb), wy, [], base);
      k.thick([[x0 + 0.1, za], [x0 + 0.1, zb]], 0.2, base, rimY, [], { top: true });
      k.thick([[x1 - 0.1, za], [x1 - 0.1, zb]], 0.2, base, rimY, [], { top: true });
      const notch = x0 + (x1 - x0) * (i % 2 ? 0.34 : 0.66);
      k.thick([[x0 + 0.2, zb - 0.1], [x1 - 0.2, zb - 0.1]], 0.2, base, rimY + 0.004, [hole(notch - x0 - 0.2, 1.6, wy - 0.02, 99)], { top: true });
      k.falls.push({ a: [notch - 0.7, zb + 0.04], b: [notch + 0.7, zb + 0.04], top: wy, bot: wy - rise });
      if (i === n - 1) k.thick([[x0 + 0.2, za + 0.1], [x1 - 0.2, za + 0.1]], 0.2, base, rimY + 0.002, [], { top: true });
      k.light((x0 + x1) / 2, wy + 2.6, (za + zb) / 2, 0.5, 2.4);
    }
    k.stairs(x1 + 0.01, -6, x1 + 2, 6, 3, -0.35, -0.35 + rise * n, -0.35, n * 3);
    k.shaft([-hw + 0.02, 4, -3], [0, 0, 3.5], [0, 1.3, 0], [0.8, -0.5, 0.2], 0.9);
    k.panel([-hw + 0.03, -6.5], [-hw + 0.03, 0.5], 2.7, 5.3, 1, 0);
    k.light(8, 5, 9, 0.6, 4);
  },
};
export default room;
