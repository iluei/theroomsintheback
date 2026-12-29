import { SfxPool, limiter } from "../../../shared/system/sfx";
// Synthesised audio for Level 588. The level is completely silent: nothing here ever plays on its own.
// Every sound is triggered by something the player does (steps, splashes, picking up, using, setting down).
export class Sound {
  ctx: AudioContext;
  private bus: GainNode;
  private pool!: SfxPool;
  private lp: BiquadFilterNode;
  private send: GainNode;
  private noise: AudioBuffer;
  private under = false;
  private lastStep = 0;
  constructor() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = (this.ctx = new AC());
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3;
    const master = ctx.createGain(); master.gain.value = 0.9;
    this.lp = ctx.createBiquadFilter(); this.lp.type = "lowpass"; this.lp.frequency.value = 20000;
    this.bus = ctx.createGain();
    this.bus.connect(this.lp); this.lp.connect(master); master.connect(comp); comp.connect(limiter(ctx));
    this.pool = new SfxPool(ctx);
    const verb = ctx.createConvolver(); verb.buffer = this.impulse(2.6, 3);
    this.send = ctx.createGain(); this.send.gain.value = 1;
    const vg = ctx.createGain(); vg.gain.value = 0.6;
    this.send.connect(verb); verb.connect(vg); vg.connect(this.lp);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  private impulse(sec: number, decay: number) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.5 - 0.42 * t); d[i] = lp * Math.pow(1 - t, decay) * (i < 300 ? i / 300 : 1); }
    }
    return b;
  }
  resume() { if (this.ctx.state !== "running") void this.ctx.resume(); }
  setUnderwater(u: boolean) {
    if (u === this.under) return;
    this.under = u;
    this.lp.frequency.setTargetAtTime(u ? 650 : 20000, this.ctx.currentTime, 0.05);
  }
  private out(gain: number, wet: number): GainNode {
    const g = this.ctx.createGain(); g.gain.value = gain;
    const h = this.pool.admit(null, 3, "always");
    if (!h) return g;
    g.connect(this.bus);
    const s = this.ctx.createGain(); s.gain.value = wet; g.connect(s); s.connect(this.send);
    h.own(g, s);
    return g;
  }
  private burst(dest: AudioNode, t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, q: number, peak: number, attack = 0.004) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  private grains(dest: AudioNode, t: number, n: number, span: number, lo: number, hi: number, peak: number) {
    for (let i = 0; i < n; i++) {
      const at = t + Math.pow(Math.random(), 1.6) * span, f = lo + Math.random() * (hi - lo);
      this.burst(dest, at, 0.008 + Math.random() * 0.025, "bandpass", f, f * 0.8, 1.5, peak * (0.3 + Math.random() * 0.7), 0.001);
    }
  }
  footstep(kind: "ground" | "floor" | "tile" | "wade", run: boolean) {
    const now = this.ctx.currentTime;
    if (now - this.lastStep < 0.12) return;
    this.lastStep = now;
    const t = now, v = 0.9 + Math.random() * 0.2;
    if (kind === "wade") {
      const o = this.out(run ? 0.5 : 0.36, 0.5);
      this.burst(o, t, 0.35, "bandpass", 1400, 500, 0.9, 0.5, 0.01);
      this.burst(o, t + 0.04, 0.22, "highpass", 2600, 2600, 0.7, 0.2, 0.01);
      return;
    }
    if (kind === "ground") {
      const o = this.out(run ? 0.42 : 0.3, 0.08);
      this.burst(o, t, 0.13, "lowpass", 520 * v, 240, 0.5, 0.45, 0.018);
      this.burst(o, t + 0.01, 0.17, "bandpass", 2600 * v, 1700, 0.6, 0.16, 0.035);
      this.burst(o, t + 0.05, 0.1, "bandpass", 3800 * v, 2800, 0.8, 0.07, 0.02);
      return;
    }
    const o = this.out(run ? 0.55 : 0.4, 0.12);
    const bright = (kind === "tile" ? 1.12 : 1) * v;
    this.burst(o, t, 0.012, "highpass", 1800 * bright, 1800, 0.5, 0.55, 0.001);
    this.burst(o, t, 0.03, "bandpass", 2300 * bright, 1900, 2.5, 0.5, 0.001);
    this.burst(o, t, 0.07, "lowpass", 380 * v, 160, 0.7, 0.9, 0.002);
    const toe = t + (run ? 0.045 : 0.085) + Math.random() * 0.015;
    this.burst(o, toe, 0.045, "bandpass", 1300 * bright, 800, 0.8, 0.22, 0.004);
    this.burst(o, toe, 0.05, "lowpass", 500 * v, 220, 0.6, 0.3, 0.004);
  }
  splash(power: number) {
    const p = Math.min(1, Math.max(0.2, power)), o = this.out(0.5 + 0.4 * p, 0.25), t = this.ctx.currentTime;
    this.burst(o, t, 0.09, "lowpass", 6000, 1200, 0.5, 0.8, 0.002);
    this.burst(o, t, 0.3 + 0.2 * p, "lowpass", 420, 90, 0.7, 0.9 * p, 0.012);
    this.burst(o, t + 0.04, 0.6 + 0.6 * p, "lowpass", 3800, 700, 0.4, 0.55, 0.05);
    this.burst(o, t + 0.18, 0.5 + 0.5 * p, "bandpass", 2600, 1500, 0.5, 0.25 * p, 0.1);
    this.grains(o, t + 0.15, Math.round(30 + 60 * p), 0.7 + 0.5 * p, 1200, 5500, 0.22);
    this.burst(o, t + 0.5, 0.9, "lowpass", 900, 350, 0.5, 0.14, 0.25);
  }
  dive() {
    const o = this.out(0.55, 0.2), t = this.ctx.currentTime;
    this.burst(o, t, 0.8, "lowpass", 1100, 160, 0.6, 0.6, 0.04);
    this.grains(o, t + 0.05, 25, 0.7, 250, 900, 0.18);
  }
  surfaceBreath() {
    const o = this.out(0.45, 0.2), t = this.ctx.currentTime;
    this.burst(o, t, 0.35, "lowpass", 3200, 900, 0.5, 0.4, 0.02);
    this.grains(o, t + 0.08, 18, 0.6, 1500, 4500, 0.16);
  }
  pickup() {
    const o = this.out(0.6, 0.08), t = this.ctx.currentTime;
    this.burst(o, t, 0.09, "bandpass", 2400, 1500, 0.6, 0.22, 0.025);
    this.burst(o, t + 0.05, 0.05, "lowpass", 700, 250, 0.7, 0.55, 0.003);
    this.burst(o, t + 0.07, 0.18, "bandpass", 700, 1900, 0.7, 0.2, 0.07);
    this.grains(o, t, 8, 0.14, 2000, 5000, 0.08);
  }
  setdown() {
    const o = this.out(0.6, 0.12), t = this.ctx.currentTime;
    this.burst(o, t, 0.09, "lowpass", 450, 150, 0.7, 0.8, 0.003);
    this.burst(o, t, 0.025, "bandpass", 1800, 1400, 1.5, 0.3, 0.001);
    this.burst(o, t + 0.07, 0.1, "bandpass", 2200, 1400, 0.6, 0.1, 0.03);
  }
  use(kind: "drink" | "eat" | "none") {
    const o = this.out(0.55, 0.08), t = this.ctx.currentTime;
    if (kind === "drink") { for (let i = 0; i < 3; i++) { this.burst(o, t + i * 0.3, 0.12, "lowpass", 650, 220, 2, 0.6, 0.025); this.grains(o, t + i * 0.3, 4, 0.08, 800, 2000, 0.08); } }
    else if (kind === "eat") { for (let i = 0; i < 3; i++) this.grains(o, t + i * 0.3, 14, 0.11, 900, 4000, 0.3); }
    else this.burst(o, t, 0.08, "bandpass", 1800, 1100, 0.7, 0.2, 0.02);
  }
  dispose() { void this.ctx.close(); }
}
