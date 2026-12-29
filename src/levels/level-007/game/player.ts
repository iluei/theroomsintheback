// @ts-nocheck (came from the old trench build, hence the short untyped names)
// Level 7: Player movement: room, falling, swimming.
import { Vector3 as $, Quaternion as xi } from "three";
import { AA, dx, hx, mx, px, s1, wA, zl } from "./mesher";
import { Bu, Es, Nn, Oa, Pu, dn, ia, po, za } from "./core";
import { bA } from "./world";

export class RA {
  constructor(t) {
    this.world = t;
  }
  world;
  mode = "room";
  rx = 2;
  rz = 0.6;
  p = new $();
  v = new $();
  yaw = Math.PI;
  pitch = 0;
  frame = 0;
  tTrans = 0;
  ladderDown = !1;
  stamina = 1;
  tired = !1;
  breath = 1;
  cold = 0;
  grounded = !1;
  underwater = !1;
  ey = 0.2;
  bob = 0;
  abyssLeft = 120;
  eyeRoomY = hx;
  cooldown = 0;
  lastH = NaN;
  vw = 0;
  ev = [];
  speedNow = 0;
  surfaceSince = 0;
  slowWake = 0;
  cdSplash = 0;
  from = new $();
  toP = new $();
  yawTo = 0;
  yawFrom = 0;
  pitchFrom = 0;
  eye(t = new $()) {
    if (this.mode === "room") {
      const n = Pu(this.rx, this.floorY() + this.eyeRoomY, this.rz);
      return t.set(n[0], n[1], n[2]);
    }
    return t.copy(this.p);
  }
  floorY() {
    return this.rz < 0 ? AA(this.rz) : 0;
  }
  quat(t = new xi()) {
    mx.set(this.pitch, this.yaw, 0), px.setFromEuler(mx);
    const n =
      this.mode === "room"
        ? 0
        : this.mode === "ocean" || this.mode === "fall"
          ? 1
          : this.frame;
    return t.copy(s1).slerp(wA, n).multiply(px);
  }
  say(t) {
    this.ev.push({ t: "say", s: t });
  }
  step(t, n, a, o, c) {
    switch (
      ((this.cooldown = Math.max(0, this.cooldown - t)),
      (this.cdSplash = Math.max(0, this.cdSplash - t)),
      this.mode)
    ) {
      case "room":
        this.stepRoom(t, n, c);
        break;
      case "enter":
        this.stepEnter(t, o);
        break;
      case "climb":
        this.stepClimb(t);
        break;
      case "fall":
        this.stepFall(t, n, o);
        break;
      default:
        this.stepOcean(t, n, a, o);
    }
  }
  roomFree(t, n, a) {
    const o = zl + 0.02,
      c = this.ladderDown && t > dn.dx0 + 0.2 && t < dn.dx1 - 0.2,
      u = t > dn.sx0 + o && t < dn.sx1 - o;
    if (n < o && (!(u && n > -3 + 0.35) || (n < 0 && !u))) return !1;
    if (n >= o && n < o + 0) return !0;
    if (t < o || t > dn.W - o) return !1;
    if (n > dn.L - o && !(c && n < dn.L + 0.6)) return n <= dn.L - o;
    for (const f of a)
      if (
        !(
          f.name === "ladder-coil" ||
          f.name === "mug" ||
          (f.y0 > 1.2 && f.name === "lamp")
        ) &&
        t > f.x0 - zl &&
        t < f.x1 + zl &&
        n > f.z0 - zl &&
        n < f.z1 + zl &&
        f.y0 < 1
      )
        return !1;
    return !0;
  }
  stepRoom(t, n, a) {
    const o = -Math.sin(this.yaw),
      c = -Math.cos(this.yaw),
      u = -c,
      f = o;
    let h = o * n.fwd + u * n.side,
      p = c * n.fwd + f * n.side;
    const m = Math.hypot(h, p);
    m > 0 && ((h /= m), (p /= m));
    const v = 2.1 * (n.sprint ? 1.5 : 1);
    this.speedNow = m > 0 ? v : 0;
    const _ = this.rx + h * v * t,
      y = this.rz + p * v * t;
    this.roomFree(_, y, a)
      ? ((this.rx = _), (this.rz = y))
      : this.roomFree(_, this.rz, a)
        ? (this.rx = _)
        : this.roomFree(this.rx, y, a) && (this.rz = y),
      this.rz < -3 + 0.4 && (this.rz = -3 + 0.4),
      (this.bob += this.speedNow * t * 2.4),
      this.rz > dn.L - 0.32 &&
        !this.ladderDown &&
        m > 0 &&
        p > 0 &&
        this.cooldown <= 0 &&
        (this.say(
          "The drop is too far. A rope ladder lies coiled by the door. Press E beside it to let it down.",
        ),
        (this.cooldown = 6)),
      this.ladderDown &&
        this.rz > dn.L + 0.12 &&
        this.rx > dn.dx0 + 0.2 &&
        this.rx < dn.dx1 - 0.2 &&
        this.beginEnter(h, p, v);
  }
  beginEnter(t, n, a) {
    const o = Pu(this.rx, this.eyeRoomY, this.rz);
    this.p.set(o[0], o[1], o[2]),
      this.v.set(0, -Math.max(1.2, n * a), 0),
      (this.mode = "enter"),
      (this.tTrans = 0),
      (this.frame = 0),
      (this.pitchFrom = this.pitch),
      this.ev.push({ t: "enter" }),
      (this.grounded = !1);
  }
  stepEnter(t, n) {
    this.tTrans += t;
    const a = Nn(this.tTrans / dx, 0, 1),
      o = a * a * (3 - 2 * a);
    (this.frame = o),
      (this.pitch = this.pitchFrom * (1 - o)),
      (this.v.y -= 9.81 * o * t),
      this.p.addScaledVector(this.v, t),
      (this.p.x = Nn(this.p.x, po.x0 + 0.35, po.x1 - 0.35)),
      (this.p.z = Nn(this.p.z, po.z0 + 0.35, po.z1 - 0.35)),
      a >= 1 && ((this.mode = "fall"), (this.frame = 1));
  }
  stepFall(t, n, a) {
    (this.v.y -= 9.81 * t), (this.v.x *= 1 - t * 0.2);
    const o = -Math.sin(this.yaw),
      c = -Math.cos(this.yaw);
    (this.v.x += (o * n.fwd - c * n.side) * 1.5 * t),
      (this.v.z += (c * n.fwd + o * n.side) * 1.5 * t),
      this.p.addScaledVector(this.v, t);
    const u = Oa(this.p.x, this.p.z, a);
    if (this.p.y < u + 0.2 && this.v.y < 0) {
      const f = -this.v.y;
      this.ev.push({ t: "splash", x: this.p.x, z: this.p.z, p: f }),
        (this.v.y *= 0.22),
        (this.v.x *= 0.5),
        (this.v.z *= 0.5),
        (this.mode = "ocean"),
        (this.underwater = !0);
    }
  }
  stepClimb(t) {
    this.tTrans += t;
    const n = Nn(this.tTrans / dx, 0, 1),
      a = n * n * (3 - 2 * n);
    (this.frame = 1 - a),
      this.p.lerpVectors(this.from, this.toP, a),
      (this.yaw = this.yawFrom + (this.yawTo - this.yawFrom) * a),
      (this.pitch = this.pitchFrom * (1 - a)),
      n >= 1 &&
        ((this.mode = "room"),
        (this.frame = 0),
        (this.rx = 2),
        (this.rz = dn.L - 0.55),
        (this.yaw = this.yawTo),
        (this.pitch = 0),
        this.v.set(0, 0, 0),
        this.ev.push({ t: "back" }));
  }
  beginClimb() {
    (this.mode = "climb"), (this.tTrans = 0), this.from.copy(this.p);
    const t = Pu(2, hx, dn.L - 0.55);
    this.toP.set(t[0], t[1], t[2]),
      (this.yawFrom = this.yaw),
      (this.pitchFrom = this.pitch),
      (this.yawTo = Math.round(this.yaw / (Math.PI * 2)) * Math.PI * 2),
      this.v.set(0, 0, 0);
  }
  stepOcean(t, n, a, o) {
    const c = this.p,
      u = this.v,
      f = Oa(c.x, c.z, o),
      h = f - c.y;
    (this.vw = Number.isNaN(this.lastH)
      ? 0
      : Nn((f - this.lastH) / Math.max(t, 1e-4), -4, 4)),
      (this.lastH = f);
    const p = this.underwater,
      m = this.v.y < -2.5,
      v = h > 0.02;
    (this.underwater = v),
      v !== p &&
        this.ev.push({
          t: v ? "dive" : "surface",
          x: c.x,
          z: c.z,
          p: Math.abs(u.y),
        });
    const _ = c.y > f + 0.35,
      y = _ ? 1.15 : 0.2;
    this.ey += (y - this.ey) * Math.min(1, t * 5);
    const S = { x: c.x, y: c.y - this.ey, z: c.z },
      b = Math.cos(this.pitch),
      M = -Math.sin(this.yaw) * b,
      x = Math.sin(this.pitch),
      w = -Math.cos(this.yaw) * b,
      R = Math.cos(this.yaw),
      T = -Math.sin(this.yaw),
      O = n.fwd !== 0 || n.side !== 0 || n.up !== 0,
      D = this.grounded && _,
      U = bA(this.stamina, this.tired, n.sprint, O, t);
    (this.stamina = U.stamina), (this.tired = U.tired);
    let I =
      (U.run ? 5.5 : 3) * (this.tired ? 0.72 : 1) * (this.cold > 0.7 ? 0.8 : 1);
    D && (I = U.run ? 4.2 : 2.4), !v && !D && (I *= 0.8);
    let C = M * n.fwd + R * n.side,
      A = x * n.fwd + n.up,
      F = w * n.fwd + T * n.side;
    D && (A = 0);
    const j = Math.hypot(C, A, F);
    j > 1 && ((C /= j), (A /= j), (F /= j)), (this.speedNow = j * I);
    const W = Math.min(1, t * (v ? 2 : D ? 8 : 1.2));
    v || D
      ? ((u.x += (C * I - u.x) * W), (u.z += (F * I - u.z) * W))
      : ((u.x += (C * I - u.x) * t * 0.6), (u.z += (F * I - u.z) * t * 0.6));
    const q = v ? 1.5 : D ? 0 : 0.05;
    if (v) {
      (u.y += (A * I - u.y) * W * (n.up !== 0 || n.fwd !== 0 ? 1 : 0)),
        (u.y -= u.y * Math.min(1, t * q) * (n.up !== 0 || n.fwd !== 0 ? 0 : 1));
      const nt = a || (n.fwd > 0 && this.pitch < -0.25) || n.up < 0;
      (u.y += 0.7 * t),
        h < 0.35 && !nt && (u.y = this.vw + (f + 0.22 - c.y) * 12);
    } else if (!D && n.up < 0) {
      u.y = -2.5;
    } else
      D
        ? (u.y -= 9.81 * t)
        : ((u.y -= 9.81 * t),
          h > -0.35 &&
            u.y < 0.3 &&
            !m &&
            (u.y = this.vw + (f + 0.22 - c.y) * 12),
          n.up > 0 &&
            h > -0.45 &&
            h < 0.1 &&
            this.cooldown <= 0 &&
            ((u.y = 3.6), (this.cooldown = 0.7)));
    D && n.up > 0 && this.cooldown <= 0 && ((u.y = 3.8), (this.cooldown = 0.5)),
      c.addScaledVector(u, t),
      (S.x = c.x),
      (S.y = c.y - this.ey),
      (S.z = c.z);
    const et = S.y,
      P = this.world.resolve(S, _ ? 0.45 : 0.5);
    if (((this.grounded = !1), P)) {
      const nt = S.x - c.x,
        xt = S.y + this.ey - c.y,
        Y = S.z - c.z;
      if (
        ((c.x = S.x),
        (c.y = S.y + this.ey),
        (c.z = S.z),
        xt > 0.001 &&
          S.y - et > 5e-4 &&
          Math.abs(xt) >= Math.hypot(nt, Y) * 0.5)
      )
        (this.grounded = !0),
          u.y < -4 && this.ev.push({ t: "thud", p: -u.y }),
          u.y < 0 && (u.y = 0);
      else {
        const ut = Math.hypot(nt, xt, Y) || 1,
          bt = (u.x * nt + u.y * xt + u.z * Y) / ut;
        bt < 0 &&
          ((u.x -= (nt / ut) * bt),
          (u.y -= (xt / ut) * bt),
          (u.z -= (Y / ut) * bt));
      }
    }
    c.y < -1395 && ((c.y = -1395), u.y < 0 && (u.y = 0)),
      this.ladderDown &&
        Math.abs(c.x - (za + 0.45)) < 0.9 &&
        Math.abs(c.z - ia) < 0.75 &&
        c.y > -3.2 &&
        c.y < Es + 0.2 &&
        (n.up > 0 || n.fwd > 0) &&
        c.y > f - 1.5 &&
        ((u.y += (2 - u.y) * Math.min(1, t * 6)),
        (c.x += (za + 0.45 - c.x) * Math.min(1, t * 4)),
        (c.z += (ia - c.z) * Math.min(1, t * 4)),
        c.y > Es - 0.25 && Math.abs(c.z - ia) < 0.45 && this.beginClimb());
    const k = -c.y,
      dt = h > 0.1;
    dt
      ? (this.breath = Math.max(
          0,
          this.breath - (t / 480) * (U.run ? 1.15 : 1),
        ))
      : (this.breath = Math.min(1, this.breath + t / 18));
    const mt = Bu(k);
    this.cold = 0,
      k > 538 && dt
        ? (this.abyssLeft = Math.max(0, this.abyssLeft - t))
        : (this.abyssLeft = Math.min(120, this.abyssLeft + t * 2)),
      (this.bob += t * 1.6);
  }
  toOcean(t, n, a, o = 0, c = 0) {
    (this.mode = "ocean"),
      (this.frame = 1),
      this.p.set(t, n, a),
      this.v.set(0, 0, 0),
      (this.yaw = o),
      (this.pitch = c);
  }
  toRoom() {
    (this.mode = "room"),
      (this.frame = 0),
      (this.rx = 2),
      (this.rz = 0.6),
      (this.yaw = Math.PI),
      (this.pitch = 0);
  }
}
