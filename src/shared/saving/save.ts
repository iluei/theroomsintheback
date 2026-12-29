// Campaign progress: which level the player was in, and the seed that rebuilds the same world.
import type { LevelId } from "../../levels/types";
export type Bag = Record<string, number>;
export interface Save { level: LevelId; seed: string; run: number; from?: number; items?: Bag; used?: Record<string, unknown>; torch?: number }
const KEY = "backrooms-save";
export function loadSave(): Save | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return v && typeof v.level === "string" && typeof v.seed === "string" && typeof v.run === "number" ? v : null;
  } catch { return null; }
}
const put = (s: Save) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { } };
export function writeSave(s: Save) {
  const old = loadSave();
  const same = old && old.level === s.level && old.run === s.run && old.seed === s.seed;
  put({ ...s, items: old?.items ?? {}, used: same ? old.used : {}, torch: old?.torch });
}
/** carried items in the campaign save; older saves have none */
export function loadItems(): Bag {
  return Object.fromEntries(Object.entries(loadSave()?.items ?? {}).filter(([, n]) => Number.isInteger(n) && n > 0));
}
export function storeItems(items: Bag) { const s = loadSave(); if (s) put({ ...s, items: { ...items } }); }
export const loadUsed = (key: string): unknown => loadSave()?.used?.[key];
export function storeUsed(key: string, value: unknown) { const s = loadSave(); if (s) put({ ...s, used: { ...s.used, [key]: value } }); }
export function resetCarried() { const s = loadSave(); if (s) put({ ...s, items: {}, used: {}, torch: undefined }); }
export function loadTorch(): number { const n = loadSave()?.torch; return typeof n === "number" && n >= 0 && n <= 1 ? n : 1; }
export function storeTorch(n: number) { const s = loadSave(); if (s) put({ ...s, torch: n }); }
export function loadNum(key: string, fallback: number): number { try { const n = Number(localStorage.getItem("backrooms-" + key) ?? NaN); return Number.isFinite(n) ? n : fallback; } catch { return fallback; } }
export function storeNum(key: string, n: number) { try { localStorage.setItem("backrooms-" + key, String(n)); } catch { } }
