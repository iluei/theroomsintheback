// Entity 2 "The Windows" (model, textures, behaviour, voice).
// Immobile. A window that is not blacked out shows a blurred landscape that feels familiar. Whispers. Within 1-2 m an arm pulls you in.
// Variants: 0 Newborn (vacant, compels you), 1 Occupied (dark silhouette that slowly fades), 2 Dying (unstable within 5-8 m).
// Counter: leave the area while affirming that you are here and accept it.
import * as THREE from "three";
/** the part of a level's audio engine this entity needs */
export interface Sound { ctx: AudioContext; noise: AudioBuffer; dry: AudioNode; wet: AudioNode; panner(): PannerNode }
export interface TrapSlot { id: string; x: number; z: number; y: number; nx: number; nz: number; tx: number; tz: number; w: number; h: number; variant: 0 | 1 | 2; seed: number }

class RNG {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0 || 0x1234567; }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length)]; }
}
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export interface E2Ctx {
  px: number; pz: number; yaw: number; dt: number; t: number; sound: Sound | null;
  say(m: string, t?: number): void;
  nudge(dyaw: number): void;
  grabbed(): void;
  displace(): void;
}
interface Inst {
  slot: TrapSlot; mesh: THREE.Mesh; mat: THREE.ShaderMaterial; blur: THREE.CanvasTexture; sharp: THREE.CanvasTexture; fig: THREE.CanvasTexture;
  arm: THREE.Group; held?: { x: number; y: number; z: number }; armMat: THREE.MeshBasicMaterial; armT: number; sharpV: number; spoke: number; line: boolean; linger: number; warned: boolean; esc: boolean;
  voice: Murmur | null; cx: number; cz: number;
}
const LINES = [
  ["It's the lake behind the house. You know that jetty.", "Light on the water, late summer. Why does it feel so close?"],
  ["Someone is standing in it. You almost know who.", "The figure is facing away from you. It hasn't moved."],
  ["The glass is warm. The edges of the picture are coming loose.", "Something is wrong with the colours at the edge."],
];
const SAFE = "I am here. I accept that. I am staying here.";

function landscape(seed: number, variant: number): { blur: HTMLCanvasElement; sharp: HTMLCanvasElement; fig: HTMLCanvasElement } {
  const r = new RNG(seed), W = 256, H = 192;
  const mk = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
  const sharp = mk(), g = sharp.getContext("2d")!;
  const pal = r.pick([["#bcd8f0", "#e9f2f8", "#7da66a", "#4d7a52"], ["#f0d9b0", "#fbefd8", "#a08a5a", "#6a5a3a"], ["#c9d6dc", "#eef1f2", "#8a9a8a", "#56685c"], ["#a9c4e8", "#f4f0e0", "#6f9f7f", "#3f6a5a"]]);
  const sky = g.createLinearGradient(0, 0, 0, H * 0.6); sky.addColorStop(0, pal[0]); sky.addColorStop(1, pal[1]);
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(255,255,255,0.8)"; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(r.range(0, W), r.range(10, 60), r.range(20, 50), r.range(5, 12), 0, 0, 7); g.fill(); }
  g.fillStyle = pal[2]; g.beginPath(); g.moveTo(0, H * 0.62); for (let x = 0; x <= W; x += 16) g.lineTo(x, H * 0.5 + Math.sin(x * 0.03 + seed) * 14 + r.range(-4, 4)); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  g.fillStyle = pal[3]; for (let i = 0; i < 16; i++) { const x = r.range(0, W), y = H * 0.55 + r.range(0, 20), s = r.range(8, 20); g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
  const hx = r.range(W * 0.3, W * 0.7); g.fillStyle = "#e8e0d0"; g.fillRect(hx, H * 0.55, 46, 26); g.fillStyle = "#8a4a3a"; g.beginPath(); g.moveTo(hx - 4, H * 0.55); g.lineTo(hx + 23, H * 0.55 - 20); g.lineTo(hx + 50, H * 0.55); g.fill();
  g.fillStyle = "#6f98b0"; g.fillRect(0, H * 0.78, W, H * 0.22); g.fillStyle = "rgba(255,255,255,0.35)"; for (let i = 0; i < 8; i++) g.fillRect(r.range(0, W), H * 0.8 + i * 6, r.range(20, 60), 2);
  const soft = (src: HTMLCanvasElement, f: number) => {
    const out = mk(), o = out.getContext("2d")!; let cur = src;
    for (const k of [f, f / 2]) { const t = document.createElement("canvas"); t.width = Math.max(8, W / k); t.height = Math.max(6, H / k); const tc = t.getContext("2d")!; tc.imageSmoothingEnabled = true; tc.drawImage(cur, 0, 0, t.width, t.height); cur = t; }
    o.imageSmoothingEnabled = true; o.drawImage(cur, 0, 0, W, H); return out;
  };
  const blur = soft(sharp, 8);
  const fig = mk(), fg = fig.getContext("2d")!;
  if (variant === 1) {
    fg.fillStyle = "#000"; const cx = W * r.range(0.4, 0.6);
    fg.beginPath(); fg.ellipse(cx, H * 0.3, 16, 20, 0, 0, 7); fg.fill();
    fg.beginPath(); fg.moveTo(cx - 14, H * 0.42); fg.quadraticCurveTo(cx - 48, H * 0.48, cx - 46, H); fg.lineTo(cx + 46, H); fg.quadraticCurveTo(cx + 48, H * 0.48, cx + 14, H * 0.42); fg.fill();
  }
  return { blur, sharp: soft(sharp, 2), fig: variant === 1 ? soft(fig, 6) : fig };
}
const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; };

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FS = `precision highp float; varying vec2 vUv;
uniform sampler2D uBlur; uniform sampler2D uSharp; uniform sampler2D uFig; uniform float uTime; uniform float uMode; uniform float uSharpV; uniform float uOcc; uniform float uWob;
void main(){
  vec2 uv = vUv;
  if (uMode > 1.5) { float a = uWob; uv += uWob * 0.03 * vec2(sin(uv.y * 18.0 + uTime * 3.1), cos(uv.x * 14.0 - uTime * 2.3)) + uWob * 0.012 * vec2(sin(uTime * 17.0 + uv.y * 60.0), 0.0); }
  vec3 b = texture2D(uBlur, uv).rgb, s = texture2D(uSharp, uv).rgb;
  vec3 col = mix(b, s, uSharpV);
  if (uMode > 1.5) col = vec3(texture2D(uBlur, uv + 0.012 * a(uWob)).r, col.g, texture2D(uBlur, uv - 0.012 * a(uWob)).b);
  col = col * 1.12 + vec3(0.04, 0.05, 0.08);
  col *= 0.96 + 0.04 * sin(uTime * 0.9);
  float fig = texture2D(uFig, uv).a; col = mix(col, vec3(0.02, 0.025, 0.03), fig * uOcc);
  float e = smoothstep(0.0, 0.12, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y))); col *= 0.82 + 0.18 * e;
  gl_FragColor = vec4(col, 1.0);
}`.replace(/a\(uWob\)/g, "(uWob)");

class Murmur {
  private src: AudioBufferSourceNode; private g: GainNode; private f: BiquadFilterNode[] = []; private pan: PannerNode; private next = 0; private on = 1;
  constructor(private snd: Sound, x: number, y: number, z: number) {
    const c = snd.ctx;
    this.src = c.createBufferSource(); this.src.buffer = snd.noise; this.src.loop = true; this.src.playbackRate.value = 0.8 + Math.random() * 0.2; this.src.start(0, Math.random() * 4);
    this.g = c.createGain(); this.g.gain.value = 0;
    this.pan = snd.panner(); this.pan.positionX.value = x; this.pan.positionY.value = y; this.pan.positionZ.value = z;
    for (const [fr, q, gain] of [[500, 6, 1], [1400, 7, 0.7], [2600, 8, 0.4]] as const) {
      const b = c.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = fr; b.Q.value = q; const gg = c.createGain(); gg.gain.value = gain;
      this.src.connect(b); b.connect(gg); gg.connect(this.g); this.f.push(b);
    }
    const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 4200; const hg = c.createGain(); hg.gain.value = 0.12; this.src.connect(hp); hp.connect(hg); hg.connect(this.g);
    this.g.connect(this.pan); this.pan.connect(snd.dry); this.pan.connect(snd.wet);
  }
  update(t: number, level: number) {
    const c = this.snd.ctx, now = c.currentTime;
    if (t > this.next) {
      this.next = t + 0.12 + Math.random() * 0.3; this.on = Math.random() < 0.72 ? 1 : 0.1;
      const v = [[300, 800], [900, 2200], [2300, 3100]];
      this.f.forEach((b, i) => b.frequency.setTargetAtTime(v[i][0] + Math.random() * (v[i][1] - v[i][0]), now, 0.05));
    }
    this.g.gain.setTargetAtTime(level * 0.55 * this.on, now, 0.05);
  }
  dispose() { try { this.src.stop(); } catch { } try { this.src.disconnect(); this.g.disconnect(); this.pan.disconnect(); } catch { } }
}

export class Entity2 {
  group = new THREE.Group();
  private inst = new Map<string, Inst>();
  focus = 0;
  nearest = 99;
  add(slot: TrapSlot) {
    if (this.inst.has(slot.id)) return;
    const l = landscape(slot.seed, slot.variant);
    const blur = tex(l.blur), sharp = tex(l.sharp), fig = tex(l.fig);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide,
      uniforms: { uBlur: { value: blur }, uSharp: { value: sharp }, uFig: { value: fig }, uTime: { value: 0 }, uMode: { value: slot.variant }, uSharpV: { value: 0 }, uOcc: { value: 0.9 }, uWob: { value: 0 } },
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(slot.w, slot.h), mat);
    mesh.position.set(slot.x, slot.y, slot.z); mesh.rotation.y = Math.atan2(slot.nx, slot.nz);
    this.group.add(mesh);
    const armMat = new THREE.MeshBasicMaterial({ color: 0x07070a, transparent: true, opacity: 0.92 });
    const { arm } = shadowArm(armMat); this.group.add(arm);
    this.inst.set(slot.id, { slot, mesh, mat, blur, sharp, fig, arm, armMat, armT: 0, sharpV: 0, spoke: 0, line: false, linger: 0, warned: false, esc: false, voice: null, cx: slot.x, cz: slot.z });
  }
  remove(id: string) {
    const i = this.inst.get(id); if (!i) return;
    this.group.remove(i.mesh, i.arm); i.mesh.geometry.dispose(); i.mat.dispose(); i.blur.dispose(); i.sharp.dispose(); i.fig.dispose(); i.armMat.dispose();
    i.arm.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry && m !== i.mesh) { m.geometry.dispose(); const mm = m.material as THREE.Material; if (mm !== i.armMat) mm.dispose(); } });
    i.voice?.dispose(); this.inst.delete(id);
  }
  positions() { return [...this.inst.values()].map((i) => ({ x: i.slot.x, z: i.slot.z, id: i.slot.id })); }
  update(c: E2Ctx) {
    let focus = 0, near = 99;
    for (const i of this.inst.values()) {
      const s = i.slot, dx = c.px - s.x, dz = c.pz - s.z, d = Math.hypot(dx, dz);
      near = Math.min(near, d);
      i.mat.uniforms.uTime.value = c.t;
      i.mat.uniforms.uWob.value = s.variant === 2 ? clamp(1 - d / 9, 0, 1) * (0.5 + 0.5 * Math.sin(c.t * 1.3)) + 0.12 : 0;
      i.mat.uniforms.uOcc.value = s.variant === 1 ? 0.55 + 0.35 * Math.sin(c.t * 0.05 + s.seed) : 0;
      const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), face = d > 0.01 ? (fx * -dx + fz * -dz) / d : 0;
      if (d < 9 && c.sound && !i.voice) i.voice = new Murmur(c.sound, s.x, s.y, s.z);
      if (i.voice) { if (d > 12) { i.voice.dispose(); i.voice = null; } else i.voice.update(c.t, clamp((6 - d) / 4, 0, 1) * (0.5 + 0.5 * face)); }
      const wantSharp = d < 3 ? clamp((3 - d) / 1.2, 0, 1) : 0;
      i.sharpV += (wantSharp - i.sharpV) * Math.min(1, c.dt * 2.5); i.mat.uniforms.uSharpV.value = i.sharpV;
      focus = Math.max(focus, i.sharpV * 0.6);
      if (d < 3 && !i.line && face > 0.3) { i.line = true; const L = LINES[s.variant]; c.say(L[Math.abs(s.seed) % L.length], 6); }
      if (d > 7) { i.line = false; i.warned = false; }
      if (s.variant === 0 && d < 5 && d > 1.4 && face > 0.2) { const ang = Math.atan2(-dx, -dz), cur = c.yaw; let da = ang - cur; da = Math.atan2(Math.sin(da), Math.cos(da)); c.nudge(clamp(da, -1, 1) * 0.22 * c.dt * clamp((5 - d) / 3, 0, 1)); }
      if (s.variant === 2) {
        if (d < 5) { if (i.linger === 0) c.say("The wall around the window is coming apart. The air pulls.", 4); i.linger += c.dt; if (i.linger >= 4) { i.linger = 0; c.displace(); } }
        else i.linger = Math.max(0, i.linger - c.dt * 2);
      }
      const near15 = d < 1.5 && (face > 0.15 || i.armT > 0.2);
      if (near15) { i.armT += c.dt; i.esc = true; } else i.armT = Math.max(0, i.armT - c.dt * 2.2);
      if (!near15 && i.esc && d > 2.0 && i.armT < 0.05) { i.esc = false; c.say(SAFE, 4); }
      if (i.armT >= 1.5) { i.armT = 0; c.grabbed(); }
      this.armPose(i, c, d);
    }
    this.focus += (focus - this.focus) * Math.min(1, c.dt * 3); this.nearest = near;
  }
  private armPose(i: Inst, c: E2Ctx, d: number) {
    const e = i.held ? 1 : clamp(i.armT / 1.5, 0, 1);
    i.arm.visible = e > 0.01;
    if (!i.arm.visible) return;
    const s = i.slot, len = 0.25 + e * Math.min(1.7, d + 0.3);
    const from = new THREE.Vector3(s.x, s.y - 0.1, s.z);
    const to = i.held ? new THREE.Vector3(i.held.x, i.held.y, i.held.z) : new THREE.Vector3(s.x + s.nx * len, s.y - 0.1 - e * 0.15, s.z + s.nz * len);
    const seg = i.arm.getObjectByName("seg")!, hand = i.arm.getObjectByName("hand")!;
    seg.position.copy(from); seg.scale.z = Math.max(0.05, from.distanceTo(to)); seg.lookAt(to);
    hand.position.copy(to); hand.lookAt(to.clone().multiplyScalar(2).sub(from)); hand.rotateZ(Math.sin(c.t * 7) * 0.12 * (i.held ? 0.2 : e));
    hand.scale.setScalar(i.held ? 0.85 : 1);
  }
  hold(at: { x: number; y: number; z: number }, px: number, pz: number, t: number) {
    let best: Inst | null = null, bd = 9;
    for (const i of this.inst.values()) { const d = Math.hypot(i.slot.x - px, i.slot.z - pz); if (d < bd) { bd = d; best = i; } }
    if (!best) return null;
    best.held = at; this.armPose(best, { t } as E2Ctx, bd); return best.slot;
  }
  dispose() { for (const id of [...this.inst.keys()]) this.remove(id); }
}

function shadowArm(mat: THREE.Material) {
  const haze = new THREE.MeshBasicMaterial({ color: 0x050508, transparent: true, opacity: 0.22, depthWrite: false });
  const bone = (parent: THREE.Object3D, a: number[], b: number[], r0: number, r1: number) => {
    const A = new THREE.Vector3(...(a as [number, number, number])), B = new THREE.Vector3(...(b as [number, number, number]));
    const geo = new THREE.CylinderGeometry(r1, r0, A.distanceTo(B), 8); geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, mat); m.position.copy(A).add(B).multiplyScalar(0.5); m.lookAt(B); parent.add(m);
    const k = new THREE.Mesh(new THREE.SphereGeometry(r1, 8, 6), mat); k.position.copy(B); parent.add(k);
  };
  const arm = new THREE.Group(), seg = new THREE.Group(), hand = new THREE.Group();
  arm.visible = false; seg.name = "seg"; hand.name = "hand";
  for (const [r0, r1, m] of [[0.075, 0.032, mat], [0.12, 0.055, haze]] as [number, number, THREE.Material][]) {
    const geo = new THREE.CylinderGeometry(r1, r0, 1, 10, 1, true); geo.rotateX(Math.PI / 2); geo.translate(0, 0, 0.5); seg.add(new THREE.Mesh(geo, m));
  }
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), mat); palm.scale.set(0.058, 0.026, 0.07); palm.position.z = 0.05; hand.add(palm);
  [-0.042, -0.014, 0.014, 0.042].forEach((x, n) => {
    const l = n === 1 || n === 2 ? 1 : 0.82, k = [x * 1.35, 0.005, 0.1], m = [x * 1.7, -0.012, 0.1 + 0.065 * l], t = [x * 1.5, -0.065, 0.1 + 0.095 * l];
    bone(hand, [x * 0.6, 0, 0.06], k, 0.017, 0.015); bone(hand, k, m, 0.014, 0.011); bone(hand, m, t, 0.011, 0.004);
  });
  bone(hand, [0.035, 0, 0.02], [0.095, -0.02, 0.07], 0.021, 0.015); bone(hand, [0.095, -0.02, 0.07], [0.085, -0.07, 0.12], 0.015, 0.005);
  arm.add(seg, hand); return { arm, seg, hand };
}
