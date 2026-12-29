// Shaders and materials: washed-out world, smeared sky, iridescent orbs, screen-locked static, flowing stripes, the unwritten edge.
import * as THREE from "three";
import { EDGE_R0, FOG_END, MOUND, SUN } from "./core";
import { S } from "./world";
import { PLATE_LINES } from "./gen";

export interface Shared {
  uTime: { value: number }; uSun: { value: THREE.Vector3 }; uMotion: { value: number }; uIllu: { value: number }; uReduce: { value: number };
  uEdgeP: { value: THREE.Vector3 }; uTorch: { value: number }; uAsm: { value: number }; uAtlas: { value: THREE.Texture }; uFog: { value: THREE.Color };
  uFlowOnly: { value: number }; uBlink: { value: number };
}
export const FOG_COL = new THREE.Color(0.9, 0.91, 0.925);

export function createShared(): Shared {
  return {
    uTime: { value: 0 }, uSun: { value: new THREE.Vector3(...SUN) }, uMotion: { value: 0 }, uIllu: { value: 1 }, uReduce: { value: 0 }, uEdgeP: { value: new THREE.Vector3() },
    uTorch: { value: 0 }, uAsm: { value: 1 }, uAtlas: { value: makeAtlas() }, uFog: { value: FOG_COL.clone() }, uFlowOnly: { value: 0 }, uBlink: { value: 1 },
  };
}

export function makeAtlas(): THREE.Texture {
  const rowH = 32, c = document.createElement("canvas"); c.width = 512; c.height = rowH * PLATE_LINES.length;
  const g = c.getContext("2d")!; g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = "#fff"; g.font = "15px 'Sorts Mill Goudy', serif"; g.textBaseline = "middle"; g.textAlign = "center";
  PLATE_LINES.forEach((l, i) => g.fillText(l, 256, i * rowH + rowH / 2 + 1, 500));
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  return t;
}

const NOISE = `
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float h11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float stripeF(float s, float w){ float t = abs(fract(s)-0.5)*2.0; return smoothstep(0.5-w, 0.5+w, t); }
float edgeR(float th){ return ${EDGE_R0.toFixed(1)} + 45.0*sin(2.0*th+uEdgeP.x) + 28.0*sin(5.0*th+uEdgeP.y) + 14.0*sin(11.0*th+uEdgeP.z); }
`;
const MOUND_GLSL = `
float moundStripes(float rho, float ang){
  float s = rho*26.0 + sin(ang*3.0 + rho*8.0)*0.9 + sin(ang*7.0 - rho*13.0)*0.35 + vn(vec2(ang*2.0, rho*9.0))*0.8;
  return mix(0.06, 0.96, stripeF(s*0.5, 0.09));
}`;

const VERT_COMMON = `
uniform float uTime; uniform float uAsm; uniform vec3 uEdgeP; uniform float uReduce;
${NOISE}
vec3 stretchAndAssemble(vec3 w0, vec4 aux, bool asmOk){
  vec3 wp = w0;
  if (asmOk && aux.z > 0.5) {
    float dist = distance(cameraPosition.xz, w0.xz); float k = smoothstep(8.0, 42.0, dist) * uAsm;
    vec3 off = (vec3(h11(aux.w*91.7+aux.z*13.1), h11(aux.w*37.3+1.7), h11(aux.w*53.9+aux.z*7.7)) - 0.5) * vec3(34.0, 20.0, 34.0);
    wp += off * k; wp.y += k * 8.0;
  }
  float r = length(w0.xz); float d = edgeR(atan(w0.z, w0.x)) - r;
  float pull = smoothstep(0.0, 26.0, d) * (1.0 - smoothstep(26.0, 85.0, d));
  float jit = 0.35 + 0.65*h11(floor(w0.x*0.7)*3.1 + floor(w0.z*0.7)*7.7);
  wp.xz += (w0.xz / max(r, 1.0)) * pull * pull * 7.0 * jit * (1.0 - 0.6*uReduce);
  wp.y -= pull * pull * 0.5 * jit;
  return wp;
}`;

const FRAG_COMMON = `
uniform float uTime; uniform vec3 uSun; uniform float uMotion; uniform float uIllu; uniform float uReduce; uniform vec3 uEdgeP; uniform float uTorch; uniform vec3 uFog; uniform sampler2D uAtlas; uniform float uBlink;
${NOISE}
${MOUND_GLSL}
vec3 tri(vec3 w, vec3 n){ vec3 a = abs(n); return a.y > a.x && a.y > a.z ? vec3(w.x, w.z, 0.0) : (a.x > a.z ? vec3(w.z, w.y, 1.0) : vec3(w.x, w.y, 2.0)); }
float outward(vec3 w){ return 1.0; }
vec3 groundCol(vec3 w, float sign, vec3 base){
  vec2 dir = normalize(w.xz + vec2(0.001));
  float t = uTime * (0.35 - 0.25*uReduce) * sign;
  float g = h21(floor(w.xz * 20.0 - dir * t));
  float g2 = h21(floor(w.xz * 6.0 - dir * t * 0.4) + 7.0);
  float amp = (0.05 + 0.1*uTorch) + 0.0;
  vec3 c = base * (1.0 + (g - 0.5) * amp + (g2 - 0.5) * 0.03);
  vec2 p = w.xz + vec2(vn(w.xz*0.07), vn(w.xz*0.07 + 5.0))*14.0;
  float zebra = smoothstep(0.46, 0.58, vn(w.xz*0.028 + 2.0));
  c = mix(c, vec3(mix(0.07, 0.97, stripeF(p.x*0.42 + vn(p*0.11)*3.0, 0.08))), zebra*0.92);
  float mosh = smoothstep(0.6, 0.66, vn(w.xz*0.022 + 31.0));
  float row = floor(p.y*2.2);
  vec3 hue = 0.5 + 0.5*cos(6.2832*(h21(vec2(row, floor(p.x*0.12 + h21(vec2(row, 3.0))*4.0))) + vec3(0.0, 0.33, 0.67)));
  c = mix(c, hue*(0.75 + 0.45*g), mosh*(0.9 - 0.5*uReduce));
  return c;
}
vec3 finish(vec3 col, vec3 w, vec3 n){
  float dist = distance(cameraPosition, w);
  float f = smoothstep(34.0, ${FOG_END.toFixed(1)}, dist); f = f * 0.985;
  return mix(col, uFog, f);
}`;

const SOLID_VERT = `
attribute vec3 aCol; attribute vec4 aAux; attribute vec3 aAlt;
${VERT_COMMON}
uniform float uMorph;
varying vec3 vW; varying vec3 vN; varying vec3 vCol; varying vec4 vAux; varying vec2 vUv;
void main(){
  vec3 p = position;
  #ifdef MORPH
  p = mix(p, aAlt, smoothstep(0.0, 1.0, uMorph));
  #endif
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vec3 w = stretchAndAssemble(wp.xyz, aAux, true);
  vW = w; vN = normalize(mat3(modelMatrix) * normal); vCol = aCol; vAux = aAux; vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const SOLID_FRAG = `
varying vec3 vW; varying vec3 vN; varying vec3 vCol; varying vec4 vAux; varying vec2 vUv;
${FRAG_COMMON}
void main(){
  float kind = vAux.x + 0.5;
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 col = vCol; vec3 t3 = tri(vW, n); vec2 q = t3.xy;
  float alpha = 1.0; bool lit = true;
  if (kind < 1.0) { col = groundCol(vW, 1.0, vec3(0.86,0.87,0.88)); }
  else if (kind < 2.0) { col = vCol * (1.0 + (h21(floor(q*24.0))-0.5)*0.045); }
  else if (kind < 3.0) {
    float sp = 1.0 - 0.85*uReduce; float flowing = vAux.y < 50.0 ? 1.0 : 0.0;
    float s;
    if (flowing > 0.5) { vec2 dir = vec2(cos(vAux.y), sin(vAux.y)); s = dot(vW.xz, dir)*0.8 + vW.y*0.6 - uTime*0.32*sp; s += 0.35*sin(vW.x*0.5+vW.z*0.45); col = vCol * mix(0.62, 0.97, stripeF(s*0.6, 0.12)); }
    else { s = vW.y*1.4 + sin(atan(vW.z, vW.x)*3.0 + vW.y*0.7)*0.5 + sin(vW.x*0.9+vW.z*0.8)*0.3; col = vCol * mix(0.1, 1.0, stripeF(s*0.5, 0.1)); }
  }
  else if (kind < 4.0) { vec2 c = fract(q*1.7); float gr = min(min(c.x, 1.0-c.x), min(c.y, 1.0-c.y)); col = vCol * (0.93 + 0.07*smoothstep(0.0, 0.04, gr)) * (0.97 + 0.03*h21(floor(q*1.7))); col = mix(col*0.78, col, smoothstep(0.0, 0.05, gr)); }
  else if (kind < 5.0) { float u = abs(n.x) > abs(n.z) ? vW.z : vW.x; float v = stripeF(u*2.2, 0.06); col = vCol * (1.0 - 0.05*v); col *= 1.0 - 0.025*stripeF(vW.y/1.2, 0.03); }
  else if (kind < 6.0) { float c = mod(floor(vW.x*2.0)+floor(vW.y*2.0)+floor(vW.z*2.0), 2.0); col = mix(vec3(0.9,0.86,0.89), vec3(0.58,0.58,0.62), c) * (vCol.r > 0.5 ? 1.0 : 0.8); }
  else if (kind < 7.0) { float u = abs(n.x) > abs(n.z) ? vW.z : vW.x; float plank = floor(u*5.0); col = vCol * (0.9 + 0.07*h21(vec2(plank, floor(q.y*0.7))) + 0.04*vn(vec2(q.x*22.0, q.y*1.5))); }
  else if (kind < 8.0) {
    float nz = h21(floor(gl_FragCoord.xy / 2.0));
    float amp = uMotion * 0.34 * uIllu * (1.0 - 0.7*uReduce) + 0.02 + uTorch*0.04;
    col = vCol * (0.96 + (nz - 0.5) * amp * 2.2) + (nz - 0.5) * amp * 0.25;
  }
  else if (kind < 9.0) { float h = stripeF((vW.x + vW.y + vW.z)*3.0, 0.1); col = vec3(0.5, 0.51, 0.55) * (0.92 + 0.08*h); lit = false; col *= 0.95; }
  else if (kind < 10.0) { col = vCol * (0.97 + 0.03*h21(floor(q*30.0))); }
  else if (kind < 12.0) { col = groundCol(vW, -1.0, vec3(0.88,0.88,0.9)); }
  else if (kind < 14.0) { col = vec3(0.17,0.17,0.19) * (0.92 + 0.08*vn(vW.xz*7.0 + vW.y*3.0)); }
  else if (kind < 15.0) { float rho = vCol.r, ang = vCol.g * 6.2832; col = vec3(moundStripes(rho, ang)); }
  else if (kind < 16.0) { col = mix(uFog, vec3(0.22,0.22,0.24), 0.12 + 0.88*uBlink); lit = false; }
  else if (kind < 21.0) {
    vec3 V = normalize(cameraPosition - vW); float dist = distance(cameraPosition, vW);
    float fr = pow(1.0 - max(dot(n, V), 0.0), 1.4); float hue = fr*1.3 + vAux.w*6.28 + uTime*0.05;
    vec3 irid = 0.5 + 0.5*cos(6.2832*(hue + vec3(0.0, 0.33, 0.67)));
    float sat = smoothstep(6.0, 15.0, dist);
    col = mix(vec3(0.76), irid*0.8 + 0.2, sat*0.95) + pow(max(dot(reflect(-uSun, n), V), 0.0), 24.0)*0.5;
    lit = false;
  }
  else if (kind < 22.0) { float a = texture2D(uAtlas, vUv).a; if (a < 0.4) discard; col = vec3(0.2,0.2,0.23); lit = false; }
  else if (kind < 23.0) { vec2 c = (vUv - 0.5) * vec2(1.7, 1.0); float d = length(c); if (d > 0.5) discard; col = vec3(0.45,0.45,0.48); lit = false; }
  else if (kind < 25.0) { float nz = h21(floor(gl_FragCoord.xy / 3.0)); col = vec3(mix(0.03, 0.95, step(0.5, nz))); }
  else if (kind < 26.0) { float sw = n.y*6.0 + sin(atan(n.z, n.x)*3.0)*1.4 + vAux.w*6.28; vec3 hc = 0.5 + 0.5*cos(6.2832*(sw*0.8 + vec3(0.0, 0.33, 0.67))); col = hc * (0.65 + 0.35*step(0.35, fract(sw*1.7))); lit = false; }
  if (lit) {
    float diff = max(dot(n, uSun), 0.0), hemi = 0.5 + 0.5*n.y;
    float light = 0.62 + 0.16*hemi + 0.34*diff;
    col *= light;
  }
  if (kind < 20.0 || kind > 21.0) { float l = dot(col, vec3(0.333)); col = mix(vec3(l), col, 0.9); }
  col = finish(col, vW, n);
  gl_FragColor = vec4(col, alpha);
}`;

export function makeSolidMaterial(sh: Shared, opts: { morph?: boolean; double?: boolean; blink?: boolean } = {}): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    vertexShader: SOLID_VERT, fragmentShader: SOLID_FRAG,
    uniforms: { ...sh, uMorph: { value: 0 }, ...(opts.blink ? { uBlink: { value: 1 } } : {}) } as unknown as Record<string, THREE.IUniform>,
    defines: opts.morph ? { MORPH: 1 } : {}, side: opts.double ? THREE.DoubleSide : THREE.FrontSide,
  });
  return m;
}

const TERRAIN_VERT = `
attribute vec2 aMem;
${VERT_COMMON}
varying vec3 vW; varying vec3 vN; varying vec2 vMem;
void main(){
  vec3 w = stretchAndAssemble(position, vec4(0.0), false);
  vW = position; vN = normal; vMem = aMem;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const TERRAIN_FRAG = `
varying vec3 vW; varying vec3 vN; varying vec2 vMem;
uniform sampler2D uShadow; uniform vec3 uShadowBox;
${FRAG_COMMON}
void main(){
  vec3 n = normalize(vN);
  vec3 col = groundCol(vW, 1.0, vec3(0.86,0.87,0.885));
  if (vMem.y > 0.01) {
    vec3 mc = col; float t = vMem.x;
    if (t < 1.5) { vec2 c = fract(vW.xz*1.6); float gr = min(min(c.x,1.0-c.x), min(c.y,1.0-c.y)); mc = vec3(0.78,0.87,0.9) * (0.88 + 0.12*smoothstep(0.0,0.05,gr)); }
    else if (t < 2.5) { mc = vec3(0.74,0.8,0.71) * (0.93 + 0.14*vn(vW.xz*11.0) + 0.05*h21(floor(vW.xz*30.0))); }
    else { mc = vec3(0.84,0.79,0.81) * (0.94 + 0.06*vn(vW.xz*5.0)); }
    col = mix(col, mc, smoothstep(0.0, 0.5, vMem.y) * 0.9);
  }
  float rho = length(vW.xz - vec2(${MOUND.x.toFixed(1)}, ${MOUND.z.toFixed(1)})) / ${MOUND.R.toFixed(1)};
  if (rho < 1.0) {
    float ang = atan(vW.z - (${MOUND.z.toFixed(1)}), vW.x - (${MOUND.x.toFixed(1)}));
    float m = 1.0 - smoothstep(0.9, 0.995, rho);
    col = mix(col, vec3(moundStripes(rho, ang)), m);
  }
  vec2 suv = (vW.xz - uShadowBox.xy) / uShadowBox.z;
  float sh = texture2D(uShadow, suv).r;
  float diff = max(dot(n, uSun), 0.0), hemi = 0.5 + 0.5*n.y;
  float light = 0.62 + 0.16*hemi + 0.34*diff*(1.0 - 0.92*sh);
  col *= light * (1.0 - 0.06*sh);
  col = mix(vec3(dot(col, vec3(0.333))), col, 0.92);
  gl_FragColor = vec4(finish(col, vW, n), 1.0);
}`;
export function makeTerrainMaterial(sh: Shared, tex: THREE.Texture, box: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: TERRAIN_VERT, fragmentShader: TERRAIN_FRAG,
    uniforms: { ...sh, uMorph: { value: 0 }, uShadow: { value: tex }, uShadowBox: { value: box } } as unknown as Record<string, THREE.IUniform>,
  });
}

export function makeSky(sh: Shared): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { ...sh, uTear: { value: 0 } } as unknown as Record<string, THREE.IUniform>,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vDir; uniform float uTime; uniform vec3 uSun; uniform float uTear; uniform float uReduce; uniform float uIllu; uniform vec3 uEdgeP;
${NOISE}
void main(){
  vec3 d = normalize(vDir);
  float el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.z, d.x);
  float row = floor(el * 70.0);
  float shift = (h11(row*1.37) - 0.5) * 6.0 * (0.4 + 0.6*h11(row*7.1));
  float u = az * 2.0 + shift + uTime * 0.01 * (h11(row) - 0.5) * (1.0 - uReduce);
  float band = vn(vec2(u*0.8, el*6.0))*0.6 + vn(vec2(u*2.2 + 3.0, el*14.0))*0.4;
  vec3 hor = vec3(0.9, 0.91, 0.925), zen = vec3(0.7, 0.735, 0.775);
  vec3 col = mix(hor, zen, pow(smoothstep(0.0, 0.95, d.y), 0.7));
  col *= 0.9 + 0.13*band;
  float streak = vn(vec2(az*0.35 + floor(el*18.0)*1.7, floor(el*30.0)*0.9));
  col = mix(col, col*0.84 + 0.09, smoothstep(0.55, 0.9, streak) * 0.55 * smoothstep(-0.15, 0.4, d.y));
  float tr = h11(row*3.7 + floor(u*0.6));
  float pal = step(0.982 - 0.03*uTear*uIllu, tr) * smoothstep(-0.05, 0.2, d.y);
  col = mix(col, vec3(0.985), pal * 0.7);
  float dk = step(0.9955 - 0.004*uTear*uIllu, h11(row*5.3 + floor(u*0.4))) * smoothstep(0.0, 0.25, d.y);
  col = mix(col, vec3(0.5, 0.52, 0.56), dk * 0.4);
  float zone = smoothstep(0.5, 0.75, vn(vec2(az*1.3 + 4.0, el*2.5))) * smoothstep(-0.05, 0.12, d.y);
  float r2 = floor(el*55.0);
  vec3 hue = 0.5 + 0.5*cos(6.2832*(h11(r2*2.3) + vn(vec2(u*0.5, r2))*0.5 + vec3(0.0, 0.33, 0.67)));
  col = mix(col, hue, zone*(0.8 - 0.5*uReduce));
  float sd = max(dot(d, uSun), 0.0); col += vec3(1.0, 0.98, 0.94) * (pow(sd, 60.0) * 0.28 + pow(sd, 6.0) * 0.04);
  if (d.y < 0.0) {
    float v = smoothstep(0.0, -0.3, d.y);
    float scan = 0.012 * sin(el*300.0 + h11(floor(az*9.0))*6.0);
    col = mix(col, vec3(0.925, 0.93, 0.94) + scan * uTear, v);
  }
  gl_FragColor = vec4(col, 1.0);
}`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(500, 40, 24), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

export function makeSkyFloor(sh: Shared): THREE.Mesh {
  const geo = new THREE.CircleGeometry(430, 64, 0, Math.PI * 2); geo.rotateX(Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
    uniforms: { ...sh, uAmt: { value: 0 }, uCenter: { value: new THREE.Vector2() } } as unknown as Record<string, THREE.IUniform>,
    vertexShader: `uniform vec2 uCenter; varying vec3 vW; varying float vR; void main(){ float r = length(position.xz); vR = r; float k = clamp(1.0 - r/430.0, 0.0, 1.0); vec3 w = vec3(cameraPosition.x + position.x, cameraPosition.y + 7.0 + 72.0*pow(k, 1.5), cameraPosition.z + position.z); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `varying vec3 vW; varying float vR; uniform float uAmt; uniform float uTime; uniform vec3 uFog; uniform float uReduce; uniform vec3 uEdgeP;
${NOISE}
${MOUND_GLSL}
void main(){
  vec2 p = vW.xz;
  vec3 col = vec3(0.86, 0.87, 0.885) * (1.0 + (h21(floor(p*0.6 + vec2(uTime*0.01, 0.0)))-0.5)*0.05);
  float pch = smoothstep(0.55, 0.62, vn(p*0.012));
  float s = vn(p*0.02)*14.0 + p.x*0.03; col = mix(col, vec3(mix(0.08, 0.95, stripeF(s*0.5, 0.1))), pch*0.9);
  float tile = smoothstep(0.66, 0.7, vn(p*0.009 + 9.0)); vec2 c = fract(p*0.08); col = mix(col, vec3(0.78,0.87,0.9)*(0.9+0.1*step(0.04, min(c.x,c.y))), tile*0.7);
  float f = smoothstep(80.0, 430.0, vR); col = mix(col, uFog, 0.35 + 0.65*f);
  gl_FragColor = vec4(col, uAmt * (1.0 - smoothstep(300.0, 430.0, vR)));
}`,
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = -5; m.visible = false;
  return m;
}

export function makeMotes(count: number) {
  const pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) { pos[i * 3] = (Math.random() - 0.5) * 36; pos[i * 3 + 1] = Math.random() * 12; pos[i * 3 + 2] = (Math.random() - 0.5) * 36; seed[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aS", new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uPx: { value: 3 } },
    vertexShader: `attribute float aS; uniform float uPx; varying float vS; varying float vD; void main(){ vS = aS; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_PointSize = uPx * (aS > 0.8 ? 1.5 : 1.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vS; varying float vD; void main(){ float a = (1.0 - smoothstep(10.0, 30.0, vD)) * smoothstep(0.4, 1.2, vD) * 0.55; vec3 c = vS > 0.82 ? vec3(0.25, 0.26, 0.3) : vec3(1.0); gl_FragColor = vec4(c, a); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false;
  return { pts, pos, seed };
}

export function makeScreenTexture(lines: string[], cursorOn: boolean): { tex: THREE.CanvasTexture; draw: (on: boolean) => void } {
  const c = document.createElement("canvas"); c.width = 256; c.height = 192;
  const g = c.getContext("2d")!;
  const tex = new THREE.CanvasTexture(c); tex.flipY = false;
  const draw = (on: boolean) => {
    g.fillStyle = "#c9d3d4"; g.fillRect(0, 0, 256, 192);
    g.fillStyle = "#45585c"; g.font = "13px 'Nova Mono', monospace"; g.textBaseline = "top";
    lines.forEach((l, i) => g.fillText(l, 10, 12 + i * 18));
    if (on) { g.fillStyle = "#334a4f"; g.fillRect(10 + g.measureText("> ").width, 12 + lines.length * 18, 8, 14); }
    tex.needsUpdate = true;
  };
  draw(cursorOn);
  return { tex, draw };
}
export function makeFigureTexture(girl: boolean): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d")!;
  g.fillStyle = "rgba(40,42,48,0.88)";
  if (girl) { g.beginPath(); g.arc(32, 22, 11, 0, 7); g.fill(); g.beginPath(); g.arc(15, 30, 6, 0, 7); g.fill(); g.beginPath(); g.arc(49, 30, 6, 0, 7); g.fill(); g.beginPath(); g.moveTo(22, 36); g.lineTo(42, 36); g.lineTo(54, 94); g.lineTo(10, 94); g.fill(); g.fillRect(22, 94, 7, 32); g.fillRect(35, 94, 7, 32); }
  else { g.beginPath(); g.arc(32, 18, 9, 0, 7); g.fill(); g.fillRect(24, 28, 16, 48); g.fillRect(24, 76, 6, 44); g.fillRect(34, 76, 6, 44); g.fillRect(14, 30, 6, 40); g.fillRect(44, 30, 6, 40); }
  const img = g.getImageData(0, 0, 64, 128);
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3] > 0 && Math.random() < 0.12) img.data[i + 3] = 90;
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; return t;
}
export function makeShadowTexture(data: Uint8Array, n: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data as unknown as Uint8Array<ArrayBuffer>, n, n, THREE.RedFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  return t;
}
export const SURF = S;
