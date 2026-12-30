import * as THREE from "three";

export const LAMPS = 10, WINS = 12, CANOPY = 10;
const v3 = () => new THREE.Vector3();
export const U = {
  uLampPos: { value: Array.from({ length: LAMPS }, v3) },
  uLampCol: { value: Array.from({ length: LAMPS }, v3) },
  uFogCol: { value: v3() }, uDens: { value: 0.016 }, uScatter: { value: 0.5 },
  uAmb: { value: v3() }, uSide: { value: v3() }, uSky: { value: v3() },
  uTorchPos: { value: v3() }, uTorchDir: { value: new THREE.Vector3(0, 0, -1) }, uTorch: { value: 0 },
  uBeamPos: { value: v3() }, uBeamDir: { value: new THREE.Vector3(0, -1, 0) }, uBeam: { value: 0 }, uBeamCos: { value: 0.94 },
  uWin: { value: Array.from({ length: WINS }, () => new THREE.Vector4()) }, uWinCol: { value: v3() },
  uCanopy: { value: Array.from({ length: CANOPY }, () => new THREE.Vector4()) },
  uTime: { value: 0 }, uInside: { value: 0 },
  uRefl: { value: null as THREE.Texture | null }, uReflMat: { value: new THREE.Matrix4() }, uReflOn: { value: 0 },
};

const NOISE =  `
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`;

const SCATTER =  `
uniform vec3 uLampPos[${LAMPS}]; uniform vec3 uLampCol[${LAMPS}];
uniform float uDens, uScatter, uInside;
vec3 scatter(vec3 ro, vec3 rd, float t){
  vec3 sum = vec3(0.0);
  for (int i=0;i<${LAMPS};i++){
    vec3 q = ro - uLampPos[i];
    float b = dot(rd,q), c = dot(q,q) - b*b, h = sqrt(max(c, 0.09));
    float s = (atan((t+b)/h) - atan(b/h)) / h;
    sum += uLampCol[i] * s * exp(-length(q)*uDens*0.55);
  }
  return sum * uScatter * (0.0007 + uDens*0.045) * (1.0 - uInside*0.93);
}`;

const OUTPUT =  `
vec4 finish(vec3 c){
  c = c / (1.0 + c*0.55);
  c = pow(max(c, 0.0), vec3(1.0/2.2));
  c += (h21(gl_FragCoord.xy + fract(uTime)*37.0) - 0.5) / 255.0; // dither: black gradients must not band
  return vec4(c, 1.0);
}`;

const VERT =  `
attribute vec3 tint; attribute vec2 aux;
varying vec3 vW, vN, vC; varying vec2 vUv; varying float vIn;
varying float vLayer;
uniform float uTime;
void main(){
  vLayer = aux.y;
  vec3 p = position, n = normal;
  #ifdef USE_INSTANCING
    p = (instanceMatrix * vec4(p,1.0)).xyz; n = mat3(instanceMatrix) * n;
  #endif
  vec4 w = modelMatrix * vec4(p,1.0);
  #ifdef SWAY
    float k = max(position.y - 1.2, 0.0) * 0.006;
    w.x += sin(uTime*0.9 + w.z*0.21 + w.y*0.6) * k; w.z += cos(uTime*0.7 + w.x*0.17) * k*0.7;
  #endif
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); vC = tint; vUv = uv; vIn = aux.x;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG =  `
#ifdef ARRAY
  uniform mediump sampler2DArray maps; uniform vec4 uLayer[24]; varying float vLayer;
#else
  uniform sampler2D map;
#endif
uniform vec3 uFogCol, uSky, uAmb, uSide, uTorchPos, uTorchDir, uBeamPos, uBeamDir, uWinCol;
uniform float uTorch, uBeam, uBeamCos, uTime, uGloss, uGlow;
uniform vec4 uWin[${WINS}]; uniform vec4 uCanopy[${CANOPY}];
varying vec3 vW, vN, vC; varying vec2 vUv; varying float vIn;
${NOISE}
${SCATTER}
${OUTPUT}
float canopyShade(vec3 p, vec3 l){
  float s = 1.0; vec3 d = l - p;
  for (int i=0;i<${CANOPY};i++){
    vec4 c = uCanopy[i]; if (c.w <= 0.0) continue;
    float t = clamp(dot(c.xyz - p, d) / dot(d,d), 0.0, 1.0);
    vec3 q = p + d*t - c.xyz; float r = length(q) / c.w;
    if (r < 1.25) {
      float leaf = vn((q.xz + q.y*vec2(0.7,-0.4))*3.4 + c.xz + vec2(sin(uTime*0.6+q.z*2.0)*0.12, 0.0)) * 0.65 + vn(q.xz*8.0 + q.y*5.0)*0.35;
      s *= 1.0 - (1.0 - smoothstep(0.6, 1.25, r)) * smoothstep(0.34, 0.56, leaf) * 0.96;
    }
  }
  return s;
}
#ifdef WATER
  uniform sampler2D uRefl; uniform mat4 uReflMat; uniform float uReflOn;
#endif
void main(){
  #ifdef ARRAY
    int layer = int(vLayer + 0.5);
    vec4 tex = texture(maps, vec3(vUv, float(layer)));
    vec4 props = uLayer[layer]; // gloss, wet, ground, relief depth in metres
  #else
    vec4 tex = texture2D(map, vUv);
    #ifdef WET
      float wetFlag = 1.0;
    #else
      float wetFlag = 0.0;
    #endif
    #ifdef GROUND
      float groundFlag = 1.0;
    #else
      float groundFlag = 0.0;
    #endif
    vec4 props = vec4(uGloss, wetFlag, groundFlag, 0.0);
  #endif
  #ifdef CUTOUT
    if (tex.a < 0.45) discard;
  #endif
  vec3 alb = tex.rgb * vC;
  vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam / dist;
  vec3 N = normalize(vN);
  #ifdef TWOSIDED
    if (dot(N, V) < 0.0) N = -N;
  #endif
  float gloss = props.x;
  #ifdef ARRAY
    // bump from the height in alpha; screen derivatives of position and uv give the surface's own axes
    {
      vec3 px = dFdx(vW), py = dFdy(vW); vec2 ux = dFdx(vUv), uy = dFdy(vUv);
      float fade = props.w * (1.0 - smoothstep(14.0, 38.0, dist));
      if (fade > 0.0) {
        vec2 e = vec2(1.5/512.0, 0.0);
        vec2 dh = vec2(texture(maps, vec3(vUv + e.xy, float(layer))).a - texture(maps, vec3(vUv - e.xy, float(layer))).a,
                       texture(maps, vec3(vUv + e.yx, float(layer))).a - texture(maps, vec3(vUv - e.yx, float(layer))).a) / (2.0*e.x) * fade;
        vec3 r1 = cross(py, N), r2 = cross(N, px); float det = dot(px, r1);
        vec3 grad = sign(det) * ((dh.x*ux.x + dh.y*ux.y) * r1 + (dh.x*uy.x + dh.y*uy.y) * r2);
        if (abs(det) > 1e-12) N = normalize(abs(det)*N - grad);
      }
      if (props.w > 0.0) {
        alb *= mix(0.72, 1.08, tex.a); // crevices hold shadow and dirt
        vec3 f = normalize(vN);
        alb *= 0.84 + 0.32 * vn(vec2(vW.x + vW.z, vW.y*1.4) * 0.55); // breaks up the repeat
        if (abs(f.y) < 0.4 && vIn < 0.5) { // rain splash and grime up from the ground
          float edge = vn(vec2(vW.x + vW.z, vW.y) * 3.0);
          alb *= mix(vec3(0.55, 0.56, 0.5), vec3(1.0), smoothstep(0.05, 0.55 + edge*0.6, vW.y));
        }
      }
    }
  #endif
  if (props.y > 0.5) {
    float patchy = vn(vW.xz*0.33)*0.6 + vn(vW.xz*1.7)*0.4;
    gloss *= 0.45 + smoothstep(0.35, 0.72, patchy) * 0.9;
    vec2 g = vec2(vn(vW.xz*11.0) - 0.5, vn(vW.xz*11.0 + 31.7) - 0.5) + 0.5*vec2(vn(vW.xz*37.0)-0.5, vn(vW.xz*37.0+9.0)-0.5);
    N = normalize(N + vec3(g.x, 0.0, g.y) * 0.16 * (1.0 - smoothstep(8.0, 40.0, dist)));
  }
  #ifdef WATER
    // rings from drips: a few cells, each struck at its own moment
    vec2 cell = floor(vW.xz*2.2);
    for (int i=-1;i<=1;i++) for (int j=-1;j<=1;j++){
      vec2 c = cell + vec2(i,j); float ph = fract(uTime*0.45 + h21(c)*7.0);
      vec2 o = (c + vec2(h21(c+3.1), h21(c+8.7))) / 2.2; vec2 d = vW.xz - o; float r = length(d);
      float ring = sin((r - ph*0.5)*48.0) * exp(-abs(r - ph*0.5)*22.0) * (1.0-ph) * step(0.55, h21(c+floor(uTime*0.45 + h21(c)*7.0)));
      N.xz += d / max(r, 0.01) * ring * 0.35;
    }
    N.xz += vec2(sin(vW.x*7.0 + uTime*1.3), cos(vW.z*6.0 - uTime*1.1)) * 0.012;
    N = normalize(N);
    gloss = 0.55;
  #endif
  vec3 R = reflect(-V, N);
  float fres = 0.12 + 0.88*pow(1.0 - clamp(dot(N,V), 0.0, 1.0), 3.0);
  vec3 diff = vec3(0.0), spec = vec3(0.0);
  float indoor = vIn;
  if (indoor < 0.5) {
    diff = uAmb * (0.5 + 0.5*N.y) + uAmb*0.25 + uAmb * 0.9 * dot(N - normalize(vN), vec3(0.35, 0.85, 0.4)) + uSide * max(dot(N, vec3(0.8, 0.0, -0.6)), 0.0);
    for (int i=0;i<${LAMPS};i++){
      vec3 L = uLampPos[i] - vW; float d2 = dot(L,L);
      if (d2 > 1600.0) continue;
      float d = sqrt(d2); L /= d;
      float fade = 1.0 - d2/1600.0; float att = fade*fade / (1.0 + d2*0.022);
      float down = mix(0.22, 1.0, smoothstep(-0.15, 0.75, L.y));
      #ifdef TWOSIDED
        float ndl = abs(dot(N,L))*0.6 + 0.25;
      #else
        float ndl = max(dot(N,L), 0.0);
      #endif
      float sh = 1.0;
      if (props.z > 0.5) sh = canopyShade(vW, uLampPos[i]);
      diff += uLampCol[i] * att * ndl * down * sh;
      if (gloss > 0.0) {
        // the long smear a lamp leaves on a wet surface: tight across, loose along the line of sight
        vec2 a = normalize(R.xz + 1e-4), b = normalize(L.xz + 1e-4);
        float across = length(a - b) * max(length(L.xz), 0.15), along = R.y - L.y;
        float s = exp(-across*across*230.0 - along*along*16.0) * 0.5 + exp(-across*across*30.0 - along*along*9.0) * 0.06;
        spec += uLampCol[i] * s * gloss * fres * step(0.0, L.y) * sh * smoothstep(0.0, 0.6, fade) / (1.0 + d*0.035);
        #ifdef WATER
          spec += uLampCol[i] * pow(max(dot(R, L), 0.0), 180.0) * 0.8 * fade * sh;
        #endif
      }
    }
  } else {
    diff = uAmb * 0.1 + vec3(0.0009, 0.0011, 0.0016);
    for (int i=0;i<${WINS};i++){
      vec4 w = uWin[i]; if (w.w <= 0.0) continue;
      vec3 L = w.xyz - vW; float d2 = dot(L,L); vec3 l = L / sqrt(d2 + 1e-4);
      diff += uWinCol * w.w * max(dot(N,l)*0.75 + 0.25, 0.0) / (1.0 + d2*0.55);
    }
  }
  if (uTorch > 0.0) {
    vec3 T = vW - uTorchPos; float td = length(T); T /= max(td, 1e-3);
    float c = dot(T, uTorchDir);
    float cone = smoothstep(0.86, 0.975, c) * 0.85 + smoothstep(0.55, 0.9, c) * 0.15;
    float att = cone * uTorch / (1.0 + td*td*0.017) * (1.0 - smoothstep(20.0, 34.0, td));
    #ifdef TWOSIDED
      float ndt = abs(dot(N,T))*0.7 + 0.3;
    #else
      float ndt = max(dot(N,-T), 0.0)*0.85 + 0.15;
    #endif
    diff += vec3(1.0, 0.96, 0.88) * att * ndt * 1.6;
    if (gloss > 0.0) spec += vec3(1.0,0.96,0.9) * pow(max(dot(R,-T),0.0), 60.0) * att * gloss * 0.35;
  }
  if (uBeam > 0.0) {
    vec3 T = vW - uBeamPos; float td = length(T); T /= max(td, 1e-3);
    float cone = smoothstep(uBeamCos, mix(uBeamCos, 1.0, 0.45), dot(T, uBeamDir)) * (1.0 - smoothstep(30.0, 55.0, td));
    diff += vec3(0.85, 0.93, 1.0) * cone * uBeam * max(dot(N,-T), 0.1) * (indoor > 0.5 ? 0.04 : 2.2);
  }
  vec3 col = alb * diff + spec;
  col += vC * tex.rgb * uGlow;
  #ifdef WATER
    // the thin patches carry a faint pale shimmer that no lamp accounts for
    col += (uSky*3.0 + uFogCol*2.4 + vec3(0.006, 0.008, 0.01)) * fres * (0.8 + 0.5*max(R.y, 0.0)) + 0.0015; // still water gives back the sky
    if (vC.b > 0.04) col += vec3(0.006, 0.009, 0.013) * smoothstep(0.45, 0.8, vn(vW.xz*5.0 + uTime*0.7) * vn(vW.xz*3.0 - uTime*0.4)*2.0);
    // uv runs -1..1 across the puddle; noise breaks the outline into a natural pooled edge
    float rim = length(vUv) + (vn(vW.xz*2.1) - 0.5)*0.55 + (vn(vW.xz*7.0) - 0.5)*0.2;
    float body = 1.0 - smoothstep(0.82, 0.96, rim);
    float damp = 1.0 - smoothstep(0.9, 1.2, rim);
    float mirrorK = 0.0;
    if (uReflOn > 0.5) {
      vec4 q = uReflMat * vec4(vW, 1.0);
      mirrorK = 0.45 + 0.5*pow(1.0 - clamp(dot(N,V), 0.0, 1.0), 2.0);
    }
  #endif
  if (indoor > 0.5 && uInside > 0.5) { gl_FragColor = finish(col); return; }
  float f = exp(-pow(uDens*dist, 2.0));
  col = mix(uFogCol, col, f) + scatter(cameraPosition, -V, dist);
  #ifdef WATER
    if (uReflOn > 0.5) {
      vec4 q = uReflMat * vec4(vW, 1.0);
      vec3 lin = pow(texture2D(uRefl, q.xy/q.w + N.xz*0.035).rgb, vec3(2.2));
      lin = lin / max(1.0 - lin*0.55, vec3(0.05));
      col = mix(col, lin*0.92 + spec, mirrorK);
    }
  #endif
  gl_FragColor = finish(col);
  #ifdef WATER
    gl_FragColor.a = max(body*0.96, damp*0.45);
  #endif
  #ifdef GLASS
    gl_FragColor.a = indoor > 0.5 ? 0.2 : 0.42 + fres*0.3;
  #endif
}`;

export function atlas(maps: THREE.DataArrayTexture, layers: THREE.Vector4[]) {
  const pad = Array.from({ length: 24 }, (_, i) => layers[i] ?? new THREE.Vector4());
  return new THREE.ShaderMaterial({ defines: { ARRAY: "" }, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...U, maps: { value: maps }, uLayer: { value: pad }, uGloss: { value: 0 }, uGlow: { value: 0 } } });
}
export function surface(map: THREE.Texture, opt: { cutout?: boolean; two?: boolean; wet?: boolean; water?: boolean; ground?: boolean; sway?: boolean; gloss?: number; glow?: number; poly?: number } = {}) {
  const defines: Record<string, string> = {};
  if (opt.cutout) defines.CUTOUT = "";
  if (opt.two) defines.TWOSIDED = "";
  if (opt.wet) defines.WET = "";
  if (opt.water) defines.WATER = "";
  if (opt.ground) defines.GROUND = "";
  if (opt.sway) defines.SWAY = "";
  return new THREE.ShaderMaterial({
    transparent: !!opt.water, depthWrite: !opt.water,
    defines, vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { ...U, map: { value: map }, uGloss: { value: opt.gloss ?? 0 }, uGlow: { value: opt.glow ?? 0 } },
    side: opt.two ? THREE.DoubleSide : THREE.FrontSide,
    polygonOffset: !!opt.poly, polygonOffsetFactor: -(opt.poly ?? 0), polygonOffsetUnits: -(opt.poly ?? 0),
  });
}

export function skyMesh() {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U }, side: THREE.BackSide, depthWrite: false,
    vertexShader: "varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = p.xyww; }",
    fragmentShader:  `
      uniform vec3 uFogCol, uSky; uniform float uTime; varying vec3 d;
      ${NOISE}
      ${SCATTER}
      ${OUTPUT}
      float ridge(float a, float n, float base, float amp, float seed){
        float x = a*n, i = floor(x), top = 0.0;
        for (int k=-1;k<=1;k++){
          float j = i + float(k); float c = j + 0.5 + (h21(vec2(j,seed))-0.5)*0.8;
          float tall = base + amp*h21(vec2(j,seed+3.0))*(0.35+vn(vec2(j*0.09,seed)));
          float w = 0.6 + h21(vec2(j,seed+7.0))*0.8;
          float kind = h21(vec2(j,seed+9.0));
          float q = abs(x - c)/w;
          float shape = kind < 0.55 ? (1.0 - q) : sqrt(max(1.0 - q*q, 0.0))*0.8;
          top = max(top, tall*shape);
        }
        return top;
      }
      void main(){
        vec3 v = normalize(d); float up = max(v.y, 0.0);
        vec3 c = mix(uFogCol, uSky, smoothstep(0.0, 0.42, up));
        c *= 0.92 + 0.3*vn(v.xz/(up+0.25)*1.6 + uTime*0.004) * smoothstep(0.02, 0.3, up);
        float a = atan(v.z, v.x) / 6.28318 + 0.5;
        float jag = (vn(vec2(a*2600.0, v.y*330.0)) - 0.5) * 0.022;
        float veil = clamp(uDens*26.0, 0.0, 0.92);
        float far = ridge(a, 150.0, 0.045, 0.085, 1.0);
        float near = ridge(a, 58.0, 0.012, 0.15, 5.0);
        if (v.y < far + jag*0.6) c = mix(c*0.5, c, veil);
        if (v.y < near + jag) c = mix(c*0.22, c, veil*0.8);
        c += scatter(cameraPosition, v, 160.0) * 0.75;
        gl_FragColor = finish(c);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), m);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}
