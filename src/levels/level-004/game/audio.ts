import shotUrl from "../../../shared/ambience/pistol-shot.mp3";
import { chipTalk, CHIP_SECS } from "../../../shared/people/chipmunk-voice";
import { SfxPool, limiter, type Rank, type Handle } from "../../../shared/system/sfx";
// Synthesised office sound: ballast hum, ventilation hush, vending compressor, buzzing lamps, footsteps (carpet / tile), doors, cooler.
// Physical sounds are filtered noise and detuned partials with irregular timing. No music, beeps or stingers.
import { loadBark, houndBark, houndClaws, houndGrowl, houndStep } from "../../../shared/entities/hound/hound-voice";
export type V3 = [number, number, number];

export class Sound {
  ctx: AudioContext; master: GainNode; wet: GainNode; dry: GainNode; noise: AudioBuffer; broken = false; private pool!: SfxPool; private low!: AudioBuffer; private bark: AudioBuffer | null = null; private pistol: AudioBuffer | null = null;
  private bed: AudioNode[] = []; private vendGain!: GainNode; private vendPan!: PannerNode; private buzzGain!: GainNode; private buzzPan!: PannerNode;
  private ventGain!: GainNode; private ventFilt!: BiquadFilterNode; private humGain!: GainNode; private tone!: GainNode;
  private vendOn = 1; private vendT = 20; private disposed = false;
  constructor() {
    const AC = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.9;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
    this.master.connect(comp); comp.connect(limiter(c));
    this.pool = new SfxPool(c);
    this.dry = c.createGain(); this.dry.connect(this.master);
    this.wet = c.createGain(); this.wet.gain.value = 0.22;
    const conv = c.createConvolver(); conv.buffer = this.impulse(1.1); this.wet.connect(conv); conv.connect(this.master);
    this.noise = this.makeNoise(6);
    this.low = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const lo = this.low.getChannelData(0); for (let i = 0, v = 0; i < lo.length; i++) { v = (v + 0.02 * (Math.random() * 2 - 1)) / 1.02; lo[i] = v * 3.5; }
    loadBark(c, (b) => { this.bark = b; });
    void fetch(shotUrl).then((r) => r.arrayBuffer()).then((d) => c.decodeAudioData(d)).then((b) => { this.pistol = b; }).catch(() => {});
    c.onstatechange = () => { if (c.state === "closed") this.broken = true; };
    this.buildBeds();
  }
  resume() { if (this.ctx.state === "suspended") void this.ctx.resume(); }
  private makeNoise(sec: number) {
    const n = this.ctx.sampleRate * sec, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    const f = Math.floor(this.ctx.sampleRate * 0.2);
    for (let i = 0; i < f; i++) { const t = i / f; d[i] = d[i] * t + d[n - f + i] * (1 - t); }
    return b;
  }
  private impulse(sec: number) {
    const n = Math.floor(this.ctx.sampleRate * sec), b = this.ctx.createBuffer(2, n, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); }
    return b;
  }
  private loop(rate = 1): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate;
    s.start(0, Math.random() * 5); this.bed.push(s); return s;
  }
  private osc(type: OscillatorType, f: number): OscillatorNode { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); this.bed.push(o); return o; }
  private buildBeds() {
    const c = this.ctx;
    this.humGain = c.createGain(); this.humGain.gain.value = 0.014; this.humGain.connect(this.dry);
    for (const [f, g] of [[59.8, 0.6], [120.3, 1], [180.1, 0.35], [240.6, 0.5], [360.9, 0.12], [481.4, 0.06]] as const) {
      const o = this.osc("sine", f), gg = c.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(this.humGain);
      const lfo = this.osc("sine", 0.05 + Math.random() * 0.12), lg = c.createGain(); lg.gain.value = 0.15 * g; lfo.connect(lg); lg.connect(gg.gain);
    }
    this.ventGain = c.createGain(); this.ventGain.gain.value = 0.05; this.ventGain.connect(this.dry); this.ventGain.connect(this.wet);
    this.ventFilt = c.createBiquadFilter(); this.ventFilt.type = "lowpass"; this.ventFilt.frequency.value = 700; this.ventFilt.Q.value = 0.4;
    const ns = this.loop(0.97), hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 90;
    ns.connect(hp); hp.connect(this.ventFilt); this.ventFilt.connect(this.ventGain);
    const lf = this.osc("sine", 0.043), lg2 = c.createGain(); lg2.gain.value = 180; lf.connect(lg2); lg2.connect(this.ventFilt.frequency);
    this.tone = c.createGain(); this.tone.gain.value = 0.02; const n2 = this.loop(0.5), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 160; n2.connect(lp); lp.connect(this.tone); this.tone.connect(this.dry);
    this.vendPan = this.panner(); this.vendGain = c.createGain(); this.vendGain.gain.value = 0;
    const vo = this.osc("sawtooth", 57.5), vf = c.createBiquadFilter(); vf.type = "lowpass"; vf.frequency.value = 260; vo.connect(vf);
    const vo2 = this.osc("sine", 115.4), v2 = c.createGain(); v2.gain.value = 0.5; vo2.connect(v2); v2.connect(vf);
    const vn = this.loop(0.7), vb = c.createBiquadFilter(); vb.type = "bandpass"; vb.frequency.value = 240; vb.Q.value = 1.2; const vg = c.createGain(); vg.gain.value = 0.5; vn.connect(vb); vb.connect(vg); vg.connect(vf);
    vf.connect(this.vendGain); this.vendGain.connect(this.vendPan); this.vendPan.connect(this.dry);
    this.buzzPan = this.panner(); this.buzzGain = c.createGain(); this.buzzGain.gain.value = 0;
    const bo = this.osc("sawtooth", 120.2), bf = c.createBiquadFilter(); bf.type = "bandpass"; bf.frequency.value = 900; bf.Q.value = 3; bo.connect(bf);
    const am = this.osc("sine", 7.3), ag = c.createGain(); ag.gain.value = 0.4; am.connect(ag); const bg = c.createGain(); bg.gain.value = 0.6; ag.connect(bg.gain); bf.connect(bg); bg.connect(this.buzzGain);
    this.buzzGain.connect(this.buzzPan); this.buzzPan.connect(this.dry);
  }
  panner(): PannerNode {
    const p = this.ctx.createPanner(); p.panningModel = "HRTF"; p.distanceModel = "inverse"; p.refDistance = 1.5; p.rolloffFactor = 1.2; p.maxDistance = 60; return p;
  }
  update(dt: number, x: number, y: number, z: number, yaw: number, vend: { x: number; z: number; d: number } | null, buzz: { x: number; z: number; d: number } | null, size: number, indoorsStair: boolean) {
    if (this.disposed) return;
    const L = this.ctx.listener, t = this.ctx.currentTime; 
    this.pool.listen(x, z);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (L.positionX) { L.positionX.value = x; L.positionY.value = y; L.positionZ.value = z; L.forwardX.value = fx; L.forwardY.value = 0; L.forwardZ.value = fz; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    this.vendT -= dt;
    if (this.vendT <= 0) { this.vendOn = this.vendOn ? 0 : 1; this.vendT = this.vendOn ? 25 + Math.random() * 40 : 18 + Math.random() * 50; }
    if (vend) { this.vendPan.positionX.value = vend.x; this.vendPan.positionY.value = 1; this.vendPan.positionZ.value = vend.z; }
    this.vendGain.gain.setTargetAtTime(vend && vend.d < 22 ? 0.06 * this.vendOn * (1 - vend.d / 22) : 0, t, 1.2);
    if (buzz) { this.buzzPan.positionX.value = buzz.x; this.buzzPan.positionY.value = 2.6; this.buzzPan.positionZ.value = buzz.z; }
    this.buzzGain.gain.setTargetAtTime(buzz && buzz.d < 14 ? 0.035 * (1 - buzz.d / 14) : 0, t, 0.4);
    this.ventGain.gain.setTargetAtTime(0.045 + 0.02 * size, t, 1.5);
    this.wet.gain.setTargetAtTime(indoorsStair ? 0.5 : 0.12 + 0.2 * size, t, 0.8);
  }
  private out(pos?: V3, secs = 2, rank: Rank = "near"): AudioNode {
    if (!pos) return this.dry;
    const h = this.pool.admit(pos, secs, rank);
    return h ? this.placed(pos, h) : this.ctx.createGain();
  }
  private placed(pos: V3, h: Handle): PannerNode {
    const p = this.panner(); p.panningModel = "equalpower";
    p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2]; p.connect(this.dry); p.connect(this.wet);
    h.own(p);
    return p;
  }
  gunshot(pos: V3) {
    if (!this.pistol || this.disposed) return;
    const h = this.pool.admit(pos, this.pistol.duration + 0.5, "always"); if (!h) return;
    const p = this.placed(pos, h), g = this.ctx.createGain(), s = this.ctx.createBufferSource();
    p.refDistance = 12; g.gain.value = 1.8; s.buffer = this.pistol; s.connect(g); g.connect(p); s.start();
  }
  murmur(pos: V3, who?: object, text?: string) {
    if (this.disposed || this.ctx.state !== "running") return;
    chipTalk(this.ctx, this.out(pos, CHIP_SECS), who, text);
  }
  private burst(o: { f: number; q?: number; type?: BiquadFilterType; dur: number; gain: number; attack?: number; rate?: number; pos?: V3; delay?: number; sweep?: number; rank?: Rank }) {
    if (this.disposed || this.ctx.state !== "running") return;
    const c = this.ctx, t = c.currentTime + (o.delay ?? 0);
    const s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = (o.rate ?? 1) * (0.9 + Math.random() * 0.2);
    const f = c.createBiquadFilter(); f.type = o.type ?? "bandpass"; f.frequency.setValueAtTime(o.f, t); f.Q.value = o.q ?? 1;
    if (o.sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.f * o.sweep), t + o.dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.gain, t + (o.attack ?? 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    s.connect(f); f.connect(g); g.connect(this.out(o.pos, (o.delay ?? 0) + o.dur + 0.2, o.rank));
    s.start(t, Math.random() * 4, o.dur + 0.05);
  }
  private tone1(f0: number, f1: number, dur: number, gain: number, pos?: V3, delay = 0, type: OscillatorType = "sine", rank: Rank = "near") {
    if (this.disposed || this.ctx.state !== "running") return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out(pos, delay + dur + 0.2, rank)); o.start(t); o.stop(t + dur + 0.05);
  }
  footstep(surface: number, mode: number) {
    const lvl = mode === 1 ? 1.5 : mode === 2 ? 0.45 : 1;
    if (surface === 0) { this.burst({ f: 380 + Math.random() * 120, q: 0.6, type: "lowpass", dur: 0.11, gain: 0.1 * lvl, rate: 0.9 }); this.tone1(90, 55, 0.07, 0.05 * lvl); }
    else if (surface === 1) { this.burst({ f: 1900 + Math.random() * 500, q: 0.9, dur: 0.07, gain: 0.13 * lvl, attack: 0.002 }); this.burst({ f: 500, q: 0.7, type: "lowpass", dur: 0.12, gain: 0.07 * lvl }); }
    else { this.burst({ f: 1100 + Math.random() * 400, q: 0.8, dur: 0.1, gain: 0.15 * lvl, attack: 0.002 }); this.burst({ f: 300, type: "lowpass", dur: 0.2, gain: 0.08 * lvl }); }
  }
  doorOpen(pos: V3) { this.burst({ f: 260, q: 0.8, type: "lowpass", dur: 0.12, gain: 0.05, pos }); this.burst({ f: 3200, q: 2, dur: 0.012, gain: 0.05, attack: 0.001, pos, delay: 0.02 }); }
  doorClose(pos: V3) {
    this.burst({ f: 900, q: 0.6, type: "bandpass", dur: 0.9, gain: 0.03, attack: 0.25, pos, sweep: 0.5 });
    this.burst({ f: 3500, q: 3, dur: 0.018, gain: 0.09, attack: 0.001, pos, delay: 0.88 }); this.tone1(1500, 900, 0.02, 0.03, pos, 0.89, "square");
    this.burst({ f: 200, type: "lowpass", dur: 0.1, gain: 0.07, pos, delay: 0.86 });
  }
  gurgle(pos: V3) { const n = 3 + Math.floor(Math.random() * 4); let t = 0; for (let i = 0; i < n; i++) { const f = 220 + Math.random() * 260; this.tone1(f, f * (1.8 + Math.random()), 0.09 + Math.random() * 0.07, 0.05, pos, t); t += 0.12 + Math.random() * 0.4; } this.burst({ f: 700, q: 1, dur: 0.5, gain: 0.01, pos, attack: 0.1 }); }
  fill(pos: V3, dur = 2.2) { this.burst({ f: 900, q: 0.7, dur, gain: 0.07, attack: 0.15, pos, sweep: 1.5 }); for (let i = 0; i < 8; i++) this.tone1(300 + Math.random() * 200, 700, 0.07, 0.04, pos, 0.1 + i * dur / 9 + Math.random() * 0.1); }
  drink() { this.burst({ f: 600, q: 0.6, dur: 0.35, gain: 0.05, attack: 0.08 }); this.tone1(200, 120, 0.12, 0.05, undefined, 0.45); this.tone1(240, 140, 0.1, 0.04, undefined, 0.62); }
  pickup() { this.burst({ f: 1400, q: 0.9, dur: 0.06, gain: 0.07, attack: 0.002 }); this.burst({ f: 400, type: "lowpass", dur: 0.14, gain: 0.05, delay: 0.03 }); }
  vend(pos: V3) { this.burst({ f: 300, type: "lowpass", dur: 0.5, gain: 0.09, pos, attack: 0.05 }); this.burst({ f: 1500, q: 1.2, dur: 0.08, gain: 0.1, pos, delay: 0.7, attack: 0.002 }); this.burst({ f: 220, type: "lowpass", dur: 0.2, gain: 0.12, pos, delay: 0.95 }); }
  noop(pos?: V3) { this.burst({ f: 500, type: "lowpass", dur: 0.12, gain: 0.05, pos }); this.burst({ f: 2400, q: 2, dur: 0.01, gain: 0.04, pos, delay: 0.03 }); }
  click() { this.burst({ f: 3000, q: 3, dur: 0.012, gain: 0.07, attack: 0.001 }); }
  elevator(pos: V3, open: boolean) { this.burst({ f: 160, q: 0.8, type: "lowpass", dur: 2.4, gain: 0.12, pos, attack: 0.3 }); this.burst({ f: open ? 900 : 700, q: 1, dur: 1.8, gain: 0.04, pos, attack: 0.4, sweep: open ? 1.4 : 0.7 }); this.burst({ f: 140, type: "lowpass", dur: 0.25, gain: 0.14, pos, delay: 2.2 }); }
  descend() { this.burst({ f: 90, type: "lowpass", dur: 5, gain: 0.16, attack: 1.2, rate: 0.5 }); }
  stairsDown() { for (let i = 0; i < 6; i++) this.footstep(2, 0); }
  warn(pos: V3) { this.burst({ f: 500, q: 0.7, type: "lowpass", dur: 0.4, gain: 0.04, pos }); }
  thud(pos?: V3) { this.tone1(110, 45, 0.25, 0.12, pos); this.burst({ f: 250, type: "lowpass", dur: 0.2, gain: 0.1, pos }); }
  scratch(pos: V3) { for (let i = 0; i < 4; i++) this.burst({ f: 2600 + Math.random() * 1500, q: 2, dur: 0.12, gain: 0.03, pos, rank: "always", delay: i * (0.18 + Math.random() * 0.2) }); }
  growl(pos: V3) { this.burst({ f: 110, q: 2, dur: 1.2, gain: 0.12, pos, rank: "always", attack: 0.2, sweep: 0.7 }); this.tone1(70, 50, 1.1, 0.06, pos, 0, "sawtooth", "always"); }
  private voice(pos: V3, secs = 3): AudioNode { const h = this.pool.admit(pos, secs, "always"); return h ? this.placed(pos, h) : this.ctx.createGain(); }
  houndBark(pos: V3) { if (this.bark) houndBark(this.ctx, this.voice(pos, 4), this.bark, false); }
  houndGrowl(pos: V3) { houndGrowl(this.ctx, this.voice(pos), this.noise); }
  houndClaws(pos: V3) { houndClaws(this.ctx, this.voice(pos), this.noise, this.low, 8, true); }
  houndStep(pos: V3) { houndStep(this.ctx, this.voice(pos, 0.6), this.noise, this.low); }
  pad(pos: V3) { this.burst({ f: 200, type: "lowpass", dur: 0.12, gain: 0.08, pos, rank: "always" }); }
  dispose() {
    this.disposed = true;
    for (const n of this.bed) { try { (n as AudioScheduledSourceNode).stop(); } catch { } try { n.disconnect(); } catch { } }
    this.bed = [];
    void this.ctx.close().catch(() => undefined);
  }
}
