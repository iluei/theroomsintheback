// person(): the game's articulated human model (stand-in written for this build: the original file was not available).
// Origin at the feet, faces +z. Legs use a two-bone solver so standing, walking, crouching and sitting all keep feet on the floor.
import * as THREE from "three";

export interface PersonOpts { seed: number; blur?: boolean; female?: boolean }
export interface PoseArgs { phase: number; speed: number; crouch: number; sit: number; sitY: number; headYaw: number; headPitch: number; talk: number; t: number }
export interface Person { root: THREE.Group; pose(p: Partial<PoseArgs>): void; setBlur(a: number): void; fade(a: number): void; dispose(): void }

const SKINS = [0xf0c8a0, 0xd9a577, 0xb98056, 0x8a5a3c, 0x5e3a28, 0xe8b99a];
const HAIRS = [0x1a1410, 0x3b2a1c, 0x6a4a2a, 0xa07a40, 0x777777, 0x20150f];
const SHIRTS = [0x6b7f8f, 0x8f4a3c, 0x4f6b4a, 0xc9b27a, 0x3d4466, 0x9a9a92, 0x7a4f6b, 0xb08a52];
const PANTS = [0x2d3140, 0x3b3226, 0x4a4a48, 0x26302b, 0x5a4a3a];
const rnd = (s: number) => { let t = (s + 0x6d2b79f5) >>> 0; return () => { t = (t + 0x6d2b79f5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
const A = 0.43, B = 0.43, ANK = 0.07;

export function person(o: PersonOpts): Person {
  const r = rnd(o.seed * 7919 + 13), pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const geos: THREE.BufferGeometry[] = [], mats: THREE.Material[] = [];
  const mat = (c: number, rough = 0.85) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: rough }); mats.push(m); return m; };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => { geos.push(g); const x = new THREE.Mesh(g, m); x.castShadow = true; return x; };
  const skin = mat(pick(SKINS), 0.7), hairM = mat(pick(HAIRS), 0.9), shirt = mat(pick(SHIRTS)), pants = mat(pick(PANTS)), shoe = mat(0x1c1a18, 0.6);
  const root = new THREE.Group(), hips = new THREE.Group(); root.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  const chest = mesh(new THREE.CylinderGeometry(o.female ? 0.15 : 0.17, 0.14, 0.52, 14), shirt); chest.position.y = 0.27; torso.add(chest);
  const shoulders = mesh(new THREE.CapsuleGeometry(0.075, o.female ? 0.26 : 0.32, 4, 8), shirt); shoulders.rotation.z = Math.PI / 2; shoulders.position.y = 0.5; torso.add(shoulders);
  const pelvis = mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.16, 12), pants); pelvis.position.y = 0.02; hips.add(pelvis);
  const neck = mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 8), skin); neck.position.y = 0.57; torso.add(neck);
  const head = new THREE.Group(); head.position.y = 0.66; torso.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.105, 18, 14), skin); skull.scale.set(0.92, 1.12, 1); skull.position.y = 0.06; head.add(skull);
  const hair = mesh(new THREE.SphereGeometry(0.11, 16, 10, 0, Math.PI * 2, 0, Math.PI * (o.female ? 0.62 : 0.5)), hairM); hair.scale.set(0.96, 1.14, 1.04); hair.position.set(0, 0.065, -0.012); head.add(hair);
  if (o.female) { const bun = mesh(new THREE.CapsuleGeometry(0.09, 0.14, 4, 8), hairM); bun.position.set(0, -0.02, -0.07); head.add(bun); }
  const face = new THREE.Group(); head.add(face);
  const eyeM = mat(0x15110f, 0.4);
  for (const sx of [-1, 1]) {
    const e = mesh(new THREE.SphereGeometry(0.014, 8, 6), eyeM); e.position.set(sx * 0.04, 0.08, 0.095); face.add(e);
    const br = mesh(new THREE.BoxGeometry(0.04, 0.008, 0.01), hairM); br.position.set(sx * 0.04, 0.105, 0.098); face.add(br);
  }
  const nose = mesh(new THREE.ConeGeometry(0.014, 0.04, 6), skin); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.052, 0.108); face.add(nose);
  const mouth = mesh(new THREE.BoxGeometry(0.04, 0.007, 0.008), mat(0x7a3a35)); mouth.position.set(0, 0.016, 0.098); face.add(mouth);
  for (const sx of [-1, 1]) { const ear = mesh(new THREE.SphereGeometry(0.02, 6, 6), skin); ear.position.set(sx * 0.098, 0.06, 0); face.add(ear); }
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const g = cv.getContext("2d")!, gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, "rgba(255,255,255,0.95)"); gr.addColorStop(0.6, "rgba(255,255,255,0.45)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const smudgeTex = new THREE.CanvasTexture(cv); const smudges: THREE.Mesh[] = [];
  const skinCol = (skin as THREE.MeshStandardMaterial).color;
  for (let i = 0; i < 3; i++) {
    const m = new THREE.MeshBasicMaterial({ map: smudgeTex, color: skinCol.clone().multiplyScalar(i === 0 ? 0.55 : 0.4), transparent: true, depthWrite: false, opacity: 0 }); mats.push(m);
    const s = mesh(new THREE.PlaneGeometry(0.27 - i * 0.02, 0.3 - i * 0.02), m); s.position.set((i - 1) * 0.012, 0.06, 0.112 + i * 0.002); s.castShadow = false; head.add(s); smudges.push(s);
  }
  const setBlur = (a: number) => { face.visible = a < 0.5; smudges.forEach((s) => ((s.material as THREE.MeshBasicMaterial).opacity = a)); };
  setBlur(o.blur ? 1 : 0);
  const arm = (sx: number) => {
    const sh = new THREE.Group(); sh.position.set(sx * 0.215, 0.5, 0); torso.add(sh);
    const up = mesh(new THREE.CapsuleGeometry(0.047, 0.22, 4, 8), shirt); up.position.y = -0.17; sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.31; sh.add(el);
    const fo = mesh(new THREE.CapsuleGeometry(0.04, 0.2, 4, 8), skin); fo.position.y = -0.15; el.add(fo);
    const hand = mesh(new THREE.SphereGeometry(0.045, 8, 6), skin); hand.position.y = -0.3; hand.scale.set(0.8, 1.1, 0.6); el.add(hand);
    return { sh, el };
  };
  const arms = [arm(-1), arm(1)];
  const leg = (sx: number) => {
    const th = new THREE.Group(); th.position.set(sx * 0.085, 0, 0); hips.add(th);
    const t = mesh(new THREE.CapsuleGeometry(0.075, A - 0.15, 4, 8), pants); t.position.y = -A / 2; th.add(t);
    const kn = new THREE.Group(); kn.position.y = -A; th.add(kn);
    const s = mesh(new THREE.CapsuleGeometry(0.06, B - 0.12, 4, 8), pants); s.position.y = -B / 2; kn.add(s);
    const ft = mesh(new THREE.BoxGeometry(0.09, 0.06, 0.24), shoe); ft.position.set(0, -B - 0.02, 0.05); kn.add(ft);
    return { th, kn };
  };
  const legs = [leg(-1), leg(1)];
  const ik = (hipY: number, f: number, fy: number) => {
    const dx = f, dy = hipY - fy, D = Math.min(Math.hypot(dx, dy), A + B - 0.002), al = Math.atan2(dx, dy);
    const be = Math.acos(Math.max(-1, Math.min(1, (A * A + D * D - B * B) / (2 * A * D)))), ga = Math.acos(Math.max(-1, Math.min(1, (A * A + B * B - D * D) / (2 * A * B))));
    return { thigh: -(al + be), knee: Math.PI - ga };
  };
  const st: PoseArgs = { phase: 0, speed: 0, crouch: 0, sit: 0, sitY: 0.5, headYaw: 0, headPitch: 0, talk: 0, t: 0 };
  const pose = (p: Partial<PoseArgs>) => {
    Object.assign(st, p);
    const walk = Math.min(1, st.speed / 2.2) * (1 - st.sit), amp = 0.22 * Math.min(1.5, st.speed / 2.2);
    const standHip = A + B + ANK, crouchHip = 0.62, sitHip = st.sitY + 0.13;
    const hipY = standHip + (crouchHip - standHip) * st.crouch * (1 - st.sit) + (sitHip - standHip) * st.sit;
    hips.position.y = hipY;
    for (let i = 0; i < 2; i++) {
      const ph = st.phase + i * Math.PI, s = Math.sin(ph), lift = Math.max(0, Math.cos(ph)) * 0.09 * walk;
      const f = s * amp * walk + st.sit * 0.36 + st.crouch * (1 - st.sit) * 0.12 * (i ? 1 : -0.6), fy = ANK + lift;
      const r2 = ik(hipY, f, fy); legs[i].th.rotation.x = r2.thigh; legs[i].kn.rotation.x = r2.knee;
      const a = arms[i], sw = -s * amp * 1.6 * walk * (i ? 1 : 1);
      const seated = st.sit > 0.5;
      a.sh.rotation.x = seated ? -0.85 - 0.1 * Math.sin(st.t * 1.3 + i) : sw * 0.6 - 0.05 + st.crouch * -0.3;
      a.el.rotation.x = seated ? -1.0 + st.talk * 0.35 * Math.sin(st.t * 5 + i * 2) : -0.2 + (sw < 0 ? sw * 0.5 : 0) - st.crouch * 0.4;
      a.sh.rotation.z = (i ? 1 : -1) * 0.06;
    }
    torso.rotation.x = 0.04 * st.sit + 0.1 * st.crouch * (1 - st.sit) + Math.sin(st.t * 1.1) * 0.006;
    torso.rotation.y = Math.sin(st.phase) * 0.08 * walk;
    head.rotation.y = st.headYaw + (st.talk > 0 ? Math.sin(st.t * 2.3) * 0.12 * st.talk : 0); head.rotation.x = st.headPitch - torso.rotation.x;
  };
  pose({});
  const fade = (a: number) => { for (const m of mats) { if (smudges.some((s2) => s2.material === m)) { (m as THREE.MeshBasicMaterial).opacity = (o.blur ? 1 : 0) * a; continue; } m.transparent = a < 0.999; m.opacity = a; m.depthWrite = a > 0.5; } root.visible = a > 0.01; };
  return { root, pose, setBlur, fade, dispose() { geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); smudgeTex.dispose(); } };
}
