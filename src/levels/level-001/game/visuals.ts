import * as THREE from "three";
import { LM_SPAN, LM_W } from "./core";

// canvas textures (tileable)
function lattice(p: number, seed: number) {
  const a = new Float32Array(p * p);
  let s = seed >>> 0 || 1;
  for (let i = 0; i < a.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; a[i] = s / 4294967296; }
  return a;
}
function tnoise(l: Float32Array, p: number, x: number, y: number): number {
  x *= p; y *= p;
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % p) + p) % p, x1 = (x0 + 1) % p, y0 = ((iy % p) + p) % p, y1 = (y0 + 1) % p;
  const a = l[y0 * p + x0], b = l[y0 * p + x1], c = l[y1 * p + x0], d = l[y1 * p + x1];
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
function finish(data: Uint8ClampedArray, size: number, aniso: number) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const ctx = cv.getContext("2d")!;
  const img = new ImageData(new Uint8ClampedArray(data), size, size);
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}
export function makeConcrete(aniso: number): THREE.CanvasTexture {
  const size = 512, data = new Uint8ClampedArray(size * size * 4);
  const ps = [4, 8, 16, 32, 64, 128], ws = [0.26, 0.2, 0.15, 0.1, 0.07, 0.05];
  const ls = ps.map((p, i) => lattice(p, 1000 + i * 77));
  const pores = new Float32Array(size * size);
  let s = 12345;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let k = 0; k < 3600; k++) {
    const x = Math.floor(rnd() * size), y = Math.floor(rnd() * size), r = rnd() < 0.06 ? 1 : 0, d = 0.08 + rnd() * 0.2;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r) pores[((y + dy + size) % size) * size + ((x + dx + size) % size)] = d;
  }
  for (let k = 0; k < 7; k++) {
    let x = rnd() * size, y = rnd() * size, a = rnd() * 6.28;
    for (let i = 0; i < 90; i++) { a += (rnd() - 0.5) * 0.7; x += Math.cos(a) * 2; y += Math.sin(a) * 2; pores[(((Math.floor(y) % size) + size) % size) * size + (((Math.floor(x) % size) + size) % size)] = 0.2; }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let n = 0, tw = 0;
    for (let k = 0; k < ps.length; k++) { n += ws[k] * tnoise(ls[k], ps[k], u, v); tw += ws[k]; }
    n /= tw;
    let val = 0.5 + (n - 0.5) * 0.85;
    val += (rnd() - 0.5) * 0.05;
    const pr = pores[y * size + x];
    if (pr > 0) val -= pr;
    const o = (y * size + x) * 4;
    data[o] = Math.max(0, Math.min(255, val * 255 * 1.0));
    data[o + 1] = Math.max(0, Math.min(255, val * 255 * 0.992));
    data[o + 2] = Math.max(0, Math.min(255, val * 255 * 0.975));
    data[o + 3] = 255;
  }
  return finish(data, size, aniso);
}
export function makeWood(aniso: number): THREE.CanvasTexture {
  const size = 256, data = new Uint8ClampedArray(size * size * 4);
  const l1 = lattice(4, 5), l2 = lattice(64, 6), l3 = lattice(16, 7);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const stretch = tnoise(l1, 4, u, v * 0.0 + v) * 0.0;
    const g1 = tnoise(l2, 64, v + stretch, u * 0.06);
    const g2 = tnoise(l3, 16, v, u * 0.12 + 0.3);
    const ring = 0.5 + 0.5 * Math.sin((v * 40 + g2 * 6) * Math.PI);
    const val = 0.5 + 0.25 * (g1 - 0.5) + 0.18 * (ring - 0.5);
    const o = (y * size + x) * 4;
    data[o] = Math.min(255, val * 255 * 1.0);
    data[o + 1] = Math.min(255, val * 255 * 0.84);
    data[o + 2] = Math.min(255, val * 255 * 0.64);
    data[o + 3] = 255;
  }
  return finish(data, size, aniso);
}

export interface Shared {
  uConc: { value: THREE.Texture }; uWood: { value: THREE.Texture };
  uTime: { value: number }; uHall: { value: number }; uAmb: { value: number };
  uFogD: { value: number }; uFogCol: { value: THREE.Vector3 };
  uTorch: { value: number }; uTorchDir: { value: THREE.Vector3 }; uFade: { value: number }; uSan: { value: number };
  [k: string]: { value: unknown };
}
export function createShared(aniso: number): Shared {
  return {
    uConc: { value: makeConcrete(aniso) }, uWood: { value: makeWood(aniso) },
    uTime: { value: 0 }, uHall: { value: 1 }, uAmb: { value: 0.1 },
    uFogD: { value: 0.02 }, uFogCol: { value: new THREE.Vector3(0.12, 0.13, 0.15) },
    uTorch: { value: 0 }, uTorchDir: { value: new THREE.Vector3(0, 0, -1) }, uFade: { value: 1 }, uSan: { value: 0 },
  };
}
export function makeLightTexture(data: Uint8Array): THREE.DataTexture {
  const t = new THREE.DataTexture(data as unknown as Uint8Array<ArrayBuffer>, LM_W, LM_W, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  return t;
}

const VERT = `
attribute vec3 aTint; attribute vec4 aInfo; attribute vec2 aEx;
varying vec3 vW; varying vec3 vN; varying vec3 vT; varying vec4 vI; varying vec2 vU; varying vec2 vE;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vT = aTint; vI = aInfo; vU = uv; vE = aEx;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = `
precision highp float; precision highp sampler2D;
varying vec3 vW; varying vec3 vN; varying vec3 vT; varying vec4 vI; varying vec2 vU; varying vec2 vE;
uniform sampler2D uConc; uniform sampler2D uWood; uniform sampler2D uLm;
uniform vec2 uLmOrg;
uniform float uTime, uHall, uAmb, uFogD, uTorch, uFade, uSan;
uniform vec3 uFogCol, uTorchDir;
const float LMSPAN = ${LM_SPAN.toFixed(3)};

uint pcg(uint v){ uint s = v*747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float h21(vec2 p){ ivec2 q = ivec2(floor(p)); return float(pcg(uint(q.x) * 1973u ^ pcg(uint(q.y) * 9277u + 11u))) / 4294967295.0; }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<3;i++){ s += a*vnoise(p); p = p*2.03 + 17.0; a *= 0.5; } return s; }

vec3 conc(vec2 uv){
  vec3 a = texture(uConc, uv * 0.33).rgb;
  vec3 b = texture(uConc, vec2(uv.y, -uv.x) * 0.113 + 0.37).rgb;
  float m = smoothstep(0.3, 0.7, vnoise(uv * 0.21 + 4.0));
  vec3 d = texture(uConc, uv * 1.7).rgb;
  return mix(a, b, m) * (0.75 + 0.5 * d);
}
float glyph(int bits, vec2 c){
  if (c.x < 0.0 || c.y < 0.0 || c.x >= 3.0 || c.y >= 5.0) return 0.0;
  int idx = int(c.y) * 3 + int(c.x);
  return float((bits >> (14 - idx)) & 1);
}

void main(){
  float surf = vI.x;
  vec3 N = normalize(vN);
  vec3 wp = vW;
  vec3 toCam = cameraPosition - wp;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec2 luv = (wp.xz + N.xz * 0.5 - uLmOrg) / LMSPAN;
  vec4 lm = texture(uLm, luv);
  vec3 col = vec3(0.0);
  vec3 emis = vec3(0.0);
  vec3 alb = vec3(0.4);
  float puddle = 0.0;
  bool lit = true;

  if (surf > 3.5 && surf < 4.5) {
    float inten = vI.y, grp = vI.z;
    vec2 uv = vU;
    float edge = smoothstep(0.0, 0.08, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
    float core = 0.78 + 0.22 * edge;
    float on = grp < 0.5 ? uHall : 1.0;
    vec3 c = grp > 1.5 ? vec3(0.94, 0.98, 0.95) : vec3(1.0, 0.985, 0.94);
    emis = c * 1.9 * inten * core * on + vec3(0.025) * (1.0 - on);
    lit = false;
  } else if (surf > 9.5 && surf < 10.5) {
    vec2 g = vec2((vU.x - 0.08) / 0.84 * 15.0, (vU.y - 0.2) / 0.6 * 5.0);
    float gl = 0.0;
    float cx = floor(g.x / 4.0); float lx = g.x - cx * 4.0;
    if (lx < 3.0) {
      int bits = cx < 0.5 ? 31207 : (cx < 1.5 ? 23213 : (cx < 2.5 ? 29847 : 29842));
      gl = glyph(bits, vec2(floor(lx), 4.0 - floor(g.y)));
    }
    vec3 plate = vec3(0.04, 0.35, 0.1);
    emis = mix(plate, vec3(0.5, 1.0, 0.62), gl) * 1.5 * vI.y;
    lit = false;
  } else if (surf > 10.5 && surf < 11.5) {
    emis = vT * 0.8 * uHall;
    alb = vec3(0.0);
  } else if (surf > 18.5 && surf < 19.5) {
    vec2 q = (vU - 0.5) * 2.0; float r = length(q);
    float ang = atan(q.y, q.x);
    float tick = step(0.8, r) * step(0.5, fract(ang * 3.8197));
    float needle = (1.0 - smoothstep(0.0, 0.07, abs(sin(ang - (0.7 + vI.z * 2.0)) * r))) * step(0.0, cos(ang - 0.7 - vI.z * 2.0)) * step(r, 0.78);
    alb = vec3(0.82) * (1.0 - 0.6 * tick) * (1.0 - 0.9 * needle);
    alb *= 1.0 - 0.5 * smoothstep(0.88, 1.0, r);
  } else {
    vec3 an = abs(N);
    vec2 uv = an.y > 0.55 ? wp.xz : (an.x > an.z ? vec2(wp.z, wp.y) : vec2(wp.x, wp.y));
    vec3 ct = conc(uv);
    float lt = (ct.r + ct.g + ct.b) / 3.0;
    float mid = fbm(uv * 0.7 + 2.0);
    float wet = vI.y, gw = vE.x, ut = vE.y;
    bool floorLike = N.y > 0.85;
    float damp = (1.0 - smoothstep(0.0, 1.0, wp.y)) * (0.35 + 0.65 * mid);

    if (surf < 0.5 || (surf > 2.5 && surf < 3.5)) {
      alb = vec3(0.5) * vT * (0.45 + 1.0 * lt);
      alb *= 1.0 - 0.3 * smoothstep(0.5, 0.78, fbm(uv * 0.45 + 11.0));
      float stk = vnoise(vec2(uv.x * 2.7, wp.y * 0.16));
      float sk = smoothstep(0.6, 0.85, stk) * smoothstep(0.35, 0.6, vnoise(vec2(uv.x * 0.45, 5.0)));
      alb *= 1.0 - 0.34 * sk * smoothstep(0.0, 1.2, wp.y);
      float ly = min(fract(wp.y / 1.25), 1.0 - fract(wp.y / 1.25)) * 1.25;
      float lx = min(fract(uv.x / 2.5), 1.0 - fract(uv.x / 2.5)) * 2.5;
      alb *= 1.0 - 0.35 * (1.0 - smoothstep(0.004, 0.014, min(ly, lx)));
      vec2 gq = vec2(fract(uv.x / 1.25 + 0.5) - 0.5, fract(wp.y / 0.625 + 0.5) - 0.5) * vec2(1.25, 0.625);
      alb *= 1.0 - 0.45 * (1.0 - smoothstep(0.012, 0.022, length(gq)));
      alb *= 1.0 - 0.38 * damp * (0.25 + wet);
      if (surf > 2.5) alb *= 0.92 - 0.1 * (1.0 - smoothstep(0.0, 0.5, wp.y));
    } else if (surf < 1.5 || (surf > 19.5 && surf < 20.5)) {
      bool corr = surf > 19.5;
      alb = vec3(corr ? 0.44 : 0.42) * vT * (0.45 + 1.0 * lt);
      float sz = corr ? 1.5 : 6.0;
      vec2 f2 = fract(wp.xz / sz); vec2 jd = min(f2, 1.0 - f2) * sz;
      alb *= 1.0 - 0.42 * (1.0 - smoothstep(0.005, 0.02, min(jd.x, jd.y)));
      alb *= 1.0 - 0.3 * smoothstep(0.58, 0.8, fbm(uv * 0.3 + 5.0));
      alb *= 1.0 - 0.2 * smoothstep(0.66, 0.9, vnoise(vec2(wp.x * 0.07, wp.z * 1.5)));
      float am = vI.z;
      if (am > 0.5 && !corr) {
        vec2 rel = mod(wp.xz, 7.5);
        float p = 0.0;
        float dd1 = abs(mod(rel.x + 1.25, 2.5) - 1.25), dd2 = abs(mod(rel.y + 1.25, 2.5) - 1.25);
        if (am < 1.5) p = step(dd1, 0.055) * step(0.7, rel.y) * step(rel.y, 6.9);
        else if (am < 2.5) p = step(dd2, 0.055) * step(0.7, rel.x) * step(rel.x, 6.9);
        else if (am < 3.5) p = step(abs(rel.y - 3.75), 0.07) * step(mod(rel.x, 2.5), 1.4);
        else p = step(abs(rel.x - 3.75), 0.07) * step(mod(rel.y, 2.5), 1.4);
        float wear = smoothstep(0.38, 0.72, fbm(wp.xz * 1.6 + 9.0));
        alb = mix(alb, vec3(0.66, 0.66, 0.6), p * 0.62 * wear);
      }
      if (!corr) {
        puddle = floorLike ? smoothstep(0.66 - 0.22 * wet, 0.72 - 0.22 * wet, fbm(wp.xz * 0.13)) : 0.0;
        float soil = clamp(smoothstep(0.42, 0.62, fbm(wp.xz * 0.35 + gw * 2.0)) * gw * 1.7, 0.0, 1.0);
        alb = mix(alb, vec3(0.085, 0.07, 0.05) * (0.6 + mid), soil);
        float moss = clamp(smoothstep(0.5, 0.7, fbm(wp.xz * 0.9)) * gw * 1.8, 0.0, 1.0);
        alb = mix(alb, vec3(0.07, 0.17, 0.05) * (0.5 + mid), moss * (1.0 - soil));
        puddle *= (1.0 - 0.6 * soil);
        float carpet = smoothstep(0.25, 0.6, gw) * smoothstep(0.22, 0.4, fbm(wp.xz * 0.45 + 4.0));
        float blade = vnoise(wp.xz * 17.0);
        alb = mix(alb, mix(vec3(0.025, 0.08, 0.012), vec3(0.17, 0.36, 0.05), blade * blade) * (0.7 + mid), carpet);
        puddle *= 1.0 - carpet;
        alb *= mix(1.0, 0.3, puddle);
      }
    } else if (surf < 2.5) {
      alb = vec3(0.4) * vT * (0.45 + 1.0 * lt);
      alb *= 1.0 - 0.32 * smoothstep(0.52, 0.78, fbm(wp.xz * 0.3 + 21.0));
      alb *= 1.0 - 0.1 * (1.0 - smoothstep(0.01, 0.03, abs(fract(wp.x / 0.6) - 0.5) * 0.0 + min(fract(wp.x / 0.6), 1.0 - fract(wp.x / 0.6)) * 0.6));
      float moss = smoothstep(0.55, 0.75, fbm(wp.xz * 1.1)) * gw * 1.5;
      alb = mix(alb, vec3(0.06, 0.14, 0.05), clamp(moss, 0.0, 1.0));
    } else if (surf < 5.5) {
      alb = vT * (0.75 + 0.35 * vnoise(wp.xz * 9.0 + wp.y * 5.0));
      alb *= 1.0 - 0.3 * smoothstep(0.5, 0.8, fbm(uv * 1.5));
    } else if (surf < 6.5) {
      alb = vT * (0.8 + 0.3 * vnoise(uv * 25.0));
      alb *= 1.0 - 0.25 * smoothstep(0.5, 0.85, fbm(uv * 1.3 + 3.0));
    } else if (surf < 7.5) {
      vec3 wd = texture(uWood, uv * vec2(0.8, 0.8)).rgb;
      alb = vT * wd * 1.1;
    } else if (surf < 8.5) {
      alb = vec3(0.54) * vT * (0.85 + 0.3 * mid);
      alb *= 1.0 - 0.28 * smoothstep(0.55, 0.8, fbm(uv * 0.5 + 8.0));
      alb *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.6, wp.y)) * (0.4 + wet);
    } else if (surf < 9.5) {
      alb = vT * 0.38 * (0.6 + 0.8 * vnoise(uv * 14.0));
    } else if (surf < 13.5) {
      float row = floor(wp.z / 0.18);
      float off = h21(vec2(row, 3.0));
      float pj = floor(wp.x * 0.55 + off * 9.0);
      float tone = 0.65 + 0.7 * h21(vec2(row, pj));
      vec3 wd = texture(uWood, vec2(wp.x * 0.3 + off * 7.0, wp.z * 1.3)).rgb;
      float jr = min(fract(wp.z / 0.18), 1.0 - fract(wp.z / 0.18)) * 0.18;
      float jc = min(fract(wp.x * 0.55 + off * 9.0), 1.0 - fract(wp.x * 0.55 + off * 9.0)) / 0.55;
      alb = vec3(0.5) * vT * wd * tone;
      alb = mix(alb, vec3(dot(alb, vec3(0.33))) * vec3(1.05, 1.0, 0.9), 0.65);
      alb *= 1.0 - 0.6 * (1.0 - smoothstep(0.003, 0.012, min(jr, jc)));
      alb *= 1.0 - 0.45 * smoothstep(0.45, 0.8, fbm(wp.xz * 0.5 + 6.0));
      puddle = 0.0;
    } else if (surf < 14.5) {
      float row = floor(wp.y / 0.075);
      float bx = (uv.x + mod(row, 2.0) * 0.11) / 0.22;
      vec2 fq = vec2(fract(bx), fract(wp.y / 0.075));
      float mortar = max(step(fq.x, 0.05), step(fq.y, 0.1));
      vec3 bc = vec3(0.4, 0.2, 0.15) * (0.7 + 0.6 * h21(vec2(floor(bx), row)));
      alb = mix(bc, vec3(0.5, 0.48, 0.43), mortar) * vT * (0.7 + 0.5 * mid);
    } else if (surf < 15.5) {
      vec2 p = uv / 0.5; vec2 f = fract(p) - 0.5;
      float bulge = 1.0 - dot(f, f) * 3.0;
      alb = vec3(0.26) * vT * (0.6 + 0.6 * bulge);
    } else if (surf < 16.5) {
      float rib = 0.5 + 0.5 * sin(wp.x * 20.0);
      alb = vec3(0.17, 0.18, 0.19) * vT * (0.55 + 0.7 * rib) * (0.7 + 0.6 * mid);
      alb *= 1.0 - 0.3 * smoothstep(0.55, 0.85, fbm(wp.xz * 0.4));
    } else if (surf < 17.5) {
      alb = vT * (0.65 + 0.4 * vnoise(uv * 7.0 + 3.0)) * (0.8 + 0.3 * vnoise(uv * 1.7));
    } else if (surf > 20.5) {
      vec2 q = uv * 11.0; q.x += 0.35 * sin(q.y * 0.9);
      vec2 c = floor(q); vec2 f = fract(q) - 0.5 - 0.3 * vec2(h21(c) - 0.5, h21(c + 7.0) - 0.5);
      if (length(f * vec2(1.25, 0.85)) > 0.3 + 0.22 * h21(c + 3.0)) discard;
      alb = vec3(0.1, 0.26, 0.04) * vT * (0.55 + 1.1 * h21(c + 11.0));
      emis = alb * 0.12 * uHall;
    } else {
      alb = vT * 0.3;
      emis = vT * 0.08 * (0.35 + 0.65 * uHall);
    }
    if (surf > 11.5 && surf < 12.5) alb = vec3(0.09, 0.075, 0.05) * (0.6 + mid);
  }

  if (lit) {
    float hf = 1.0 / (1.0 + 0.085 * max(0.0, wp.y - 1.8));
    float facing = N.y > 0.5 ? 1.0 : (N.y < -0.5 ? 0.8 : 0.93);
    vec3 Lh = lm.r * uHall * 1.5 * vec3(1.0, 0.985, 0.95) * hf * facing;
    vec3 Lx = lm.g * vec3(0.12, 1.0, 0.28) * 0.38;
    vec3 Lw = lm.b * vec3(0.94, 0.98, 0.95) * 1.8 * hf;
    vec3 amb = vec3(uAmb) * vec3(0.92, 0.98, 1.04) * (0.72 + 0.28 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
    float ao = mix(0.72, 1.0, smoothstep(0.0, 0.45, wp.y));
    vec3 torch = vec3(0.0);
    if (uTorch > 0.5) {
      vec3 Ld = -V; float cs = dot(Ld, uTorchDir);
      float spot = smoothstep(0.88, 0.975, cs) / (1.0 + dist * dist * 0.03);
      torch = vec3(1.0, 0.95, 0.82) * 2.6 * spot * max(dot(N, V), 0.15);
    }
    float sun = vE.x * smoothstep(0.52, 0.68, fbm(wp.xz * 0.28 + wp.y * vec2(0.22, 0.13) + 31.0));
    col = alb * (amb + Lh * 1.35 + Lx + Lw * 1.35 + torch + vec3(2.6, 2.0, 0.85) * sun * uHall) * ao + emis;
    if (puddle > 0.02) {
      vec3 R = vec3(-V.x, max(V.y, 0.02), -V.z);
      float rip = vnoise(wp.xz * 7.0 + uTime * 0.15) - 0.5;
      R.xz += rip * 0.03;
      float t = (vI.w - wp.y) / max(R.y, 0.04);
      vec3 hit = wp + R * min(t, 60.0);
      vec4 lm2 = texture(uLm, (hit.xz - uLmOrg) / LMSPAN);
      float fres = 0.1 + 0.9 * pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0);
      float refl = lm2.r * lm2.r * 0.8 + smoothstep(0.7, 0.95, lm2.r) * 1.1;
      vec3 hue = vT / max(max(vT.r, max(vT.g, vT.b)), 0.001);
      col += puddle * fres * (vec3(refl) * hue * uHall + lm2.g * vec3(0.1, 0.9, 0.25) * 1.4 + lm2.b * vec3(0.94, 0.98, 0.95) * 1.2);
      col += puddle * (0.012 + 0.03 * fres) * hue * lm.r * uHall;
    }
    if (surf > 4.5 && surf < 6.5) {
      vec3 H = normalize(V + vec3(0.0, 1.0, 0.0));
      col += pow(max(dot(N, H), 0.0), 40.0) * (lm.r * uHall + lm.b) * 0.6 * (surf < 5.5 ? 1.0 : 0.5);
    }
  } else col = emis;

  float fd = dist * 0.65 * uFogD * (1.0 + 0.9 * exp(-max(wp.y, 0.0) * 1.1));
  float fog = 1.0 - exp(-fd * fd);
  vec3 fcol = uFogCol * (0.55 + 1.2 * (lm.r * uHall + lm.b * 0.8) + lm.g * 0.2);
  col = mix(col, fcol, fog);
  col *= 1.0 - smoothstep(45.0, 80.0, dist);
  col = 1.0 - exp(-col * 1.15);
  col = pow(col, vec3(0.4545));
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.6);
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, vec3(lum), 0.25 * uSan);
  col += (h21(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.028;
  gl_FragColor = vec4(col * uFade, 1.0);
}`;

export function makeChunkMaterial(shared: Shared, lm: THREE.Texture, org: THREE.Vector2) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...shared, uLm: { value: lm }, uLmOrg: { value: org } } as unknown as Record<string, THREE.IUniform>,
    vertexShader: VERT, fragmentShader: FRAG,
  });
  return m;
}
