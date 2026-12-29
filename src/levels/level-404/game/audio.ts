// Synthesised audio for Level 404: warm air, distant wind, soft drive clicks and grinding, whispers as texture, late footsteps. No music, no stingers.
type Pos = [number, number, number];

export class Sound {
  ctx: AudioContext; broken = false;
  private master: GainNode; private lp: BiquadFilterNode; private noiseW: AudioBuffer; private noiseB: AudioBuffer;
  private airG: GainNode; private windG: GainNode; private windF: BiquadFilterNode; private fanG: GainNode; private beltG: GainNode;
  private t = { click: 2, grind: 6, whisper: 14, wind: 0, swell: 0, creak: 20 };
  private illu = 1; private stepsSince = 0;
  private nodes: AudioNode[] = [];
  constructor() {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC();
    const c = this.ctx;
    this.lp = c.createBiquadFilter(); this.lp.type = "lowpass"; this.lp.frequency.value = 18000;
    this.master = c.createGain(); this.master.gain.value = 0.9;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3;
    this.master.connect(this.lp); this.lp.connect(comp); comp.connect(c.destination);
    this.noiseW = this.makeNoise(3.7, "white"); this.noiseB = this.makeNoise(5.3, "brown");
    this.airG = c.createGain(); this.airG.gain.value = 0.11;
    const air = this.loop(this.noiseB, 0.9), airF = c.createBiquadFilter(); airF.type = "lowpass"; airF.frequency.value = 1100;
    air.connect(airF); airF.connect(this.airG); this.airG.connect(this.master);
    this.windF = c.createBiquadFilter(); this.windF.type = "bandpass"; this.windF.frequency.value = 520; this.windF.Q.value = 0.8;
    this.windG = c.createGain(); this.windG.gain.value = 0.05;
    const wind = this.loop(this.noiseW, 1.07); wind.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.master);
    const tone = c.createGain(); tone.gain.value = 0.006; tone.connect(this.master);
    for (const f of [55.2, 82.9, 110.7, 165.1]) { const o = c.createOscillator(); o.type = "sine"; o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.004); o.connect(tone); o.start(); this.nodes.push(o); }
    this.fanG = c.createGain(); this.fanG.gain.value = 0;
    for (const f of [118, 119.7, 236.9]) { const o = c.createOscillator(); o.type = "triangle"; o.frequency.value = f; const g = c.createGain(); g.gain.value = f > 200 ? 0.2 : 0.5; o.connect(g); g.connect(this.fanG); o.start(); this.nodes.push(o); }
    const fn = this.loop(this.noiseW, 1), ff = c.createBiquadFilter(); ff.type = "bandpass"; ff.frequency.value = 2600; ff.Q.value = 0.6; const fg = c.createGain(); fg.gain.value = 0.12; fn.connect(ff); ff.connect(fg); fg.connect(this.fanG); this.fanG.connect(this.master);
    this.beltG = c.createGain(); this.beltG.gain.value = 0;
    const bn = this.loop(this.noiseB, 0.97), bf = c.createBiquadFilter(); bf.type = "lowpass"; bf.frequency.value = 160; bn.connect(bf); bf.connect(this.beltG); this.beltG.connect(this.master);
  }
  private makeNoise(sec: number, kind: "white" | "brown"): AudioBuffer {
    const c = this.ctx, b = c.createBuffer(1, Math.floor(c.sampleRate * sec), c.sampleRate), d = b.getChannelData(0); let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (kind === "white") d[i] = w * 0.6; else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } }
    return b;
  }
  private loop(buf: AudioBuffer, rate: number) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * buf.duration); this.nodes.push(s); return s; }
  resume() { if (this.ctx.state === "suspended") void this.ctx.resume(); }
  private pan(p?: Pos): AudioNode {
    const c = this.ctx, g = c.createGain();
    if (!p) { g.connect(this.master); return g; }
    const pn = c.createPanner(); pn.panningModel = "HRTF"; pn.distanceModel = "inverse"; pn.refDistance = 3; pn.rolloffFactor = 1.2; pn.maxDistance = 200;
    pn.positionX.value = p[0]; pn.positionY.value = p[1]; pn.positionZ.value = p[2]; g.connect(pn); pn.connect(this.master); return g;
  }
  private burst(out: AudioNode, buf: AudioBuffer, f: number, q: number, a: number, dec: number, gain: number, type: BiquadFilterType = "bandpass", t0 = 0, rate = 1) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const bf = c.createBiquadFilter(); bf.type = type; bf.frequency.value = f; bf.Q.value = q;
    const g = c.createGain(), t = c.currentTime + t0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
    s.connect(bf); bf.connect(g); g.connect(out); s.start(t, Math.random() * 2, a + dec + 0.05);
  }
  footstep(surface: number, run: boolean, late: number) {
    const out = this.pan(), f = surface === 1 ? 1500 : surface === 2 ? 420 : 760;
    this.burst(out, this.noiseB, f, 0.7, 0.006, run ? 0.11 : 0.15, run ? 0.5 : 0.36, "lowpass", 0, 0.9 + Math.random() * 0.2);
    this.burst(out, this.noiseW, f * 2.2, 0.8, 0.004, 0.05, 0.05, "bandpass");
    this.stepsSince++;
    if (late > 0 && this.stepsSince > 4 && Math.random() < late) {
      this.stepsSince = 0; const d = 0.32 + Math.random() * 0.22;
      this.burst(out, this.noiseB, f * 0.7, 0.7, 0.01, 0.2, 0.2, "lowpass", d, 0.85);
    }
  }
  laugh(p: Pos) {
    const c = this.ctx, out = this.pan(p), bits = [1, 0, 1, 0, 0, 1, 1, 1].map((b) => b || Math.random() < 0.15);
    let t = 0; const base = 420 + Math.random() * 120;
    bits.forEach((b, i) => {
      t += 0.12 + Math.random() * 0.07; if (!b) return;
      const o = c.createOscillator(); o.type = "triangle"; o.frequency.value = base * (1 + (i % 3) * 0.12) * (1 - i * 0.015);
      const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 1400; const g = c.createGain(), t0 = c.currentTime + t;
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.05, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
      o.connect(f); f.connect(g); g.connect(out); o.start(t0); o.stop(t0 + 0.14);
      this.burst(out, this.noiseW, 3200 + Math.random() * 1500, 6, 0.006, 0.07, 0.035, "bandpass", t);
    });
  }
  whisper(p: Pos) {
    const c = this.ctx, out = this.pan(p), dur = 1.2 + Math.random() * 1.6, t0 = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noiseW; const bf = c.createBiquadFilter(); bf.type = "bandpass"; bf.Q.value = 5; bf.frequency.setValueAtTime(1600 + Math.random() * 800, t0);
    for (let i = 1; i < 5; i++) bf.frequency.linearRampToValueAtTime(1400 + Math.random() * 2600, t0 + (dur * i) / 4);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.03 * this.illu, t0 + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    s.connect(bf); bf.connect(g); g.connect(out); s.start(t0, Math.random() * 2, dur + 0.1);
  }
  swing(p: Pos) { const out = this.pan(p), c = this.ctx, t0 = c.currentTime; const s = c.createBufferSource(); s.buffer = this.noiseW; const bf = c.createBiquadFilter(); bf.type = "bandpass"; bf.Q.value = 9; bf.frequency.setValueAtTime(700, t0); bf.frequency.linearRampToValueAtTime(980, t0 + 0.9); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.018, t0 + 0.3); g.gain.linearRampToValueAtTime(0.0001, t0 + 1.1); s.connect(bf); bf.connect(g); g.connect(out); s.start(t0, 0, 1.2); }
  whoosh(len = 2.4, rising = true) { const c = this.ctx, t0 = c.currentTime, s = c.createBufferSource(); s.buffer = this.noiseW; const bf = c.createBiquadFilter(); bf.type = "bandpass"; bf.Q.value = 1.2; bf.frequency.setValueAtTime(rising ? 200 : 1800, t0); bf.frequency.exponentialRampToValueAtTime(rising ? 1800 : 120, t0 + len); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.14, t0 + len * 0.5); g.gain.linearRampToValueAtTime(0.0001, t0 + len); s.connect(bf); bf.connect(g); g.connect(this.master); s.start(t0, 0, len + 0.1); }
  fall() { this.whoosh(3.2, false); const c = this.ctx, t = c.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(0.0001, t + 7, 1); }
  update(dt: number, px: number, py: number, pz: number, yaw: number, o: { edge: number; illu: number; district: number; fan: number; belt: number; computer: Pos | null; swing: Pos | null }) {
    const c = this.ctx, t = c.currentTime;
    if (c.state === "closed") { this.broken = true; return; }
    const L = c.listener;
    if (L.positionX) { L.positionX.value = px; L.positionY.value = py; L.positionZ.value = pz; L.forwardX.value = -Math.sin(yaw); L.forwardY.value = 0; L.forwardZ.value = -Math.cos(yaw); L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    this.illu = o.illu;
    this.lp.frequency.setTargetAtTime(18000 - 17500 * o.edge, t, 0.4);
    this.master.gain.setTargetAtTime(0.9 * (1 - 0.82 * o.edge), t, 0.5);
    this.fanG.gain.setTargetAtTime(o.fan * 0.05, t, 0.2); this.beltG.gain.setTargetAtTime(o.belt * 0.08, t, 0.3);
    this.t.wind -= dt; if (this.t.wind <= 0) { this.t.wind = 5 + Math.random() * 8; this.windF.frequency.setTargetAtTime(320 + Math.random() * 520, t, 2.5); this.windG.gain.setTargetAtTime(0.025 + Math.random() * 0.05, t, 3); }
    this.t.swell -= dt; if (this.t.swell <= 0) { this.t.swell = 7 + Math.random() * 9; this.airG.gain.setTargetAtTime(0.08 + Math.random() * 0.06, t, 3.5); }
    this.t.click -= dt; if (this.t.click <= 0) {
      this.t.click = Math.random() < 0.3 ? 0.08 + Math.random() * 0.2 : 1.5 + Math.random() * Math.random() * 8;
      const a = Math.random() * 6.28, r = 6 + Math.random() * 18, p: Pos = [px + Math.cos(a) * r, py, pz + Math.sin(a) * r];
      this.burst(this.pan(p), this.noiseW, 1500 + Math.random() * 900, 2.2, 0.004, 0.03, 0.09 * (0.6 + 0.4 * this.illu), "bandpass");
    }
    this.t.grind -= dt; if (this.t.grind <= 0) {
      this.t.grind = 7 + Math.random() * 16; const a = Math.random() * 6.28, r = 14 + Math.random() * 30, out = this.pan([px + Math.cos(a) * r, py, pz + Math.sin(a) * r]);
      const dur = 0.8 + Math.random() * 1.6, s = c.createBufferSource(); s.buffer = this.noiseB; const bf = c.createBiquadFilter(); bf.type = "bandpass"; bf.Q.value = 3; bf.frequency.setValueAtTime(160 + Math.random() * 120, t); bf.frequency.linearRampToValueAtTime(260 + Math.random() * 300, t + dur);
      const lfo = c.createOscillator(); lfo.frequency.value = 17 + Math.random() * 14; const lg = c.createGain(); lg.gain.value = 0.35; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.25); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      lfo.connect(lg); lg.connect(g.gain); s.connect(bf); bf.connect(g); g.connect(out); s.start(t, 0, dur + 0.1); lfo.start(t); lfo.stop(t + dur + 0.1);
    }
    this.t.whisper -= dt; if (this.t.whisper <= 0) { this.t.whisper = (14 - 7 * this.illu) + Math.random() * 18; const a = Math.random() * 6.28, r = 4 + Math.random() * 9; this.whisper([px + Math.cos(a) * r, py + 0.3, pz + Math.sin(a) * r]); }
    this.t.creak -= dt; if (this.t.creak <= 0) { this.t.creak = 18 + Math.random() * 30; if (o.swing) this.swing(o.swing); }
  }
  dispose() { for (const n of this.nodes) { try { (n as AudioScheduledSourceNode).stop(); } catch { } } void this.ctx.close(); }
}
