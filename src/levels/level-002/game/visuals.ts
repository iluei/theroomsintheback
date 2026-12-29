// Canvas textures and the surface shader for Level 2 tunnels (chalky concrete, brick, lagging, paint, steel, doors...).
import * as THREE from "three";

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
export function makeConcrete(aniso: number): THREE.CanvasTexture {
  const size = 512, data = new Uint8ClampedArray(size * size * 4);
  const ps = [3, 6, 12, 24, 48, 96, 192], ws = [0.3, 0.22, 0.16, 0.12, 0.09, 0.07, 0.04];
  const ls = ps.map((p, i) => lattice(p, 4242 + i * 131));
  const mark = new Float32Array(size * size);
  let s = 987654;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let k = 0; k < 3600; k++) {
    const x = Math.floor(rnd() * size), y = Math.floor(rnd() * size), r = rnd() < 0.08 ? 2 : rnd() < 0.3 ? 1 : 0, d = 0.06 + rnd() * 0.16;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r + 1.1) mark[((y + dy + size) % size) * size + ((x + dx + size) % size)] = d;
  }
  for (let k = 0; k < 9; k++) {
    let x = rnd() * size, y = rnd() * size, a = rnd() * 6.28;
    for (let i = 0; i < 130; i++) { a += (rnd() - 0.5) * 0.8; x += Math.cos(a) * 1.6; y += Math.sin(a) * 1.6; mark[(((Math.floor(y) % size) + size) % size) * size + (((Math.floor(x) % size) + size) % size)] = 0.26; }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let n = 0, tw = 0;
    for (let k = 0; k < ps.length; k++) { n += ws[k] * tnoise(ls[k], ps[k], u, v); tw += ws[k]; }
    n /= tw;
    let val = 0.55 + (n - 0.5) * 0.95 + (rnd() - 0.5) * 0.07;
    val -= mark[y * size + x];
    const o = (y * size + x) * 4;
    data[o] = Math.max(0, Math.min(255, val * 255));
    data[o + 1] = Math.max(0, Math.min(255, val * 255 * 0.985));
    data[o + 2] = Math.max(0, Math.min(255, val * 255 * 0.95));
    data[o + 3] = 255;
  }
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  cv.getContext("2d")!.putImageData(new ImageData(data, size, size), 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = aniso;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export const FOG_D = 0.06;
export interface Shared {
  uConc: { value: THREE.Texture }; uTime: { value: number }; uAmb: { value: number };
  uFogD: { value: number }; uFogCol: { value: THREE.Vector3 };
  uTorch: { value: number }; uTorchDir: { value: THREE.Vector3 }; uFade: { value: number }; uSan: { value: number };
  uHeat: { value: number };
  [k: string]: { value: unknown };
}
export function createShared(aniso: number): Shared {
  return {
    uConc: { value: makeConcrete(aniso) }, uTime: { value: 0 }, uAmb: { value: 0.006 },
    uFogD: { value: FOG_D }, uFogCol: { value: new THREE.Vector3(0.05, 0.048, 0.044) },
    uTorch: { value: 0 }, uTorchDir: { value: new THREE.Vector3(0, 0, -1) }, uFade: { value: 1 }, uSan: { value: 0 }, uHeat: { value: 1 },
  };
}
export function makeLightTexture(data: Uint8Array, n: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data as unknown as Uint8Array<ArrayBuffer>, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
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
uniform sampler2D uConc; uniform sampler2D uLm;
uniform vec2 uLmOrg; uniform float uLmSize;
uniform float uTime, uAmb, uFogD, uTorch, uFade, uSan, uHeat;
uniform vec3 uFogCol, uTorchDir;
uint pcg(uint v){ uint s = v*747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float h21(vec2 p){ ivec2 q = ivec2(floor(p)); return float(pcg(uint(q.x) * 1973u ^ pcg(uint(q.y) * 9277u + 11u))) / 4294967295.0; }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03 + 17.0; a *= 0.5; } return s; }
float glyph(int bits, vec2 c){
  if (c.x < 0.0 || c.y < 0.0 || c.x >= 3.0 || c.y >= 5.0) return 0.0;
  int idx = int(c.y) * 3 + int(c.x);
  return float((bits >> (14 - idx)) & 1);
}
vec3 concAlb(vec2 uv, vec3 wp, vec3 N, float seed, float stain, float ceilK){
  vec3 a = texture(uConc, uv * 0.27).rgb;
  vec3 b = texture(uConc, vec2(uv.y, -uv.x) * 0.091 + 0.37).rgb;
  float m = smoothstep(0.3, 0.7, vnoise(uv * 0.19 + seed * 7.0));
  vec3 d = texture(uConc, uv * 1.9).rgb;
  vec3 c = mix(a, b, m) * (0.72 + 0.55 * d);
  float lum = (c.r + c.g + c.b) / 3.0;
  vec3 alb = vec3(0.555) * mix(c, vec3(dot(c, vec3(0.333))), 0.65) * 1.12;
  float blot = fbm(uv * 0.55 + seed * 13.0);
  alb *= 0.74 + 0.5 * smoothstep(0.25, 0.75, blot);
  bool wallish = abs(N.y) < 0.5;
  if (wallish) {
    float sy = abs(fract(wp.y / 1.2 + 0.5) - 0.5) * 1.2;
    float sx = abs(fract(uv.x / 2.4 + 0.5) - 0.5) * 2.4;
    float seam = 1.0 - smoothstep(0.004, 0.016, min(sy, sx));
    alb *= 1.0 - 0.14 * seam * smoothstep(0.3, 0.7, vnoise(uv * 2.3));
    vec2 tq = vec2(fract(uv.x / 1.2 + 0.5) - 0.5, fract(wp.y / 0.6 + 0.5) - 0.5) * vec2(1.2, 0.6);
    alb *= 1.0 - 0.25 * (1.0 - smoothstep(0.01, 0.022, length(tq))) * step(0.55, h21(floor(vec2(uv.x / 1.2 + 0.5, wp.y / 0.6 + 0.5)) + seed));
    vec2 pc = vec2(uv.x / 1.8, wp.y / 1.4) + seed * 3.0;
    vec2 pi = floor(pc), pf = fract(pc);
    float hp = h21(pi + 3.0);
    if (hp > 0.86) {
      vec2 lo = vec2(0.12 + 0.2 * h21(pi + 5.0), 0.12 + 0.2 * h21(pi + 7.0)), hi = lo + vec2(0.3 + 0.35 * h21(pi + 9.0), 0.25 + 0.3 * h21(pi + 11.0));
      vec2 e = min(pf - lo, hi - pf);
      float inside = smoothstep(0.0, 0.015 + 0.02 * vnoise(uv * 14.0), min(e.x, e.y));
      alb = mix(alb, alb * (hp > 0.93 ? 1.22 : 0.8) * vec3(1.0, 1.0, 0.97), inside);
      alb *= 1.0 - 0.32 * (1.0 - smoothstep(0.0, 0.02, min(e.x, e.y))) * inside * 0.0 - 0.28 * smoothstep(0.03, 0.0, abs(min(e.x, e.y) - 0.012)) * step(0.0, min(e.x, e.y));
    }
    float st = smoothstep(0.58, 0.9, vnoise(vec2(uv.x * 2.6, wp.y * 0.11 + seed * 5.0))) * smoothstep(0.1, 1.9, wp.y);
    alb *= 1.0 - 0.3 * st * (0.5 + 0.5 * blot);
    alb *= 1.0 - 0.28 * (1.0 - smoothstep(0.0, 0.7, wp.y)) * (0.4 + blot);
    alb = mix(alb, alb * vec3(0.5, 0.42, 0.32), stain * 0.85);
    alb = mix(alb, alb * vec3(1.35, 0.8, 0.5), stain * 0.25 * smoothstep(0.4, 0.8, blot));
  } else {
    alb *= 1.0 - 0.15 * ceilK;
    float sm = smoothstep(0.55, 0.85, fbm(uv * 0.9 + seed * 4.0));
    alb *= 1.0 - 0.32 * sm;
    float pl = abs(fract(wp.x / 0.3 + 0.5) - 0.5) * 0.3;
    alb *= 1.0 - 0.18 * (1.0 - smoothstep(0.003, 0.01, pl)) * ceilK;
  }
  return alb;
}
vec3 brickAlb(vec2 uv, vec3 wp, float seed, float stain){
  vec2 p = vec2(uv.x, wp.y) + (vec2(vnoise(uv * 5.0), vnoise(uv * 5.0 + 31.0)) - 0.5) * 0.025;
  float row = floor(p.y / 0.085);
  float bx = p.x / 0.24 + h21(vec2(row, 3.0));
  vec2 f = vec2(fract(bx) * 0.24, fract(p.y / 0.085) * 0.085);
  float edge = min(min(f.x, 0.24 - f.x), min(f.y, 0.085 - f.y)) + (vnoise(p * 38.0) - 0.5) * 0.016;
  float joint = 1.0 - smoothstep(0.003, 0.014, edge);
  vec2 id = vec2(floor(bx), row);
  float hb = h21(id + seed);
  vec3 bc = mix(vec3(0.29, 0.235, 0.18), vec3(0.215, 0.195, 0.165), hb) * (0.8 + 0.35 * h21(id + 9.0));
  bc = mix(bc, vec3(0.27, 0.19, 0.135), 0.6 * step(0.86, h21(id + 4.0)));
  float grain = texture(uConc, uv * 1.7).r;
  vec3 alb = mix(bc, vec3(0.25, 0.225, 0.185), joint * 0.8) * (0.55 + 0.8 * grain);
  alb *= 1.0 - 0.3 * joint * step(0.6, vnoise(p * 7.0));
  alb *= 1.0 - 0.4 * step(0.93, h21(id + 17.0)) * (1.0 - joint);
  alb = mix(alb, alb * vec3(0.55, 0.47, 0.37), stain * 0.8);
  return alb;
}
float stroke(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float numeral(float digit, vec2 c) {
  return digit < 2.0
          ? min(min(stroke(c, vec2(0.008, -0.115), vec2(0.008, 0.115)), stroke(c, vec2(0.008, 0.115), vec2(-0.04, 0.07))), stroke(c, vec2(-0.042, -0.115), vec2(0.055, -0.115)))
          : digit < 3.5
          ? min(min(min(min(min(min(min(min(min(min(stroke(c, vec2(-0.042, 0.090), vec2(-0.018, 0.116)), stroke(c, vec2(-0.018, 0.116), vec2(0.020, 0.116))), stroke(c, vec2(0.020, 0.116), vec2(0.044, 0.092))), stroke(c, vec2(0.044, 0.092), vec2(0.044, 0.032))), stroke(c, vec2(0.044, 0.032), vec2(0.016, 0.004))), stroke(c, vec2(0.016, 0.004), vec2(-0.012, 0.004))), stroke(c, vec2(0.016, 0.004), vec2(0.048, -0.026))), stroke(c, vec2(0.048, -0.026), vec2(0.048, -0.090))), stroke(c, vec2(0.048, -0.090), vec2(0.022, -0.116))), stroke(c, vec2(0.022, -0.116), vec2(-0.018, -0.116))), stroke(c, vec2(-0.018, -0.116), vec2(-0.046, -0.090)))
          : min(min(stroke(c, vec2(0.022, -0.115), vec2(0.022, 0.115)), stroke(c, vec2(0.022, 0.115), vec2(-0.052, -0.035))), stroke(c, vec2(-0.052, -0.035), vec2(0.058, -0.035)));
}
void main(){
  float surf = vI.x;
  vec3 N = normalize(vN);
  vec3 wp = vW;
  vec3 toCam = cameraPosition - wp;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec2 luv = (wp.xz + N.xz * 0.14 - uLmOrg) / uLmSize;
  vec4 lm = texture(uLm, luv);
  vec3 col; vec3 emis = vec3(0.0);
  vec3 alb = vec3(0.4);
  bool lit = true; float spec = 0.0; float shin = 30.0;
  float ctx = 1.0;
  vec3 an = abs(N);
  vec2 uv = an.y > 0.55 ? wp.xz : (an.x > an.z ? vec2(wp.z, wp.y) : vec2(wp.x, wp.y));
  float seed = vI.y;
  if (surf < 0.5) {
    alb = concAlb(uv, wp, N, seed, vE.x, N.y < -0.5 ? 1.0 : 0.0) * vT;
  } else if (surf < 1.5) {
    vec3 render = concAlb(uv, wp, N, seed, vE.x, 0.0) * vec3(0.9, 0.85, 0.74);
    float bare = fbm(vec2(uv.x * 0.8, wp.y * 1.1) + seed * 17.0) + 0.14 * (1.0 - smoothstep(0.2, 1.4, wp.y));
    float open_ = smoothstep(0.47, 0.53, bare + 0.06 * (vnoise(uv * 13.0) - 0.5));
    alb = mix(render, brickAlb(uv, wp, seed, vE.x), open_) * vT;
    alb *= 1.0 - 0.3 * smoothstep(0.05, 0.0, abs(bare - 0.47));
  } else if (surf < 2.5) {
    vec3 a = texture(uConc, wp.xz * 0.23).rgb, b = texture(uConc, wp.xz * 0.071 + 0.3).rgb;
    float m = smoothstep(0.3, 0.7, vnoise(wp.xz * 0.2));
    vec3 c = mix(a, b, m) * (0.7 + 0.6 * texture(uConc, wp.xz * 1.7).rgb);
    alb = vec3(0.5, 0.47, 0.42) * c * vT;
    float dust = smoothstep(0.35, 0.75, fbm(wp.xz * 1.3));
    alb = mix(alb, vec3(0.62, 0.58, 0.5) * (0.8 + 0.4 * c) * vT, 0.45 * dust);
    vec2 jq = abs(fract(wp.xz / 2.5 + 0.5) - 0.5) * 2.5;
    alb *= 1.0 - 0.45 * (1.0 - smoothstep(0.005, 0.017, min(jq.x, jq.y)));
    if (vI.y > 0.5 && vI.y < 1.5) alb = vec3(0.1, 0.07, 0.05) * (0.6 + c);
    if (vI.y > 1.5) {
      vec2 cell = floor(wp.xz * 14.0); vec2 f = fract(wp.xz * 14.0) - 0.5;
      if (mod(cell.x + cell.y, 2.0) > 0.5) f = f.yx;
      float bump = 1.0 - smoothstep(0.6, 1.0, length(f * vec2(2.4, 7.0)));
      vec2 j = abs(fract(wp.xz / 1.25 + 0.5) - 0.5) * 1.25;
      alb = vec3(0.2, 0.18, 0.15) * (0.6 + c) * (1.0 + 0.5 * bump) * (1.0 - 0.7 * (1.0 - smoothstep(0.006, 0.02, min(j.x, j.y))));
      alb = mix(alb, vec3(0.22, 0.11, 0.05), 0.5 * smoothstep(0.5, 0.8, fbm(wp.xz * 1.7)));
      spec = 0.35; shin = 24.0;
    }
  } else if (surf < 3.5) {
    vec2 g = fract(wp.xz * 9.0);
    if (g.x > 0.28 && g.y > 0.28) discard;
    alb = vec3(0.3, 0.3, 0.3) * (0.7 + 0.5 * vnoise(wp.xz * 30.0)) * vT;
    alb = mix(alb, vec3(0.3, 0.16, 0.08), 0.35 * smoothstep(0.4, 0.8, fbm(wp.xz * 3.0)));
    spec = 0.5; shin = 40.0;
  } else if (surf < 4.5) {
    float u = vU.x, v = vU.y;
    float weave = 0.93 + 0.07 * sin(u * 260.0) * sin(v * 190.0);
    float grime = fbm(vec2(u * 0.8, v * 3.0) + seed * 9.0);
    alb = vT * weave * (0.55 + 0.5 * grime) * 0.8;
    alb *= 1.0 - 0.3 * smoothstep(0.55, 0.85, fbm(wp.xz * 3.0 + wp.y * 2.0));
    float tear = smoothstep(0.74 - 0.1 * seed, 0.86, fbm(vec2(u * 1.7, v * 4.0) + seed * 21.0));
    float ragged = smoothstep(0.0, 0.2, tear - 0.05 * vnoise(vec2(u, v) * 60.0));
    vec3 under = mix(vec3(0.16, 0.13, 0.1), vec3(0.3, 0.27, 0.22), vnoise(vec2(u * 90.0, v * 14.0)));
    alb = mix(alb, under, ragged * step(0.25, seed + 0.2));
    alb *= 1.0 - 0.3 * smoothstep(0.0, 1.0, 1.0 - N.y) * 0.5;
    alb *= 0.95 + 0.1 * h21(floor(vec2(u * 3.0, v * 8.0)));
    spec = 0.04; shin = 10.0;
  } else if (surf < 5.5) {
    float rn = fbm(wp.xz * 5.0 + wp.y * 4.0 + seed * 7.0);
    float rust = smoothstep(0.52 - 0.3 * vI.w * 0.5 - seed * 0.1, 0.8, rn);
    alb = vT * (0.85 + 0.3 * vnoise(wp.xz * 17.0 + wp.y * 11.0));
    alb = mix(alb, vec3(0.34, 0.16, 0.07) * (0.6 + 0.8 * vnoise(wp.xz * 40.0 + wp.y * 30.0)), rust * (0.25 + 0.7 * vI.w + 0.3 * seed));
    float chip = step(0.93, vnoise(wp.xz * 55.0 + wp.y * 40.0));
    alb = mix(alb, vec3(0.22, 0.2, 0.19), chip * 0.7);
    alb *= 1.0 - 0.35 * smoothstep(0.55, 0.85, fbm(vec2(vU.x * 1.4, vU.y * 3.0) + seed * 5.0));
    spec = 0.55 * (1.0 - rust); shin = 38.0;
  } else if (surf < 6.5) {
    alb = vT * (0.75 + 0.35 * vnoise(wp.xz * 30.0 + wp.y * 22.0));
    alb = mix(alb, vec3(0.3, 0.17, 0.09) * (0.6 + vnoise(wp.xz * 20.0)), smoothstep(0.55, 0.8, fbm(wp.xz * 4.0 + wp.y * 3.0)) * 0.6 * vI.y);
    spec = 0.7; shin = 28.0;
  } else if (surf < 7.5) {
    float on = vI.y;
    float fl = 1.0;
    float id = vI.z;
    if (h21(vec2(id, 5.0)) < 0.12) fl = 0.55 + 0.45 * step(0.35, vnoise(vec2(uTime * 9.0 + id, id)));
    vec3 c = vT;
    emis = c * 3.2 * on * fl + vec3(0.02) * c * (1.0 - on);
    alb = vec3(0.4) * c; lit = on < 0.5;
    if (on > 0.5) lit = false;
  } else if (surf < 8.5) {
    alb = vT * (0.8 + 0.4 * vnoise(wp.xz * 35.0 + wp.y * 20.0));
    spec = 0.5; shin = 18.0;
  } else if (surf < 9.5) {
    vec2 q = vU;
    vec3 paint = vT * (0.9 + 0.25 * fbm(q * 5.0 + vI.w * 20.0));
    float style = vI.y;
    float emb = 0.0; float pe = 0.0;
    vec2 pc1 = vec2(0.45, 0.62), ph1 = vec2(0.3, 0.33);
    vec2 pc2 = vec2(0.45, 1.5), ph2 = vec2(0.3, 0.38);
    vec2 d1 = abs(q - pc1) - ph1, d2 = abs(q - pc2) - ph2;
    if (style > 1.5) { d1 = abs(q - vec2(0.45, 0.78)) - vec2(0.3, 0.55); d2 = abs(q - vec2(0.45, 1.7)) - vec2(0.3, 0.18); }
    else if (style > 0.5) { d1 = abs(q - vec2(0.45, 1.05)) - vec2(0.31, 0.82); d2 = vec2(1.0); }
    float e1 = max(d1.x, d1.y), e2 = max(d2.x, d2.y);
    float e = min(e1, e2);
    pe = 1.0 - smoothstep(0.0, 0.025, abs(e));
    emb = step(e, 0.0);
    paint *= 1.0 - 0.38 * pe * step(vI.z, 2.0);
    paint *= 1.0 + 0.08 * emb;
    float flake = smoothstep(0.6, 0.78, fbm(q * 7.0 + vI.w * 31.0)) * (0.3 + 0.7 * smoothstep(1.2, 0.0, q.y)) ;
    paint = mix(paint, vec3(0.21, 0.19, 0.17) * (0.7 + vnoise(q * 40.0)), flake * (0.35 + 0.5 * vI.w));
    paint *= 1.0 - 0.45 * smoothstep(0.35, 0.0, q.y);
    paint = mix(paint, paint * vec3(0.6, 0.5, 0.35), smoothstep(0.55, 0.85, vnoise(vec2(q.x * 4.0, q.y * 0.4 + vI.w * 9.0))) * 0.5);
    alb = paint;
    float digit = vI.z;
    if (digit > 0.5) {
      float grime = 0.82 + 0.3 * fbm(q * 5.0 + vI.w * 17.0);
      if (digit > 2.0) {
        alb = (digit < 3.5 ? vec3(0.23, 0.022, 0.018) : vec3(0.032, 0.068, 0.092)) * grime;
        alb *= 1.0 - 0.3 * smoothstep(0.45, 0.0, q.y);
      }
      vec2 kp = abs(q - vec2(0.445, 0.14)) - vec2(0.41, 0.11);
      if (max(kp.x, kp.y) < 0.0) alb = vec3(0.36, 0.35, 0.33) * (0.75 + 0.4 * vnoise(vec2(q.x * 6.0, q.y * 140.0))) * grime;
      if (vI.w < 0.5) {
      vec2 c = q - vec2(0.41, 1.5);
      vec2 bk = abs(c) - vec2(0.095, 0.17);
      if (max(bk.x, bk.y) < 0.0) {
        alb = vec3(0.018);
        float sd = numeral(digit, c);
        float ink = (1.0 - smoothstep(0.018, 0.021, sd)) * (0.8 + 0.2 * step(0.3, vnoise(q * 130.0)));
        alb = mix(alb, vec3(0.8, 0.78, 0.7), ink);
        emis += vec3(0.8, 0.78, 0.7) * ink * 0.06;
      }
      } else if (vI.w < 0.75) {
        vec2 c = q - vec2(0.41, 1.5) + 0.007 * (vec2(vnoise(q * 45.0), vnoise(q * 45.0 + 9.0)) - 0.5);
        float sd = 9.0;
        for (int k = 0; k < 2; k++) {
          vec2 p = c + float(k) * vec2(0.006, -0.004);
          float r;
          if (digit < 2.0) r = stroke(p, vec2(0.004, 0.13), vec2(-0.008, -0.13));
          else if (digit < 3.5) r = min(min(stroke(p, vec2(-0.07, 0.12), vec2(-0.08, -0.125)), stroke(p, vec2(0.004, 0.13), vec2(-0.006, -0.12))), stroke(p, vec2(0.078, 0.125), vec2(0.07, -0.13)));
          else r = min(min(stroke(p, vec2(-0.085, 0.125), vec2(-0.09, -0.125)), stroke(p, vec2(-0.035, 0.12), vec2(0.03, -0.125))), stroke(p, vec2(0.095, 0.13), vec2(0.03, -0.125)));
          sd = min(sd, r + float(k) * 0.002);
        }
        float cut = (1.0 - smoothstep(0.003, 0.007, sd)) * (0.7 + 0.3 * step(0.25, vnoise(q * 170.0)));
        alb = mix(alb, digit > 2.0 ? vec3(0.62, 0.6, 0.55) : vec3(0.09, 0.08, 0.07), cut);
      } else {
        vec2 o = q - vec2(0.41, 1.48);
        vec2 c = vec2(o.x * 0.9976 + o.y * 0.07, o.y * 0.9976 - o.x * 0.07);
        vec2 pb = abs(c) - vec2(0.13, 0.17);
        float edge = max(pb.x, pb.y);
        alb *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.012, edge)) * step(0.0, edge);
        if (edge < 0.0) {
          alb = vec3(0.72, 0.69, 0.6) * (0.85 + 0.2 * fbm(c * 22.0 + 4.0));
          float sd = numeral(digit, c * 1.12 + 0.006 * (vec2(vnoise(c * 28.0), vnoise(c * 28.0 + 5.0)) - 0.5)) / 1.12;
          alb = mix(alb, vec3(0.025, 0.025, 0.035), (1.0 - smoothstep(0.01, 0.014, sd)) * (0.85 + 0.15 * vnoise(c * 200.0)));
        }
        vec2 t = vec2(abs(c.x) - 0.12, abs(c.y) - 0.16);
        vec2 tr = vec2(t.x + t.y, t.x - t.y) * 0.707;
        if (c.y > 0.0 && abs(tr.x * sign(c.x)) < 0.02 && abs(tr.y) < 0.055) alb = mix(alb, vec3(0.45, 0.36, 0.2), 0.75);
        if (c.y < 0.0 && abs(tr.y) < 0.02 && abs(tr.x) < 0.055) alb = mix(alb, vec3(0.45, 0.36, 0.2), 0.75);
      }
      vec2 sl = abs(q - vec2(0.66, 1.5)) - vec2(0.05, 0.2);
      float se = max(sl.x, sl.y);
      if (digit > 3.5 && se < 0.022) {
        alb = vec3(0.05, 0.09, 0.11);
        if (se < 0.0) alb = vec3(0.03, 0.035, 0.035) + vec3(0.09) * step(0.9, max(fract((q.x + q.y) * 38.0), fract((q.x - q.y) * 38.0)));
      }
    }
    if (vE.y > 0.5) {
      vec2 wd = abs(q - vec2(0.45, 1.58)) - vec2(0.15, 0.2);
      float we = max(wd.x, wd.y);
      if (we < 0.0) { alb = vec3(0.0); emis = vec3(0.012, 0.014, 0.014) * (1.0 + 2.0 * smoothstep(0.05, 0.0, abs(q.x - 0.3 - 0.2 * (q.y - 1.4)))); }
      else if (we < 0.035) alb = vec3(0.12, 0.12, 0.11);
    }
    spec = 0.15; shin = 16.0;
  } else if (surf < 10.5) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  } else if (surf < 11.5) {
    float cor = 0.85 + 0.15 * sin(uv.y * 160.0);
    alb = vT * cor * (0.75 + 0.5 * fbm(uv * 6.0 + seed * 9.0));
    alb *= 1.0 - 0.25 * smoothstep(0.55, 0.8, fbm(uv * 2.0 + 4.0));
  } else if (surf < 12.5) {
    float gr = vnoise(vec2(wp.x * 2.0 + wp.z * 2.0, wp.y * 38.0 + wp.x * 3.0));
    alb = vT * (0.55 + 0.7 * gr) * (0.8 + 0.4 * fbm(uv * 4.0 + seed * 5.0));
  } else if (surf < 13.5) {
    float tp = vI.y;
    if (tp < 0.5) { alb = vT * (0.6 + 0.7 * vnoise(wp.xz * 60.0)) * (0.8 + 0.4 * fbm(wp.xz * 0.8)); alb *= 1.0 - 0.3 * smoothstep(0.55, 0.85, fbm(wp.xz * 1.4 + 3.0)); }
    else if (tp < 1.5) { vec2 g = abs(fract(wp.xz / 0.6 + 0.5) - 0.5) * 0.6; alb = vT * (0.8 + 0.3 * vnoise(wp.xz * 40.0)) * (1.0 - 0.5 * (1.0 - smoothstep(0.004, 0.012, min(g.x, g.y)))); alb *= 1.0 - 0.35 * step(0.82, h21(floor(wp.xz / 0.6))) - 0.18 * smoothstep(0.55, 0.85, fbm(wp.xz * 0.8)); }
    else if (tp < 2.5) { alb = vT * (0.85 + 0.25 * fbm(uv * 3.0)); alb *= mix(0.55, 1.0, smoothstep(0.9, 1.3, wp.y)); alb *= 1.0 - 0.35 * smoothstep(0.5, 0.85, fbm(vec2(uv.x * 1.3, wp.y * 0.2) + 7.0)); }
    else if (tp < 3.5) { vec3 c = texture(uConc, wp.xz * 0.25).rgb; alb = vT * c * 0.9 * (0.8 + 0.4 * fbm(wp.xz * 0.5)); vec2 jq = abs(fract(wp.xz / 4.0 + 0.5) - 0.5) * 4.0; alb *= 1.0 - 0.4 * (1.0 - smoothstep(0.005, 0.02, min(jq.x, jq.y))); alb = mix(alb, vec3(0.62, 0.55, 0.2) * vT, 0.55 * step(abs(fract(wp.x / 6.0) - 0.5), 0.012)); }
    else alb = vT * (0.8 + 0.3 * fbm(wp.xz * 2.0));
  } else if (surf < 14.5) {
    vec2 q = (vU - 0.5) * 2.0; float r = length(q), ang = atan(q.y, q.x);
    float tick = step(0.78, r) * step(0.5, fract(ang * 3.8197));
    float needle = (1.0 - smoothstep(0.0, 0.07, abs(sin(ang - (0.7 + vI.y * 2.2)) * r))) * step(0.0, cos(ang - 0.7 - vI.y * 2.2)) * step(r, 0.76);
    alb = vec3(0.78, 0.75, 0.66) * (1.0 - 0.6 * tick) * (1.0 - 0.92 * needle) * (1.0 - 0.5 * smoothstep(0.86, 1.0, r));
    spec = 0.4; shin = 60.0;
  } else if (surf < 15.5) {
    vec2 q = vU;
    vec2 g = vec2((q.x - 0.07) / 0.86 * 15.0, (0.84 - q.y) / 0.68 * 5.0);
    float ch = floor(g.x / 4.0);
    int bits = ch < 0.5 ? 31207 : ch < 1.5 ? 23213 : ch < 2.5 ? 29847 : 29842;
    float on = glyph(bits, vec2(floor(mod(g.x, 4.0)), floor(g.y)));
    emis = mix(vec3(0.62, 0.6, 0.52), vec3(1.6, 0.04, 0.02), on) * (0.85 + 0.15 * vnoise(q * 30.0));
    lit = false;
  } else if (surf > 18.5) {
    vec3 under = concAlb(uv, wp, N, seed, vE.x, 0.0);
    vec3 wash = vec3(0.56, 0.51, 0.39) * (0.7 + 0.6 * texture(uConc, uv * 0.8).r);
    float peel = smoothstep(0.44, 0.5, fbm(uv * 1.7 + seed * 11.0) + 0.22 * (1.0 - smoothstep(0.1, 1.3, wp.y)) + 0.07 * (vnoise(uv * 17.0) - 0.5));
    alb = mix(wash, under * 0.9, peel);
    float drip = smoothstep(0.55, 0.9, vnoise(vec2(uv.x * 3.0, wp.y * 0.13 + seed * 5.0))) * smoothstep(0.3, 2.2, wp.y);
    alb = mix(alb, alb * vec3(0.6, 0.47, 0.3), 0.65 * drip);
    alb *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.75, wp.y)) * (0.3 + fbm(uv * 1.4));
    alb = mix(alb, alb * vec3(0.55, 0.45, 0.32), vE.x * 0.8);
    alb *= vT;
  } else {
    alb = vec3(0.45, 0.42, 0.36) * vT * (0.8 + 0.3 * fbm(uv * 2.0));
    lm = vec4(0.12 + 0.08 * h21(vec2(floor(wp.x), 1.0)), 0.0, 0.0, 1.0);
  }
  if (lit && (surf < 1.5 || surf > 3.5) && abs(surf - 9.0) > 0.5 && abs(surf - 14.0) > 0.5) {
    float patchy = fbm(wp.xz * 4.0 + wp.y * 1.7);
    float settle = smoothstep(0.15, 0.95, N.y) * (0.55 + 0.45 * smoothstep(0.25, 0.7, patchy));
    alb = mix(alb, vec3(0.37, 0.32, 0.23) * (0.85 + 0.3 * vnoise(wp.xz * 70.0)), settle * 0.85);
    alb *= mix(vec3(1.0), vec3(0.88, 0.81, 0.68), smoothstep(0.35, 0.75, patchy) * 0.7);
    spec *= 0.4 * (1.0 - settle);
  }
  if (lit) {
    float facing = N.y > 0.5 ? 0.82 : (N.y < -0.5 ? 1.12 : 1.0);
    float hgt = mix(0.78, 1.1, smoothstep(0.0, 2.4, wp.y));
    vec3 warm = vec3(1.0, 0.58, 0.19), cool = vec3(1.0, 0.89, 0.66), emer = vec3(0.34, 0.05, 0.36);
    vec3 L = (warm * lm.r * 1.6 + cool * lm.g * 1.12 + emer * lm.b * 1.3) * facing * hgt * 0.86;
    vec3 amb = vec3(uAmb) * vec3(1.0, 0.9, 0.8) * (0.55 + 0.45 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
    vec3 torch = vec3(0.0);
    if (uTorch > 0.5) {
      float cs = dot(-V, uTorchDir);
      float spot = smoothstep(0.86, 0.975, cs) / (1.0 + dist * dist * 0.055);
      torch = vec3(1.0, 0.93, 0.78) * 3.2 * spot * max(dot(N, V), 0.2);
      spec += 0.0;
    }
    col = alb * (amb + L + torch + vec3(0.002));
    if (spec > 0.0) {
      vec3 Hh = normalize(V + vec3(0.0, 1.0, 0.0));
      float s = pow(max(dot(N, Hh), 0.0), shin) * spec;
      col += s * (warm * lm.r * 1.5 + cool * lm.g * 1.0 + emer * lm.b + (uTorch > 0.5 ? vec3(0.8) * smoothstep(0.86, 0.975, dot(-V, uTorchDir)) * 0.6 : vec3(0.0)));
      float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * spec * 0.3;
      col += rim * (warm * lm.r + cool * lm.g + emer * lm.b) * 0.8;
    }
    col += emis;
  } else col = emis;
  float fd = dist * uFogD * (1.0 + 0.4 * (uHeat - 1.0));
  float fog = 1.0 - exp(-fd * fd * 0.8 - fd * 0.25);
  vec3 fcol = vec3(0.022, 0.021, 0.019) + lm.r * vec3(0.42, 0.25, 0.09) + lm.g * vec3(0.25, 0.21, 0.14);
  fcol += vec3(0.05, 0.006, 0.07) * lm.b;
  col = mix(col, fcol, fog);
  col *= 1.0 - smoothstep(27.0, 44.0, dist);
  col = 1.0 - exp(-col * 1.15);
  col = pow(col, vec3(0.4545));
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.45);
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, vec3(lum), 0.3 * uSan);
  col += (h21(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.03;
  gl_FragColor = vec4(col * uFade, 1.0);
}`;

export function makeChunkMaterial(shared: Shared, lm: THREE.Texture, org: THREE.Vector2, size: number) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uLm: { value: lm }, uLmOrg: { value: org }, uLmSize: { value: size } } as unknown as Record<string, THREE.IUniform>,
    vertexShader: VERT, fragmentShader: FRAG,
  });
}

const GLOW_VERT = `
attribute vec3 aCorner; attribute vec3 aCol;
uniform float uFogD;
varying vec2 vQ; varying vec3 vC;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float d = length(mv.xyz);
  mv.xy += aCorner.xy * aCorner.z;
  mv.z += 0.22;
  vQ = aCorner.xy;
  float fd = d * uFogD;
  vC = aCol * exp(-fd * fd * 0.5) * smoothstep(0.4, 1.8, d) * (1.0 - smoothstep(27.0, 44.0, d));
  gl_Position = projectionMatrix * mv;
}`;
const GLOW_FRAG = `
precision highp float;
uniform float uFade;
varying vec2 vQ; varying vec3 vC;
void main(){
  float r = length(vQ);
  float a = max(0.0, 1.0 - r);
  gl_FragColor = vec4(vC * (a * a * a * 0.9 + a * a * 0.12) * uFade, 1.0);
}`;
export function makeGlowMaterial(shared: Shared) {
  return new THREE.ShaderMaterial({
    uniforms: { uFade: shared.uFade, uFogD: shared.uFogD } as unknown as Record<string, THREE.IUniform>,
    vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}
export function makeGlowGeometry(glows: { x: number; y: number; z: number; s: number; r: number; g: number; b: number }[]) {
  const pos: number[] = [], cor: number[] = [], col: number[] = [], idx: number[] = [];
  glows.forEach((q, i) => {
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(q.x, q.y, q.z); cor.push(u, v, q.s); col.push(q.r, q.g, q.b); }
    const o = i * 4;
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aCorner", new THREE.Float32BufferAttribute(cor, 3));
  g.setAttribute("aCol", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(new THREE.Uint16BufferAttribute(idx, 1));
  return g;
}
