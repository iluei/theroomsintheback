// Synthesised audio for Level 98: a half-remembered radio tune, kitchen clanks with nobody there, sizzle, fridge hum, wind,
// footsteps on brick, creaking metal door, murmured and garbled voices. Filtered noise and detuned partials, irregular timing, no jingles.
import { RNG } from "./core";

type V3 = [number, number, number];
const VOW: Record<string, [number, number, number]> = { a: [800, 1150, 2800], e: [500, 1900, 2600], i: [320, 2300, 3000], o: [500, 900, 2700], u: [350, 700, 2600] };

export class Sound {
  ctx: AudioContext; master: GainNode; broken = false;
  private noise: AudioBuffer; private pnoise: AudioBuffer; private timers: number[] = []; private rng = new RNG(1);
  private musicLP!: BiquadFilterNode; private musicBus!: GainNode; private musicPan!: PannerNode; private musicNext = 0; private mStep = 0; private melody: number[] = []; private root = 57; private bpm = 84;
  private kitBus!: GainNode; private kitLP!: BiquadFilterNode; private kitPan!: PannerNode; private sizzle!: GainNode; private sizzlePan!: PannerNode;
  private windGain!: GainNode; private windBP!: BiquadFilterNode; private whistle!: GainNode; private roomTone!: GainNode; private fridge!: GainNode;
  private indoorSm = 0; private started = false;
  constructor(seed = 1) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC(); this.rng = new RNG(seed * 31 + 7);
    const c = this.ctx; this.master = c.createGain(); this.master.gain.value = 0.9;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; this.master.connect(comp); comp.connect(c.destination);
    this.noise = this.makeNoise(2.5, false); this.pnoise = this.makeNoise(4, true);
    c.onstatechange = () => { if (c.state === "closed") this.broken = true; };
  }
  resume() { if (this.ctx.state !== "running") void this.ctx.resume(); if (!this.started) { this.started = true; this.buildBeds(); } }
  dispose() { this.timers.forEach((t) => clearInterval(t)); this.timers = []; try { void this.ctx.close(); } catch { } }
  private makeNoise(sec: number, pink: boolean) {
    const n = Math.floor(this.ctx.sampleRate * sec), b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    let a = 0, b1 = 0, b2 = 0; const r = new RNG(99 + (pink ? 1 : 0));
    for (let i = 0; i < n; i++) { const w = r.next() * 2 - 1; if (pink) { a = 0.997 * a + w * 0.03; b1 = 0.985 * b1 + w * 0.06; b2 = 0.9 * b2 + w * 0.2; d[i] = (a + b1 + b2 + w * 0.1) * 0.9; } else d[i] = w; }
    const f = Math.floor(this.ctx.sampleRate * 0.05); for (let i = 0; i < f; i++) { const k = i / f; d[i] *= k; d[n - 1 - i] *= k; }
    return b;
  }
  private pan(p: V3): PannerNode { const x = this.ctx.createPanner(); x.panningModel = "equalpower"; x.distanceModel = "inverse"; x.refDistance = 1.6; x.rolloffFactor = 1.15; x.maxDistance = 90; this.place(x, p); return x; }
  private place(x: PannerNode, p: V3) { const t = this.ctx.currentTime; x.positionX.setTargetAtTime(p[0], t, 0.03); x.positionY.setTargetAtTime(p[1], t, 0.03); x.positionZ.setTargetAtTime(p[2], t, 0.03); }
  private src(buf: AudioBuffer, loop = false) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = loop; return s; }
  private env(g: GainNode, t: number, a: number, peak: number, d: number) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }

  private buildBeds() {
    const c = this.ctx;
    this.musicBus = c.createGain(); this.musicBus.gain.value = 0.9;
    const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 170;
    const sat = c.createWaveShaper(); const curve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = (i / 255) * 2 - 1; curve[i] = Math.tanh(x * 1.7); } sat.curve = curve;
    this.musicLP = c.createBiquadFilter(); this.musicLP.type = "lowpass"; this.musicLP.frequency.value = 500; this.musicLP.Q.value = 0.5;
    this.musicPan = this.pan([-13.9, 1.2, 2.9]);
    this.musicBus.connect(hp); hp.connect(sat); sat.connect(this.musicLP); this.musicLP.connect(this.musicPan); this.musicPan.connect(this.master);
    const hiss = this.src(this.pnoise, true), hg = c.createGain(); hg.gain.value = 0.012; const hbp = c.createBiquadFilter(); hbp.type = "bandpass"; hbp.frequency.value = 3000; hbp.Q.value = 0.4; hiss.connect(hbp); hbp.connect(hg); hg.connect(this.musicBus); hiss.start();
    const r = this.rng, scale = [0, 2, 4, 5, 7, 9, 11, 12, 14]; this.root = 52 + r.int(0, 7);
    const motif = [4, 3, 4, 5, 4, 2, 0, 2]; this.melody = [...motif, 3, 2, 3, 4, 3, 1, 0, 1].map((d) => scale[(d + r.int(0, 1)) % 8] + 12);
    this.musicNext = c.currentTime + 1;
    this.timers.push(window.setInterval(() => this.scheduleMusic(scale), 120));
    this.kitBus = c.createGain(); this.kitBus.gain.value = 1; this.kitLP = c.createBiquadFilter(); this.kitLP.type = "lowpass"; this.kitLP.frequency.value = 2600; this.kitPan = this.pan([-14, 1.7, -3]);
    this.kitBus.connect(this.kitLP); this.kitLP.connect(this.kitPan); this.kitPan.connect(this.master);
    this.timers.push(window.setInterval(() => this.kitchenEvent(), 700));
    const sz = this.src(this.pnoise, true), shp = c.createBiquadFilter(); shp.type = "highpass"; shp.frequency.value = 2800; this.sizzle = c.createGain(); this.sizzle.gain.value = 0.05; this.sizzlePan = this.pan([-14.3, 1, -3.1]);
    sz.connect(shp); shp.connect(this.sizzle); this.sizzle.connect(this.sizzlePan); this.sizzlePan.connect(this.master); sz.playbackRate.value = 1.3; sz.start();
    this.timers.push(window.setInterval(() => { this.sizzle.gain.setTargetAtTime(0.025 + this.rng.next() * 0.06, this.ctx.currentTime, 0.12); if (this.rng.next() < 0.5) this.crackle(); }, 260));
    this.fridge = c.createGain(); this.fridge.gain.value = 0.05; const flp = c.createBiquadFilter(); flp.type = "lowpass"; flp.frequency.value = 260;
    for (const f of [50, 100.4, 150.7]) { const o = c.createOscillator(); o.type = "triangle"; o.frequency.value = f; const g = c.createGain(); g.gain.value = f === 50 ? 1 : 0.35; o.connect(g); g.connect(flp); o.start(); }
    const fp = this.pan([-14.3, 0.9, -0.3]); flp.connect(this.fridge); this.fridge.connect(fp); fp.connect(this.master);
    const w = this.src(this.pnoise, true); this.windBP = c.createBiquadFilter(); this.windBP.type = "bandpass"; this.windBP.frequency.value = 380; this.windBP.Q.value = 0.6; this.windGain = c.createGain(); this.windGain.gain.value = 0.0;
    w.connect(this.windBP); this.windBP.connect(this.windGain); this.windGain.connect(this.master); w.start();
    const wo = c.createOscillator(); wo.type = "sine"; wo.frequency.value = 1010; this.whistle = c.createGain(); this.whistle.gain.value = 0; const wbp = c.createBiquadFilter(); wbp.type = "bandpass"; wbp.frequency.value = 1010; wbp.Q.value = 18;
    wo.connect(wbp); wbp.connect(this.whistle); this.whistle.connect(this.master); wo.start();
    this.timers.push(window.setInterval(() => { const t = c.currentTime; this.windBP.frequency.setTargetAtTime(240 + this.rng.next() * 380, t, 1.8); this.whistle.gain.setTargetAtTime(this.rng.next() < 0.25 ? 0.0016 : 0, t, 1.5); wo.frequency.setTargetAtTime(880 + this.rng.next() * 380, t, 2); }, 2200));
    this.roomTone = c.createGain(); this.roomTone.gain.value = 0; const rn = this.src(this.pnoise, true), rlp = c.createBiquadFilter(); rlp.type = "lowpass"; rlp.frequency.value = 420; rn.connect(rlp); rlp.connect(this.roomTone); this.roomTone.connect(this.master); rn.start();
  }
  private scheduleMusic(scale: number[]) {
    const c = this.ctx, r = this.rng; void scale;
    while (this.musicNext < c.currentTime + 0.4) {
      const beat = 60 / this.bpm; let t = this.musicNext;
      let n = this.melody[this.mStep % this.melody.length]; const pos = this.mStep % 16;
      if (r.next() < 0.12) n += r.pick([-2, -1, 1, 2]);
      const skip = r.next() < 0.1;
      if (!skip) this.piano(t + r.range(-0.015, 0.03), this.root + n, 0.07 + r.next() * 0.03, 1.3 + r.next());
      if (pos % 4 === 0) this.piano(t, this.root + [0, -3, -5, -7][(pos / 4) % 4 | 0] - 12, 0.06, 2.2);
      this.mStep++;
      let len = beat * (pos % 8 === 7 ? 1.5 : pos % 2 ? 0.5 : 1);
      if (r.next() < 0.04) len += beat * r.range(0.5, 2.5);
      if (pos === 15 && r.next() < 0.35) { this.mStep = r.int(0, 1) * 8; len += beat * 3; }
      this.bpm += (84 + r.range(-6, 6) - this.bpm) * 0.05; t += len; this.musicNext = t;
    }
  }
  private piano(t: number, midi: number, vol: number, dur: number) {
    const c = this.ctx, f = 440 * Math.pow(2, (midi - 69) / 12) * (1 + (this.rng.next() - 0.5) * 0.008), g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [m, a, ty, det] of [[1, 1, "triangle", 0], [2.003, 0.3, "sine", 4], [3.01, 0.1, "sine", -3], [1, 0.45, "sine", 9]] as [number, number, OscillatorType, number][]) {
      const o = c.createOscillator(); o.type = ty; o.frequency.value = f * m; o.detune.value = det + (this.rng.next() - 0.5) * 6;
      const wob = c.createOscillator(); wob.frequency.value = 5.2 + this.rng.next(); const wg = c.createGain(); wg.gain.value = 5; wob.connect(wg); wg.connect(o.detune); wob.start(t); wob.stop(t + dur + 0.1);
      const og = c.createGain(); og.gain.value = a; o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.1);
    }
    g.connect(this.musicBus);
  }
  private kitchenEvent() {
    const r = this.rng, c = this.ctx; if (!this.kitBus || r.next() > 0.5) return;
    const t = c.currentTime + r.next() * 0.3, kind = r.int(0, 3);
    if (kind === 0) this.clang(t, 380 + r.next() * 500, 0.16);
    else if (kind === 1) { const n = r.int(2, 5); let tt = t; for (let i = 0; i < n; i++) { this.tink(tt, 3000 + r.next() * 4000, 0.05); tt += 0.03 + r.next() * 0.12; } }
    else if (kind === 2) this.clang(t, 1100 + r.next() * 900, 0.1);
    else { this.clang(t, 220 + r.next() * 120, 0.12); this.tink(t + 0.12, 4500, 0.04); }
  }
  private clang(t: number, f: number, vol: number) {
    const c = this.ctx, g = c.createGain(); g.gain.value = vol; g.connect(this.kitBus);
    const n = this.src(this.noise), nb = c.createBiquadFilter(); nb.type = "bandpass"; nb.frequency.value = f * 2; nb.Q.value = 1.2; const ng = c.createGain(); this.env(ng, t, 0.002, 0.9, 0.05); n.connect(nb); nb.connect(ng); ng.connect(g); n.start(t, this.rng.next() * 1.5, 0.1);
    for (const m of [1, 2.76, 5.4, 8.9]) { const o = c.createOscillator(); o.frequency.value = f * m * (1 + (this.rng.next() - 0.5) * 0.02); o.type = "sine"; const og = c.createGain(); this.env(og, t, 0.002, 0.4 / m ** 0.6, 0.5 + 0.5 / m); o.connect(og); og.connect(g); o.start(t); o.stop(t + 1.1); }
  }
  private tink(t: number, f: number, vol: number) {
    const c = this.ctx, g = c.createGain(); g.gain.value = vol; g.connect(this.kitBus);
    for (const m of [1, 1.51, 2.32]) { const o = c.createOscillator(); o.frequency.value = f * m; const og = c.createGain(); this.env(og, t, 0.001, 0.5, 0.09); o.connect(og); og.connect(g); o.start(t); o.stop(t + 0.15); }
  }
  private crackle() { const c = this.ctx, t = c.currentTime, n = this.src(this.noise), hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 3500; const g = c.createGain(); this.env(g, t, 0.001, 0.05 + this.rng.next() * 0.06, 0.02); n.connect(hp); hp.connect(g); g.connect(this.sizzlePan); n.start(t, this.rng.next() * 2, 0.04); }

  update(dt: number, px: number, py: number, pz: number, yaw: number, indoor: number, hatchD: number, rel: { jukebox: V3; kitchen: V3; stove: V3 }, nearDoorMoving: number) {
    const c = this.ctx, l = c.listener, t = c.currentTime; void dt; void nearDoorMoving;
    if (l.positionX) { l.positionX.setTargetAtTime(px, t, 0.02); l.positionY.setTargetAtTime(py, t, 0.02); l.positionZ.setTargetAtTime(pz, t, 0.02); l.forwardX.setTargetAtTime(-Math.sin(yaw), t, 0.02); l.forwardY.value = 0; l.forwardZ.setTargetAtTime(-Math.cos(yaw), t, 0.02); l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; }
    if (!this.started) return;
    this.indoorSm += (indoor - this.indoorSm) * Math.min(1, dt * 2);
    const i = this.indoorSm;
    this.place(this.musicPan, rel.jukebox); this.place(this.kitPan, rel.kitchen); this.place(this.sizzlePan, rel.stove);
    this.musicLP.frequency.setTargetAtTime(380 + i * 4600, t, 0.2); this.musicBus.gain.setTargetAtTime(0.5 + i * 1.1, t, 0.2);
    this.kitBus.gain.setTargetAtTime(Math.max(0.12, Math.min(1, (hatchD - 1.6) / 5)) * (0.4 + i * 0.6), t, 0.3);
    this.windGain.gain.setTargetAtTime(0.016 * (1 - i * 0.9), t, 0.5); this.roomTone.gain.setTargetAtTime(0.012 * i, t, 0.5); this.fridge.gain.setTargetAtTime(0.03 + 0.05 * i, t, 0.5);
  }

  step(surface: 0 | 1 | 2, run: boolean, crouch: boolean) {
    const c = this.ctx, t = c.currentTime, r = this.rng, vol = (run ? 0.2 : crouch ? 0.05 : 0.11) * (0.8 + r.next() * 0.4);
    const n = this.src(this.noise), lp = c.createBiquadFilter(), hp = c.createBiquadFilter(), g = c.createGain();
    lp.type = "lowpass"; lp.frequency.value = (surface === 1 ? 4200 : surface === 2 ? 2600 : 1900) * (0.8 + r.next() * 0.4); hp.type = "highpass"; hp.frequency.value = surface === 1 ? 500 : 220;
    this.env(g, t, 0.004, vol, surface === 1 ? 0.07 : 0.11); n.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.master); n.start(t, r.next() * 2, 0.2);
    const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(110 + r.next() * 30, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.08); this.env(og, t, 0.003, vol * 0.8, 0.09); o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 0.2);
  }
  click() { const c = this.ctx, t = c.currentTime, n = this.src(this.noise), hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 1800; const g = c.createGain(); this.env(g, t, 0.001, 0.1, 0.02); n.connect(hp); hp.connect(g); g.connect(this.master); n.start(t, 0.3, 0.05); }
  squeak() { const c = this.ctx, t = c.currentTime, n = this.src(this.pnoise), bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.setValueAtTime(900, t); bp.frequency.linearRampToValueAtTime(1500, t + 0.25); bp.Q.value = 6; const g = c.createGain(); this.env(g, t, 0.05, 0.08, 0.3); n.connect(bp); bp.connect(g); g.connect(this.master); n.start(t, 0.5, 0.5); }
  creak(p: V3, vol = 0.12) {
    const c = this.ctx, t = c.currentTime, r = this.rng, d = 0.7 + r.next() * 1.0, pn = this.pan(p), g = c.createGain(); this.env(g, t, 0.15, vol, d); g.connect(pn); pn.connect(this.master);
    const o = c.createOscillator(); o.type = "sawtooth"; const f0 = 150 + r.next() * 90; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (0.8 + r.next() * 0.6), t + d);
    const vib = c.createOscillator(); vib.frequency.value = 9 + r.next() * 8; const vg = c.createGain(); vg.gain.value = 9 + r.next() * 20; vib.connect(vg); vg.connect(o.frequency); vib.start(t); vib.stop(t + d + 0.3);
    const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 600 + r.next() * 700; bp.Q.value = 9; o.connect(bp); bp.connect(g); o.start(t); o.stop(t + d + 0.3);
  }
  thud(p: V3) {
    const c = this.ctx, t = c.currentTime, pn = this.pan(p), g = c.createGain(); g.gain.value = 0.9; g.connect(pn); pn.connect(this.master);
    const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.3); this.env(og, t, 0.004, 0.7, 0.5); o.connect(og); og.connect(g); o.start(t); o.stop(t + 0.7);
    for (const f of [190, 412, 655]) { const q = c.createOscillator(), qg = c.createGain(); q.frequency.value = f * (1 + this.rng.next() * 0.03); this.env(qg, t, 0.002, 0.12, 1.1); q.connect(qg); qg.connect(g); q.start(t); q.stop(t + 1.3); }
    const n = this.src(this.noise), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900; const ng = c.createGain(); this.env(ng, t, 0.002, 0.5, 0.12); n.connect(lp); lp.connect(ng); ng.connect(g); n.start(t, 0.2, 0.2);
  }
  buzz(sec: number) {
    const c = this.ctx, t = c.currentTime, g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.12); g.gain.setValueAtTime(0.09, t + sec - 0.2); g.gain.linearRampToValueAtTime(0, t + sec + 0.1);
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; lp.connect(g); g.connect(this.master);
    for (const f of [100, 200.7, 301.5]) { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; const og = c.createGain(); og.gain.value = f === 100 ? 0.8 : 0.3; o.connect(og); og.connect(lp); o.start(t); o.stop(t + sec + 0.2); }
  }
  speak(p: V3, text: string, mode: "clear" | "garbled" | "murmur", f0: number) {
    const c = this.ctx, r = this.rng, pn = this.pan(p), out = c.createGain(); out.gain.value = mode === "murmur" ? 0.5 : mode === "garbled" ? 0.8 : 1.1; pn.refDistance = mode === "murmur" ? 1.2 : 1.6;
    let tail: AudioNode = out;
    if (mode !== "clear") { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = mode === "garbled" ? 1300 : 1900; out.connect(lp); tail = lp; }
    if (mode === "garbled") { const dl = c.createDelay(0.5); dl.delayTime.value = 0.085; const fb = c.createGain(); fb.gain.value = 0.45; dl.connect(fb); fb.connect(dl); tail.connect(dl); dl.connect(pn); }
    tail.connect(pn); pn.connect(this.master);
    const letters = text.toLowerCase().replace(/[^a-z ]/g, ""), pitchBase = f0; let t = c.currentTime + 0.05;
    const words = letters.split(" ");
    for (const w of words) {
      const syl = w.match(/[^aeiou]*[aeiouy]+[^aeiou]*/g) ?? [w];
      for (const sy of syl) {
        const v = (sy.match(/[aeiouy]/)?.[0] ?? "a").replace("y", "i"), form = VOW[v] ?? VOW.a, dur = 0.1 + r.next() * 0.1;
        const f = pitchBase * (1 + (mode === "garbled" ? (r.next() - 0.5) * 0.7 : (r.next() - 0.5) * 0.18));
        const src = c.createOscillator(); src.type = "sawtooth"; src.frequency.setValueAtTime(f, t); src.frequency.linearRampToValueAtTime(f * (0.9 + r.next() * 0.2), t + dur);
        const sg = c.createGain(); mode === "garbled" ? this.env(sg, t, dur * 0.6, 0.35, dur * 0.5) : this.env(sg, t, 0.02, 0.35, dur);
        for (let k = 0; k < 3; k++) { const bp = c.createBiquadFilter(); bp.type = "bandpass"; const fm = mode === "garbled" ? form[k] * (0.7 + r.next() * 0.7) : form[k]; bp.frequency.value = fm; bp.Q.value = 7; const bg = c.createGain(); bg.gain.value = [1, 0.6, 0.3][k]; src.connect(bp); bp.connect(bg); bg.connect(sg); }
        sg.connect(out); src.start(t); src.stop(t + dur + 0.1);
        const lead = sy.search(/[aeiouy]/); if (lead > 0 && mode !== "garbled") { const n = this.src(this.noise), nb = c.createBiquadFilter(); nb.type = "bandpass"; nb.frequency.value = 2500 + r.next() * 3000; nb.Q.value = 1; const ng = c.createGain(); this.env(ng, t - 0.02, 0.004, 0.12, 0.04); n.connect(nb); nb.connect(ng); ng.connect(out); n.start(t - 0.02, r.next(), 0.08); }
        t += dur * (mode === "murmur" ? 1.5 : 1.0) + 0.02 + (r.next() < 0.1 ? 0.1 : 0);
      }
      t += 0.08 + r.next() * 0.1;
    }
    window.setTimeout(() => { try { pn.disconnect(); } catch { } }, (t - c.currentTime + 2) * 1000);
    return t - c.currentTime;
  }
}
