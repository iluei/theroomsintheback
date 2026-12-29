// Dev mode: a top-down map of the walls, the player, every sound source with the path its sound walks, the exits and the Quietest Room.
import { CH, fdiv, HW } from "./core";
import type { Engine } from "./engine";

const SC = 3;
const COL: Record<string, string> = { drip: "#5cf", drain: "#fa4", waves: "#48f", tick: "#ee6", plea: "#f6f", scuttle: "#ccc", whisper: "#ccc", steps: "#fff", mimic: "#f84", grind: "#f55" };

export function drawDevMap(cv: HTMLCanvasElement, e: Engine) {
  const c = cv.getContext("2d"); if (!c) return;
  const W = e.world, w = cv.width, h = cv.height, X = (x: number) => w / 2 + (x - e.px) * SC, Z = (z: number) => h / 2 + (z - e.pz) * SC, half = w / 2 / SC;
  c.fillStyle = "rgba(8,8,10,0.9)"; c.fillRect(0, 0, w, h);
  c.lineJoin = "round"; c.lineCap = "round";
  const polys = W.polysInBox(e.px - half, e.pz - half, e.px + half, e.pz + half);
  const trace = (p: { pts: number[] }) => { c.beginPath(); for (let q = 0; q < p.pts.length; q += 2) c[q ? "lineTo" : "moveTo"](X(p.pts[q]), Z(p.pts[q + 1])); c.stroke(); };
  c.strokeStyle = "#8a8a90"; c.lineWidth = HW * 2 * SC + 3; for (const p of polys) trace(p);
  c.strokeStyle = "#0a0a0c"; c.lineWidth = HW * 2 * SC; for (const p of polys) trace(p);
  const cx = fdiv(e.px, CH), cz = fdiv(e.pz, CH), mark = (x: number, z: number, col: string, label: string, sq = false) => {
    c.fillStyle = col; c.strokeStyle = col; if (sq) c.fillRect(X(x) - 5, Z(z) - 5, 10, 10); else { c.beginPath(); c.arc(X(x), Z(z), 4, 0, 7); c.fill(); }
    c.font = "10px monospace"; c.fillText(label, X(x) + 7, Z(z) + 3);
  };
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
    const f = W.feat(cx + a, cz + b);
    for (const l of f.landmarks) { const [x, z] = W.nodeXZ(l.node); mark(x, z, COL[l.kind], l.kind); }
    if (f.quiet !== null) { const [x, z] = W.nodeXZ(f.quiet); mark(x, z, "#f6f", "QUIET ROOM", true); }
    if (f.door !== null) { const [x, z] = W.nodeXZ(f.door); mark(x, z, "#fd2", "129", true); }
  }
  for (const k of W.stairs) { const [x, z] = W.nodeXZ(k); mark(x, z, "#48f", "STAIRS → 7", true); }
  { const [sx, sz] = W.nodeXZ(W.spawnNode); mark(sx, sz, "#6f6", "spawn"); }
  for (const s of e.src.values()) {
    const col = COL[s.kind] ?? "#fff";
    if (s.path && s.path.length > 3) { c.strokeStyle = col; c.globalAlpha = 0.6; c.lineWidth = 1; c.setLineDash([4, 3]); c.beginPath(); for (let q = 0; q < s.path.length; q += 2) c[q ? "lineTo" : "moveTo"](X(s.path[q]), Z(s.path[q + 1])); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
    const p = s.loc.node !== undefined ? W.nodeXZ(s.loc.node) : W.pointAt(s.loc.poly!, s.loc.s!);
    c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.arc(X(p[0]), Z(p[1]), 3 + Math.min(10, s.level * 30), 0, 7); c.stroke();
    c.fillStyle = col; c.font = "9px monospace"; c.fillText(`${s.kind}${s.hallu ? "*" : ""} ${s.dist < 900 ? Math.round(s.dist) + "m" : "–"}`, X(p[0]) + 8, Z(p[1]) - 6);
  }
  c.save(); c.translate(w / 2, h / 2); c.rotate(-e.yaw);
  c.fillStyle = "rgba(80,255,80,0.18)"; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 60, -Math.PI / 2 - 0.65, -Math.PI / 2 + 0.65); c.fill();
  c.fillStyle = "#6f6"; c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5); c.lineTo(-5, 5); c.closePath(); c.fill(); c.restore();
  c.fillStyle = "#aaa"; c.font = "10px monospace"; c.fillText("N ↑   1 px = 0.33 m   dashed = path of the sound   * = hallucination", 6, h - 6);
}
