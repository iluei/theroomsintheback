// what am i doing
import * as THREE from "three";

const vertexShader = "varying vec3 p, n, v; void main(){ p = position; vec4 w = modelViewMatrix*vec4(position,1.0); v = -w.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix*w; }";
const fragmentShader = `uniform float time, lock, power, soft; varying vec3 p, n, v;
void main(){
  float a = atan(p.y, p.x), d = p.z;
  float edge = pow(abs(dot(normalize(n), normalize(v))), soft);
  float streak = 0.72 + 0.18*sin(a*11.0 + time*0.7 + sin(a*5.0 - time*1.3)*2.0) + 0.12*sin(a*29.0 - time*2.1);
  float haze = 0.85 + 0.15*sin(d*38.0 - time*5.0 + sin(a*7.0)*3.0);
  float fall = (0.25 + 0.75*exp(-d*3.0)) * (1.0 - smoothstep(0.85, 1.0, d));
  vec3 col = mix(vec3(0.55,0.72,1.0), vec3(1.0,0.96,0.9), max(lock, exp(-d*9.0)));
  gl_FragColor = vec4(col * edge * streak * haze * fall * power * (1.0 + lock*1.6), 1.0);
}`;
const MOTES = 220;

export class WatcherBeam {
  readonly group = new THREE.Group();
  private shells: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private motes: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private pool: THREE.Sprite;
  private seeds = Array.from({ length: MOTES }, () => [Math.random(), Math.random() * 6.283, Math.sqrt(Math.random())]);

  constructor(glow: THREE.Texture) {
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
    const cone = new THREE.ConeGeometry(1, 1, 48, 12, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);
    this.shells = [[1, 0.16, 2.2], [0.55, 0.14, 1.6], [0.16, 0.5, 1.0]].map(([width, power, soft]) => {
      const m = new THREE.Mesh(cone.clone(), new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, vertexShader, fragmentShader,
        uniforms: { time: { value: 0 }, lock: { value: 0 }, power: { value: power }, soft: { value: soft } } }));
      m.userData.width = width; m.frustumCulled = false; this.group.add(m); return m;
    });
    cone.dispose();
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ ...add, map: glow, color: 0xb8bcc4, size: 0.13, opacity: 0.8 }));
    this.motes.frustumCulled = false; this.group.add(this.motes);
    this.pool = new THREE.Sprite(new THREE.SpriteMaterial({ ...add, map: glow, color: 0xcfe2ff }));
    this.group.add(this.pool);
  }
  update(from: THREE.Vector3, aim: THREE.Vector3, len: number, half: number, lock: number, time: number, landed: boolean) {
    this.group.position.copy(from);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), aim), r = Math.tan(half) * len;
    for (const m of this.shells) {
      m.quaternion.copy(q); m.scale.set(r * m.userData.width, r * m.userData.width, len);
      m.material.uniforms.time.value = time; m.material.uniforms.lock.value = lock;
    }
    const at = this.motes.geometry.getAttribute("position") as THREE.BufferAttribute, v = new THREE.Vector3();
    this.seeds.forEach(([d, a, rr], i) => {
      const k = (d + time * 0.025) % 1, w = a + time * 0.15;
      v.set(Math.cos(w) * rr * r * k, Math.sin(w) * rr * r * k, k * len).applyQuaternion(q);
      at.setXYZ(i, v.x, v.y - ((time * 0.3 + a) % 1) * 0.35, v.z);
    });
    at.needsUpdate = true;
    this.pool.visible = landed;
    this.pool.position.copy(aim).multiplyScalar(len - 0.25); this.pool.scale.setScalar(r * 1.7);
    this.pool.material.opacity = 0.3 + lock * 0.6;
  }
  dispose() {
    for (const m of this.shells) { m.geometry.dispose(); m.material.dispose(); }
    this.motes.geometry.dispose(); this.motes.material.dispose(); this.pool.material.dispose();
  }
}
