import { useEffect, useRef, useState } from "react";
import { DevPanel } from "../../ui/DevPanel";
import { Engine } from "./game/engine";
import type { HudState } from "./game/engine";
import { seedFromString } from "./game/core";
import { Hud, Screen } from "../../ui/hud";
import { LoadingScreen } from "../../ui/loading";
import LevelMenu from "../../ui/LevelMenu";
import type { LevelProps } from "../types";

const EMPTY: HudState = { stamina: 100, sanity: 100, items: [], msg: "", prompt: "", torch: false, charge: 1, corr: false, flick: false, fps: 0, sector: "", pos: "", dev: false };
const params = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
const FAST = params.get("fast") === "1";
const START = params.get("pos") ? (params.get("pos")!.split(",").map(Number) as [number, number, number]) : null;

declare global { interface Window { __L1?: ReturnType<Engine["debug"]>; __ENGINE?: Engine } }

export default function Level1({ seedText, run, menu, onTravel, onLoaded }: LevelProps) {
  const mount = useRef<HTMLDivElement>(null);
  const eng = useRef<Engine | null>(null);
  const [hud, setHud] = useState<HudState>(EMPTY);
  const [locked, setLocked] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => { if (ready) onLoaded(); }, [ready]);
  const [pct, setPct] = useState(0);
  const [dead, setDead] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLocked(false); setHud(EMPTY); setReady(false); setDead(false); setPct(0);
    const t = setTimeout(() => {
      if (cancelled || !mount.current) return;
      const n = run + tries;
      const e = new Engine(mount.current, seedFromString(seedText + (n ? "#" + n : "")), {
        onHud: setHud, onLevel2: () => onTravel(2), onDeath: () => setDead(true), onLock: setLocked,
      }, { fast: FAST, start: START });
      eng.current = e;
      e.devMode = false;
      window.__L1 = e.debug(); window.__ENGINE = e;
      void e.load(setPct).then(() => { if (!cancelled) setReady(true); });
    }, 60);
    return () => { cancelled = true; clearTimeout(t); eng.current?.dispose(); eng.current = null; };
  }, [tries]);

  const showCover = ready && !locked && !dead && !FAST;
  const sanityVig = Math.min(0.85, Math.max(0, (70 - hud.sanity) / 70) * 0.8);
  return (
    <>
      <div ref={mount} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 52%, rgba(0,0,0,${0.38 + sanityVig}) 100%)` }} />
      {ready && !showCover && !dead && <Hud level="l1" msg={hud.msg} prompt={hud.prompt} stamina={hud.stamina / 100} sanity={hud.sanity / 100} torch={hud.charge} items={hud.items} />}
      {hud.dev && !showCover && <DevPanel keys={"1-6 Sectors · 7 Base Alpha · 8 Gate alarm\n9 Flickering · 0 Expedition"} sector={hud.sector} />}
      {!ready && <LoadingScreen pct={pct} />}
      {showCover && <LevelMenu level="l1" onEnter={() => eng.current?.lock()} {...menu} />}
      {dead && <Screen title="YOU WERE FOUND" hint="Click to wake up" onClick={() => setTries((v) => v + 1)} />}
    </>
  );
}
