import { SCUTTLES } from "./scuttle-clips";
import { WHISPERS } from "./whisper-clips";
// Synthesised Web Audio for Level 6: filtered noise with a short tunnel tail, no music.
// Every sound carries the envelope it was rendered with, so the white arcs can pulse with exactly what is heard.
export interface SB { buf: AudioBuffer; env: (t: number) => number; dur: number }
export interface Voice { g: GainNode; p: StereoPannerNode; f: BiquadFilterNode; cur: AudioBufferSourceNode | null; loop: AudioBufferSourceNode | null }

const rnd = () => Math.random() * 2 - 1;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const lp = (a: number) => { let y = 0; return (x: number) => (y += a * (x - y)); };
const res = (f: number, q: number, sr: number) => {
  const r = Math.exp((-Math.PI * f) / q / sr), c = 2 * r * Math.cos((2 * Math.PI * f) / sr), g = 1 - r; let y1 = 0, y2 = 0;
  return (x: number) => { const y = g * x + c * y1 - r * r * y2; y2 = y1; y1 = y; return y; };
};

export class Sound {
  ctx: AudioContext; master: GainNode; private room!: ConvolverNode; broken = false; private voices = new Set<Voice>(); private loops = new Map<string, AudioBuffer>();
  constructor() {
    this.ctx = new AudioContext({ latencyHint: "interactive" });
    this.master = this.ctx.createGain(); this.master.gain.value = 0.9;
    const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.01; comp.release.value = 0.25;
    this.master.connect(comp); comp.connect(this.ctx.destination);
    const len = Math.floor(this.ctx.sampleRate * 0.9), ir = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c), soft = lp(0.3); for (let i = 0; i < len; i++) d[i] = soft(rnd()) * Math.pow(1 - i / len, 3.2); }
    this.loadRecordings();
    this.room = this.ctx.createConvolver(); this.room.buffer = ir;
    const wet = this.ctx.createGain(); wet.gain.value = 0.45; this.room.connect(wet); wet.connect(this.master);
    this.ctx.onstatechange = () => { if (this.ctx.state === "closed") this.broken = true; };
  }
  farKnock(): SB {
    const at = [0.05, 0.55 + Math.random() * 0.15, 1.3 + Math.random() * 0.3], r = res(190, 14, this.sr), r2 = res(470, 18, this.sr);
    const env = (t: number) => at.reduce((m, s) => Math.max(m, t > s ? Math.exp(-(t - s) / 0.18) : 0), 0);
    return { dur: 2.2, env, buf: this.make(2.2, (t) => { const x = at.some((s) => t >= s && t < s + 0.008) ? Math.random() * 2 - 1 : 0; return r(x) * 14 + r2(x) * 7; }) };
  }
  get sr() { return this.ctx.sampleRate; }
  resume() { if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => { }); }
  suspend() { if (this.ctx.state === "running") void this.ctx.suspend().catch(() => { }); }
  get now() { return this.ctx.currentTime; }

  private make(dur: number, f: (t: number, i: number) => number): AudioBuffer {
    const n = Math.floor(dur * this.sr), b = this.ctx.createBuffer(1, n, this.sr), d = b.getChannelData(0);
    let pk = 0; for (let i = 0; i < n; i++) { const v = f(i / this.sr, i); d[i] = v; pk = Math.max(pk, Math.abs(v)); }
    if (pk > 0.85) { const k = 0.85 / pk; for (let i = 0; i < n; i++) d[i] *= k; }
    return b;
  }
  private loopBuf(dur: number, gen: (t: number, i: number) => number): AudioBuffer {
    const sr = this.sr, N = Math.floor(dur * sr), F = Math.floor(0.6 * sr), raw = new Float32Array(N + F);
    for (let i = 0; i < N + F; i++) raw[i] = gen(i / sr, i);
    const b = this.ctx.createBuffer(1, N, sr), d = b.getChannelData(0);
    for (let i = 0; i < N; i++) d[i] = raw[i];
    for (let i = 0; i < F; i++) { const w = i / F; d[i] = raw[i] * w + raw[N + i] * (1 - w); }
    let ss = 0, pk = 0; for (let i = 0; i < N; i++) { ss += d[i] * d[i]; pk = Math.max(pk, Math.abs(d[i])); }
    const k = Math.min(0.85 / (pk || 1), 0.16 / (Math.sqrt(ss / N) || 1)); for (let i = 0; i < N; i++) d[i] *= k;
    return b;
  }

  private hit(t: number, attack: number, tail: number) { return t <= 0 ? 0 : t < attack ? t / attack : Math.exp(-(t - attack) / tail); }
  private one(dur: number, env: (t: number) => number, f: (t: number) => number): SB { return { dur, env, buf: this.make(dur, f) }; }

  drip(): SB {
    const f0 = rand(650, 1250), gap = rand(0.08, 0.17), e = (t: number) => this.hit(t, 0.002, 0.022); let ph = 0;
    const env = (t: number) => Math.max(e(t), 0.3 * e(t - gap));
    return this.one(0.45, env, (t) => { ph += (2 * Math.PI * f0 * (1 + 0.5 * (1 - Math.exp(-t / 0.02)))) / this.sr; return Math.sin(ph) * env(t) * 0.45 + rnd() * 0.12 * e(t) ** 3; });
  }
  step(): SB {
    const body = lp(rand(0.055, 0.075)), grit = res(rand(1600, 2600), 1.2, this.sr), heel = rand(0.035, 0.055), toe = rand(0.06, 0.1);
    const env = (t: number) => Math.max(this.hit(t, 0.012, heel), 0.4 * this.hit(t - toe, 0.008, 0.02));
    return this.one(0.32, env, (t) => { const x = rnd(); return (body(x) * 2.4 + grit(x) * (Math.random() < 0.08 ? 4 : 0.7)) * env(t) * 0.45; });
  }
  thud(): SB {
    const n = lp(0.04), env = (t: number) => this.hit(t, 0.006, 0.09);
    return this.one(0.55, env, (t) => (n(rnd()) * 4.5 + Math.sin(2 * Math.PI * 52 * t) * 0.25) * env(t) * 0.7);
  }
  click(): SB {
    const r = res(rand(2200, 3000), 1.5, this.sr), env = (t: number) => Math.max(this.hit(t, 0.001, 0.004), 0.6 * this.hit(t - 0.06, 0.001, 0.003));
    return this.one(0.14, env, (t) => r(rnd()) * env(t) * 5);
  }
  tick(): SB {
    const r = res(rand(1500, 1900), 18, this.sr), r2 = res(rand(2900, 3600), 14, this.sr), env = (t: number) => this.hit(t, 0.001, 0.08);
    return this.one(0.5, env, (t) => { const x = t < 0.006 ? rnd() : 0; return (r(x) * 9 + r2(x) * 5) * Math.min(1, t / 0.001); });
  }
  private takes: Record<"whisper" | "scuttle", SB[]> = { whisper: [], scuttle: [] }; private lastTake: Record<string, number> = {};
  private loadRecordings() {
    for (const [name, clips] of [["whisper", WHISPERS], ["scuttle", SCUTTLES]] as const) clips.forEach((b64, n) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      void this.ctx.decodeAudioData(bytes.buffer).then((buf) => {
        const d = buf.getChannelData(0), hop = Math.floor(buf.sampleRate * 0.02), e: number[] = [];
        for (let i = 0; i < d.length; i += hop) { let s = 0; for (let j = i; j < Math.min(d.length, i + hop); j++) s += d[j] * d[j]; e.push(Math.sqrt(s / hop)); }
        const peak = Math.max(...e) || 1;
        this.takes[name][n] = { buf, dur: buf.duration, env: (t) => (e[Math.floor(t / 0.02)] ?? 0) / peak };
      }).catch(() => { });
    });
  }
  private take(name: "whisper" | "scuttle"): SB {
    const l = this.takes[name].filter(Boolean);
    if (!l.length) return { dur: 0.1, env: () => 0, buf: this.make(0.1, () => 0) };
    let i = Math.floor(Math.random() * l.length); if (l.length > 1 && i === this.lastTake[name]) i = (i + 1) % l.length;
    this.lastTake[name] = i; return l[i];
  }
  whisper(): SB { return this.take("whisper"); }
  scuttle(): SB { return this.take("scuttle"); }

  loopBuffer(kind: "waves" | "drain" | "swell"): AudioBuffer {
    let b = this.loops.get(kind); if (b) return b;
    if (kind === "waves") { const a = lp(0.012), m = lp(0.16), m2 = lp(0.03); b = this.loopBuf(9, () => { const x = rnd(); return a(x) * 9 + (m(x) - m2(x)) * 1.4; }); }
    else if (kind === "drain") {
      const a = lp(0.05), bub: [number, number, number][] = []; for (let i = 0; i < 26; i++) bub.push([Math.random() * 5, 260 + Math.random() * 420, 0.5 + Math.random() * 0.5]);
      b = this.loopBuf(5, (t) => { let s = a(rnd()) * 2.6; for (const [t0, f, am] of bub) { const u = t - t0; if (u > 0 && u < 0.12) s += Math.sin(2 * Math.PI * f * (1 + u * 3) * u) * Math.exp(-u / 0.03) * 0.22 * am; } return s; });
    } else { const a = lp(0.28), c = lp(0.02); b = this.loopBuf(6, () => { const x = rnd(); return (a(x) - c(x)) * 1.6; }); }
    this.loops.set(kind, b); return b;
  }

  voice(): Voice {
    const f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 8000; f.Q.value = 0.4;
    const g = this.ctx.createGain(); g.gain.value = 0; const p = this.ctx.createStereoPanner();
    f.connect(g); g.connect(p); p.connect(this.master); p.connect(this.room);
    const v: Voice = { g, p, f, cur: null, loop: null }; this.voices.add(v); return v;
  }
  fire(v: Voice, s: SB) {
    const src = this.ctx.createBufferSource(); src.buffer = s.buf; src.connect(v.f); src.start();
    src.onended = () => { src.disconnect(); if (v.cur === src) v.cur = null; };
    v.cur = src;
  }
  startLoop(v: Voice, kind: "waves" | "drain" | "swell") {
    if (v.loop) return;
    const src = this.ctx.createBufferSource(); src.buffer = this.loopBuffer(kind); src.loop = true; src.connect(v.f); src.start(0, Math.random() * 4); v.loop = src;
  }
  mix(v: Voice, gain: number, pan: number, cutoff: number) {
    const t = this.now;
    v.g.gain.setTargetAtTime(gain, t, 0.035); v.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.03); v.f.frequency.setTargetAtTime(Math.max(120, Math.min(12000, cutoff)), t, 0.05);
  }
  cut(v: Voice) {
    const t = this.now; v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(0, t);
    if (v.cur) { try { v.cur.stop(); } catch { } v.cur = null; }
  }
  free(v: Voice) {
    this.voices.delete(v);
    const t = this.now; v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(0, t);
    for (const s of [v.cur, v.loop]) if (s) { try { s.stop(); } catch { } }
    setTimeout(() => { try { v.f.disconnect(); v.g.disconnect(); v.p.disconnect(); } catch { } }, 200);
  }
  own(s: SB, vol: number, rate = 1) {
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = s.buf; src.playbackRate.value = rate; g.gain.value = vol;
    src.connect(g); g.connect(this.master); g.connect(this.room); src.start(); src.onended = () => { src.disconnect(); g.disconnect(); };
  }
  get voiceCount() { return this.voices.size; }
  dispose() { for (const v of [...this.voices]) this.free(v); try { void this.ctx.close(); } catch { } }
}
