/** Photos kept in this browser (IndexedDB). */
export interface Photo { id: number; level: string; blob: Blob }

function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    const open = indexedDB.open("backrooms-albums", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("photos", { keyPath: "id" });
    open.onerror = () => rej(open.error);
    open.onsuccess = () => {
      const db = open.result, t = db.transaction("photos", mode), r = f(t.objectStore("photos"));
      t.oncomplete = () => { db.close(); res(r.result); };
      t.onerror = t.onabort = () => { db.close(); rej(t.error); };
    };
  });
}
export const listPhotos = () => run<Photo[]>("readonly", (s) => s.getAll()).then((a) => a.reverse());
export const addPhoto = (p: Photo) => run("readwrite", (s) => s.put(p));
export const deletePhoto = (id: number) => run("readwrite", (s) => s.delete(id));

export function takePhoto(level: string, done: (ok: boolean) => void) {
  requestAnimationFrame(() => {
    const el = document.pointerLockElement;
    const canvas = el instanceof HTMLCanvasElement ? el : (el ?? document).querySelector("canvas");
    if (!canvas) return done(false);
    canvas.toBlob((blob) => {
      if (!blob) return done(false);
      addPhoto({ id: Date.now(), level, blob }).then(() => done(true), () => done(false));
    }, "image/jpeg", 0.92);
  });
}
