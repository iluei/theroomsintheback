import { arc, rect, type P2 } from "../core";
import { archHole } from "../kit";
import { has, outlineShell, recess, skylight } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "basin", name: "Ledgeless basin", kind: "basin", w: 32, d: 32, scale: 2, depth: 3, light: "sky", ceil: "tall",
  build(k, c) {
    const { hw, hd } = c, bed = -4.2, top = [11, 9, 13][c.v], R = [8, 14, 4][c.v];
    k.mood = sky(); k.mood.amb = [0.4, 0.46, 0.45]; k.mood.dens = 0.016;
    const corner = (cx: number, cz: number, a: number): P2[] => arc(cx, cz, R, a, a + Math.PI / 2, 24);
    const pts: P2[] = [...corner(hw - R, -hd + R, -Math.PI / 2), ...corner(hw - R, hd - R, 0), ...corner(-hw + R, hd - R, Math.PI / 2), ...corner(-hw + R, -hd + R, Math.PI)];
    const far = has(c, 3) ? (has(c, 1) ? 0 : 1) : 3;
    const outline = R > 13 ? rect(-hw, -hd, hw, hd) : pts;
    const op = far === 0 ? undefined : recess(k, c, far as 1 | 3, c.v === 2 ? 5 : -4.5, (s) => archHole(s, 4.5, 1.6, 4.4), 3, 1.15, 1.6);
    outlineShell(k, c, outline, { bottom: bed, top, ceil: false, extra: op && R > 13 ? [op] : [], smooth: false });
    const hole1 = c.v === 1 ? arc(0, 0, 7) : rect(-9, -3 - c.v, 9, 3 + c.v);
    k.ceil(outline, top, [hole1]); skylight(k, hole1, top, 1.6, 1.15, c.v === 1);
    k.light(0, top - 1, 0, 1.7, 9);
    k.shaft([0, top, 0], [c.v === 1 ? 7 : 9, 0, 0], [0, 0, c.v === 1 ? 7 : 3 + c.v], [0.2, -1, 0.5], 0.5, c.v === 1);
    if (op && R <= 13) k.light(0, 4, far === 1 ? hd - 1.5 : -hd + 1.5, 0.8, 3);
  },
};
export default room;
