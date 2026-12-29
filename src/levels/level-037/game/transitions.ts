// Ten kinds of connecting passage, three shapes each. A passage starts and ends with exactly the doorway profile.
import { DOOR_FLOOR, clamp, lerp, rect, type P2, type V3 } from "./core";
import { Kit, archHole } from "./kit";
import { DOORS } from "./room";

export const TRANSITIONS = ["bend", "steps up", "steps down", "round tunnel", "low swim", "offset doorway", "half-flooded hall", "narrow slit", "curved ramp", "footbridge"] as const;

export interface Span { x0: number; z0: number; x1: number; z1: number; door: number; type: number; shape: number; ambA: V3; ambB: V3 }

const sm = (t: number) => t * t * (3 - 2 * t);
const mid = (t: number, L: number, ramp = 3) => sm(clamp((t - 0.6) / ramp, 0, 1)) * sm(clamp((L - 0.6 - t) / ramp, 0, 1));

export function buildTransition(k: Kit, s: Span) {
  const L = Math.hypot(s.x1 - s.x0, s.z1 - s.z0), ax = (s.x1 - s.x0) / L, az = (s.z1 - s.z0) / L, tx = -az, tz = ax;
  const D = DOORS[s.door], W = D.w / 2, ty = s.type, v = s.shape, sgn = v === 1 ? -1 : 1;
  const dSpring = D.arch ? D.h - W : D.h, dRise = D.arch ? W : 0;
  let centre = (_t: number) => 0, half = (_t: number) => W;
  let spring = (_t: number) => dSpring, rise = (_t: number) => dRise;
  let bottom = DOOR_FLOOR, floorFn: ((t: number) => number) | null = null;
  const to = (t: number, a: number, b: number, ramp?: number) => lerp(a, b, mid(t, L, ramp));
  if (ty === 0) centre = (t) => sgn * [2.2, 3, 1.6][v] * (v === 2 ? Math.sin((2 * Math.PI * t) / L) * Math.sin((Math.PI * t) / L) : Math.sin((Math.PI * t) / L) ** 2);
  if (ty === 1) { spring = (t) => to(t, dSpring, [3.0, 3.4, 2.7][v]); rise = (t) => to(t, dRise, v === 1 ? 0.7 : 0); }
  if (ty === 2) { bottom = [-1.0, -1.2, -0.9][v]; half = (t) => to(t, W, W + [0, 0.8, 0.3][v]); rise = (t) => to(t, dRise, v === 2 ? 0.9 : 0); }
  if (ty === 3) { const R = [1.7, 2.1, 1.45][v]; half = (t) => to(t, W, R); spring = (t) => to(t, dSpring, 0.65); rise = (t) => to(t, dRise, R); if (v === 2) centre = (t) => Math.sin((Math.PI * t) / L) ** 2 * 1.4; }
  if (ty === 4) { bottom = -2.2; spring = (t) => to(t, dSpring, [0.55, 0.5, 0.7][v], 2.6); rise = (t) => to(t, dRise, v === 2 ? 0.35 : 0, 2.6); half = (t) => to(t, W, W + [0.4, 1.0, 0][v]); }
  if (ty === 5) { half = (t) => to(t, W, [3.0, 3.6, 2.6][v], 2); spring = (t) => to(t, dSpring, 3.0, 2); rise = (t) => to(t, dRise, v === 2 ? 0.8 : 0, 2); }
  if (ty === 6) { half = (t) => to(t, W, [4.6, 5.4, 4.0][v]); spring = (t) => to(t, dSpring, [3.3, 2.8, 4.2][v]); rise = (t) => to(t, dRise, 0); bottom = [-0.9, -1.15, -0.7][v]; }
  if (ty === 7) { half = (t) => to(t, W, [0.55, 0.7, 0.5][v], 2.2); spring = (t) => to(t, dSpring, [4.6, 3.8, 5.2][v], 2.2); rise = (t) => to(t, dRise, 0, 2.2); if (v === 2) centre = (t) => Math.sin((Math.PI * t) / L) ** 2 * 1.2; }
  if (ty === 8) { centre = (t) => sgn * [3.4, 2.6, 4][v] * Math.sin((Math.PI * t) / L) ** 2; floorFn = (t) => DOOR_FLOOR - [0.75, 0.55, 0.9][v] * mid(t, L, L / 2 - 1); bottom = -1.4; spring = (t) => to(t, dSpring, 2.9); }
  if (ty === 9) { bottom = [-2.4, -2.8, -2.0][v]; half = (t) => to(t, W, [3.6, 4.4, 3.0][v]); spring = (t) => to(t, dSpring, 3.2); rise = (t) => to(t, dRise, v === 1 ? 1.6 : 0.4); }

  const n = Math.max(12, Math.ceil(L / 0.35));
  const P = (t: number, l: number): P2 => [s.x0 + ax * t + tx * l, s.z0 + az * t + tz * l];
  const inv = (x: number, z: number) => { const t = clamp((x - s.x0) * ax + (z - s.z0) * az, 0, L), l = (x - s.x0) * tx + (z - s.z0) * tz; return { t, l }; };
  const roof = (t: number, u: number) => spring(t) + rise(t) * Math.sqrt(Math.max(0, 1 - u * u));
  const uRound = archHole(0, 2, 0, 0).xs;
  k.ambFn = (x, z) => { const { t } = inv(x - k.ox, z - k.oz); const f = t / L, dim = 1 - 0.3 * Math.sin(Math.PI * f); return [0, 1, 2].map((i) => lerp(s.ambA[i], s.ambB[i], f) * dim) as V3; };

  k.surface((u, vv) => {
    const t = u * L, i = vv * (uRound.length - 1), a = Math.min(uRound.length - 2, Math.floor(i)), g = i - a;
    const uu = lerp(uRound[a], uRound[a + 1], g), y = lerp(roof(t, uRound[a]), roof(t, uRound[a + 1]), g);
    const q = P(t, centre(t) + uu * half(t)); return [q[0], y, q[1]];
  }, n, uRound.length - 1, (p) => { const { t, l } = inv(p[0], p[2]); return [-tx * (l - centre(t)) * 0.4, -1, -tz * (l - centre(t)) * 0.4]; });
  for (const side of [-1, 1]) {
    k.surface((u, vv) => { const t = u * L, q = P(t, centre(t) + side * half(t)); return [q[0], lerp(bottom, spring(t), vv), q[1]]; }, n, Math.ceil((4.6 - bottom) / 0.6), (p) => { const { t, l } = inv(p[0], p[2]); return [-tx * (l - centre(t)), 0, -tz * (l - centre(t))]; });
    for (let i = 0; i < n; i++) {
      const t = (i / n) * L, t2 = ((i + 1) / n) * L, a = P(t, centre(t) + side * half(t)), b = P(t2, centre(t2) + side * half(t2));
      k.segs.push({ ax: a[0] + k.ox, az: a[1] + k.oz, bx: b[0] + k.ox, bz: b[1] + k.oz, y0: bottom, y1: spring((t + t2) / 2) });
    }
  }
  const left: P2[] = [], right: P2[] = [];
  for (let i = 0; i <= n; i++) { const t = (i / n) * L; left.push(P(t, centre(t) - half(t))); right.push(P(t, centre(t) + half(t))); }
  const outline = [...left, ...right.reverse()];
  k.ceils.push(k.patch(outline, (x, z) => { const { t, l } = inv(x, z); return roof(t, clamp((l - centre(t)) / half(t), -1, 1)); }));
  k.water(outline, 0);
  if (floorFn) {
    const f = floorFn;
    k.surface((u, vv) => { const t = u * L, q = P(t, centre(t) + (vv * 2 - 1) * half(t)); return [q[0], f(t), q[1]]; }, n, 8, () => [0, 1, 0]);
    k.floors.push(k.patch(outline, (x, z) => f(inv(x, z).t)));
  } else k.floor(outline, bottom);

  const boxT = (t0: number, t1: number, l0: number, l1: number, y0: number, y1: number) => {
    const a = P(t0, l0), b = P(t1, l1);
    k.box(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), y0, y1);
  };
  if (!floorFn && bottom < DOOR_FLOOR - 0.05) {
    const run = 0.6, steps = Math.min(6, Math.ceil((DOOR_FLOOR - bottom) / 0.36));
    for (let i = 0; i < steps; i++) {
      const y = DOOR_FLOOR - ((DOOR_FLOOR - bottom) * i) / steps, a = i === 0 ? 0 : run + (i - 1) * 0.55, b = run + i * 0.55;
      boxT(a, b, -W, W, bottom, y); boxT(L - b, L - a, -W, W, bottom, y);
    }
  }
  if (ty === 1) {
    const top = [0.12, 0.35, 0.12][v], c = 3;
    for (let i = 0; i < c; i++) { const y = lerp(DOOR_FLOOR, top, (i + 1) / c); const a = 1.4 + i * 0.34; boxT(a, a + 0.34, -W, W, bottom, y); boxT(L - a - 0.34, L - a, -W, W, bottom, y); }
    boxT(1.4 + c * 0.34, L - 1.4 - c * 0.34, -W, W, bottom, top);
  }
  if (ty === 5) {
    const c = L / 2, h = half(c), off = sgn * [1.3, 1.9, 0.9][v];
    const a = P(c, -h), b = P(c, h);
    k.thick([a, b], 0.4, bottom, spring(c) + rise(c), [archHole(h + off * (side01(tx, tz) || 1), [1.9, 2.2, 1.7][v], bottom, [1.6, 1.3, 2.0][v])]);
  }
  if (ty === 6) {
    const h = half(L / 2);
    boxT(3.6, L - 3.6 > 4 ? L - 3.6 : 4.4, sgn * (h - [1.6, 2.2, 1.3][v]), sgn * h, bottom, 0.12);
    if (v === 2) for (let t = 4.5; t < L - 4; t += 3) { const q = P(t, -sgn * 1.9); k.cyl(q[0], q[1], 0.28, bottom, 4.2, { top: false }); }
  }
  if (ty === 9) {
    const y = -0.2;
    for (let t = 1.6; t < L - 1; t += 2.4) { const q = P(t, v === 1 ? (t < L / 2 ? -0.8 : 0.8) : 0); if (v < 2) k.cyl(q[0], q[1], 0.16, bottom, y - 0.3, { top: false }); }
    if (v === 0) boxT(0.6, L - 0.6, -0.55, 0.55, y - 0.3, y);
    else if (v === 1) { boxT(0.6, L / 2 + 0.6, -1.3, -0.3, y - 0.3, y); boxT(L / 2 - 0.6, L - 0.6, 0.3, 1.3, y - 0.3, y); boxT(L / 2 - 0.6, L / 2 + 0.6, -0.3, 0.3, y - 0.3, y); }
    else for (let t = 1.2; t < L - 0.8; t += 1.7) { const q = P(t, Math.sin(t) * 0.35); k.cyl(q[0], q[1], 0.6, bottom, y); }
  }
  const every = [6, 7, 9][v];
  for (let t = every * 0.5; t < L; t += every) {
    const q = P(t, centre(t));
    const y = Math.max(0.3, spring(t) + rise(t) - 0.25);
    k.light(q[0], y, q[1], ty === 7 ? 0.95 : 0.5, 2.6, ty === 2 ? [0.7, 1, 0.9] : [1, 0.98, 0.9]);
    if (ty === 7 || (ty === 1 && v === 0) || (ty === 6 && v === 1)) k.glow(1.05, () => k.ghost(() => k.surface((u, vv) => { const tt = t - 0.8 + u * 1.6, c = P(tt, centre(tt) + (vv - 0.5) * 0.3); return [c[0], roof(tt, 0) - 0.012, c[1]]; }, 4, 2, () => [0, -1, 0])));
  }
  if (ty === 4) { const q = P(L / 2, 0); k.light(q[0], -1.4, q[1], 0.8, 2.5, [0.5, 1, 0.85]); }
  void rect;
}
const side01 = (tx: number, tz: number) => Math.sign(tx + tz);
