
export type PropMat = "paint" | "wood" | "fabric" | "metal" | "enamel" | "screen" | "glass" | "water" | "glow" | "brick" | "leaf";
export interface PropKit {
  box(m: PropMat, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number): void;
  cyl(m: PropMat, axis: "x" | "y" | "z", cx: number, cy: number, cz: number, r: number, len: number, color: number, r2?: number): void;
  panel(m: PropMat, pts: [number, number, number][], from: [number, number, number], color: number): void;
  spot(x: number, y: number, z: number): void;
  rnd(): number;
}
export interface PropDef { w: number; d: number; h: number; solid: boolean; build(k: PropKit): void }

const legs = (k: PropKit, m: PropMat, x0: number, z0: number, x1: number, z1: number, h: number, t: number, c: number) => {
  for (const x of [x0, x1 - t]) for (const z of [z0, z1 - t]) k.box(m, x, 0, z, x + t, h, z + t, c);
};
const CLOTHS = [0x3d4a5c, 0x5c3a34, 0x49553a, 0x6a5a44, 0x2f4a4c, 0x55404f];
const WOODS = [0x7a5533, 0x5a3d28, 0x8d7250, 0x3f2d22];
const pick = (k: PropKit, a: number[]) => a[Math.floor(k.rnd() * a.length)];

function chair(k: PropKit, cx: number, cz: number, back: -1 | 1, wood: number) {
  legs(k, "wood", cx - 0.21, cz - 0.21, cx + 0.21, cz + 0.21, 0.44, 0.045, wood);
  k.box("wood", cx - 0.22, 0.44, cz - 0.22, cx + 0.22, 0.49, cz + 0.22, wood);
  const z = back < 0 ? cz - 0.205 : cz + 0.165;
  for (const x of [cx - 0.2, cx + 0.155]) k.box("wood", x, 0.49, z, x + 0.045, 0.95, z + 0.04, wood);
  k.box("wood", cx - 0.155, 0.84, z + 0.008, cx + 0.155, 0.93, z + 0.032, wood);
  k.box("wood", cx - 0.155, 0.66, z + 0.008, cx + 0.155, 0.71, z + 0.032, wood);
}
function drawers(k: PropKit, x0: number, x1: number, y0: number, y1: number, z: number, n: number, face: number) {
  const h = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    k.box("wood", x0 + 0.03, y0 + i * h + 0.02, z, x1 - 0.03, y0 + (i + 1) * h - 0.02, z + 0.018, face);
    k.box("metal", (x0 + x1) / 2 - 0.07, y0 + i * h + h / 2 - 0.012, z + 0.018, (x0 + x1) / 2 + 0.07, y0 + i * h + h / 2 + 0.012, z + 0.032, 0x8a8578);
  }
}
function sofaBody(k: PropKit, w: number) {
  const c = pick(k, CLOTHS), d = 0.9;
  legs(k, "wood", 0.04, 0.05, w - 0.04, d - 0.04, 0.08, 0.06, 0x2a1d14);
  k.box("fabric", 0.02, 0.08, 0.02, w - 0.02, 0.36, d - 0.02, c);
  k.box("fabric", 0.005, 0.36, 0.005, w - 0.005, 0.86, 0.24, c);
  for (const x of [0, w - 0.18]) { k.box("fabric", x, 0.36, 0.24, x + 0.18, 0.6, d, c); k.cyl("fabric", "z", x + 0.09, 0.6, 0.57, 0.088, 0.66, c); }
  const n = w > 1.4 ? 2 : 1, cw = (w - 0.38) / n;
  for (let i = 0; i < n; i++) {
    const x = 0.19 + i * cw;
    k.box("fabric", x + 0.008, 0.36, 0.25, x + cw - 0.008, 0.49, d - 0.01, c + 0x060606);
    k.box("fabric", x + 0.02, 0.49, 0.24, x + cw - 0.02, 0.8, 0.4, c + 0x040404);
  }
}
function cabinetRun(k: PropKit, w: number) {
  const body = k.rnd() < 0.5 ? 0xb8b2a0 : 0x6d7a70;
  k.box("paint", 0.02, 0, 0.02, w - 0.02, 0.1, 0.52, 0x1c1a18);
  k.box("paint", 0.01, 0.1, 0.01, w - 0.01, 0.86, 0.58, body);
  for (let x = 0; x + 0.6 <= w + 0.01; x += 0.6) {
    k.box("paint", x + 0.03, 0.14, 0.58, x + 0.57, 0.66, 0.598, body - 0x101010);
    k.box("paint", x + 0.03, 0.69, 0.58, x + 0.57, 0.83, 0.598, body - 0x101010);
    k.box("metal", x + 0.22, 0.745, 0.598, x + 0.38, 0.768, 0.612, 0x9a9a92);
    k.box("metal", x + 0.45, 0.38, 0.598, x + 0.475, 0.56, 0.612, 0x9a9a92);
  }
}

export const PROPS: Record<string, PropDef> = {
  sofa: { w: 2.0, d: 0.9, h: 0.86, solid: true, build: (k) => sofaBody(k, 2.0) },
  armchair: { w: 0.95, d: 0.9, h: 0.86, solid: true, build: (k) => sofaBody(k, 0.95) },
  coffee: { w: 1.0, d: 0.55, h: 0.45, solid: true, build: (k) => {
    const c = pick(k, WOODS);
    legs(k, "wood", 0.04, 0.04, 0.96, 0.51, 0.38, 0.055, c);
    k.box("wood", 0, 0.38, 0, 1.0, 0.43, 0.55, c);
    k.box("wood", 0.1, 0.16, 0.06, 0.9, 0.18, 0.49, c - 0x0a0806);
    k.box("paint", 0.2, 0.43, 0.14, 0.46, 0.455, 0.34, 0x8a3a30); k.box("paint", 0.22, 0.455, 0.16, 0.44, 0.475, 0.33, 0x2f4a6a);
    k.spot(0.72, 0.43, 0.3);
  } },
  tv: { w: 1.4, d: 0.5, h: 1.3, solid: true, build: (k) => {
    const c = pick(k, WOODS);
    legs(k, "wood", 0.03, 0.03, 1.37, 0.43, 0.08, 0.05, c);
    k.box("wood", 0, 0.08, 0, 1.4, 0.5, 0.46, c);
    drawers(k, 0.04, 0.68, 0.1, 0.48, 0.46, 1, c + 0x0c0806); drawers(k, 0.72, 1.36, 0.1, 0.48, 0.46, 1, c + 0x0c0806);
    k.box("paint", 0.52, 0.5, 0.12, 0.88, 0.525, 0.34, 0x111113);
    k.box("paint", 0.67, 0.525, 0.2, 0.73, 0.64, 0.242, 0x111113);
    k.box("paint", 0.14, 0.6, 0.18, 1.26, 1.28, 0.25, 0x0c0c0e);
    k.box("screen", 0.17, 0.63, 0.25, 1.23, 1.25, 0.262, 0x05070a);
  } },
  bookshelf: { w: 0.9, d: 0.33, h: 1.9, solid: true, build: (k) => {
    const c = pick(k, WOODS);
    k.box("wood", 0, 0, 0, 0.035, 1.86, 0.32, c); k.box("wood", 0.865, 0, 0, 0.9, 1.86, 0.32, c);
    k.box("wood", 0.035, 0.02, 0, 0.865, 1.86, 0.02, c - 0x100c08);
    for (let i = 0; i < 5; i++) {
      const y = 0.06 + i * 0.44;
      k.box("wood", 0.035, y - 0.03, 0.02, 0.865, y, 0.31, c);
      if (i < 4) for (let x = 0.05; x < 0.8; ) {
        const bw = 0.025 + k.rnd() * 0.04, bh = 0.22 + k.rnd() * 0.13;
        if (k.rnd() < 0.8) k.box("paint", x, y, 0.06, x + bw - 0.004, y + bh, 0.22 + k.rnd() * 0.06, pick(k, [0x6a2f2a, 0x2a4560, 0x8a7a55, 0x33503a, 0x2c2c30, 0xa89878]));
        x += bw;
      }
    }
    k.box("wood", -0.0, 1.86, 0, 0.9, 1.9, 0.325, c);
  } },
  floorlamp: { w: 0.45, d: 0.45, h: 1.6, solid: true, build: (k) => {
    k.cyl("metal", "y", 0.22, 0.015, 0.22, 0.15, 0.03, 0x3a3630);
    k.cyl("metal", "y", 0.22, 0.73, 0.22, 0.014, 1.4, 0x6a604a);
    k.cyl("fabric", "y", 0.22, 1.55, 0.22, 0.2, 0.26, 0xb5a27c, 0.13);
  } },
  bedD: { w: 1.7, d: 2.12, h: 1.05, solid: true, build: (k) => bed(k, 1.7) },
  bedS: { w: 1.05, d: 2.08, h: 1.05, solid: true, build: (k) => bed(k, 1.05) },
  nightstand: { w: 0.5, d: 0.47, h: 0.6, solid: true, build: (k) => {
    const c = pick(k, WOODS);
    legs(k, "wood", 0.02, 0.02, 0.48, 0.42, 0.1, 0.05, c);
    k.box("wood", 0.015, 0.1, 0.01, 0.485, 0.53, 0.43, c);
    drawers(k, 0.015, 0.485, 0.1, 0.53, 0.43, 2, c + 0x0a0604);
    k.box("wood", 0, 0.53, 0, 0.5, 0.565, 0.455, c);
    k.cyl("enamel", "y", 0.13, 0.63, 0.15, 0.045, 0.13, 0x7a8a86); k.cyl("fabric", "y", 0.13, 0.755, 0.15, 0.1, 0.12, 0xc9b68e, 0.065);
    k.spot(0.34, 0.565, 0.27);
  } },
  wardrobe: { w: 1.2, d: 0.73, h: 2.15, solid: true, build: (k) => {
    const c = pick(k, WOODS);
    k.box("wood", 0, 0, 0, 0.04, 2.1, 0.7, c); k.box("wood", 1.16, 0, 0, 1.2, 2.1, 0.7, c);
    k.box("wood", 0.04, 0, 0, 1.16, 0.08, 0.68, c - 0x080604);
    k.box("wood", 0.04, 0.08, 0, 1.16, 2.04, 0.02, c - 0x100c08);
    k.box("wood", -0.0, 2.1, 0, 1.2, 2.15, 0.725, c);
    for (const x of [0.045, 0.632]) {
      k.box("wood", x, 0.09, 0.68, x + 0.523, 2.09, 0.705, c + 0x080604);
      k.box("wood", x + 0.07, 0.25, 0.705, x + 0.453, 1.0, 0.714, c); k.box("wood", x + 0.07, 1.14, 0.705, x + 0.453, 1.9, 0.714, c);
    }
    for (const x of [0.53, 0.65]) k.box("metal", x, 0.98, 0.705, x + 0.02, 1.14, 0.722, 0xa89868);
  } },
  dresser: { w: 1.1, d: 0.52, h: 0.95, solid: true, build: (k) => {
    const c = pick(k, WOODS);
    legs(k, "wood", 0.02, 0.02, 1.08, 0.46, 0.09, 0.06, c);
    k.box("wood", 0.015, 0.09, 0.01, 1.085, 0.86, 0.47, c);
    drawers(k, 0.015, 1.085, 0.09, 0.86, 0.47, 3, c + 0x0a0604);
    k.box("wood", 0, 0.86, 0, 1.1, 0.9, 0.5, c);
    k.box("metal", 0.16, 0.9, 0.1, 0.34, 1.12, 0.125, 0x8a8070);
    k.spot(0.72, 0.9, 0.26);
  } },
  counter: { w: 2.4, d: 0.63, h: 1.15, solid: true, build: (k) => {
    cabinetRun(k, 2.4);
    k.box("enamel", 0, 0.86, 0, 0.66, 0.9, 0.63, 0x55524c); k.box("enamel", 1.14, 0.86, 0, 2.4, 0.9, 0.63, 0x55524c);
    k.box("enamel", 0.66, 0.86, 0, 1.14, 0.9, 0.14, 0x55524c); k.box("enamel", 0.66, 0.86, 0.52, 1.14, 0.9, 0.63, 0x55524c);
    k.box("metal", 0.66, 0.861, 0.14, 1.14, 0.875, 0.52, 0x747a7c);
    k.cyl("metal", "y", 0.9, 1.0, 0.09, 0.018, 0.2, 0xb0b4b4); k.box("metal", 0.893, 1.082, 0.098, 0.907, 1.11, 0.27, 0xb0b4b4);
    k.cyl("enamel", "y", 2.1, 0.96, 0.22, 0.055, 0.12, 0xa8a090);
    k.spot(1.6, 0.9, 0.3); k.spot(0.3, 0.9, 0.3);
  } },
  stove: { w: 0.7, d: 0.68, h: 1.05, solid: true, build: (k) => {
    k.box("paint", 0.02, 0, 0.02, 0.68, 0.06, 0.58, 0x1a1a1a);
    k.box("enamel", 0.01, 0.06, 0.01, 0.69, 0.88, 0.62, 0xc8c6bc);
    k.box("screen", 0.09, 0.22, 0.62, 0.61, 0.62, 0.63, 0x0a0a0c);
    k.cyl("metal", "x", 0.35, 0.69, 0.655, 0.012, 0.5, 0xaaaaaa);
    for (const x of [0.11, 0.57]) k.box("metal", x, 0.678, 0.62, x + 0.02, 0.702, 0.655, 0xaaaaaa);
    k.box("paint", 0, 0.88, 0, 0.7, 0.9, 0.64, 0x17181a);
    for (const x of [0.2, 0.5]) for (const z of [0.18, 0.46]) k.cyl("metal", "y", x, 0.91, z, 0.1, 0.02, 0x2a2a2c);
    k.box("enamel", 0, 0.9, 0, 0.7, 1.05, 0.05, 0xc8c6bc);
    for (let i = 0; i < 4; i++) k.cyl("paint", "z", 0.14 + i * 0.14, 0.95, 0.065, 0.022, 0.03, 0x222222);
  } },
  fridge: { w: 0.76, d: 0.72, h: 1.8, solid: true, build: (k) => {
    const c = k.rnd() < 0.8 ? 0xc9c9c2 : 0x8a9a92;
    k.box("paint", 0.03, 0, 0.03, 0.73, 0.04, 0.6, 0x151515);
    k.box("enamel", 0.005, 0.04, 0.005, 0.755, 1.78, 0.65, c);
    k.box("enamel", 0.012, 0.06, 0.65, 0.748, 1.2, 0.695, c); k.box("enamel", 0.012, 1.215, 0.65, 0.748, 1.77, 0.695, c);
    k.box("metal", 0.66, 0.75, 0.695, 0.69, 1.15, 0.72, 0x9a9a9a); k.box("metal", 0.66, 1.27, 0.695, 0.69, 1.55, 0.72, 0x9a9a9a);
    for (let i = 0; i < 4; i++) { const x = 0.1 + (i % 2) * 0.26 + k.rnd() * 0.12, y = 1.27 + Math.floor(i / 2) * 0.2 + k.rnd() * 0.06; k.box("paint", x, y, 0.695, x + 0.09, y + 0.11, 0.702, pick(k, [0xd8d0b0, 0x8ab0c0, 0xc87860, 0xa8c890])); }
  } },
  dining: { w: 1.7, d: 2.0, h: 0.96, solid: true, build: (k) => dining(k, false, false) },
  diningSet: { w: 1.7, d: 2.0, h: 0.96, solid: true, build: (k) => dining(k, true, false) },
  diningPulled: { w: 1.7, d: 2.0, h: 0.96, solid: true, build: (k) => dining(k, true, true) },
  toilet: { w: 0.5, d: 0.72, h: 0.82, solid: true, build: (k) => {
    k.box("enamel", 0.04, 0.42, 0.005, 0.46, 0.8, 0.2, 0xd8d8d2); k.box("enamel", 0.02, 0.8, 0, 0.48, 0.835, 0.215, 0xd8d8d2);
    k.box("enamel", 0.17, 0, 0.14, 0.33, 0.3, 0.45, 0xd0d0ca);
    k.box("enamel", 0.14, 0.3, 0.2, 0.36, 0.42, 0.3, 0xd0d0ca);
    k.cyl("enamel", "y", 0.25, 0.36, 0.48, 0.2, 0.12, 0xd8d8d2, 0.16); k.cyl("enamel", "y", 0.25, 0.435, 0.48, 0.215, 0.03, 0xe4e4de);
    k.cyl("metal", "x", 0.09, 0.73, 0.215, 0.012, 0.09, 0xaaaaaa);
  } },
  basin: { w: 0.7, d: 0.64, h: 1.85, solid: true, build: (k) => {
    cabinetRun(k, 0.6);
    k.box("enamel", 0, 0.86, 0, 0.68, 0.9, 0.62, 0xc4c4bc);
    k.box("enamel", 0.14, 0.9, 0.16, 0.54, 0.95, 0.2, 0xd8d8d2); k.box("enamel", 0.14, 0.9, 0.46, 0.54, 0.95, 0.5, 0xd8d8d2);
    k.box("enamel", 0.14, 0.9, 0.2, 0.18, 0.95, 0.46, 0xd8d8d2); k.box("enamel", 0.5, 0.9, 0.2, 0.54, 0.95, 0.46, 0xd8d8d2);
    k.cyl("metal", "y", 0.34, 0.98, 0.1, 0.016, 0.16, 0xc0c0c0);
    k.box("enamel", 0.02, 0.9, 0, 0.66, 1.15, 0.022, 0x9ab0ac);
    k.box("wood", 0.09, 1.15, 0, 0.59, 1.82, 0.03, 0x5a4a38); k.box("screen", 0.13, 1.19, 0.03, 0.55, 1.78, 0.042, 0x1a2a30);
    k.spot(0.62, 0.9, 0.3);
  } },
  bathtub: { w: 1.7, d: 0.78, h: 0.6, solid: true, build: (k) => {
    k.box("enamel", 0.03, 0, 0.03, 1.67, 0.12, 0.75, 0xc0c0b8);
    k.box("enamel", 0, 0.12, 0, 1.7, 0.58, 0.09, 0xd8d8d0); k.box("enamel", 0, 0.12, 0.69, 1.7, 0.58, 0.78, 0xd8d8d0);
    k.box("enamel", 0, 0.12, 0.09, 0.1, 0.58, 0.69, 0xd8d8d0); k.box("enamel", 1.6, 0.12, 0.09, 1.7, 0.58, 0.69, 0xd8d8d0);
    k.box("water", 0.1, 0.12, 0.09, 1.6, 0.4, 0.69, 0x1c2c2c);
    k.cyl("metal", "y", 0.05, 0.68, 0.39, 0.018, 0.2, 0xb8b8b8); k.box("metal", 0.05, 0.75, 0.381, 0.22, 0.78, 0.399, 0xb8b8b8);
  } },
  shoes: { w: 0.9, d: 0.34, h: 0.14, solid: false, build: (k) => {
    for (let i = 0; i < 3; i++) {
      const c = pick(k, [0x2a1c12, 0x151517, 0x6a3030, 0x9a9488]), len = i === 2 ? 0.18 : 0.27;
      for (const x of [0.03 + i * 0.3, 0.15 + i * 0.3]) { k.box("paint", x, 0, 0.03, x + 0.095, 0.025, 0.03 + len, 0x0e0c0a); k.box("fabric", x + 0.005, 0.025, 0.035, x + 0.09, 0.07, 0.025 + len, c); k.box("fabric", x + 0.008, 0.07, 0.038, x + 0.087, 0.12, 0.03 + len * 0.45, c); }
    }
  } },
  hallTable: { w: 0.9, d: 0.36, h: 0.85, solid: true, build: (k) => {
    const c = pick(k, WOODS);
    legs(k, "wood", 0.03, 0.03, 0.87, 0.31, 0.66, 0.045, c);
    k.box("wood", 0.02, 0.66, 0.02, 0.88, 0.76, 0.32, c); drawers(k, 0.02, 0.88, 0.66, 0.76, 0.32, 1, c + 0x080604);
    k.box("wood", 0, 0.76, 0, 0.9, 0.8, 0.355, c);
    k.cyl("enamel", "y", 0.18, 0.9, 0.17, 0.06, 0.2, 0x5a7a80, 0.04);
    k.spot(0.6, 0.8, 0.18);
  } },
  washer: { w: 0.66, d: 0.67, h: 0.9, solid: true, build: (k) => {
    k.box("enamel", 0, 0, 0, 0.66, 0.9, 0.62, 0xc6c6c0);
    k.cyl("metal", "z", 0.33, 0.42, 0.63, 0.21, 0.02, 0x8a8a8a); k.cyl("screen", "z", 0.33, 0.42, 0.648, 0.15, 0.016, 0x0a1014);
    k.box("paint", 0.04, 0.74, 0.62, 0.62, 0.86, 0.632, 0x9a9a94); k.cyl("paint", "z", 0.5, 0.8, 0.646, 0.035, 0.028, 0x333333);
    k.spot(0.3, 0.9, 0.3);
  } },
  workbench: { w: 1.7, d: 0.65, h: 1.6, solid: true, build: (k) => {
    legs(k, "wood", 0.03, 0.03, 1.67, 0.6, 0.84, 0.08, 0x54402a);
    k.box("wood", 0.06, 0.24, 0.06, 1.64, 0.28, 0.57, 0x5a472e);
    k.box("wood", 0, 0.84, 0, 1.7, 0.9, 0.65, 0x6e5534);
    k.box("wood", 0.05, 0.9, 0, 1.65, 1.6, 0.025, 0x50402c);
    for (let i = 0; i < 6; i++) { const x = 0.14 + i * 0.25; k.box("metal", x, 1.15, 0.025, x + 0.03, 1.48, 0.042, 0x6a6e70); k.box("wood", x - 0.012, 1.05, 0.025, x + 0.042, 1.15, 0.055, 0x7a3a28); }
    k.box("metal", 0.2, 0.9, 0.3, 0.5, 1.02, 0.46, 0x7a2a22);
    k.spot(1.2, 0.9, 0.35);
  } },
  shelves: { w: 1.3, d: 0.45, h: 1.85, solid: true, build: (k) => {
    for (const x of [0, 1.26]) for (const z of [0, 0.41]) k.box("metal", x, 0, z, x + 0.04, 1.85, z + 0.04, 0x585c5e);
    for (let i = 0; i < 4; i++) {
      const y = 0.12 + i * 0.52;
      k.box("metal", 0.04, y, 0.005, 1.26, y + 0.025, 0.445, 0x666a6c);
      if (i < 3) for (let x = 0.08; x < 1.0; x += 0.4) if (k.rnd() < 0.75) {
        const h = 0.16 + k.rnd() * 0.2, c = pick(k, [0x7a6038, 0x8a7048, 0x3a4a5a, 0x6a3a30]);
        k.box("paint", x, y + 0.025, 0.07, x + 0.32, y + 0.025 + h, 0.37, c); k.box("paint", x + 0.13, y + 0.025 + h, 0.07, x + 0.19, y + 0.031 + h, 0.37, 0xa89870);
      }
    }
    k.spot(0.65, 1.705, 0.22);
  } },
  boxes: { w: 0.9, d: 0.6, h: 0.9, solid: true, build: (k) => {
    const b = (x: number, y: number, z: number, w: number, h: number, d: number) => { k.box("paint", x, y, z, x + w, y + h, z + d, 0x7a5f3a); k.box("paint", x + w * 0.42, y + h, z, x + w * 0.58, y + h + 0.006, z + d, 0xa08a60); };
    b(0, 0, 0.02, 0.45, 0.36, 0.5); b(0.47, 0, 0.05, 0.42, 0.45, 0.45); b(0.06, 0.366, 0.08, 0.36, 0.3, 0.36);
  } },

  patio: { w: 1.9, d: 1.9, h: 0.95, solid: true, build: (k) => {
    k.cyl("metal", "y", 0.95, 0.36, 0.95, 0.035, 0.72, 0x3a3e40); k.cyl("metal", "y", 0.95, 0.015, 0.95, 0.25, 0.03, 0x3a3e40);
    k.cyl("enamel", "y", 0.95, 0.735, 0.95, 0.5, 0.03, 0x9aa29c);
    chair(k, 0.95, 0.26, -1, 0x6a7a70); chair(k, 0.95, 1.64, 1, 0x6a7a70);
  } },
  barbecue: { w: 1.0, d: 0.6, h: 1.2, solid: true, build: (k) => {
    legs(k, "metal", 0.12, 0.08, 0.88, 0.52, 0.65, 0.04, 0x2a2a2c);
    k.box("metal", 0.14, 0.2, 0.1, 0.86, 0.23, 0.5, 0x3a3a3c);
    k.box("paint", 0.08, 0.65, 0.05, 0.92, 0.9, 0.55, 0x151617); k.cyl("paint", "x", 0.5, 0.9, 0.3, 0.24, 0.8, 0x1a1b1d);
    k.cyl("metal", "x", 0.5, 0.98, 0.56, 0.016, 0.5, 0x9a9a9a);
    for (const x of [0.28, 0.7]) k.box("metal", x, 0.95, 0.5, x + 0.02, 1.0, 0.57, 0x9a9a9a);
    k.box("wood", 0, 0.82, 0.1, 0.08, 0.85, 0.5, 0x6a4a2a); k.box("wood", 0.92, 0.82, 0.1, 1.0, 0.85, 0.5, 0x6a4a2a);
  } },
  vegbed: { w: 2.2, d: 1.1, h: 0.6, solid: true, build: (k) => {
    k.box("wood", 0, 0, 0, 2.2, 0.26, 0.07, 0x4a3522); k.box("wood", 0, 0, 1.03, 2.2, 0.26, 1.1, 0x4a3522);
    k.box("wood", 0, 0, 0.07, 0.07, 0.26, 1.03, 0x4a3522); k.box("wood", 2.13, 0, 0.07, 2.2, 0.26, 1.03, 0x4a3522);
    k.box("paint", 0.07, 0, 0.07, 2.13, 0.2, 1.03, 0x1c130b);
    for (let x = 0.22; x < 2.05; x += 0.3) for (const z of [0.3, 0.78]) {
      const h = 0.1 + k.rnd() * 0.24;
      k.box("leaf", x - 0.01, 0.2, z - 0.01, x + 0.01, 0.2 + h, z + 0.01, 0x42602a);
      k.box("leaf", x - 0.09, 0.2 + h, z - 0.05, x + 0.09, 0.215 + h, z + 0.05, 0x38642c); k.box("leaf", x - 0.04, 0.215 + h, z - 0.1, x + 0.04, 0.228 + h, z + 0.1, 0x467030);
    }
  } },
  shed: { w: 2.6, d: 2.0, h: 2.45, solid: true, build: (k) => {
    const c = pick(k, [0x6a4a34, 0x4a5a50, 0x705a40]);
    k.box("wood", 0, 0, 0, 2.6, 0.08, 2.0, 0x34281c);
    for (let x = 0; x < 2.55; x += 0.2) { k.box("wood", x + 0.004, 0.08, 0, x + 0.196, 2.1, 0.06, c); if (x < 0.75 || x > 1.65) k.box("wood", x + 0.004, 0.08, 1.94, x + 0.196, 2.1, 2.0, c); }
    k.box("wood", 0, 0.08, 0.06, 0.06, 2.1, 1.94, c - 0x0a0806); k.box("wood", 2.54, 0.08, 0.06, 2.6, 2.1, 1.94, c - 0x0a0806);
    k.box("wood", 0.82, 0.08, 1.945, 1.78, 2.0, 1.985, c - 0x201810); k.box("wood", 0.9, 0.3, 1.985, 1.7, 0.4, 2.005, c); k.box("wood", 0.9, 1.6, 1.985, 1.7, 1.7, 2.005, c);
    k.box("metal", 1.62, 1.0, 1.985, 1.68, 1.1, 2.02, 0x555555);
    k.box("paint", -0.08, 2.1, -0.08, 2.68, 2.18, 2.1, 0x24262a); k.box("paint", 0.1, 2.18, 0.1, 2.5, 2.27, 1.9, 0x1e2024); k.box("paint", 0.4, 2.27, 0.4, 2.2, 2.36, 1.6, 0x24262a);
  } },
  washline: { w: 3.2, d: 0.5, h: 1.95, solid: false, build: (k) => {
    for (const x of [0, 3.12]) { k.box("metal", x, 0, 0.22, x + 0.08, 1.9, 0.3, 0x6a7072); k.box("metal", x, 1.9, 0.02, x + 0.08, 1.95, 0.5, 0x6a7072); }
    for (const z of [0.05, 0.45]) k.box("metal", 0.08, 1.91, z, 3.12, 1.922, z + 0.012, 0x8a8a8a);
    for (let x = 0.35; x < 2.6; x += 0.62) if (k.rnd() < 0.7) {
      const h = 0.45 + k.rnd() * 0.5, c = pick(k, [0xb8b4a8, 0x6a7890, 0x905850, 0x788068]);
      k.box("fabric", x, 1.91 - h, 0.052, x + 0.45, 1.91, 0.064, c); k.box("wood", x + 0.04, 1.89, 0.043, x + 0.06, 1.95, 0.073, 0x9a7a50); k.box("wood", x + 0.39, 1.89, 0.043, x + 0.41, 1.95, 0.073, 0x9a7a50);
    }
  } },
  swing: { w: 2.4, d: 1.4, h: 2.2, solid: true, build: (k) => {
    for (const x of [0, 2.32]) { for (const z of [0.05, 1.27]) k.box("metal", x, 0, z, x + 0.08, 0.9, z + 0.08, 0x6a3028); k.box("metal", x, 0.9, 0.05, x + 0.08, 0.96, 1.35, 0x6a3028); k.box("metal", x, 0.96, 0.66, x + 0.08, 2.12, 0.74, 0x6a3028); }
    k.box("metal", -0.02, 2.12, 0.65, 2.42, 2.2, 0.75, 0x7a382c);
  } },
  mailbox: { w: 0.3, d: 0.5, h: 1.35, solid: true, build: (k) => {
    k.box("wood", 0.11, 0, 0.21, 0.19, 1.02, 0.29, 0x4a3828);
    const c = pick(k, [0x2a2c30, 0x5a2a24, 0x24405a, 0x8a8a84]);
    k.box("metal", 0.04, 1.02, 0.02, 0.26, 1.18, 0.46, c); k.cyl("metal", "z", 0.15, 1.18, 0.24, 0.11, 0.44, c);
    k.box("metal", 0.07, 1.05, 0.46, 0.23, 1.2, 0.472, c + 0x101010); k.box("metal", 0.26, 1.1, 0.16, 0.272, 1.32, 0.19, 0xa03028); k.box("metal", 0.26, 1.24, 0.19, 0.272, 1.32, 0.27, 0xa03028);
  } },
  bin: { w: 0.66, d: 0.72, h: 1.12, solid: true, build: (k) => {
    const c = pick(k, [0x1e3a2a, 0x24282c, 0x1c2c44]);
    for (const x of [0.04, 0.56]) k.cyl("paint", "x", x + 0.03, 0.09, 0.1, 0.09, 0.05, 0x101010);
    k.box("paint", 0.06, 0.04, 0.08, 0.6, 1.02, 0.66, c); k.box("paint", 0.02, 1.02, 0.04, 0.64, 1.1, 0.7, c + 0x0a0a0a);
    k.box("paint", 0.1, 0.96, 0.02, 0.56, 1.0, 0.08, 0x151515); k.box("paint", 0.08, 0.6, 0.66, 0.58, 0.64, 0.674, c + 0x101010);
  } },
  car: { w: 1.85, d: 4.3, h: 1.5, solid: true, build: (k) => car(k, false) },
  carCrushed: { w: 1.85, d: 4.3, h: 1.2, solid: true, build: (k) => car(k, true) },
  burnedStrider: { w: 3.0, d: 3.0, h: 0.6, solid: false, build: () => {} },
  deadSwimmer: { w: 0.9, d: 0.9, h: 0.25, solid: false, build: () => {} },
  dust: { w: 1.5, d: 1.5, h: 0.2, solid: false, build: (k) => {
    k.cyl("paint", "y", 0.75, 0.04, 0.75, 0.56, 0.08, 0x75726c, 0.16);
    k.cyl("paint", "y", 0.66, 0.053, 0.84, 0.34, 0.106, 0x7c7973, 0.05);
    k.cyl("paint", "y", 0.88, 0.032, 0.66, 0.3, 0.064, 0x706d68, 0.08);
    for (let i = 0; i < 26; i++) { const a = (i + k.rnd() * 0.3) * 0.2417, r = 0.63 + k.rnd() * 0.08, x = 0.75 + Math.cos(a) * r, z = 0.75 + Math.sin(a) * r, w = 0.02 + k.rnd() * 0.03; if (!(x > 1.18 && z < 0.62) && !(x < 0.45 && z > 1.05)) k.box("paint", x, 0, z, x + w, 0.008, z + 0.02, 0x85827e); }
    k.box("paint", 1.3, 0, 0.35, 1.38, 0.014, 0.51, 0x0c0c0e); k.box("screen", 1.31, 0.014, 0.36, 1.37, 0.02, 0.5, 0x1a2430);
    for (const x of [0.14, 0.24]) { k.box("metal", x, 0, 1.2, x + 0.075, 0.012, 1.212, 0x9a9070); k.box("metal", x, 0, 1.255, x + 0.075, 0.012, 1.267, 0x9a9070); k.box("metal", x, 0, 1.212, x + 0.012, 0.012, 1.255, 0x9a9070); k.box("metal", x + 0.063, 0, 1.212, x + 0.075, 0.012, 1.255, 0x9a9070); }
    k.box("metal", 0.215, 0, 1.23, 0.24, 0.01, 1.24, 0x9a9070); k.box("metal", 0.14, 0, 1.267, 0.15, 0.012, 1.34, 0x9a9070);
    k.spot(0.22, 0, 0.25);
  } },
};

function bed(k: PropKit, w: number) {
  const wood = pick(k, WOODS), cloth = pick(k, CLOTHS), d = 2.1;
  legs(k, "wood", 0.02, 0.02, w - 0.02, d - 0.04, 0.16, 0.09, wood);
  k.box("wood", 0.005, 0.16, 0.08, w - 0.005, 0.34, d - 0.03, wood);
  k.box("wood", 0, 0.16, 0, w, 1.02, 0.08, wood); k.box("wood", 0, 1.02, 0, w, 1.07, 0.095, wood);
  k.box("fabric", 0.04, 0.34, 0.09, w - 0.04, 0.52, d - 0.06, 0xbdb8aa);
  k.box("fabric", 0.025, 0.52, 0.66, w - 0.025, 0.575, d - 0.05, cloth);
  k.box("fabric", 0.015, 0.36, 0.7, 0.04, 0.52, d - 0.05, cloth); k.box("fabric", w - 0.04, 0.36, 0.7, w - 0.015, 0.52, d - 0.05, cloth);
  k.box("fabric", 0.03, 0.575, 0.62, w - 0.03, 0.6, 0.82, 0xc8c4b6);
  const n = w > 1.3 ? 2 : 1, pw = (w - 0.2) / n;
  for (let i = 0; i < n; i++) { const x = 0.1 + i * pw; k.box("fabric", x + 0.04, 0.52, 0.14, x + pw - 0.04, 0.63, 0.55, 0xd0ccc0); k.box("fabric", x + 0.1, 0.63, 0.2, x + pw - 0.1, 0.665, 0.49, 0xd0ccc0); }
}
function dining(k: PropKit, set: boolean, pulled: boolean) {
  const c = pick(k, WOODS);
  legs(k, "wood", 0.2, 0.52, 1.5, 1.48, 0.72, 0.07, c);
  k.box("wood", 0.15, 0.72, 0.47, 1.55, 0.76, 1.53, c);
  chair(k, 0.5, 0.26, -1, c); chair(k, 1.2, 0.26, -1, c); chair(k, 0.5, 1.74, 1, c);
  chair(k, pulled ? 1.42 : 1.2, pulled ? 1.77 : 1.74, 1, c);
  if (set) {
    for (const x of [0.5, 1.2]) for (const z of [0.68, 1.32]) {
      k.cyl("enamel", "y", x, 0.768, z, 0.125, 0.016, 0xd6d2c6);
      k.box("metal", x - 0.19, 0.76, z - 0.1, x - 0.17, 0.768, z + 0.1, 0xb0b0b0); k.box("metal", x + 0.17, 0.76, z - 0.1, x + 0.19, 0.768, z + 0.1, 0xb0b0b0);
      k.cyl("glass", "y", x + 0.16, 0.815, z + 0.15, 0.033, 0.11, 0x9ab8b8);
    }
    k.cyl("enamel", "y", 0.85, 0.82, 1.0, 0.09, 0.12, 0x8a4a3a, 0.13);
  }
  k.spot(0.85, 0.76, set ? 0.66 : 1.0);
}
type P3 = [number, number, number];
const CX = 0.925, AXLES = [0.82, 3.42], WHEEL = 0.32, ARCH = 0.39;
const BODY: P3[] = [[0.03, 0.74, 0.8], [0.12, 0.82, 0.9], [0.5, 0.87, 0.94], [1.05, 0.88, 0.93], [2.0, 0.88, 0.91], [3.0, 0.88, 0.9], [3.5, 0.87, 0.84], [4.0, 0.83, 0.77], [4.18, 0.78, 0.71], [4.27, 0.7, 0.62]];
const along = (z: number, i: 1 | 2) => {
  let n = 1; while (n < BODY.length - 1 && BODY[n][0] < z) n++;
  const a = BODY[n - 1], b = BODY[n], t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0])));
  return a[i] + (b[i] - a[i]) * t;
};
const sill = (z: number) => AXLES.reduce((y, c) => (Math.abs(z - c) < ARCH ? Math.max(y, WHEEL + Math.sqrt(ARCH * ARCH - (z - c) ** 2)) : y), 0.27);

function car(k: PropKit, crushed: boolean) {
  const c = pick(k, [0x4a1d1d, 0x1c2e48, 0x5a5e62, 0x23382c, 0x9a988e, 0x151618]);
  const glass = 0x101a22, black = 0x0c0c0d;
  const zs = [...new Set([...BODY.map((b) => b[0]), ...AXLES.flatMap((a) => [-1, -0.92, -0.7, -0.38, 0, 0.38, 0.7, 0.92, 1].map((q) => a + q * ARCH))])].sort((a, b) => a - b);
  const section = (z: number, side: number): P3[] => {
    const w = along(z, 1), top = along(z, 2), low = sill(z);
    return [[0, low], [0.015, Math.max(low + 0.02, 0.4)], [0, Math.max(low + 0.05, 0.66)], [0.025, top - 0.07], [0.1, top]]
      .map(([inset, y]): P3 => [CX + side * (w - inset), y, z]);
  };
  for (let i = 1; i < zs.length; i++) {
    const za = zs[i - 1], zb = zs[i], mid: P3 = [CX, 0.6, (za + zb) / 2];
    for (const side of [-1, 1]) {
      const a = section(za, side), b = section(zb, side);
      for (let j = 1; j < a.length; j++) k.panel("enamel", [a[j - 1], b[j - 1], b[j], a[j]], mid, j === 1 ? c - (c & 0x070707) : c);
      k.panel("paint", [a[0], b[0], [CX + side * 0.55, b[0][1], zb], [CX + side * 0.55, a[0][1], za]], [CX, 2, mid[2]], black);
    }
    k.panel("enamel", [section(za, -1)[4], section(za, 1)[4], section(zb, 1)[4], section(zb, -1)[4]], mid, c);
  }
  for (const z of [zs[0], zs[zs.length - 1]]) {
    const l = section(z, -1), r = section(z, 1);
    for (let j = 1; j < l.length; j++) k.panel("enamel", [l[j - 1], r[j - 1], r[j], l[j]], [CX, 0.6, 2.1], c);
  }
  k.box("paint", CX - 0.55, 0.24, 0.3, CX + 0.55, 0.45, 4.0, black);

  const roof = crushed ? 1.04 : 1.45, belt = 0.9;
  const P = (side: number, z: number, up: number): P3 => [CX + side * (0.8 - 0.17 * up), belt + (roof - belt) * up, z];
  const inside: P3 = [CX, (belt + roof) / 2, 2.1];
  const base = [0.92, 3.2], top = [1.42, 2.62];
  k.panel("screen", [P(-1, base[0], 0), P(1, base[0], 0), P(1, top[0], 1), P(-1, top[0], 1)], inside, glass);
  k.panel("screen", [P(-1, base[1], 0), P(1, base[1], 0), P(1, top[1], 1), P(-1, top[1], 1)], inside, glass);
  k.panel("enamel", [P(-1, top[0], 1), P(1, top[0], 1), [CX + 0.5, roof + 0.05, 2.02], [CX - 0.5, roof + 0.05, 2.02]], inside, c);
  k.panel("enamel", [[CX - 0.5, roof + 0.05, 2.02], [CX + 0.5, roof + 0.05, 2.02], P(1, top[1], 1), P(-1, top[1], 1)], inside, c);
  for (const s of [-1, 1]) {
    k.panel("enamel", [P(s, top[0], 1), [CX + s * 0.5, roof + 0.05, 2.02], P(s, top[1], 1), P(s, 2.02, 1)], inside, c);
    k.panel("screen", [P(s, base[0], 0), P(s, base[1], 0), P(s, top[1], 1), P(s, top[0], 1)], inside, glass);
    const out = (p: P3): P3 => [p[0] + s * 0.008, p[1], p[2]];
    const strip = (z0: number, u0: number, z1: number, u1: number, wide: number) => k.panel("enamel", [out(P(s, z0, u0)), out(P(s, z0 + wide, u0)), out(P(s, z1 + wide, u1)), out(P(s, z1, u1))], inside, c);
    strip(base[0], 0, top[0], 1, 0.17); strip(2.04, 0, 2.0, 1, 0.08); strip(base[1] - 0.07, 0, top[1] - 0.07, 1, 0.07);
    strip(top[0], 0.9, top[0], 1, top[1] - top[0]);
    const x = CX + s * 0.882;
    for (const z of [1.2, 2.08, 3.08]) k.box("paint", x - 0.004, 0.43, z, x + 0.004, 0.88, z + 0.012, black);
    for (const z of [1.34, 2.22]) k.box("metal", x - 0.014, 0.76, z, x + 0.014, 0.79, z + 0.15, 0x8a8e92);
    k.box("paint", Math.min(x - s * 0.095, x + s * 0.03), 0.945, 3.035, Math.max(x - s * 0.095, x + s * 0.03), 0.975, 3.07, black);
    k.box("enamel", x + s * 0.0 - 0.04, 0.93, 2.99, x + 0.04, 1.06, 3.08, c);
  }
  for (const s of [-1, 1]) for (const z of AXLES) {
    const x = CX + s * 0.76;
    k.cyl("paint", "x", x, WHEEL, z, WHEEL, 0.22, black);
    k.cyl("paint", "x", x + s * 0.113, WHEEL, z, 0.25, 0.012, 0x1c1c1e);
    k.cyl("metal", "x", x + s * 0.122, WHEEL, z, 0.2, 0.012, 0xa4a8ac);
    k.cyl("paint", "x", x + s * 0.129, WHEEL, z, 0.15, 0.008, 0x2a2c2e);
    k.box("metal", x + s * 0.1365 - 0.0055, WHEEL - 0.16, z - 0.022, x + s * 0.1365 + 0.0055, WHEEL + 0.16, z + 0.022, 0xa4a8ac);
    k.box("metal", x + s * 0.1315 - 0.0055, WHEEL - 0.022, z - 0.16, x + s * 0.1315 + 0.0055, WHEEL + 0.022, z + 0.16, 0xa4a8ac);
    k.cyl("metal", "x", x + s * 0.142, WHEEL, z, 0.05, 0.012, 0xc0c4c8);
  }
  k.box("paint", CX - 0.34, 0.46, 4.26, CX + 0.34, 0.6, 4.282, black);
  for (const y of [0.49, 0.53, 0.57]) k.box("metal", CX - 0.32, y, 4.282, CX + 0.32, y + 0.012, 4.288, 0x8a8e92);
  for (const s of [-1, 1]) {
    k.box("screen", CX + s * 0.5 - 0.13, 0.49, 4.255, CX + s * 0.5 + 0.13, 0.6, 4.283, 0xaab4b8);
    k.box("enamel", CX + s * 0.53 - 0.14, 0.66, 0.012, CX + s * 0.53 + 0.14, 0.79, 0.04, 0x7a1010);
    k.box("enamel", CX + s * 0.66 - 0.04, 0.68, 0.006, CX + s * 0.66 + 0.04, 0.77, 0.012, 0xb86a14);
  }
  for (const [z0, z1] of [[-0.0, 0.09], [4.2, 4.3]]) k.box("paint", CX - 0.73, 0.33, z0, CX + 0.73, 0.47, z1, 0x1a1b1d);
  k.box("enamel", CX - 0.22, 0.58, 0.012, CX + 0.22, 0.69, 0.028, 0xc8c4a0);
  k.box("enamel", CX - 0.22, 0.35, 4.3, CX + 0.22, 0.45, 4.306, 0xc8c8c0);
  if (crushed) {
    k.box("enamel", 0.45, roof + 0.02, 1.7, 1.3, roof + 0.09, 2.3, c - (c & 0x070707));
    k.box("glass", 0.5, 0.945, 0.3, 1.3, 0.952, 0.7, 0x8ab0b0);
  }
}
