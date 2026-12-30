// 👁️



import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Skin = (g: THREE.BufferGeometry, color: number, glow?: boolean) => THREE.Mesh;
const standard: Skin = (g, color, glow) => {
  const vertexColors = !!g.getAttribute("color"), o = { color: vertexColors ? 0xffffff : color, vertexColors };
  return new THREE.Mesh(g, glow ? new THREE.MeshBasicMaterial(o) : new THREE.MeshStandardMaterial({ ...o, roughness: 0.4 }));
};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
let s = 77;
const rnd = (a = 0, b = 1) => a + (b - a) * ((s = (s * 16807) % 2147483647) / 2147483647);
const C = (hex: number) => new THREE.Color(hex);
const mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;

function paint(g: THREE.BufferGeometry, f: (p: THREE.Vector3, i: number, out: THREE.Color) => void) {
  const at = g.getAttribute("position"), a = new Float32Array(at.count * 3), p = V(0, 0, 0), c = new THREE.Color();
  for (let i = 0; i < at.count; i++) { f(p.fromBufferAttribute(at, i), i, c); a.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}

function strand(pts: THREE.Vector3[], r0: number, r1: number, color: number, seg = 20, sides = 6, gnarl = 0.22) {
  const curve = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(curve, seg, 1, sides, false);
  const at = g.getAttribute("position"), p = V(0, 0, 0), mid = V(0, 0, 0), phase = rnd(0, 6.28);
  for (let i = 0; i < at.count; i++) {
    const q = Math.floor(i / (sides + 1)) / seg;
    curve.getPointAt(q, mid);
    p.fromBufferAttribute(at, i).sub(mid).multiplyScalar(mix(r0, r1, q) * (1 + Math.sin(q * 34 + phase) * gnarl * 0.6 + Math.sin(q * 13 + phase * 2) * gnarl)).add(mid);
    at.setXYZ(i, p.x, p.y, p.z);
  }
  const base = C(color);
  return paint(g, (_, i, c) => { const q = Math.floor(i / (sides + 1)) / seg; c.copy(base).multiplyScalar(0.85 + Math.sin(q * 27 + phase) * 0.22 + q * 0.2); });
}
const bundle = (skin: Skin, parts: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(parts)!; parts.forEach((p) => p.dispose());
  return skin(g, 0xffffff);
};

export function eyeball(skin: Skin, r: number, veins = 22, iris = 0x6a7a3a): THREE.Group {
  const g = new THREE.Group();
  const ball = new THREE.SphereGeometry(r, 72, 64);
  const at = ball.getAttribute("position"), uv = ball.getAttribute("uv"), p = V(0, 0, 0);
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    const lon = Math.atan2(-p.z, p.x), v = 1 - uv.getY(i), th = Math.PI * Math.pow(Math.min(1, Math.max(0, v)), 1.6);
    const bulge = r * (1 + 0.075 * Math.max(0, 1 - (th / 0.6) ** 2));
    at.setXYZ(i, Math.sin(th) * Math.cos(lon) * bulge, Math.sin(th) * Math.sin(lon) * bulge, Math.cos(th) * bulge);
  }
  ball.computeVertexNormals();
  const white = C(0xcfc6b8), blush = C(0x9a5a50), meat = C(0x45141a), ic = C(iris), gold = C(0xa8802c), dark = C(0x120c0a), black = C(0x010101);
  paint(ball, (q, _, c) => {
    const th = Math.acos(THREE.MathUtils.clamp(q.z / q.length(), -1, 1)), ph = Math.atan2(q.y, q.x);
    const fibre = Math.sin(ph * 23 + Math.sin(th * 31)) * 0.5 + Math.sin(ph * 57 + th * 19) * 0.5;
    if (th < 0.19) c.copy(black);
    else if (th < 0.53) c.copy(gold).lerp(ic, smooth(th, 0.21 + fibre * 0.03, 0.34)).multiplyScalar(1 + fibre * 0.45).lerp(dark, smooth(th, 0.45, 0.53));
    else {
      const blotch = Math.sin(q.x * 7 / r + q.y * 3 / r) * Math.sin(q.y * 8 / r - q.z * 5 / r);
      c.copy(dark).lerp(white, smooth(th, 0.53, 0.64)).lerp(blush, THREE.MathUtils.clamp(smooth(th, 0.9, 2.2) + blotch * 0.22, 0, 1)).lerp(meat, smooth(th, 2.0, 2.6));
    }
  });
  g.add(skin(ball, 0xffffff));
  for (const [x, y, k] of [[0.13, 0.15, 0.042], [-0.09, -0.07, 0.017]]) {
    const lens = skin(new THREE.SphereGeometry(r * k, 8, 6), 0xffffff, true);
    lens.position.set(r * x, r * y, r * 1.062); g.add(lens);
  }
  const net: THREE.BufferGeometry[] = [];
  const vein = (lon: number, lat: number, w: number, steps: number, color: number, fork: boolean) => {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k < steps && lat > 0.66; k++) {
      pts.push(V(Math.sin(lat) * Math.cos(lon), Math.sin(lat) * Math.sin(lon), Math.cos(lat)).multiplyScalar(r * 1.003));
      if (fork && k === 2) vein(lon, lat, w * 0.6, 5, color, false);
      lat -= rnd(0.14, 0.3); lon += rnd(-0.3, 0.3);
    }
    if (pts.length > 2) net.push(strand(pts, w, w * 0.15, color, 14, 4));
  };
  for (let i = 0; i < veins; i++) vein(rnd(0, 6.28), Math.PI - rnd(0.2, 1), r * rnd(0.009, 0.026), 9, i % 3 ? 0x7a1a1c : 0x45183a, true);
  g.add(bundle(skin, net));
  return g;
}

export interface Watcher { group: THREE.Group; radius: number; update(t: number): void }
export function makeWatcher(skin: Skin = standard): Watcher {
  const group = new THREE.Group(), r = 1.35;
  group.add(eyeball(skin, r, 38, 0x4e7672));
  const tails: THREE.Group[] = [];
  const hang = (a: number, q: number, z: number, len: number, parts: THREE.BufferGeometry[]) => {
    const pivot = new THREE.Group(); pivot.position.set(Math.cos(a) * q, Math.sin(a) * q, z);
    pivot.add(bundle(skin, parts)); group.add(pivot); tails.push(pivot);
    return len;
  };
  const trail = (a: number, len: number, flare: number) => [V(0, 0, 0), ...[1, 2, 3, 4, 5].map((k) =>
    V(Math.cos(a) * flare * Math.sin(k * 0.55) + rnd(-0.22, 0.22), Math.sin(a) * flare * Math.sin(k * 0.55) - k * k * 0.065 + rnd(-0.16, 0.16), -len * (k / 5)))];
  hang(0, 0, -r * 0.85, 5, [0, 1, 2].map((k) => {
    const pts = [0, 1, 2, 3, 4, 5, 6].map((i) => { const w = i * 1.15 + k * 2.09, rr = 0.2 * (1 - i / 8); return V(Math.cos(w) * rr, Math.sin(w) * rr - i * i * 0.05, -i * 0.8); });
    return strand(pts, 0.2, 0.03, [0x9a7a68, 0x7a2a30, 0x8a5250][k], 40, 9, 0.12);
  }));
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 6.283 + rnd(-0.15, 0.15), back = rnd(0.45, 0.85), q = r * Math.cos(back * 0.7), len = rnd(1.8, 4);
    const pts = trail(a, len, rnd(0.25, 0.7));
    const parts = [strand(pts, rnd(0.06, 0.13), 0.008, [0x7c2226, 0x9a5a54, 0x4a1c38][i % 3], 28, 7)];
    const from = pts[2];
    parts.push(strand([from, from.clone().add(V(Math.cos(a + 1) * 0.3, Math.sin(a + 1) * 0.3 - 0.1, -0.5)), from.clone().add(V(Math.cos(a + 1.4) * 0.45, Math.sin(a + 1.4) * 0.4 - 0.5, -1.1))], 0.035, 0.005, 0x6a2026, 12, 5));
    hang(a, q, -r * Math.sin(back * 0.7) - 0.15, len, parts);
  }
  return {
    group, radius: r,
    update(t) { tails.forEach((p, i) => { p.rotation.set(Math.sin(t * 0.55 + i) * 0.11, Math.cos(t * 0.45 + i * 2.1) * 0.13, Math.sin(t * 0.3 + i) * 0.05); }); },
  };
}

export interface LimbGoal { i: number; tip: THREE.Vector3; via?: THREE.Vector3 }
export interface StriderPose {
  surface?: (x: number, z: number) => number;
  wall?: number;
  rear?: number;
  stoop?: number;
  limbs?: LimbGoal[];
}
export interface Strider { group: THREE.Group; update(t: number, speed: number, pose?: StriderPose): void }
const LEGS = 8, SPREAD = 2.3, SAMPLES = 33;
const TALL = 2.5, STOOP = 1.0;
export function makeStrider(skin: Skin = standard): Strider {
  const group = new THREE.Group();
  const body = new THREE.Group(); body.position.y = TALL; group.add(body);
  body.add(eyeball(skin, 0.7, 24, 0x7a3c24));
  const roots = bundle(skin, Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * 6.283;
    return strand([V(Math.cos(a) * 0.3, -0.34, Math.sin(a) * 0.3 - 0.14), V(Math.cos(a + 1) * 0.2, -0.56 - rnd(0, 0.1), Math.sin(a + 1) * 0.2 - 0.1), V(Math.cos(a + 2.3) * 0.27, -0.42, Math.sin(a + 2.3) * 0.27 - 0.1)], 0.07, 0.045, [0x7a1e26, 0xa4565a, 0x42142a][i % 3], 12, 6);
  }));
  roots.scale.setScalar(1.25); body.add(roots);
  const limbs = Array.from({ length: LEGS }, (_, i) => {
    const R0 = 0.078, R1 = 0.008;
    const line = (f: (q: number) => THREE.Vector3, n = 12) => Array.from({ length: n + 1 }, (_, j) => f(j / n));
    const parts = [strand(line((q) => V(0, q, 0), 6), R0, R1, 0x8c2a32, 40, 7, 0.16)];
    for (let k = 0; k < 3; k++)
      parts.push(strand(line((q) => { const w = q * 11 + k * 2.1 + i, rr = mix(R0, R1, q) * (1.05 + Math.max(0, Math.sin(q * 9 + k * 2 + i)) * 0.9); return V(Math.cos(w) * rr, q, Math.sin(w) * rr); }, 20), R0 * 0.3, R1 * 0.5, [0xb8404a, 0xc0706a, 0x5a1628][k], 40, 4));
    for (let k = 0; k < 6; k++) {
      const w = k * 1.047 + i, l = rnd(0.07, 0.17);
      parts.push(strand([V(0, 0.9, 0), V(Math.cos(w) * l * 0.5, 0.96, Math.sin(w) * l * 0.5), V(Math.cos(w + 0.6) * l, 1, Math.sin(w + 0.6) * l)], 0.016, 0.003, 0xa8404a, 8, 4));
    }
    const mesh = bundle(skin, parts); mesh.frustumCulled = false; group.add(mesh);
    const g = mesh.geometry, at = g.getAttribute("position") as THREE.BufferAttribute, nm = g.getAttribute("normal") as THREE.BufferAttribute;
    at.setUsage(THREE.DynamicDrawUsage); nm.setUsage(THREE.DynamicDrawUsage);
    const a = ((i + 0.5) / LEGS) * Math.PI * 2;
    return { a, at, nm, base: Float32Array.from(at.array), norm: Float32Array.from(nm.array), pos: V(0, 0, 0), from: V(0, 0, 0), to: V(0, 0, 0), k: 1, dur: 0.2 };
  });
  const frames = Array.from({ length: SAMPLES }, () => ({ p: V(0, 0, 0), t: V(0, 0, 0), s: V(0, 0, 0), u: V(0, 0, 0) }));
  const bend = (l: (typeof limbs)[number], curve: THREE.Curve<THREE.Vector3>, sway: number, phase: number) => {
    frames.forEach((f, k) => {
      const q = k / (SAMPLES - 1), w = Math.sin(q * Math.PI) * sway;
      curve.getPoint(q, f.p);
      f.p.x += Math.sin(q * 8 - phase) * w; f.p.y += Math.sin(q * 6 - phase * 0.8) * w * 0.6; f.p.z += Math.cos(q * 7 - phase * 1.1) * w;
    });
    frames.forEach((f, k) => {
      f.t.copy(frames[Math.min(k + 1, SAMPLES - 1)].p).sub(frames[Math.max(k - 1, 0)].p).normalize();
      if (k) f.s.copy(frames[k - 1].s); else f.s.set(-Math.sin(l.a), 0, Math.cos(l.a));
      f.s.addScaledVector(f.t, -f.s.dot(f.t)).normalize();
      f.u.crossVectors(f.s, f.t);
    });
    const P = l.at.array as Float32Array, M = l.nm.array as Float32Array;
    for (let i = 0; i < P.length; i += 3) {
      const x = l.base[i], q = THREE.MathUtils.clamp(l.base[i + 1], 0, 1) * (SAMPLES - 1), z = l.base[i + 2];
      const k = Math.min(SAMPLES - 2, q | 0), m = q - k, A = frames[k], B = frames[k + 1], F = m < 0.5 ? A : B;
      P[i] = mix(A.p.x + A.s.x * x + A.u.x * z, B.p.x + B.s.x * x + B.u.x * z, m);
      P[i + 1] = mix(A.p.y + A.s.y * x + A.u.y * z, B.p.y + B.s.y * x + B.u.y * z, m);
      P[i + 2] = mix(A.p.z + A.s.z * x + A.u.z * z, B.p.z + B.s.z * x + B.u.z * z, m);
      const nx = l.norm[i], ny = l.norm[i + 1], nz = l.norm[i + 2];
      M[i] = F.s.x * nx + F.t.x * ny + F.u.x * nz; M[i + 1] = F.s.y * nx + F.t.y * ny + F.u.y * nz; M[i + 2] = F.s.z * nx + F.t.z * ny + F.u.z * nz;
    }
    l.at.needsUpdate = l.nm.needsUpdate = true;
  };
  const hip = V(0, 0, 0), foot = V(0, 0, 0), via = V(0, 0, 0), c1 = V(0, 0, 0), c2 = V(0, 0, 0);
  const vel = V(0, 0, 0), was = V(0, 0, 0), step = V(0, 0, 0), home = V(0, 0, 0);
  let last = -1, lift = 0;
  group.userData.legs = limbs;
  return {
    group,
    update(t, speed, pose = {}) {
      const dt = last < 0 ? 0 : Math.min(0.1, t - last), fresh = last < 0 || was.distanceTo(group.position) > 3;
      last = t;
      if (fresh) vel.set(0, 0, 0);
      else if (dt > 0) vel.lerp(step.copy(group.position).sub(was).divideScalar(dt), Math.min(1, dt * 12));
      was.copy(group.position);
      const pace = vel.length(), swing = THREE.MathUtils.clamp(0.3 - pace * 0.022, 0.11, 0.3);
      const rear = pose.rear ?? 0;
      lift += (limbs.filter((l) => l.k < 1).length / LEGS - lift) * Math.min(1, dt * 10);
      body.position.set(0, TALL - (pose.stoop ?? 0) * STOOP + lift * 0.22 + Math.sin(t * 1.7) * 0.025 + rear * 0.3, -rear * 0.25);
      body.rotation.z = Math.sin(t * 1.3) * 0.03 * (1 - rear); body.rotation.x = rear ? -rear * 0.3 : Math.min(0.3, pace * 0.035) + Math.sin(t * 0.7) * 0.04;
      group.updateMatrixWorld(true);
      const rest = (l: (typeof limbs)[number]) => {
        const c = Math.cos(l.a), sn = Math.sin(l.a);
        if (pose.wall !== undefined) return group.localToWorld(home.set(c * 1.9, 0.75 + sn * 1.2, pose.wall));
        let reachOut = SPREAD;
        for (;;) {
          home.set(c * reachOut, 0, sn * reachOut);
          if ((pose.stoop ?? 0) > 0.5) home.z = Math.min(home.z, 1.3);
          group.localToWorld(home);
          const y = pose.surface ? pose.surface(home.x, home.z) - group.position.y : 0;
          if (y > -0.7 || reachOut < 0.6) { home.y = group.position.y + THREE.MathUtils.clamp(y, -0.9, 1.0); return home; }
          reachOut -= 0.25;
        }
      };
      const busy = [0, 1].map((s) => limbs.some((l, i) => i % 2 === s && l.k < 0.75));
      const late = limbs.map((l, i) => ({ l, i, e: l.pos.distanceTo(rest(l)) })).sort((p, q) => q.e - p.e);
      for (const { l, i, e } of late) {
        if (fresh) { l.pos.copy(rest(l)); l.k = 1; continue; }
        if (l.k >= 1 && e > 0.3 + Math.min(0.5, pace * 0.07) && (!busy[1 - (i % 2)] || e > 1.8)) { l.k = 0; l.dur = swing; l.from.copy(l.pos); busy[i % 2] = true; }
      }
      limbs.forEach((l, i) => {
        const c = Math.cos(l.a), sn = Math.sin(l.a);
        hip.set(c * 0.32, body.position.y - 0.52, sn * 0.32 - 0.1 + body.position.z);
        if (l.k < 1) {
          l.k = Math.min(1, l.k + dt / l.dur);
          rest(l); l.to.copy(home).addScaledVector(vel, l.dur * (1 - l.k) + l.dur * 0.6);
          if (pose.surface && pose.wall === undefined) l.to.y = THREE.MathUtils.clamp(pose.surface(l.to.x, l.to.z), group.position.y - 0.9, group.position.y + 1);
          const q = l.k * l.k * (3 - 2 * l.k);
          l.pos.lerpVectors(l.from, l.to, q); l.pos.y += Math.sin(q * Math.PI) * (0.35 + Math.min(0.5, pace * 0.07));
        }
        group.worldToLocal(foot.copy(l.pos));
        const goal = pose.limbs?.find((q) => q.i === i);
        if (goal) { group.worldToLocal(foot.copy(goal.tip)); l.pos.copy(goal.tip); l.k = 1; }
        const sway = goal ? 0.04 : l.k < 1 ? 0.09 : 0.025;
        if (goal?.via) {
          group.worldToLocal(via.copy(goal.via));
          c1.copy(via).sub(foot).setLength(1.1).add(via); c1.y += 0.5;
          const path = new THREE.CurvePath<THREE.Vector3>();
          path.add(new THREE.QuadraticBezierCurve3(hip, c1, via)); path.add(new THREE.LineCurve3(via, foot));
          bend(l, path, 0, 0);
        } else {
          const arch = goal ? 0.9 : 1.5;
          c1.copy(hip).lerp(foot, 0.3); c1.y = Math.max(hip.y, foot.y) + arch;
          c2.copy(hip).lerp(foot, 0.85); c2.y += arch * 0.9;
          bend(l, new THREE.CubicBezierCurve3(hip, c1, c2, foot), sway, t * (2 + speed * 0.5) + i * 1.9);
        }
      });
    },
  };
}

export function makeBurnedStrider(skin: Skin = standard): THREE.Group {
  const group = new THREE.Group();
  const noise = (p: THREE.Vector3) => Math.sin(p.x * 9 + Math.sin(p.z * 7)) * Math.sin(p.y * 11 + p.x * 4) * Math.sin(p.z * 8 - p.y * 5);
  const grain = (p: THREE.Vector3) => { const h = Math.sin(Math.floor(p.x * 34) * 12.9898 + Math.floor(p.y * 34) * 78.233 + Math.floor(p.z * 34) * 37.719) * 43758.5453; return h - Math.floor(h); };
  const crust = (p: THREE.Vector3, c: THREE.Color) => {
    const n = noise(p), g = grain(p);
    c.setRGB(0.006, 0.005, 0.004).multiplyScalar(0.5 + g * 2.2);
    if (g > 0.93 && n > 0) c.setRGB(0.09, 0.085, 0.08);
    if (Math.abs(n) < 0.025 && g < 0.35) c.setRGB(0.07, 0.009, 0.004);
  };
  const char = (g: THREE.BufferGeometry) => paint(g, (p, _, c) => crust(p, c));
  const R = 0.7, ball = new THREE.SphereGeometry(R, 56, 40), at = ball.getAttribute("position"), p = V(0, 0, 0);
  const split = V(0.35, 0.8, 0.45).normalize();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    const dir = p.clone().normalize(), hole = smooth(dir.dot(split), 0.72, 0.98);
    p.multiplyScalar(1 + noise(p) * 0.11 + Math.sin(p.x * 23) * Math.sin(p.z * 19) * 0.025 - hole * 0.42);
    p.y *= p.y < 0 ? 0.45 : 0.82;
    at.setXYZ(i, p.x, p.y + R * 0.42, p.z);
  }
  ball.computeVertexNormals();
  paint(ball, (q, _, c) => {
    const dir = q.clone().sub(V(0, R * 0.42, 0)).normalize(), n = noise(q);
    crust(q, c);
    const look = dir.dot(V(0, 0.15, 1).normalize());
    if (look > 0.86) c.setRGB(0.05, 0.047, 0.04).multiplyScalar(look > 0.965 ? 0.25 : 1 + n * 0.5);
    else if (look > 0.8) c.setRGB(0.05, 0.02, 0.012);
    const hole = dir.dot(split);
    if (hole > 0.9) c.setRGB(0.03, 0.004, 0.003).multiplyScalar(1 - smooth(hole, 0.92, 0.99) * 0.85);
  });
  group.add(skin(ball, 0xffffff));
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < LEGS; i++) {
    const a = ((i + 0.5) / LEGS) * 6.283 + rnd(-0.2, 0.2);
    const P = (r: number, y: number, w = 0) => V(Math.cos(a + w) * r, y, Math.sin(a + w) * r);
    const curled = i % 3 !== 1, snapped = i === 4;
    const pts = snapped ? [P(0.45, 0.25), P(0.9, 0.5), P(1.15, 0.3, 0.1)]
      : curled ? [P(0.45, 0.22), P(1.1, rnd(0.55, 0.8)), P(1.5, rnd(1.0, 1.35), 0.1), P(1.15, rnd(1.2, 1.5), 0.25), P(0.75, rnd(0.95, 1.15), 0.3)]
        : [P(0.45, 0.2), P(1.0, 0.55), P(1.55, 0.09, 0.08), P(2.1, 0.07, -0.05), P(2.5, 0.05, 0.2)];
    parts.push(char(strand(pts, 0.1, snapped ? 0.06 : 0.018, 0, 36, 7, 0.3)));
    const end = pts[pts.length - 1], before = pts[pts.length - 2], on = end.clone().sub(before).normalize();
    if (!snapped) for (let k = -1; k <= 1; k++)
      parts.push(char(strand([end, end.clone().addScaledVector(on, 0.14).add(V(k * 0.09, -0.02, -k * 0.05)), end.clone().addScaledVector(on, 0.2).add(V(k * 0.15, curled ? -0.14 : -0.03, -k * 0.08))], 0.02, 0.004, 0, 8, 4)));
  }
  parts.push(char(strand([V(1.4, 0.05, -0.6), V(1.8, 0.09, -0.9), V(2.0, 0.05, -1.35)], 0.055, 0.012, 0, 16, 6, 0.3)));
  for (let i = 0; i < 60; i++) {
    const a = rnd(0, 6.283), r = rnd(0.6, 2.2), x = Math.cos(a) * r, z = Math.sin(a) * r;
    parts.push(char(strand([V(x, 0.015, z), V(x + rnd(-0.1, 0.1), 0.03, z + rnd(-0.1, 0.1))], rnd(0.015, 0.035), 0.004, 0, 3, 4)));
  }
  group.add(bundle(skin, parts));
  const scorch = new THREE.RingGeometry(0.001, 1.6, 96, 10).rotateX(-Math.PI / 2), s = scorch.getAttribute("position");
  for (let i = 0; i < s.count; i++) { p.fromBufferAttribute(s, i); const a = Math.atan2(p.z, p.x), k = 1 + Math.sin(a * 5) * 0.13 + Math.sin(a * 11 + 2) * 0.08; s.setXYZ(i, p.x * k, 0, p.z * k); }
  paint(scorch, (q, _, c) => { c.setRGB(0.008, 0.007, 0.006).lerp(C(0x1c1b19), smooth(noise(q.clone().multiplyScalar(0.7)), 0.1, 0.6)); });
  group.add(skin(scorch, 0xffffff));
  const embers = Array.from({ length: 9 }, () => {
    const from = split.clone().add(V(rnd(-0.3, 0.3), rnd(-0.1, 0.1), rnd(-0.3, 0.3))).normalize().multiplyScalar(R * 0.62);
    from.y = from.y * 0.82 + R * 0.42;
    return paint(new THREE.TubeGeometry(new THREE.LineCurve3(from, from.clone().add(V(rnd(-0.09, 0.09), rnd(-0.02, 0.02), rnd(-0.09, 0.09)))), 2, 0.007, 4), (_, __, c) => { c.setRGB(0.5, 0.11, 0.01); });
  });
  const glow = mergeGeometries(embers)!; embers.forEach((g) => g.dispose());
  group.add(skin(glow, 0xffffff, true));
  return group;
}

export interface Swimmer { group: THREE.Group; update(t: number, moving: boolean): void }
export function makeSwimmer(skin: Skin = standard): Swimmer {
  const group = new THREE.Group();
  const eye = eyeball(skin, 0.22, 12, 0x2e8070); eye.position.y = 0.31; group.add(eye);
  const arms = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * 6.283 + 0.393, p = new THREE.Group(); p.position.y = 0.13;
    const at = (w: number, rr: number, y: number) => V(Math.cos(a + w) * rr, y, Math.sin(a + w) * rr);
    const pts = [at(0, 0.05, 0.05), at(0, 0.24, 0.05), at(0.05, 0.4, -0.06), at(0.2, 0.56, -0.105), at(0.5, 0.64, -0.09), at(0.72, 0.56, -0.04)];
    p.add(bundle(skin, [
      strand(pts, 0.058, 0.007, i % 2 ? 0x8a343e : 0xa87870, 32, 8, 0.12),
      strand(pts.map((q, k) => q.clone().add(V(0, 0.045 * (1 - k / 5.5), 0))), 0.014, 0.003, 0x4a1630, 28, 4),
    ]));
    group.add(p); return p;
  });
  return { group, update(t, moving) { arms.forEach((p, i) => { p.rotation.y = Math.sin(t * (moving ? 6 : 2) + i * 1.7) * 0.14; p.scale.y = 1 + Math.sin(t * (moving ? 7 : 1.5) + i) * 0.1; }); } };
}

export function makeDeadSwimmer(skin: Skin = standard): THREE.Group {
  const group = new THREE.Group(), R = 0.22, up = R * 0.62;
  const ball = new THREE.SphereGeometry(R, 48, 36), at = ball.getAttribute("position"), p = V(0, 0, 0);
  const look = V(0.6, 0.45, 0.65).normalize(), dent = V(-0.1, 1, 0.1).normalize(), d = V(0, 0, 0);
  const color = new Float32Array(at.count * 3), c = new THREE.Color();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i); d.copy(p).normalize();
    const crease = Math.sin(d.x * 13 + Math.sin(d.z * 8)) * Math.sin(d.y * 9 + d.z * 11), sunk = smooth(d.dot(dent), 0.55, 1), iris = d.dot(look);
    p.multiplyScalar(1 + crease * 0.035 - sunk * 0.42);
    p.y *= p.y < 0 ? 0.55 : 0.9; p.x *= 1.08;
    at.setXYZ(i, p.x, p.y + up, p.z);
    c.copy(C(0x8d877a)).lerp(C(0x5b3a3c), smooth(-iris + crease * 0.3, -0.2, 0.8)).multiplyScalar(0.8 + crease * 0.3);
    if (iris > 0.82) c.set(iris > 0.955 ? 0x14181a : iris > 0.93 ? 0x394744 : 0x6f8a82);
    else if (iris > 0.78) c.set(0x2c2a24);
    c.multiplyScalar(1 - sunk * 0.6);
    color.set([c.r, c.g, c.b], i * 3);
  }
  ball.setAttribute("color", new THREE.BufferAttribute(color, 3)); ball.computeVertexNormals();
  group.add(skin(ball, 0xffffff));
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283 + rnd(-0.25, 0.25), len = rnd(0.55, 0.9), turn = (i % 2 ? 1 : -1) * rnd(0.3, 1.3);
    const q = (k: number, y: number) => V(Math.cos(a + turn * k * k) * (0.12 + len * k), y, Math.sin(a + turn * k * k) * (0.12 + len * k));
    const pts = [V(Math.cos(a) * 0.09, up * 0.6, Math.sin(a) * 0.09), q(0.12, 0.05), q(0.35, 0.026), q(0.6, rnd(0.016, 0.05)), q(0.82, 0.014), q(1, 0.01)];
    parts.push(strand(pts, 0.045, 0.005, i % 2 ? 0x5e2c34 : 0x74564f, 32, 7, 0.3));
    parts.push(strand(pts.map((v, k) => v.clone().add(V(Math.sin(k * 2.3 + i) * 0.035, 0.012, Math.cos(k * 1.9 + i) * 0.035))), 0.012, 0.003, 0x2e101e, 28, 4));
  }
  group.add(bundle(skin, parts));
  const stain = new THREE.RingGeometry(0.001, 0.52, 64, 6).rotateX(-Math.PI / 2), s = stain.getAttribute("position");
  for (let i = 0; i < s.count; i++) { p.fromBufferAttribute(s, i); const a = Math.atan2(p.z, p.x), k = 1 + Math.sin(a * 3 + 1) * 0.2 + Math.sin(a * 7) * 0.09; s.setXYZ(i, p.x * k + 0.08, 0.002, p.z * k); }
  paint(stain, (v, _, out) => { out.set(0x1b0e0e).lerp(C(0x2a2320), smooth(Math.hypot(v.x - 0.08, v.z), 0.2, 0.55)); });
  group.add(skin(stain, 0xffffff));
  return group;
}

function burst(ctx: AudioContext, dest: AudioNode, noise: AudioBuffer, at: number, len: number, type: BiquadFilterType, freq: number, q: number, gain: number) {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + len * 0.15); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  src.connect(f); f.connect(g); g.connect(dest); src.start(at, Math.random() * 1.5); src.stop(at + len + 0.02);
}
export function striderRustle(ctx: AudioContext, dest: AudioNode, noise: AudioBuffer) {
  const t = ctx.currentTime;
  for (let limb = 0; limb < 3; limb++) {
    const at = t + limb * (0.09 + Math.random() * 0.05);
    const v = 0.7 + Math.random() * 0.5;
    burst(ctx, dest, noise, at, 0.016, "bandpass", 1300 + Math.random() * 900, 12, 0.7 * v);
    burst(ctx, dest, noise, at + 0.018, 0.09, "lowpass", 190 + Math.random() * 80, 2, 1.1 * v);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), s = at + 0.05;
    src.buffer = noise; f.type = "bandpass"; f.Q.value = 7;
    f.frequency.setValueAtTime(320 + Math.random() * 120, s); f.frequency.exponentialRampToValueAtTime(1100 + Math.random() * 500, s + 0.11);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.55 * v, s + 0.07); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.13);
    src.connect(f); f.connect(g); g.connect(dest); src.start(s, Math.random() * 1.5); src.stop(s + 0.15);
  }
  if (Math.random() < 0.25) for (let i = 0; i < 7; i++) burst(ctx, dest, noise, t + i * 0.028, 0.03, "bandpass", 520 + i * 35, 18, 0.6);
}
export function striderCreak(ctx: AudioContext, dest: AudioNode, noise: AudioBuffer) {
  const t = ctx.currentTime;
  for (let i = 0; i < 22; i++) burst(ctx, dest, noise, t + i * 0.035 + Math.random() * 0.03, 0.06, "bandpass", 240 + i * 14 + Math.random() * 90, 14, 0.9);
  burst(ctx, dest, noise, t + 0.2, 0.5, "lowpass", 160, 1, 0.7);
}
export function striderBang(ctx: AudioContext, dest: AudioNode, noise: AudioBuffer) {
  const t = ctx.currentTime;
  burst(ctx, dest, noise, t, 0.45, "lowpass", 130, 1.4, 1.6);
  burst(ctx, dest, noise, t + 0.004, 0.09, "bandpass", 900, 2, 0.8);
  for (let i = 0; i < 5; i++) burst(ctx, dest, noise, t + 0.1 + Math.random() * 0.35, 0.05, "bandpass", 2600 + Math.random() * 2000, 9, 0.18);
}
export function swimmerGurgle(ctx: AudioContext, dest: AudioNode, noise: AudioBuffer) {
  const t = ctx.currentTime;
  for (let i = 0; i < 16; i++) {
    const at = t + i * 0.07 + Math.random() * 0.05, o = ctx.createOscillator(), g = ctx.createGain(), f = 140 + Math.random() * 380;
    o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * (1.6 + Math.random()), at + 0.08);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.16, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
    o.connect(g); g.connect(dest); o.start(at); o.stop(at + 0.1);
  }
  burst(ctx, dest, noise, t, 1.1, "lowpass", 500, 3, 0.4);
}
