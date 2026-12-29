/** Noclipping as a technique: sprint, hit a wall at a slant against its grain, crouch on the wall's pulse, keep holding forward.
 *  No dice: the same inputs always give the same result. Each engine calls step() once a frame before it moves. */
export interface NoclipFrame {
  x: number; z: number; vx: number; vz: number; yaw: number; keys: Set<string>; to: number;
  solid: (x: number, z: number) => boolean; refuse?: boolean; dev: boolean;
}
const MIN_RUN = 1.6, MIN_ANGLE = 25, MAX_ANGLE = 55, HOLD = 0.6;
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

let px = 0, pz = 0, t = 0, run = 0, crouched = false, pressAt = -9, cool = 0, windowS = 0.25;
let hit: { at: number; angle: number; grain: boolean; run: number; beat: number } | null = null, hold = 0;
let fx: HTMLDivElement | null = null, note: HTMLDivElement | null = null, audio: AudioContext | null = null, noteT = 0, fade = 0;
let focus = false, tag: HTMLDivElement | null = null;
export const focused = () => focus;
if (typeof window !== "undefined") window.addEventListener("keydown", (e) => {
  if (e.code === "KeyT" && !e.repeat && document.pointerLockElement) focus = !focus;
});

function ui() {
  if (fx) return;
  fx = document.createElement("div"); note = document.createElement("div");
  fx.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:40;opacity:0";
  note.style.cssText = "position:fixed;left:0;right:0;bottom:22%;text-align:center;pointer-events:none;z-index:41;color:#ddd;font:14px var(--f-game);white-space:pre";
  tag = document.createElement("div"); tag.textContent = "FOCUS MODE · T to leave";
  tag.style.cssText = "position:fixed;top:14px;left:0;right:0;text-align:center;pointer-events:none;z-index:41;color:#ddd;font:13px var(--f-signal);letter-spacing:.2em;display:none;width:max-content;margin:auto;padding:3px 10px;background:#000";
  document.body.append(fx, note, tag);
}
function tone(f: number, dur: number, vol: number) {
  try {
    const c = (audio ??= new AudioContext()), o = c.createOscillator(), g = c.createGain(), n = c.currentTime;
    o.frequency.value = f; g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(0.001, n + dur);
    o.connect(g).connect(c.destination); o.start(n); o.stop(n + dur);
  } catch { }
}
const say = (m: string) => { note!.textContent = m; noteT = 2; };

export function step(dt: number, f: NoclipFrame) {
  ui();
  const dev = f.dev;
  if (!dev && note!.textContent?.startsWith("noclip  run")) note!.textContent = "";
  const mx = f.x - px, mz = f.z - pz; px = f.x; pz = f.z; t += dt; cool -= dt;
  if (Math.hypot(mx, mz) > 2) { run = 0; hit = null; hold = 0; return; }
  tag!.style.display = focus ? "block" : "none";
  clearTimeout((tag as unknown as { off?: number }).off);
  (tag as unknown as { off?: number }).off = window.setTimeout(() => { tag!.style.display = "none"; }, 300);
  if (!focus) { run = 0; hit = null; hold = 0; fx!.style.opacity = "0"; note!.textContent = ""; return; }
  windowS = Math.min(0.25, windowS + dt / 3000);
  if ((noteT -= dt) < 0 && !dev) note!.textContent = "";
  const c = f.keys.has("KeyC"); if (c && !crouched) pressAt = t; crouched = c;
  const speed = Math.hypot(f.vx, f.vz), sprint = (f.keys.has("ShiftLeft") || f.keys.has("ShiftRight")) && speed > 2.9;
  const blockedX = Math.abs(f.vx) > 0.6 && Math.abs(mx) < Math.abs(f.vx) * dt * 0.3;
  const blockedZ = Math.abs(f.vz) > 0.6 && Math.abs(mz) < Math.abs(f.vz) * dt * 0.3;
  const touching = blockedX || blockedZ;
  let glow = 0, slide = f.yaw;

  if (speed > 1 && f.to) for (let d = 0.5; d <= 3; d += 0.5) {
    const x = f.x + (f.vx / speed) * d, z = f.z + (f.vz / speed) * d;
    if (!f.solid(x, z)) continue;
    const id = Math.floor(f.x / 8) * 31 + Math.floor(f.z / 8), period = 0.7 + hash(id) * 0.6;
    glow = Math.max(0, Math.cos((t / period) * Math.PI * 2)) ** 6 * 0.35;
    slide = hash(id + 7) < 0.5 ? 1 : -1;
    break;
  }

  if (touching && !hit && cool <= 0 && !hold) {
    const n = blockedX ? f.vx : f.vz, along = blockedX ? f.vz : f.vx;
    const id = Math.floor(f.x / 8) * 31 + Math.floor(f.z / 8);
    const period = 0.7 + hash(id) * 0.6, phase = (t / period) % 1;
    const tx = blockedX ? 0 : along, tz = blockedX ? along : 0;
    const side = Math.sign(tx * Math.cos(f.yaw) - tz * Math.sin(f.yaw)) || 1;
    hit = { at: t, angle: (Math.atan2(Math.abs(along), Math.abs(n)) * 180) / Math.PI, grain: side === (hash(id + 7) < 0.5 ? 1 : -1), run, beat: Math.min(phase, 1 - phase) * period };
  }
  run = sprint && !touching ? run + dt : touching ? 0 : Math.max(0, run - dt * 3);

  if (hit && t - hit.at >= windowS) {
    const pressed = Math.abs(pressAt - hit.at) <= windowS;
    if (pressed) {
      cool = 1;
      if (!f.to || f.refuse) { tone(70, 0.3, 0.3); say("The wall is solid."); }
      else if (hit.run < MIN_RUN) { tone(70, 0.3, 0.3); say("A dull thud. Not enough speed."); }
      else if (hit.angle < MIN_ANGLE || hit.angle > MAX_ANGLE || !hit.grain) { tone(180, 0.25, 0.15); say("The surface smears sideways. Wrong angle."); }
      else if (hit.beat > windowS / 2 + 0.05) { tone(520, 0.1, 0.2); say("It snaps back. Wrong moment."); }
      else { hold = HOLD; tone(45, 0.9, 0.4); }
    }
    hit = null;
  }

  if (hold > 0) {
    fade = 1 - hold / HOLD;
    if (!f.keys.has("KeyW") && !f.keys.has("ArrowUp")) { hold = 0; fade = 0; cool = 2; say("You're spat back out."); }
    else if ((hold -= dt) <= 0) {
      hold = 0; fade = 0; cool = 5; windowS = Math.max(0.1, windowS - 0.03);
      window.dispatchEvent(new CustomEvent("noclip", { detail: f.to }));
    }
  }
  const from = slide === 1 ? 90 : 270;
  fx!.style.background = hold > 0 ? "repeating-linear-gradient(0deg,#000 0 3px,#554 3px 7px)" : `linear-gradient(${from}deg,rgba(255,250,210,.9),transparent 45%)`;
  fx!.style.opacity = String(hold > 0 ? fade : glow);
  clearTimeout((fx as unknown as { off?: number }).off);
  (fx as unknown as { off?: number }).off = window.setTimeout(() => { fx!.style.opacity = "0"; note!.textContent = ""; }, 300);
  if (dev) note!.textContent = `noclip  run ${run.toFixed(1)}s  speed ${speed.toFixed(1)}  window ${windowS.toFixed(2)}s  pulse ${glow.toFixed(2)}`;
}
