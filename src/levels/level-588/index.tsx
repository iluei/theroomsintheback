import { LoadingScreen } from "../../ui/loading";
import { DevPanel } from "../../ui/DevPanel";
import { Hud } from "../../ui/hud";
import { useCallback, useEffect, useRef, useState } from "react";
import { Engine } from "./game/engine";
import type { HudState } from "./game/engine";
import LevelMenu from "../../ui/LevelMenu";
import type { LevelProps } from "../types";
import { seedFromString } from "../level-001/game/core";

const FONT = "var(--f-game)";
const params = new URLSearchParams(typeof location !== "undefined" ? location.search : "");

export default function Level588({ seedText, run, onTravel, menu, onLoaded }: LevelProps) {
  const box = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const [locked, setLocked] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => { if (ready) onLoaded(); }, [ready]);
  const [pct, setPct] = useState(0);
  const [hud, setHud] = useState<HudState | null>(null);
  const fast = params.has("fast");
  const exitRef = useRef(onTravel);
  exitRef.current = onTravel;

  useEffect(() => {
    if (!box.current) return;
    const s = Number(params.get("seed")) || seedFromString(seedText + "-588#" + run);
    let cancelled = false, e: Engine | null = null;
    setReady(false); setPct(0);
    const timer = setTimeout(() => {
      if (cancelled || !box.current) return;
      e = new Engine(box.current, s, {
      onHud: setHud,
      onExit: (to) => exitRef.current(Number(to.slice(1))),
      onDeath: () => undefined,
      onLock: setLocked,
    }, { fast, manual: params.has("manual"), debug: params.has("debug"), shadowSize: params.get("shadow") ? Number(params.get("shadow")) : undefined, pixelRatio: params.get("pr") ? Number(params.get("pr")) : undefined });
      engine.current = e;
      void e.load(setPct).then(() => { if (!cancelled) setReady(true); });
    }, 60);
    return () => { cancelled = true; clearTimeout(timer); e?.dispose(); engine.current = null; };
  }, [fast]);

  const enter = useCallback(() => { engine.current?.lock(); }, []);
  const playing = locked || fast;
  const san = hud ? hud.sanity : 100;

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", fontFamily: FONT, color: "#bdbdbd", overflow: "hidden" }}>
      <div ref={box} style={{ position: "absolute", inset: 0 }} />
      {playing && hud && (
        <>
          <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, rgba(30,10,40,${0.28 + (100 - san) * 0.004}) 100%)` }} />
          <Hud level="l588" msg={hud.msg} prompt={hud.prompt} stamina={hud.stamina} torch={hud.torch} items={hud.items} />
          {hud.dev.on && (
            <DevPanel keys={hud.dev.lines.join("\n")} sector={hud.sector} />
          )}
        </>
      )}
      {!ready ? <LoadingScreen pct={pct} /> : !playing && <LevelMenu level="l588" onEnter={enter} {...menu} />}
    </div>
  );
}
