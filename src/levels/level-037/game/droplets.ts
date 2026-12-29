// Water on the eyes after surfacing, as in Level 7: each bead bends the picture behind it.
import * as THREE from "three";

export class Droplets {
  amount = 0;
  private tex: THREE.FramebufferTexture | null = null;
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private size = new THREE.Vector2();
  private mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tC: { value: null }, uDrops: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
    uniform sampler2D tC; uniform float uDrops, uTime, uAspect; varying vec2 vUv;
    float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
    void main(){
      vec2 g = vec2(vUv.x*uAspect, vUv.y)*7.0; g.y += uTime*0.05*(h21(floor(g))+0.2); vec2 id = floor(g), f = fract(g)-0.5;
      float live = step(h21(id), uDrops); vec2 c = (vec2(h21(id+3.1), h21(id+7.7))-0.5)*0.3; float r = 0.08 + 0.19*h21(id+1.3);
      float m = (1.0 - smoothstep(0.7, 1.0, length(f-c)/r))*live;
      vec3 col = texture2D(tC, vUv + (f-c)*m*0.18*vec2(1.0/uAspect, 1.0)).rgb;
      col = mix(col, col*vec3(0.85,0.95,1.05) + vec3(0.03,0.04,0.05), m*0.5);
      gl_FragColor = vec4(col, 1.0);
    }`,
  });
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
  private scene = new THREE.Scene().add(this.quad);

  render(r: THREE.WebGLRenderer, t: number, under: boolean) {
    if (under || this.amount < 0.02) return;
    r.getDrawingBufferSize(this.size);
    const { x, y } = this.size;
    if (!this.tex || this.tex.image.width !== x || this.tex.image.height !== y) { this.tex?.dispose(); this.tex = new THREE.FramebufferTexture(x, y); }
    r.setRenderTarget(null);
    r.copyFramebufferToTexture(this.tex);
    const u = this.mat.uniforms; u.tC.value = this.tex; u.uDrops.value = this.amount; u.uTime.value = t; u.uAspect.value = x / y;
    r.render(this.scene, this.cam);
  }
  dispose() { this.tex?.dispose(); this.mat.dispose(); this.quad.geometry.dispose(); }
}
