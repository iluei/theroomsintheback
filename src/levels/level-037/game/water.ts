import { foamUniforms } from "./foam";
// The one module that owns all water: surface meshes, the shader, reflection, ripples.
// Rooms only declare water bodies (outline, holes, surface height).
import * as THREE from "three";
import type { Common } from "./material";
import type { WaterBody, Seg } from "./kit";
import type { P2 } from "./core";

export const RIPPLES = 20;

const VERT = `
attribute float aDepth; attribute float aEdge; attribute vec3 color;
uniform float uTime; uniform mat4 uTexMat;
varying vec3 vW, vL; varying float vDepth; varying vec4 vRefl;
void main(){
  vec4 w = modelMatrix * vec4(position,1.0);
  w.y += aEdge * (sin(w.x*1.9 + uTime*1.3) + sin(w.z*2.3 - uTime*1.1) + sin((w.x+w.z)*1.3 + uTime*0.8)) * 0.006;
  vW = w.xyz; vL = color; vDepth = aDepth; vRefl = uTexMat * w;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = `
precision highp float;
uniform float uTime, uDens, uHigh, uReflOn, uReflY, uNear, uFar, uUnder;
uniform vec2 uRes; uniform sampler2D tScene, tDepth, tRefl;
uniform vec3 uFog, uTint;
uniform vec4 uRip[${RIPPLES}];
uniform vec4 uFoam[32]; uniform int uFoamN;
float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float fnz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(fh(i), fh(i+vec2(1,0)), f.x), mix(fh(i+vec2(0,1)), fh(i+vec2(1,1)), f.x), f.y); }
varying vec3 vW, vL; varying float vDepth; varying vec4 vRefl;

vec2 wave(vec2 p, vec2 dir, float k, float speed, float amp){ return dir * cos(dot(p,dir)*k + uTime*speed) * amp; }
float lin(float z){ return (uNear*uFar) / (uFar - z*(uFar-uNear)); }
void main(){
  vec2 p = vW.xz;
  vec2 q = p + vec2(sin(p.y*0.7 + uTime*0.3), sin(p.x*0.6 - uTime*0.25))*0.55;
  vec2 grad = wave(q, vec2(0.80,0.60), 2.3, 1.15, 0.022) + wave(q, vec2(-0.45,0.89), 3.7, 1.6, 0.017)
            + wave(q, vec2(0.98,-0.19), 5.9, -2.1, 0.011) + wave(q, vec2(-0.77,-0.64), 9.3, 2.6, 0.007) + wave(q, vec2(0.21,0.98), 14.1, -3.3, 0.004);
  float dist = length(cameraPosition - vW);
  grad *= 1.0 / (1.0 + dist*0.035);
  float ring = 0.0;
  for (int i = 0; i < ${RIPPLES}; i++) {
    float amp = uRip[i].w; if (amp <= 0.0) continue;
    float age = uTime - uRip[i].z; if (age < 0.0 || age > 4.0) continue;
    vec2 d = p - uRip[i].xy; float r = length(d) + 1e-4;
    float x = r - age*1.25;
    float s = amp * exp(-x*x*9.0) * exp(-age*0.9) * sin(x*17.0) / (1.0 + r*0.7);
    grad += d/r * s * 2.2;
    ring += max(s, 0.0);
  }
  vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
  vec3 V = normalize(cameraPosition - vW);
  vec2 uv = gl_FragCoord.xy / uRes;
  float light = clamp(dot(vL, vec3(0.3,0.55,0.15)), 0.0, 1.3);
  vec3 scatter = uTint * (light*0.95);
  vec3 col; float alpha = 1.0;
  if (cameraPosition.y > vW.y) {
    float fres = 0.025 + 0.975 * pow(1.0 - clamp(dot(N,V),0.0,1.0), 5.0);
    vec3 refl = mix(vec3(0.0), vec3(0.75,0.82,0.79)*light, 0.6);
    if (uReflOn > 0.5 && abs(vW.y - uReflY) < 0.06) {
      vec2 ru = vRefl.xy / vRefl.w + N.xz*0.035;
      refl = texture2D(tRefl, clamp(ru, 0.001, 0.999)).rgb;
    }
    if (uHigh > 0.5) {
      float zf = lin(gl_FragCoord.z);
      float zs = lin(texture2D(tDepth, uv).x);
      float ray = max(0.0, zs - zf) * dist / zf;
      vec2 u2 = uv + N.xz * 0.028 * clamp(ray, 0.0, 1.0);
      float z2 = lin(texture2D(tDepth, u2).x);
      if (z2 < zf + 0.02) u2 = uv; else ray = (z2 - zf) * dist / zf;
      vec3 T = exp(-ray * vec3(0.50, 0.13, 0.155));
      col = texture2D(tScene, u2).rgb * T * vec3(0.93,1.0,0.99) + scatter * (1.0 - T);
    } else {
      float ray = vDepth / max(V.y, 0.2);
      alpha = clamp(1.0 - exp(-ray*0.9), 0.3, 0.96);
      col = scatter * vec3(0.8, 1.35, 1.2);
      alpha = max(alpha, fres);
    }
    col = mix(col, refl, fres);
    col += vec3(0.55,0.72,0.68) * light * min(ring * 3.2, 0.3);
    vec3 R = reflect(-V, N);
    col += vec3(0.9,1.0,0.96) * light * pow(max(dot(R, normalize(vec3(0.25,0.8,0.35))),0.0), 90.0) * 0.35;
    float amt = 0.0;
    for (int i = 0; i < 32; i++) { if (i >= uFoamN) break; vec4 f = uFoam[i]; float d = length(p - f.xy)/f.z; if (d < 1.0) amt += f.w*(1.0 - smoothstep(0.2, 1.0, d)); }
    if (amt > 0.0) {
      float fn = fnz(p*5.0 + uTime*0.25)*0.58 + fnz(p*13.0 - uTime*0.4)*0.42, fl = clamp(amt, 0.0, 1.3);
      float foam = smoothstep(1.0 - fl*0.55, 1.12 - fl*0.55, fn + 0.12) * smoothstep(0.02, 0.25, fl);
      col = mix(col, vec3(0.88,0.94,0.95) * clamp(light*1.1, 0.0, 1.0), foam*0.92);
      alpha = max(alpha, foam);
    }
    col = mix(col, vec3(0.0), 1.0 - exp(-dist*uDens));
  } else {
    vec3 Vd = -V;
    float up = clamp(Vd.y, 0.0, 1.0);
    vec2 bend = N.xz*0.16 + vec2(fnz(p*1.7 + uTime*0.5), fnz(p*1.7 - uTime*0.4)) * 0.035 - 0.0175;
    vec3 above = uHigh > 0.5 ? texture2D(tScene, clamp(uv + bend, 0.001, 0.999)).rgb : vec3(0.6,0.75,0.72) * light;
    float a = fnz(p*2.3 + grad*9.0 + uTime*0.35), b2 = fnz(p*2.9 - grad*7.0 - uTime*0.3);
    float lines = pow(1.0 - abs(a - b2), 9.0);
    vec3 body = vec3(0.05,0.24,0.23) * min(light*2.0, 1.0);
    col = mix(body, above*1.15 + vec3(0.05,0.11,0.1)*light, 0.25 + 0.7*smoothstep(0.1, 0.8, up));
    col += vec3(0.45,0.7,0.65) * lines * min(light*1.5, 1.0) * 0.28;
    col = mix(col, vec3(0.035,0.2,0.2) * min(light*4.0, 1.0), 1.0 - exp(-dist*0.08));
  }
  gl_FragColor = vec4(col, alpha);
}`;

const VEIL_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const VEIL_FRAG = `
uniform float uTime; uniform vec2 uSize; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec2 m = vUv * uSize;
  float fall = uTime * 2.4;
  float x = m.x + 0.04*sin(m.y*3.0 + uTime*5.0);
  float wide = n(vec2(x*3.0, m.y*0.25 + fall*0.6));
  float fine = n(vec2(x*16.0, m.y*0.7 + fall*1.7));
  float streak = wide*0.55 + fine*0.45;
  float foam = 1.0 - smoothstep(0.0, 0.7, m.y);
  float lip = 1.0 - smoothstep(0.0, 0.5, uSize.y - m.y);
  float alpha = 0.22 + smoothstep(0.3, 0.75, streak)*0.45 + lip*0.2 + foam*0.5*n(vec2(x*9.0, m.y*6.0 - uTime*4.0));
  alpha = clamp(alpha, 0.0, 0.85) * smoothstep(0.0, 0.3, vUv.x*uSize.x) * smoothstep(0.0, 0.3, (1.0-vUv.x)*uSize.x);
  vec3 tint = mix(vec3(0.38,0.55,0.54), vec3(0.86,0.93,0.9), clamp(streak*streak + foam*0.6 + lip*0.4, 0.0, 1.0));
  gl_FragColor = vec4(tint, alpha);
}`;

export class Water {
  rips: THREE.Vector4[] = Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, 0, 0));
  private next = 0;
  high = true;
  private mats = new Set<THREE.ShaderMaterial>();
  uniforms: { [k: string]: THREE.IUniform };
  reflRT = new THREE.WebGLRenderTarget(4, 4);
  private virtual = new THREE.PerspectiveCamera();
  constructor(private common: Common) {
    this.uniforms = {
      uHigh: { value: 1 }, uReflOn: { value: 0 }, uReflY: { value: 0 }, uNear: { value: 0.07 }, uFar: { value: 160 }, uRes: { value: new THREE.Vector2(1, 1) },
      tScene: { value: null }, tDepth: { value: null }, tRefl: { value: this.reflRT.texture }, uTexMat: { value: new THREE.Matrix4() }, uRip: { value: this.rips },
    };
  }
  veil(a: P2, b: P2, bottom: number, top: number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([a[0], bottom, a[1], b[0], bottom, b[1], b[0], top, b[1], a[0], top, a[1]], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]); g.computeBoundingSphere();
    const m = new THREE.ShaderMaterial({ vertexShader: VEIL_VERT, fragmentShader: VEIL_FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uTime: this.common.uTime, uSize: { value: new THREE.Vector2(Math.hypot(b[0] - a[0], b[1] - a[1]), top - bottom) } } });
    const mesh = new THREE.Mesh(g, m); mesh.layers.set(1); return mesh;
  }
  material(tint: [number, number, number]) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, transparent: !this.high, depthWrite: this.high,
      uniforms: { ...this.common, ...this.uniforms, ...foamUniforms, uTint: { value: new THREE.Vector3(...tint) } },
    });
    this.mats.add(mat); mat.addEventListener("dispose", () => this.mats.delete(mat));
    return mat;
  }
  quality(high: boolean) {
    if (high === this.high) return;
    this.high = high; this.uniforms.uHigh.value = high ? 1 : 0; this.uniforms.uReflOn.value = 0;
    for (const m of this.mats) { m.transparent = !high; m.depthWrite = high; m.needsUpdate = true; }
  }
  geometry(w: WaterBody, floorAt: (x: number, z: number) => number) {
    const faces = THREE.ShapeUtils.triangulateShape(w.poly.map((p) => new THREE.Vector2(...p)), w.holes.map((h) => h.map((p) => new THREE.Vector2(...p))));
    const all = [...w.poly, ...w.holes.flat()], rings = [w.poly, ...w.holes];
    const pos: number[] = [], dep: number[] = [], edge: number[] = [], col: number[] = [], idx: number[] = [], map = new Map<string, number>();
    const edgeDist = (x: number, z: number) => {
      let best = 0.7;
      for (const r of rings) for (let i = 0; i < r.length; i++) {
        const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1];
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
        best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
      }
      return best;
    };
    const put = (p: P2) => {
      const k = `${p[0].toFixed(4)},${p[1].toFixed(4)}`;
      let i = map.get(k);
      if (i === undefined) {
        i = pos.length / 3; map.set(k, i);
        pos.push(p[0], w.y, p[1]);
        const f = floorAt(p[0], p[1]); dep.push(Math.max(0.03, w.y - (f < -50 ? -3 : f)));
        edge.push(edgeDist(p[0], p[1]) / 0.7);
        col.push(0, 0, 0);
      }
      return i;
    };
    const split = (a: P2, b: P2, c: P2, n: number) => {
      const d = (p: P2, q: P2) => Math.hypot(p[0] - q[0], p[1] - q[1]);
      const ab = d(a, b), bc = d(b, c), ca = d(c, a), m = Math.max(ab, bc, ca);
      if (m <= 1.1 || n > 18) { const i = put(a), j = put(b), k = put(c); if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) idx.push(i, k, j); else idx.push(i, j, k); return; }
      const mid = (p: P2, q: P2): P2 => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if (m === ab) { const e = mid(a, b); split(a, e, c, n + 1); split(e, b, c, n + 1); }
      else if (m === bc) { const e = mid(b, c); split(a, b, e, n + 1); split(a, e, c, n + 1); }
      else { const e = mid(c, a); split(a, b, e, n + 1); split(e, b, c, n + 1); }
    };
    for (const f of faces) split(all[f[0]], all[f[1]], all[f[2]], 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aDepth", new THREE.Float32BufferAttribute(dep, 1));
    g.setAttribute("aEdge", new THREE.Float32BufferAttribute(edge, 1));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeBoundingSphere();
    return g;
  }
  private drop(x: number, z: number, t: number, a: number) { this.rips[this.next].set(x, z, t, a); this.next = (this.next + 1) % RIPPLES; }
  ripple(x: number, z: number, t: number, a: number, walls: Seg[] = []) {
    this.drop(x, z, t, a);
    let n = 0;
    for (const s of walls) {
      if (n >= 2) break;
      const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1, k = ((x - s.ax) * dx + (z - s.az) * dz) / l2;
      if (k < 0 || k > 1) continue;
      const px = s.ax + dx * k, pz = s.az + dz * k, d = Math.hypot(x - px, z - pz);
      if (d > 2.2 || d < 0.1) continue;
      this.drop(2 * px - x, 2 * pz - z, t, a * 0.55); n++;
    }
  }
  reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, height: number) {
    const v = this.virtual, fwd = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    cam.getWorldDirection(fwd); up.applyQuaternion(cam.quaternion);
    v.position.set(cam.position.x, 2 * height - cam.position.y, cam.position.z);
    fwd.y *= -1; up.y *= -1; v.up.copy(up); v.lookAt(v.position.clone().add(fwd)); v.updateMatrixWorld();
    v.projectionMatrix.copy(cam.projectionMatrix); v.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    (this.uniforms.uTexMat.value as THREE.Matrix4).set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    this.common.uClipY.value = height + 0.02;
    renderer.setRenderTarget(this.reflRT); renderer.clear(); renderer.render(scene, v);
    renderer.setRenderTarget(null);
    this.common.uClipY.value = -1e9;
  }
  dispose() { this.reflRT.dispose(); }
}
