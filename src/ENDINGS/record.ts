// A campaign ending finishes the run. The dead save stays, so CONTINUE is still there to fail once.
import { loadSave } from "../shared/saving/save";
const KEY = "backrooms-save";
export function endRun(id: string) {
  try {
    const s = loadSave();
    if (s) localStorage.setItem(KEY, JSON.stringify({ ...s, items: {}, used: {}, ended: id }));
    const all: string[] = JSON.parse(localStorage.getItem("backrooms-endings") ?? "[]");
    if (!all.includes(id)) localStorage.setItem("backrooms-endings", JSON.stringify([...all, id]));
  } catch { }
}
export const runEnded = () => !!(loadSave() as { ended?: string } | null)?.ended;
export const eraseRun = () => { try { localStorage.removeItem(KEY); } catch { } };
