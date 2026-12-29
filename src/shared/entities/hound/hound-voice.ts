// The hound sounds the same on every level: each level's audio engine supplies a positioned destination.
// Every function returns the time its last source stops.
import barkData from "./bark.mp3?inline";

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export function loadBark(ctx: AudioContext, done: (b: AudioBuffer) => void) {
  const bytes = Uint8Array.from(atob(barkData.slice(barkData.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  ctx.decodeAudioData(bytes.buffer).then(done).catch((e) => console.warn("bark sample failed to decode", e));
}

function hit(ctx: AudioContext, dest: AudioNode, buf: AudioBuffer, t: number, dur: number, type: BiquadFilterType, freq: number, q: number, peak: number, attack: number) {
  const s = ctx.createBufferSource(); s.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * Math.max(0, buf.duration - 0.5)); s.stop(t + dur + 0.05);
  return t + dur + 0.05;
}

export function houndBark(ctx: AudioContext, dest: AudioNode, buf: AudioBuffer, far: boolean) {
  const drive = ctx.createWaveShaper(); drive.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.5));
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = far ? 1400 : 3200;
  drive.connect(lp); lp.connect(dest);
  let t = ctx.currentTime, end = t;
  const n = Math.random() < 0.5 ? 2 : 3;
  for (let k = 0; k < n; k++) {
    const rate = rnd(0.41, 0.5);
    for (const [r, level] of [[rate, 0.6], [rate * 0.5, 0.35]]) {
      const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = r;
      const g = ctx.createGain(); g.gain.value = level; src.connect(g); g.connect(drive);
      const stop = t + (buf.duration - 0.09) / r;
      src.start(t, 0.09); src.stop(stop); end = Math.max(end, stop);
    }
    t += rnd(0.38, 0.55);
  }
  return end;
}

export function houndClaws(ctx: AudioContext, dest: AudioNode, noise: AudioBuffer, low: AudioBuffer, n: number, fast: boolean) {
  let t = ctx.currentTime, end = t;
  for (let k = 0; k < n; k++) {
    end = Math.max(end, hit(ctx, dest, low, t, 0.07, "lowpass", rnd(220, 340), 0.8, rnd(0.6, 0.9), 0.005));
    for (let c = 0; c < 3; c++) end = Math.max(end, hit(ctx, dest, noise, t + rnd(0.004, 0.035), rnd(0.006, 0.018), "bandpass", rnd(2200, 5200), rnd(1.5, 4), rnd(0.15, 0.45), 0.0008));
    t += (fast ? [0.07, 0.07, 0.09, 0.2][k % 4] : 0.22) * rnd(0.85, 1.15);
  }
  return end;
}

export function houndStep(ctx: AudioContext, dest: AudioNode, noise: AudioBuffer, low: AudioBuffer) {
  const t = ctx.currentTime;
  const end = hit(ctx, dest, low, t, 0.11, "lowpass", rnd(150, 230), 0.7, rnd(0.8, 1), 0.006);
  return Math.max(end, hit(ctx, dest, noise, t + 0.008, 0.05, "bandpass", rnd(700, 1100), 0.9, rnd(0.08, 0.14), 0.004));
}

export function houndGrowl(ctx: AudioContext, dest: AudioNode, noise: AudioBuffer) {
  const t = ctx.currentTime, dur = rnd(1.1, 1.6), f0 = rnd(62, 80);
  const src = ctx.createOscillator(); src.type = "sawtooth";
  const am = ctx.createGain(); am.gain.value = 0.25;
  for (let x = 0; x < dur; ) { const step = rnd(0.025, 0.05); src.frequency.linearRampToValueAtTime(f0 * rnd(0.82, 1.18), t + x); am.gain.setValueAtTime(0.9 * rnd(0.6, 1), t + x); am.gain.linearRampToValueAtTime(0.15, t + x + step * 0.8); x += step; }
  const env = ctx.createGain(); env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(0.7, t + 0.2); env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(am);
  for (const [f, q] of [[380, 4], [1050, 5]]) { const b = ctx.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = f * rnd(0.9, 1.1); b.Q.value = q; am.connect(b); b.connect(env); }
  env.connect(dest); src.start(t); src.stop(t + dur + 0.05);
  hit(ctx, dest, noise, t, dur, "bandpass", 900, 0.8, 0.2, 0.25);
  return t + dur + 0.05;
}
