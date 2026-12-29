import { useState } from "react";
import { LevelSelect } from "../ui/LevelMenu";
import type { LevelId } from "../levels/types";
import { ENDINGS, type EndingId } from "./index";
import "./ending.css";

export default function EndingScreen(p: { id: EndingId; free: boolean; onAgain: () => void; onPick: (to: LevelId) => void; onMenu: () => void }) {
  const [select, setSelect] = useState(false);
  const e = ENDINGS[p.id];
  return (
    <div className="ending">
      <small>ENDING</small>
      <h1>{e.title}</h1>
      <p>{p.free ? "welcome home." : "welcome home. this run is over."}</p>
      <nav>
        {p.free && <button onClick={p.onAgain}>PLAY THIS LEVEL AGAIN</button>}
        {p.free && <button onClick={() => setSelect(true)}>CHOOSE ANOTHER LEVEL</button>}
        <button onClick={p.onMenu}>MAIN MENU</button>
      </nav>
      {select && <LevelSelect current={e.level} onPick={p.onPick} onClose={() => setSelect(false)} />}
    </div>
  );
}
