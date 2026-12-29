// Squeaky gibberish speech for people in the bases: one quick pitched syllable after another, synthesised, no recordings.
// Each speaker keeps their own pitch; a spoken line sets the length, the vowels, the pauses and the lift of a question.
const VOWELS: Record<string, [number, number]> = { a: [1050, 1700], e: [700, 2500], i: [450, 3100], o: [750, 1250], u: [480, 1100] };
const KEYS = Object.keys(VOWELS), STEP = 0.075, MAX = 26;
const pitches = new WeakMap<object, number>();
const pitchOf = (who?: object) => {
  let f = who && pitches.get(who);
  if (!f) { f = 340 + Math.random() * 300; if (who) pitches.set(who, f); }
  return f;
};
function syllables(text?: string): string[] {
  if (!text) return Array.from({ length: 4 + Math.floor(Math.random() * 7) }, () => KEYS[Math.floor(Math.random() * 5)]);
  return (text.toLowerCase().match(/[aeiouy]+|[.,?!]+/g) ?? ["a"]).map((s) => (/[.,?!]/.test(s) ? "" : s[0] === "y" ? "i" : s[0])).slice(0, MAX);
}
export function chipTalk(c: BaseAudioContext, out: AudioNode, who?: object, text?: string, vol = 0.2): number {
  const list = syllables(text), base = pitchOf(who), asks = !!text && /\?\W*$/.test(text);
  let t = c.currentTime + 0.01;
  list.forEach((v, k) => {
    if (!v) { t += STEP * 1.6; return; }
    const lift = asks && k > list.length - 5 ? 1.18 : 1, f = base * lift * (0.88 + Math.random() * 0.26), dur = STEP * (0.75 + Math.random() * 0.3);
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sawtooth"; o.frequency.setValueAtTime(f * 0.9, t); o.frequency.exponentialRampToValueAtTime(f * 1.08, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.linearRampToValueAtTime(vol * 0.7, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur);
    for (const formant of VOWELS[v]) { const b = c.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = formant; b.Q.value = 5; o.connect(b); b.connect(g); }
    g.connect(out); o.start(t); o.stop(t + dur + 0.02);
    t += STEP;
  });
  return t - c.currentTime;
}
export const CHIP_SECS = MAX * STEP * 1.3;
