// @ts-nocheck (came from the old trench build, hence the short untyped names)
// Level 7: Geometry builder.
import { Vector3 as $, Matrix3 as ue, BufferGeometry as Wn, Float32BufferAttribute as Vn, Uint32BufferAttribute as Xp, Uint16BufferAttribute as kp } from "three";

export class $e {
  pos = [];
  nor = [];
  col = [];
  idx = [];
  facing = null;
  faceSign = 1;
  c = [0.5, 0.5, 0.5];
  jit = 0;
  seed = 1;
  color(t, n, a, o = 0) {
    return (this.c = [t, n, a]), (this.jit = o), this;
  }
  get n() {
    return this.pos.length / 3;
  }
  rnd() {
    return (
      (this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0),
      this.seed / 4294967296
    );
  }
  vert(t, n, a, o, c, u) {
    const f = this.jit ? 1 + (this.rnd() - 0.5) * this.jit : 1;
    return (
      this.pos.push(t, n, a),
      this.nor.push(o, c, u),
      this.col.push(this.c[0] * f, this.c[1] * f, this.c[2] * f),
      this.n - 1
    );
  }
  quad(t, n, a, o) {
    const c = n[0] - t[0],
      u = n[1] - t[1],
      f = n[2] - t[2],
      h = o[0] - t[0],
      p = o[1] - t[1],
      m = o[2] - t[2];
    let v = u * m - f * p,
      _ = f * h - c * m,
      y = c * p - u * h;
    const S = Math.hypot(v, _, y) || 1;
    (v /= S),
      (_ /= S),
      (y /= S),
      this.facing &&
        (v * (this.facing[0] - t[0]) +
          _ * (this.facing[1] - t[1]) +
          y * (this.facing[2] - t[2])) *
          this.faceSign <
          0 &&
        ((v = -v), (_ = -_), (y = -y));
    const b = this.vert(...t, v, _, y);
    this.vert(...n, v, _, y),
      this.vert(...a, v, _, y),
      this.vert(...o, v, _, y),
      this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  box(t, n, a, o, c, u, f = 0) {
    f & 1 || this.quad([t, n, a], [t, n, u], [t, c, u], [t, c, a]),
      f & 2 || this.quad([o, n, u], [o, n, a], [o, c, a], [o, c, u]),
      f & 4 || this.quad([t, n, a], [o, n, a], [o, n, u], [t, n, u]),
      f & 8 || this.quad([t, c, u], [o, c, u], [o, c, a], [t, c, a]),
      f & 16 || this.quad([o, n, a], [t, n, a], [t, c, a], [o, c, a]),
      f & 32 || this.quad([t, n, u], [o, n, u], [o, c, u], [t, c, u]);
  }
  cyl(t, n, a, o, c = 10, u = !0) {
    const f = new $(...t),
      h = new $(...n),
      p = h.clone().sub(f),
      m = p.length() || 1e-6;
    p.divideScalar(m);
    const v = Math.abs(p.y) < 0.95 ? new $(0, 1, 0) : new $(1, 0, 0),
      _ = new $().crossVectors(p, v).normalize(),
      y = new $().crossVectors(p, _),
      S = (a - o) / m,
      b = this.n;
    for (let M = 0; M <= c; M++) {
      const x = (M / c) * Math.PI * 2,
        w = Math.cos(x),
        R = Math.sin(x),
        T = _.clone().multiplyScalar(w).add(y.clone().multiplyScalar(R)),
        O = T.clone().add(p.clone().multiplyScalar(S)).normalize();
      this.vert(f.x + T.x * a, f.y + T.y * a, f.z + T.z * a, O.x, O.y, O.z),
        this.vert(h.x + T.x * o, h.y + T.y * o, h.z + T.z * o, O.x, O.y, O.z);
    }
    for (let M = 0; M < c; M++) {
      const x = b + M * 2;
      this.idx.push(x, x + 2, x + 1, x + 1, x + 2, x + 3);
    }
    if (u)
      for (const [M, x, w] of [
        [f, a, -1],
        [h, o, 1],
      ]) {
        if (x <= 0) continue;
        const R = this.vert(M.x, M.y, M.z, p.x * w, p.y * w, p.z * w),
          T = this.n;
        for (let O = 0; O <= c; O++) {
          const D = (O / c) * Math.PI * 2,
            U = _.clone()
              .multiplyScalar(Math.cos(D))
              .add(y.clone().multiplyScalar(Math.sin(D)));
          this.vert(
            M.x + U.x * x,
            M.y + U.y * x,
            M.z + U.z * x,
            p.x * w,
            p.y * w,
            p.z * w,
          );
        }
        for (let O = 0; O < c; O++)
          w > 0
            ? this.idx.push(R, T + O, T + O + 1)
            : this.idx.push(R, T + O + 1, T + O);
      }
  }
  sphere(t, n, a = n, o = n, c = 10) {
    const u = this.n,
      f = Math.max(3, c >> 1);
    for (let h = 0; h <= f; h++) {
      const p = (h / f) * Math.PI;
      for (let m = 0; m <= c; m++) {
        const v = (m / c) * Math.PI * 2,
          _ = Math.sin(p) * Math.cos(v),
          y = Math.cos(p),
          S = Math.sin(p) * Math.sin(v),
          b = Math.hypot(_ / n, y / a, S / o) || 1;
        this.vert(
          t[0] + _ * n,
          t[1] + y * a,
          t[2] + S * o,
          _ / n / b,
          y / a / b,
          S / o / b,
        );
      }
    }
    for (let h = 0; h < f; h++)
      for (let p = 0; p < c; p++) {
        const m = u + h * (c + 1) + p,
          v = m + c + 1;
        this.idx.push(m, m + 1, v, m + 1, v + 1, v);
      }
  }
  tube(t, n, a = n, o = 8, c = !0) {
    for (let u = 0; u < t.length - 1; u++) {
      const f = u / (t.length - 1),
        h = (u + 1) / (t.length - 1);
      this.cyl(
        t[u],
        t[u + 1],
        n + (a - n) * f,
        n + (a - n) * h,
        o,
        c && (u === 0 || u === t.length - 2),
      );
    }
  }
  merge(t, n) {
    const a = this.n,
      o = new $(),
      c = n ? new ue().getNormalMatrix(n) : null;
    for (let u = 0; u < t.n; u++) {
      o.set(t.pos[u * 3], t.pos[u * 3 + 1], t.pos[u * 3 + 2]);
      const f = new $(t.nor[u * 3], t.nor[u * 3 + 1], t.nor[u * 3 + 2]);
      n && (o.applyMatrix4(n), f.applyMatrix3(c).normalize()),
        this.pos.push(o.x, o.y, o.z),
        this.nor.push(f.x, f.y, f.z),
        this.col.push(t.col[u * 3], t.col[u * 3 + 1], t.col[u * 3 + 2]);
    }
    for (const u of t.idx) this.idx.push(a + u);
  }
  bounds() {
    const t = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
    for (let n = 0; n < this.n; n++)
      for (let a = 0; a < 3; a++)
        (t.min[a] = Math.min(t.min[a], this.pos[n * 3 + a])),
          (t.max[a] = Math.max(t.max[a], this.pos[n * 3 + a]));
    return t;
  }
  fixWinding() {
    const t = this.pos,
      n = this.nor,
      a = this.idx;
    for (let o = 0; o < a.length; o += 3) {
      const c = a[o],
        u = a[o + 1],
        f = a[o + 2],
        h = t[u * 3] - t[c * 3],
        p = t[u * 3 + 1] - t[c * 3 + 1],
        m = t[u * 3 + 2] - t[c * 3 + 2],
        v = t[f * 3] - t[c * 3],
        _ = t[f * 3 + 1] - t[c * 3 + 1],
        y = t[f * 3 + 2] - t[c * 3 + 2],
        S = p * y - m * _,
        b = m * v - h * y,
        M = h * _ - p * v;
      S * (n[c * 3] + n[u * 3] + n[f * 3]) +
        b * (n[c * 3 + 1] + n[u * 3 + 1] + n[f * 3 + 1]) +
        M * (n[c * 3 + 2] + n[u * 3 + 2] + n[f * 3 + 2]) <
        0 && ((a[o + 1] = f), (a[o + 2] = u));
    }
  }
  geometry() {
    this.fixWinding();
    const t = new Wn();
    return (
      t.setAttribute("position", new Vn(this.pos, 3)),
      t.setAttribute("normal", new Vn(this.nor, 3)),
      t.setAttribute("color", new Vn(this.col, 3)),
      t.setIndex(this.n > 65535 ? new Xp(this.idx, 1) : new kp(this.idx, 1)),
      t.computeBoundingSphere(),
      t.computeBoundingBox(),
      t
    );
  }
}
