import { SfxPool, limiter, type Rank } from "../../../shared/system/sfx";
import { striderBang, striderCreak, striderRustle, swimmerGurgle } from "../../../shared/entities/neighborhood-watch";
import { mangledVoice } from "../../../shared/entities/mangled";

export type Surface = "asphalt" | "stone" | "gravel" | "grass" | "leaves" | "wood";
export type Voice = "rustle" | "creak" | "bang" | "gurgle" | "mangled" | "drip" | "plop" | "door" | "screen" | "settle" | "pickup" | "cloth" | "dust" | "thud" | "crackle" | "splash" | "hiss";

export class Sound {
  ctx = new AudioContext();
  private pool = new SfxPool(this.ctx);
  private out = limiter(this.ctx);
  private outdoor = this.ctx.createBiquadFilter();
  private noise: AudioBuffer;
  private wind = this.ctx.createGain(); private windF = this.ctx.createBiquadFilter();
  private buzz = this.ctx.createGain(); private buzzPan = this.ctx.createPanner();
  private crickets: { pos: [number, number]; freq: number; next: number; gain: number }[] = [];
  private ear: [number, number, number] = [0, 0, 0]; private yaw = 0;
  private windNext = 0;
  private live: AudioScheduledSourceNode[] = [];

  constructor() {
    const c = this.ctx;
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.outdoor.type = "lowpass"; this.outdoor.frequency.value = 18000; this.outdoor.connect(this.out);
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    this.windF.type = "bandpass"; this.windF.frequency.value = 420; this.windF.Q.value = 0.7;
    this.wind.gain.value = 0.02;
    src.connect(this.windF); this.windF.connect(this.wind); this.wind.connect(this.outdoor); src.start();
    this.live.push(src);
    this.buzzPan.panningModel = "HRTF"; this.buzzPan.distanceModel = "inverse"; this.buzzPan.refDistance = 2; this.buzzPan.rolloffFactor = 1.6;
    this.buzz.gain.value = 0;
    for (const [f, g] of [[100.3, 0.3], [200.9, 0.5], [301.2, 0.16], [2417, 0.035], [3391, 0.02]]) {
      const o = c.createOscillator(), og = c.createGain(); o.frequency.value = f; og.gain.value = g; o.connect(og); og.connect(this.buzz); o.start(); this.live.push(o);
    }
    this.buzz.connect(this.buzzPan); this.buzzPan.connect(this.outdoor);
    for (let i = 0; i < 5; i++) this.crickets.push({ pos: [Math.cos(i * 1.9) * 30, Math.sin(i * 1.9) * 30], freq: 3900 + Math.random() * 1200, next: 0, gain: 0.012 + Math.random() * 0.012 });
  }
  resume() { if (this.ctx.state === "suspended") void this.ctx.resume(); }
  suspend() { if (this.ctx.state === "running") void this.ctx.suspend(); }

  private pan(x: number, z: number): [number, number] {
    const dx = x - this.ear[0], dz = z - this.ear[2], d = Math.hypot(dx, dz);
    const side = d < 0.01 ? 0 : (dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)) / d;
    return [side, d];
  }
  update(x: number, y: number, z: number, yaw: number, indoors: number, crickets: boolean, lamp: [number, number, number] | null, air: number) {
    this.ear = [x, y, z]; this.yaw = yaw;
    const t = this.ctx.currentTime;
    this.pool.listen(x, z);
    this.outdoor.frequency.setTargetAtTime(indoors > 0.5 ? 650 : 18000, t, 0.25);
    const l = this.ctx.listener;
    if (l.positionX) { l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z; l.forwardX.value = -Math.sin(yaw); l.forwardY.value = 0; l.forwardZ.value = -Math.cos(yaw); l.upY.value = 1; }
    if (lamp) { this.buzzPan.positionX.value = lamp[0]; this.buzzPan.positionY.value = lamp[1]; this.buzzPan.positionZ.value = lamp[2]; }
    this.buzz.gain.setTargetAtTime(lamp ? 0.035 * (0.85 + Math.random() * 0.3) : 0, t, 0.05);
    if (t > this.windNext) {
      this.windNext = t + 1.5 + Math.random() * 4;
      this.wind.gain.setTargetAtTime((0.008 + Math.random() * 0.034) * air, t, 1.4);
      this.windF.frequency.setTargetAtTime(260 + Math.random() * 520, t, 1.8);
    }
    for (const c of this.crickets) {
      if (Math.hypot(c.pos[0] - x, c.pos[1] - z) < 14 || Math.hypot(c.pos[0] - x, c.pos[1] - z) > 55) { const a = Math.random() * 6.28, q = 22 + Math.random() * 25; c.pos = [x + Math.cos(a) * q, z + Math.sin(a) * q]; }
      if (t < c.next) continue;
      c.next = t + 0.45 + Math.random() * (Math.random() < 0.12 ? 3.5 : 0.5);
      if (!crickets) continue;
      const h = this.pool.admit([c.pos[0], 0, c.pos[1]], 0.3, "ambient");
      if (!h) continue;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
      o.frequency.value = c.freq * (1 + (Math.random() - 0.5) * 0.015);
      p.pan.value = this.pan(c.pos[0], c.pos[1])[0];
      g.gain.setValueAtTime(0.0001, t);
      const pulses = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < pulses; i++) { g.gain.linearRampToValueAtTime(c.gain, t + i * 0.036 + 0.008); g.gain.linearRampToValueAtTime(0.0001, t + i * 0.036 + 0.026); }
      o.connect(g); g.connect(p); p.connect(this.outdoor); o.start(t); o.stop(t + 0.26);
      h.own(o, g, p);
    }
  }

  private burst(dest: AudioNode, at: number, len: number, type: BiquadFilterType, f: number, q: number, gain: number) {
    const src = this.ctx.createBufferSource(), fl = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    src.buffer = this.noise; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.012, len * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(fl); fl.connect(g); g.connect(dest); src.start(at, Math.random() * 2.5); src.stop(at + len + 0.02);
  }

  private shot(pos: readonly number[] | null, secs: number, rank: Rank, gain: number): GainNode | null {
    const h = this.pool.admit(pos, secs, rank);
    if (!h) return null;
    const g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    let v = gain;
    if (pos) { const [side, d] = this.pan(pos[0], pos[2]); p.pan.value = side * 0.9; v *= 1 / (1 + d * d * 0.012); }
    g.gain.value = v; g.connect(p); p.connect(rank === "ambient" ? this.outdoor : this.out);
    h.own(g, p);
    return g;
  }

  step(surface: Surface, hard: number) {
    const g = this.shot(null, 0.3, "always", 0.55 * hard);
    if (!g) return;
    const t = this.ctx.currentTime, r = () => Math.random();
    if (surface === "asphalt") { this.burst(g, t, 0.09, "lowpass", 620 + r() * 200, 1, 0.5); this.burst(g, t + 0.012, 0.08, "highpass", 3200, 0.7, 0.09); }
    else if (surface === "stone") { this.burst(g, t, 0.07, "bandpass", 900 + r() * 300, 1.6, 0.55); this.burst(g, t, 0.025, "highpass", 2400, 1, 0.16); }
    else if (surface === "wood") { this.burst(g, t, 0.11, "bandpass", 190 + r() * 90, 6, 1.1); this.burst(g, t, 0.04, "bandpass", 1200, 2, 0.16); if (r() < 0.08) for (let i = 0; i < 8; i++) this.burst(g, t + 0.06 + i * 0.022, 0.04, "bandpass", 420 + i * 26, 16, 0.5); }
    else if (surface === "gravel") for (let i = 0; i < 9; i++) this.burst(g, t + r() * 0.1, 0.018 + r() * 0.02, "bandpass", 1500 + r() * 4200, 3, 0.3);
    else if (surface === "leaves") for (let i = 0; i < 11; i++) this.burst(g, t + r() * 0.14, 0.012 + r() * 0.03, "bandpass", 2400 + r() * 5000, 1.4, 0.18);
    else { this.burst(g, t, 0.13, "lowpass", 420, 0.8, 0.4); this.burst(g, t + 0.02, 0.1, "bandpass", 3600, 0.8, 0.06); }
  }

  play(v: Voice, pos: readonly number[] | null = null, gain = 1) {
    const rank: Rank = v === "drip" || v === "plop" || v === "settle" ? "ambient" : "always";
    const g = this.shot(pos, v === "mangled" ? 5 : v === "rustle" ? 0.6 : 2, rank, gain);
    if (!g) return;
    const c = this.ctx, t = c.currentTime, r = () => Math.random(), N = this.noise;
    if (v === "rustle") striderRustle(c, g, N);
    else if (v === "creak") striderCreak(c, g, N);
    else if (v === "bang") striderBang(c, g, N);
    else if (v === "gurgle") swimmerGurgle(c, g, N);
    else if (v === "mangled") mangledVoice(c, g, N);
    else if (v === "drip") { this.burst(g, t, 0.014, "bandpass", 2600 + r() * 2600, 6, 0.35); }
    else if (v === "plop") {
      const o = c.createOscillator(), e = c.createGain(), f = 500 + r() * 700;
      o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + 0.05);
      e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.09, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o.connect(e); e.connect(g); o.start(t); o.stop(t + 0.08);
    } else if (v === "door" || v === "screen") {
      const squeak = v === "screen" ? 1500 : 520;
      for (let i = 0; i < 16; i++) this.burst(g, t + i * 0.028 + r() * 0.02, 0.045, "bandpass", squeak + i * 22 + r() * 120, 22, 0.55);
      this.burst(g, t + 0.52, 0.12, "lowpass", 240, 2, 0.8); this.burst(g, t, 0.03, "bandpass", 2200, 5, 0.3);
    } else if (v === "settle") {
      const f = 180 + r() * 420;
      for (let i = 0; i < 2 + r() * 6; i++) this.burst(g, t + i * (0.02 + r() * 0.05), 0.035, "bandpass", f * (1 + r() * 0.2), 18, 0.7);
    } else if (v === "pickup") { this.burst(g, t, 0.06, "bandpass", 1900, 3, 0.4); this.burst(g, t + 0.08, 0.09, "bandpass", 700, 2, 0.3); }
    else if (v === "cloth") { for (let i = 0; i < 6; i++) this.burst(g, t + i * 0.07, 0.11, "bandpass", 900 + r() * 1400, 0.8, 0.22); }
    else if (v === "dust") { this.burst(g, t, 1.6, "highpass", 4200, 0.6, 0.35); this.burst(g, t, 1.2, "lowpass", 300, 1, 0.5); }
    else if (v === "thud") { this.burst(g, t, 0.35, "lowpass", 110, 2, 2); this.burst(g, t + 0.02, 0.08, "bandpass", 700, 1, 0.7); }
    else if (v === "crackle") { for (let i = 0; i < 12; i++) this.burst(g, t + r() * 0.35, 0.004 + r() * 0.012, "highpass", 2500 + r() * 4000, 1, 0.5); }
    else if (v === "splash") { this.burst(g, t, 0.3, "bandpass", 1100, 0.8, 0.7); for (let i = 0; i < 8; i++) this.burst(g, t + 0.05 + r() * 0.3, 0.02, "bandpass", 1800 + r() * 3000, 5, 0.25); }
    else if (v === "hiss") this.burst(g, t, 0.9, "bandpass", 5200, 1.5, 0.3);
  }

  dispose() {
    for (const s of this.live) { try { s.stop(); } catch {  } }
    void this.ctx.close();
  }
}
