import { type P2 } from "../core";
import { has, outlineShell } from "../room";
import { green } from "../moods";
import { type RoomDef } from "../room";

const room: RoomDef = {
  id: "alcoves", name: "Alcove bathhouse", kind: "alcoves", w: 18, d: 32, scale: 1, depth: 2, light: "green", ceil: "vault",
  build(k, c) {
    const { hw, hd } = c, X = 4, R = [2.2, 2.8, 1.8][c.v], zs = [[-11, -5.5, 5.5, 11], [-10, -3.8, 3.8, 10], [-12, -8, -4, 4, 8, 12]][c.v];
    k.noWindows = true; k.mood = green(); k.mood.amb = [0.3, 0.4, 0.33];
    const side = (s: number): P2[] => {
      const pts: P2[] = [[s * X, -hd]];
      const items = [...zs.map((z) => ({ z, door: false })), ...(has(c, s > 0 ? 0 : 2) ? [{ z: 0, door: true }] : [])].sort((a, b) => a.z - b.z);
      for (const it of items) {
        if (it.door) pts.push([s * X, -1.9], [s * hw, -1.9], [s * hw, 1.9], [s * X, 1.9]);
        else for (let i = 0; i <= 48; i++) { const a = -Math.PI / 2 + (i / 48) * Math.PI; pts.push([s * (X + Math.cos(a) * R), it.z + Math.sin(a) * R]); }
      }
      pts.push([s * X, hd]);
      return pts;
    };
    const outline = [...side(-1).reverse(), ...side(1)];
    const niches: { q: P2[]; y: number }[] = [];
    for (const s of [-1, 1]) zs.forEach((z, i) => {
      const q: P2[] = Array.from({ length: 49 }, (_, j) => { const a = -Math.PI / 2 + (j / 48) * Math.PI; return [s * (X + Math.cos(a) * (R - 0.3)), z + Math.sin(a) * (R - 0.3)]; });
      niches.push({ q: s < 0 ? [...q].reverse() : q, y: [-0.6, -0.85, -1.5, -1.95, -2.4][(i * 2 + (s > 0 ? 1 : 0)) % 5] });
      k.disc(s * (X + R * 0.4), 3.38, z, 0.35, false, 1.1); k.lamp(s * (X + R * 0.4), 2.7, z, 0.8, 4);
    });
    outlineShell(k, c, outline, { top: 3.4, wallTop: 5.7, ceil: false, floor: false });
    k.floor(outline, -0.35, niches.map((n) => n.q));
    for (const n of niches) { k.wall(n.q, n.y, -0.35); k.floor(n.q, n.y); }
    k.height(-hw, -hd, hw, hd, (x) => 3.4 + 2.2 * Math.sqrt(Math.max(0, 1 - (x / X) ** 2)), false, 0.5);
    for (let z = -hd + 4; z < hd; z += 8) { k.disc(0, 5.585, z, 0.35, false, 1.2); k.lamp(0, 4.6, z, 1.0, 6); }
  },
};
export default room;
