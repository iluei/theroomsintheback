import { useEffect, useState } from "react";
import { LEVELS } from "../levels/registry";
import "./paper.css";
import SdBox from "./SdBox";
import PhotoViewer from "./PhotoViewer";
import type { Figures, SdArchive } from "../levels/types";
import { ENTITIES, ITEMS, unlocked, type Entry } from "../shared/system/catalog";
import { OUTPOSTS } from "../shared/outposts/outposts";
import logo from "./meg-logo.png";
import noclipAngle from "./noclip-angle.svg";
import noclipPulse from "./noclip-pulse.svg";

type Doc = Entry & { badge?: SdArchive; figures?: Figures };
const DOCS: Doc[] = LEVELS.map((l) => ({ id: l.id, title: l.archive.title, badge: l.archive, levels: [l.number], tags: [["Object class", l.archive.danger.join(", ")]], sections: l.archive.sections, figures: l.archive.figures }));
const PHENOMENA: Doc[] = [{ id: "noclipping", title: "Noclipping", levels: [0, 1, 588], tags: [["Type", "Phenomenon"]], sections: [
  ["What it is", ["Running through a wall and out of the level you are in. Each wall leads to its own destination, and some levels do not allow it at all."]],
  ["The short version", ["Press T. Sprint. Hit the wall at an angle, from the side that is lit, at the moment the light is brightest. Tap C as you touch it. Keep holding W."]],
  ["The white pulses", [
    "The warm white light that throbs on one edge of your screen is the wall ahead of you. It only shows in Focus mode, while you are moving toward a wall that is within a few steps.",
    "It tells you two things. WHICH SIDE: the edge that lights up is the side to come from. WHEN: your body should reach the wall as the light is at its brightest.",
    "Light on the LEFT: start off to the left and run diagonally to the right. Light on the RIGHT: start off to the right and run diagonally to the left.",
  ]],
  ["The angle", [
    "Do NOT run straight into the wall. A head-on hit never works, however good your timing is.",
    "Run at it on a slant, a little less than a full diagonal (roughly 40 degrees away from head-on). Anything from 25 to 55 degrees works.",
  ]],
  ["Step by step", [
    "1. Press T. A black FOCUS MODE label appears at the top. Nothing below works without it.",
    "2. Back well away from the wall, so you have room for a long run.",
    "3. Hold Shift and W toward the wall on a slant. Sprint for at least 2 seconds without stopping or bumping into anything.",
    "4. Watch the light. Note which edge it is on, and learn its rhythm. If your slant is from the wrong side, back off and start again from the lit side.",
    "5. Reach the wall as the light flashes brightest.",
    "6. Tap C once, the instant you touch. Not earlier, because crouching slows you down. Do not already be holding it.",
    "7. Keep holding W (or the up arrow) until the screen finishes breaking up and you are through. Letting go throws you back out.",
  ]],
  ["If it did not work", [
    "Nothing happened at all: Focus mode is off, or you did not tap C as you touched the wall.",
    "“A dull thud. Not enough speed.”: sprint longer before you hit.",
    "“The surface smears sideways. Wrong angle.”: you hit too straight, too flat, or from the unlit side.",
    "“It snaps back. Wrong moment.”: your side and angle were right. Arrive when the light is brightest.",
    "“You're spat back out.”: keep holding W all the way through.",
    "“The wall is solid.”: this wall or level cannot be noclipped.",
    "After a miss, back away and take a fresh run. Each success makes the timing a little stricter.",
  ]],
  ["Where it works", ["It differs by level. See Exits: Noclipping in each level file. Special objects, such as a mirror, can have their own rules."]],
], figures: {
  "The white pulses": { src: noclipPulse, alt: "A screen lit along its left edge means run diagonally to the right into the wall" },
  "The angle": { src: noclipAngle, alt: "Seen from above: running straight into the wall fails, running into it on a slant works" },
} }];
const TABS = { Levels: DOCS, Entities: ENTITIES, Outposts: OUTPOSTS, Items: ITEMS, Phenomena: PHENOMENA };
const SHOTS = import.meta.glob("../level-images/*.{webp,png,jpg,jpeg}", { eager: true, import: "default" }) as Record<string, string>;
const thumb = (id: string) => {
  const level = LEVELS.find((l) => l.id === id);
  if (!level) return undefined;
  const name = String(level.number).padStart(3, "0");
  return Object.entries(SHOTS).find(([path]) => path.split("/").pop()!.split(".")[0] === name)?.[1];
};
type Tab = keyof typeof TABS;

export default function Archives({ found, onClose }: { found: (id: string) => boolean; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("Levels");
  const [open, setOpen] = useState<Entry | null>(null);
  const [photo, setPhoto] = useState<{ src: string; alt: string } | null>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === "Escape") open ? setOpen(null) : onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  const records = LEVELS.filter((l) => found(l.id)).map((l) => l.id);
  const has = (t: Tab, d: Entry) => (t === "Phenomena" || (t === "Levels" || t === "Outposts" ? found(d.id) : unlocked(d, records)));
  return (
    <div className="files">
      {!open && <button className="files-x" aria-label="Close" onClick={onClose}>✕</button>}
      <img className="logo" src={logo} alt="M.E.G. logo" />
      <h2>MEG DATABASE</h2>
      <div className="tabs" role="tablist">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      <p>{TABS[tab].filter((d) => has(tab, d)).length} of {TABS[tab].length} files recovered</p>
      {TABS[tab].map((d, i) => (
        <button key={d.id} className={d.id === "l404" && has(tab, d) ? "folder glitched" : "folder"} disabled={!has(tab, d)} onClick={() => setOpen(d)}>
          {tab === "Levels" && has(tab, d) && thumb(d.id) && <img className="thumb" src={thumb(d.id)} alt="" />}
          {has(tab, d) ? d.title : `File ${i}: not yet recovered`}
        </button>
      ))}
      {open && (
        <div className="shade" onClick={() => setOpen(null)}>
          <article className={open.id === "l404" ? "paper glitched" : "paper"} key={open.id} role="dialog" aria-label={open.title} onClick={(e) => e.stopPropagation()}>
            <button className="close" onClick={() => setOpen(null)} aria-label="Close">✕</button>
            <img className="logo ink-logo" src={logo} alt="" />
            <div className="warn">CONTAINMENT BREACH FILE. AUTHORIZED PERSONNEL ONLY.</div>
            <h3>Item: {open.title}</h3>
            {tab === "Levels" && thumb(open.id) && (
              <button type="button" className="zoomable" title="View full screen" onClick={() => setPhoto({ src: thumb(open.id)!, alt: open.title })}>
                <img className="shot" src={thumb(open.id)} alt={open.title} />
              </button>
            )}
            {tab === "Levels" && (open as Doc).badge && <SdBox {...(open as Doc).badge} />}
            {open.tags.map(([k, v]) => <p key={k}><b>{k}:</b> {v}</p>)}
            <p aria-hidden="true"><b>Clearance:</b> <span className="ink">redacted name</span></p>
            <div className="stamp" aria-hidden="true">CONFIDENTIAL</div>
            {open.sections.map(([h, lines]) => (
              <section key={h}>
                <h4>{h.replace(" · ", ": ")}:</h4>
                {tab === "Levels" && (open as Doc).badge?.sdAreas?.filter((a) => a.section === h).map((a) => <SdBox key={a.section} sd={a.sd} bullets={a.bullets} />)}
                {(open as Doc).figures?.[h] && (
                  <button type="button" className="zoomable" title="View full screen" onClick={() => setPhoto((open as Doc).figures![h])}>
                    <img className="figure" src={(open as Doc).figures![h].src} alt={(open as Doc).figures![h].alt} />
                  </button>
                )}
                {lines.map((l) => <p key={l}>{l}</p>)}
              </section>
            ))}
            <p className="end">End of file.</p>
            {open.credit && <footer className="credit">{open.credit}</footer>}
          </article>
        </div>
      )}
      {photo && <PhotoViewer {...photo} onClose={() => setPhoto(null)} />}
    </div>
  );
}
