// Reality coming apart, by strength k (0..1): warps `target`, lays torn bars over `parent`, raises a drone.
// No full-screen strobing; `calm` turns the motion down.
export function makeGlitch(target: HTMLElement, parent: HTMLElement) {
  const layer = document.createElement("div");
  layer.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:45";
  const bars = Array.from({ length: 36 }, () => layer.appendChild(document.createElement("div")));
  const black = layer.appendChild(document.createElement("div"));
  black.style.cssText = "position:absolute;inset:0;background:#000;opacity:0";
  parent.appendChild(layer);
  const words = ["404", "NOT FOUND", "come home", "0x68 0x61", "she laughed", "▓▒░▓▒"];
  let next = 0, ac: AudioContext | null = null, gain: GainNode | null = null, oscs: OscillatorNode[] = [];
  const clear = () => { target.style.filter = ""; target.style.transform = ""; };
  return {
    set(k: number, calm = false, dark = 0) {
      black.style.opacity = String(dark);
      if (k <= 0.001) { clear(); bars.forEach((b) => (b.style.display = "none")); return; }
      const t = performance.now() / 1000, m = calm ? 0.25 : 1, j = k * k * m;
      target.style.filter = `hue-rotate(${Math.sin(t * 1.7) * 180 * k * m}deg) saturate(${1 + 3 * k}) contrast(${1 + 0.7 * k}) blur(${2.5 * j}px)`;
      target.style.transform = `translate(${Math.sin(t * 23) * 14 * j}px,${Math.cos(t * 31) * 9 * j}px) skew(${Math.sin(t * 7) * 9 * j}deg,${Math.sin(t * 5) * 3 * j}deg) scale(${1 + 0.12 * j})`;
      if (t > next) {
        next = t + (calm ? 0.6 : 0.13);
        bars.forEach((b, i) => {
          const hue = Math.random() * 360, text = i % 5 === 0;
          b.style.cssText = i < k * bars.length
            ? `position:absolute;left:${Math.random() * 100 - 20}%;top:${Math.random() * 100}%;width:${text ? "auto" : 10 + Math.random() * 90 * k + "%"};height:${text ? "auto" : 1 + Math.random() * 40 * k + "px"};background:${text ? "#000" : `hsla(${hue},90%,55%,${0.25 + 0.45 * k})`};color:#fff;font:${12 + Math.random() * 40 * k}px var(--f-signal);white-space:nowrap`
            : "display:none";
          b.textContent = text ? words[Math.floor(Math.random() * words.length)] : "";
        });
      }
      try {
        if (!ac) {
          ac = new AudioContext(); gain = ac.createGain(); gain.gain.value = 0; gain.connect(ac.destination);
          oscs = [43, 44.7, 311].map((f) => { const o = ac!.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.connect(gain!); o.start(); return o; });
        }
        const n = ac.currentTime, g = gain!.gain;
        oscs[2].frequency.setValueAtTime(200 + 900 * k + (Math.random() < k * 0.3 ? 600 : 0), n);
        g.cancelScheduledValues(n); g.setTargetAtTime(0.09 * k * (1 - dark), n, 0.05); g.setTargetAtTime(0, n + 0.25, 0.1);
      } catch { }
    },
    dispose() { clear(); layer.remove(); void ac?.close(); },
  };
}
