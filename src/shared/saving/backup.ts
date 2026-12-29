// "Save my data" / "Load data": everything the game keeps in this browser, as one JSON file.
type Photo = { id: number; level: string; blob: Blob };
function store<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return new Promise((done, fail) => {
    const open = indexedDB.open("backrooms-albums", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("photos", { keyPath: "id" });
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const db = open.result, t = db.transaction("photos", mode), r = f(t.objectStore("photos"));
      t.oncomplete = () => { db.close(); done((r ? r.result : undefined) as T); };
      t.onerror = t.onabort = () => { db.close(); fail(t.error); };
    };
  });
}
const toUrl = (b: Blob) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result as string); r.onerror = () => fail(r.error); r.readAsDataURL(b); });

export async function saveData() {
  const local: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; local[k] = localStorage.getItem(k)!; }
  const photos = await Promise.all((await store<Photo[]>("readonly", (s) => s.getAll())).map(async (p) => ({ id: p.id, level: p.level, data: await toUrl(p.blob) })));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ game: "backrooms-unlimited", local, photos })], { type: "application/json" }));
  a.download = `backrooms-save-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function loadData() {
  const input = document.createElement("input"); input.type = "file"; input.accept = ".json,application/json";
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const d = JSON.parse(await file.text());
      if (d?.game !== "backrooms-unlimited" || !d.local || !Array.isArray(d.photos)) throw new Error("not a save file");
      const photos: Photo[] = await Promise.all(d.photos.map(async (p: { id: number; level: string; data: string }) => ({ id: p.id, level: p.level, blob: await (await fetch(p.data)).blob() })));
      if (!confirm("Replace your current saves, photos and controls with this file?")) return;
      await store("readwrite", (s) => { s.clear(); for (const p of photos) s.put(p); });
      localStorage.clear();
      for (const [k, v] of Object.entries(d.local)) localStorage.setItem(k, String(v));
      location.reload();
    } catch { alert("That file couldn't be loaded. Pick a save file made with Save my data."); }
  };
  input.click();
}
