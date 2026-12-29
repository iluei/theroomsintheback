import { useState } from "react";

const SEEN = "backrooms-install-tip";

/** the steps for this phone and browser. Brave looks like Chrome (or Safari) in its user agent, but sets navigator.brave */
function guide() {
  const ua = navigator.userAgent, apple = /iPhone|iPad|iPod|Macintosh/.test(ua);
  const name = "brave" in navigator ? "Brave" : /CriOS/.test(ua) ? "Chrome" : /FxiOS|Firefox/.test(ua) ? "Firefox" : /EdgiOS|EdgA/.test(ua) ? "Edge"
    : /SamsungBrowser/.test(ua) ? "Samsung Internet" : apple ? "Safari" : /Chrome/.test(ua) ? "Chrome" : "your browser";
  const last = "Open the game from its new icon.";
  if (/FBAN|FBAV|FB_IAB|Instagram|Messenger/.test(ua))
    return { apple, steps: ["Open this app's menu and choose Open in browser.", "Follow the guide that appears there."] };
  if (apple) {
    const share = name === "Safari" ? "Tap the Share button (it may be inside the ⋯ menu)." : `In ${name}, tap Share (by the address bar or in the menu).`;
    return { apple, steps: [share, "Tap Add to Home Screen, then Add.", last] };
  }
  const steps = name === "Samsung Internet" ? ["In Samsung Internet, tap the ☰ menu.", "Tap Add page to, then Home screen."]
    : name === "Edge" ? ["In Edge, open the menu.", "Tap Add to phone."]
    : [`In ${name}, tap the ⋮ menu.`, "Tap Add to Home screen.", "Choose Install, not Create shortcut."];
  return { apple, steps: [...steps, last] };
}

export function InstallTip() {
  const [open, setOpen] = useState(() => {
    if (matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches && !document.fullscreenElement) return false;
    try { return !sessionStorage.getItem(SEEN); } catch { return true; }
  });
  if (!open) return null;
  const { apple, steps } = guide();
  return (
    <div className="install" role="dialog" aria-label="Play fullscreen">
      <div>
        <h2>PLAY IT LIKE AN APP</h2>
        <p>Add the game to your home screen to play without the browser bars.</p>
        <ol>{steps.map((s) => <li key={s}>{s}</li>)}</ol>
        {apple && <p>Have a save already? Use Save my data first, then Load data in the app.</p>}
        <button onClick={() => { try { sessionStorage.setItem(SEEN, "1"); } catch { } setOpen(false); }}>GOT IT</button>
      </div>
    </div>
  );
}
