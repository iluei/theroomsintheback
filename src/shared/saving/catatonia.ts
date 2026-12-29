// The way into Level 404: no input at all for five minutes of play. Time with the pointer free (paused, menus) does not count.
import { makeGlitch } from "../../ENDINGS/glitch";
const WARN = 240, ENTER = 300;
export function watchCatatonia(target: () => HTMLElement | null, enter: () => void) {
  let idle = 0, last = performance.now(), fx: ReturnType<typeof makeGlitch> | null = null, el: HTMLElement | null = null;
  const held = new Set<string>();
  const stir = () => { if (document.pointerLockElement) idle = 0; };
  const on = (e: Event) => {
    if (e instanceof KeyboardEvent) { if (e.type === "keydown") held.add(e.code); else held.delete(e.code); }
    else if (e.type === "mousedown") held.add("mouse"); else if (e.type === "mouseup") held.delete("mouse");
    else if (e instanceof MouseEvent && e.type === "mousemove" && !e.movementX && !e.movementY) return;
    stir();
  };
  const events = ["keydown", "keyup", "mousemove", "mousedown", "mouseup", "wheel"];
  events.forEach((n) => window.addEventListener(n, on, true));
  const release = () => held.clear();
  window.addEventListener("blur", release); document.addEventListener("pointerlockchange", release);
  const timer = window.setInterval(() => {
    const now = performance.now(), dt = Math.min(1, (now - last) / 1000); last = now;
    if (!document.pointerLockElement) { fx?.set(0); return; }
    idle = held.size ? 0 : idle + dt;
    const x = Math.max(0, (idle - WARN) / (ENTER - WARN));
    if (x > 0 && !fx) { el = target(); if (el) fx = makeGlitch(el, document.body); }
    fx?.set(x > 0 ? Math.min(1, Math.expm1(4 * x) / Math.expm1(4)) : 0);
    if (idle >= ENTER) { idle = 0; fx?.dispose(); fx = null; enter(); }
  }, 60);
  return () => {
    clearInterval(timer); fx?.dispose();
    events.forEach((n) => window.removeEventListener(n, on, true));
    window.removeEventListener("blur", release); document.removeEventListener("pointerlockchange", release);
  };
}
