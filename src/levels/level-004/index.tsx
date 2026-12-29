import { LoadingScreen } from "../../ui/loading";
import { DevPanel } from "../../ui/DevPanel";
import { useEffect, useRef, useState } from "react";
import { Engine } from "./game/engine";
import type { HudState } from "./game/core";
import { Hud, Screen } from "../../ui/hud";
import LevelMenu from "../../ui/LevelMenu";
import type { LevelProps } from "../types";
import { seedFromString } from "../level-001/game/core";

export default function Level4({ seedText, run: entry, from, onTravel, menu, onLoaded }: LevelProps) {
  const host = useRef<HTMLDivElement>(null);
  const eng = useRef<Engine | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [locked, setLocked] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => { if (ready) onLoaded(); }, [ready]);
  const [pct, setPct] = useState(0);
  const [end, setEnd] = useState<"" | "dead">("");
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (!host.current) return;
    let cancelled = false, e: Engine | null = null;
    setReady(false); setPct(0);
    const timer = setTimeout(() => {
      if (cancelled || !host.current) return;
      e = new Engine(host.current, seedFromString(seedText + "-4#" + entry), { onHud: setHud, onLock: setLocked, onExit: (to) => onTravel(Number(to.slice(1))), onDeath: () => { document.exitPointerLock?.(); setEnd("dead"); } }, { entrance: from === 2 ? "l2" : from === 3 ? "l3" : from === 5 ? "l5" : "spawn" });
      eng.current = e;
      e.devMode = false;
      void e.load(setPct).then(() => { if (!cancelled) setReady(true); });
    }, 60);
    return () => { cancelled = true; clearTimeout(timer); e?.dispose(); eng.current = null; };
  }, [run]);
  const again = () => { document.exitPointerLock?.(); setEnd(""); setLocked(false); setRun((r) => r + 1); };
  return (
    <>
      <div ref={host} className="absolute inset-0" />
      {!ready ? <LoadingScreen pct={pct} />
        : end === "dead" ? <Screen title="YOU DID NOT LEAVE" hint="Click to wake up" onClick={again} />
        : locked && hud ? <Hud level="l4" msg={hud.msg} prompt={hud.prompt} stamina={hud.stamina} sanity={hud.sanity} torch={hud.torch} items={hud.items} />
        : <LevelMenu level="l4" onEnter={() => eng.current?.lock()} {...menu} />}
      {locked && hud && hud.dev && (
        <DevPanel keys={"1 Spawn · 2 Cooler · 3 Vending\n4 Blacked-out window · 5 Trap window\n6 Stairwell · 7 Lift · 8 Base Omega\n9 Far room · 0 Amor Incrementum\nR Base Omega break-in (stand in the base)\n- T.B.D. · = Window hall · [ Dark cubicles"} sector={hud.sector} />
      )}
    </>
  );
}
