// Level 16 audio: everything is synthesised (no samples, no music). Noise beds are crossfaded at their seams so nothing audibly loops,
// one-shots go through SfxPool, and every envelope has an attack so nothing clicks.
import { SfxPool, limiter } from "../../../shared/system/sfx";
import type { LightGuides } from "../../../shared/entities/light-guides";
import type { Surface } from "./core";

export interface AudioState {
  shiftT: number; toB: boolean;
  mixB: number; silenced: number; riverNear: number; grind: number; sheltered: boolean; cold: number;
  x: number; y: number; z: number; yaw: number; rise: boolean; onFloe: boolean;
}
type Kind = "white" | "pink" | "brown";
const rr = (a: number, b: number) => a + Math.random() * (b - a);

function mkNoise(ctx: AudioContext, secs: number, kind: Kind): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(secs * sr), x = Math.floor(sr * 1.2), tot = n + x, raw = new Float32Array(tot);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < tot; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "white") raw[i] = w;
    else if (kind === "pink") { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
    else { last = (last + 0.02 * w) / 1.02; raw[i] = last * 3.5; }
  }
  const buf = ctx.createBuffer(1, n, sr), out = buf.getChannelData(0);
  for (let i = 0; i < n; i++) out[i] = raw[i];
  for (let i = 0; i < x; i++) { const t = (i / x) * Math.PI * 0.5; out[i] = raw[i] * Math.sin(t) + raw[n + i] * Math.cos(t); }
  return buf;
}

export class Level16Audio {
  ctx: AudioContext | null = null; sfx: SfxPool | null = null;
  private out!: GainNode; private bus!: GainNode; private world!: BiquadFilterNode; private gA!: GainNode; private gB!: GainNode;
  private noise: Record<Kind, AudioBuffer> | null = null;
  private live: { src: AudioBufferSourceNode; nodes: AudioNode[] }[] = [];
  private t = { insect: [0, 0, 0, 0, 0, 0], bird: 3, drip: 1, creak: 6, crack: 20, gust: 2, rustle: 1, shiftCrack: 0, thud: 0 };
  private nodes: Record<string, { g: GainNode; f?: BiquadFilterNode }> = {};
  private grindOsc: OscillatorNode | null = null; private grindGain: GainNode | null = null;
  private guides: LightGuides | null = null;
  private slow = 1; private gust = 0; private gustT = 0;

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC(); this.ctx = ctx; void ctx.resume();
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.gain.setTargetAtTime(0.9, ctx.currentTime, 1.5);
    const lim = limiter(ctx); this.out.connect(lim);
    this.world = ctx.createBiquadFilter(); this.world.type = "lowpass"; this.world.frequency.value = 4200; this.world.Q.value = 0.4;
    this.bus = ctx.createGain(); this.bus.connect(this.world); this.world.connect(this.out);
    this.gA = ctx.createGain(); this.gB = ctx.createGain(); this.gA.connect(this.bus); this.gB.connect(this.bus); this.gB.gain.value = 0;
    this.sfx = new SfxPool(ctx);
    this.noise = { white: mkNoise(ctx, 14, "white"), pink: mkNoise(ctx, 16, "pink"), brown: mkNoise(ctx, 18, "brown") };
    const bed = (key: string, kind: Kind, dest: AudioNode, ft: BiquadFilterType, f: number, q: number, gain: number, pan = 0) => {
      const s = ctx.createBufferSource(); s.buffer = this.noise![kind]; s.loop = true;
      const fl = ctx.createBiquadFilter(); fl.type = ft; fl.frequency.value = f; fl.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gain; s.connect(fl); fl.connect(g);
      if (pan !== 0 && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(dest); } else g.connect(dest);
      s.start(0, Math.random() * 8); this.nodes[key] = { g, f: fl }; this.live.push({ src: s, nodes: [fl, g] });
    };
    bed("hiss", "white", this.gA, "bandpass", 4800, 1.4, 0.0);
    bed("rustle", "pink", this.gA, "bandpass", 1500, 0.6, 0.0);
    bed("hush", "brown", this.gA, "lowpass", 220, 0.5, 0.0);
    bed("river", "pink", this.gA, "bandpass", 650, 0.7, 0.0);
    bed("river2", "white", this.gA, "bandpass", 2300, 0.9, 0.0);
    bed("windL", "pink", this.gB, "bandpass", 420, 0.5, 0.0, -0.85);
    bed("windR", "pink", this.gB, "bandpass", 560, 0.5, 0.0, 0.85);
    bed("windLow", "brown", this.gB, "lowpass", 150, 0.4, 0.0);
    bed("whistle", "white", this.gB, "bandpass", 1900, 16, 0.0, 0.3);
    bed("lap", "pink", this.gB, "bandpass", 360, 1.2, 0.0);
    bed("grindN", "brown", this.bus, "lowpass", 85, 0.6, 0.0);
    bed("scrape", "white", this.bus, "bandpass", 700, 7, 0.0);
    const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = "sawtooth"; o.frequency.value = 38; lp.type = "lowpass"; lp.frequency.value = 130; g.gain.value = 0;
    o.connect(lp); lp.connect(g); g.connect(this.bus); o.start(); this.grindOsc = o; this.grindGain = g;
  }
  attach(guides: LightGuides) { if (this.ctx && this.sfx && guides !== this.guides) { this.guides = guides; guides.attachAudio(this.ctx, this.out, this.sfx); } }

  private shot(secs: number, rank: "always" | "ambient" = "ambient") { return this.ctx && this.sfx ? this.sfx.admit(null, secs + 0.1, rank) : null; }
  private burst(kind: Kind, t: number, dur: number, ft: BiquadFilterType, f: number, q: number, peak: number, att = 0.004, pan = 0, f2?: number, rank: "always" | "ambient" = "always") {
    const h = this.shot(dur + att, rank); if (!h || !this.ctx || !this.noise) return;
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noise[kind];
    const fl = ctx.createBiquadFilter(); fl.type = ft; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + dur);
    s.connect(fl); fl.connect(g);
    let last: AudioNode = g; const nodes: AudioNode[] = [fl, g];
    if (pan !== 0 && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); last = p; nodes.push(p); }
    last.connect(this.bus); s.start(t, Math.random() * 10, dur + att + 0.05); s.stop(t + dur + att + 0.1);
    h.own(...nodes); h.until(t + dur + att + 0.1);
  }
  private tone(t: number, f0: number, f1: number, dur: number, peak: number, type: OscillatorType = "sine", att = 0.004, pan = 0, vib = 0, rank: "always" | "ambient" = "always", dest?: AudioNode) {
    const h = this.shot(dur + att, rank); if (!h || !this.ctx) return;
    const ctx = this.ctx, o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + att + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + dur);
    const nodes: AudioNode[] = [o, g];
    if (vib > 0) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = rr(6, 9); lg.gain.value = f0 * vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + att + 0.1); nodes.push(l, lg); }
    o.connect(g); let last: AudioNode = g;
    if (pan !== 0 && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); last = p; nodes.push(p); }
    last.connect(dest ?? this.bus); o.start(t); o.stop(t + att + dur + 0.1);
    h.own(...nodes); h.until(t + att + dur + 0.1);
  }

  step(s: Surface, run: boolean, crouch: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.005, k = (crouch ? 0.45 : run ? 1.15 : 0.8) * rr(0.85, 1.1), pan = rr(-0.1, 0.1);
    const P: Record<string, number[]> = {
      litter: [240, 0.16, 3200, 14, 0.04, 0.13], moss: [180, 0.24, 1100, 6, 0.02, 0.1], mud: [260, 0.2, 650, 10, 0.05, 0.18],
      rock: [420, 0.18, 2600, 4, 0.03, 0.05], wood: [320, 0.22, 900, 3, 0.03, 0.04], water: [300, 0.1, 1700, 16, 0.045, 0.22],
      snow: [200, 0.18, 1900, 22, 0.03, 0.14], ice: [500, 0.14, 4200, 5, 0.025, 0.06], floe: [130, 0.28, 900, 8, 0.03, 0.14], sand: [200, 0.14, 2400, 24, 0.018, 0.17],
    };
    const [tf, tl, gf, n, gl, sp] = P[s] ?? P.litter;
    this.burst("brown", t, 0.09, "lowpass", tf * rr(0.85, 1.15), 0.6, tl * k, 0.006, pan);
    for (let i = 0; i < n; i++) this.burst(i % 3 ? "pink" : "white", t + Math.random() * sp, rr(0.008, 0.035), "bandpass", gf * rr(0.6, 1.5), rr(0.6, 1.8), gl * k * rr(0.4, 1.3), 0.002, pan);
  }
  land(s: Surface, strength: number) { if (!this.ctx) return; const t = this.ctx.currentTime + 0.005; this.step(s, false, false); this.burst("brown", t, 0.25, "lowpass", 300, 0.5, 0.18 * strength, 0.005); }

  update(dt: number, s: AudioState) {
    const ctx = this.ctx; if (!ctx || !this.sfx || ctx.state !== "running") return;
    const sm = (x0: number, x1: number, x: number) => { const k = Math.min(1, Math.max(0, (x - x0) / (x1 - x0))); return k * k * (3 - 2 * k); };
    const on = s.shiftT >= 0, t = s.shiftT;
    const old = on ? 1 - sm(8, 22, t) : 0, neu = on ? sm(40, 58, t) : 0;
    const slow = on && t < 40 ? 1 - 0.75 * sm(1, 20, t) : 1;
    const rumble = on ? sm(16, 26, t) * (1 - sm(46, 58, t)) : 0;
    for (const k of ["hiss", "rustle", "hush", "river", "river2", "windL", "windR", "windLow", "whistle", "lap"]) {
      const src = this.live.find((l) => l.nodes[0] === this.nodes[k].f)?.src; src?.playbackRate.setTargetAtTime(slow, ctx.currentTime, 0.3);
    }
    this.slow = slow;
    const now = ctx.currentTime, A = on ? (s.toB ? old : neu) : 1 - s.mixB, B = on ? (s.toB ? neu : old) : s.mixB, T = (g: AudioParam, v: number, tc = 0.6) => g.setTargetAtTime(v, now, tc);
    this.sfx.listen(s.x, s.z);
    const L = ctx.listener; if (L.positionX) { L.positionX.value = s.x; L.positionY.value = s.y; L.positionZ.value = s.z; L.forwardX.value = -Math.sin(s.yaw); L.forwardY.value = 0; L.forwardZ.value = -Math.cos(s.yaw); L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    T(this.gA.gain, A, 0.6); T(this.gB.gain, B, 0.6);
    T(this.world.frequency, 3800 + 9500 * B, 1.5);
    const insectLeft = 1 - s.silenced / 6;
    this.gustT -= dt; if (this.gustT <= 0) { this.gustT = rr(3, 8); this.gust = Math.random() < 0.35 ? rr(0.7, 1) : rr(0.1, 0.5); }
    const sh = s.sheltered ? 0.35 : 1;
    T(this.nodes.hiss.g.gain, 0.014 * A * insectLeft * (0.8 + 0.2 * Math.sin(now * 0.3)), 0.8);
    T(this.nodes.rustle.g.gain, (0.012 + 0.03 * this.gust) * A, 1.5); T(this.nodes.rustle.f!.frequency, 1100 + 900 * this.gust, 1.5);
    T(this.nodes.hush.g.gain, 0.12 * A, 2);
    T(this.nodes.river.g.gain, 0.2 * s.riverNear * s.riverNear * A, 0.5); T(this.nodes.river2.g.gain, 0.05 * s.riverNear * s.riverNear * A, 0.5);
    T(this.nodes.windL.g.gain, (0.05 + 0.12 * this.gust) * sh, 1.2); T(this.nodes.windL.f!.frequency, 300 + 500 * this.gust, 1.2);
    T(this.nodes.windR.g.gain, (0.045 + 0.12 * (1 - this.gust * 0.5)) * sh, 1.4); T(this.nodes.windR.f!.frequency, 420 + 450 * this.gust, 1.4);
    T(this.nodes.windLow.g.gain, (0.18 + 0.25 * this.gust) * sh, 1.5);
    T(this.nodes.whistle.g.gain, 0.012 * this.gust * this.gust * sh, 0.9); T(this.nodes.whistle.f!.frequency, 1500 + 1200 * this.gust, 1);
    T(this.nodes.lap.g.gain, (0.02 + 0.07 * s.riverNear) * (0.6 + 0.4 * Math.sin(now * 2.1)) * (s.onFloe ? 2 : 1), 0.3);
    const gr = Math.max(s.grind, rumble);
    if (rumble > 0.3) { this.t.thud -= dt; if (this.t.thud <= 0) { this.t.thud = rr(0.25, 1.1); this.burst("brown", now + 0.01, rr(0.5, 1.4), "lowpass", rr(90, 260), 0.7, rr(0.25, 0.6) * rumble, 0.02, rr(-0.8, 0.8), 40); } }
    T(this.nodes.grindN.g.gain, 0.9 * gr, 1); T(this.nodes.scrape.g.gain, 0.03 * gr * (0.5 + 0.5 * Math.sin(now * 0.7)), 0.4); T(this.nodes.scrape.f!.frequency, 400 + 700 * (0.5 + 0.5 * Math.sin(now * 0.37)), 0.3);
    if (this.grindGain && this.grindOsc) { T(this.grindGain.gain, 0, 0.1); T(this.grindOsc.frequency, 34 + 9 * gr + 3 * Math.sin(now * 0.9), 0.5); }
    if (A > 0.05) {
      const names = [3200, 4100, 5200, 6100, 2700, 7000];
      for (let i = 0; i < 6; i++) {
        this.t.insect[i] -= dt * slow;
        if (this.t.insect[i] <= 0) {
          this.t.insect[i] = rr(0.5, 2.6);
          if (i >= s.silenced && Math.random() < 0.8) this.chirp(names[i] * rr(0.97, 1.03) * slow, A);
        }
      }
      this.t.bird -= dt * slow;
      if (this.t.bird <= 0) { this.t.bird = rr(4, 14); if (s.silenced < 2 || (s.mixB > 0.5 && s.silenced < 2)) this.bird(A); }
      this.t.drip -= dt * slow;
      if (this.t.drip <= 0) { this.t.drip = rr(0.35, 1.8); this.drip(A * (1 - 0.5 * s.mixB)); }
    }
    if (B > 0.05) {
      this.t.creak -= dt; if (this.t.creak <= 0) { this.t.creak = rr(7, 20); this.creak(B); }
      this.t.crack -= dt; if (this.t.crack <= 0) { this.t.crack = rr(22, 55); this.crack(B, 0.25); }
    }
    if (s.rise) { this.t.shiftCrack -= dt; if (this.t.shiftCrack <= 0) { this.t.shiftCrack = rr(1.5, 4); this.crack(1, 0.35); } }
  }
  private chirp(f: number, vig: number) {
    if (!this.ctx) return; const ctx = this.ctx, t0 = ctx.currentTime + 0.01, n = Math.floor(rr(5, 13)), gap = rr(0.026, 0.045), len = n * gap;
    const h = this.shot(len + 0.1); if (!h) return;
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.value = 0;
    for (let i = 0; i < n; i++) { const t = t0 + i * gap; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.006 * vig, t + 0.004); g.gain.linearRampToValueAtTime(0, t + gap * 0.7); }
    const nodes: AudioNode[] = [o, g]; o.connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = rr(-1, 1); g.connect(p); p.connect(this.bus); nodes.push(p); } else g.connect(this.bus);
    o.start(t0); o.stop(t0 + len + 0.05); h.own(...nodes); h.until(t0 + len + 0.1);
  }
  private bird(vig: number) {
    if (!this.ctx) return; const ctx = this.ctx, notes = Math.floor(rr(1, 5)), base = rr(1300, 2600) * this.slow, pan = rr(-0.9, 0.9);
    let t = ctx.currentTime + 0.02;
    const dest = ctx.createGain(); dest.gain.value = 0.7; const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600; dest.connect(lp);
    const dly = ctx.createDelay(1); dly.delayTime.value = rr(0.18, 0.3); const fb = ctx.createGain(); fb.gain.value = 0.3; lp.connect(dly); dly.connect(fb); fb.connect(dly); dly.connect(this.bus); lp.connect(this.bus);
    for (let i = 0; i < notes; i++) {
      const dur = rr(0.12, 0.5), f0 = base * rr(0.8, 1.25);
      this.tone(t, f0, f0 * rr(0.6, 1.5), dur, 0.03 * vig, "sine", 0.02, pan, 0.03, "ambient", dest);
      t += dur + rr(0.06, 0.3);
    }
    setTimeout(() => { try { dest.disconnect(); lp.disconnect(); dly.disconnect(); fb.disconnect(); } catch { } }, (t - ctx.currentTime + 3) * 1000);
  }
  private drip(vig: number) {
    if (!this.ctx) return; const t = this.ctx.currentTime + 0.01, f = rr(1100, 2400), pan = rr(-0.7, 0.7);
    this.tone(t, f, f * 0.78, 0.06, 0.03 * vig, "sine", 0.002, pan, 0, "ambient");
    if (Math.random() < 0.4) this.tone(t + 0.13, f * 0.8, f * 0.6, 0.05, 0.012 * vig, "sine", 0.002, pan, 0, "ambient");
    this.burst("white", t, 0.03, "bandpass", 3500, 2, 0.01 * vig, 0.001, pan, undefined, "ambient");
  }
  private creak(v: number) {
    if (!this.ctx) return; const t = this.ctx.currentTime + 0.02, f = rr(300, 700), pan = rr(-0.8, 0.8), d = rr(0.8, 1.8);
    this.tone(t, f, f * rr(0.4, 0.7), d, 0.035 * v, "triangle", 0.15, pan, 0.06, "ambient");
    this.tone(t + 0.1, f * 1.5, f * 0.9, d * 0.8, 0.012 * v, "sine", 0.2, pan, 0.08, "ambient");
  }
  private crack(v: number, amt: number) {
    if (!this.ctx) return; const t = this.ctx.currentTime + 0.02, pan = rr(-0.6, 0.6);
    this.tone(t, rr(70, 95), rr(28, 38), 1.7, amt * v, "sine", 0.01, pan, 0, "ambient");
    this.burst("white", t, 0.35, "lowpass", 900, 0.8, amt * 0.5 * v, 0.003, pan, 120, "ambient");
    this.burst("pink", t + 0.05, 0.9, "bandpass", 180, 1, amt * 0.4 * v, 0.02, pan, 60, "ambient");
  }

  dispose() {
    const ctx = this.ctx; if (!ctx) return;
    try { this.out.gain.setTargetAtTime(0, ctx.currentTime, 0.1); } catch { }
    for (const l of this.live) try { l.src.stop(ctx.currentTime + 0.4); } catch { }
    try { this.grindOsc?.stop(ctx.currentTime + 0.4); } catch { }
    setTimeout(() => { void ctx.close(); }, 600); this.ctx = null;
  }
}
