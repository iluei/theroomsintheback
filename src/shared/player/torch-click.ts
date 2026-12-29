// The flashlight switch, the same in every level: a thumb button that snaps down and springs back.
let ctx: AudioContext | null = null;

function snap(c: AudioContext, at: number, freq: number, q: number, gain: number, len: number) {
  const n = Math.ceil(c.sampleRate * len), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-i / n) * 7);
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
  src.connect(f); f.connect(g); g.connect(c.destination); src.start(at);
  src.onended = () => g.disconnect();
}

export function torchClick(on: boolean) {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    const t = ctx.currentTime + 0.005, pitch = on ? 1 : 0.85, gap = 0.045 + Math.random() * 0.012;
    snap(ctx, t, 3200 * pitch, 1.4, 0.5, 0.012);
    snap(ctx, t, 900 * pitch, 3, 0.45, 0.025);
    snap(ctx, t + gap, 2400 * pitch, 2, 0.22, 0.01);
  } catch { }
}
