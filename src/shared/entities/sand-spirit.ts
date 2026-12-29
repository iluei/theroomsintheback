// The Sand Spirit: a human-sized swirl of sand with a readable shape (head, shoulders, trailing arms, a skirt of spiralling grains).
// Drawn as points so it stays visible in thick fog; it is not fogged, it fades only far beyond sight.
import * as THREE from "three";

export interface SandSpirit { object: THREE.Points; setTone(c: THREE.Color): void; setScale(px: number): void; update(t: number): void; dispose(): void }

export function createSandSpirit(seed = 1): SandSpirit {
  let s = seed * 9301 + 49297; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const N = 900, pos = new Float32Array(N * 3), ang = new Float32Array(N), hgt = new Float32Array(N), rad = new Float32Array(N), kind = new Float32Array(N), sz = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const r = rnd(); let h: number, rr: number, k = 0;
    if (r < 0.16) {
      const a = rnd() * 6.28, b = Math.acos(2 * rnd() - 1); h = 1.72 + Math.cos(b) * 0.14; rr = Math.sin(b) * 0.13; ang[i] = a; k = 1;
    } else if (r < 0.52) {
      h = 0.5 + rnd() * 1.0; rr = 0.1 + (1.5 - h) * 0.16 + (h > 1.3 ? 0.06 : 0) + rnd() * 0.05; ang[i] = rnd() * 6.28;
    } else if (r < 0.74) {
      const side = rnd() < 0.5 ? -1 : 1, u = rnd(); h = 1.42 - u * 0.5; rr = 0.22 + u * 0.38 + rnd() * 0.04; ang[i] = (side > 0 ? 0.0 : Math.PI) + (rnd() - 0.5) * 0.35; k = 2;
    } else {
      h = rnd() * 0.65; rr = 0.18 + (0.65 - h) * 0.7 * (0.6 + rnd() * 0.5); ang[i] = rnd() * 6.28; k = 3;
    }
    hgt[i] = h; rad[i] = rr; kind[i] = k; sz[i] = 0.5 + rnd() * 0.9; pos[i * 3 + 1] = h;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aAng", new THREE.BufferAttribute(ang, 1)); g.setAttribute("aH", new THREE.BufferAttribute(hgt, 1));
  g.setAttribute("aR", new THREE.BufferAttribute(rad, 1)); g.setAttribute("aK", new THREE.BufferAttribute(kind, 1)); g.setAttribute("aS", new THREE.BufferAttribute(sz, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.5);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 }, uScale: { value: 600 }, uColor: { value: new THREE.Color(0.45, 0.28, 0.14) }, uFade: { value: 1 } },
    vertexShader: `attribute float aAng, aH, aR, aK, aS; uniform float uTime, uScale; varying float vK; varying float vD;
      void main(){
        float spin = uTime * (1.6 + (2.0 - aH) * 1.1) * (aK > 2.5 ? 1.8 : 1.0); float a = aAng + spin * (aK > 1.5 && aK < 2.5 ? 0.15 : 1.0);
        float wob = 0.03 * sin(uTime * 3.0 + aH * 6.0 + aAng * 3.0);
        float r = aR * (1.0 + wob * 4.0);
        vec3 p = vec3(cos(a) * r, aH + 0.04 * sin(uTime * 5.0 + aAng * 9.0), sin(a) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; vD = -mv.z; vK = aK;
        gl_PointSize = clamp(aS * 0.22 * uScale / max(vD, 0.5), 2.0, 60.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uFade; varying float vK; varying float vD;
      void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); float a = smoothstep(0.5, 0.15, d) * 0.78 * uFade * (1.0 - smoothstep(70.0, 110.0, vD));
        if (a < 0.02) discard; vec3 col = uColor * (vK > 0.5 && vK < 1.5 ? 0.8 : 1.0); gl_FragColor = vec4(col, a); }`,
  });
  const object = new THREE.Points(g, mat); object.frustumCulled = false; object.renderOrder = 6;
  return {
    object, setTone: (c) => mat.uniforms.uColor.value.copy(c), setScale: (px) => { mat.uniforms.uScale.value = px },
    update: (t) => { mat.uniforms.uTime.value = t }, dispose: () => { g.dispose(); mat.dispose(); },
  };
}
