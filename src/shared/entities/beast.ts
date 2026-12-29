// The Beast of Level 5: a tall horned shape, only ever seen far away. It makes no sound.
import * as THREE from "three";

export function beastTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = 128; c.height = 192; const g = c.getContext("2d")!; g.fillStyle = "#050403";
  g.beginPath(); g.ellipse(64, 70, 22, 34, 0, 0, 6.3); g.fill(); g.fillRect(52, 90, 24, 70); g.beginPath(); g.moveTo(52, 150); g.lineTo(34, 190); g.lineTo(52, 190); g.fill(); g.beginPath(); g.moveTo(76, 150); g.lineTo(94, 190); g.lineTo(76, 190); g.fill();
  g.strokeStyle = "#050403"; g.lineWidth = 5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(64 + s * 12, 40); g.bezierCurveTo(64 + s * 30, 10, 64 + s * 40, 20, 64 + s * 44, 2); g.stroke(); g.beginPath(); g.moveTo(52 + s * 10, 100); g.lineTo(64 + s * 44, 150); g.stroke(); }
  g.fillStyle = "#8a7a50"; g.fillRect(54, 62, 5, 3); g.fillRect(69, 62, 5, 3);
  return new THREE.CanvasTexture(c);
}

export function makeBeast(map: THREE.Texture): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  s.scale.set(1.5, 2.3, 1);
  return s;
}
