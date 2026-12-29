import { rect } from "../core";
import { shell, skylight } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "triplegallery", name: "Triple gallery", kind: "gallery", w: 22, d: 30, scale: 2, depth: 3, light: "sky", ceil: "tall",
  build(k, c) {
    const { hw, hd } = c, bed = -2.6, top = 11.5, X = [6, 7, 5][c.v];
    k.mood = sky(); k.mood.amb = [0.33, 0.39, 0.38];
    const out = rect(-hw, -hd, hw, hd), slot = rect(-X + 1.5, -hd + 2, X - 1.5, hd - 2);
    shell(k, c, { bottom: bed, top, ceil: false });
    k.ceil(out, top, [slot]); skylight(k, slot, top, 1.5);
    const bay = [3.75, 5, 3][c.v], nb = Math.round((2 * hd) / bay);
    for (const s of [-1, 1]) for (const [li, y] of [3.4, 7.0].entries()) {
      const x0 = Math.min(s * X, s * hw), x1 = Math.max(s * X, s * hw);
      k.box(x0, -hd, x1, hd, y - 0.3, y, true);
      k.thick([[s * (X + 0.16), -hd], [s * (X + 0.16), hd]], 0.3, y, y + 1.0, [], { top: true });
      for (let i = 0; i <= nb; i++) { const z = Math.max(-hd + 0.25, Math.min(hd - 0.25, -hd + i * bay)); k.cyl(s * (X + 0.16), z, 0.14, y + 1.0, li ? top : y + 3.3, { top: false }); }
    }
    for (const s of [-1, 1]) for (let i = 1; i < nb; i++) { const z = -hd + i * bay; if (Math.abs(z) > 2.6) k.cyl(s * X, z, 0.35, bed, 3.1); }
    k.shaft([0, top + 1, 0], [X - 1.5, 0, 0], [0, 0, hd - 2], [0.55, -1, 0.1], 0.5);
    for (const z of [-8, 0, 8]) { k.light(0, top - 1, z, 0.9, 5); k.light(-hw + 2, 2.4, z, 0.3, 2); k.light(hw - 2, 6, z, 0.3, 2); }
  },
};
export default room;
