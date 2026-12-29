// One tile material for every surface. Grout lines are drawn here, anti-aliased with fwidth and flattened far away.
import * as THREE from "three";
import type { Shaft, Mood } from "./kit";
import { spotUniforms } from "./spots";

export const SHAFTS = 6;
export interface Common { [k: string]: THREE.IUniform; uTime: THREE.IUniform<number>; uFog: THREE.IUniform<THREE.Color>; uDens: THREE.IUniform<number>; uUnder: THREE.IUniform<number>; uTorch: THREE.IUniform<number>; uTorchDir: THREE.IUniform<THREE.Vector3>; uClipY: THREE.IUniform<number> }
export function makeCommon(): Common {
  return { uTime: { value: 0 }, uFog: { value: new THREE.Color(0.16, 0.23, 0.22) }, uDens: { value: 0.012 }, uUnder: { value: 0 }, uTorch: { value: 0 }, uTorchDir: { value: new THREE.Vector3(0, 0, -1) }, uClipY: { value: -1e9 } };
}

const VERT = `
attribute vec3 color; attribute float aW; attribute float aE;
varying vec3 vW, vN, vL; varying vec2 vUv; varying float vWl, vE;
void main(){
  vec4 w = modelMatrix * vec4(position,1.0);
  vW = w.xyz; vN = normal; vL = color; vUv = uv; vWl = aW; vE = aE;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = `
precision highp float;
uniform float uTime, uDens, uUnder, uTorch, uClipY, uCaustic;
uniform vec3 uFog, uTorchDir, uSun;
uniform int uShaftN;
uniform vec4 uSC[${SHAFTS}]; uniform vec3 uSU[${SHAFTS}], uSV[${SHAFTS}], uSD[${SHAFTS}];
varying vec3 vW, vN, vL; varying vec2 vUv; varying float vWl, vE;

uniform sampler2D uSpotT0, uSpotT1, uSpotT2, uSpotT3;
uniform mat4 uSpotM0, uSpotM1, uSpotM2, uSpotM3;
uniform vec4 uSpotP0, uSpotP1, uSpotP2, uSpotP3;
float spot(sampler2D tex, mat4 M, vec4 P, vec3 N){
  if (P.w <= 0.0) return 0.0;
  vec3 L = P.xyz - vW; float d = length(L); float ndl = dot(N, L/d);
  if (ndl <= 0.03 || d > 16.0) return 0.0;
  vec4 q = M * vec4(vW + N*0.05, 1.0);
  if (q.w <= 0.0) return 0.0;
  vec3 s = q.xyz / q.w;
  float cone = 1.0 - smoothstep(0.82, 0.96, length(s.xy));
  if (cone <= 0.0) return 0.0;
  vec2 uv = s.xy*0.5 + 0.5; float z = s.z*0.5 + 0.5 - 0.0006, lit = 0.0;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++)
    lit += step(z, textureLod(tex, uv + vec2(x, y)*1.3/1024.0, 0.0).r);
  return P.w * cone * lit/9.0 * smoothstep(0.03, 0.3, ndl) * (0.35 + 0.65*ndl) * (1.0 - smoothstep(8.0, 16.0, d));
}
float caustic(vec2 p, float t){
  float a = sin(p.x*2.3 + t + 1.7*sin(p.y*1.6 - t*0.7));
  float b = sin(p.y*2.6 - t*0.8 + 1.6*sin(p.x*1.4 + t*0.6));
  float c = sin((p.x+p.y)*1.7 + t*0.9 + 1.4*sin((p.x-p.y)*2.1));
  float v = 1.0 - abs(a+b+c)/1.6;
  v = max(v, 0.0);
  return v*v*v*v;
}
void main(){
  if (vW.y < uClipY) discard;
  vec3 N = normalize(vN);
  vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam/dist;
  float fade = 1.0 - smoothstep(14.0, 40.0, dist);
  vec3 col;
  if (vE > 0.001) {
    col = vec3(1.0,0.96,0.74) * vE;
  } else {
    vec2 g = vUv / ${"0.2"};
    vec2 fw = max(fwidth(g), vec2(1e-5));
    vec2 d = abs(fract(g - 0.5) - 0.5);
    const float HW = 0.022;
    vec2 ln = 1.0 - smoothstep(vec2(HW) - fw*0.75, vec2(HW) + fw*0.75, d);
    vec2 flatv = vec2(2.0*HW);
    ln = mix(ln, flatv, smoothstep(vec2(0.18), vec2(0.55), fw));
    float grout = 1.0 - (1.0-ln.x)*(1.0-ln.y);
    vec3 tile = vec3(0.86,0.875,0.845);
    vec3 base = mix(tile, tile*0.52, grout);
    vec2 local = fract(g) - 0.5;
    float near = 1.0 - smoothstep(0.04, 0.2, max(fw.x, fw.y));
    vec3 light = vL;
    for (int i = 0; i < ${SHAFTS}; i++) {
      if (i >= uShaftN) break;
      vec3 D = uSD[i], U = uSU[i], W = uSV[i];
      vec3 n = normalize(cross(U, W));
      float den = dot(D, n);
      if (abs(den) < 1e-4) continue;
      float t = dot(vW - uSC[i].xyz, n) / den;
      if (t < 0.03 || t > 34.0) continue;
      float facing = dot(N, -D);
      if (facing <= 0.0) continue;
      float sub = vWl > -50.0 ? max(0.0, vWl - vW.y) : 0.0;
      vec3 h = vW - D*t - uSC[i].xyz;
      if (sub > 0.0) h += (normalize(U)*sin(vW.z*3.1 + vW.x*1.7 + uTime*1.4) + normalize(W)*sin(vW.x*3.7 - uTime*1.1))*min(sub,0.6)*0.14;
      float lu = length(U), lv = length(W);
      float a = dot(h, U)/lu, b = dot(h, W)/lv;
      float e = uSC[i].w < 0.0 ? length(vec2(a/lu, b/lv))*lu - lu : max(abs(a) - lu, abs(b) - lv);
      float aa = 0.02 + 0.0025*t + dist*0.0015 + sub*0.12;
      light += uSun * abs(uSC[i].w) * (1.0 - smoothstep(-aa, aa, e)) * (0.45 + 0.55*facing) * (1.0 - smoothstep(20.0, 34.0, t)) * exp(-sub*0.7);
    }
    float sl = spot(uSpotT0, uSpotM0, uSpotP0, N) + spot(uSpotT1, uSpotM1, uSpotP1, N) + spot(uSpotT2, uSpotM2, uSpotP2, N) + spot(uSpotT3, uSpotM3, uSpotP3, N);
    light += vec3(1.0, 0.93, 0.74) * min(sl, 1.0) * 0.45 * smoothstep(-0.75, -0.25, N.y);
    light /= 1.0 + 0.3*max(light.r, max(light.g, light.b));
    light *= 1.12;
    float lum = dot(light, vec3(0.3,0.55,0.15));
    float wet = 0.0;
    if (vWl > -50.0) {
      float over = vW.y - vWl;
      if (over < 0.0) {
        float depth = -over;
        vec2 cp = abs(N.y) > 0.5 ? vW.xz : vec2(vW.x + vW.z, vW.y*1.5);
        float c = caustic(cp*1.9, uTime*0.9);
        light += vec3(0.75,1.0,0.92) * c * 0.34 * uCaustic * min(1.0, lum*2.2) * exp(-depth*0.55) * fade;
      } else {
        wet = 1.0 - smoothstep(0.04, 0.13, over);
        if (N.y < -0.4 || over < 2.2) {
          float c = caustic(vW.xz*0.8 + vW.y*0.9, uTime*0.7);
          light += vec3(0.7,1.0,0.92) * c * 0.11 * uCaustic * min(1.0, lum*2.0) * exp(-over*0.45) * fade;
        }
      }
    }
    base *= 1.0 - 0.24*wet;
    col = base * light * 1.2 * (1.0 + min(vE, 0.0));
    vec3 Np = normalize(N + vec3(local.x, local.y*abs(N.y), local.y)*0.05*near);
    vec3 R = reflect(-V, Np);
    float sp = pow(max(dot(R, normalize(vec3(0.3,0.75,0.4))),0.0), 18.0) + pow(max(dot(R, normalize(vec3(-0.6,0.35,-0.5))),0.0), 28.0)*0.7;
    float fr = pow(1.0 - max(dot(N,V),0.0), 4.0);
    col += light * (sp*0.09*(1.0-grout) + fr*0.07 + wet*sp*0.1);
    if (uTorch > 0.0) {
      float cone = smoothstep(0.86, 0.95, dot(-V, uTorchDir));
      col += base * uTorch * cone * 1.1 * max(0.15, dot(N,V)) / (1.0 + dist*dist*0.025);
    }
  }
  col = col * (1.0 + col*0.16) / (1.0 + col*0.42) * 1.08;
  col = mix(vec3(dot(col, vec3(0.3,0.59,0.11))), col, 1.2);
  col = max((col - 0.22) * 1.18 + 0.22, col * 0.45) * vec3(1.02, 1.0, 0.87);
  float f = 1.0 - exp(-dist * uDens);
  if (uUnder > 0.5) f = 1.0 - exp(-dist * 0.13);
  col = mix(col, uUnder > 0.5 ? vec3(0.035,0.2,0.2) * clamp(dot(vL, vec3(2.0)), 0.0, 1.0) : vec3(0.0), f * (vE > 0.5 ? 0.45 : 1.0));
  col *= smoothstep(0.0, 0.035, max(col.r, max(col.g, col.b)));
  col += step(0.004, col.g) * (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

export function tileMaterial(common: Common, shafts: Shaft[], mood: Mood) {
  const sc: THREE.Vector4[] = [], su: THREE.Vector3[] = [], sv: THREE.Vector3[] = [], sd: THREE.Vector3[] = [];
  for (let i = 0; i < SHAFTS; i++) {
    const s = shafts[i];
    sc.push(s ? new THREE.Vector4(...s.c, s.round ? -s.k : s.k) : new THREE.Vector4());
    su.push(new THREE.Vector3(...(s?.u ?? [1, 0, 0]))); sv.push(new THREE.Vector3(...(s?.v ?? [0, 1, 0]))); sd.push(new THREE.Vector3(...(s?.d ?? [0, -1, 0])));
  }
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { ...common, ...spotUniforms(), uCaustic: { value: mood.caustic }, uSun: { value: new THREE.Vector3(...mood.sun) }, uShaftN: { value: Math.min(SHAFTS, shafts.length) }, uSC: { value: sc }, uSU: { value: su }, uSV: { value: sv }, uSD: { value: sd } },
  });
}
