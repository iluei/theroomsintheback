import { useEffect, useRef, useState } from "react";
import { Engine, type HudState } from "./game/engine";
import { seedFromString } from "./game/core";
import { Hud, Screen } from "../../ui/hud";
import { LoadingScreen } from "../../ui/loading";
import { DevPanel } from "../../ui/DevPanel";
import LevelMenu from "../../ui/LevelMenu";
import type { LevelProps } from "../types";

export default function Level16({ seedText, run: entry, onTravel, menu, onLoaded }: LevelProps) {
  const host = useRef<HTMLDivElement>(null);
  const eng = useRef<Engine | null>(null);
  const exitRef = useRef(onTravel);
  exitRef.current = onTravel;
  const loadedRef = useRef(onLoaded);
  loadedRef.current = onLoaded;
  const [hud, setHud] = useState<HudState | null>(null);
  const [locked, setLocked] = useState(false);
  const [ready, setReady] = useState(false);
  const [pct, setPct] = useState(0);
  const [end, setEnd] = useState<"" | "dead">("");
  const [run, setRun] = useState(0);
  useEffect(() => { if (ready) loadedRef.current(); }, [ready]);
  useEffect(() => {
    if (!host.current) return;
    let cancelled = false, e: Engine | null = null;
    setReady(false); setPct(0);
    const timer = setTimeout(() => {
      if (cancelled || !host.current) return;
      e = new Engine(host.current, seedFromString(seedText + "-16#" + entry), {
        onHud: setHud, onLock: setLocked, onExit: (to) => exitRef.current(to),
        onDeath: () => { document.exitPointerLock?.(); setEnd("dead"); },
      }, { debug: new URLSearchParams(location.search).has("debug") });
      eng.current = e; e.devMode = false;
      void e.load(setPct).then(() => { if (!cancelled) setReady(true); });
    }, 60);
    return () => { cancelled = true; clearTimeout(timer); e?.dispose(); eng.current = null; };
  }, [run, seedText, entry]);
  const again = () => { document.exitPointerLock?.(); setEnd(""); setLocked(false); setRun((r) => r + 1); };
  const meter = (label: string, v: number, color: string) => (
    <div style={{ marginTop: 4 }}>
      <div style={{ height: 2, background: "rgba(255,255,255,0.1)" }}>
        <div style={{ height: 2, width: `${Math.max(0, Math.min(1, v)) * 100}%`, background: color }} />
      </div>
      <div style={{ fontSize: 9, letterSpacing: "0.2em", color: "rgba(235,235,235,0.5)", marginTop: 2, textTransform: "uppercase" }}>{label}</div>
    </div>
  );
  return (
    <>
      <div ref={host} className="absolute inset-0" />
      {!ready ? <LoadingScreen pct={pct} />
        : end === "dead" ? <Screen title="THE COLD KEPT YOU" hint="Click to wake up" onClick={again} />
        : locked && hud ? (
          <>
            <Hud level="l16" msg={hud.msg} prompt={hud.prompt || (hud.progress > 0.02 ? "stand still on the sand" : "")} stamina={hud.stamina} sanity={hud.sanity} items={hud.items} />
            <div className="pointer-events-none absolute bottom-10 left-1/2 w-[150px] -translate-x-1/2">
              {hud.cold > 0.02 && meter("cold", hud.cold, "#9fdcff")}
              {hud.health < 0.99 && meter("health", hud.health, "#d99a9a")}
            </div>
            {hud.fade > 0.01 && <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: Math.min(1, hud.fade) }} />}
          </>
        )
        : <LevelMenu level="l16" onEnter={() => eng.current?.lock()} {...menu} />}
      {locked && hud && hud.dev && (
        <DevPanel keys={"1 Spawn · 2 Ridge · 3 Forest\n4 Tree · 5 Shift · 6 Flip\n7 Exit · 8 Water · 9 Guides\n0 Clock · G Shift now · K Cold"} sector={hud.sector} />
      )}
    </>
  );
}
