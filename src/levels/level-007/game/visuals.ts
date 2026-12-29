// @ts-nocheck (came from the old trench build, hence the short untyped names)
// Level 7: Shaders, textures, materials and post-processing.
import { DataTexture as Kx, RGBAFormat as Pi, RepeatWrapping as Fu, LinearFilter as vi, LinearMipmapLinearFilter as bs, CanvasTexture as U3, Vector4 as Je, Vector3 as $, BufferGeometry as Wn, BufferAttribute as je, Sphere as Ga, ShaderMaterial as Tn, Vector2 as De, DoubleSide as Oi, BackSide as qn, Mesh as Oe, SphereGeometry as Ia, FrontSide as Fa, Points as Qx, Scene as Zx, OrthographicCamera as Xx, Matrix4 as Be, PlaneGeometry as Yl, WebGLRenderTarget as Cs, HalfFloatType as wo, DepthTexture as Wp, UnsignedIntType as Rs } from "three";
import { L3, ys } from "./core";

const zA = (r) => r.toFixed(6),
  er = (r, t) =>
    `const float ${r}[${t.length}] = float[${t.length}](${t.map(zA).join(",")});`,
  Va = `
uniform float uTime; uniform vec3 uCam; uniform float uLow; uniform float uLevel;
uniform sampler2D tCaus;
uniform vec3 uCaveL; uniform float uXray; uniform float uTorchOn; uniform vec3 uTorchPos; uniform vec3 uTorchDir;
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+vec2(7.1,3.7); a*=.5; } return s; }
float fbm2(vec2 p){ return 0.6*vnoise(p)+0.4*vnoise(p*2.1+3.3); }

vec3 hazeColor(){ return vec3(0.80,0.865,0.885); }
vec3 concreteCeil(vec3 d){
  float e = max(d.y, 0.2);
  vec2 uv = d.xz / e * (400./26.);
  vec2 w = fwidth(uv);
  vec2 sl = floor(uv);
  float tone = 0.9 + 0.2*hash21(sl);
  vec2 fr = abs(fract(uv)-0.5);
  float joint = smoothstep(0.478,0.5,max(fr.x,fr.y)) * (1.-smoothstep(0.35,1.0,max(w.x,w.y)));
  vec2 pan = abs(fract(uv*vec2(2.,1.))-0.5);
  float seam = smoothstep(0.49,0.5,pan.x) * 0.25 * (1.-smoothstep(0.3,0.9,max(w.x,w.y)));
  float stain = fbm(uv*0.55+vec2(3.,9.));
  float streak = smoothstep(0.5,0.75,fbm(vec2(uv.x*1.7, uv.y*0.28)+11.))*0.5;
  float fineN = vnoise(uv*9.) * (1.-smoothstep(0.2,0.7,max(w.x,w.y)));
  vec3 c = vec3(0.42,0.425,0.41)*tone*(0.8+0.35*stain)*(1.-0.18*streak)*(0.93+0.1*fineN);
  c *= 1. - 0.55*joint - seam;  float near = 1.-smoothstep(0.15,0.6,max(w.x,w.y));  vec2 th = (fract(uv*vec2(4.,3.))-0.5)/vec2(4.,3.);  c *= 1. - 0.45*(1.-smoothstep(0.012,0.022,length(th)))*near;  c *= 1. - 0.35*(1.-smoothstep(0.004,0.018,abs(fbm(uv*2.3+17.)-0.5)))*step(0.55,fbm(uv*0.7+31.))*near;  vec2 bm = abs(fract(uv/3.)-0.5)*3.;  float bd = 1.5-max(bm.x,bm.y);  float fw = max(w.x,w.y)+0.01;  c *= mix(1.,0.68,1.-smoothstep(0.09,0.09+fw,bd));  c *= 1. + 0.22*(1.-smoothstep(0.0,0.03+fw,abs(bd-0.11)));
  return c;
}
vec3 skyColor(vec3 d){
  float e = d.y;
  vec3 hz = hazeColor(), zen = vec3(0.64,0.73,0.79);
  vec3 col = mix(hz, zen, pow(clamp(e,0.,1.), 0.5));
  float cl = fbm(d.xz/(abs(d.y)+0.3)*1.1 + 5.); col *= 0.94 + 0.12*cl;
  float cv = smoothstep(0.70711, 0.9397, e);
  if(cv > 0.002){
    vec3 cc = concreteCeil(d);
    cc = mix(cc, hz*0.7, 0.16*(1.-cv*0.6));
    col = mix(col, cc, cv);
  }
  if(e < 0.) col = mix(hz, hz*0.9, clamp(-e*4.,0.,1.));
  return col;
}

float daylight(float z){ return exp(-pow(max(z,0.)/85., 1.5)); }
vec3 waterTint(float z){ return mix(vec3(0.004,0.15,0.30), vec3(0.002,0.035,0.12), smoothstep(0.,170.,z)); }
vec3 inscatter(float z){ return waterTint(z)*daylight(z)*0.78; }
vec3 waterColor(float z, float dy){ return inscatter(z)*mix(0.12,1.,smoothstep(-0.75,0.35,dy))*(1.+1.2*max(dy,0.)); }
vec3 ambientUnder(float z){ return vec3(exp(-z*0.07), exp(-z*0.016), exp(-z*0.006))*daylight(z)*0.95; }
vec3 medium(vec3 c, vec3 wp){
  if(uXray > 0.5) return c;
  vec3 cam = uCam; float L = length(wp-cam); if(L < 1e-4) return c;
  float y0 = cam.y - uLevel, y1 = wp.y - uLevel, wl, zm;
  if(y0 <= 0. && y1 <= 0.){ wl = L; zm = -(y0+y1)*0.5; }
  else if(y0 > 0. && y1 > 0.){ wl = 0.; zm = 0.; }
  else { float tc = -y0/(y1-y0); wl = (y0 <= 0.) ? tc*L : (1.-tc)*L; zm = -min(y0,y1)*0.5; }
  float la = L - wl;
  vec3 T = exp(-vec3(0.17,0.062,0.040)*wl);
  c = c*T + waterColor(y0 <= 0. ? -y0 : zm, (wp.y-y0)/L)*(1.-exp(-0.042*wl));
  c = mix(c, hazeColor(), 1.-exp(-la/2600.)); if(y0 < 0.) c = mix(c, waterColor(-y0, (wp.y-y0)/L), smoothstep(32.,70.,L));
  return c;
}

float caustics(vec3 wp, vec3 n){
  float z = -wp.y; float s = exp(-z/12.) * (1.-smoothstep(24.,42.,z)) * smoothstep(0.,0.6,z);
  if(s < 0.01) return 0.;
  float c1 = texture(tCaus, wp.xz*0.105 + vec2(uTime*0.017, uTime*0.011)).r;
  float c2 = texture(tCaus, wp.xz*vec2(0.071,-0.071) + vec2(-uTime*0.013, uTime*0.019) + 0.37).r;
  float c = mix(c1*c1*1.6, c1*c2*2.6, 1.-uLow);
  return s * c * (0.3+0.7*max(n.y,0.));
}
vec3 torchLight(vec3 wp, vec3 n){
  if(uTorchOn < 0.01) return vec3(0.);
  vec3 d = uTorchPos - wp; float dist = length(d); vec3 l = d/dist;
  float cd = dot(-l, uTorchDir); float cone = smoothstep(0.74, 0.97, cd);
  float att = 1./(1.+0.0045*dist*dist)*(1.-smoothstep(28.,58.,dist));
  float lam = 0.35+0.65*max(dot(n,l),0.);
  return vec3(1.,0.94,0.8)*cone*att*lam*uTorchOn*2.3;
}
vec3 shadeRock(vec3 albedo, vec3 wp, vec3 n, float rough){
  float z = max(-wp.y, 0.); float wet = smoothstep(0.35,-0.25,wp.y);
  float hemi = 0.5+0.5*n.y;
  vec3 airL = vec3(0.30,0.36,0.46)*(0.45+0.55*hemi) + vec3(1.05,0.88,0.66)*max(dot(n, normalize(vec3(0.6,0.55,0.35))),0.);
  vec3 sea = ambientUnder(z)*(0.40+0.60*hemi);
  sea += ambientUnder(z)*caustics(wp,n)*1.7;
  vec3 lit = mix(airL, sea, wet) + torchLight(wp,n);
  vec3 toC = uCaveL - wp; float dC = length(toC);
  lit += vec3(0.08,0.42,0.85)*exp(-dC/48.)*1.9*(0.25+0.75*max(dot(n,toC/max(dC,0.01)),0.));
  if(uXray > 0.5) return vec3(0.05 + 0.5*max(dot(n, normalize(vec3(0.5,0.6,0.4))),0.) + 0.12*n.x*n.x);
  return albedo*lit;
}
`,
  r1 = `
${er(
  "WK",
  ys.map((r) => r.k),
)}
${er(
  "WW",
  ys.map((r) => r.w),
)}
${er(
  "WA",
  ys.map((r) => r.A),
)}
${er(
  "WQ",
  ys.map((r) => r.Q),
)}
${er(
  "WL",
  ys.map((r) => r.lam),
)}
${er(
  "WDX",
  ys.map((r) => r.dx),
)}
${er(
  "WDZ",
  ys.map((r) => r.dz),
)}
uniform vec4 uCove[2];
float coveK(vec2 p){ float k = 1.;
  for(int i=0;i<2;i++){ vec4 c = uCove[i]; if(c.z > 0.){ float d = length(p-c.xy); k *= 1. - c.w*(1.-smoothstep(c.z*0.45, c.z, d)); } }
  return k; }
float waveScale(vec2 p){ return (0.5 + 0.9*smoothstep(40.,330.,length(p))) * coveK(p); }
void gerst(vec2 p, float t, float camD, out vec3 disp, out vec2 slope, out float jac){
  float S = waveScale(p); disp = vec3(0.); slope = vec2(0.); float jxx=0., jzz=0., jxz=0.;
  for(int i=0;i<NWAVES;i++){
    float fade = 1.-smoothstep(3.*WL[i], 8.*WL[i], camD);
    float A = WA[i]*S*fade; float ph = WK[i]*(WDX[i]*p.x+WDZ[i]*p.y) - WW[i]*t; float c=cos(ph), s=sin(ph);
    float qa = WQ[i]*A;
    disp.x += qa*WDX[i]*c; disp.z += qa*WDZ[i]*c; disp.y += A*s;
    slope += vec2(WDX[i],WDZ[i])*WK[i]*A*c;
    float qk = WQ[i]*WK[i]*A*s;
    jxx -= qk*WDX[i]*WDX[i]; jzz -= qk*WDZ[i]*WDZ[i]; jxz -= qk*WDX[i]*WDZ[i];
  }
  jac = (1.+jxx)*(1.+jzz) - jxz*jxz;
}
`,
  Kp = `
varying vec3 vWp; varying vec3 vN; varying vec3 vCol;
void main(){
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
  #endif
  vec4 w = m * vec4(position,1.); vWp = w.xyz; vN = normalize(mat3(m)*normal); vCol = color;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  OA = `
${Va}
uniform sampler2D tRock;
varying vec3 vWp; varying vec3 vN; varying vec3 vCol;
#ifdef CAVE
uniform vec4 uCaveA; uniform vec4 uCaveB;
#endif
void main(){
  #ifdef CAVE
    vec3 q = vWp - uCaveA.xyz; vec3 ax = vec3(uCaveB.x,0.,uCaveB.y); float t = dot(q,ax); vec3 r = q - ax*t;
    if(false && length(r) < uCaveB.z - 0.05) discard;
  #endif
  vec3 n = normalize(vN);
  if(!gl_FrontFacing) n = -n;
  vec3 fn = normalize(cross(dFdx(vWp), dFdy(vWp))); if(dot(fn, uCam - vWp) < 0.) fn = -fn;
  n = normalize(mix(n, fn, 0.35));
  vec3 w = abs(n); w /= (w.x+w.y+w.z);
  float tx = texture(tRock, vWp.zy*0.13).r*w.x + texture(tRock, vWp.xz*0.13).r*w.y + texture(tRock, vWp.xy*0.13).r*w.z;
  float tf = texture(tRock, vWp.xz*0.9+vWp.y*0.3).r;
  vec3 alb = vCol * (0.55 + 0.9*tx) * (0.9+0.2*tf);
  float strata = vnoise(vec2(vWp.y*0.55 + vnoise(vWp.xz*0.05)*5., 0.5));
  float patchy = vnoise(vWp.xz*0.07 + vWp.y*0.05);
  alb *= (0.7 + 0.6*strata) * mix(vec3(1.12,0.98,0.86), vec3(0.82,0.94,1.04), patchy);
  alb = mix(alb, vec3(0.34,0.31,0.23)*(0.7+0.6*tf), smoothstep(0.55,0.85,n.y)*smoothstep(0.,-2.,vWp.y));
  alb *= 1. - 0.45*smoothstep(0.62,0.3,tx)*smoothstep(0.5,0.1,abs(n.y));
  #ifdef TAR
    alb *= 1.0;
  #endif
  vec3 c = shadeRock(alb, vWp, n, 1.);
  c = medium(c, vWp);
  gl_FragColor = vec4(c, 1.);
}`,
  Gl = Math.PI * 2;

function yo(r, t, n) {
  const a = new Float32Array(t * t);
  let o = n >>> 0;
  for (let f = 0; f < a.length; f++)
    (o = (Math.imul(o, 1664525) + 1013904223) >>> 0), (a[f] = o / 4294967296);
  const c = new Float32Array(r * r),
    u = (f) => f * f * (3 - 2 * f);
  for (let f = 0; f < r; f++)
    for (let h = 0; h < r; h++) {
      const p = (h / r) * t,
        m = (f / r) * t,
        v = Math.floor(p),
        _ = Math.floor(m),
        y = u(p - v),
        S = u(m - _),
        b = a[(_ % t) * t + (v % t)],
        M = a[(_ % t) * t + ((v + 1) % t)],
        x = a[((_ + 1) % t) * t + (v % t)],
        w = a[((_ + 1) % t) * t + ((v + 1) % t)];
      c[f * r + h] =
        (b * (1 - y) + M * y) * (1 - S) + (x * (1 - y) + w * y) * S;
    }
  return c;
}

function Qp(r, t) {
  const n = new Kx(r, t, t, Pi);
  return (
    (n.wrapS = n.wrapT = Fu),
    (n.magFilter = vi),
    (n.minFilter = bs),
    (n.generateMipmaps = !0),
    (n.anisotropy = 4),
    (n.needsUpdate = !0),
    n
  );
}

function PA(r = 256) {
  const t = new Float32Array(r * r),
    n = [
      [8, 11, 0.55],
      [16, 23, 0.3],
      [32, 37, 0.15],
    ];
  for (const [u, f, h] of n) {
    const p = yo(r, u, f);
    for (let m = 0; m < t.length; m++) t[m] += p[m] * h;
  }
  const a = yo(r, 12, 99),
    o = yo(r, 28, 5),
    c = new Uint8Array(r * r * 4);
  for (let u = 0; u < r; u++)
    for (let f = 0; f < r; f++) {
      const h = (t[u * r + ((f + 1) % r)] - t[u * r + ((f + r - 1) % r)]) * 9,
        p = (t[((u + 1) % r) * r + f] - t[((u + r - 1) % r) * r + f]) * 9,
        m = (u * r + f) * 4;
      (c[m] = Math.max(0, Math.min(255, 128 + h * 127))),
        (c[m + 1] = Math.max(0, Math.min(255, 128 + p * 127))),
        (c[m + 2] = Math.max(
          0,
          Math.min(255, (a[u * r + f] * 0.65 + o[u * r + f] * 0.35) * 255),
        )),
        (c[m + 3] = 255);
    }
  return Qp(c, r);
}

function BA(r = 128) {
  const t = new Uint8Array(r * r * 4),
    n = new Float32Array(r * r);
  let a = 0;
  for (let o = 0; o < r; o++)
    for (let c = 0; c < r; c++) {
      const u = (((c / r) * Gl) % Gl) - 250,
        f = (((o / r) * Gl) % Gl) - 250;
      let h = u,
        p = f,
        m = 1;
      const v = 1.7,
        _ = 0.005;
      for (let S = 0; S < 5; S++) {
        const b = v * (1 - 3.5 / (S + 1)),
          M = u + (Math.cos(b - h) + Math.sin(b + p)),
          x = f + (Math.sin(b - p) + Math.cos(b + h));
        (h = M),
          (p = x),
          (m +=
            1 /
            Math.hypot(u / (Math.sin(h + b) / _), f / (Math.cos(p + b) / _)));
      }
      (m /= 5), (m = 1.17 - Math.pow(m, 1.4));
      const y = Math.pow(Math.abs(m), 8);
      (n[o * r + c] = y), (a = Math.max(a, y));
    }
  for (let o = 0; o < r * r; o++) {
    const c = Math.min(255, (n[o] / (a * 0.55 || 1)) * 255);
    (t[o * 4] = c),
      (t[o * 4 + 1] = c),
      (t[o * 4 + 2] = c),
      (t[o * 4 + 3] = 255);
  }
  return Qp(t, r);
}

function IA(r = 256) {
  const t = yo(r, 8, 3),
    n = yo(r, 24, 8),
    a = yo(r, 64, 13),
    o = new Uint8Array(r * r * 4);
  for (let c = 0; c < r * r; c++) {
    const u = Math.max(0, Math.min(1, t[c] * 0.45 + n[c] * 0.35 + a[c] * 0.2));
    (o[c * 4] = o[c * 4 + 1] = o[c * 4 + 2] = u * 255), (o[c * 4 + 3] = 255);
  }
  return Qp(o, r);
}

export function FA() {
  const r = document.createElement("canvas");
  (r.width = 512), (r.height = 256);
  const t = r.getContext("2d");
  t.clearRect(0, 0, 512, 256),
    (t.strokeStyle = "rgba(235,235,225,0.9)"),
    (t.lineWidth = 3),
    (t.lineCap = "round");
  for (let a = 0; a < 4; a++)
    for (let o = 0; o < 4; o++)
      t.beginPath(),
        t.moveTo(30 + a * 40 + o * 7, 30 + (o % 2) * 3),
        t.lineTo(28 + a * 40 + o * 7, 90),
        t.stroke();
  for (let a = 0; a < 4; a++)
    t.beginPath(),
      t.moveTo(24 + a * 40, 88),
      t.lineTo(32 + a * 40 + 18, 34),
      t.stroke();
  (t.font = "bold 42px monospace"),
    (t.fillStyle = "rgba(235,235,225,0.92)"),
    t.save(),
    t.rotate(-0.03),
    t.fillText("WEST. DEEP.", 190, 80),
    t.fillText("FOLLOW PIPE", 190, 130),
    t.restore(),
    (t.font = "bold 30px monospace"),
    t.fillText("DON'T LOOK DOWN", 40, 200),
    (t.lineWidth = 2);
  for (let a = 0; a < 60; a++) {
    t.beginPath();
    const o = Math.random() * 512,
      c = Math.random() * 256;
    t.moveTo(o, c),
      t.lineTo(o + (Math.random() - 0.5) * 30, c + (Math.random() - 0.5) * 12),
      t.stroke();
  }
  const n = new U3(r);
  return (n.anisotropy = 4), n;
}

export function HA() {
  const r = () => new Je();
  return {
    uTime: { value: 0 },
    uCam: { value: new $() },
    uLow: { value: 0 },
    tCaus: { value: BA() },
    tRock: { value: IA() },
    tNorm: { value: PA() },
    uXray: { value: 0 },
    uCaveL: { value: new $(0, 9999, 0) },
    uTorchOn: { value: 0 },
    uTorchPos: { value: new $() },
    uTorchDir: { value: new $(0, 0, -1) },
    uCove: { value: [r(), r()] },
    uIsl: { value: Array.from({ length: 7 }, r) },
    uShore: { value: new Array(112).fill(0) },
    uFoam: { value: Array.from({ length: 32 }, r) },
    uFoamN: { value: 0 },
    uUnderW: { value: 0 },
    uLevel: { value: 0 },
  };
}

export function gx(r) {
  const t = r ? 96 : 176,
    n = r ? 1.09 : 1.052,
    a = 0.4,
    o = [];
  for (let m = a; m < 4800; m *= n) o.push(m);
  const c = 1 + o.length * t,
    u = new Float32Array(c * 3),
    f = [];
  let h = 3;
  for (let m = 0; m < o.length; m++)
    for (let v = 0; v < t; v++) {
      const _ = (v / t) * Gl + (m & 1) * 0;
      (u[h++] = Math.cos(_) * o[m]),
        (u[h++] = 0),
        (u[h++] = Math.sin(_) * o[m]);
    }
  for (let m = 0; m < t; m++) f.push(0, 1 + ((m + 1) % t), 1 + m);
  for (let m = 0; m < o.length - 1; m++)
    for (let v = 0; v < t; v++) {
      const _ = 1 + m * t + v,
        y = 1 + m * t + ((v + 1) % t),
        S = _ + t,
        b = y + t;
      f.push(_, y, S, y, b, S);
    }
  const p = new Wn();
  return (
    p.setAttribute("position", new je(u, 3)),
    p.setIndex(f),
    (p.boundingSphere = new Ga(new $(), 1e9)),
    p
  );
}

const GA = `
uniform float uTime; uniform vec2 uCenter;
${r1}
varying vec3 vWorld; varying float vJac; varying float vCD;
void main(){
  vec2 p0 = position.xz + uCenter; float camD = length(position.xz);
  vec3 d; vec2 sl; float jac; gerst(p0, uTime, camD, d, sl, jac);
  vec3 wp = vec3(p0.x + d.x, d.y, p0.y + d.z);
  vWorld = wp; vJac = jac; vCD = camD;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
}`,
  VA = `
${Va}
${r1}
uniform float uUnderW; uniform sampler2D tNorm; uniform vec4 uIsl[7]; uniform float uShore[112]; uniform vec4 uFoam[32]; uniform int uFoamN;
varying vec3 vWorld; varying float vJac; varying float vCD;
float shoreSd(vec2 p, out float shallow){
  float sd = 1e5; shallow = 0.;
  for(int i=0;i<7;i++){
    vec4 I = uIsl[i]; float d = length(p-I.xy); if(d > I.z + 90.) continue;
    float a = atan(p.y-I.y, p.x-I.x); float t = fract(a/6.283185+1.)*16.; int i0 = int(floor(t))&15; int i1 = (i0+1)&15;
    float R = mix(uShore[i*16+i0], uShore[i*16+i1], fract(t));
    sd = min(sd, d-R);
    shallow = max(shallow, I.w > 0. ? 1.-smoothstep(I.w*0.9, I.w+6., d) : 1.-smoothstep(R, R+26., d));
  }
  return sd;
}
void main(){
  vec3 toCam = uCam - vWorld; float camD = length(toCam); vec3 V = toCam/camD;
  vec3 disp; vec2 sl; float jac; gerst(vWorld.xz, uTime, camD, disp, sl, jac);
  vec3 N = normalize(vec3(-sl.x, 1., -sl.y));
  vec2 q = vWorld.xz;
  vec2 t1 = texture(tNorm, q*0.19 + vec2(uTime*0.021, uTime*0.014)).rg*2.-1.;
  vec2 t2 = texture(tNorm, mat2(0.8,0.6,-0.6,0.8)*q*0.057 + vec2(-uTime*0.012, uTime*0.017)+0.5).rg*2.-1.;
  vec2 t3 = (uLow > 0.5) ? vec2(0.) : texture(tNorm, q*0.61 + vec2(uTime*0.05, -uTime*0.03)).rg*2.-1.;
  float fineAmt = 0.34*(1.-smoothstep(40.,500.,camD));
  N = normalize(N + vec3(t1.x + t2.x*0.8 + t3.x*0.35, 0., t1.y + t2.y*0.8 + t3.y*0.35)*fineAmt);
  float shallow; float sd = shoreSd(vWorld.xz, shallow);
  float depthUp = max(uCam.y - vWorld.y, 0.);
  bool below = uUnderW > 0.5;
  float amt = smoothstep(0.62, 0.22, vJac)*0.95;
  float wash = 0.5+0.5*sin(uTime*0.85 + sd*0.45 + texture(tNorm, q*0.05).b*8.);
  amt += (smoothstep(-1.5,0.5,sd) * (1.-smoothstep(0.3, 6., sd))) * (0.2+0.45*wash);
  if(camD < 90.) for(int i=0;i<32;i++){ if(i>=uFoamN) break; vec4 f = uFoam[i]; float d = length(q-f.xy)/f.z; if(d<1.) amt += f.w*(1.-smoothstep(0.2,1.,d)); }
  float n1 = texture(tNorm, q*0.31 + vec2(uTime*0.02,-uTime*0.015)).b, n2 = texture(tNorm, q*0.83 - vec2(uTime*0.03, uTime*0.02)).b;
  float fn = n1*0.58 + n2*0.42; float fl = clamp(amt,0.,1.3);
  float foam = smoothstep(1.0-fl*0.5, 1.0-fl*0.5+0.12, fn+0.12) * smoothstep(0.02,0.25,fl);
  vec3 col; float alpha = 1.;
  if(!below){
    float cv = max(dot(N,V),0.); float F = 0.02 + 0.98*pow(1.-cv, 5.);
    vec3 R = reflect(-V,N); R.y = abs(R.y);
    vec3 sky = skyColor(normalize(R));
    vec3 deep = vec3(0.012,0.105,0.150), turq = vec3(0.06,0.46,0.50);
    vec3 body = mix(deep, turq, shallow*0.85);
    float crest = clamp(vWorld.y*1.4/(0.55+0.5*waveScale(vWorld.xz)) + 0.25, 0., 1.);
    body += (vec3(0.05,0.30,0.30)*crest*(1.-abs(N.y))*2.2*(0.5+0.5*(1.-F)) + vec3(0.03,0.16,0.17)*crest*0.5)*(1.-smoothstep(80.,700.,camD));
    col = mix(body, sky, F);
    col = mix(col, vec3(0.88,0.94,0.95)*(0.82+0.2*N.y), foam*0.92);
    col = mix(col, hazeColor(), 1.-exp(-camD/2400.));
  } else {
    vec3 I = -V; vec3 n = -N; float cosI = max(dot(-I, n), 0.);
    vec3 T = refract(I, n, 1.33);
    float zc = max(-uCam.y, 0.);
    vec3 mirror = inscatter(zc+3.)*1.15 + ambientUnder(zc+6.)*0.12;
    float cosT = dot(T,T) > 0.0001 ? clamp(dot(normalize(T), -n), 0., 1.) : 0.;
    float F = dot(T,T) > 0.0001 ? 0.02 + 0.98*pow(1.-cosT, 5.) : 1.;
    vec3 sky = dot(T,T) > 0.0001 ? skyColor(normalize(T)) : vec3(0.);
    float rim = exp(-pow((cosT-0.1)/0.09, 2.))*0.35*(0.6+0.4*sin(uTime*1.7+q.x*0.7+q.y*0.5));
    col = mix(sky*1.05, mirror, F) + vec3(0.35,0.7,0.78)*rim*daylight(zc);
    col = mix(col, vec3(0.8,0.9,0.92)*daylight(zc), foam*0.6);
    col = medium(col, vec3(vWorld.x, min(vWorld.y, uLevel), vWorld.z));
  }
  gl_FragColor = vec4(col, alpha);
}`;

export function vx(r, t) {
  return new Tn({
    uniforms: { ...r, uCenter: { value: new De() } },
    vertexShader: GA,
    fragmentShader: VA,
    defines: { NWAVES: t ? 4 : L3 },
    transparent: !0,
    side: Oi,
    depthWrite: !0,
  });
}

const kA =
    "varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }",
  XA = `
${Va}
uniform float uUnder; varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  vec3 c;
  if(uUnder > 0.5){ float z = max(-uCam.y,0.); c = waterColor(z, d.y); }
  else c = skyColor(d);
  gl_FragColor = vec4(c, 1.);
}`;

export function qA(r) {
  const t = new Tn({
      uniforms: { ...r, uUnder: { value: 0 } },
      vertexShader: kA,
      fragmentShader: XA,
      side: qn,
      depthWrite: !1,
      depthTest: !1,
    }),
    n = new Oe(new Ia(1e3, 32, 16), t);
  return (n.frustumCulled = !1), (n.renderOrder = -10), { mesh: n, mat: t };
}

export function Fd(r, t = {}) {
  const n = {};
  return (
    t.cave && (n.CAVE = 1),
    new Tn({
      uniforms: {
        ...r,
        uCaveA: { value: new Je() },
        uCaveB: { value: new Je() },
      },
      vertexShader: Kp,
      fragmentShader: OA,
      defines: n,
      vertexColors: !0,
      side: t.double ? Oi : Fa,
    })
  );
}

export function WA(r) {
  return new Tn({
    uniforms: { ...r },
    side: Oi,
    vertexShader: Kp,
    fragmentShader: `${Va}
varying vec3 vWp; varying vec3 vN; varying vec3 vCol;
void main(){ float p = 0.85+0.15*sin(uTime*1.3); vec3 c = vCol*p*1.1; c = medium(c, vWp); gl_FragColor = vec4(c,1.); }`,
    vertexColors: !0,
  });
}

const YA = `varying vec3 vL; varying vec3 vNl; varying vec3 vCol; varying vec3 vWp;
void main(){ vL = position; vNl = normal; vCol = color; vec4 w = modelMatrix*vec4(position,1.); vWp = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  jA = `
${Va}
uniform sampler2D tDecal; uniform float uDoorI;
varying vec3 vL; varying vec3 vNl; varying vec3 vCol; varying vec3 vWp;
float aoRoom(vec3 P, vec3 N){
  vec3 a = abs(N); float d = 9.;
  if(a.x < 0.5) d = min(d, min(P.x, 4.-P.x));
  if(a.y < 0.5) d = min(d, min(P.y, 2.8-P.y));
  if(a.z < 0.5) d = min(d, min(P.z, 5.-P.z));
  return 0.62 + 0.38*smoothstep(0.0, 0.7, d);
}
void main(){
  vec3 P = vL; vec3 N = normalize(vNl);
  vec3 alb = vCol; float spec = 0.04; float rough = 0.7; float alpha = 1.; vec3 emis = vec3(0.);
  #if KIND == 0
    float n = fbm(P.xz*2.1 + P.y*1.7); float stain = smoothstep(0.55,0.8,fbm(P.xy*1.4+P.zz*0.9));
    alb *= 0.78 + 0.4*n; alb *= 1. - 0.35*stain*(1.-smoothstep(0.,1.6,P.y)*0.6);
    alb *= 0.7 + 0.3*smoothstep(0.,0.5,P.y);
  #elif KIND == 1
    float wv = vnoise(P.xz*55.)*0.6 + vnoise(P.xz*9.)*0.4; alb *= 0.72 + 0.5*wv;
    float pd = length((P.xz - vec2(2.0,3.2))/vec2(1.7,1.5)); float wet = 1.-smoothstep(0.75,1.35,pd); alb *= 1.-0.45*wet; spec = 0.08+0.35*wet; rough = 0.5;
  #elif KIND == 2
    float gr = sin((P.y+P.x*0.3)*55. + fbm(P.zy*6.)*7.)*0.5+0.5; alb *= 0.72 + 0.4*gr; spec = 0.12;
  #elif KIND == 3
    spec = 0.5; rough = 0.3;
  #elif KIND == 4
    emis = vec3(1.,1.,0.9)*2.3;
  #elif KIND == 7
    alb *= 0.8 + 0.3*vnoise(P.yz*80.); if(abs(fract(P.y*26.)-0.5) > 0.44) alb *= 1.35;
  #endif
  vec3 V;
  vec3 Vw = normalize(uCam - vWp);
  V = vec3(-Vw.z, Vw.x, -Vw.y);
  float fl = 1. - 0.55*step(0.988, vnoise(vec2(uTime*6.,3.)));
  vec3 lampP = vec3(2.0, 2.72, 2.5); vec3 Ld = lampP - P; float d1 = length(Ld); vec3 l1 = Ld/d1;
  float att1 = 1./(1.+0.16*d1*d1);
  vec3 doorP = vec3(2.0, 1.0, 5.5); vec3 Dd = doorP - P; float d2 = length(Dd); vec3 l2 = Dd/d2;
  float att2 = 1./(1.+0.12*d2*d2); float dflick = 0.92+0.08*sin(uTime*1.3+P.x*2.)*sin(uTime*0.7+P.y);
  vec3 lamp = vec3(0.93,1.0,0.92)*2.2*att1*(max(dot(N,l1),0.)*0.8+0.2)*fl;
  vec3 door = vec3(0.74,0.9,1.0)*uDoorI*att2*(max(dot(N,l2),0.)*0.7+0.3)*dflick;
  vec3 amb = vec3(0.15,0.16,0.16)*aoRoom(P,N);
  vec3 H1 = normalize(l1+V); float s1 = pow(max(dot(N,H1),0.), mix(60.,12.,rough))*spec*3.*fl*att1*3.;
  vec3 H2 = normalize(l2+V); float s2 = pow(max(dot(N,H2),0.), mix(60.,12.,rough))*spec*2.*att2*uDoorI*1.5;
  vec3 c = alb*(lamp + door + amb)*aoRoom(P,N)*0.9 + vec3(0.9,1.,0.9)*s1 + vec3(0.7,0.9,1.)*s2 + emis;
  #if KIND == 5
    vec2 rp = P.xz*5.; float t = uTime;
    vec2 g = vec2(vnoise(rp+vec2(t*0.4,0.))-vnoise(rp+vec2(2.,t*0.3)+7.), vnoise(rp*1.3+vec2(0.,t*0.5)+3.)-vnoise(rp*1.3-vec2(t*0.3,0.)+9.))*0.5;
    float ring = sin(length(P.xz-vec2(1.9,3.4))*22. - t*2.4)*exp(-length(P.xz-vec2(1.9,3.4))*0.9)*0.12;
    vec3 Nw = normalize(vec3(g.x+ring*0.6, 1., g.y+ring*0.6)); vec3 R = reflect(-V, Nw);
    float F = 0.04 + 0.96*pow(1.-max(dot(Nw,V),0.),5.);
    vec3 refl = vec3(0.04,0.05,0.05) + vec3(1.,1.,0.9)*pow(max(dot(R, normalize(lampP-P)),0.), 90.)*6.*fl + vec3(0.5,0.72,0.8)*pow(max(dot(R, normalize(doorP-P)),0.), 8.)*uDoorI*0.45;
    c = refl*(0.6+F) + vec3(0.02,0.03,0.03); alpha = 0.55 + 0.4*F;
  #elif KIND == 6
    vec2 uv = vec2((P.z-1.0)/1.6, (P.y-0.9)/0.8); vec4 dt = texture(tDecal, vec2(uv.x, 1.-uv.y)); alb = dt.rgb; alpha = dt.a*0.95;
    c = dt.rgb*(lamp+door+amb)*0.9;
  #endif
  c = medium(c, vWp);
  gl_FragColor = vec4(c, alpha);
}`;

export function ZA(r, t, n) {
  const a = new Tn({
    uniforms: { ...r, tDecal: { value: n ?? null }, uDoorI: { value: 1.1 } },
    vertexShader: YA,
    fragmentShader: jA,
    vertexColors: !0,
    defines: { KIND: t },
    transparent: t === 5 || t === 6,
    depthWrite: !(t === 5 || t === 6),
  });
  return (
    (t === 5 || t === 6) &&
      ((a.polygonOffset = !0),
      (a.polygonOffsetFactor = -2),
      (a.polygonOffsetUnits = -2)),
    a
  );
}

const KA = `
${Va}
varying vec3 vWp; varying vec3 vN; varying vec3 vCol;
void main(){
  vec3 n = normalize(vN); vec3 p = vWp;
  vec2 uv = (abs(n.x) > 0.5) ? p.zy : (abs(n.z) > 0.5 ? p.xy : p.xz);
  float pan = smoothstep(0.012,0.0, abs(fract(uv.x/2.4+0.5)-0.5)*2.4) + smoothstep(0.012,0.0, abs(fract(uv.y/1.2+0.5)-0.5)*1.2);
  float tie = smoothstep(0.05,0.02, length(fract(uv/vec2(1.2,0.6)+0.5)-0.5)*0.9);
  float stain = fbm(uv*0.9) ; float streak = smoothstep(0.45,0.8,fbm(vec2(uv.x*2.2, uv.y*0.25)));
  vec3 alb = vCol*(0.7+0.5*stain)*(1.-0.35*streak)*(1.-0.4*pan)*(1.-0.5*tie);
  vec3 c = shadeRock(alb, p, n, 1.);
  float wl = smoothstep(14., 4.5, p.y)*(0.35+0.65*max(-n.y,0.)+0.3*(1.-abs(n.y)));
  vec3 ccol = vec3(0.12,0.4,0.42)*wl*(0.4 + 1.8*texture(tCaus, p.xz*0.14 + p.y*0.05 + vec2(uTime*0.03, uTime*0.02)).r);
  c += alb*ccol*1.2;
  vec3 sky = skyColor(normalize(p - uCam)); float k = smoothstep(7., 46., p.y);
  c = mix(c, sky, k);
  c = medium(c, p);
  gl_FragColor = vec4(c, 1.);
}`;

export function QA(r) {
  return new Tn({
    uniforms: { ...r },
    vertexShader: Kp,
    fragmentShader: KA,
    vertexColors: !0,
  });
}

const JA = `
uniform float uTime; uniform vec3 uCam; uniform float uRange; uniform float uSize; uniform float uAmt; uniform float uScale;
attribute vec3 aSeed; varying vec3 vWp; varying float vA;
void main(){
  vec3 d = mod(aSeed*uRange + vec3(0., uTime*0.05, 0.) + vec3(sin(uTime*0.1+aSeed.x*20.)*0.4, 0., cos(uTime*0.12+aSeed.z*20.)*0.4) - uCam + uRange*0.5, uRange) - uRange*0.5;
  vec3 wp = uCam + d; vWp = wp; float dist = length(d);
  vA = uAmt * (1.-smoothstep(uRange*0.30, uRange*0.5, dist)) * step(wp.y, -0.3);
  vec4 mv = viewMatrix*vec4(wp,1.); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(uSize*uScale/(-mv.z), 1., 6.);
}`,
  $A = `
${Va}
varying vec3 vWp; varying float vA;
void main(){ float r = length(gl_PointCoord-.5); if(r>.5) discard; float z = max(-vWp.y,0.);
  vec3 c = ambientUnder(z)*0.9 + torchLight(vWp, vec3(0.,1.,0.))*0.9; c = medium(c, vWp);
  gl_FragColor = vec4(c, vA*(1.-r*2.)*0.8); }`;

export function tw(r, t) {
  const n = new Wn(),
    a = new Float32Array(t * 3);
  for (let u = 0; u < a.length; u++) a[u] = Math.random();
  n.setAttribute("aSeed", new je(a, 3)),
    n.setAttribute("position", new je(new Float32Array(t * 3), 3)),
    (n.boundingSphere = new Ga(new $(), 1e9));
  const o = new Tn({
      uniforms: {
        ...r,
        uRange: { value: 36 },
        uSize: { value: 5 },
        uAmt: { value: 0 },
        uScale: { value: 700 },
      },
      vertexShader: JA,
      fragmentShader: $A,
      transparent: !0,
      depthWrite: !1,
    }),
    c = new Qx(n, o);
  return (c.frustumCulled = !1), (c.renderOrder = 5), { points: c, mat: o };
}

const ew = `
uniform float uScale; attribute float aSize; attribute float aAlpha; attribute float aKind; varying float vA; varying float vK; varying vec3 vWp;
void main(){ vA = aAlpha; vK = aKind; vWp = (modelMatrix*vec4(position,1.)).xyz; vec4 mv = viewMatrix*vec4(vWp,1.); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(aSize*uScale/(-mv.z), 1., aKind < 0.5 ? 40. : 12.); }`,
  nw = `
${Va}
varying float vA; varying float vK; varying vec3 vWp;
void main(){ float r = length(gl_PointCoord-.5)*2.; if(r>1.) discard;
  float a = vK < 0.5 ? (1.-r*r) : smoothstep(1.,.75,r)*(0.25+0.75*smoothstep(.45,.95,r));
  vec3 c = vK < 0.5 ? vec3(0.93,0.97,0.98)*0.95 : (vec3(0.7,0.9,1.0)*(0.3+0.7*daylight(max(-vWp.y,0.))) + torchLight(vWp, vec3(0.,1.,0.))*0.4);
  c = medium(c, vWp); gl_FragColor = vec4(c, a*vA); }`;

export function iw(r, t) {
  const n = new Wn(),
    a = new Float32Array(t * 3),
    o = new Float32Array(t),
    c = new Float32Array(t),
    u = new Float32Array(t);
  n.setAttribute("position", new je(a, 3)),
    n.setAttribute("aSize", new je(o, 1)),
    n.setAttribute("aAlpha", new je(c, 1)),
    n.setAttribute("aKind", new je(u, 1)),
    (n.boundingSphere = new Ga(new $(), 1e9));
  const f = new Tn({
      uniforms: { ...r, uScale: { value: 700 } },
      vertexShader: ew,
      fragmentShader: nw,
      transparent: !0,
      depthWrite: !1,
    }),
    h = new Qx(n, f);
  return (
    (h.frustumCulled = !1),
    (h.renderOrder = 6),
    { points: h, mat: f, pos: a, size: o, al: c, kind: u }
  );
}

const aw =
    "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
  sw = `
${Va}
uniform sampler2D tColor; uniform sampler2D tDepth; uniform mat4 uInvVP; uniform float uExposure; uniform float uShafts; uniform float uWaterH; uniform float uDrops; uniform float uAspect;
uniform float uCold; uniform float uFlash; uniform float uDark;
varying vec2 vUv;
vec3 worldAt(vec2 uv, float z){ vec4 w = uInvVP*vec4(uv*2.-1., z*2.-1., 1.); return w.xyz/w.w; }
void main(){
  vec2 uv = vUv;
  vec3 farP = worldAt(uv, 1.); vec3 rd = normalize(farP - uCam);
  float wl = uWaterH - (uCam.y + rd.y*0.14); float near = 1.-smoothstep(0.1,0.35,abs(uCam.y-uWaterH));
  float line = near * exp(-abs(wl)*70.);
  vec2 off = vec2(0.,1.)*line*0.012;
  float drops = 0.; vec2 dOff = vec2(0.);
  if(uDrops > 0.01){
    vec2 g = vec2(uv.x*uAspect, uv.y)*7.; g.y += uTime*0.05*(hash21(floor(g))+0.2); vec2 id = floor(g), f = fract(g)-0.5;
    float h = hash21(id), live = step(h, uDrops); vec2 c = (vec2(hash21(id+3.1), hash21(id+7.7))-0.5)*0.3; float r = 0.08 + 0.19*hash21(id+1.3);
    float d = length(f-c)/r; float m = (1.-smoothstep(0.7,1.,d))*live; dOff = (f-c)*m*0.18; drops = m;
  }
  vec4 col = texture(tColor, uv + off + dOff*vec2(1./uAspect,1.));
  vec3 c = col.rgb;
  float depth = texture(tDepth, uv).r; float dist = depth > 0.99999 ? 140. : length(worldAt(uv, depth) - uCam);
  float t0 = 0., tEnd = 0.;
  if(uCam.y <= 0.){ tEnd = dist; if(rd.y > 0.) tEnd = min(dist, -uCam.y/rd.y); }
  else if(rd.y < 0.){ t0 = uCam.y/-rd.y; tEnd = dist; }
  tEnd = min(tEnd, t0 + 110.);
  vec3 add = vec3(0.);
  if(tEnd > t0 + 0.01 && uShafts > 0.5){
    int N = uLow > 0.5 ? 6 : 12; float stp = (tEnd - t0)/float(N); float jit = hash21(gl_FragCoord.xy + uTime);
    for(int i=0;i<12;i++){
      if(i>=N) break; float t = t0 + (float(i)+jit)*stp; vec3 q = uCam + rd*t; float z = max(-q.y,0.);
      if(uShafts > 0.5){
        float cols = vnoise(q.xz*0.075 + vec2(uTime*0.035, -uTime*0.02) + q.y*0.012) * 0.65 + vnoise(q.xz*0.21 + vec2(-uTime*0.05, uTime*0.03) + q.y*0.03)*0.35;
        float sh = smoothstep(0.52, 0.92, cols) * exp(-z/48.) * daylight(z) * smoothstep(0.,3.,z);
        add += vec3(0.30,0.62,0.70) * sh * stp * 0.030 * (0.25+0.75*smoothstep(-0.7,0.4,rd.y));
      }
    }
  }
  c += add;
  float under = smoothstep(0.,0.02,wl)*near; c = mix(c, c*vec3(0.78,0.92,1.0), under*0.6);
  c += vec3(0.7,0.85,0.9)*line*0.12*near;
  c = mix(c, c*vec3(0.85,0.95,1.05)+vec3(0.03,0.04,0.05), drops*0.5);
  c += vec3(1.)*uFlash;
  c *= uExposure;
  float lum = dot(c, vec3(0.299,0.587,0.114)); c = mix(c, vec3(lum)*vec3(0.9,0.97,1.08), uCold*0.45);
  vec2 vq = vUv-0.5; c *= 1. - dot(vq,vq)*(0.45+uCold*0.9);
  c *= 1.-uDark;
  c = 1.-exp(-c*1.55);
  c = pow(c, vec3(1./2.2));
  c += (hash21(gl_FragCoord.xy + fract(uTime)*17.)-0.5)/255.;
  gl_FragColor = vec4(c, 1.);
}`;

export class rw {
  rt;
  mat;
  scene = new Zx();
  cam = new Xx(-1, 1, 1, -1, 0, 1);
  constructor(t, n, a) {
    (this.rt = this.makeRT(n, a)),
      (this.mat = new Tn({
        uniforms: {
          ...t,
          tColor: { value: this.rt.texture },
          tDepth: { value: this.rt.depthTexture },
          uInvVP: { value: new Be() },
          uExposure: { value: 1 },
          uShafts: { value: 1 },
          uWaterH: { value: 0 },
          uDrops: { value: 0 },
          uAspect: { value: n / a },
          uCold: { value: 0 },
          uFlash: { value: 0 },
          uDark: { value: 0 },
        },
        vertexShader: aw,
        fragmentShader: sw,
        depthTest: !1,
        depthWrite: !1,
      }));
    const o = new Oe(new Yl(2, 2), this.mat);
    (o.frustumCulled = !1), this.scene.add(o);
  }
  makeRT(t, n) {
    const a = new Cs(t, n, {
      type: wo,
      minFilter: vi,
      magFilter: vi,
      depthBuffer: !0,
    });
    return (a.depthTexture = new Wp(t, n, Rs)), a;
  }
  resize(t, n) {
    this.rt.dispose(),
      (this.rt = this.makeRT(t, n)),
      (this.mat.uniforms.tColor.value = this.rt.texture),
      (this.mat.uniforms.tDepth.value = this.rt.depthTexture),
      (this.mat.uniforms.uAspect.value = t / n);
  }
  render(t, n, a) {
    t.setRenderTarget(this.rt),
      t.clear(),
      t.render(n, a),
      t.setRenderTarget(null),
      a.updateMatrixWorld(),
      this.mat.uniforms.uInvVP.value
        .multiplyMatrices(a.projectionMatrix, a.matrixWorldInverse)
        .invert(),
      t.render(this.scene, this.cam);
  }
  dispose() {
    this.rt.dispose(), this.mat.dispose();
  }
}
