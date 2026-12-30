import * as THREE from "three";

function noise3D() {
  const N = 64, data = new Uint8Array(N * N * N);
  let s = 23;
  const grids = [4, 8, 16, 32].map((n) => ({ n, v: Array.from({ length: n * n * n }, () => (s = (s * 16807) % 2147483647) / 2147483647) }));
  const ease = (q: number) => q * q * (3 - 2 * q), mix = THREE.MathUtils.lerp;
  for (let z = 0, at = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, at++) {
    let sum = 0, amp = 0.53;
    for (const { n, v } of grids) {
      const u = (x / N) * n, w = (y / N) * n, d = (z / N) * n, i = u | 0, j = w | 0, k = d | 0, a = ease(u - i), b = ease(w - j), c = ease(d - k);
      const g = (p: number, q: number, r: number) => v[((r % n) * n + (q % n)) * n + (p % n)];
      sum += amp * mix(mix(mix(g(i, j, k), g(i + 1, j, k), a), mix(g(i, j + 1, k), g(i + 1, j + 1, k), a), b),
        mix(mix(g(i, j, k + 1), g(i + 1, j, k + 1), a), mix(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), a), b), c);
      amp *= 0.5;
    }
    data[at] = sum * 255;
  }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

const vertex = "varying vec2 uvs; void main(){ uvs = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const fragment = `precision highp sampler3D;
uniform sampler3D noise; uniform sampler2D depth; uniform mat4 unproject, world; uniform vec3 eye, core, bolt; uniform float time, amount, flash;
varying vec2 uvs;
float N(vec3 p){ return texture(noise, p).r; }
float air(vec3 p, out float tone){
  vec3 c = p - core; float r = length(c.xz);
  // everything turns about the body, hardest close in
  float turn = 3.2*exp(-r/55.0) + time*(0.035 + 0.16*exp(-r/45.0)) - c.y*0.012;
  float cs = cos(turn), sn = sin(turn);
  vec3 q = vec3(cs*c.x - sn*c.z, c.y, sn*c.x + cs*c.z) + vec3(core.x, 0.0, core.z);
  vec3 wind = vec3(time*0.9, -time*0.25, time*0.5);
  float warp = N((q + wind*2.0)*0.0061) - 0.5;
  float big = N((q + wind)*vec3(0.0093, 0.017, 0.0093) + warp*0.55);
  float fine = N((q - wind*1.7)*0.036 + warp*0.8);
  float d = big*0.72 + fine*0.28;
  float arms = 0.5 + 0.5*sin(atan(c.z, c.x)*3.0 + r*0.095 + time*0.55 + warp*5.0);
  float near = exp(-r*r/5200.0);
  float sag = 24.0*exp(-r*r/2600.0)*arms;
  float top = smoothstep(40.0 - sag, 66.0 - sag*0.6, p.y) * (1.0 - smoothstep(92.0, 122.0, p.y));
  float over = smoothstep(0.43, 0.68, d + near*0.07 + (arms - 0.5)*near*0.16) * top * (1.0 - smoothstep(90.0, 300.0, r));
  float rags = smoothstep(0.5, 0.72, d + (arms - 0.5)*0.3) * near * smoothstep(4.0, 30.0, p.y) * (1.0 - smoothstep(48.0, 70.0, p.y));
  float low = exp(-max(p.y, 0.0)/(4.5 + near*9.0*arms)) * smoothstep(0.34, 0.66, d + near*(arms - 0.5)*0.35);
  // the body shoulders the cloud aside, so it shows through in part
  float hole = smoothstep(0.45, 1.35, length((c - vec3(0.0, 57.0, 0.0))/vec3(19.0, 17.0, 19.0)));
  over *= mix(0.22, 1.0, hole); rags *= mix(0.3, 1.0, hole);
  tone = clamp((p.y - 34.0)/62.0 + (d - 0.52)*2.4 + (fine - 0.5)*0.8, 0.0, 1.0);
  return over*0.11 + rags*0.045 + low*0.028;
}
void main(){
  vec4 h = unproject * vec4(uvs*2.0 - 1.0, texture(depth, uvs).x*2.0 - 1.0, 1.0);
  vec3 ray = (world * vec4(h.xyz/h.w, 1.0)).xyz - eye; float far = min(length(ray), 330.0); ray = normalize(ray);
  float jit = fract(52.98*fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
  vec3 sum = vec3(0.0); float through = 1.0, t = 1.0 + jit*3.0;
  for (int i = 0; i < 56; i++) {
    if (t > far || through < 0.03) break;
    float len = min(2.2 + t*0.045, far - t + 0.01), tone;
    vec3 p = eye + ray*t;
    float d = air(p, tone) * amount;
    if (d > 0.0004) {
      float a = 1.0 - exp(-d*len);
      vec3 col = mix(vec3(0.016,0.018,0.022), vec3(0.225,0.232,0.25), tone*tone) + vec3(0.55,0.6,0.72) * flash * exp(-distance(p, bolt)/22.0);
      sum += through*a*col; through *= 1.0 - a;
    }
    t += len;
  }
  gl_FragColor = vec4(sum, 1.0 - through);
}`;

export class Storm {
  private depth = new THREE.WebGLRenderTarget(2, 2, { depthTexture: new THREE.DepthTexture(2, 2) });
  private fog = new THREE.WebGLRenderTarget(2, 2);
  private only = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private screen = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad = new THREE.PlaneGeometry(2, 2);
  private noise = noise3D();
  private march = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, depthTest: false, depthWrite: false, uniforms: {
    noise: { value: this.noise }, depth: { value: this.depth.depthTexture }, unproject: { value: new THREE.Matrix4() }, world: { value: new THREE.Matrix4() },
    eye: { value: new THREE.Vector3() }, core: { value: new THREE.Vector3() }, time: { value: 0 }, amount: { value: 0 }, flash: { value: 0 }, bolt: { value: new THREE.Vector3() } } });
  private lay = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: "uniform sampler2D map; varying vec2 uvs; void main(){ gl_FragColor = texture2D(map, uvs); }",
    uniforms: { map: { value: this.fog.texture } }, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  private mesh = new THREE.Mesh(this.quad, this.march);
  private size = new THREE.Vector2();
  private strike = 0;
  private wait = 12;
  constructor() { this.mesh.frustumCulled = false; }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, core: THREE.Vector3, time: number, amount: number, dt: number) {
    if (amount < 0.01) return false;
    renderer.getDrawingBufferSize(this.size).multiplyScalar(0.45).floor();
    if (this.depth.width !== this.size.x || this.depth.height !== this.size.y) { this.depth.setSize(this.size.x, this.size.y); this.fog.setSize(this.size.x, this.size.y); }
    const hidden: THREE.Object3D[] = [];
    scene.traverseVisible((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (o instanceof THREE.Sprite || o instanceof THREE.Points || (m && !Array.isArray(m) && !m.depthWrite)) hidden.push(o);
    });
    hidden.forEach((o) => (o.visible = false));
    const bg = scene.background; scene.background = null; scene.overrideMaterial = this.only;
    renderer.setRenderTarget(this.depth); renderer.clear(); renderer.render(scene, camera);
    scene.overrideMaterial = null; scene.background = bg; hidden.forEach((o) => (o.visible = true));

    let struck = false;
    const u = this.march.uniforms;
    this.strike -= dt; this.wait -= dt;
    if (this.wait < 0 && amount > 0.5) {
      this.wait = 6 + Math.random() * 30; this.strike = 0.5; struck = true;
      u.bolt.value.set(core.x + (Math.random() - 0.5) * 90, 62 + Math.random() * 25, core.z + (Math.random() - 0.5) * 90);
    }
    u.flash.value = this.strike > 0 ? this.strike * (Math.sin(this.strike * 60) > -0.2 ? 1.6 : 0.3) : 0;
    u.unproject.value.copy(camera.projectionMatrixInverse); u.world.value.copy(camera.matrixWorld);
    camera.getWorldPosition(u.eye.value); u.core.value.copy(core); u.time.value = time; u.amount.value = amount;
    this.mesh.material = this.march;
    renderer.setRenderTarget(this.fog); renderer.render(this.mesh, this.screen);
    renderer.setRenderTarget(null);
    const auto = renderer.autoClear; renderer.autoClear = false;
    this.mesh.material = this.lay; renderer.render(this.mesh, this.screen);
    renderer.autoClear = auto;
    return struck;
  }
  dispose() { this.depth.depthTexture?.dispose(); this.depth.dispose(); this.fog.dispose(); this.noise.dispose(); this.quad.dispose(); this.march.dispose(); this.lay.dispose(); this.only.dispose(); }
}
