// The Almond Water bottle every level uses (original design). Vertex colours only; origin at the base.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type RGB = [number, number, number];
export const ALMOND_COLORS: Record<"water" | "label" | "trim" | "ink" | "nut" | "cap", RGB> = {
  water: [0.77, 0.68, 0.47], label: [0.88, 0.81, 0.58], trim: [0.5, 0.36, 0.17], ink: [0.3, 0.17, 0.08], nut: [0.62, 0.38, 0.18], cap: [0.66, 0.54, 0.3],
};
const R = 0.033;
const FONT: Record<string, string> = {
  A: "010101111101101", L: "100100100100111", M: "101111111101101", O: "111101101101111", N: "110101101101101",
  D: "110101101101110", W: "101101111111101", T: "111010010010010", E: "111100110100111", R: "110101110101101",
};

function paint(g: THREE.BufferGeometry, c: RGB) {
  const flat = g.index ? g.toNonIndexed() : g;
  if (g.index) g.dispose();
  const n = flat.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(c, i * 3);
  flat.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return flat;
}
const lathe = (pts: [number, number][], c: RGB) => paint(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 20), c);
function patch(x0: number, x1: number, y0: number, y1: number, out: number, c: RGB, turn: number) {
  const r = R + out, n = Math.max(1, Math.ceil((x1 - x0) / 0.002));
  const p = (x: number, y: number) => [Math.sin(x / r + turn) * r, y, Math.cos(x / r + turn) * r];
  const pos: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n;
    pos.push(...[p(a, y0), p(b, y0), p(b, y1), p(a, y0), p(b, y1), p(a, y1)].flat());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return paint(g, c);
}

export function almondBottleStockGeometry(): THREE.BufferGeometry {
  const C = ALMOND_COLORS, low = (pts: [number, number][], c: RGB) => paint(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 8), c);
  const parts = [
    low([[0.001, 0], [R, 0.006], [R, 0.1], [0.023, 0.122], [0.022, 0.135]], C.water),
    low([[0.0245, 0.133], [0.0245, 0.152], [0.001, 0.152]], C.cap),
    low([[R + 0.0009, 0.02], [R + 0.0009, 0.093]], C.label),
  ];
  const merged = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

export function almondBottleGeometry(): THREE.BufferGeometry {
  const C = ALMOND_COLORS;
  const parts = [
    lathe([[0.001, 0], [0.029, 0], [R, 0.006], [R, 0.1], [0.03, 0.112], [0.023, 0.122], [0.022, 0.135], [0.001, 0.135]], C.water),
    lathe([[0.0245, 0.133], [0.0245, 0.149], [0.022, 0.152], [0.001, 0.152]], C.cap),
    lathe([[R + 0.0006, 0.018], [R + 0.0006, 0.095]], C.label),
    lathe([[R + 0.0009, 0.021], [R + 0.0009, 0.024]], C.trim),
    lathe([[R + 0.0009, 0.089], [R + 0.0009, 0.092]], C.trim),
  ];
  const px = 0.0018;
  for (const turn of [0, Math.PI]) {
    [0.3, 0.65, 0.9, 1, 0.95, 0.75, 0.45].forEach((w, i) => parts.push(patch(-w * 0.0075, w * 0.0075, 0.085 - (i + 1) * 0.0028, 0.085 - i * 0.0028, 0.0012, C.nut, turn)));
    ["ALMOND", "WATER"].forEach((word, line) => {
      const left = -((word.length * 4 - 1) * px) / 2, top = 0.058 - line * 7 * px;
      [...word].forEach((ch, n) => [...FONT[ch]].forEach((bit, k) => {
        if (bit !== "1") return;
        const x = left + (n * 4 + (k % 3)) * px, y = top - Math.floor(k / 3) * px;
        parts.push(patch(x, x + px, y - px, y, 0.0013, C.ink, turn));
      }));
    });
  }
  const merged = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return merged;
}
