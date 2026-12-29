import { SfxPool, limiter, type Rank } from "../../../shared/system/sfx";
import { clumpThump, clumpWet, mothFlutter } from "../../../shared/entities/clump-moth/creature-voice";
import { loadBark, houndBark, houndClaws, houndGrowl, houndStep } from "../../../shared/entities/hound/hound-voice";
// All sound is generated in code. Keep it quiet and sparse.
type P3 = [number, number, number];
export class Sound {
  ctx: AudioContext;
  master: GainNode;
  private pool!: SfxPool;
  tunnelVerb: ConvolverNode; roomVerb: ConvolverNode;
  tunnelSend: GainNode; roomSend: GainNode;
  noiseBuf: AudioBuffer;
  private nodes: AudioScheduledSourceNode[] = [];
  private bed: GainNode;
  private bedLevel = 1;
  private voices: { g: GainNode; p: PannerNode; target: number; lvl: number }[] = [];
  private beacon: { g: GainNode; p: PannerNode } | null = null;
  private space = "tunnel";
  constructor() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC();
    const ctx = this.ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.ratio.value = 3;
    this.master = ctx.createGain(); this.master.gain.value = 0.9;
    this.master.connect(comp); comp.connect(limiter(ctx));
    this.pool = new SfxPool(ctx);
    this.tunnelVerb = ctx.createConvolver(); this.tunnelVerb.buffer = this.impulse(2.4, 2.4, true);
    this.roomVerb = ctx.createConvolver(); this.roomVerb.buffer = this.impulse(0.6, 4.5, false);
    this.tunnelSend = ctx.createGain(); this.roomSend = ctx.createGain();
    this.tunnelSend.connect(this.tunnelVerb); this.roomSend.connect(this.roomVerb);
    const vg = ctx.createGain(); vg.gain.value = 0.85;
    this.tunnelVerb.connect(vg); this.roomVerb.connect(vg); vg.connect(this.master);
    this.tunnelSend.gain.value = 1; this.roomSend.gain.value = 0;
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.bed = ctx.createGain(); this.bed.gain.value = 0.5;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 130;
    const n = this.loopNoise(); n.connect(lp); lp.connect(this.bed);
    const mk = (f: number, g: number) => { const o = ctx.createOscillator(); o.frequency.value = f; const og = ctx.createGain(); og.gain.value = g; o.connect(og); og.connect(this.bed); o.start(); this.nodes.push(o); return o; };
    mk(49.8, 0.006); mk(99.9, 0.0025); const wob = mk(0.11, 0); void wob;
    const hiss = this.loopNoise(); const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 900; bp.Q.value = 0.4;
    const hg = ctx.createGain(); hg.gain.value = 0.0012; hiss.connect(bp); bp.connect(hg); hg.connect(this.bed);
    this.bed.connect(this.master);
    for (let i = 0; i < 2; i++) {
      const g = ctx.createGain(); g.gain.value = 0;
      const p = this.panner([0, 0, 0], 3, 1.4, 40);
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = 52 + i * 7.3;
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 220; f.Q.value = 2;
      const o2 = ctx.createOscillator(); o2.type = "square"; o2.frequency.value = 26.3 + i * 3.1; const g2 = ctx.createGain(); g2.gain.value = 0.35;
      const nn = this.loopNoise(); const nf = ctx.createBiquadFilter(); nf.type = "bandpass"; nf.frequency.value = 500 + i * 160; nf.Q.value = 1.2; const ng = ctx.createGain(); ng.gain.value = 0.25;
      o.connect(f); o2.connect(g2); g2.connect(f); nn.connect(nf); nf.connect(ng); ng.connect(f); f.connect(g); g.connect(p); p.connect(this.master);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.4 + i * 0.13; const lg = ctx.createGain(); lg.gain.value = 40; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
      o.start(); o2.start(); this.nodes.push(o, o2, lfo);
      this.voices.push({ g, p, target: 0, lvl: 0 });
    }
    {
      const g = ctx.createGain(); g.gain.value = 0;
      const p = this.panner([0, 0, 0], 2, 0.6, 120);
      const o = ctx.createOscillator(); o.frequency.value = 71; const o2 = ctx.createOscillator(); o2.frequency.value = 142.4; const g2 = ctx.createGain(); g2.gain.value = 0.3;
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(p); p.connect(this.master); o.start(); o2.start(); this.nodes.push(o, o2);
      this.beacon = { g, p };
    }
    loadBark(this.ctx, (b) => { this.barkBuf = b; });
  }
  private panner(pos: P3, ref: number, roll: number, max: number) {
    const p = this.ctx.createPanner(); p.panningModel = "HRTF"; p.distanceModel = "inverse"; p.refDistance = ref; p.rolloffFactor = roll; p.maxDistance = max;
    p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2];
    return p;
  }
  private loopNoise() {
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.start(0, Math.random()); this.nodes.push(s);
    return s;
  }
  private impulse(sec: number, decay: number, metallic: boolean) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += ((Math.random() * 2 - 1) - lp) * (0.7 - 0.55 * t);
        let v = lp * Math.pow(1 - t, decay) * (i < 300 ? i / 300 : 1);
        if (metallic && (i % 2400 < 3) && i > 2000) v += 0.5 * Math.pow(1 - t, decay + 1);
        d[i] = v;
      }
    }
    return b;
  }
  resume() { if (this.ctx.state !== "running") void this.ctx.resume(); }
  setSpace(s: string) {
    if (s === this.space) return;
    this.space = s;
    const t = this.ctx.currentTime;
    const tun = s === "tunnel" ? 1 : s === "packing" ? 0.9 : s === "void" ? 0.15 : 0;
    this.tunnelSend.gain.setTargetAtTime(tun, t, 0.2); this.roomSend.gain.setTargetAtTime(tun > 0.5 ? 0 : 1, t, 0.2);
    this.bedLevel = s === "void" ? 0 : s === "tunnel" ? 1 : 0.5;
  }
  update(dt: number, x: number, y: number, z: number, yaw: number, bedMul: number, machines: { x: number; z: number; silent: boolean }[], beacon: P3 | null) {
    this.pool.listen(x, z);
    const l = this.ctx.listener;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (l.positionX) { l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z; l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; }
    this.bed.gain.value += (0.5 * this.bedLevel * bedMul - this.bed.gain.value) * Math.min(1, dt * 1.5);
    machines.sort((a, b) => (a.x - x) ** 2 + (a.z - z) ** 2 - ((b.x - x) ** 2 + (b.z - z) ** 2));
    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i], m = machines[i];
      if (m && !m.silent && (m.x - x) ** 2 + (m.z - z) ** 2 < 900) {
        if (v.lvl < 0.02 || v.target === 0) { v.p.positionX.value = m.x; v.p.positionY.value = 1.2; v.p.positionZ.value = m.z; }
        v.target = 0.06;
        v.p.positionX.value += (m.x - v.p.positionX.value) * 0.2; v.p.positionZ.value += (m.z - v.p.positionZ.value) * 0.2;
      } else v.target = 0;
      v.lvl += (v.target - v.lvl) * Math.min(1, dt * 1.2);
      v.g.gain.value = v.lvl * (this.space === "tunnel" ? 1 : 0);
    }
    if (this.beacon) {
      if (beacon) { this.beacon.p.positionX.value = beacon[0]; this.beacon.p.positionY.value = beacon[1]; this.beacon.p.positionZ.value = beacon[2]; }
      const tg = beacon ? 0.07 : 0;
      this.beacon.g.gain.value += (tg - this.beacon.g.gain.value) * Math.min(1, dt * 1.5);
    }
  }
  private barkBuf: AudioBuffer | null = null;
  bark(pos: P3, far = false) { if (!this.barkBuf) return; const o = this.out(pos, far ? 0.8 : 1.0, far ? 2.0 : 1.2, 4, "always"); houndBark(this.ctx, o.input, this.barkBuf, far); }
  claws(pos: P3, n = 6, fast = false) { const o = this.out(pos, 0.6, 0.9, n * 0.25 + 1, "always"); houndClaws(this.ctx, o.input, this.noiseBuf, this.noiseBuf, n, fast); }
  step(pos: P3) { const o = this.out(pos, 0.3, 0.6, 2, "always"); houndStep(this.ctx, o.input, this.noiseBuf, this.noiseBuf); }
  growl(pos: P3) { const o = this.out(pos, 0.6, 1.0, 2.5, "always"); houndGrowl(this.ctx, o.input, this.noiseBuf); }
  thump(pos: P3) { const o = this.out(pos, 0.8, 1.0, 2, "always"); clumpThump(this.ctx, o.input, this.noiseBuf); }
  wet(pos: P3) { const o = this.out(pos, 0.4, 1.0, 2, "always"); clumpWet(this.ctx, o.input, this.noiseBuf); }
  moths(pos: P3, level: number) { const o = this.out(pos, 0.3 * level, 0.8, 2, "always"); mothFlutter(this.ctx, o.input, this.noiseBuf); }
  private out(pos: [number, number, number] | null, gain: number, wet: number, secs = 2, rank: Rank = pos ? "near" : "always"): { input: GainNode; t: number } {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.gain.value = gain;
    const t = ctx.currentTime;
    const h = this.pool.admit(pos, secs, rank);
    if (!h) return { input: g, t };
    let tail: AudioNode = g;
    if (pos) {
      const p = ctx.createPanner(); p.panningModel = "equalpower"; p.distanceModel = "inverse"; p.refDistance = 2; p.rolloffFactor = 1.1; p.maxDistance = 90;
      p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2];
      g.connect(p); tail = p;
    }
    tail.connect(this.master);
    const s = ctx.createGain(); s.gain.value = wet; tail.connect(s); s.connect(this.tunnelSend); s.connect(this.roomSend);
    h.own(g, tail, s);
    return { input: g, t };
  }
  private burst(dest: AudioNode, t: number, dur: number, ftype: BiquadFilterType, freq: number, q: number, peak: number, attack = 0.003) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  private tone(dest: AudioNode, t: number, f0: number, f1: number, dur: number, peak: number, type: OscillatorType = "sine") {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  footstep(run: boolean, crouch: boolean, surface: number) {
    const wet = this.space === "tunnel" ? 1.1 : this.space === "void" ? 0.6 : 0.5;
    const o = this.out(null, (run ? 0.5 : crouch ? 0.14 : 0.3), wet);
    const t = o.t;
    const f = surface === 1 ? 1700 + Math.random() * 600 : 700 + Math.random() * 500;
    this.burst(o.input, t, 0.07, "bandpass", f, 0.9, 0.8);
    this.tone(o.input, t, 90, 48, 0.1, 0.7);
    if (surface === 1) { this.burst(o.input, t + 0.01, 0.16, "bandpass", 3200, 3, 0.25); this.tone(o.input, t, 320, 280, 0.12, 0.12, "triangle"); }
    else this.burst(o.input, t, 0.05, "highpass", 3000, 0.6, 0.1);
  }
  drip(pos: P3) { const o = this.out(pos, 0.45, 1.6, 2, "ambient"); this.tone(o.input, o.t, 1500 + Math.random() * 500, 700, 0.05, 0.5); this.burst(o.input, o.t, 0.03, "highpass", 3500, 0.5, 0.15); this.tone(o.input, o.t + 0.2, 1200, 600, 0.04, 0.12); }
  knock(pos: P3) {
    const o = this.out(pos, 0.6, 1.8, 3, "ambient");
    const base = 90 + Math.random() * 40;
    [1, 2.4, 3.9].forEach((m, i) => this.tone(o.input, o.t, base * m, base * m * 0.97, 1.8 / (1 + i), 0.3 / (1 + i * 0.6)));
    this.burst(o.input, o.t, 0.08, "bandpass", 700, 1.5, 0.4);
  }
  smiler(pos: P3, level: number) {
    const o = this.out(pos, 0.3 * level, 1.0, 3, "always");
    for (let k = 0; k < 3; k++) this.burst(o.input, o.t + k * (0.5 + Math.random() * 0.3), 0.04, "bandpass", 2600 + Math.random() * 800, 6, 0.6, 0.001);
    this.burst(o.input, o.t + 0.1, 1.6, "bandpass", 1500, 4, 0.12, 0.5);
  }
  creak(pos: P3 | null) {
    const o = this.out(pos, 0.5, 1.0, 2); const t = o.t, ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = "sawtooth"; osc.frequency.setValueAtTime(150, t); osc.frequency.linearRampToValueAtTime(260, t + 0.8);
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 600; f.Q.value = 5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.2); g.gain.linearRampToValueAtTime(0, t + 0.85);
    osc.connect(f); f.connect(g); g.connect(o.input); osc.start(t); osc.stop(t + 0.9);
    this.burst(o.input, t + 0.78, 0.12, "lowpass", 400, 0.7, 0.5);
  }
  locked(pos: P3 | null) { const o = this.out(pos, 0.5, 0.8); this.burst(o.input, o.t, 0.03, "bandpass", 1800, 4, 0.8, 0.001); this.burst(o.input, o.t + 0.08, 0.03, "bandpass", 1400, 4, 0.6, 0.001); this.tone(o.input, o.t, 200, 180, 0.06, 0.2, "square"); }
  lightsFail(pos: P3 | null) { const o = this.out(pos, 0.5, 0.8, 3); for (let k = 0; k < 4; k++) this.burst(o.input, o.t + k * 0.21 + Math.random() * 0.1, 0.05, "bandpass", 160 + Math.random() * 400, 4, 0.22); this.tone(o.input, o.t + 1.2, 62, 28, 0.9, 0.7); }
  pickup() { const o = this.out(null, 0.25, 0.3); this.burst(o.input, o.t, 0.12, "bandpass", 1500, 1, 0.5); this.burst(o.input, o.t + 0.09, 0.1, "bandpass", 900, 1, 0.4); }
  drink() { const o = this.out(null, 0.3, 0.2); for (let k = 0; k < 3; k++) this.burst(o.input, o.t + k * 0.22, 0.16, "bandpass", 500 + k * 70, 2, 0.35, 0.04); }
  click() { const o = this.out(null, 0.2, 0.2); this.burst(o.input, o.t, 0.02, "bandpass", 2400, 3, 0.7, 0.001); }
  dispose() {
    for (const n of this.nodes) { try { n.stop(); } catch { } }
    void this.ctx.close();
  }
}
