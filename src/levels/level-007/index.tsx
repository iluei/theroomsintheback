import { useEffect, useRef, useState } from "react";
import { LoadingScreen } from "../../ui/loading";
import { DevPanel } from "../../ui/DevPanel";
import { Hud, Screen } from "../../ui/hud";
import LevelMenu from "../../ui/LevelMenu";
import type { LevelProps } from "../types";
import { seedFromString } from "./game/core";
import { Engine } from "./game/engine";
import type { HudState } from "./game/core";

export default function Level7({ seedText, run: entry, onTravel, menu, onLoaded }: LevelProps) {
  const host = useRef<HTMLDivElement>(null), eng = useRef<any>(null);
  const [hud, setHud] = useState<HudState | null>(null), [locked, setLocked] = useState(false), [ready, setReady] = useState(false), [pct, setPct] = useState(0);
  const [why, setWhy] = useState(""), [again, setAgain] = useState(0);
  useEffect(() => { if (ready) onLoaded(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let cancelled = false, e: any = null;
    setReady(false); setPct(0); setLocked(false); setWhy("");
    const timer = setTimeout(() => {
      if (cancelled || !host.current) return;
      e = new Engine(host.current, seedFromString(seedText + "-7#" + entry), {
        onHud: setHud, onLock: setLocked, onExit: (to: number) => { document.exitPointerLock?.(); onTravel(to); },
        onDeath: (w: string) => { document.exitPointerLock?.(); setWhy(w); },
      });
      eng.current = e; e.devMode = false;
      void e.load(setPct).then(() => { if (!cancelled) setReady(true); });
    }, 60);
    return () => { cancelled = true; clearTimeout(timer); e?.dispose(); eng.current = null; };
  }, [entry, seedText, again]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div ref={host} className="absolute inset-0 bg-black" />
      {!ready ? <LoadingScreen pct={pct} />
        : why ? <Screen title="YOU DID NOT COME BACK" sub={why} hint="Click to wake in the room" onClick={() => setAgain((n) => n + 1)} />
        : locked && hud ? <Hud level="l7" msg={hud.msg} prompt={hud.prompt} stamina={hud.stamina} sanity={hud.sanity} torch={hud.torch} items={hud.items}
            water={{ depth: hud.depth, zone: hud.zone, breath: hud.breath, timer: hud.timer, warn: hud.warn, banner: hud.banner }} />
        : <LevelMenu level="l7" onEnter={() => eng.current?.lock()} {...menu} />}
      {locked && hud && hud.dev && <DevPanel keys={"1 Room · 2 Door sea · 3-9 Islands\n0 Level 9 door · - Level 8 cave\n[ ] Depth 100 m · X X-ray"} />}
    </>
  );
}
