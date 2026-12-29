import { useEffect, useRef, useState } from "react";
import { Engine, type HudState } from "./game/engine";
import { seedFromText } from "./game/core";
import { LoadingScreen } from "../../ui/loading";
import { DevPanel } from "../../ui/DevPanel";
import { Hud } from "../../ui/hud";
import LevelMenu from "../../ui/LevelMenu";
import type { LevelProps } from "../types";

export default function Level6({ seedText, run: entry, from, onTravel, menu, onLoaded }: LevelProps) {
  const host = useRef<HTMLDivElement>(null);
  const eng = useRef<Engine | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [locked, setLocked] = useState(false);
  const [ready, setReady] = useState(false);
  const [pct, setPct] = useState(0);
  useEffect(() => {
    document.documentElement.classList.add("touch-hands");
    return () => document.documentElement.classList.remove("touch-hands");
  }, []);
  useEffect(() => { if (ready) onLoaded(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!host.current) return;
    let cancelled = false, e: Engine | null = null;
    setReady(false); setPct(0); setLocked(false);
    const test = new URLSearchParams(window.location.search).get("maze") === "test";
    const timer = setTimeout(() => {
      if (cancelled || !host.current) return;
      e = new Engine(host.current, seedFromText(seedText), { onHud: setHud, onLock: setLocked, onExit: (to) => onTravel(to) }, { test, from });
      eng.current = e; e.devMode = false;
      void e.load(setPct).then(() => { if (!cancelled) setReady(true); });
    }, 60);
    return () => { cancelled = true; clearTimeout(timer); e?.dispose(); eng.current = null; };
  }, [entry, seedText]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div ref={host} className="absolute inset-0 bg-black" />
      {!ready ? <LoadingScreen pct={pct} />
        : locked && hud ? <Hud level="l6" msg={hud.msg} prompt={hud.prompt} stamina={hud.stamina} sanity={hud.sanity} torch={hud.torch} items={hud.items} />
        : <LevelMenu level="l6" onEnter={() => eng.current?.lock()} {...menu} />}
      {locked && hud && hud.dev && <DevPanel keys={"1 Stairwell · 2 Cold door · 3 Quiet room\n4 Running footsteps · 5 Spawn\nY switch result · H steps · J mimic · K hallucination"} extra={hud.devText} />}
    </>
  );
}
