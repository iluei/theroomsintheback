import { SfxPool, type Rank, type Handle } from "../../../shared/system/sfx";
import { clumpThump, clumpWet, mothFlutter } from "../../../shared/entities/clump-moth/creature-voice";
// Synthesised audio for Level 3. Everything is a physical object in a brick room: layered filtered noise, detuned
// partials and irregular timing. No music, no tones that read as notes, no beeps, no stingers. The one sample is the hound bark.
import { loadBark, houndBark, houndClaws, houndGrowl, houndStep } from "../../../shared/entities/hound/hound-voice";
type P3 = [number, number, number];
export interface VoiceReq { kind: string; x: number; y: number; z: number; occ: number; dist: number; k: number }
const HEAR = 45;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

interface Voice { kind: string; g: GainNode; lp: BiquadFilterNode; p: PannerNode; level: number; at: string; tick?: (t: number, lvl: number) => void; set?: (strain: number) => void }

export class Sound {
  ctx: AudioContext;
  master: GainNode;
  private verb: ConvolverNode[] = [];
  private sends: GainNode[] = [];
  private noise: AudioBuffer; private brown: AudioBuffer;
  private nodes: AudioScheduledSourceNode[] = [];
  private bed: GainNode;
  private voices: Voice[] = [];
  space = [1, 0, 0];
  broken = false;
  private probe!: AnalyserNode; private probeBuf = new Float32Array(2048); private probeT = 0; private deadT = 0;
  private pool!: SfxPool;
  private cur: Handle | null = null;
  private left = false;
  private barkBuf: AudioBuffer | null = null;
  private aimed = new WeakMap<AudioParam, number>();
  private ear: P3 = [0, 0, 0];

  constructor() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = (this.ctx = new AC());
    this.pool = new SfxPool(ctx);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3.5;
    this.master = ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(comp);
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -4; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.15;
    this.probe = ctx.createAnalyser(); this.probe.fftSize = 2048;
    comp.connect(limit); limit.connect(this.probe); limit.connect(ctx.destination);
    const len = ctx.sampleRate * 3;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate); this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0), e = this.brown.getChannelData(0);
    let lastB = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; d[i] = w; lastB = (lastB + 0.02 * w) / 1.02; e[i] = lastB * 3.2; }
    const specs: [number, number, number][] = [[0.5, 3.2, 0.6], [1.5, 2.6, 0.45], [4.2, 2.0, 0.3]];
    const out = ctx.createGain(); out.gain.value = 0.8; out.connect(this.master);
    for (const [sec, dec, br] of specs) { const c = ctx.createConvolver(); c.buffer = this.impulse(sec, dec, br); const s = ctx.createGain(); s.connect(c); c.connect(out); this.verb.push(c); this.sends.push(s); }
    this.bed = ctx.createGain(); this.bed.gain.value = 0.5; this.bed.connect(this.master);
    const hum = ctx.createGain(); hum.gain.value = 0.9; hum.connect(this.bed);
    [[60, 0.006], [120.4, 0.0032], [179.3, 0.0016], [301, 0.0007], [59.7, 0.003]].forEach(([f, g]) => { const o = ctx.createOscillator(); o.frequency.value = f; const og = ctx.createGain(); og.gain.value = g; o.connect(og); og.connect(hum); o.start(); this.nodes.push(o); });
    const rl = ctx.createBiquadFilter(); rl.type = "lowpass"; rl.frequency.value = 110; const rg = ctx.createGain(); rg.gain.value = 0.35; this.loop(true).connect(rl); rl.connect(rg); rg.connect(this.bed);
    const hs = ctx.createBiquadFilter(); hs.type = "bandpass"; hs.frequency.value = 2400; hs.Q.value = 0.3; const hg = ctx.createGain(); hg.gain.value = 0.0016; this.loop(false).connect(hs); hs.connect(hg); hg.connect(this.bed);
    ctx.onstatechange = () => { if (ctx.state !== "running" && ctx.state !== "closed") this.resume(); };
    loadBark(ctx, (b) => { this.barkBuf = b; });
    const mk = (kind: string, n: number) => { for (let i = 0; i < n; i++) this.voices.push(this.makeVoice(kind)); };
    mk("hum", 2); mk("buzz", 2); mk("pipe", 1); mk("boiler", 1); mk("conv", 1); mk("gen", 1); mk("steam", 2); mk("fire", 2); mk("press", 1); mk("elev", 1); mk("hall", 1);
  }
  private loop(brown: boolean) {
    const s = this.ctx.createBufferSource(); s.buffer = brown ? this.brown : this.noise; s.loop = true; s.start(0, Math.random() * 2); this.nodes.push(s); return s;
  }
  private impulse(sec: number, decay: number, brightness: number) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += ((Math.random() * 2 - 1) - lp) * (brightness - brightness * 0.8 * t);
        d[i] = lp * Math.pow(1 - t, decay) * (i < 200 ? i / 200 : 1);
      }
      for (let k = 0; k < 9; k++) { const at = Math.floor(ctx.sampleRate * rnd(0.006, 0.07)); if (at < len) d[at] += (Math.random() < 0.5 ? -1 : 1) * rnd(0.25, 0.6) * (1 - k / 12); }
    }
    return b;
  }
  private panner(pos: P3, ref = 2.5, roll = 1.2, max = 70) {
    const p = this.ctx.createPanner(); p.panningModel = "equalpower"; p.distanceModel = "inverse"; p.refDistance = ref; p.rolloffFactor = roll; p.maxDistance = max;
    p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2];
    return p;
  }
  private makeVoice(kind: string): Voice {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 6000;
    const p = this.panner([0, 0, 0], kind === "hall" ? 8 : 2.5, 1.2);
    const trem = ctx.createGain(); g.connect(trem); trem.connect(lp); lp.connect(p); p.connect(this.master);
    const sr = ctx.createGain(); sr.gain.value = 0.5; lp.connect(sr); sr.connect(this.sends[1]);
    const v: Voice = { kind, g, lp, p, level: 0, at: "" };
    const osc = (f: number, type: OscillatorType, gain: number, dest: AudioNode) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = gain; o.connect(og); og.connect(dest); o.start(); this.nodes.push(o); return o; };
    const nz = (type: BiquadFilterType, f: number, q: number, gain: number, dest: AudioNode, brown = false) => { const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const ng = ctx.createGain(); ng.gain.value = gain; this.loop(brown).connect(fl); fl.connect(ng); ng.connect(dest); return { fl, ng }; };
    const lfo = (f: number, depth: number, target: AudioParam) => { const o = ctx.createOscillator(); o.frequency.value = f; const og = ctx.createGain(); og.gain.value = depth; o.connect(og); og.connect(target); o.start(); this.nodes.push(o); return o; };
    if (kind === "hum") {
      [60, 120.5, 180.2, 241.5, 59.6].forEach((f, i) => osc(f * (1 + (Math.random() - 0.5) * 0.002), i === 0 ? "sine" : "triangle", [0.5, 0.35, 0.16, 0.07, 0.2][i], g));
      nz("bandpass", 700, 2, 0.05, g);
    } else if (kind === "buzz") {
      const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1500 + Math.random() * 400; f.Q.value = 2.5; f.connect(g);
      osc(120 + (Math.random() - 0.5) * 0.4, "sawtooth", 0.25, f); osc(240.7, "sawtooth", 0.08, f); nz("bandpass", 3200, 3, 0.04, g);
    } else if (kind === "pipe") {
      const a = nz("bandpass", 320, 1.2, 0.8, g), b = nz("bandpass", 120, 0.8, 0.6, g, true);
      lfo(0.31, 120, a.fl.frequency); lfo(0.9, 0.25, a.ng.gain); lfo(0.13, 40, b.fl.frequency);
      v.tick = (t) => { const o = ctx.createOscillator(); const og = ctx.createGain(); const f0 = rnd(250, 520); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * rnd(1.4, 2.2), t + 0.09); og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.05, t + 0.02); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); o.connect(og); og.connect(g); o.start(t); o.stop(t + 0.15); };
    } else if (kind === "boiler") {
      nz("lowpass", 90, 0.7, 1.1, g, true); osc(38, "sine", 0.4, g); const r = nz("bandpass", 260, 0.6, 0.45, g, true); lfo(0.17, 90, r.fl.frequency);
      v.tick = (t) => { const o = ctx.createOscillator(); o.frequency.value = rnd(900, 1700); const og = ctx.createGain(); og.gain.setValueAtTime(0.06, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); o.connect(og); og.connect(g); o.start(t); o.stop(t + 0.06); };
    } else if (kind === "conv") {
      osc(47.3, "sawtooth", 0.2, (() => { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 220; f.connect(g); return f; })()); nz("bandpass", 1900, 2, 0.05, g);
      v.tick = (t) => { for (let k = 0; k < 6; k++) { const tt = t + k * rnd(0.07, 0.11); const s = ctx.createBufferSource(); s.buffer = this.noise; const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = rnd(1400, 2600); f.Q.value = 3; const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, tt); og.gain.linearRampToValueAtTime(0.12, tt + 0.002); og.gain.exponentialRampToValueAtTime(0.0001, tt + 0.045); s.connect(f); f.connect(og); og.connect(g); s.start(tt, Math.random()); s.stop(tt + 0.06); } };
    } else if (kind === "gen") {
      const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 160; fl.connect(g);
      const o = osc(23, "sawtooth", 0.7, fl); osc(46.4, "square", 0.12, fl); nz("lowpass", 400, 0.7, 0.35, g, true); const w = osc(180, "sine", 0.015, g);
      v.set = (s) => { this.aim(o.frequency, 23 + s * 9, 0.1); this.aim(w.frequency, 180 + s * 150, 0.1); this.aim(fl.frequency, 160 + s * 280, 0.1); };
      lfo(3.1, 0.2, trem.gain);
    } else if (kind === "steam") { nz("highpass", 2800, 0.5, 0.35, g); nz("bandpass", 6000, 0.6, 0.2, g); }
    else if (kind === "fire") { nz("bandpass", 600, 0.8, 0.4, g, true); const c = nz("highpass", 3500, 0.7, 0.05, g); lfo(7, 0.03, c.ng.gain); v.tick = (t) => { const s = ctx.createBufferSource(); s.buffer = this.noise; const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = rnd(1500, 4500); f.Q.value = 4; const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(0.1, t + 0.002); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.03); s.connect(f); f.connect(og); og.connect(g); s.start(t, Math.random()); s.stop(t + 0.05); }; }
    else if (kind === "press") { nz("lowpass", 140, 0.7, 0.6, g, true); lfo(0.07, 0.25, trem.gain); v.tick = (t) => { const o = ctx.createOscillator(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.3); const og = ctx.createGain(); og.gain.setValueAtTime(0.5, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.4); o.connect(og); og.connect(g); o.start(t); o.stop(t + 0.45); }; }
    else if (kind === "elev") { osc(31, "sine", 0.35, g); nz("lowpass", 180, 0.7, 0.6, g, true); }
    else if (kind === "hall") {
      nz("lowpass", 240, 0.5, 0.35, g, true); nz("bandpass", 1100, 0.4, 0.02, g);
    }
    return v;
  }
  resume() { if (this.ctx.state !== "running" && this.ctx.state !== "closed") this.ctx.resume().catch(() => { }); }
  private aim(p: AudioParam, v: number, tc = 0.03) {
    if (!Number.isFinite(v)) return;
    const last = this.aimed.get(p);
    if (last !== undefined && Math.abs(last - v) <= Math.abs(v) * 0.002 + 1e-5) return;
    this.aimed.set(p, v); p.setTargetAtTime(v, this.ctx.currentTime, tc);
  }
  private end(src: AudioScheduledSourceNode, at: number) { src.stop(at); this.cur?.until(at + 0.1); }
  private hold(until: number) { this.cur?.until(until + 0.1); }
  update(dt: number, lx: number, ly: number, lz: number, yaw: number, reqs: VoiceReq[], space: number[], bedMul: number, strain: number) {
    const ctx = this.ctx, l = ctx.listener, t = ctx.currentTime;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    this.ear = [lx, ly, lz];
    if (l.positionX) { this.aim(l.positionX, lx); this.aim(l.positionY, ly); this.aim(l.positionZ, lz); this.aim(l.forwardX, fx); this.aim(l.forwardZ, fz); }
    else { const old = l as unknown as { setPosition(x: number, y: number, z: number): void; setOrientation(...a: number[]): void }; old.setPosition(lx, ly, lz); old.setOrientation(fx, 0, fz, 0, 1, 0); }
    this.space = space;
    this.pool.listen(lx, lz);
    this.probeT += dt;
    if (this.probeT > 0.5 && ctx.state === "running") {
      this.probe.getFloatTimeDomainData(this.probeBuf);
      let sum = 0; for (const s of this.probeBuf) sum += Math.abs(s);
      this.deadT = !Number.isFinite(sum) || sum === 0 ? this.deadT + this.probeT : 0;
      this.probeT = 0;
      if (this.deadT > 1.5) this.broken = true;
    }
    for (let i = 0; i < 3; i++) this.aim(this.sends[i].gain, space[i], 0.5);
    this.aim(this.bed.gain, 0.5 * bedMul, 0.6);
    const byKind = new Map<string, VoiceReq[]>();
    for (const r of reqs) { let a = byKind.get(r.kind); if (!a) byKind.set(r.kind, (a = [])); a.push(r); }
    const id = (r: VoiceReq) => r.x + "," + r.y + "," + r.z;
    const chosen = new Map<Voice, VoiceReq>();
    for (const [kind, all] of byKind) {
      const pool = this.voices.filter((v) => v.kind === kind), want = all.slice(0, pool.length);
      const waiting = want.filter((q) => { const v = pool.find((o) => o.at === id(q) && !chosen.has(o)); if (v) chosen.set(v, q); return !v; });
      for (const q of waiting) { const v = pool.find((o) => !chosen.has(o) && o.level < 0.003); if (v) { chosen.set(v, q); v.at = id(q); v.p.positionX.cancelScheduledValues(t); v.p.positionY.cancelScheduledValues(t); v.p.positionZ.cancelScheduledValues(t); v.p.positionX.setValueAtTime(q.x, t); v.p.positionY.setValueAtTime(q.y, t); v.p.positionZ.setValueAtTime(q.z, t); } }
    }
    for (const v of this.voices) {
      const r = chosen.get(v);
      let target = 0;
      if (r) {
        const base: Record<string, number> = { hum: 0.07, buzz: 0.06, pipe: 0.12, boiler: 0.2, conv: 0.1, gen: 0.16, steam: 0.07, fire: 0.1, press: 0.14, elev: 0.1, hall: 0.12 };
        target = (base[v.kind] ?? 0.08) * r.k * (0.25 + 0.75 * (1 - r.occ));
        this.aim(v.lp.frequency, r.occ > 0.5 ? 380 : 7000 - r.occ * 6000, 0.15);
      }
      v.level += (target - v.level) * Math.min(1, dt * 1.6);
      this.aim(v.g.gain, v.level);
      if (v.kind === "gen" && v.set) v.set(strain);
      if (v.tick && v.level > 0.004 && Math.random() < dt * (v.kind === "pipe" ? 1.2 : v.kind === "boiler" ? 0.3 : v.kind === "fire" ? 9 : v.kind === "conv" ? 1.7 : 0.1)) v.tick(t + Math.random() * 0.05, v.level);
    }
  }
  private out(pos: P3 | null, gain: number, wet: number, ws = [0.3, 0.5, 0.2], rank: Rank = pos ? "near" : "always"): { input: GainNode; t: number } | null {
    const ctx = this.ctx;
    this.cur = null;
    if (pos && rank !== "always" && !(Math.hypot(pos[0] - this.ear[0], pos[2] - this.ear[2]) <= HEAR)) return null;
    const h = this.pool.admit(pos, 0.1, rank);
    if (!h) return null;
    const g = ctx.createGain(); g.gain.value = gain;
    let tail: AudioNode = g;
    if (pos) { const p = this.panner(pos, 2.5, 1.2, 80); g.connect(p); tail = p; }
    tail.connect(this.master);
    h.own(g, tail);
    for (let i = 0; i < 3; i++) { const s = ctx.createGain(); s.gain.value = wet * ws[i] * (0.3 + this.space[i]); tail.connect(s); s.connect(this.sends[i]); h.own(s); }
    this.cur = h;
    return { input: g, t: ctx.currentTime };
  }
  private burst(dest: AudioNode, t: number, dur: number, ftype: BiquadFilterType, freq: number, q: number, peak: number, attack = 0.003, brown = false) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = brown ? this.brown : this.noise;
    const f = ctx.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 2); this.end(s, t + dur + 0.05);
  }
  private tone(dest: AudioNode, t: number, f0: number, f1: number, dur: number, peak: number, type: OscillatorType = "sine") {
    const ctx = this.ctx, o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); this.end(o, t + dur + 0.05);
  }
  private ring(dest: AudioNode, t: number, base: number, partials: number[], decay: number, peak: number) {
    partials.forEach((m, i) => this.tone(dest, t, base * m * rnd(0.98, 1.02), base * m * 0.995, decay / (1 + i * 0.7), peak / (1 + i * 0.8)));
  }

  footstep(surface: number, mode: number) {
    const o = this.out(null, [0.34, 0.6, 0.18, 0.13][mode] * rnd(0.75, 1.15), 0.5 + (surface === 3 ? 0.8 : 0)); if (!o) return;
    this.left = !this.left;
    const t = o.t, f = rnd(0.82, 1.18) * (this.left ? 0.94 : 1.06);
    if (mode === 3) {
      for (let k = 0; k < 4; k++) this.burst(o.input, t + k * rnd(0.05, 0.09), rnd(0.1, 0.2), "bandpass", rnd(1200, 2800), 0.8, rnd(0.2, 0.45), 0.04);
      return;
    }
    const toe = t + (mode === 1 ? rnd(0.035, 0.055) : rnd(0.07, 0.11));
    const grains = (from: number, n: number, lo: number, hi: number, peak: number) => { for (let k = 0; k < n; k++) this.burst(o.input, from + Math.random() * 0.09, rnd(0.004, 0.016), "bandpass", rnd(lo, hi), rnd(0.8, 2.5), peak * rnd(0.3, 1), 0.001); };
    for (const [at, w] of [[t, 1], [toe, 0.55]]) {
      this.burst(o.input, at, rnd(0.07, 0.11), "lowpass", 190 * f, 0.7, 1.1 * w, 0.006, true);
      this.burst(o.input, at, rnd(0.03, 0.06), "bandpass", (surface === 3 || surface === 4 ? 1700 : 750) * f, 0.8, 0.5 * w, 0.002);
    }
    if (surface === 1) { this.ring(o.input, t, 420 * f, [1, 2.76, 5.4], 0.18, 0.09); this.burst(o.input, toe, 0.16, "bandpass", 2300 * f, 7, 0.3); }
    else if (surface === 2) { this.burst(o.input, t + 0.01, 0.22, "bandpass", 1300 * f, 0.7, 0.45, 0.02); grains(toe, 7, 1800, 5000, 0.3); }
    else grains(t, surface === 0 ? 10 : 4, 2000, 6500, surface === 0 ? 0.28 : 0.14);
  }
  pickup() { const o = this.out(null, 0.22, 0.2); if (!o) return; for (let k = 0; k < 3; k++) this.burst(o.input, o.t + k * rnd(0.04, 0.09), rnd(0.05, 0.1), "bandpass", rnd(1500, 3500), 1.2, 0.35, 0.01); this.burst(o.input, o.t, 0.1, "lowpass", 500, 0.7, 0.3); }
  drink() { const o = this.out(null, 0.28, 0.15); if (!o) return; for (let k = 0; k < 4; k++) { const t = o.t + 0.05 + k * rnd(0.2, 0.28); this.burst(o.input, t, 0.16, "bandpass", 420 + k * 25, 2, 0.35, 0.04); this.tone(o.input, t, 190, 120, 0.12, 0.06); } this.burst(o.input, o.t + 1.1, 0.25, "bandpass", 1200, 0.8, 0.12, 0.08); }
  eat() { const o = this.out(null, 0.25, 0.1); if (!o) return; for (let k = 0; k < 5; k++) this.burst(o.input, o.t + k * rnd(0.16, 0.26), 0.07, "bandpass", rnd(700, 1400), 1.2, 0.4, 0.004); }
  click() { const o = this.out(null, 0.18, 0.1); if (!o) return; this.burst(o.input, o.t, 0.018, "bandpass", 2600, 3, 0.7, 0.001); this.burst(o.input, o.t + 0.03, 0.015, "bandpass", 1900, 3, 0.3, 0.001); }
  bandage() { const o = this.out(null, 0.2, 0.1); if (!o) return; this.burst(o.input, o.t, 0.5, "bandpass", 2800, 0.8, 0.35, 0.12); this.burst(o.input, o.t + 0.55, 0.12, "bandpass", 1800, 1, 0.3); }
  flash(pos: P3 | null) { const o = this.out(pos, 0.55, 1.4); if (!o) return; this.burst(o.input, o.t, 0.04, "highpass", 2000, 0.6, 0.9, 0.001); this.tone(o.input, o.t, 3800, 900, 0.5, 0.05); this.burst(o.input, o.t + 0.02, 0.7, "highpass", 4000, 0.5, 0.12, 0.01); }
  lockpick(pos: P3 | null, n = 7) { const o = this.out(pos, 0.3, 0.5); if (!o) return; for (let k = 0; k < n; k++) { const t = o.t + k * rnd(0.18, 0.4); this.burst(o.input, t, 0.012, "bandpass", rnd(2500, 4800), 5, 0.6, 0.0008); this.burst(o.input, t + 0.01, 0.03, "bandpass", rnd(900, 1400), 2, 0.12); } }
  gate(pos: P3 | null, open: boolean) { const o = this.out(pos, 0.7, 1.2); if (!o) return; const t = o.t; this.ring(o.input, t, rnd(180, 260), [1, 2.3, 3.7, 5.2], 1.4, 0.5); this.burst(o.input, t, 0.9, "bandpass", 700, 4, 0.12, 0.2); for (let k = 0; k < 7; k++) this.burst(o.input, t + k * 0.09 + Math.random() * 0.07, 0.05, "bandpass", rnd(2000, 4000), 5, 0.3, 0.001); if (open) this.tone(o.input, t, 90, 70, 0.7, 0.3, "sawtooth"); }
  locked(pos: P3 | null) { const o = this.out(pos, 0.5, 0.6); if (!o) return; this.burst(o.input, o.t, 0.03, "bandpass", 1800, 4, 0.7, 0.001); this.burst(o.input, o.t + 0.09, 0.03, "bandpass", 1300, 4, 0.5, 0.001); for (let k = 0; k < 5; k++) this.burst(o.input, o.t + 0.2 + k * 0.05, 0.04, "bandpass", rnd(2500, 4000), 6, 0.15, 0.001); }

  crackle(pos: P3 | null, n = 0) { const o = this.out(pos, 0.5, 0.8); if (!o) return; const k = n || 3 + Math.floor(Math.random() * 8); let t = o.t; for (let i = 0; i < k; i++) { t += Math.random() < 0.35 ? rnd(0.002, 0.01) : rnd(0.02, 0.14); this.burst(o.input, t, rnd(0.004, 0.018), "bandpass", rnd(1800, 7000), rnd(1, 4), rnd(0.2, 0.9), 0.0006); } }
  spit(pos: P3 | null) { const o = this.out(pos, 0.5, 0.8); if (!o) return; for (let i = 0; i < 4; i++) this.burst(o.input, o.t + i * rnd(0.05, 0.12), 0.02, "highpass", rnd(3500, 6500), 0.8, rnd(0.25, 0.6), 0.001); this.burst(o.input, o.t, 0.25, "bandpass", 4500, 1.5, 0.1, 0.05); }
  arc(pos: P3 | null) { const o = this.out(pos, 0.9, 1.1); if (!o) return; this.burst(o.input, o.t, 0.06, "highpass", 1500, 0.5, 1.0, 0.0008); this.tone(o.input, o.t, 150, 60, 0.18, 0.5, "sawtooth"); this.burst(o.input, o.t, 0.35, "bandpass", 3000, 0.7, 0.4, 0.002); for (let i = 0; i < 8; i++) this.burst(o.input, o.t + 0.05 + i * rnd(0.01, 0.04), 0.01, "bandpass", rnd(2500, 8000), 3, 0.4, 0.0005); }
  relay(pos: P3 | null) { const o = this.out(pos, 0.55, 0.8); if (!o) return; this.burst(o.input, o.t, 0.025, "bandpass", rnd(900, 1300), 2.5, 0.9, 0.0008); this.ring(o.input, o.t, rnd(320, 520), [1, 2.7], 0.1, 0.25); this.burst(o.input, o.t + 0.07, 0.02, "bandpass", rnd(1800, 2600), 3, 0.5, 0.0008); }
  tick(pos: P3 | null) { const o = this.out(pos, 0.25, 1.0); if (!o) return; this.ring(o.input, o.t, rnd(800, 1900), [1, 1.6], 0.06, 0.4); }
  drip(pos: P3) { const o = this.out(pos, 0.4, 1.4, undefined, "ambient"); if (!o) return; const f = rnd(1100, 2000); this.tone(o.input, o.t, f, f * 0.5, 0.05, 0.4); this.burst(o.input, o.t, 0.03, "highpass", 3500, 0.5, 0.1); this.tone(o.input, o.t + rnd(0.15, 0.3), f * 0.8, f * 0.45, 0.04, 0.08); }
  shatter(pos: P3 | null) { const o = this.out(pos, 0.7, 1.3); if (!o) return; for (let i = 0; i < 18; i++) { const t = o.t + (i < 6 ? 0.0 : 0.04) + i * rnd(0.004, 0.03); this.burst(o.input, t, 0.05, "highpass", rnd(3000, 9000), 1, rnd(0.1, 0.5), 0.0005); this.tone(o.input, t, rnd(2500, 6000), 1500, 0.04, 0.08); } this.burst(o.input, o.t, 0.1, "bandpass", 2200, 0.7, 0.6, 0.001); }
  genWarn(pos: P3 | null, s: number) { const o = this.out(pos, 0.5, 1.0); if (!o) return; for (let i = 0; i < 3; i++) this.burst(o.input, o.t + i * rnd(0.1, 0.3), 0.15, "bandpass", 300 + s * 800, 2, 0.3, 0.01); this.ring(o.input, o.t, 160 + s * 200, [1, 2.9, 4.4], 0.5, 0.2 * s); }
  explode(pos: P3 | null) { const o = this.out(pos, 1.0, 1.6, [0.2, 0.5, 0.5]); if (!o) return; this.burst(o.input, o.t, 0.5, "lowpass", 900, 0.7, 1.0, 0.002); this.tone(o.input, o.t, 90, 24, 1.0, 1.0); this.burst(o.input, o.t + 0.03, 1.8, "bandpass", 500, 0.5, 0.35, 0.05, true); for (let i = 0; i < 14; i++) this.burst(o.input, o.t + 0.1 + Math.random() * 1.2, 0.04, "bandpass", rnd(900, 4500), 3, rnd(0.1, 0.4), 0.001); }
  hiss(pos: P3 | null) { const o = this.out(pos, 0.35, 0.8); if (!o) return; this.burst(o.input, o.t, 0.9, "highpass", 3000, 0.5, 0.25, 0.15); this.burst(o.input, o.t, 0.7, "bandpass", 6500, 1, 0.15, 0.2); }
  scorch() { const o = this.out(null, 0.35, 0.3); if (!o) return; this.burst(o.input, o.t, 0.5, "bandpass", 2400, 0.8, 0.4, 0.01); this.tone(o.input, o.t, 110, 55, 0.4, 0.4); }
  elevator(open: boolean) { const o = this.out(null, 0.45, 1.0); if (!o) return; const t = o.t; this.burst(o.input, t, 1.6, "lowpass", 260, 0.7, 0.45, 0.4, true); this.burst(o.input, t + 0.2, 1.4, "bandpass", rnd(700, 1100), 1.2, 0.12, 0.5); if (open) { this.burst(o.input, t + 1.5, 0.12, "lowpass", 300, 0.8, 0.5, 0.002); } else this.tone(o.input, t, 50, 34, 2.8, 0.35); }
  elevatorDescend() { const o = this.out(null, 0.5, 1.0); if (!o) return; this.tone(o.input, o.t, 30, 46, 3.5, 0.5); this.burst(o.input, o.t, 4, "lowpass", 160, 0.7, 0.6, 1.0, true); for (let k = 0; k < 6; k++) this.burst(o.input, o.t + 0.5 + k * 0.5, 0.15, "bandpass", rnd(500, 1000), 1.5, 0.12, 0.03); }

  breath(pos: P3, gain = 0.5) { const o = this.out(pos, gain, 0.9, undefined, "always"); if (!o) return; this.burst(o.input, o.t, rnd(0.45, 0.7), "bandpass", rnd(420, 620), 1.6, 0.4, 0.2); this.burst(o.input, o.t + 0.75, 0.8, "bandpass", rnd(280, 380), 1.8, 0.5, 0.2); this.tone(o.input, o.t + 0.75, 70, 55, 0.7, 0.12, "sawtooth"); }
  claws(pos: P3, n = 6, fast = false) { const o = this.out(pos, 0.5, 0.9, undefined, "always"); if (o) this.hold(houndClaws(this.ctx, o.input, this.noise, this.brown, n, fast)); }
  bark(pos: P3, far = false) { const buf = this.barkBuf; if (!buf) return; const o = this.out(pos, far ? 0.8 : 1.0, far ? 2.6 : 1.7, [0.2, 0.4, 0.6], "always"); if (o) this.hold(houndBark(this.ctx, o.input, buf, far)); }
  step(pos: P3) { const o = this.out(pos, 0.3, 0.6, undefined, "always"); if (o) this.hold(houndStep(this.ctx, o.input, this.noise, this.brown)); }
  growl(pos: P3) { const o = this.out(pos, 0.6, 1.0, undefined, "always"); if (o) this.hold(houndGrowl(this.ctx, o.input, this.noise)); }
  thump(pos: P3, big = true) { const o = this.out(pos, big ? 0.8 : 0.4, 1.0, undefined, "always"); if (o) this.hold(clumpThump(this.ctx, o.input, this.noise, big)); }
  wet(pos: P3) { const o = this.out(pos, 0.4, 1.0, undefined, "always"); if (o) this.hold(clumpWet(this.ctx, o.input, this.noise)); }
  smiler(pos: P3, lvl: number) { const o = this.out(pos, 0.28 * lvl, 1.0, undefined, "always"); if (!o) return; for (let k = 0; k < 3; k++) this.burst(o.input, o.t + k * rnd(0.4, 0.8), 0.04, "bandpass", rnd(2600, 3400), 6, 0.5, 0.001); this.burst(o.input, o.t + 0.1, 1.5, "bandpass", 1500, 4, 0.1, 0.5); }
  moths(pos: P3, lvl: number) { const o = this.out(pos, 0.3 * lvl, 0.8, undefined, "always"); if (o) this.hold(mothFlutter(this.ctx, o.input, this.noise)); }
  whisper(pos: P3) {
    const o = this.out(pos, 0.12, 2.0, [0.2, 0.5, 0.5], "ambient"); if (!o) return; let t = o.t;
    const n = 4 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const d = rnd(0.12, 0.3), f1 = rnd(380, 700), f2 = rnd(1300, 2300);
      const s = this.ctx.createBufferSource(); s.buffer = this.noise; const a = this.ctx.createBiquadFilter(); a.type = "bandpass"; a.frequency.setValueAtTime(f1, t); a.frequency.linearRampToValueAtTime(f1 * rnd(0.7, 1.4), t + d); a.Q.value = 5;
      const b = this.ctx.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = f2; b.Q.value = 6; const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.9, t + d * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + d);
      const g2 = this.ctx.createGain(); g2.gain.value = 0.5; s.connect(a); s.connect(b); a.connect(g); b.connect(g2); g2.connect(g); g.connect(o.input); s.start(t, Math.random() * 2); this.end(s, t + d + 0.05);
      t += d + rnd(0.02, 0.18);
    }
  }
  cry(pos: P3) {
    const o = this.out(pos, 0.06, 2.4, [0.2, 0.4, 0.6], "ambient"); if (!o) return; let t = o.t;
    const lp = this.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1500; lp.connect(o.input);
    for (let i = 0; i < 3; i++) {
      const d = rnd(0.5, 0.9), f = rnd(300, 420);
      const s = this.ctx.createOscillator(); s.type = "sawtooth"; s.frequency.setValueAtTime(f * 1.15, t); s.frequency.linearRampToValueAtTime(f * 0.8, t + d);
      const vb = this.ctx.createOscillator(); vb.frequency.value = rnd(5, 6.5); const vg = this.ctx.createGain(); vg.gain.value = 9; vb.connect(vg); vg.connect(s.frequency);
      const fm = this.ctx.createBiquadFilter(); fm.type = "bandpass"; fm.frequency.value = rnd(800, 1100); fm.Q.value = 3;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + d * 0.25); g.gain.linearRampToValueAtTime(0.0001, t + d);
      s.connect(fm); fm.connect(g); g.connect(lp); s.start(t); vb.start(t); this.end(s, t + d + 0.05); this.end(vb, t + d + 0.05);
      this.burst(lp, t, d, "bandpass", 1000, 1, 0.25, d * 0.3);
      t += d + rnd(0.15, 0.5);
    }
  }
  dispose() {
    for (const n of this.nodes) { try { n.stop(); } catch { } }
    void this.ctx.close();
  }
}
