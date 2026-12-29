// Procedural materials (one shader, surfaces chosen by id), baked-light sampling, sign atlas.
import * as THREE from "three";
import { SIGN } from "./core";

export interface Shared {
  uTime: { value: number }; uCam: { value: THREE.Vector3 }; uTorchDir: { value: THREE.Vector3 }; uTorch: { value: number };
  uAmb: { value: number }; uFocus: { value: number }; uAtlas: { value: THREE.Texture }; atlas: THREE.CanvasTexture;
}
export function createShared(): Shared {
  const atlas = makeAtlas();
  return { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uTorchDir: { value: new THREE.Vector3(0, 0, -1) }, uTorch: { value: 0 }, uAmb: { value: 0.1 }, uFocus: { value: 0 }, uAtlas: { value: atlas }, atlas };
}

const VERT = `
attribute vec3 color; attribute vec2 aux;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vA; varying vec2 vUv;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vC = color; vA = aux; vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = `
precision highp float;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vA; varying vec2 vUv;
uniform sampler2D uLM; uniform vec3 uLMo; uniform sampler2D uAtlas;
uniform float uTime; uniform vec3 uCam; uniform vec3 uTorchDir; uniform float uTorch; uniform float uAmb; uniform float uFocus;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 lmAt(vec2 xz){ return texture2D(uLM, (xz - uLMo.xy) / uLMo.z).rgb * 2.55; }
void main(){
  int s = int(vA.x + 0.5); float prm = vA.y;
  vec3 n = normalize(vN); vec3 alb = vC; vec3 emi = vec3(0.0); float spec = 0.0; float gloss = 0.0;
  vec3 V = normalize(uCam - vW);
  float fw = length(fwidth(vW));
  float det = 1.0 - smoothstep(0.004, 0.03, fw);
  vec2 wuv = abs(n.x) > 0.5 ? vec2(vW.z, vW.y) : vec2(vW.x, vW.y);
  float ndv = max(dot(n, V), 0.0);
  float fres = pow(1.0 - ndv, 3.0);
  if (s == 0) {
    float fib = vn(vW.xz * 110.0) * 0.5 + vn(vW.xz * 290.0) * 0.5;
    alb *= 1.0 - det * 0.3 * (fib - 0.35);
    alb *= 1.0 + 0.08 * (vn(vW.xz * 1.3) - 0.5) + 0.05 * (vn(vW.xz * 7.0) - 0.5);
    gloss = 0.0;
  } else if (s == 1) {
    float st = vn(wuv * 55.0) * 0.5 + vn(wuv * 140.0) * 0.5;
    alb *= 1.0 - det * 0.05 * st;
    alb *= 1.0 - prm * 0.22 * smoothstep(0.7, 0.0, vW.y) * (0.5 + 0.5 * vn(wuv * 3.0));
    alb *= 1.0 - prm * 0.18 * smoothstep(0.6, 0.0, 2.7 - vW.y) * vn(vec2(wuv.x * 5.0, 1.0));
    float sc = vn(wuv * vec2(1.5, 0.4) + 7.0); alb *= 1.0 - 0.06 * smoothstep(0.62, 0.9, sc) * (0.4 + prm);
  } else if (s == 2) {
    vec2 p = vW.xz / 0.6, id = floor(p), f = fract(p);
    vec2 d = min(f, 1.0 - f) * 0.6; float e = min(d.x, d.y);
    float bar = 1.0 - smoothstep(0.011, 0.014 + fw, e);
    float fis = vn(vW.xz * 22.0) * 0.5 + vn(vW.xz * 61.0) * 0.5;
    vec3 tile = alb * (0.93 + 0.07 * fis);
    tile *= 1.0 - det * 0.5 * step(0.94, vn(vW.xz * 85.0)) * 0.25;
    float r1 = h21(id + 3.1);
    if (r1 < prm * 0.4) { float k = r1 / max(prm * 0.4, 0.001); tile *= mix(vec3(0.82, 0.74, 0.55), vec3(0.95, 0.92, 0.85), k); tile *= 1.0 - 0.15 * smoothstep(0.35, 0.0, length(f - 0.5) - 0.1 * k); }
    float miss = step(h21(id + 9.7), prm * 0.025);
    float sag = step(0.5, h21(id + 5.5)) * step(0.985 - prm * 0.1, h21(id + 1.3));
    tile *= 1.0 - 0.1 * sag;
    alb = mix(mix(tile, vec3(0.025, 0.026, 0.03), miss), vec3(0.9, 0.9, 0.88), bar * (1.0 - miss * 0.6));
  } else if (s == 3) { alb *= 1.0 - 0.04 * vn(wuv * 30.0); gloss = 0.25;
  } else if (s == 4) {
    float grain = vn(vec2(vW.x + vW.z, vW.y * 55.0)) * 0.5 + vn(vec2(vW.x + vW.z, vW.y * 140.0)) * 0.5;
    alb *= prm < 0.5 ? 0.9 + 0.2 * grain : prm > 2.5 ? 1.0 - 0.03 * grain : 0.95 + 0.06 * grain;
    float edge = smoothstep(0.0, 0.03, min(abs(fract((vW.x + vW.z) / 0.88) - 0.5), 0.5));
    alb *= 0.97 + 0.03 * edge; gloss = 0.15;
  } else if (s == 5) {
    float br = vn(vec2(wuv.x * 420.0, wuv.y * 4.0)); alb *= 0.9 + 0.12 * br * det + 0.05 * (1.0 - det);
    gloss = prm > 0.5 ? 0.55 : 0.35;
  } else if (s == 6) {
    float em = 1.9;
    if (prm > 0.5 && prm < 1.5) { float q = h21(vec2(floor(uTime * 14.0), floor(vW.x * 2.0 + vW.z * 3.0))); em *= 0.8 + 0.2 * step(0.22, q); em *= 1.0 - 0.5 * step(0.985, h21(vec2(floor(uTime * 3.0), 4.0 + floor(vW.x * 2.0)))); }
    float rib = 0.96 + 0.04 * sin(vW.z * 220.0) * det;
    if (prm > 1.5) { emi = vec3(0.0); alb = vec3(0.5, 0.5, 0.47) * (0.85 + 0.15 * rib); } else { emi = vC * em * rib; alb = vec3(0.0); }
  } else if (s == 7) {
    vec3 r = reflect(-V, n); float tt = (2.7 - vW.y) / max(abs(r.y), 0.08); vec3 hp = vW + r * tt;
    vec3 rl = lmAt(hp.xz); float wob = vn(wuv * 9.0);
    if (prm < 0.5) {
      float t = (abs(n.z) > 0.5 ? vW.x : vW.z);
      float br = vn(vec2(t * 7.0, vW.y * 60.0)); alb = vec3(0.012) + 0.012 * br + 0.02 * smoothstep(0.78, 0.95, vn(vec2(t * 3.0, vW.y * 11.0)));
      spec = 0.03 * fres; emi = rl * (0.012 + 0.04 * fres) * (0.5 + 0.5 * wob);
    } else {
      float crease = vn(vec2(wuv.x * 14.0 + wuv.y * 2.0, wuv.y * 3.0));
      alb = vec3(0.008, 0.01, 0.013);
      emi = rl * (0.05 + 0.5 * fres) * (0.7 + 0.5 * crease) + vec3(0.008, 0.01, 0.014) * smoothstep(0.7, 0.9, crease);
    }
  } else if (s == 8) { gloss = 0.3; alb *= 1.0 - 0.04 * vn(vW.xz * 90.0 + vW.y * 90.0);
  } else if (s == 9) { float g = vn(vec2(vW.x * 4.0 + vW.z * 4.0, vW.y * 70.0 + vW.x * 6.0)); alb *= 0.82 + 0.3 * g * (0.5 + 0.5 * vn(vW.xz * 4.0));
    if (prm > 2.5) { float seam = smoothstep(0.0, 0.01, min(abs(fract(vW.y / 0.1) - 0.5) - 0.0, 0.5)); alb *= 0.85 + 0.15 * seam; }
  } else if (s == 10) {
    vec2 p = vW.xz / 0.3, id = floor(p), f = fract(p); vec2 d = min(f, 1.0 - f) * 0.3; float e = min(d.x, d.y);
    alb *= 0.9 + 0.12 * h21(id + 4.0); alb *= 1.0 - 0.45 * (1.0 - smoothstep(0.001, 0.003 + fw, e));
    if (n.y < 0.5) { vec2 q = vec2(abs(n.x) > 0.5 ? vW.z : vW.x, vW.y) / 0.15; vec2 qf = fract(q); vec2 qd = min(qf, 1.0 - qf) * 0.15; alb = vC * (0.95 + 0.1 * h21(floor(q))) * (1.0 - 0.4 * (1.0 - smoothstep(0.0008, 0.002 + fw, min(qd.x, qd.y)))); }
    gloss = 0.6;
  } else if (s == 11) { float c = vn(vW.xz * 30.0 + vW.y * 30.0) * 0.5 + vn(vW.xz * 90.0 + vW.y * 70.0) * 0.5; alb *= 0.8 + 0.3 * c; alb *= 1.0 - 0.15 * prm * step(0.5, fract(vW.x / 0.28));
    gloss = 0.05;
  } else if (s == 12) {
    float fib = vn(vW.xz * 70.0); alb *= 0.8 - 0.04 * fib * det; gloss = 0.1 + 0.12 * fres;
  } else if (s == 13) { alb *= 0.9 + 0.2 * vn(wuv * 120.0);
  } else if (s == 14) { emi = vC * 1.2 * (0.9 + 0.1 * sin(uTime * 0.7)); alb = vec3(0.0);
  } else if (s == 15) { vec4 t = texture2D(uAtlas, vUv); alb = t.rgb; gloss = 0.2;
  } else if (s == 16) { float m = vn(vW.xz * 40.0 + vW.y * 30.0 + prm) * 0.6 + vn(vW.xz * 120.0 + vW.y * 90.0) * 0.4; alb = mix(vec3(0.12, 0.16, 0.07), vec3(0.55, 0.6, 0.35), m); alb = mix(alb, vC, 0.3);
  } else if (s == 17) { vec2 q = vW.xz * 160.0 + vW.y * 160.0; alb *= 0.9 + 0.1 * sin(q.x) * sin(q.y) * det + 0.05 * vn(q * 0.2);
  } else if (s == 18) { alb = vC * 0.5; emi = vC * (0.18 + 0.15 * fres); gloss = 0.5;
  } else if (s == 19) { gloss = 0.7; alb *= 0.97;
  } else if (s == 20) {
    float hz = abs(n.x) > 0.5 ? vW.z : vW.x;
    float stock = mod(prm, 10.0), seed = floor(prm / 10.0);
    vec2 cell = vec2(floor(hz / 0.085), floor((vW.y - 0.5) / 0.2)); vec2 cf = vec2(fract(hz / 0.085), fract((vW.y - 0.5) / 0.2));
    float has = step(h21(cell + seed * 3.1), stock * 0.1);
    float body = step(0.18, cf.x) * step(cf.x, 0.82) * step(0.12, cf.y) * step(cf.y, 0.78);
    vec3 pc = 0.5 + 0.5 * vec3(h21(cell + 1.0), h21(cell + 2.0), h21(cell + 3.0));
    vec3 bg = vec3(0.72, 0.85, 0.95) * (0.85 + 0.15 * h21(cell));
    float shelf = 1.0 - smoothstep(0.0, 0.05, cf.y);
    alb = vec3(0.0); emi = mix(bg, pc * 0.9, has * body) * (1.0 - 0.5 * shelf) * 0.85;
    emi = mix(emi, vec3(0.5, 0.56, 0.62), smoothstep(0.012, 0.05, fw));
    emi *= 0.97 + 0.03 * sin(uTime * 7.0 + seed);
  } else if (s == 21) { alb *= 1.0 - 0.03 * vn(wuv * 50.0); gloss = 0.1;
  } else if (s == 22) { alb *= 0.9 + 0.1 * vn(vW.xz * 60.0);
  }
  vec2 luv = (vW.xz - uLMo.xy) / uLMo.z;
  vec4 lm = texture2D(uLM, luv);
  vec3 L = lm.rgb * 2.55; float ao = lm.a;
  float vert = n.y > 0.6 ? 1.0 : (n.y < -0.6 ? 0.85 : 0.8 + 0.3 * smoothstep(0.0, 2.7, vW.y));
  float aoW = n.y > 0.6 || n.y < -0.6 ? ao : mix(1.0, ao, 0.4);
  vec3 col = alb * (uAmb * (0.5 + 0.5 * aoW) + L * vert * (0.45 + 0.55 * aoW)) + emi;
  vec3 R = reflect(-V, n); float tt = (2.7 - vW.y) / max(R.y, 0.1); vec2 hq = vW.xz + R.xz * tt;
  float sh = gloss * (0.05 + 0.9 * fres) * (R.y > 0.0 ? 1.0 : 0.0);
  col += lmAt(hq) * sh * 0.45 + spec * L;
  vec3 tl = vW - uCam; float dist = length(tl); vec3 dir = tl / max(dist, 0.001);
  float cone = smoothstep(0.84, 0.95, dot(dir, uTorchDir));
  col += alb * vec3(1.0, 0.94, 0.78) * cone * (2.2 / (1.0 + dist * dist * 0.18)) * uTorch * max(dot(n, -dir), 0.2);
  col = vec3(1.0) - exp(-col * 1.35);
  col = mix(col, (col - 0.5) * 1.3 + 0.5, uFocus);
  gl_FragColor = vec4(col, 1.0);
}`;

export function makeChunkMaterial(sh: Shared, tex: THREE.DataTexture, x0: number, z0: number, size: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: {
      uTime: sh.uTime, uCam: sh.uCam, uTorchDir: sh.uTorchDir, uTorch: sh.uTorch, uAmb: sh.uAmb, uFocus: sh.uFocus, uAtlas: sh.uAtlas,
      uLM: { value: tex }, uLMo: { value: new THREE.Vector3(x0, z0, size) },
    },
  });
}
export function makeLightTexture(data: Uint8Array, n: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data as never, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false;
  return t;
}

const SIGNS: Record<number, { t: string[]; bg: string; fg: string; hand?: boolean }> = {
  [SIGN.STAIRS]: { t: ["STAIRS", "↓"], bg: "#2d6a3f", fg: "#f2f2ee" }, [SIGN.EXIT]: { t: ["EXIT"], bg: "#2d6a3f", fg: "#f2f2ee" },
  [SIGN.ELEV]: { t: ["ELEVATORS"], bg: "#3a4650", fg: "#f2f2ee" }, [SIGN.REST]: { t: ["RESTROOMS"], bg: "#3a4650", fg: "#f2f2ee" },
  [SIGN.WATER]: { t: ["WATER"], bg: "#2f5f8a", fg: "#f2f2ee" }, [SIGN.BREAK]: { t: ["BREAK ROOM"], bg: "#3a4650", fg: "#f2f2ee" },
  [SIGN.COPY]: { t: ["COPY"], bg: "#3a4650", fg: "#f2f2ee" }, [SIGN.VEND]: { t: ["VENDING"], bg: "#3a4650", fg: "#f2f2ee" },
  [SIGN.B_OMEGA]: { t: ["M.E.G.", "BASE OMEGA"], bg: "#c8b48a", fg: "#1a1a1a", hand: true }, [SIGN.B_SUPPLY]: { t: ["SUPPLIES", "ask at desk"], bg: "#c8b48a", fg: "#1a1a1a", hand: true },
  [SIGN.B_CHECK]: { t: ["CHECK IN", "HERE"], bg: "#c8b48a", fg: "#1a1a1a", hand: true }, [SIGN.B_NOWIN]: { t: ["WINDOWS ARE BOARDED", "LEAVE THEM"], bg: "#d8cfa8", fg: "#8a1a12", hand: true },
  [SIGN.B_QUIET]: { t: ["QUIET PLEASE", "people sleep"], bg: "#c8b48a", fg: "#1a1a1a", hand: true }, [SIGN.B_ALMOND]: { t: ["ALMOND WATER", "2 per person"], bg: "#c8b48a", fg: "#1a1a1a", hand: true },
  [SIGN.B_SLEEP]: { t: ["SLEEPING", "AREA"], bg: "#c8b48a", fg: "#1a1a1a", hand: true }, [SIGN.B_MEDIC]: { t: ["MEDICAL", "knock first"], bg: "#c8b48a", fg: "#7a1010", hand: true },
  [SIGN.MEG_L]: { t: ["← M.E.G.", "OMEGA"], bg: "#c8b48a", fg: "#1a1a1a", hand: true }, [SIGN.MEG_R]: { t: ["M.E.G. →", "OMEGA"], bg: "#c8b48a", fg: "#1a1a1a", hand: true },
  [SIGN.MEG_CLOSE]: { t: ["nearly there", "M.E.G."], bg: "#d8cfa8", fg: "#1a1a1a", hand: true }, [SIGN.MEG_LOST]: { t: ["LOST? KNOCK.", "we have water"], bg: "#d8cfa8", fg: "#1a1a1a", hand: true },
  [SIGN.CULT1]: { t: ["ALL THINGS", "GROW"], bg: "#b9b79a", fg: "#2c3a18", hand: true }, [SIGN.CULT2]: { t: ["TEND THE", "GARDEN"], bg: "#b9b79a", fg: "#2c3a18", hand: true },
  [SIGN.TBD1]: { t: ["T.B.D."], bg: "#d9d3c0", fg: "#222", hand: true }, [SIGN.TBD2]: { t: ["TRADE ODD", "THINGS ONLY"], bg: "#d9d3c0", fg: "#222", hand: true },
  [SIGN.WARN1]: { t: ["DON'T LOOK", "AT THE LIGHT"], bg: "#d8cfa8", fg: "#8a1a12", hand: true }, [SIGN.WARN2]: { t: ["BLACKED OUT", "FOR A REASON"], bg: "#d8cfa8", fg: "#8a1a12", hand: true },
  [SIGN.MEET]: { t: ["MEETING 4"], bg: "#3a4650", fg: "#f2f2ee" }, [SIGN.STAIRB]: { t: ["STAIRS", "B"], bg: "#5a5a50", fg: "#e8e0c0" },
};
function makeAtlas(): THREE.CanvasTexture {
  const cv = document.createElement("canvas"); cv.width = 2048; cv.height = 1024;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#ccc"; g.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 64; i++) {
    const x = (i % 8) * 256, y = Math.floor(i / 8) * 128;
    let sg = SIGNS[i];
    if (i < 24) sg = { t: ["WING", String(i + 1).padStart(2, "0")], bg: "#e6e6e0", fg: "#25364f" };
    if (!sg) { g.fillStyle = "#c9c9c3"; g.fillRect(x, y, 256, 128); continue; }
    g.save(); g.translate(x, y);
    g.fillStyle = sg.bg; g.fillRect(0, 0, 256, 128);
    if (!sg.hand) { g.strokeStyle = sg.fg; g.globalAlpha = 0.5; g.lineWidth = 3; g.strokeRect(6, 6, 244, 116); g.globalAlpha = 1; }
    else { g.fillStyle = "rgba(90,70,40,0.12)"; for (let k = 0; k < 40; k++) g.fillRect(Math.random() * 256, Math.random() * 128, 30 + Math.random() * 60, 1 + Math.random() * 2); }
    g.fillStyle = sg.fg; g.textAlign = "center"; g.textBaseline = "middle";
    const n = sg.t.length;
    sg.t.forEach((line, k) => {
      const big = i < 24 && k === 1 ? 70 : sg.hand ? 40 : n === 1 ? 54 : 44;
      let size = big; g.font = (sg.hand ? "bold " : "bold ") + size + (sg.hand ? "px 'Gochi Hand',cursive" : "px Gudea,sans-serif");
      while (g.measureText(line).width > 232 && size > 12) { size -= 2; g.font = g.font.replace(/\d+px/, size + "px"); }
      const cy = 64 + (k - (n - 1) / 2) * (sg.hand ? 48 : 52);
      if (sg.hand) { g.save(); g.translate(128, cy); g.rotate((Math.sin(i * 3 + k) * 0.03)); g.fillText(line, 0, 0); g.restore(); } else g.fillText(line, 128, cy);
    });
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  return t;
}
