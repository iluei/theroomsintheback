// Procedural soundscape for Level 0. No audio files: everything is synthesised, randomised and
// spatialised so nothing loops audibly.
import { RNG } from "./core";

export interface NearFixture {
  id: number;
  x: number;
  y: number;
  z: number;
  grp: number;
  ph: number;
  inten: number;
  los: boolean;
}

const pcg = (v: number) => {
  const s = (Math.imul(v, 747796405) + 2891336453) >>> 0;
  const w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0;
  return ((w >>> 22) ^ w) >>> 0;
};
export const h21 = (x: number, y: number) => pcg((Math.imul(Math.floor(x) >>> 0, 1973) ^ pcg((Math.imul(Math.floor(y) >>> 0, 9277) + 11) >>> 0)) >>> 0) / 4294967295;
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function flick(g: number, ph: number, t: number): number {
  if (g < 0.5) return 1;
  const tt = t * (g < 1.5 ? 1 : 0.71) + ph * 131;
  const a = Math.sin(tt * 0.9) * Math.sin(tt * 1.7 + 1.3) * Math.sin(tt * 0.37 + ph * 6);
  const ev = smooth(0.26, 0.3, a);
  const st = Math.sin(tt * 47) * Math.sin(tt * 13 + ph) >= 0 ? 1 : 0;
  const drift = 0.94 + 0.06 * Math.sin(tt * 0.53 + ph * 9);
  return drift * (1 + (0.2 + 0.8 * st - 1) * ev);
}

interface HumVoice {
  gain: GainNode;
  panner: PannerNode;
  lp: BiquadFilterNode;
  oscs: OscillatorNode[];
  id: number;
  lvl: number;
  walk: number;
  base: number[];
  fix: NearFixture | null;
}

export class AudioEngine {
  ctx: AudioContext;
  master: GainNode;
  reverb: ConvolverNode;
  revSend: GainNode;
  rng = new RNG(0xa0d10);
  voices: HumVoice[] = [];
  white: AudioBuffer;
  roomGain: GainNode;
  harsh: GainNode;
  harshOscs: OscillatorNode[] = [];
  moving: { gain: GainNode; panner: PannerNode; osc: OscillatorNode[] } | null = null;
  surge = 0;
  private surgeTarget = 0;
  private surgeRate = 1;
  private surgeEnd = 0;
  private nextSurge = 28 + Math.random() * 40;
  private nextWhisper = 35 + Math.random() * 50;
  private nextScratch = 20 + Math.random() * 30;
  private nextVoice = 260 + Math.random() * 300;
  private nextMove = 8;
  private movingUntil = 0;
  private clock = 0;
  duck = 1;
  redLevel = 0;
  lastEvent = "";
  private scratchFollow: { panner: PannerNode; until: number; dist: number; ang: number } | null = null;
  private hearKey = 0;

  constructor() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC();
    const ctx = this.ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.01; comp.release.value = 0.25;
    this.master = ctx.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(comp); comp.connect(ctx.destination);
    const irLen = Math.floor(ctx.sampleRate * 1.8);
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3.2);
    }
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = ir;
    this.revSend = ctx.createGain();
    this.revSend.gain.value = 0.7;
    this.reverb.connect(this.revSend); this.revSend.connect(this.master);
    this.white = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const wd = this.white.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    const brown = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const bd = brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bd.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; bd[i] = last * 3.5; }
    const rs = ctx.createBufferSource(); rs.buffer = brown; rs.loop = true;
    const rlp = ctx.createBiquadFilter(); rlp.type = "lowpass"; rlp.frequency.value = 160;
    this.roomGain = ctx.createGain(); this.roomGain.gain.value = 0.5;
    rs.connect(rlp); rlp.connect(this.roomGain); this.roomGain.connect(this.master); rs.start();
    const f0 = 120;
    for (let k = 0; k < 6; k++) {
      const gain = ctx.createGain(); gain.gain.value = 0;
      const panner = ctx.createPanner();
      panner.panningModel = "HRTF"; panner.distanceModel = "inverse";
      panner.refDistance = 1.6; panner.rolloffFactor = 1.35; panner.maxDistance = 60;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600; lp.Q.value = 0.5;
      const det = (Math.random() - 0.5) * 1.6;
      const mix: [OscillatorType, number, number][] = [["sawtooth", f0 + det, 0.32], ["square", f0 * 2 + det * 2, 0.14], ["sine", f0 / 2 + det * 0.5, 0.3], ["sine", f0 * 3 + det * 3, 0.1], ["sine", 9100 + Math.random() * 1400, 0.012]];
      const oscs: OscillatorNode[] = [], base: number[] = [];
      for (const [type, f, a] of mix) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; base.push(f);
        const g = ctx.createGain(); g.gain.value = a;
        o.connect(g); g.connect(lp); o.start(); oscs.push(o);
      }
      lp.connect(gain); gain.connect(panner); panner.connect(this.master);
      this.voices.push({ gain, panner, lp, oscs, id: -1, lvl: 0.5 + Math.random() * 0.5, walk: Math.random() * 10, base, fix: null });
    }
    this.harsh = ctx.createGain(); this.harsh.gain.value = 0;
    const ws = ctx.createWaveShaper();
    const curve = new Float32Array(512);
    for (let i = 0; i < 512; i++) { const x = (i / 255.5) - 1; curve[i] = Math.tanh(x * 4); }
    ws.curve = curve;
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 260;
    for (const f of [120, 240.7, 360.3, 7800]) {
      const o = ctx.createOscillator(); o.type = f > 5000 ? "sine" : "sawtooth"; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = f > 5000 ? 0.05 : 0.22;
      o.connect(g); g.connect(ws); o.start(); this.harshOscs.push(o);
    }
    ws.connect(hp); hp.connect(this.harsh); this.harsh.connect(this.master);
  }

  resume() { void this.ctx.resume(); }

  setListener(px: number, py: number, pz: number, fx: number, fy: number, fz: number) {
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = px; l.positionY.value = py; l.positionZ.value = pz;
      l.forwardX.value = fx; l.forwardY.value = fy; l.forwardZ.value = fz;
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    }
  }

  private pan(p: PannerNode, x: number, y: number, z: number) {
    if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; }
  }

  setFixtures(list: NearFixture[]) {
    const now = this.ctx.currentTime;
    const want = list.slice(0, this.voices.length);
    const wantIds = new Set(want.map((f) => f.id));
    const free = this.voices.filter((v) => !wantIds.has(v.id));
    const have = new Set(this.voices.map((v) => v.id));
    for (const f of want) {
      if (have.has(f.id)) { const v = this.voices.find((q) => q.id === f.id)!; v.fix = f; continue; }
      const v = free.shift();
      if (!v) break;
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setTargetAtTime(0, now, 0.025);
      v.id = f.id; v.fix = f;
      const t2 = now + 0.16;
      v.panner.positionX.setValueAtTime(f.x, t2); v.panner.positionY.setValueAtTime(f.y, t2); v.panner.positionZ.setValueAtTime(f.z, t2);
    }
    for (const v of free) { v.fix = null; v.id = -1; v.gain.gain.setTargetAtTime(0, now, 0.08); }
  }

  update(dt: number, time: number, p: { x: number; y: number; z: number; fx: number; fz: number; blackout: number; red: number; inRedRoom: boolean; speed: number }) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.clock += dt;
    this.setListener(p.x, p.y, p.z, p.fx, 0, p.fz);
    const dTarget = 1 - p.blackout * 0.97;
    this.duck += (dTarget - this.duck) * Math.min(1, dt * 1.2);
    this.redLevel += (p.red - this.redLevel) * Math.min(1, dt * 0.8);

    if (this.clock > this.nextSurge && this.surgeTarget === 0 && p.blackout < 0.3) {
      const abrupt = this.rng.chance(0.4);
      this.surgeTarget = this.rng.range(0.7, 1);
      this.surgeRate = abrupt ? 9 : 0.6;
      this.surgeEnd = this.clock + this.rng.range(3.5, 8);
      this.nextSurge = this.clock + this.rng.range(70, 190);
      this.lastEvent = abrupt ? "buzz spike (abrupt)" : "buzz spike (rising)";
    }
    if (this.surgeTarget > 0 && this.clock > this.surgeEnd) { this.surgeTarget = 0; this.surgeRate = 0.7; }
    this.surge += (this.surgeTarget - this.surge) * Math.min(1, dt * this.surgeRate);
    if (this.surge < 0.002 && this.surgeTarget === 0) this.surge = 0;
    this.harsh.gain.setTargetAtTime(this.surge * 0.16 * this.duck, now, 0.05);
    for (let i = 0; i < this.harshOscs.length; i++) this.harshOscs[i].frequency.setTargetAtTime([120, 240.7, 360.3, 7800][i] * (1 + 0.004 * Math.sin(this.clock * 7 + i)), now, 0.1);

    for (const v of this.voices) {
      if (!v.fix) continue;
      v.walk += dt * (0.6 + Math.random() * 0.4);
      const wob = 0.72 + 0.28 * Math.sin(v.walk * 0.9) * Math.sin(v.walk * 0.37 + 2);
      const fl = flick(v.fix.grp, v.fix.ph, time);
      const crackle = fl < 0.9 ? 0.35 + 0.65 * fl : 1;
      const occ = v.fix.los ? 1 : 0.45;
      const level = 0.16 * v.fix.inten * wob * crackle * occ * (1 + 2.3 * this.surge) * this.duck * (1 - 0.35 * this.redLevel);
      if (v.fix.grp < 0) v.gain.gain.setTargetAtTime(0, now, 0.05);
      else v.gain.gain.setTargetAtTime(level, now, 0.06);
      v.lp.frequency.setTargetAtTime((v.fix.los ? 2800 : 650) * (1 - 0.4 * this.redLevel) + this.surge * 1400, now, 0.1);
      const pitch = 1 - 0.07 * this.redLevel + (fl < 0.9 ? 0.01 : 0);
      for (let i = 0; i < v.oscs.length; i++) v.oscs[i].frequency.setTargetAtTime(v.base[i] * pitch, now, 0.2);
    }
    this.roomGain.gain.setTargetAtTime(0.45 * (0.12 + 0.88 * this.duck) , now, 0.3);

    if (p.blackout > 0.85) {
      if (!this.moving) this.moving = this.makeMoving();
      const m = this.moving;
      const a = this.clock * 0.23, r = 7 + 3 * Math.sin(this.clock * 0.11);
      this.pan(m.panner, p.x + Math.cos(a) * r, 1.4, p.z + Math.sin(a) * r);
      m.gain.gain.setTargetAtTime(this.clock > this.movingUntil ? 0 : 0.032, now, 0.6);
      if (this.clock > this.nextMove) {
        this.nextMove = this.clock + this.rng.range(14, 40);
        this.movingUntil = this.clock + this.rng.range(5, 12);
        this.lastEvent = "drifting buzz";
      }
    } else if (this.moving) {
      this.moving.gain.gain.setTargetAtTime(0, now, 0.4);
    }

    if (p.blackout < 0.3) {
      if (this.clock > this.nextWhisper) { this.nextWhisper = this.clock + this.rng.range(50, 150); this.whisper(p.x, p.z, p.fx, p.fz); }
      if (this.clock > this.nextScratch) { this.nextScratch = this.clock + this.rng.range(30, 100); this.scratch(p.x, p.z, p.fx, p.fz); }
      if (this.clock > this.nextVoice && this.clock > 240) { this.nextVoice = this.clock + this.rng.range(420, 1000); this.voice(p.x, p.z, p.fx, p.fz); }
    }
    if (this.scratchFollow) {
      const s = this.scratchFollow;
      if (this.clock > s.until) this.scratchFollow = null;
      else this.pan(s.panner, p.x + Math.cos(s.ang) * s.dist, 1.3, p.z + Math.sin(s.ang) * s.dist);
    }
    void this.hearKey;
  }

  private makeMoving() {
    const ctx = this.ctx;
    const gain = ctx.createGain(); gain.gain.value = 0;
    const panner = ctx.createPanner(); panner.panningModel = "HRTF"; panner.refDistance = 3; panner.rolloffFactor = 1;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800;
    const osc = [120.4, 241.1, 6900].map((f, i) => {
      const o = ctx.createOscillator(); o.type = i === 2 ? "sine" : "sawtooth"; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = i === 2 ? 0.02 : 0.2;
      o.connect(g); g.connect(lp); o.start(); return o;
    });
    lp.connect(gain); gain.connect(panner); panner.connect(this.master);
    return { gain, panner, osc };
  }

  private noiseSrc(): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = this.white; s.loop = true;
    s.loopStart = Math.random() * 2;
    return s;
  }
  private place(x: number, y: number, z: number, ref = 2): PannerNode {
    const p = this.ctx.createPanner();
    p.panningModel = "HRTF"; p.distanceModel = "inverse"; p.refDistance = ref; p.rolloffFactor = 1.2;
    this.pan(p, x, y, z);
    return p;
  }
  private far(px: number, pz: number, fx: number, fz: number, dMin: number, dMax: number, behind = false) {
    const base = Math.atan2(fz, fx);
    const ang = base + (behind ? Math.PI : 0) + this.rng.range(-2.6, 2.6);
    const d = this.rng.range(dMin, dMax);
    return { x: px + Math.cos(ang) * d, z: pz + Math.sin(ang) * d, ang, d };
  }

  whisper(px: number, pz: number, fx: number, fz: number) {
    const ctx = this.ctx, t0 = ctx.currentTime + 0.05;
    const pos = this.far(px, pz, fx, fz, 7, 16);
    const dur = this.rng.range(2.4, 5.2);
    const src = this.noiseSrc();
    const f1 = ctx.createBiquadFilter(); f1.type = "bandpass"; f1.Q.value = 5; f1.frequency.value = this.rng.range(500, 900);
    const f2 = ctx.createBiquadFilter(); f2.type = "bandpass"; f2.Q.value = 7; f2.frequency.value = this.rng.range(1400, 2400);
    const g = ctx.createGain(); g.gain.value = 0;
    const out = ctx.createGain(); out.gain.value = 0.1 * this.duck;
    const p = this.place(pos.x, 1.5, pos.z);
    src.connect(f1); src.connect(f2); f1.connect(g); f2.connect(g); g.connect(out); out.connect(p); p.connect(this.master); p.connect(this.reverb);
    let t = t0;
    g.gain.setValueAtTime(0, t);
    while (t < t0 + dur) {
      const len = this.rng.range(0.07, 0.22);
      g.gain.linearRampToValueAtTime(this.rng.range(0.4, 1), t + len * 0.3);
      f1.frequency.setValueAtTime(this.rng.range(450, 950), t); f2.frequency.setValueAtTime(this.rng.range(1300, 2600), t);
      g.gain.linearRampToValueAtTime(0.0, t + len);
      t += len + this.rng.range(0.02, 0.18) + (this.rng.chance(0.15) ? this.rng.range(0.3, 0.7) : 0);
    }
    src.start(t0); src.stop(t0 + dur + 0.5);
    this.lastEvent = "whispering";
    src.onended = () => { src.disconnect(); p.disconnect(); out.disconnect(); };
  }

  voice(px: number, pz: number, fx: number, fz: number) {
    const ctx = this.ctx, t0 = ctx.currentTime + 0.05;
    const pos = this.far(px, pz, fx, fz, 11, 24, true);
    const f0 = this.rng.pick([118, 132, 176, 208, 232]);
    const vowels = [[800, 1200, 2500], [450, 800, 2500], [400, 2000, 2650], [330, 2300, 3000], [600, 1000, 2400]];
    const syl = this.rng.int(2, 3);
    const src = ctx.createOscillator(); src.type = "sawtooth";
    const vib = ctx.createOscillator(); vib.frequency.value = 5.4;
    const vg = ctx.createGain(); vg.gain.value = 3.5; vib.connect(vg); vg.connect(src.frequency);
    const env = ctx.createGain(); env.gain.value = 0;
    const out = ctx.createGain(); out.gain.value = 0.16 * this.duck;
    const fs = [0, 1, 2].map((i) => { const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 7 + i * 3; src.connect(f); const gg = ctx.createGain(); gg.gain.value = [1, 0.7, 0.35][i]; f.connect(gg); gg.connect(env); return f; });
    env.connect(out);
    const p = this.place(pos.x, 1.6, pos.z, 3);
    out.connect(p); p.connect(this.master); p.connect(this.reverb);
    let t = t0;
    src.frequency.setValueAtTime(f0, t);
    for (let s = 0; s < syl; s++) {
      const v = this.rng.pick(vowels), len = this.rng.range(0.4, 0.8);
      fs.forEach((f, i) => f.frequency.linearRampToValueAtTime(v[i], t + 0.08));
      env.gain.linearRampToValueAtTime(1, t + 0.1); env.gain.setValueAtTime(1, t + len * 0.7); env.gain.linearRampToValueAtTime(0.0, t + len);
      src.frequency.linearRampToValueAtTime(f0 * this.rng.range(0.9, 1.25), t + len);
      t += len + this.rng.range(0.05, 0.25);
    }
    src.start(t0); vib.start(t0); src.stop(t + 0.3); vib.stop(t + 0.3);
    this.lastEvent = "a voice, not quite familiar";
    src.onended = () => { p.disconnect(); out.disconnect(); };
  }

  scratch(px: number, pz: number, fx: number, fz: number) {
    const ctx = this.ctx, t0 = ctx.currentTime + 0.05;
    const pos = this.far(px, pz, fx, fz, 3.5, 8, this.rng.chance(0.6));
    const strokes = this.rng.int(6, 16);
    const src = this.noiseSrc();
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = this.rng.range(2600, 4200); bp.Q.value = 1.1;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2800;
    const g = ctx.createGain(); g.gain.value = 0;
    const out = ctx.createGain(); out.gain.value = 0.22 * this.duck;
    const p = this.place(pos.x, 1.2, pos.z, 1.8);
    src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(out); out.connect(p); p.connect(this.master); p.connect(this.reverb);
    let t = t0;
    for (let i = 0; i < strokes; i++) {
      const len = this.rng.range(0.05, 0.14);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(this.rng.range(0.5, 1), t + len * 0.25); g.gain.linearRampToValueAtTime(0, t + len);
      bp.frequency.setValueAtTime(this.rng.range(2400, 4600), t);
      t += len + this.rng.range(0.03, 0.17);
    }
    src.start(t0); src.stop(t + 0.2);
    if (this.rng.chance(0.4)) this.scratchFollow = { panner: p, until: this.clock + (t - t0), dist: pos.d, ang: pos.ang };
    this.lastEvent = "scratching behind the wall";
    src.onended = () => { p.disconnect(); out.disconnect(); };
  }

  step(wet: boolean, power: number) {
    const ctx = this.ctx, t0 = ctx.currentTime;
    const src = this.noiseSrc();
    const f = ctx.createBiquadFilter(); f.type = wet ? "bandpass" : "lowpass"; f.frequency.value = wet ? 700 + Math.random() * 300 : 420 + Math.random() * 100; f.Q.value = wet ? 0.7 : 0.4;
    const g = ctx.createGain();
    const a = (wet ? 0.1 : 0.075) * power;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(a, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t0 + (wet ? 0.24 : 0.12));
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + 0.3);
    src.onended = () => { g.disconnect(); f.disconnect(); };
  }

  private hum: { g: GainNode; p: PannerNode; cut: GainNode } | null = null;
  wallHum(dist: number, x: number, z: number) {
    const ctx = this.ctx;
    if (!this.hum) {
      const p = ctx.createPanner(); p.panningModel = "HRTF"; p.rolloffFactor = 0;
      const g = ctx.createGain(); g.gain.value = 0;
      const ws = ctx.createWaveShaper();
      ws.curve = Float32Array.from({ length: 256 }, (_, i) => Math.tanh((i / 127.5 - 1) * 2.5));
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420;
      for (const f of [57, 58.3, 114.6]) { const o = ctx.createOscillator(); o.frequency.value = f; const v = ctx.createGain(); v.gain.value = 0.4; o.connect(v); v.connect(ws); o.start(); }
      ws.connect(lp);
      const cut = ctx.createGain(); lp.connect(cut);
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 620; bp.Q.value = 0.8;
      for (const f of [119.4, 121.1]) { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; const v = ctx.createGain(); v.gain.value = 0.5; o.connect(v); v.connect(bp); o.start(); }
      bp.connect(cut); cut.connect(g); g.connect(p); p.connect(this.master);
      this.hum = { g, p, cut };
    }
    const near = Math.max(0, 1 - dist / 22);
    if (near > 0) this.pan(this.hum.p, x, 1.4, z);
    this.hum.g.gain.setTargetAtTime(0.16 * Math.pow(near, 1.5), ctx.currentTime, 0.3);
    if (near <= 0.05) return;
    let t = ctx.currentTime + Math.random() * 0.2;
    for (let k = Math.random() < 0.7 ? 1 + Math.floor(Math.random() * 3) : 0; k > 0; k--) {
      const off = 0.02 + Math.random() * 0.05;
      this.hum.cut.gain.setValueAtTime(0.08, t); this.hum.cut.gain.setValueAtTime(1, t + off);
      const s = ctx.createBufferSource(); s.buffer = this.white;
      const hp = ctx.createBiquadFilter(); hp.type = "bandpass"; hp.frequency.value = 2400 + Math.random() * 1600; hp.Q.value = 1.5;
      const v = ctx.createGain(); v.gain.setValueAtTime(1.2 * near, t + off); v.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.02);
      s.connect(hp); hp.connect(v); v.connect(this.hum.g); s.start(t + off, Math.random() * 2); s.stop(t + off + 0.03);
      t += off + 0.04 + Math.random() * 0.1;
    }
  }

  dispose() {
    for (const v of this.voices) for (const o of v.oscs) { try { o.stop(); } catch { } }
    for (const o of this.harshOscs) { try { o.stop(); } catch { } }
    this.moving?.osc.forEach((o) => { try { o.stop(); } catch { } });
    void this.ctx.close();
  }
}
