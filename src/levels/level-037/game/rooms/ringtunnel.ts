import { ringHole } from "../kit";
import { has, recess, shell, type RoomDef } from "../room";

// Huge round portals one behind another, side-lit by tall sunken slots, ending in a black bore.
const room: RoomDef = {
  id: "ringtunnel", name: "Ring tunnel", kind: "tunnel", w: 14, d: 32, scale: 0, depth: 1, light: "dark", ceil: "curve",
  build(k, c) {
    const { hw } = c, s = c.v === 1 ? 1 : -1, top = 5.2;
    const R = [3.5, 3.3, 3.7][c.v], cy = [1.35, 1.2, 1.3][c.v];
    k.mood = { amb: [0.68, 0.8, 0.6], fog: [0.02, 0.05, 0.035], dens: 0.022, caustic: 1.1, sun: [1, 0.86, 0.6], water: [0.05, 0.3, 0.18] };
    const extra = has(c, 3) ? [] : [recess(k, c, 3, 0, (at) => ringHole(at, 2.1, 1.1), 4, 0)];
    shell(k, c, { top, bottom: -0.55, extra });
    for (const z of [-11, -7, -3, 3, 7, 11]) k.thick([[-hw, z], [hw, z]], 0.45, -0.55, top, [ringHole(hw - s * 0.9, R, cy)], { smooth: true });
    for (const z of [-9, -5, 5, 9, 13.5]) k.panel([s * (hw - 0.02), z - 0.55], [s * (hw - 0.02), z + 0.55], 0.5, 4.2, -s, 0);
    const x = -s * (hw - 2.6);
    for (let i = 0; i < 3; i++) k.box(x - 1, 7.4 + i * 0.5, x + 1, 9.6, -0.55, -0.15 + i * 0.25);
    k.supplies.push([k.ox + x, 0.35, k.oz + 9]);
    k.drips.push([k.ox, top - 0.3, k.oz - 5], [k.ox + 1, top - 0.3, k.oz + 5]);
  },
};
export default room;
