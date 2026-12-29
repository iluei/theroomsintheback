// The only thing the player ever sees: red edge glows (touch) and white edge glows (sound).
// Drawn on a 2D canvas under the HUD. The 3D view itself stays pure black.
import { clamp, lerp } from "./core";

export interface ArcDraw { theta: number; level: number }
export interface SenseFrame {
  touch: number[];
  arcs: ArcDraw[];
  cover: number;
  white: number;
}
export const BIN_ANGLE = (b: number) => (b * Math.PI) / 4;
export function binsFor(theta: number): [number, number, number, number] {
  const u = (((theta / (Math.PI / 4)) % 8) + 8) % 8, b0 = Math.floor(u) % 8, b1 = (b0 + 1) % 8, f = u - Math.floor(u);
  return [b0, 1 - f, b1, f];
}

export class SenseCanvas {
  private ctx: CanvasRenderingContext2D | null; private w = 1; private h = 1; private dpr = 1;
  constructor(private canvas: HTMLCanvasElement) { this.ctx = canvas.getContext("2d"); this.resize(); }
  resize() {
    const r = this.canvas.getBoundingClientRect(); this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.w = Math.max(1, Math.round(r.width)); this.h = Math.max(1, Math.round(r.height));
    this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
  }
  draw(f: SenseFrame) {
    const c = this.ctx; if (!c) return;
    const { w, h } = this;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.globalCompositeOperation = "source-over"; c.fillStyle = "#000"; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = "lighter";
    const m = Math.min(w, h), rr = m * 0.3, cx = w / 2, cy = h / 2, depth = m * 0.07, span = m * 0.42;
    const strip = (dx: number, dy: number, px: number, py: number, k: number, inner: string) => {
      c.save(); c.translate(px, py); c.rotate(Math.atan2(dy, dx));
      c.scale(depth, span / 2);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, `rgba(${inner},${k})`); g.addColorStop(0.5, `rgba(${inner},${k * 0.4})`); g.addColorStop(1, `rgba(${inner},0)`);
      c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
    };
    const glow = (bin: number, a: number, inner: string) => {
      if (a < 0.01) return;
      const th = BIN_ANGLE(bin), dx = Math.round(Math.sin(th)), dy = Math.round(-Math.cos(th)), k = 0.9 * clamp(a, 0, 1);
      const px = w / 2 + dx * (w / 2), py = h / 2 + dy * (h / 2);
      if (dx && dy) { strip(dx, 0, px, py, k, inner); strip(0, dy, px, py, k, inner); } else strip(dx, dy, px, py, k, inner);
    };
    const white = new Array<number>(8).fill(0);
    for (const a of f.arcs) {
      const s = Math.sqrt(clamp(a.level, 0, 1.5)); if (s < 0.08) continue;
      const [b0, w0, b1, w1] = binsFor(a.theta), lv = clamp(0.1 + 0.95 * s, 0, 1);
      white[b0] = Math.max(white[b0], lv * w0); white[b1] = Math.max(white[b1], lv * w1);
    }
    for (let b = 0; b < 8; b++) { glow(b, f.touch[b], "255,24,16"); glow(b, white[b], "255,255,255"); }
    if (f.cover > 0.001) {
      const rad = lerp(rr * 0.6, Math.hypot(w, h) * 0.75, f.cover), g = c.createRadialGradient(cx, cy, rad * 0.55, cx, cy, rad);
      g.addColorStop(0, `rgba(255,255,255,${0.85 * f.cover})`); g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
    if (f.white > 0.001) { c.fillStyle = `rgba(255,255,255,${clamp(f.white, 0, 1)})`; c.fillRect(0, 0, w, h); }
    c.globalCompositeOperation = "source-over";
  }
}
