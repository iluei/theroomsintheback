import * as THREE from "three";

export interface Mangled {
  group: THREE.Group;

  update(t: number, dt: number, shown: number, floor: (x: number, z: number) => number): boolean;
  arm(tip: THREE.Vector3 | null, wrap: number, t: number): void;
  dispose(): void;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);


const hide = () => new THREE.ShaderMaterial({
  transparent: true, uniforms: { fade: { value: 0 } },
  vertexShader: "varying vec3 n, v; void main(){ vec4 p = modelViewMatrix*vec4(position,1.0); v = -p.xyz; n = normalMatrix*normal; gl_Position = projectionMatrix*p; }",
  fragmentShader: "uniform float fade; varying vec3 n, v; void main(){ float r = pow(1.0 - abs(dot(normalize(n), normalize(v))), 2.5); gl_FragColor = vec4(vec3(0.003,0.003,0.004) + vec3(0.07,0.068,0.075)*r, fade); }",
});


function limb(mat: THREE.Material, r0: number, r1: number, seg: number, sides = 7) {
  const n = (seg + 1) * (sides + 1), g = new THREE.BufferGeometry(), idx: number[] = [];
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  for (let i = 0; i < seg; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  const p = V(), d = V(), s = V(1, 0, 0), u = V(), q = V();
  return {
    mesh,
    bend(curve: THREE.Curve<THREE.Vector3>, knots = 0.18) {
      const P = g.attributes.position as THREE.BufferAttribute, N = g.attributes.normal as THREE.BufferAttribute;
      s.set(1, 0.01, 0);
      for (let i = 0; i <= seg; i++) {
        const k = i / seg;
        curve.getPoint(k, p); curve.getTangent(k, d);
        s.addScaledVector(d, -s.dot(d)).normalize(); u.crossVectors(s, d);
        const r = THREE.MathUtils.lerp(r0, r1, k) * (1 + knots * (Math.sin(k * 41 + r0 * 7) + Math.sin(k * 17)));
        for (let j = 0; j <= sides; j++) {
          const a = (j / sides) * 6.283, at = i * (sides + 1) + j;
          q.copy(s).multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a));
          N.setXYZ(at, q.x, q.y, q.z); P.setXYZ(at, p.x + q.x * r, p.y + q.y * r, p.z + q.z * r);
        }
      }
      P.needsUpdate = N.needsUpdate = true;
    },
  };
}

export const MANGLED_SIZE = 1.45;
export function makeMangled(): Mangled {
  const group = new THREE.Group(), owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T) => { owned.push(o); return o; };
  group.scale.setScalar(MANGLED_SIZE);
  const black = keep(hide());
  let seed = 9;
  const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const tube = (r0: number, r1: number, seg: number) => { const l = limb(black, r0, r1, seg); keep(l.mesh.geometry); group.add(l.mesh); return l; };

  
  const lump = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const g = keep(new THREE.IcosahedronGeometry(1, 3)), at = g.getAttribute("position") as THREE.BufferAttribute, p = V();
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i);
      p.multiplyScalar(1 + Math.sin(p.x * 7 + x) * Math.sin(p.y * 6 + y) * 0.22 + Math.sin(p.z * 11 + p.y * 9) * 0.12);
      at.setXYZ(i, p.x, p.y, p.z);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, black); m.position.set(x, y, z); m.scale.set(sx, sy, sz); group.add(m); return m;
  };
  const mass = [lump(0, 40, 0, 9, 7, 7), lump(-7, 42, -1, 6, 5, 5), lump(8, 41, -2, 7, 5, 6), lump(1, 46, -1, 8, 6, 6)];
  lump(-1, 34, 6, 3.6, 4.6, 3.4); lump(-1.3, 29.6, 7.4, 2.2, 3, 2.2);
  for (let i = 0; i < 26; i++) {
    const a = rnd(0, 6.283), from = V(Math.cos(a) * rnd(2, 8), rnd(34, 43), rnd(0, 6));
    tube(rnd(0.12, 0.35), 0.02, 14).bend(new THREE.CatmullRomCurve3([from, from.clone().add(V(Math.cos(a) * 2.5, rnd(-2, 1), 1.5)), from.clone().add(V(Math.cos(a) * 3.5, rnd(-7, -3), rnd(0, 3)))]), 0.3);
  }


  const hang = Array.from({ length: 9 }, (_, i) => ({ l: tube(rnd(0.6, 1.3), 0.04, 30), x: (i - 4) * 1.6 + rnd(-0.8, 0.8), z: rnd(0, 6), len: rnd(11, 22), ph: rnd(0, 6.28), curl: (i < 4 ? -1 : 1) * rnd(2, 6) }));


  const legs = [[-17, 8], [17, 7], [-11, -12], [12, -11], [-23, -3], [22, -4]].map(([x, z], i) => ({
    hip: V(x * 0.3, 40, z * 0.3), home: V(x, 0, z), up: tube(i < 4 ? 1.5 : 0.8, i < 4 ? 0.7 : 0.4, 24), low: tube(i < 4 ? 1.1 : 0.55, 0.12, 30),
    knee: lump(0, 0, 0, i < 4 ? 1.25 : 0.7, i < 4 ? 1.9 : 1.1, i < 4 ? 1.25 : 0.7), pos: V(), from: V(), to: V(), k: 1,
  }));

  const armPart = tube(1.5, 0.13, 70), fingers = Array.from({ length: 5 }, () => tube(0.09, 0.01, 40));
  const armMeshes = [armPart, ...fingers];
  const tip = V(), shoulder = V(1, 37, 5), w = V();
  let fresh = true;
  return {
    group,
    update(t, dt, shown, floor) {
      group.visible = shown > 0.005;
      black.uniforms.fade.value = shown;
      group.updateMatrixWorld(true);
      let landed = false, stepping = legs.filter((l) => l.k < 1).length;
      const bob = Math.sin(t * 0.7) * 0.6;
      mass.forEach((m, i) => m.scale.setComponent(1, [7, 5, 5, 6][i] * (1 + Math.sin(t * 0.9 + i) * 0.06)));
      for (const l of legs) {
        group.localToWorld(w.copy(l.home)); w.y = floor(w.x, w.z);
        if (fresh) l.pos.copy(w);
        else if (l.k >= 1 && stepping < 2 && l.pos.distanceTo(w) > 8 * MANGLED_SIZE) { l.k = 0; l.from.copy(l.pos); stepping++; }
        if (l.k < 1) {
          l.k = Math.min(1, l.k + dt / 1.5);
          group.localToWorld(l.to.copy(l.home).add(V(0, 0, 4))); l.to.y = floor(l.to.x, l.to.z);
          const q = l.k * l.k * (3 - 2 * l.k);
          l.pos.lerpVectors(l.from, l.to, q); l.pos.y += Math.sin(q * Math.PI) * 9 * MANGLED_SIZE;
          if (l.k >= 1) landed = true;
        }
        const foot = group.worldToLocal(l.pos.clone()), hip = l.hip.clone().setY(l.hip.y + bob);
        const knee = hip.clone().lerp(foot, 0.45); knee.x += l.home.x * 0.25; knee.z += l.home.z * 0.25; knee.y += 7;
        l.knee.position.copy(knee);
        l.up.bend(new THREE.LineCurve3(hip, knee)); l.low.bend(new THREE.LineCurve3(knee, foot), 0.25);
      }
      fresh = false;
      for (const h of hang) {
        const sway = Math.sin(t * 0.6 + h.ph), top = V(h.x, 37 + bob, h.z);
        h.l.bend(new THREE.CatmullRomCurve3([top, V(h.x * 1.2 + sway, 37 - h.len * 0.4, h.z + 2), V(h.x * 1.2 + h.curl * 0.5 + sway * 2, 37 - h.len * 0.85, h.z + 2 + Math.cos(t * 0.5 + h.ph) * 2), V(h.x * 1.2 + h.curl + sway * 2.5, 37 - h.len * 0.8 + Math.sin(t * 0.8 + h.ph) * 3, h.z + 3)]));
      }
      return landed;
    },
    arm(target, wrap, t) {
      for (const a of armMeshes) a.mesh.visible = !!target;
      if (!target) return;
      group.updateMatrixWorld(true);
      group.worldToLocal(tip.copy(target));
      const reach = tip.distanceTo(shoulder);
      armPart.bend(new THREE.CubicBezierCurve3(shoulder, shoulder.clone().add(V(0, -reach * 0.15, reach * 0.35)), tip.clone().lerp(shoulder, 0.18).add(V(Math.sin(t * 2) * 2, -5, 0)), tip.clone().add(V(0, -0.8 / MANGLED_SIZE, 0))), 0.14);
      fingers.forEach((f, i) => {
        const pts = Array.from({ length: 10 }, (_, k) => {
          const q = k / 9, a = i * 1.256 + q * 5.5 * wrap + t * 0.6, rr = (0.45 + (1 - wrap) * q * 2.5 + 0.35 * Math.sin(q * Math.PI)) / MANGLED_SIZE;
          return V(tip.x + Math.cos(a) * rr * Math.min(1, q * 3), tip.y + (-0.5 + q * (i % 2 ? 1.5 : 0.5)) / MANGLED_SIZE, tip.z + Math.sin(a) * rr * Math.min(1, q * 3));
        });
        f.bend(new THREE.CatmullRomCurve3(pts), 0.1);
      });
    },
    dispose() { for (const o of owned) o.dispose(); },
  };
}


export function mangledVoice(ctx: AudioContext, dest: AudioNode, noise: AudioBuffer, secs = 3.5) {
  const t = ctx.currentTime;
  const VOWELS = [[730, 1090], [270, 2290], [530, 1840], [570, 840], [300, 870], [660, 1720]];
  for (let v = 0; v < 4; v++) {
    const start = t + Math.random() * 0.9, len = secs * (0.55 + Math.random() * 0.45);
    const throat = ctx.createOscillator(), breath = ctx.createBufferSource(), mix = ctx.createGain(), breathGain = ctx.createGain(), out = ctx.createGain();
    throat.type = "sawtooth";
    const base = 70 + Math.random() * 190;
    throat.frequency.setValueAtTime(base, start);
    breath.buffer = noise; breath.loop = true; breathGain.gain.value = 0.7;
    throat.connect(mix); breath.connect(breathGain); breathGain.connect(mix);
    const formants = [0, 1].map((n) => { const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 9 - n * 2; mix.connect(f); f.connect(out); return f; });
    out.gain.setValueAtTime(0.0001, start);
    for (let at = start; at < start + len; at += 0.12 + Math.random() * 0.22) { 
      const vw = VOWELS[Math.floor(Math.random() * VOWELS.length)];
      formants.forEach((f, n) => f.frequency.linearRampToValueAtTime(vw[n] * (0.85 + Math.random() * 0.3), at));
      out.gain.linearRampToValueAtTime(0.03 + Math.random() * 0.2, at + 0.05);
      throat.frequency.linearRampToValueAtTime(base * (0.8 + Math.random() * 0.45), at);
    }
    out.gain.linearRampToValueAtTime(0.0001, start + len + 0.15);
    out.connect(dest); throat.start(start); breath.start(start, Math.random()); throat.stop(start + len + 0.2); breath.stop(start + len + 0.2);
  }
}
