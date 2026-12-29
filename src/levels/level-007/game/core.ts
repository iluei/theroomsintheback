// @ts-nocheck (came from the old trench build, hence the short untyped names)
// Level 7: Constants, hashing, RNG, the water height function, zones and room mapping.

export const Nn = (r, t, n) => Math.min(n, Math.max(t, r)),
  si = (r, t, n) => {
    const a = Nn((n - r) / (t - r), 0, 1);
    return a * a * (3 - 2 * a);
  };

export function Ms(...r) {
  let t = -1640531527;
  for (let n = 0; n < r.length; n++)
    (t ^= Math.imul((r[n] | 0) + 2135587861 + n * 374761393, 2246822507)),
      (t = Math.imul(t ^ (t >>> 15), 739982445)),
      (t ^= t >>> 13),
      (t = Math.imul(t, 695872825)),
      (t ^= t >>> 16);
  return t >>> 0;
}

export const an = (...r) => Ms(...r) / 4294967296;

export class Ru {
  s;
  constructor(t) {
    this.s = t >>> 0 || 19088743;
  }
  next() {
    this.s = (this.s + 1831565813) >>> 0;
    let t = this.s;
    return (
      (t = Math.imul(t ^ (t >>> 15), t | 1)),
      (t ^= t + Math.imul(t ^ (t >>> 7), t | 61)),
      ((t ^ (t >>> 14)) >>> 0) / 4294967296
    );
  }
  range(t, n) {
    return t + (n - t) * this.next();
  }
  int(t, n) {
    return t + Math.floor(this.next() * (n - t + 1));
  }
  chance(t) {
    return this.next() < t;
  }
  pick(t) {
    return t[Math.floor(this.next() * t.length)];
  }
}

export function seedFromString(r) {
  let t = 2166136261;
  for (let n = 0; n < r.length; n++)
    (t ^= r.charCodeAt(n)), (t = Math.imul(t, 16777619) >>> 0);
  return t >>> 0;
}

export const Es = 4.5,
  dn = {
    W: 4,
    L: 5,
    H: 2.8,
    T: 0.3,
    dx0: 1.5,
    dx1: 2.5,
    dh: 2.1,
    sx0: 1.4,
    sx1: 2.6,
    sh: 2.2,
  },
  ji = { x: -1.05, y: Es + dn.L + dn.T, z: 2 },
  Pu = (r, t, n) => [ji.x + t, ji.y - n, ji.z - r],
  po = { x0: ji.x, x1: ji.x + dn.dh, z0: ji.z - dn.dx1, z1: ji.z - dn.dx0 },
  za = ji.x - 0.2,
  ia = (po.z0 + po.z1) / 2,
  K_ = ["Daylight Zone", "Twilight Zone", "Midnight Zone", "The Abyss"],
  zd = [200, 350, 550],
  Bu = (r) => (r < zd[0] ? 0 : r < zd[1] ? 1 : r < zd[2] ? 2 : 3),
  L3 = 6,
  N3 = [
    [70, 0.55, 0.3, 0.18],
    [42, 0.3, -0.55, 0.14],
    [18, 0.12, 0.9, 0.1],
    [9, 0.05, -0.2, 0.08],
    [4.5, 0.022, 1.5, 0.06],
    [2.4, 0.01, 2.4, 0.04],
  ],
  ys = N3.map(([r, t, n, a]) => {
    const o = (2 * Math.PI) / r;
    return {
      lam: r,
      A: t,
      dx: Math.cos(n),
      dz: Math.sin(n),
      k: o,
      w: Math.sqrt(9.81 * o),
      Q: a / (o * t),
      s: a,
    };
  }),
  Cp = [],
  z3 = (r, t) => {
    let n = 1;
    for (const a of Cp)
      n *=
        1 - a[3] * (1 - si(a[2] * 0.45, a[2], Math.hypot(r - a[0], t - a[1])));
    return (0.5 + 0.9 * si(40, 330, Math.hypot(r, t))) * n;
  };

function Q_(r, t, n, a) {
  const o = z3(r, t);
  let c = 0,
    u = 0,
    f = 0;
  for (const h of ys) {
    const p = h.k * (h.dx * r + h.dz * t) - h.w * n,
      m = Math.cos(p),
      v = h.A * o;
    (c += h.Q * v * h.dx * m),
      (f += h.Q * v * h.dz * m),
      (u += v * Math.sin(p));
  }
  (a.x = c), (a.y = u), (a.z = f);
}

const Ll = { x: 0, y: 0, z: 0 };

export function Oa(r, t, n) {
  let a = r,
    o = t;
  for (let c = 0; c < 4; c++) Q_(a, o, n, Ll), (a = r - Ll.x), (o = t - Ll.z);
  return Q_(a, o, n, Ll), Ll.y;
}

export const Jx = -2400,
  O3 = -640,
  lo = 105,
  J_ = 320,
  lr = 450,
  Il = (r) => Math.max(0, Math.min(1, r));

export function Na(r, t, n) {
  const a = Math.floor(t),
    o = Math.floor(n),
    c = (p) => p * p * (3 - 2 * p),
    u = c(t - a),
    f = c(n - o),
    h = (p, m) => an(r, a + p, o + m);
  return (
    (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - f) +
    (h(0, 1) * (1 - u) + h(1, 1) * u) * f
  );
}

export const $_ = (r, t, n) => 1 - Math.abs(Na(r, t, n) * 2 - 1);

export function tx(r, t) {
  if (t <= r[0][0]) return r[0][1];
  for (let n = 1; n < r.length; n++)
    if (t <= r[n][0])
      return (
        r[n - 1][1] +
        ((r[n][1] - r[n - 1][1]) * (t - r[n - 1][0])) / (r[n][0] - r[n - 1][0])
      );
  return r[r.length - 1][1];
}

export interface HudState {
  stamina: number; sanity: number; torch: number; msg: string; prompt: string;
  items: { id: string; name: string; n: number }[];
  depth: string; zone: string; breath: number; timer: string; warn: string; banner: string; 
  dev: string;
}
export interface EngineCallbacks {
  onHud(h: HudState): void;
  onExit(to: number): void;
  onDeath(why: string): void;
  onLock(locked: boolean): void;
}
export interface EngineOpts { debug?: boolean }
