// Materials, procedural textures and shaders for Level 588: sunset sky, clay-like ground, tile, water, silk.
import * as THREE from "three";
import { RNG, SEA_Y } from "./core";
import type { World } from "./world";

export interface Shared {
  uTime: { value: number };
  uSun: { value: THREE.Vector3 };
  uDim: { value: number };
  uPA: { value: THREE.Vector4[] };
  uPB: { value: THREE.Vector4[] };
  uPC: { value: THREE.Vector4[] };
  uPN: { value: number };
  uPatch: { value: THREE.Texture | null };
  uPatchOrg: { value: THREE.Vector3 };
}
export function createShared(sun: THREE.Vector3): Shared {
  const mk = () => Array.from({ length: 8 }, () => new THREE.Vector4());
  return {
    uTime: { value: 0 }, uSun: { value: sun.clone() }, uDim: { value: 0 },
    uPA: { value: mk() }, uPB: { value: mk() }, uPC: { value: mk() }, uPN: { value: 0 },
    uPatch: { value: null }, uPatchOrg: { value: new THREE.Vector3(-420, -420, 840) },
  };
}
export function setPools(sh: Shared, w: World) {
  sh.uPN.value = Math.min(8, w.pools.length);
  w.pools.slice(0, 8).forEach((p, i) => {
    sh.uPA.value[i].set(p.x, p.z, p.rot, p.a);
    sh.uPB.value[i].set(p.b, p.n, p.k1, p.k2);
    sh.uPC.value[i].set(p.ph, 0, 0, 0);
  });
}

export const SKY_GLSL = `
vec3 sRGB(vec3 c){ return pow(c, vec3(2.2)); }
float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x), mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x), f.y); }
float fbm5(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+7.; a*=.5; } return s; }
vec3 skyBase(vec3 d, vec3 sun){
  float e = d.y;
  float sd = max(dot(d, sun), 0.0);
  vec3 zen = sRGB(vec3(0.42,0.40,0.84));
  vec3 mid = sRGB(vec3(0.74,0.55,0.92));
  vec3 hor = sRGB(vec3(0.99,0.68,0.82));
  vec3 warm = sRGB(vec3(1.0,0.62,0.58));
  float t = max(e, 0.0);
  vec3 c = mix(hor, mid, smoothstep(0.0, 0.26, t));
  c = mix(c, zen, smoothstep(0.2, 0.95, t));
  c = mix(c, warm, pow(sd, 2.0) * smoothstep(0.6, 0.0, t) * 0.7);
  c += sRGB(vec3(1.0,0.72,0.56)) * pow(sd, 9.0) * 0.4;
  c += vec3(1.0,0.88,0.74) * pow(sd, 500.0) * 2.2;
  if (e < 0.0) c = mix(hor, sRGB(vec3(0.66,0.44,0.60)), smoothstep(0.0, -0.3, e));
  return c;
}
vec3 skyFull(vec3 d, vec3 sun){
  vec3 c = skyBase(d, sun);
  if (d.y > 0.0) {
    vec2 p = d.xz / (d.y + 0.2);
    float cl = smoothstep(0.52, 0.88, fbm5(p * 0.8 + vec2(3.0, 1.0)));
    float band = smoothstep(0.0, 0.07, d.y) * smoothstep(0.8, 0.25, d.y);
    float lit = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(sun.xz));
    vec3 cc = mix(sRGB(vec3(0.80,0.60,0.94)), sRGB(vec3(1.0,0.80,0.84)), lit);
    c = mix(c, cc, cl * band * 0.5);
  }
  return c;
}`;

export function makeSkyMaterial(sh: Shared): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uSun: sh.uSun, uDim: sh.uDim },
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      varying vec3 vDir; uniform vec3 uSun; uniform float uDim;
      ${SKY_GLSL}
      void main(){
        vec3 c = skyFull(normalize(vDir), uSun);
        float l = dot(c, vec3(0.3, 0.55, 0.15));
        c = mix(c, vec3(l) * vec3(0.8, 0.62, 0.95), 0.35 * uDim) * (1.0 - 0.55 * uDim);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function makeEnvMap(renderer: THREE.WebGLRenderer, sun: THREE.Vector3): THREE.Texture {
  const scene = new THREE.Scene();
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uSun: { value: sun } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vDir; uniform vec3 uSun; ${SKY_GLSL}
      void main(){ vec3 d = normalize(vDir); vec3 c = skyBase(d, uSun);
        if (d.y < 0.0) c = mix(c, sRGB(vec3(0.85,0.55,0.55)) * 0.7, smoothstep(0.0, -0.2, d.y));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), m);
  scene.add(mesh);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0.03, 0.1, 100);
  pm.dispose(); mesh.geometry.dispose(); m.dispose();
  return rt.texture;
}

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
export function makeTileTexture(): THREE.CanvasTexture {
  return canvasTex(256, (g) => {
    const r = new RNG(588);
    g.fillStyle = "#cfe9e4"; g.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const hue = 168 + r.range(-8, 14), sat = 38 + r.range(-6, 12), l = 56 + r.range(-6, 9);
      const x = i * 32 + 1.5, y = j * 32 + 1.5;
      const grd = g.createLinearGradient(x, y, x + 29, y + 29);
      grd.addColorStop(0, `hsl(${hue},${sat}%,${l + 6}%)`); grd.addColorStop(1, `hsl(${hue},${sat}%,${l - 5}%)`);
      g.fillStyle = grd;
      g.beginPath(); g.roundRect(x, y, 29, 29, 3); g.fill();
    }
  });
}
export function makeWhiteTile(): THREE.CanvasTexture {
  return canvasTex(256, (g) => {
    g.fillStyle = "#f4f4f2"; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "#cfcfcc"; g.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
  });
}
export function makePatchTexture(w: World, org: THREE.Vector3): THREE.DataTexture {
  const n = 256, d = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = org.x + ((i + 0.5) / n) * org.z, z = org.y + ((j + 0.5) / n) * org.z;
    d[j * n + i] = Math.round(w.plantDensity(x, z) * 255);
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

const NOISE_GLSL = `
float hs2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vn2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hs2(i),hs2(i+vec2(1,0)),f.x), mix(hs2(i+vec2(0,1)),hs2(i+vec2(1,1)),f.x), f.y); }
`;
const POOL_GLSL = `
uniform vec4 uPA[8]; uniform vec4 uPB[8]; uniform vec4 uPC[8]; uniform int uPN;
float poolRad(int i, vec2 d){
  vec4 A = uPA[i], B = uPB[i], C = uPC[i];
  float c = cos(A.z), s = sin(A.z);
  vec2 q = vec2(d.x*c + d.y*s, -d.x*s + d.y*c);
  float th = atan(q.y, q.x);
  float ca = abs(cos(th))/A.w, sa = abs(sin(th))/B.x;
  float r0 = pow(max(pow(ca, B.y) + pow(sa, B.y), 1e-6), -1.0/B.y);
  return r0 * (1.0 + B.z*cos(th + C.x) + B.w*cos(2.0*th + C.x*0.7));
}
bool inAnyPool(vec2 p, float margin){
  for (int i = 0; i < 8; i++) {
    if (i >= uPN) break;
    vec2 d = p - uPA[i].xy;
    vec2 c0 = d;
    float cs = cos(uPA[i].z), sn = sin(uPA[i].z);
    vec2 q = vec2(c0.x*cs + c0.y*sn, -c0.x*sn + c0.y*cs);
    if (length(q) < poolRad(i, d) + margin) return true;
  }
  return false;
}
`;
export interface SurfOpts { ground?: boolean; vertexColors?: boolean; color?: number; roughness?: number; clearcoat?: number; speckle?: number; env?: number; emissive?: number }
export function makeSurfaceMaterial(sh: Shared, o: SurfOpts = {}): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color: o.color ?? 0xf4c2b4, roughness: o.roughness ?? 0.6, metalness: 0,
    clearcoat: o.clearcoat ?? 0.28, clearcoatRoughness: 0.35, vertexColors: !!o.vertexColors,
    envMapIntensity: o.env ?? 0.75, emissive: new THREE.Color(0xff9ec8), emissiveIntensity: o.emissive ?? 0.0,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = sh.uTime;
    if (o.ground) {
      s.uniforms.uPA = sh.uPA; s.uniforms.uPB = sh.uPB; s.uniforms.uPC = sh.uPC; s.uniforms.uPN = sh.uPN;
      s.uniforms.uPatch = sh.uPatch; s.uniforms.uPatchOrg = sh.uPatchOrg;
    }
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vWPos; uniform float uTime;\n${NOISE_GLSL}\n${o.ground ? POOL_GLSL + "uniform sampler2D uPatch; uniform vec3 uPatchOrg;" : ""}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        {
          ${o.ground ? "if (inAnyPool(vWPos.xz, 0.12)) discard;" : ""}
          float n1 = vn2(vWPos.xz * 0.23 + vWPos.y * 0.3), n2 = vn2(vWPos.xz * 2.7 + vWPos.y * 2.1), n3 = vn2(vWPos.zx * 11.0 + vWPos.y * 9.0);
          float k = 0.955 + 0.06 * n1 + 0.025 * n2 + 0.012 * n3;
          diffuseColor.rgb *= k;
          ${o.ground
            ? `float pd = texture2D(uPatch, (vWPos.xz - uPatchOrg.xy) / uPatchOrg.z).r;
               diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.46, 0.80), pd * 0.26);
               float sub = smoothstep(-0.2, -5.0, vWPos.y); diffuseColor.rgb *= mix(1.0, 0.72, sub);`
            : `diffuseColor.rgb *= mix(0.84, 1.0, smoothstep(0.0, 0.9, vWPos.y));`}
          ${o.speckle ? `diffuseColor.rgb *= 0.78 + 0.5 * vn2(vWPos.xz * 9.0 + vWPos.y * 7.0) * vn2(vWPos.zy * 5.0 + 3.0);` : ""}
        }`);
  };
  m.customProgramCacheKey = () => `s588_${o.ground ? "g" : "s"}_${o.speckle ? 1 : 0}`;
  return m;
}

export function makeTileMaterial(sh: Shared, tex: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.2, metalness: 0.05, envMapIntensity: 0.9, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = sh.uTime;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vWPos; uniform float uTime;
        float caustic(vec2 p, float t){
          vec2 q = p * 0.9; float c = 0.0;
          for (int i = 0; i < 3; i++) { q += vec2(sin(q.y*1.3 + t*0.5), cos(q.x*1.1 - t*0.4)) * 0.6; c += 1.0 - abs(sin(q.x*1.7)*0.5 + sin(q.y*1.9)*0.5); }
          return pow(c / 3.0, 7.0) * 2.4;
        }`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.55, 0.78, 0.8) * caustic(vWPos.xz, uTime) * 0.3 * smoothstep(0.0, -0.4, vWPos.y);
        totalEmissiveRadiance += vec3(0.25, 0.7, 0.62) * 0.16;`);
  };
  m.customProgramCacheKey = () => "tile588";
  return m;
}

export function makeFloraMaterial(speckle: boolean, emissive = 0.12): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, envMapIntensity: 0.6, emissive: new THREE.Color(0xc79bff), emissiveIntensity: emissive });
  if (speckle) {
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vWPos;\n${NOISE_GLSL}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          diffuseColor.rgb *= 0.72 + 0.5 * vn2(vWPos.xz * 6.0 + vWPos.y * 5.0) * (0.6 + 0.6 * vn2(vWPos.zy * 13.0));`);
    };
    m.customProgramCacheKey = () => "flora588s";
  }
  return m;
}

export function makeCurtainMaterial(sh: Shared): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: 0xffc7e0, roughness: 0.45, metalness: 0, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false,
    emissive: new THREE.Color(0xff9bd0), emissiveIntensity: 0.18, envMapIntensity: 0.9,
  });
  const fn = `
    float cdisp(vec3 p, float uvy, float ph, float t){
      float amp = pow(1.0 - uvy, 1.25);
      float pleat = sin(p.x * 3.4 + ph) * 0.07;
      float sway = sin(p.x * 1.3 + t * 0.22 + ph) * 0.2 + sin(p.x * 2.9 - t * 0.17 + ph * 1.7) * 0.08 + sin(t * 0.15 + ph + uvy * 2.5) * 0.14;
      return pleat + sway * amp;
    }`;
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = sh.uTime;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nuniform float uTime;\nattribute float hang;\n${fn}`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        { float ph = modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.23; float e = 0.05;
          float d0 = cdisp(position, uv.y, ph, uTime), d1 = cdisp(position + vec3(e, 0.0, 0.0), uv.y, ph, uTime);
          objectNormal = normalize(vec3(-(d1 - d0) / e * hang, 0.0, 1.0)); }`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        { float ph = modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.23; transformed.z += cdisp(position, uv.y, ph, uTime) * hang; }`);
  };
  m.customProgramCacheKey = () => "curtain588";
  return m;
}

export function makeWaterMaterial(sh: Shared, sea: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSea: { value: sea ? 1 : 0 } }]), uTime: sh.uTime, uSun: sh.uSun, uDim: sh.uDim },
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      attribute float aDepth; varying vec3 vW; varying float vDepth;
      uniform float uTime, uSea;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0); vDepth = aDepth;
        wp.y += uSea * min(aDepth, 1.0) * (0.07 * sin(wp.x * 0.21 + uTime * 0.9) + 0.05 * sin(wp.z * 0.33 - uTime * 0.7));
        vW = wp.xyz;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      uniform float uTime, uSea, uDim; uniform vec3 uSun; varying vec3 vW; varying float vDepth;
      ${SKY_GLSL}
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        float t = uTime;
        vec2 q = vW.xz * (uSea > 0.5 ? 0.32 : 1.5);
        vec2 g = vec2(vn(q + vec2(t*0.35, t*0.2)) - 0.8*vn(q*1.7 - t*0.25 + 4.0), vn(q + 17.0 - t*0.2) - 0.8*vn(q*1.9 + t*0.3 + 9.0));
        float amp = uSea > 0.5 ? 0.18 : 0.09;
        vec3 N = normalize(vec3(g.x * amp, 1.0, g.y * amp));
        bool above = V.y > 0.0;
        if (!above) N = -N;
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fres = 0.03 + 0.9 * pow(1.0 - ndv, uSea > 0.5 ? 4.0 : 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 refl = skyFull(normalize(R), uSun);
        float spec = pow(max(dot(R, uSun), 0.0), 220.0) * 2.5;
        vec3 col; float a;
        if (!above) {
          col = sRGB(vec3(0.70, 0.80, 0.96)) * 0.85; a = 0.5;
        } else if (uSea > 0.5) {
          float dd = 1.0 - exp(-vDepth * 0.22);
          vec3 deep = sRGB(vec3(0.40, 0.30, 0.62));
          col = mix(deep, refl, fres) + spec * vec3(1.0, 0.8, 0.7);
          float foam = smoothstep(0.55, 0.0, vDepth) * (0.35 + 0.65 * vn(vW.xz * 0.6 + t * 0.15));
          col = mix(col, sRGB(vec3(1.0, 0.86, 0.92)), foam * 0.55);
          a = clamp(mix(0.16, 1.0, dd) + fres * 0.5 + foam * 0.3, 0.0, 1.0);
          col *= 1.0 - 0.5 * uDim;
        } else {
          vec3 tint = sRGB(vec3(0.60, 0.92, 0.94));
          col = mix(tint * 0.55, refl, smoothstep(0.08, 0.6, fres)) + spec * vec3(1.0, 0.85, 0.75);
          a = clamp(0.05 + fres * 0.5, 0.0, 0.6);
        }
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

function warp(u: number, near: number, far: number, pw: number) { return u * near + Math.sign(u) * Math.pow(Math.abs(u), pw) * (far - near); }
export function buildGrid(n: number, near: number, far: number, pw: number, f: (x: number, z: number) => number, depthOf?: (x: number, z: number, h: number) => number): THREE.BufferGeometry {
  const pos = new Float32Array((n + 1) * (n + 1) * 3), dep = new Float32Array((n + 1) * (n + 1));
  const xs: number[] = [];
  for (let i = 0; i <= n; i++) xs.push(warp((i / n) * 2 - 1, near, far, pw));
  let k = 0;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = xs[i], z = xs[j];
    const y = f(x, z);
    pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
    if (depthOf) dep[k] = depthOf(x, z, y);
    k++;
  }
  const idx = new Uint32Array(n * n * 6);
  let q = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
    idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aDepth", new THREE.BufferAttribute(dep, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
export function buildTerrain(w: World): THREE.BufferGeometry {
  const g = buildGrid(300, 330, 760, 8, (x, z) => w.heightAt(x, z));
  g.deleteAttribute("aDepth");
  g.computeVertexNormals();
  return g;
}
export function buildSea(w: World): THREE.BufferGeometry {
  return buildGrid(170, 330, 9000, 6, () => SEA_Y, (x, z) => Math.max(0, SEA_Y - w.heightAt(x, z)));
}
