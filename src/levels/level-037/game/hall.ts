import { pointHole } from "./kit";
import { shell, type RoomDef } from "./room";

// The one place that repeats on purpose: tall pointed arches on slender piers, on and on into haze.
const hall: RoomDef = {
  id: "pillarhall", name: "Pillar-arch hall", kind: "arches", w: 72, d: 72, scale: 2, depth: 2, light: "dark", ceil: "vault",
  build(k, c) {
    const { hw, hd } = c, top = 7.4, bed = -0.95, bay = 8;
    k.noWindows = true;
    k.mood = { amb: [0.2, 0.27, 0.26], fog: [0.085, 0.13, 0.13], dens: 0.033, caustic: 0.5, sun: [0.9, 1, 0.95], water: [0.035, 0.15, 0.15] };
    k.ambFn = (x, z) => { const v = 0.75 + 0.5 * Math.abs(Math.sin((x - k.ox) * 0.11) * Math.cos((z - k.oz) * 0.093)); return [0.2 * v, 0.27 * v, 0.26 * v]; };
    shell(k, c, { bottom: bed, top });
    const ops = [-28, -20, -12, -4, 4, 12, 20, 28].map((t) => pointHole(t + hw, bay - 0.75, bed, 1.9, 4.9));
    for (const t of [-24, -16, -8, 0, 8, 16, 24]) {
      k.thick([[t, -hd], [t, hd]], 0.55, bed, top, ops, {});
      k.thick([[-hw, t], [hw, t]], 0.55, bed, top, ops, {});
    }
  },
};
export default hall;
