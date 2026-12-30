import * as THREE from "three";
import { CH, C, LM, LM_W, SURF, RNG } from "./core";

// procedural textures
function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, aniso: number): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const g = cv.getContext("2d")!;
  draw(g, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}

function wrapDraw(s: number, x: number, y: number, m: number, fn: (x: number, y: number) => void) {
  fn(x, y);
  const ox = x < m ? s : x > s - m ? -s : 0, oy = y < m ? s : y > s - m ? -s : 0;
  if (ox) fn(x + ox, y);
  if (oy) fn(x, y + oy);
  if (ox && oy) fn(x + ox, y + oy);
}

export function makeWallpaper(aniso: number) {
  return canvasTex(480, (g, s) => {
    const r = new RNG(7001);
    g.fillStyle = "rgb(206,187,92)";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 18000; i++) {
      const x = r.range(0, s), y = r.range(0, s), v = r.range(-1, 1) * 6;
      g.fillStyle = `rgba(${v > 0 ? 255 : 90},${v > 0 ? 245 : 80},${v > 0 ? 170 : 30},${Math.abs(v) / 110})`;
      g.fillRect(x, y, r.range(1, 3), r.range(1, 2));
    }
    const rows = 4, rh = s / rows;
    for (let k = 0; k < rows; k++) {
      const y = k * rh + rh * 0.18;
      for (const [w, a, col, dy0] of [[16, 0.06, "112,100,42", 0], [5, 0.085, "240,230,160", 12]] as const) {
        g.strokeStyle = `rgba(${col},${a})`;
        g.lineWidth = w;
        g.lineJoin = "round";
        for (const dy of [-s, 0, s]) {
          g.beginPath();
          g.moveTo(-10, y + dy + dy0 + rh * 0.42);
          g.lineTo(s / 2, y + dy + dy0);
          g.lineTo(s + 10, y + dy + dy0 + rh * 0.42);
          g.stroke();
        }
      }
      const cy = k * rh + rh * 0.8;
      g.fillStyle = "rgba(120,108,48,0.10)";
      g.beginPath();
      g.moveTo(s / 2, cy - 18); g.lineTo(s / 2 + 12, cy); g.lineTo(s / 2, cy + 18); g.lineTo(s / 2 - 12, cy);
      g.closePath(); g.fill();
    }
  }, aniso);
}

export function makeCarpet(aniso: number) {
  return canvasTex(512, (g, s) => {
    const r = new RNG(4242);
    g.fillStyle = "rgb(64,54,40)";
    g.fillRect(0, 0, s, s);
    const pal = ["rgb(150,132,100)", "rgb(122,106,78)", "rgb(138,120,90)", "rgb(100,86,62)", "rgb(160,143,108)", "rgb(130,113,84)"];
    const step = 4;
    for (let y = 0; y < s; y += step) {
      for (let x = 0; x < s; x += step) {
        const px = x + r.range(-1.4, 1.4) + (((y / step) & 1) ? 2 : 0), py = y + r.range(-1, 1);
        const rot = r.range(-0.5, 0.5) + (r.chance(0.5) ? 0 : Math.PI / 2);
        const rx = r.range(2.0, 3.0), ry = r.range(1.2, 1.9);
        const col = pal[Math.floor(r.next() * pal.length)];
        wrapDraw(s, px, py, 6, (qx, qy) => {
          g.fillStyle = "rgba(36,30,20,0.5)";
          g.beginPath(); g.ellipse(qx + 0.9, qy + 1.0, rx, ry, rot, 0, Math.PI * 2); g.fill();
          g.fillStyle = col;
          g.beginPath(); g.ellipse(qx, qy, rx, ry, rot, 0, Math.PI * 2); g.fill();
          g.fillStyle = "rgba(206,190,150,0.3)";
          g.beginPath(); g.ellipse(qx - 0.5, qy - 0.5, rx * 0.5, ry * 0.45, rot, 0, Math.PI * 2); g.fill();
        });
      }
    }
    for (let i = 0; i < 2500; i++) {
      const x = r.range(0, s), y = r.range(0, s);
      g.fillStyle = r.chance(0.5) ? "rgba(50,38,22,0.45)" : "rgba(190,165,115,0.25)";
      g.fillRect(x, y, r.range(1, 2), r.range(1, 3));
    }
  }, aniso);
}

export function makeCeilTile(aniso: number) {
  return canvasTex(256, (g, s) => {
    const r = new RNG(99);
    g.fillStyle = "rgb(206,199,166)";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i++) {
      const v = r.range(-1, 1);
      g.fillStyle = v > 0 ? `rgba(255,250,215,${v * 0.14})` : `rgba(80,72,40,${-v * 0.16})`;
      g.fillRect(r.range(0, s), r.range(0, s), r.range(1, 3), r.range(1, 3));
    }
    g.strokeStyle = "rgba(90,82,50,0.32)";
    for (let i = 0; i < 520; i++) {
      const x = r.range(8, s - 8), y = r.range(8, s - 8), a = r.range(0, Math.PI * 2), l = r.range(3, 11);
      g.lineWidth = r.range(0.6, 1.4);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    g.fillStyle = "rgba(60,54,32,0.55)";
    for (let i = 0; i < 700; i++) g.fillRect(r.range(6, s - 6), r.range(6, s - 6), 1.2, 1.2);
    g.fillStyle = "rgba(60,54,30,0.45)"; g.fillRect(0, 0, s, 5); g.fillRect(0, 0, 5, s); g.fillRect(0, s - 5, s, 5); g.fillRect(s - 5, 0, 5, s);
    g.fillStyle = "rgb(232,230,214)"; g.fillRect(0, 0, s, 2); g.fillRect(0, 0, 2, s); g.fillRect(0, s - 2, s, 2); g.fillRect(s - 2, 0, 2, s);
  }, aniso);
}

const VERT = `
attribute vec4 aInfo;
varying vec3 vW;
varying vec3 vN;
varying vec4 vInfo;
varying vec2 vUv;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vInfo = aInfo;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = `
precision highp float;
precision highp sampler2D;
varying vec3 vW;
varying vec3 vN;
varying vec4 vInfo;
varying vec2 vUv;
uniform sampler2D uWall;
uniform sampler2D uCarpet;
uniform sampler2D uCeil;
uniform sampler2D uLm;
uniform vec2 uLmOrg;
uniform float uTime;
uniform vec3 uPlayer;
uniform float uBlack;
uniform float uSurge;
uniform float uFogD;
uniform float uAlpha;
uniform float uRedWorld;
uniform float uTorch;
const float CHUNK = ${CH.toFixed(3)};
const float LMSIZE = ${((LM_W * C) / LM).toFixed(3)};

uint pcg(uint v){ uint s = v*747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float h11(float x){ return float(pcg(uint(int(floor(x))))) / 4294967295.0; }
float h21(vec2 p){ ivec2 q = ivec2(floor(p)); return float(pcg(uint(q.x) * 1973u ^ pcg(uint(q.y) * 9277u + 11u))) / 4294967295.0; }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<3;i++){ s += a*vnoise(p); p = p*2.03 + 17.0; a *= 0.5; } return s; }

float flick(float g, float ph, float t){
  if (g < 0.5) return 1.0;
  float tt = t * (g < 1.5 ? 1.0 : 0.71) + ph * 131.0;
  float a = sin(tt*0.9) * sin(tt*1.7 + 1.3) * sin(tt*0.37 + ph*6.0);
  float ev = smoothstep(0.26, 0.30, a);
  float st = step(0.0, sin(tt*47.0) * sin(tt*13.0 + ph));
  float drift = 0.94 + 0.06*sin(tt*0.53 + ph*9.0);
  return drift * mix(1.0, 0.2 + 0.8*st, ev);
}

vec3 tonemap(vec3 c){ return 1.0 - exp(-c * 0.95); }

void main(){
  float surf = vInfo.x;
  float zone = vInfo.y;
  float red = vInfo.z;
  vec3 N = normalize(vN);
  vec3 wp = vW;
  vec3 V = normalize(cameraPosition - wp);
  vec2 chunkId = floor(wp.xz / CHUNK);
  float ph = h21(chunkId);
  bool blackout = zone > 1.5 && zone < 2.5;
  float alpha = 1.0;

  if (surf > 3.5 && surf < 4.5) {
    float g = vInfo.y, inten = vInfo.z;
    float e = flick(g, g > 1.5 ? ph + 0.37 : ph, uTime) * inten;
    vec2 uv = vUv;
    float rim = smoothstep(0.0, 0.05, min(min(uv.x, 1.0-uv.x), min(uv.y, 1.0-uv.y)));
    float core = 0.85 + 0.15 * (1.0 - abs(uv.x-0.5)*1.4);
    vec3 lens = vec3(1.0, 1.0, 0.84) * (3.4 * e * core) * (1.0 + 0.2*uSurge);
    if (g < -0.5) lens = vec3(0.34, 0.34, 0.30);
    vec3 frame = vec3(0.55, 0.55, 0.5);
    vec3 col = mix(frame, lens, rim);
    float fd = length(cameraPosition - wp);
    col = mix(col, vec3(0.1,0.09,0.04), 1.0 - exp(-pow(uFogD*fd, 2.0)));
    col = tonemap(col);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
    return;
  }

  vec2 lmuv = (wp.xz + N.xz * 0.14 - uLmOrg) / LMSIZE;
  vec4 lm = texture2D(uLm, lmuv);
  float f1 = flick(1.0, ph, uTime), f2 = flick(2.0, ph + 0.37, uTime);
  float L = (lm.r + lm.g * f1 + lm.b * f2) * 1.7;
  L *= 1.0 + 0.1 * uSurge;
  float amb = blackout ? 0.0 : 0.11;
  vec3 tint = mix(vec3(1.0, 0.98, 0.84), vec3(0.93, 1.0, 0.82), vnoise(wp.xz * 0.045 + 3.0));
  tint = mix(tint, vec3(1.0, 0.5, 0.4), red * 0.75);
  L *= 1.0 - 0.5 * red;
  amb *= 1.0 - 0.45 * red;
  vec3 albedo = vec3(0.6);
  float sheen = 0.0;
  float lightK = 1.0;
  float aoK = 1.0;

  if (surf > 0.5 && surf < 1.5) {
    vec2 fp = wp.xz;
    float scale = zone > 0.5 && zone < 1.5 ? 1.22 : 1.0 + red * 0.85;
    vec3 c1 = texture2D(uCarpet, fp / (0.64 * scale)).rgb;
    mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
    vec3 c2 = texture2D(uCarpet, rot * fp / (0.97 * scale) + 0.37).rgb;
    vec3 carpet = mix(c1, c2, 0.42);
    carpet = (carpet - 0.3) * 1.25 + 0.3;
    carpet = mix(vec3(dot(carpet, vec3(0.33))), carpet, 0.7);
    float lv = fbm(fp * 0.21);
    carpet *= (0.8 + 0.4 * lv) * 1.15;
    float wet = smoothstep(0.5, 0.74, fbm(fp * 0.12 + 9.0));
    carpet *= 1.0 - 0.34 * wet;
    carpet = mix(carpet, carpet * vec3(0.9, 0.86, 0.8), wet);
    carpet *= mix(vec3(1.0), vec3(1.04, 1.0, 0.9), vnoise(fp * 0.05));
    if (blackout) { carpet *= 0.68; wet = 1.0; }
    float rr = smoothstep(0.1, 0.75, red);
    carpet = mix(carpet, vec3(0.34, 0.07, 0.045) * (0.55 + 0.9 * c1.g), rr);
    float fres = pow(1.0 - max(V.y, 0.0), 3.0);
    sheen = (wet * 0.22 + rr * 0.35) * fres;
    albedo = carpet;
    aoK = 1.0;
  } else if (surf > 1.5 && surf < 2.5) {
    vec2 tuv = wp.xz / 0.6;
    vec2 id = floor(tuv);
    vec3 t = textureGrad(uCeil, fract(tuv), dFdx(tuv), dFdy(tuv)).rgb;
    float th = h21(id);
    float stain = smoothstep(0.9, 1.0, th);
    t *= 0.95 + 0.07 * h21(id + 7.0);
    t = mix(t, t * vec3(0.8, 0.74, 0.55), stain * 0.8);
    t *= 0.9 + 0.12 * fbm(wp.xz * 0.35);
    albedo = t * vec3(0.86, 0.83, 0.7);
    lightK = 0.9;
  } else if (surf > 4.5 && surf < 5.5) {
    float d = vInfo.w;
    vec3 fn = normalize(cross(dFdx(wp), dFdy(wp)));
    float side = abs(fn.x) > 0.5 ? 0.68 : 0.9;
    vec2 fp = abs(fn.x) > 0.5 ? vec2(wp.x - d, wp.z) : vec2(wp.x, wp.z - d);
    vec3 c1 = texture2D(uCarpet, fp / 0.64).rgb;
    vec3 c2 = texture2D(uCarpet, mat2(0.8, -0.6, 0.6, 0.8) * fp / 0.97 + 0.37).rgb;
    vec3 carpet = (mix(c1, c2, 0.42) - 0.3) * 1.25 + 0.3;
    carpet = mix(vec3(dot(carpet, vec3(0.33))), carpet, 0.7) * (0.8 + 0.4 * fbm(wp.xz * 0.21)) * 1.15;
    float v = exp(-d * 1.3) * (1.0 - smoothstep(1.2, 2.8, d));
    vec3 col = carpet * side * v * (0.35 + L * 0.65);
    vec3 tv = (viewMatrix * vec4(vW, 1.0)).xyz;
    float beam = uTorch * smoothstep(0.88, 0.98, -normalize(tv).z) / (1.0 + 0.02 * dot(tv, tv));
    col = col * (1.0 + 2.2 * beam) + vec3(0.09, 0.085, 0.07) * beam;
    gl_FragColor = vec4(tonemap(col), 1.0);
    #include <colorspace_fragment>
    return;
  } else if (surf > 7.5 && surf < 8.5) {
    vec2 rp = wp.xz * 3.0 + vec2(uTime * 0.05, -uTime * 0.04);
    float rip = vnoise(rp) * 0.5 + vnoise(rp * 2.3 - 4.0) * 0.5;
    albedo = vec3(0.05, 0.045, 0.025);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    sheen = fres * (0.35 + rip * 0.4);
    alpha = 0.55 + 0.25 * fres;
    lightK = 1.0;
  } else {
    vec2 uvw = abs(N.x) > 0.5 ? vec2(wp.z, wp.y) : abs(N.z) > 0.5 ? vec2(wp.x, wp.y) : wp.xz;
    float y = wp.y;
    bool vertical = abs(N.y) < 0.5;
    float stripW = 0.53;
    float su = uvw.x / stripW;
    float sid = floor(su), fu = fract(su);
    vec2 tuv = vec2(fu, (uvw.y + h11(sid * 3.1) * stripW) / stripW);
    vec2 gx = dFdx(vec2(su, uvw.y / stripW)), gy = dFdy(vec2(su, uvw.y / stripW));
    vec3 pat = textureGrad(uWall, tuv, gx, gy).rgb;
    pat *= 0.965 + 0.07 * h11(sid);
    float seam = smoothstep(0.0, 0.012, fu) * smoothstep(0.0, 0.012, 1.0 - fu);
    pat *= mix(0.88, 1.0, seam);
    float big = fbm(uvw * 0.55 + sid * 0.0);
    pat *= 0.9 + 0.2 * big;
    pat = mix(pat, pat * vec3(0.93, 0.98, 0.78), smoothstep(0.45, 0.7, fbm(uvw * 0.35 + 21.0)) * 0.6);
    float streak = vnoise(vec2(uvw.x * 6.5, uvw.y * 0.55));
    pat *= 1.0 - 0.16 * smoothstep(0.66, 0.92, streak) * smoothstep(0.4, 2.6, y);
    float mildew = smoothstep(0.64, 0.82, fbm(uvw * 4.5 + 3.0)) * (1.0 - smoothstep(0.0, 0.65, y));
    pat = mix(pat, vec3(0.3, 0.31, 0.17), mildew * 0.5);
    float mold = smoothstep(0.8, 0.88, fbm(uvw * 2.2 + 11.0));
    pat = mix(pat, vec3(0.28, 0.3, 0.2), mold * 0.45);
    if (zone > 0.5 && zone < 1.5) {
      float lum = dot(pat, vec3(0.33));
      pat = mix(pat, vec3(lum) * vec3(1.07, 1.04, 0.86) + 0.07, 0.6);
    }
    if (blackout) {
      float rough = fbm(uvw * 22.0) * 0.5 + fbm(uvw * 7.0) * 0.5;
      pat = pat * (0.52 + 0.55 * rough) * vec3(0.95, 0.95, 0.85);
      pat = mix(pat, pat * 0.6, smoothstep(0.9, 0.0, y));
    }
    if (red > 0.02) {
      pat = mix(pat, pat * vec3(1.0, 0.6, 0.5), red * 0.85);
      float pm = fbm(uvw * vec2(3.2, 2.4) + 5.0);
      float thr = 1.0 - 0.8 * red;
      float peel = smoothstep(thr, thr + 0.05, pm);
      float edge = smoothstep(thr - 0.04, thr, pm) * (1.0 - peel);
      vec3 under = vec3(0.4, 0.045, 0.035) * (0.6 + 0.6 * fbm(uvw * 6.0));
      pat = mix(pat, under, peel);
      pat = mix(pat, vec3(0.88, 0.84, 0.62), edge * 0.5);
    }
    albedo = pat;

    if (surf > 2.5 && surf < 3.5) {
      float grain = vnoise(vec2(uvw.x * 38.0, uvw.y * 2.5));
      albedo = vec3(0.37, 0.3, 0.16) * (0.82 + 0.3 * grain);
    } else if (surf > 8.5 && surf < 9.5) {
      float lum = dot(pat, vec3(0.33));
      albedo = mix(pat, vec3(lum) * vec3(1.06, 1.03, 0.82), 0.7) * 0.97;
    } else if (surf > 10.5 && surf < 11.5) {
      albedo = pat * vec3(0.8, 0.78, 0.74);
    } else if (surf > 11.5) {
      float plaster = vnoise(uvw * 38.0) * 0.5 + vnoise(uvw * 7.0) * 0.5;
      albedo = vec3(0.4, 0.29, 0.17) * (0.9 + 0.2 * plaster) * (0.92 + 0.16 * big);
      albedo *= 1.0 - 0.12 * smoothstep(0.66, 0.92, streak) * smoothstep(0.4, 2.6, y);
      if (blackout) albedo *= 0.55;
    } else if (surf > 9.5) {
      albedo = vec3(0.62, 0.62, 0.57) * (0.9 + 0.1 * vnoise(wp.xz * 40.0));
      sheen = 0.2 * pow(1.0 - abs(dot(N, V)), 2.0);
    } else if (surf > 5.5 && surf < 6.5) {
      vec2 uv = vUv;
      vec3 plate = vec3(0.86, 0.83, 0.7);
      if (uv.x >= 0.0) {
        float slot = max(step(abs(uv.x - 0.3) , 0.055) * step(abs(uv.y - 0.66), 0.15), step(abs(uv.x - 0.7), 0.055) * step(abs(uv.y - 0.66), 0.15));
        float gnd = step(length((uv - vec2(0.5, 0.26)) * vec2(1.0, 1.4)), 0.09);
        plate = mix(plate, vec3(0.08, 0.07, 0.04), max(slot, gnd));
        plate *= 0.92 + 0.12 * smoothstep(0.0, 0.1, min(min(uv.x, 1.0-uv.x), min(uv.y, 1.0-uv.y)));
      }
      albedo = plate;
    } else if (surf > 6.5 && surf < 7.5) {
      float tk = floor(uTime * 9.0);
      float glitch = step(0.82, h11(tk + floor(uTime * 0.5) * 7.0));
      float band = step(0.5, fract(uvw.y * 3.1 + uTime * 0.7));
      vec2 suv = uvw; suv.x += glitch * band * 0.03 * sin(uvw.y * 40.0 + uTime * 30.0);
      float su2 = suv.x / stripW;
      vec3 p2 = textureGrad(uWall, vec2(fract(su2), (suv.y + h11(floor(su2) * 3.1) * stripW) / stripW), gx, gy).rgb;
      float pulse = 0.82 + 0.22 * sin(uTime * 11.0) * sin(uTime * 3.7) + glitch * 0.5;
      float lum = dot(p2, vec3(0.33));
      albedo = mix(p2, vec3(lum) * vec3(1.1, 1.08, 0.9) + 0.05, 0.35 * glitch) * pulse;
      L = max(L, 0.6) * (0.85 + 0.3 * sin(uTime * 17.0 + uvw.y * 2.0));
    }

    if ((surf < 0.5 || (surf > 10.5 && surf < 11.5)) && vertical) {
      float bb = 0.095;
      if (y < bb && !blackout) {
        albedo = vec3(0.8, 0.74, 0.55) * (0.9 + 0.1 * vnoise(uvw * 30.0));
        if (y > bb - 0.012) albedo *= 0.72;
      }
    }
    if (vertical) {
      aoK = (0.76 + 0.24 * smoothstep(0.0, 0.5, y)) * mix(0.88, 1.0, smoothstep(2.75, 2.2, y));
      L *= mix(0.72, 1.06, clamp(y / 2.7, 0.0, 1.0));
      lightK = abs(N.x) > 0.5 ? 0.95 : 1.0;
    } else {
      lightK = 0.85;
    }
  }

  float glow = uBlack * exp(-dot(wp - uPlayer, wp - uPlayer) / (2.0 * 2.3 * 2.3)) * 0.4;
  vec3 lit = tint * L * lightK + vec3(amb) + vec3(0.9, 0.82, 0.55) * glow;
  vec3 col = albedo * lit * aoK;
  vec3 tq = (viewMatrix * vec4(wp, 1.0)).xyz;
  float torchBeam = uTorch * smoothstep(0.86, 0.98, -normalize(tq).z) / (1.0 + 0.03 * dot(tq, tq));
  col += (albedo * 1.6 + 0.02) * vec3(1.0, 0.93, 0.78) * torchBeam;
  col += sheen * tint * (0.25 + L) * 0.5;
  float fd = length(cameraPosition - wp);
  float ff = 1.0 - exp(-pow(uFogD * fd, 2.0));
  vec3 fogCol = mix(vec3(0.115, 0.105, 0.05), vec3(0.0), uBlack);
  fogCol = mix(fogCol, vec3(0.1, 0.02, 0.015), uRedWorld);
  col = mix(col, fogCol, ff);
  col = tonemap(col);
  col += (h21(gl_FragCoord.xy + floor(uTime * 60.0) * 17.0) - 0.5) * 0.018;
  gl_FragColor = vec4(col, alpha * uAlpha);
  #include <colorspace_fragment>
}`;

export interface SharedUniforms {
  [k: string]: { value: unknown };
  uWall: { value: THREE.Texture };
  uCarpet: { value: THREE.Texture };
  uCeil: { value: THREE.Texture };
  uTime: { value: number };
  uPlayer: { value: THREE.Vector3 };
  uBlack: { value: number };
  uSurge: { value: number };
  uFogD: { value: number };
  uAlpha: { value: number };
  uRedWorld: { value: number };
  uTorch: { value: number };
}

export function createShared(maxAniso: number): SharedUniforms {
  return {
    uWall: { value: makeWallpaper(maxAniso) },
    uCarpet: { value: makeCarpet(maxAniso) },
    uCeil: { value: makeCeilTile(maxAniso) },
    uTime: { value: 0 },
    uPlayer: { value: new THREE.Vector3() },
    uBlack: { value: 0 },
    uSurge: { value: 0 },
    uFogD: { value: 0.021 },
    uAlpha: { value: 1 },
    uRedWorld: { value: 0 },
    uTorch: { value: 0 },
  };
}

export function disposeShared(s: SharedUniforms) {
  s.uWall.value.dispose();
  s.uCarpet.value.dispose();
  s.uCeil.value.dispose();
}

export function makeLightTexture(data: Uint8Array): THREE.DataTexture {
  const t = new THREE.DataTexture(data as unknown as Uint8Array<ArrayBuffer>, LM_W, LM_W, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

export function makeChunkMaterial(shared: SharedUniforms, lm: THREE.Texture, org: THREE.Vector2, transparent: boolean) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...shared, uLm: { value: lm }, uLmOrg: { value: org } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent,
    depthWrite: !transparent,
  });
  m.extensions = {} as THREE.ShaderMaterial["extensions"];
  return m;
}
export { SURF };

const PROP_VERT = `
attribute vec3 color;
varying vec3 vW;
varying vec3 vN;
varying vec3 vC;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vC = color;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const PROP_FRAG = `
varying vec3 vW;
varying vec3 vN;
varying vec3 vC;
uniform sampler2D uLm;
uniform vec2 uLmOrg;
uniform float uTime, uBlack, uSurge, uFogD, uRedWorld, uTorch;
uniform vec3 uPlayer;
const float CHUNK = ${CH.toFixed(3)};
const float LMSIZE = ${((LM_W * C) / LM).toFixed(3)};
float h21(vec2 p){ return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
float flick(float g, float ph, float t){
  float tt = t * (g < 1.5 ? 1.0 : 0.71) + ph * 131.0;
  float a = sin(tt*0.9) * sin(tt*1.7 + 1.3) * sin(tt*0.37 + ph*6.0);
  return mix(1.0, 0.2 + 0.8 * step(0.0, sin(tt*47.0) * sin(tt*13.0 + ph)), smoothstep(0.26, 0.30, a));
}
void main(){
  vec3 N = normalize(vN);
  vec4 lm = texture2D(uLm, (vW.xz - uLmOrg) / LMSIZE);
  float ph = h21(floor(vW.xz / CHUNK));
  float L = (lm.r + lm.g * flick(1.0, ph, uTime) + lm.b * flick(2.0, ph + 0.37, uTime)) * 1.7 * (1.0 + 0.1 * uSurge);
  float shade = 0.62 + 0.38 * max(N.y, 0.0) + 0.16 * abs(N.z) + 0.06 * abs(N.x);
  float ao = 0.55 + 0.45 * smoothstep(0.0, 0.45, vW.y);
  float glow = uBlack * exp(-dot(vW - uPlayer, vW - uPlayer) / 10.58) * 0.4;
  vec3 col = vC * (vec3(1.0, 0.98, 0.84) * L * shade + vec3(0.11) + glow) * ao;
  vec3 V = normalize(cameraPosition - vW);
  col += vec3(1.0, 0.92, 0.7) * pow(max(dot(reflect(-vec3(0.0, 1.0, 0.0), N), V), 0.0), 18.0) * L * 0.07;
  vec3 tq = (viewMatrix * vec4(vW, 1.0)).xyz;
  col += (vC * 1.6 + 0.01) * uTorch * smoothstep(0.86, 0.98, -normalize(tq).z) / (1.0 + 0.03 * dot(tq, tq));
  float fd = length(cameraPosition - vW);
  vec3 fogCol = mix(mix(vec3(0.115, 0.105, 0.05), vec3(0.0), uBlack), vec3(0.1, 0.02, 0.015), uRedWorld);
  col = mix(col, fogCol, 1.0 - exp(-pow(uFogD * fd, 2.0)));
  gl_FragColor = vec4(1.0 - exp(-col * 0.95), 1.0);
  #include <colorspace_fragment>
}`;

export function makePropMaterial(shared: SharedUniforms, lm: THREE.Texture, org: THREE.Vector2) {
  return new THREE.ShaderMaterial({ uniforms: { ...shared, uLm: { value: lm }, uLmOrg: { value: org } }, vertexShader: PROP_VERT, fragmentShader: PROP_FRAG });
}
