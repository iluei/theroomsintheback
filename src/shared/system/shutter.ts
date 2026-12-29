/** Two short filtered noise bursts: a camera shutter opening and closing. */
let ctx: AudioContext | null = null;
export function shutterSound() {
  ctx ??= new AudioContext();
  void ctx.resume();
  for (const [at, gain] of [[0, 0.35], [0.085, 0.22]]) {
    const len = Math.floor(ctx.sampleRate * 0.035), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 4;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; f.type = "bandpass"; f.frequency.value = 2600; f.Q.value = 0.8; g.gain.value = gain;
    s.connect(f); f.connect(g); g.connect(ctx.destination); s.start(ctx.currentTime + at);
  }
}
