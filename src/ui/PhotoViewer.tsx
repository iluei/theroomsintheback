// Full screen picture viewer: wheel or pinch to zoom, drag to move, double click to toggle, Esc to close.
import { useEffect, useRef, useState } from "react";
import "./photo-viewer.css";

const MAX = 10;

export default function PhotoViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [view, setView] = useState({ z: 1, x: 0, y: 0 });

  const zoom = (factor: number, cx?: number, cy?: number) => {
    const r = stage.current!.getBoundingClientRect();
    const px = cx === undefined ? 0 : cx - r.left - r.width / 2, py = cy === undefined ? 0 : cy - r.top - r.height / 2;
    setView((v) => {
      const z = Math.min(MAX, Math.max(1, v.z * factor)), k = z / v.z;
      return z === 1 ? { z, x: 0, y: 0 } : { z, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  };
  const pan = (dx: number, dy: number) => setView((v) => {
    if (v.z === 1) return v;
    const r = stage.current!.getBoundingClientRect(), mx = (r.width * (v.z - 1)) / 2, my = (r.height * (v.z - 1)) / 2;
    return { z: v.z, x: Math.min(mx, Math.max(-mx, v.x + dx)), y: Math.min(my, Math.max(-my, v.y + dy)) };
  });
  const reset = () => setView({ z: 1, x: 0, y: 0 });

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === "Escape") onClose();
      else if (e.key === "+" || e.key === "=") zoom(1.4);
      else if (e.key === "-") zoom(1 / 1.4);
      else if (e.key === "0") reset();
      else return;
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", key, true);
    const el = stage.current!;
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { window.removeEventListener("keydown", key, true); el.removeEventListener("wheel", wheel); };
  });

  const move = (e: React.PointerEvent) => {
    const map = pointers.current, was = map.get(e.pointerId);
    if (!was) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...map].find(([id]) => id !== e.pointerId)?.[1];
    map.set(e.pointerId, now);
    if (!other) return pan(now.x - was.x, now.y - was.y);
    const before = Math.hypot(was.x - other.x, was.y - other.y);
    if (before > 0) zoom(Math.hypot(now.x - other.x, now.y - other.y) / before, (now.x + other.x) / 2, (now.y + other.y) / 2);
  };
  const up = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); };

  return (
    <div className="viewer" role="dialog" aria-label={alt} onClick={(e) => e.stopPropagation()}>
      <div
        ref={stage}
        className={view.z > 1 ? "viewer-stage moving" : "viewer-stage"}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onDoubleClick={(e) => (view.z > 1 ? reset() : zoom(3, e.clientX, e.clientY))}
      >
        <img src={src} alt={alt} draggable={false} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }} />
      </div>
      <div className="viewer-bar">
        <button type="button" onClick={() => zoom(1 / 1.4)} aria-label="Zoom out">−</button>
        <button type="button" onClick={reset}>{Math.round(view.z * 100)}%</button>
        <button type="button" onClick={() => zoom(1.4)} aria-label="Zoom in">+</button>
        <button type="button" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
