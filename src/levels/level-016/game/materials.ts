// Shaders for Level 16. Both states live in the same programs (the shift is driven by uniforms), so nothing recompiles during a shift.
import * as THREE from "three";

export interface Uniforms { [k: string]: THREE.IUniform }
export function makeUniforms(noise: THREE.Texture, leaf: THREE.Texture): Uniforms {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  return {
    uTime: { value: 0 }, uU: { value: 0 }, uEpi: { value: new THREE.Vector2(0, 0) }, uProg: { value: 0 },
    uSunDir: { value: v(0.5, 0.15, 0.8).normalize() }, uSunCol: { value: v(0.25, 0.33, 0.45) },
    uAmbSky: { value: v(0.3, 0.42, 0.58) }, uAmbGnd: { value: v(0.12, 0.18, 0.26) }, uHaze: { value: v(0.2, 0.31, 0.46) },
    uFogD: { value: 0.014 }, uFogK: { value: 0.07 }, uFogY: { value: 6 }, uFogBase: { value: 0.0016 },
    uMixG: { value: 0 }, uNight: { value: 0 }, uDay: { value: 1 }, uCrack: { value: 0 }, uFordPh: { value: 0 },
    uFlow: { value: new THREE.Vector2(1, 0) },
    uNoise: { value: noise }, uLeaf: { value: leaf },
    uPads: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uSandTree: { value: v(0, 0, 0) }, uSandKey: { value: new THREE.Vector2(1e9, 1e9) },
  };
}

const COMMON = `
uniform float uTime, uU, uProg, uFogD, uFogK, uFogY, uFogBase, uMixG, uNight, uDay, uCrack, uFordPh;
uniform vec2 uEpi, uFlow;
uniform vec3 uSunDir, uSunCol, uAmbSky, uAmbGnd, uHaze, uSandTree;
uniform sampler2D uNoise;
uniform vec4 uPads[10];
float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float frostThr(vec2 p){ return length(p-uEpi)/900.0*0.55 + 0.15*(0.5+0.5*sin(p.x*0.011+p.y*0.007+1.3)*sin(p.y*0.013-p.x*0.005)); }
float frostAt(vec2 p){ return clamp((uU*1.5-0.1-frostThr(p))/0.3, 0.0, 1.0); }
vec4 tri(vec3 wp, vec3 n, float s){
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x+w.y+w.z);
  return texture2D(uNoise, wp.zy*s)*w.x + texture2D(uNoise, wp.xz*s)*w.y + texture2D(uNoise, wp.xy*s)*w.z;
}
vec3 applyFog(vec3 col, vec3 wp){
  vec3 d = wp - cameraPosition; float dist = length(d);
  float k = uFogK;
  float y0 = clamp(cameraPosition.y - uFogY, -40.0, 90.0), y1 = clamp(wp.y - uFogY, -40.0, 90.0);
  float dy = (y1 - y0) * k;
  float avg = abs(dy) < 0.002 ? exp(-k*y0) : (exp(-k*y0) - exp(-k*y1)) / dy;
  vec2 mid = (wp.xz + cameraPosition.xz) * 0.5;
  float n1 = texture2D(uNoise, mid*0.0021 + vec2(uTime*0.0035, uTime*0.0013)).r;
  float n2 = texture2D(uNoise, mid*0.0063 - vec2(uTime*0.0021, 0.0)).r;
  float lumpy = clamp(1.0 + 1.1*(n1-0.5) + 0.6*(n2-0.5), 0.25, 2.2);
  float opt = uFogD * avg * dist * lumpy + dist * uFogBase;
  vec3 fogged = mix(col, uHaze, 1.0 - exp(-opt));
  float top = cameraPosition.y - 13.0 + (n1-0.5)*16.0 + (n2-0.5)*9.0;
  float sheet = (1.0 - smoothstep(top-4.0, top+1.5, wp.y)) * smoothstep(45.0, 170.0, dist) * (1.0 - uMixG);
  return mix(fogged, vec3(0.37,0.55,0.73), sheet*(0.5 + 0.4*smoothstep(0.35,0.65,n2)));
}
vec3 skyRefl(vec3 R){ float e = clamp(R.y,0.0,1.0); return mix(uHaze*1.35, mix(uAmbSky*1.1, uAmbSky*0.5, 0.0), smoothstep(0.0,0.6,e)); }
vec3 lightIt(vec3 alb, vec3 N, vec3 V, float spec, float shin){
  vec3 L = normalize(uSunDir);
  float ndl = max(dot(N,L), 0.0);
  vec3 amb = mix(uAmbGnd, uAmbSky, N.y*0.5+0.5);
  vec3 c = alb * (amb + uSunCol * ndl);
  vec3 H = normalize(L+V);
  c += uSunCol * spec * pow(max(dot(N,H),0.0), shin) * (shin*0.02+0.3) * step(0.0, L.y+0.12);
  float fres = pow(1.0 - max(dot(N,V),0.0), 4.0);
  c += skyRefl(reflect(-V,N)) * spec * (0.15 + 0.85*fres) * 0.55;
  return c;
}
`;

const BUMP = `
vec3 bump(vec3 wp, vec3 N, float h, float k){
  vec3 dpx = dFdx(wp), dpy = dFdy(wp); float dhx = dFdx(h), dhy = dFdy(h);
  vec3 r1 = cross(dpy, N), r2 = cross(N, dpx); float det = dot(dpx, r1);
  vec3 g = sign(det)*(dhx*r1 + dhy*r2);
  return normalize(abs(det)*N - k*g);
}
`;

const TERRAIN_VS = `
${COMMON}
attribute vec3 aNUp; attribute vec4 aA; attribute vec4 aB;
varying vec3 vWp; varying vec3 vN; varying vec4 vA; varying vec4 vB; varying float vE;
void main(){
  float e = smoothstep(aA.y, aA.y + 0.35, uU);
  vec3 p = position;
  #ifdef FAR
    p.y += mix(aB.y, aA.x, smoothstep(190.0, 260.0, length(p.xz - cameraPosition.xz))) * e;
  #else
    p.y += aA.x * e;
  #endif
  #ifdef FAR
    float Fv = frostAt(p.xz);
    float cd = smoothstep(215.0, 290.0, length(p.xz - cameraPosition.xz));
    p.y += aB.w * cd * (1.0 - smoothstep(0.3, 0.8, Fv)) - 1.0;
  #endif
  vWp = p; vN = normalize(mix(normal, aNUp, e)); vA = aA; vB = aB; vE = e;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const TERRAIN_FS = `
${COMMON}
${BUMP}
varying vec3 vWp; varying vec3 vN; varying vec4 vA; varying vec4 vB; varying float vE;
void main(){
  vec3 wp = vWp;
  vec3 V = normalize(cameraPosition - wp);
  float F = frostAt(wp.xz);
  F = clamp(F + (texture2D(uNoise, wp.xz*0.05).r - 0.5) * 0.3 * sin(F*3.14159), 0.0, 1.0);
  float Fm = smoothstep(0.12, 0.6, F);
  #ifdef FAR
    vec3 N = normalize(cross(dFdx(wp), dFdy(wp))); if (N.y < 0.0) N = -N;
    float cn = texture2D(uNoise, wp.xz*0.011).r, cn2 = texture2D(uNoise, wp.xz*0.047).a;
    vec3 colA = mix(vec3(0.012,0.035,0.055), vec3(0.05,0.1,0.125), cn*0.8 + cn2*0.3);
    vec3 colB = vec3(0.84,0.89,0.93) * (0.9 + 0.12*cn);
    vec3 alb = mix(colA, colB, Fm);
    vec3 col = lightIt(alb, N, V, 0.1 + 0.4*Fm, 40.0);
    col += Fm * vec3(0.05,0.1,0.12) * (0.4 + uNight);
    gl_FragColor = vec4(applyFog(col, wp), 1.0);
  #else
    vec3 N = normalize(vN);
    vec3 wr = vec3(wp.x*0.866 + wp.z*0.5, wp.y, -wp.x*0.5 + wp.z*0.866);
    vec4 t1 = tri(wp, N, 0.33), t0 = tri(wp, N, 1.9), t2 = tri(wr, N, 0.043);
    float slope = 1.0 - N.y;
    float h = t1.r*0.5 + t0.a*0.25 + abs(t0.r*2.0-1.0)*0.25;

    vec3 litter = mix(vec3(0.075,0.09,0.085), vec3(0.17,0.175,0.16), t1.r);
    litter = mix(litter, vec3(0.04,0.05,0.05), smoothstep(0.4,0.7,t2.r));
    float lf = smoothstep(0.6,0.72,t0.a) * (0.5+0.5*t0.r);
    litter = mix(litter, mix(vec3(0.07,0.12,0.1), vec3(0.2,0.22,0.2), t1.b), lf*0.7);
    float mossM = smoothstep(0.52,0.66, t2.r + 0.35*(N.y-0.85) + 0.2*(t1.g-0.2));
    vec3 moss = mix(vec3(0.04,0.1,0.09), vec3(0.09,0.17,0.14), t1.b);
    vec3 colA = mix(litter, moss, mossM*0.75);
    float mud = 1.0 - smoothstep(4.5, 9.0, vB.x);
    colA = mix(colA, vec3(0.07,0.065,0.07)*(0.7+0.5*t1.r), mud);
    float rock = clamp(vA.w*0.9 + smoothstep(0.22,0.45,slope), 0.0, 1.0);
    vec3 rockc = mix(vec3(0.17,0.2,0.24), vec3(0.3,0.33,0.37), t1.b) * (0.65 + 0.7*abs(t0.r*2.0-1.0));
    rockc = mix(rockc, moss*1.4, smoothstep(0.55,0.8,N.y)*mossM*0.55);
    colA = mix(colA, rockc, rock);
    float specA = 0.03 + 0.14*(mud*0.6 + rock*0.35);

    float rip = sin(dot(wp.xz, vec2(0.8,0.6))*3.2 + t2.r*14.0 + t1.r*3.0);
    float snowH = 0.5 + 0.5*rip;
    vec3 snow = mix(vec3(0.76,0.83,0.9), vec3(0.95,0.97,0.99), t1.r*0.6 + 0.4*snowH*snowH);
    snow *= 1.0 - 0.12*smoothstep(0.55,0.8,t2.r);
    float iceM = clamp(smoothstep(0.38,0.62,slope) + smoothstep(0.4,3.0,vA.x)*smoothstep(0.0,0.06,vE), 0.0, 1.0);
    vec3 ice = mix(vec3(0.66,0.88,0.95), vec3(0.1,0.42,0.58), smoothstep(0.15,0.9, 0.5 + 0.18*sin((wp.x+wp.z)*0.9 + t1.r*5.0) + 0.012*(12.0-wp.y)));
    vec3 facet = normalize(cross(dFdx(wp), dFdy(wp)));
    ice *= 0.55 + 0.6*abs(dot(facet, normalize(vec3(0.8,0.3,0.45))));
    vec3 wq = wp + (vec3(t2.r, t1.r, t2.g) - 0.5) * 3.0;
    float crk = (1.0 - smoothstep(0.0, 0.03, tri(wq, N, 0.13).g)) * smoothstep(0.35, 0.6, t2.a + t2.r*0.5);
    ice = mix(ice, vec3(0.92,0.98,1.0), crk*0.75);
    float fis = 1.0 - smoothstep(0.0, 0.045, abs(fract((wp.x*0.6 + wp.z*0.8)*0.17 + wp.y*0.035 + t1.r*0.5) - 0.5));
    ice = mix(ice, vec3(0.03,0.16,0.27), fis*0.8);
    ice = mix(ice, vec3(0.06,0.2,0.27), vB.z * 0.55 * (0.6 + 0.4*t1.r));
    vec3 colB = mix(snow, ice, iceM);
    {
      vec2 cs = vec2(150.0, 100.0); vec2 cell = floor(wp.xz / cs); vec2 loc = fract(wp.xz / cs); float hv = hash21(cell);
      if (hv < 0.38) {
        vec2 a = vec2(hash21(cell+3.1), hash21(cell+7.7))*0.3 + 0.08;
        vec2 b = a + vec2(0.28 + 0.3*hash21(cell+1.3), 0.25 + 0.25*hash21(cell+9.1));
        float pm = step(a.x,loc.x)*step(loc.x,b.x)*step(a.y,loc.y)*step(loc.y,b.y);
        float rp = 0.5 + 0.5*sin(dot(wp.xz + vec2(37.0,0.0), vec2(0.8,0.6))*6.0 + t2.r*14.0);
        vec3 slab = hv < 0.09 ? vec3(0.62,0.51,0.36) : hv < 0.2 ? vec3(0.36,0.38,0.41) : vec3(0.62,0.77,0.86);
        colB = mix(colB, slab*(0.9+0.2*rp), pm*0.85);
      }
      if (hv > 0.86) {
        float lane = floor(loc.y*24.0); float hb = hash21(cell + lane*1.7);
        if (hb > 0.93) {
          float x0 = floor(hash21(cell+lane)*10.0)/12.0, x1 = x0 + 0.2 + floor(hash21(cell-lane)*5.0)/12.0;
          float bm = step(x0, loc.x)*step(loc.x, x1);
          colB = mix(colB, vec3(0.43,0.45,0.48), bm*0.9);
        }
      }
    }
    float specB = mix(0.12, 0.85, iceM);

    float sandM = 0.0; vec3 sandC = vec3(0.0);
    for (int i = 0; i < 10; i++) {
      vec4 pd = uPads[i]; if (pd.w < 0.5) continue;
      vec2 d = wp.xz - pd.xy; float ca = 0.9928, sa = 0.12; d = vec2(d.x*ca - d.y*sa, d.x*sa + d.y*ca);
      float rad = length(d*vec2(0.85,1.15)) + (t1.r-0.5)*3.0 + (t2.r-0.5)*2.5 + 1.3*sin(atan(d.y,d.x)*3.0 + pd.x);
      float inside = 1.0 - smoothstep(3.8, 6.8, rad);
      float edge = step(abs(max(abs(d.x),abs(d.y)) - 6.0), 0.22);
      if (pd.z > 0.5) {
        float ripS = 0.5 + 0.5*sin(d.x*5.0 + t1.r*5.0);
        vec3 sc = mix(vec3(0.66,0.5,0.28), vec3(0.86,0.71,0.45), 0.5*ripS + 0.5*t0.a);
        sandC = mix(sandC, sc, inside); sandM = max(sandM, inside);
      } else {
        vec3 sl = mix(vec3(0.72,0.88,0.95), vec3(0.88,0.96,0.99), step(0.5, fract(d.x*0.25)) * 0.35 + 0.3);
        sl = mix(sl, vec3(0.3,0.42,0.5), edge);
        colB = mix(colB, sl, inside*Fm);
      }
    }
    float dT = length(wp.xz - uSandTree.xy);
    float mound = (1.0 - smoothstep(3.0, 4.8, dT + (t1.r-0.5)*2.2)) * uSandTree.z;
    vec3 mC = mix(vec3(0.7,0.54,0.31), vec3(0.9,0.74,0.46), t1.r*0.7 + t2.r*0.3);

    vec3 alb = mix(colA, colB, Fm);
    float spec = mix(specA, specB, Fm);
    float shin = mix(18.0, 90.0, Fm*iceM);
    alb = mix(alb, mC, mound*(1.0-Fm)); spec = mix(spec, 0.03, mound*(1.0-Fm));
    alb = mix(alb, sandC, sandM*Fm); spec = mix(spec, 0.03, sandM*Fm);
    float front = Fm*(1.0-Fm)*4.0; alb = mix(alb, vec3(0.9,0.96,1.0), front*0.5*smoothstep(0.35,0.7,t0.r));
    float foot = smoothstep(0.5, 3.0, vA.x) * (1.0 - smoothstep(0.0, 0.3, vE));
    float line = 1.0 - smoothstep(0.0, 0.05, tri(wp, N, 0.07).g);
    alb = mix(alb, vec3(0.01,0.02,0.03), line * uCrack * foot);

    vec3 Nb = bump(wp, N, mix(h, mix(h, snowH*0.6 + t1.r*0.3, 0.7), Fm), mix(0.32, 0.07, Fm) * (1.0 - smoothstep(10.0, 45.0, length(cameraPosition - wp))));
    vec3 lit = lightIt(alb, Nb, V, spec, shin);
    lit = mix(lit, alb * 0.88, (mound*(1.0-Fm) + sandM*Fm) * 0.75);
    lit += Fm * iceM * (0.07 + 0.4*uNight) * vec3(0.45,0.8,1.0) * (0.6 + 0.4*t2.r);
    lit += Fm * (1.0-iceM) * (0.025 + 0.14*uNight) * vec3(0.5,0.75,1.0);
    lit += line * uCrack * foot * vec3(0.0,0.02,0.04) * 0.0;
    float sp = smoothstep(0.985, 0.998, t0.a) * step(0.6, fract(t0.r*7.0 + dot(V.xz, vec2(3.1, 1.7)) * 3.0));
    lit += Fm * sp * vec3(0.7,0.85,0.95) * (0.3 + 0.5*uDay) * (1.0 - smoothstep(10.0, 60.0, length(cameraPosition - wp)));

    float depth = vA.z - wp.y;
    float wm = smoothstep(0.0, 0.035, depth);
    if (wm > 0.0) {
      vec2 fl = wp.xz - uFlow * uTime * 0.7;
      vec2 rn = texture2D(uNoise, fl*0.38).rg + texture2D(uNoise, fl*1.1 + 0.37).rg - 1.0;
      vec3 Nw = normalize(vec3(rn.x*0.22, 1.0, rn.y*0.22));
      float fres = pow(1.0 - max(dot(Nw, V), 0.0), 3.0);
      vec3 wA = mix(vec3(0.008,0.028,0.045), skyRefl(reflect(-V, Nw))*0.8, 0.12 + 0.75*fres);
      wA = mix(colA*0.6, wA, smoothstep(0.02, 0.32, depth));
      wA += uSunCol * pow(max(dot(Nw, normalize(normalize(uSunDir)+V)), 0.0), 120.0) * 0.8;
      wA = mix(wA, vec3(0.45,0.55,0.65)*0.5, (1.0 - smoothstep(0.0, 0.06, depth)) * 0.5);
      vec4 fp = tri(wp, vec3(0.0,1.0,0.0), 0.11);
      float plate = 1.0 - smoothstep(0.5, 0.56, fp.b);
      float rim = smoothstep(0.34, 0.5, fp.b);
      vec3 water = mix(vec3(0.004,0.009,0.014), skyRefl(reflect(-V, Nw))*0.6, 0.08 + 0.6*fres);
      vec3 floe = mix(vec3(0.93,0.96,0.98), vec3(0.58,0.84,0.95), rim) * (0.86 + 0.14*t0.r);
      vec3 wB = mix(water, floe, plate);
      float ford = smoothstep(0.3, 0.5, sin(vB.y/45.0 + uFordPh));
      vec3 fordC = mix(vec3(0.72,0.9,0.96), vec3(0.4,0.72,0.85), t2.b*0.8);
      fordC = mix(fordC, vec3(0.95,0.99,1.0), (1.0 - smoothstep(0.0,0.03,tri(wp + (t2.rgb-0.5)*3.0, vec3(0.0,1.0,0.0), 0.2).g))*0.5);
      fordC = mix(fordC, vec3(0.85,0.93,0.97), 0.4);
      wB = mix(wB, fordC*(0.7 + 0.3*uDay + 0.3*uNight), ford);
      vec3 w = mix(wA, wB, smoothstep(0.35, 0.65, F));
      w = lightIt(w, Nw, V, 0.0, 10.0) * 0.55 + w * 0.45;
      lit = mix(lit, w, wm);
    }
    gl_FragColor = vec4(applyFog(lit, wp), 1.0);
  #endif
}`;

export function terrainMaterial(U: Uniforms, far: boolean) {
  return new THREE.ShaderMaterial({ uniforms: U, vertexShader: TERRAIN_VS, fragmentShader: TERRAIN_FS, defines: far ? { FAR: "" } : {}, side: THREE.FrontSide, polygonOffset: far, polygonOffsetFactor: far ? 2 : 0, polygonOffsetUnits: far ? 2 : 0 });
}

const VEG_VS = `
${COMMON}
attribute vec4 aV; attribute vec4 aI;
varying vec2 vUv; varying vec4 vV; varying vec3 vN; varying vec3 vWp; varying float vF; varying float vSand; varying float vH;
void main(){
  vec4 b4 = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
  float F = frostAt(b4.xz);
  float sink = smoothstep(0.7, 1.0, F) * (1.0 - aI.y);
  vec4 w = instanceMatrix * vec4(position, 1.0);
  float kind = aV.w;
  if (kind > 0.5 && kind < 4.5) {
    float h = max(position.y, 0.0);
    float amp = (kind > 3.5 ? 0.05 : 0.025) * (1.0 - uMixG*0.5) * (1.0 - smoothstep(0.1,0.5,F));
    w.x += sin(uTime*1.1 + b4.x*0.6 + w.y*0.4) * amp * min(h, 6.0);
    w.z += cos(uTime*0.9 + b4.z*0.5 + w.y*0.3) * amp * min(h, 6.0);
    float cell = kind - 1.0; float col = mod(cell, 2.0), row = floor(cell/2.0);
    vUv = vec2((col + uv.x)*0.5, 0.5*(1.0-row) + 0.5*uv.y);
  } else { vUv = uv; }
  w.y -= sink * (aI.z * 1.7 + 3.0);
  if (kind > 0.5 && kind < 4.5) w.xyz = mix(w.xyz, b4.xyz + vec3(0.0,-1.0,0.0), smoothstep(0.5, 0.85, F) * aI.y);
  vV = aV; vF = F; vWp = w.xyz; vH = position.y;
  vN = normalize(mat3(instanceMatrix) * normal);
  vSand = (abs(b4.x - uSandTree.x) < 0.5 && abs(b4.z - uSandTree.y) < 0.5 && uSandTree.z > 0.5) ? 1.0 : 0.0;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const VEG_FS = `
${COMMON}
${BUMP}
uniform sampler2D uLeaf;
varying vec2 vUv; varying vec4 vV; varying vec3 vN; varying vec3 vWp; varying float vF; varying float vSand; varying float vH;
void main(){
  float kind = vV.w; vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vWp);
  vec3 alb; float spec = 0.05, shin = 20.0; float Fm = smoothstep(0.1, 0.65, vF); float sandAmt = 0.0;
  if (kind > 0.5 && kind < 4.5) {
    vec4 tx = texture2D(uLeaf, vUv);
    if (tx.a < 0.5) discard;
    float g = tx.r;
    alb = vV.rgb * (0.45 + 0.9*g);
    alb = mix(alb, vec3(0.8,0.9,0.96)*(0.7+0.3*g), Fm*0.85);
    spec = 0.12 + 0.2*Fm;
    vec3 L = normalize(uSunDir); alb += vV.rgb * 0.12 * pow(max(dot(-V, L), 0.0), 3.0);
  } else if (kind < 0.5) {
    vec4 a = texture2D(uNoise, vec2(vUv.x*6.0, vUv.y*0.55)), b = texture2D(uNoise, vec2(vUv.x*14.0 + 0.3, vUv.y*1.7));
    float fis = abs(a.r*2.0 - 1.0), ridge = smoothstep(0.1, 0.5, fis);
    alb = vV.rgb * (0.4 + 0.9*ridge) * (0.8 + 0.4*b.a);
    float moss = smoothstep(0.52, 0.62, a.g*0.5 + b.r*0.5 + 0.25*N.y - 0.05*vH);
    alb = mix(alb, vec3(0.05,0.12,0.1)*(0.7+0.6*b.r), moss*0.6);
    alb = mix(alb, vec3(0.86,0.92,0.97)*(0.8+0.2*b.r), Fm*(0.55 + 0.45*smoothstep(-0.2, 0.7, N.y + (a.b-0.5))));
    if (vSand > 0.5) {
      float grain = texture2D(uNoise, vec2((vWp.x+vWp.z)*0.23, vWp.y*0.09)).r;
      float fine = texture2D(uNoise, vec2((vWp.x-vWp.z)*0.9, vWp.y*0.4)).r;
      float cling = smoothstep(0.42, 0.62, grain*0.6 + fine*0.4 + (1.0 - ridge)*0.12 + 0.22*(1.0 - smoothstep(0.0, 9.0, vH)));
      float band = (1.0 - smoothstep(10.0, 16.0, vH + (a.b-0.5)*5.0)) * cling * 0.92;
      alb = mix(alb, mix(vec3(0.7,0.55,0.32), vec3(0.92,0.76,0.48), b.a), band*(1.0-Fm));
      sandAmt = band*(1.0-Fm);
      spec = 0.02;
    }
    N = bump(vWp, N, ridge*0.8 + b.a*0.2, 0.5);
  } else {
    vec4 t1 = tri(vWp, N, 0.5), t0 = tri(vWp, N, 2.1);
    float rr = abs(t1.r*2.0-1.0);
    alb = mix(vec3(0.15,0.18,0.22), vec3(0.3,0.33,0.38), t1.b) * (0.6 + 0.7*rr);
    float moss = smoothstep(0.45, 0.62, t1.r*0.6 + 0.5*N.y - 0.12 + 0.2*(vV.r - 0.5));
    alb = mix(alb, vec3(0.05,0.12,0.1)*(0.8+0.5*t0.r), moss*0.8*(1.0-Fm));
    alb = mix(alb, vec3(0.9,0.95,0.98), Fm*smoothstep(0.1,0.6, N.y + (t1.r-0.5)*0.6));
    spec = 0.25; shin = 30.0;
    N = bump(vWp, N, rr*0.6 + t1.r*0.4, 0.5);
  }
  vec3 col = lightIt(alb, N, V, spec, shin);
  col = mix(col, alb * 0.9, sandAmt * 0.8);
  col += Fm * 0.03 * (0.5 + uNight) * vec3(0.4,0.7,1.0);
  gl_FragColor = vec4(applyFog(col, vWp), 1.0);
}`;
export function vegMaterial(U: Uniforms) {
  return new THREE.ShaderMaterial({ uniforms: U, vertexShader: VEG_VS, fragmentShader: VEG_FS, side: THREE.DoubleSide });
}

export function skyMaterial(U: Uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
${COMMON}
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir); float y = d.y, e = max(y, 0.0);
  vec3 zen = vec3(0.043,0.102,0.169), mid = vec3(0.122,0.247,0.333), up = vec3(0.36,0.525,0.659), band = vec3(0.718,0.804,0.902);
  vec3 sA = mix(band, up, smoothstep(0.015, 0.16, e));
  sA = mix(sA, mid, smoothstep(0.12, 0.5, e)); sA = mix(sA, zen, smoothstep(0.4, 1.0, e));
  vec2 cp = d.xz / (e + 0.14);
  float c1 = texture2D(uNoise, cp*vec2(0.11, 0.3) + vec2(uTime*0.0011, 0.0)).r;
  float c2 = texture2D(uNoise, cp*vec2(0.27, 0.62) + vec2(uTime*0.0017, 0.3)).r;
  float cn = c1*0.65 + c2*0.35;
  float bank = smoothstep(0.5, 0.62, cn) * smoothstep(0.012, 0.09, e) * (1.0 - smoothstep(0.55, 0.95, e));
  float lit = 1.0 - smoothstep(0.52, 0.78, cn);
  vec3 cl = mix(vec3(0.05,0.11,0.18), vec3(0.19,0.32,0.45), lit*(1.0-e*0.8));
  cl = mix(cl, band*0.85, lit*lit*(1.0 - smoothstep(0.0,0.3,e))*0.7);
  sA = mix(sA, cl, bank*0.92);
  sA = mix(sA, uHaze, smoothstep(0.004, -0.04, y));
  vec3 dayH = vec3(0.8,0.9,0.95), dayZ = vec3(0.9,0.93,0.96);
  vec3 sB = mix(dayH, dayZ, smoothstep(0.0, 0.5, e));
  float thin = smoothstep(0.5, 0.75, c1*0.5 + c2*0.5);
  sB = mix(sB, vec3(0.97,0.98,1.0), thin*0.5*smoothstep(0.02,0.3,e));
  vec3 nightH = vec3(0.1,0.17,0.25), nightZ = vec3(0.012,0.025,0.055);
  vec3 sN = mix(nightH, nightZ, smoothstep(0.0, 0.6, e));
  vec3 dd = d*180.0; vec3 id = floor(dd); float st = hash21(id.xz + id.y*7.7);
  sN += step(0.9965, st) * (0.4 + 0.6*hash21(id.xz)) * smoothstep(0.05, 0.3, e);
  vec3 sunD = normalize(uSunDir); float sd = max(dot(d, sunD), 0.0);
  vec3 sBd = mix(sN, sB, uDay);
  sBd += uDay * (pow(sd, 400.0)*1.2 + pow(sd, 18.0)*0.12) * vec3(1.0,0.97,0.9);
  sBd += (1.0-uDay) * pow(sd, 900.0) * vec3(0.7,0.8,1.0) * 0.5;
  sBd = mix(sBd, uHaze, smoothstep(0.0, -0.04, y));
  vec3 col = mix(sA, sBd, uMixG);
  gl_FragColor = vec4(col, 1.0);
}`,
  });
}

export function particleMaterial(U: Uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `
${COMMON}
attribute vec4 aD; attribute vec3 aC;
varying vec4 vD; varying vec3 vC;
uniform float uPx;
void main(){
  vec4 mv = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = max(-mv.z, 0.3);
  gl_PointSize = clamp(aD.x * uPx / dist, 0.0, 48.0) * step(0.001, aD.w);
  vD = aD; vC = aC;
}`,
    fragmentShader: `
varying vec4 vD; varying vec3 vC;
void main(){
  vec2 p = gl_PointCoord*2.0 - 1.0; float a;
  if (vD.y > 0.5 && vD.y < 1.5) {
    float c = cos(vD.z), s = sin(vD.z); p = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
    float w = (1.0 - abs(p.y)) * 0.55; a = step(abs(p.x), w) * step(abs(p.y), 0.95);
  } else if (vD.y > 1.5) { a = smoothstep(1.0, 0.0, length(p)); }
  else { a = smoothstep(1.0, 0.5, length(p)); }
  if (a < 0.02) discard;
  gl_FragColor = vec4(vC, a * vD.w);
}`,
  });
}
export const addPx = (U: Uniforms, px: number) => { U.uPx = { value: px }; };

export const basic = (c: number) => new THREE.MeshBasicMaterial({ color: c });

export function burstMaterial(U: Uniforms, grow: { value: number }) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uGrow: grow }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `varying vec2 vUv; varying vec3 vWp; void main(){ vUv = uv; vWp = position; gl_Position = projectionMatrix * viewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
${COMMON}
uniform float uGrow; varying vec2 vUv; varying vec3 vWp;
void main(){
  float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
  float front = smoothstep(uGrow*1.1, uGrow*1.1 - 0.12, vUv.y);
  float F = frostAt(vWp.xz);
  vec2 fl = vWp.xz - vec2(0.0, 0.0) - uFlow*uTime*1.4;
  vec2 rn = texture2D(uNoise, fl*0.5 + vec2(0.0, -uTime*0.35*vUv.y)).rg - 0.5;
  vec3 N = normalize(vec3(rn.x*0.5, 1.0, rn.y*0.5)); vec3 V = normalize(cameraPosition - vWp);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 col = mix(vec3(0.01,0.035,0.055), skyRefl(reflect(-V, N))*0.8, 0.15 + 0.7*fres);
  col = mix(col, vec3(0.5,0.62,0.72), smoothstep(0.55, 0.9, texture2D(uNoise, fl*1.3).a) * 0.35);
  float a = edge * front * (1.0 - smoothstep(0.35, 0.7, F)) * 0.92;
  if (a < 0.01) discard;
  gl_FragColor = vec4(applyFog(col, vWp), a);
}`,
  });
}

export function silhouetteMaterial(U: Uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec3 vWp; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWp = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
${COMMON}
varying vec3 vWp; varying vec3 vN;
void main(){
  float F = frostAt(vWp.xz);
  vec3 dark = vec3(0.015,0.04,0.06), snow = vec3(0.85,0.9,0.94);
  vec3 col = mix(dark, snow, smoothstep(0.1,0.6,max(F, uMixG)));
  col *= 0.6 + 0.5*clamp(vN.y,0.0,1.0) * (0.4 + 0.6*uDay);
  gl_FragColor = vec4(applyFog(col, vWp), 1.0);
}`,
  });
}
