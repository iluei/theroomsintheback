
export interface Painted { size: number; rgb: Uint8ClampedArray; height: Uint8ClampedArray }

const hash = (x: number, y: number, s: number) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const mod = (a: number, n: number) => ((a % n) + n) % n;
const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const noise = (u: number, v: number, px: number, py: number, s: number) => {
  const x = u * px, y = v * py, i = Math.floor(x), j = Math.floor(y);
  let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
  const i0 = mod(i, px), i1 = mod(i + 1, px), j0 = mod(j, py), j1 = mod(j + 1, py);
  const lo = hash(i0, j0, s) + (hash(i1, j0, s) - hash(i0, j0, s)) * a, hi = hash(i0, j1, s) + (hash(i1, j1, s) - hash(i0, j1, s)) * a;
  return lo + (hi - lo) * b;
};
const fbm = (u: number, v: number, p: number, s: number) => noise(u, v, p, p, s) * 0.55 + noise(u, v, p * 2, p * 2, s + 1) * 0.3 + noise(u, v, p * 4, p * 4, s + 2) * 0.15;
const cells = (u: number, v: number, n: number, s: number): [number, number, number] => {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const ci = mod(i + di, n), cj = mod(j + dj, n);
    const d = Math.hypot(i + di + hash(ci, cj, s) - x, j + dj + hash(ci, cj, s + 1) - y);
    if (d < d1) { d2 = d1; d1 = d; id = hash(ci, cj, s + 2); } else if (d < d2) d2 = d;
  }
  return [d1, d2 - d1, id];
};

type Texel = [number, number, number, number];
const tone = (v: number, h: number, warm = 0): Texel => [v + warm, v, v - warm, h];

const courses = (u: number, v: number, rows: number, cols: number, base: number, s: number, ragged: number): Texel => {
  const row = Math.floor(v * rows), fy = v * rows - row;
  const x = u * cols + (row & 1) * 0.5 + (noise(u, 0, cols, 1, s + row) - 0.5) * ragged;
  const col = mod(Math.floor(x), cols), fx = x - Math.floor(x), id = hash(col, row, s);
  const gap = smooth(0, 0.035, Math.min(fx, 1 - fx)), lip = smooth(0, 0.09, fy);
  const grit = fbm(u, v, 64, s + 3), moss = smooth(0.66, 0.84, fbm(u, v, 5, s + 7)) * 0.55 * (1 - fy * 0.5);
  const l = (base * (0.72 + id * 0.55) + (grit - 0.5) * 55) * (0.45 + 0.55 * gap) * (0.5 + 0.5 * lip) * (1 - 0.18 * smooth(0.65, 1, fy));
  return [l * (1 - moss * 0.3) + (id > 0.85 ? 12 : 0), l * (1 + moss * 0.08), l * (1 - moss * 0.35), clamp((1 - fy * 0.75) * gap * lip + (grit - 0.5) * 0.25)];
};

const planks = (u: number, v: number, n: number, base: number, s: number): Texel => {
  const i = Math.floor(u * n), fx = u * n - i, id = hash(i, 0, s);
  const vv = v + hash(i, 1, s);
  const bend = (noise(u, vv % 1, n * 2, 3, s + 2) - 0.5) * 1.6;
  const grain = noise((u * n * 9 + bend) / (n * 9), vv % 1, n * 9, 4, s + 3);
  const fine = noise(u, v, 256, 24, s + 4);
  const seam = smooth(0, 0.035, Math.min(fx, 1 - fx)) * smooth(0, 0.006, mod(vv, 1));
  const l = (base * (0.82 + id * 0.3) + (grain - 0.5) * 70 + (fine - 0.5) * 30) * (0.4 + 0.6 * seam);
  return [l * (1.03 + id * 0.03), l, l * (0.95 - id * 0.04), clamp(seam * 0.8 + grain * 0.2)];
};

type Paint = { size: number; depth: number; at: (u: number, v: number) => Texel };
export const SURFACES: Record<string, Paint> = {
  brick: { size: 512, depth: 0.014, at: (u, v) => {
    const row = Math.floor(v * 16), wob = (fbm(u, v, 40, 11) - 0.5);
    const fy = v * 16 - row + wob * 0.12, x = u * 5 + (row & 1) * 0.5 + wob * 0.04, col = mod(Math.floor(x), 5), fx = x - Math.floor(x);
    const brick = smooth(0.02, 0.05, Math.min(fx, 1 - fx)) * smooth(0.06, 0.15, Math.min(fy, 1 - fy));
    const id = hash(col, row, 5), id2 = hash(col, row, 6), grain = fbm(u, v, 80, 12), pit = smooth(0.74, 0.86, noise(u, v, 150, 150, 13));
    const burnt = id2 > 0.86 ? 0.62 : id2 < 0.1 ? 1.25 : 1;
    const l = (135 + id * 70 + (grain - 0.5) * 80 + (fbm(u, v, 14, 14) - 0.5) * 55) * burnt * (1 - pit * 0.35);
    const m = (fbm(u, v, 128, 15) - 0.5) * 60, mix = (a: number, b: number) => a + (b - a) * brick;
    return [mix(175 + m, l * 1.04), mix(232 + m, l * (0.94 + id2 * 0.12)), mix(238 + m, l * 0.95), clamp(mix(0.15 + grain * 0.15, 0.78 + grain * 0.3 - pit * 0.3))];
  } },
  clap: { size: 512, depth: 0.026, at: (u, v) => {
    const row = Math.floor(v * 7), fy = v * 7 - row;
    const grain = noise(u, v, 12, 260, 21), lap = smooth(0, 0.05, fy);
    const joint = smooth(0, 0.004, Math.abs(mod(u - hash(row, 0, 22), 1) - 0.5));
    const peel = smooth(0.69, 0.72, fbm(u, v, 9, 23) + (noise(u, v, 30, 200, 24) - 0.5) * 0.18);
    const streak = smooth(0.5, 0.9, noise(u, v, 70, 3, 25)) * fy;
    const paint = 210 + hash(row, 1, 26) * 16 + (grain - 0.5) * 20 + (fbm(u, v, 48, 27) - 0.5) * 16;
    const l = (paint * (1 - peel) + (125 + (grain - 0.5) * 80) * peel) * (0.35 + 0.65 * lap) * (0.6 + 0.4 * joint) * (1 - streak * 0.22) * (1 - 0.2 * smooth(0.8, 1, fy));
    return [l, l * (1 - peel * 0.04), l * (1 - peel * 0.1 - streak * 0.04), clamp((1 - fy * 0.8) * lap * (0.5 + 0.5 * joint) + (grain - 0.5) * 0.08 - peel * 0.06)];
  } },
  shingle: { size: 512, depth: 0.03, at: (u, v) => courses(u, v, 8, 8, 185, 31, 0.5) },
  roof: { size: 512, depth: 0.04, at: (u, v) => courses(u, v, 12, 8, 128, 41, 0.08) },
  asphalt: { size: 512, depth: 0.012, at: (u, v) => {
    const [d, , id] = cells(u, v, 150, 51), stone = 1 - smooth(0.3, 0.62, d), [, edge] = cells(u + (fbm(u, v, 12, 52) - 0.5) * 0.12, v + (fbm(u, v, 12, 53) - 0.5) * 0.12, 4, 54);
    const crack = (1 - smooth(0.004, 0.022, edge)) * smooth(0.45, 0.6, fbm(u, v, 3, 55));
    const l = (86 + (fbm(u, v, 4, 56) - 0.5) * 42 + (noise(u, v, 256, 256, 57) - 0.5) * 30 + stone * (id * 85 - 24)) * (1 - crack * 0.65);
    return tone(l, clamp(0.35 + stone * 0.5 - crack * 0.5), id > 0.8 ? 6 : 0);
  } },
  gutter: { size: 512, depth: 0.012, at: (u, v) => {
    const [d, , id] = cells(u, v, 60, 61), grit = (1 - smooth(0.2, 0.5, d)) * smooth(0.45, 0.6, fbm(u, v, 5, 62));
    const l = 66 + (fbm(u, v, 7, 63) - 0.5) * 60 + (noise(u, v, 200, 200, 64) - 0.5) * 24 + grit * (id * 90 - 20);
    return tone(l, clamp(0.3 + grit * 0.6), 4);
  } },
  stone: { size: 512, depth: 0.008, at: (u, v) => {
    const pit = smooth(0.76, 0.86, noise(u, v, 170, 170, 71)), grain = noise(u, v, 256, 256, 72), damp = smooth(0.48, 0.72, fbm(u, v, 4, 73));
    const [, edge] = cells(u + (fbm(u, v, 9, 74) - 0.5) * 0.18, v + (fbm(u, v, 9, 75) - 0.5) * 0.18, 3, 76);
    const crack = (1 - smooth(0.003, 0.012, edge)) * smooth(0.5, 0.65, fbm(u, v, 3, 77));
    const l = (186 + (fbm(u, v, 24, 78) - 0.5) * 34 + (grain - 0.5) * 38) * (1 - damp * 0.22) * (1 - pit * 0.3) * (1 - crack * 0.45);
    return tone(l, clamp(0.65 + (grain - 0.5) * 0.25 - pit * 0.5 - crack * 0.5), 3);
  } },
  gravel: { size: 512, depth: 0.03, at: (u, v) => {
    const [d, gap, id] = cells(u, v, 46, 81), r = smooth(0, 0.16, gap), l = (58 + id * 120 + (noise(u, v, 180, 180, 82) - 0.5) * 34) * (0.35 + 0.65 * r);
    return tone(l, clamp(r * (1 - d * 0.55)), (id - 0.5) * 16);
  } },
  wood: { size: 512, depth: 0.007, at: (u, v) => planks(u, v, 8, 198, 101) },
  floor: { size: 512, depth: 0.004, at: (u, v) => planks(u, v, 10, 180, 111) },
  bark: { size: 256, depth: 0.02, at: (u, v) => {
    const ridge = 1 - Math.abs(noise(u + (fbm(u, v, 6, 121) - 0.5) * 0.12, v, 22, 5, 122) * 2 - 1), l = 70 + ridge * 120 + (noise(u, v, 100, 100, 123) - 0.5) * 50;
    return tone(l, ridge, 4);
  } },
  plaster: { size: 512, depth: 0.004, at: (u, v) => {
    const grain = fbm(u, v, 96, 131), damp = smooth(0.55, 0.8, fbm(u, v, 3, 132));
    const l = 218 + (grain - 0.5) * 26 + (fbm(u, v, 8, 133) - 0.5) * 18 - (mod(u * 8, 1) < 0.3 ? 11 : 0);
    return [l - damp * 18, l - damp * 26, l - damp * 46, grain];
  } },
};

export function paintSurface(p: Paint): Painted {
  const { size, at } = p, rgb = new Uint8ClampedArray(size * size * 4), height = new Uint8ClampedArray(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, t = at((x + 0.5) / size, (y + 0.5) / size);
    rgb[i * 4] = t[0]; rgb[i * 4 + 1] = t[1]; rgb[i * 4 + 2] = t[2]; rgb[i * 4 + 3] = 255;
    height[i] = t[3] * 255;
  }
  return { size, rgb, height };
}
