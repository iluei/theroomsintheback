import { SfxPool, limiter, type Rank } from "../../../shared/system/sfx";
import stepTile from "./assets/step-tile.mp3?inline";
import wade1 from "./assets/wade-1.mp3?inline";
import wade2 from "./assets/wade-2.mp3?inline";
// Footsteps and wading are recordings; everything else is filtered noise. No music, no beeps.
export class Sound {
  ctx: AudioContext | null = null;
  private pool: SfxPool | null = null;
  private master!: AudioNode; private clips: AudioBuffer[] = []; private lastWade = 0; private foot = 1; private under = false;
  private out!: BiquadFilterNode; private bed!: GainNode; private bedF!: BiquadFilterNode; private noise!: AudioBuffer;
  private nextLap = 0; private nextDrip = 2; private nextSwell = Infinity; private swellEnd = 0; private t = 0; swell = 0;
  resume() {
    if (!this.ctx) {
      const AC = window.AudioContext; if (!AC) return;
      const c = (this.ctx = new AC());
      this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
      const d = this.noise.getChannelData(0); let brown = 0;
      for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; brown = (brown + 0.03 * w) / 1.03; d[i] = w * 0.35 + brown * 2.6; }
      this.out = c.createBiquadFilter(); this.out.type = "lowpass"; this.out.frequency.value = 3200;
      this.master = limiter(c); this.out.connect(this.master);
      [stepTile, wade1, wade2].forEach((url, i) => void fetch(url).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then((b) => { this.clips[i] = b; }).catch(() => {}));
      this.pool = new SfxPool(c);
      this.bed = c.createGain(); this.bed.gain.value = 0.035;
      this.bedF = c.createBiquadFilter(); this.bedF.type = "lowpass"; this.bedF.frequency.value = 420;
      const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
      src.connect(this.bedF).connect(this.bed).connect(this.out); src.start();
    }
    void this.ctx.resume();
  }
  private burst(freq: number, q: number, gain: number, dur: number, pan = 0, type: BiquadFilterType = "bandpass", sweep = 0, rank: Rank = "always") {
    const c = this.ctx; if (!c) return;
    const shot = this.pool?.admit(null, dur + 0.05, rank); if (!shot) return;
    const src = c.createBufferSource(); src.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan;
    const t = c.currentTime;
    if (sweep) f.frequency.linearRampToValueAtTime(freq * sweep, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(Math.min(gain, 0.25), t + Math.min(0.02, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur); g.gain.setValueAtTime(0, t + dur);
    src.connect(f).connect(g).connect(p).connect(this.out);
    shot.own(src, f, g, p);
    src.start(t, Math.random() * 2); src.stop(t + dur + 0.02);
  }
  private sample(i: number, gain: number, rate: number, cutoff: number, pan: number, attack = 0) {
    const c = this.ctx, buf = this.clips[i]; if (!c || !buf) return;
    const shot = this.pool?.admit(null, buf.duration / rate + 0.05, "always"); if (!shot) return;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    src.buffer = buf; src.playbackRate.value = rate;
    f.type = "lowpass"; f.frequency.value = this.under ? 420 : cutoff; g.gain.value = gain; p.pan.value = pan;
    if (attack) { g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(gain, c.currentTime + attack); }
    src.connect(f).connect(g).connect(p).connect(this.master); shot.own(src, f, g, p);
    src.start();
  }
  step(wade: number, run: boolean) {
    const r = (spread: number) => (Math.random() * 2 - 1) * spread;
    this.foot = -this.foot;
    const loud = (run ? 1.3 : 1) * (1 + r(0.18)), pan = this.foot * 0.12 + r(0.04);
    if (wade > 0.02) {
      const n = 1 - this.lastWade;
      this.lastWade = n;
      this.sample(1 + n, 0.35 * loud, 1 + r(0.08) - Math.min(1, wade) * 0.08, 11000 - Math.min(1, wade) * 4000, pan);
    } else {
      this.sample(0, 0.4 * loud, 1 + this.foot * 0.045 + r(0.035), 16000, pan);
    }
  }
  stroke() {
    this.foot = -this.foot; this.lastWade = 1 - this.lastWade;
    this.sample(1 + this.lastWade, 0.17 + Math.random() * 0.05, 0.66 + Math.random() * 0.1, 1700, this.foot * 0.25, 0.3);
  }
  splash(k: number) { this.burst(900, 0.5, 0.12 + k * 0.12, 0.25 + k * 0.35, 0, "lowpass", 0.3); this.burst(2600, 0.8, 0.06 + k * 0.1, 0.18); }
  drip(dist: number, pan: number) { const v = 0.16 / (1 + dist * 0.25); this.burst(1500 + Math.random() * 1200, 14, v * 2.2, 0.05, pan, "bandpass", 0, "ambient"); }
  drink() { for (let i = 0; i < 3; i++) setTimeout(() => this.burst(420, 5, 0.18, 0.09), i * 190); }
  gasp() { this.burst(900, 0.7, 0.2, 0.45, 0, "bandpass", 1.6); }
  update(dt: number, under: boolean, fall: number) {
    const c = this.ctx; if (!c) return;
    this.under = under; this.t += dt;
    if (this.t > this.nextSwell) { this.swellEnd = this.t + 9 + Math.random() * 6; this.nextSwell = this.swellEnd + 150 + Math.random() * 240; }
    const want = this.t < this.swellEnd ? 1 : 0;
    this.swell += (want - this.swell) * Math.min(1, dt * (want ? 0.35 : 0.5));
    const k = c.currentTime;
    this.out.frequency.setTargetAtTime(under ? 420 : 3200, k, 0.05);
    this.bed.gain.setTargetAtTime(0.035 + fall * 0.08 + (under ? 0.06 : 0), k, 0.3);
    this.bedF.frequency.setTargetAtTime(under ? 240 : 420 + fall * 900, k, 0.3);
    if (!under && this.t > this.nextLap) { this.nextLap = this.t + 0.35 + Math.random() * 2.2; this.burst(260 + Math.random() * 500, 1.6, 0.04 + Math.random() * 0.05, 0.2 + Math.random() * 0.35, Math.random() * 1.6 - 0.8, "bandpass", 0.7 + Math.random() * 0.6); }
    if (this.t > this.nextDrip) { this.nextDrip = this.t + 1.5 + Math.random() * 7; this.drip(3 + Math.random() * 10, Math.random() * 2 - 1); }
  }
  dispose() { this.pool = null; void this.ctx?.close(); this.ctx = null; }
}
