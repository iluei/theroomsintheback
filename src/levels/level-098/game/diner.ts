// The Downtown Diner: dining room, kitchen behind a pass hatch, counter, booths, jukebox, back corridor and two bathrooms.
// Everything is placed from surface heights it stands on (floor 0, counter top, table top, wall faces, ceiling 3.2).
import { Builder } from "./mesher";
import { H, mul, wallWithHoles, SIDE_W, type Hole } from "./walls";

export interface Spot { id: number; kind: "booth" | "stool" | "chair"; x: number; z: number; seatY: number; yaw: number; booth: number; side: number; eye: number }
export interface LightDef { x: number; y: number; z: number; color: number; intensity: number; dist: number; kind: "int" | "ext" | "sign" | "rear" }
export interface DinerOut {
  spots: Spot[]; lights: LightDef[]; jukebox: [number, number, number]; kitchen: [number, number, number]; stove: [number, number, number];
  baths: { x: number; z: number; r: number }[]; counterZ: [number, number];
}
export const D = { frontOut: -6.5, frontIn: -6.75, backIn: -14.75, backOut: -15.0, zIn: 7, zOut: 7.25, ceil: 3.2, roofTop: 3.5 };
export const BOOTH_Z = [-6, -4, -2, 2, 4, 6];
export const STOOL_Z = [-5.9, -4.8, -3.7, -2.6, -1.5, -0.4, 0.7];
export const STOOL_X = -11.3;
export const TABLE_SPOTS: [number, number][] = [[-9.8, -5.2], [-9.8, 2.9]];

export function buildDiner(b: Builder, rngPick: (n: number) => number): DinerOut {
  const out: DinerOut = { spots: [], lights: [], jukebox: [-13.9, 1.2, 2.9], kitchen: [-14, 1.6, -3], stove: [-14.35, 0.95, -3.1], baths: [], counterZ: [-6.5, 1] };
  const brick = H(0x6a3a2c), cream = H(0xddd6a8), trim = H(0xe9dec2), green = H(0x4f6b3c), wood = H(0x7b5030), chrome = H(0xc4cacd), steelC = H(0x9fa6aa);
  const yellow = H([0xd6d23a, 0xcfca34, 0xdcd446][rngPick(3)]), red = H(0x5d7a44), white = H(0xefe9da), black = H(0x1b1a19), tile = H(0xe8e2d2);
  const S = SIDE_W;
  b.newObj("diner-shell");
  const holes: Hole[] = [{ z0: -0.5, z1: 0.5, y0: 0, y1: 2.3 }];
  for (const zc of BOOTH_Z) holes.push({ z0: zc - 0.85, z1: zc + 0.85, y0: 0.9, y1: 2.6 });
  wallWithHoles(b, S, "brick", brick, 0, 0.25, -7.25, 7.25, 6.4, holes, { backMat: "plaster", backCol: cream });
  b.box("stone", -6.46, 6.4, -7.25, -6.79, 6.5, 7.25, H(0x8d887c));
  b.box("stone", -6.5 - 0.25, 0, -0.5, -6.5, 0.15, 0.5, H(0x8d887c), { skip: ["+x", "-x"] });
  for (const [za, zb] of [[-7, -6.85], [-1.15, -0.5], [0.5, 1.15], [6.85, 7]] as [number, number][]) { void za; void zb; }
  const sideCol = brick;
  for (const sg of [-1, 1]) {
    const z0 = sg < 0 ? -7.25 : 7.0, z1 = sg < 0 ? -7.0 : 7.25;
    b.box("plaster", -15.0, 0, z0, -6.75, 3.5, z1, sideCol, { skip: ["+x", "-x", sg < 0 ? "-z" : "+z", "+y"], mats: { [sg < 0 ? "+z" : "-z"]: "plaster" }, colors: { [sg < 0 ? "+z" : "-z"]: cream }, col: true, name: "diner-side" });
  }
  b.box("plaster", -15.0, 0, 7.0, -14.75, 3.5, 8.9, H(0x7a6a5a), { skip: ["+y", "+z"], mats: { "-x": "ceramic" }, colors: { "-x": H(0xd8d4c4) }, col: true, name: "rear-east-ext" });
  b.box("plaster", -15.0, 0, -7.0, -14.75, 3.5, 4.15, cream, { skip: ["+y", "-z"], col: true, name: "diner-back" });
  b.box("plaster", -15.0, 0, 5.15, -14.75, 3.5, 7.0, cream, { skip: ["+y", "+z"], col: true, name: "diner-back" });
  b.box("plaster", -15.0, 2.2, 4.15, -14.75, 3.5, 5.15, cream, { skip: ["+y", "-z", "+z"], name: "diner-back" });
  b.box("roof", -15.0, 3.2, -7.25, -6.5, 3.5, 7.25, H(0x2a2724), { mats: { "-y": "ceiling" }, colors: { "-y": H(0xe4d7b2) }, skip: ["+x", "-x", "+z", "-z"] });
  b.box("plaster", -12.8, 3.08, -7.0, -6.75, 3.2, -6.88, trim, { skip: ["-z", "+y"] });
  b.box("plaster", -14.75, 3.08, 6.88, -6.75, 3.2, 7.0, trim, { skip: ["+z", "+y"] });
  b.box("plaster", -14.75, 3.08, 1.7, -14.63, 3.2, 6.88, trim, { skip: ["-x", "+y"] });
  b.box("plaster", -6.87, 3.08, -6.88, -6.75, 3.2, 6.88, trim, { skip: ["+x", "+y"] });
  b.face("tile", 1, 1, 0, -7, 7, -13.05, -6.75, tile);
  b.face("tile", 1, 1, 0, 1.7, 7, -14.75, -13.05, tile);
  for (const sg of [-1, 1]) {
    const xa = sg < 0 ? -12.8 : -14.75, za = sg < 0 ? -7.0 : 6.98, zb = sg < 0 ? -6.98 : 7.0;
    b.box("ceramic", xa, 0, za, -8.75, 1.0, zb, green, { skip: ["-y", sg < 0 ? "-z" : "+z", "+x", "-x"] });
    b.box("wood", xa, 1.0, sg < 0 ? -7.0 : 6.97, -8.75, 1.04, sg < 0 ? -6.97 : 7.0, wood, { skip: ["-y"] });
  }
  b.box("ceramic", -14.75, 0, 3.4, -14.73, 1.0, 4.15, green, { skip: ["-x", "-y", "+y", "-z", "+z"] });
  b.box("ceramic", -14.75, 0, 5.15, -14.73, 1.0, 6.98, green, { skip: ["-x", "-y", "+y", "-z", "+z"] });
  b.newObj("kitchen");
  const kHole: Hole[] = [{ z0: -4.9, z1: -1.0, y0: 1.3, y1: 2.2 }];
  {
    const zs = [-7.0, -4.9, -1.0, 1.7];
    for (let i = 0; i < 3; i++) {
      const za = zs[i], zb = zs[i + 1];
      const hole = i === 1;
      const mk = (y0: number, y1: number) => b.box("plaster", -13.05, y0, za, -12.8, y1, zb, cream, { skip: ["-y", "+y"].filter(() => false) as never[], mats: { "-x": "ceramic" }, colors: { "-x": white }, col: !hole || y0 === 0, name: "kitchen-wall" });
      if (hole) { mk(0, kHole[0].y0); mk(kHole[0].y1, 3.2); } else mk(0, 3.2);
    }
  }
  b.box("plaster", -14.75, 0, 1.5, -13.05, 3.2, 1.7, cream, { skip: ["-x", "+x"], mats: { "-z": "ceramic" }, colors: { "-z": white }, col: true, name: "kitchen-wall" });
  b.box("steel", -12.83, 1.3, -4.93, -12.8, 1.34, -0.97, steelC, { skip: ["+x", "-x"] });
  b.box("steel", -12.8, 1.3, -4.93, -12.55, 1.34, -0.97, steelC, { name: "pass-shelf", skip: ["-x"] });
  b.face("ceramic", 1, 1, 0, -7.0, 1.5, -14.75, -13.05, white);
  b.newObj("kitchen-fit");
  b.box("ceramic", -14.75, 0, -7.0, -14.73, 3.2, 1.5, white, { skip: ["-x", "-y", "+y", "-z", "+z"] });
  b.box("steel", -13.7, 0, -5.2, -13.05, 0.9, -0.8, steelC, { prop: true, name: "kitchen-bench" });
  b.box("steel", -13.72, 0.9, -5.22, -13.05, 0.94, -0.78, chrome, { prop: true, name: "kitchen-benchtop", skip: ["+x"] });
  b.box("steel", -14.75, 0, -4.2, -14.0, 0.85, -2.6, black, { prop: true, name: "stove", col: false });
  b.box("steel", -14.76, 0.85, -4.22, -13.98, 0.88, -2.58, steelC, { prop: true, name: "stove-top", skip: ["-x"] });
  for (const [bz, bx] of [[-3.8, -14.45], [-3.4, -14.2], [-3.0, -14.45], [-2.8, -14.2]]) b.cyl("dark", bx, bz, 0.88, 0.9, 0.08, black, { prop: true, name: "burner" });
  b.lathe("steel", -14.45, -3.8, 0.9, [[0, 0], [0.12, 0], [0.13, 0.16], [0.14, 0.17], [0.11, 0.17], [0.11, 0.02], [0, 0.02]].slice(0, 5) as [number, number][], steelC, { prop: true, name: "stockpot", seg: 16 });
  b.lathe("steel", -14.2, -3.4, 0.9, [[0, 0], [0.11, 0], [0.12, 0.08], [0.15, 0.1], [0.0, 0.1]] as [number, number][], H(0x2e2e2e), { prop: true, name: "pan", seg: 16 });
  b.lathe("steel", -14.45, -3.0, 0.9, [[0, 0], [0.1, 0], [0.1, 0.22], [0.11, 0.23], [0, 0.23]] as [number, number][], steelC, { prop: true, name: "kettle", seg: 14 });
  b.box("steel", -14.75, 1.85, -4.5, -14.1, 2.35, -2.3, steelC, { prop: true, name: "hood", skip: ["-x"] });
  b.box("steel", -14.75, 2.35, -3.8, -14.35, 3.2, -3.0, steelC, { prop: true, name: "hood-duct", skip: ["-x", "+y"] });
  b.box("steel", -14.75, 1.5, -2.0, -14.4, 1.54, -1.1, steelC, { prop: true, name: "kitchen-shelf", skip: ["-x"] });
  for (let i = 0; i < 3; i++) b.lathe("steel", -14.57, -1.8 + i * 0.3, 1.54, [[0, 0], [0.1, 0], [0.11, 0.07], [0.0, 0.07]] as [number, number][], i === 1 ? H(0x3a3a3a) : steelC, { prop: true, name: "pan", seg: 14 });
  b.box("steel", -14.7, 0, -0.9, -14.0, 1.9, 0.2, H(0xdcdcd4), { prop: true, name: "fridge", skip: ["-x"] });
  b.box("lamp", -14.3, 3.14, -3.5, -13.3, 3.2, -2.5, H(0xfff2c8), { prop: true, name: "kitchen-lamp", skip: ["+y"] });
  b.lathe("ceramic", -12.65, -4.2, 1.34, [[0, 0], [0.09, 0], [0.09, 0.012], [0.0, 0.012]] as [number, number][], white, { prop: true, name: "pass-plate", seg: 16 });
  b.lathe("ceramic", -12.65, -3.2, 1.34, [[0, 0], [0.09, 0], [0.09, 0.012], [0.0, 0.012]] as [number, number][], white, { prop: true, name: "pass-plate", seg: 16 });
  b.lathe("metal", -12.65, -2.0, 1.34, [[0, 0], [0.045, 0], [0.04, 0.03], [0.0, 0.035]] as [number, number][], chrome, { prop: true, name: "service-bell", seg: 12 });
  b.newObj("counter");
  b.box("laminate", -12.8, 0, -6.5, -11.95, 1.0, 1.0, red, { prop: false, name: "counter", skip: ["-x"], mats: { "+x": "tile" }, colors: { "+x": H(0x8aa35c) } });
  b.box("laminate", -12.8, 1.0, -6.5, -11.7, 1.05, 1.0, H(0x8a5c36), { name: "counter-top", skip: ["-x"] });
  b.box("steel", -11.95, 0, -6.48, -11.938, 0.12, 0.98, chrome, { name: "counter-kick", skip: ["-x"] });
  out.counterZ = [-6.5, 1.0];
  b.cols.push({ x0: -12.8, z0: -6.5, x1: -11.45, z1: 1.0, name: "counter+stools", group: "" });
  b.newObj("stools");
  for (const z of STOOL_Z) {
    b.cyl("steel", STOOL_X, z, 0, 0.02, 0.18, chrome, { prop: true, name: "stool-base" });
    b.cyl("steel", STOOL_X, z, 0.02, 0.6, 0.035, chrome, { prop: true, name: "stool-post" });
    b.lathe("vinyl", STOOL_X, z, 0.6, [[0, 0], [0.16, 0], [0.19, 0.025], [0.19, 0.06], [0.16, 0.09], [0.08, 0.105], [0, 0.108]], yellow, { prop: true, col: true, name: "stool-seat", seg: 16 });
    b.tube("metal", Array.from({ length: 13 }, (_, i) => [STOOL_X + Math.cos(i * Math.PI / 6) * 0.15, 0.22, z + Math.sin(i * Math.PI / 6) * 0.15]), 0.012, chrome);
    out.spots.push({ id: out.spots.length, kind: "stool", x: STOOL_X, z, seatY: 0.69, yaw: Math.PI / 2, booth: -1, side: 0, eye: 1.4 });
  }
  b.newObj("counter-things");
  const CT = 1.05;
  const cup = (x: number, z: number) => { b.lathe("ceramic", x, z, CT, [[0, 0], [0.07, 0], [0.075, 0.012], [0.0, 0.012]], white, { prop: true, name: "saucer", seg: 14 }); b.lathe("ceramic", x, z, CT + 0.012, [[0, 0], [0.032, 0], [0.04, 0.08], [0.036, 0.08], [0.03, 0.01], [0, 0.01]], white, { prop: true, name: "cup", seg: 12 }); };
  for (const z of [-5.6, -4.4, -3.0, -1.2, -0.1]) cup(-11.95, z);
  b.group = "v:cup0"; b.newObj("cup-var0"); cup(-11.95, -2.0); b.group = "v:cup1"; b.newObj("cup-var1"); cup(-11.95, -5.0); b.group = "";
  b.newObj("counter-things2");
  const plate = (x: number, z: number, food: boolean) => { b.lathe("ceramic", x, z, CT, [[0, 0], [0.11, 0], [0.12, 0.018], [0.1, 0.014], [0.0, 0.01]], white, { prop: true, name: "plate", seg: 16 }); if (food) b.lathe("vinyl", x, z, CT + 0.01, [[0, 0], [0.07, 0], [0.065, 0.03], [0.0, 0.04]], H(0xc59a4a), { prop: true, name: "toast", seg: 12 }); };
  plate(-12.1, -4.8, true); plate(-12.1, -1.7, false); plate(-12.1, -3.6, true);
  b.box("steel", -12.1, CT, -6.2, -11.98, CT + 0.14, -6.0, chrome, { prop: true, name: "napkins" });
  b.cyl("steel", -12.15, -2.4, CT, CT + 0.16, 0.035, steelC, { prop: true, name: "sugar" });
  b.cyl("vinyl", -12.15, -2.25, CT, CT + 0.2, 0.03, H(0xb02a22), { prop: true, name: "ketchup" });
  b.box("steel", -12.7, CT, 0.45, -12.15, CT + 0.28, 0.95, H(0xcfd2c8), { prop: true, name: "register" });
  b.box("lamp", -12.17, CT + 0.2, 0.55, -12.14, CT + 0.26, 0.85, H(0x9fe8a0), { prop: true, name: "register-screen", skip: ["-x"] });
  b.cyl("steel", -12.55, -0.5, CT, CT + 0.1, 0.12, steelC, { prop: true, name: "urn-warmer" });
  b.lathe("steel", -12.55, -0.5, CT + 0.1, [[0, 0], [0.09, 0], [0.1, 0.2], [0.07, 0.24], [0, 0.25]], chrome, { prop: true, name: "coffee-pot", seg: 14 });
  b.cyl("ceramic", -12.4, -6.3, CT, CT + 0.04, 0.17, white, { prop: true, name: "cake-plate" });
  b.lathe("vinyl", -12.4, -6.3, CT + 0.04, [[0, 0], [0.15, 0], [0.15, 0.09], [0.09, 0.12], [0, 0.12]], H(0xe4d3a8), { prop: true, name: "cake", seg: 16 });
  const tableCol = H(0xd7cdb4);
  BOOTH_Z.forEach((zc, bi) => {
    b.newObj("booth" + bi);
    for (const sd of [0, 1]) {
      const sg = sd ? 1 : -1;
      const backZ0 = sd ? zc + 0.9 : zc - 1.0, backZ1 = sd ? zc + 1.0 : zc - 0.9;
      const seatZ0 = sd ? zc + 0.45 : zc - 0.9, seatZ1 = sd ? zc + 0.9 : zc - 0.45;
      const bm = (backZ0 + backZ1) / 2, f = -sg;
      b.box("laminate", -8.66, 0, seatZ0 + 0.04, -6.75, 0.36, seatZ1 - 0.04, mul(yellow, 0.8), { prop: true, name: "booth-base", skip: ["+x"] });
      b.pad("vinyl", [[seatZ0, 0.36], [seatZ1, 0.36], [seatZ1, 0.47], [seatZ1 - 0.07, 0.51], [seatZ0 + 0.07, 0.51], [seatZ0, 0.47]], -8.72, -6.76, yellow);
      b.pad("vinyl", [[bm - 0.05, 0.02], [bm + 0.05, 0.02], [bm + 0.05 - f * 0.01, 1.08], [bm + 0.03 - f * 0.02, 1.17], [bm - f * 0.02, 1.2], [bm - 0.03 - f * 0.02, 1.17], [bm - 0.05 - f * 0.01, 1.08]], -8.7, -6.76, yellow);
      b.pad("vinyl", [[bm + f * 0.03, 0.62], [bm + f * 0.09, 0.66], [bm + f * 0.08, 0.98], [bm + f * 0.03, 1.04]], -8.62, -6.8, mul(yellow, 1.06));
      b.tube("metal", [[-8.73, 0, bm], [-8.73, 1.1, bm], [-8.69, 1.21, bm], [-8.4, 1.23, bm], [-6.78, 1.23, bm]], 0.018, chrome);
      b.cols.push({ x0: -8.7, z0: Math.min(seatZ0, backZ0), x1: -6.75, z1: Math.max(seatZ1, backZ1), name: "booth", group: "" });
      out.spots.push({ id: out.spots.length, kind: "booth", x: -7.4, z: zc + sg * 0.67, seatY: 0.5, yaw: sd ? 0 : Math.PI, booth: bi, side: sd, eye: 1.2 });
    }
    b.cyl("steel", -7.45, zc, 0, 0.73, 0.045, chrome, { prop: true, name: "table-post" });
    b.pad("wood", [[zc - 0.5, 0.73], [zc + 0.5, 0.73], [zc + 0.5, 0.78], [zc - 0.5, 0.78]], -7.88, -6.75, H(0xc9a372));
    b.box("wood", -7.88, 0.725, zc - 0.53, -7.85, 0.785, zc + 0.53, wood, { prop: true, name: "table-lip" });
    b.cols.push({ x0: -7.85, z0: zc - 0.5, x1: -6.75, z1: zc + 0.5, name: "table", group: "" });
    b.box("steel", -7.5, 0.78, zc - 0.07, -7.36, 0.92, zc + 0.07, chrome, { prop: true, name: "napkin-dispenser" });
    b.cyl("ceramic", -7.2, zc + 0.3, 0.78, 0.84, 0.018, white, { prop: true, name: "salt" });
    b.cyl("ceramic", -7.2, zc + 0.36, 0.78, 0.84, 0.018, H(0x302e2c), { prop: true, name: "pepper" });
    if (bi % 2 === 0) { b.lathe("ceramic", -7.2, zc - 0.28, 0.78, [[0, 0], [0.07, 0], [0.075, 0.012], [0, 0.012]], white, { prop: true, name: "saucer", seg: 12 }); b.lathe("ceramic", -7.2, zc - 0.28, 0.792, [[0, 0], [0.032, 0], [0.04, 0.08], [0.036, 0.08], [0.03, 0.01], [0, 0.01]], white, { prop: true, name: "cup", seg: 12 }); }
    b.cyl("vinyl", -7.3, zc - 0.3, 0.78, 0.98, 0.03, H(0xb02a22), { prop: true, name: "ketchup" });
  });
  b.group = "v:paper"; b.newObj("paper"); b.box("decal", -7.8, 0.78, BOOTH_Z[2] - 0.35, -7.55, 0.787, BOOTH_Z[2] + 0.05, H(0xcfc7ad), { prop: true, name: "newspaper", skip: ["-y"] }); b.group = "";
  const chair = (cx: number, cz: number, dir: 1 | -1, name: string) => {
    b.newObj(name);
    const k = H(0x241a15), P3 = (x: number, y: number, z: number) => [cx + x, y, cz + z * dir];
    b.cyl("wood", cx, cz, 0.43, 0.47, 0.21, H(0x6a4128), { prop: true, col: true, name, seg: 24 });
    for (const sx of [-1, 1]) {
      b.tube("wood", [P3(sx * 0.13, 0.45, 0.13), P3(sx * 0.16, 0.22, 0.17), P3(sx * 0.19, 0, 0.21)], 0.018, k);
      b.tube("wood", [P3(sx * 0.2, 0, -0.23), P3(sx * 0.15, 0.45, -0.15), P3(sx * 0.17, 0.7, -0.19)], 0.019, k);
      b.tube("wood", [P3(0, 0.47, -0.17), P3(sx * 0.04, 0.6, -0.19), P3(sx * 0.11, 0.73, -0.2), P3(sx * 0.07, 0.79, -0.21), P3(0, 0.72, -0.2)], 0.01, k);
    }
    b.tube("wood", [P3(-0.17, 0.7, -0.19), P3(-0.14, 0.86, -0.22), P3(0, 0.92, -0.23), P3(0.14, 0.86, -0.22), P3(0.17, 0.7, -0.19)], 0.02, k);
    b.tube("wood", [P3(-0.15, 0.2, 0.15), P3(0.15, 0.2, 0.15), P3(0.16, 0.2, -0.16), P3(-0.16, 0.2, -0.16), P3(-0.15, 0.2, 0.15)], 0.009, k);
  };
  TABLE_SPOTS.forEach(([tx, tz], ti) => {
    b.newObj("table" + ti);
    b.cyl("steel", tx, tz, 0, 0.02, 0.2, chrome, { prop: true, name: "t-base" });
    b.cyl("steel", tx, tz, 0.02, 0.72, 0.035, chrome, { prop: true, name: "t-post" });
    b.cyl("laminate", tx, tz, 0.72, 0.76, 0.4, tableCol, { prop: true, col: true, name: "t-top", seg: 20 });
    b.cyl("ceramic", tx, tz + 0.1, 0.76, 0.82, 0.02, white, { prop: true, name: "t-salt" });
    b.cyl("vinyl", tx + 0.1, tz - 0.1, 0.76, 0.93, 0.028, H(0xb02a22), { prop: true, name: "t-ketchup" });
    chair(tx, tz - 0.62, 1, "chair-t" + ti + "a");
    if (ti === 0) {
      b.group = "v:chairA"; chair(tx, tz + 0.62, -1, "chairA"); b.group = "v:chairB"; chair(tx, tz + 0.98, -1, "chairB"); b.group = "";
    } else chair(tx, tz + 0.62, -1, "chair-t" + ti + "b");
  });
  b.newObj("jukebox");
  const jc = H(0x7a2a24);
  b.box("wood", -14.75, 0, 2.4, -14.0, 1.55, 3.4, jc, { prop: true, col: true, name: "jukebox", skip: ["-x"] });
  b.box("metal", -14.75, 1.55, 2.36, -13.96, 1.7, 3.44, chrome, { prop: true, name: "jukebox-cap", skip: ["-x"] });
  b.box("wood", -14.75, 1.7, 2.5, -14.1, 1.82, 3.3, jc, { prop: true, name: "jukebox-crown", skip: ["-x"] });
  b.plate("lamp", "+x", -14.0, 2.5, 3.3, 0.85, 1.45, null, H(0xffc069), { name: "jukebox-glass", uv: [0, 0, 1, 1] });
  b.plate("metal", "+x", -14.0, 2.55, 3.25, 0.2, 0.7, null, steelC, { name: "jukebox-grille", uv: [0, 0, 1, 1] });
  b.newObj("pendants");
  const pend = (x: number, z: number) => {
    b.cyl("steel", x, z, 2.42, 3.2, 0.012, steelC, { prop: true, name: "pendant-stem" });
    b.lathe("lamp", x, z, 2.2, [[0.19, 0], [0.175, 0.03], [0.13, 0.07], [0.1, 0.14], [0.065, 0.2], [0.03, 0.22]], H(0xeef0d8), { prop: true, name: "pendant-shade", seg: 24 });
    b.lathe("metal", x, z, 2.41, [[0.035, 0], [0.045, 0.02], [0.03, 0.08], [0, 0.085]], H(0x9a8a55), { prop: true, name: "pendant-cap", seg: 16 });
  };
  for (const z of [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5]) pend(-9.9, z);
  for (const z of [-5, -2.5, 0]) pend(-11.7, z);
  b.newObj("diner-decor");
  b.plate("decal", "+x", -12.8, -6.7, -5.3, 1.5, 2.45, "menu", [1, 1, 1], { name: "menu-board" });
  b.plate("decal", "+x", -12.8, -3.2, -2.7, 2.35, 2.85, "clock", [1, 1, 1], { name: "clock" });
  for (const x of [-12.8, -9.8]) b.plate("decal", "+z", -7.0, x, x + 3, 1.05, 3.0, "mural", [1, 1, 1], { name: "mural" });
  for (const x of [-12.8, -9.8]) b.plate("decal", "-z", 7.0, x, x + 3, 1.05, 3.0, "mural", [1, 1, 1], { name: "mural" });
  b.plate("decal", "+x", -14.75, 5.7, 6.2, 1.5, 2.0, "photo0", [1, 1, 1], { name: "photo" });
  b.plate("decal", "+x", -14.75, 6.3, 6.8, 1.5, 2.0, "photo1", [1, 1, 1], { name: "photo" });
  b.plate("decal", "+x", -14.75, 4.2, 5.1, 2.35, 2.6, "plate", [1, 1, 1], { name: "restroom-sign" });
  b.plate("decal", "-x", -6.75, 0.6, 0.98, 1.2, 1.95, "poster0", [1, 1, 1], { name: "poster" });
  b.plate("decal", "-x", -6.75, -0.98, -0.6, 1.2, 1.95, "poster1", [1, 1, 1], { name: "poster" });
  for (const [za, zb] of [[-7, -1.15], [1.15, 7]] as [number, number][]) b.box("laminate", -6.765, 0, za, -6.75, 0.9, zb, yellow, { skip: ["+x", "-y"] });
  b.plate("decal", "+z", -6.995, -8.7, -6.8, 1.3, 2.9, "mural", [1, 1, 1], { name: "mural" });
  b.plate("decal", "-z", 6.995, -8.7, -6.8, 1.3, 2.9, "mural", [1, 1, 1], { name: "mural" });
  b.plate("decal", "+x", -14.75, -0.2 + 1.9, 4.0, 1.75, 2.9, "mural", [1, 1, 1], { name: "mural" });
  b.plate("decal", "+x", -12.8, -0.9, 0.9, 2.25, 2.85, "neon", [1, 1, 1], { name: "neon" });
  b.plate("decal", "+x", -12.8, 1.0, 1.55, 1.35, 2.0, "photo2", [1, 1, 1], { name: "photo" });
  b.newObj("ivy");
  const leaf = [H(0x4a7a30), H(0x6c9440), H(0x335c28), H(0x82a04a)];
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const vine = (pts: number[][], per: number, spread: number) => {
    b.tube("wood", pts, 0.006, H(0x4d4a26));
    for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < per; k++) {
      const t = rnd(), at = (j: number) => pts[i][j] + (pts[i + 1][j] - pts[i][j]) * t + (rnd() - 0.5) * spread;
      b.leaf(at(0), at(1), at(2), 0.085 + rnd() * 0.05, rnd() * 6.3, leaf[(rnd() * 4) | 0]);
    }
  };
  for (const sg of [-1, 1]) {
    const z = sg * 6.93;
    vine(Array.from({ length: 13 }, (_, i) => [-12.7 + i * 0.5, 3.1 - (i % 2) * 0.12 - rnd() * 0.06, z]), 14, 0.11);
    for (let i = 0; i < 7; i++) { const x = -12.3 + i * 0.85 + rnd() * 0.3, len = 0.25 + rnd() * 0.7; vine([[x, 3.08, z], [x + 0.05, 3.08 - len * 0.5, z - sg * 0.03], [x - 0.02, 3.08 - len, z]], 9, 0.07); }
  }
  for (const [x, z] of [[-9.9, -3.3], [-9.9, 1.1], [-9.9, 5.5]]) for (let k = 0; k < 5; k++) { const a = k * 1.3, dx = Math.cos(a) * 0.22, dz = Math.sin(a) * 0.22; vine([[x, 3.19, z], [x + dx, 3.05, z + dz], [x + dx * 1.25, 2.75 - rnd() * 0.3, z + dz * 1.25]], 8, 0.08); }
  b.newObj("counter-mural");
  for (const [za, zb, lo] of [[-7, -3.4, 2.5], [-2.6, -0.95, 2.25]]) b.plate("decal", "+x", -12.797, za, zb, lo, 3.06, "mural", [1, 1, 1], { name: "mural" });
  for (const x of [-7.9, -10.9]) for (const z of [-4.2, 0, 4.2]) b.box("lamp", x - 0.3, 3.19, z - 0.6, x + 0.3, 3.2, z + 0.6, H(0xfffbe0), { prop: true, name: "panel", skip: ["+y"] });
  for (const [px, pz] of [[-14.4, 6.5], [-14.4, 1.95]]) {
    b.lathe("ceramic", px, pz, 0, [[0, 0], [0.16, 0], [0.2, 0.3], [0.19, 0.32], [0, 0.3]], H(0x9a5a3a), { prop: true, col: true, name: "plant-pot", seg: 14 });
    for (let k = 0; k < 11; k++) { const a = k * 2.4, h = 0.6 + (k % 5) * 0.17, out2 = 0.1 + (k % 3) * 0.07, x = px + Math.cos(a) * out2, z = pz + Math.sin(a) * out2; b.tube("wood", [[px, 0.28, pz], [px + (x - px) * 0.3, h * 0.7, pz + (z - pz) * 0.3], [x, h, z]], 0.008, H(0x4d5a2a)); b.leaf(x, h + 0.05, z, 0.17, a, H(k % 2 ? 0x3f6b2d : 0x5b8438)); }
  }
  b.newObj("rear");
  const rear = H(0xcdc6b2), rtile = H(0xd7d4c6);
  b.face("tile", 1, 1, 0, 3.9, 5.4, -18.0, -15.0, rtile);
  b.face("tile", 1, 1, 0, 0.65, 3.65, -18.0, -15.0, rtile);
  b.face("tile", 1, 1, 0, 5.65, 8.65, -18.0, -15.0, rtile);
  b.face("tile", 1, 1, 0, 4.15, 5.15, -15.0, -14.75, rtile);
  b.box("plaster", -18.25, 0, 0.4, -18.0, 2.9, 8.9, H(0x7a6a5a), { skip: ["+y", "-x", "-z", "+z"], mats: { "+x": "ceramic" }, colors: { "+x": rear }, col: true, name: "rear-end" });
  b.box("plaster", -18.0, 0, 0.4, -15.0, 2.9, 0.65, H(0x7a6a5a), { skip: ["+y", "-x", "+x", "-z"], mats: { "+z": "ceramic" }, colors: { "+z": rear }, col: true, name: "rear-south" });
  b.box("plaster", -18.0, 0, 8.65, -15.0, 2.9, 8.9, H(0x7a6a5a), { skip: ["+y", "-x", "+x", "+z"], mats: { "-z": "ceramic" }, colors: { "-z": rear }, col: true, name: "rear-north" });
  const dx0 = -17.2, dx1 = -16.3;
  for (const za of [3.65, 5.4]) b.face("tile", 1, 1, 0, za, za + 0.25, dx0, dx1, rtile);
  for (const [za, zb, faceIn, faceOut] of [[3.65, 3.9, "-z", "+z"], [5.4, 5.65, "+z", "-z"]] as [number, number, "-z" | "+z", "-z" | "+z"][]) {
    const m = { [faceIn]: "ceramic", [faceOut]: "ceramic" } as never, c = { [faceIn]: rear, [faceOut]: rear } as never;
    b.box("plaster", -18.0, 0, za, dx0, 2.9, zb, rear, { skip: ["+y", "-x"], mats: m, colors: c, col: true, name: "rear-div" });
    b.box("plaster", dx1, 0, za, -15.0, 2.9, zb, rear, { skip: ["+y", "+x"], mats: m, colors: c, col: true, name: "rear-div" });
    b.box("plaster", dx0, 2.1, za, dx1, 2.9, zb, rear, { skip: ["+y", "-x", "+x"], mats: m, colors: c, name: "rear-lintel" });
  }
  b.box("roof", -18.25, 2.6, 0.4, -15.0, 2.9, 8.9, H(0x2a2724), { mats: { "-y": "plaster" }, colors: { "-y": H(0xdad4c0) }, skip: ["+x", "-x", "+z", "-z"] });
  b.newObj("rear-fit");
  for (const [lx, lz] of [[-16.5, 4.65], [-16.5, 2.1], [-16.5, 7.15]]) b.box("lamp", lx - 0.4, 2.56, lz - 0.1, lx + 0.4, 2.6, lz + 0.1, H(0xe9f4ff), { prop: true, name: "rear-lamp", skip: ["+y"] });
  b.plate("decal", "+z", 3.9, -16.2, -15.5, 1.55, 1.8, "restW", [1, 1, 1], { name: "women-sign" });
  b.plate("decal", "-z", 5.4, -16.2, -15.5, 1.55, 1.8, "restM", [1, 1, 1], { name: "men-sign" });
  b.box("wood", -17.2, 0.01, 2.8, -17.14, 2.05, 3.85, H(0x7e6a4c), { prop: true, name: "door-leaf" });
  b.box("wood", -17.2, 0.01, 5.45, -17.14, 2.05, 6.5, H(0x7e6a4c), { prop: true, name: "door-leaf" });
  b.cols.push({ x0: -17.22, z0: 2.8, x1: -17.12, z1: 3.65, name: "door-leaf", group: "" }, { x0: -17.22, z0: 5.65, x1: -17.12, z1: 6.5, name: "door-leaf", group: "" });
  for (const mir of [0, 1]) {
    const zw = mir ? 8.65 : 0.65, sg = mir ? -1 : 1, zt = zw + sg * 1.85;
    b.newObj("bath" + mir);
    const span = (d0: number, d1: number): [number, number] => [Math.min(zw + sg * d0, zw + sg * d1), Math.max(zw + sg * d0, zw + sg * d1)];
    const part = (m: Parameters<Builder["box"]>[0], x0: number, y0: number, d0: number, x1: number, y1: number, d1: number, col: typeof white, name: string, solid = false) => {
      const [za, zb] = span(d0, d1); b.box(m, x0, y0, za, x1, y1, zb, col, { prop: true, col: solid, name });
    };
    const enamel = H(0xf4f2ea), grout = H(0x2f4a48), oak = H(0x6e4a2c), dark = H(0x22201e);
    for (let ix = 0; ix < 10; ix++) for (let iz = 0; iz < 10; iz++) if ((ix + iz) % 2) part("ceramic", -18 + ix * 0.3, 0, iz * 0.3, -17.7 + ix * 0.3, 0.004, iz * 0.3 + 0.3, H(0x3c4442), "floor-check");
    const wains = (x0: number, d0: number, x1: number, d1: number) => { part("ceramic", x0, 0, d0, x1, 1.35, d1, enamel, "wainscot"); part("ceramic", x0, 1.35, d0, x1, 1.41, d1, grout, "wainscot-rail"); };
    wains(-18, 0, -17.985, 3); wains(-15.015, 0, -15, 3); wains(-18, 0, -15, 0.015); wains(-16.3, 2.985, -15, 3); wains(-18, 2.985, -17.2, 3);
    b.lathe("ceramic", -17.54, zt, 0, [[0, 0], [0.15, 0], [0.13, 0.05], [0.09, 0.16], [0.11, 0.24], [0.19, 0.36], [0.2, 0.41], [0.15, 0.41], [0.11, 0.33], [0, 0.3]], enamel, { prop: true, col: true, name: "toilet", seg: 20, sx: 1.3 });
    b.lathe("ceramic", -17.54, zt, 0.41, [[0.13, 0], [0.205, 0], [0.205, 0.025], [0.13, 0.025], [0.13, 0]], H(0xd9d5c8), { prop: true, name: "toilet-seat", seg: 20, sx: 1.3 });
    b.box("ceramic", -18.0, 0.42, zt - 0.23, -17.79, 0.82, zt + 0.23, enamel, { prop: true, name: "cistern" });
    b.box("ceramic", -18.0, 0.82, zt - 0.25, -17.77, 0.87, zt + 0.25, enamel, { prop: true, name: "cistern-lid" });
    b.box("ceramic", -17.79, 0.44, zt - 0.18, -17.75, 0.8, zt + 0.18, H(0xe6e3d8), { prop: true, name: "toilet-lid" });
    b.box("metal", -17.79, 0.72, zt + 0.14, -17.73, 0.75, zt + 0.22, chrome, { prop: true, name: "flush-lever" });
    part("laminate", -17.985, 0.18, 1.2, -17.1, 1.75, 1.24, H(0x5d7a6c), "screen", true);
    for (const x of [-17.94, -17.13]) part("metal", x, 0, 1.205, x + 0.03, 1.82, 1.235, chrome, "screen-post");
    b.tube("ceramic", [[-17.56, 0.72, zw + sg * 1.31], [-17.42, 0.72, zw + sg * 1.31]], 0.055, enamel);
    part("metal", -17.58, 0.71, 1.24, -17.56, 0.73, 1.31, chrome, "roll-arm");
    part("laminate", -17.55, 0, 0.015, -15.45, 0.1, 0.42, dark, "vanity-kick", true);
    part("wood", -17.6, 0.1, 0.015, -15.4, 0.8, 0.48, oak, "vanity", true);
    for (let k = 0; k < 4; k++) { const x = -17.57 + k * 0.545; part("wood", x, 0.14, 0.48, x + 0.51, 0.75, 0.495, H(0x84603c), "cupboard"); part("metal", x + (k % 2 ? 0.05 : 0.43), 0.45, 0.495, x + (k % 2 ? 0.08 : 0.46), 0.55, 0.52, chrome, "knob"); }
    part("laminate", -17.64, 0.8, 0.015, -15.36, 0.86, 0.54, H(0x2c2c30), "counter");
    part("laminate", -17.64, 0.86, 0.015, -15.36, 0.98, 0.04, H(0x2c2c30), "splashback");
    for (const sx of [-17.0, -16.0]) {
      b.lathe("ceramic", sx, zw + sg * 0.3, 0.86, [[0, 0.005], [0.14, 0.01], [0.17, 0.075], [0.19, 0.08], [0.2, 0.06], [0.16, 0]], enamel, { prop: true, name: "basin", seg: 20, sx: 1.15 });
      b.tube("metal", [[sx, 0.86, zw + sg * 0.08], [sx, 1.04, zw + sg * 0.08], [sx, 1.07, zw + sg * 0.13], [sx, 1.02, zw + sg * 0.2]], 0.014, chrome);
      for (const dx of [-0.09, 0.09]) b.cyl("metal", sx + dx, zw + sg * 0.08, 0.86, 0.91, 0.018, chrome, { prop: true, name: "tap" });
      part("metal", sx + 0.27, 1.05, 0.015, sx + 0.35, 1.2, 0.09, chrome, "soap");
    }
    b.plate("decal", mir ? "-z" : "+z", zw + sg * 0.018, -17.4, -15.6, 1.15, 2.1, "mirror", [1, 1, 1], { name: "mirror" });
    for (const [x0, y0, x1, y1] of [[-17.46, 1.09, -15.54, 1.15], [-17.46, 2.1, -15.54, 2.16], [-17.46, 1.15, -17.4, 2.1], [-15.6, 1.15, -15.54, 2.1]]) part("wood", x0, y0, 0.015, x1, y1, 0.055, oak, "mirror-frame");
    part("metal", -17.2, 2.24, 0.015, -15.8, 2.3, 0.08, chrome, "light-bar");
    part("lamp", -17.15, 2.21, 0.02, -15.85, 2.24, 0.09, H(0xfff1d0), "light-strip");
    part("metal", -15.12, 1.45, 0.85, -15.015, 1.82, 1.15, chrome, "towels");
    part("ceramic", -15.125, 1.4, 0.93, -15.11, 1.46, 1.07, enamel, "towel-sheet");
    b.cyl("metal", -15.3, zw + sg * 0.85, 0, 0.55, 0.15, steelC, { prop: true, col: true, name: "bin", seg: 16 });
    b.cyl("metal", -15.3, zw + sg * 0.85, 0.55, 0.6, 0.165, dark, { prop: true, name: "bin-lid", seg: 16 });
    b.cyl("metal", -16.5, zw + sg * 1.9, 0.002, 0.008, 0.09, dark, { prop: true, name: "drain", seg: 14 });
    out.baths.push({ x: -16.6, z: mir ? 7.0 : 2.3, r: 0.9 });
  }
  b.newObj("sign");
  b.box("metal", -6.5, 4.1, -4.2, -6.3, 5.9, 4.2, H(0x2a2a26), { name: "sign-cabinet", mats: { "+x": "sign" }, colors: { "+x": [1, 1, 1] }, uvs: { "+x": [0, 0, 1, 1] }, skip: ["-x"] });
  b.box("metal", -6.5, 3.6, 5.5, -4.6, 5.4, 5.7, H(0x2a2a26), { name: "blade-sign", mats: { "+z": "blade", "-z": "blade" }, colors: { "+z": [1, 1, 1], "-z": [1, 1, 1] }, uvs: { "+z": [0, 0, 1, 1], "-z": [0, 0, 1, 1] }, skip: ["-x"] });
  out.lights.push(
    { x: -9.9, y: 2.14, z: -3.3, color: 0xf4f2c4, intensity: 9, dist: 14, kind: "int" },
    { x: -9.9, y: 2.14, z: 3.3, color: 0xf4f2c4, intensity: 9, dist: 14, kind: "int" },
    { x: -3.4, y: 2.0, z: -4, color: 0xffcc78, intensity: 18, dist: 15, kind: "ext" },
    { x: -3.4, y: 2.0, z: 4, color: 0xffcc78, intensity: 18, dist: 15, kind: "ext" },
    { x: -4.2, y: 4.6, z: 0, color: 0xffd23c, intensity: 22, dist: 16, kind: "sign" },
    { x: -16.5, y: 2.1, z: 4.65, color: 0xdfeaff, intensity: 2.5, dist: 10, kind: "rear" },
  );
  return out;
}
