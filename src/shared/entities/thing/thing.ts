import * as THREE from "three";
const paint = (g: THREE.BufferGeometry, c: [number, number, number]) => {
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.deleteAttribute("uv"); return g.index ? g.toNonIndexed() : g;
};
export function thingBodyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const body = new THREE.SphereGeometry(0.5, 28, 18); body.scale(0.2, 0.26, 1); parts.push(paint(body, [0.018, 0.022, 0.03]));
  const tail = new THREE.ConeGeometry(0.1, 0.5, 10); tail.rotateX(-Math.PI / 2); tail.translate(0, 0, -0.62); parts.push(paint(tail, [0.015, 0.018, 0.026]));
  const fin = new THREE.BoxGeometry(0.01, 0.34, 0.2); fin.translate(0, 0.0, -0.9); parts.push(paint(fin, [0.02, 0.022, 0.03]));
  const dorsal = new THREE.ConeGeometry(0.06, 0.32, 6); dorsal.translate(0, 0.38, -0.1); parts.push(paint(dorsal, [0.02, 0.024, 0.032]));
  for (const s of [-1, 1]) { const pf = new THREE.BoxGeometry(0.28, 0.01, 0.16); pf.rotateZ(s * 0.4); pf.translate(s * 0.2, -0.1, 0.1); parts.push(paint(pf, [0.02, 0.022, 0.03])); }
  return merge(parts);
}
export function thingEyesGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) { const e = new THREE.SphereGeometry(0.035, 10, 8); e.translate(s * 0.095, 0.06, 0.4); parts.push(paint(e, [0.55, 0.85, 0.7])); }
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const d = new THREE.SphereGeometry(0.008, 5, 4); d.translate(s * 0.1, -0.02, 0.3 - i * 0.09); parts.push(paint(d, [0.3, 0.5, 0.5])); }
  return merge(parts);
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0; for (const p of parts) n += p.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array as Float32Array, o * 3); nor.set(p.attributes.normal.array as Float32Array, o * 3);
    col.set(p.attributes.color.array as Float32Array, o * 3); o += p.attributes.position.count; p.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}
