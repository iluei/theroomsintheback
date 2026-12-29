// @ts-nocheck (came from the old trench build, hence the short untyped names)
// Level 7: Meshes for the entrance room and props.
import { Quaternion as xi, Matrix4 as Be, Vector3 as $, Euler as sa, BufferAttribute as je, CylinderGeometry as cr, BufferGeometry as Wn, BoxGeometry as ra, ConeGeometry as Xl, SphereGeometry as Ia } from "three";
import { $e } from "./gb";
import { En, Gn, Hn, Li, Mt, Ua, Ui, Ye, a1, ai, bn, ea, ii, me, ni, ta } from "./world";
import { Es, an, ia, za } from "./core";

export function EA() {
  const r = new $e(),
    t = new $e(),
    n = new $e(),
    a = new $e(),
    o = new $e(),
    c = new $e(),
    u = new $e(),
    f = new $e(),
    h = new $e(),
    p = new $e(),
    m = [],
    v = [2, 1.4, 2.5];
  for (const q of [r, t, p]) (q.facing = v), (q.faceSign = 1);
  (f.facing = [2, 1.4, -30]),
    (f.faceSign = -1),
    t.color(0.3, 0.2, 0.17, 0),
    t.quad(Mt(0, 0, 0), Mt(ai, 0, 0), Mt(ai, 0, me), Mt(0, 0, me)),
    r.color(0.58, 0.55, 0.5),
    r.quad(
      Mt(bn, 0, me),
      Mt(En, 0, me),
      Mt(En, 0, me + Ua),
      Mt(bn, 0, me + Ua),
    ),
    r.color(0.72, 0.7, 0.64),
    r.quad(Mt(0, Ye, me), Mt(ai, Ye, me), Mt(ai, Ye, 0), Mt(0, Ye, 0)),
    r.color(0.62, 0.6, 0.53),
    r.quad(Mt(0, 0, me), Mt(0, 0, 0), Mt(0, Ye, 0), Mt(0, Ye, me)),
    r.quad(Mt(ai, 0, 0), Mt(ai, 0, me), Mt(ai, Ye, me), Mt(ai, Ye, 0)),
    r.quad(Mt(0, 0, 0), Mt(Hn, 0, 0), Mt(Hn, Ye, 0), Mt(0, Ye, 0)),
    r.quad(Mt(Gn, 0, 0), Mt(ai, 0, 0), Mt(ai, Ye, 0), Mt(Gn, Ye, 0)),
    r.quad(Mt(Hn, Li, 0), Mt(Gn, Li, 0), Mt(Gn, Ye, 0), Mt(Hn, Ye, 0)),
    r.quad(Mt(ai, 0, me), Mt(En, 0, me), Mt(En, Ye, me), Mt(ai, Ye, me)),
    r.quad(Mt(bn, 0, me), Mt(0, 0, me), Mt(0, Ye, me), Mt(bn, Ye, me)),
    r.quad(Mt(En, Ui, me), Mt(bn, Ui, me), Mt(bn, Ye, me), Mt(En, Ye, me)),
    (r.facing = [2, 1, me + 0.15]),
    r.color(0.5, 0.48, 0.44),
    r.quad(
      Mt(bn, 0, me + Ua),
      Mt(bn, 0, me),
      Mt(bn, Ui, me),
      Mt(bn, Ui, me + Ua),
    ),
    r.quad(
      Mt(En, 0, me),
      Mt(En, 0, me + Ua),
      Mt(En, Ui, me + Ua),
      Mt(En, Ui, me),
    ),
    r.quad(
      Mt(bn, Ui, me),
      Mt(En, Ui, me),
      Mt(En, Ui, me + Ua),
      Mt(bn, Ui, me + Ua),
    ),
    (r.facing = [2, 2.3, -1.5]),
    (t.facing = [2, 2.3, -1.5]);
  const { steps: _, rise: y, run: S } = a1;
  r.color(0.52, 0.5, 0.46),
    r.quad(Mt(Hn, 0, 0), Mt(Hn, 0, -3), Mt(Hn, Li + _ * y, -3), Mt(Hn, Li, 0)),
    r.quad(Mt(Gn, 0, -3), Mt(Gn, 0, 0), Mt(Gn, Li, 0), Mt(Gn, Li + _ * y, -3)),
    r.quad(
      Mt(Hn, Li, 0),
      Mt(Hn, Li + _ * y, -3),
      Mt(Gn, Li + _ * y, -3),
      Mt(Gn, Li, 0),
    ),
    t.color(0.22, 0.2, 0.18, 0.06);
  for (let q = 0; q < _; q++) {
    const et = -q * S,
      P = -(q + 1) * S,
      V = (q + 1) * y;
    t.quad(Mt(Hn, V, et), Mt(Gn, V, et), Mt(Gn, V, P), Mt(Hn, V, P)),
      (r.facing = [2, 1, et + 1]),
      r.color(0.4, 0.38, 0.35),
      r.quad(
        Mt(Hn, q * y, et),
        Mt(Gn, q * y, et),
        Mt(Gn, V, et),
        Mt(Hn, V, et),
      );
  }
  (r.facing = [2, 2.3, -1.5]),
    r.color(0.28, 0.2, 0.14),
    r.quad(
      Mt(Gn, 0, -3),
      Mt(Hn, 0, -3),
      Mt(Hn, Li + _ * y, -3),
      Mt(Gn, Li + _ * y, -3),
    ),
    (r.facing = null),
    (t.facing = null),
    (p.facing = null),
    f.color(0.56, 0.55, 0.52, 0.06);
  const b = me + Ua,
    M = -70;
  f.quad(Mt(ta, ni, b), Mt(bn, ni, b), Mt(bn, ii, b), Mt(ta, ii, b)),
    f.quad(Mt(En, ni, b), Mt(ea, ni, b), Mt(ea, ii, b), Mt(En, ii, b)),
    f.quad(Mt(bn, ni, b), Mt(En, ni, b), Mt(En, 0, b), Mt(bn, 0, b)),
    f.quad(Mt(bn, Ui, b), Mt(En, Ui, b), Mt(En, ii, b), Mt(bn, ii, b)),
    f.quad(Mt(ta, ni, b), Mt(ta, ni, M), Mt(ta, ii, M), Mt(ta, ii, b)),
    f.quad(Mt(ea, ni, M), Mt(ea, ni, b), Mt(ea, ii, b), Mt(ea, ii, M)),
    f.quad(Mt(ta, ni, M), Mt(ta, ni, b), Mt(ea, ni, b), Mt(ea, ni, M)),
    f.quad(Mt(ta, ii, b), Mt(ta, ii, M), Mt(ea, ii, M), Mt(ea, ii, b));
  const x = (q, et, P, V, k = 0) => {
      q.box(...P, k),
        m.push({
          name: et,
          x0: P[0],
          y0: P[1],
          z0: P[2],
          x1: P[3],
          y1: P[4],
          z1: P[5],
          support: V,
        });
    },
    w = 3.65,
    R = ai,
    T = 1.5,
    O = 3.3;
  n.color(0.34, 0.22, 0.13, 0.12),
    x(n, "bookcase-side-a", [w, 0, T, R, 2.1, T + 0.03], "floor", 38),
    x(n, "bookcase-side-b", [w, 0, O - 0.03, R, 2.1, O], "floor", 22),
    n.box(R - 0.03, 0, T + 0.03, R, 2.1, O - 0.03, 54);
  const D = [0, 0.42, 0.84, 1.26, 1.68];
  for (const q of D)
    n.box(
      w,
      q,
      T + 0.03,
      R - 0.03,
      q + 0.03,
      O - 0.03,
      (q === 0 ? 4 : 0) | 2 | 16 | 32,
    );
  n.box(w, 2.07, T + 0.03, R - 0.03, 2.1, O - 0.03, 50),
    m.push({
      name: "bookcase",
      x0: w,
      y0: 0,
      z0: T,
      x1: R,
      y1: 2.1,
      z1: O,
      support: "floor",
    });
  const U = [
    [0.5, 0.12, 0.1],
    [0.12, 0.25, 0.4],
    [0.2, 0.35, 0.2],
    [0.55, 0.45, 0.2],
    [0.3, 0.15, 0.3],
    [0.65, 0.62, 0.55],
    [0.15, 0.15, 0.17],
  ];
  D.forEach((q, et) => {
    let P = T + 0.05;
    const V = q + 0.03;
    for (; P < O - 0.12; ) {
      const k = 0.025 + an(et, Math.round(P * 100), 1) * 0.04,
        dt = 0.2 + an(et, Math.round(P * 100), 2) * 0.12,
        mt = U[Math.floor(an(et, Math.round(P * 100), 3) * U.length)];
      if (an(et, Math.round(P * 100), 4) < 0.12) {
        P += 0.08;
        continue;
      }
      o.color(mt[0], mt[1], mt[2], 0.2),
        o.box(w + 0.04, V, P, R - 0.06, V + dt, P + k, 4),
        (P += k + 0.003);
    }
  }),
    n.color(0.3, 0.2, 0.12, 0.1);
  const I = 0.9,
    C = 1.7,
    A = 2.35,
    F = 3.05;
  x(n, "table-top", [I, 0.4, A, C, 0.44, F], "floor");
  for (const [q, et] of [
    [I + 0.02, A + 0.02],
    [C - 0.06, A + 0.02],
    [I + 0.02, F - 0.06],
    [C - 0.06, F - 0.06],
  ]) {
    const X = q + 0.02,
      Z = et + 0.02;
    n.cyl([X, 0, Z], [X, 0.1, Z], 0.015, 0.027, 10, !0),
      n.cyl([X, 0.1, Z], [X, 0.3, Z], 0.027, 0.017, 10, !1),
      n.cyl([X, 0.3, Z], [X, 0.4, Z], 0.028, 0.028, 10, !0);
  }
  o.color(0.4, 0.1, 0.1, 0.1),
    o.box(1.1, 0.44, 2.5, 1.38, 0.465, 2.76, 4),
    a.color(0.75, 0.74, 0.7),
    a.cyl([1.55, 0.44, 2.9], [1.55, 0.53, 2.9], 0.04, 0.04, 10, !1),
    m.push({
      name: "mug",
      x0: 1.51,
      y0: 0.44,
      z0: 2.86,
      x1: 1.59,
      y1: 0.53,
      z1: 2.94,
      support: "table",
    }),
    n.color(0.38, 0.26, 0.16, 0.1),
    x(n, "chair-seat", [0.25, 0.43, 3.3, 0.7, 0.46, 3.75], "floor");
  for (const [q, et] of [
    [0.25, 3.3],
    [0.66, 3.3],
    [0.25, 3.71],
    [0.66, 3.71],
  ])
    n.cyl(
      [q + 0.02, 0, et + 0.02],
      [q + 0.02, 0.43, et + 0.02],
      0.016,
      0.025,
      10,
      !0,
    );
  for (const X of [0.27, 0.68])
    n.cyl([X, 0.46, 3.73], [X, 0.95, 3.76], 0.022, 0.018, 10, !0);
  for (const X of [0.38, 0.475, 0.57])
    n.box(X - 0.02, 0.46, 3.72, X + 0.02, 0.82, 3.75, 0);
  n.box(0.25, 0.8, 3.71, 0.7, 0.91, 3.76, 0),
    m.push({
      name: "chair-back",
      x0: 0.25,
      y0: 0.46,
      z0: 3.71,
      x1: 0.7,
      y1: 0.92,
      z1: 3.75,
      support: "floor",
    }),
    a.color(0.8, 0.8, 0.78),
    x(a, "lamp", [1.4, Ye - 0.08, 2.4, 2.6, Ye, 2.6], "ceiling", 8),
    c.color(1, 1, 0.92),
    c.box(1.46, Ye - 0.09, 2.44, 2.54, Ye - 0.08, 2.56, 8),
    u.color(0.2, 0.28, 0.3);
  const j = [];
  for (let q = 0; q < 20; q++) {
    const et = (q / 20) * Math.PI * 2,
      P = 1 + 0.18 * Math.sin(et * 3 + 1) + 0.1 * Math.sin(et * 5);
    j.push(
      Mt(
        Math.max(0.01, Math.min(ai - 0.01, 2 + Math.cos(et) * 9)),
        0.09,
        Math.max(0.01, Math.min(me - 0.01, 3.2 + Math.sin(et) * 9)),
      ),
    );
  }
  const W = u.vert(2, 0.09, 3.2, 0, 1, 0);
  for (const q of j) u.vert(q[0], q[1], q[2], 0, 1, 0);
  for (let q = 0; q < j.length; q++)
    u.idx.push(W, W + 1 + ((q + 1) % j.length), W + 1 + q);
  h.color(0.55, 0.45, 0.3, 0.2);
  for (let q = 0; q < 4; q++) {
    const et = 0.16 - q * 0.012,
      P = q * 0.035;
    for (let V = 0; V < 14; V++) {
      const k = (V / 14) * Math.PI * 2,
        dt = ((V + 1) / 14) * Math.PI * 2;
      h.cyl(
        [3.2 + Math.cos(k) * et, P + 0.02, 4.45 + Math.sin(k) * et],
        [3.2 + Math.cos(dt) * et, P + 0.02, 4.45 + Math.sin(dt) * et],
        0.02,
        0.02,
        5,
        V === 0,
      );
    }
  }
  {
    const B = (c, ...P) => {
        n.color(c[0], c[1], c[2], 0.1), n.box(...P, 0);
      },
      D = [0.2, 0.085, 0.04],
      W = [0.34, 0.16, 0.07],
      L = [0.45, 0.24, 0.11],
      G = [0.78, 0.58, 0.22],
      leg = (X, Z, h, r) => {
        n.color(D[0], D[1], D[2], 0.1),
          n.cyl([X, 0, Z], [X, h * 0.15, Z], r * 0.6, r, 12, !0),
          n.cyl([X, h * 0.15, Z], [X, h * 0.75, Z], r, r * 0.65, 12, !1),
          n.cyl([X, h * 0.75, Z], [X, h, Z], r * 1.2, r * 1.2, 12, !0);
      },
      knob = (X, Y, Z) => {
        a.color(G[0], G[1], G[2]),
          a.cyl([X, Y, Z], [X + 0.015, Y, Z], 0.035, 0.035, 12, !0),
          a.cyl([X + 0.015, Y, Z], [X + 0.045, Y, Z], 0.012, 0.022, 10, !0);
      };
    for (const X of [0.14, 0.62])
      for (const Z of [0.16, 0.98]) leg(X, Z, 0.42, 0.035);
    B(D, 0.08, 0.4, 0.1, 0.68, 0.44, 1.04);
    B(L, 0.06, 0.44, 0.08, 0.71, 0.47, 1.06);
    for (const [y, dx, dz] of [
      [0.47, 0, 0],
      [0.67, 0.04, 0.03],
    ]) {
      B(W, 0.1 + dx, y, 0.13 + dz, 0.62 + dx, y + 0.19, 1.01 + dz);
      B(L, 0.62 + dx, y + 0.02, 0.15 + dz, 0.635 + dx, y + 0.17, 0.99 + dz);
      B(D, 0.635 + dx, y + 0.05, 0.2 + dz, 0.638 + dx, y + 0.14, 0.94 + dz);
      for (const Z of [0.34, 0.8]) knob(0.638 + dx, y + 0.095, Z + dz);
    }
    B(D, 0.14, 0.86, 0.2, 0.56, 1, 0.9);
    B(L, 0.12, 1, 0.18, 0.58, 1.025, 0.92);
    knob(0.56, 0.93, 0.55);
    const vase = (X, Y, Z, c) => {
      a.color(c[0], c[1], c[2]);
      const P = [
        [0, 0.055],
        [0.04, 0.1],
        [0.12, 0.11],
        [0.2, 0.05],
        [0.27, 0.035],
        [0.3, 0.06],
      ];
      for (let k = 0; k < 5; k++)
        a.cyl(
          [X, Y + P[k][0], Z],
          [X, Y + P[k + 1][0], Z],
          P[k][1],
          P[k + 1][1],
          16,
          k === 0,
        );
      for (let k = 0; k < 16; k++) {
        const A = k * 2.4,
          F = 0.035 + 0.011 * k,
          px = X + Math.cos(A) * F,
          pz = Z + Math.sin(A) * F,
          py = Y + 0.56 - F * 0.7 + (k % 3) * 0.03,
          C = [
            [0.7, 0.08, 0.08],
            [0.85, 0.82, 0.75],
            [0.8, 0.45, 0.55],
            [0.85, 0.6, 0.1],
          ][k % 4];
        o.color(0.1, 0.22, 0.07, 0.1),
          o.cyl([X, Y + 0.27, Z], [px, py, pz], 0.006, 0.006, 5, !1),
          o.sphere(
            [(X + px) / 2, (Y + 0.27 + py) / 2, (Z + pz) / 2],
            0.045,
            0.012,
            0.025,
            7,
          ),
          o.color(C[0], C[1], C[2], 0.2);
        for (let q = 0; q < 5; q++) {
          const t = q * 1.2566;
          o.sphere(
            [px + Math.cos(t) * 0.028, py, pz + Math.sin(t) * 0.028],
            0.026,
            0.014,
            0.026,
            7,
          );
        }
        o.color(0.9, 0.7, 0.15, 0.2),
          o.sphere([px, py + 0.012, pz], 0.016, 0.014, 0.016, 7);
      }
    };
    vase(0.34, 1.025, 0.55, [0.06, 0.3, 0.18]);
    const R = 3.95,
      Z0 = 0.55;
    n.color(D[0], D[1], D[2], 0.1),
      n.cyl([R, 0, Z0], [R, 0.05, Z0], 0.27, 0.2, 20, !0),
      n.cyl([R, 0.05, Z0], [R, 0.3, Z0], 0.05, 0.09, 14, !1),
      n.cyl([R, 0.3, Z0], [R, 0.66, Z0], 0.09, 0.04, 14, !1),
      n.color(L[0], L[1], L[2], 0.1),
      n.cyl([R, 0.66, Z0], [R, 0.7, Z0], 0.32, 0.32, 24, !0);
    vase(R, 0.7, Z0, [0.75, 0.72, 0.65]);
    const A0 = ai - 0.82,
      A1 = ai - 0.08,
      V = [0.12, 0.2, 0.26],
      V2 = [0.16, 0.26, 0.32];
    for (const X of [A0 + 0.06, A1 - 0.06])
      for (const Z of [3.6, 4.14]) leg(X, Z, 0.16, 0.035);
    B(V, A0, 0.16, 3.55, A1, 0.36, 4.2);
    B(V2, A0 + 0.1, 0.36, 3.66, A1 - 0.1, 0.48, 4.12);
    B(V, A0, 0.36, 4.04, A1, 1.02, 4.2);
    for (const X of [A0, A1 - 0.13]) {
      B(V, X, 0.36, 3.55, X + 0.13, 0.6, 4.05);
      o.color(0.18, 0.29, 0.36, 0.1),
        o.cyl(
          [X + 0.065, 0.6, 3.55],
          [X + 0.065, 0.6, 4.05],
          0.085,
          0.085,
          14,
          !0,
        );
    }
    o.color(0.18, 0.29, 0.36, 0.1),
      o.cyl([A0, 1.02, 4.12], [A1, 1.02, 4.12], 0.09, 0.09, 14, !0);
    m.push(
      {
        name: "drawers",
        x0: 0.06,
        y0: 0,
        z0: 0.08,
        x1: 0.71,
        y1: 1.03,
        z1: 1.06,
        support: "floor",
      },
      {
        name: "side-table",
        x0: R - 0.3,
        y0: 0,
        z0: Z0 - 0.3,
        x1: R + 0.3,
        y1: 0.7,
        z1: Z0 + 0.3,
        support: "floor",
      },
      {
        name: "armchair",
        x0: A0,
        y0: 0,
        z0: 3.55,
        x1: A1,
        y1: 1.1,
        z1: 4.2,
        support: "floor",
      },
    );
    for (const [z, y, w, h, C] of [
      [3.0, 1.35, 0.55, 0.42, [0.2, 0.35, 0.42]],
      [3.75, 1.5, 0.34, 0.44, [0.4, 0.3, 0.2]],
    ]) {
      B(D, 0.005, y, z, 0.035, y + h, z + w);
      B(G, 0.035, y + 0.04, z + 0.04, 0.04, y + h - 0.04, z + w - 0.04);
      B(C, 0.04, y + 0.07, z + 0.07, 0.045, y + h - 0.07, z + w - 0.07);
    }
  }
  return (
    h.box(3.28, 0.14, 4.4, 3.44, 0.16, 4.5, 0),
    m.push({
      name: "ladder-coil",
      x0: 3.04,
      y0: 0,
      z0: 4.29,
      x1: 3.44,
      y1: 0.16,
      z1: 4.61,
      support: "floor",
    }),
    p.color(0.8, 0.8, 0.75),
    p.quad(
      Mt(0.006, 0.9, 1),
      Mt(0.006, 0.9, 2.6),
      Mt(0.006, 1.7, 2.6),
      Mt(0.006, 1.7, 1),
    ),
    {
      shell: r,
      carpet: t,
      wood: n,
      metal: a,
      books: o,
      lampTube: c,
      puddle: u,
      housing: f,
      coil: h,
      decal: p,
      boxes: m,
      ladder: TA,
    }
  );
}

function TA() {
  const r = new $e();
  r.color(0.55, 0.45, 0.3, 0.15);
  const t = Es + 0.04,
    n = -3.2,
    a = 0.24;
  for (const o of [-1, 1])
    r.cyl([za, t, ia + o * a], [za, n, ia + o * a], 0.018, 0.018, 6, !0);
  r.color(0.4, 0.3, 0.18, 0.2);
  for (let o = Es - 0.25; o > n + 0.1; o -= 0.34)
    r.cyl(
      [za, o, ia - a - 0.015],
      [za, o, ia + a + 0.015],
      0.014,
      0.014,
      5,
      !0,
    );
  r.color(0.2, 0.2, 0.2);
  for (const o of [-1, 1])
    r.box(
      za - 0.04,
      Es - 0.01,
      ia + o * a - 0.04,
      za + 0.04,
      Es + 0.05,
      ia + o * a + 0.04,
    );
  return r;
}

export const AA = (r) => {
    const { rise: t, run: n, steps: a } = a1;
    return r >= 0 ? 0 : (Math.min(a - 1, Math.floor(-r / n)) + 1) * t;
  },
  hx = 1.6,
  zl = 0.28,
  dx = 0.8,
  s1 = new xi().setFromRotationMatrix(
    new Be().makeBasis(new $(0, 0, -1), new $(1, 0, 0), new $(0, -1, 0)),
  ),
  wA = new xi(),
  px = new xi(),
  mx = new sa(0, 0, 0, "YXZ");

export function CA() {
  const r = [],
    t = (c, u) => {
      const f = c.attributes.position.count,
        h = new Float32Array(f * 3);
      for (let p = 0; p < f; p++)
        (h[p * 3] = u[0]), (h[p * 3 + 1] = u[1]), (h[p * 3 + 2] = u[2]);
      c.setAttribute("color", new je(h, 3)),
        c.deleteAttribute("uv"),
        r.push(c.toNonIndexed());
    },
    n = new cr(0.035, 0.035, 0.16, 14);
  n.translate(0, 0.08, 0), t(n, [0.85, 0.78, 0.55]);
  const a = new cr(0.014, 0.035, 0.04, 14);
  a.translate(0, 0.18, 0), t(a, [0.8, 0.85, 0.85]);
  const o = new cr(0.016, 0.016, 0.02, 10);
  return o.translate(0, 0.21, 0), t(o, [0.2, 0.3, 0.7]), jl(r);
}

function jl(r) {
  let t = 0;
  for (const f of r) t += f.attributes.position.count;
  const n = new Float32Array(t * 3),
    a = new Float32Array(t * 3),
    o = new Float32Array(t * 3);
  let c = 0;
  for (const f of r)
    n.set(f.attributes.position.array, c * 3),
      a.set(f.attributes.normal.array, c * 3),
      o.set(f.attributes.color.array, c * 3),
      (c += f.attributes.position.count),
      f.dispose();
  const u = new Wn();
  return (
    u.setAttribute("position", new je(n, 3)),
    u.setAttribute("normal", new je(a, 3)),
    u.setAttribute("color", new je(o, 3)),
    u
  );
}

export function DA() {
  const r = [],
    t = (o, c) => {
      const u = o.attributes.position.count,
        f = new Float32Array(u * 3);
      for (let h = 0; h < u; h++)
        (f[h * 3] = c[0]), (f[h * 3 + 1] = c[1]), (f[h * 3 + 2] = c[2]);
      o.setAttribute("color", new je(f, 3)),
        o.deleteAttribute("uv"),
        r.push(o.toNonIndexed());
    },
    n = new ra(0.1, 0.03, 0.06);
  n.translate(0, 0.015, 0), t(n, [0.12, 0.12, 0.14]);
  const a = new ra(0.1, 0.006, 0.02);
  return a.translate(0, 0.031, 0), t(a, [0.9, 0.7, 0.1]), jl(r);
}

const Ol = (r, t) => {
  const n = r.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let o = 0; o < n; o++)
    (a[o * 3] = t[0]), (a[o * 3 + 1] = t[1]), (a[o * 3 + 2] = t[2]);
  return (
    r.setAttribute("color", new je(a, 3)),
    r.deleteAttribute("uv"),
    r.index ? r.toNonIndexed() : r
  );
};

function UA() {
  const r = [],
    t = new Xl(0.4, 1.45, 10, 1, !1);
  t.translate(0, 0.725, 0), r.push(Ol(t, [0.09, 0.075, 0.08]));
  const n = new Ia(0.16, 10, 8);
  n.scale(1, 1.2, 1.05),
    n.translate(0, 1.55, 0),
    r.push(Ol(n, [0.07, 0.06, 0.065]));
  const a = new Ia(0.1, 8, 6);
  a.translate(0, 1.54, 0.09), r.push(Ol(a, [0.01, 0.01, 0.012]));
  for (const c of [-1, 1]) {
    const u = new cr(0.04, 0.05, 0.6, 6);
    u.rotateZ(c * 0.5),
      u.rotateX(-0.9),
      u.translate(c * 0.28, 1.2, 0.2),
      r.push(Ol(u, [0.08, 0.07, 0.075]));
  }
  const o = new Ia(0.12, 6, 5);
  return (
    o.scale(1, 0.5, 1),
    o.translate(0.05, 0.9, 0.3),
    r.push(Ol(o, [0.02, 0.02, 0.025])),
    jl(r)
  );
}

const rr = (r, t) => {
  const n = r.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let o = 0; o < n; o++)
    (a[o * 3] = t[0]), (a[o * 3 + 1] = t[1]), (a[o * 3 + 2] = t[2]);
  return (
    r.setAttribute("color", new je(a, 3)),
    r.deleteAttribute("uv"),
    r.index ? r.toNonIndexed() : r
  );
};

export function LA() {
  const r = [],
    t = new Ia(0.5, 28, 18);
  t.scale(0.2, 0.26, 1), r.push(rr(t, [0.018, 0.022, 0.03]));
  const n = new Xl(0.1, 0.5, 10);
  n.rotateX(-Math.PI / 2),
    n.translate(0, 0, -0.62),
    r.push(rr(n, [0.015, 0.018, 0.026]));
  const a = new ra(0.01, 0.34, 0.2);
  a.translate(0, 0, -0.9), r.push(rr(a, [0.02, 0.022, 0.03]));
  const o = new Xl(0.06, 0.32, 6);
  o.translate(0, 0.38, -0.1), r.push(rr(o, [0.02, 0.024, 0.032]));
  for (const c of [-1, 1]) {
    const u = new ra(0.28, 0.01, 0.16);
    u.rotateZ(c * 0.4),
      u.translate(c * 0.2, -0.1, 0.1),
      r.push(rr(u, [0.02, 0.022, 0.03]));
  }
  return jl(r);
}

export function NA() {
  const r = [];
  for (const t of [-1, 1]) {
    const n = new Ia(0.035, 10, 8);
    n.translate(t * 0.095, 0.06, 0.4), r.push(rr(n, [0.55, 0.85, 0.7]));
  }
  for (let t = 0; t < 8; t++)
    for (const n of [-1, 1]) {
      const a = new Ia(0.008, 5, 4);
      a.translate(n * 0.1, -0.02, 0.3 - t * 0.09),
        r.push(rr(a, [0.3, 0.5, 0.5]));
    }
  return jl(r);
}
