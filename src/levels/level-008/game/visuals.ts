import logoUrl from "../../../ui/meg-logo.png";
// Materials, canvas textures, baked props, water, glow colonies and atmosphere particles.
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { RNG, hash32, clamp } from "./core";
import { PALETTE, type Shader } from "./light";
import type { MeshData } from "./mesher";
import type { Lake, Prop, World } from "./world";
import { Kit, buildProp } from "../../../shared/objects/cave-props";
import { sign } from "../../../shared/objects/signs";

export function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!); return c;
}

function rockTexture() {
  const S = 512, r = new RNG(99);
  const c = canvas(S, S, (g) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, S, S);
    const wrap = (fn: (ox: number, oy: number) => void) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) fn(ox, oy); };
    for (const [n, size, a] of [[90, 60, 0.13], [500, 16, 0.14], [2600, 5, 0.16], [6000, 2, 0.2]]) for (let i = 0; i < n; i++) {
      const x = r.next() * S, y = r.next() * S, s = size * r.range(0.5, 1.4), light = r.chance(0.5);
      wrap((ox, oy) => { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, s); const v = light ? 255 : 0; gr.addColorStop(0, `rgba(${v},${v},${v},${a})`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = gr; g.beginPath(); g.ellipse(x + ox, y + oy, s, s * 0.7, 0, 0, 7); g.fill(); });
    }
    for (let i = 0; i < 34; i++) {
      let x = r.next() * S, y = r.next() * S, a = r.chance(0.6) ? r.range(-0.15, 0.15) : r.range(0, 6.28);
      const pts = [[x, y]];
      for (let k = 0; k < 14; k++) { a += r.range(-0.5, 0.5); x += Math.cos(a) * 9; y += Math.sin(a) * 9; pts.push([x, y]); }
      g.strokeStyle = `rgba(0,0,0,${r.range(0.08, 0.3)})`; g.lineWidth = r.range(0.6, 1.8);
      wrap((ox, oy) => { g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy))); g.stroke(); });
    }
  });
  const d = c.getContext("2d")!.getImageData(0, 0, S, S).data, out = new Uint8Array(S * S * 4);
  const h = (x: number, y: number) => d[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    out[i] = clamp(128 + (h(x - 1, y) - h(x + 1, y)) * 420, 0, 255);
    out[i + 1] = clamp(128 + (h(x, y - 1) - h(x, y + 1)) * 420, 0, 255);
    out[i + 2] = d[i]; out[i + 3] = 255;
  }
  const t = new THREE.DataTexture(out, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function glowTexture(core = 0.12) {
  const t = new THREE.CanvasTexture(canvas(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(core, "rgba(255,255,255,.75)"); gr.addColorStop(0.45, "rgba(255,255,255,.13)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }));
  return t;
}

export const COMMON = `
uniform vec3 uTorchPos, uTorchDir, uFog; uniform float uTorch, uTime, uFogD, uShadowOn; uniform sampler2D uShadow; uniform mat4 uShadowMat;
uniform vec4 uGlow[4]; uniform vec3 uExit;
float torchBeam(vec3 p, out vec3 l, out float dist){
  vec3 L = uTorchPos - p; dist = length(L); l = L / max(dist, 0.001);
  float c = dot(-l, uTorchDir);
  float beam = smoothstep(0.52, 0.96, c) * 0.3 + smoothstep(0.935, 0.996, c) * 0.7;
  return uTorch * beam / (1.0 + dist * dist * 0.022) * (1.0 - smoothstep(10.0, 22.0, dist));
}
float torchShadow(vec3 p){
  if (uShadowOn < 0.5) return 1.0;
  vec4 q = uShadowMat * vec4(p, 1.0); vec3 s = q.xyz / q.w * 0.5 + 0.5;
  if (q.w <= 0.0 || s.x < 0.01 || s.x > 0.99 || s.y < 0.01 || s.y > 0.99 || s.z > 1.0) return 1.0;
  float lit = 0.0;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i == 1) - float(i == 3), float(i == 0) - float(i == 2)) / 700.0; lit += step(s.z - 0.0006, textureLod(uShadow, s.xy + o, 0.0).r); }
  return lit * 0.25;
}
vec3 finish(vec3 c, vec3 p){
  float d = length(cameraPosition - p) * uFogD;
  c = mix(c, uFog, 1.0 - exp(-d * d));
  float g = 0.0; vec3 src = p;
  for (int i = 0; i < 4; i++) if (uGlow[i].w > 0.0) {
    float r = uGlow[i].w;
    vec3 s = uGlow[i].xyz + vec3(0.4 * r, 8.0, 0.3 * r);
    float k = 1.0 - smoothstep(0.3, 1.0, length((p - s) * vec3(1.0, 1.15, 1.0)) / (r * 1.7));
    if (k > g) { g = k; src = s; }
  }
  if (g > 0.0) {
    vec3 fn = normalize(cross(dFdx(p), dFdy(p)));
    float side = pow(max(dot(fn, normalize(src - p)), 0.0), 2.0);
    float grain = 0.55 + 0.9 * fract(sin(dot(floor(p * 7.0), vec3(12.9, 78.2, 37.7))) * 43758.5);
    c += vec3(0.0035, 0.0095, 0.0105) * g * g * side * 1.3 * grain * (1.0 - smoothstep(90.0, 170.0, length(cameraPosition - p)));
  }
  c *= mix(vec3(0.07, 0.16, 0.15), vec3(1.0), smoothstep(5.0, 34.0, length(p - uExit)));
  c = c / (1.0 + c * 0.42);
  return pow(max(c, 0.0), vec3(1.0 / 2.2)) + (fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23))) * 43758.5) - 0.5) / 255.0;
}
`;

export type Shared = Record<"uTorchPos" | "uTorchDir" | "uFog" | "uTorch" | "uTime" | "uFogD" | "uShadow" | "uShadowMat" | "uShadowOn" | "uGlow" | "uExit", THREE.IUniform>;
export function sharedUniforms(): Shared {
  return { uTorchPos: { value: new THREE.Vector3() }, uTorchDir: { value: new THREE.Vector3(0, 0, -1) }, uFog: { value: new THREE.Color(0.005, 0.012, 0.015) }, uTorch: { value: 1 }, uTime: { value: 0 }, uFogD: { value: 0.0095 }, uShadow: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uExit: { value: new THREE.Vector3(1e6, 0, 0) }, uGlow: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) } };
}

export function caveMaterial(shared: Shared, tex: THREE.Texture, detail: number, opts: { dyn?: boolean; color?: number[]; side?: THREE.Side } = {}) {
  return new THREE.ShaderMaterial({
    side: opts.side ?? THREE.FrontSide,
    defines: opts.dyn ? { DYN: 1 } : {},
    uniforms: { ...shared, uTex: { value: tex }, uDetail: { value: detail }, uCol: { value: new THREE.Vector3(...(opts.color ?? [0.3, 0.3, 0.3])) }, uAmb: { value: new THREE.Vector3(0.08, 0.1, 0.11) } },
    vertexShader: `
      #ifndef DYN
      attribute vec3 aCol; attribute vec3 aLit; attribute vec4 aExt;
      #endif
      uniform vec3 uCol, uAmb;
      varying vec3 vW, vN, vC, vL; varying vec4 vE;
      void main(){
        vec4 p = vec4(position, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vec4 w = modelMatrix * p; vW = w.xyz; vN = normalize(mat3(modelMatrix) * n);
        #ifdef DYN
          vC = uCol; vL = uAmb * (0.6 + 0.4 * vN.y); vE = vec4(0.9, 0.35, 0.0, 0.0);
        #else
          vC = aCol; vL = aLit * 2.0; vE = aExt;
        #endif
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform sampler2D uTex; uniform float uDetail;
      varying vec3 vW, vN, vC, vL; varying vec4 vE;
      ${COMMON}
      void main(){
        vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 bw = pow(abs(N), vec3(4.0)); bw /= bw.x + bw.y + bw.z;
        vec4 tx = texture2D(uTex, vW.zy * vec2(0.19, 0.31)), ty = texture2D(uTex, vW.xz * 0.23), tz = texture2D(uTex, vW.xy * vec2(0.19, 0.31));
        vec4 fx = texture2D(uTex, vW.zy * 1.13), fy = texture2D(uTex, vW.xz * 1.13), fz = texture2D(uTex, vW.xy * 1.13);
        vec2 dx = (tx.rg - 0.5) + (fx.rg - 0.5) * 0.7, dy = (ty.rg - 0.5) + (fy.rg - 0.5) * 0.7, dz = (tz.rg - 0.5) + (fz.rg - 0.5) * 0.7;
        N = normalize(N + (vec3(0.0, dx.y, dx.x) * bw.x + vec3(dy.x, 0.0, dy.y) * bw.y + vec3(dz.x, dz.y, 0.0) * bw.z) * uDetail * 2.1);
        float grain = tx.b * bw.x + ty.b * bw.y + tz.b * bw.z, fine = fx.b * bw.x + fy.b * bw.y + fz.b * bw.z;
        vec3 alb = vC * mix(1.0, clamp(0.15 + grain * 1.2 + (fine - 0.5) * 1.1, 0.25, 1.9), min(1.0, uDetail));
        float ao = vE.x, wet = vE.y, fire = vE.z * 2.0, moss = vE.w;
        float bed = (vW.y + 0.07 * vW.x - 0.045 * vW.z + (grain - 0.5) * 0.9 + sin(vW.x * 0.31) * sin(vW.z * 0.27) * 0.9 + sin(vW.x * 1.9 + vW.z * 1.3) * 0.07) * 2.1;
        float layer = fract(sin(floor(bed) * 91.7) * 437.5), seam = smoothstep(0.16, 0.0, fract(bed)) * step(0.55, layer) * smoothstep(0.3, 0.6, grain + (fine - 0.5) * 0.5) * (1.0 - abs(N.y)) * min(1.0, uDetail);
        alb *= (1.0 - seam * 0.55) * (1.0 + (layer - 0.5) * 0.45 * (1.0 - abs(N.y)) * min(1.0, uDetail));
        N = normalize(N + vec3(0.0, (smoothstep(0.75, 1.0, fract(bed)) - seam) * 0.55, 0.0) * (1.0 - abs(N.y)) * min(1.0, uDetail));
        if (moss > 0.02) { float m = smoothstep(1.0 - moss, 1.15 - moss * 0.6, grain * 0.9 + fine * 0.5 - 0.1); alb = mix(alb, vec3(0.42, 0.012, 0.01) * (0.5 + fine), m); }
        vec3 V = normalize(cameraPosition - vW);
        float view = length(cameraPosition - vW);
        vec3 l; float dist; float t = torchBeam(vW, l, dist);
        float sh = t > 0.001 ? torchShadow(vW + N * 0.04) : 1.0;
        float ndl = max(dot(N, l), 0.0);
        vec3 warm = vec3(1.0, 0.91, 0.76);
        float flick = 0.85 + 0.09 * sin(uTime * 11.0 + vW.x) + 0.07 * sin(uTime * 23.0 + vW.z * 2.0);
        float relief = 0.72 + 0.56 * clamp(dot(N, normalize(vec3(-0.5, 0.45, -0.6))), 0.0, 1.0);
        vec3 light = vL * relief + vec3(1.0, 0.45, 0.12) * fire * flick * relief + warm * t * sh * (ndl * 0.85 + 0.15) * 2.5;
        vec3 c = alb * light;
        float spec = pow(max(dot(N, normalize(l + V)), 0.0), 56.0) * t * sh;
        c += warm * spec * (0.04 + wet * wet * 0.85);
        float graze = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
        c += vL * step(0.97, wet) * N.y * graze * (1.5 + 2.5 * fine);
        c += vL * graze * wet * 0.45 + vL * pow(max(dot(N, normalize(V + vec3(-0.4, 0.7, -0.3))), 0.0), 40.0) * wet * 0.6;
        vec3 cell = vW * 46.0; float spark = step(0.992, fract(sin(dot(floor(cell), vec3(12.9, 78.2, 37.7))) * 43758.5)) * smoothstep(0.42, 0.1, length(fract(cell) - 0.5)) * step(0.55, wet);
        c += warm * spark * t * sh * smoothstep(9.0, 2.0, view) * (0.6 + 0.6 * sin(uTime * 3.0 + vW.x * 40.0));
        float near = smoothstep(28.0, 3.0, view);
        c += vec3(0.00052, 0.00056, 0.0006) * near * ao * (smoothstep(0.2, 0.9, N.y) * (0.45 + grain * 1.1) + graze * 1.6);
        gl_FragColor = vec4(finish(c, vW), 1.0);
      }`,
  });
}

export function litSign(shared: Shared, shade: Shader, w: World, m: THREE.Mesh) {
  const old = m.material as THREE.MeshBasicMaterial, p = m.position, n = new THREE.Vector3(0, 0, 1).applyEuler(m.rotation);
  const l = shade(p.x + n.x * 0.2, p.y, p.z + n.z * 0.2, n.x, n.y, n.z, PALETTE[w.areaAt(p.x, p.z).pal].amb, 0.9);
  const mat = new THREE.ShaderMaterial({
    transparent: old.transparent, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    uniforms: { ...shared, uMap: { value: old.map }, uBaked: { value: new THREE.Vector3(Math.min(l.r, 1.3), Math.min(l.g, 1.3), Math.min(l.b, 1.3)) }, uFire: { value: Math.min(l.fire, 1) } },
    vertexShader: `varying vec2 vUv; varying vec3 vW, vN; void main(){ vUv = uv; vec4 q = modelMatrix * vec4(position, 1.0); vW = q.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * q; }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uBaked; uniform float uFire; varying vec2 vUv; varying vec3 vW, vN;
      ${COMMON}
      void main(){
        vec4 tx = texture2D(uMap, vUv); vec3 ld; float dist; float t = torchBeam(vW, ld, dist);
        float sh = t > 0.001 ? torchShadow(vW + vN * 0.04) : 1.0;
        vec3 light = uBaked + vec3(1.0, 0.45, 0.12) * uFire + vec3(1.0, 0.91, 0.76) * t * sh * (max(dot(vN, ld), 0.0) * 0.85 + 0.15) * 1.6 + vec3(0.012);
        gl_FragColor = vec4(finish(tx.rgb * light, vW), tx.a);
      }`,
  });
  (mat as THREE.ShaderMaterial & { map: THREE.Texture | null }).map = old.map;
  old.dispose(); m.material = mat;
}

export function chunkGeometry(d: MeshData) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(d.pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(d.nrm, 3));
  g.setAttribute("aCol", new THREE.BufferAttribute(d.col, 3, true));
  g.setAttribute("aLit", new THREE.BufferAttribute(d.lit, 3, true));
  g.setAttribute("aExt", new THREE.BufferAttribute(d.ext, 4, true));
  g.setIndex(new THREE.BufferAttribute(d.idx, 1));
  g.computeBoundingSphere();
  return g;
}

export class PropBaker {
  private cells = new Map<string, { pos: number[]; nrm: number[]; col: number[]; lit: number[]; ext: number[] }>();
  constructor(private w: World, private shade: Shader) {}
  add(kit: Kit, at: { x: number; y: number; z: number; yaw: number }, scale = 1) {
    const cell = Math.floor(at.x / 24) + "," + Math.floor(at.z / 24);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(at.x, at.y, at.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, at.yaw, 0)), new THREE.Vector3(scale, scale, scale));
    const nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3(), n = new THREE.Vector3();
    const pal = this.w.areaAt(at.x, at.z).pal, amb = PALETTE[pal].amb;
    const cache = new Map<string, { r: number; g: number; b: number; fire: number }>();
    for (const part of kit.parts) {
      const key = cell + (part.one ? ",1" : "");
      let c = this.cells.get(key);
      if (!c) this.cells.set(key, (c = { pos: [], nrm: [], col: [], lit: [], ext: [] }));
      const g = part.geo.index ? part.geo.toNonIndexed() : part.geo;
      const p = g.getAttribute("position"), q = g.getAttribute("normal");
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m); n.fromBufferAttribute(q, i).applyMatrix3(nm).normalize();
        const k = `${Math.round(v.x * 2)},${Math.round(v.y * 2)},${Math.round(v.z * 2)},${Math.round(n.x)},${Math.round(n.y)},${Math.round(n.z)}`;
        let l = cache.get(k);
        if (!l) cache.set(k, (l = this.shade(v.x + n.x * 0.15, v.y + n.y * 0.15 + 0.1, v.z + n.z * 0.15, n.x, n.y, n.z, amb, 0.9)));
        const glow = (part.glow ?? 0) * 0.3;
        c.pos.push(v.x, v.y, v.z); c.nrm.push(n.x, n.y, n.z);
        c.col.push(part.col[0] * 255, part.col[1] * 255, part.col[2] * 255);
        for (const ch of [l.r, l.g, l.b]) c.lit.push(clamp((Math.min(ch, 1.3) + glow) / 2, 0, 1) * 65535);
        c.ext.push(230, (part.wet ?? 0.15) * 255, clamp(l.fire / 2, 0, 1) * 255, 0);
      }
      if (g !== part.geo) g.dispose();
      part.geo.dispose();
    }
  }
  finish(mat: THREE.Material, oneSided = mat) {
    const out: THREE.Mesh[] = [];
    for (const [key, c] of this.cells) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(c.pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(c.nrm, 3));
      g.setAttribute("aCol", new THREE.BufferAttribute(new Uint8Array(c.col), 3, true));
      g.setAttribute("aLit", new THREE.BufferAttribute(new Uint16Array(c.lit), 3, true));
      g.setAttribute("aExt", new THREE.BufferAttribute(new Uint8Array(c.ext), 4, true));
      g.computeBoundingSphere();
      out.push(new THREE.Mesh(g, key.endsWith(",1") ? oneSided : mat));
    }
    this.cells.clear();
    return out;
  }
}

const logoImage = new Image();
logoImage.src = logoUrl;
export const logoReady = () => logoImage.decode().catch(() => {});
function megLogo(g: CanvasRenderingContext2D, x: number, y: number, s: number, col: string) {
  const w = Math.round(s * 1.15), h = Math.round((w * logoImage.height) / (logoImage.width || 1)) || 1;
  const tint = canvas(w, h, (c) => {
    c.drawImage(logoImage, 0, 0, w, h);
    c.globalCompositeOperation = "source-in"; c.fillStyle = col; c.fillRect(0, 0, w, h);
  });
  for (let i = 0; i < 2; i++) g.drawImage(tint, x - w / 2, y - h / 2);
}
function decal(c: HTMLCanvasElement, w: number, h: number, bright: number, transparent = false) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent, color: new THREE.Color(bright, bright, bright), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
}
export function paintedFor(p: Prop): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  const put = (m: THREE.Mesh, x: number, y: number, z: number, ry = 0) => {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    m.position.set(p.x + x * c + z * s, p.y + y, p.z - x * s + z * c); m.rotation.y = p.yaw + ry; out.push(m);
  };
  if (p.t === "welcome") {
    const c = canvas(1024, 520, (g) => {
      g.fillStyle = "#1b140d"; g.fillRect(0, 0, 1024, 520);
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${(i % 7) / 14})`; g.fillRect((i * 137) % 1024, (i * 53) % 520, 30 + (i % 40), 2); }
      g.textAlign = "center"; g.fillStyle = "#cfe8cf"; g.shadowColor = "#9ff0c8"; g.shadowBlur = 9;
      g.font = "bold 66px Georgia, serif"; g.fillText("WELCOME TO THE 9TH ROAD", 512, 105);
      g.font = "bold 46px Georgia, serif"; g.fillText("« M.E.G. OUTPOST (8.7 MILES|14 KM) »", 512, 220);
      g.font = "italic 54px Georgia, serif"; g.fillText("Help is ahead! Stay strong.", 512, 315);
      megLogo(g, 290, 430, 120, "#cfe8cf");
      g.font = "34px Georgia, serif"; g.fillText("M.E.G. — Bettering Humanity", 640, 445);
      for (let i = 0; i < 260; i++) { g.fillStyle = "#fff"; g.fillRect((i * 331) % 1024, (i * 97) % 520, 1.6, 1.6); }
    });
    put(decal(c, 2.0, 1.02, 0.75), 0, 1.3, 0.052);
  } else if (p.t === "marker") {
    const age = p.s ?? 0.5;
    const c = canvas(256, 192, (g) => {
      g.fillStyle = age > 0.6 ? "#8a8a6a" : "#d9d5bd"; g.fillRect(0, 0, 256, 192);
      megLogo(g, 68, 92, 100, "#1c2a1c");
      g.fillStyle = "#1c2a1c"; g.textAlign = "center"; g.font = "bold 26px sans-serif"; g.fillText("9TH ROAD", 182, 52); g.font = "bold 82px sans-serif"; g.fillText(p.text![0], 182, 138);
      for (let i = 0; i < age * 260; i++) { g.fillStyle = i % 3 ? "rgba(90,60,30,.55)" : "rgba(20,16,10,.5)"; g.beginPath(); g.arc((i * 89) % 256, (i * 157) % 192, 1 + (i % 7) * age, 0, 7); g.fill(); }
    });
    const m = decal(c, 0.44, 0.32, 0.55); m.rotation.z = (hash32(Number(p.text![0])) % 10) / 60 - 0.08;
    put(m, 0, 1.2, 0.042);
  } else if (p.t === "board") {
    const m = sign(p.text!, 1.24, 0.66, "marker");
    (m.material as THREE.MeshBasicMaterial).color.setScalar(0.45);
    put(m, 0, 1.22, 0.042);
  } else if (p.t === "gate") {
    const m = sign(["HOLLOW NEST", "M.E.G. Outpost · est. 2016"], 4.6, 0.9, "stencil");
    (m.material as THREE.MeshBasicMaterial).color.setScalar(0.6);
    put(m, 0, 3.65, 0.045);
    const back = m.clone(); put(back, 0, 3.65, -0.045, Math.PI);
  } else if (p.t === "mapwall" || p.t === "survey") {
    const c = canvas(768, 420, (g) => {
      g.fillStyle = "#c9bd98"; g.fillRect(0, 0, 768, 420);
      const r = new RNG(p.t === "survey" ? 5 : 9);
      g.strokeStyle = "rgba(60,45,30,.55)"; g.lineWidth = 2;
      for (let i = 0; i < 46; i++) { let x = r.range(40, 720), y = r.range(40, 380); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += r.range(-34, 34); y += r.range(-30, 30); g.lineTo(x, y); } g.stroke(); if (i % 3 === 0) { g.beginPath(); g.ellipse(x, y, r.range(10, 34), r.range(8, 22), r.next() * 3, 0, 7); g.stroke(); } }
      g.fillStyle = "#2b2116"; g.font = "bold 30px sans-serif";
      if (p.t === "mapwall") {
        g.strokeStyle = "#a21f16"; g.lineWidth = 7; g.beginPath(); g.moveTo(50, 350); g.bezierCurveTo(230, 330, 170, 160, 370, 200); g.bezierCurveTo(540, 240, 560, 90, 710, 60); g.stroke();
        g.fillText("THE 9TH ROAD", 270, 40); g.font = "20px sans-serif"; g.fillText("LEVEL 6 POOL", 30, 385); g.fillText("YOU ARE HERE ✕", 330, 184); g.fillText("LEVEL 9 →", 620, 40); g.fillText("Lane", 180, 250); g.fillText("Rottnest", 540, 280); g.fillText("DON'T. (spiders)", 40, 120);
      } else { g.fillText("H.S.S. SURVEY — SHEET IV", 40, 46); g.font = "20px serif"; g.fillText("Breakdown cavern, section A–A′", 40, 400); }
    });
    put(decal(c, p.t === "mapwall" ? 2.2 : 1.5, 1.2, 0.5), 0, 1.45, 0.035);
  } else if (p.t === "portrait") {
    const c = canvas(256, 340, (g) => {
      const gr = g.createRadialGradient(128, 130, 20, 128, 170, 220); gr.addColorStop(0, "#4b3a26"); gr.addColorStop(1, "#110c08"); g.fillStyle = gr; g.fillRect(0, 0, 256, 340);
      g.fillStyle = "#1d1b22"; g.beginPath(); g.moveTo(30, 340); g.quadraticCurveTo(60, 215, 128, 210); g.quadraticCurveTo(200, 215, 226, 340); g.fill();
      g.fillStyle = "#d8d0bd"; g.beginPath(); g.moveTo(108, 214); g.lineTo(128, 262); g.lineTo(148, 214); g.fill();
      g.fillStyle = "#b98f6c"; g.beginPath(); g.ellipse(128, 145, 50, 68, 0, 0, 7); g.fill();
      g.fillStyle = "#8b877c"; g.beginPath(); g.ellipse(128, 92, 54, 32, 0, 3.1, 6.3); g.fill(); g.fillRect(74, 92, 16, 70); g.fillRect(166, 92, 16, 70);
      g.strokeStyle = "#8b877c"; g.lineWidth = 11; g.beginPath(); g.moveTo(92, 196); g.quadraticCurveTo(128, 162, 164, 196); g.stroke();
      g.fillStyle = "#1c130d"; g.fillRect(100, 134, 16, 7); g.fillRect(140, 134, 16, 7); g.strokeStyle = "#caa85a"; g.lineWidth = 2; g.beginPath(); g.arc(148, 138, 17, 0, 7); g.stroke();
      g.fillStyle = "#caa85a"; g.font = "16px Georgia"; g.textAlign = "center"; g.fillText("Sir Reginald Harmouth III", 128, 326);
    });
    put(decal(c, 0.76, 1.0, 0.55), 0, 1.45, 0.024);
  } else if (p.t === "owlsign") {
    const c = canvas(256, 256, (g) => {
      g.fillStyle = "#e6e2d8"; g.fillRect(0, 0, 256, 256); g.fillStyle = "#8c0b14";
      g.beginPath(); g.moveTo(128, 28); g.lineTo(196, 50); g.lineTo(180, 150); g.lineTo(128, 182); g.lineTo(76, 150); g.lineTo(60, 50); g.closePath(); g.fill();
      g.fillStyle = "#e6e2d8"; for (const x of [100, 156]) { g.beginPath(); g.arc(x, 90, 23, 0, 7); g.fill(); } g.fillStyle = "#8c0b14"; for (const x of [100, 156]) { g.beginPath(); g.arc(x, 90, 9, 0, 7); g.fill(); } g.fillStyle = "#e6e2d8"; g.beginPath(); g.moveTo(128, 106); g.lineTo(117, 126); g.lineTo(139, 126); g.fill();
      g.fillStyle = "#111"; g.font = "bold 24px sans-serif"; g.textAlign = "center"; g.fillText("U.E.C. CERBERUS", 128, 214); g.font = "18px sans-serif"; g.fillText("NO VISITORS · LETHAL FORCE", 128, 240);
    });
    put(decal(c, 0.66, 0.66, 0.55), 0, 1.45, 0.036);
  }
  return out;
}

const WATER_FRAG = `
uniform sampler2D tDiffuse; uniform vec3 color; uniform float uMirror; uniform vec3 uTint;
varying vec4 vUv4; varying vec3 vW;
${COMMON}
void main(){
  vec2 p = vW.xz;
  vec2 rip = vec2(sin(p.x * 2.3 + uTime * 0.9 + sin(p.y * 1.7)) + sin(p.y * 4.1 - uTime * 1.3), cos(p.y * 2.7 - uTime * 0.7 + sin(p.x * 1.3)) + sin(p.x * 3.7 + uTime * 1.1)) * 0.0016;
  for (int i = 0; i < 4; i++) { vec2 cell = floor(p / 5.0 + float(i) * 0.37); float h = fract(sin(dot(cell, vec2(41.3, 17.9)) + float(i)) * 917.3);
    vec2 cc = (cell - float(i) * 0.37 + vec2(h, fract(h * 13.7))) * 5.0; float t = fract(uTime * 0.21 + h * 7.0), d = length(p - cc), w = d - t * 2.6;
    rip += normalize(p - cc + 0.001) * sin(w * 22.0) * exp(-w * w * 18.0) * (1.0 - t) * 0.012; }
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vec3(rip.x * 9.0, 1.0, rip.y * 9.0));
  float fres = 0.3 + 0.7 * pow(1.0 - max(dot(V, N), 0.0), 3.0);
  vec3 refl = uFog * 1.5;
  #ifdef MIRROR
    vec4 q = vUv4; q.xy += rip * q.w * 2.2;
    refl = pow(texture2DProj(tDiffuse, q).rgb, vec3(2.2)); refl = refl / max(vec3(0.05), 1.0 - refl * 0.42);
  #endif
  vec3 c = mix(color, refl * 0.88 * uTint, fres);
  vec3 l; float dist; float t = torchBeam(vW, l, dist);
  c += vec3(1.0, 0.92, 0.8) * t * (pow(max(dot(N, normalize(l + V)), 0.0), 240.0) * 2.5 + 0.006);
  gl_FragColor = vec4(finish(c, vW), mix(0.5, 0.97, clamp(fres * 1.5, 0.0, 1.0)));
}`;
const WATER_VERT = `
uniform mat4 textureMatrix; varying vec4 vUv4; varying vec3 vW;
void main(){ vUv4 = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

export function waterMaterial(shared: Shared, color: THREE.Color) {
  return new THREE.ShaderMaterial({ uniforms: { ...shared, color: { value: color }, tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() }, uMirror: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) } }, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
}
export interface Water { lake: Lake; flat: THREE.Mesh; mirror: Reflector | null }
export function makeWater(w: World, lake: Lake, shared: Shared, mirrorSize: number): Water {
  const step = 0.8, verts: number[] = [];
  for (let x = lake.x - lake.rx * 1.2; x < lake.x + lake.rx * 1.2; x += step) for (let z = lake.z - lake.rz * 1.2; z < lake.z + lake.rz * 1.2; z += step) {
    let wet = false;
    for (const [a, b] of [[0, 0], [step, 0], [0, step], [step, step], [step / 2, step / 2]]) if (w.field(x + a, lake.level - 0.04, z + b) > 0 && Math.hypot((x + a - lake.x) / lake.rx, (z + b - lake.z) / lake.rz) < 1.15) { wet = true; break; }
    if (!wet) continue;
    const q = [[x, z], [x, z + step], [x + step, z + step], [x, z], [x + step, z + step], [x + step, z]];
    for (const [px, pz] of q) verts.push(px, -pz, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.computeBoundingSphere();
  const uniforms = { ...THREE.UniformsUtils.clone({ color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } }), uMirror: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) } };
  const warm = w.N.gallery.lake === lake;
  if (warm) uniforms.uTint.value.set(1.15, 0.92, 0.66);
  const base = warm ? new THREE.Color(0.007, 0.0047, 0.0025) : new THREE.Color(0.002, 0.008, 0.009);
  const flat = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...shared, color: { value: base }, tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() }, uMirror: { value: 0 }, uTint: uniforms.uTint }, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true }));
  flat.rotation.x = -Math.PI / 2; flat.position.y = lake.level; flat.renderOrder = 2;
  let mirror: Reflector | null = null;
  if (lake.hero && mirrorSize > 0) {
    mirror = new Reflector(geo, { textureWidth: mirrorSize, textureHeight: Math.round(mirrorSize * 0.6), clipBias: 0.003, color: base, shader: { name: "cavewater", uniforms: uniforms as never, vertexShader: WATER_VERT, fragmentShader: "#define MIRROR\n" + WATER_FRAG } });
    const m = mirror.material as THREE.ShaderMaterial;
    Object.assign(m.uniforms, shared);
    m.transparent = true;
    mirror.rotation.x = -Math.PI / 2; mirror.position.y = lake.level; mirror.renderOrder = 2;
  }
  return { lake, flat, mirror };
}

const POINT_VERT = `
attribute float aPhase; attribute float aSize; uniform float uTime, uScale; varying float vB;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vB = 0.55 + 0.45 * sin(uTime * (0.5 + fract(aPhase * 7.3)) + aPhase * 6.28);
  gl_PointSize = clamp(aSize * uScale / -mv.z, 1.0, 40.0); gl_Position = projectionMatrix * mv; }`;
const POINT_FRAG = `
uniform vec3 uColor; varying float vB;
void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(uColor * vB * (a * a * 0.7 + smoothstep(0.35, 0.0, d)), 1.0); }`;
export function pointCloud(pos: number[], color: number[], size: number, uTime: THREE.IUniform, seed = 1) {
  const g = new THREE.BufferGeometry(), r = new RNG(seed), n = pos.length / 3;
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aPhase", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => r.next()), 1));
  g.setAttribute("aSize", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => size * r.range(0.5, 1.7)), 1));
  g.computeBoundingSphere();
  const m = new THREE.ShaderMaterial({ uniforms: { uTime, uScale: { value: 500 }, uColor: { value: new THREE.Vector3(...color) } }, vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  return new THREE.Points(g, m);
}

export function glowworms(w: World, edgeIndex: number, uTime: THREE.IUniform): THREE.Object3D[] {
  const e = w.edges[edgeIndex], r = new RNG(hash32(w.seed, edgeIndex, 71));
  const pts: number[] = [], threads: number[] = [];
  const clusters = Math.round(e.len * 2.2);
  for (let c = 0; c < clusters; c++) {
    const p = w.onEdge(e, r.next(), 0);
    const ang = r.range(0.15, Math.PI - 0.15), side = r.chance(0.5) ? 1 : -1;
    const ox = p.x, oy = p.y + 1.6, oz = p.z;
    const dx = -Math.cos(p.yaw) * Math.cos(ang) * side, dz = Math.sin(p.yaw) * Math.cos(ang) * side, dy = Math.sin(ang);
    let t = 0.3;
    while (t < 6 && w.field(ox + dx * t, oy + dy * t, oz + dz * t) > 0) t += 0.15;
    if (t >= 6) continue;
    const cx = ox + dx * t, cy = oy + dy * t, cz = oz + dz * t;
    const [nx, ny, nz] = w.normal(cx, cy, cz);
    const count = r.chance(0.3) ? r.int(20, 70) : r.int(3, 14);
    for (let i = 0; i < count; i++) {
      let x = cx + r.range(-0.8, 0.8) * r.next(), y = cy + r.range(-0.5, 0.5) * r.next(), z = cz + r.range(-0.8, 0.8) * r.next();
      for (let k = 0; k < 4; k++) { const f = w.field(x, y, z) - 0.06; x -= nx * f * 0.8; y -= ny * f * 0.8; z -= nz * f * 0.8; }
      if (w.field(x, y, z) < -0.02) continue;
      const hang = ny < -0.35 && r.chance(0.45) ? r.range(0.1, 0.55) : 0;
      if (hang) { threads.push(x, y, z, x, y - hang, z); pts.push(x, y - hang, z); }
      pts.push(x + nx * 0.02, y + ny * 0.02, z + nz * 0.02);
    }
  }
  const out: THREE.Object3D[] = [pointCloud(pts, [0.15, 0.6, 1.35], 0.115, uTime, edgeIndex + 3)];
  if (threads.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(threads, 3));
    out.push(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2a5a78, transparent: true, opacity: 0.45 })));
  }
  return out;
}

export function makeTextures() { return { rock: rockTexture(), glow: glowTexture(), soft: glowTexture(0.02) }; }
export { Kit, buildProp };
