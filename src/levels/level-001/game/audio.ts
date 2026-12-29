import { chipTalk, CHIP_SECS } from "../../../shared/people/chipmunk-voice";
import { SfxPool, limiter, type Rank } from "../../../shared/system/sfx";
import { loadBark, houndBark, houndClaws, houndGrowl, houndStep } from "../../../shared/entities/hound/hound-voice";
// All sound is generated in code. Keep it quiet and sparse.

import sirenUrl from "../../../shared/ambience/siren.mp3";
import shotUrl from "../../../shared/ambience/pistol-shot.mp3";
import crowdUrl from "../../../shared/ambience/crowd-talk.mp3";

const CROWD_GAIN = 0.5;

export class Sound {
  private clips = new Map<string, Promise<AudioBuffer>>();
  private crowd: GainNode | null = null;
  ctx: AudioContext;
  master: GainNode;
  private pool!: SfxPool;
  hallVerb: ConvolverNode; roomVerb: ConvolverNode;
  hallSend: GainNode; roomSend: GainNode;
  humGain: GainNode;
  noiseBuf: AudioBuffer;
  private nodes: AudioScheduledSourceNode[] = [];
  private corr = false;
  private humTarget = 1;
  private humLevel = 1;

  constructor() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC();
    const ctx = this.ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    this.master = ctx.createGain(); this.master.gain.value = 0.9;
    this.master.connect(comp); comp.connect(limiter(ctx));
    this.pool = new SfxPool(ctx);
    this.hallVerb = ctx.createConvolver(); this.hallVerb.buffer = this.impulse(3.2, 2.6);
    this.roomVerb = ctx.createConvolver(); this.roomVerb.buffer = this.impulse(0.7, 5);
    this.hallSend = ctx.createGain(); this.roomSend = ctx.createGain();
    this.hallSend.connect(this.hallVerb); this.roomSend.connect(this.roomVerb);
    const vg = ctx.createGain(); vg.gain.value = 0.8;
    this.hallVerb.connect(vg); this.roomVerb.connect(vg); vg.connect(this.master);
    this.hallSend.gain.value = 1; this.roomSend.gain.value = 0;
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.humGain = ctx.createGain(); this.humGain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 160;
    const n = this.loopNoise(); n.connect(lp); lp.connect(this.humGain);
    const o1 = ctx.createOscillator(); o1.frequency.value = 50.2; const g1 = ctx.createGain(); g1.gain.value = 0.006;
    const o2 = ctx.createOscillator(); o2.frequency.value = 100.9; const g2 = ctx.createGain(); g2.gain.value = 0.0022;
    o1.connect(g1); g1.connect(this.humGain); o2.connect(g2); g2.connect(this.humGain);
    o1.start(); o2.start(); this.nodes.push(o1, o2);
    const hiss = this.loopNoise(); const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1400; bp.Q.value = 0.5;
    const hg = ctx.createGain(); hg.gain.value = 0.0016; hiss.connect(bp); bp.connect(hg); hg.connect(this.humGain);
    this.humGain.connect(this.master);
    loadBark(this.ctx, (b) => { this.barkBuf = b; });
  }
  private loopNoise() {
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.start(0, Math.random()); this.nodes.push(s);
    return s;
  }
  private impulse(sec: number, decay: number) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.45 * t);
        d[i] = lp * Math.pow(1 - t, decay) * (i < 400 ? i / 400 : 1);
      }
    }
    return b;
  }
  resume() { if (this.ctx.state !== "running") void this.ctx.resume(); }
  update(dt: number, x: number, y: number, z: number, yaw: number, corr: boolean, humMul: number) {
    this.pool.listen(x, z);
    const l = this.ctx.listener;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (l.positionX) {
      l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z;
      l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    }
    if (corr !== this.corr) {
      this.corr = corr;
      const t = this.ctx.currentTime;
      this.hallSend.gain.setTargetAtTime(corr ? 0 : 1, t, 0.3); this.roomSend.gain.setTargetAtTime(corr ? 1 : 0, t, 0.3);
    }
    this.humTarget = humMul;
    this.humLevel += (this.humTarget - this.humLevel) * Math.min(1, dt * (humMul < this.humLevel ? 3 : 0.7));
    this.humGain.gain.value = this.humLevel * (corr ? 0.5 : 1) * 0.55;
  }
  private barkBuf: AudioBuffer | null = null;
  bark(pos: [number, number, number], far = false) { if (!this.barkBuf) return; const o = this.out(pos, far ? 0.8 : 1.0, far ? 2.0 : 1.2, 4, "always"); houndBark(this.ctx, o.input, this.barkBuf, far); }
  claws(pos: [number, number, number], n = 6, fast = false) { const o = this.out(pos, 0.6, 0.9, n * 0.25 + 1, "always"); houndClaws(this.ctx, o.input, this.noiseBuf, this.noiseBuf, n, fast); }
  step(pos: [number, number, number]) { const o = this.out(pos, 0.3, 0.6, 2, "always"); houndStep(this.ctx, o.input, this.noiseBuf, this.noiseBuf); }
  growl(pos: [number, number, number]) { const o = this.out(pos, 0.6, 1.0, 2.5, "always"); houndGrowl(this.ctx, o.input, this.noiseBuf); }
  private out(pos: [number, number, number] | null, gain: number, wet: number, secs = 2, rank: Rank = pos ? "near" : "always", ref = 2): { input: GainNode; t: number } {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.gain.value = gain;
    const t = ctx.currentTime;
    const h = this.pool.admit(pos, secs, rank);
    if (!h) return { input: g, t };
    let tail: AudioNode = g;
    if (pos) {
      const p = ctx.createPanner(); p.panningModel = "equalpower"; p.distanceModel = "inverse"; p.refDistance = ref; p.rolloffFactor = 1.1; p.maxDistance = 90;
      p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2];
      g.connect(p); tail = p;
    }
    tail.connect(this.master);
    const s = ctx.createGain(); s.gain.value = wet; tail.connect(s); s.connect(this.hallSend); s.connect(this.roomSend);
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
  private clip(url: string, pos: [number, number, number], gain: number, wet: number, rank: Rank = "near", ref = 2) {
    let c = this.clips.get(url);
    if (!c) { c = fetch(url).then((r) => r.arrayBuffer()).then((a) => this.ctx.decodeAudioData(a)); this.clips.set(url, c); }
    void c.then((buf) => { const src = this.ctx.createBufferSource(); src.buffer = buf; src.connect(this.out(pos, gain, wet, buf.duration + 0.5, rank, ref).input); src.start(); }).catch(() => {});
  }
  siren(pos: [number, number, number]) { this.clip(sirenUrl, pos, 2.2, 0.7, "always"); }
  gunshot(pos: [number, number, number]) { this.clip(shotUrl, pos, 1.8, 1.2, "always", 12); }
  murmur(pos: [number, number, number], who?: object, text?: string) {
    chipTalk(this.ctx, this.out(pos, 1.4, 0.35, CHIP_SECS).input, who, text);
  }
  babble(level: number) {
    if (!this.crowd) {
      if (level <= 0) return;
      const gain = this.ctx.createGain(); gain.gain.value = 0; gain.connect(this.master); this.crowd = gain;
      void fetch(crowdUrl).then((r) => r.arrayBuffer()).then((a) => this.ctx.decodeAudioData(a)).then((buf) => {
        if (this.ctx.state === "closed") return;
        const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
        src.loopStart = 0.05; src.loopEnd = buf.duration - 0.05; src.connect(gain); src.start(); this.nodes.push(src);
      }).catch(() => {});
    }
    this.crowd.gain.setTargetAtTime(level * CROWD_GAIN, this.ctx.currentTime, 0.6);
  }
  chime() { const o = this.out(null, 0.5, 1, 2, "near"), t = this.ctx.currentTime; this.tone(o.input, t, 660, 660, 0.6, 0.4); this.tone(o.input, t + 0.35, 523, 523, 0.9, 0.4); }
  footstep(run: boolean, puddle: boolean, pos: [number, number, number] | null = null, soft = 1, rank: Rank = pos ? "near" : "always") {
    const o = this.out(pos, (run ? 0.5 : 0.3) * soft, this.corr ? 0.6 : (puddle ? 1.0 : 0.85), 2, rank);
    const t = o.t;
    const f = 800 + Math.random() * 500;
    this.burst(o.input, t, 0.07, "bandpass", f, 0.9, 0.9);
    this.tone(o.input, t, 90, 50, 0.1, 0.8);
    if (puddle) {
      this.burst(o.input, t + 0.004, 0.11, "lowpass", 1300 + Math.random() * 400, 0.5, 0.5, 0.006);
      this.burst(o.input, t + 0.025, 0.09 + Math.random() * 0.05, "bandpass", 2600 + Math.random() * 900, 0.6, 0.16, 0.012);
    }
  }
  drip(pos: [number, number, number]) {
    const o = this.out(pos, 0.5, 1.4, 2, "ambient");
    this.tone(o.input, o.t, 1700 + Math.random() * 500, 800, 0.05, 0.5);
    this.burst(o.input, o.t, 0.03, "highpass", 3500, 0.5, 0.15);
  }
  clang(pos: [number, number, number]) {
    const o = this.out(pos, 0.55, 1.6, 3.5, "ambient");
    const base = 150 + Math.random() * 70;
    [1, 2.57, 4.31, 6.9].forEach((m, i) => this.tone(o.input, o.t, base * m, base * m * 0.99, 2.4 / (1 + i * 0.8), 0.25 / (1 + i * 0.5)));
    this.burst(o.input, o.t, 0.12, "bandpass", 900, 1.2, 0.35);
  }
  slap(pos: [number, number, number], gain = 1) {
    const o = this.out(pos, 0.9 * gain, 0.9, 2, "ambient");
    this.burst(o.input, o.t, 0.09, "lowpass", 700, 0.7, 0.8, 0.002);
    this.burst(o.input, o.t + 0.005, 0.05, "bandpass", 1900, 1.5, 0.35, 0.002);
    this.tone(o.input, o.t, 130, 60, 0.12, 0.6);
  }
  tap(pos: [number, number, number]) {
    const o = this.out(pos, 0.5, 1.0, 2, "ambient");
    this.burst(o.input, o.t, 0.025, "bandpass", 2300, 3, 0.9, 0.001);
    this.tone(o.input, o.t, 420, 380, 0.04, 0.25, "triangle");
  }
  grate(pos: [number, number, number], dur = 4) {
    const o = this.out(pos, 0.5, 1.0, dur + 0.5);
    const t = o.t, ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 500; f.Q.value = 6;
    f.frequency.linearRampToValueAtTime(900, t + dur);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 7; const lg = ctx.createGain(); lg.gain.value = 0.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + dur * 0.5); g.gain.linearRampToValueAtTime(0, t + dur);
    lfo.connect(lg); lg.connect(g.gain);
    s.connect(f); f.connect(g); g.connect(o.input); s.start(t); s.stop(t + dur + 0.1); lfo.start(t); lfo.stop(t + dur + 0.1);
  }
  creak(pos: [number, number, number] | null) {
    const o = this.out(pos, 0.5, 1.0, 2);
    const t = o.t, ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = "sawtooth"; osc.frequency.setValueAtTime(150, t); osc.frequency.linearRampToValueAtTime(260, t + 0.8);
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 600; f.Q.value = 5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.2); g.gain.linearRampToValueAtTime(0, t + 0.85);
    osc.connect(f); f.connect(g); g.connect(o.input); osc.start(t); osc.stop(t + 0.9);
    this.burst(o.input, t + 0.78, 0.12, "lowpass", 400, 0.7, 0.5);
  }
  lightsFail() {
    const o = this.out(null, 0.7, 0.8, 3.5, "near");
    const t = o.t;
    for (let k = 0; k < 5; k++) this.burst(o.input, t + k * 0.23 + Math.random() * 0.1, 0.05, "bandpass", 160 + Math.random() * 400, 4, 0.25);
    this.tone(o.input, t + 1.5, 62, 28, 0.9, 0.9);
    this.burst(o.input, t + 1.5, 0.25, "lowpass", 300, 0.6, 0.6);
  }
  lightsOn() {
    const o = this.out(null, 0.6, 0.8);
    this.tone(o.input, o.t, 90, 45, 0.5, 0.7);
    this.burst(o.input, o.t + 0.3, 0.06, "bandpass", 3000, 3, 0.15);
  }
  thump() { const o = this.out(null, 0.5, 0.3, 2, "always"); this.tone(o.input, o.t, 60, 38, 0.2, 0.8); this.tone(o.input, o.t + 0.2, 55, 35, 0.2, 0.5); }
  pickup() { const o = this.out(null, 0.25, 0.3); this.burst(o.input, o.t, 0.12, "bandpass", 1500, 1, 0.5); this.burst(o.input, o.t + 0.09, 0.1, "bandpass", 900, 1, 0.4); }
  dispose() {
    for (const n of this.nodes) { try { n.stop(); } catch { } }
    void this.ctx.close();
  }
}
