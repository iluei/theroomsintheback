import { useEffect, useRef, useState } from "react";
import { LEVELS, levelInfo } from "../levels/registry";
import type { LevelId } from "../levels/types";
import "./menu.css";
import { DetailButton } from "./LowDetail";
import { isMobile } from "./Guard";

export interface MenuActions {
  onDocs: () => void;
  onAlbums: () => void;
  onControls: () => void;
  onMainMenu: () => void;
  onJump?: (to: LevelId) => void;
}

export function LevelSelect({ current, onPick, onClose }: { current: LevelId; onPick: (to: LevelId) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const s = q.trim().toLowerCase();
  const list = LEVELS.filter((l) => !s || `level ${l.number} ${l.name}`.toLowerCase().includes(s));
  return (
    <div className="lm-shade" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="lm-panel" role="dialog" aria-label="Level select" onClick={(e) => e.stopPropagation()}>
        <div className="lm-panel-head"><span>LEVEL SELECT</span><button className="lm-btn lm-x" aria-label="Close" onClick={onClose}>✕</button></div>
        <input className="lm-search" autoFocus={!isMobile()} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search number or name" aria-label="Search levels" />
        <div className="lm-list">
          {list.map((l) => (
            <button key={l.id} className="lm-row" disabled={l.id === current} onClick={() => onPick(l.id)}>
              <b>{l.number}</b><span>{l.name}</span>{l.id === current && <i>you are here</i>}
            </button>
          ))}
          {!list.length && <p className="lm-none">No level matches.</p>}
        </div>
      </div>
    </div>
  );
}

export default function LevelMenu({ level, onEnter, onDocs, onAlbums, onControls, onMainMenu, onJump }: MenuActions & { level: LevelId; onEnter: () => void }) {
  const [select, setSelect] = useState(false);
  const pressed = useRef(false);
  const info = levelInfo(level);
  return (
    <div className="lm" onClick={onEnter} onPointerDownCapture={() => { pressed.current = true; }}
      onClickCapture={(e) => { if (e.detail && !pressed.current) { e.stopPropagation(); e.preventDefault(); } pressed.current = false; }} onContextMenu={(e) => e.preventDefault()}>
      <div className="lm-body">
        <div className="lm-eyebrow">THE ROOMS IN THE BACK</div>
        <h1 className="lm-title">LEVEL {info.number}</h1>
        <div className="lm-name">“{info.name.toUpperCase()}”</div>
        <div className="lm-enter">Click to enter</div>
        <div className="lm-controls">
          {info.controls.map((c) => <span key={c}>{c}</span>)}
          <span>P photo</span><span>Scroll zoom</span>
        </div>
        {info.tip && <div className="lm-tip">{info.tip}</div>}
        <div className="lm-actions" onClick={(e) => e.stopPropagation()}>
          {onJump && <button className="lm-btn" onClick={() => setSelect(true)}>LEVEL SELECT</button>}
          <button className="lm-btn" onClick={onDocs}>MEG DATABASE</button>
          <button className="lm-btn" onClick={onAlbums}>PICTURES</button>
          <button className="lm-btn kbd-only" onClick={onControls}>CONTROLS</button>
          <DetailButton className="lm-btn" />
          <button className="lm-btn" onClick={onMainMenu}>MAIN MENU</button>
        </div>
        <div className="lm-unsure">Unsure where you are? Check the MEG Database.</div>
      </div>
      <footer className="lm-footer">{info.credit}</footer>
      {select && onJump && <LevelSelect current={level} onPick={onJump} onClose={() => setSelect(false)} />}
    </div>
  );
}
