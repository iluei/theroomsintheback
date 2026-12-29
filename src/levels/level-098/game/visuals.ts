// Canvas textures, materials, sky with moon, environment reflections, light-reactive particles. No image files.
import * as THREE from "three";
import { ATLAS, ATLAS_SIZE, hash01 } from "./core";
import type { Mat } from "./mesher";

export const FOG_COLOR = 0x000000;
export const MOON_DIR = new THREE.Vector3(0.3, 0.55, 0.78).normalize();
const cvs = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; };
const tex = (c: HTMLCanvasElement, rx: number, ry: number, srgb = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const noise = (g: CanvasRenderingContext2D, w: number, h: number, a: number, seed: number) => { for (let i = 0; i < w * h / 6; i++) { const v = hash01(seed, i) * 255; g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(hash01(seed, i, 1) * w, hash01(seed, i, 2) * h, 2, 2); } };

function bricks(w: number, h: number, cols: number, rows: number, mortar: string, lo: number, hi: number, seed: number, grit = 0.12) {
  const [c, g] = cvs(w, h); g.fillStyle = mortar; g.fillRect(0, 0, w, h);
  const bw = w / cols, bh = h / rows, gap = Math.max(1.5, bh * 0.14);
  for (let r = 0; r < rows; r++) for (let k = -1; k < cols; k++) {
    const off = (r % 2) * bw * 0.5, v = lo + (hi - lo) * hash01(seed, r, k), x = k * bw + off;
    g.fillStyle = `rgb(${v * 255 | 0},${v * 255 * (0.97 + hash01(seed, r, k, 3) * 0.06) | 0},${v * 255 * (0.94 + hash01(seed, r, k, 4) * 0.08) | 0})`;
    g.fillRect(x + gap / 2, r * bh + gap / 2, bw - gap, bh - gap);
  }
  noise(g, w, h, grit, seed + 5); return c;
}
function plain(base: string, a: number, seed: number, size = 256) { const [c, g] = cvs(size, size); g.fillStyle = base; g.fillRect(0, 0, size, size); noise(g, size, size, a, seed); return c; }
function clapboard() { const [c, g] = cvs(256, 256); for (let i = 0; i < 8; i++) { const v = 205 + hash01(4, i) * 40; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, i * 32, 256, 30); g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(0, i * 32 + 30, 256, 2); g.fillStyle = "rgba(255,255,255,0.15)"; g.fillRect(0, i * 32, 256, 2); } noise(g, 256, 256, 0.12, 6); return c; }
function flags() { const [c, g] = cvs(256, 256); g.fillStyle = "#555"; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const v = 150 + hash01(7, i, j) * 60; g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.fillRect(i * 85 + 2, j * 85 + 2, 81, 81); } noise(g, 256, 256, 0.18, 7); return c; }
function pressedTin() { const [c, g] = cvs(256, 256); g.fillStyle = "#ddd6b0"; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, 0.22, 12); g.strokeStyle = "#8d865f"; g.lineWidth = 5; g.strokeRect(0, 0, 256, 256); return c; }
function grime(c: HTMLCanvasElement, seed: number) { const g = c.getContext("2d")!, w = c.width, h = c.height; for (let i = 0; i < 70; i++) { const x = hash01(seed, i) * w, y = hash01(seed, i, 1) * h, r = 8 + hash01(seed, i, 2) * 45, pale = hash01(seed, i, 3) > 0.75, gr = g.createRadialGradient(x, y, 1, x, y, r); gr.addColorStop(0, pale ? "rgba(235,230,215,0.22)" : "rgba(25,18,12,0.28)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } return c; }
function quarry() { const c = bricks(256, 256, 4, 8, "#5d5240", 0.5, 0.72, 91, 0.2), g = c.getContext("2d")!; g.globalCompositeOperation = "multiply"; g.fillStyle = "#a88a72"; g.fillRect(0, 0, 256, 256); return c; }
function stained() { const c = plain("#e2ddc8", 0.12, 41), g = c.getContext("2d")!; for (let i = 0; i < 14; i++) { const x = 30 + hash01(13, i) * 196, y = 30 + hash01(13, i, 1) * 196, gr = g.createRadialGradient(x, y, 1, x, y, 28); gr.addColorStop(0, "rgba(110,90,50,0.09)"); gr.addColorStop(1, "rgba(110,90,50,0)"); g.fillStyle = gr; g.fillRect(x - 28, y - 28, 56, 56); } return c; }
function subway() { const [c, g] = cvs(256, 256); g.fillStyle = "#c8c8be"; g.fillRect(0, 0, 256, 256); for (let r = 0; r < 8; r++) for (let k = 0; k < 4; k++) { const v = 232 + hash01(3, r, k) * 20; g.fillStyle = `rgb(${v},${v},${v - 6})`; g.fillRect(k * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28); } return c; }
function wood() { const [c, g] = cvs(256, 256); g.fillStyle = "#a08060"; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${40 + hash01(8, i) * 40},${20 + hash01(8, i, 1) * 20},10,0.18)`; g.lineWidth = 1 + hash01(8, i, 2) * 2; g.beginPath(); g.moveTo(0, hash01(8, i, 3) * 256); g.bezierCurveTo(80, hash01(8, i, 4) * 256, 160, hash01(8, i, 5) * 256, 256, hash01(8, i, 6) * 256); g.stroke(); } return c; }

function atlas() {
  const [c, g] = cvs(ATLAS_SIZE, ATLAS_SIZE); g.fillStyle = "#555"; g.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  const R = (k: string) => ATLAS[k];
  { const [x, y, w, h] = R("menu"); g.fillStyle = "#1d2a24"; g.fillRect(x, y, w, h); g.strokeStyle = "#8a6a3a"; g.lineWidth = 8; g.strokeRect(x + 4, y + 4, w - 8, h - 8);
    g.fillStyle = "#e9e4cf"; g.font = "bold 34px 'Sorts Mill Goudy', serif"; g.fillText("TODAY", x + 28, y + 52); g.font = "24px 'Sorts Mill Goudy', serif";
    ["Eggs any style ........ 1.20", "Hash browns ........... .60", "Pancakes (3) .......... 1.45", "Bacon, sausage ........ 1.10", "Coffee, refills ....... FREE", "Pie of the day ........ ??", "Ask for ________ ...... 2.00"].forEach((t, i) => g.fillText(t, x + 28, y + 96 + i * 38, w - 56)); }
  for (let i = 0; i < 4; i++) { const [x, y, w, h] = R("photo" + i); g.fillStyle = "#3a2a1c"; g.fillRect(x, y, w, h); g.fillStyle = "#b9ad90"; g.fillRect(x + 10, y + 10, w - 20, h - 20);
    for (let k = 0; k < 3; k++) { const px = x + 30 + k * 34, py = y + 90, gr = g.createRadialGradient(px, py - 20, 2, px, py - 20, 24); gr.addColorStop(0, "rgba(130,90,70,0.9)"); gr.addColorStop(1, "rgba(130,90,70,0)"); g.fillStyle = gr; g.fillRect(px - 26, py - 46, 52, 52); g.fillStyle = "rgba(60,60,70,0.8)"; g.fillRect(px - 14, py + 2, 28, 46); } }
  { const [x, y, w, h] = R("poster0"); g.fillStyle = "#c9a24a"; g.fillRect(x, y, w, h); g.fillStyle = "#6a2a20"; g.font = "bold 64px 'Sorts Mill Goudy', serif"; g.fillText("PIE", x + 70, y + 110); g.font = "26px 'Sorts Mill Goudy', serif"; g.fillText("fresh every morning", x + 22, y + 160, w - 44); g.beginPath(); g.arc(x + 128, y + 235, 62, 0, 7); g.fillStyle = "#b9803a"; g.fill(); g.fillStyle = "#8a5a28"; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(x + 128 + Math.cos(i) * 40, y + 235 + Math.sin(i) * 40, 6, 0, 7); g.fill(); } }
  { const [x, y, w, h] = R("poster1"); g.fillStyle = "#2a3a4a"; g.fillRect(x, y, w, h); g.fillStyle = "#e8e0c0"; g.font = "bold 40px 'Sorts Mill Goudy', serif"; g.fillText("DOWNTOWN", x + 22, y + 70, w - 44); g.font = "italic 28px 'Sorts Mill Goudy', serif"; g.fillText("open all hours", x + 40, y + 120); for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(232,224,192,${0.3 + (i % 3) * 0.2})`; g.fillRect(x + 20 + i * 24, y + 280 - (10 + hash01(5, i) * 120), 18, 10 + hash01(5, i) * 120); } }
  { const [x, y, w, h] = R("clock"); g.fillStyle = "#e9e3cf"; g.beginPath(); g.arc(x + w / 2, y + h / 2, 90, 0, 7); g.fill(); g.strokeStyle = "#222"; g.lineWidth = 8; g.stroke(); g.lineWidth = 4; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(x + 96 + Math.sin(a) * 76, y + 96 - Math.cos(a) * 76); g.lineTo(x + 96 + Math.sin(a) * 84, y + 96 - Math.cos(a) * 84); g.stroke(); }
    g.lineWidth = 7; g.beginPath(); g.moveTo(x + 96, y + 96); g.lineTo(x + 96 + Math.sin(1.7) * 48, y + 96 - Math.cos(1.7) * 48); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(x + 96, y + 96); g.lineTo(x + 96 + Math.sin(0.4) * 70, y + 96 - Math.cos(0.4) * 70); g.stroke(); }
  for (const [k, t] of [["restW", "WOMEN"], ["restM", "MEN"], ["plate", "RESTROOMS  \u2192"]] as const) { const [x, y, w, h] = R(k); g.fillStyle = "#1c2a35"; g.fillRect(x, y, w, h); g.fillStyle = "#eee"; g.font = `bold ${k === "plate" ? 22 : 34}px 'Sorts Mill Goudy', serif`; g.textAlign = "center"; g.fillText(t, x + w / 2, y + h / 2 + 10, w - 14); g.textAlign = "left"; }
  { const [x, y, w, h] = R("mural"); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = "#cfcdb0"; g.fillRect(x, y, w, h);
    for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 30; i++) { const r = (k: number) => hash01(20 + layer, i, k), bw = 24 + r(0) * 44, bh = 50 + r(1) * (190 - layer * 50), bx = x + i * 36 + r(2) * 20, by = y + h - bh;
      g.fillStyle = ["#a3a488", "#75775f", "#474b3c"][layer]; g.fillRect(bx, by, bw, bh); if (r(3) > 0.6) { g.fillRect(bx + bw / 2 - 2, by - 26, 4, 26); } if (r(4) > 0.7) { g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + bw / 2, by - 22); g.lineTo(bx + bw, by); g.fill(); }
      g.strokeStyle = "rgba(25,28,20,0.85)"; g.lineWidth = 2; g.strokeRect(bx + 0.5, by, bw, bh); g.fillStyle = "rgba(235,232,200,0.6)"; for (let wy = by + 8; wy < y + h - 8; wy += 11) for (let wx = bx + 5; wx < bx + bw - 6; wx += 9) if (hash01(i, wx | 0, wy | 0) > 0.3) g.fillRect(wx, wy, 3, 5); }
    g.restore(); }
  { const [x, y, w, h] = R("neon"); g.fillStyle = "#24301f"; g.fillRect(x, y, w, h); g.shadowColor = "#f4ff5a"; g.shadowBlur = 12; g.fillStyle = "#faffb0"; g.font = "italic 40px 'Sorts Mill Goudy', serif"; g.textAlign = "center"; g.fillText("stay a while", x + w / 2, y + 56, w - 30); g.shadowBlur = 0; g.textAlign = "left"; }
  { const [x, y, w, h] = R("mirror"); const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, "#6c7c86"); gr.addColorStop(0.5, "#aebcc2"); gr.addColorStop(1, "#56646d"); g.fillStyle = gr; g.fillRect(x, y, w, h); g.strokeStyle = "#999"; g.lineWidth = 6; g.strokeRect(x + 3, y + 3, w - 6, h - 6); }
  { const [x, y, w, h] = R("open"); g.fillStyle = "#1a1210"; g.fillRect(x, y, w, h); g.fillStyle = "#ff5a4a"; g.font = "bold 70px 'Sorts Mill Goudy', serif"; g.fillText("OPEN", x + 10, y + 72); }
  { const [x, y, w, h] = R("pie"); g.fillStyle = "#6a2a20"; g.fillRect(x, y, w, h); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function signTexture() {
  const [c, g] = cvs(1024, 220); const gr = g.createLinearGradient(0, 0, 0, 220); gr.addColorStop(0, "#ffe35a"); gr.addColorStop(1, "#f2b92a"); g.fillStyle = gr; g.fillRect(0, 0, 1024, 220);
  g.strokeStyle = "#111"; g.lineWidth = 10; g.strokeRect(14, 14, 996, 192); g.fillStyle = "#101010"; g.font = "italic bold 150px 'Sorts Mill Goudy', serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("Downtown Diner", 512, 116, 920);
  g.fillStyle = "rgba(255,255,255,0.35)"; for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(30 + i * 25, 28, 3.5, 0, 7); g.arc(30 + i * 25, 192, 3.5, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function bladeTexture() {
  const [c, g] = cvs(400, 360); const gr = g.createLinearGradient(0, 0, 0, 360); gr.addColorStop(0, "#ffe35a"); gr.addColorStop(1, "#f0b524"); g.fillStyle = gr; g.fillRect(0, 0, 400, 360);
  g.strokeStyle = "#111"; g.lineWidth = 10; g.strokeRect(10, 10, 380, 340); g.fillStyle = "#101010"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "italic bold 74px 'Sorts Mill Goudy', serif"; g.fillText("Downtown", 200, 120, 320); g.fillText("Diner", 200, 215); g.font = "bold 36px 'Sorts Mill Goudy', serif"; g.fillText("EAT \u2022 OPEN", 200, 300);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function softSprite() { const [c, g] = cvs(64, 64); const gr = g.createRadialGradient(32, 32, 1, 32, 32, 31); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }

export interface Shared { mats: Record<string, THREE.Material>; glassNear: THREE.Material; glassFar: THREE.Material; disposables: { dispose(): void }[]; env: THREE.Texture; lampMats: THREE.MeshBasicMaterial[]; sky: THREE.Mesh; skyMat: THREE.ShaderMaterial; sprite: THREE.Texture }

export function createShared(renderer: THREE.WebGLRenderer): Shared {
  const d: { dispose(): void }[] = [];
  const T = (t: THREE.Texture) => { d.push(t); return t; };
  const std = (p: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...p }); d.push(m); return m; };
  const flat = (p: THREE.MeshBasicMaterialParameters) => { const m = new THREE.MeshBasicMaterial({ vertexColors: true, ...p }); d.push(m); return m; };
  const roadMap = T(tex(plain("#4a433a", 0.3, 73, 512), 1 / 2, 1 / 2));
  const mats: Record<string, THREE.Material> = {
    road: std({ map: roadMap, roughness: 0.8, metalness: 0.0, envMapIntensity: 0.3 }),
    paving: std({ map: T(tex(grime(flags(), 17), 1 / 1.5, 1 / 1.5)), roughness: 0.75 }),
    brick: std({ map: T(tex(grime(bricks(512, 512, 8, 24, "#8f877a", 0.45, 1, 31, 0.22), 33), 1 / 1.8, 1 / 1.8)), roughness: 0.88 }),
    plaster: std({ map: T(tex(stained(), 0.5, 0.5)), roughness: 0.95 }),
    timber: std({ map: T(tex(grime(clapboard(), 27), 1, 1 / 1.0)), roughness: 0.7 }),
    stone: std({ map: T(tex(plain("#bdb8ac", 0.2, 51), 0.8, 0.8)), roughness: 0.9 }),
    glass: std({ roughness: 0.05, metalness: 0.1, envMapIntensity: 1.6 }),
    tile: std({ map: T(tex(quarry(), 1 / 0.8, 1 / 0.8)), roughness: 0.95, envMapIntensity: 0.15 }),
    ceiling: std({ map: T(tex(pressedTin(), 1 / 0.6, 1 / 0.6)), roughness: 0.6 }),
    vinyl: std({ map: T(tex(plain("#e8e8e8", 0.08, 61), 1, 1)), roughness: 0.38, envMapIntensity: 0.9 }),
    metal: std({ roughness: 0.28, metalness: 0.7, envMapIntensity: 1.4 }),
    steel: std({ map: T(tex(plain("#d0d0d0", 0.12, 71), 1, 1)), roughness: 0.38, metalness: 0.6, envMapIntensity: 1.2 }),
    wood: std({ map: T(tex(wood(), 1 / 0.5, 1 / 0.5)), roughness: 0.55 }),
    floorwood: std({ map: T(tex(wood(), 1, 1)), roughness: 0.55 }),
    laminate: std({ map: T(tex(plain("#e0e0e0", 0.1, 81), 1, 1)), roughness: 0.3, envMapIntensity: 0.8 }),
    ceramic: std({ map: T(tex(subway(), 1 / 0.6, 1 / 0.6)), roughness: 0.25, envMapIntensity: 0.9 }),
    dark: std({ roughness: 1 }), roof: std({ roughness: 1 }),
    decal: std({ map: T(atlas()), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    sign: flat({ map: T(signTexture()), toneMapped: false }), blade: flat({ map: T(bladeTexture()), toneMapped: false }),
    lamp: flat({ toneMapped: false, fog: false, side: THREE.DoubleSide }), shade: flat({ transparent: true, opacity: 0.3, depthWrite: false }), glow: flat({}),
  };
  for (const k of ["sign", "blade", "lamp"]) (mats[k] as THREE.MeshBasicMaterial).color.setRGB(1, 1, 1);
  (mats.decal as THREE.MeshStandardMaterial).emissive = new THREE.Color(0x111008);
  const glassNear = std({ roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.12, depthWrite: false, envMapIntensity: 1.5 });
  const glassFar = flat({ toneMapped: false }); (glassFar as THREE.MeshBasicMaterial).color.setRGB(1.0, 0.86, 0.55);
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
  const pos = sky.geometry.attributes.position, col: number[] = [];
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 20, k = Math.max(0, y); col.push(0.02 + 0.03 * k, 0.04 + 0.05 * k, 0.09 + 0.12 * k); }
  sky.geometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); es.add(sky);
  for (const [x, y, z, c, s] of [[-12, 3, 0, 0xffb860, 7], [-12, 3, 9, 0xffa850, 5], [10, 12, 14, 0xaec4ff, 3]] as [number, number, number, number, number][]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(4), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); }
  const env = pm.fromScene(es, 0.03).texture; pm.dispose(); sky.geometry.dispose(); (sky.material as THREE.Material).dispose();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uMoon: { value: MOON_DIR.clone() }, uFog: { value: new THREE.Color(FOG_COLOR) } },
    vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `varying vec3 vD; uniform vec3 uMoon; uniform vec3 uFog;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      void main(){
        float y = clamp(vD.y, 0.0, 1.0);
        vec3 col = mix(uFog * 1.15, vec3(0.0), pow(y, 0.55));
        
        float d = dot(normalize(vD), normalize(uMoon));
        col += 0.0 * vec3(0.55,0.62,0.85) * (pow(max(d,0.0), 260.0) * 0.55 + pow(max(d,0.0), 22.0) * 0.07);
        float disc = smoothstep(0.99935, 0.99955, d); col = mix(col, vec3(0.86,0.9,1.0), disc);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  d.push(skyMat);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(235, 32, 16), skyMat); dome.renderOrder = -10; dome.frustumCulled = false; d.push(dome.geometry);
  return { mats, glassNear, glassFar, disposables: d, env, lampMats: [mats.lamp as THREE.MeshBasicMaterial, mats.sign as THREE.MeshBasicMaterial, mats.blade as THREE.MeshBasicMaterial], sky: dome, skyMat, sprite: T(softSprite()) };
}
export const MAT_ORDER: Mat[] = ["road", "paving", "brick", "plaster", "timber", "stone", "glass", "tile", "ceiling", "vinyl", "metal", "wood", "laminate", "ceramic", "dark", "decal", "sign", "blade", "lamp", "shade", "steel", "roof", "glow", "floorwood"];
