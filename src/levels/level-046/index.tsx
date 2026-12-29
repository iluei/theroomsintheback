import { useEffect, useRef, useState } from "react";
import { Engine } from "./game/engine";
import type { HudState } from "./game/core";
import { seedFromString } from "./game/core";
import { Hud } from "../../ui/hud";
import { LoadingScreen } from "../../ui/loading";
import { DevPanel } from "../../ui/DevPanel";
import LevelMenu from "../../ui/LevelMenu";
import type { LevelProps } from "../types";

export default function Level46({ seedText, run, onTravel, menu, onLoaded }: LevelProps) {
  const host = useRef<HTMLDivElement>(null);
  const eng = useRef<Engine | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [locked, setLocked] = useState(false);
  const [ready, setReady] = useState(false);
  const [pct, setPct] = useState(0);
  useEffect(() => { if (ready) onLoaded(); }, [ready]);
  useEffect(() => {
    if (!host.current) return;
    let cancelled = false, e: Engine | null = null;
    setReady(false); setPct(0);
    const timer = setTimeout(() => {
      if (cancelled || !host.current) return;
      e = new Engine(host.current, seedFromString(seedText + "-46"), { onHud: setHud, onLock: setLocked, onExit: (to) => onTravel(to) });
      eng.current = e;
      e.devMode = false;
      void e.load(setPct).then(() => { if (!cancelled) setReady(true); });
    }, 60);
    return () => { cancelled = true; clearTimeout(timer); e?.dispose(); eng.current = null; };
  }, [run, seedText]);
  return (
    <>
      <div ref={host} className="absolute inset-0" />
      {!ready ? <LoadingScreen pct={pct} />
        : locked && hud ? <Hud level="l46" msg={hud.msg} prompt={hud.prompt} stamina={hud.stamina} sanity={hud.sanity} torch={hud.torch} items={hud.items} />
        : <LevelMenu level="l46" onEnter={() => eng.current?.lock()} {...menu} />}
      {locked && hud && hud.dev && (
        <DevPanel keys={"1 Ruin · 2 Temple · 3 Base\n4 Oasis · 5 Mirror · 6 Low-g field\n7 Dawn · 8 Day · 9 Night\n0 Sandstorm on / off"} extra={hud.status} />
      )}
    </>
  );
}
