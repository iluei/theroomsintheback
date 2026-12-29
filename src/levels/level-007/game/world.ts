// @ts-nocheck (came from the old trench build, hence the short untyped names)
// Level 7: World generation: the trench, islands, mountain, pipes, props, items and exits.
import { Matrix4 as Be, Vector3 as $, Quaternion as xi } from "three";
import { $_, Il, J_, Jx, Ms, Na, Nn, Ru, an, dn, lo, lr, si, tx } from "./core";
import { $e } from "./gb";

function P3(r, t, n) {
  const a = t[0],
    o = Math.hypot(a.x, a.z),
    c = a.x / o,
    u = a.z / o,
    f = [
      [150, -360],
      [J_ - 50, -90],
      [J_ + 50, -92],
      [lr - 40, -172],
      [lr + 35, -172],
      [lr + 90, -120],
      [o - 60, -60],
      [o, -9],
    ],
    h = [
      [0, -900],
      [45, -850],
      [80, -640],
      [120, -500],
      [170, -360],
      [250, -90],
      [330, 200],
    ],
    p = [];
  for (let m = 0; m < t.length; m++)
    for (let v = m + 1; v < t.length; v++) {
      const _ = Math.hypot(t[m].x - t[v].x, t[m].z - t[v].z);
      _ < 850 && p.push([t[m], t[v], -45 - Math.max(0, _ - 450) * 0.45]);
    }
  return (m, v) => {
    const _ =
        m +
        (Na(r + 1, m / 90, v / 90) - 0.5) * 44 +
        (Na(r + 2, m / 33, v / 33) - 0.5) * 14,
      y =
        v +
        (Na(r + 3, m / 90, v / 90) - 0.5) * 44 +
        (Na(r + 4, m / 33, v / 33) - 0.5) * 14,
      S = _ * c + y * u,
      b = y * c - _ * u;
    let M = -370 + (Na(r + 5, m / 230, v / 230) - 0.5) * 150;
    for (const [R, T, O] of p) {
      const D = T.x - R.x,
        U = T.z - R.z,
        I = Il(((_ - R.x) * D + (y - R.z) * U) / (D * D + U * U));
      M = Math.max(
        M,
        O -
          Math.sin(I * Math.PI) * 45 -
          Math.max(0, Math.hypot(_ - R.x - D * I, y - R.z - U * I) - 25) * 1.15,
      );
    }
    S > 150 &&
      S <= o &&
      (M = Math.max(M, tx(f, S) - Math.max(0, Math.abs(b) - 35) * 1.2)),
      (M = Math.max(
        M,
        -55 - Math.max(0, Math.hypot(S + 340, b - 60) - 14) * 2.1,
      )),
      t.forEach((R, T) => {
        const O = _ - R.x,
          D = y - R.z,
          U =
            Math.hypot(O, D) -
            R.r * 1.45 -
            (Na(r + 20 + T, Math.atan2(D, O) * 3.2, Math.hypot(O, D) / 160) -
              0.35) *
              45;
        U < 600 &&
          (M = Math.max(
            M,
            -9 -
              (Math.min(Math.max(0, U), 90) * 2.4 + Math.max(0, U - 90) * 0.55),
          ));
      }),
      (M = Math.min(M, tx(h, Math.hypot(S, Math.max(0, Math.abs(b) - 230)))));
    const x = Il((-M - 40) / 120),
      w = M / 38;
    (M +=
      ((Math.floor(w) + Il((w - Math.floor(w) - 0.25) / 0.5)) * 38 - M) *
      0.55 *
      x *
      Il((Na(r + 6, m / 70, v / 70) - 0.2) * 2)),
      (M +=
        ($_(r + 7, m / 48, v / 48) - 0.65) * 30 * x +
        ($_(r + 8, m / 17, v / 17) - 0.65) * 11 * x +
        (Na(r + 9, m / 6, v / 6) - 0.5) * 2.5);
    for (const R of t)
      M = Math.max(
        M,
        -9 - Math.max(0, Math.hypot(m - R.x, v - R.z) - R.r * 1.5) * 2.4,
      );
    return Math.min(n(m, v, M), -9);
  };
}

const ex = new WeakMap();

export function nx(r, t = 0, n = 0) {
  const a = new $e(),
    o = 720,
    c = 9,
    u = Math.round((2 * o) / c) + 1,
    f = new Float32Array(u * u);
  for (let p = 0; p < u; p++)
    for (let m = 0; m < u; m++) {
      const v = t - o + m * c,
        _ = n - o + p * c,
        y = Math.round(v / c) * 100003 + Math.round(_ / c);
      let S = ex.get(r);
      S || ex.set(r, (S = new Map()));
      let b = S.get(y);
      b === void 0 && S.set(y, (b = r(v, _))), (f[p * u + m] = b);
    }
  const h = (p, m) =>
    f[Math.max(0, Math.min(u - 1, m)) * u + Math.max(0, Math.min(u - 1, p))];
  for (let p = 0; p < u; p++)
    for (let m = 0; m < u; m++) {
      const v = h(m - 1, p) - h(m + 1, p),
        _ = 2 * c,
        y = h(m, p - 1) - h(m, p + 1),
        S = Math.hypot(v, _, y),
        b = h(m, p),
        M = _ / S,
        x = Il((M - 0.75) * 4),
        w = 0.8 + 0.4 * an(7, m >> 2, p >> 2);
      if (b < Jx + 150) {
        const R = ((m >> 1) + (p >> 1)) % 2 ? 1 : 0.7;
        a.color(0.3 * R, 0.11 * R, 0.08 * R, 0);
      } else
        a.color(
          (0.25 + 0.17 * x) * w,
          (0.23 + 0.15 * x) * w,
          (0.21 + 0.09 * x) * w,
          0,
        );
      a.vert(t - o + m * c, b, n - o + p * c, v / S, _ / S, y / S);
    }
  for (let p = 0; p < u - 1; p++)
    for (let m = 0; m < u - 1; m++) {
      if (Math.hypot(t - o + (m + 0.5) * c, n - o + (p + 0.5) * c) < 548)
        continue;
      const v = p * u + m;
      a.idx.push(v, v + u, v + 1, v + 1, v + u, v + u + 1);
    }
  return a;
}

export const $x = new Map(),
  Yp = (r) => {
    try {
      return localStorage.getItem(r);
    } catch {
      return $x.get(r) ?? null;
    }
  },
  jp = (r, t) => {
    try {
      localStorage.setItem(r, t);
    } catch {
      $x.set(r, t);
    }
  },
  B3 = () => {
    try {
      return JSON.parse(Yp("bk-items") ?? "{}");
    } catch {
      return {};
    }
  },
  ix = (r) => jp("bk-items", JSON.stringify(r)),
  I3 = (r) => {
    try {
      return JSON.parse(Yp("bk-used:" + r) ?? "null");
    } catch {
      return null;
    }
  },
  ax = (r, t) => jp("bk-used:" + r, JSON.stringify(t)),
  F3 = (r) => Yp("bk-pref:" + r),
  sx = (r, t) => jp("bk-pref:" + r, t),
  Dp = {
    almond: "Almond Water",
    food: "Royal Ration",
    flash: "Flash Device",
    battery: "Battery Pack",
    bandage: "Bandages",
    lockpick: "Lockpick",
    bottle: "Empty Bottle",
  },
  rx = {
    almond: "1",
    food: "2",
    flash: "3",
    battery: "4",
    bandage: "5",
    bottle: "6",
    lockpick: "E",
  },
  Od = (r) => (r === "ration" ? "food" : r);

function H3(r = {}) {
  return new Proxy(B3(), {
    get: (t, n) => Reflect.get(t, Od(n)),
    set: (t, n, a) => ((t[Od(n)] = a), ix(t), !0),
    deleteProperty: (t, n) => (delete t[Od(n)], ix(t), !0),
  });
}

export const G3 = (r) =>
  Object.keys(rx)
    .filter((t) => r[t] > 0)
    .map((t) => ({ id: t, name: `${rx[t]} ${Dp[t]}`, n: r[t] }));

function V3(r) {
  const t = "taken:" + r,
    n = I3(t),
    a = new Set(Array.isArray(n) ? n : []);
  return (
    (a.add = (o) => (Set.prototype.add.call(a, o), ax(t, [...a]), a)),
    (a.delete = (o) => {
      const c = Set.prototype.delete.call(a, o);
      return ax(t, [...a]), c;
    }),
    a
  );
}

const ei = Math.PI * 2;

function Vl(r, t, n, a) {
  const o = Math.floor(t),
    c = Math.floor(n),
    u = Math.floor(a),
    f = (y) => y * y * (3 - 2 * y),
    h = f(t - o),
    p = f(n - c),
    m = f(a - u),
    v = (y, S, b) => an(r, o + y, c + S, u + b),
    _ = (y, S, b) => y + (S - y) * b;
  return _(
    _(_(v(0, 0, 0), v(1, 0, 0), h), _(v(0, 1, 0), v(1, 1, 0), h), p),
    _(_(v(0, 0, 1), v(1, 0, 1), h), _(v(0, 1, 1), v(1, 1, 1), h), p),
    m,
  );
}

function K3(r, t, n, a, o) {
  const c = (f, h) =>
      1 - Math.abs(Vl(r + f, t * h + 9, n / 900, a * h + 9) * 2 - 1),
    u =
      (Vl(r + 41, (t * o) / 22, n / 22, (a * o) / 22) - 0.5) * 9 +
      (Vl(r + 43, (t * o) / 9, n / 9, (a * o) / 9) - 0.5) * 2.5;
  return (
    (c(11, 2.4) - 0.65) * 0.42 + (c(23, 7) - 0.65) * 0.1 + u / Math.max(o, 20)
  );
}

function Q3(r, t, n, a) {
  const o = Math.hypot(t, a) || 1,
    c = t / o,
    u = a / o,
    f = (h, p, m) =>
      1 - Math.abs(Vl(r + h, c * p + 9, n / m, u * p + 9) * 2 - 1);
  return (
    (f(11, 2.2, 140) - 0.65) * 0.5 +
    (f(23, 5.5, 45) - 0.65) * 0.16 +
    (Vl(r + 37, t / 7, n / 6, a / 7) - 0.5) * 0.07
  );
}

class t1 {
  id;
  cx;
  cz;
  nT;
  nR;
  ys;
  R;
  yBot;
  yTop;
  maxR = 0;
  gb;
  spec;
  constructor(t) {
    (this.spec = t),
      (this.id = t.id),
      (this.cx = t.cx),
      (this.cz = t.cz),
      (this.nT = t.nT),
      (this.nR = t.ys.length),
      (this.ys = Float32Array.from(t.ys)),
      (this.R = new Float32Array(this.nR * this.nT)),
      (this.yBot = t.ys[0]),
      (this.yTop = t.ys[this.nR - 1]);
    const n = an(t.seed, 1) * ei,
      a = an(t.seed, 2) * ei,
      o = an(t.seed, 3) * ei;
    for (let c = 0; c < this.nR; c++)
      for (let u = 0; u < this.nT; u++) {
        const f = t.ys[c],
          h = (u / this.nT) * ei;
        let p = 0;
        if (c > 0 && c < this.nR - 1) {
          const m = t.base(f, h);
          if (m > 0.01) {
            const v =
                t.amp *
                (0.5 * Math.sin(3 * h + n + f * 0.011) +
                  0.3 * Math.sin(5 * h + a - f * 0.017) +
                  0.2 * Math.sin(9 * h + o + f * 0.04)),
              _ =
                t.id === "mountain"
                  ? K3(t.seed, Math.cos(h), f, Math.sin(h), m)
                  : /^(isl\d$|mountain)/.test(t.id)
                    ? Q3(t.seed, Math.cos(h) * m, f, Math.sin(h) * m) *
                      (t.id === "isl2" && f > -1 && f < 17
                        ? 0.15
                        : t.id === "mountain" || f > 0
                          ? 1.5
                          : 1)
                    : 0,
              y = /^isl\d$/.test(t.id)
                ? 1 /
                  Math.hypot(
                    Math.cos(h - n),
                    Math.sin(h - n) / (t.id === "isl2" || f < -30 ? 1 : 0.72),
                  )
                : 1;
            p = Math.max(
              0.02,
              m *
                y *
                (1 +
                  (t.id === "mountain" ? 0 : v * 0.5) +
                  _ +
                  (an(t.seed, u, c) - 0.5) * t.rough),
            );
          }
        }
        (this.R[c * this.nT + u] = p), (this.maxR = Math.max(this.maxR, p));
      }
  }
  setCenter(t, n) {
    (this.cx = t), (this.cz = n);
  }
  row(t) {
    if (t <= this.ys[0] || t >= this.ys[this.nR - 1]) return null;
    let n = 0,
      a = this.nR - 1;
    for (; a - n > 1; ) {
      const o = (n + a) >> 1;
      this.ys[o] <= t ? (n = o) : (a = o);
    }
    return [n, (t - this.ys[n]) / (this.ys[n + 1] - this.ys[n])];
  }
  Rat(t, n) {
    const a = this.row(t);
    if (!a) return 0;
    const o = ((((n % ei) + ei) % ei) / ei) * this.nT,
      c = Math.floor(o) % this.nT,
      u = (c + 1) % this.nT,
      f = o - Math.floor(o),
      [h, p] = a,
      m = this.nT,
      v = this.R[h * m + c] * (1 - f) + this.R[h * m + u] * f,
      _ = this.R[(h + 1) * m + c] * (1 - f) + this.R[(h + 1) * m + u] * f;
    return v * (1 - p) + _ * p;
  }
  inside(t, n, a, o = 0) {
    const c = t - this.cx,
      u = a - this.cz;
    return Math.abs(c) > this.maxR + o || Math.abs(u) > this.maxR + o
      ? !1
      : Math.hypot(c, u) < this.Rat(n, Math.atan2(u, c)) + o;
  }
  vx(t, n) {
    const a = ((t % this.nT) / this.nT) * ei,
      o = this.R[n * this.nT + (t % this.nT)];
    return [this.cx + Math.cos(a) * o, this.ys[n], this.cz + Math.sin(a) * o];
  }
  meshY(t, n) {
    const a = t - this.cx,
      o = n - this.cz;
    if (Math.abs(a) > this.maxR + 1 || Math.abs(o) > this.maxR + 1) return null;
    const c = ((Math.atan2(o, a) % ei) + ei) % ei,
      u = Math.floor((c / ei) * this.nT) % this.nT,
      f = (u + 1) % this.nT;
    for (let h = this.nR - 2; h >= 0; h--) {
      const p = this.vx(u, h),
        m = this.vx(f, h),
        v = this.vx(u, h + 1),
        _ = this.vx(f, h + 1);
      let y = null;
      for (const S of [
        [p, v, m],
        [m, v, _],
      ]) {
        const [b, M, x] = S,
          w = (M[2] - x[2]) * (b[0] - x[0]) + (x[0] - M[0]) * (b[2] - x[2]);
        if (Math.abs(w) < 1e-9) continue;
        const R = ((M[2] - x[2]) * (t - x[0]) + (x[0] - M[0]) * (n - x[2])) / w,
          T = ((x[2] - b[2]) * (t - x[0]) + (b[0] - x[0]) * (n - x[2])) / w,
          O = 1 - R - T;
        if (R < -1e-6 || T < -1e-6 || O < -1e-6) continue;
        const D = R * b[1] + T * M[1] + O * x[1];
        (y === null || D > y) && (y = D);
      }
      if (y !== null) return y;
    }
    return null;
  }
  push(t, n, a = 0.6) {
    const o = t.x - this.cx,
      c = t.z - this.cz;
    if (
      Math.abs(o) > this.maxR + n + 1 ||
      Math.abs(c) > this.maxR + n + 1 ||
      t.y < this.yBot - n ||
      t.y > this.yTop + n
    )
      return !1;
    const u = Math.hypot(o, c),
      f = Math.atan2(c, o);
    let h = Math.max(
      this.Rat(t.y, f),
      this.Rat(t.y - n * 0.7, f),
      this.Rat(t.y + n * 0.7, f),
    );
    if (h <= 0 || u >= h + n) return !1;
    const p = this.meshY(t.x, t.z);
    if (p !== null && p + n > t.y && p + n - t.y < a + n)
      return (t.y = p + n), !0;
    const m = h + n,
      v = u > 1e-4 ? m / u : 1;
    return (
      u < 1e-4
        ? (t.x = this.cx + m)
        : ((t.x = this.cx + o * v), (t.z = this.cz + c * v)),
      !0
    );
  }
  build() {
    const t = new $e(),
      n = this.nT,
      a = this.nR,
      o = this.spec,
      c = new Float32Array(n * a * 3);
    for (let f = 0; f < a; f++)
      for (let h = 0; h < n; h++) {
        const p = this.vx(h, f),
          m = (h / n) * ei,
          v = o.color(p[1], m, this.R[f * n + h]);
        t.color(v[0], v[1], v[2], 0), t.vert(p[0], p[1], p[2], 0, 1, 0);
      }
    const u = (f, h, p) => {
      const m = [t.pos[f * 3], t.pos[f * 3 + 1], t.pos[f * 3 + 2]],
        v = [t.pos[h * 3], t.pos[h * 3 + 1], t.pos[h * 3 + 2]],
        _ = [t.pos[p * 3], t.pos[p * 3 + 1], t.pos[p * 3 + 2]],
        y = v[0] - m[0],
        S = v[1] - m[1],
        b = v[2] - m[2],
        M = _[0] - m[0],
        x = _[1] - m[1],
        w = _[2] - m[2],
        R = S * w - b * x,
        T = b * M - y * w,
        O = y * x - S * M;
      if (!(R * R + T * T + O * O < 1e-14)) {
        for (const D of [f, h, p])
          (c[D * 3] += R), (c[D * 3 + 1] += T), (c[D * 3 + 2] += O);
        t.idx.push(f, h, p);
      }
    };
    for (let f = 0; f < a - 1; f++)
      for (let h = 0; h < n; h++) {
        const p = (h + 1) % n,
          m = f * n + h,
          v = f * n + p,
          _ = (f + 1) * n + h,
          y = (f + 1) * n + p;
        u(m, _, v), u(v, _, y);
      }
    for (let f = 0; f < n * a; f++) {
      const h = Math.hypot(c[f * 3], c[f * 3 + 1], c[f * 3 + 2]) || 1;
      (t.nor[f * 3] = c[f * 3] / h),
        (t.nor[f * 3 + 1] = c[f * 3 + 1] / h),
        (t.nor[f * 3 + 2] = c[f * 3 + 2] / h);
    }
    return (this.gb = t), t;
  }
}

function J3(r, t, n) {
  const a = [r, t],
    o = n.above ?? 0;
  if (t > 0 && o > 0)
    for (let h = 1; h < o; h++) a.push(t * Math.sin((h / o) * Math.PI * 0.5));
  a.push(0);
  const c = Math.min(0, t);
  for (
    let h = c;
    h > r;
    h -= h > -40 ? (n.stepShallow ?? 3) : (n.stepDeep ?? 14)
  )
    a.push(h);
  for (const h of n.near ?? [])
    for (const p of [0.4, 0, -0.5, -1.4, -3, -6]) a.push(h + p);
  const u = a.filter((h) => h >= r && h <= t).sort((h, p) => h - p),
    f = [];
  for (const h of u) (!f.length || h - f[f.length - 1] > 0.12) && f.push(h);
  return (f[0] = r), (f[f.length - 1] = t), f;
}

const hr = [0.8, 0.77, 0.66],
  Zp = [0.62, 0.6, 0.52],
  lx = [0.42, 0.2, 0.1],
  cx = [0.3, 0.17, 0.12],
  $3 = (r, t, n, a, o = 0) => {
    const c = [];
    for (let u = 0; u <= a; u++) {
      const f = t + ((n - t) * u) / a;
      c.push([
        Math.cos(f) * r * 0.45 + o * Math.sin(f) * r,
        Math.sin(f) * r,
        Math.cos(f) * r * 0 + 0,
      ]);
    }
    return c;
  };

function tA(r) {
  const t = r.bounds(),
    n = -t.min[1];
  for (let a = 0; a < r.n; a++) r.pos[a * 3 + 1] += n;
  return r;
}

function Fl(r, t, n, a) {
  r.cyl(t, n, a, a, 6, !0),
    r.sphere(t, a * 1.7, a * 1.7, a * 1.7, 6),
    r.sphere(n, a * 1.7, a * 1.7, a * 1.7, 6);
}

function e1(r, t, n) {
  r.color(...hr, 0.08),
    r.sphere(t, 0.1 * n, 0.11 * n, 0.09 * n, 10),
    r.color(0.05, 0.05, 0.05),
    r.sphere(
      [t[0] + 0.07 * n, t[1] + 0.02 * n, t[2] + 0.04 * n],
      0.03 * n,
      0.03 * n,
      0.03 * n,
      6,
    ),
    r.sphere(
      [t[0] + 0.07 * n, t[1] + 0.02 * n, t[2] - 0.04 * n],
      0.03 * n,
      0.03 * n,
      0.03 * n,
      6,
    ),
    r.color(...Zp, 0.08),
    r.box(
      t[0] + 0.02 * n,
      t[1] - 0.14 * n,
      t[2] - 0.08 * n,
      t[0] + 0.3 * n,
      t[1] - 0.09 * n,
      t[2] + 0.08 * n,
    ),
    r.color(0.9, 0.88, 0.8);
  for (let a = 0; a < 6; a++)
    for (const o of [-0.075, 0.075]) {
      const c = t[0] + (0.06 + a * 0.04) * n;
      r.cyl(
        [c, t[1] - 0.09 * n, t[2] + o * n],
        [c, t[1] - 0.01 * n, t[2] + o * n],
        0.01 * n,
        0.001,
        4,
        !1,
      );
    }
  r.color(...hr, 0.08),
    r.box(
      t[0] + 0.02 * n,
      t[1] - 0.06 * n,
      t[2] - 0.08 * n,
      t[0] + 0.3 * n,
      t[1] - 0.04 * n,
      t[2] + 0.08 * n,
    );
}

function ux(r, t, n) {
  const a = 0.08 * t;
  r.color(...hr, 0.08);
  for (let o = 0; o < 9; o++)
    r.sphere(
      [-0.05 * t - o * 0.045 * t, a, 0],
      0.03 * t,
      0.025 * t,
      0.03 * t,
      6,
    );
  for (let o = 0; o < 5; o++)
    for (const c of [-1, 1]) {
      const u = -0.12 * t - o * 0.05 * t;
      r.tube(
        [
          [u, a, c * 0.03 * t],
          [u, a + 0.09 * t, c * 0.11 * t],
          [u, a + 0.03 * t, c * 0.19 * t],
        ],
        0.011 * t,
        0.008 * t,
        5,
        !0,
      );
    }
  e1(r, [0.08 * t, a + 0.02 * t, 0], t);
  for (const o of [-1, 1]) {
    Fl(r, [-0.12 * t, a, o * 0.2 * t], [-0.15 * t, a, o * 0.5 * t], 0.014 * t),
      n || Fl(r, [-0.15 * t, a, o * 0.5 * t], [0, a, o * 0.72 * t], 0.012 * t),
      Fl(
        r,
        [-0.55 * t, a, o * 0.06 * t],
        [-0.95 * t, a, o * 0.12 * t],
        0.02 * t,
      ),
      Fl(
        r,
        [-0.95 * t, a, o * 0.12 * t],
        [-1.35 * t, a, o * 0.1 * t],
        0.017 * t,
      ),
      r.color(...Zp, 0.1);
    const c = -1.35 * t;
    r.quad(
      [c, a * 0.5, o * 0.1 * t],
      [c - 0.32 * t, a * 0.5, o * 0.28 * t],
      [c - 0.34 * t, a * 0.5, o * 0.02 * t],
      [c, a * 0.5, o * 0.04 * t],
    ),
      r.quad(
        [c, a * 0.5 + 0.004, o * 0.04 * t],
        [c - 0.34 * t, a * 0.5 + 0.004, o * 0.02 * t],
        [c - 0.32 * t, a * 0.5 + 0.004, o * 0.28 * t],
        [c, a * 0.5 + 0.004, o * 0.1 * t],
      ),
      r.color(...hr, 0.08);
  }
  r.box(-0.52 * t, a - 0.025 * t, -0.09 * t, -0.6 * t, a + 0.025 * t, 0.09 * t);
}

function eA(r, t) {
  r.color(...hr, 0.08);
  const n = 0.15 * t;
  for (let a = 0; a < 22; a++) {
    const o = -a * 0.1 * t,
      c = Math.sin((a / 22) * Math.PI) * 0.35 * t + 0.04 * t;
    if (
      (r.sphere([o, n, 0], 0.035 * t, 0.03 * t, 0.035 * t, 6), a > 1 && a < 19)
    )
      for (const u of [-1, 1])
        r.tube(
          [
            [o, n, 0],
            [o, n - c * 0.4, u * c * 0.5],
            [o - 0.02 * t, n * 0.5, u * c],
          ],
          0.012 * t,
          0.007 * t,
          5,
          !0,
        );
    r.tube(
      [
        [o, n, 0],
        [o, n + 0.1 * t + c * 0.3, 0],
      ],
      0.01 * t,
      0.005 * t,
      5,
      !0,
    );
  }
  r.color(...Zp, 0.1),
    r.box(0, n - 0.1 * t, -0.12 * t, 0.4 * t, n + 0.1 * t, 0.12 * t),
    r.color(0.9, 0.88, 0.8);
  for (let a = 0; a < 6; a++)
    for (const o of [-1, 1])
      r.cyl(
        [0.4 * t, n - 0.08 * t + a * 0.025 * t, o * 0.06 * t],
        [0.5 * t, n - 0.08 * t + a * 0.025 * t, o * 0.06 * t],
        0.012 * t,
        0.001,
        4,
        !1,
      );
  r.color(...hr, 0.1),
    r.quad(
      [-2.2 * t, n, 0],
      [-2.55 * t, n + 0.3 * t, 0],
      [-2.55 * t, n - 0.1 * t, 0],
      [-2.2 * t, n - 0.05 * t, 0],
    );
}

export function nA(r) {
  const t = new $e();
  switch ((t.color(...hr, 0.1), r)) {
    case "bone":
      Fl(t, [-0.3, 0.03, 0], [0.3, 0.03, 0.02], 0.022);
      break;
    case "rib":
      t.tube(
        $3(0.5, 0.1, 2.9, 10).map((n) => [n[0], n[1] * 0.5, n[2]]),
        0.02,
        0.008,
        5,
        !0,
      );
      break;
    case "skull":
      e1(t, [0, 0.1, 0], 1.4);
      break;
    case "human":
      ux(t, 1, 0);
      break;
    case "human2":
      ux(t, 1.15, 1);
      break;
    case "fish":
      eA(t, 1);
      break;
    case "spine":
      for (let n = 0; n < 16; n++)
        t.sphere(
          [
            -0.3 + n * 0.12,
            0.06 + Math.sin(n * 0.4) * 0.03,
            Math.sin(n * 0.3) * 0.08,
          ],
          0.06,
          0.045,
          0.06,
          6,
        );
      break;
    case "chain":
      for (let n = 0; n < 10; n++)
        t.sphere([n * 0.09, 0.03, Math.sin(n) * 0.05], 0.03, 0.02, 0.03, 5);
      break;
    case "plate":
      t.color(...lx, 0.25),
        t.box(-0.45, 0, -0.3, 0.45, 0.025, 0.3),
        t.color(...cx, 0.2),
        t.box(-0.1, 0.025, -0.1, 0.2, 0.05, 0.1);
      break;
    case "beam":
      t.color(...cx, 0.25),
        t.box(-0.7, 0, -0.05, 0.7, 0.04, 0.05),
        t.box(-0.7, 0.04, -0.012, 0.7, 0.14, 0.012),
        t.box(-0.7, 0.14, -0.05, 0.7, 0.18, 0.05);
      break;
    case "barrel":
      t.color(...lx, 0.25),
        t.cyl([0, 0.35, 0], [0, 0, 0], 0.22, 0.22, 10, !0),
        t.color(0.25, 0.14, 0.1),
        t.cyl([0, 0.2, 0], [0, 0.22, 0], 0.235, 0.235, 10, !1);
      break;
    case "giant": {
      t.color(0.62, 0.6, 0.54, 0.06);
      const n = [];
      for (let a = 0; a <= 18; a++) {
        const o = (a / 18) * Math.PI * 0.98 + 0.03;
        n.push([Math.cos(o) * 6 + 6, Math.sin(o) * 10, Math.sin(o * 3) * 0.6]);
      }
      t.tube(n, 0.55, 0.12, 8, !0);
      break;
    }
  }
  return tA(t);
}

export const iA = [
    "bone",
    "rib",
    "skull",
    "human",
    "human2",
    "fish",
    "plate",
    "beam",
    "barrel",
    "giant",
    "spine",
    "chain",
  ],
  ur = (r) => r * r * (3 - 2 * r);

function fr(r, t, n) {
  const a = Math.floor(r),
    o = Math.floor(t),
    c = Math.floor(n),
    u = ur(r - a),
    f = ur(t - o),
    h = ur(n - c),
    p = (v, _, y) => v + (_ - v) * y,
    m = (v, _, y) => an(911, a + v, o + _, c + y);
  return p(
    p(p(m(0, 0, 0), m(1, 0, 0), u), p(m(0, 1, 0), m(1, 1, 0), u), f),
    p(p(m(0, 0, 1), m(1, 0, 1), u), p(m(0, 1, 1), m(1, 1, 1), u), f),
    h,
  );
}

const aA = [
    [588, 10],
    [613, 40],
    [628, 45],
    [634, 110],
    [634, 182],
    [627, 212],
    [634, 240],
    [653, 272],
    [654, 405],
    [680, 435],
    [694, 465],
    [698, 495],
    [710, 520],
    [713, 582],
    [690, 601],
    [662, 598],
    [659, 665],
    [660, 730],
    [650, 755],
    [620, 787],
    [623, 825],
    [558, 829],
    [553, 812],
    [534, 808],
    [524, 772],
    [478, 768],
    [470, 745],
    [438, 722],
    [438, 705],
    [456, 672],
    [438, 648],
    [431, 608],
    [437, 587],
    [420, 560],
    [422, 525],
    [442, 488],
    [436, 456],
    [432, 437],
    [440, 415],
    [436, 388],
    [470, 358],
    [498, 335],
    [514, 285],
    [515, 252],
    [523, 240],
    [511, 210],
    [521, 185],
    [515, 160],
    [516, 125],
    [555, 70],
    [566, 32],
  ],
  Cu = aA.map(([r, t]) => [(r - 548) * 0.1, (640 - t) * 0.1]);

function sA(r, t) {
  let n = 1e9,
    a = !1;
  for (let o = 0, c = Cu.length - 1; o < Cu.length; c = o++) {
    const [u, f] = Cu[o],
      [h, p] = Cu[c],
      m = h - u,
      v = p - f,
      _ = Math.max(
        0,
        Math.min(1, ((r - u) * m + (t - f) * v) / (m * m + v * v || 1)),
      );
    (n = Math.min(n, Math.hypot(r - u - m * _, t - f - v * _))),
      f > t != p > t && r < (m * (t - f)) / v + u && (a = !a);
  }
  return a ? -n : n;
}

const Pd = (r, t) => ur(Math.max(0, Math.min(1, (t - r) / 7)));

function Up(r, t, n, a) {
  const o =
      1 -
      0.18 * Pd(9, n) -
      0.12 * Pd(26, n) -
      0.08 * Pd(46, n) +
      0.75 * ur(Math.max(0, Math.min(1, (n - 70) / 60))),
    c =
      (fr(r / 7, t / 9, n / 7) - 0.5) * 3 +
      (fr(r / 2.8, t / 3.5, n / 2.8) - 0.5) * 1.1,
    u = sA(r / o, t / o) * o,
    f =
      Math.hypot(r, t) -
      11.5 -
      10 * ur(Math.max(0, Math.min(1, (n - 75) / 55))) -
      1.8 * Math.sin(n / 4.5);
  return Math.max(Math.min(u + c, f + c * 0.3), n - a);
}

function n1(r, t, n, a, o) {
  const c = Math.max(
    0,
    Math.min(1, (44 - Math.abs(a)) / 16, (o + 26) / 8, (90 - o) / 12),
  );
  return (
    c &&
    ((1 - Math.abs(fr(r / 13, t / 27, n / 13) * 2 - 1) - 0.6) * 7 +
      (fr(r / 8, t / 3.5, n / 8) - 0.5) * 2.6 +
      (fr(r / 3, t / 3, n / 3) - 0.5) * 1.2) *
      c
  );
}

function rA(r, t, n, a, o) {
  const c = n - r.sx,
    u = o - r.sz,
    f = c * r.dx + u * r.dz,
    h = u * r.dx - c * r.dz,
    p = a - r.sy;
  if (f < -10 || f > r.len + 3 || Math.abs(h) > 40 || p < -24 || p > 90)
    return null;
  const m = t(n, o),
    v = Math.hypot(
      1,
      (t(n + 1, o) - t(n - 1, o)) / 2,
      (t(n, o + 1) - t(n, o - 1)) / 2,
    );
  return Math.min((m - a) / v + n1(n, a, o, h, p), Up(h, p, f, r.len));
}

function oA(r, t, n, a) {
  const o = a ? 2.6 : 1.7,
    c = -14,
    u = -52,
    f = -30,
    h = t.len + 6,
    p = Math.ceil((h - c) / o) + 1,
    m = Math.ceil(104 / o) + 1,
    v = Math.ceil(128 / o) + 1,
    _ = (O, D) => t.sx + t.dx * O - t.dz * D,
    y = (O, D) => t.sz + t.dz * O + t.dx * D,
    S = new Float32Array(p * m),
    b = new Float32Array(p * m);
  for (let O = 0; O < p; O++)
    for (let D = 0; D < m; D++) {
      const U = _(c + O * o, u + D * o),
        I = y(c + O * o, u + D * o);
      (S[O * m + D] = n(U, I)),
        (b[O * m + D] =
          1 /
          Math.hypot(
            1,
            n(U + 1, I) - n(U - 1, I) ? (n(U + 1, I) - n(U - 1, I)) / 2 : 0,
            (n(U, I + 1) - n(U, I - 1)) / 2,
          ));
    }
  const M = (O, D, U) => (O * m + D) * v + U,
    x = new Float32Array(p * m * v);
  for (let O = 0; O < p; O++)
    for (let D = 0; D < m; D++)
      for (let U = 0; U < v; U++) {
        const I = f + U * o,
          C = c + O * o,
          A = u + D * o,
          F = t.sy + I,
          j = _(C, A),
          W = y(C, A);
        x[M(O, D, U)] = Math.min(
          (S[O * m + D] - F) * b[O * m + D] + n1(j, F, W, A, I),
          Up(A, I, C, t.len),
        );
      }
  const w = new Int32Array(p * m * v).fill(-1);
  for (let O = 0; O < p - 1; O++)
    for (let D = 0; D < m - 1; D++)
      for (let U = 0; U < v - 1; U++) {
        let I = 0,
          C = 0,
          A = 0,
          F = 0;
        for (let ht = 0; ht < 8; ht++)
          for (const At of [1, 2, 4]) {
            if (ht & At) continue;
            const Rt = ht | At,
              ae = x[M(O + (ht & 1), D + ((ht >> 1) & 1), U + (ht >> 2))],
              Yt = x[M(O + (Rt & 1), D + ((Rt >> 1) & 1), U + (Rt >> 2))];
            if (ae > 0 == Yt > 0) continue;
            const fe = ae / (ae - Yt);
            (C += (ht & 1) + ((Rt & 1) - (ht & 1)) * fe),
              (A += ((ht >> 1) & 1) + (((Rt >> 1) & 1) - ((ht >> 1) & 1)) * fe),
              (F += (ht >> 2) + ((Rt >> 2) - (ht >> 2)) * fe),
              I++;
          }
        if (!I) continue;
        const j = c + (O + C / I) * o,
          W = u + (D + A / I) * o,
          q = f + (U + F / I) * o,
          et = _(j, W),
          P = t.sy + q,
          V = y(j, W),
          k = (ht, At, Rt) => x[M(O + ht, D + At, U + Rt)];
        let dt = 0,
          mt = 0,
          H = 0;
        for (const ht of [0, 1])
          for (const At of [0, 1])
            (dt += k(1, ht, At) - k(0, ht, At)),
              (mt += k(ht, 1, At) - k(ht, 0, At)),
              (H += k(ht, At, 1) - k(ht, At, 0));
        const nt = Math.hypot(dt, mt, H) || 1,
          xt = -(t.dx * dt - t.dz * mt) / nt,
          Y = -(t.dz * dt + t.dx * mt) / nt,
          vt =
            (0.75 + 0.5 * fr(et / 6, V / 6, 5)) *
            (0.85 + 0.3 * fr(P * 0.9, (et + V) / 30, 9)) *
            (1 -
              0.88 *
                ur(Math.max(0, Math.min(1, (j - 8) / 70))) *
                (Up(W, q, j, t.len) < 2.5 ? 1 : 0)) *
            0.5;
        r.color(0.27 * vt, 0.245 * vt, 0.22 * vt, 0),
          (w[M(O, D, U)] = r.vert(et, P, V, xt, -H / nt, Y));
      }
  const R = (O, D, U) => {
      const I = r.pos,
        C = r.nor,
        A = [0, 1, 2].map((W) => I[D * 3 + W] - I[O * 3 + W]),
        F = [0, 1, 2].map((W) => I[U * 3 + W] - I[O * 3 + W]);
      (A[1] * F[2] - A[2] * F[1]) * C[O * 3] +
        (A[2] * F[0] - A[0] * F[2]) * C[O * 3 + 1] +
        (A[0] * F[1] - A[1] * F[0]) * C[O * 3 + 2] >=
      0
        ? r.idx.push(O, D, U)
        : r.idx.push(O, U, D);
    },
    T = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
  for (let O = 1; O < p - 1; O++)
    for (let D = 1; D < m - 1; D++)
      for (let U = 1; U < v - 1; U++)
        for (let I = 0; I < 3; I++) {
          const [C, A, F] = T[I];
          if (x[M(O, D, U)] > 0 == x[M(O + C, D + A, U + F)] > 0) continue;
          const [j, W] = [T[(I + 1) % 3], T[(I + 2) % 3]],
            q = (dt, mt) =>
              w[
                M(
                  O - j[0] * dt - W[0] * mt,
                  D - j[1] * dt - W[1] * mt,
                  U - j[2] * dt - W[2] * mt,
                )
              ],
            et = q(0, 0),
            P = q(1, 0),
            V = q(1, 1),
            k = q(0, 1);
          et < 0 || P < 0 || V < 0 || k < 0 || (R(et, P, V), R(et, V, k));
        }
}

const Ts = (r) => {
  const t = Math.max(0, Math.min(1, r));
  return t * t * (3 - 2 * t);
};

function Wi(r, t, n) {
  const a = Math.floor(t),
    o = Math.floor(n),
    c = Ts(t - a),
    u = Ts(n - o),
    f = (h, p) => an(r, a + h, o + p);
  return (
    (f(0, 0) * (1 - c) + f(1, 0) * c) * (1 - u) +
    (f(0, 1) * (1 - c) + f(1, 1) * c) * u
  );
}

function lA(r, t, n) {
  const a = (h) => an(r, h),
    o = a(1) * 6.283,
    c = Math.cos(o),
    u = Math.sin(o),
    f = [[0, 0, 0.75, 0.42, 1, 0.35, 0]];
  for (let h = 0; h < 6; h++)
    f.push([
      (a(10 + h) - 0.5) * 1.5,
      (a(20 + h) - 0.5) * 0.8,
      0.18 + a(30 + h) * 0.35,
      0.1 + a(40 + h) * 0.18,
      0.3 + a(50 + h) * 0.6,
      (a(60 + h) - 0.3) * 0.9,
      (a(70 + h) - 0.5) * 0.8,
    ]);
  return (h, p) => {
    const m = h + (Wi(r + 1, h / 9, p / 9) - 0.5) * 6,
      v = p + (Wi(r + 2, h / 9, p / 9) - 0.5) * 6,
      _ = (m * c + v * u) / t,
      y = (-m * u + v * c) / t;
    let S =
      -8 +
      9.2 *
        Ts(
          (1.12 -
            Math.hypot(_, y * 1.5) -
            (Wi(r + 3, h / 7, p / 7) - 0.5) * 0.35) /
            0.3,
        );
    for (const [b, M, x, w, R, T, O] of f) {
      const D = Math.cos(O),
        U = Math.sin(O),
        I = ((_ - b) * D + (y - M) * U) / x,
        C = (-(_ - b) * U + (y - M) * D) / w,
        A = 1 - Math.max(Math.abs(I) ** 1.6, C > 0 ? C * 0.7 : -C * 1.25);
      if (A <= -0.3) continue;
      const F = n * R * (1 - T * C * 0.5 + 0.22 * I * (a(5) - 0.5) * 2);
      S = Math.max(
        S,
        -8 +
          (F + 8) *
            Ts((A + 0.2) / 0.92) *
            (0.93 + 0.14 * Wi(r + 8, h / 4.5, p / 4.5)),
      );
    }
    if (S > -2) {
      const M = (S + _ * t * 0.22) / 2.1,
        x =
          (Math.floor(M) + Ts((M - Math.floor(M) - 0.3) / 0.45)) * 2.1 -
          _ * t * 0.22;
      S += (x - S) * 0.65;
      const w = (T, O) =>
          Math.max(
            0,
            1 - (Math.abs(((((T / O) % 1) + 1) % 1) - 0.5) * O) / 0.7,
          ),
        R = Wi(r + 4, h / 11, p / 11);
      (S -=
        (w(_ * t + Wi(r + 5, h / 5, p / 5) * 3, 9) * 2.6 +
          w(y * t * 0.8 + _ * t * 0.5, 14) * 1.8) *
        Ts((R - 0.3) * 3)),
        (S +=
          (Wi(r + 6, h / 3.2, p / 3.2) - 0.5) * 0.9 +
          (Wi(r + 7, h / 1.3, p / 1.3) - 0.5) * 0.3);
    }
    return S;
  };
}

class i1 extends t1 {
  rx = 1;
  rz = 0;
  grid = null;
  skirt = !0;
  H;
  half;
  cell;
  constructor(t, n, a, o) {
    super({ ...t, ys: [-8, a], nT: 8, base: () => 0 });
    const c = lA(t.seed, n, a);
    (this.H = (u, f) => c(u - this.cx, f - this.cz)),
      (this.cell = o ? 1.2 : 0.8),
      (this.half = n * 1.35),
      (this.maxR = this.half),
      (this.yBot = -8),
      (this.yTop = a * 1.35);
  }
  Rat(t, n) {
    if (t < this.yBot || t > this.yTop) return 0;
    for (let a = this.half; a > 0; a -= 0.75)
      if (this.H(this.cx + Math.cos(n) * a, this.cz + Math.sin(n) * a) >= t)
        return a;
    return 0;
  }
  inside(t, n, a, o = 0) {
    const c = this.meshY(t, a);
    return c !== null && n > this.yBot - o && n < c + o;
  }
  meshY(t, n) {
    const a = this.grid;
    if (!a) {
      if (
        Math.abs(t - this.cx) > this.half ||
        Math.abs(n - this.cz) > this.half
      )
        return null;
      const b = this.H(t, n);
      return b > this.yBot + 0.05 ? b : null;
    }
    const o = t - this.cx,
      c = n - this.cz,
      u = (o * this.rx + c * this.rz - a.x0) / a.step,
      f = (c * this.rx - o * this.rz - a.z0) / a.step,
      h = Math.floor(u),
      p = Math.floor(f);
    if (h < 0 || p < 0 || h >= a.n - 1 || p >= a.n - 1) return null;
    const m = u - h,
      v = f - p,
      _ = p * a.n + h,
      y = a.y,
      S =
        m + v <= 1
          ? y[_] + (y[_ + 1] - y[_]) * m + (y[_ + a.n] - y[_]) * v
          : y[_ + a.n + 1] +
            (y[_ + a.n] - y[_ + a.n + 1]) * (1 - m) +
            (y[_ + 1] - y[_ + a.n + 1]) * (1 - v);
    return S > this.yBot + 0.05 ? S : null;
  }
  push(t, n) {
    if (t.y < this.yBot - n) return !1;
    const a = this.meshY(t.x, t.z);
    return a === null || t.y - n >= a ? !1 : ((t.y = a + n + 0.001), !0);
  }
  build() {
    const t = new $e(),
      n = this.cell,
      a = Math.ceil((2 * this.half) / n) + 1,
      o = (2 * this.half) / (a - 1),
      c = (p) => -this.half + p * o,
      u = new Float32Array(a * a);
    this.grid = { n: a, step: o, x0: -this.half, z0: -this.half, y: u };
    for (let p = 0; p < a; p++)
      for (let m = 0; m < a; m++) {
        const v = this.cx + c(m) * this.rx - c(p) * this.rz,
          _ = this.cz + c(m) * this.rz + c(p) * this.rx,
          y =
            this.skirt && (m === 0 || p === 0 || m === a - 1 || p === a - 1)
              ? this.yBot
              : this.H(v, _),
          S = this.skirt && y < this.yBot + 0.3 ? this.yBot - 8 : y,
          b = this.skirt ? 0.5 : 1.2,
          M = (this.H(v + b, _) - this.H(v - b, _)) / (2 * b),
          x = (this.H(v, _ + b) - this.H(v, _ - b)) / (2 * b),
          w = Math.hypot(M, 1, x),
          R =
            (0.75 + 0.5 * Wi(5, v / 6, _ / 6)) *
            (0.85 + 0.3 * Wi(9, S * (this.skirt ? 0.9 : 0.12), (v + _) / 30)),
          T = S < 1.3 ? 0.5 : 1,
          O = Ts((S - 8) / 8) * Ts((Wi(11, v / 4, _ / 4) - 0.6) * 5),
          D = R * T;
        t.color(
          0.27 * D + 0.35 * O,
          0.245 * D + 0.36 * O,
          0.22 * D + 0.35 * O,
          0,
        ),
          (u[p * a + m] = S),
          t.vert(v, S, _, -M / w, 1 / w, -x / w);
      }
    const flat = (i) => this.skirt && u[i] <= this.yBot - 8,
      rim = new Map(),
      face = (i, j, k) => {
        if (flat(i) && flat(j) && flat(k)) return;
        t.idx.push(i, j, k);
        for (const [x, y] of [[i, j], [j, k], [k, i]])
          rim.delete(y + "," + x) || rim.set(x + "," + y, [x, y]);
      };
    for (let p = 0; p < a - 1; p++)
      for (let m = 0; m < a - 1; m++) {
        const v = p * a + m;
        face(v, v + a, v + 1), face(v + 1, v + a, v + a + 1);
      }
    const f = t.vert(this.cx, this.yBot - 8, this.cz, 0, -1, 0);
    return (
      rim.forEach(([x, y]) => t.idx.push(y, x, f)),
      (this.gb = t),
      t
    );
  }
}

const Lp = (r) => r * r * (3 - 2 * r);

function Nl(r, t, n) {
  const a = Math.floor(t),
    o = Math.floor(n),
    c = Lp(t - a),
    u = Lp(n - o),
    f = (h, p) => an(r, a + h, o + p);
  return (
    (f(0, 0) * (1 - c) + f(1, 0) * c) * (1 - u) +
    (f(0, 1) * (1 - c) + f(1, 1) * c) * u
  );
}

function cA(r, t, n, a) {
  const o = t - r.sx,
    c = n - r.sz,
    u = o * r.dx + c * r.dz,
    f = c * r.dx - o * r.dz,
    h = Math.abs(f);
  if (u < -215 || u > 190 || h > 170) return a;
  const p = (x, w, R) => Lp(Math.max(0, Math.min(1, (R - x) / (w - x)))),
    m = (Nl(31, t / 23, n / 23) - 0.5) * 9 + (Nl(32, t / 8, n / 8) - 0.5) * 3,
    v = u - Math.max(0, h - 18) * 0.22 + m * 0.25,
    _ = r.sy - 16 + Math.min((v + 5) * 4, 104 + (v - 21) * 1.7) + m,
    y = p(170, 30, h) * p(190, 90, u);
  let S = a + (Math.max(a, _) - a) * y;
  const b = y * p(-90, -40, u);
  S +=
    ((1 - Math.abs(Nl(34, t / 19, n / 19) * 2 - 1) - 0.62) * 16 +
      (Nl(35, t / 8, n / 8) - 0.5) * 7) *
    b;
  const M = p(40, 22, h) * p(-55, -35, u) * p(0, -6, u);
  return (
    (S +=
      (Math.min(
        S,
        r.sy - 17 + Math.min(0, u + 6) * 1.5 + (Nl(36, t / 9, n / 9) - 0.5) * 6,
      ) -
        S) *
      M),
    S
  );
}

class uA extends i1 {
  constructor(t, n, a, o, c) {
    super(t, 100, 10, a),
      (this.skirt = !1),
      (this.rx = o),
      (this.rz = c),
      (this.H = n),
      (this.half = 560),
      (this.maxR = 560),
      (this.yBot = -1500),
      (this.yTop = -8),
      (this.cell = a ? 5.5 : 3.5);
  }
  openMouth(t) {
    const n = this.gb.pos,
      a = this.gb.idx,
      o = [];
    for (let c = 0; c < a.length; c += 3)
      [0, 1, 2].every((f) => {
        const h = a[c + f] * 3,
          p = n[h] - t.sx,
          m = n[h + 2] - t.sz,
          v = p * t.dx + m * t.dz,
          _ = m * t.dx - p * t.dz,
          y = n[h + 1] - t.sy;
        return v > -10 && v < 70 && Math.abs(_) < 47 && y > -22 && y < 94;
      }) ||
        [0, 1, 2].some((f) => {
          const h = a[c + f] * 3,
            p = n[h] - t.sx,
            m = n[h + 2] - t.sz,
            v = p * t.dx + m * t.dz,
            _ = m * t.dx - p * t.dz,
            y = n[h + 1] - t.sy;
          return v > -4 && v < 60 && Math.abs(_) < 32 && y > -12 && y < 55;
        }) ||
        o.push(a[c], a[c + 1], a[c + 2]);
    a.length = 0;
    for (const c of o) a.push(c);
  }
}

const pn = Math.PI * 2,
  fx = -150;

class fA {
  height = () => Jx;
  bodies = [];
  islands = [];
  mountain;
  plinth;
  pillars = [];
  pipes = [];
  pipeGB = new $e();
  sites = [];
  items = [];
  notes = [];
  exits = [];
  cultists = [];
  cave;
  placed = [];
  doorPos = [0, 0, 0];
  plinthC = [0, 0];
  fortCenter = [0, 0];
  chunks = new Map();
  doorGB = new $e();
  lowDetail = !1;
  seed = 0;
  coves = [];
  bodyById = new Map();
  ground(t, n, a) {
    let o = null;
    for (const c of a ?? this.bodies) {
      if (c.yTop < -400) continue;
      const u = c.meshY(t, n);
      u !== null && (o === null || u > o) && (o = u);
    }
    return o;
  }
  solidAny(t, n, a, o, c = 0) {
    for (const u of this.bodies)
      if (u.id !== o && u.inside(t, n, a, c)) return !0;
    return !1;
  }
  resolve(t, n) {
    let a = !1;
    const o = this.cave,
      c = (f, h, p) => rA(o, this.height, f, h, p),
      u = c(t.x, t.y, t.z) !== null;
    if (u)
      for (let f = 0; f < 4; f++) {
        const h = c(t.x, t.y, t.z);
        if (h === null || h <= -n) break;
        const p = 0.3,
          m = (M, x, w) =>
            (c(t.x + M, t.y + x, t.z + w) ?? h) -
            (c(t.x - M, t.y - x, t.z - w) ?? h),
          v = m(p, 0, 0),
          _ = m(0, p, 0),
          y = m(0, 0, p),
          S = Math.hypot(v, _, y);
        if (S < 1e-6) break;
        const b = Math.min(h + n, 2) / S;
        (t.x -= v * b), (t.y -= _ * b), (t.z -= y * b), (a = !0);
      }
    else {
      const f = this.height(t.x, t.z) + n;
      t.y < f && ((t.y = f), (a = !0));
    }
    for (const f of this.bodies)
      if (!(f === this.mountain && u))
        for (let h = 0; h < 4 && f.push(t, n); h++) a = !0;
    for (const f of this.pipes) {
      const h = f.b[0] - f.a[0],
        p = f.b[1] - f.a[1],
        m = f.b[2] - f.a[2],
        v = h * h + p * p + m * m;
      let _ =
        ((t.x - f.a[0]) * h + (t.y - f.a[1]) * p + (t.z - f.a[2]) * m) / v;
      _ = Nn(_, 0, 1);
      const y = f.a[0] + h * _,
        S = f.a[1] + p * _,
        b = f.a[2] + m * _,
        M = t.x - y,
        x = t.y - S,
        w = t.z - b,
        R = Math.hypot(M, x, w),
        T = f.r + n;
      if (R < T && R > 1e-5) {
        const O = T / R;
        (t.x = y + M * O), (t.y = S + x * O), (t.z = b + w * O), (a = !0);
      }
    }
    return a;
  }
  nearestIsland(t, n) {
    let a = this.islands[0],
      o = 1e9;
    for (const c of this.islands) {
      const u = Math.hypot(c.cx - t, c.cz - n);
      u < o && ((o = u), (a = c));
    }
    return a;
  }
}

const Bd = (r, t) =>
  0.5 + 0.5 * Math.sin(r * 7.1 + t * 0.31) * Math.sin(r * 3.3 - t * 0.17 + 1.3);

function hA(r, t, n, a = 1.2) {
  return (o, c) => {
    const u = Bd(c, o),
      f = Bd(c * 2.3 + n, o * 1.7),
      h = si(a, -0.4, o) * 0.5;
    let p = (0.72 + 0.4 * u) * (1 - h) * (o < 0 ? 0.8 : 1);
    const m = 0.85 + 0.3 * Bd(n, o * 0.9 + Math.sin(c * 2) * 1.5);
    let v = [r[0] * p * m, r[1] * p * m, r[2] * p * m];
    const _ = si(-0.6, 0.3, o) * si(2.6, 1.2, o) * (0.4 + 0.6 * f);
    v = [v[0] + 0.14 * _, v[1] + 0.04 * _, v[2] * (1 - 0.4 * _)];
    const y = si(7, 20, o) * si(0.55, 0.85, f) * 0.8;
    if (
      ((v = [
        v[0] + (0.7 - v[0]) * y,
        v[1] + (0.7 - v[1]) * y,
        v[2] + (0.66 - v[2]) * y,
      ]),
      t > 0)
    ) {
      const S =
        si(0.62, 0.8, f * (0.6 + 0.4 * Math.sin(c * 11 + n))) *
        t *
        si(-3, 3, o);
      v = [
        v[0] * (1 - S) + 0.035 * S,
        v[1] * (1 - S) + 0.035 * S,
        v[2] * (1 - S) + 0.04 * S,
      ];
    }
    return v;
  };
}

function Id(r, t) {
  const n = r.a ?? 0.55,
    a = r.p ?? 1,
    o = r.sheer ?? 0.1,
    c = r.bottom,
    u = (p, m) => {
      let v;
      if (p >= 0)
        if (r.stack !== void 0) {
          const _ = r.R0 * 0.36;
          if (p < r.stack)
            v = _ + 5 + (r.stack - p) * ((r.R0 - _ - 5) / r.stack);
          else {
            const y = (p - r.stack) / (r.top - r.stack);
            v =
              _ *
              (1 - 0.45 * y) *
              (1 + 0.3 * y * Math.cos(m - (r.seed % 6))) *
              Math.sqrt(Math.max(0, 1 - y ** 8));
          }
        } else {
          const _ = Nn(p / r.top, 0, 1);
          (v = r.R0 * Math.pow(Math.max(0, 1 - Math.pow(_, a)), n)),
            r.id !== "mountain" &&
              (v *= 1 - 0.4 * _ * (0.5 + 0.5 * Math.cos(m - (r.seed % 6))));
        }
      else {
        const _ = -p;
        if (
          ((v =
            r.R0 +
            _ * o +
            (r.id === "mountain"
              ? 220 * (1 - Math.exp(-_ / 200)) + 0.1 * _
              : 0)),
          !/^(isl|mountain)/.test(r.id))
        )
          for (let y = 0; y < r.ledges.length; y++)
            v += r.widths[y] * si(r.ledges[y] + 3, r.ledges[y] - 4, p);
      }
      if (r.bite) {
        const _ = Math.atan2(Math.sin(m - r.bite[0]), Math.cos(m - r.bite[0]));
        v *=
          1 - r.bite[1] * Math.exp(-((_ / 0.62) ** 2)) * (1 - si(-90, -12, p));
      }
      if (r.ramp && p >= 0) {
        const _ = Math.atan2(Math.sin(m - r.ramp[0]), Math.cos(m - r.ramp[0]));
        v +=
          r.ramp[1] *
          Math.exp(-((_ / 0.35) ** 2)) *
          (1 - Nn(p / (r.stack ?? r.top), 0, 1));
      }
      return v * Math.sqrt(Nn((p - c) / (0.1 * -c), 0, 1));
    },
    f = r.ledges.slice();
  r.stack !== void 0 && f.push(r.stack + 0);
  const h = J3(c, r.top, {
    above: Math.max(8, Math.min(48, Math.round(r.top / 0.8))),
    near: f,
    stepShallow: t ? 5 : 3,
    stepDeep: t ? 16 : 8,
  });
  return new t1({
    id: r.id,
    cx: r.cx,
    cz: r.cz,
    ys: h,
    nT: r.nT,
    amp: r.amp ?? 0.1,
    seed: r.seed,
    rough: 0.025,
    base: u,
    color: hA(r.tint, r.tar ?? 0, r.seed),
  });
}

export function dA(r, t = !1) {
  const n = new fA();
  (n.seed = r), (n.lowDetail = t);
  const a = new Ru(Ms(r, 7)),
    o = t ? 64 : 104,
    c = [-150 + a.range(-6, 6), a.range(-6, 6)];
  n.plinthC = c;
  const u = [],
    f = (w, R, T) => {
      if (Math.hypot(w, R) < T - 0.1 || Math.hypot(w, R) > 1350) return !1;
      const O = Math.atan2(R, w);
      return Math.abs(Math.abs(O) - Math.PI) < 0.5
        ? !1
        : u.every(
            (D) =>
              Math.hypot(D.x - w, D.z - R) >= 450 &&
              Math.abs(
                Math.atan2(
                  Math.sin(Math.atan2(D.z, D.x) - O),
                  Math.cos(Math.atan2(D.z, D.x) - O),
                ),
              ) > 0.3,
          );
    };
  for (let w = 0; w < 7; w++) {
    let R = !1;
    for (let T = 0; T < 4e3 && !R; T++) {
      const O = a.range(-Math.PI, Math.PI),
        D = w === 0 ? a.range(650, 700) : a.range(820, 1300),
        U = Math.cos(O) * D,
        I = Math.sin(O) * D;
      f(U, I, w === 0 ? 640 : 800) && (u.push({ x: U, z: I }), (R = !0));
    }
    if (!R) {
      const T = -2.2 + w * 0.7,
        O = w === 0 ? 670 : 850 + (w % 2) * 420;
      u.push({ x: Math.cos(T) * O, z: Math.sin(T) * O });
    }
  }
  const h = [
      "Fort Surrender",
      "The Shelf",
      "The Stack",
      "The Crescent",
      "Tide Pool Boulders",
      "Research Camp",
      "Tarrock",
    ],
    p = ["fort", "shelf", "stack", "crescent", "pool", "camp", "tar"],
    m = [0, 1, 2, 3, 4, 5, 6],
    v = (w, R, T) => {
      const O = new Ru(w),
        D = [],
        U = [];
      let I = -(205 + O.range(0, 30));
      for (; I > -900; )
        D.push(I), U.push(O.range(R, T)), (I -= O.range(48, 80));
      return { ys: D, ws: U };
    };
  for (const w of m) {
    const { x: R, z: T } = u[w],
      O = Ms(r, 100 + w),
      D = new Ru(O),
      U = v(O, 9, 22),
      I = p[w],
      C = [];
    let A = 30,
      F = 8;
    const j = [],
      W = { cx: R, cz: T, ledges: U.ys, widths: U.ws, nT: o, seed: O };
    let q;
    switch (I) {
      case "fort":
        (A = 34),
          (F = 8.5),
          (q = {
            ...W,
            id: "isl0",
            R0: A,
            top: F,
            a: 0.5,
            p: 3,
            bottom: -520,
            tint: [0.34, 0.31, 0.28],
            tar: 0.55,
          });
        break;
      case "shelf":
        (A = 50),
          (F = 3.5),
          (q = {
            ...W,
            id: "isl1",
            R0: A,
            top: F,
            a: 0.5,
            p: 5,
            sheer: 0.08,
            bottom: -480,
            tint: [0.4, 0.38, 0.34],
            amp: 0.14,
          });
        break;
      case "stack":
        (A = 30),
          (F = 46),
          (q = {
            ...W,
            id: "isl2",
            R0: A,
            top: F,
            stack: 14,
            ramp: [D.range(0, pn), 8],
            bottom: -560,
            tint: [0.36, 0.33, 0.3],
            amp: 0.06,
          });
        break;
      case "crescent":
        (A = 44),
          (F = 11),
          (q = {
            ...W,
            id: "isl3",
            R0: A,
            top: F,
            a: 0.55,
            p: 2,
            bite: [D.range(0, pn), 0.84],
            bottom: -520,
            tint: [0.42, 0.37, 0.31],
          });
        break;
      case "pool":
        (A = 30),
          (F = -1.4),
          (q = {
            ...W,
            id: "isl4",
            R0: A,
            top: F,
            a: 1,
            p: 6,
            bottom: -24,
            tint: [0.38, 0.35, 0.32],
            amp: 0.05,
          });
        break;
      case "camp":
        (A = 36),
          (F = 10),
          (q = {
            ...W,
            id: "isl5",
            R0: A,
            top: F,
            a: 0.5,
            p: 3,
            bottom: -500,
            tint: [0.4, 0.37, 0.31],
          });
        break;
      default:
        (A = 32),
          (F = 13),
          (q = {
            ...W,
            id: "isl6",
            R0: A,
            top: F,
            a: 0.6,
            p: 2,
            bottom: -500,
            tint: [0.3, 0.29, 0.28],
            tar: 1,
            amp: 0.16,
          });
        break;
    }
    if (q.bite) {
      const P = q.bite[0];
      j.push([
        R + Math.cos(P) * A * 0.62,
        T + Math.sin(P) * A * 0.62,
        A * 0.5,
        0.75,
      ]);
    }
    if (I === "pool") {
      const P = Id({ ...q, top: -1.4 }, t);
      C.push(P);
      const V = 6,
        k = 14.2,
        dt = D.range(0, pn);
      for (let mt = 0; mt < V; mt++) {
        const H = dt + (mt / V) * pn,
          nt = D.range(7.2, 8.6),
          xt = D.range(3.8, 6.5),
          Y = Ms(O, mt),
          ut = Id(
            {
              id: "isl4b" + mt,
              cx: R + Math.cos(H) * k,
              cz: T + Math.sin(H) * k,
              R0: nt,
              top: xt,
              a: 0.5,
              p: 2,
              sheer: 0.4,
              ledges: [],
              widths: [],
              bottom: -4,
              tint: [0.34, 0.32, 0.3],
              nT: Math.max(36, o >> 1),
              seed: Y,
              amp: 0.08,
            },
            t,
          );
        C.push(ut);
      }
      j.push([R, T, 12, 0.85]);
    } else
      C.push(
        new i1(
          Id(q, t).spec,
          A * (I === "stack" ? 0.95 : 1),
          I === "shelf" ? 6 : I === "stack" ? 34 : F * 1.5,
          t,
        ),
      );
    const et = {
      id: w,
      name: h[w],
      kind: I,
      cx: R,
      cz: T,
      r: A,
      bodies: C,
      shore: [],
      landing: [R, T],
      top: F,
      decor: new $e(),
      coves: j,
    };
    n.islands.push(et);
    for (const P of C) n.bodies.push(P), n.bodyById.set(P.id, P);
    n.coves.push(...j);
  }
  const _ = n.islands[0],
    y = Math.hypot(_.cx, _.cz),
    S = _.cx / y,
    b = _.cz / y,
    M = -500 + a.range(-8, 8);
  (n.cave = {
    sx: S * lo,
    sy: M,
    sz: b * lo,
    dx: S,
    dz: b,
    len: 151.4,
    r: 11,
    gb: new $e(),
    glow: new $e(),
  }),
    n.exits.push({ to: 8, x: S * (lo + 75.7), y: M, z: b * (lo + 75.7), r: 7 }),
    (n.height = P3(
      Ms(r, 500),
      n.islands.map((w) => ({ x: w.cx, z: w.cz, r: w.r })),
      (w, R, T) => {
        const O = Nn((34 - Math.hypot(w - S * lr, R - b * lr)) / 12, 0, 1);
        return cA(n.cave, w, R, T) * (1 - O) - 172 * O;
      },
    ));
  const x = new uA(
    {
      id: "mountain",
      cx: 0,
      cz: 0,
      ys: [-1500, -10],
      nT: 8,
      amp: 0,
      seed: Ms(r, 78),
      rough: 0,
      base: () => 0,
      color: () => [0.2, 0.2, 0.22],
    },
    n.height,
    t,
    S,
    b,
  );
  (n.mountain = x), n.bodies.push(x), n.bodyById.set("mountain", x);
  for (const w of n.bodies) w.build();
  x.openMouth(n.cave), oA(n.cave.gb, n.cave, n.height, t);
  for (let w = 0; w < 26; w++) {
    const R = (U) => an(r, w, U, 63),
      T = 85 + R(1) * 60,
      O = R(2) * pn,
      D = 12 + R(3) * 7;
    n.cave.glow.color(0.25, 0.45, 0.42, 1),
      n.cave.glow.sphere(
        [
          S * (lo + T) - b * Math.cos(O) * D,
          M + Math.sin(O) * D,
          b * (lo + T) + S * Math.cos(O) * D,
        ],
        0.25 + R(4) * 0.35,
        0.25 + R(4) * 0.35,
        0.25 + R(4) * 0.35,
        6,
      );
  }
  {
    const w = S * lr,
      R = b * lr,
      T = -172,
      O = new $e();
    O.color(0.2, 0.2, 0.19, 0),
      O.box(w - 4, T - 2, R - 4.6, w + 4, T + 0.5, R + 4.6);
    {
      const q = (c, x0, x1, y0, y1, z0, z1) => {
          O.color(c[0], c[1], c[2], 0),
            O.box(w + x0, T + y0, R + z0, w + x1, T + y1, R + z1);
        },
        k = [0.13, 0.075, 0.035],
        m = [0.3, 0.17, 0.075],
        h = [0.4, 0.24, 0.11],
        I = [0.05, 0.05, 0.055];
      q([0.02, 0.02, 0.02], -2.4, 2.4, 0.5, 0.6, -3, 3);
      for (const c of [-2.75, 2.35]) q(k, c, c + 0.4, 0.5, 1.15, -3.35, 3.35);
      for (const c of [-3.35, 2.95]) q(k, -2.35, 2.35, 0.5, 1.15, c, c + 0.4);
      q(m, -2.3, 2.3, 0.6, 0.9, -2.9, 2.9);
      for (const c of [-2.3, -0.2, 1.9]) q(h, c, c + 0.4, 0.9, 1.05, -2.9, 2.9);
      for (const c of [-2.9, -0.2, 2.5]) q(h, -1.9, 1.9, 0.9, 1.05, c, c + 0.4);
      for (const c of [-1.65, 0.45])
        for (const d of [-2.25, 0.45])
          q(k, c, c + 1.2, 0.9, 0.93, d, d + 1.8),
            q(m, c + 0.2, c + 1, 0.93, 1, d + 0.2, d + 1.6);
      for (const d of [-2.3, 2]) q(I, -2.55, -0.9, 1.05, 1.1, d, d + 0.3);
      O.color(0.75, 0.55, 0.2, 0),
        O.cyl([w + 2.1, T + 1.05, R], [w + 2.1, T + 1.15, R], 0.3, 0.3, 12, !0),
        O.cyl([w + 2.1, T + 1.15, R], [w + 2.1, T + 1.5, R], 0.12, 0.2, 12, !0);
    }
    (n.doorGB = O), (n.plinthC = [w, R]);
    const D = (C, A, F) => {
        n.pipes.push({ a: C, b: A, r: F });
        const j = [A[0] - C[0], A[1] - C[1], A[2] - C[2]],
          W = Math.hypot(...j),
          q = (P) => [C[0] + j[0] * P, C[1] + j[1] * P, C[2] + j[2] * P];
        n.pipeGB.color(0.2, 0.17, 0.14, 0), n.pipeGB.cyl(C, A, F, F, 18, !0);
        const et = Math.max(1, Math.round(W / 7));
        for (let P = 0; P <= et; P++) {
          const V = P / et,
            k = 0.35 / W;
          n.pipeGB.color(0.34, 0.16, 0.07, 0),
            n.pipeGB.cyl(q(V - k), q(V + k), F * 1.28, F * 1.28, 18, !0);
        }
      },
      U = 17,
      I = [];
    for (let C = 0; C < 7; C++) {
      const A = (C / 7) * pn + 0.45,
        F = w + Math.cos(A) * U,
        j = R + Math.sin(A) * U,
        W = 9 + an(r, C, 41) * 9;
      D([F, T - 6, j], [F, T + W, j], 1.5), I.push([F, T + W, j]);
    }
    for (const C of [0, 2, 3, 5]) D(I[C], I[C + 1], 1.1);
    for (const C of [1, 4, 6]) {
      const A = (C / 7) * pn + 0.45;
      D(
        [w + Math.cos(A) * U, T + 1.4, R + Math.sin(A) * U],
        [w + Math.cos(A) * 52, T - 14, R + Math.sin(A) * 52],
        1.9,
      );
    }
    n.exits.push({ to: 9, x: w, y: T + 1.5, z: R, r: 5 });
  }
  for (const w of n.islands) {
    for (let D = 0; D < 16; D++) {
      const U = (D / 16) * pn;
      let I = 0;
      for (let C = 0; C < 140; C += 1)
        w.bodies.some((A) =>
          A.inside(w.cx + Math.cos(U) * C, 0.05, w.cz + Math.sin(U) * C),
        ) && (I = C);
      w.shore.push(I);
    }
    let R = 0,
      T = -1;
    const O = w.bodies[0];
    for (let D = 0; D < 48; D++) {
      const U = (D / 48) * pn,
        I = O.Rat(0.01, U) - O.Rat(Math.min(2, w.top * 0.5), U);
      w.kind !== "pool" &&
        I > T &&
        (w.kind !== "crescent" || Math.cos(U - 0) > -2) &&
        ((T = I), (R = U));
    }
    w.kind === "pool" && (R = 0),
      (w.landing = [
        w.cx + Math.cos(R) * (O.Rat(0.01, R) + 3),
        w.cz + Math.sin(R) * (O.Rat(0.01, R) + 3),
      ]),
      w.kind === "crescent" && O.spec.id,
      gA(n, w, new Ru(Ms(r, 300, w.id)));
  }
  return vA(n), _A(n, r), n;
}

function tr(r, t, n, a, o, c, u, f, h, p = 0) {
  const m = t.bodies;
  let v = -1e9;
  const _ = Math.cos(u),
    y = Math.sin(u);
  for (const [M, x] of [
    [0, 0],
    [f, h],
    [-f, h],
    [f, -h],
    [-f, -h],
  ]) {
    const w = r.ground(o + M * _ - x * y, c + M * y + x * _, m);
    if (w === null || w < 0.15) return null;
    v = Math.max(v, w);
  }
  const S = new $e();
  a(S);
  const b = new Be().compose(
    new $(o, v + p, c),
    new xi().setFromAxisAngle(new $(0, 1, 0), u),
    new $(1, 1, 1),
  );
  return (
    t.decor.merge(S, b),
    r.placed.push({
      name: n,
      x: o,
      z: c,
      hx: f,
      hz: h,
      baseY: v + p,
      island: t.id,
    }),
    v + p
  );
}

const Hl = (r, t, n, a, o) => {
  r.color(0.03, 0.03, 0.035), r.sphere([t, n, a], o, o * 0.45, o, 8);
};

function pA(r, t = !0) {
  r.color(0.33, 0.2, 0.12, 0.15),
    r.box(-0.45, 0, -0.25, 0.45, 1.9, 0.25, 4),
    r.color(0.2, 0.12, 0.07),
    r.box(-0.02, 0.1, 0.25, 0.02, 1.8, 0.254, 4),
    t && Hl(r, 0.2, 1.9, 0.1, 0.3);
}

function mA(r, t) {
  r.color(t[0], t[1], t[2], 0.1);
  const n = 1.1,
    a = 1,
    o = 1.3;
  r.quad([-n, 0, -a], [0, o, -a], [0, o, a], [-n, 0, a]),
    r.quad([n, 0, a], [0, o, a], [0, o, -a], [n, 0, -a]),
    r.quad([-n, 0, a], [0, o, a], [0, o, a], [n, 0, a]),
    r.quad([n, 0, -a], [0, o, -a], [0, o, -a], [-n, 0, -a]),
    r.color(0.25, 0.2, 0.15),
    r.cyl([0, o, -a - 0.02], [0, o, a + 0.02], 0.02, 0.02, 5, !0);
}

function gA(r, t, n) {
  const [a, o] = [t.cx, t.cz],
    c = (m, v, _, y = 0) => {
      for (let S = 0; S < m; S++) _(y + (S / m) * pn, S);
    },
    u = (m, v, _, y = 1) => {
      const S = r.ground(v, _, t.bodies);
      if (S === null || S < 0.3) return;
      const b = 0.35,
        M =
          (r.ground(v - b, _, t.bodies) ?? S) -
          (r.ground(v + b, _, t.bodies) ?? S),
        x =
          (r.ground(v, _ - b, t.bodies) ?? S) -
          (r.ground(v, _ + b, t.bodies) ?? S),
        w = Math.hypot(M, 2 * b, x);
      r.sites.push({
        kind: m,
        x: v,
        y: S,
        z: _,
        nx: M / w,
        ny: (2 * b) / w,
        nz: x / w,
        yaw: n.range(0, pn),
        scale: y,
        body: t.bodies[0].id,
        fixed: !0,
      });
    },
    f = (m) => {
      for (let v = 0; v < 60; v++) {
        const _ = n.range(0, pn),
          y = n.range(0.2, 1) * t.r * m,
          S = a + Math.cos(_) * y,
          b = o + Math.sin(_) * y,
          M = r.ground(S, b, t.bodies);
        if (M !== null && M > t.top * 0.5 && M > 0.4) return [S, b];
      }
      return null;
    },
    h = Math.atan2(-o, -a),
    p = (m, v, _, y) => {
      const S = r.ground(v, _, t.bodies);
      S !== null &&
        S > 0.2 &&
        r.items.push({ id: m, x: v, y: S, z: _, key: `${t.id}-${y}` });
    };
  switch (t.kind) {
    case "fort": {
      r.ground(a, o, t.bodies),
        (r.fortCenter = [a, o]),
        c(
          7,
          7.2,
          (v) => {
            if (Math.abs(Math.atan2(Math.sin(v - h), Math.cos(v - h))) < 0.3)
              return;
            const _ = a + Math.cos(v) * 7.2,
              y = o + Math.sin(v) * 7.2,
              S = v + Math.PI / 2;
            tr(
              r,
              t,
              "booth",
              (b) => {
                for (const M of [-0.7, 0.7])
                  b.merge(
                    (() => {
                      const x = new $e();
                      return pA(x), x;
                    })(),
                    new Be().makeTranslation(M, 0, 0),
                  );
                b.color(0.26, 0.17, 0.1, 0.15),
                  b.box(-1.35, 1.9, -0.32, 1.35, 1.95, 0.32, 4),
                  Hl(b, -0.7, 1.96, 0.28, 0.25),
                  Hl(b, 0.7, 1.96, -0.28, 0.25);
              },
              _,
              y,
              S,
              1.4,
              0.35,
            );
          },
          n.range(0, 0.3),
        ),
        tr(
          r,
          t,
          "altar",
          (v) => {
            v.color(0.025, 0.025, 0.03),
              v.cyl([0, 0, 0], [0, 0.9, 0], 1.1, 0.8, 12, !1),
              v.cyl([0, 0.9, 0], [0, 0.9, 0], 0.8, 0.8, 12, !0),
              v.sphere([0, 0.9, 0], 0.8, 0.12, 0.8, 10);
          },
          a,
          o,
          0,
          1.1,
          1.1,
        );
      for (let v = 0; v < 5; v++) {
        const _ = n.range(0, pn),
          y = n.range(2.5, 5.5);
        tr(
          r,
          t,
          "table",
          (S) => {
            S.color(0.3, 0.2, 0.12, 0.1),
              S.box(-0.6, 0, -0.35, 0.6, 0.05, 0.35, 4);
            for (const [b, M] of [
              [-0.55, -0.3],
              [0.5, -0.3],
              [-0.55, 0.25],
              [0.5, 0.25],
            ])
              S.box(b, 0.05, M, b + 0.05, 0.75, M + 0.05, 12);
            Hl(S, 0, 0.05, 0, 0.3);
          },
          a + Math.cos(_) * y,
          o + Math.sin(_) * y,
          n.range(0, pn),
          0.65,
          0.4,
        );
      }
      for (let v = 0; v < 4; v++) {
        const _ = n.range(0, pn),
          y = n.range(3, 6);
        tr(
          r,
          t,
          "sofa",
          (S) => {
            S.color(0.35, 0.12, 0.1, 0.2),
              S.box(-0.9, 0, -0.4, 0.9, 0.45, 0.4, 4),
              S.box(-0.9, 0.45, 0.2, 0.9, 0.9, 0.4, 4),
              Hl(S, 0.2, 0.46, 0, 0.35);
          },
          a + Math.cos(_) * y,
          o + Math.sin(_) * y,
          n.range(0, pn),
          0.95,
          0.45,
        );
      }
      const m = n.int(4, 9);
      for (let v = 0; v < m; v++) {
        const _ = (v / m) * pn + n.range(-0.2, 0.2),
          y = n.range(2.8, 4.8),
          S = a + Math.cos(_) * y,
          b = o + Math.sin(_) * y,
          M = r.ground(S, b, t.bodies);
        M !== null &&
          r.cultists.push({
            x: S,
            y: M,
            z: b,
            yaw: _ + Math.PI,
            seed: Ms(r.seed, v),
          });
      }
      p(
        "almond",
        a + 10.5 * Math.cos(h + 1.6),
        o + 10.5 * Math.sin(h + 1.6),
        "a",
      );
      break;
    }
    case "camp": {
      const m = [
        [0.55, 0.5, 0.33],
        [0.3, 0.4, 0.32],
        [0.5, 0.3, 0.22],
      ];
      for (let b = 0; b < 3; b++) {
        const M = 1 + b * 2.1 + n.range(-0.2, 0.2),
          x = 7 + n.range(0, 3);
        tr(
          r,
          t,
          "tent",
          (w) => mA(w, m[b]),
          a + Math.cos(M) * x,
          o + Math.sin(M) * x,
          M + Math.PI / 2,
          1.15,
          1.05,
        );
      }
      const v = tr(
          r,
          t,
          "camp-table",
          (b) => {
            b.color(0.35, 0.25, 0.15, 0.1),
              b.box(-0.6, 0.72, -0.35, 0.6, 0.76, 0.35);
            for (const [M, x] of [
              [-0.56, -0.31],
              [0.52, -0.31],
              [-0.56, 0.27],
              [0.52, 0.27],
            ])
              b.box(M, 0, x, M + 0.04, 0.72, x + 0.04, 12);
            b.color(0.85, 0.82, 0.7),
              b.box(-0.3, 0.76, -0.12, -0.1, 0.766, 0.16, 4),
              b.box(0.05, 0.76, -0.2, 0.28, 0.766, 0.08, 4);
          },
          a + 0.5,
          o - 0.5,
          0.4,
          0.65,
          0.4,
        ),
        _ = [
          "Day 3. A ring of pipes and a wooden door, lying flat on a saddle between the trench and the fort. Do not trust the cold: it only wins slowly.",
          "Day 9. Under the door there is only the trench. The cave is in its wall, on the side that faces the fort. Do not sink past it. Take every battery.",
          "Day 12. It does not like light. The Thing, I mean. Keep the torch pointing at the noise. Whatever pushes the water first, that is your warning.",
        ];
      if (v !== null) {
        const b = Math.cos(0.4),
          M = Math.sin(0.4);
        r.notes.push({
          x: a + 0.5 - 0.2 * b,
          y: v + 0.766,
          z: o - 0.5 - 0.2 * M,
          text: _[0],
          key: "n0",
        });
      }
      for (let b = 1; b < 3; b++) {
        const M = 1 + b * 2.1,
          x = 5.2,
          w = a + Math.cos(M) * x,
          R = o + Math.sin(M) * x,
          T = r.ground(w, R, t.bodies);
        T !== null &&
          r.notes.push({ x: w, y: T, z: R, text: _[b], key: "n" + b });
      }
      tr(
        r,
        t,
        "crates",
        (b) => {
          b.color(0.4, 0.32, 0.2, 0.15),
            b.box(-0.4, 0, -0.3, 0.4, 0.5, 0.3, 4),
            b.box(-0.3, 0.5, -0.25, 0.3, 0.9, 0.25, 4);
        },
        a - 3,
        o + 2,
        0.7,
        0.5,
        0.35,
      );
      const y = f(0.5);
      y && p("battery", y[0], y[1], "b");
      const S = f(0.6);
      S && p("almond", S[0], S[1], "a");
      break;
    }
    case "tar": {
      for (let v = 0; v < 5; v++) {
        const _ = f(0.7);
        _ &&
          u(["plate", "beam", "barrel", "plate", "beam"][v], _[0], _[1], 1.2);
      }
      for (let v = 0; v < 3; v++) {
        const _ = f(0.7);
        _ && u(["bone", "skull", "rib"][v], _[0], _[1], 1.3);
      }
      const m = f(0.5);
      m && p("battery", m[0], m[1], "b");
      break;
    }
    case "stack": {
      f(0.5);
      const m = n.range(0, pn),
        v = a + Math.cos(m) * 10,
        _ = o + Math.sin(m) * 10,
        y = r.ground(v, _, t.bodies);
      y !== null &&
        y > 10 &&
        r.items.push({ id: "almond", x: v, y, z: _, key: "2-a" });
      break;
    }
    case "crescent": {
      const m = f(0.7);
      m && p("battery", m[0], m[1], "b");
      break;
    }
    case "shelf": {
      const m = n.range(0, pn),
        v = a + Math.cos(m) * 12,
        _ = o + Math.sin(m) * 12,
        y = r.ground(v, _, t.bodies);
      y !== null &&
        y > 0.3 &&
        r.items.push({ id: "almond", x: v, y, z: _, key: "1-a" });
      break;
    }
    case "pool": {
      const m = t.bodies[1],
        v = r.ground(m.cx, m.cz, [m]);
      v !== null &&
        r.items.push({ id: "battery", x: m.cx, y: v, z: m.cz, key: "4-b" });
      break;
    }
  }
}

function vA(r) {
  for (const n of r.islands) {
    const a = r.items.filter((m) => m.key.startsWith(n.id + "-"));
    if (!a.length) continue;
    const o = (m, v) => r.ground(m * 1.5, v * 1.5, n.bodies),
      c = new Set(),
      u = [],
      f = Math.ceil((n.r + 20) / 1.5),
      h = Math.round(n.cx / 1.5),
      p = Math.round(n.cz / 1.5);
    for (let m = h - f; m <= h + f; m++)
      for (let v = p - f; v <= p + f; v++) {
        const _ = o(m, v);
        _ !== null &&
          _ > 0.2 &&
          _ < 2 &&
          (u.push([m, v, _]), c.add(m + "," + v));
      }
    for (let m = 0; m < u.length; m++) {
      const [v, _, y] = u[m];
      for (const [S, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const M = v + S + "," + (_ + b);
        if (c.has(M)) continue;
        const x = o(v + S, _ + b);
        x === null ||
          x < 0.2 ||
          Math.abs(x - y) > 1.5 * 1.2 ||
          (c.add(M), u.push([v + S, _ + b, x]));
      }
    }
    for (const m of a) {
      if (c.has(Math.round(m.x / 1.5) + "," + Math.round(m.z / 1.5))) continue;
      let v = u[0],
        _ = 1 / 0;
      for (const y of u) {
        const S =
          Math.hypot(y[0] * 1.5 - m.x, y[1] * 1.5 - m.z) - (y[2] - m.y) * 0.3;
        S < _ &&
          !r.items.some(
            (b) =>
              b !== m && Math.hypot(b.x - y[0] * 1.5, b.z - y[1] * 1.5) < 1,
          ) &&
          ((_ = S), (v = y));
      }
      v && ((m.x = v[0] * 1.5), (m.z = v[1] * 1.5), (m.y = v[2]));
    }
  }
}

const Iu = 80;

function _A(r, t) {
  const n = new $(),
    a = new Map(),
    o = (f, h) =>
      (f === "human" || f === "human2"
        ? 1.5
        : f === "fish"
          ? 2.8
          : f === "giant"
            ? 16
            : f === "beam"
              ? 0.8
              : 0.5) * h,
    c = (f) => {
      const h = o(f.kind, f.scale);
      for (let m = -2; m <= 2; m++)
        for (let v = -2; v <= 2; v++)
          for (const _ of a.get(
            `${Math.floor(f.x / 8) + m},${Math.floor(f.z / 8) + v}`,
          ) ?? [])
            if (
              !(Math.abs(_.y - f.y) > 30) &&
              Math.hypot(_.x - f.x, _.z - f.z) <
                (h + o(_.kind, _.scale)) * 0.9 &&
              Math.abs(_.y - f.y) < 8 + Math.min(h, 10)
            )
              return !1;
      const p = `${Math.floor(f.x / 8)},${Math.floor(f.z / 8)}`;
      return (a.get(p) ?? a.set(p, []).get(p)).push(f), !0;
    };
  for (const f of r.sites) c(f);
  const u = r.plinthC;
  for (const f of r.bodies) {
    if (
      f.id.startsWith("pil") ||
      f.id.startsWith("way") ||
      f.id.startsWith("isl4b")
    )
      continue;
    const h = f.gb,
      p = h.idx;
    for (let m = 0; m < p.length; m += 3) {
      const v = p[m],
        _ = p[m + 1],
        y = p[m + 2],
        S = h.pos,
        b = S[v * 3],
        M = S[v * 3 + 1],
        x = S[v * 3 + 2],
        w = S[_ * 3],
        R = S[_ * 3 + 1],
        T = S[_ * 3 + 2],
        O = S[y * 3],
        D = S[y * 3 + 1],
        U = S[y * 3 + 2],
        I = w - b,
        C = R - M,
        A = T - x,
        F = O - b,
        j = D - M,
        W = U - x,
        q = C * W - A * j,
        et = A * F - I * W,
        P = I * j - C * F,
        V = Math.hypot(q, et, P);
      if (V < 1.5 || et / V < 0.9) continue;
      const k = V / 2,
        dt = (M + R + D) / 3,
        mt = -dt,
        H = f === r.plinth,
        nt = Math.hypot((b + w + O) / 3 - u[0], (x + T + U) / 3 - u[1]) < 34;
      if (mt < 190 && !(H && dt < fx + 2)) continue;
      let xt = mt < 350 ? 0.0011 : mt < 550 ? 0.0035 : 0.0075;
      mt > 150 && mt < 200 && nt && (xt = 0.02),
        H && nt && dt > fx - 8 && (xt = 0.045);
      const Y = k * xt,
        ut = an(t, f.id.length * 31 + ((m / 3) | 0), 5);
      let bt = Math.floor(Y);
      ut < Y - bt && bt++;
      for (let vt = 0; vt < bt; vt++) {
        const ht = an(t, m, vt, 11),
          At = an(t, m, vt, 12),
          Rt = an(t, m, vt, 13),
          ae = an(t, m, vt, 14);
        let Yt = ht,
          fe = At;
        Yt + fe > 1 && ((Yt = 1 - Yt), (fe = 1 - fe));
        const Z = b + I * Yt + F * fe,
          on = M + C * Yt + j * fe,
          se = x + A * Yt + W * fe,
          pe = Math.hypot(Z - r.doorPos[0], se - r.doorPos[2]);
        if (
          (H && pe < 3.4) ||
          (H && r.pillars.some((Tt) => Math.hypot(Tt.cx - Z, Tt.cz - se) < 3.6))
        )
          continue;
        let jt;
        const Ae = mt < 350 ? 1 : mt < 550 ? 2 : 3;
        H || nt
          ? (jt =
              Rt < 0.3
                ? "bone"
                : Rt < 0.45
                  ? "rib"
                  : Rt < 0.55
                    ? "skull"
                    : Rt < 0.75
                      ? "human"
                      : Rt < 0.85
                        ? "human2"
                        : Rt < 0.92
                          ? "spine"
                          : "chain")
          : Ae === 1
            ? (jt =
                Rt < 0.3
                  ? "bone"
                  : Rt < 0.45
                    ? "plate"
                    : Rt < 0.55
                      ? "beam"
                      : Rt < 0.65
                        ? "rib"
                        : Rt < 0.8
                          ? "human"
                          : Rt < 0.9
                            ? "fish"
                            : "skull")
            : Ae === 2
              ? (jt =
                  Rt < 0.22
                    ? "human"
                    : Rt < 0.34
                      ? "human2"
                      : Rt < 0.44
                        ? "fish"
                        : Rt < 0.5
                          ? "giant"
                          : Rt < 0.62
                            ? "bone"
                            : Rt < 0.72
                              ? "rib"
                              : Rt < 0.8
                                ? "skull"
                                : Rt < 0.88
                                  ? "spine"
                                  : Rt < 0.93
                                    ? "plate"
                                    : "barrel")
              : (jt =
                  Rt < 0.3
                    ? "human"
                    : Rt < 0.5
                      ? "human2"
                      : Rt < 0.6
                        ? "fish"
                        : Rt < 0.65
                          ? "giant"
                          : Rt < 0.78
                            ? "bone"
                            : Rt < 0.88
                              ? "rib"
                              : Rt < 0.94
                                ? "spine"
                                : "skull");
        const Kt = jt === "giant" ? 0.7 + ae * 1.4 : 0.85 + ae * 0.5,
          B = f.meshY(Z, se),
          L = Math.min(1.2, o(jt, Kt) * 0.5);
        if (B === null || Math.abs(B - on) > 0.02) continue;
        let st = !0;
        for (const [Tt, yt] of [
          [L, 0],
          [-L, 0],
          [0, L],
          [0, -L],
        ]) {
          const kt = f.meshY(Z + Tt, se + yt);
          (kt === null || Math.abs(kt - B) > 0.25) && (st = !1);
        }
        if (!st || r.solidAny(Z, on + 0.15, se, f.id, 1)) continue;
        n.set(q / V, et / V, P / V);
        const gt = {
          kind: jt,
          x: Z,
          y: on,
          z: se,
          nx: n.x,
          ny: n.y,
          nz: n.z,
          yaw: ae * pn,
          scale: Kt,
          body: f.id,
        };
        c(gt) && r.sites.push(gt);
      }
    }
  }
  for (const f of r.sites) {
    const h = `${Math.floor(f.x / Iu)},${Math.floor(f.y / Iu)},${Math.floor(f.z / Iu)}`;
    (r.chunks.get(h) ?? r.chunks.set(h, []).get(h)).push(f);
  }
}

export const co = Iu,
  xA = 0.07,
  yA = 0.12,
  MA = 0.2,
  SA = 0.25;

export function bA(r, t, n, a, o) {
  const c = n && a && !t && r > 0;
  return (
    (r = c ? Math.max(0, r - xA * o) : Math.min(1, r + (a ? yA : MA) * o)),
    r <= 0 ? (t = !0) : r > SA && (t = !1),
    { stamina: r, tired: t, run: c && !t }
  );
}

export const a1 = { steps: 12, rise: 0.18, run: 0.25 },
  {
    W: ai,
    L: me,
    H: Ye,
    T: Ua,
    dx0: bn,
    dx1: En,
    dh: Ui,
    sx0: Hn,
    sx1: Gn,
    sh: Li,
  } = dn,
  ta = -0.6,
  ea = ai + 0.6,
  ni = -0.6,
  ii = Ye + 0.6,
  Mt = (r, t, n) => [r, t, n];
