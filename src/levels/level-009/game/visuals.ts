import { WATER_LAYER } from "./mirror";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { atlas, surface } from "./light";
import type { Arr } from "./mesher";
import type { Tree } from "./world";
import { SURFACES, paintSurface, type Painted } from "./textures";
import { RNG } from "./core";

type G = CanvasRenderingContext2D;

export class Art {
  mats = new Map<string, THREE.ShaderMaterial>();
  private tex: THREE.Texture[] = [];
  private layer = new Map<string, number>(); private stack!: THREE.ShaderMaterial;
  private rnd = new RNG(90210);
  private relief = new Map<string, Painted>();
  glow: THREE.Texture; soft: THREE.Texture;
  trees: { near: [THREE.BufferGeometry, string][]; far: [THREE.BufferGeometry, string][] }[][] = [];

  private canvas(w: number, h: number, draw: (g: G) => void, repeat = true, srgb = true) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d")!);
    const t = new THREE.CanvasTexture(c);
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8;
    this.tex.push(t);
    return t;
  }
  private grey(v: number, a = 1) { return `rgba(${v | 0},${v | 0},${v | 0},${a})`; }
  private speckle(g: G, s: number, base: number, spread: number, n: number, size = 2) {
    const r = this.rnd;
    g.fillStyle = this.grey(base); g.fillRect(0, 0, s, s);
    for (let i = 0; i < n; i++) { g.fillStyle = this.grey(base + r.range(-spread, spread)); g.fillRect(r.range(0, s), r.range(0, s), r.range(1, size), r.range(1, size)); }
  }
  private stains(g: G, s: number, n: number, a: number, size: number) {
    const r = this.rnd;
    for (let i = 0; i < n; i++) {
      const x = r.range(0, s), y = r.range(0, s), q = r.range(size * 0.4, size), gr = g.createRadialGradient(x, y, 0, x, y, q);
      gr.addColorStop(0, `rgba(30,28,22,${a})`); gr.addColorStop(1, "rgba(30,28,22,0)");
      g.fillStyle = gr; g.fillRect(x - q, y - q, q * 2, q * 2);
    }
  }
  constructor() {
    const r = this.rnd, S = 256;
    const add = (name: string, t: THREE.Texture, opt: Parameters<typeof surface>[1] = {}) => this.mats.set(name, surface(t, opt));
    const made = (name: string, opt: Parameters<typeof surface>[1] = {}) => {
      const p = paintSurface(SURFACES[name]);
      this.relief.set(name, p);
      add(name, this.canvas(p.size, p.size, (g) => { const img = g.createImageData(p.size, p.size); for (let y = 0; y < p.size; y++) img.data.set(p.rgb.subarray(y * p.size * 4, (y + 1) * p.size * 4), (p.size - 1 - y) * p.size * 4); g.putImageData(img, 0, 0); }), opt);
    };
    made("asphalt", { wet: true, ground: true, gloss: 0.75 });
    made("gutter", { wet: true, ground: true, gloss: 0.5 });
    made("stone", { wet: true, ground: true, gloss: 0.12 });
    add("grass", this.canvas(S, S, (g) => {
      this.speckle(g, S, 58, 26, 5000, 3);
      for (let i = 0; i < 2600; i++) { const x = r.range(0, S), y = r.range(0, S); g.strokeStyle = this.grey(r.range(60, 150), 0.7); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-4, 4), y - r.range(3, 9)); g.stroke(); }
      this.stains(g, S, 10, 0.45, 50);
    }), { ground: true });
    made("gravel", { ground: true, gloss: 0.1 });
    made("clap", { gloss: 0 });
    made("shingle");
    made("brick");
    made("roof", { gloss: 0.06 });
    made("wood");
    made("floor", { gloss: 0.05 });
    made("plaster");
    add("tile", this.canvas(S, S, (g) => { g.fillStyle = this.grey(110); g.fillRect(0, 0, S, S); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = this.grey(r.range(190, 230)); g.fillRect(i * 32 + 1.5, j * 32 + 1.5, 29, 29); } this.stains(g, S, 8, 0.22, 30); }), { gloss: 0.2 });
    add("fabric", this.canvas(128, 128, (g) => { this.speckle(g, 128, 200, 30, 2000); for (let i = 0; i < 128; i += 3) { g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(i, 0, 1, 128); g.fillRect(0, i, 128, 1); } }));
    add("paint", this.canvas(S, S, (g) => { this.speckle(g, S, 215, 14, 3000); for (let i = 0; i < 40; i++) { g.fillStyle = this.grey(r.range(80, 255), 0.25); g.fillRect(r.range(0, S), r.range(0, S), r.range(4, 24), 1); } this.stains(g, S, 5, 0.2, 40); }), { gloss: 0.04 });
    add("metal", this.canvas(128, 128, (g) => { g.fillStyle = this.grey(190); g.fillRect(0, 0, 128, 128); for (let i = 0; i < 500; i++) { g.fillStyle = this.grey(r.range(130, 245), 0.35); g.fillRect(r.range(0, 128), r.range(0, 128), r.range(5, 40), 1); } this.stains(g, 128, 6, 0.4, 20); }), { gloss: 0.18 });
    add("enamel", this.canvas(128, 128, (g) => { this.speckle(g, 128, 232, 6, 800); this.stains(g, 128, 4, 0.14, 24); }), { gloss: 0.14 });
    add("screen", this.canvas(64, 64, (g) => { const gr = g.createLinearGradient(0, 0, 64, 64); gr.addColorStop(0, "#ddd"); gr.addColorStop(0.45, "#999"); gr.addColorStop(0.5, "#fff"); gr.addColorStop(0.6, "#888"); gr.addColorStop(1, "#bbb"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }), { gloss: 0.6 });
    const white = this.canvas(8, 8, (g) => { g.fillStyle = "#fff"; g.fillRect(0, 0, 8, 8); });
    add("leaf", this.canvas(128, 128, (g) => { this.speckle(g, 128, 150, 90, 1800, 4); }), { two: true });
    add("glow", white, { glow: 1.6 });
    add("water", white, { water: true, ground: true, poly: 1 });
    const glass = surface(white, { gloss: 0.04 });
    glass.transparent = true; glass.depthWrite = false;
    glass.defines.GLASS = "";
    this.mats.set("glass", glass);
    made("bark");
    const leafShape = (g: G, x: number, y: number, a: number, len: number, w: number) => { g.beginPath(); g.ellipse(x, y, len, w, a, 0, 7); g.fill(); };
    add("litter", this.canvas(64, 64, (g) => {
      g.fillStyle = "#e8e8e8"; g.beginPath();
      for (let i = 0; i <= 14; i++) { const a = (i / 14) * 6.283, q = i % 2 ? 29 : 17; const x = 32 + Math.cos(a) * q, y = 32 + Math.sin(a) * q * 0.8; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.fill(); g.strokeStyle = "#888"; g.lineWidth = 2; g.beginPath(); g.moveTo(4, 32); g.lineTo(58, 32); g.stroke();
    }, false), { cutout: true, two: true, ground: true, gloss: 0.12 });
    const blades = (n: number, heads: boolean) => (g: G) => {
      for (let i = 0; i < n; i++) {
        const x = r.range(20, 108), tip = x + r.range(-24, 24), h = r.range(40, 122);
        g.strokeStyle = this.grey(r.range(140, 250)); g.lineWidth = r.range(1.4, 3.2);
        g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x, 128 - h * 0.6, tip, 128 - h); g.stroke();
        if (heads && r.chance(0.5)) { g.fillStyle = "#eee"; leafShape(g, tip, 128 - h, r.range(1.2, 2), 7, 2.6); }
      }
    };
    add("tuft", this.canvas(128, 128, blades(46, false), false), { cutout: true, two: true });
    add("crop", this.canvas(128, 128, blades(38, true), false), { cutout: true, two: true, sway: true });
    add("leaves", this.canvas(128, 128, (g) => { for (let i = 0; i < 90; i++) { g.fillStyle = this.grey(r.range(130, 255)); leafShape(g, 64 + r.range(-50, 50), 64 + r.range(-50, 50), r.range(0, 3.14), r.range(6, 11), r.range(2.5, 5)); } }, false), { cutout: true, two: true, sway: true, gloss: 0 });
    add("needles", this.canvas(128, 128, (g) => {
      g.strokeStyle = this.grey(150); g.lineWidth = 3; g.beginPath(); g.moveTo(0, 64); g.lineTo(120, 64); g.stroke();
      for (let x = 4; x < 122; x += 3) for (const s of [-1, 1]) { const len = (1 - x / 150) * r.range(26, 56); g.strokeStyle = this.grey(r.range(140, 255)); g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, 64); g.lineTo(x + len * 0.55, 64 + s * len); g.stroke(); }
    }, false), { cutout: true, two: true, sway: true });
    add("chain", this.canvas(64, 64, (g) => { g.strokeStyle = "#fff"; g.lineWidth = 4; for (let i = -64; i <= 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } }), { cutout: true, two: true });
    const arrow = (g: G, wob: number) => {
      g.beginPath(); g.moveTo(14, 56 + r.range(-wob, wob)); g.lineTo(74, 56); g.lineTo(74, 34); g.lineTo(116, 64); g.lineTo(74, 94); g.lineTo(74, 72); g.lineTo(14, 72); g.closePath();
    };
    add("arrow", this.canvas(128, 128, (g) => { g.fillStyle = "#fff"; arrow(g, 0); g.fill(); }, false), { cutout: true, two: true, poly: 2 });
    add("scratch", this.canvas(128, 256, (g) => {
      const line = (x0: number, y0: number, x1: number, y1: number) => { for (let k = 0; k < 7; k++) { g.strokeStyle = this.grey(r.range(190, 255)); g.lineWidth = r.range(1.5, 4); g.beginPath(); g.moveTo(x0 + r.range(-6, 6), y0 + r.range(-5, 5)); g.lineTo(x1 + r.range(-5, 5), y1 + r.range(-5, 5)); g.stroke(); } };
      line(64, 236, 64, 30); line(64, 26, 22, 88); line(64, 26, 106, 88);
    }, false), { cutout: true, two: true, poly: 2 });
    add("plain", white, { gloss: 0.1 });

    this.glow = this.canvas(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.06, "rgba(255,255,255,0.85)"); gr.addColorStop(0.16, "rgba(255,255,255,0.2)"); gr.addColorStop(0.5, "rgba(255,255,255,0.04)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }, false);
    this.soft = this.canvas(128, 128, (g) => {
      for (let i = 0; i < 46; i++) { const x = 64 + r.range(-38, 38), y = 64 + r.range(-18, 18), q = r.range(10, 26), gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, "rgba(255,255,255,0.16)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(x - q, y - q, q * 2, q * 2); }
    }, false);
    this.makeAtlas();
    this.makeTrees();
  }

  private makeAtlas() {
    const names = ["plain", "asphalt", "gutter", "stone", "grass", "gravel", "clap", "shingle", "brick", "roof", "wood", "floor", "plaster", "tile", "fabric", "paint", "metal", "enamel", "screen", "bark"];
    const S = 512, data = new Uint8Array(S * S * 4 * names.length);
    const c = document.createElement("canvas"); c.width = c.height = S;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    const props: THREE.Vector4[] = [];
    names.forEach((n, i) => {
      const m = this.mats.get(n)!, src = (m.uniforms.map.value as THREE.CanvasTexture).image as HTMLCanvasElement;
      const p = this.relief.get(n), at = S * S * 4 * i;
      if (p && p.size === S) data.set(p.rgb, at);
      else { g.clearRect(0, 0, S, S); g.drawImage(src, 0, 0, S, S); data.set(g.getImageData(0, 0, S, S).data, at); }
      for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k++) data[at + k * 4 + 3] = p ? p.height[Math.floor((y * p.size) / S) * p.size + Math.floor((x * p.size) / S)] : 255;
      if (p && p.size !== S) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const q = (Math.floor((y * p.size) / S) * p.size + Math.floor((x * p.size) / S)) * 4; data.set(p.rgb.subarray(q, q + 3), at + (y * S + x) * 4); }
      props.push(new THREE.Vector4(m.uniforms.uGloss.value as number, "WET" in m.defines ? 1 : 0, "GROUND" in m.defines ? 1 : 0, p ? SURFACES[n].depth : 0));
      this.layer.set(n, i);
    });
    const t = new THREE.DataArrayTexture(data, S, S, names.length);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    this.tex.push(t);
    this.stack = atlas(t, props);
  }
  geometry(a: Arr): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const put = (name: string, data: number[], n: number) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), n));
    put("position", a.pos, 3); put("normal", a.nor, 3); put("uv", a.uv, 2); put("tint", a.col, 3); put("aux", a.aux, 2);
    return g;
  }
  meshes(layer: Map<string, Arr>): THREE.Group {
    const group = new THREE.Group();
    const solid: [Arr, number][] = [];
    for (const [name, a] of layer) {
      if (!a.pos.length) continue;
      const id = this.layer.get(name);
      if (id !== undefined) { solid.push([a, id]); continue; }
      const m = new THREE.Mesh(this.geometry(a), this.mats.get(name) ?? this.mats.get("plain")!);
      if (name === "glass") m.renderOrder = 2;
      if (name === "water") { m.renderOrder = 1; m.layers.set(WATER_LAYER); }
      group.add(m);
    }
    if (solid.length) {
      const n = solid.reduce((t, [a]) => t + a.pos.length / 3, 0);
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), aux = new Float32Array(n * 2);
      let at = 0;
      for (const [a, id] of solid) {
        pos.set(a.pos, at * 3); nor.set(a.nor, at * 3); uv.set(a.uv, at * 2); col.set(a.col, at * 3); aux.set(a.aux, at * 2);
        const end = at + a.pos.length / 3;
        for (let i = at; i < end; i++) aux[i * 2 + 1] = id;
        at = end;
      }
      const g = new THREE.BufferGeometry();
      for (const [name, data, size] of [["position", pos, 3], ["normal", nor, 3], ["uv", uv, 2], ["tint", col, 3], ["aux", aux, 2]] as const) g.setAttribute(name, new THREE.BufferAttribute(data, size));
      group.add(new THREE.Mesh(g, this.stack));
    }
    return group;
  }
  adopt(g: THREE.BufferGeometry) {
    const n = g.getAttribute("position").count;
    g.setAttribute("tint", g.getAttribute("color") ?? new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.7), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute("aux", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    return g;
  }

  private makeTrees() {
    const r = new RNG(4321);
    const make = () => ({ pos: [], nor: [], uv: [], col: [], aux: [] }) as Arr;
    const vert = (a: Arr, p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, c: THREE.Color) => { a.pos.push(p.x, p.y, p.z); a.nor.push(n.x, n.y, n.z); a.uv.push(u, v); a.col.push(c.r, c.g, c.b); a.aux.push(0, 0); };
    const card = (a: Arr, at: THREE.Vector3, u: THREE.Vector3, w: THREE.Vector3, col: THREE.Color) => {
      const n = new THREE.Vector3().crossVectors(w, u).normalize(); if (n.y < 0) n.negate();
      const p = [at.clone().addScaledVector(w, -0.5), at.clone().add(u).addScaledVector(w, -0.5), at.clone().add(u).addScaledVector(w, 0.5), at.clone().addScaledVector(w, 0.5)];
      const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (const i of [0, 1, 2, 0, 2, 3]) vert(a, p[i], n, uv[i][0], uv[i][1], col);
    };
    const limb = (a: Arr, p: THREE.Vector3, q: THREE.Vector3, r0: number, r1: number, col: THREE.Color, seg = 6) => {
      const d = q.clone().sub(p).normalize(), s = new THREE.Vector3(d.y > 0.9 ? 1 : 0, d.y > 0.9 ? 0 : 1, 0).cross(d).normalize(), t = d.clone().cross(s);
      for (let i = 0; i < seg; i++) {
        const [x, y] = [(i / seg) * 6.283, ((i + 1) / seg) * 6.283];
        const nx = s.clone().multiplyScalar(Math.cos(x)).addScaledVector(t, Math.sin(x)), ny = s.clone().multiplyScalar(Math.cos(y)).addScaledVector(t, Math.sin(y));
        const v = [[p.clone().addScaledVector(nx, r0), nx, i / seg, 0], [p.clone().addScaledVector(ny, r0), ny, (i + 1) / seg, 0], [q.clone().addScaledVector(ny, r1), ny, (i + 1) / seg, 1], [q.clone().addScaledVector(nx, r1), nx, i / seg, 1]] as const;
        for (const k of [0, 1, 2, 0, 2, 3]) vert(a, v[k][0], v[k][1], v[k][2], v[k][3] * 2, col);
      }
    };
    const rand = () => new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize();
    const geo = (a: Arr) => this.geometry(a);
    const silhouettes = [0, 1, 2].map((kind) => this.canvas(128, 256, (g) => {
      g.strokeStyle = g.fillStyle = "#fff";
      if (kind === 0) { for (let y = 14; y < 236; y += 3.4) { const w = (y - 6) * 0.25; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(64 + r.range(-w, w), y + r.range(-4, 4), r.range(3, 9), r.range(1.5, 3), r.range(-0.5, 0.5), 0, 7); g.fill(); } } g.fillRect(61, 224, 6, 32); }
      else {
        const twig = (x: number, y: number, a: number, len: number, w: number, n: number) => {
          const ex = x + Math.sin(a) * len, ey = y - Math.cos(a) * len; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
          if (n) for (let i = 0; i < 3; i++) twig(ex, ey, a + r.range(-0.9, 0.9), len * 0.73, w * 0.6, n - 1);
          else if (kind === 1) for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(ex + r.range(-11, 11), ey + r.range(-10, 10), r.range(2, 5), r.range(1.5, 3), r.range(0, 6), 0, 7); g.fill(); }
        };
        twig(64, 256, 0, 74, 7, 4);
      }
    }, false));
    const sheet = this.canvas(384, 256, (g) => silhouettes.forEach((t, i) => g.drawImage(t.image as HTMLCanvasElement, i * 128, 0)), false);
    this.mats.set("sil", surface(sheet, { cutout: true, two: true }));
    const flat = (kind: number, w: number, h: number, col: THREE.Color) => {
      const a = make();
      for (const [dx, dz] of [[w / 2, 0], [0, w / 2]]) {
        const n = new THREE.Vector3(dz ? 1 : 0, 0.35, dx ? 1 : 0).normalize();
        const p = [new THREE.Vector3(-dx, -0.15, -dz), new THREE.Vector3(dx, -0.15, dz), new THREE.Vector3(dx, h, dz), new THREE.Vector3(-dx, h, -dz)];
        const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
        for (const i of [0, 1, 2, 0, 2, 3]) vert(a, p[i], n, (kind + uv[i][0] * 0.98 + 0.01) / 3, uv[i][1], col);
      }
      return geo(a);
    };
    const bark = new THREE.Color(0.055, 0.04, 0.03), pale = new THREE.Color(0.42, 0.44, 0.36);
    const up = new THREE.Vector3(0, 1, 0);
    for (let kind = 0; kind < 4; kind++) {
      this.trees[kind] = [];
      for (let variant = 0; variant < 2; variant++) {
        const wood = make(), leaf = make();
        if (kind === 0) {
          const h = variant ? 11.5 : 9;
          limb(wood, new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0, h, 0), 0.2, 0.02, bark, 8);
          for (let y = 1.3; y < h - 0.2; y += 0.34) {
            const reach = (h - y) * (variant ? 0.24 : 0.29) + 0.25, n = y > h - 2 ? 4 : 6;
            for (let i = 0; i < n; i++) {
              const a = (i / n) * 6.283 + y * 2.4 + r.range(-0.3, 0.3), len = reach * r.range(0.75, 1.15);
              const u = new THREE.Vector3(Math.cos(a) * len, -len * r.range(0.22, 0.45), Math.sin(a) * len);
              const w = new THREE.Vector3(-Math.sin(a), r.range(-0.25, 0.25), Math.cos(a)).multiplyScalar(len * 0.66);
              card(leaf, new THREE.Vector3(0, y + r.range(-0.1, 0.1), 0), u, w, new THREE.Color(0.045, 0.1, 0.06).multiplyScalar(r.range(0.75, 1.4)));
            }
          }
          card(leaf, new THREE.Vector3(0, h - 0.6, 0), up.clone().multiplyScalar(1.1), new THREE.Vector3(0.6, 0, 0), new THREE.Color(0.05, 0.1, 0.06));
        } else if (kind === 3) {
          for (let i = 0; i < 90; i++) {
            const d = rand(), at = new THREE.Vector3(d.x * 0.55, 0.38 + d.y * 0.4, d.z * 0.55), u = rand().multiplyScalar(0.42);
            card(leaf, at, u, new THREE.Vector3().crossVectors(u, rand()).normalize().multiplyScalar(0.42), new THREE.Color(0.05, 0.1, 0.035).multiplyScalar(r.range(0.6, 1.5)));
          }
          for (let i = 0; i < 4; i++) limb(wood, new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(r.range(-0.3, 0.3), 0.5, r.range(-0.3, 0.3)), 0.035, 0.012, bark, 4);
        } else {
          const col = kind === 2 ? pale : bark;
          const tones = variant ? [new THREE.Color(0.34, 0.12, 0.02), new THREE.Color(0.2, 0.05, 0.015)] : [new THREE.Color(0.24, 0.17, 0.025), new THREE.Color(0.1, 0.12, 0.025)];
          const branch = (p: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, depth: number) => {
            const e = p.clone().addScaledVector(d, len);
            limb(wood, p, e, rad, rad * 0.62, col, depth > 1 ? 7 : 4);
            if (!depth) {
              if (kind === 1) for (let i = 0; i < 24; i++) {
                const at = e.clone().add(rand().multiplyScalar(r.range(0.1, 0.95))), u = rand().multiplyScalar(0.55);
                card(leaf, at, u, new THREE.Vector3().crossVectors(u, rand()).normalize().multiplyScalar(0.55), tones[i % 2].clone().multiplyScalar(r.range(0.7, 1.3)));
              }
              else for (let i = 0; i < 3; i++) { const t = d.clone().add(rand().multiplyScalar(0.9)).normalize(); limb(wood, e, e.clone().addScaledVector(t, r.range(0.25, 0.6)), rad * 0.5, 0.004, col, 3); }
              return;
            }
            for (let i = 0; i < 3; i++) {
              const nd = d.clone().add(new THREE.Vector3(r.range(-0.9, 0.9), r.range(-0.15, 0.6), r.range(-0.9, 0.9))).normalize();
              branch(i ? e : p.clone().lerp(e, 0.72), nd, len * 0.74, rad * 0.56, depth - 1);
            }
          };
          const h = kind === 2 ? 2.3 : 2.7;
          branch(new THREE.Vector3(0, -0.15, 0), up.clone(), h, h * 0.075, 3);
        }
        const h = kind === 0 ? (variant ? 11.5 : 9) : kind === 3 ? 1.1 : 7;
        const farCol = kind === 0 ? new THREE.Color(0.04, 0.085, 0.052) : kind === 1 ? new THREE.Color(0.14, 0.08, 0.02) : kind === 2 ? pale.clone() : new THREE.Color(0.04, 0.08, 0.03);
        const near: [THREE.BufferGeometry, string][] = [[geo(wood), "bark"]];
        if (leaf.pos.length) near.push([geo(leaf), kind === 0 ? "needles" : "leaves"]);
        this.trees[kind][variant] = { near, far: kind === 3 ? [] : [[flat(kind, h * (kind === 0 ? 0.52 : 0.85), h, farCol), "sil"]] };
      }
    }
  }

  forest(trees: Tree[], far: boolean): THREE.Group {
    const group = new THREE.Group(), d = new THREE.Object3D();
    if (far) {
      const parts: THREE.BufferGeometry[] = [];
      for (const t of trees) {
        const proto = this.trees[t.kind][Math.floor(Math.abs(t.x * 7 + t.z * 3)) & 1].far[0];
        if (!proto) continue;
        d.position.set(t.x, t.y, t.z); d.rotation.set(0, t.rot, 0); d.scale.setScalar(t.s); d.updateMatrix();
        parts.push(proto[0].clone().applyMatrix4(d.matrix));
      }
      if (parts.length) { group.add(new THREE.Mesh(mergeGeometries(parts)!, this.mats.get("sil")!)); for (const p of parts) p.dispose(); }
      return group;
    }
    for (let kind = 0; kind < 4; kind++) for (let v = 0; v < 2; v++) {
      const list = trees.filter((t) => t.kind === kind && (Math.floor(Math.abs(t.x * 7 + t.z * 3)) & 1) === v);
      if (!list.length) continue;
      for (const [geo, mat] of this.trees[kind][v].near) {
        const m = new THREE.InstancedMesh(geo, this.mats.get(mat)!, list.length);
        list.forEach((t, i) => { d.position.set(t.x, t.y, t.z); d.rotation.set(0, t.rot, 0); d.scale.setScalar(t.s); d.updateMatrix(); m.setMatrixAt(i, d.matrix); });
        m.computeBoundingSphere();
        group.add(m);
      }
    }
    return group;
  }

  dispose() {
    for (const t of this.tex) t.dispose();
    for (const m of this.mats.values()) m.dispose();
    this.stack.dispose();
    for (const k of this.trees) for (const v of k) for (const [g] of [...v.near, ...v.far]) g.dispose();
  }
}
