import { useEffect, useRef, useState } from "react";
import { Engine } from "./game/engine";
import type { HudState } from "./game/core";
import { seedFromString } from "../level-001/game/core";
import { LoadingScreen } from "../../ui/loading";
import { DevPanel } from "../../ui/DevPanel";

/** this level shows its dev text as base64, and game/illusions.ts freezes the panel into the world (found by its id) */
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
import { Hud } from "../../ui/hud";
import LevelMenu from "../../ui/LevelMenu";
import type { LevelProps } from "../types";

export default function Level404({ seedText, run: entry, menu, onLoaded, onEnding }: LevelProps) {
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
      e = new Engine(host.current, seedFromString(seedText + "-404#" + entry), { onHud: setHud, onLock: setLocked, onEnding: () => onEnding("paradise") });
      eng.current = e; e.devMode = false;
      void e.load(setPct).then(() => { if (!cancelled) setReady(true); });
    }, 60);
    return () => { cancelled = true; clearTimeout(timer); e?.dispose(); eng.current = null; };
  }, [entry]);
  return (
    <>
      <div ref={host} className="absolute inset-0" />
      {!ready ? <LoadingScreen pct={pct} />
        : locked && hud ? <Hud level="l404" msg={hud.msg} prompt={hud.prompt} stamina={hud.stamina} sanity={hud.sanity} items={hud.items} />
        : <LevelMenu level="l404" onEnter={() => eng.current?.lock()} {...menu} />}
      {locked && hud && hud.dev && (
        <DevPanel id="devpanel" code={b64} keys={"1 Spawn · 2 Mound · 3 Home\n4 Loading Field · 5 Skybox · 6 The edge\n7 Tower · 8 Twin pillar · 9 Anamorph"} sector={hud.sector} />
      )}
    </>
  );
}
