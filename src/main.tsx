import "./shared/player/keys"; // first, so it hears keys before the game
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { Analytics } from "@vercel/analytics/react";
import { CrashScreen, isMobile } from "./ui/Guard";
import { TouchControls, installTouch } from "./ui/TouchControls";

const touch = isMobile();
if (touch) installTouch();

window.addEventListener("webglcontextlost", () => {
  if (!document.querySelector("canvas")?.isConnected) return;
  const d = document.createElement("div");
  d.textContent = "The graphics driver stopped responding. Click to reload.";
  d.style.cssText = "position:fixed;inset:0;z-index:99;display:flex;align-items:center;justify-content:center;background:#000;color:#bbb;font:14px var(--f-game);cursor:pointer";
  d.onclick = () => location.reload();
  document.body.appendChild(d);
}, true);

const faces = ["Cutive", "Electrolize", "Gochi Hand", "Gudea", "bold Gudea", "Kelly Slab", "Nova Mono", "Oxygen Mono", "Pathway Gothic One", "Sorts Mill Goudy", "italic Sorts Mill Goudy", "Stardos Stencil", "bold Stardos Stencil", "Stint Ultra Expanded", "Voces"];
const loads = faces.map((f) => document.fonts.load(f.replace(/^(bold |italic )?(.*)$/, '$1 20px "$2"').trim()));
await Promise.race([Promise.allSettled(loads), new Promise((r) => setTimeout(r, 3000))]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <CrashScreen><App />{touch && <TouchControls />}</CrashScreen>
    <Analytics />
  </StrictMode>
);
