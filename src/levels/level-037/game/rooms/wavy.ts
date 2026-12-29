import { type P2 } from "../core";
import { has, outlineShell } from "../room";
import { sky } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "wavy", name: "Wavy canal", kind: "canal", w: 14, d: 32, scale: 0, depth: 2, light: "sky", ceil: "low",
  build(k, c) {
    const { hw, hd } = c, half = [2.3, 2.0, 2.7][c.v], amp = [1.7, 2.2, 1.3][c.v], waves = c.v === 2 ? 1.5 : 1;
    k.mood = sky(); k.mood.amb = [0.4, 0.45, 0.41];
    const env = (z: number) => { const t = Math.max(0, Math.min(1, (hd - Math.abs(z) - 1.5) / 6)); return t * t * (3 - 2 * t); };
    const cx = (z: number) => Math.sin((z / hd) * Math.PI * waves) * amp * env(z);
    const side = (sg: number, door: boolean): P2[] => {
      const pts: P2[] = [];
      for (let i = 0; i <= 96; i++) {
        const z = -hd + (2 * hd * i) / 96;
        if (door && Math.abs(z) < 2.2) continue;
        if (door && pts.length && pts[pts.length - 1][1] < -2 && z > 2) pts.push([cx(-2.2) + sg * half, -2.2], [sg * hw, -2.2], [sg * hw, 2.2], [cx(2.2) + sg * half, 2.2]);
        pts.push([cx(z) + sg * half, z]);
      }
      return pts;
    };
    outlineShell(k, c, [...side(-1, has(c, 2)).reverse(), ...side(1, has(c, 0))], { bottom: -0.95, top: 3.1, smooth: false });
    for (let z = -hd + 3; z < hd; z += 5.2) k.light(cx(z) + half * 0.72, 2.85, z, 0.6, 1.9);
    const s = c.v === 1 ? -1 : 1;
    k.shaft([s * 1.2, 3.05, -4], [0.9, 0, 0], [0, 0, 4.5], [-s * 0.6, -0.75, 0.2], 0.5);
    k.shaft([-s * 0.8, 3.05, 9], [0.7, 0, 0], [0, 0, 1.6], [s * 0.65, -0.72, 0.25], 0.45);
  },
};
export default room;
