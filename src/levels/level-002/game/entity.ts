// The Smiler: only a faint wet grin and uneven eyes in deep darkness, with a soft broken silhouette behind them.
import * as THREE from "three";

function makeFaceTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 512;
  const c = cv.getContext("2d")!;
  c.globalCompositeOperation = "lighter";
  const eye = (x: number, y: number, r: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r * 2);
    g.addColorStop(0, "#fff"); g.addColorStop(0.4, "#fff6d0"); g.addColorStop(0.55, "rgba(255,110,20,0.8)"); g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 2, 0, 6.283); c.fill();
  };
  eye(88, 180, 13); eye(172, 172, 12);
  const top = (t: number) => 214 + Math.sin(t * Math.PI) * 46, low = (t: number) => 214 + Math.sin(t * Math.PI) * 88;
  for (const [dx, col] of [[-4, "#f00"], [0, "#0f0"], [4, "#00f"]] as const) {
    c.fillStyle = col;
    for (let i = 0; i < 18; i++) {
      const a = 48 + i * 8.9 + dx, t = (i + 0.5) / 18, m = (top(t) + low(t)) / 2, l = (low(t) - top(t)) / 2;
      for (const [edge, tip] of [[top(t), m + l * 0.15], [low(t), m + l * 0.3]]) {
        c.beginPath(); c.moveTo(a, edge); c.lineTo(a + 8, edge); c.lineTo(a + 6, tip); c.lineTo(a + 2, tip); c.fill();
      }
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
function makeBodyTexture(): THREE.CanvasTexture {
  const W = 256, Hh = 512;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = Hh;
  const c = cv.getContext("2d")!;
  c.clearRect(0, 0, W, Hh);
  const g = c.createRadialGradient(128, 205, 8, 128, 205, 100);
  g.addColorStop(0, "rgba(0,0,0,0.8)"); g.addColorStop(0.7, "rgba(0,0,0,0.5)"); g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g; c.beginPath(); c.ellipse(128, 205, 62, 96, 0.04, 0, 6.283); c.fill();
  const g2 = c.createLinearGradient(0, 300, 0, 512);
  g2.addColorStop(0, "rgba(0,0,0,0.85)"); g2.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g2; c.beginPath(); c.moveTo(105, 300); c.quadraticCurveTo(30, 330, 20, 512); c.lineTo(236, 512); c.quadraticCurveTo(226, 330, 151, 300); c.closePath(); c.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export class Smiler {
  group = new THREE.Group();
  private bodyMat: THREE.MeshBasicMaterial;
  private faceMat: THREE.MeshBasicMaterial;
  private tex: THREE.Texture[];
  private geo = new THREE.PlaneGeometry(1.15, 2.3);
  alpha = 0;
  constructor() {
    const body = makeBodyTexture(), face = makeFaceTexture();
    this.tex = [body, face];
    this.bodyMat = new THREE.MeshBasicMaterial({ map: body, transparent: true, depthWrite: false, fog: false });
    this.faceMat = new THREE.MeshBasicMaterial({ map: face, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const b = new THREE.Mesh(this.geo, this.bodyMat), f = new THREE.Mesh(this.geo, this.faceMat);
    f.position.z = 0.01;
    b.renderOrder = 5; f.renderOrder = 6;
    this.group.add(b, f);
    this.group.visible = false;
  }
  place(x: number, z: number) { this.group.position.set(x, 1.15, z); }
  update(cam: THREE.Camera, t: number, alpha: number) {
    this.alpha = alpha;
    this.group.visible = alpha > 0.01;
    this.group.rotation.y = Math.atan2(cam.position.x - this.group.position.x, cam.position.z - this.group.position.z);
    const wet = 0.8 + 0.2 * Math.sin(t * 2.3) * Math.sin(t * 0.7);
    this.faceMat.opacity = alpha * wet * 0.7;
    this.bodyMat.opacity = alpha * 0.8;
    this.group.position.y = 1.15 + Math.sin(t * 0.6) * 0.015;
  }
  dispose() { this.geo.dispose(); this.bodyMat.dispose(); this.faceMat.dispose(); this.tex.forEach((t) => t.dispose()); }
}
