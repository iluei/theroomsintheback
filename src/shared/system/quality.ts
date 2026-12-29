// Low detail for every level. The main game owns it; Level 4 is the yardstick, and this goes a little below it.
import type { WebGLRenderer } from "three";
const KEY = "detail-low", CAP = 0.75;
const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
let saved = read(), once = false;
export const isLow = () => saved || once;
const changed = () => dispatchEvent(new Event("detail"));
export function setLow(on: boolean) { saved = on; once = false; try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { } changed(); }
export function lowThisLevel(on: boolean) { once = on; changed(); }
export function tune(r: WebGLRenderer) {
  const set = r.setPixelRatio.bind(r);
  let want = r.getPixelRatio();
  r.setPixelRatio = (v: number) => { want = v; set(isLow() ? Math.min(v, CAP) : v); };
  const apply = () => { r.setPixelRatio(want); r.shadowMap.autoUpdate = auto && !isLow(); dispatchEvent(new Event("resize")); };
  let auto = true;
  queueMicrotask(() => { auto = r.shadowMap.autoUpdate; if (isLow()) { r.shadowMap.enabled = false; r.shadowMap.autoUpdate = false; } });
  addEventListener("detail", apply);
  return () => {
    removeEventListener("detail", apply);
    setTimeout(() => r.forceContextLoss(), 0);
  };
}
