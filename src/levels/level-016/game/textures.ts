// Procedural textures. Nothing here comes from the reference images.
import * as THREE from "three";
import { RNG } from "./core";

/** Tileable 256x256 RGBA data: R = fbm, G = cell border distance (cracks), B = cell distance (plates), A = fine grain */
export function makeNoiseTexture(seed = 1): THREE.DataTexture {
  const S = 256, data = new Uint8Array(S * S * 4), rng = new RNG(seed * 7919 + 13);
  const lat = (p: number) => { const a = new Float32Array(p * p); for (let i = 0; i < a.length; i++) a[i] = rng.next(); return a; };
  const octs = [4, 8, 16, 32, 64].map((p) => ({ p, a: lat(p) }));
  const vn = (o: { p: number; a: Float32Array }, x: number, y: number) => {
    const fx = (x / S) * o.p, fy = (y / S) * o.p, ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = fx - ix, ty = fy - iy, u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty), P = o.p;
    const g = (i: number, j: number) => o.a[(((j % P) + P) % P) * P + (((i % P) + P) % P)];
    return g(ix, iy) * (1 - u) * (1 - v) + g(ix + 1, iy) * u * (1 - v) + g(ix, iy + 1) * (1 - u) * v + g(ix + 1, iy + 1) * u * v;
  };
  const WN = 6, pts: [number, number][] = [];
  for (let j = 0; j < WN; j++) for (let i = 0; i < WN; i++) pts.push([(i + 0.15 + 0.7 * rng.next()) / WN, (j + 0.15 + 0.7 * rng.next()) / WN]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let f = 0, amp = 0.5, tot = 0;
    for (let k = 0; k < 5; k++) { f += amp * vn(octs[k], x, y); tot += amp; amp *= 0.55; }
    f /= tot;
    const px = x / S, py = y / S, ci = Math.floor(px * WN), cj = Math.floor(py * WN);
    let d1 = 9, d2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const ii = (((ci + i) % WN) + WN) % WN, jj = (((cj + j) % WN) + WN) % WN, p = pts[jj * WN + ii];
      const dx = p[0] + (ci + i - ii) / WN - px, dy = p[1] + (cj + j - jj) / WN - py, d = Math.hypot(dx, dy) * WN;
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const o = (y * S + x) * 4;
    data[o] = Math.min(255, Math.max(0, ((f - 0.5) * 1.7 + 0.5) * 255));
    data[o + 1] = Math.min(255, (d2 - d1) * 255 * 1.2);
    data[o + 2] = Math.min(255, d1 * 255 * 0.9);
    data[o + 3] = Math.min(255, Math.max(0, (rng.next() * 0.6 + vn(octs[4], x, y) * 0.4) * 255));
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function makeLeafAtlas(): THREE.CanvasTexture {
  const S = 512, H = S / 2, c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d")!; g.clearRect(0, 0, S, S);
  const rng = new RNG(99);
  const shade = (v: number) => `rgb(${v},${v},${v})`;
  g.save(); g.translate(0, 0);
  g.beginPath(); g.moveTo(H / 2, H - 6);
  g.bezierCurveTo(H * 0.02, H * 0.78, H * 0.02, H * 0.22, H / 2, 6);
  g.bezierCurveTo(H * 0.98, H * 0.22, H * 0.98, H * 0.78, H / 2, H - 6);
  const lg = g.createLinearGradient(0, 0, H, 0); lg.addColorStop(0, shade(150)); lg.addColorStop(0.5, shade(225)); lg.addColorStop(1, shade(130));
  g.fillStyle = lg; g.fill();
  g.strokeStyle = shade(255); g.lineWidth = 3; g.beginPath(); g.moveTo(H / 2, H - 4); g.lineTo(H / 2, 10); g.stroke();
  g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = 1.4;
  for (let i = 0; i < 9; i++) { const y = H - 28 - i * 25; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(H / 2, y); g.quadraticCurveTo(H / 2 + s * 40, y - 18, H / 2 + s * (70 - i * 4.5), y - 40); g.stroke(); } }
  g.restore();
  g.save(); g.translate(H, 0);
  g.strokeStyle = shade(240); g.lineWidth = 3; g.beginPath(); g.moveTo(H / 2, H - 2); g.quadraticCurveTo(H / 2 + 6, H / 2, H / 2, 4); g.stroke();
  for (let i = 0; i < 18; i++) {
    const t = i / 17, y = H - 14 - t * (H - 24), len = (1 - Math.pow(t, 1.6)) * 56 + 8;
    for (const s of [-1, 1]) {
      g.save(); g.translate(H / 2 + (s * 2), y); g.rotate(s * (1.15 - t * 0.35)); g.beginPath(); g.ellipse(0, -len / 2, 5.5 - t * 2, len / 2, 0, 0, 6.283);
      g.fillStyle = shade(170 + ((rng.next() * 70) | 0)); g.fill(); g.restore();
    }
  }
  g.restore();
  g.save(); g.translate(0, H);
  g.strokeStyle = shade(120); g.lineWidth = 2.5;
  const twig = (x: number, y: number, a: number, len: number, d: number) => {
    const x2 = x + Math.sin(a) * len, y2 = y - Math.cos(a) * len;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
    const n = 6 - d;
    for (let i = 0; i < n * 2; i++) {
      const t = (i + 1) / (n * 2 + 1), lx = x + (x2 - x) * t, ly = y + (y2 - y) * t, s = i % 2 ? 1 : -1, la = a + s * (0.9 + rng.next() * 0.3), ll = 26 + rng.next() * 12 - d * 5;
      g.save(); g.translate(lx, ly); g.rotate(la); g.beginPath(); g.ellipse(0, -ll / 2, 5.4, ll / 2, 0, 0, 6.283); g.fillStyle = shade(150 + ((rng.next() * 90) | 0)); g.fill(); g.restore();
    }
    if (d < 2) { twig(x2, y2, a - 0.5, len * 0.6, d + 1); twig(x2, y2, a + 0.5, len * 0.6, d + 1); }
  };
  twig(H / 2, H - 4, 0, H * 0.42, 0); twig(H / 2, H - 4, -0.7, H * 0.38, 1); twig(H / 2, H - 4, 0.7, H * 0.38, 1);
  g.restore();
  g.save(); g.translate(H, H);
  g.strokeStyle = shade(110); g.lineWidth = 3; g.beginPath(); g.moveTo(H / 2, 0);
  for (let y = 0; y <= H; y += 8) g.lineTo(H / 2 + Math.sin(y * 0.05) * 10, y);
  g.stroke();
  for (let i = 0; i < 12; i++) {
    const y = 16 + i * 20, x = H / 2 + Math.sin(y * 0.05) * 10, s = i % 2 ? 1 : -1;
    g.save(); g.translate(x, y); g.rotate(s * 1.1); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-14, -10, -14, -28, 0, -34); g.bezierCurveTo(14, -28, 14, -10, 0, 0); g.fillStyle = shade(170 + ((rng.next() * 80) | 0)); g.fill(); g.restore();
  }
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.premultiplyAlpha = false;
  return t;
}

export function makeGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.12, "rgba(255,255,255,.85)"); gr.addColorStop(0.4, "rgba(255,255,255,.18)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
