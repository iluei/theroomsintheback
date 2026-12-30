import { useEffect, useRef, useState } from "react";
import { DevPanel } from "../../ui/DevPanel";
import { Engine } from "./game/engine";
import type { HudInfo } from "./game/engine";
import { seedFromString } from "../level-001/game/core";
import { Hud } from "../../ui/hud";
import { LoadingScreen } from "../../ui/loading";
import LevelMenu from "../../ui/LevelMenu";
import type { LevelProps } from "../types";

export default function Level0({ seedText, run, menu, onTravel, onLoaded }: LevelProps) {
  const mount = useRef<HTMLDivElement>(null);
  const eng = useRef<Engine | null>(null);
  const [hud, setHud] = useState<HudInfo | null>(null);
  const [loading, setLoading] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => { if (ready) onLoaded(); }, [ready]);
  const [dev, setDev] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const k = (ev: KeyboardEvent) => {
      if (ev.code === "Backquote") setDev((d) => !d);
      else if (dev && /^Digit[1-3]$/.test(ev.code)) eng.current?.devGoto(Number(ev.code.slice(5)));
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [ready, dev]);

  useEffect(() => {
    if (!mount.current) return;
    let cancelled = false;
    setReady(false); setHud(null); setLoading(0);
    const e = new Engine(mount.current, seedFromString(seedText + "-0#" + run), {
      onHud: setHud, onLoadProgress: setLoading, onExit: () => onTravel(1),
    });
    eng.current = e;
    (window as unknown as { __e0?: Engine }).__e0 = e;
    e.startAudio();
    void e.init().then(() => { if (!cancelled) { e.start(); setReady(true); } });
    return () => { cancelled = true; e.dispose(); };
  }, []);

  return (
    <>
      <div ref={mount} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 52%, rgba(0,0,0,0.38) 100%)" }} />
      {!ready && <LoadingScreen pct={loading} />}
      {ready && hud && (
        <>
          <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: hud.fade }} />
          <div className="pointer-events-none absolute inset-0 bg-[#e9e6b8]" style={{ opacity: hud.fadeWhite }} />
          {hud.locked && <div className="pointer-events-none absolute left-1/2 top-1/2 h-[3px] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/40" />}
          {dev && hud.locked && (
            <DevPanel keys={"1 Blackout zone · 2 Red room · 3 Exit · 4 Furniture · 5 Arches · 6 Manila Room"} sector={hud.zone} />
          )}
          {hud.locked ? <Hud level="l0" msg={hud.message} stamina={hud.stamina} torch={hud.torch} /> : <LevelMenu level="l0" onEnter={() => eng.current?.lock()} {...menu} />}
        </>
      )}
    </>
  );
}
