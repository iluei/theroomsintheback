// Which archive pages the player has unlocked.
const KEY = "backrooms-archive";
export function loadFound(): string[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function saveFound(ids: string[]) { try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { } }
