// Procedural canvas textures. Everything is painted from scratch (no photo is used as a texture).
import * as THREE from "three";
import { RNG } from "./core";

export type TexId = "flat" | "carpetG" | "carpetL" | "carpetM" | "carpetB" | "plaster" | "redmarble" | "timber" | "ochre" | "stone" | "wood" | "painting" | "brick" | "bpaint" | "grate" | "lagged" | "concrete" | "damask" | "digits" | "doors" | "placard" | "signmeg" | "carpetN" | "damaskN" | "blackglass" | "carpetH" | "frieze" | "lobbyrug" | "lobbyborder" | "lobbyceil" | "lobbybeam" | "rosso" | "mural";
export const TEX_SIZE: Record<TexId, number> = {
  flat: 1.3, carpetG: 3.2, carpetL: 0.9, carpetM: 1.1, carpetB: 0.9, plaster: 2.2, redmarble: 1.6, timber: 1.2, ochre: 2.0, stone: 1.6, wood: 1.0, painting: 1.0, brick: 1.4, bpaint: 1.8, grate: 0.5, lagged: 0.8, concrete: 2.4, damask: 1.2, digits: 1, doors: 1, placard: 1, signmeg: 1, carpetN: 1.0, damaskN: 1.2, blackglass: 1, carpetH: 1.1, frieze: 1, lobbyrug: 1.6, lobbyborder: 0.6, lobbyceil: 1.6, lobbybeam: 1, rosso: 2.4, mural: 1,
};
type Ctx = CanvasRenderingContext2D;
function mk(n: number, fn: (c: Ctx, n: number) => void): THREE.CanvasTexture {
  const cv = document.createElement("canvas"); cv.width = cv.height = n;
  const c = cv.getContext("2d")!; fn(c, n);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.NoColorSpace;
  return t;
}
function grain(c: Ctx, n: number, amt: number, seed = 1, size = 1) {
  const r = new RNG(seed);
  for (let i = 0; i < (n * n * 0.5) / size; i++) { const a = r.next() * amt; c.fillStyle = r.next() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,235,200,${a * 0.6})`; c.fillRect(r.next() * n, r.next() * n, size, size); }
}
function wrap(n: number, f: (dx: number, dy: number) => void) { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) f(a * n, b * n); }

function scroll(c: Ctx, x: number, y: number, s: number, rot: number, col: string) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); c.strokeStyle = col; c.lineWidth = 0.09; c.lineCap = "round";
  c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(0.6, -0.1, 1, -0.7, 0.6, -1); c.bezierCurveTo(0.3, -1.2, 0, -0.9, 0.2, -0.65); c.bezierCurveTo(0.35, -0.5, 0.5, -0.65, 0.42, -0.78); c.stroke();
  c.beginPath(); c.moveTo(0.4, -0.2); c.bezierCurveTo(0.8, -0.1, 1.1, 0.2, 1.0, 0.45); c.stroke();
  c.restore();
}
function rosette(c: Ctx, x: number, y: number, r: number, col: string, col2: string) {
  c.save(); c.translate(x, y);
  for (let k = 0; k < 8; k++) { c.rotate(Math.PI / 4); c.fillStyle = col; c.beginPath(); c.ellipse(r * 0.55, 0, r * 0.42, r * 0.17, 0, 0, 6.3); c.fill(); }
  c.fillStyle = col2; c.beginPath(); c.arc(0, 0, r * 0.26, 0, 6.3); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(0, 0, r * 0.12, 0, 6.3); c.fill();
  c.restore();
}
const blob = (c: Ctx, n: number, r: RNG, count: number, dark: string, light: string, amax: number, smin: number, smax: number) => {
  for (let i = 0; i < count; i++) {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${r.next() < 0.5 ? dark : light},${r.next() * amax})`); g.addColorStop(1, "rgba(0,0,0,0)");
    const x = r.next() * n, y = r.next() * n, s = smin + r.next() * (smax - smin);
    wrap(n, (dx, dy) => { c.save(); c.translate(x + dx, y + dy); c.scale(s, s); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); });
  }
};
function doorAtlas() {
  return mk(1024, (c) => {
    const r = new RNG(91);
    const rect = (x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const bevel = (x: number, y: number, w: number, h: number, k: number, deep: boolean) => {
      const hi = "rgba(255,230,200,0.22)", lo = "rgba(0,0,0,0.55)";
      rect(x, y, w, k, deep ? lo : hi); rect(x, y, k, h, deep ? lo : hi); rect(x, y + h - k, w, k, deep ? hi : lo); rect(x + w - k, y, k, h, deep ? hi : lo);
    };
    const wear = (n: number, col: string, y0: number) => { for (let i = 0; i < n; i++) rect(r.next() * 450, y0 + r.next() * (1050 - y0), 1 + r.next() * 3, 2 + r.next() * 14, col); };
    const rivet = (x: number, y: number) => { c.fillStyle = "rgba(0,0,0,0.5)"; c.beginPath(); c.arc(x + 2, y + 3, 7, 0, 6.3); c.fill(); c.fillStyle = "#8d9196"; c.beginPath(); c.arc(x, y, 6, 0, 6.3); c.fill(); };
    const plaque = (text: string, y: number, bg: string, fg: string) => { rect(130, y, 200, 96, bg); bevel(130, y, 200, 96, 5, false); c.fillStyle = fg; c.font = "bold 72px 'Sorts Mill Goudy', serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, 230, y + 50); };
    for (let k = 0; k < 4; k++) {
      c.save(); c.scale(256 / 460, 1024 / 1050); c.translate(k * 460, 0); c.beginPath(); c.rect(0, 0, 460, 1050); c.clip();
      rect(0, 0, 460, 1050, ["#2b1b14", "#6c7278", "#2f4d6e", "#5a2c1e"][k]);
      if (k === 0) {
        for (let i = 0; i < 700; i++) rect(r.next() * 460, r.next() * 1050, 1 + r.next() * 2, 20 + r.next() * 120, r.next() < 0.5 ? "rgba(0,0,0,0.22)" : "rgba(150,100,70,0.12)");
        for (const [y, h] of [[70, 300], [420, 150], [620, 350]]) for (const x of [55, 250]) { bevel(x, y, 155, h, 12, true); bevel(x + 26, y + 26, 103, h - 52, 8, false); }
        plaque("9", 185, "#8a6a2c", "#1a1008");
      } else if (k === 1) {
        for (const y of [30, 370, 710]) { bevel(30, y, 400, 310, 6, false); for (let x = 52; x <= 410; x += 71) { rivet(x, y + 20); rivet(x, y + 290); } }
        wear(120, "rgba(110,55,25,0.45)", 600); wear(60, "rgba(225,230,235,0.25)", 0); plaque("98", 150, "#1d1f22", "#e0a040");
      } else if (k === 2) {
        bevel(24, 24, 412, 1002, 8, true); rect(130, 190, 200, 210, "#0d1620"); bevel(130, 190, 200, 210, 10, true);
        for (let i = 0; i < 9; i++) { rect(150 + i * 20, 192, 2, 206, "rgba(150,190,210,0.25)"); rect(132, 210 + i * 20, 196, 2, "rgba(150,190,210,0.25)"); }
        plaque("171", 450, "#d8d3c4", "#1c2b3a"); c.fillStyle = "#d8d3c4"; c.font = "bold 30px Gudea, sans-serif"; c.fillText("M.E.G. PERSONNEL", 230, 590);
        rect(24, 900, 412, 100, "#c99a1c"); c.fillStyle = "#141414"; for (let x = -100; x < 460; x += 80) { c.beginPath(); c.moveTo(x, 1000); c.lineTo(x + 40, 1000); c.lineTo(x + 140, 900); c.lineTo(x + 100, 900); c.fill(); }
        wear(70, "rgba(0,0,0,0.3)", 500);
      } else {
        for (const y of [90, 500, 900]) { rect(0, y, 460, 70, "#26211f"); bevel(0, y, 460, 70, 5, false); for (let x = 30; x <= 430; x += 66) rivet(x, y + 35); }
        rect(229, 0, 3, 1050, "rgba(0,0,0,0.6)"); wear(220, "rgba(150,75,30,0.4)", 200); wear(80, "rgba(20,10,5,0.5)", 500); plaque("B", 300, "#26211f", "#d8c8a0");
      }
      grain(c, 1050, 0.1, 5 + k, 2); c.restore();
    }
  });
}
const makers: Record<TexId, () => THREE.CanvasTexture> = {
  doors: doorAtlas,
  flat: () => mk(128, (c, n) => { c.fillStyle = "#b8b8b8"; c.fillRect(0, 0, n, n); grain(c, n, 0.22, 3); }),
  concrete: () => mk(256, (c, n) => { c.fillStyle = "#a9a39a"; c.fillRect(0, 0, n, n); blob(c, n, new RNG(8), 50, "40,36,30", "230,220,200", 0.12, 20, 70); blob(c, n, new RNG(9), 12, "20,16,10", "90,80,60", 0.28, 8, 34); grain(c, n, 0.16, 4, 2); }),
  plaster: () => mk(256, (c, n) => { c.fillStyle = "#c9b890"; c.fillRect(0, 0, n, n); blob(c, n, new RNG(11), 90, "70,50,20", "255,240,200", 0.07, 20, 80); grain(c, n, 0.09, 12); }),
  carpetN: () => mk(256, (c, n) => {
    c.fillStyle = "#9a9a9a"; c.fillRect(0, 0, n, n); const s = n / 4;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { c.save(); c.translate(a * s + s / 2, b * s + s / 2); c.rotate(Math.PI / 4); c.strokeStyle = "#e8d8a8"; c.lineWidth = 3; c.strokeRect(-s * 0.3, -s * 0.3, s * 0.6, s * 0.6); c.fillStyle = (a + b) % 2 ? "#5a5a5a" : "#d8d8d8"; c.fillRect(-6, -6, 12, 12); c.restore(); }
    grain(c, n, 0.3, 21);
  }),
  damaskN: () => mk(256, (c, n) => {
    c.fillStyle = "#a8a8a8"; c.fillRect(0, 0, n, n); c.strokeStyle = "rgba(255,240,200,0.55)"; c.lineWidth = 4;
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) wrap(n, (dx, dy) => { c.save(); c.translate(dx + (a * n) / 2 + n / 4, dy + (b * n) / 2 + n / 4); c.beginPath(); c.moveTo(0, -40); c.bezierCurveTo(30, -20, 30, 20, 0, 40); c.bezierCurveTo(-30, 20, -30, -20, 0, -40); c.stroke(); c.restore(); });
    grain(c, n, 0.15, 22);
  }),
  blackglass: () => mk(8, (c, n) => { c.fillStyle = "#000"; c.fillRect(0, 0, n, n); }),
  damask: () => mk(256, (c, n) => {
    c.fillStyle = "#5a1217"; c.fillRect(0, 0, n, n); c.strokeStyle = "rgba(200,160,70,0.28)"; c.lineWidth = 3;
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) wrap(n, (dx, dy) => { c.save(); c.translate(dx + (a * n) / 2 + n / 4, dy + (b * n) / 2 + n / 4); c.beginPath(); c.moveTo(0, -40); c.bezierCurveTo(30, -20, 30, 20, 0, 40); c.bezierCurveTo(-30, 20, -30, -20, 0, -40); c.stroke(); c.restore(); });
    grain(c, n, 0.15, 13);
  }),
  carpetH: () => mk(512, (c, n) => {
    c.fillStyle = "#cdbb8c"; c.fillRect(0, 0, n, n); const s = n / 4;
    c.strokeStyle = "#5d6e45"; c.lineWidth = 9;
    for (let i = -4; i <= 8; i++) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s + n, n); c.stroke(); c.beginPath(); c.moveTo(i * s, n); c.lineTo(i * s + n, 0); c.stroke(); }
    for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) {
      const x = a * s, y = b * s;
      c.fillStyle = "#8e2f28"; for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(x + Math.cos(k) * 17, y + Math.sin(k) * 17, 11, 0, 6.3); c.fill(); }
      c.fillStyle = "#e3c679"; c.beginPath(); c.arc(x, y, 11, 0, 6.3); c.fill();
      c.fillStyle = "#4d6a52"; c.beginPath(); c.arc(x + s / 2, y, 10, 0, 6.3); c.fill();
      c.fillStyle = "#a24a36"; c.beginPath(); c.arc(x + s / 2, y, 4, 0, 6.3); c.fill();
    }
    grain(c, n, 0.2, 31);
  }),
  lobbyrug: () => mk(512, (c, n) => {
    c.fillStyle = "#b7a372"; c.fillRect(0, 0, n, n); const s = n / 4;
    const poly = (x: number, y: number, r: number, k: number, col: string, rot = 0) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < k; i++) { const a = rot + (i / k) * Math.PI * 2; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill(); };
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * s + s / 2, y = j * s + s / 2;
      poly(x, y, 60, 8, "#66704a", 0.39); poly(x, y, 52, 8, "#cbb783", 0.39); poly(x, y, 40, 8, (i + j) % 2 ? "#8b4a34" : "#4f6058", 0.39);
      poly(x, y, 30, 8, "#c2a56a"); poly(x, y, 20, 4, (i + j) % 2 ? "#4f6058" : "#8b4a34"); poly(x, y, 9, 4, "#d8c690", 0.78);
    }
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { poly(i * s, j * s, 17, 4, "#7d3b2c"); poly(i * s, j * s, 7, 4, "#d8c690", 0.78); }
    grain(c, n, 0.3, 61, 2);
  }),
  lobbyborder: () => mk(256, (c, n) => {
    c.fillStyle = "#6f2019"; c.fillRect(0, 0, n, n); c.strokeStyle = "#b9975a"; c.lineWidth = 6;
    wrap(n, (dx, dy) => { for (let i = 0; i < 2; i++) { const x = dx + i * n / 2, y = dy + n / 2; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + 32, y - 60, x + 96, y + 60, x + 128, y); c.stroke(); rosette(c, x + 64, y, 30, "#b9975a", "#55643f"); } });
    grain(c, n, 0.3, 62, 2);
  }),
  lobbyceil: () => mk(256, (c, n) => {
    c.fillStyle = "#d3ae68"; c.fillRect(0, 0, n, n); blob(c, n, new RNG(63), 50, "120,80,30", "240,210,140", 0.07, 30, 80);
    c.strokeStyle = "rgba(115,65,30,0.35)"; c.lineWidth = 3; c.strokeRect(12, 12, n - 24, n - 24); grain(c, n, 0.08, 64);
  }),
  lobbybeam: () => mk(512, (c, n) => {
    c.fillStyle = "#54201a"; c.fillRect(0, 0, n, n);
    for (const [y, h, col] of [[0, 34, "#b58a43"], [46, 10, "#2f4a40"], [n - 56, 10, "#2f4a40"], [n - 34, 34, "#b58a43"]] as [number, number, string][]) { c.fillStyle = col; c.fillRect(0, y, n, h); }
    for (let x = 8; x < n; x += 32) { c.fillStyle = "#54201a"; c.fillRect(x, 10, 16, 14); c.fillRect(x, n - 24, 16, 14); }
    for (const m of [-1, 1]) { c.save(); c.translate(n / 2, n / 2); c.scale(m, 1); for (let k = 0; k < 3; k++) scroll(c, 50 + k * 48, 46 - k * 8, 105 - k * 20, 0.15, "#caa255"); c.restore(); }
    c.fillStyle = "#caa255"; c.beginPath(); c.ellipse(n / 2, n / 2, 62, 90, 0, 0, 6.3); c.fill();
    c.fillStyle = "#2f4a40"; c.beginPath(); c.ellipse(n / 2, n / 2, 45, 72, 0, 0, 6.3); c.fill(); rosette(c, n / 2, n / 2, 42, "#caa255", "#7a2a1e");
    grain(c, n, 0.2, 65);
  }),
  rosso: () => mk(512, (c, n) => {
    c.fillStyle = "#7d241c"; c.fillRect(0, 0, n, n); const r = new RNG(66); blob(c, n, r, 70, "40,5,5", "185,75,50", 0.28, 25, 80);
    for (let i = 0; i < 22; i++) {
      let x = r.next() * n, y = r.next() * n; const major = i < 6, pts: [number, number][] = [[x, y]];
      for (let k = 0; k < 9; k++) { x += (r.next() - 0.35) * 40; y += 14 + r.next() * 26; pts.push([x, y]); }
      c.strokeStyle = `rgba(238,215,195,${major ? 0.75 : 0.28})`; c.lineWidth = major ? 2.6 : 1;
      wrap(n, (dx, dy) => { c.beginPath(); for (const [px, py] of pts) c.lineTo(px + dx, py + dy); c.stroke(); });
    }
    grain(c, n, 0.08, 67);
  }),
  mural: () => mk(512, (c, n) => {
    c.fillStyle = "#c6a15c"; c.fillRect(0, 0, n, n); const r = new RNG(68); blob(c, n, r, 40, "110,75,30", "235,210,150", 0.12, 30, 90);
    c.strokeStyle = "#8a6428"; c.lineWidth = 10; c.strokeRect(18, 18, n - 36, n - 36);
    for (const m of [-1, 1]) { c.save(); c.translate(n / 2, 0); c.scale(m, 1); for (let k = 0; k < 3; k++) { scroll(c, 30 + k * 48, 390 - k * 40, 100, 0.1 - k * 0.25, "#6f6a38"); scroll(c, 40 + k * 50, 260 - k * 30, 70, 0.6, "#8c4a2c"); } c.restore(); }
    c.fillStyle = "#4f6a66"; c.beginPath(); c.moveTo(216, 290); c.lineTo(296, 290); c.lineTo(274, 370); c.lineTo(292, 400); c.lineTo(220, 400); c.lineTo(238, 370); c.fill();
    for (let i = 0; i < 9; i++) rosette(c, 256 + (r.next() - 0.5) * 150, 230 + (r.next() - 0.5) * 110, 30, i % 2 ? "#8c3a2a" : "#e3cd97", "#6f6a38");
    grain(c, n, 0.18, 69);
  }),
  frieze: () => mk(256, (c, n) => {
    c.fillStyle = "#6e1f18"; c.fillRect(0, 0, n, n);
    c.fillStyle = "#d4a850"; for (const y of [0, n - 20]) c.fillRect(0, y, n, 20);
    c.fillRect(14, 38, n - 28, n - 76); c.fillStyle = "#24453a"; c.fillRect(26, 50, n - 52, n - 100);
    c.strokeStyle = "#e6c474"; c.lineWidth = 7;
    for (const [r, col] of [[52, "#a8392a"], [32, "#d4a850"], [14, "#6e1f18"]] as [number, string][]) { c.fillStyle = col; c.beginPath(); c.ellipse(n / 2, n / 2, r * 1.3, r, 0, 0, 6.3); c.fill(); }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { c.beginPath(); c.moveTo(n / 2 + sx * 66, n / 2); c.bezierCurveTo(n / 2 + sx * 90, n / 2 + sy * 70, n / 2 + sx * 120, n / 2 + sy * 40, n / 2 + sx * 96, n / 2 + sy * 26); c.stroke(); }
    grain(c, n, 0.22, 32);
  }),
  carpetL: () => mk(256, (c, n) => {
    c.fillStyle = "#4a2a1c"; c.fillRect(0, 0, n, n); c.strokeStyle = "#6d3224"; c.lineWidth = 5; const s = n / 2;
    for (let i = -2; i <= 4; i++) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s + n, n); c.stroke(); c.beginPath(); c.moveTo(i * s, n); c.lineTo(i * s + n, 0); c.stroke(); }
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const x = a * s + s / 2, y = b * s + s / 2; wrap(n, (dx, dy) => { c.fillStyle = "#8c2a2a"; c.save(); c.translate(x + dx, y + dy); for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.beginPath(); c.ellipse(0, -13, 6, 12, 0, 0, 6.3); c.fill(); } c.fillStyle = "#c79a55"; c.beginPath(); c.arc(0, 0, 4, 0, 6.3); c.fill(); c.restore(); }); }
    c.fillStyle = "#2c1810"; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { c.beginPath(); c.arc(a * s, b * s, 5, 0, 6.3); c.fill(); }
    grain(c, n, 0.28, 14);
  }),
  carpetM: () => mk(256, (c, n) => {
    c.fillStyle = "#7c2222"; c.fillRect(0, 0, n, n); c.strokeStyle = "#cdaa62"; c.lineWidth = 3; const s = n / 4;
    for (let i = -4; i <= 8; i++) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s + n, n); c.stroke(); c.beginPath(); c.moveTo(i * s, n); c.lineTo(i * s + n, 0); c.stroke(); }
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { c.fillStyle = (a + b) % 2 ? "#2f4a35" : "#8a2a28"; c.beginPath(); c.arc(a * s + s / 2, b * s + s / 2, 7, 0, 6.3); c.fill(); c.fillStyle = "#d6b46a"; c.beginPath(); c.arc(a * s + s / 2, b * s + s / 2, 2.4, 0, 6.3); c.fill(); }
    grain(c, n, 0.3, 15);
  }),
  carpetG: () => mk(512, (c, n) => {
    c.fillStyle = "#6b0d16"; c.fillRect(0, 0, n, n); c.fillStyle = "rgba(0,0,0,0.22)"; const s = n / 8;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.beginPath(); c.arc(i * s + s / 2, j * s + s / 2, 2.5, 0, 6.3); c.fill(); }
    const gold = "#c9a14a";
    wrap(n, (dx, dy) => {
      c.save(); c.translate(dx, dy); rosette(c, n / 2, n / 2, 105, "#d1a84e", "#7a1620");
      c.strokeStyle = gold; c.lineWidth = 6; c.beginPath(); c.arc(n / 2, n / 2, 124, 0, 6.3); c.stroke();
      for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; scroll(c, n / 2 + Math.cos(a) * 132, n / 2 + Math.sin(a) * 132, 62, a + 0.2, gold); scroll(c, n / 2 + Math.cos(a) * 132, n / 2 + Math.sin(a) * 132, 62, a - 0.2 + Math.PI, "#a37a2e"); }
      for (const [x, y] of [[0, 0], [n, 0], [0, n], [n, n]]) rosette(c, x, y, 58, gold, "#6b0d16");
      c.restore();
    });
    grain(c, n, 0.22, 16);
  }),
  carpetB: () => mk(256, (c, n) => {
    c.fillStyle = "#3a0a10"; c.fillRect(0, 0, n, n); c.fillStyle = "#c9a14a"; c.fillRect(0, n * 0.06, n, n * 0.05); c.fillRect(0, n * 0.89, n, n * 0.05);
    c.strokeStyle = "#c9a14a"; c.lineWidth = 7; const w = n / 2, y0 = n * 0.22, h = n * 0.56;
    for (let i = 0; i < 2; i++) { const x = i * w; c.beginPath(); c.moveTo(x + 6, y0 + h); c.lineTo(x + 6, y0); c.lineTo(x + w - 20, y0); c.lineTo(x + w - 20, y0 + h * 0.7); c.lineTo(x + w * 0.35, y0 + h * 0.7); c.lineTo(x + w * 0.35, y0 + h * 0.35); c.lineTo(x + w * 0.62, y0 + h * 0.35); c.stroke(); }
    grain(c, n, 0.25, 17);
  }),
  redmarble: () => mk(256, (c, n) => {
    c.fillStyle = "#7a2a1e"; c.fillRect(0, 0, n, n); const r = new RNG(21);
    for (let i = 0; i < 60; i++) { c.strokeStyle = `rgba(${r.next() < 0.5 ? "230,200,170" : "40,10,8"},${0.05 + r.next() * 0.16})`; c.lineWidth = 0.6 + r.next() * 2.5; c.beginPath(); let x = r.next() * n; let y = 0; c.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (r.next() - 0.5) * 50; y += n / 8; c.lineTo(x, y); } c.stroke(); }
    blob(c, n, r, 30, "150,50,30", "150,50,30", 0.2, 20, 40); grain(c, n, 0.1, 22);
  }),
  stone: () => mk(256, (c, n) => {
    c.fillStyle = "#b8ab92"; c.fillRect(0, 0, n, n); const r = new RNG(23);
    for (let i = 0; i < 40; i++) { c.strokeStyle = `rgba(90,80,70,${0.05 + r.next() * 0.1})`; c.lineWidth = 0.6 + r.next() * 1.4; c.beginPath(); let x = r.next() * n; let y = 0; c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r.next() - 0.5) * 60; y += n / 6; c.lineTo(x, y); } c.stroke(); }
    c.strokeStyle = "rgba(40,30,20,0.5)"; c.lineWidth = 2; c.strokeRect(0, 0, n, n); grain(c, n, 0.08, 24);
  }),
  timber: () => mk(256, (c, n) => {
    c.fillStyle = "#2b1810"; c.fillRect(0, 0, n, n); const r = new RNG(31);
    for (let i = 0; i < 70; i++) { c.strokeStyle = `rgba(${r.next() < 0.5 ? "10,4,2" : "90,55,30"},${0.1 + r.next() * 0.25})`; c.lineWidth = 0.6 + r.next() * 2; const y = r.next() * n; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(n * 0.3, y + (r.next() - 0.5) * 8, n * 0.6, y + (r.next() - 0.5) * 8, n, y + (r.next() - 0.5) * 4); c.stroke(); }
    grain(c, n, 0.15, 32);
  }),
  wood: () => mk(256, (c, n) => {
    c.fillStyle = "#4a2c19"; c.fillRect(0, 0, n, n); const r = new RNG(33);
    for (let i = 0; i < 90; i++) { c.strokeStyle = `rgba(${r.next() < 0.5 ? "20,8,2" : "120,75,40"},${0.08 + r.next() * 0.2})`; c.lineWidth = 0.5 + r.next() * 1.6; const x = r.next() * n; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + (r.next() - 0.5) * 10, n * 0.3, x + (r.next() - 0.5) * 10, n * 0.6, x + (r.next() - 0.5) * 6, n); c.stroke(); }
    grain(c, n, 0.14, 34);
  }),
  ochre: () => mk(256, (c, n) => {
    c.fillStyle = "#b98b3e"; c.fillRect(0, 0, n, n); blob(c, n, new RNG(41), 40, "90,50,10", "230,190,110", 0.09, 30, 80);
    c.strokeStyle = "rgba(110,40,20,0.5)"; c.lineWidth = 3; c.strokeRect(14, 14, n - 28, n - 28); c.strokeStyle = "rgba(60,90,70,0.45)"; c.strokeRect(24, 24, n - 48, n - 48);
    rosette(c, n / 2, n / 2, 40, "rgba(110,40,20,0.55)", "rgba(60,90,70,0.6)"); grain(c, n, 0.1, 42);
  }),
  painting: () => mk(512, (c, n) => {
    const r = new RNG(51), H = n / 2;
    const dab = (x: number, y: number, rx: number, ry: number, col: string, rot = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 6.3); c.fill(); };
    const strokes = (x0: number, y0: number, w: number, h: number, hsl: [number, number, number], count: number, len: number) => { for (let i = 0; i < count; i++) dab(x0 + r.next() * w, y0 + r.next() * h, len * (0.4 + r.next()), 1 + r.next() * 3, `hsla(${hsl[0] + r.next() * 16 - 8},${hsl[1]}%,${hsl[2] + r.next() * 14 - 7}%,0.55)`, r.next() * 0.5 - 0.25); };
    const cell = (i: number, j: number, draw: () => void) => { c.save(); c.translate(i * H, j * H); c.beginPath(); c.rect(0, 0, H, H); c.clip(); draw(); c.restore(); };
    const sky = (a: string, b: string, h: number) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, H, H); };
    cell(0, 0, () => {
      sky("#3a2c1c", "#17100a", H); strokes(0, 0, H, H, [30, 35, 16], 500, 12);
      c.fillStyle = "#171312"; c.beginPath(); c.moveTo(36, H); c.quadraticCurveTo(50, 158, 108, 146); c.lineTo(150, 146); c.quadraticCurveTo(208, 158, 222, H); c.fill();
      dab(129, 150, 17, 20, "#cfc3a8"); dab(129, 132, 16, 20, "#a9785a"); dab(128, 96, 33, 43, "#b98a68"); dab(119, 90, 17, 27, "rgba(226,184,146,0.7)");
      c.fillStyle = "#2a1a10"; c.beginPath(); c.ellipse(128, 74, 39, 30, 0, 3.0, 6.55); c.fill(); dab(96, 98, 9, 28, "#2a1a10"); dab(161, 100, 8, 26, "#24160d");
      for (const x of [115, 142]) { dab(x, 94, 6, 2.6, "#2a1c14"); dab(x, 87, 9, 1.6, "#5a3a26"); }
      dab(129, 108, 3, 9, "rgba(110,66,46,0.7)"); dab(129, 121, 10, 2.6, "#6e3a30");
    });
    cell(1, 0, () => {
      sky("#5d6a70", "#d2a96c", H * 0.62); strokes(0, 0, H, H * 0.45, [35, 30, 66], 130, 16);
      for (const [y, col] of [[132, "#5b5a48"], [156, "#43432c"], [188, "#2c2a18"]] as [number, string][]) { c.fillStyle = col; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= H; x += 16) c.lineTo(x, y + Math.sin(x * 0.035 + y) * 12 + r.next() * 5); c.lineTo(H, H); c.fill(); }
      strokes(0, 165, H, 90, [50, 35, 24], 320, 8); strokes(10, 70, 66, 90, [90, 24, 17], 260, 7); c.fillStyle = "#24180e"; c.fillRect(40, 140, 7, 60); dab(176, 196, 38, 8, "#b89a68");
    });
    cell(0, 1, () => {
      sky("#241a10", "#0f0b07", H); c.fillStyle = "#4a2c18"; c.fillRect(0, 186, H, 70); strokes(0, 186, H, 70, [24, 50, 24], 160, 20);
      c.fillStyle = "#3d5a58"; c.beginPath(); c.moveTo(78, 190); c.bezierCurveTo(44, 150, 70, 118, 92, 110); c.lineTo(86, 80); c.lineTo(122, 80); c.lineTo(114, 110); c.bezierCurveTo(140, 122, 154, 158, 126, 190); c.fill(); dab(86, 140, 6, 22, "rgba(220,230,220,0.35)", 0.3);
      for (let i = 0; i < 70; i++) dab(104 + r.next() * 90 - 45, 58 + r.next() * 54 - 27, 4 + r.next() * 7, 3 + r.next() * 5, ["#a8433a", "#d8b070", "#e6d8c0", "#3c4a26", "#3c4a26"][(r.next() * 5) | 0], r.next() * 3);
      for (const [x, y, col] of [[162, 182, "#a8602a"], [196, 190, "#8c2e22"], [144, 196, "#b08a32"]] as [number, number, string][]) { dab(x, y, 19, 18, col); dab(x - 6, y - 6, 6, 5, "rgba(255,220,170,0.5)"); }
    });
    cell(1, 1, () => {
      sky("#39434a", "#a99c84", 150); strokes(0, 0, H, 120, [210, 12, 46], 220, 20); c.fillStyle = "#22332f"; c.fillRect(0, 150, H, 106); strokes(0, 150, H, 106, [165, 20, 22], 340, 14); strokes(0, 160, H, 90, [50, 14, 62], 50, 9);
      c.fillStyle = "#1c120c"; c.beginPath(); c.moveTo(74, 158); c.lineTo(184, 156); c.lineTo(164, 176); c.lineTo(94, 176); c.fill(); c.fillRect(126, 52, 3, 106);
      for (const [y, w] of [[62, 30], [90, 46], [122, 56]]) { c.fillStyle = "#cbbd9c"; c.beginPath(); c.moveTo(128 - w / 2, y); c.quadraticCurveTo(128 + 14, y + 8, 128 + w / 2, y); c.lineTo(128 + w / 2 - 5, y + 24); c.quadraticCurveTo(128 + 10, y + 30, 128 - w / 2 + 5, y + 24); c.fill(); }
    });
    c.strokeStyle = "rgba(15,8,2,0.22)"; c.lineWidth = 1; for (let i = 0; i < 260; i++) { let x = r.next() * n, y = r.next() * n; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 3; k++) { x += r.next() * 16 - 8; y += r.next() * 16 - 8; c.lineTo(x, y); } c.stroke(); }
    grain(c, n, 0.16, 52);
  }),
  brick: () => mk(256, (c, n) => {
    c.fillStyle = "#2b2420"; c.fillRect(0, 0, n, n); const r = new RNG(61), bh = n / 8, bw = n / 4;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) { const x = i * bw + ((j % 2) * bw) / 2, v = r.next(); c.fillStyle = `rgb(${70 + v * 45},${38 + v * 22},${28 + v * 16})`; wrap(n, (dx, dy) => c.fillRect(x + dx + 2, j * bh + dy + 2, bw - 4, bh - 4)); }
    blob(c, n, new RNG(63), 30, "8,6,5", "150,135,115", 0.22, 10, 50); grain(c, n, 0.35, 62, 2);
  }),
  bpaint: () => mk(256, (c, n) => {
    c.fillStyle = "#565e58"; c.fillRect(0, 0, n, n); const r = new RNG(71); blob(c, n, new RNG(72), 40, "25,28,24", "140,140,125", 0.14, 14, 60);
    for (let i = 0; i < 46; i++) { const x = r.next() * n, y = Math.floor(r.next() * 2) * (n / 2) + 6, len = 14 + r.next() * 90, w = 1 + r.next() * 3; const g = c.createLinearGradient(0, y, 0, y + len); g.addColorStop(0, "rgba(105,55,25,0.6)"); g.addColorStop(1, "rgba(105,55,25,0)"); c.fillStyle = g; wrap(n, (dx, dy) => c.fillRect(x + dx, y + dy, w, len)); }
    c.fillStyle = "rgba(15,15,12,0.6)"; for (const p of [0, n / 2]) { c.fillRect(0, p, n, 3); c.fillRect(p, 0, 3, n); }
    for (let k = 8; k < n; k += 20) for (const p of [8, n / 2 + 9]) { c.fillStyle = "#2c302c"; c.fillRect(k, p, 5, 5); c.fillRect(p, k, 5, 5); c.fillStyle = "#8b9086"; c.fillRect(k, p, 2, 2); c.fillRect(p, k, 2, 2); }
    grain(c, n, 0.2, 73, 2);
  }),
  grate: () => mk(128, (c, n) => {
    c.fillStyle = "#050605"; c.fillRect(0, 0, n, n); c.fillStyle = "#2c473a";
    for (let i = 0; i < 8; i++) c.fillRect((i * n) / 8 + 1, 0, n / 8 - 5, n);
    c.fillStyle = "#3b5445"; c.fillRect(0, 0, n, 5); c.fillRect(0, n / 2, n, 5); blob(c, n, new RNG(82), 14, "70,45,25", "120,120,100", 0.35, 6, 22); grain(c, n, 0.25, 81);
  }),
  digits: () => mk(512, (c, n) => {
    c.fillStyle = "#2a1c0c"; c.fillRect(0, 0, n, n / 4);
    c.font = "bold 100px 'Sorts Mill Goudy', serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#d8b25a";
    for (let i = 0; i < 10; i++) c.fillText(String(i), (i + 0.5) * (n / 10), n / 8 + 4);
  }),
  placard: () => mk(256, (c, n) => { const g = c.createLinearGradient(0, 0, n, n); g.addColorStop(0, "#9a9ea2"); g.addColorStop(1, "#6c7075"); c.fillStyle = g; c.fillRect(0, 0, n, n); c.fillStyle = "#222"; c.font = "italic 34px 'Sorts Mill Goudy', serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("The Beverly", n / 2, n * 0.38); c.fillText("Room", n / 2, n * 0.62); c.strokeStyle = "#444"; c.lineWidth = 4; c.strokeRect(6, 6, n - 12, n - 12); }),
  signmeg: () => mk(512, (c, n) => { c.fillStyle = "#1c3a5c"; c.fillRect(0, 0, n, n); c.strokeStyle = "#d8c27a"; c.lineWidth = 8; c.strokeRect(10, 10, n - 20, n - 20); c.fillStyle = "#e8d9a0"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "bold 78px 'Sorts Mill Goudy', serif"; c.fillText("M.E.G.", n / 2, n * 0.25); c.font = "bold 72px 'Sorts Mill Goudy', serif"; c.fillText("OUTPOST", n / 2, n * 0.45); c.font = "italic 50px 'Sorts Mill Goudy', serif"; c.fillText("House Keeping", n / 2, n * 0.68); c.font = "28px 'Sorts Mill Goudy', serif"; c.fillText("rest  -  water  -  guidance", n / 2, n * 0.86); }),
  lagged: () => mk(128, (c, n) => {
    c.fillStyle = "#b9b6a6"; c.fillRect(0, 0, n, n); c.fillStyle = "rgba(60,55,40,0.28)"; c.fillRect(0, 0, 3, n); c.fillRect(n / 2, 0, 2, n);
    blob(c, n, new RNG(92), 18, "110,80,40", "225,220,200", 0.2, 6, 30); c.strokeStyle = "rgba(70,60,40,0.12)"; for (let i = 0; i < n; i += 6) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, n); c.stroke(); } grain(c, n, 0.18, 91);
  }),
};
const cache = new Map<TexId, THREE.CanvasTexture>();
export function getTex(id: TexId): THREE.CanvasTexture { let t = cache.get(id); if (!t) { t = makers[id](); cache.set(id, t); } return t; }
export function disposeTextures() { for (const t of cache.values()) t.dispose(); cache.clear(); }
