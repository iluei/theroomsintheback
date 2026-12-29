// Light Guides (Entity 35): orbs of pure light, 5-15 cm, docile. They dance, change colour, pass through walls, appear and vanish,
// lead people to supplies and away from danger, and work together when several meet. Has its own needs only three and (optionally) WebAudio.
// Wiki: https://backrooms-wiki.wikidot.com/entity-35  (DrBobtail, CC BY-SA 3.0)
// Rules kept here: they never block the player, never attack, never collide with anything.
import * as THREE from "three";
import type { SfxPool } from "../system/sfx";

interface Orb { s: THREE.Sprite; ph: number; hue: number; r: number; size: number; vis: number; flip: number; wantVis: boolean; off: THREE.Vector3 }
type Mode = "lead" | "gather" | "leave";
interface Group {
  orbs: Orb[]; c: THREE.Vector3; mode: Mode; target: { x: number; z: number } | null; age: number; fade: number; stay: number;
  panner?: PannerNode; gain?: GainNode; oscs?: OscillatorNode[]; lfo?: OscillatorNode; ping: number;
}
const MAX_ORBS = 7;

export class LightGuides {
  readonly root = new THREE.Group();
  private groups: Group[] = [];
  private tex: THREE.CanvasTexture;
  private t = 0;
  private audio: { ctx: AudioContext; out: AudioNode; sfx: SfxPool } | null = null;
  constructor(private seed = 1) {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.1, "rgba(255,255,255,.9)"); gr.addColorStop(0.35, "rgba(255,255,255,.2)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.tex = new THREE.CanvasTexture(c);
  }
  attachAudio(ctx: AudioContext, out: AudioNode, sfx: SfxPool) { this.audio = { ctx, out, sfx }; }
  get active() { return this.groups.some((g) => g.mode !== "leave"); }
  get count() { return this.groups.reduce((n, g) => n + g.orbs.length, 0); }
  centre(): THREE.Vector3 | null { return this.groups[0]?.c ?? null; }
  targetOf() { return this.groups.find((g) => g.mode === "lead")?.target ?? null; }

  private rnd(i: number) { const x = Math.sin((i + 1) * 127.1 + this.seed * 311.7) * 43758.5453; return x - Math.floor(x); }
  private make(n: number, c: THREE.Vector3, mode: Mode, target: { x: number; z: number } | null): Group {
    const orbs: Orb[] = [];
    for (let i = 0; i < n; i++) orbs.push(this.orb(i));
    const g: Group = { orbs, c: c.clone(), mode, target, age: 0, fade: 0, stay: 0, ping: 2 + Math.random() * 3 };
    for (const o of orbs) this.root.add(o.s);
    this.voice(g);
    this.groups.push(g);
    return g;
  }
  private orb(i: number): Orb {
    const m = new THREE.SpriteMaterial({ map: this.tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0 });
    const s = new THREE.Sprite(m); s.renderOrder = 20; s.frustumCulled = false;
    const k = this.rnd(this.groups.length * 9 + i + this.t);
    return { s, ph: Math.random() * 6.28, hue: 0.5 + 0.3 * k, r: 0.7 + Math.random() * 0.9, size: 0.5 + Math.random() * 0.5, vis: 0, flip: 6 + Math.random() * 16, wantVis: true, off: new THREE.Vector3() };
  }
  lead(n: number, x: number, y: number, z: number, target: { x: number; z: number }) {
    n = Math.max(3, Math.min(MAX_ORBS, n | 0));
    this.make(n, new THREE.Vector3(x, y, z), "lead", target);
  }
  gather(n: number, x: number, y: number, z: number) { this.make(Math.min(MAX_ORBS, n), new THREE.Vector3(x, y, z), "gather", null); }
  dismiss() { for (const g of this.groups) { g.mode = "leave"; } }
  clear() { for (const g of this.groups) this.free(g); this.groups = []; }

  private voice(g: Group) {
    if (!this.audio) return;
    const { ctx, out } = this.audio;
    const p = ctx.createPanner(); p.panningModel = "HRTF"; p.distanceModel = "inverse"; p.refDistance = 4; p.rolloffFactor = 1.4; p.maxDistance = 120;
    const gain = ctx.createGain(); gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.012, ctx.currentTime, 2.5);
    const base = 1320 * (1 + Math.random() * 0.3), oscs: OscillatorNode[] = [];
    for (const [m, a] of [[1, 1], [1.503, 0.5], [2.11, 0.3], [2.77, 0.16]] as const) {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = "sine"; o.frequency.value = base * m * (1 + (Math.random() - 0.5) * 0.004); og.gain.value = a;
      o.connect(og); og.connect(gain); o.start(); oscs.push(o);
    }
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.23 + Math.random() * 0.2; lg.gain.value = 0.004; lfo.connect(lg); lg.connect(gain.gain); lfo.start();
    gain.connect(p); p.connect(out);
    g.panner = p; g.gain = gain; g.oscs = oscs; g.lfo = lfo;
  }
  private ping(g: Group) {
    if (!this.audio) return;
    const { ctx, sfx, out } = this.audio, h = sfx.admit([g.c.x, g.c.y, g.c.z], 1.6, "ambient");
    if (!h) return;
    const t = ctx.currentTime, f = 1800 + Math.random() * 1800, p = ctx.createPanner(); p.panningModel = "equalpower"; p.refDistance = 4; p.positionX.value = g.c.x; p.positionY.value = g.c.y; p.positionZ.value = g.c.z;
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(0.02, t + 0.012); gn.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    const a = ctx.createOscillator(), b = ctx.createOscillator(); a.frequency.value = f; b.frequency.value = f * 2.76; b.detune.value = 7;
    const bg = ctx.createGain(); bg.gain.value = 0.3; a.connect(gn); b.connect(bg); bg.connect(gn); gn.connect(p); p.connect(out);
    a.start(t); b.start(t); a.stop(t + 1.5); b.stop(t + 1.5);
    h.own(gn, p, a, b, bg); h.until(t + 1.6);
  }
  private free(g: Group) {
    for (const o of g.orbs) { this.root.remove(o.s); (o.s.material as THREE.Material).dispose(); }
    if (g.gain && this.audio) {
      const { ctx } = this.audio, t = ctx.currentTime; g.gain.gain.setTargetAtTime(0, t, 0.4);
      const nodes: AudioNode[] = [g.gain, ...(g.oscs ?? []), ...(g.lfo ? [g.lfo] : []), ...(g.panner ? [g.panner] : [])];
      setTimeout(() => { for (const o of g.oscs ?? []) try { o.stop(); } catch { } try { g.lfo?.stop(); } catch { } nodes.forEach((n) => n.disconnect()); }, 2500);
    }
  }

  update(dt: number, time: number, player: { x: number; y: number; z: number }, groundY: (x: number, z: number) => number) {
    this.t = time;
    for (let i = 0; i < this.groups.length; i++) for (let j = this.groups.length - 1; j > i; j--) {
      const a = this.groups[i], b = this.groups[j];
      if (a.mode !== "leave" && b.mode !== "leave" && a.c.distanceTo(b.c) < 12 && a.orbs.length + b.orbs.length <= MAX_ORBS) {
        a.orbs.push(...b.orbs); a.target = a.target ?? b.target; b.orbs = []; this.free(b); this.groups.splice(j, 1);
      }
    }
    for (let gi = this.groups.length - 1; gi >= 0; gi--) {
      const g = this.groups[gi]; g.age += dt;
      const dx = player.x - g.c.x, dz = player.z - g.c.z, dp = Math.hypot(dx, dz);
      let want = g.c.clone(), speed = 4;
      if (g.mode === "lead" && g.target) {
        const tx = g.target.x - player.x, tz = g.target.z - player.z, td = Math.hypot(tx, tz);
        if (td < 9) { want.set(g.target.x, groundY(g.target.x, g.target.z) + 2.6, g.target.z); g.stay += dt; if (g.stay > 25) g.mode = "leave"; }
        else {
          const ahead = Math.min(11, td - 5);
          want.set(player.x + (tx / td) * ahead, 0, player.z + (tz / td) * ahead); want.y = groundY(want.x, want.z) + 2.3 + 0.5 * Math.sin(time * 0.7);
          if (dp > 24) speed = 0.8;
          if (g.age > 240) g.mode = "leave";
        }
      } else if (g.mode === "gather") {
        const a = time * 0.5 + gi;
        want.set(player.x + Math.cos(a) * 3.2, player.y - 0.1 + 0.4 * Math.sin(time * 1.3), player.z + Math.sin(a) * 3.2); speed = 6;
      } else { want.y += 3 * dt; }
      if (g.mode === "gather") g.c.lerp(want, Math.min(1, dt * 2)); else { const d = want.clone().sub(g.c), L = d.length(); if (L > 0.01) g.c.addScaledVector(d, Math.min(L, speed * dt) / L); }
      g.fade = g.mode === "leave" ? Math.max(0, g.fade - dt * 0.5) : Math.min(1, g.fade + dt * 0.6);
      for (let i = 0; i < g.orbs.length; i++) {
        const o = g.orbs[i];
        o.flip -= dt; if (o.flip <= 0) { o.wantVis = !o.wantVis; o.flip = o.wantVis ? 8 + Math.random() * 18 : 1 + Math.random() * 2.5; }
        o.vis += ((o.wantVis ? 1 : 0) - o.vis) * Math.min(1, dt * 1.6);
        const a = time * (0.6 + 0.12 * i) + o.ph;
        o.off.set(Math.cos(a) * o.r, Math.sin(a * 1.7) * 0.5 + 0.2 * Math.sin(time * 3 + i), Math.sin(a * 1.3) * o.r);
        const p = g.c.clone().add(o.off);
        const px = p.x - player.x, pz = p.z - player.z, pd = Math.hypot(px, pz);
        if (pd < 2.2 && g.mode !== "gather") { const k = (2.2 - pd) / Math.max(pd, 0.01); p.x += px * k; p.z += pz * k; }
        o.s.position.copy(p);
        o.hue = (o.hue + dt * 0.03 + 0.0004 * Math.sin(time + i)) % 1;
        (o.s.material as THREE.SpriteMaterial).color.setHSL(0.45 + 0.3 * Math.sin(o.hue * 6.28), 0.5, 0.72);
        (o.s.material as THREE.SpriteMaterial).opacity = o.vis * g.fade * (0.75 + 0.25 * Math.sin(time * 5 + i * 2));
        const sz = o.size * (0.8 + 0.2 * Math.sin(time * 2.3 + o.ph)); o.s.scale.set(sz, sz, 1);
      }
      if (g.panner) { g.panner.positionX.value = g.c.x; g.panner.positionY.value = g.c.y; g.panner.positionZ.value = g.c.z; }
      g.ping -= dt; if (g.ping <= 0) { g.ping = 2.5 + Math.random() * 5; this.ping(g); }
      if (g.mode === "leave" && g.fade <= 0.01) { this.free(g); this.groups.splice(gi, 1); }
    }
  }
  dispose() { this.clear(); this.tex.dispose(); }
}
