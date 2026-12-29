import { chipTalk } from "../../../shared/people/chipmunk-voice";
// Synthesised sound for Level 46: filtered noise, detuned partials, irregular timing. No music, no jingles, no files.
export interface Src { x: number; y: number; z: number }
export interface AudioEnv { wind: number; cold: number; storm: number; indoor: number; lowg: number; dist: { water: number; base: number; mirror: number; lowg: number } }

export class Sound {
  ctx: AudioContext; broken = false;
  private master: GainNode; private windBus: GainNode; private windLP: BiquadFilterNode; private sfx: GainNode; private echoSend: GainNode; private sfxLP: BiquadFilterNode;
  private white: AudioBuffer; private brown: AudioBuffer;
  private low: GainNode; private whistle: GainNode; private whistleF: BiquadFilterNode; private hiss: GainNode; private roar: GainNode; private lowF: BiquadFilterNode;
  private water: { g: GainNode; p: PannerNode }; private paBus: { a: DelayNode; b: DelayNode; g: GainNode; lp: BiquadFilterNode; pan: StereoPannerNode; x: number; z: number };
  private shim: { g: GainNode; p: PannerNode; o: OscillatorNode[] }; private grains: GainNode;
  private spirits: { g: GainNode; p: PannerNode; f: BiquadFilterNode }[] = [];
  private t = 0; private gust = 0.5; private gv = 0; private waterT = 0; private seed = Math.random() * 1000;
  private lastStep = 0;

  constructor() {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC();
    const c = this.ctx;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
    this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(comp); comp.connect(c.destination);
    this.white = this.makeNoise(5.3, false); this.brown = this.makeNoise(7.1, true);
    this.windBus = c.createGain(); this.windLP = c.createBiquadFilter(); this.windLP.type = "lowpass"; this.windLP.frequency.value = 12000; this.windBus.connect(this.windLP); this.windLP.connect(this.master);
    this.sfx = c.createGain(); this.sfxLP = c.createBiquadFilter(); this.sfxLP.type = "lowpass"; this.sfxLP.frequency.value = 12000; this.sfx.connect(this.sfxLP); this.sfxLP.connect(this.master);
    this.echoSend = c.createGain(); this.echoSend.gain.value = 0; const d1 = c.createDelay(1), d2 = c.createDelay(1), fb = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2200;
    d1.delayTime.value = 0.113; d2.delayTime.value = 0.187; fb.gain.value = 0.38; this.sfx.connect(this.echoSend); this.echoSend.connect(d1); d1.connect(lp); lp.connect(d2); d2.connect(fb); fb.connect(d1); lp.connect(this.master); d2.connect(this.master);
    const src = (buf: AudioBuffer, off: number) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, off % buf.duration); return s; };
    this.low = c.createGain(); this.lowF = c.createBiquadFilter(); this.lowF.type = "bandpass"; this.lowF.frequency.value = 260; this.lowF.Q.value = 0.6; src(this.brown, 1.3).connect(this.lowF); this.lowF.connect(this.low); this.low.gain.value = 0; this.low.connect(this.windBus);
    this.whistle = c.createGain(); this.whistleF = c.createBiquadFilter(); this.whistleF.type = "bandpass"; this.whistleF.Q.value = 9; src(this.white, 2.2).connect(this.whistleF); this.whistleF.connect(this.whistle); this.whistle.gain.value = 0; this.whistle.connect(this.windBus);
    this.hiss = c.createGain(); const hf = c.createBiquadFilter(); hf.type = "highpass"; hf.frequency.value = 3200; src(this.white, 4.1).connect(hf); hf.connect(this.hiss); this.hiss.gain.value = 0; this.hiss.connect(this.windBus);
    this.roar = c.createGain(); const rf = c.createBiquadFilter(); rf.type = "lowpass"; rf.frequency.value = 500; src(this.brown, 3.7).connect(rf); rf.connect(this.roar); this.roar.gain.value = 0; this.roar.connect(this.windBus);
    const panner = () => { const p = c.createPanner(); p.panningModel = "equalpower"; p.distanceModel = "inverse"; p.refDistance = 4; p.maxDistance = 120; p.rolloffFactor = 1.3; return p; };
    const wg = c.createGain(), wf = c.createBiquadFilter(); wf.type = "bandpass"; wf.frequency.value = 1100; wf.Q.value = 0.9; wg.gain.value = 0; const wp = panner(); src(this.white, 0.7).connect(wf); wf.connect(wg); wg.connect(wp); wp.connect(this.sfx);
    this.water = { g: wg, p: wp };
    const a = c.createDelay(5), b = c.createDelay(5), hp = c.createBiquadFilter(), plp = c.createBiquadFilter(), pg = c.createGain(), pan = c.createStereoPanner(), slap = c.createDelay(1), sl = c.createGain();
    a.delayTime.value = 0.9; b.delayTime.value = 3.1; hp.type = "highpass"; hp.frequency.value = 450; plp.type = "lowpass"; pg.gain.value = 0; slap.delayTime.value = 0.16; sl.gain.value = 0.3;
    a.connect(hp); b.connect(hp); hp.connect(plp); plp.connect(pg); plp.connect(slap); slap.connect(sl); sl.connect(pg); pg.connect(pan); pan.connect(this.master);
    this.paBus = { a, b, g: pg, lp: plp, pan, x: 0, z: 0 };
    const sg = c.createGain(); sg.gain.value = 0; const sp = panner(); const oscs = [2093, 2637 * 1.004, 3136 * 0.995, 4186 * 1.002].map((f, i) => { const o = c.createOscillator(); o.type = "sine"; o.frequency.value = f; const og = c.createGain(); og.gain.value = 0.25 / (i + 1); const lfo = c.createOscillator(); lfo.frequency.value = 0.07 + i * 0.043; const lg = c.createGain(); lg.gain.value = 0.2; lfo.connect(lg); lg.connect(og.gain); lfo.start(); o.connect(og); og.connect(sg); o.start(); return o; });
    sg.connect(sp); sp.connect(this.sfx); this.shim = { g: sg, p: sp, o: oscs };
    this.grains = c.createGain(); this.grains.gain.value = 0; const gf = c.createBiquadFilter(); gf.type = "bandpass"; gf.frequency.value = 5200; gf.Q.value = 2.5; src(this.white, 6.6).connect(gf); gf.connect(this.grains); this.grains.connect(this.windBus);
    for (let i = 0; i < 3; i++) {
      const g = c.createGain(), f = c.createBiquadFilter(), p = panner(); f.type = "bandpass"; f.frequency.value = 4200; f.Q.value = 1.6; g.gain.value = 0; src(this.white, 1 + i * 1.7).connect(f); f.connect(g); g.connect(p); p.connect(this.sfx);
      this.spirits.push({ g, p, f });
    }
  }
  private makeNoise(sec: number, brown: boolean) {
    const n = Math.floor(this.ctx.sampleRate * sec), b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
    return b;
  }
  resume() { if (this.ctx.state === "suspended") void this.ctx.resume(); }
  dispose() { if ("speechSynthesis" in window) speechSynthesis.cancel(); try { void this.ctx.close(); } catch { } }

  private setPos(p: PannerNode, s: Src) { const t = this.ctx.currentTime; p.positionX.setTargetAtTime(s.x, t, 0.05); p.positionY.setTargetAtTime(s.y, t, 0.05); p.positionZ.setTargetAtTime(s.z, t, 0.05); }
  private burst(dest: AudioNode, o: { f: number; q?: number; dur: number; gain: number; at?: number; type?: BiquadFilterType; buf?: AudioBuffer; attack?: number }) {
    const c = this.ctx, t0 = c.currentTime + (o.at ?? 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = o.buf ?? this.white; f.type = o.type ?? "bandpass"; f.frequency.value = o.f; f.Q.value = o.q ?? 1;
    const a = o.attack ?? 0.006; g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(o.gain, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t0, Math.random() * 3, o.dur + 0.05); s.stop(t0 + o.dur + 0.06);
    s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); };
  }
  private tone(dest: AudioNode, o: { f: number; f2?: number; dur: number; gain: number; at?: number; type?: OscillatorType }) {
    const c = this.ctx, t0 = c.currentTime + (o.at ?? 0), s = c.createOscillator(), g = c.createGain();
    s.type = o.type ?? "sine"; s.frequency.setValueAtTime(o.f, t0); if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t0 + o.dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(o.gain, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    s.connect(g); g.connect(dest); s.start(t0); s.stop(t0 + o.dur + 0.02); s.onended = () => { s.disconnect(); g.disconnect(); };
  }

  footstep(surface: number, mode: number) {
    const now = this.ctx.currentTime; if (now - this.lastStep < 0.12) return; this.lastStep = now;
    const k = (mode === 1 ? 1.35 : mode === 2 ? 0.55 : 1) * (0.8 + Math.random() * 0.4), pitch = 0.85 + Math.random() * 0.35;
    if (surface === 2) { this.burst(this.sfx, { f: 1300 * pitch, q: 0.7, dur: 0.28, gain: 0.3 * k, attack: 0.02 }); this.burst(this.sfx, { f: 420, q: 0.8, dur: 0.2, gain: 0.2 * k }); return; }
    if (surface === 1) { this.burst(this.sfx, { f: 1800 * pitch, q: 0.9, dur: 0.1, gain: 0.22 * k }); this.tone(this.sfx, { f: 110 * pitch, f2: 60, dur: 0.14, gain: 0.16 * k }); this.burst(this.sfx, { f: 5000, q: 1.5, dur: 0.03, gain: 0.05 * k, at: 0.01 }); return; }
    this.burst(this.sfx, { f: 2300 * pitch, q: 0.7, dur: 0.16 + Math.random() * 0.05, gain: 0.26 * k, attack: 0.012 });
    this.burst(this.sfx, { f: 650 * pitch, q: 0.9, dur: 0.13, gain: 0.2 * k, attack: 0.01 });
    const n = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) this.burst(this.sfx, { f: 4500 + Math.random() * 3000, q: 2, dur: 0.012, gain: 0.07 * k, at: 0.02 + Math.random() * 0.17, type: "highpass" });
  }
  land() { this.burst(this.sfx, { f: 900, q: 0.6, dur: 0.22, gain: 0.3 }); this.tone(this.sfx, { f: 90, f2: 45, dur: 0.2, gain: 0.2 }); }
  drink() { for (let i = 0; i < 3; i++) { this.tone(this.sfx, { f: 180 + Math.random() * 60, f2: 120, dur: 0.12, gain: 0.12, at: i * 0.22 + Math.random() * 0.05 }); this.burst(this.sfx, { f: 900, q: 2, dur: 0.1, gain: 0.07, at: i * 0.22 }); } }
  pickup() { this.burst(this.sfx, { f: 1500, q: 0.8, dur: 0.14, gain: 0.12, attack: 0.03 }); this.burst(this.sfx, { f: 600, q: 0.8, dur: 0.12, gain: 0.1, at: 0.08 }); }
  fill() { for (let i = 0; i < 5; i++) this.tone(this.sfx, { f: 300 + i * 70 + Math.random() * 30, f2: 500 + i * 90, dur: 0.1, gain: 0.05, at: i * 0.11 }); this.burst(this.sfx, { f: 1400, q: 0.7, dur: 0.6, gain: 0.1, attack: 0.1 }); }
  switch() { this.tone(this.sfx, { f: 150, f2: 80, dur: 0.05, gain: 0.07 }); this.burst(this.sfx, { f: 2600, q: 2, dur: 0.02, gain: 0.04 }); }
  throwWater(src: Src) { void src; this.burst(this.sfx, { f: 1700, q: 0.6, dur: 0.5, gain: 0.35, attack: 0.03 }); this.burst(this.sfx, { f: 5200, q: 1, dur: 0.3, gain: 0.15 }); this.burst(this.sfx, { f: 280, q: 0.8, dur: 0.45, gain: 0.22, at: 0.12 }); }
  scratch() { this.burst(this.sfx, { f: 6200, q: 4, dur: 0.18, gain: 0.12, attack: 0.002 }); this.tone(this.sfx, { f: 3100, f2: 2400, dur: 0.25, gain: 0.025 }); this.tone(this.sfx, { f: 3140 * 1.01, f2: 2500, dur: 0.22, gain: 0.02 }); }
  sandHit() { this.burst(this.sfx, { f: 2600, q: 0.5, dur: 0.5, gain: 0.45, attack: 0.02 }); this.burst(this.sfx, { f: 400, q: 0.7, dur: 0.4, gain: 0.3 }); }
  blackout() { this.tone(this.sfx, { f: 70, f2: 40, dur: 1.4, gain: 0.2 }); }

  private at(src: Src, secs: number): PannerNode {
    const c = this.ctx, p = c.createPanner(); p.panningModel = "equalpower"; p.distanceModel = "inverse"; p.refDistance = 3; p.rolloffFactor = 1.4;
    p.positionX.value = src.x; p.positionY.value = src.y; p.positionZ.value = src.z; p.connect(this.sfx);
    setTimeout(() => p.disconnect(), secs * 1000);
    return p;
  }
  chatter(src: Src, who: object, text: string) { if (this.ctx.state === "running") chipTalk(this.ctx, this.at(src, 4), who, text, 0.5); }
  splash(src: Src) {
    if (this.ctx.state !== "running") return;
    const p = this.at(src, 1.5);
    this.burst(p, { f: 1700, q: 0.6, dur: 0.5, gain: 0.5, attack: 0.02 }); this.burst(p, { f: 5200, q: 1, dur: 0.3, gain: 0.2 }); this.burst(p, { f: 280, q: 0.8, dur: 0.45, gain: 0.35, at: 0.08 });
  }
  private paNear = 0;
  pa(text: string, x: number, z: number) {
    if (this.ctx.state !== "running") return;
    this.paBus.x = x; this.paBus.z = z;
    this.tone(this.paBus.a, { f: 880, dur: 0.001, gain: 0.0001 });
    this.tone(this.paBus.g, { f: 784, dur: 0.45, gain: 0.3, type: "triangle" }); this.tone(this.paBus.g, { f: 587, dur: 0.6, gain: 0.3, at: 0.35, type: "triangle" });
    if (!("speechSynthesis" in window) || this.paNear <= 0.02) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = 0.95; u.pitch = 0.85; u.volume = Math.min(1, this.paNear);
    window.setTimeout(() => { if (this.ctx.state === "running") speechSynthesis.speak(u); }, 900);
  }
  private paLevel(l: { x: number; z: number; yaw: number }) {
    const b = this.paBus, dx = b.x - l.x, dz = b.z - l.z, d = Math.hypot(dx, dz), t = this.ctx.currentTime;
    const k = Math.pow(Math.max(0, Math.min(1, 1 - (d - 8) / 52)), 1.6);
    this.paNear = k;
    b.g.gain.setTargetAtTime(k * 0.7, t, 0.15);
    b.lp.frequency.setTargetAtTime(900 + 3800 * k, t, 0.2);
    b.pan.pan.setTargetAtTime(d < 2 ? 0 : 0.7 * ((dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw)) / d), t, 0.1);
  }

  update(dt: number, l: { x: number; y: number; z: number; yaw: number }, e: AudioEnv, srcs: { water?: Src; base?: Src; mirror?: Src; lowg?: Src; spirits: { x: number; z: number; d: number }[] }) {
    const c = this.ctx, t = c.currentTime; this.t += dt;
    if (c.state === "closed") { this.broken = true; return; }
    const L = c.listener, fx = -Math.sin(l.yaw), fz = -Math.cos(l.yaw);
    if (L.positionX) { L.positionX.setTargetAtTime(l.x, t, 0.03); L.positionY.setTargetAtTime(l.y, t, 0.03); L.positionZ.setTargetAtTime(l.z, t, 0.03); L.forwardX.setTargetAtTime(fx, t, 0.03); L.forwardY.setTargetAtTime(0, t, 0.03); L.forwardZ.setTargetAtTime(fz, t, 0.03); L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    this.gv += (Math.random() - 0.5) * dt * 1.4; this.gv *= 1 - dt * 0.5; this.gust = Math.max(0, Math.min(1, this.gust + this.gv * dt));
    const sw = 0.5 + 0.25 * Math.sin(this.t * 0.31 + this.seed) + 0.15 * Math.sin(this.t * 0.83 + this.seed * 2) + 0.1 * Math.sin(this.t * 1.7 + 4);
    const gust = Math.max(0.05, sw * 0.7 + this.gust * 0.5);
    const w = e.wind, st = e.storm, outside = 1 - e.indoor * 0.8;
    const k = (x: number) => x * (1 - e.lowg * 0.55);
    this.low.gain.setTargetAtTime(k((0.05 + 0.3 * w * gust + 0.5 * st) * outside), t, 0.25);
    this.lowF.frequency.setTargetAtTime(220 + 260 * gust * (0.5 + w) + 300 * st, t, 0.3);
    this.whistle.gain.setTargetAtTime(k((0.004 + 0.02 * w * gust * gust + 0.04 * st * gust) * (1 + e.cold) * outside), t, 0.3);
    this.whistleF.frequency.setTargetAtTime((520 + 520 * e.cold + 400 * gust + 350 * Math.sin(this.t * 0.17 + this.seed)) * (1 + 0.5 * st), t, 0.4);
    this.hiss.gain.setTargetAtTime(k((0.006 + 0.05 * w * gust + 0.2 * st) * outside), t, 0.3);
    this.roar.gain.setTargetAtTime(k(0.7 * st * (0.7 + 0.3 * gust) * outside), t, 0.4);
    this.windLP.frequency.setTargetAtTime(e.indoor > 0.05 ? 16000 - e.indoor * 15200 + 400 : 16000, t, 0.3);
    this.sfxLP.frequency.setTargetAtTime(14000 - e.indoor * 7000, t, 0.3);
    this.echoSend.gain.setTargetAtTime(0.1 + e.indoor * 0.35, t, 0.2);
    this.grains.gain.setTargetAtTime(e.lowg * 0.05 * (0.6 + 0.4 * gust), t, 0.4);
    if (srcs.water) { this.setPos(this.water.p, srcs.water); this.water.g.gain.setTargetAtTime(0.14 * (0.8 + 0.2 * Math.sin(this.t * 1.3)) + 0.02, t, 0.3); this.waterT -= dt; if (this.waterT <= 0 && e.dist.water < 26) { this.waterT = 0.4 + Math.random() * 1.8; const f = 500 + Math.random() * 800; const pn = c.createGain(); pn.gain.value = 1; this.tone(this.water.p, { f, f2: f * 1.7, dur: 0.08 + Math.random() * 0.07, gain: 0.012 }); void pn; } } else this.water.g.gain.setTargetAtTime(0, t, 0.3);
    this.paLevel(l);
    const sh = srcs.mirror ?? srcs.lowg;
    if (sh) { this.setPos(this.shim.p, sh); const d = srcs.mirror ? e.dist.mirror : e.dist.lowg; this.shim.g.gain.setTargetAtTime(Math.max(0, 1 - d / 30) * (srcs.mirror ? 0.03 : 0.015), t, 0.5); } else this.shim.g.gain.setTargetAtTime(0, t, 0.5);
    this.spirits.forEach((s, i) => {
      const sp = srcs.spirits[i];
      if (!sp) { s.g.gain.setTargetAtTime(0, t, 0.2); return; }
      this.setPos(s.p, { x: sp.x, y: 1.2, z: sp.z }); s.g.gain.setTargetAtTime(0.1 + 0.4 * Math.max(0, 1 - sp.d / 30), t, 0.15);
      s.f.frequency.setTargetAtTime(3600 + 1600 * Math.sin(this.t * 1.3 + i) + (1 - Math.min(1, sp.d / 30)) * 1000, t, 0.2);
    });
  }
}
