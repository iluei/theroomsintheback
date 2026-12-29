// The Sump flood: water pours down the walls, then a churning, silty surface climbs the chamber.
import * as THREE from "three";
import { COMMON, type Shared } from "./visuals";
import type { World, Node } from "./world";

export class Flood {
  readonly root = new THREE.Group();
  private u: { uLevel: { value: number }; uFlow: { value: number } };
  private surface: THREE.Mesh;
  private debris: THREE.Mesh[] = [];
  private owned: { dispose(): void }[] = [];

  constructor(w: World, su: Node, shared: Shared) {
    this.u = { uLevel: { value: -20 }, uFlow: { value: 0 } };
    const uniforms = { ...shared, ...this.u };
    const mat = (vertexShader: string, fragmentShader: string, extra: Partial<THREE.ShaderMaterialParameters> = {}) => {
      const m = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...extra });
      this.owned.push(m); return m;
    };
    const geo = (attrs: Record<string, [number[], number]>) => {
      const g = new THREE.BufferGeometry();
      for (const [k, [a, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
      this.owned.push(g); return g;
    };

    const S = 0.6, seen = new Set<string>(), todo: [number, number][] = [[0, 0]], pos: number[] = [], floor: number[] = [], wall: number[] = [];
    const corner = (x: number, z: number) => {
      const open = w.field(x, su.y + 1, z) > 0;
      return { f: open ? w.floorAt(x, z, su.y + 1) : su.y - 2.5, wall: open ? 0 : 1 };
    };
    while (todo.length) {
      const [i, k] = todo.pop()!, key = `${i},${k}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const x = su.x + i * S, z = su.z + k * S;
      if (Math.hypot((x - su.x) / su.rx, (z - su.z) / su.rz) > 1.15) continue;
      for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
        const c = corner(x + a * S, z + b * S);
        pos.push(x + a * S, 0, z + b * S); floor.push(c.f); wall.push(c.wall);
      }
      if (w.field(x + S / 2, su.y + 1, z + S / 2) > 0) todo.push([i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]);
    }
    this.surface = new THREE.Mesh(geo({ position: [pos, 3], aFloor: [floor, 1], aWall: [wall, 1] }), mat(
      `attribute float aFloor, aWall; uniform float uTime, uLevel, uFlow; varying vec3 vW; varying float vDepth, vWall;
      void main(){ vec3 p = position; p.y = uLevel + (sin(p.x * 1.9 + uTime * 2.6) * 0.035 + sin(p.z * 2.7 - uTime * 3.4) * 0.025 + sin((p.x + p.z) * 0.8 + uTime * 1.7) * 0.05) * (0.3 + uFlow);
        vW = p; vDepth = uLevel - aFloor; vWall = aWall; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      `${COMMON}
      uniform float uLevel, uFlow; varying vec3 vW; varying float vDepth, vWall;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
      void main(){
        if (vDepth < 0.0) discard;
        vec2 p = vW.xz;
        float a = noise(p * 1.7 + uTime * vec2(0.7, 0.4)), b = noise(p * 3.9 - uTime * vec2(0.5, 0.9));
        vec3 N = normalize(vec3((a - 0.5) * 0.7, 1.0, (b - 0.5) * 0.7)), V = normalize(cameraPosition - vW);
        float fres = 0.15 + 0.85 * pow(1.0 - abs(dot(V, N)), 3.0);
        vec3 c = mix(vec3(0.012, 0.010, 0.005), uFog * 2.2, fres);
        float edge = max(1.0 - smoothstep(0.0, 0.35, vDepth), vWall);
        float foam = smoothstep(0.55, 0.85, noise(p * 6.0 + uTime * 1.6) * 0.6 + noise(p * 2.0 - uTime) * 0.4 + edge * 0.35) * (edge * 0.8 + uFlow * 0.07);
        c += vec3(0.07, 0.085, 0.08) * foam;
        vec3 l; float dist; float t = torchBeam(vW, l, dist);
        c += vec3(1.0, 0.92, 0.8) * t * (pow(max(dot(N, normalize(l + V)), 0.0), 160.0) * 0.9 + 0.012 + foam * 0.35);
        gl_FragColor = vec4(finish(c, vW), clamp(0.6 + vDepth * 0.25 + fres * 0.3 + foam, 0.0, 0.97));
      }`));
    this.root.add(this.surface);

    const fp: number[] = [], fuv: number[] = [], sp: number[] = [], seed: number[] = [];
    for (let n = 0; n < 7; n++) {
      const a = (n / 7) * Math.PI * 2 + 0.4, dx = Math.cos(a), dz = Math.sin(a);
      let d = 1;
      while (d < su.rx * 1.3 && w.field(su.x + dx * d, su.y + 2.5, su.z + dz * d) > 0) d += 0.2;
      if (d >= su.rx * 1.3) continue;
      const x = su.x + dx * (d - 0.35), z = su.z + dz * (d - 0.35), low = w.floorAt(x, z, su.y + 2.5);
      let top = su.y + 2.5;
      while (top < su.y + 9 && w.field(x, top + 0.3, z) > 0) top += 0.3;
      const wide = 0.35 + (n % 3) * 0.2, N = 10;
      const at = (t: number, side: number) => [x - dx * t * t * 0.7 - dz * side * wide * (0.6 + t * 0.6), top + (low - top) * t, z - dz * t * t * 0.7 + dx * side * wide * (0.6 + t * 0.6)];
      for (let i = 0; i < N; i++) for (const [t, s] of [[i, -1], [i + 1, -1], [i + 1, 1], [i, -1], [i + 1, 1], [i, 1]]) { fp.push(...at(t / N, s)); fuv.push((s + 1) / 2 + n, t / N); }
      for (let i = 0; i < 40; i++) { const p = at(1, ((i * 0.618) % 1) * 2 - 1); sp.push(p[0], p[1], p[2]); seed.push((i * 0.377 + n * 0.13) % 1); }
    }
    this.root.add(new THREE.Mesh(geo({ position: [fp, 3], uv: [fuv, 2] }), mat(
      `varying vec2 v; varying vec3 vW; void main(){ v = uv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      `${COMMON}
      uniform float uLevel, uFlow; varying vec2 v; varying vec3 vW;
      void main(){
        if (vW.y < uLevel) discard;
        float x = fract(v.x);
        float s = sin(x * 23.0 + floor(v.x) * 5.0 + sin(v.y * 9.0 - uTime * 7.0)) * sin(v.y * 31.0 - uTime * 16.0 + x * 11.0);
        float body = smoothstep(0.0, 0.3, x) * smoothstep(1.0, 0.7, x);
        vec3 l; float dist; float t = torchBeam(vW, l, dist);
        vec3 c = vec3(0.03, 0.045, 0.045) + vec3(0.05) * max(s, 0.0) + vec3(1.0, 0.92, 0.8) * t * 0.12;
        gl_FragColor = vec4(finish(c, vW), body * (0.35 + 0.4 * max(s, 0.0)) * uFlow);
      }`)));
    this.root.add(new THREE.Points(geo({ position: [sp, 3], seed: [seed, 1] }), mat(
      `attribute float seed; uniform float uTime, uLevel; varying float k; varying vec3 vW;
      void main(){ k = fract(uTime * 1.7 + seed); float a = seed * 40.0;
        vec3 p = position + vec3(cos(a) * k * 0.8, 0.0, sin(a) * k * 0.8); p.y = max(position.y, uLevel) + k * (1.0 - k) * 2.2;
        vW = p; vec4 m = viewMatrix * vec4(p, 1.0); gl_PointSize = 60.0 / -m.z; gl_Position = projectionMatrix * m; }`,
      `${COMMON}
      uniform float uFlow; varying float k; varying vec3 vW;
      void main(){ if (length(gl_PointCoord - 0.5) > 0.5) discard; gl_FragColor = vec4(finish(vec3(0.09, 0.11, 0.11), vW), (1.0 - k) * 0.7 * uFlow); }`)));

    const plank = new THREE.BoxGeometry(1.1, 0.07, 0.18), wood = new THREE.MeshBasicMaterial({ color: 0x0d0a06 });
    this.owned.push(plank, wood);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(plank, wood), a = i * 2.4, q = 0.15 + (i % 5) * 0.11;
      m.position.set(su.x + Math.cos(a) * su.rx * q, 0, su.z + Math.sin(a) * su.rz * q);
      m.userData = { a, low: w.floorAt(m.position.x, m.position.z, su.y + 1) };
      this.debris.push(m); this.root.add(m);
    }
    this.root.visible = false;
  }

  update(time: number, level: number, flow: number) {
    this.u.uLevel.value = level; this.u.uFlow.value = flow;
    this.root.visible = flow > 0.01 || level > -19;
    this.surface.visible = level > -19;
    for (const m of this.debris) {
      const a = m.userData.a as number, floats = level > m.userData.low;
      m.position.y = floats ? level + Math.sin(time * 2 + a) * 0.05 : (m.userData.low as number) + 0.05;
      m.rotation.set(floats ? Math.sin(time * 1.6 + a) * 0.12 : 0, a + (floats ? time * 0.08 : 0), floats ? Math.cos(time * 1.3 + a) * 0.08 : 0);
    }
  }
  dispose() { this.owned.forEach((o) => o.dispose()); }
}
