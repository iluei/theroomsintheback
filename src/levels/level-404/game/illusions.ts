// The frozen dev panel (forced perspective): the dev overlay turns into an object in the world once you stand still.
import * as THREE from "three";

const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const FRAG = "varying vec2 vUv; uniform sampler2D map; void main(){ gl_FragColor = texture2D(map, vUv); }";

export class FrozenPanel {
  private mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null; private still = 0;
  constructor(private scene: THREE.Scene, private cam: THREE.PerspectiveCamera) {}
  update(dt: number, moving: boolean) {
    const el = document.getElementById("devpanel");
    if (!el) { this.drop(); return; }
    if (this.mesh) { el.style.visibility = "hidden"; return; }
    this.still = moving ? 0 : this.still + dt;
    if (this.still >= 1) this.pin(el);
  }
  idle(dt: number, moving: boolean) { this.drop(); this.still = moving ? 0 : this.still + dt; }
  private pin(el: HTMLElement) {
    const r = el.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight, S = 2;
    const cw = Math.max(2, Math.round(r.width * S)), ch = Math.max(2, Math.round(r.height * S));
    const cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
    const c = cv.getContext("2d")!;
    c.fillStyle = "rgba(35,35,35,0.62)"; c.fillRect(0, 0, cw, ch);
    c.font = `${11 * S}px 'Oxygen Mono', monospace`; c.textBaseline = "middle"; c.fillStyle = "#fff";
    c.shadowColor = "#000"; c.shadowOffsetX = S; c.shadowOffsetY = S; c.shadowBlur = 0;
    const maxW = cw - 16 * S, lines: string[] = [];
    for (const raw of el.innerText.split("\n")) {
      let cur = "";
      for (const chr of raw) { if (cur && c.measureText(cur + chr).width > maxW) { lines.push(cur); cur = chr; } else cur += chr; }
      lines.push(cur);
    }
    lines.forEach((t, i) => { const y = 4 * S + (i + 0.5) * 15 * S; if (y < ch) c.fillText(t, 8 * S, y); });
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
    const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: tex } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    const d = 0.2 * Math.pow(300, Math.random());
    const h = (2 * d * Math.tan((this.cam.fov * Math.PI) / 360)) / this.cam.zoom, w = h * this.cam.aspect;
    const m = new THREE.Mesh(new THREE.PlaneGeometry((r.width / W) * w, (r.height / H) * h), mat);
    m.position.set(((r.left + r.width / 2) / W - 0.5) * w, (0.5 - (r.top + r.height / 2) / H) * h, -d);
    this.cam.updateMatrixWorld(); m.position.applyMatrix4(this.cam.matrixWorld); m.quaternion.copy(this.cam.quaternion);
    m.frustumCulled = false; m.renderOrder = 999; this.scene.add(m); this.mesh = m; el.style.visibility = "hidden";
  }
  private drop() {
    if (!this.mesh) return;
    this.scene.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material.uniforms.map.value as THREE.Texture).dispose(); this.mesh.material.dispose(); this.mesh = null;
  }
  clear() {
    this.drop(); this.still = 0;
    const el = document.getElementById("devpanel"); if (el) el.style.visibility = "";
  }
}
