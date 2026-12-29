import { useEffect, useState } from "react";
import { devCamera } from "../shared/system/dev-camera";

/** the one dev-mode overlay: the same layout in every level. A level supplies only its keys, sector and any extra state */
export function DevPanel({ keys, sector, extra, id, code }: { keys: string; sector?: string; extra?: string; id?: string; code?: (line: string) => string }) {
  const [live, setLive] = useState({ x: 0, y: 0, z: 0, fps: 0 });
  useEffect(() => {
    let frames = 0, since = performance.now(), raf = 0;
    const tick = (now: number) => {
      frames++;
      if (now - since >= 250) {
        const p = devCamera?.position;
        setLive({ x: p?.x ?? 0, y: p?.y ?? 0, z: p?.z ?? 0, fps: Math.round((frames * 1000) / (now - since)) });
        frames = 0; since = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const text = ["----- Dev Mode -----", "Toggle: ` · Teleport: number keys", "----- Keys -----", ...keys.split("\n"), "----- Position -----",
    ...(sector ? [`Sector: ${sector}`] : []), `X ${live.x.toFixed(1)} · Y ${live.y.toFixed(1)} · Z ${live.z.toFixed(1)}`, `FPS ${live.fps}`, ...(extra ? [extra] : [])];
  return (
    <div id={id} className="pointer-events-none absolute right-2 top-2 z-10 min-h-[250px] w-[350px] whitespace-pre-line break-all px-2 py-1 text-[11px] leading-[15px] text-white"
      style={{ background: "rgba(35,35,35,0.62)", fontFamily: "var(--f-game)", textShadow: "1px 1px 0 #000" }}>
      {(code ? text.map(code) : text).join("\n")}
    </div>
  );
}
