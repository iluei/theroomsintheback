// Surface shader (procedural brick, concrete, metals, stone, glass), baked-lightmap lighting, lamp halos and dust motes.
import * as THREE from "three";

export const FAR = 46;
export const NDL = 8;
export interface Shared { [k: string]: { value: unknown }; uTime: { value: number } }
export function createShared(): Shared {
  const dl: THREE.Vector4[] = [], dc: THREE.Vector3[] = [];
  for (let i = 0; i < NDL; i++) { dl.push(new THREE.Vector4(0, 0, 0, 0)); dc.push(new THREE.Vector3()); }
  return {
    uTime: { value: 0 }, uAmb: { value: 0.012 }, uFogD: { value: 0.045 }, uTorch: { value: 0 }, uTorchDir: { value: new THREE.Vector3(0, 0, -1) },
    uFade: { value: 1 }, uSan: { value: 0 }, uHeat: { value: 0.4 }, uFlash: { value: 0 }, uFar: { value: FAR }, uDL: { value: dl }, uDC: { value: dc },
  };
}
export function makeLightTexture(data: Uint8Array, n: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data as unknown as Uint8Array<ArrayBuffer>, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  return t;
}

const VERT = `
attribute vec3 aTint; attribute vec4 aInfo; attribute vec2 aEx;
uniform float uTime;
varying vec3 vW; varying vec3 vN; varying vec3 vT; varying vec4 vI; varying vec2 vU; varying vec2 vE;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  if (aEx.y > 0.01 && aInfo.x > 7.5 && aInfo.x < 8.5) { float ph = wp.x * 0.7 + wp.z * 0.9; wp.xz += vec2(sin(uTime * 1.1 + ph), cos(uTime * 0.8 + ph * 1.3)) * aEx.y * 0.09; }
  if (aInfo.x > 17.5 && aInfo.x < 18.5 && aInfo.w > 0.0) {
    float h = clamp((wp.y - aInfo.w) / 0.36, 0.0, 1.0), k = aInfo.z * 17.0 + atan(position.z, position.x);
    wp.x += (sin(uTime * 7.3 + wp.y * 19.0 + k) * 0.6 + sin(uTime * 3.1 + aInfo.z * 9.0)) * h * 0.035;
    wp.z += cos(uTime * 6.1 + wp.y * 23.0 + k) * h * 0.03;
    wp.y += (sin(uTime * 11.0 + k * 2.0) * 0.5 + sin(uTime * 5.7 + k)) * h * h * 0.06;
  }
  vW = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vT = aTint; vI = aInfo; vU = uv; vE = aEx;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = `
precision highp float; precision highp sampler2D;
varying vec3 vW; varying vec3 vN; varying vec3 vT; varying vec4 vI; varying vec2 vU; varying vec2 vE;
uniform sampler2D uLm;
uniform vec2 uLmOrg; uniform float uLmSize; uniform float uLmH;
uniform float uTime, uAmb, uFogD, uTorch, uFade, uSan, uHeat, uFlash, uFar;
uniform vec3 uTorchDir;
uniform vec4 uDL[8]; uniform vec3 uDC[8];
uint pcg(uint v){ uint s = v*747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float h21(vec2 p){ ivec2 q = ivec2(floor(p)); return float(pcg(uint(q.x) * 1973u ^ pcg(uint(q.y) * 9277u + 11u))) / 4294967295.0; }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03 + 17.0; a *= 0.5; } return s; }
float sdBox(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdHeart(vec2 p){ p.x = abs(p.x); if (p.y + p.x > 1.0) return length(p - vec2(0.25, 0.75)) - 0.35355;
  return sqrt(min(dot(p - vec2(0.0, 1.0), p - vec2(0.0, 1.0)), dot(p - 0.5 * max(p.x + p.y, 0.0), p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y); }

vec3 brickAlb(vec2 p, float bond, float seed, float soot, vec3 base, out float relief){
  p += (vec2(vnoise(p * 6.0), vnoise(p * 6.0 + 31.0)) - 0.5) * 0.006;
  float row = floor(p.y / 0.085);
  float hdr = (bond > 0.5 && bond < 1.5) ? mod(row, 2.0) : 0.0;
  float len = hdr > 0.5 ? 0.115 : 0.23;
  float off = hdr > 0.5 ? mod(floor(row * 0.5), 2.0) * 0.5 : mod(row, 2.0) * 0.5;
  if (bond > 1.5) off = 0.5 * mod(row, 2.0);
  float bx = p.x / len + off;
  float fx = fract(bx), fy = fract(p.y / 0.085);
  vec2 id = vec2(floor(bx) + 7.0 * hdr, row);
  float ex = min(fx, 1.0 - fx) * len, ey = min(fy, 1.0 - fy) * 0.085;
  float edge = min(ex, ey) + (vnoise(p * 42.0) - 0.5) * 0.004;
  float aa = clamp(fwidth(p.y) / 0.085, 0.0, 1.0);
  float joint = (1.0 - smoothstep(0.0035, 0.0075, edge)) * (1.0 - smoothstep(0.25, 0.8, aa));
  float hb = h21(id + seed * 31.0), hc = h21(id + 91.0 + seed);
  vec3 bc = base * (0.62 + 0.62 * hb);
  float batch = smoothstep(0.42, 0.62, fbm(p * 0.5 + seed * 13.0));
  bc = mix(bc, bc * vec3(1.22, 0.86, 0.72), batch * 0.7);
  bc *= 1.0 + (hc - 0.5) * 0.25;
  bc = mix(bc, bc * vec3(0.55, 0.5, 0.5), step(0.955, h21(id + 5.0)));
  float pu = smoothstep(0.74, 0.86, vnoise(vec2(p.x * 0.9, p.y * 0.3) + seed * 50.0)) * step(0.9, h21(floor(p * 0.22) + seed));
  bc = mix(bc, vec3(0.34, 0.1, 0.48) * (0.7 + 0.5 * hb), pu);
  float grain = vnoise(p * 120.0);
  bc *= 0.8 + 0.4 * grain;
  vec3 mortar = vec3(0.44, 0.41, 0.36) * (0.8 + 0.4 * vnoise(p * 70.0));
  vec3 alb = mix(bc, mortar, joint);
  alb *= 1.0 - 0.35 * step(0.9, h21(id + 33.0)) * smoothstep(0.012, 0.0, edge) * (1.0 - joint);
  relief = (1.0 - joint) * (0.85 + 0.3 * (fy > 0.5 ? smoothstep(0.012, 0.0, ey) : -smoothstep(0.012, 0.0, ey) * 0.7));
  float sootk = soot * (0.4 + 0.9 * fbm(p * 1.2 + seed * 5.0)) * (0.55 + 0.45 * smoothstep(0.3, 2.5, vW.y));
  alb = mix(alb, alb * vec3(0.32, 0.3, 0.3), clamp(sootk, 0.0, 0.85));
  return alb;
}
vec3 concAlb(vec2 uv, vec3 N, float kind, float seed, float wear){
  float n1 = fbm(uv * 1.7 + seed * 9.0), n2 = fbm(uv * 9.0 + 3.0), n3 = vnoise(uv * 55.0);
  vec3 c = vec3(0.52, 0.5, 0.46) * (0.62 + 0.6 * n1) * (0.85 + 0.3 * n2) * (0.88 + 0.2 * n3);
  c *= 1.0 - 0.5 * step(0.985, vnoise(uv * 38.0));
  float crack = 1.0 - smoothstep(0.0, 0.012, abs(fbm(uv * 3.0 + seed * 20.0) - 0.5));
  c *= 1.0 - 0.45 * crack * step(0.5, h21(floor(uv * 0.6) + seed));
  if (kind > 0.5 && kind < 1.5) { float pl = abs(fract(uv.x / 0.3 + 0.5) - 0.5) * 0.3; c *= 1.0 - 0.18 * (1.0 - smoothstep(0.002, 0.008, pl)); }
  if (kind > 1.5 && kind < 2.5) c *= 0.8;
  if (kind > 2.5) c *= 1.1;
  c *= 1.0 - 0.35 * wear * smoothstep(0.45, 0.8, fbm(uv * 0.8 + 11.0));
  return c;
}
float voro(vec2 p, out float cid){ vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0; cid = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = vec2(h21(i + g), h21(i + g + 17.0)); float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; cid = h21(i + g + 3.0); } else if (d < d2) d2 = d; }
  return d2 - d1; }
vec3 stained(vec2 q, float variant, out float lead){
  float panelI = floor(clamp(q.x, 0.0, 0.999) * 3.0);
  vec2 pq = vec2(fract(clamp(q.x, 0.0, 0.999) * 3.0) - 0.5, q.y / 0.72);
  float cid; float ed = voro(q * vec2(9.0, 14.0), cid);
  lead = 1.0 - smoothstep(0.0, max(0.05, fwidth(ed) * 1.5), ed);
  vec3 bgc[4]; bgc[0] = vec3(0.1, 0.18, 0.55); bgc[1] = vec3(0.6, 0.08, 0.08); bgc[2] = vec3(0.12, 0.4, 0.22); bgc[3] = vec3(0.7, 0.5, 0.12);
  int bi = int(floor(cid * 3.99));
  vec3 bg = bgc[bi] * (0.6 + 0.5 * h21(vec2(cid * 71.0, 3.0)));
  if (q.y > 0.72) {
    vec2 r = vec2(q.x - 0.5, (q.y - 0.86) * 0.9) * 2.0;
    float a = atan(r.y, r.x), rr = length(r);
    vec3 rc = mix(vec3(0.65, 0.07, 0.08), vec3(0.1, 0.2, 0.6), step(0.0, sin(a * 6.0)));
    rc = mix(rc, vec3(0.9, 0.7, 0.2), smoothstep(0.1, 0.0, abs(rr - 0.55)) + smoothstep(0.12, 0.0, rr));
    lead = max(lead, 1.0 - smoothstep(0.0, 0.03, abs(abs(sin(a * 3.0)) - 0.0) * rr * 1.0 + 0.0 * rr));
    return mix(bg, rc, step(rr, 0.8));
  }
  int kind = int(mod(panelI + variant, 3.0));
  vec3 col = bg; float x = pq.x, y = pq.y;
  if (kind == 0) {
    float helm = length(vec2(x, y - 0.74)) - 0.075;
    float body = sdBox(vec2(x, y - 0.55), vec2(0.115, 0.17));
    float tab = sdBox(vec2(x, y - 0.5), vec2(0.07, 0.15));
    float legs = min(sdBox(vec2(x - 0.045, y - 0.27), vec2(0.035, 0.16)), sdBox(vec2(x + 0.045, y - 0.27), vec2(0.035, 0.16)));
    float plume = sdBox(vec2(x - 0.02 - 0.05 * (y - 0.8), y - 0.83), vec2(0.016, 0.07));
    float sword = sdBox(vec2(x - 0.2, y - 0.42), vec2(0.014, 0.24));
    col = mix(col, vec3(0.04, 0.04, 0.05), step(min(min(helm, body), legs), 0.0));
    col = mix(col, vec3(0.75, 0.06, 0.05), step(min(tab, plume), 0.0));
    col = mix(col, vec3(0.7, 0.7, 0.72), step(sword, 0.0));
  } else if (kind == 1) {
    float halo = abs(length(vec2(x, y - 0.86)) - 0.085) - 0.012;
    float head = length(vec2(x, y - 0.77)) - 0.055;
    float w = mix(0.065, 0.2, clamp((0.7 - y) / 0.45, 0.0, 1.0));
    float robe = max(abs(x) - w, max(y - 0.7, 0.3 - y));
    vec2 wl = vec2(abs(x) - 0.2, y - 0.6); float wing = length(wl * vec2(1.0, 0.45)) - 0.12;
    col = mix(col, vec3(0.95, 0.92, 0.8), step(min(min(robe, head), wing), 0.0));
    col = mix(col, vec3(1.0, 0.82, 0.25), step(halo, 0.0));
    for (int k = 0; k < 4; k++) { float fx = -0.3 + float(k) * 0.2 + 0.03 * float(k % 2); float s1 = min(length(vec2(x - fx, y - 0.17)) - 0.03, sdBox(vec2(x - fx, y - 0.09), vec2(0.032, 0.06)));
      vec3 kc = k == 0 ? vec3(0.7, 0.1, 0.1) : k == 1 ? vec3(0.15, 0.3, 0.7) : k == 2 ? vec3(0.2, 0.55, 0.3) : vec3(0.5, 0.2, 0.6);
      col = mix(col, kc, step(s1, 0.0)); }
  } else {
    float head = length(vec2(x, y - 0.72)) - 0.06;
    float w = mix(0.085, 0.19, clamp((0.64 - y) / 0.4, 0.0, 1.0));
    float robe = max(abs(x) - w, max(y - 0.65, 0.2 - y));
    col = mix(col, vec3(0.88, 0.7, 0.55), step(head, 0.0));
    col = mix(col, vec3(0.12, 0.2, 0.55), step(robe, 0.0));
    float hr = sdHeart((vec2(x, y - 0.5) / 0.075) + vec2(0.0, 0.05));
    col = mix(col, vec3(0.9, 0.05, 0.08), step(hr, 0.0));
  }
  return col;
}
float glyphs(vec2 uv, float seed){
  vec2 c = floor(uv * vec2(6.0, 9.0)), f = fract(uv * vec2(6.0, 9.0));
  float on = step(0.3, h21(c + seed * 7.0));
  float s = 0.0; float k = h21(c + 13.0 + seed);
  if (k < 0.25) s = step(abs(f.x - 0.5), 0.09);
  else if (k < 0.5) s = step(abs(f.y - 0.5), 0.09) + step(abs(length(f - 0.5) - 0.3), 0.07);
  else if (k < 0.75) s = step(abs(f.x - f.y), 0.1) * step(0.15, f.x) * step(f.x, 0.85);
  else s = step(abs(length(f - vec2(0.5, 0.35)) - 0.22), 0.07) + step(abs(f.x - 0.5), 0.07) * step(0.55, f.y);
  return clamp(s, 0.0, 1.0) * on * step(0.12, f.x) * step(f.x, 0.9);
}
void main(){
  float surf = vI.x;
  vec3 N = normalize(vN);
  vec3 wp = vW;
  vec3 toCam = cameraPosition - wp;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  if (dot(N, V) < 0.0) N = -N;
  vec2 luv = (wp.xz + N.xz * 0.14 - uLmOrg) / uLmSize;
  vec4 lm = texture(uLm, luv);
  vec3 an = abs(N);
  vec2 uv = an.y > 0.6 ? wp.xz : (an.x > an.z ? vec2(wp.z, wp.y) : vec2(wp.x, wp.y));
  float seed = vI.z;
  vec3 alb = vec3(0.4); vec3 emis = vec3(0.0);
  bool lit = true; float spec = 0.0, shin = 24.0;
  if (surf < 0.5 || (surf > 0.5 && surf < 1.5)) {
    vec2 p = surf < 0.5 ? uv : vU;
    float rel; alb = brickAlb(p, vI.y, vI.z, vI.w, vT, rel);
    alb *= 0.9 + 0.2 * rel;
    float stain = vE.x; alb = mix(alb, alb * vec3(0.55, 0.47, 0.37), stain * 0.8);
    if (an.y > 0.6) alb *= 0.9;
    float st = smoothstep(0.6, 0.9, vnoise(vec2(uv.x * 2.4, wp.y * 0.12 + seed * 5.0))) * smoothstep(0.2, 2.0, wp.y);
    alb *= 1.0 - 0.28 * st;
    alb *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.6, wp.y));
  } else if (surf < 2.5) {
    alb = concAlb(uv, N, vI.y, vI.z, vI.w) * (vT * 1.6);
  } else if (surf < 3.5) {
    float k = vI.y;
    if (k < 0.5) {
      vec3 c = concAlb(wp.xz, N, 3.0, vI.z, 0.6);
      float dust = smoothstep(0.35, 0.75, fbm(wp.xz * 1.1));
      alb = c * vec3(0.95, 0.9, 0.82) * (0.8 + 0.3 * dust);
      vec2 jq = abs(fract(wp.xz / 2.4 + 0.5) - 0.5) * 2.4;
      alb *= 1.0 - 0.5 * (1.0 - smoothstep(0.004, 0.014, min(jq.x, jq.y)));
      float oil = smoothstep(0.62, 0.8, fbm(wp.xz * 0.6 + vI.z * 20.0));
      alb = mix(alb, vec3(0.05, 0.045, 0.04), oil * 0.7); spec += oil * 0.5; shin = 40.0;
      alb *= 0.9 + 0.2 * vnoise(wp.xz * 60.0);
    } else if (k < 2.5) {
      vec2 g = abs(fract(wp.xz / 0.3 + 0.5) - 0.5) * 0.3;
      float t = h21(floor(wp.xz / 0.3));
      alb = vec3(0.36, 0.38, 0.33) * (0.75 + 0.3 * t) * (1.0 - 0.6 * (1.0 - smoothstep(0.003, 0.009, min(g.x, g.y)))) * (0.8 + 0.3 * fbm(wp.xz * 3.0));
      spec = 0.25; shin = 30.0;
    } else {
      vec2 q = wp.xz / vec2(0.8, 0.55); q.x += floor(q.y) * 0.37;
      vec2 f = abs(fract(q + 0.5) - 0.5) * vec2(0.8, 0.55);
      float j = 1.0 - smoothstep(0.004, 0.014, min(f.x, f.y));
      float tb = h21(floor(q + 0.5) + 3.0);
      vec3 c = vec3(0.5, 0.42, 0.34) * (0.65 + 0.55 * tb) * (0.8 + 0.4 * fbm(wp.xz * 5.0));
      alb = mix(c, vec3(0.2, 0.18, 0.15), j * 0.9);
      float cen = 1.0 - smoothstep(0.0, 1.6, abs(wp.x - 18.0 + floor(wp.x / 32.0) * 32.0 - 0.0) * 0.0);
      alb *= 1.0 - 0.15 * cen;
      alb = mix(alb, alb * vec3(0.7, 0.62, 0.5), smoothstep(0.5, 0.8, fbm(wp.xz * 0.9)) * 0.7);
      spec = 0.1; shin = 14.0;
    }
  } else if (surf < 4.5) {
    vec2 g = fract(wp.xz * 8.0);
    if (g.x > 0.3 && g.y > 0.3) discard;
    alb = vec3(0.22, 0.22, 0.21) * (0.7 + 0.5 * vnoise(wp.xz * 40.0));
    alb = mix(alb, vec3(0.32, 0.17, 0.08), 0.45 * smoothstep(0.4, 0.8, fbm(wp.xz * 3.0)));
    spec = 0.4; shin = 30.0;
  } else if (surf < 6.5) {
    float rn = fbm(wp.xz * 5.0 + wp.y * 4.0 + vI.z * 7.0);
    float rust = smoothstep(0.5 - 0.3 * vI.w, 0.85, rn) * (0.2 + 0.8 * vI.w);
    alb = vT * (0.82 + 0.3 * vnoise(wp.xz * 17.0 + wp.y * 11.0));
    if (surf > 5.5) alb = vT * (0.7 + 0.4 * vnoise(wp.xz * 30.0 + wp.y * 22.0));
    alb = mix(alb, vec3(0.36, 0.17, 0.07) * (0.6 + 0.8 * vnoise(wp.xz * 40.0 + wp.y * 30.0)), rust);
    alb = mix(alb, vec3(0.2, 0.19, 0.18), step(0.93, vnoise(wp.xz * 55.0 + wp.y * 40.0)) * 0.6 * (surf < 5.5 ? 1.0 : 0.0));
    alb *= 1.0 - 0.3 * smoothstep(0.55, 0.85, fbm(vec2(vU.x * 1.4, vU.y * 3.0) + vI.z * 5.0));
    spec = 0.5 * (1.0 - rust); shin = 34.0;
  } else if (surf < 7.5) {
    float on = vI.y, id = vI.z, mode = vI.w, fl = 1.0;
    if (mode > 0.5 && mode < 1.5) fl = 0.35 + 0.65 * step(0.28, vnoise(vec2(uTime * 7.0 + id * 3.0, id)));
    else if (mode > 1.5) fl = step(0.55, vnoise(vec2(uTime * 2.0 + id, id * 1.7))) * (0.6 + 0.4 * step(0.4, vnoise(vec2(uTime * 17.0, id))));
    emis = vT * 2.6 * on * fl + vT * 0.03 * (1.0 - on); lit = false;
  } else if (surf < 8.5) {
    alb = vT * (0.8 + 0.4 * vnoise(wp.xz * 35.0 + wp.y * 20.0)); spec = 0.45; shin = 18.0;
  } else if (surf < 9.5) {
    alb = vT * (0.7 + 0.5 * vnoise(wp.xz * 30.0 + wp.y * 12.0)); spec = 0.9; shin = 52.0;
    if (vI.y > 0.5) { float bnd = step(0.7, fract(vU.x * 0.55)) * step(fract(vU.x * 0.55), 0.82); vec3 bc = vI.y < 1.5 ? vec3(0.9, 0.7, 0.1) : vI.y < 2.5 ? vec3(0.15, 0.55, 0.25) : vI.y < 3.5 ? vec3(0.75, 0.15, 0.1) : vec3(0.2, 0.4, 0.8); alb = mix(alb, bc * 0.8, bnd * 0.9); spec *= 1.0 - bnd; }
    alb = mix(alb, vec3(0.06, 0.05, 0.04), smoothstep(0.6, 0.9, fbm(wp.xz * 6.0 + wp.y * 3.0)) * 0.5);
  } else if (surf < 10.5) {
    alb = vT * (0.7 + 0.5 * vnoise(wp.xz * 25.0 + wp.y * 25.0)); alb = mix(alb, vec3(0.1, 0.25, 0.2), 0.3 * smoothstep(0.55, 0.8, fbm(wp.xz * 6.0 + wp.y * 5.0)));
    spec = 0.8; shin = 30.0;
  } else if (surf < 11.5) {
    vec2 q = surf == 11.0 ? uv : uv;
    float n = fbm(q * 4.0 + vI.z * 9.0), vein = smoothstep(0.02, 0.0, abs(fbm(q * 2.0 + 5.0) - 0.5));
    alb = vec3(0.66, 0.58, 0.46) * vT * (0.7 + 0.5 * n) * (1.0 - 0.3 * vein);
    float ash = abs(fract(q.y / 0.32 + 0.5) - 0.5) * 0.32; alb *= 1.0 - 0.25 * (1.0 - smoothstep(0.003, 0.01, ash)) * step(0.5, vI.y) * step(vI.y, 0.99);
    alb = mix(alb, alb * vec3(0.4, 0.38, 0.36), vI.w * smoothstep(0.4, 0.8, fbm(q * 1.5)));
    alb *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.6, wp.y));
    spec = 0.05;
  } else if (surf < 12.5) {
    vec2 q = vU; float k = vI.y; float a = 0.0; vec3 c = vec3(0.0);
    vec2 f = fract(q);
    if (k < 1.5) { float tri = max(abs(f.x - 0.5) * 1.7 - (1.0 - f.y) * 0.85 + 0.05, f.y - 0.95 + 0.0); a = step(tri, 0.1) * step(0.04, f.y); vec2 cc = f - vec2(0.5, 0.45); float bolt = step(abs(cc.x + 0.1 * cc.y), 0.04) * step(abs(cc.y), 0.22); c = mix(vec3(0.9, 0.7, 0.05), vec3(0.04), bolt); a *= step(0.02, tri * -1.0 + 0.12) + 0.0; if (f.y < 0.06) a = 0.0; float rim = step(0.88, max(abs(f.x - 0.5) * 2.0, 0.0)); a *= 1.0 - 0.0 * rim; }
    else if (k < 2.5) { float ang = vI.z * 1.5708; vec2 r = f - 0.5; r = vec2(r.x * cos(ang) - r.y * sin(ang), r.x * sin(ang) + r.y * cos(ang));
      r.y += (vnoise(vec2(r.x * 7.0, 3.1)) - 0.5) * 0.07 - r.x * 0.08;
      for (int n = -1; n <= 1; n++) { float o = float(n) * 0.028, w = 0.008 + 0.012 * vnoise(vec2(r.x * 25.0, float(n) * 9.0));
        float shaft = step(abs(r.y - o - r.x * o), w) * step(-0.4 + o, r.x) * step(r.x, 0.3 + o);
        float up = step(abs(r.y - o - (0.33 - r.x) * 0.85), w) * step(0.08 - o, r.x) * step(r.x, 0.35);
        float dn = step(abs(r.y - o + (0.31 - r.x) * 0.7), w) * step(0.11 + o, r.x) * step(r.x, 0.33);
        a = max(a, max(shaft, max(up, dn))); }
      a *= step(0.22, vnoise(q * 55.0)); c = vec3(0.8, 0.76, 0.66) * (0.7 + 0.45 * vnoise(q * 90.0)); }
    else if (k < 3.5) { a = glyphs(q * vec2(1.0, 1.4), vI.z) * smoothstep(0.0, 0.05, min(f.x, 1.0 - f.x)); c = vec3(0.07, 0.05, 0.04); a *= 0.85; }
    else if (k < 4.5) { vec2 g = vec2(f.x, f.y); a = step(0.02, min(min(g.x, 1.0 - g.x), min(g.y, 1.0 - g.y))); float bar = step(abs(g.y - 0.82), 0.06) * step(0.1, g.x) * step(g.x, 0.9); float lines = step(0.5, h21(floor(vec2(g.x * 18.0, g.y * 6.0)) + vI.z * 3.0)) * step(abs(fract(g.y * 6.0) - 0.5), 0.2) * step(g.y, 0.7) * step(0.1, g.x) * step(g.x, 0.9);
      c = mix(vec3(0.78, 0.74, 0.62), vec3(0.08, 0.08, 0.07), max(bar, lines)); c = mix(c, vec3(0.7, 0.1, 0.08), step(0.9, g.y) * 0.0 + bar * step(0.5, vI.z)); }
    else if (k < 5.5) { a = max(1.0 - smoothstep(0.0, 0.06, abs(f.x - f.y)), 1.0 - smoothstep(0.0, 0.06, abs(f.x + f.y - 1.0))) * step(0.1, min(f.x, f.y)) * step(max(f.x, f.y), 0.9); a = max(a, step(0.8, h21(floor(q * vec2(6.0, 3.0))) * 1.0) * step(abs(fract(q.y * 3.0) - 0.5), 0.12) * step(f.y, 0.0)); c = vec3(0.78, 0.07, 0.05); a *= 0.8 + 0.2 * vnoise(q * 50.0); }
    else if (k < 6.5) { a = step(0.5, h21(floor(q * 8.0))) * step(abs(f.x - 0.5), 0.4); a = step(0.55, vnoise(q * 40.0)) * 0.7; c = vec3(0.85); }
    else if (k < 7.5) { float fr = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)); a = 1.0; c = vec3(0.5, 0.46, 0.38) * (0.8 + 0.3 * vnoise(q * 30.0)); c *= 0.6 + 0.4 * smoothstep(0.0, 0.08, fr); float ln = step(0.5, h21(floor(vec2(f.x * 14.0, f.y * 7.0)) + vI.z)) * step(abs(fract(f.y * 7.0) - 0.5), 0.17) * step(0.12, f.x) * step(f.x, 0.88) * step(0.12, f.y) * step(f.y, 0.88); c = mix(c, vec3(0.12, 0.1, 0.08), ln * 0.85); }
    else if (k > 9.5) {
      float mx = step(abs(fract(f.x * 3.0 + 0.5) - 0.5), 0.02) , my = step(abs(fract(f.y * 5.0 + 0.5) - 0.5), 0.015);
      float rel; vec3 b = brickAlb(vec2(f.x * 3.0, f.y * 4.0 + 3.0), 0.0, 0.7, 0.2, vec3(0.45, 0.17, 0.1), rel);
      c = mix(b * 0.12, vec3(0.02), max(mx, my)); emis = c * (0.7 + 0.5 * smoothstep(0.3, 0.9, fbm(f * 5.0))); lit = false; a = 1.0; c = vec3(0.0); }
    else { a = 0.0; }
    if (a < 0.5) discard;
    alb = c; spec = 0.0;
    if (k > 9.5) { alb = vec3(0.0); }
  } else if (surf < 13.5) {
    float lead; vec2 q = vec2(vU.x, vU.y); vec3 gc = stained(q, vI.y, lead);
    float glow = 0.45 + 0.35 * fbm(q * 14.0) + 0.1 * sin(uTime * 0.3 + q.y * 4.0);
    emis = gc * glow * 0.95 * (1.0 - lead * 0.95); lit = false;
  } else if (surf < 14.5) {
    vec2 q = vU; float fiber = 0.9 + 0.1 * sin(q.x * 300.0) * sin(q.y * 300.0);
    alb = vec3(0.78, 0.75, 0.66) * fiber * (0.85 + 0.2 * fbm(q * 4.0));
    vec2 c = fract(q) - 0.5;
    float fig = step(sdBox(vec2(c.x, c.y + 0.1), vec2(0.12 + 0.12 * (c.y + 0.15), 0.28)), 0.0) + step(length(c - vec2(0.0, 0.25)) - 0.07, 0.0);
    float wing = step(length((vec2(abs(c.x) - 0.2, c.y - 0.05)) * vec2(1.0, 0.45)) - 0.13, 0.0);
    float scrib = step(0.6, vnoise(q * 90.0 + seed)) * step(length(c - vec2(0.0, 0.25)), 0.11);
    alb = mix(alb, vec3(0.45, 0.3, 0.2), clamp(fig + wing, 0.0, 1.0) * 0.8);
    alb = mix(alb, vec3(0.04), scrib);
    alb *= 1.0 - 0.3 * smoothstep(0.4, 0.5, max(abs(c.x), abs(c.y)));
  } else if (surf < 15.5) {
    float gr = vnoise(vec2(wp.x * 2.0 + wp.z * 2.0, wp.y * 38.0 + wp.x * 3.0));
    alb = vT * (0.55 + 0.7 * gr) * (0.8 + 0.4 * fbm(uv * 4.0 + seed * 5.0));
  } else if (surf < 16.5) {
    alb = vT * (0.85 + 0.15 * sin(uv.y * 160.0)) * (0.75 + 0.5 * fbm(uv * 6.0 + seed * 9.0));
    alb *= 1.0 - 0.3 * smoothstep(0.55, 0.8, fbm(uv * 2.0 + 4.0));
  } else if (surf < 17.5) {
    vec2 q = (vU - 0.5) * 2.0; float r = length(q), ang = atan(q.y, q.x);
    float tw = 0.5 + 0.5 * sin(uTime * (0.8 + vI.w * 2.0) + vI.w * 20.0) * (0.3 + 0.7 * step(0.7, vnoise(vec2(uTime * 0.6, vI.w * 30.0))));
    float na = 3.6 - tw * 4.0;
    float tick = step(0.78, r) * step(0.5, fract(ang * 3.8197));
    float needle = (1.0 - smoothstep(0.0, 0.07, abs(sin(ang - na) * r))) * step(0.0, cos(ang - na)) * step(r, 0.76);
    alb = vec3(0.78, 0.75, 0.62) * (1.0 - 0.6 * tick) * (1.0 - 0.92 * needle) * (1.0 - 0.5 * smoothstep(0.86, 1.0, r));
    if (r > 1.0) discard;
    spec = 0.4; shin = 60.0;
  } else if (surf < 18.5) {
    float f = fbm(vec2(wp.x * 7.0 + wp.z * 6.0 + vI.z * 9.0, wp.y * 8.0 - uTime * 3.5));
    if (vI.w > 0.0) {
      float h = clamp((wp.y - vI.w) / 0.36, 0.0, 1.0);
      if (h > 0.25 + f * 0.95) discard;
      emis = mix(vec3(2.2, 1.25, 0.35), vec3(1.0, 0.2, 0.03), smoothstep(0.05, 0.75, h)) * (0.55 + 0.9 * f);
    } else emis = vec3(1.0, 0.42, 0.1) * (0.5 + 3.2 * f * f) * (0.85 + 0.15 * sin(uTime * 9.0 + vI.z * 20.0));
    lit = false;
  } else if (surf < 19.5) {
    float rn = fbm(wp.xz * 7.0 + wp.y * 5.0 + vI.z * 9.0);
    float rust = smoothstep(0.62 - 0.4 * vI.w, 0.8, rn);
    alb = mix(vec3(0.78, 0.77, 0.72) * (0.85 + 0.2 * vnoise(wp.xz * 30.0 + wp.y * 20.0)), vec3(0.34, 0.16, 0.07) * (0.6 + 0.7 * vnoise(wp.xz * 50.0 + wp.y * 40.0)), rust);
    alb *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 1.0, wp.y));
    alb *= vT; spec = 0.3 * (1.0 - rust); shin = 28.0;
  } else if (surf < 20.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  else if (surf < 21.5) {
    float n = fbm(wp.xz * 3.0 + wp.y * 3.0 + vI.z * 11.0);
    float vein = smoothstep(0.025, 0.0, abs(fbm(vec2(wp.x + wp.z, wp.y) * 2.2 + 3.0) - 0.5));
    alb = vec3(0.7, 0.67, 0.6) * vT * (0.7 + 0.45 * n) * (1.0 - 0.35 * vein);
    alb = mix(alb, alb * vec3(0.55, 0.5, 0.42), smoothstep(0.55, 0.8, fbm(wp.xz * 4.0 + wp.y * 2.0)) * 0.7);
    alb *= 1.0 - 0.25 * smoothstep(1.0, 0.0, N.y);
    spec = 0.2; shin = 22.0;
  } else if (surf < 22.5) {
    float sc = vI.y < 0.5 ? wp.x : wp.z; float cl = step(0.92, fract((sc - uTime * 0.55) * 1.6));
    alb = vec3(0.06, 0.06, 0.055) * (0.8 + 0.4 * vnoise(wp.xz * 40.0)) * (1.0 + 1.4 * cl); spec = 0.3;
  } else if (surf < 23.5) {
    float lvl = 0.55 + 0.1 * sin(uTime * 0.7 + vI.y * 9.0);
    float fl = step(vU.y, lvl) * (0.8 + 0.2 * vnoise(vec2(vU.x * 6.0, vU.y * 20.0 - uTime * 2.0)));
    emis = mix(vec3(0.5, 0.28, 0.08) * 0.35, vec3(0.01), fl); lit = false;
  } else if (surf < 24.5) { alb = vT * (0.75 + 0.3 * vnoise(wp.xz * 30.0 + wp.y * 20.0)); spec = 0.7; shin = 40.0; }
  else if (surf < 25.5) { alb = vT * (0.8 + 0.2 * vnoise(vU * 50.0)); }
  else if (surf < 26.5) { alb = vT * 0.9; spec = 0.9; shin = 60.0; emis = vT * 0.015; }
  else { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 col;
  if (lit) {
    float facing = N.y > 0.5 ? 0.88 : (N.y < -0.5 ? 1.05 : 1.0);
    float hf = 1.0 - smoothstep(uLmH, uLmH * 1.9, wp.y);
    vec3 warm = vec3(1.0, 0.6, 0.24), cool = vec3(0.78, 0.9, 1.0), sod = vec3(1.0, 0.52, 0.1);
    vec3 L = (warm * lm.r * 1.6 + cool * lm.g * 1.1 + sod * lm.b * 1.5) * facing * (0.35 + 0.65 * hf) * 0.9;
    vec3 amb = vec3(uAmb) * vec3(1.0, 0.92, 0.82) * (0.55 + 0.45 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
    vec3 dl = vec3(0.0);
    for (int i = 0; i < 8; i++) { float r = uDL[i].w; if (r > 0.0) { vec3 d = uDL[i].xyz - wp; float a = max(0.0, 1.0 - dot(d, d) / (r * r)); a *= a; dl += uDC[i] * a * (max(dot(N, normalize(d)), 0.0) * 0.75 + 0.25); } }
    vec3 torch = vec3(0.0);
    if (uTorch > 0.5) { float cs = dot(-V, uTorchDir); float sp = smoothstep(0.85, 0.975, cs) / (1.0 + dist * dist * 0.05); torch = vec3(1.0, 0.93, 0.78) * 3.2 * sp * max(dot(N, V), 0.2); }
    float fl = uFlash * 4.0 / (1.0 + dist * dist * 0.03);
    col = alb * (amb + L + dl + torch + fl + vec3(0.003));
    if (spec > 0.0) {
      vec3 Hh = normalize(V + vec3(0.0, 1.0, 0.0)); float s = pow(max(dot(N, Hh), 0.0), shin) * spec;
      col += s * (warm * lm.r * 1.4 + cool * lm.g + sod * lm.b + dl * 0.7 + (uTorch > 0.5 ? vec3(0.8) * smoothstep(0.85, 0.975, dot(-V, uTorchDir)) * 0.6 : vec3(0.0)));
      col += pow(1.0 - max(dot(N, V), 0.0), 3.0) * spec * 0.25 * (warm * lm.r + cool * lm.g + dl);
    }
    col += emis;
  } else col = emis;
  float fd = dist * uFogD * (1.0 + 0.5 * uHeat);
  float fog = 1.0 - exp(-fd * fd * 0.7 - fd * 0.2);
  vec3 fcol = vec3(0.018, 0.017, 0.016) + lm.r * vec3(0.30, 0.17, 0.06) + lm.g * vec3(0.12, 0.15, 0.18) + lm.b * vec3(0.3, 0.15, 0.03);
  col = mix(col, fcol, fog);
  col *= 1.0 - smoothstep(uFar * 0.6, uFar, dist);
  col = 1.0 - exp(-col * 1.2);
  col = pow(col, vec3(0.4545));
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.4);
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, vec3(lum), 0.35 * uSan);
  col += (h21(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.028;
  col += vec3(0.5, 0.5, 0.45) * uFlash * 0.35;
  gl_FragColor = vec4(col * uFade, 1.0);
}`;

export function makeChunkMaterial(shared: Shared, lm: THREE.Texture, org: THREE.Vector2, size: number, lmH: number) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uLm: { value: lm }, uLmOrg: { value: org }, uLmSize: { value: size }, uLmH: { value: lmH } } as unknown as Record<string, THREE.IUniform>,
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
  });
}

const GLOW_VERT = `
attribute vec3 aCorner; attribute vec3 aCol; attribute float aId;
uniform float uFogD; uniform float uTime; uniform float uFar;
varying vec2 vQ; varying vec3 vC;
float hh(float x){ return fract(sin(x * 127.1) * 43758.5453); }
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float d = length(mv.xyz);
  mv.xy += aCorner.xy * aCorner.z;
  mv.z += 0.25;
  vQ = aCorner.xy;
  float fd = d * uFogD;
  float fl = aId > 0.5 ? (0.45 + 0.55 * step(0.3, fract(sin(floor(uTime * 8.0 + aId) * 12.9898) * 43758.5)) ) : 1.0;
  vC = aCol * fl * exp(-fd * fd * 0.5) * smoothstep(0.4, 1.8, d) * (1.0 - smoothstep(uFar * 0.6, uFar, d));
  gl_Position = projectionMatrix * mv;
}`;
const GLOW_FRAG = `
precision highp float;
uniform float uFade;
varying vec2 vQ; varying vec3 vC;
void main(){
  float r = length(vQ); float a = max(0.0, 1.0 - r);
  gl_FragColor = vec4(vC * (a * a * a * 0.9 + a * a * 0.12) * uFade, 1.0);
}`;
export function makeGlowMaterial(shared: Shared) {
  return new THREE.ShaderMaterial({
    uniforms: { uFade: shared.uFade, uFogD: shared.uFogD, uTime: shared.uTime, uFar: shared.uFar } as unknown as Record<string, THREE.IUniform>,
    vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}
export interface Glow { x: number; y: number; z: number; s: number; r: number; g: number; b: number; id: number }
export function makeGlowGeometry(glows: Glow[]) {
  const pos: number[] = [], cor: number[] = [], col: number[] = [], idx: number[] = [], ids: number[] = [];
  glows.forEach((q, i) => {
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(q.x, q.y, q.z); cor.push(u, v, q.s); col.push(q.r, q.g, q.b); ids.push(q.id); }
    const o = i * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aCorner", new THREE.Float32BufferAttribute(cor, 3));
  g.setAttribute("aCol", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aId", new THREE.Float32BufferAttribute(ids, 1));
  g.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
  return g;
}

export function makePointsMaterial(shared: Shared, steam: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: { uFade: shared.uFade, uTime: shared.uTime, uSize: { value: steam ? 70 : 26 } } as unknown as Record<string, THREE.IUniform>,
    vertexShader: `attribute float aA; uniform float uSize; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uSize * aA / max(0.3, -mv.z); vA = aA; }`,
    fragmentShader: `precision highp float; uniform float uFade; varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; float a = max(0.0, 1.0 - length(q) * 2.0); gl_FragColor = vec4(vec3(${steam ? "0.55, 0.52, 0.48" : "0.8, 0.7, 0.55"}) * a * a * ${steam ? "0.18" : "0.22"} * uFade * vA, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}
