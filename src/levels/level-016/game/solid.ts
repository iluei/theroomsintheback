// Collision outlines taken from the drawn meshes, so the camera never gets inside a boulder or a trunk.
import { LANDMARK_TREE, MID_TREE, buildBoulder, buildTree } from "./geometry";
import type { Circle } from "./world";

const BINS = 48, cache = new Map<string, Float32Array>();
function outline(shape: string): Float32Array {
  let out = cache.get(shape);
  if (out) return out;
  const [kind, v] = shape.split(":"), rock = kind === "rock";
  const g = rock ? buildBoulder(100 + Number(v) * 13) : kind === "land" ? buildTree({ ...LANDMARK_TREE, lod: 0, seed: 3 }) : buildTree({ ...MID_TREE, lod: 0, seed: 11 + Number(v) * 37 });
  const p = g.getAttribute("position"), a = g.getAttribute("aV");
  out = new Float32Array(BINS);
  for (let i = 0; i < p.count; i++) {
    if (!rock && (a.getW(i) !== 0 || p.getY(i) < -0.5 || p.getY(i) > 2.2)) continue;
    const bin = Math.floor(((Math.atan2(p.getZ(i), p.getX(i)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * BINS) % BINS;
    out[bin] = Math.max(out[bin], Math.hypot(p.getX(i), p.getZ(i)));
  }
  const wide = out.map((r, i) => Math.max(r, out![(i + 1) % BINS], out![(i + BINS - 1) % BINS]));
  g.dispose(); cache.set(shape, wide);
  return wide;
}
export function solidRadius(c: Circle, dx: number, dz: number) {
  if (!c.shape) return c.r;
  const local = Math.atan2(dz, dx) + (c.rot ?? 0), t = ((local % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return Math.max(0.2, outline(c.shape)[Math.floor(t / (Math.PI * 2) * BINS) % BINS] * (c.sc ?? 1));
}
