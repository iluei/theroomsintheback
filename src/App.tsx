import { loadData, saveData } from "./shared/saving/backup";
import Controls from "./ui/ControlsScreen";
import { setFreeplay } from "./shared/player/keys";
import { useEffect, useRef, useState } from "react";
import Archives from "./ui/ArchivesScreen";
import { Screen } from "./ui/hud";
import type { MenuActions } from "./ui/LevelMenu";
import { levelByNumber } from "./levels/registry";
import { VIEWS } from "./levels/views";
import type { LevelId } from "./levels/types";
import Albums from "./ui/AlbumsScreen";
import "./ENDINGS/ending.css";
import TitleScreen from "./ui/TitleScreen";
import { takePhoto } from "./shared/saving/photos";
import { shutterSound } from "./shared/system/shutter";
import { resetZoom } from "./shared/player/zoom";
import { loadFound, saveFound } from "./shared/saving/found";
import { loadSave, resetCarried, writeSave } from "./shared/saving/save";
import { setCarrying } from "./shared/player/inventory";
import { watchCatatonia } from "./shared/saving/catatonia";
import EndingScreen from "./ENDINGS/EndingScreen";
import { ENDINGS, type EndingId } from "./ENDINGS";
import { endRun, eraseRun, runEnded } from "./ENDINGS/record";
import { LowFpsPrompt } from "./ui/LowDetail";
import { Notice, type News } from "./ui/Notice";

const params = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
const SEED_STR = params.get("seed") ?? Math.random().toString(36).slice(2, 10);

export default function App() {
  const [stage, setStage] = useState<"menu" | LevelId>(params.get("pos") ? "l1" : "menu");
  const [run, setRun] = useState(0);
  const [from, setFrom] = useState<number>();
  const [free, setFree] = useState(false);
  useEffect(() => setFreeplay(free), [free]);
  const [revealed, setRevealed] = useState(false);
  const [archive, setArchive] = useState(false);
  const [found, setFound] = useState<string[]>(loadFound);
  const [missing, setMissing] = useState<{ to: number; from: LevelId } | null>(null);
  const [albums, setAlbums] = useState(false);
  const [controls, setControls] = useState(false);
  const [shutter, setShutter] = useState<string | null>(null);
  const [seed, setSeed] = useState(SEED_STR);
  const [loaded, setLoaded] = useState("");
  const [notice, setNotice] = useState<News | null>(null);
  const freeTold = useRef(false);
  const entry = `${stage}-${run}`;
  const [ending, setEnding] = useState<EndingId | null>(null);
  const [dying, setDying] = useState(false);
  const world = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!world.current) return;
    const seen = new ResizeObserver(() => dispatchEvent(new Event("resize")));
    seen.observe(world.current);
    return () => seen.disconnect();
  }, [stage, run, ending, missing]);
  useEffect(() => {
    if (stage === "menu" || stage === "l404" || ending || missing) return;
    return watchCatatonia(() => world.current, () => travel(404));
  }, [stage, run, ending, missing]);
  const finish = (id: EndingId) => { document.exitPointerLock?.(); if (!free) endRun(id); setNotice(null); setEnding(id); };
  useEffect(() => { if (!free && stage !== "menu") writeSave({ level: stage, seed, run, from }); }, [stage, run, free, seed, from]);
  useEffect(() => {
    if (stage === "menu" || loaded !== entry) return;
    const timer = window.setTimeout(() => {
      if (free) {
        if (freeTold.current) return;
        freeTold.current = true;
        setNotice({ title: "Freeplay mode detected", body: "All level files unlocked." });
      } else if (!found.includes(stage)) {
        setFound((all) => { const next = [...all, stage]; saveFound(next); return next; });
        setNotice({ title: "New Database Record!", body: 'New files are waiting in the "MEG Database".' });
      }
    }, 8000);
    return () => clearTimeout(timer);
  }, [loaded, entry, free]);
  useEffect(() => {
    if (free || stage === "menu") return;
    const on = (e: Event) => {
      const id = `post:${(e as CustomEvent<string>).detail}`;
      if (found.includes(id)) return;
      const next = [...found, id];
      saveFound(next); setFound(next);
      setNotice({ title: "Outpost Discovered!", body: 'A new file is waiting in the "MEG Database".' });
    };
    window.addEventListener("outpost", on);
    return () => window.removeEventListener("outpost", on);
  }, [free, stage, found]);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    resetZoom();
    if (stage === "menu") return;
    let timer = 0;
    const key = (e: KeyboardEvent) => {
      if (e.code !== "KeyP" || e.repeat || !document.pointerLockElement) return;
      shutterSound();
      setFlash((n) => n + 1);
      takePhoto(`Level ${stage.slice(1).replace(/^0+(?=\d)/, "")}`, (ok) => {
        setShutter(ok ? "photo saved" : "photo not saved");
        clearTimeout(timer); timer = window.setTimeout(() => setShutter(null), 900);
      });
    };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); clearTimeout(timer); setShutter(null); setFlash(0); };
  }, [stage, run]);
  const [flash, setFlash] = useState(0);
  const jump = (to: LevelId, via?: number) => { setEnding(null); setFrom(via); setStage(to); setRun((r) => r + 1); };
  const toMenu = () => { setEnding(null); setFree(false); setRevealed(false); setNotice(null); setLoaded(""); setStage("menu"); setRun((r) => r + 1); };
  const newGame = () => { setCarrying(true); resetCarried(); setFree(false); setSeed(SEED_STR); jump("l0"); };
  const freeplay = () => { setCarrying(false); freeTold.current = false; setSeed(SEED_STR); setFree(true); setRevealed(true); jump("l0"); };
  const resume = () => {
    if (runEnded()) {
      if (!dying) { setDying(true); window.setTimeout(() => { eraseRun(); setDying(false); }, 2200); }
      return;
    }
    const s = loadSave();
    if (!s || !VIEWS[s.level]) return newGame();
    setCarrying(true); setFree(false); setSeed(s.seed); setFrom(s.from); setStage(s.level); setRun(s.run);
  };
  const saved = stage === "menu" ? loadSave() : null;
  const travel = (to: number) => {
    document.exitPointerLock?.();
    const level = levelByNumber(to);
    if (level) jump(level.id, Number(stage.slice(1))); else setMissing({ to, from: stage as LevelId });
  };
  useEffect(() => {
    const on = (e: Event) => travel((e as CustomEvent<number>).detail);
    window.addEventListener("noclip", on);
    return () => window.removeEventListener("noclip", on);
  });
  const menu: MenuActions = {
    onControls: () => { document.exitPointerLock?.(); setControls(true); },
    onDocs: () => { document.exitPointerLock?.(); setArchive(true); },
    onMainMenu: toMenu,
    onAlbums: () => { document.exitPointerLock?.(); setAlbums(true); },
    onJump: free ? jump : undefined,
  };
  const Level = stage === "menu" ? null : VIEWS[stage];

  return (
    <div className="fixed inset-0 overflow-hidden bg-black text-neutral-300 select-none" style={{ fontFamily: "var(--f-game)" }}>
      {Level && !missing && !ending && <div ref={world} key={entry} className="absolute inset-0"><Level seedText={seed} run={run} from={from} menu={menu} onTravel={travel} onLoaded={() => setLoaded(entry)} onEnding={finish} /></div>}
      {ending && <EndingScreen id={ending} free={free} onAgain={() => jump(ENDINGS[ending].level)} onPick={jump} onMenu={toMenu} />}
      {dying && <div className="dead-run">404 ERROR</div>}
      {missing && <Screen title={`LEVEL ${missing.to}`} sub="PLACEHOLDER: END OF DEMO" hint="Click to go back" onClick={() => { setMissing(null); jump(missing.from); }} />}
      {stage === "menu" && !archive && !albums && (
        <TitleScreen level={saved ? Number(saved.level.slice(1)) : null} onContinue={resume} onNew={newGame} onFreeplay={freeplay}
          onDatabase={() => setArchive(true)} onPictures={() => setAlbums(true)} onControls={() => setControls(true)}
          onSave={() => void saveData()} onLoad={() => void loadData()} />
      )}
      {Level && !missing && !ending && <LowFpsPrompt key={"fps-" + entry} level={stage} />}
      {flash > 0 && <div key={flash} className="shutter-flash" />}
      {shutter && <div className="pointer-events-none absolute right-4 top-4 z-40 text-[11px] tracking-[0.3em] text-neutral-400">{shutter}</div>}
      {notice && <Notice key={notice.title} {...notice} />}
      {controls && <Controls onClose={() => setControls(false)} />}
      {albums && <Albums onClose={() => setAlbums(false)} />}
      {archive && <Archives found={(id) => revealed || found.includes(id)} onClose={() => setArchive(false)} />}
    </div>
  );
}
