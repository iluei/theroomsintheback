// The Smiler: only a faint wet grin and uneven eyes in deep darkness, with a soft broken silhouette behind them.
import * as THREE from "three";

function makeFaceTexture(): THREE.CanvasTexture {
  const W = 256, Hh = 512;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = Hh;
  const c = cv.getContext("2d")!;
  c.clearRect(0, 0, W, Hh);
  c.globalCompositeOperation = "lighter";
  const eye = (x: number, y: number, rx: number, ry: number, tilt: number, a: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, rx * 2.6);
    g.addColorStop(0, `rgba(235,230,200,${0.9 * a})`); g.addColorStop(0.35, `rgba(200,195,160,${0.35 * a})`); g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rx * 2.6, ry * 2.6, tilt, 0, 6.283); c.fill();
    c.fillStyle = `rgba(250,248,225,${0.95 * a})`; c.beginPath(); c.ellipse(x, y, rx, ry, tilt, 0, 6.283); c.fill();
    c.fillStyle = `rgba(0,0,0,${0.5 * a})`; c.beginPath(); c.ellipse(x + rx * 0.15, y + ry * 0.1, rx * 0.34, ry * 0.5, tilt, 0, 6.283); c.fill();
  };
  eye(104, 190, 9, 13, -0.12, 0.8); eye(150, 181, 6.5, 8.5, 0.2, 0.6);
  c.strokeStyle = "rgba(230,225,195,0.5)"; c.lineWidth = 2;
  const grin = (t: number) => ({ x: 78 + t * 100, y: 236 + Math.sin(t * Math.PI) * 24 - (t - 0.5) * 8 });
  c.beginPath(); for (let i = 0; i <= 40; i++) { const p = grin(i / 40); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); } c.stroke();
  for (let i = 0; i < 46; i++) {
    const t = (i + 0.5 + Math.sin(i * 7.3) * 0.2) / 46, p = grin(t);
    const l = 4 + 5 * Math.sin(t * Math.PI) + Math.sin(i * 3.1) * 1.5;
    c.strokeStyle = `rgba(236,232,205,${0.55 + 0.3 * Math.sin(i * 1.7)})`;
    c.lineWidth = 1 + (i % 3 === 0 ? 0.4 : 0);
    c.beginPath(); c.moveTo(p.x, p.y - 1); c.lineTo(p.x + Math.sin(i) * 1.2, p.y - l); c.stroke();
    c.beginPath(); c.moveTo(p.x + 1.5, p.y + 3); c.lineTo(p.x + 1.5 + Math.cos(i) * 1.2, p.y + 3 + l * 0.9); c.stroke();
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
