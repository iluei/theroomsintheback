import { DetailButton } from "./LowDetail";
import { isMobile } from "./Guard";
import { InstallTip } from "./InstallTip";
import { useEffect, useState } from "react";
import "./title.css";

// Every picture dropped into src/level-images joins the slideshow at the next build.
const IMAGES = Object.values(import.meta.glob("../level-images/*.{webp,png,jpg,jpeg}", { eager: true, import: "default" })) as string[];
const pick = (not: number) => {
  if (IMAGES.length < 2) return 0;
  const i = Math.floor(Math.random() * (IMAGES.length - 1));
  return i >= not && not >= 0 ? i + 1 : i;
};

function Slideshow() {
  const [slides, setSlides] = useState(() => [{ n: 0, img: pick(-1) }]);
  useEffect(() => {
    const t = window.setInterval(() => setSlides((all) => {
      const last = all[all.length - 1];
      return [last, { n: last.n + 1, img: pick(last.img) }];
    }), 8000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="title-art" aria-hidden="true">
      {slides.map((s) => <img key={s.n} src={IMAGES[s.img]} alt="" className={s.n % 2 ? "to-left" : "to-right"} />)}
    </div>
  );
}

type Props = {
  level: number | null;
  onContinue: () => void; onNew: () => void; onFreeplay: () => void;
  onDatabase: () => void; onPictures: () => void; onControls: () => void;
  onSave: () => void; onLoad: () => void;
};

export default function TitleScreen(p: Props) {
  const [credits, setCredits] = useState(false);
  useEffect(() => {
    if (!credits) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setCredits(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [credits]);
  return (
    <div className="title">
      <Slideshow />
      {isMobile() && <InstallTip />}
      <div className="title-col">
        <h1>THE ROOMS<br />IN THE BACK</h1>
        <p className="title-sub">[ALPHA] Explore levels from the Backrooms Wikidot</p>
        <nav>
          {p.level !== null && <button onClick={p.onContinue}>CONTINUE · LEVEL {p.level}</button>}
          <button onClick={p.onNew}>{p.level !== null ? "NEW GAME" : "ENTER"}</button>
          <button onClick={p.onFreeplay}>FREEPLAY</button>
          <button onClick={p.onDatabase}>MEG DATABASE</button>
          <button onClick={p.onPictures}>PICTURES</button>
          <button className="kbd-only" onClick={p.onControls}>CONTROLS</button>
          <button onClick={() => setCredits(true)}>CREDITS</button>
        </nav>
        <div className="title-small">
          <button onClick={p.onSave}>SAVE MY DATA</button>
          <button onClick={p.onLoad}>LOAD DATA</button>
          <DetailButton />
        </div>
        <p className="title-warn">Alpha. {isMobile() ? "Play sideways." : "Keyboard and mouse only."} Headphones recommended.<br />Saves, photos and controls live only in this browser, so use Save my data to keep a copy.</p>
      </div>
      {credits && (
        <div className="title-credits" role="dialog" aria-label="Credits">
          <div>
            <h2>CREDITS</h2>
            <h3>License</h3>
          <p>Content relating to the Backrooms is licensed under Creative Commons Sharealike 3.0 and all concepts originate from <a href="http://backrooms-wiki.wikidot.com/" target="_blank" rel="noreferrer">backrooms-wiki.wikidot.com</a> and its authors. THE ROOMS IN THE BACK, being derived from this content, is hereby also released under Creative Commons Sharealike 3.0. The wiki material has been adapted into an interactive game. Authors are credited on each level's pause menu. <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a></p>
            <button onClick={() => setCredits(false)}>BACK</button>
          </div>
        </div>
      )}
    </div>
  );
}
