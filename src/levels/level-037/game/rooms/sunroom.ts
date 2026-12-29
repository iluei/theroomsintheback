// The well known poolrooms picture: a wide rectangular window over a tiled ledge, a ladder, a low corner
// sofa, a spiral stair on the right, seen from a raised deck with its own ladder.
import { arc, rect, type P2 } from "../core";
import type { V3 } from "../kit";
import { doorPos, shell, type RoomDef } from "../room";

const room: RoomDef = {
  id: "sunroom", name: "Sunlit window room", kind: "lounge", w: 18, d: 18, scale: 1, depth: 1, light: "warm", ceil: "flat",
  build(k, c) {
    const { hw, hd } = c, H = 5.2;
    k.mood = { amb: [0.62, 0.62, 0.48], fog: [0.3, 0.34, 0.26], dens: 0.008, caustic: 0.7, sun: [1, 0.95, 0.75], water: [0.16, 0.36, 0.28] };
    k.noWindows = true;
    shell(k, c, { top: H, ceil: false, extra: [] });
    const side = ([3, 0, 1, 2] as const).find((s) => !c.doors.some((d) => d.side === s)) ?? 3;
    const P = (a: number, b: number): P2 => (side === 3 ? [a, b] : side === 1 ? [-a, -b] : side === 0 ? [-b, a] : [b, -a]);
    const V = (a: number, y: number, b: number): V3 => { const [x, z] = P(a, b); return [x, y, z]; };
    const doors = c.doors.map((d) => doorPos(c, d));
    const box = (a0: number, b0: number, a1: number, b1: number, y0: number, y1: number) => {
      const p = P(a0, b0), q = P(a1, b1), r = rect(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]));
      const xs = r.map((v) => v[0]), zs = r.map((v) => v[1]);
      if (doors.some((d) => d.x > Math.min(...xs) - 1.8 && d.x < Math.max(...xs) + 1.8 && d.z > Math.min(...zs) - 1.8 && d.z < Math.max(...zs) + 1.8)) return false;
      k.solid(r, y0, y1);
      return true;
    };
    const ladder = (a: number, b: number, y: number) => { const [x, z] = P(a, b), o = P(0, 1); k.ladder(x, z, o[0], o[1], -0.35, y); };

    for (let a = -hw; a < 3; a += 2) box(a, -hd, Math.min(3, a + 2), -hd + 1.4, -0.35, 0.95);
    ladder(-6.6, -hd + 1.45, 1.05);

    const t = V(1, 0, 0), n = V(0, 0, 1), at = V(-2.2, 2.95, -hd + 0.025), w = 9.8, h = 3.2;
    k.windows.push({ x: at[0] + k.ox, y: at[1], z: at[2] + k.oz, t, v: [0, 1, 0], n, w, h, shape: 2 });
    for (const q of [-0.25, 0.25]) k.source([at[0] + t[0] * w * q, at[1], at[2] + t[2] * w * q], [t[0] * w / 4, 0, t[2] * w / 4], [0, h / 2, 0], n, w * h / 2);

    k.spots.length = 0; k.rays.length = 0;

    for (const a of [-5, 0, 5]) for (const b of [-5.5, 0, 5.5]) {
      const [x, z] = P(a, b);
      k.lights.push({ x: x + k.ox, y: 3.6, z: z + k.oz, c: [1, 0.97, 0.84], i: b < 0 ? 1.1 : 0.75, r: 8 });
    }

    box(0.2, -hd + 1.4, hw - 0.9, -hd + 2.6, -0.35, 0.45);
    box(hw - 2.1, -hd + 2.6, hw - 0.9, -1.5, -0.35, 0.45);
    box(3, -hd, hw, -hd + 1.4, -0.35, 0.95);
    box(hw - 0.9, -hd + 1.4, hw, -1.5, -0.35, 0.95);
    for (const a of [3.4, 4.3]) box(a, -hd + 1.45, a + 0.65, -hd + 1.75, 0.45, 1.05);

    const sa = 0, sb = 0, R0 = 0.95, R1 = 2.55, TOP = H + 2.4;
    const [cx, cz] = P(sa, sb), hole = arc(cx, cz, 3, 0, Math.PI * 2, 72);
    k.ceil(rect(-hw, -hd, hw, hd), H, [hole]);
    k.wall(hole, H, H + 2.4, [], { smooth: true, solid: false });
    k.glow(0.45, () => k.ghost(() => k.ceil(hole, H + 2.4)));
    const seg = 48, bands = 6;
    for (let i = 0; i < seg; i++) for (let j = 0; j < bands; j++) {
      const q0 = (i / seg) * Math.PI * 2, q1 = ((i + 1) / seg) * Math.PI * 2, y0 = H + (2.4 * j) / bands, y1 = H + (2.4 * (j + 1)) / bands;
      const away = 0.5 - 0.5 * Math.cos(q0 - (side === 3 ? 0 : side === 1 ? Math.PI : side === 0 ? Math.PI / 2 : -Math.PI / 2) - Math.PI * 0.85);
      const p = (q: number, y: number): V3 => [cx + Math.cos(q) * 2.97 + k.ox, y, cz + Math.sin(q) * 2.97 + k.oz];
      k.shades.push({ dark: 0.15 + 0.35 * away + 0.06 * j, pts: [p(q0, y0), p(q1, y0), p(q1, y1), p(q0, y1)] });
    }
    const face = (side === 3 ? 0 : side === 1 ? Math.PI : side === 0 ? Math.PI / 2 : -Math.PI / 2);
    const da = 0.3, rise = 0.22, a0 = face + 2.3;
    const at3 = (q: number, r: number, y: number): V3 => [cx + Math.cos(q) * r, y, cz + Math.sin(q) * r];
    k.ghost(() => {
      k.surface((u, v) => at3(u * Math.PI * 2, R0, -0.35 + (TOP + 0.35) * v), 64, 20, (p) => [p[0] - cx, 0, p[2] - cz]);
      for (let i = 0; -0.35 + (i + 1) * rise < TOP - 0.1; i++) {
        const q0 = a0 + i * da, q1 = q0 + da, y = -0.35 + (i + 1) * rise;
        const low = (t: number) => Math.max(-0.35, y - rise - 0.2 + rise * t);
        const tread = (u: number, v: number) => at3(q0 + da * u, R0 + (R1 - R0) * v, y);
        k.surface(tread, 3, 4, () => [0, 1, 0]);
        k.surface((u, v) => at3(q0 + da * u, R0 + (R1 - R0) * v, low(u)), 3, 4, () => [0, -1, 0]);
        k.surface((u, v) => at3(q0 + da * u, R1, low(u) + (y - low(u)) * v), 3, 2, (p) => [p[0] - cx, 0, p[2] - cz]);
        for (const [q, t, d] of [[q0, 0, -1], [q1, 1, 1]] as const)
          k.surface((u, v) => at3(q, R0 + (R1 - R0) * u, low(t) + (y - low(t)) * v), 4, 2, () => [-Math.sin(q) * d, 0, Math.cos(q) * d]);
      }
    });
    k.circles.push({ x: cx + k.ox, z: cz + k.oz, r: R1 + 0.05, y0: -0.4, y1: H });

    box(-3, hd - 3.6, 3, hd - 1.2, -0.35, 0.7);
    ladder(-1.8, hd - 3.65, 0.8);

    const shade = (dark: number, pts: V3[]) => k.shades.push({ dark, pts: pts.map(([x, y, z]) => [x + k.ox, y, z + k.oz] as V3) });
    const back = -hd + 0.012, right = hw - 0.012;
    shade(0.2, [V(3.4, 0.95, back), V(hw, 0.95, back), V(hw, H, back), V(6.6, H, back)]);
    shade(0.2, [V(right, 0.95, -hd), V(right, 0.95, -1.5), V(right, H, -hd)]);
    shade(0.28, [V(-hw, 0.74, -hd + 1.412), V(3, 0.74, -hd + 1.412), V(3, 0.95, -hd + 1.412), V(-hw, 0.95, -hd + 1.412)]);
    shade(0.12, [V(0.2, 0.456, -hd + 2.6), V(1.6, 0.456, -hd + 1.4), V(3, 0.456, -hd + 1.4), V(3, 0.456, -hd + 2.6)]);
  },
};
export default room;