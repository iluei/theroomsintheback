import { useEffect, useRef, useState } from "react";
import { Engine, type HudState } from "./game/engine";
import { seedFromString } from "./game/core";
import { LoadingScreen } from "../../ui/loading";
import { DevPanel } from "../../ui/DevPanel";
import { Hud } from "../../ui/hud";
import LevelMenu from "../../ui/LevelMenu";
import type { LevelProps } from "../types";

export default function Level37({ seedText, run: entry, onTravel, menu, onLoaded }: LevelProps) {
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
      e = new Engine(host.current, seedFromString(seedText + "-37#" + entry), { onHud: setHud, onLock: setLocked, onExit: onTravel });
      eng.current = e;
      e.devMode = false;
      void e.load(setPct).then(() => { if (!cancelled) setReady(true); });
    }, 60);
    return () => { cancelled = true; clearTimeout(timer); e?.dispose(); eng.current = null; };
  }, [seedText, entry]);
  return (
    <>
      <div ref={host} className="absolute inset-0" />
      {ready && hud && hud.fade > 0 && <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: hud.fade }} />}
      {!ready ? <LoadingScreen pct={pct} />
        : locked && hud ? <Hud level="l37" msg={hud.msg} prompt={hud.prompt} stamina={hud.stamina} sanity={hud.sanity} torch={hud.torch < 0 ? undefined : hud.torch} items={hud.items}
            water={{ zone: "", depth: "", timer: "", banner: "", warn: "", breath: hud.breath }} />
        : <LevelMenu level="l37" onEnter={() => eng.current?.lock()} {...menu} />}
      {locked && hud?.dev && <DevPanel keys={"[ ] pick room · G jump\n1–4 exits · H hall\nN noclip"} extra={hud.devLines.split("\n").slice(2).join("\n")} />}
    </>
  );
}
