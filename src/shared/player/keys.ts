// Rebindable keys. Engines keep listening for the default codes; this translates the player's keys into them.
export const ACTIONS: [string, string][] = [["Move forward", "KeyW"], ["Move back", "KeyS"], ["Move left", "KeyA"], ["Move right", "KeyD"], ["Run", "ShiftLeft"],
  ["Jump", "Space"], ["Crouch / dive", "KeyC"], ["Use", "KeyE"], ["Torch", "KeyF"], ["Focus mode", "KeyT"], ["Cover ears", "KeyV"], ["Set down", "KeyQ"]];
const STORE = "backrooms-keys";
let binds: Record<string, string> = {};
try { binds = JSON.parse(localStorage.getItem(STORE) ?? "{}") ?? {}; } catch { }
let freeplay = false, listening: ((code: string) => void) | null = null;
export const setFreeplay = (v: boolean) => { freeplay = v; };
export const keyFor = (def: string) => binds[def] ?? def;
export const capture = (fn: typeof listening) => { listening = fn; };
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(binds)); } catch { } };
export function rebind(def: string, code: string) {
  if (/^(Escape|Backquote|Digit\d)$/.test(code)) return;
  const other = ACTIONS.find(([, d]) => d !== def && keyFor(d) === code);
  if (other) binds[other[1]] = keyFor(def);
  binds[def] = code; save();
}
export function resetKeys() { binds = {}; save(); }

function route(e: KeyboardEvent) {
  if (!e.isTrusted) return;
  if (listening) { e.preventDefault(); e.stopImmediatePropagation(); if (e.type === "keydown") listening(e.code); return; }
  if (e.code === "Backquote" && !freeplay) { e.stopImmediatePropagation(); return; }
  if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
  const action = ACTIONS.find(([, d]) => keyFor(d) === e.code)?.[1];
  if (action === e.code) return;
  if (!action && !ACTIONS.some(([, d]) => d === e.code)) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (action) (e.target ?? window).dispatchEvent(new KeyboardEvent(e.type, { code: action, key: e.key, repeat: e.repeat, bubbles: true }));
}
if (typeof window !== "undefined") { window.addEventListener("keydown", route, true); window.addEventListener("keyup", route, true); }
