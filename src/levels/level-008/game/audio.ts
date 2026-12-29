// All synthesised. Huge stone reverb from generated impulses (long in caverns, close in crawlways), irregular drips and water,
// footsteps, breath, rock ticks, chittering, far-off screams, talk near people, and the grinding of a wrangler.
import { SfxPool, limiter } from "../../../shared/system/sfx";
import { mothFlutter } from "../../../shared/entities/clump-moth/creature-voice";

type V = [number, number, number];
export class Sound {
  ctx = new AudioContext();
  sfx = new SfxPool(this.ctx);
  out: DynamicsCompressorNode = limiter(this.ctx);
  noise: AudioBuffer;
  private dry = this.ctx.createGain();
  private big = this.ctx.createGain();
  private small = this.ctx.createGain();
  private nodes: AudioScheduledSourceNode[] = [];
  private loops = new Map<string, { g: GainNode; p: PannerNode | null }>();
  private dripT = 0.5; private tickT = 8; private screamT = 70; private talkT = 1; private breathT = 3; private chitT = 3; private crackT = 0.2;

  constructor() {
    const c = this.ctx;
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.dry.connect(this.out);
    for (const [bus, secs, decay, bright] of [[this.big, 3.2, 2.2, 0.35], [this.small, 0.7, 5, 0.18]] as const) {
      const n = Math.floor(c.sampleRate * secs), ir = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const x = ir.getChannelData(ch); let low = 0;
        for (let i = 0; i < n; i++) { const t = i / n; low += (Math.random() * 2 - 1 - low) * (bright * (1 - t * 0.8)); x[i] = low * Math.pow(1 - t, decay) * (i < c.sampleRate * 0.012 ? 0 : 1); }
        for (let e = 0; e < 14; e++) { const at = Math.floor(c.sampleRate * (0.02 + Math.random() * Math.min(0.35, secs * 0.4))); x[at] += (Math.random() - 0.5) * 0.7; }
      }
      const conv = c.createConvolver(); conv.buffer = ir;
      bus.connect(conv); conv.connect(this.out);
    }
    this.big.gain.value = 0.9; this.small.gain.value = 0.1;
    this.loop("air", 180, "lowpass", 0.5, 0.05, false);
    this.loop("water", 700, "bandpass", 0.6, 0, true);
    this.loop("flood", 260, "lowpass", 0.7, 0, false);
    this.loop("rumble", 55, "lowpass", 1.2, 0, false);
    this.loop("grind", 120, "bandpass", 3, 0, true);
    this.loop("rain", 3200, "highpass", 0.4, 0, false);
  }
  resume() { if (this.ctx.state !== "running") void this.ctx.resume(); }

  private loop(name: string, freq: number, type: BiquadFilterType, q: number, gain: number, spatial: boolean) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.7 + Math.random() * 0.3; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
    lfo.frequency.value = 0.07 + Math.random() * 0.11; lg.gain.value = freq * 0.22; lfo.connect(lg); lg.connect(f.frequency);
    s.connect(f); f.connect(g);
    let p: PannerNode | null = null;
    if (spatial) { p = c.createPanner(); p.panningModel = "HRTF"; p.refDistance = 4; p.rolloffFactor = 1.1; g.connect(p); p.connect(this.dry); p.connect(this.big); }
    else { g.connect(this.dry); g.connect(this.big); }
    s.start(Math.random()); lfo.start(); this.nodes.push(s, lfo);
    this.loops.set(name, { g, p });
  }
  private level = new Map<string, number>();
  set(name: string, gain: number, at?: V) {
    const l = this.loops.get(name);
    if (!l) return;
    if (!at && Math.abs((this.level.get(name) ?? -1) - gain) < 0.002) return;
    this.level.set(name, gain);
    l.g.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.4);
    if (at && l.p) { l.p.positionX.value = at[0]; l.p.positionY.value = at[1]; l.p.positionZ.value = at[2]; }
  }
  room(size: number) {
    const t = this.ctx.currentTime;
    this.big.gain.setTargetAtTime(0.15 + size * 0.95, t, 0.8);
    this.small.gain.setTargetAtTime((1 - size) * 0.9, t, 0.8);
  }
  listen(x: number, y: number, z: number, fx: number, fy: number, fz: number) {
    const l = this.ctx.listener;
    this.sfx.listen(x, z);
    if (l.positionX) { l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z; l.forwardX.value = fx; l.forwardY.value = fy; l.forwardZ.value = fz; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; }
    else { l.setPosition(x, y, z); l.setOrientation(fx, fy, fz, 0, 1, 0); }
  }

  private shot(at: V | null, secs: number, rank: "always" | "near" | "ambient", build: (dest: AudioNode, t: number) => AudioScheduledSourceNode[], wet = 1) {
    const h = this.sfx.admit(at, secs, rank);
    if (!h) return;
    const c = this.ctx, g = c.createGain();
    let tail: AudioNode = g;
    if (at) { const p = c.createPanner(); p.panningModel = "equalpower"; p.refDistance = 3; p.rolloffFactor = 0.9; p.positionX.value = at[0]; p.positionY.value = at[1]; p.positionZ.value = at[2]; g.connect(p); tail = p; h.own(p); }
    const send = c.createGain(); send.gain.value = wet;
    tail.connect(this.dry); tail.connect(send); send.connect(this.big); send.connect(this.small);
    h.own(g, send, ...build(g, c.currentTime + 0.01));
  }
  private burst(dest: AudioNode, t: number, freq: number, q: number, gain: number, len: number, type: BiquadFilterType = "bandpass", attack = 0.004): AudioScheduledSourceNode {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 2); s.stop(t + len + 0.02);
    return s;
  }
  private tone(dest: AudioNode, t: number, freq: number, end: number, gain: number, len: number, type: OscillatorType = "sine", attack = 0.003): AudioScheduledSourceNode {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + len + 0.02);
    return o;
  }

  private dripNext = 0; private dripLeft = 0;
  drip(at: V, loud = 1) {
    const now = this.ctx.currentTime;
    if (now < this.dripNext) return;
    if (this.dripLeft <= 0) this.dripLeft = 2 + Math.floor(Math.random() * 5);
    this.dripNext = now + (--this.dripLeft ? 0.12 + Math.random() * 0.8 : 4 + Math.random() * 9);
    this.shot(at, 0.4, "ambient", (d, t) => { const f = 700 + Math.random() * 1600; return [this.tone(d, t, f, f * (1.3 + Math.random() * 0.5), 0.09 * loud, 0.07 + Math.random() * 0.08), this.burst(d, t, f * 2.6, 6, 0.05 * loud, 0.03)]; }, 1.6);
  }
  step(wet: boolean, crouch: boolean, run: boolean) {
    const k = crouch ? 0.35 : run ? 1.25 : 0.8;
    this.shot(null, 0.45, "always", (d, t) => {
      const out = [this.burst(d, t, 130 + Math.random() * 60, 1, 0.16 * k, 0.09, "lowpass")];
      if (wet) { out.push(this.burst(d, t + 0.01, 900 + Math.random() * 700, 0.8, 0.14 * k, 0.2), this.burst(d, t + 0.07, 2400 + Math.random() * 1500, 2, 0.05 * k, 0.12)); }
      else for (let i = 0; i < 6; i++) out.push(this.burst(d, t + Math.random() * 0.1, 1500 + Math.random() * 3500, 3, 0.05 * k * Math.random(), 0.025));
      return out;
    }, 0.55);
  }
  splash(at: V, big: boolean) { this.shot(at, big ? 1.2 : 0.5, "near", (d, t) => [this.burst(d, t, 600, 0.6, big ? 0.5 : 0.15, big ? 0.7 : 0.2), this.burst(d, t + 0.08, 2600, 1, big ? 0.2 : 0.06, big ? 0.9 : 0.3)]); }
  rock(at: V, size: number) {
    this.shot(at, 1.8, "near", (d, t) => {
      const out = [this.burst(d, t, 90 + 200 / (1 + size), 1, 0.5 * Math.min(1, size), 0.5, "lowpass")];
      let u = t;
      for (let i = 0; i < 9; i++) { u += 0.03 + Math.random() * 0.12; out.push(this.burst(d, u, 500 + Math.random() * 2500, 4, 0.18 * Math.random() * Math.min(1, size), 0.04 + Math.random() * 0.06)); }
      return out;
    }, 1.3);
  }
  creak(at: V) { this.shot(at, 1.4, "near", (d, t) => { const out: AudioScheduledSourceNode[] = []; let u = t; for (let i = 0; i < 16; i++) { u += 0.02 + Math.random() * 0.09; out.push(this.burst(d, u, 300 + Math.random() * 500, 14, 0.3, 0.05)); } return out; }); }
  chitter(at: V) { this.shot(at, 0.9, "always", (d, t) => { const out: AudioScheduledSourceNode[] = []; let u = t; const n = 6 + Math.floor(Math.random() * 14), f = 2000 + Math.random() * 2500; for (let i = 0; i < n; i++) { u += 0.018 + Math.random() * 0.05; out.push(this.burst(d, u, f * (0.8 + Math.random() * 0.5), 12, 0.12, 0.016, "bandpass", 0.001)); } return out; }); }
  sniff(at: V) { this.shot(at, 1.2, "always", (d, t) => [this.burst(d, t, 1100, 2, 0.22, 0.14, "bandpass", 0.08), this.burst(d, t + 0.2, 1250, 2, 0.26, 0.13, "bandpass", 0.08), this.burst(d, t + 0.55, 2600, 14, 0.3, 0.02), this.burst(d, t + 0.63, 2300, 14, 0.3, 0.02), this.tone(d, t + 0.75, 130, 70, 0.08, 0.35, "sawtooth", 0.06)]); }
  screech(at: V) { this.shot(at, 1.6, "always", (d, t) => [this.tone(d, t, 900, 2100, 0.14, 0.4, "sawtooth", 0.05), this.tone(d, t + 0.02, 963, 1500, 0.1, 0.9, "sawtooth", 0.05), this.burst(d, t, 1800, 1, 0.3, 0.9, "bandpass", 0.08)]); }
  scream(at: V) {
    this.shot(at, 2.6, "ambient", (d, t) => {
      const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain();
      o.type = "sawtooth"; o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(760, t + 0.3); o.frequency.exponentialRampToValueAtTime(330, t + 1.7);
      v.frequency.value = 6.5; vg.gain.value = 28; v.connect(vg); vg.connect(o.frequency);
      f.type = "bandpass"; f.frequency.value = 1100; f.Q.value = 3;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      o.connect(f); f.connect(g); g.connect(d); o.start(t); v.start(t); o.stop(t + 1.9); v.stop(t + 1.9);
      return [o, v];
    }, 3);
  }
  breath(deep: number) { this.shot(null, 1.6, "always", (d, t) => [this.burst(d, t, 1100, 1.2, 0.018 + deep * 0.03, 0.7, "bandpass", 0.35), this.burst(d, t + 0.75, 700, 1, 0.022 + deep * 0.035, 0.8, "bandpass", 0.2)], 0.15); }
  chime(at: V, i: number) { const f = [392, 466, 523, 587, 698, 784][i % 6] * 1.02; this.shot(at, 4, "always", (d, t) => [this.tone(d, t, f, f * 0.998, 0.16, 3.2), this.tone(d, t, f * 2.76, f * 2.75, 0.06, 1.4), this.tone(d, t, f * 5.4, f * 5.38, 0.025, 0.6), this.burst(d, t, 3000, 3, 0.1, 0.04)]); }
  shot9(at: V) { this.shot(at, 1.4, "always", (d, t) => [this.burst(d, t, 1800, 0.4, 0.9, 0.18, "lowpass", 0.001), this.burst(d, t, 160, 1, 0.7, 0.6, "lowpass")], 1.4); }
  grunt(at: V) { this.shot(at, 0.5, "always", (d, t) => [this.tone(d, t, 130, 90, 0.12, 0.25, "sawtooth", 0.03), this.burst(d, t, 500, 1, 0.1, 0.2)], 0.4); }
  gulp() { this.shot(null, 0.8, "always", (d, t) => [this.tone(d, t, 210, 120, 0.1, 0.12), this.tone(d, t + 0.22, 190, 110, 0.09, 0.12), this.burst(d, t + 0.4, 600, 2, 0.05, 0.2)], 0.2); }
  rustle() { this.shot(null, 0.5, "always", (d, t) => [this.burst(d, t, 2400, 1, 0.08, 0.16, "bandpass", 0.05), this.burst(d, t + 0.12, 1700, 1, 0.07, 0.2, "bandpass", 0.04)], 0.2); }
  bubble(at: V) { this.shot(at, 0.3, "near", (d, t) => [this.tone(d, t, 90 + Math.random() * 90, 260 + Math.random() * 200, 0.12, 0.13)], 0.4); }
  moth(at: V) { this.shot(at, 0.8, "near", (d) => { mothFlutter(this.ctx, d, this.noise); return []; }); }
  pa(text: string, at: V, volume: number) {
    if (this.ctx.state !== "running") return;
    this.shot(at, 1.6, "always", (d, t) => [this.tone(d, t, 784, 784, 0.3, 0.45, "triangle"), this.tone(d, t + 0.35, 587, 587, 0.3, 0.7, "triangle"), this.burst(d, t, 2200, 0.7, 0.03, 1.1)], 1.5);
    if (!("speechSynthesis" in window) || volume <= 0.02) return;
    window.clearTimeout(this.paWait); speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-GB"; u.rate = 0.95; u.pitch = 0.85; u.volume = volume;
    this.paWait = window.setTimeout(() => { if (this.ctx.state === "running") speechSynthesis.speak(u); }, 900);
  }
  private paWait = 0;
  talk(at: V, who: number, syllables = 6) {
    this.shot(at, syllables * 0.26 + 0.3, "near", (d, t) => {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain(), f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(), mix = c.createGain();
      o.type = "sawtooth"; const base = who === 3 ? 270 : 100 + (who * 37) % 110;
      f1.type = f2.type = "bandpass"; f1.Q.value = 6; f2.Q.value = 9; g.gain.setValueAtTime(0, t);
      let u = t;
      for (let i = 0; i < syllables; i++) {
        const len = 0.1 + Math.random() * 0.16;
        o.frequency.setValueAtTime(base * (0.85 + Math.random() * 0.3), u);
        f1.frequency.setValueAtTime([730, 530, 390, 570, 440][Math.floor(Math.random() * 5)], u);
        f2.frequency.setValueAtTime([1090, 1840, 1990, 840, 1020][Math.floor(Math.random() * 5)], u);
        g.gain.linearRampToValueAtTime(0.14, u + 0.03); g.gain.linearRampToValueAtTime(0.0, u + len);
        u += len + 0.03 + Math.random() * 0.08;
        g.gain.setValueAtTime(0, u);
      }
      o.connect(f1); o.connect(f2); f1.connect(mix); f2.connect(mix); mix.connect(g); g.connect(d); o.start(t); o.stop(u + 0.05);
      return [o];
    }, 0.5);
  }

  tickAmbient(dt: number, p: V, o: { people: V[]; fire: V | null; drips: boolean; spiders: V | null; cold: number; tired: boolean; far: boolean }) {
    const around = (r: number, up = 3): V => { const a = Math.random() * 6.28, q = r * (0.3 + Math.random()); return [p[0] + Math.cos(a) * q, p[1] + (Math.random() - 0.2) * up, p[2] + Math.sin(a) * q]; };
    this.resume();
    if ((this.dripT -= dt) <= 0) { this.dripT = o.drips ? 0.08 + Math.random() * Math.random() * 1.4 : 1 + Math.random() * 3; this.drip(around(Math.random() < 0.3 ? 3 : 18), 0.3 + Math.random()); }
    if ((this.tickT -= dt) <= 0) { this.tickT = 7 + Math.random() * 22; this.rock(around(30), 0.2 + Math.random() * 0.35); }
    if ((this.screamT -= dt) <= 0) { this.screamT = 110 + Math.random() * 240; if (o.far) this.scream(around(45)); }
    if ((this.talkT -= dt) <= 0) { this.talkT = 0.7 + Math.random() * 2.2; if (o.people.length) { const i = Math.floor(Math.random() * o.people.length); this.talk(o.people[i], i + 1, 2 + Math.floor(Math.random() * 7)); } }
    if ((this.crackT -= dt) <= 0) { this.crackT = 0.05 + Math.random() * 0.35; if (o.fire) { const f = o.fire; this.shot(f, 0.1, "ambient", (d, t) => [this.burst(d, t, 900 + Math.random() * 3000, 3, 0.12 * Math.random(), 0.02)], 0.2); } }
    if ((this.chitT -= dt) <= 0) { this.chitT = 1 + Math.random() * 5; if (o.spiders) this.chitter(o.spiders); }
    if ((this.breathT -= dt) <= 0) { this.breathT = o.tired ? 1.7 : 3.6 + Math.random(); this.breath((o.tired ? 1 : 0) + o.cold * 0.6); }
  }
  dispose() {
    for (const n of this.nodes) try { n.stop(); } catch { }
    this.nodes = [];
    window.clearTimeout(this.paWait); window.speechSynthesis?.cancel();
    void this.ctx.close();
  }
}
