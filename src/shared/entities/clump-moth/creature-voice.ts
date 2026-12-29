// Clump and deathmoth sounds, shared by every level that has them. Each returns when its last source stops.
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function hit(ctx: AudioContext, dest: AudioNode, noise: AudioBuffer, t: number, dur: number, type: BiquadFilterType, freq: number, q: number, peak: number, attack: number) {
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * Math.max(0, noise.duration - dur - 0.1)); s.stop(t + dur + 0.05);
  return t + dur + 0.05;
}

export function clumpThump(ctx: AudioContext, dest: AudioNode, noise: AudioBuffer, big = true) {
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(big ? 70 : 100, t); o.frequency.exponentialRampToValueAtTime(big ? 34 : 60, t + 0.35);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.9, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.4);
  hit(ctx, dest, noise, t, 0.2, "lowpass", 400, 0.7, 0.5, 0.004);
  hit(ctx, dest, noise, t + 0.03, 0.25, "bandpass", rnd(300, 500), 1.2, 0.25, 0.05);
  return t + 0.4;
}

export function clumpWet(ctx: AudioContext, dest: AudioNode, noise: AudioBuffer) {
  let end = ctx.currentTime;
  for (let k = 0; k < 4; k++) end = Math.max(end, hit(ctx, dest, noise, ctx.currentTime + k * rnd(0.07, 0.16), 0.08, "bandpass", rnd(300, 700), 3, 0.35, 0.01));
  return end;
}

export function mothFlutter(ctx: AudioContext, dest: AudioNode, noise: AudioBuffer) {
  const t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 3400; f.Q.value = 0.9;
  const am = ctx.createGain(); am.gain.value = 0.5;
  const lf = ctx.createOscillator(); lf.frequency.value = rnd(38, 55);
  const lg = ctx.createGain(); lg.gain.value = 0.5; lf.connect(lg); lg.connect(am.gain);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.3); g.gain.linearRampToValueAtTime(0.0001, t + 1.2);
  s.connect(f); f.connect(am); am.connect(g); g.connect(dest);
  s.start(t); lf.start(t); s.stop(t + 1.3); lf.stop(t + 1.3);
  return t + 1.3;
}
