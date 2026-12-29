import * as THREE from "three";

const EYES = [[150, 150, 1], [362, 150, -1]];

export function drawSmile(c: CanvasRenderingContext2D) {
  c.shadowColor = "rgba(235,240,255,0.9)";
  c.fillStyle = "#f4f6f8";
  for (const [x, y, s] of EYES) {
    c.shadowBlur = 26;
    c.beginPath(); c.ellipse(x, y, 34, 46, s * -0.28, 0, 6.283); c.fill();
  }
  const top = (t: number) => [56 + 400 * t, 262 + Math.sin(t * Math.PI) * 62];
  const low = (t: number) => [56 + 400 * t, 262 + Math.sin(t * Math.PI) * 164];
  const lips = () => {
    c.beginPath();
    for (let i = 0; i <= 40; i++) { const [x, y] = top(i / 40); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    for (let i = 40; i >= 0; i--) { const [x, y] = low(i / 40); c.lineTo(x, y); }
    c.closePath();
  };
  c.shadowBlur = 30; lips(); c.fill();
  c.shadowBlur = 0;
  c.save(); lips(); c.clip();
  c.strokeStyle = "#000"; c.lineWidth = 5; c.lineJoin = "miter";
  c.beginPath();
  const teeth = 13;
  for (let i = 0; i <= teeth * 2; i++) {
    const t = i / (teeth * 2), a = top(t), b = low(t), k = i % 2 ? 0.7 : 0.3;
    const x = a[0], y = a[1] + (b[1] - a[1]) * k;
    if (i) c.lineTo(x, y); else c.moveTo(x, y);
  }
  c.stroke();
  c.lineWidth = 3;
  for (let i = 1; i < teeth * 2; i++) {
    const t = i / (teeth * 2), a = top(t), b = low(t), k = i % 2 ? 0.7 : 0.3, y = a[1] + (b[1] - a[1]) * k;
    c.beginPath(); c.moveTo(a[0], y); c.lineTo(a[0], i % 2 ? b[1] : a[1]); c.stroke();
  }
  c.restore();
}

export function smileTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas"); cv.width = 512; cv.height = 512;
  drawSmile(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
