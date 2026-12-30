import { useEffect, useRef, useState } from "react";
import { Engine } from "./game/engine";
import { seedFromString, type HudState } from "./game/core";
import { Hud, Screen } from "../../ui/hud";
import { LoadingScreen } from "../../ui/loading";
import { DevPanel } from "../../ui/DevPanel";
import LevelMenu from "../../ui/LevelMenu";
import type { LevelProps } from "../types";

export default function Level9({ seedText, run, from, onTravel, menu, onLoaded }: LevelProps) {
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
    setReady(false); setPct(0); setHud(null); setLocked(false);
    const timer = setTimeout(() => {
      if (cancelled || !host.current) return;
      e = new Engine(host.current, seedFromString(`${seedText}-9-${run}`), { onHud: setHud, onLock: setLocked, onExit: (to) => onTravel(to) }, from);
      e.devMode = !!menu.onJump;
      eng.current = e;
      void e.load(setPct).then(() => { if (!cancelled) setReady(true); });
    }, 60);
    return () => { cancelled = true; clearTimeout(timer); e?.dispose(); eng.current = null; };
  }, [run, seedText]);
  const [title, cause] = hud?.dead ? hud.dead.split("|") : ["", ""];
  return (
    <>
      <div ref={host} className="absolute inset-0" />
      {!ready ? <LoadingScreen pct={pct} />
        : hud?.dead ? <Screen title={title} sub={cause} hint="Click to wake on the teal lane again" onClick={() => { eng.current?.respawn(); eng.current?.lock(); }} />
        : locked && hud ? <Hud level="l9" msg={hud.msg} prompt={hud.prompt} stamina={hud.stamina} sanity={hud.sanity} torch={hud.torch} items={hud.items} />
        : <LevelMenu level="l9" onEnter={() => eng.current?.lock()} {...menu} />}
      {locked && hud && hud.dev && (
        <DevPanel keys={"1 Teal lane · 2 Amber fog · 3 Woods\n4 Mist · 5 Playground · 6 Pylons\n7 Field walkway · 8 Lone house\n9 Clipped houses · 0 Mangled on / off\nO Mangled grab · U Clear"} extra={hud.status} />
      )}
    </>
  );
}
