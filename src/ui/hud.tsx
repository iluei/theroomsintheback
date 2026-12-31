import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./menu.css";
import { setGrab, tapSlot } from "./TouchControls";
import { levelInfo } from "../levels/registry";
import type { LevelId } from "../levels/types";

const MONO = "var(--f-game)";
const t = (size: number, color: string, gap = 0.3) => ({ fontFamily: MONO, fontSize: size, color, letterSpacing: `${gap}em` });

const shade = { background: "#000", padding: "4px 10px", lineHeight: 2.2, boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" } as const;

function useNarration(level: LevelId, msg: string) {
  const [gut, setGut] = useState("");
  useEffect(() => {
    let off: ReturnType<typeof setTimeout>;
    const id = setInterval(() => { const l = levelInfo(level).hints; setGut(l[Math.floor(Math.random() * l.length)]); off = setTimeout(() => setGut(""), 6000); }, 55000);
    return () => { clearInterval(id); clearTimeout(off); setGut(""); };
  }, [level]);
  return msg || gut;
}

const E_KEY = /^E(?:\s*\/\s*click)?(?:\s*[—:]\s*|\s+|$)/;
const PICKUP = /^(?:take|pick up)\s+/i;
function forTouch(text: string) {
  if (!E_KEY.test(text)) return { text, grab: false };
  const rest = text.replace(E_KEY, ""), grab = PICKUP.test(rest), out = rest.replace(PICKUP, "");
  return { text: out.charAt(0).toUpperCase() + out.slice(1), grab };
}

export function Hud(p: { level: LevelId; msg: string; prompt?: string; stamina?: number; sanity?: number; torch?: number; items?: { id: string; name: string; n: number }[]; water?: { depth: string; zone: string; breath: number; timer: string; warn: string; banner: string } }) {
  const line = useNarration(p.level, p.msg);
  const touch = document.documentElement.classList.contains("touch");
  const said = touch ? forTouch(line) : { text: line, grab: false };
  const ask = touch ? forTouch(p.prompt ?? "") : { text: p.prompt ?? "", grab: false };
  const grab = said.grab || ask.grab;
  useEffect(() => { setGrab(grab); return () => setGrab(false); }, [grab]);
  const [tapped, setTapped] = useState("");
  useEffect(() => { if (!tapped) return; const off = setTimeout(() => setTapped(""), 260); return () => clearTimeout(off); }, [tapped]);
  const above = (node: ReactNode) => (touch ? createPortal(node, document.body) : node);
  const bar = (v: number, c: string) => <div style={{ height: 2, marginTop: 4, background: "rgba(255,255,255,0.08)" }}><div style={{ height: 2, width: `${v * 100}%`, background: c }} /></div>;
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute left-1/2 top-1/2 h-[3px] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/60" />
      <div className="narr absolute text-center" style={{ left: 230, right: 230, bottom: 64, ...t(14, "#f4efe6", 0.2) }}>{said.text && <span style={shade}>{said.text}</span>}</div>
      {ask.text && (p.level === "l6" ? above : (n: ReactNode) => n)(<div className="absolute inset-x-0 text-center" style={{ top: "56%", ...t(12, "#f4efe6", 0.2) }}><span className={p.level === "l6" && p.prompt?.startsWith("E ") ? "tap-prompt" : undefined} style={shade} onPointerDown={p.level === "l6" ? () => tapSlot("E") : undefined}>{ask.text}</span></div>)}
      <div className="absolute bottom-6 left-1/2 w-[150px] -translate-x-1/2">
        {p.water && p.water.breath < 0.999 && bar(p.water.breath, "rgba(150,200,230,0.75)")}
        {p.stamina !== undefined && bar(p.stamina, "rgba(200,200,200,0.55)")}
        {p.sanity !== undefined && bar(p.sanity, "rgba(150,160,170,0.4)")}
      </div>
      {p.water && (p.water.zone || p.water.depth) && <div className="absolute left-4 top-4" style={t(12, "#f4efe6", 0.2)}><span style={shade}>{p.water.zone}{p.water.depth && ` · ${p.water.depth}`}{p.water.timer && ` · ${p.water.timer}`}</span></div>}
      {p.water && (p.water.banner || p.water.warn) && <div className="absolute inset-x-0 text-center" style={{ top: "22%", ...t(14, "#f4efe6", 0.4) }}><span style={shade}>{p.water.warn || p.water.banner}</span></div>}
      {above(<div className="hot">
        {p.items?.map((i, n) => {
          const m = /^(\d+|E)\s+(.*)$/.exec(i.name);
          return <div key={i.id} className={tapped === i.id ? "tapped" : undefined} onPointerDown={(e) => { e.stopPropagation(); setTapped(i.id); tapSlot(m ? m[1] : String(n + 1)); }}><kbd>{m ? m[1] : n + 1}</kbd>{m ? m[2] : i.name}{i.n > 1 ? ` x${i.n}` : ""}</div>;
        })}
        {!!p.items?.length && <div className="hot-note">Carried {p.items.reduce((a, i) => a + i.n, 0)}/6</div>}
        {p.torch !== undefined && <div><kbd>F</kbd>Torch {Math.round(p.torch * 100)}%</div>}
      </div>)}
    </div>
  );
}

export function Screen(p: { title: string; sub?: string; hint?: string; onClick?: () => void }) {
  return (
    <div onClick={p.onClick} className="screen-msg absolute inset-0 flex cursor-pointer flex-col items-center justify-center bg-black/85 px-6 text-center">
      <div style={{ ...t(13, "#999", 0.5), fontFamily: "inherit" }}>THE ROOMS IN THE BACK</div>
      <div className="mt-2" style={{ ...t(48, "#d4d4d4"), fontFamily: "inherit" }}>{p.title}</div>
      {p.sub && <div className="mt-3" style={{ ...t(15, "#aaa", 0.45), fontFamily: "inherit" }}>{p.sub}</div>}
      {p.hint && <div className="mt-12" style={{ ...t(14, "#ccc", 0.35), fontFamily: "inherit" }}>{p.hint}</div>}
    </div>
  );
}
