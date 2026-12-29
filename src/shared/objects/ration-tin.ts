// The Royal Ration tin every level uses. Vertex colours only; origin at the base.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** pass `stock` for the plain low-detail tin used on shelves */
export function rationTinGeometry(stock = false): THREE.BufferGeometry {
  const tin = (r: number, y: number, h: number, c: [number, number, number]) => {
    const g = new THREE.CylinderGeometry(r, r, h, stock ? 7 : 18).toNonIndexed().translate(0, y + h / 2, 0);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set(c, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  };
  const parts = [tin(0.043, 0.003, 0.079, [0.9, 0.7, 0.42]), tin(0.0465, 0, 0.012, [0.85, 0.85, 0.88]), tin(0.0465, 0.073, 0.012, [0.85, 0.85, 0.88]), tin(0.0446, 0.022, 0.04, [0.85, 0.41, 0.49])];
  if (stock) parts.splice(1, 2).forEach((p) => p.dispose());
  const merged = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return merged;
}
