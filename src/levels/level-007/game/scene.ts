// @ts-nocheck (came from the old trench build, hence the short untyped names)
// Level 7: Scene setup, chunk streaming and drawing.
import { Scene as Zx, Group as ho, Mesh as Oe, BoxGeometry as ra, MeshBasicMaterial as Vp, ShaderMaterial as Tn, Vector2 as De, Matrix4 as Be, Quaternion as xi, Vector3 as $, InstancedMesh as C3, Texture as zn } from "three";
import { cultist as __cultist } from "../../../shared/people/cultist";
import { FA, Fd, HA, QA, WA, ZA, gx, iw, qA, rw, tw, vx } from "./visuals";
import { CA, DA, EA, LA, NA, s1 } from "./mesher";
import { Cp, Oa, ji } from "./core";
import { co, iA, nA, nx } from "./world";
import { $e } from "./gb";

export const go = () => new Promise((r) => setTimeout(r, 16));

export async function Z3(r, t, n) {
  await go();
  try {
    await Promise.race([
      r.compileAsync(t, n),
      new Promise((a) => setTimeout(a, 6e3)),
    ]);
  } catch {}
}

const uo = 360;

export class ow {
  constructor(t, n, a) {
    (this.renderer = t),
      (this.world = n),
      (this.low = a),
      (this.U = HA()),
      (this.room = EA()),
      (this.sky = qA(this.U)),
      (this.spray = iw(this.U, uo)),
      (Cp.length = 0);
    for (const o of n.coves) Cp.push(o);
  }
  renderer;
  scene = new Zx();
  U;
  post;
  room;
  roomGroup = new ho();
  sky;
  water;
  waterMat;
  motes;
  spray;
  ladder;
  coil;
  thing = new ho();
  eyeMat;
  cultMeshes = [];
  itemMeshes = new Map();
  noteMeshes = [];
  mats = [];
  geos = [];
  doorMats = [];
  rockMat;
  instMat;
  propGeo = new Map();
  loaded = new Map();
  stamps = [];
  sp = {
    vel: new Float32Array(uo * 3),
    life: new Float32Array(uo),
    max: new Float32Array(uo),
    next: 0,
  };
  low;
  world;
  propsLoaded = 0;
  own(t) {
    return this.mats.push(t), t;
  }
  geo(t) {
    return this.geos.push(t), t;
  }
  async build(t) {
    const n = this.U,
      a = this.world,
      o = this.scene;
    (n.uLow.value = this.low ? 1 : 0),
      o.add(this.sky.mesh),
      this.mats.push(this.sky.mat),
      (this.waterMat = this.own(vx(n, this.low))),
      (this.water = new Oe(this.geo(gx(this.low)), this.waterMat)),
      (this.water.frustumCulled = !1),
      (this.water.renderOrder = 1),
      o.add(this.water),
      a.islands.forEach((D, U) => {
        const I = Math.max(...D.shore);
        n.uIsl.value[U].set(D.cx, D.cz, I, D.kind === "pool" ? 30 : 0);
        for (let C = 0; C < 16; C++) n.uShore.value[U * 16 + C] = D.shore[C];
      }),
      a.coves
        .slice(0, 2)
        .forEach((D, U) => n.uCove.value[U].set(D[0], D[1], D[2], D[3])),
      t(0.1),
      await go(),
      (this.rockMat = this.own(Fd(n))),
      (this.instMat = this.own(Fd(n)));
    const c = this.own(Fd(n, { cave: !0 })),
      u = a.cave;
    n.uCaveL.value.set(
      u.sx + u.dx * u.len * 0.3,
      u.sy,
      u.sz + u.dz * u.len * 0.3,
    ),
      c.uniforms.uCaveA.value.set(u.sx, u.sy, u.sz, 0),
      c.uniforms.uCaveB.value.set(u.dx, u.dz, u.r, 0);
    let f = 0;
    for (const D of a.bodies) {
      const U = new Oe(this.geo(D.gb.geometry()), this.rockMat);
      o.add(U),
        ++f % 6 === 0 && (t(0.1 + 0.4 * (f / a.bodies.length)), await go());
    }
    (this.bed = new Oe(nx(a.height).geometry(), this.rockMat)),
      (this.bed.frustumCulled = !1),
      o.add(this.bed),
      (this.bedH = a.height);
    for (const D of a.islands)
      D.decor.n && o.add(new Oe(this.geo(D.decor.geometry()), this.rockMat));
    o.add(new Oe(this.geo(a.pipeGB.geometry()), this.rockMat)),
      o.add(new Oe(this.geo(a.doorGB.geometry()), this.rockMat));
    const h = new Oe(this.geo(u.gb.geometry()), this.rockMat);
    o.add(h),
      o.add(new Oe(this.geo(u.glow.geometry()), this.own(WA(n)))),
      t(0.55),
      await go();
    const p = this.room,
      m = FA();
    this.roomGroup.position.set(ji.x, ji.y, ji.z),
      this.roomGroup.quaternion.copy(s1),
      this.roomGroup.updateMatrixWorld(!0);
    const v = (D, U, I = 0) => {
      const C = this.own(ZA(n, U, m));
      this.doorMats.push(C);
      const A = new Oe(this.geo(D.geometry()), C);
      return (A.renderOrder = I), this.roomGroup.add(A), A;
    };
    v(p.shell, 0),
      v(p.carpet, 1),
      v(p.wood, 2),
      v(p.metal, 3),
      v(p.books, 7),
      v(p.lampTube, 4),
      v(p.puddle, 5, 2),
      v(p.decal, 6, 3),
      (this.coil = v(p.coil, 8));
    const _ = new Oe(this.geo(p.housing.geometry()), this.own(QA(n)));
    this.roomGroup.add(_),
      o.add(this.roomGroup),
      (this.ladder = new Oe(this.geo(p.ladder().geometry()), this.rockMat)),
      (this.ladder.visible = !1),
      o.add(this.ladder);
    const y = { almond: CA(), battery: DA() };
    for (const D of Object.values(y)) this.geos.push(D);
    for (const D of a.items) {
      const U = new Oe(y[D.id], this.rockMat);
      U.position.set(D.x, D.y, D.z),
        U.scale.setScalar(2.2),
        (U.rotation.y = D.x),
        this.itemMeshes.set(D.key, U),
        o.add(U);
    }
    const S = new ra(0.2, 0.01, 0.27);
    S.translate(0, 0.005, 0), this.geos.push(S);
    const b = this.own(new Vp({ color: 13616808 }));
    for (const D of a.notes) {
      const U = new Oe(S, b);
      U.position.set(D.x, D.y + 0, D.z),
        (U.visible = !1),
        this.noteMeshes.push(U),
        o.add(U);
    }
    t(0.7), await go();
    a.cultists.forEach((D, i) => {
      const rig = __cultist(i, i === 0 ? "priest" : i < 3 ? "guard" : "worshipper", this.rockMat, this.geos);
      rig.root.position.set(D.x, D.y, D.z); rig.root.rotation.y = D.yaw;
      this.cultMeshes.push(rig); o.add(rig.root);
    });
    const x = LA(),
      w = NA();
    this.geos.push(x, w),
      (this.eyeMat = this.own(
        new Tn({
          uniforms: { ...n },
          vertexShader:
            "varying vec3 vWp; varying vec3 vCol; void main(){ vWp=(modelMatrix*vec4(position,1.)).xyz; vCol=color; gl_Position=projectionMatrix*viewMatrix*vec4(vWp,1.); }",
          fragmentShader:
            "uniform vec3 uCam; varying vec3 vWp; varying vec3 vCol; void main(){ float d=length(vWp-uCam); vec3 c=vCol*exp(-d*0.007)*1.4; gl_FragColor=vec4(c,1.); }",
          vertexColors: !0,
        }),
      ));
    (() => {
      const G = () => new $e(),
        skin = [0.045, 0.05, 0.06],
        bone = [0.55, 0.53, 0.45];
      const loft = (g, rows, c, fl) => {
        g.color(c[0], c[1], c[2], 0);
        const N = 20,
          R = rows.map(([z, rx, ry, y]) =>
            Array.from({ length: N }, (_, i) => {
              const A = (i / N) * 6.2832,
                C = Math.cos(A),
                S = Math.sin(A),
                f = S * fl > 0 ? 0.22 : 1,
                l = Math.hypot(C / rx, S / ry) || 1;
              return g.vert(
                C * rx,
                y + S * ry * f,
                z,
                C / rx / l,
                S / ry / l,
                0,
              );
            }),
          );
        for (let j = 0; j < R.length - 1; j++)
          for (let i = 0; i < N; i++) {
            const k = (i + 1) % N;
            g.idx.push(
              R[j][i],
              R[j][k],
              R[j + 1][k],
              R[j][i],
              R[j + 1][k],
              R[j + 1][i],
            );
          }
      };
      const teeth = (g, dir, z0, w) => {
        g.color(bone[0], bone[1], bone[2], 0);
        for (let k = 0; k < 22; k++) {
          const u = k / 21,
            z = z0 + u * (8.4 - z0),
            x = w * (1 - u * u * 0.82),
            len = (k % 3 ? 0.55 : 1.15) * (1 - u * 0.25);
          for (const s of [-1, 1])
            g.cyl(
              [s * x, 0, z],
              [s * x * 0.93, dir * len, z + 0.12],
              0.11,
              0.008,
              6,
              !1,
            );
        }
      };
      const skull = G(),
        jaw = G(),
        mesh = (g) => new Oe(this.geo(g.geometry()), this.rockMat);
      loft(
        skull,
        [
          [-2, 2.3, 2.4, 0.3],
          [0, 2.6, 2.6, 0.5],
          [1.8, 2.1, 2.1, 0.55],
          [3.6, 1.45, 1.35, 0.35],
          [6, 1, 0.85, 0.2],
          [8, 0.65, 0.55, 0.15],
          [9.2, 0.05, 0.05, 0.1],
        ],
        skin,
        -1,
      );
      teeth(skull, -1, 1.2, 1.7);
      for (const s of [-1, 1]) {
        skull.color(0.11, 0.12, 0.13, 0),
          skull.sphere([s * 1.9, 1.35, 1.7], 0.55, 0.75, 0.75, 14),
          skull.color(0.002, 0.002, 0.002, 0),
          skull.sphere([s * 2.22, 1.35, 1.75], 0.3, 0.52, 0.52, 14),
          skull.color(0.8, 0.82, 0.8, 0),
          skull.sphere([s * 2.52, 1.5, 1.95], 0.06, 0.06, 0.06, 6);
        skull.color(0.012, 0.012, 0.016, 0);
        for (let k = 0; k < 5; k++)
          skull.cyl(
            [s * 2.45, -0.1, -0.4 - k * 0.32],
            [s * 2.2, 1, -0.8 - k * 0.32],
            0.07,
            0.03,
            5,
            !1,
          );
      }
      loft(
        jaw,
        [
          [0, 2.2, 1.5, 0],
          [2, 1.9, 1.3, 0],
          [4.5, 1.2, 0.9, 0],
          [7, 0.75, 0.6, 0],
          [8.9, 0.05, 0.05, 0],
        ],
        skin,
        1,
      );
      teeth(jaw, 1, 1, 1.6);
      const head = new ho(),
        J = new ho();
      J.add(mesh(jaw)), J.position.set(0, -0.15, 0), head.add(mesh(skull), J);
      this.thing.add(head);
      const segs = [];
      for (let k = 0; k < 18; k++) {
        const g = G(),
          f = (j) => Math.max(0.12, 2.5 * Math.pow(1 - j / 19, 0.9)),
          r = f(k),
          r2 = f(k + 1),
          S = new ho();
        loft(
          g,
          [
            [-2, r2 * 0.8, r2 * 0.92, 0],
            [0, (r + r2) / 2, (r + r2) * 0.56, 0],
            [1.6, r * 0.85, r * 0.98, 0],
          ],
          skin,
          0,
        );
        g.color(0.03, 0.033, 0.042, 0);
        if (k < 16)
          g.cyl(
            [0, r * 0.8, 0],
            [0, r + (k == 5 ? 3 : 0.9), -1.4],
            0.35,
            0.01,
            4,
            !1,
          );
        if (k == 2 || k == 9)
          for (const s of [-1, 1])
            g.cyl(
              [s * r * 0.7, -r * 0.5, 0],
              [s * (r + 3.2), -r - 1.2, -2.6],
              0.7,
              0.03,
              4,
              !0,
            );
        if (k == 17)
          for (const s of [-1, 1])
            g.cyl([0, 0, -1], [0, s * 3, -4.2], 0.6, 0.02, 4, !0);
        S.add(mesh(g)), this.thing.add(S), segs.push(S);
      }
      this.thing.rig = { head, J, segs, trail: [], w: 0, cry: 0 };
    })(),
      (this.thing.visible = !1),
      o.add(this.thing),
      (this.motes = tw(n, this.low ? 260 : 700)),
      o.add(this.motes.points),
      o.add(this.spray.points),
      this.mats.push(this.motes.mat, this.spray.mat);
    for (const D of iA) this.propGeo.set(D, nA(D).geometry());
    this.setLow(this.low, !0);
    const O = new De();
    this.renderer.getDrawingBufferSize(O),
      (this.post = new rw(n, O.x, O.y)),
      t(0.8);
  }
  setLow(t, n = !1) {
    if (((this.low = t), (this.U.uLow.value = t ? 1 : 0), !n)) {
      const a = this.waterMat;
      (this.waterMat = vx(this.U, t)),
        (this.water.material = this.waterMat),
        a.dispose();
      const o = this.water.geometry;
      (this.water.geometry = gx(t)), o.dispose();
    }
    this.post && (this.post.mat.uniforms.uShafts.value = t ? 0 : 1);
  }
  resize(t, n) {
    this.post?.resize(t, n);
    const a = n / 2 / Math.tan((75 * Math.PI) / 360);
    for (const o of [this.motes?.mat, this.spray.mat])
      o && (o.uniforms.uScale.value = a);
  }
  chunkDist(t, n) {
    const [a, o, c] = t.split(",").map(Number),
      u = a * co,
      f = o * co,
      h = c * co;
    return Math.hypot(
      Math.max(u - n.x, 0, n.x - (u + co)),
      Math.max(f - n.y, 0, n.y - (f + co)),
      Math.max(h - n.z, 0, n.z - (h + co)),
    );
  }
  streamProps(t, n, a = 230) {
    for (const [f, h] of this.loaded)
      if (this.chunkDist(f, t) > a * 1.25) {
        for (const p of h) this.scene.remove(p), p.dispose();
        this.loaded.delete(f), this.propsLoaded--;
      }
    const o = performance.now();
    let c = 0;
    const u = [];
    for (const f of this.world.chunks.keys())
      if (!this.loaded.has(f)) {
        const h = this.chunkDist(f, t);
        h < a && u.push([f, h]);
      }
    u.sort((f, h) => f[1] - h[1]);
    for (const [f] of u) {
      if (c > 0 && performance.now() - o > n) break;
      this.loadChunk(f), c++;
    }
    return u.length - c;
  }
  loadChunk(t) {
    const n = this.world.chunks.get(t),
      a = new Map();
    for (const v of n) (a.get(v.kind) ?? a.set(v.kind, []).get(v.kind)).push(v);
    const o = [],
      c = new Be(),
      u = new xi(),
      f = new xi(),
      h = new $(0, 1, 0),
      p = new $(),
      m = new $();
    for (const [v, _] of a) {
      const y = new C3(this.propGeo.get(v), this.instMat, _.length);
      _.forEach((S, b) => {
        p.set(S.nx, S.ny, S.nz).normalize(),
          u.setFromUnitVectors(h, p),
          f.setFromAxisAngle(h, S.yaw),
          u.multiply(f),
          c.compose(new $(S.x, S.y, S.z), u, m.setScalar(S.scale)),
          y.setMatrixAt(b, c);
      }),
        (y.instanceMatrix.needsUpdate = !0),
        y.computeBoundingSphere(),
        this.scene.add(y),
        o.push(y);
    }
    this.loaded.set(t, o), this.propsLoaded++;
  }
  settleProps(t, n = 230) {
    let a = 0;
    for (; this.streamProps(t, 1e9, n) > 0 && a++ < 100; );
  }
  addStamp(t, n, a, o, c, u = 1.6) {
    this.stamps.length >= 32 && this.stamps.shift(),
      this.stamps.push({ x: t, z: n, r: a, r1: a * u, a: o, age: 0, life: c });
  }
  emit(t, n, a, o, c, u, f, h, p) {
    const m = this.sp,
      v = m.next;
    (m.next = (m.next + 1) % uo),
      (this.spray.pos[v * 3] = t),
      (this.spray.pos[v * 3 + 1] = n),
      (this.spray.pos[v * 3 + 2] = a),
      (m.vel[v * 3] = o),
      (m.vel[v * 3 + 1] = c),
      (m.vel[v * 3 + 2] = u),
      (m.life[v] = h),
      (m.max[v] = h),
      (this.spray.size[v] = f),
      (this.spray.kind[v] = p);
  }
  splashAt(t, n, a, o) {
    const c = Oa(t, n, o),
      u = Math.min(90, 14 + Math.floor(a * 6));
    for (let f = 0; f < u; f++) {
      const h = Math.random() * 6.283,
        p = (0.5 + Math.random()) * (1 + a * 0.18);
      this.emit(
        t,
        c + 0.1,
        n,
        Math.cos(h) * p * 0.8,
        1.5 + Math.random() * (2 + a * 0.35),
        Math.sin(h) * p * 0.8,
        0.06 + Math.random() * 0.1,
        0.8 + Math.random() * 0.8,
        0,
      );
    }
    for (let f = 0; f < Math.min(40, a * 3); f++)
      this.emit(
        t + (Math.random() - 0.5),
        c - 0.3 - Math.random(),
        n + (Math.random() - 0.5),
        0,
        0.8 + Math.random(),
        0,
        0.05 + Math.random() * 0.08,
        2.5 + Math.random() * 2,
        1,
      );
    this.addStamp(t, n, 1.2 + a * 0.18, 0.62, 5.5, 2.6),
      this.addStamp(t, n, 0.7, 0.7, 3, 3);
  }
  updateParticles(t, n) {
    const a = this.sp,
      o = this.spray.pos,
      c = this.spray.al;
    for (let h = 0; h < uo; h++) {
      if (a.life[h] <= 0) {
        c[h] = 0;
        continue;
      }
      a.life[h] -= t;
      const p = this.spray.kind[h];
      p < 0.5
        ? (a.vel[h * 3 + 1] -= 9.81 * t)
        : ((a.vel[h * 3 + 1] += (0.7 - a.vel[h * 3 + 1]) * t * 1.2),
          (a.vel[h * 3] += (Math.random() - 0.5) * t * 0.6)),
        (o[h * 3] += a.vel[h * 3] * t),
        (o[h * 3 + 1] += a.vel[h * 3 + 1] * t),
        (o[h * 3 + 2] += a.vel[h * 3 + 2] * t);
      const m = Oa(o[h * 3], o[h * 3 + 2], n);
      p < 0.5 && o[h * 3 + 1] < m && a.vel[h * 3 + 1] < 0 && (a.life[h] = 0),
        p > 0.5 && o[h * 3 + 1] > m && (a.life[h] = 0),
        (c[h] =
          Math.min(1, (a.life[h] / a.max[h]) * 2) * (p < 0.5 ? 0.85 : 0.45));
    }
    const u = this.spray.points.geometry;
    for (const h of ["position", "aSize", "aAlpha", "aKind"])
      u.getAttribute(h).needsUpdate = !0;
    for (const h of this.stamps) h.age += t;
    this.stamps = this.stamps.filter((h) => h.age < h.life);
    const f = this.U.uFoam.value;
    (this.U.uFoamN.value = this.stamps.length),
      this.stamps.forEach((h, p) => {
        const m = h.age / h.life;
        f[p].set(
          h.x,
          h.z,
          h.r + (h.r1 - h.r) * Math.min(1, h.age / Math.max(0.4, h.life * 0.5)),
          h.a * Math.pow(1 - m, 1.4) * Math.min(1, h.age * 8),
        );
      });
  }
  bed;
  bedH;
  bedAt = [0, 0];
  deep = [];
  follow(t) {
    (this.water.visible = t.y > -60), (this.bed.visible = t.y < -0.3);
    for (const n of this.deep) n.visible = t.y < -0.3;
    Math.hypot(t.x - this.bedAt[0], t.z - this.bedAt[1]) < 96 ||
      ((this.bedAt = [Math.round(t.x / 72) * 72, Math.round(t.z / 72) * 72]),
      this.bed.geometry.dispose(),
      (this.bed.geometry = nx(
        this.bedH,
        this.bedAt[0],
        this.bedAt[1],
      ).geometry()));
  }
  render(t) {
    this.follow(t.position), this.post.render(this.renderer, this.scene, t);
  }
  dispose() {
    for (const [, t] of this.loaded) for (const n of t) n.dispose();
    for (const t of this.propGeo.values()) t.dispose();
    for (const t of this.geos) t.dispose();
    for (const t of this.mats) t.dispose();
    this.post?.dispose(), this.water.geometry.dispose();
    for (const t of Object.keys(this.U)) {
      const n = this.U[t].value;
      n instanceof zn && n.dispose();
    }
  }
}
