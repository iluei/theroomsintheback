// @ts-nocheck (came from the old trench build, hence the short untyped names)
// Level 7: Sound.
import __s0 from "../../../shared/entities/thing/thing-distant.mp3";
import __s1 from "../../../shared/entities/thing/thing-deep.mp3";
import __s2 from "../../../shared/entities/thing/thing-colossal.mp3";
import __s3 from "../../../shared/entities/thing/thing-bite.mp3";
import __s4 from "../../../shared/ambience/sea-haunt.mp3";
import __s5 from "../../../shared/ambience/fort-whisper-1.mp3";
import __s6 from "../../../shared/ambience/fort-whisper-2.mp3";

export const __ROARS = { f0: __s0, f1: __s1, f2: __s2, c0: __s3, c1: __s2 }, __HAUNT = __s4, __WHISPERS = [__s5, __s6];

export class _x {
  ctx;
  master;
  broken = !1;
  nb;
  pinkb;
  above;
  below;
  room;
  lowpass;
  lapG;
  swellG;
  hissG;
  rumbleG;
  deepG;
  humG;
  doorG;
  bubG;
  chantG;
  chantPan;
  verb;
  verbSend;
  timers = {
    breath: 3,
    heart: 1,
    blorp: 2,
    lap: 1,
    talk: 4,
    creak: 15,
    drip: 2,
  };
  beat = 0;
  nodes = [];
  t = 0;
  constructor() {
    const t = window.AudioContext || window.webkitAudioContext;
    this.ctx = new t();
    const n = this.ctx,
      a = n.createDynamicsCompressor();
    (a.threshold.value = -16),
      (a.ratio.value = 4),
      a.connect(n.destination),
      (this.master = n.createGain()),
      (this.master.gain.value = 0.8),
      this.master.connect(a),
      (this.nb = this.noise(6, !1)),
      (this.pinkb = this.noise(8, !0)),
      (this.lowpass = n.createBiquadFilter()),
      (this.lowpass.type = "lowpass"),
      (this.lowpass.frequency.value = 18e3),
      this.lowpass.connect(this.master),
      (this.above = n.createGain()),
      (this.below = n.createGain()),
      (this.room = n.createGain());
    for (const c of [this.above, this.below, this.room])
      c.connect(this.lowpass);
    (this.verb = n.createConvolver()), (this.verb.buffer = this.impulse(3.8));
    const o = n.createGain();
    (o.gain.value = 0.55),
      this.verb.connect(o),
      o.connect(this.lowpass),
      (this.verbSend = n.createGain()),
      (this.verbSend.gain.value = 0.3),
      this.verbSend.connect(this.verb),
      (this.chantG = n.createGain()),
      (this.chantG.gain.value = 0),
      (this.chantPan = n.createPanner()),
      (this.chantPan.panningModel = "HRTF"),
      (this.chantPan.distanceModel = "inverse"),
      (this.chantPan.refDistance = 30),
      (this.chantPan.rolloffFactor = 0.8),
      this.chantG.connect(this.chantPan),
      this.chantPan.connect(this.above),
      this.build();
  }
  noise(t, n) {
    const a = this.ctx.sampleRate * t,
      o = this.ctx.createBuffer(1, a, this.ctx.sampleRate),
      c = o.getChannelData(0);
    let u = 0,
      f = 0,
      h = 0;
    for (let p = 0; p < a; p++) {
      const m = Math.random() * 2 - 1;
      n
        ? ((u = 0.99765 * u + m * 0.099046),
          (f = 0.963 * f + m * 0.2965164),
          (h = 0.57 * h + m * 1.0526913),
          (c[p] = (u + f + h + m * 0.1848) * 0.2))
        : (c[p] = m);
    }
    return o;
  }
  impulse(t) {
    const n = this.ctx.sampleRate * t,
      a = this.ctx.createBuffer(2, n, this.ctx.sampleRate);
    for (let o = 0; o < 2; o++) {
      const c = a.getChannelData(o);
      for (let u = 0; u < n; u++) {
        const f = u / n;
        c[u] =
          (Math.random() * 2 - 1) *
          Math.pow(1 - f, 3.2) *
          (f < 0.01 ? f * 100 : 1) *
          (1 - 0.5 * f);
      }
    }
    return a;
  }
  loopNoise(t, n, a, o, c, u) {
    const f = this.ctx.createBufferSource();
    (f.buffer = t ? this.pinkb : this.nb),
      (f.loop = !0),
      (f.loopStart = Math.random()),
      f.start(0, Math.random() * 4);
    const h = this.ctx.createBiquadFilter();
    (h.type = n), (h.frequency.value = a), (h.Q.value = o);
    const p = this.ctx.createGain();
    return (
      (p.gain.value = u),
      f.connect(h),
      h.connect(p),
      p.connect(c),
      this.nodes.push(f),
      { g: p, fl: h }
    );
  }
  lfo(t, n, a) {
    const o = this.ctx.createOscillator();
    o.frequency.value = n;
    const c = this.ctx.createGain();
    (c.gain.value = a),
      o.connect(c),
      c.connect(t),
      o.start(),
      this.nodes.push(o);
  }
  build() {
    const t = this.ctx,
      n = this.loopNoise(!0, "bandpass", 520, 0.7, this.above, 0);
    (this.lapG = n.g),
      this.lfo(n.g.gain, 0.11, 0.05),
      this.lfo(n.g.gain, 0.173, 0.03),
      this.lfo(n.fl.frequency, 0.07, 160),
      n.g.connect(this.verbSend);
    const a = this.loopNoise(!0, "lowpass", 130, 0.5, this.above, 0);
    (this.swellG = a.g),
      this.lfo(a.g.gain, 0.052, 0.12),
      this.lfo(a.g.gain, 0.083, 0.08),
      a.g.connect(this.verbSend);
    const o = this.loopNoise(!1, "highpass", 4200, 0.3, this.above, 0);
    (this.hissG = o.g), this.lfo(o.g.gain, 0.19, 0.006);
    const c = this.loopNoise(!0, "lowpass", 190, 0.6, this.below, 0);
    (this.rumbleG = c.g), this.lfo(c.g.gain, 0.06, 0.04);
    const u = this.ctx.createGain();
    (u.gain.value = 0), u.connect(this.below), (this.deepG = u);
    for (const m of [31, 31.7, 46.5, 62.9]) {
      const v = t.createOscillator();
      (v.type = m > 40 ? "triangle" : "sine"), (v.frequency.value = m);
      const _ = t.createGain();
      (_.gain.value = m > 40 ? 0.35 : 1),
        v.connect(_),
        _.connect(u),
        v.start(),
        this.nodes.push(v),
        this.lfo(v.frequency, 0.03 + Math.random() * 0.03, 0.4);
    }
    const f = this.loopNoise(!1, "bandpass", 620, 2.5, this.below, 0);
    (this.bubG = f.g),
      this.lfo(f.g.gain, 0.7, 0.04),
      this.lfo(f.fl.frequency, 0.43, 260);
    const h = t.createGain();
    (h.gain.value = 0), h.connect(this.room), (this.humG = h);
    for (const [m, v] of [
      [100.1, 0.5],
      [200.4, 0.25],
      [300.7, 0.12],
      [99.4, 0.2],
    ]) {
      const _ = t.createOscillator();
      (_.type = "sawtooth"), (_.frequency.value = m);
      const y = t.createBiquadFilter();
      (y.type = "lowpass"), (y.frequency.value = 900);
      const S = t.createGain();
      (S.gain.value = v * 0.05),
        _.connect(y),
        y.connect(S),
        S.connect(h),
        _.start(),
        this.nodes.push(_);
    }
    this.loopNoise(!1, "highpass", 5e3, 0.5, h, 0.01);
    const p = this.loopNoise(!0, "bandpass", 420, 0.6, this.room, 0);
    (this.doorG = p.g),
      this.lfo(p.g.gain, 0.12, 0.02),
      p.g.connect(this.verbSend);
    for (const m of [92, 110.5, 138.4, 69.2]) {
      const v = t.createOscillator();
      (v.type = "sawtooth"),
        (v.frequency.value = m),
        this.lfo(v.frequency, 0.1 + Math.random() * 0.12, m * 0.012);
      const _ = t.createBiquadFilter();
      (_.type = "bandpass"),
        (_.frequency.value = 520 + Math.random() * 120),
        (_.Q.value = 5);
      const y = t.createBiquadFilter();
      (y.type = "bandpass"),
        (y.frequency.value = 1050 + Math.random() * 200),
        (y.Q.value = 6),
        this.lfo(_.frequency, 0.09, 120);
      const S = t.createGain();
      (S.gain.value = 0), this.lfo(S.gain, 0.2 + Math.random() * 0.2, 0.05);
      const b = t.createGain();
      (b.gain.value = 0.07),
        v.connect(_),
        v.connect(y),
        _.connect(S),
        y.connect(S),
        S.connect(b),
        b.connect(this.chantG),
        v.start(),
        this.nodes.push(v);
    }
  }
  resume() {
    this.ctx.state !== "running" && this.ctx.resume();
  }
  dispose() {
    for (const t of this.nodes)
      try {
        t.stop();
      } catch {}
    this.ctx.close();
  }
  burst(t, n, a, o, c, u, f, h, p = 0) {
    const m = this.ctx,
      v = m.currentTime,
      _ = m.createBufferSource();
    _.buffer = this.nb;
    const y = m.createBiquadFilter();
    (y.type = n),
      (y.Q.value = c),
      y.frequency.setValueAtTime(a, v),
      y.frequency.exponentialRampToValueAtTime(Math.max(20, o), v + f + h);
    const S = m.createGain();
    S.gain.setValueAtTime(1e-4, v),
      S.gain.exponentialRampToValueAtTime(u, v + f),
      S.gain.exponentialRampToValueAtTime(1e-4, v + f + h);
    const b = m.createStereoPanner();
    (b.pan.value = p),
      _.connect(y),
      y.connect(S),
      S.connect(b),
      b.connect(t),
      _.start(v, Math.random() * 4, f + h + 0.1);
  }
  tone(t, n, a, o, c, u, f = "sine") {
    const h = this.ctx,
      p = h.currentTime,
      m = h.createOscillator();
    (m.type = f),
      m.frequency.setValueAtTime(n, p),
      m.frequency.exponentialRampToValueAtTime(a, p + c + u);
    const v = h.createGain();
    v.gain.setValueAtTime(1e-4, p),
      v.gain.exponentialRampToValueAtTime(o, p + c),
      v.gain.exponentialRampToValueAtTime(1e-4, p + c + u),
      m.connect(v),
      v.connect(t),
      m.start(p),
      m.stop(p + c + u + 0.1);
  }
  splash(t, n = !1) {
    const a = Math.min(1, t / 12) * 0.6 + 0.1,
      o = n ? this.below : this.above;
    this.burst(o, "lowpass", 1800, 200, 0.7, a, 0.01, 0.7 + a),
      this.burst(o, "bandpass", 3200, 900, 0.8, a * 0.5, 0.005, 0.35),
      this.burst(this.verbSend, "bandpass", 900, 300, 0.7, a * 0.4, 0.01, 0.6),
      t > 5 &&
        this.burst(this.below, "lowpass", 400, 80, 0.8, a * 0.8, 0.03, 1.2);
  }
  surfacing() {
    this.burst(this.above, "bandpass", 1400, 700, 1, 0.14, 0.02, 0.5),
      this.burst(this.above, "highpass", 5e3, 3e3, 0.5, 0.05, 0.01, 0.3);
  }
  dive() {
    this.burst(this.below, "lowpass", 900, 150, 0.8, 0.25, 0.02, 0.6);
  }
  footstep(t = !0, n = !1) {
    const a = n ? 0.2 : 0.12;
    this.burst(this.room, "lowpass", 380, 120, 0.7, a, 0.004, 0.12),
      t &&
        this.burst(
          this.room,
          "bandpass",
          1600,
          700,
          1.2,
          a * 0.55,
          0.004,
          0.14,
          (Math.random() - 0.5) * 0.4,
        );
  }
  pickup() {
    this.burst(this.room, "bandpass", 1200, 800, 1.5, 0.08, 0.01, 0.12),
      this.burst(this.above, "lowpass", 500, 200, 0.7, 0.1, 0.01, 0.1);
  }
  ladder() {
    for (let t = 0; t < 9; t++)
      setTimeout(
        () =>
          this.burst(
            this.room,
            "bandpass",
            700 + Math.random() * 500,
            300,
            2,
            0.12,
            0.003,
            0.09,
            (Math.random() - 0.5) * 0.3,
          ),
        t * 85 + Math.random() * 30,
      );
  }
  drink() {
    this.burst(this.room, "bandpass", 900, 500, 1.2, 0.1, 0.05, 0.5);
  }
  click() {
    this.burst(this.room, "highpass", 3e3, 2500, 3, 0.1, 0.002, 0.03);
  }
  rung() {
    this.burst(this.below, "bandpass", 500, 250, 3, 0.06, 0.003, 0.1);
  }
  groan(t = 1) {
    const n = this.below;
    this.tone(n, 36, 27, 0.35 * t, 2.2, 3.5, "sine"),
      this.tone(n, 38.5, 28.5, 0.2 * t, 2.5, 3.2, "triangle"),
      this.burst(n, "lowpass", 220, 60, 0.9, 0.18 * t, 1.8, 3);
  }
  surge() {
    this.burst(this.below, "lowpass", 120, 700, 0.7, 0.55, 1.4, 1),
      this.burst(this.below, "bandpass", 300, 900, 0.6, 0.22, 1.2, 1);
  }
  roar(v = 1, pan = 0, near = !1) {
    const x = this.ctx;
    if (!x) return;
    const now = x.currentTime;
    if (this.rs && now < this.rEnd) {
      if (!near || this.rNear) return;
      this.rs.stop();
    }
    this.rc ||
      ((this.rc = {}),
      Object.entries(__ROARS).forEach(([k, url]) =>
        fetch(url).then((r) => r.arrayBuffer()).then((d) => x.decodeAudioData(d)).then((b) => (this.rc[k] = b)),
      ));
    const L = near ? ["c0", "c1"] : ["f0", "f1", "f2"];
    this.ri = ((this.ri ?? -1) + 1) % L.length;
    const b = this.rc[L[this.ri]];
    if (!b) return;
    const src = x.createBufferSource(),
      g = x.createGain(),
      P = x.createStereoPanner();
    (src.buffer = b),
      (g.gain.value = near ? 1 : Math.min(0.8, 0.25 + v)),
      (P.pan.value = pan),
      src.connect(g).connect(P).connect(this.below),
      src.start(),
      (this.rs = src),
      (this.rNear = near),
      (this.rEnd = now + b.duration);
  }
  thingBreath() {
    this.burst(this.below, "lowpass", 90, 40, 0.7, 0.5, 0.6, 2.2);
  }
  rustle() {
    this.burst(this.above, "bandpass", 2400, 1200, 2, 0.05, 0.02, 0.2);
  }
  shout(t, n, a, o) {
    this.tone(this.above, 190, 120, 0.12, 0.08, 0.7, "sawtooth"),
      this.burst(this.above, "bandpass", 700, 400, 3, 0.05, 0.1, 0.6);
  }
  thud() {
    this.burst(this.above, "lowpass", 300, 60, 0.8, 0.3, 0.004, 0.25);
  }
  update(t, n) {
    const a = this.ctx,
      o = a.currentTime;
    this.t += t;
    const c = 0.25,
      u = n.under,
      f = (1 - u) * (1 - n.inRoom),
      h = n.inRoom,
      p = Math.max(0, 1 - n.doorDist / 12);
    this.above.gain.setTargetAtTime(f + p * h * 0, o, 0.12),
      this.below.gain.setTargetAtTime(u * (1 - h), o, 0.12),
      this.room.gain.setTargetAtTime(h, o, 0.12),
      this.lowpass.frequency.setTargetAtTime(
        u > 0.5 ? 2600 - Math.min(1, n.depth / 400) * 1500 : 16e3,
        o,
        0.12,
      );
    const m = Math.min(1.5, n.waveAmp);
    this.lapG.gain.setTargetAtTime(0.05 + 0.07 * m, o, c),
      this.swellG.gain.setTargetAtTime(0.13 + 0.12 * m, o, c),
      this.hissG.gain.setTargetAtTime(0.002 + 0.012 * m, o, c);
    const v = Math.min(1, n.depth / 200),
      _ = Math.max(0, Math.min(1, (n.depth - 200) / 350));
    this.rumbleG.gain.setTargetAtTime(0.11 + 0.1 * v, o, c),
      this.deepG.gain.setTargetAtTime(0.02 + 0.06 * v + 0.07 * _, o, 1),
      this.bubG.gain.setTargetAtTime(
        Math.max(0, (n.depth - 520) / 400) * 0.16 * Math.min(1, 0.4 + n.abyss),
        o,
        1.5,
      ),
      this.humG.gain.setTargetAtTime(1, o, 0.3),
      this.doorG.gain.setTargetAtTime(0.06 + 0.12 * p, o, 0.3);
    const y = n.fortDist,
      S = (1 - u) * Math.max(0, 1 - y / 150) * 0.9;
    this.chantG.gain.setTargetAtTime(S, o, 0.8),
      this.chantPan.positionX.setTargetAtTime(n.fortX, o, 0.1),
      this.chantPan.positionY.setTargetAtTime(6, o, 0.1),
      this.chantPan.positionZ.setTargetAtTime(n.fortZ, o, 0.1);
    const b = a.listener;
    b.positionX &&
      (b.positionX.setTargetAtTime(n.px, o, 0.05),
      b.positionY.setTargetAtTime(n.py, o, 0.05),
      b.positionZ.setTargetAtTime(n.pz, o, 0.05),
      b.forwardX.setTargetAtTime(n.fx, o, 0.05),
      b.forwardY.setTargetAtTime(n.fy, o, 0.05),
      b.forwardZ.setTargetAtTime(n.fz, o, 0.05));
    const M = this.timers;
    for (const x of Object.keys(M)) M[x] -= t;
    if (
      (M.lap <= 0 &&
        ((M.lap = 1.2 + Math.random() * 3.5),
        !u &&
          !h &&
          this.burst(
            this.above,
            "bandpass",
            700 + Math.random() * 900,
            300,
            1.4,
            0.03 + 0.03 * m,
            0.15,
            0.5 + Math.random() * 0.6,
            (Math.random() - 0.5) * 0.8,
          )),
      M.breath <= 0)
    )
      if (((M.breath = 3.8 + Math.random() * 2.6 + n.cold * 2), u > 0.5)) {
        this.burst(this.below, "bandpass", 500, 1300, 1.3, 0.1, 0.25, 0.6);
        for (let x = 0; x < 4; x++)
          setTimeout(
            () =>
              this.burst(
                this.below,
                "bandpass",
                700 + Math.random() * 700,
                1400 + Math.random() * 900,
                4,
                0.05,
                0.004,
                0.1,
                (Math.random() - 0.5) * 0.4,
              ),
            500 + x * 90 + Math.random() * 90,
          );
      } else
        h < 0.5 &&
          n.speed > 3.2 &&
          this.burst(this.above, "bandpass", 900, 500, 1, 0.05, 0.3, 0.5);
    if (M.heart <= 0) {
      const x = 0.95 - _ * 0.3 - (1 - n.breath) * 0.3;
      if (
        ((M.heart = Math.max(0.5, x + (Math.random() - 0.5) * 0.04)),
        u > 0.5 && n.depth > 200)
      ) {
        this.beat++;
        const w = Math.min(0.45, 0.1 + _ * 0.3 + n.abyss * 0.2);
        this.tone(this.below, 62, 38, w, 0.01, 0.16),
          setTimeout(
            () => this.tone(this.below, 56, 34, w * 0.7, 0.01, 0.15),
            190,
          );
      }
    }
    if (
      M.blorp <= 0 &&
      ((M.blorp =
        Math.max(0.15, 2.4 - Math.min(2.2, (n.depth - 500) / 140)) *
        (0.4 + Math.random())),
      u > 0.5 && n.depth > 540)
    ) {
      const x = 110 + Math.random() * 160;
      this.tone(this.below, x, x * 3.2, 0.09, 0.02, 0.12 + Math.random() * 0.1),
        this.burst(this.below, "bandpass", x * 2, x * 4, 3, 0.04, 0.02, 0.15);
    }
    if (
      M.creak <= 0 &&
      ((M.creak = 12 + Math.random() * 24),
      u > 0.5 && n.depth > 200 && n.depth < 600 && Math.random() < 0.8)
    ) {
      const x = 180 + Math.random() * 400;
      this.tone(
        this.below,
        x,
        x * (0.5 + Math.random() * 0.4),
        0.05,
        0.3,
        0.7,
        "sawtooth",
      );
    }
    if (M.talk <= 0 && ((M.talk = 1.2 + Math.random() * 3.5), S > 0.05))
      for (let x = 0; x < 3 + Math.floor(Math.random() * 4); x++)
        setTimeout(
          () =>
            this.burst(
              this.chantG,
              "bandpass",
              350 + Math.random() * 450,
              300 + Math.random() * 400,
              3,
              0.2,
              0.03,
              0.1 + Math.random() * 0.1,
            ),
          x * (110 + Math.random() * 90),
        );
    M.drip <= 0 &&
      ((M.drip = 3 + Math.random() * 8),
      h > 0.5 &&
        this.burst(
          this.room,
          "bandpass",
          1900 + Math.random() * 700,
          900,
          6,
          0.04,
          0.002,
          0.12,
          Math.random() - 0.5,
        )),
      this.beat;
  }
}
