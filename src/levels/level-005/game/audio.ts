// Distant, muffled hotel audio: generative 1920s-ish jazz, a party behind a wall, buzzing lamps and boiler rumble. Everything is synthesised.
import { chipTalk, CHIP_SECS } from "../../../shared/people/chipmunk-voice";
import crowdUrl from "../../../shared/ambience/crowd-talk.mp3";
import record1 from "./assets/record-1.mp3";
import record2 from "./assets/record-2.mp3";
import record3 from "./assets/record-3.mp3";
import { SfxPool, limiter, type Rank } from "../../../shared/system/sfx";
import { mothFlutter } from "../../../shared/entities/clump-moth/creature-voice";
const RECORDS = [record1, record2, record3], HEAR = 11;
export interface Mix { zone: "hotel" | "boiler"; gramo: number; buzz: number; party: number; steam: number; furnace: number; sanity: number; moving: boolean }
export class Sound {
  private crowd: GainNode | null = null;
  babble(level: number) {
    const c = this.ctx; if (!c) return;
    if (!this.crowd) {
      if (level <= 0) return;
      const gain = c.createGain(); gain.gain.value = 0; gain.connect(this.master); this.crowd = gain;
      void fetch(crowdUrl).then((r) => r.arrayBuffer()).then((a) => c.decodeAudioData(a)).then((buf) => {
        if (c.state === "closed") return;
        const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0.05; s.loopEnd = buf.duration - 0.05; s.connect(gain); s.start();
      }).catch(() => {});
    }
    this.crowd.gain.setTargetAtTime(level * 0.22, c.currentTime, 0.6);
  }
  ctx: AudioContext | null = null; broken = false;
  private master!: GainNode; private jazz!: GainNode; private jazzLP!: BiquadFilterNode; private party!: GainNode; private partyBP!: BiquadFilterNode; private partyAM!: GainNode; private voices: { o: OscillatorNode; g: GainNode }[] = [];
  private buzz!: GainNode; private rumble!: GainNode; private hiss!: GainNode; private fire!: GainNode; private room!: GainNode; private noise!: AudioBufferSource;
  private pool!: SfxPool; private records: AudioBuffer[] = []; private side = 0; private t = 0; private pt = 0;
  constructor() {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC(); const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(limiter(c)); this.pool = new SfxPool(c);
      const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); let l = 0;
      for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = (l + 0.02 * w) / 1.02; d[i] = w * 0.5 + l * 3; }
      this.noise = { buf: nb } as AudioBufferSource;
      const loop = (): AudioBufferSourceNode => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.start(); return s; };
      this.jazz = c.createGain(); this.jazz.gain.value = 0; this.jazzLP = c.createBiquadFilter(); this.jazzLP.type = "lowpass"; this.jazzLP.frequency.value = 6000;
      this.jazz.connect(this.jazzLP); this.jazzLP.connect(this.master);
      void this.loadRecords();
      this.party = c.createGain(); this.party.gain.value = 0; this.partyBP = c.createBiquadFilter(); this.partyBP.type = "bandpass"; this.partyBP.frequency.value = 650; this.partyBP.Q.value = 0.7;
      this.partyAM = c.createGain(); this.partyAM.gain.value = 0.5; for (let v = 0; v < 5; v++) { const o = c.createOscillator(), g = c.createGain(); o.type = "sawtooth"; o.frequency.value = 110 + v * 34; g.gain.value = 0; o.connect(g); g.connect(this.partyBP); o.start(); this.voices.push({ o, g }); } this.partyBP.connect(this.partyAM); this.partyAM.connect(this.party); this.party.connect(this.master);
      this.buzz = c.createGain(); this.buzz.gain.value = 0; const bz = c.createOscillator(); bz.type = "sine"; bz.frequency.value = 100; const bl = c.createBiquadFilter(); bl.type = "lowpass"; bl.frequency.value = 420;
      bz.connect(bl); bl.connect(this.buzz); this.buzz.connect(this.master); bz.start();
      this.rumble = c.createGain(); this.rumble.gain.value = 0; const rl = c.createBiquadFilter(); rl.type = "lowpass"; rl.frequency.value = 130; const rn = loop(); rn.connect(rl); rl.connect(this.rumble); this.rumble.connect(this.master);
      this.hiss = c.createGain(); this.hiss.gain.value = 0; const hh = c.createBiquadFilter(); hh.type = "highpass"; hh.frequency.value = 3200; const hn = loop(); hn.connect(hh); hh.connect(this.hiss); this.hiss.connect(this.master);
      this.fire = c.createGain(); this.fire.gain.value = 0; const fl = c.createBiquadFilter(); fl.type = "bandpass"; fl.frequency.value = 900; const fn = loop(); fn.connect(fl); fl.connect(this.fire); this.fire.connect(this.master);
      this.room = c.createGain(); this.room.gain.value = 0.02; const rf = c.createBiquadFilter(); rf.type = "lowpass"; rf.frequency.value = 300; const bb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), bd = bb.getChannelData(0); let br = 0;
      for (let i = 0; i < bd.length; i++) { br = (br + 0.02 * (Math.random() * 2 - 1)) / 1.02; bd[i] = br * 3; }
      const roomN = c.createBufferSource(); roomN.buffer = bb; roomN.loop = true; roomN.start(); roomN.connect(rf); rf.connect(this.room); this.room.connect(this.master);
    } catch { this.broken = true; }
  }
  talk(vol: number, pan: number, who: object, text?: string) {
    const c = this.ctx; if (!c || vol <= 0) return; const out = this.shot(CHIP_SECS, text ? "always" : "ambient"); if (!out) return;
    const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); out.disconnect(); out.connect(p); p.connect(this.master);
    chipTalk(c, out, who, text, 0.2 * vol);
  }
  resume() { void this.ctx?.resume(); }
  private shot(secs: number, rank: Rank, vol = 1): GainNode | null {
    const h = this.ctx && this.pool.admit(null, secs, rank); if (!h) return null;
    const g = this.ctx!.createGain(); g.gain.value = vol; g.connect(this.master); h.own(g); return g;
  }
  private tone(f: number, t: number, dur: number, type: OscillatorType, vol: number, bus: AudioNode) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }
  private async loadRecords() {
    try {
      for (const url of RECORDS) this.records.push(await this.ctx!.decodeAudioData(await (await fetch(url)).arrayBuffer()));
      this.side = Math.floor(Math.random() * this.records.length); this.nextRecord();
    } catch (e) { console.warn("Level 5: records failed to load", e); }
  }
  private nextRecord() {
    const c = this.ctx; if (!c || c.state === "closed") return;
    const s = c.createBufferSource(); s.buffer = this.records[this.side++ % this.records.length];
    s.connect(this.jazz); s.onended = () => this.nextRecord(); s.start(c.currentTime + 1.2);
  }
  update(dt: number, m: Mix) {
    const c = this.ctx; if (!c) return; this.t += dt;
    const hotel = m.zone === "hotel", near = Math.min(1, Math.max(0, (HEAR - m.gramo) / (HEAR - 1.5))), sm = (g: AudioParam, v: number) => g.setTargetAtTime(v, c.currentTime, 0.25);
    sm(this.jazz.gain, hotel ? 0.9 * near * near : 0); sm(this.jazzLP.frequency, 900 + near * 5100);
    const pv = 0; sm(this.party.gain, 0);
    this.pt -= dt; if (this.pt <= 0) { this.pt = 0.12 + Math.random() * 0.3; this.partyAM.gain.setTargetAtTime(0.15 + Math.random() * 0.85, c.currentTime, 0.05); this.partyBP.frequency.setTargetAtTime(320 + Math.random() * 380, c.currentTime, 0.06);
      for (const v of this.voices) { v.o.frequency.setTargetAtTime(105 + Math.random() * 190, c.currentTime, 0.07); v.g.gain.setTargetAtTime(Math.random() < 0.55 ? Math.random() * 0.22 : 0, c.currentTime, 0.05); } if (pv > 0.1 && Math.random() < 0.05) this.laugh(pv); }
    sm(this.buzz.gain, 0);
    sm(this.rumble.gain, hotel ? 0 : 0.55); sm(this.hiss.gain, hotel ? 0 : Math.max(0, 1 - m.steam / 10) * 0.05); sm(this.fire.gain, hotel ? 0 : Math.max(0, 1 - m.furnace / 12) * 0.09 * (0.6 + 0.4 * Math.sin(this.t * 9)));
    sm(this.room.gain, hotel ? 0.02 : 0.03);
    if (!hotel && Math.random() < dt * 0.35) this.drip();
    if (m.sanity < 0.35 && Math.random() < dt * 0.04) this.whisper();
  }
  private laugh(v: number) { const out = this.shot(0.6, "ambient"); if (!out) return; out.disconnect(); out.connect(this.party); const c = this.ctx!, t = c.currentTime; for (let k = 0; k < 4; k++) this.tone(280 + Math.random() * 60 - k * 14, t + k * 0.13, 0.12, "sawtooth", 0.05 * v, out); }
  drip() { const c = this.ctx, out = this.shot(0.2, "ambient"); if (!c || !out) return; const f = 900 + Math.random() * 600; this.tone(f, c.currentTime, 0.12, "sine", 0.06, out); }
  whisper() { const c = this.ctx, out = this.shot(1.9, "ambient"); if (!c || !out) return; const s = c.createBufferSource(); s.buffer = this.noise.buf; const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2200; bp.Q.value = 3; const g = c.createGain(); g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(0.05, c.currentTime + 0.5); g.gain.linearRampToValueAtTime(0, c.currentTime + 1.6); s.connect(bp); bp.connect(g); g.connect(out); s.start(); s.stop(c.currentTime + 1.8); }
  step(surface: "carpet" | "grate" | "stone", run: boolean) {
    const c = this.ctx, out = this.shot(0.25, "always"); if (!c || !out) return; const t = c.currentTime;
    if (surface === "grate") { this.tone(180 + Math.random() * 40, t, 0.12, "square", 0.04, out); this.tone(1100, t, 0.05, "sine", 0.03, out); return; }
    const s = c.createBufferSource(); s.buffer = this.noise.buf; const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = surface === "stone" ? 900 : 380; const g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(run ? 0.3 : 0.18, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14); s.connect(lp); lp.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + 0.2);
  }
  thud() { const c = this.ctx, out = this.shot(0.5, "always"); if (c && out) this.tone(70, c.currentTime, 0.4, "sine", 0.25, out); }
  flutter() { const c = this.ctx, out = this.shot(1.3, "always", 0.3); if (c && out) mothFlutter(c, out, this.noise.buf); }
  door() {
    const c = this.ctx, out = this.shot(0.55, "always"); if (!c || !out) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = "sawtooth"; o.frequency.setValueAtTime(92, t); o.frequency.linearRampToValueAtTime(140, t + 0.35); f.type = "bandpass"; f.frequency.value = 700; f.Q.value = 6;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 0.5); o.onended = () => { o.disconnect(); f.disconnect(); g.disconnect(); };
  }
  chime() { const c = this.ctx, out = this.shot(1.6, "always"); if (!c || !out) return; this.tone(660, c.currentTime, 1.2, "sine", 0.08, out); this.tone(990, c.currentTime + 0.1, 1.4, "sine", 0.05, out); }
  dispose() { void this.ctx?.close(); this.ctx = null; }
}
interface AudioBufferSource { buf: AudioBuffer }
