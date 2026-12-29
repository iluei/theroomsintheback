import { type P2 } from "../core";
import { archHole, hole } from "../kit";
import { has, shell } from "../room";
import { shafty } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "windowgallery", name: "Window-light gallery", kind: "windows", w: 24, d: 24, scale: 1, depth: 1, light: "shaft", ceil: "flat",
  build(k, c) {
    const { hw, hd } = c, s = c.v === 1 ? 1 : -1;
    k.mood = shafty(); k.mood.amb = [0.3, 0.38, 0.33];
    shell(k, c, { top: 6 });
    const wx = (z: number) => s * (hw - 3.4 - 1.5 * Math.cos(z * [0.34, 0.26, 0.45][c.v]));
    const pts: P2[] = Array.from({ length: 97 }, (_, i) => { const z = -hd + (2 * hd * i) / 96; return [wx(z), z]; });
    const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const sOf = (z: number) => { const f = ((z + hd) / (2 * hd)) * 96, i = Math.min(95, Math.floor(f)); return len[i] + (len[i + 1] - len[i]) * (f - i); };
    const slits = [[-8.6, -5.6, 4.8, 8], [-7.5, -4.9, 5.3, 8.6, -9.8], [-6.4, 4.2, 6.6, 9]][c.v].slice(0, 5);
    const ops = slits.map((z) => hole(sOf(z), 0.85, -0.35, 4.8));
    if (has(c, s > 0 ? 0 : 2)) ops.push(archHole(sOf(0), 4, -0.35, 1.6));
    k.thick(pts, 0.35, -0.35, 6, ops, { smooth: true });
    for (const z of slits) {
      const slope = (wx(z + 0.1) - wx(z - 0.1)) / 0.2, l = Math.hypot(slope, 1);
      k.shaft([wx(z), 2.2, z], [(slope / l) * 0.3, 0, 0.3 / l], [0, 2.5, 0], [-s, -0.36, 0.22], 1.0);
      k.light(s * (hw - 1.2), 4.5, z, 1.3, 2.4);
      k.panel([s * (hw - 0.04), z - 1.1], [s * (hw - 0.04), z + 1.1], 0.1, 5.2, -s, 0, 1.05);
      k.light(wx(z) - s * 0.9, 3.2, z, 0.4, 1.6);
    }
    k.cyl(-s * 6.5, c.v === 2 ? 5 : -6.5, 2.2, -0.35, 6, { top: false });
    k.light(-s * 3, 5.5, 3, 0.5, 4);
  },
};
export default room;
