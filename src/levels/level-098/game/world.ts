// One repeating street segment (60 m): brick road, pavements, facades with real depth, the diner, the metal door, the alley.
// Fully determined by the session seed. The segment is built once and drawn several times along z, so the street loops without a seam.
import * as THREE from "three";
import { Builder, type Col, type Mat } from "./mesher";
import { L, RNG, hash01, hash32 } from "./core";
import { H, mul, wallWithHoles, sbox, SIDE_E, SIDE_W, X, type Hole, type Side } from "./walls";
import { buildDiner, type DinerOut, type LightDef, type Spot } from "./diner";

export interface DoorSpec { hinge: [number, number]; len: number; zc: number; x0: number; pivotX: number; openAngle: number }
export type Stand = { x: number; z: number };
export function circleFree(cols: Col[], x: number, z: number, r: number, on: Set<string>): boolean {
  for (const c of cols) {
    if (c.group.startsWith("v:") && !on.has(c.group.slice(2))) continue;
    const nx = Math.max(c.x0, Math.min(x, c.x1)), nz = Math.max(c.z0, Math.min(z, c.z1));
    if ((x - nx) ** 2 + (z - nz) ** 2 < r * r) return false;
  }
  return true;
}
export interface Segment {
  b: Builder; geos: Map<string, THREE.BufferGeometry>; cols: Col[]; diner: DinerOut; spots: Spot[]; lights: LightDef[]; glows: [number, number, number][];
  door: DoorSpec; spawn: { x: number; z: number; yaw: number; pitch: number };
  alley: { x: number; z: number }; variants: string[]; teleports: Record<string, [number, number, number]>;
  floorY(x: number, z: number): number; stands: Stand[];
}
export function variantsFor(seed: number, pass: number): Set<string> {
  const s = new Set<string>();
  for (let k = 0; k < 4; k++) if (hash01(seed, pass, 10 + k) < 0.4) s.add("blind" + k);
  s.add(hash01(seed, pass, 20) < 0.5 ? "chairA" : "chairB");
  for (let k = 0; k < 2; k++) if (hash01(seed, pass, 30 + k) < 0.5) s.add("cup" + k);
  if (hash01(seed, pass, 40) < 0.4) s.add("paper");
  return s;
}
const ALL_VARIANTS = ["blind0", "blind1", "blind2", "blind3", "chairA", "chairB", "cup0", "cup1", "paper"];

export function buildSegment(seed: number): Segment {
  const b = new Builder(), rng = new RNG(hash32(seed, 98));
  const stone = H(0x8b877c), steel = H(0x4a4f52), dark = H(0x0b0c0e), glass = H(0x1c2736);
  b.newObj("ground"); b.ground(-60, -40, 60, 40, 0);
  b.newObj("road");
  b.face("road", 1, 1, 0, -30, 30, -4, 4, H(0x8a8580));
  b.face("road", 1, 1, 0, 21, 23, 6.5, 20.5, H(0x6a665f));
  for (const [sx, k0, k1, p0, p1] of [[1, 4, 4.18, 4.18, 6.5], [-1, -4.18, -4, -6.5, -4.18]] as [number, number, number, number, number][]) {
    b.newObj("kerb" + sx); b.box("stone", Math.min(k0, k1), 0, -30, Math.max(k0, k1), 0.15, 30, stone, { skip: ["+z", "-z"] });
    b.newObj("pave" + sx); b.box("paving", Math.min(p0, p1), 0, -30, Math.max(p0, p1), 0.15, 30, H(0x7d7a72), { skip: ["+z", "-z"] });
  }
  const palette = { brick: [0x7a3b2a, 0x6b3a2e, 0x8a5a3a, 0x5d3b35, 0x84452f], plaster: [0xb9aa8a, 0x9c9a8a, 0xa88f7a, 0x8f9c8a], paint: [0x5b7a74, 0x8a6048, 0x8f8f6e, 0x55657c] };
  const windowsFor: { z0: number; z1: number; y1: number; storey: number }[] = [];
  const cols: Col[] = [];
  interface FOpts { doorZ?: number; metal?: boolean; alleyMinus?: boolean; alleyPlus?: boolean; collect?: boolean }
  function facade(s: Side, z0: number, z1: number, depth: number, n: number, style: number, o: FOpts = {}) {
    b.newObj("facade" + z0 + (s.d > 0 ? "E" : "W"));
    const st = n === 2 ? [3.8, 3.4] : [3.3, 2.85, 2.75], yP = 0.15, yTop = yP + st.reduce((a, c) => a + c, 0);
    const wallMat: Mat = s.d > 0 ? "plaster" : style === 0 ? "brick" : style === 1 ? "timber" : "plaster";
    const pal = s.d > 0 ? [0x8c8270, 0x827866, 0x958a74] : style === 0 ? palette.brick : style === 1 ? palette.paint : palette.plaster;
    const base = H(pal[rng.int(0, pal.length - 1)]), wc = mul(base, rng.range(0.9, 1.1));
    const trimC = style === 1 ? H(0xcfc8b0) : H(0x9a968a), frameC = H([0xcfc8b0, 0x3a4a44, 0x7a5a40][rng.int(0, 2)]);
    const width = z1 - z0, nw = Math.max(2, Math.round(width / 3.2)), cw = width / nw;
    const holes: Hole[] = [], wins: { zc: number; y0: number; y1: number; storey: number }[] = [];
    let doorHole: Hole | null = null;
    if (o.doorZ !== undefined) doorHole = { z0: o.doorZ - (o.metal ? 0.55 : 0.5), z1: o.doorZ + (o.metal ? 0.55 : 0.5), y0: yP, y1: yP + (o.metal ? 2.3 : 2.2) };
    if (doorHole) holes.push(doorHole);
    let yb = yP;
    st.forEach((h, k) => {
      for (let i = 0; i < nw; i++) {
        const zc = z0 + (i + 0.5) * cw;
        if (doorHole && k === 0 && Math.abs(zc - o.doorZ!) < 1.9) continue;
        const y0 = yb + (k === 0 ? 0.95 : 0.85), y1 = yb + (k === 0 ? 2.55 : Math.min(2.45, h - 0.4));
        wins.push({ zc, y0, y1, storey: k }); holes.push({ z0: zc - 0.65, z1: zc + 0.65, y0, y1 });
      }
      yb += h;
    });
    wallWithHoles(b, s, wallMat, wc, 0, 0.5, z0, z1, yTop, holes, { endMinus: o.alleyMinus, endPlus: o.alleyPlus });
    const skip: ("+z" | "-z" | "+y" | "-y" | "+x" | "-x")[] = [s.back, "-y"];
    if (!o.alleyMinus) skip.push("-z"); if (!o.alleyPlus) skip.push("+z");
    sbox(b, s, "brick", wc, 0.5, depth, z0, z1, 0, yTop, { skip, mats: { [s.front]: "dark", "+y": "roof" } as never, colors: { [s.front]: dark, "+y": H(0x232220) } as never });
    cols.push({ x0: Math.min(X(s, 0), X(s, depth)), x1: Math.max(X(s, 0), X(s, depth)), z0, z1, name: "building", group: "" });
    const endSk = (a: boolean, c: boolean) => [...(a ? [] : ["-z"]), ...(c ? [] : ["+z"])] as never[];
    sbox(b, s, style === 1 ? "timber" : "stone", trimC, -0.35, 0.5, z0, z1, yTop, yTop + 0.35, { skip: [...endSk(!!o.alleyMinus, !!o.alleyPlus), "-y"] as never[] });
    sbox(b, s, wallMat, wc, 0, 0.5, z0, z1, yTop + 0.35, yTop + 0.9, { skip: [...endSk(!!o.alleyMinus, !!o.alleyPlus), s.back] as never[] });
    sbox(b, s, "stone", trimC, -0.18, 0, z0, z1, yTop - 0.3, yTop, { skip: endSk(!!o.alleyMinus, !!o.alleyPlus) });
    let yy = yP; for (let k = 0; k < st.length - 1; k++) { yy += st[k]; sbox(b, s, "stone", trimC, -0.06, 0, z0, z1, yy - 0.1, yy + 0.1, { skip: endSk(!!o.alleyMinus, !!o.alleyPlus) }); }
    const plinth = (a: number, c: number) => { if (c - a > 0.05) sbox(b, s, "stone", stone, -0.06, 0, a, c, yP, yP + 0.5, { skip: endSk(a <= z0 + 1e-6 && !!o.alleyMinus, c >= z1 - 1e-6 && !!o.alleyPlus) }); };
    if (doorHole) { plinth(z0, doorHole.z0 - 0.06); plinth(doorHole.z1 + 0.06, z1); } else plinth(z0, z1);
    if (style !== 0) for (const zz of [z0, z1 - 0.35]) sbox(b, s, style === 1 ? "timber" : "stone", trimC, -0.08, 0, zz, zz + 0.35, yP + 0.5, yTop - 0.3, { skip: ["-z", "+z"] });
    wins.forEach((w) => {
      const z0w = w.zc - 0.65, z1w = w.zc + 0.65, f = 0.06;
      sbox(b, s, "timber", frameC, 0.26, 0.34, z0w, z0w + f, w.y0, w.y1); sbox(b, s, "timber", frameC, 0.26, 0.34, z1w - f, z1w, w.y0, w.y1);
      sbox(b, s, "timber", frameC, 0.26, 0.34, z0w + f, z1w - f, w.y0, w.y0 + f); sbox(b, s, "timber", frameC, 0.26, 0.34, z0w + f, z1w - f, w.y1 - f, w.y1);
      const ym = (w.y0 + w.y1) / 2; sbox(b, s, "timber", frameC, 0.28, 0.32, z0w + f, z1w - f, ym - 0.02, ym + 0.02);
      const gc = X(s, 0.3), sg = s.d > 0 ? -1 : 1;
      b.face("glass", 0, sg, gc, w.y0 + f, w.y1 - f, z0w + f, z1w - f, glass);
      const roll = rng.next();
      if (roll < 0.45) b.face(roll < 0.2 ? "plaster" : "plaster", 0, sg, X(s, 0.45), w.y0, w.y1, z0w, z1w, roll < 0.2 ? H(0x3a3128) : H(0x6d6552));
      sbox(b, s, "stone", stone, -0.1, 0, z0w - 0.08, z1w + 0.08, w.y0 - 0.08, w.y0, { skip: [] });
      sbox(b, s, "stone", stone, -0.04, 0, z0w - 0.1, z1w + 0.1, w.y1, w.y1 + 0.14);
      if (o.collect && w.storey >= 1) windowsFor.push({ z0: z0w, z1: z1w, y1: w.y1, storey: w.storey });
    });
    if (doorHole) {
      const dz0 = doorHole.z0, dz1 = doorHole.z1, dy1 = doorHole.y1;
      if (!o.metal) {
        sbox(b, s, "timber", H(0x3f2c22), 0.2, 0.28, dz0 + 0.02, dz1 - 0.02, yP + 0.005, dy1 - 0.02, { prop: true, name: "door" });
        for (const [pa, pb] of [[yP + 0.2, yP + 1.0], [yP + 1.15, dy1 - 0.2]]) sbox(b, s, "timber", H(0x4d3829), 0.16, 0.2, dz0 + 0.15, dz1 - 0.15, pa, pb, { prop: true, name: "door-panel" });
        sbox(b, s, "metal", H(0xb69a4a), 0.14, 0.2, dz1 - 0.2, dz1 - 0.12, yP + 1.0, yP + 1.08, { prop: true, name: "door-knob" });
      }
      const fm: Mat = o.metal ? "steel" : "timber", fc = o.metal ? H(0x30403a) : frameC;
      sbox(b, s, fm, fc, -0.04, 0, dz0 - 0.1, dz0, yP, dy1 + 0.1); sbox(b, s, fm, fc, -0.04, 0, dz1, dz1 + 0.1, yP, dy1 + 0.1);
      sbox(b, s, fm, fc, -0.04, 0, dz0, dz1, dy1, dy1 + 0.1);
    }
    const out3 = s.d > 0 ? -1 : 1, F = (t: number) => X(s, -t), pick = rng.int(0, 2);
    wins.filter((q) => q.storey > 0).forEach((q, i) => {
      if ((i + pick) % 3 === 0) { sbox(b, s, "metal", H(0x9a9c94), -0.34, 0, q.zc - 0.38, q.zc + 0.38, q.y0 - 0.55, q.y0 - 0.1, { prop: true, name: "ac" }); for (let k = 0; k < 5; k++) sbox(b, s, "metal", H(0x44484a), -0.352, -0.34, q.zc - 0.3, q.zc + 0.3, q.y0 - 0.49 + k * 0.075, q.y0 - 0.465 + k * 0.075, { prop: true, name: "ac-slot" }); }
      else if (s.d < 0 && pick === 1 && q.storey === 1) { const y = q.y0 - 0.2, a = q.zc - 0.85, z = q.zc + 0.85, iron = H(0x1d1f20);
        sbox(b, s, "metal", iron, -0.7, 0, a, z, y - 0.04, y, { prop: true, name: "escape" }); b.tube("metal", [[F(0), y + 0.9, a], [F(0.68), y + 0.9, a], [F(0.68), y + 0.9, z], [F(0), y + 0.9, z]], 0.02, iron);
        for (let k = 0; k <= 8; k++) b.tube("metal", [[F(0.68), y, a + k * 0.2125], [F(0.68), y + 0.9, a + k * 0.2125]], 0.01, iron);
        for (const e of [a, z]) b.tube("metal", [[F(0), y - 0.6, e], [F(0.65), y - 0.04, e]], 0.022, iron); }
    });
    for (let i = 0; i < 4; i++) { const za = z0 + 0.9 + rng.next() * (width - 2.4), ya = 0.9 + rng.next() * 0.7; if (o.doorZ !== undefined && Math.abs(za - o.doorZ) < 1.6) continue; b.plate("decal", s.front, F(0), za, za + 0.46, ya, ya + 0.6, i % 2 ? "poster0" : "poster1", [0.55, 0.52, 0.46], { name: "bill" }); }
    b.tube("wood", [[F(0.03), yTop - 0.45, z0], [F(0.04), yTop - 0.75, (z0 + z1) / 2], [F(0.03), yTop - 0.45, z1]], 0.012, H(0x111111)); void out3;
    const pz = z0 + 0.6;
    if (!doorHole || Math.abs(pz - o.doorZ!) > 1.3) b.cyl("steel", X(s, -0.05), pz, yP, yTop, 0.05, H(0x2c3033), { prop: true, name: "drainpipe", seg: 8 });
    return { yTop };
  }
  function garden(z0: number, z1: number) {
    b.newObj("garden" + z0);
    b.box("brick", -6.95, 0, z0, -6.5, 2.1, z1, H(0x6e4a36), { name: "garden-wall" });
    b.box("stone", -7.02, 2.1, z0, -6.43, 2.24, z1, H(0x7a7466), { name: "garden-cap" });
    b.box("dark", -10.4, 0, z0, -10.2, 3.6, z1, H(0x050805), { name: "garden-back" });
    for (const e of [z0, z1 - 0.1]) b.box("dark", -10.4, 0, e, -6.52, 3.6, e + 0.1, H(0x050805), { name: "garden-side" });
    cols.push({ x0: -10.4, x1: -6.5, z0, z1, name: "building", group: "" });
    const greens = [H(0x243f1b), H(0x345522), H(0x47682a), H(0x1b3014)], bark = H(0x3a2a1c);
    let q = Math.abs(z0 * 97) + 11; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
    const clump = (x: number, y: number, z: number, rx: number, ry: number, n: number) => { for (let i = 0; i < n; i++) b.leaf(x + (r() - 0.5) * rx, y + (r() - 0.5) * ry, z + (r() - 0.5) * rx, 0.1 + r() * 0.12, r() * 6.3, greens[(r() * 4) | 0]); };
    const oak = (z: number, k: number) => {
      const x = -8.2, fork = 2.1 * k;
      b.tube("wood", [[x, 0, z], [x + 0.08, 0.5, z], [x - 0.05, fork * 0.7, z + 0.08], [x, fork, z]], 0.27 * k, bark);
      for (let n = 0; n < 7; n++) {
        const a = n * 0.9 + r() * 0.5, d = (n === 6 ? 0.2 : 1.2 + r() * 0.8) * k, ex = x + Math.cos(a) * d * 0.8, ez = z + Math.sin(a) * d * 1.25, ey = (n === 6 ? 5.3 : 3.4 + r() * 1.3) * k;
        const mid = [(x + ex) / 2 + (r() - 0.5) * 0.4, (fork + ey) / 2 + 0.35, (z + ez) / 2 + (r() - 0.5) * 0.4];
        b.tube("wood", [[x, fork - 0.2, z], mid, [ex, ey, ez]], 0.09 * k, bark);
        b.tube("wood", [mid, [ex + (r() - 0.5), ey + 0.1, ez + (r() - 0.5)]], 0.04, bark);
        for (let c = 0; c < 4; c++) clump(ex + (r() - 0.5) * 1.2, ey + (r() - 0.3) * 0.8, ez + (r() - 0.5) * 1.2, 1.3 * k, 0.85 * k, 110);
      }
    };
    if (z0 < 0) { oak(z0 + 3.2, 1); oak(z1 - 3, 0.88); } else { oak(z0 + 4, 1.18); oak(z1 - 2, 0.65); }
    for (let z = z0 + 0.4; z < z1 - 0.3; z += 0.12) { clump(-6.42, 0.3, z, 0.16, 0.2, 3); if (r() > 0.6) clump(-6.45, 1.9 - r() * 0.9, z, 0.15, 0.6, 6); }
    for (let z = z0 + 1; z < z1 - 0.6; z += 1.1) clump(-7.3, 2.15 + r() * 0.3, z, 0.9, 0.7, 90);
  }
  const eSide = SIDE_E, wSide = SIDE_W;
  const DOOR_Z = -23.75, doorX0 = 6.5;
  facade(eSide, -30, -17.5, 12, rng.pick([2, 3]), rng.int(0, 2), { doorZ: DOOR_Z, metal: true });
  facade(eSide, -17.5, -5, 12, rng.pick([2, 3]), rng.int(0, 2), { doorZ: -11.2 });
  facade(eSide, -5, 8, 12, 3, rng.int(0, 2), { collect: true, doorZ: 6.6 });
  facade(eSide, 8, 21, 14, rng.pick([2, 3]), rng.int(0, 2), { alleyPlus: true, doorZ: 11.5 });
  facade(eSide, 23, 30, 14, rng.pick([2, 3]), rng.int(0, 2), { alleyMinus: true });
  facade(wSide, -30, -19, 12, rng.pick([2, 3]), rng.int(0, 2), { doorZ: -25 });
  garden(-19, -7.25);
  facade(wSide, 7.25, 19, 8, rng.pick([2, 3]), rng.int(0, 2), { doorZ: 13 });
  garden(19, 30);
  b.newObj("metal-door");
  const hx = X(eSide, 0.23), hz = DOOR_Z - 0.5, green = H(0x2f4a3c);
  b.group = "door"; b.origins["door"] = [hx, 0, hz];
  b.box("steel", X(eSide, 0.2), 0.155, DOOR_Z - 0.5, X(eSide, 0.26), 2.4, DOOR_Z + 0.5, green, { prop: true, name: "metal-door" });
  b.box("steel", X(eSide, 0.14), 0.9, DOOR_Z - 0.46, X(eSide, 0.2), 0.96, DOOR_Z + 0.46, H(0x253a30), { prop: true, name: "door-rib" });
  b.box("steel", X(eSide, 0.14), 1.7, DOOR_Z - 0.46, X(eSide, 0.2), 1.76, DOOR_Z + 0.46, H(0x253a30), { prop: true, name: "door-rib" });
  b.box("metal", X(eSide, 0.12), 1.0, DOOR_Z + 0.3, X(eSide, 0.2), 1.06, DOOR_Z + 0.46, H(0xb8b4a6), { prop: true, name: "door-handle" });
  b.box("steel", X(eSide, 0.26), 0.2, DOOR_Z - 0.46, X(eSide, 0.3), 2.3, DOOR_Z - 0.4, H(0x20322a), { prop: true, name: "door-hinge-strap" });
  b.group = "";
  const pickR = new RNG(hash32(seed, 99));
  const diner = buildDiner(b, (n) => pickR.int(0, n - 1));
  cols.push({ x0: -6.75, x1: -6.5, z0: -7.25, z1: -0.5, name: "diner-front", group: "" }, { x0: -6.75, x1: -6.5, z0: 0.5, z1: 7.25, name: "diner-front", group: "" });
  b.newObj("alley");
  const brickA = H(0x5a3329), ax1 = 20.5;
  b.box("brick", ax1, 0, 21, 22.2, 2.5, 21.5, brickA, { skip: ["+x", "-y", "+y"], col: true, name: "alley-end", mats: { "-x": "brick" } });
  b.box("brick", ax1, 0, 22.5, 22.2, 2.5, 23, brickA, { skip: ["+x", "-y", "+y"], col: true, name: "alley-end" });
  b.box("brick", ax1, 2.5, 21, 22.2, 9, 23, brickA, { skip: ["+x", "+y"], name: "alley-lintel" });
  b.box("dark", 22.2, 0, 21.5, 22.4, 2.5, 22.5, dark, { skip: ["+x", "+y", "-y", "+z", "-z"], col: true, name: "alley-dead" });
  b.cols.push({ x0: 22.2, z0: 21.5, x1: 22.4, z1: 22.5, name: "alley-dead", group: "" });
  b.face("road", 1, 1, 0, 21.5, 22.5, 20.5, 22.2, H(0x5a564f));
  b.newObj("alley-fit");
  b.box("metal", 9.6, 0, 22.2, 11.2, 1.1, 23.0, H(0x2f4a3c), { prop: true, col: true, name: "dumpster" });
  b.box("metal", 9.55, 1.1, 22.15, 11.25, 1.17, 23.0, H(0x24382d), { prop: true, name: "dumpster-lid" });
  b.box("wood", 12.0, 0, 21.0, 12.55, 0.5, 21.5, H(0x6a5136), { prop: true, col: true, name: "crate" });
  b.box("wood", 12.05, 0.5, 21.0, 12.5, 1.0, 21.45, H(0x75593a), { prop: true, name: "crate" });
  b.cyl("steel", 15.2, 21.4, 0, 0.9, 0.3, H(0x3b3f40), { prop: true, col: true, name: "barrel", seg: 14 });
  b.cyl("steel", 10.0, 21.05, 0, 6.0, 0.05, H(0x2c3033), { prop: true, name: "alley-pipe", seg: 8 });
  b.box("steel", 9.85, 5.9, 21.0, 10.15, 6.25, 21.25, H(0x2c3033), { prop: true, name: "hopper" });
  b.newObj("alley-dressing");
  const bag = (x: number, z: number, k: number) => b.lathe("vinyl", x, z, 0, [[0, 0], [0.24 * k, 0], [0.3 * k, 0.14 * k], [0.2 * k, 0.34 * k], [0.05, 0.42 * k], [0.09, 0.48 * k], [0, 0.47 * k]], H(0x141617), { prop: true, name: "bag", seg: 9, sx: 1.15 });
  for (const [x, z, k] of [[11.6, 22.7, 1], [11.95, 22.62, 0.8], [13.6, 21.3, 1.1], [14.0, 21.28, 0.75], [18.4, 22.68, 0.95]]) bag(x, z, k);
  for (let i = 0; i < 5; i++) { const x = 9.5 + i * 2.3, z = i % 2 ? 22.93 : 21.07; b.tube("metal", [[x, 0.1, z], [x, 2.6 + i * 0.3, z], [x + 0.9, 3 + i * 0.3, z], [x + 0.9, 7, z]], 0.045, H(0x4a4038)); b.box("metal", x + 0.3, 1.1, z - 0.07, x + 0.75, 1.75, z + 0.07, H(0x5c645c), { prop: true, name: "meter" }); }
  for (let i = 0; i < 7; i++) { const x = 9.4 + i * 1.8; b.tube("wood", [[x, 4.2 + (i % 3) * 0.6, 21], [x + 0.4, 3.7 + (i % 3) * 0.6, 22], [x + 0.9, 4.4 + (i % 2) * 0.5, 23]], 0.01, H(0x0c0c0c)); }
  for (let i = 0; i < 16; i++) { const x = 8.8 + rng.next() * 12, z = 21.15 + rng.next() * 1.6; b.box("decal", x, 0.004, z, x + 0.18, 0.008, z + 0.13, H(i % 3 ? 0x8d8468 : 0x6e5a40), { prop: true, name: "litter", skip: ["-y"] }); }
  for (const [x, z, r] of [[12.8, 22, 0.55], [17, 21.8, 0.7]]) b.lathe("metal", x, z, 0, [[0, 0.004], [r * 0.6, 0.004], [r, 0.003]], H(0x2a3138), { name: "puddle", seg: 11, sx: 1.5 });
  b.box("lamp", 20.42, 2.75, 21.85, 20.5, 2.92, 22.15, H(0xffe2a0), { prop: true, name: "alley-bulb", skip: ["+x"] });
  diner.lights.push({ x: 15, y: 3.2, z: 22, color: 0xffd08a, intensity: 9, dist: 12, kind: "sign" });
  const glows: [number, number, number][] = [];
  for (const x of [-3.9, -3.55, 3.55, 3.9]) b.box("plaster", x - 0.06, 0, -30, x + 0.06, 0.006, 30, H(0x8a6a18), { name: "ground", skip: ["-y", "+z", "-z"] });
  b.newObj("bins");
  for (const [x, z] of [[6.1, -9], [-6.0, 20]]) {
    b.cyl("steel", x, z, 0.15, 1.0, 0.28, H(0x2e4a3a), { prop: true, col: true, name: "bin", seg: 12 });
    b.lathe("steel", x, z, 1.0, [[0, 0], [0.3, 0], [0.3, 0.05], [0, 0.12]], H(0x28402f), { prop: true, name: "bin-lid", seg: 12 });
  }
  b.newObj("hydrant"); { const hx2 = 6.1, hz2 = 14;
    b.lathe("steel", hx2, hz2, 0.15, [[0, 0], [0.13, 0], [0.11, 0.08], [0.09, 0.6], [0.12, 0.66], [0.1, 0.72], [0, 0.78]], H(0x8a2a22), { prop: true, col: true, name: "hydrant", seg: 10 });
    for (const sx of [-1, 1]) b.box("steel", sx < 0 ? hx2 - 0.2 : hx2 + 0.1, 0.45, hz2 - 0.04, sx < 0 ? hx2 - 0.1 : hx2 + 0.2, 0.53, hz2 + 0.04, H(0x7a241d), { prop: true, name: "hydrant-nozzle" }); }
  b.newObj("bench");
  for (const [bx, bz] of [[5.45, 1.5]]) {
    b.box("wood", bx - 0.22, 0.45 + 0.15, bz - 0.9, bx + 0.22, 0.5 + 0.15, bz + 0.9, H(0x6a4a30), { prop: true, col: true, name: "bench-seat" });
    b.box("wood", bx + 0.18, 0.65, bz - 0.9, bx + 0.22, 1.05, bz + 0.9, H(0x6a4a30), { prop: true, name: "bench-back", skip: [] });
    for (const z of [bz - 0.8, bz + 0.8]) b.box("steel", bx - 0.2, 0.15, z - 0.03, bx + 0.2, 0.6, z + 0.03, steel, { prop: true, name: "bench-leg" });
  }
  b.newObj("postbox"); b.cyl("steel", -5.9, -27, 0.15, 1.35, 0.22, H(0x8a2a24), { prop: true, col: true, name: "postbox", seg: 12 }); b.lathe("steel", -5.9, -27, 1.35, [[0, 0], [0.23, 0], [0.2, 0.1], [0, 0.14]], H(0x7a2520), { prop: true, name: "postbox-cap", seg: 12 });
  b.newObj("manholes");
  for (const [x, z] of [[-1.5, -12], [1.2, 15], [-0.4, 26], [1.8, -3]]) b.cyl("dark", x, z, 0, 0.008, 0.42, H(0x1c1814), { prop: true, name: "manhole", seg: 16 });
  b.group = "glassD"; b.newObj("diner-glass");
  for (const zc of [-6, -4, -2, 2, 4, 6]) b.face("glass", 0, 1, -6.64, 0.96, 2.54, zc - 0.79, zc + 0.79, H(0x2a2210));
  b.face("glass", 0, 1, -6.64, 0.0, 2.24, -0.44, 0.44, H(0x2a2210));
  b.group = "";
  windowsFor.sort((p, q) => Math.abs((p.z0 + p.z1) / 2) - Math.abs((q.z0 + q.z1) / 2));
  windowsFor.filter((w) => w.storey === 1).slice(0, 4).forEach((w, k) => {
    b.group = "v:blind" + k; b.newObj("blind" + k);
    b.box("plaster", 6.5 + 0.38, w.y1 - 0.9, w.z0 + 0.07, 6.5 + 0.4, w.y1, w.z1 - 0.07, H(0xb9ad8c), { prop: true, name: "blind" });
    b.box("timber", 6.5 + 0.37, w.y1 - 0.94, w.z0 + 0.07, 6.5 + 0.41, w.y1 - 0.9, w.z1 - 0.07, H(0x7a6a50), { prop: true, name: "blind-bar" });
  });
  b.group = "";
  const allCols = [...cols, ...b.cols];
  const floorY = (x: number, z: number) => { if ((x <= -4 && x >= -6.5) || (x >= -0.32 && x <= 2)) return 0.15; if (x > -6.75 && x < -6.5 && Math.abs(z) < 0.5) return 0.15; return 0; };
  void L;
  const dd = diner;
  const spawnX = 5.0, spawnZ = -21.7, tx = -6.5, tz = 0, ty = 4.8;
  const teleports: Record<string, [number, number, number]> = {
    spawn: [spawnX, spawnZ, Math.atan2(-(tx - spawnX), -(tz - spawnZ))], diner: [-8.6, 0, Math.PI / 2], bathroom: [-16.6, 4.65, Math.PI / 2 * 0 + Math.PI], alley: [8.5, 22, -Math.PI / 2],
  };
  void ty;
  const booth = dd.spots.find((s) => s.kind === "booth" && s.booth === 3 && s.side === 0)!;
  teleports.booth = [-9.3, booth.z, Math.PI / 2 * -1];
  const stands: Stand[] = dd.spots.map((sp) => {
    const every = new Set(ALL_VARIANTS);
    for (let r = 0.5; r < 3; r += 0.1) for (let a = 0; a < 6.28; a += 0.3) {
      const px = sp.x + Math.cos(a) * r, pz = sp.z + Math.sin(a) * r;
      if (px > -14.4 && px < -6.9 && Math.abs(pz) < 6.8 && circleFree(allCols, px, pz, 0.32, every) && Math.hypot(px - sp.x, pz - sp.z) > 0.5) return { x: px, z: pz };
    }
    return { x: sp.x, z: sp.z };
  });
  const fx = (x: number) => (x <= -4.18 ? x : x >= 4.18 ? x - 4.5 : -4.18 + (x + 4.18) * (3.86 / 8.36));
  b.warp(fx);
  for (const c of new Set([...allCols, ...b.cols])) { c.x0 = fx(c.x0); c.x1 = fx(c.x1); }
  dd.lights.splice(0, dd.lights.length, ...dd.lights.filter((l) => l.kind === "int" || l.kind === "rear"));
  for (const l of dd.lights) l.x = fx(l.x);
  for (const k of Object.values(teleports)) k[0] = fx(k[0]);
  for (const k of glows) k[0] = fx(k[0]);
  const geos = b.geometries();
  return {
    glows, stands, b, geos, cols: allCols, diner: dd, spots: dd.spots, lights: dd.lights,
    door: { hinge: [fx(hx), hz], len: 1.0, zc: DOOR_Z, x0: fx(doorX0), pivotX: fx(hx), openAngle: 1.536 },
    spawn: { x: fx(spawnX), z: spawnZ, yaw: teleports.spawn[2], pitch: 0.12 }, alley: { x: fx(21.4), z: 22 }, variants: ALL_VARIANTS, teleports, floorY,
  };
}
