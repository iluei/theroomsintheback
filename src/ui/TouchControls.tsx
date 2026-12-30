import { useEffect, useRef, useState, type PointerEvent as PE } from "react";
import "./touch.css";

let locked: Element | null = null;
const changed = () => document.dispatchEvent(new Event("pointerlockchange"));
export function installTouch() {
  document.documentElement.classList.add("touch");
  const fit = () => {
    const long = Math.max(innerWidth, innerHeight), short = Math.min(innerWidth, innerHeight);
    document.documentElement.style.setProperty("--ui", String(Math.min(1.6, Math.max(0.75, Math.min(long / 844, short / 390)))));
  };
  fit(); addEventListener("resize", fit);
  const settle = () => [100, 400, 1000].forEach((ms) => setTimeout(() => dispatchEvent(new Event("resize")), ms));
  settle(); addEventListener("orientationchange", settle); document.addEventListener("fullscreenchange", settle); document.addEventListener("pointerlockchange", settle);
  document.addEventListener("click", () => {
    if (document.fullscreenElement) return;
    document.documentElement.requestFullscreen?.({ navigationUI: "hide" })
      .then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.("landscape"))
      .catch(() => { });
  }, true);
  Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => locked });
  Element.prototype.requestPointerLock = function (this: Element) { locked = this; queueMicrotask(changed); return Promise.resolve(); };
  document.exitPointerLock = () => { locked = null; queueMicrotask(changed); };
}
const key = (code: string, down: boolean) => document.body.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, bubbles: true }));
const tapKey = (code: string) => { key(code, true); setTimeout(() => key(code, false), 80); };
const look = (dx: number, dy: number) => document.dispatchEvent(new MouseEvent("mousemove", { movementX: dx * 2.2, movementY: dy * 2.2, bubbles: true }));
const use = () => { for (const t of ["mousedown", "mouseup", "click"]) locked?.dispatchEvent(new MouseEvent(t, { button: 0, bubbles: true })); };
const MOVES = ["KeyW", "KeyS", "KeyA", "KeyD", "ShiftLeft"];
let grabbing = false;
export const setGrab = (v: boolean) => { grabbing = v; dispatchEvent(new Event("touch-grab")); };

export function TouchControls() {
  const [on, setOn] = useState(false);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const held = useRef(new Set<string>()), mover = useRef<{ id: number; x: number; y: number } | null>(null);
  const [grab, setGrabbing] = useState(grabbing);
  const [sprint, setSprint] = useState<{ x: number; y: number } | null>(null);
  const locking = useRef(false);
  const lookers = useRef(new Map<number, { x: number; y: number }>());
  const hold = (code: string, v: boolean) => { if (held.current.has(code) !== v) { v ? held.current.add(code) : held.current.delete(code); key(code, v); } };
  const unlock = () => { locking.current = false; setSprint(null); MOVES.forEach((c) => hold(c, false)); };
  const reset = () => { unlock(); [...held.current].forEach((c) => hold(c, false)); mover.current = null; lookers.current.clear(); setStick(null); };
  useEffect(() => {
    const sync = () => { if (!locked?.isConnected) locked = null; setOn(!!locked); if (!locked) reset(); };
    document.addEventListener("pointerlockchange", sync);
    const gone = setInterval(() => { if (locked && !locked.isConnected) sync(); }, 500);
    return () => { document.removeEventListener("pointerlockchange", sync); clearInterval(gone); };
  }, []);
  useEffect(() => {
    const sync = () => setGrabbing(grabbing);
    const hide = () => { if (document.hidden) reset(); };
    addEventListener("touch-grab", sync); document.addEventListener("visibilitychange", hide);
    return () => { removeEventListener("touch-grab", sync); document.removeEventListener("visibilitychange", hide); };
  }, []);
  if (!on) return null;

  const down = (e: PE) => {
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    if (!mover.current && e.clientX < innerWidth * 0.45) { if (locking.current) unlock(); mover.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); }
    else lookers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const move = (e: PE) => {
    const m = mover.current, l = lookers.current.get(e.pointerId);
    if (m?.id === e.pointerId) {
      let dx = e.clientX - m.x, dy = e.clientY - m.y; const spotY = Math.max(32, m.y - 112);
      locking.current = dy < -60 && e.clientY <= spotY + 26 && Math.abs(e.clientX - m.x) < 40;
      const len = Math.hypot(dx, dy), k = len > 50 ? 50 / len : 1; dx *= k; dy *= k;
      hold("KeyW", dy < -18); hold("KeyS", dy > 18); hold("KeyA", dx < -18); hold("KeyD", dx > 18); hold("ShiftLeft", len > 75 || locking.current);
      setStick({ x: m.x, y: m.y, dx, dy });
    } else if (l) { look(e.clientX - l.x, e.clientY - l.y); l.x = e.clientX; l.y = e.clientY; }
  };
  const up = (e: PE) => {
    lookers.current.delete(e.pointerId);
    if (mover.current?.id === e.pointerId) {
      if (locking.current && e.type === "pointerup") {
        setSprint({ x: mover.current.x, y: Math.max(32, mover.current.y - 112) });
        hold("KeyS", false); hold("KeyA", false); hold("KeyD", false); hold("KeyW", true); hold("ShiftLeft", true);
      } else unlock();
      mover.current = null; setStick(null);
    }
  };
  const button = (label: string, cls: string, press: () => void, release?: () => void) => (
    <button className={"tb " + cls} onPointerDown={(e) => { e.stopPropagation(); down(e); if (mover.current?.id !== e.pointerId) press(); }}
      onPointerMove={(e) => { e.stopPropagation(); move(e); }} onPointerUp={(e) => { e.stopPropagation(); up(e); release?.(); }}
      onPointerCancel={(e) => { e.stopPropagation(); up(e); release?.(); }}>{label}</button>
  );
  return (
    <div className="touch-layer" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {stick && <div className="stick" style={{ left: stick.x, top: stick.y }}><i style={{ transform: `translate(${stick.dx}px,${stick.dy}px)` }} /></div>}
      {stick && <div className={"sprint-spot" + (locking.current ? " on" : "")} style={{ left: stick.x, top: Math.max(32, stick.y - 112) }}>RUN</div>}
      {sprint && <div className="sprint-spot on" style={{ left: sprint.x, top: sprint.y }}>RUN</div>}
      {button("JUMP", "jump", () => hold("Space", true), () => hold("Space", false))}
      {button("CROUCH", "crouch", () => { if (locking.current) unlock(); hold("KeyC", true); }, () => hold("KeyC", false))}
      {button(grab ? "GRAB" : "USE", "use", use)}
      {button("Q", "hands", () => hold("KeyQ", true), () => hold("KeyQ", false))}
      {button("PHOTO", "photo", () => tapKey("KeyP"))}
      {button("TORCH", "torch", () => tapKey("KeyF"))}
      {button("FOCUS", "focus", () => tapKey("KeyT"))}
      {button("II", "pause", () => document.exitPointerLock())}
      <div className="rotate">Turn your phone sideways to play</div>
    </div>
  );
}
export const tapSlot = (k: string) => tapKey(k === "E" ? "KeyE" : "Digit" + k);
