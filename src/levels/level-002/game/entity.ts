// The Smiler: white eyes and a wide toothy grin in deep darkness, with a soft broken silhouette behind them.
import * as THREE from "three";
import { smileTexture } from "../../../shared/entities/smiler";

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
  private faceGeo = new THREE.PlaneGeometry(0.8, 0.8);
  alpha = 0;
  constructor() {
    const body = makeBodyTexture(), face = smileTexture();
    this.tex = [body, face];
    this.bodyMat = new THREE.MeshBasicMaterial({ map: body, transparent: true, depthWrite: false, fog: false });
    this.faceMat = new THREE.MeshBasicMaterial({ map: face, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const b = new THREE.Mesh(this.geo, this.bodyMat), f = new THREE.Mesh(this.faceGeo, this.faceMat);
    f.position.set(0, 0.22, 0.01);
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
    this.faceMat.opacity = alpha * wet;
    this.bodyMat.opacity = alpha * 0.8;
    this.group.position.y = 1.15 + Math.sin(t * 0.6) * 0.015;
  }
  dispose() { this.geo.dispose(); this.faceGeo.dispose(); this.bodyMat.dispose(); this.faceMat.dispose(); this.tex.forEach((t) => t.dispose()); }
}
