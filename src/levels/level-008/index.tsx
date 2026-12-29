import { useEffect, useRef, useState } from "react";
import { Engine, type HudState } from "./game/engine";
import { seedFromString } from "./game/core";
import { Hud, Screen } from "../../ui/hud";
import { LoadingScreen } from "../../ui/loading";
import { DevPanel } from "../../ui/DevPanel";
import LevelMenu from "../../ui/LevelMenu";
import type { LevelProps } from "../types";

export default function Level8({ run, onTravel, menu, onLoaded }: LevelProps) {
  const host = useRef<HTMLDivElement>(null);
  const eng = useRef<Engine | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [locked, setLocked] = useState(false);
  const [ready, setReady] = useState(false);
  const [pct, setPct] = useState(0);
  useEffect(() => { if (ready) onLoaded(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!host.current) return;
    let cancelled = false, e: Engine | null = null;
    setReady(false); setPct(0); setHud(null);
    const timer = setTimeout(() => {
      if (cancelled || !host.current) return;
      e = new Engine(host.current, seedFromString("level8-permanent") , { onHud: setHud, onLock: setLocked, onExit: (to) => onTravel(to) });
      eng.current = e;
      (window as unknown as { __l8?: Engine }).__l8 = e;
      void e.load(setPct).then(() => { if (!cancelled) setReady(true); });
    }, 60);
    return () => { cancelled = true; clearTimeout(timer); e?.dispose(); eng.current = null; delete (window as unknown as { __l8?: Engine }).__l8; };
  }, [run]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div ref={host} className="absolute inset-0" />
      {!ready ? <LoadingScreen pct={pct} />
        : hud?.dead ? <Screen title="You black out" sub={hud.dead} hint="Click to wake at the last camp" onClick={() => { eng.current?.wake(); eng.current?.lock(); }} />
        : locked && hud ? <Hud level="l8" msg={hud.msg} prompt={hud.prompt} stamina={hud.stamina} sanity={hud.sanity} torch={hud.torch} items={hud.items} water={hud.water} />
        : <LevelMenu level="l8" onEnter={() => eng.current?.lock()} {...menu} />}
      {locked && hud && hud.dev && (
        <DevPanel keys={"1 Entrance · 2 Phreatic tube · 3 Vadose\n4 Breakdown · 5 Hyperspace Lane\n6 Rottnest · 7 New Movile · 8 Handyland\n9 Hive · 0 Hollow Nest · - Exit to 9\n[ ] pick side cave · G go\n= Summon wrangler · T focus (noclip)"} sector={hud.sector} extra={hud.status} />
      )}
    </>
  );
}
