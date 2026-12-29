import { RNG } from "./core";
// Materials, sky, post-processing and particles for Level 46.
import * as THREE from "three";

export interface Shared {
  uTime: { value: number }; uWind: { value: number }; uFrost: { value: number }; uSteps: { value: THREE.Vector4[] };
  terrain: THREE.MeshStandardMaterial; wall: THREE.MeshStandardMaterial; props: THREE.MeshStandardMaterial; leaf: THREE.MeshStandardMaterial; glow: THREE.MeshBasicMaterial;
  plate: THREE.MeshStandardMaterial; cloth: THREE.MeshStandardMaterial; water: THREE.ShaderMaterial; mirror: THREE.ShaderMaterial; mirrorBody: THREE.MeshStandardMaterial; plateTex: THREE.CanvasTexture;
  sand: THREE.MeshStandardMaterial;
}
export const NSTEPS = 40;

const NOISE = `
float h31(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float vn3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x), f.y), f.z); }
vec3 bumpN(vec3 pos, vec3 N, vec2 dH, float fd){
  vec3 sx = dFdx(pos), sy = dFdy(pos); vec3 R1 = cross(sy, N), R2 = cross(N, sx);
  float det = dot(sx, R1) * fd; vec3 grad = sign(det) * (dH.x * R1 + dH.y * R2);
  vec3 r = abs(det) * N - grad; float l = length(r);
  return (l > 1e-12 && l < 1e12) ? r / l : N;
}
`;

function plateTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = 768; c.height = 256;
  const g = c.getContext("2d")!;
  for (let k = 0; k < 3; k++) {
    const x0 = k * 256;
    g.fillStyle = ["#a77c52", "#9d744c", "#b08458"][k]; g.fillRect(x0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${60 + Math.random() * 60},${40 + Math.random() * 30},20,${Math.random() * 0.12})`; g.fillRect(x0 + Math.random() * 256, Math.random() * 256, 2 + Math.random() * 6, 2 + Math.random() * 3); }
    g.strokeStyle = "#3d2815"; g.fillStyle = "#3d2815"; g.lineWidth = 3; g.strokeRect(x0 + 6, 6, 244, 244);
    g.lineWidth = 2;
    const cx = x0 + 128, cy = 128;
    for (const r of [100, 76, 50]) { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); }
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * 100, cy + Math.sin(a) * 100); g.lineTo(cx + Math.cos(a) * 108, cy + Math.sin(a) * 108); g.stroke(); }
    let seed = 17 + k * 31; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const pts: [number, number][] = [];
    for (let i = 0; i < 14; i++) { const a = rnd() * 6.283, r = 20 + rnd() * 74; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    g.lineWidth = 1.5;
    for (let i = 0; i + 1 < pts.length; i += 1) if (i % 4 !== 3) { g.beginPath(); g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[i + 1][0], pts[i + 1][1]); g.stroke(); }
    for (const [x, y] of pts) { g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); }
    g.beginPath(); g.arc(cx, cy, 14, 0, 7); g.stroke();
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; g.beginPath(); g.moveTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14); g.lineTo(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30); g.stroke(); }
    for (let i = 0; i < 9; i++) { g.fillRect(x0 + 18 + i * 25, 232, 12, 3); g.fillRect(x0 + 18 + i * 25, 238, 5 + (i * 7) % 9, 3); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function createShared(): Shared {
  const uTime = { value: 0 }, uWind = { value: 0 }, uFrost = { value: 0 };
  const steps: THREE.Vector4[] = []; for (let i = 0; i < NSTEPS; i++) steps.push(new THREE.Vector4(0, 0, 9, 0));
  const uSteps = { value: steps };

  const common = (shader: THREE.WebGLProgramParametersWithUniforms, frag: { pars: string; color: string; normal: string }) => {
    shader.uniforms.uTime = uTime; shader.uniforms.uWind = uWind; shader.uniforms.uFrost = uFrost; shader.uniforms.uSteps = uSteps;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vWPos; uniform float uTime, uWind, uFrost; uniform vec4 uSteps[${NSTEPS}];\n${NOISE}\n${frag.pars}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${frag.color}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${frag.normal}`);
  };

  const terrain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  terrain.onBeforeCompile = (s) => common(s, {
    pars: `
      float ripple(vec2 p, float freq, float warpAmt){
        vec2 d = vec2(cos(uWind), sin(uWind)); float u = dot(p, d), v = dot(p, vec2(-d.y, d.x));
        float w = vn2(p * 0.9) * warpAmt + sin(v * 0.35) * warpAmt * 0.6 + vn2(p * 0.23) * warpAmt * 2.0;
        float s = (u + w) * freq; float f = 0.5 + 0.5 * sin(s);
        return pow(max(f, 0.0), 1.7);
      }
      float footH(vec2 p, out float dark){
        float h = 0.0; dark = 0.0;
        for (int i = 0; i < ${NSTEPS}; i++) {
          vec4 s = uSteps[i]; if (s.z > 1.0) continue;
          vec2 q = p - s.xy; if (dot(q, q) > 0.5) continue;
          float c = cos(s.w), sn = sin(s.w); vec2 l = vec2(q.x * c - q.y * sn, q.x * sn + q.y * c);
          float e = (l.x * l.x) / (0.11 * 0.11) + (l.y * l.y) / (0.27 * 0.27);
          float k = smoothstep(1.0, 0.45, e) * (1.0 - s.z);
          h = max(h, k); dark = max(dark, k);
        }
        return h;
      }`,
    color: `
      vec2 wp = vWPos.xz; float dist = length(vWPos - cameraPosition);
      float near = 1.0 - smoothstep(8.0, 32.0, dist);
      float rp = ripple(wp, 52.0, 0.9), rm = ripple(wp * 0.11, 6.0, 1.6);
      float grain = vn2(wp * 40.0) * 0.5 + vn2(wp * 130.0) * 0.5;
      float dk; float fh = footH(wp, dk);
      diffuseColor.rgb *= 0.9 + 0.1 * grain * near + 0.0;
      diffuseColor.rgb *= 1.0 + (rp - 0.5) * 0.05 * near + (rm - 0.5) * 0.07;
      diffuseColor.rgb *= 1.0 - dk * 0.22;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.9, 0.95, 1.05) + vec3(0.02, 0.03, 0.05), uFrost * 0.5);`,
    normal: `
      {
        float near2 = 1.0 - smoothstep(6.0, 28.0, dist);
        float h = rp * 0.006 * near2 + rm * 0.035 * (1.0 - smoothstep(30.0, 150.0, dist)) + grain * 0.0035 * (1.0 - smoothstep(4.0, 16.0, dist)) - fh * 0.045;
        normal = bumpN(-vViewPosition, normal, vec2(dFdx(h), dFdy(h)), faceDirection);
      }`,
  });

  const sand = terrain.clone(); sand.onBeforeCompile = terrain.onBeforeCompile; sand.vertexColors = true;

  const wall = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0 });
  wall.onBeforeCompile = (s) => common(s, {
    pars: "",
    color: `
      vec3 wpp = vWPos; float wd = length(vWPos - cameraPosition);
      float n1 = vn3(wpp * 2.3), n2 = vn3(wpp * 9.0), n3 = vn3(wpp * 31.0);
      float strata = 0.5 + 0.5 * sin(wpp.y * 11.0 + n1 * 5.0);
      float crack = 1.0 - smoothstep(0.0, 0.012, abs(vn3(wpp * vec3(2.6, 3.4, 2.6) + 4.0) - 0.5));
      float wh = n1 * 0.5 + n2 * 0.35 + n3 * 0.15 - crack * 0.25;
      diffuseColor.rgb *= 0.78 + 0.34 * n2 + 0.1 * (strata - 0.5) + 0.08 * (n3 - 0.5);
      diffuseColor.rgb *= 1.0 - crack * 0.18;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.9, 1.1) + vec3(0.12, 0.14, 0.17), uFrost * smoothstep(0.1, 0.9, 0.5 + 0.5 * vNormal.y) * (0.5 + 0.5 * n2));`,
    normal: `
      { float hh = wh * 0.07 * (1.0 - smoothstep(25.0, 90.0, wd)) + wh * 0.02;
        normal = bumpN(-vViewPosition, normal, vec2(dFdx(hh), dFdy(hh)), faceDirection); }`,
  });

  const props = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  props.onBeforeCompile = (s) => common(s, { pars: "", color: "diffuseColor.rgb *= 0.9 + 0.2 * vn3(vWPos * 6.0);", normal: "" });
  const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const plateTex = plateTexture();
  const plate = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0xb8402a, roughness: 0.9, side: THREE.DoubleSide });
  cloth.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat fw = max(0.0, position.x) ; transformed.y += sin(position.x * 2.6 - uTime * 4.0) * 0.1 * fw; transformed.z += sin(position.x * 2.0 - uTime * 3.1) * 0.14 * fw;");
  };

  const fogU = THREE.UniformsLib.fog;
  const water = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([fogU, { uTime, uSkyH: { value: new THREE.Color(0.8, 0.8, 0.8) }, uSkyZ: { value: new THREE.Color(0.1, 0.3, 0.6) }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) } }]),
    vertexShader: `#include <common>\n#include <fog_pars_vertex>\nvarying vec3 vW;\nvoid main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `#include <common>\n#include <fog_pars_fragment>\nuniform float uTime; uniform vec3 uSkyH, uSkyZ, uSun, uSunCol; varying vec3 vW;
      void main(){
        vec2 p = vW.xz; vec2 c = vec2(0.0);
        float t = uTime;
        vec2 g = vec2(0.0);
        vec2 k1 = vec2(1.3, 0.7), k2 = vec2(-0.9, 1.6), k3 = vec2(2.7, -2.1), k4 = vec2(-3.9, -1.2);
        g += k1 * 0.05 * cos(dot(k1, p) + t * 1.3) + k2 * 0.04 * cos(dot(k2, p) - t * 1.7) + k3 * 0.02 * cos(dot(k3, p) + t * 2.4) + k4 * 0.012 * cos(dot(k4, p) - t * 3.1);
        float r = length(p - vec2(${"0.0"}));
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 V = normalize(cameraPosition - vW);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 4.0);
        vec3 R = reflect(-V, n);
        vec3 sky = mix(uSkyH, uSkyZ, clamp(R.y, 0.0, 1.0));
        float spec = pow(max(dot(R, uSun), 0.0), 220.0) * 6.0;
        vec3 deep = vec3(0.03, 0.2, 0.19) * (0.5 + 0.8 * length(uSkyH));
        vec3 col = mix(deep, sky, clamp(fres * 0.85 + 0.04, 0.0, 1.0)) + uSunCol * spec;
        gl_FragColor = vec4(col, 1.0);
      #include <fog_fragment>
      }`,
  });

  const mirror = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: false,
    uniforms: { uTime },
    vertexShader: `varying vec2 vUv; varying float vRim; attribute float aE; varying vec3 vW; void main(){ vUv = uv; vRim = aE; vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `${NOISE}
      uniform float uTime; varying vec2 vUv; varying float vRim; varying vec3 vW;
      vec2 hash22(vec2 p){ return vec2(h21(p), h21(p + 17.3)); }
      vec3 sunset(vec2 q){
        float hz = 1.25; float t = clamp((q.y - hz) / 2.7, 0.0, 1.0);
        vec3 top = vec3(0.6, 0.36, 0.62), mid = vec3(1.0, 0.56, 0.64), low = vec3(1.04, 0.78, 0.72);
        vec3 sky = mix(low, mix(mid, top, smoothstep(0.35, 1.0, t)), smoothstep(0.0, 0.5, t));
        vec2 sp = vec2(0.25, 1.52); float d = length((q - sp) * vec2(1.0, 1.1));
        sky += vec3(1.0, 0.6, 0.55) * exp(-d * 2.6) * 0.7 + vec3(1.0, 0.92, 0.86) * smoothstep(0.26, 0.2, d) * 1.4;
        float cl = smoothstep(0.55, 0.9, vn2(vec2(q.x * 0.9 + uTime * 0.01, q.y * 6.0))) * smoothstep(1.3, 1.8, q.y) * smoothstep(3.4, 2.2, q.y);
        sky = mix(sky, vec3(1.05, 0.82, 0.88), cl * 0.45);
        float hill = 1.25 + 0.06 * sin(q.x * 3.0 + 1.0) + 0.05 * vn2(vec2(q.x * 5.0, 3.0));
        if (q.y < hz) {
          float dy = hz - q.y; vec3 lake = mix(vec3(1.0, 0.8, 0.8), vec3(0.78, 0.55, 0.7), clamp(dy / 1.3, 0.0, 1.0));
          float rp = sin(q.y * 70.0 + vn2(vec2(q.x * 3.0, uTime * 0.2)) * 5.0 + uTime * 0.7) * 0.5 + 0.5;
          float glit = exp(-pow((q.x - sp.x) / (0.12 + dy * 0.18), 2.0)) * smoothstep(0.35, 0.8, rp);
          lake += vec3(1.0, 0.9, 0.85) * glit * 0.9 * exp(-dy * 0.8);
          sky = mix(lake, vec3(0.62, 0.45, 0.6), smoothstep(hill + 0.01, hill - 0.01, q.y) * 0.0);
        }
        return sky;
      }
      void main(){
        if (!gl_FrontFacing) { gl_FragColor = vec4(vec3(0.07, 0.065, 0.06), 1.0); return; }
        vec2 p = vUv * 2.4; vec2 ip = floor(p), fp = fract(p); float f1 = 9.0, f2 = 9.0; vec2 cid = vec2(0.0);
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 o = hash22(ip + g); float d = length(g + o - fp); if (d < f1) { f2 = f1; f1 = d; cid = ip + g; } else if (d < f2) f2 = d; }
        float ch = h21(cid + 3.1);
        float rim = clamp(max(max(abs(vUv.x) - 1.3, vUv.y - 3.3), 0.0) / 0.55, 0.0, 1.0);
        if (rim > 0.2 && ch > 0.8 - rim * 0.3) discard;
        vec2 q = vUv + (hash22(cid) - 0.5) * (0.03 + rim * 0.3);
        vec3 col = sunset(q) * (0.92 + 0.1 * ch * min(1.0, rim * 2.0 + 0.2));
        float edge = f2 - f1; float line = 1.0 - smoothstep(0.0, 0.04 + rim * 0.03, edge);
        vec2 ip2 = vec2(0.1, 2.0); vec2 dv = vUv - ip2; float ang = atan(dv.y, dv.x) + vn2(vUv * 3.0) * 0.5; float rad = length(dv);
        float rays = 1.0 - smoothstep(0.0, 0.012 + 0.004 * rad, abs(fract(ang * 1.6) - 0.5) * 0.12);
        float rings = 1.0 - smoothstep(0.0, 0.012, abs(fract(rad * 1.7 + vn2(vUv * 4.0) * 0.2) - 0.5) * 0.1);
        col = mix(col, vec3(0.8, 0.72, 0.74), line * 0.55);
        col *= 1.0 - 0.45 * clamp(rays * smoothstep(1.6, 0.4, rad) + rings * 0.5, 0.0, 1.0) * (0.4 + rim);
        col += vec3(0.03) * smoothstep(0.03, 0.0, abs(sin(vUv.x * 9.0 + vUv.y * 3.0 + uTime * 0.2)) - 0.97);
        gl_FragColor = vec4(pow(max(col, vec3(0.0)), vec3(2.2)) * 0.85, 1.0);
      }`,
  });
  const mirrorBody = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 });
  return { uTime, uWind, uFrost, uSteps, terrain, sand, wall, props, leaf, glow, plate, cloth, water, mirror, mirrorBody, plateTex };
}

export function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uStars: { value: 0 }, uMoon: { value: 0 }, uTime: { value: 0 }, uStorm: { value: 0 } },
    vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = (projectionMatrix * p).xyww; }",
    fragmentShader: `${NOISE}
      uniform vec3 uZenith, uHorizon, uSun, uSunCol; uniform float uStars, uMoon, uTime, uStorm; varying vec3 vD;
      void main(){
        vec3 d = normalize(vD); float h = max(d.y, 0.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.45));
        float sd = max(dot(d, uSun), 0.0);
        float haze = exp(-h * 7.0);
        col += uSunCol * (pow(sd, 6.0) * 0.28 + pow(sd, 48.0) * 0.55) * (0.4 + haze) * (1.0 - uMoon * 0.85) * (1.0 - uStorm * 0.7);
        col += uSunCol * smoothstep(0.9993, 0.9998, sd) * 6.0 * (1.0 - uStorm * 0.9) * mix(1.0, 0.0, uMoon) + uSunCol * smoothstep(0.9988, 0.9994, sd) * 3.0 * uMoon * (1.0 - uStorm);
        vec2 cq = d.xz / (h + 0.25) * 1.8;
        float cl = smoothstep(0.55, 0.85, vn2(cq * vec2(1.0, 3.0) + vec2(uTime * 0.004, 0.0))) * 0.16 * smoothstep(0.0, 0.2, h);
        col = mix(col, uHorizon * 1.15 + uSunCol * 0.1, cl * (1.0 - uMoon));
        if (uStars > 0.01) {
          vec3 p = d * 110.0; vec3 c = floor(p); vec3 f = fract(p) - 0.5; float r = h31(c);
          vec3 o = vec3(h31(c + 1.7), h31(c + 3.1), h31(c + 5.9)) - 0.5; float st = step(0.975, r) * smoothstep(0.22, 0.0, length(f - o * 0.6));
          float tw = 0.7 + 0.3 * sin(uTime * (1.0 + r * 3.0) + r * 40.0);
          col += vec3(0.85, 0.9, 1.0) * st * tw * 1.6 * uStars * smoothstep(0.02, 0.25, d.y);
          float band = smoothstep(0.35, 0.0, abs(dot(d, normalize(vec3(0.3, 0.6, 0.7))))) * 0.05 * (0.5 + vn2(d.xz * 9.0 + d.y * 3.0));
          col += vec3(0.55, 0.65, 1.0) * band * uStars;
        }
        col = mix(col, uHorizon, uStorm);
        if (d.y < 0.0) col = uHorizon;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), mat);
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  return { mesh, mat };
}

export function createDrift(count: number, box: [number, number, number], size: number, color: THREE.ColorRepresentation) {
  const seed = new Float32Array(count * 3), spd = new Float32Array(count);
  for (let i = 0; i < count; i++) { seed[i * 3] = Math.random(); seed[i * 3 + 1] = Math.random(); seed[i * 3 + 2] = Math.random(); spd[i] = 0.6 + Math.random() * 0.8; }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 3)); g.setAttribute("aSpd", new THREE.BufferAttribute(spd, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uBox: { value: new THREE.Vector3(...box) }, uCam: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector3() }, uSize: { value: size }, uScale: { value: 600 }, uAlpha: { value: 1 }, uColor: { value: new THREE.Color(color) }, uStreak: { value: 0 } },
    vertexShader: `attribute vec3 aSeed; attribute float aSpd; uniform vec3 uBox, uCam, uDrift; uniform float uSize, uScale, uAlpha; varying float vA;
      void main(){ vec3 base = aSeed * uBox; vec3 q = mod(base + uDrift * aSpd - uCam + uBox * 0.5, uBox) - uBox * 0.5; vec3 wp = uCam + q;
        vec4 mv = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mv; float d = -mv.z; gl_PointSize = clamp(uSize * uScale / max(d, 0.1), 1.0, 9.0);
        vA = uAlpha * smoothstep(0.0, 1.5, d) * (1.0 - smoothstep(0.35, 0.5, length(q / uBox))) * (0.5 + 0.5 * aSpd); }`,
    fragmentShader: `uniform vec3 uColor; varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(c)) * vA; if (a < 0.01) discard; gl_FragColor = vec4(uColor, a); }`,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 5;
  return { pts, mat };
}

export function createStormWall() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uColor: { value: new THREE.Color(0.7, 0.45, 0.25) }, uTime: { value: 0 }, uAlpha: { value: 1 }, uMenace: { value: 0 }, uHaze: { value: new THREE.Color() }, uFar: { value: 1 } },
    vertexShader: `attribute vec3 aPos; attribute vec2 aSize; varying vec2 vP; varying float vH, vSeed, vX;
      uniform float uTime;
      void main(){
        vSeed = aSize.y; vX = aPos.x; vP = position.xy * 2.0;
        float r = aSize.x * (1.0 + 0.12 * sin(uTime * 0.7 + vSeed * 40.0));
        vec3 c = aPos + vec3(sin(uTime * 0.23 + vSeed * 17.0) * 7.0, cos(uTime * 0.31 + vSeed * 29.0) * 5.0, sin(uTime * 0.4 + vSeed * 11.0) * 8.0);
        vec4 mv = modelViewMatrix * vec4(c, 1.0); mv.xy += position.xy * r * 2.0;
        vH = (c.y + position.y * r) / 330.0;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `${NOISE}
      uniform vec3 uColor, uHaze; uniform float uTime, uAlpha, uMenace, uFar; varying vec2 vP; varying float vH, vSeed, vX;
      void main(){
        vec2 q = vP * 2.2 + vSeed * 31.0 + vec2(uTime * 0.05, -uTime * 0.11);
        float n = vn2(q) * 0.55 + vn2(q * 2.3) * 0.3 + vn2(q * 5.1) * 0.15;
        float d = length(vP) + (n - 0.5) * 0.7;
        float a = (1.0 - smoothstep(0.68, 1.0, d)) * uAlpha;
        a *= 1.0 - smoothstep(mix(850.0, 350.0, uFar), 1150.0, abs(vX + (n - 0.5) * 300.0));
        a *= 1.0 - uFar * 0.6 * smoothstep(0.35, 0.95, vH);
        if (a < 0.01) discard;
        float light = clamp(0.55 + 0.6 * vP.y + (n - 0.5) * 1.1, 0.0, 1.0);
        float low = 1.0 - smoothstep(0.0, 0.55, vH);
        vec3 col = uColor * (0.45 + 0.85 * light) * (1.0 - 0.55 * low * (0.5 + 0.5 * uMenace)) * (1.0 - 0.2 * uMenace);
        col = mix(col, uHaze, uFar * (0.68 + 0.27 * low));
        gl_FragColor = vec4(col, a * 0.97);
      }`,
  });
  const pos: number[] = [], size: number[] = [], rng = new RNG(4646);
  for (let row = 0; row < 5; row++) for (let i = 0; i < 46; i++) {
    const x = -1150 + i * 50 + rng.range(-25, 25), edge = 1 - 0.35 * (x / 1200) ** 2;
    const top = (300 - row * 58) * edge * rng.range(0.75, 1.12);
    pos.push(x, Math.max(12, top - 30), -90 + row * 30 + rng.range(-14, 14));
    size.push((row === 4 ? rng.range(28, 42) : rng.range(48, 78)), rng.range(0, 1));
  }
  for (let row = 0; row < 3; row++) for (let i = 0; i < 80; i++) {
    pos.push(-1180 + i * 30 + rng.range(-10, 10), rng.range(-6, 14) + row * 14, -50 + row * 35 + rng.range(-12, 12));
    size.push(rng.range(36, 52), rng.range(0, 1));
  }
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
  g.index = quad.index; g.setAttribute("position", quad.getAttribute("position"));
  g.setAttribute("aPos", new THREE.InstancedBufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("aSize", new THREE.InstancedBufferAttribute(new Float32Array(size), 2));
  g.instanceCount = size.length / 2;
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 4;
  return { mesh, mat };
}

export function createPost() {
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uShimmer: { value: 0 }, uHorizon: { value: 0.5 }, uHeat: { value: 0 }, uCold: { value: 0 }, uExposure: { value: 1 }, uStorm: { value: 0 }, uAspect: { value: 1 }, uFade: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `${NOISE}
      uniform sampler2D tDiffuse; uniform float uTime, uShimmer, uHorizon, uHeat, uCold, uExposure, uStorm, uAspect, uFade; varying vec2 vUv;
      vec3 aces(vec3 x){ const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0); }
      void main(){
        vec2 uv = vUv;
        float band = exp(-pow((uv.y - uHorizon) / 0.16, 2.0)) * smoothstep(0.0, 0.1, uv.y);
        uv.x += (sin(uv.y * 140.0 + uTime * 2.6) * 0.0016 + sin(uv.y * 53.0 - uTime * 1.9 + uv.x * 7.0) * 0.0014) * uShimmer * band;
        uv.y += sin(uv.x * 90.0 + uTime * 2.1) * 0.0007 * uShimmer * band;
        vec3 c = texture2D(tDiffuse, uv).rgb * uExposure;
        c = aces(c);
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0); float r = length(p);
        c *= 1.0 - smoothstep(0.5, 1.15, r) * 0.28;
        float n = vn2(vUv * vec2(uAspect, 1.0) * 60.0 + uTime * 0.2);
        c = mix(c, c * vec3(1.18, 0.9, 0.72) + vec3(0.05, 0.0, 0.0), uHeat * smoothstep(0.25, 0.9, r) * 0.8);
        float fr = smoothstep(0.35, 0.85, r * (1.0 + 0.5 * n)) * uCold;
        c = mix(c, vec3(0.78, 0.88, 0.97), fr * 0.7);
        c += (h21(vUv * 900.0 + uTime) - 0.5) * 0.015 * (1.0 + uStorm * 2.0);
        gl_FragColor = vec4(c * uFade, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return { mat, scene, cam };
}
