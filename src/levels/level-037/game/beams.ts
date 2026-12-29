// Sunken windows (the recess is ray traced on a flat quad) and their light beams (soft sheets).
import * as THREE from "three";
import type { Kit } from "./kit";

const VERT = `
attribute vec3 aC, aT, aU, aN; attribute vec4 aS;
varying vec3 vW, vC, vT, vU, vN; varying vec4 vS;
void main(){ vW = position; vC = aC; vT = aT; vU = aU; vN = aN; vS = aS; gl_Position = projectionMatrix * viewMatrix * vec4(position,1.0); }`;

const beam = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `
  attribute vec3 aN; attribute vec2 aQ; varying vec3 vW, vN; varying vec2 vQ;
  void main(){ vW = position; vN = aN; vQ = aQ; gl_Position = projectionMatrix * viewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
  varying vec3 vW, vN; varying vec2 vQ;
  void main(){
    vec3 toEye = cameraPosition - vW; float dist = length(toEye);
    float side = 1.0 - smoothstep(0.35, 1.0, abs(vQ.x));
    float along = smoothstep(0.0, 0.12, vQ.y) * pow(1.0 - vQ.y, 1.3);
    float facing = smoothstep(0.05, 0.6, abs(dot(toEye / dist, vN)));
    float a = side * along * facing * smoothstep(0.3, 2.5, dist) * smoothstep(-0.35, 0.3, vW.y);
    gl_FragColor = vec4(vec3(1.0, 0.86, 0.56) * a * 0.14, 1.0);
  }`,
});

const shadow = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  vertexShader: `attribute vec2 aQ; varying float vD; void main(){ vD = aQ.x; gl_Position = projectionMatrix * viewMatrix * vec4(position,1.0); }`,
  fragmentShader: `varying float vD; void main(){ gl_FragColor = vec4(0.03, 0.05, 0.04, vD); }`,
});

const pane = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, vertexShader: VERT,
  fragmentShader: `
  varying vec3 vW, vC, vT, vU, vN; varying vec4 vS;
  float sd(vec2 p){ vec2 h = vS.xy*0.5;
    if (vS.z < 0.5) return length(p) - min(h.x,h.y);
    vec2 b = abs(p) - h; float rect = max(b.x, b.y);
    if (vS.z > 1.5) return rect;
    vec2 q = vec2(p.x, p.y - (h.y - h.x));
    return q.y > 0.0 ? length(q) - h.x : rect; }
  void main(){
    vec3 T = vT, N = vN, rel = vW - vC, d = vW - cameraPosition;
    vec2 p = vec2(dot(rel,T), dot(rel,vU));
    if (sd(p) > 0.0 || dot(cameraPosition - vC, N) < 0.0) discard;
    float into = max(-dot(d,N), 0.001);
    vec2 slope = vec2(dot(d,T), dot(d,vU)) / into;
    const float D = 0.6;
    vec3 col = mix(vec3(1.0,0.9,0.62), vec3(1.0,0.98,0.82), clamp((p.y + slope.y*D)/vS.y + 0.5, 0.0, 1.0)) * 0.96;
    if (sd(p + slope*D) > 0.0) {
      float a = 0.0, b = D;
      for (int i = 0; i < 7; i++) { float m = (a+b)*0.5; if (sd(p + slope*m) > 0.0) b = m; else a = m; }
      vec2 q = p + slope*a;
      vec2 g = abs(fract(vec2((vS.z < 0.5 ? atan(q.y,q.x)*vS.x*0.5 : q.x + q.y), a) / 0.2) - 0.5);
      float joint = smoothstep(0.44, 0.49, max(g.x, g.y));
      col = mix(vec3(0.16,0.13,0.09), vec3(0.95,0.78,0.52), pow(a/D, 1.4)) * (1.0 - 0.4*joint);
    }
    gl_FragColor = vec4(col, 1.0);
  }`,
});

export function windowMeshes(kit: Kit): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  const mesh = (data: Record<string, number[]>, material: THREE.Material) => {
    if (!data.position.length) return;
    const g = new THREE.BufferGeometry();
    for (const [name, arr] of Object.entries(data)) g.setAttribute(name, new THREE.Float32BufferAttribute(arr, name === "aL" ? 1 : name === "aS" ? 4 : name === "aQ" ? 2 : 3));
    g.computeBoundingSphere();
    out.push(new THREE.Mesh(g, material));
  };
  const P = { position: [] as number[], aC: [] as number[], aT: [] as number[], aU: [] as number[], aN: [] as number[], aS: [] as number[] };
  for (const w of kit.windows)
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      const c = [w.x, w.y, w.z];
      P.position.push(...c.map((q, i) => q + (w.t[i] * u * w.w) / 2 + (w.v[i] * v * w.h) / 2));
      P.aC.push(...c); P.aT.push(...w.t); P.aU.push(...w.v); P.aN.push(...w.n); P.aS.push(w.w, w.h, w.shape, 0);
    }
  mesh(P, pane);
  const B = { position: [] as number[], aN: [] as number[], aQ: [] as number[] };
  for (const w of kit.windows) {
    const c = new THREE.Vector3(w.x, w.y, w.z), n = new THREE.Vector3(...w.n), t = new THREE.Vector3(...w.t), v = new THREE.Vector3(...w.v);
    const d = n.y < -0.9 ? new THREE.Vector3(0.22, -1, 0.12).normalize() : n.clone().multiplyScalar(0.75).add(new THREE.Vector3(0, -0.65, 0)).normalize();
    const len = Math.min(13, Math.max(2, (w.y + 0.35) / Math.max(0.2, -d.y)));
    for (const [across, stack, wa, ws] of [[t, v, w.w / 2, w.h / 2], [v, t, w.h / 2, w.w / 2]] as const) {
      const normal = new THREE.Vector3().crossVectors(across, d).normalize();
      for (const k of [-0.6, 0, 0.6])
        for (const [u, l] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) {
          const p = c.clone().addScaledVector(n, 0.06).addScaledVector(stack, k * ws).addScaledVector(across, u * wa * (1 + l * 0.5)).addScaledVector(d, l * len);
          B.position.push(p.x, p.y, p.z); B.aN.push(normal.x, normal.y, normal.z); B.aQ.push(u, l);
        }
    }
  }
  mesh(B, beam);
  const S = { position: [] as number[], aQ: [] as number[] };
  for (const s of kit.shades)
    for (let i = 1; i + 1 < s.pts.length; i++)
      for (const p of [s.pts[0], s.pts[i], s.pts[i + 1]]) { S.position.push(...p); S.aQ.push(s.dark, 0); }
  mesh(S, shadow);
  return out;
}
