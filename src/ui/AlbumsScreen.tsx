import { isMobile } from "./Guard";
import { useEffect, useMemo, useState } from "react";
import { deletePhoto, listPhotos, type Photo } from "../shared/saving/photos";
import "./menu.css";
import PhotoViewer from "./PhotoViewer";

export default function Albums({ onClose }: { onClose: () => void }) {
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [full, setFull] = useState(false);
  useEffect(() => { listPhotos().then(setPhotos, () => setPhotos([])); }, []);
  const urls = useMemo(() => new Map((photos ?? []).map((p) => [p.id, URL.createObjectURL(p.blob)])), [photos]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const n = photos?.length ?? 0, shot = open === null ? undefined : photos?.[open];
  const step = (d: number) => setOpen((i) => (i === null || !n ? null : (i + d + n) % n));
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (full) return;
      if (e.code === "Escape") { if (open === null) onClose(); else setOpen(null); }
      if (e.code === "ArrowLeft") step(-1);
      if (e.code === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });
  const remove = (id: number) => deletePhoto(id).then(() => {
    const next = (photos ?? []).filter((p) => p.id !== id);
    setPhotos(next);
    setOpen((i) => (i === null || !next.length ? null : Math.min(i, next.length - 1)));
  });
  return (
    <div className="albums absolute inset-0 z-50 flex flex-col bg-black p-6 text-xs tracking-[0.2em] text-neutral-300" onClick={(e) => e.stopPropagation()}>
      <div className="flex justify-between pb-4"><span>PICTURES ({n})</span><button className="lm-btn" onClick={shot ? () => setOpen(null) : onClose}>{shot ? "BACK" : "CLOSE"}</button></div>
      {shot ? (
        <>
          <img src={urls.get(shot.id)} alt={shot.level} title="View full screen" className="min-h-0 flex-1 cursor-zoom-in object-contain" onClick={() => setFull(true)} />
          {full && <PhotoViewer src={urls.get(shot.id)!} alt={shot.level} onClose={() => setFull(false)} />}
          <div className="pt-3 text-center text-neutral-500">{shot.level} · {new Date(shot.id).toLocaleString()} · {open! + 1}/{n}</div>
          <div className="flex justify-center gap-3 pt-3">
            <button className="lm-btn" onClick={() => step(-1)}>PREV</button>
            <a className="lm-btn" href={urls.get(shot.id)} download={`backrooms-${shot.id}.jpg`}>DOWNLOAD</a>
            <button className="lm-btn" onClick={() => remove(shot.id)}>DELETE</button>
            <button className="lm-btn" onClick={() => step(1)}>NEXT</button>
          </div>
        </>
      ) : (
        <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto md:grid-cols-4">
          {photos?.map((p, i) => <button key={p.id} onClick={() => setOpen(i)}><img src={urls.get(p.id)} alt={p.level} className="aspect-video w-full object-cover opacity-80 hover:opacity-100" /></button>)}
          {photos && !n && <p className="col-span-full text-neutral-500">No photos yet. {isMobile() ? "Tap PHOTO" : "Press P"} while playing.</p>}
        </div>
      )}
    </div>
  );
}
