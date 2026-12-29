import { useEffect, useState } from "react";
import { ACTIONS, capture, keyFor, rebind, resetKeys } from "../shared/player/keys";

const label = (c: string) => c.replace(/^Key|^Digit/, "").replace(/(Left|Right)$/, " $1").replace("Arrow", "Arrow ");

export default function Controls({ onClose }: { onClose: () => void }) {
  const [waiting, setWaiting] = useState<string | null>(null);
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!waiting) return;
    capture((code) => { if (code !== "Escape") rebind(waiting, code); setWaiting(null); });
    return () => capture(null);
  }, [waiting]);
  return (
    <div className="controls-screen absolute inset-0 z-50 flex flex-col items-center overflow-y-auto bg-black/95 px-6 py-10 text-neutral-200">
      <h2 className="text-lg tracking-[0.35em]">CONTROLS</h2>
      <p className="mt-2 text-[11px] text-neutral-400">Click a key, then press the new one. Esc cancels. Number keys are fixed.</p>
      <div className="mt-6 w-72">
        {ACTIONS.map(([name, def]) => (
          <div key={def} className="flex items-center justify-between border-b border-neutral-800 py-2 text-xs">
            <span>{name}</span>
            <button className="min-w-24 border border-neutral-600 px-2 py-1" onClick={(e) => { e.currentTarget.blur(); setWaiting(def); }}>{waiting === def ? "press a key…" : label(keyFor(def))}</button>
          </div>
        ))}
      </div>
      <button className="mt-6 w-56 border border-neutral-700 py-2 text-xs tracking-[0.3em]" onClick={() => { resetKeys(); setWaiting(null); redraw((n) => n + 1); }}>RESET TO DEFAULT</button>
      <button className="mt-3 w-56 border border-neutral-500 py-2 text-xs tracking-[0.3em]" onClick={onClose}>BACK</button>
    </div>
  );
}
