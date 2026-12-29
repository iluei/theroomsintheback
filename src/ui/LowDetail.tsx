import { useEffect, useState } from "react";
import { isLow, lowThisLevel, setLow } from "../shared/system/quality";

export function DetailButton({ className }: { className?: string }) {
  const [low, set] = useState(isLow);
  useEffect(() => { const f = () => set(isLow()); addEventListener("detail", f); return () => removeEventListener("detail", f); }, []);
  return <button className={className} onClick={(e) => { e.stopPropagation(); setLow(!low); }}>DETAIL: {low ? "LOW" : "HIGH"}</button>;
}

const asked = new Set<string>();
export function LowFpsPrompt({ level }: { level: string }) {
  const [open, setOpen] = useState(false), [always, setAlways] = useState(false);
  useEffect(() => {
    lowThisLevel(false); setOpen(false);
    let raf = 0, from = 0, frames = 0, bad = 0;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (!document.pointerLockElement || document.hidden || isLow() || asked.has(level)) { from = 0; bad = 0; return; }
      if (!from) { from = t; frames = 0; return; }
      frames++;
      if (t - from < 1000) return;
      bad = (frames * 1000) / (t - from) < 20 ? bad + 1 : 0; from = t; frames = 0;
      if (bad >= 5) { asked.add(level); setOpen(true); document.exitPointerLock?.(); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [level]);
  if (!open) return null;
  const answer = (yes: boolean) => { if (yes) always ? setLow(true) : lowThisLevel(true); setOpen(false); };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80" onClick={(e) => e.stopPropagation()}>
      <div className="border border-neutral-500 bg-black px-6 py-4 text-center text-sm">
        <p>You have a low FPS, enable low detail?</p>
        <div className="my-3 flex justify-center gap-4">
          <button className="border border-neutral-400 px-6 py-2" onClick={() => answer(true)}>YES</button>
          <button className="border border-neutral-600 px-6 py-2" onClick={() => answer(false)}>NO</button>
        </div>
        <label className="text-xs"><input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} /> Always turn low detail on</label>
      </div>
    </div>
  );
}
