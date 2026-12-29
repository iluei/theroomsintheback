// A blister card of four AA cells lying flat on its back. Life size, vertex colours only, origin at the base.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const FONT: Record<string, string> = {
  A: "010101111101101", C: "111100100100111", D: "110101101101110", E: "111100110100111", H: "101101111101101",
  K: "101101110101101", P: "110101110100100", R: "110101110101101", S: "011100010001110", T: "111010010010010",
  U: "101101101101111", V: "101101101101010", Y: "101101010010010", "4": "101101111001001",
};

export function batteryPackGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, hex: number, x: number, y: number, z: number) => {
    const f = g.index ? g.toNonIndexed() : g;
    if (g.index) g.dispose();
    f.translate(x, y, z);
    const c = new THREE.Color(hex), n = f.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    f.setAttribute("color", new THREE.BufferAttribute(col, 3));
    parts.push(f);
  };
  const box = (w: number, h: number, d: number, hex: number, x: number, y: number, z: number) => add(new THREE.BoxGeometry(w, h, d), hex, x, y, z);
  const rod = (r: number, len: number, hex: number, x: number, y: number, z: number) => add(new THREE.CylinderGeometry(r, r, len, 12).rotateX(Math.PI / 2), hex, x, y, z);
  const text = (s: string, cx: number, z: number, px: number, hex: number) => {
    const left = cx - ((s.length * 4 - 1) * px) / 2;
    [...s].forEach((ch, n) => [...(FONT[ch] ?? "")].forEach((bit, k) => {
      if (bit === "1") add(new THREE.PlaneGeometry(px, px).rotateX(-Math.PI / 2), hex, left + (n * 4 + (k % 3) + 0.5) * px, 0.0023, z + Math.floor(k / 3) * px);
    }));
  };
  const RED = 0xb8161c, BLACK = 0x141416, SILVER = 0xb9bcc2, WHITE = 0xf2f0ea;

  box(0.09, 0.002, 0.11, RED, 0, 0.001, 0);
  box(0.022, 0.0003, 0.005, 0x2a0809, 0, 0.0021, -0.049);
  text("AA", 0.028, -0.048, 0.0016, WHITE);
  text("4 PACK", 0.028, -0.037, 0.0007, WHITE);
  text("SUPER", -0.013, -0.028, 0.0014, WHITE);
  text("HEAVY DUTY", 0, -0.018, 0.0016, WHITE);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.0175, y = 0.002 + 0.00725;
    rod(0.00725, 0.03, BLACK, x, y, 0.028);
    rod(0.00725, 0.019, SILVER, x, y, 0.0035);
    rod(0.0026, 0.0022, SILVER, x, y, -0.0071);
    rod(0.0064, 0.001, SILVER, x, y, 0.0435);
    box(0.002, 0.0003, 0.02, SILVER, x, y + 0.0072, 0.028);
  }
  const merged = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return merged;
}
