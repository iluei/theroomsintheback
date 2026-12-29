// Survival Difficulty box, after the Backrooms Wiki "Level Class Component" (CC BY-SA 3.0).
// Design: ReyDay. Component: Ambersight. https://backrooms-wiki.wikidot.com/component:level-class
import "./sd.css";
import { SD_SYMBOLS } from "./sd-symbols";
import type { SdArchive, SurvivalClass } from "../levels/types";

type Preset = { color: string; dark?: boolean; label?: string; bullets: string[] };
const PRESETS: Record<SurvivalClass, Preset> = {
  "0": { color: "247,227,117", dark: true, bullets: ["Safe", "Secure", "Devoid of Entities"] },
  "1": { color: "255,201,14", dark: true, bullets: ["Safe", "Secure", "Minimal Entity Count"] },
  "2": { color: "245,156,0", bullets: ["Unsafe", "Secure", "Low Entity Count"] },
  "3": { color: "249,90,0", bullets: ["Unsafe", "Unsecure", "Medium Entity Count"] },
  "4": { color: "254,23,1", bullets: ["Unsafe", "Unsecure", "High Entity Count"] },
  "5": { color: "175,6,6", bullets: ["Unsafe", "Unsecure", "Entity Infestation"] },
  undetermined: { color: "38,38,38", label: "Undetermined", bullets: ["Mysterious Properties", "Unknown Information", "Undocumented Entities"] },
  pending: { color: "182,182,182", label: "Pending", bullets: ["Safety Undetermined", "Unsecured", "Presence of Entities Undetermined"] },
};

type BoxProps = { sd: SurvivalClass; bullets?: string[]; colors?: SdArchive["sdColors"] };
function Box({ sd, bullets, colors }: BoxProps) {
  const p = PRESETS[sd], symbol = SD_SYMBOLS[sd];
  const style = {
    "--sd-color": colors?.fill ?? `rgb(${p.color})`,
    "--sd-ink": colors?.frame ?? (p.dark ? "#2b2b30" : "#fff"),
    ...(colors && { "--edge": colors.frame }),
  } as React.CSSProperties;
  const lines = bullets ?? p.bullets;
  return (
    <div className="sd-container" style={style}>
      <div className="sd-top">
        <div className="sd-diamond">
          <div className="sd-face">{symbol ? <i style={{ maskImage: `url(${symbol})`, WebkitMaskImage: `url(${symbol})` }} /> : <b>{sd}</b>}</div>
        </div>
        <div className="sd-band">
          <div className="sd-head">SURVIVAL DIFFICULTY:</div>
          <div className="sd-class">{p.label ?? `Class ${sd}`}</div>
        </div>
      </div>
      {lines.length > 0 && <ul>{lines.map((b) => <li key={b}>{b}</li>)}</ul>}
    </div>
  );
}

export default function SdBox({ sd, bullets, sdColors, sdImage }: SdArchive) {
  if (sdImage) return <img className="sd-image" src={sdImage} alt="Survival Difficulty badge" />;
  return sd ? <Box sd={sd} bullets={bullets} colors={sdColors} /> : null;
}
