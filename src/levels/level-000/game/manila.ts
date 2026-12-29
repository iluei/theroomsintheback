import * as THREE from "three";

export const MANILA = { x: 6000, y: 40, z: 6000, half: 4 };

export function insideManila(px: number, pz: number, rad: number) {
  const lim = MANILA.half - rad - 0.05;
  let x = Math.max(-lim, Math.min(lim, px - MANILA.x)), z = Math.max(-lim, Math.min(lim, pz - MANILA.z));
  const d = Math.hypot(x, z), min = 0.85 + rad;
  if (d < min) { x = d ? (x / d) * min : min; z = d ? (z / d) * min : 0; }
  return { x: MANILA.x + x, z: MANILA.z + z, exit: false };
}

function texture(draw: (c: CanvasRenderingContext2D) => void, rx: number, ry: number) {
  const cv = document.createElement("canvas"); cv.width = cv.height = 256;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

const paper = (c: CanvasRenderingContext2D) => {
  c.fillStyle = "#d8caa5"; c.fillRect(0, 0, 256, 256);
  c.fillStyle = "#c2ad7e";
  for (const [x, y] of [[64, 64], [192, 64], [0, 192], [128, 192], [256, 192]]) for (const s of [-1, 1]) {
    c.beginPath(); c.moveTo(x, y - 52); c.bezierCurveTo(x + s * 14, y - 24, x + s * 48, y - 24, x + s * 26, y + 2); c.bezierCurveTo(x + s * 44, y + 26, x + s * 10, y + 24, x, y + 52); c.lineTo(x, y - 52); c.fill();
    c.beginPath(); c.arc(x + s * 36, y + 40, 6, 0, 7); c.fill();
  }
};

const planks = (c: CanvasRenderingContext2D) => {
  for (let i = 0; i < 8; i++) {
    c.fillStyle = `hsl(27,46%,${28 + ((i * 37) % 11)}%)`; c.fillRect(i * 32, 0, 32, 256);
    c.fillStyle = "rgba(40,18,5,0.55)"; c.fillRect(i * 32, 0, 1.5, 256); c.fillRect(i * 32, (i * 97) % 256, 32, 1.5);
    c.fillStyle = "rgba(60,30,10,0.18)"; for (let k = 0; k < 7; k++) c.fillRect(i * 32 + ((k * 13) % 30), (k * 53 + i * 29) % 256, 1, 60);
  }
};

export function buildManila(): THREE.Group {
  const g = new THREE.Group(); g.position.set(MANILA.x, MANILA.y, MANILA.z);
  const mat = (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(o);
  const wood = mat({ color: 0x6a3d1f }), dark = mat({ color: 0x44240f }), brass = mat({ color: 0xc9a04a }), sheet = mat({ color: 0xf1ead6 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); to.add(o); return o; };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, to?: THREE.Object3D) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, to);

  add(new THREE.PlaneGeometry(8, 8), mat({ map: texture(planks, 4, 3) }), 0, 0, 0).rotation.x = -Math.PI / 2;
  add(new THREE.PlaneGeometry(8, 8), mat({ color: 0xbfae8c }), 0, 3, 0).rotation.x = Math.PI / 2;
  const wall = mat({ map: texture(paper, 10, 3.75) });

  for (let s = 0; s < 4; s++) {
    const side = new THREE.Group(); side.rotation.y = (s * Math.PI) / 2; g.add(side);
    add(new THREE.PlaneGeometry(8, 3), wall, 0, 1.5, -4, side);
    box(8, 0.16, 0.06, dark, 0, 0.08, -3.97, side); box(8, 0.1, 0.06, wood, 0, 2.95, -3.97, side);
    box(1.16, 2.24, 0.06, dark, 0, 1.12, -3.97, side); box(0.98, 2.14, 0.06, wood, 0, 1.07, -3.94, side);
    for (const x of [-0.22, 0.22]) for (const [y, h] of [[0.5, 0.6], [1.22, 0.62], [1.82, 0.36]]) { box(0.32, h, 0.03, dark, x, y, -3.905, side); box(0.24, h - 0.08, 0.03, wood, x, y, -3.89, side); }
    add(new THREE.SphereGeometry(0.035, 10, 8), brass, 0.38, 1.02, -3.86, side);
    box(0.09, 0.13, 0.02, sheet, 1.3, 0.35, -3.98, side);
  }

  add(new THREE.CylinderGeometry(0.8, 0.8, 0.07, 8), wood, 0, 0.8, 0);
  add(new THREE.CylinderGeometry(0.83, 0.83, 0.025, 8), dark, 0, 0.77, 0);
  add(new THREE.CylinderGeometry(0.68, 0.68, 0.7, 8), wood, 0, 0.4, 0);
  add(new THREE.CylinderGeometry(0.72, 0.72, 0.1, 8), dark, 0, 0.05, 0);
  for (let i = 0; i < 8; i++) {
    const face = new THREE.Group(); face.rotation.y = ((i + 0.5) * Math.PI) / 4; g.add(face);
    box(0.36, 0.5, 0.02, dark, 0, 0.42, 0.632, face); box(0.28, 0.42, 0.02, wood, 0, 0.42, 0.645, face);
    add(new THREE.SphereGeometry(0.018, 8, 6), brass, 0.1, 0.45, 0.666, face);
  }
  for (let i = 0; i < 7; i++) box(0.21, 0.004, 0.3, sheet, Math.sin(i * 2.4) * 0.4, 0.838 + i * 0.001, Math.cos(i * 2.4) * 0.4).rotation.y = i * 1.3;

  const chair = () => {
    const c = new THREE.Group(); g.add(c);
    add(new THREE.CylinderGeometry(0.23, 0.23, 0.05, 16), wood, 0, 0.47, 0, c);
    for (const x of [-0.16, 0.16]) for (const z of [-0.16, 0.16]) add(new THREE.CylinderGeometry(0.022, 0.016, 0.46, 8), dark, x, 0.23, z, c);
    for (const x of [-0.17, 0.17]) add(new THREE.CylinderGeometry(0.02, 0.022, 0.55, 8), dark, x, 0.74, -0.17, c);
    add(new THREE.TorusGeometry(0.17, 0.024, 8, 16, Math.PI), dark, 0, 1.01, -0.17, c);
    for (const x of [-0.06, 0.06]) box(0.035, 0.52, 0.015, wood, x, 0.75, -0.17, c);
    add(new THREE.TorusGeometry(0.17, 0.012, 6, 20), dark, 0, 0.2, 0, c).rotation.x = Math.PI / 2;
    return c;
  };
  chair().position.set(0, 0, 1.05); g.children[g.children.length - 1].rotation.y = Math.PI;
  const fallen = chair(); fallen.position.set(-1.5, 0.24, -0.4); fallen.rotation.set(0, 0.7, Math.PI / 2);

  const glow = new THREE.MeshBasicMaterial({ color: 0xfff2d0 });
  for (const x of [-2, 2]) for (const z of [-2, 2]) {
    add(new THREE.CircleGeometry(0.16, 20), glow, x, 2.99, z).rotation.x = Math.PI / 2;
    const l = new THREE.PointLight(0xffe2b0, 5, 9, 1.6); l.position.set(x, 2.7, z); g.add(l);
  }
  g.add(new THREE.HemisphereLight(0xfff0d6, 0x3a2412, 0.55));
  g.visible = false;
  return g;
}

type Hit = (x: number, z: number) => boolean;

const flat = (x: number, z: number, face: number, hit: Hit) => [-0.6, 0, 0.6].every((u) => {
  const nx = Math.sin(face), nz = Math.cos(face), px = x + nz * u, pz = z - nx * u;
  return hit(px + nx * 0.15, pz + nz * 0.15) && !hit(px + nx * 0.55, pz + nz * 0.55);
});

export const wallHolds = (door: THREE.Object3D, hit: Hit) => flat(door.position.x, door.position.z, door.rotation.y, hit);

export function findDoorWall(px: number, pz: number, yaw: number, hit: Hit) {
  const ahead = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
  for (const turn of [0, Math.PI / 2, -Math.PI / 2]) {
    const a = ahead + turn, dx = -Math.sin(a), dz = -Math.cos(a);
    for (let d = 0.5; d < 16; d += 0.05) {
      if (!hit(px + dx * d, pz + dz * d)) continue;
      const x = px + dx * (d + 0.27), z = pz + dz * (d + 0.27);
      if (d > 4 && flat(x, z, a, hit)) return { x, z, face: a };
      break;
    }
  }
  return null;
}

export function buildManilaDoor(): THREE.Group {
  const g = new THREE.Group();
  const basic = (color: number) => new THREE.MeshBasicMaterial({ color });
  const trim = basic(0x3b2210), wood = basic(0x6a3d1f), panel = basic(0x55301a), brass = basic(0xc9a04a);
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); };
  box(1.16, 2.24, 0.05, trim, 0, 1.12, 0.01);
  box(0.98, 2.14, 0.05, wood, 0, 1.07, 0.035);
  for (const x of [-0.22, 0.22]) for (const [y, h] of [[0.5, 0.6], [1.22, 0.62], [1.82, 0.36]]) box(0.3, h, 0.02, panel, x, y, 0.065);
  box(0.06, 0.06, 0.06, brass, 0.38, 1.02, 0.09);
  g.visible = false;
  return g;
}
