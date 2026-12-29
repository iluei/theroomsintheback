// The exits, and the plain crossing used if no room may go somewhere.
import { rect } from "./core";
import { archHole } from "./kit";
import { landings, shell, doorOps, type RoomDef } from "./room";

export const junction: RoomDef = {
  id: "junction", name: "crossing", kind: "junction", w: 9, d: 9, scale: 0, depth: 1, light: "sky", ceil: "flat",
  build(k, c) { shell(k, c, { top: 3.2 }); k.light(0, 3, 0, 0.8, 3); },
};

export function exitRoom(to: 130 | 43 | 233): RoomDef {
  if (to === 130) return {
    id: "exit130", name: "A deep, bright pool", kind: "exit", w: 18, d: 18, scale: 1, depth: 3, light: "glow", ceil: "flat",
    build(k, c) {
      const pool = rect(-4, -4, 4, 4), bed = -0.35;
      k.mood = { amb: [0.14, 0.2, 0.2], fog: [0.05, 0.13, 0.15], dens: 0.014, caustic: 1.3, sun: [0.85, 0.95, 1], water: [0.02, 0.2, 0.28] };
      k.wall(rect(-c.hw, -c.hd, c.hw, c.hd), bed, 4.2, doorOps(c));
      k.floor(rect(-c.hw, -c.hd, c.hw, c.hd), bed, [pool]); k.ceil(rect(-c.hw, -c.hd, c.hw, c.hd), 4.2);
      k.wall(pool, -4.5, bed); k.floor(pool, -4.5); k.water(rect(-c.hw, -c.hd, c.hw, c.hd));
      landings(k, c, bed);
      for (const [x, z] of [[-3, -3], [3, -3], [3, 3], [-3, 3]]) { k.disc(x, -4.48, z, 0.3, true, 1.1); k.lamp(x, -3.4, z, 1.1, 3.5, [0.55, 0.9, 1]); }
      k.noWindows = true; k.lamp(0, -1.2, 0, 0.8, 4, [0.6, 0.9, 1]); k.light(0, -2.4, 0, 2.2, 3.6, [0.6, 0.9, 1]); k.light(0, 3.8, 0, 0.8, 3);
      k.exit = { x: k.ox, z: k.oz, r: 3.4, to: 130, under: true };
    },
  };
  const dark = to === 43;
  return {
    id: "exit" + to, name: dark ? "An enclosed dark tunnel" : "A long, particular corridor", kind: "exit", w: 8, d: 24, scale: 0, depth: 1, light: dark ? "dark" : "warm", ceil: "curve",
    build(k, c) {
      const out = rect(-c.hw, -c.hd, c.hw, c.hd), taken = c.doors.map((d) => d.side);
      const side = ([3, 1, 0, 2] as const).find((s) => !taken.includes(s)) ?? 3;
      const along = side === 3 || side === 1;
      const ops = doorOps(c);
      k.mood = dark ? { amb: [0.1, 0.13, 0.13], fog: [0.006, 0.014, 0.015], dens: 0.06, caustic: 0.4, sun: [0.8, 0.9, 1] } : { amb: [0.3, 0.27, 0.2], fog: [0.16, 0.14, 0.1], dens: 0.028, caustic: 0.7, sun: [1, 0.92, 0.75] };
      const mouth = along ? (side === 3 ? c.hw : 3 * c.hw + 2 * c.hd) : side === 0 ? 2 * c.hw + c.hd : 4 * c.hw + 3 * c.hd;
      const W = 2.2;
      if (taken.length < 4) ops.push(dark ? archHole(mouth, W, -0.35, 1.1) : archHole(mouth, W, -0.35, 2.0, 0.5));
      k.wall(out, -0.35, 3.4, ops); k.floor(out, -0.35); k.ceil(out, 3.4); k.water(out);
      const dir = [[1, 0], [0, 1], [-1, 0], [0, -1]][side], edge = along ? c.hd : c.hw, len = 6;
      const p = (t: number, l: number): [number, number] => [dir[0] * (edge + t) - dir[1] * l, dir[1] * (edge + t) + dir[0] * l];
      const top = dark ? 1.1 : 2.0, rise = dark ? W / 2 : 0.5;
      const xs = archHole(0, 2, 0, 0).xs;
      k.surface((u, v) => { const f = u * (xs.length - 1), a = Math.min(xs.length - 2, Math.floor(f)), l = xs[a] + (xs[a + 1] - xs[a]) * (f - a); const q = p(v * len, (l * W) / 2); return [q[0], top + rise * Math.sqrt(Math.max(0, 1 - l * l)), q[1]]; }, xs.length - 1, 10, () => [0, -1, 0]);
      for (const s of [-1, 1]) k.strip(p(0, (s * W) / 2), p(len, (s * W) / 2), -0.35, top, dir[1] * s, -dir[0] * s);
      const a = p(0, -W / 2), b = p(len, W / 2), poly = rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]));
      k.floor(poly, -0.35); k.water(poly);
      k.glow(0.02, () => k.strip(p(len, -W / 2), p(len, W / 2), -0.35, top + rise, -dir[0], -dir[1]));
      for (let z = -c.hd + 3; z < c.hd; z += 6) k.light(0, 3.1, z, dark ? 0.3 : 0.65, 2.8, dark ? [0.7, 0.9, 1] : [1, 0.88, 0.65]);
      if (!dark) { const q = p(len - 1.5, 0); k.light(q[0], 2.2, q[1], 0.7, 2.2, [1, 0.85, 0.55]); }
      const e = p(len - 1, 0);
      k.exit = { x: e[0] + k.ox, z: e[1] + k.oz, r: 1.3, to, under: false };
    },
  };
}
