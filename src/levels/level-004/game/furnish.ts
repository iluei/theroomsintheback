import { almondBottleGeometry } from "../../../shared/objects/almond-bottle";
import { batteryPackGeometry } from "../../../shared/objects/battery-pack";
import { rationTinGeometry } from "../../../shared/objects/ration-tin";
// Furnishing: props are placed from the surface that holds them (floor, wall face plane, desk top, ceiling) and never inside reserved
// door zones, columns or each other. Each prop records its bounds and support so the audit can verify it.
import { BM, CEIL, HW, S, SIGN, hash01, type V3 } from "./core";
import { Frame, GB } from "./gb";
import type { Ctx, PropRec } from "./mesher";
import type { Room } from "./world";

type R4 = { x0: number; z0: number; x1: number; z1: number };
const hit = (a: R4, b: R4, m = 0) => a.x1 + m > b.x0 && a.x0 - m < b.x1 && a.z1 + m > b.z0 && a.z0 - m < b.z1;
const ST = [[0, 1], [-1, 0], [0, -1], [1, 0]], SN = [[-1, 0], [0, -1], [1, 0], [0, 1]];
const occOf = (ctx: Ctx, r: Room) => { let a = ctx.occ.get(r.id); if (!a) { a = []; ctx.occ.set(r.id, a); } return a; };
const planeOf = (r: Room, side: number) => (side === 0 ? r.X1 : side === 1 ? r.Z1 : side === 2 ? r.X0 : r.Z0);
const ext = (r: Room, side: number): [number, number] => (side === 0 || side === 2 ? [r.Z0, r.Z1] : [r.X0, r.X1]);

function frame(ctx: Ctx, r: Room, side: number, t: number) {
  const ox = side === 0 ? r.X1 : side === 2 ? r.X0 : t, oz = side === 1 ? r.Z1 : side === 3 ? r.Z0 : t;
  return new Frame(ctx.gb, ox, oz, ST[side][0], ST[side][1], SN[side][0], SN[side][1]);
}
function freeRect(ctx: Ctx, r: Room, rc: R4, m = 0.25, inset = 0): boolean {
  if (rc.x0 < r.X0 + inset - 1e-6 || rc.x1 > r.X1 - inset + 1e-6 || rc.z0 < r.Z0 + inset - 1e-6 || rc.z1 > r.Z1 - inset + 1e-6) return false;
  if (r.reserve.some((q) => hit(rc, q, 0.05))) return false;
  if (r.cols.some((q) => hit(rc, q, 0.35))) return false;
  return !occOf(ctx, r).some((q) => hit(rc, q, m));
}
const overlapsOpening = (r: Room, side: number, a: number, b: number) => r.open[side].some((o) => o.b > a - 0.12 && o.a < b + 0.12);

function tryWall(ctx: Ctx, r: Room, side: number, len: number, depth: number, margin = 0.45, tries = 14, m = 0.25) {
  const [t0, t1] = ext(r, side);
  if (t1 - t0 < len + 2 * margin) return null;
  for (let k = 0; k < tries; k++) {
    const t = t0 + margin + len / 2 + ctx.rng.next() * (t1 - t0 - 2 * margin - len);
    const F = frame(ctx, r, side, t), rc = rectOf(F, -len / 2, 0, len / 2, depth);
    if (overlapsOpening(r, side, t - len / 2, t + len / 2) || !freeRect(ctx, r, rc, m)) continue;
    return { F, rc, t, side };
  }
  return null;
}
const rectOf = (F: Frame, u0: number, v0: number, u1: number, v1: number): R4 => { const q = F.rect(u0, v0, u1, v1); return { x0: q[0], z0: q[1], x1: q[2], z1: q[3] }; };
function tryFloor(ctx: Ctx, r: Room, w: number, d: number, margin = 0.75, tries = 18): R4 | null {
  for (let k = 0; k < tries; k++) {
    const swap = ctx.rng.chance(0.5), ww = swap ? d : w, dd = swap ? w : d;
    const x = r.X0 + margin + ww / 2 + ctx.rng.next() * Math.max(0, r.X1 - r.X0 - 2 * margin - ww), z = r.Z0 + margin + dd / 2 + ctx.rng.next() * Math.max(0, r.Z1 - r.Z0 - 2 * margin - dd);
    const rc = { x0: x - ww / 2, x1: x + ww / 2, z0: z - dd / 2, z1: z + dd / 2 };
    if (freeRect(ctx, r, rc, 0.5, margin)) return rc;
  }
  return null;
}
function addFloor(ctx: Ctx, r: Room, rc: R4, h: number, name: string, solid = true, y1 = h) {
  occOf(ctx, r).push(rc);
  if (solid) ctx.out.cols.push({ ...rc, h });
  ctx.out.props.push({ name, b: [rc.x0, 0, rc.z0, rc.x1, y1, rc.z1], sup: "floor" });
}
function addWall(ctx: Ctx, r: Room, side: number, F: Frame, rc: R4, name: string, y0: number, y1: number, h = 1.0, solid = true, reg = true) {
  if (reg) occOf(ctx, r).push(rc);
  if (solid) ctx.out.cols.push({ ...rc, h });
  const rec: PropRec = { name, b: [rc.x0, y0, rc.z0, rc.x1, y1, rc.z1], sup: "wall", plane: planeOf(r, side), axis: side === 0 || side === 2 ? 0 : 1 };
  void F; ctx.out.props.push(rec);
}
let itemN = 0;
function addItem(ctx: Ctx, id: string, x: number, y: number, z: number, sup: number) {
  ctx.out.items.push({ key: `${ctx.plan.bi},${ctx.plan.bj},i${itemN++}`, id, x, y, z, sup });
}
const dent = (ctx: Ctx, r: Room, x0: number, z0: number, x1: number, z1: number) => { ctx.gb.set(S.DENT, r.wing.carpet, 0); ctx.gb.quad([x0, 0.006, z0], [x1, 0.006, z0], [x1, 0.006, z1], [x0, 0.006, z1], [0, 1, 0]); };

function signPlate(ctx: Ctx, r: Room, side: number, t: number, y: number, w: number, h: number, cell: number, back: V3 = [0.9, 0.9, 0.88]) {
  const F = frame(ctx, r, side, t), gb = ctx.gb, D = 0.012;
  const rc = rectOf(F, -w / 2, 0, w / 2, D);
  if (occOf(ctx, r).some((q) => hit(rc, q, 0.03))) return;
  gb.set(S.PAINT, back, 0); F.box(-w / 2, y, 0, w / 2, y + h, D, "bf");
  const cx = cell % 8, cy = Math.floor(cell / 8), u0 = cx / 8, u1 = (cx + 1) / 8, v0 = 1 - (cy + 1) / 8, v1 = 1 - cy / 8;
  gb.set(S.SIGN, [1, 1, 1], 0);
  const a = F.w(-w / 2, D), b = F.w(w / 2, D);
  gb.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]], [SN[side][0], 0, SN[side][1]], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  addWall(ctx, r, side, F, rc, "sign", y, y + h, 1, false, true);
}
function wallSign(ctx: Ctx, r: Room, side: number, len: number, y: number, w: number, h: number, cell: number, back?: V3): boolean {
  const q = tryWall(ctx, r, side, Math.max(len, w), 0.02, 0.4, 10, 0.0);
  if (!q) return false;
  signPlate(ctx, r, side, q.t, y, w, h, cell, back); return true;
}
function plateAt(ctx: Ctx, r: Room, side: number, t: number, y: number, w: number, h: number, col: V3, name: string, surf: number = S.PLASTIC, D = 0.012) {
  const [t0, t1] = ext(r, side);
  if (t - w / 2 < t0 + 0.05 || t + w / 2 > t1 - 0.05 || overlapsOpening(r, side, t - w / 2, t + w / 2)) return;
  const F = frame(ctx, r, side, t), rc = rectOf(F, -w / 2, 0, w / 2, D);
  if (occOf(ctx, r).some((q) => hit(rc, q, 0.03))) return;
  ctx.gb.set(surf, col, 0); F.soft(-w / 2, y, 0, w / 2, y + h, D, 0.004);
  if (name === "outlet") { ctx.gb.set(S.DARK, [0.12, 0.12, 0.13], 0); for (const e of [0.022, 0.07]) { for (const u of [-0.014, 0.008]) F.box(u, y + e, D, u + 0.006, y + e + 0.022, D + 0.002, "b"); } }
  if (name === "switch") { ctx.gb.set(S.PLASTIC, [0.8, 0.8, 0.76], 0); F.soft(-0.016, y + 0.032, D, 0.016, y + 0.084, D + 0.012, 0.004); ctx.gb.set(S.METAL, [0.6, 0.6, 0.62], 0); for (const e of [0.012, 0.096]) F.tube([0, y + e, D], [0, y + e, D + 0.003], 0.005, 6); }
  addWall(ctx, r, side, F, rc, name, y, y + h, 0, false, true);
}
function outlets(ctx: Ctx, r: Room) {
  const n = 1 + ctx.rng.int(0, 2);
  for (let k = 0; k < n; k++) {
    const side = ctx.rng.int(0, 3), [t0, t1] = ext(r, side), t = t0 + 0.5 + ctx.rng.next() * (t1 - t0 - 1);
    plateAt(ctx, r, side, t, 0.3, 0.07, 0.115, [0.9, 0.9, 0.86], "outlet");
  }
  for (const d of r.open.flatMap((o, side) => o.filter((p) => p.kind === "door").map((p) => ({ side, p })))) {
    const [t0, t1] = ext(r, d.side), t = d.p.b + 0.22 <= t1 - 0.3 ? d.p.b + 0.22 : d.p.a - 0.22;
    if (t > t0 + 0.3) plateAt(ctx, r, d.side, t, 1.15, 0.07, 0.115, [0.92, 0.92, 0.88], "switch");
  }
}
function extinguisher(ctx: Ctx, r: Room) {
  const q = tryWall(ctx, r, ctx.rng.int(0, 3), 0.3, 0.2, 0.5, 8);
  if (!q) return;
  const F = q.F, gb = ctx.gb;
  gb.set(S.METAL, [0.3, 0.3, 0.32], 0); F.box(-0.04, 1.2, 0, 0.04, 1.25, 0.03, "b"); F.box(-0.045, 0.98, 0, 0.045, 1.02, 0.03, "b");
  gb.set(S.PAINT, [0.7, 0.08, 0.06], 0); F.lathe(0, 0.095, [[0.05, 0.78], [0.068, 0.8], [0.07, 0.82], [0.07, 1.24], [0.058, 1.28], [0.025, 1.3]], 14);
  gb.set(S.CARD, [0.92, 0.9, 0.82], 0); F.lathe(0, 0.095, [[0.0715, 0.92], [0.0715, 1.08]], 14, false);
  gb.set(S.METAL, [0.55, 0.5, 0.3], 0); F.lathe(0, 0.095, [[0.025, 1.3], [0.025, 1.33]], 10);
  gb.set(S.METAL, [0.2, 0.2, 0.2], 0); F.soft(-0.015, 1.325, 0.085, 0.015, 1.35, 0.175, 0.005); F.soft(-0.012, 1.362, 0.08, 0.012, 1.378, 0.16, 0.005); F.tube([0, 1.33, 0.095], [0, 1.37, 0.095], 0.01);
  gb.set(S.METAL, [0.85, 0.85, 0.87], 0); F.tube([0.024, 1.315, 0.095], [0.044, 1.315, 0.095], 0.016, 10);
  gb.set(S.RUBBER, [0.05, 0.05, 0.05], 0); F.tube([-0.022, 1.315, 0.1], [-0.095, 1.27, 0.11], 0.011); F.tube([-0.095, 1.27, 0.11], [-0.095, 0.98, 0.12], 0.011); F.tube([-0.095, 0.98, 0.12], [-0.075, 0.92, 0.15], 0.015);
  addWall(ctx, r, q.side, F, rectOf(F, -0.15, 0, 0.15, 0.17), "extinguisher", 0.78, 1.38, 1.4, true);
}
function borderSigns(ctx: Ctx, r: Room) {
  r.open.forEach((ops, side) => ops.forEach((p) => {
    if (p.kind !== "door" || p.ref >= 0 && ctx.plan.doors[p.ref]?.ra >= 0) return;
    const [t0, t1] = ext(r, side), t = p.b + 0.75 < t1 - 0.4 ? p.b + 0.75 : p.a - 0.75;
    if (t < t0 + 0.4 || overlapsOpening(r, side, t - 0.3, t + 0.3)) return;
    if (r.kind === "stair" || r.kind === "lobby") return;
    if (occOf(ctx, r).some((q) => hit(rectOf(frame(ctx, r, side, t), -0.25, 0, 0.25, 0.012), q, 0.03))) return;
    signPlate(ctx, r, side, t, 1.65, 0.5, 0.25, SIGN.WING + r.wing.no - 1, [0.92, 0.92, 0.9]);
  }));
}

export function itemGeometry(id: string): GB {
  const g = new GB();
  const src = id === "ration" ? rationTinGeometry() : id === "battery" ? batteryPackGeometry() : almondBottleGeometry();
  const p = src.attributes.position, n = src.attributes.normal, c = src.attributes.color;
  for (let i = 0; i < p.count; i += 3) {
    g.set(S.PAINT, [c.getX(i), c.getY(i), c.getZ(i)], 0);
    const tri = [0, 1, 2].map((k): [number, number, number] => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]);
    g.poly(tri, [n.getX(i) + n.getX(i + 1) + n.getX(i + 2), n.getY(i) + n.getY(i + 1) + n.getY(i + 2), n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2)]);
  }
  src.dispose();
  return g;
}
function cooler(ctx: Ctx, r: Room, side: number, t: number, extra = true) {
  const F = frame(ctx, r, side, t), gb = ctx.gb, out = ctx.out, id = `${ctx.plan.bi},${ctx.plan.bj},c${out.acts.length}`;
  const roll = ctx.rng.next(), level = roll < 0.4 ? 0 : roll < 0.7 ? 1 : 2;
  const cu = -0.3;
  gb.set(S.PLASTIC, [0.86, 0.88, 0.9], 0); F.soft(cu - 0.17, 0, 0, cu + 0.17, 0.98, 0.34, 0.02);
  gb.set(S.DARK, [0.14, 0.15, 0.16], 0); for (let k = 0; k < 5; k++) F.box(cu - 0.1, 0.14 + k * 0.055, 0.34, cu + 0.1, 0.165 + k * 0.055, 0.343, "b");
  F.box(cu - 0.1, 0.72, 0.38, cu + 0.1, 0.722, 0.385, ""); for (let k = 0; k < 7; k++) F.box(cu - 0.1 + k * 0.03, 0.72, 0.345, cu - 0.088 + k * 0.03, 0.724, 0.378, "d");
  gb.set(S.METAL, [0.75, 0.76, 0.78], 0); for (const u of [-0.045, 0.045]) { F.tube([cu + u, 0.82, 0.34], [cu + u, 0.82, 0.375], 0.012); F.tube([cu + u, 0.82, 0.368], [cu + u, 0.775, 0.368], 0.008); }
  gb.set(S.PLASTIC, [0.12, 0.14, 0.16], 0); F.box(cu - 0.1, 0.74, 0.34, cu + 0.1, 0.9, 0.345, "b");
  gb.set(S.PAINT, [0.75, 0.1, 0.1], 0); F.box(cu - 0.06, 0.8, 0.345, cu - 0.03, 0.84, 0.37, "b");
  gb.set(S.PAINT, [0.1, 0.25, 0.75], 0); F.box(cu + 0.03, 0.8, 0.345, cu + 0.06, 0.84, 0.37, "b");
  gb.set(S.METAL, [0.7, 0.7, 0.72], 0); F.box(cu - 0.12, 0.7, 0.34, cu + 0.12, 0.72, 0.4, "b");
  gb.set(S.PLASTIC, [0.55, 0.72, 0.92], 0);
  for (const y of [0.98, 1.18, 1.36]) F.cyl(cu, 0.17, y, y + 0.02, 0.145, 0.145, 16, true, y > 0.98);
  F.cyl(cu, 0.17, 1.38, 1.46, 0.145, 0.05, 16, false, false); gb.set(S.PLASTIC, [0.2, 0.4, 0.75], 0); F.cyl(cu, 0.17, 1.46, 1.48, 0.05, 0.05, 12, true, true);
  const w = new GB(); w.set(S.WATER, [0.6, 0.8, 0.95], 0); w.cyl(0, 0, 0, 0.38, 0.125, 0.125, 16, true, false);
  const wp = F.w(cu, 0.17);
  out.dyn.push({ kind: "water", id, gb: w, px: wp[0], py: 0.99, pz: wp[1], data: { level: level === 0 ? 1 : level === 1 ? 0.5 : 0.03 } });
  const fp = F.w(cu, 0.78);
  out.acts.push({ kind: "cooler", id, x: fp[0], y: 1, z: fp[1], r: 1.5, nx: SN[side][0], nz: SN[side][1], stock: level === 0 ? 3 : level === 1 ? 1 : 0, level, seed: 0 });
  addWall(ctx, r, side, F, rectOf(F, cu - 0.17, 0, cu + 0.17, 0.4), "cooler", 0, 1.48, 1.5, true);
  out.props.pop(); out.props.push({ name: "cooler", b: [...(() => { const q = F.rect(cu - 0.17, 0, cu + 0.17, 0.4); return [q[0], 0, q[1], q[2], 1.48, q[3]]; })()] as PropRec["b"], sup: "floor" });
  if (extra) {
    gb.set(S.WOOD, [0.72, 0.6, 0.45], 0);
    F.soft(0.02, 0.72, 0, 0.46, 0.75, 0.4, 0.008); F.box(0.06, 0.22, 0.03, 0.42, 0.24, 0.37, ""); for (const u of [0.04, 0.44]) for (const v of [0.035, 0.365]) F.tube([u, 0, v], [u, 0.72, v], 0.017);
    const rc = rectOf(F, 0.02, 0, 0.46, 0.4); addFloor(ctx, r, rc, 0.75, "cupstand", true, 0.75);
    gb.set(S.CARD, [0.95, 0.95, 0.93], 0);
    for (const [u, v, n] of [[0.14, 0.2, 3], [0.3, 0.2, 2]]) for (let k = 0; k < n; k++) F.cyl(u, v, 0.75 + k * 0.025, 0.75 + k * 0.025 + 0.09, 0.028, 0.04, 12, k === n - 1, false);
    out.props.push({ name: "cups", b: [rc.x0 + 0.05, 0.75, rc.z0 + 0.05, rc.x1 - 0.05, 0.9, rc.z1 - 0.05], sup: "top", top: 0.75 });
    gb.set(S.CARD, [0.95, 0.95, 0.93], 0); F.cyl(0.25, 0.62, 0, 0.09, 0.028, 0.04, 12, true, false);
    const cp = F.w(0.25, 0.62); out.props.push({ name: "cup", b: [cp[0] - 0.04, 0, cp[1] - 0.04, cp[0] + 0.04, 0.09, cp[1] + 0.04], sup: "floor" });
  }
  const rcAll = rectOf(F, cu - 0.17, 0, extra ? 0.46 : cu + 0.17, 0.4); occOf(ctx, r).push(rcAll);
  ctx.out.lights.push({ x: fp[0], z: fp[1], y: 1, R: 2.5, I: 0.1, c: [0.8, 0.9, 1] });
}
function fountain(ctx: Ctx, r: Room, side: number, t: number) {
  const F = frame(ctx, r, side, t), gb = ctx.gb, out = ctx.out, id = `${ctx.plan.bi},${ctx.plan.bj},f${out.acts.length}`;
  gb.set(S.METAL, [0.72, 0.73, 0.75], 0); F.soft(-0.22, 0.78, 0, 0.22, 0.9, 0.42, 0.035);
  gb.set(S.DARK, [0.2, 0.22, 0.24], 0); F.lathe(0, 0.22, [[0.14, 0.9], [0.14, 0.904]], 16);
  gb.set(S.METAL, [0.82, 0.83, 0.85], 0); F.lathe(0, 0.22, [[0.155, 0.9], [0.15, 0.916], [0.14, 0.904]], 16, false); F.lathe(0, 0.22, [[0.025, 0.904], [0.02, 0.908]], 8);
  F.tube([0, 0.9, 0.08], [0, 0.97, 0.09], 0.012); F.tube([0, 0.97, 0.09], [0, 0.985, 0.14], 0.01); F.soft(-0.22, 0.9, 0, 0.22, 1.1, 0.03, 0.01);
  F.tube([0.17, 0.84, 0.41], [0.17, 0.84, 0.445], 0.022, 10);
  gb.set(S.METAL, [0.6, 0.6, 0.62], 0); F.soft(-0.2, 0.55, 0, 0.2, 0.78, 0.3, 0.02); F.tube([0, 0.3, 0.05], [0, 0.55, 0.05], 0.025);
  gb.set(S.DARK, [0.14, 0.15, 0.16], 0); for (let k = 0; k < 4; k++) F.box(-0.12, 0.6 + k * 0.035, 0.3, 0.12, 0.614 + k * 0.035, 0.303, "b");
  const p = F.w(0, 0.75);
  out.acts.push({ kind: "fountain", id, x: p[0], y: 1, z: p[1], r: 1.4, nx: SN[side][0], nz: SN[side][1], stock: 99, level: 0, seed: 0 });
  addWall(ctx, r, side, F, rectOf(F, -0.22, 0, 0.22, 0.42), "fountain", 0.55, 1.1, 1.1, true);
}
function vending(ctx: Ctx, r: Room, side: number, t: number) {
  const F = frame(ctx, r, side, t), gb = ctx.gb, out = ctx.out, id = `${ctx.plan.bi},${ctx.plan.bj},v${out.acts.length}`;
  const stock = ctx.rng.int(0, 3), seed = ctx.rng.int(0, 9), col: V3 = ctx.rng.chance(0.5) ? [0.55, 0.1, 0.1] : [0.15, 0.25, 0.45];
  gb.set(S.PLASTIC, col, 0); F.box(-0.45, 0.07, 0, 0.45, 1.85, 0.85, "b");
  gb.set(S.DARK, [0.1, 0.1, 0.11], 0); F.box(-0.41, 0, 0.04, 0.41, 0.07, 0.8, "dt");
  gb.set(S.METAL, [0.62, 0.63, 0.66], 0);
  for (const [u0, u1, y0, y1] of [[-0.43, -0.4, 0.47, 1.75], [0.13, 0.16, 0.47, 1.75], [-0.4, 0.13, 0.47, 0.5], [-0.4, 0.13, 1.72, 1.75]]) F.box(u0, y0, 0.85, u1, y1, 0.875, "b");
  F.tube([-0.3, 0.36, 0.865], [0.08, 0.36, 0.865], 0.012);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) F.soft(0.228 + x * 0.052, 0.96 + y * 0.052, 0.857, 0.266 + x * 0.052, 0.998 + y * 0.052, 0.868, 0.006);
  F.box(0.33, 1.2, 0.857, 0.36, 1.3, 0.87, "b"); F.soft(0.24, 0.55, 0.85, 0.38, 0.66, 0.872, 0.012);
  gb.set(S.VEND, [1, 1, 1], stock + seed * 10); F.box(-0.4, 0.5, 0.85, 0.13, 1.72, 0.857, "b");
  gb.set(S.PLASTIC, [0.1, 0.11, 0.12], 0); F.box(0.2, 0.9, 0.85, 0.4, 1.5, 0.857, "b"); F.box(-0.32, 0.12, 0.85, 0.1, 0.4, 0.858, "b");
  gb.set(S.GLOW, [0.9, 0.95, 1], 0); F.box(0.24, 1.38, 0.857, 0.36, 1.46, 0.861, "b");
  gb.set(S.METAL, [0.5, 0.5, 0.5], 0); F.box(0.24, 1.2, 0.857, 0.28, 1.24, 0.867, "b");
  const rc = rectOf(F, -0.45, 0, 0.45, 0.85), p = F.w(0, 1.25);
  out.acts.push({ kind: "vend", id, x: p[0], y: 1, z: p[1], r: 1.5, nx: SN[side][0], nz: SN[side][1], stock, level: 0, seed });
  const q = F.w(0, 1.3); out.lights.push({ x: q[0], z: q[1], y: 1.3, R: 3.5, I: 0.35, c: [0.75, 0.9, 1] });
  addFloor(ctx, r, rc, 1.85, "vending");
}
function desk(ctx: Ctx, r: Room, side: number, F: Frame, rc: R4) {
  const gb = ctx.gb;
  gb.set(S.WOOD, [0.6, 0.5, 0.38], 1); F.soft(-0.7, 0.72, 0, 0.7, 0.76, 0.72, 0.012);
  gb.set(S.METAL, [0.55, 0.56, 0.58], 0);
  for (const v of [0.06, 0.66]) { F.tube([-0.66, 0, v], [-0.66, 0.72, v], 0.022); F.lathe(-0.66, v, [[0.03, 0], [0.03, 0.015], [0.022, 0.02]], 8); }
  F.tube([-0.66, 0.14, 0.06], [-0.66, 0.14, 0.66], 0.014); F.box(-0.66, 0.34, 0.025, 0.26, 0.68, 0.04, "");
  gb.set(S.WOOD, [0.52, 0.43, 0.32], 1); F.box(0.26, 0.06, 0.03, 0.68, 0.72, 0.68, "t");
  gb.set(S.DARK, [0.14, 0.14, 0.15], 0); for (const v of [0.05, 0.6]) F.box(0.28, 0, v, 0.66, 0.06, v + 0.05, "dt");
  for (let k = 0; k < 3; k++) {
    const y = 0.09 + k * 0.205;
    gb.set(S.WOOD, [0.66, 0.55, 0.42], 1); F.soft(0.275, y, 0.68, 0.665, y + 0.19, 0.7, 0.006);
    gb.set(S.METAL, [0.78, 0.79, 0.81], 0); F.tube([0.41, y + 0.13, 0.712], [0.53, y + 0.13, 0.712], 0.008); for (const u of [0.42, 0.52]) F.tube([u, y + 0.13, 0.7], [u, y + 0.13, 0.712], 0.005, 6);
  }
  addFloor(ctx, r, rc, 0.76, "desk");
  ctx.out.props[ctx.out.props.length - 1].b[4] = 0.76;
  return side;
}
const CHAIRS = 0.3;
function chair(ctx: Ctx, r: Room, F: Frame, check = true) {
  const rc = rectOf(F, -0.3, 0.8, 0.3, 1.32);
  if (check ? !freeRect(ctx, r, rc, 0.05) : r.reserve.some((q) => hit(rc, q, 0.05))) return;
  const gb = ctx.gb;
  gb.set(S.METAL, [0.12, 0.12, 0.13], 0);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3, u = Math.cos(a) * 0.23, v = 1.06 + Math.sin(a) * 0.23;
    F.tube([0, 0.11, 1.06], [u, 0.065, v], 0.018, 6); F.tube([u, 0.03, v], [u, 0.065, v], 0.01, 6);
    F.tube([u - 0.018, 0.028, v], [u + 0.018, 0.028, v], 0.027, 8);
  }
  F.lathe(0, 1.06, [[0.045, 0.09], [0.038, 0.13], [0.03, 0.14], [0.03, 0.28]], 10);
  gb.set(S.METAL, [0.6, 0.61, 0.64], 0); F.lathe(0, 1.06, [[0.02, 0.28], [0.02, 0.4]], 10);
  gb.set(S.DARK, [0.1, 0.1, 0.11], 0); F.soft(-0.12, 0.39, 0.95, 0.12, 0.43, 1.17, 0.008); F.tube([0.1, 0.405, 1.06], [0.24, 0.39, 1.06], 0.007, 6);
  F.tube([0, 0.41, 1.14], [0, 0.45, 1.3], 0.018); F.tube([0, 0.45, 1.3], [0, 0.72, 1.305], 0.018);
  for (const u of [-0.27, 0.27]) { F.tube([u * 0.45, 0.41, 1.1], [u, 0.45, 1.1], 0.014, 6); F.tube([u, 0.45, 1.1], [u, 0.66, 1.08], 0.014, 6); F.soft(u - 0.028, 0.655, 0.92, u + 0.028, 0.695, 1.2, 0.014); }
  gb.set(S.FABRIC, [0.16, 0.2, 0.3], 0); F.soft(-0.25, 0.42, 0.84, 0.25, 0.51, 1.26, 0.04); F.soft(-0.22, 0.62, 1.235, 0.22, 1.08, 1.31, 0.032); F.soft(-0.17, 0.66, 1.215, 0.17, 0.82, 1.25, 0.016);
  addFloor(ctx, r, rc, 0.95, "chair", true, 1.08);
}
function computer(ctx: Ctx, F: Frame) {
  const gb = ctx.gb;
  gb.set(S.PLASTIC, [0.72, 0.7, 0.62], 0); F.soft(-0.14, 0.76, 0.1, 0.14, 0.78, 0.3, 0.008); F.tube([0, 0.78, 0.165], [0, 0.93, 0.165], 0.026, 10);
  F.soft(-0.27, 0.88, 0.14, 0.27, 1.24, 0.22, 0.018); F.soft(-0.17, 0.93, 0.095, 0.17, 1.17, 0.14, 0.02);
  gb.set(S.GLOW, [0.35, 0.6, 0.7], 0); F.box(-0.23, 0.92, 0.22, 0.23, 1.2, 0.226, "d");
  gb.set(S.DARK, [0.1, 0.1, 0.1], 0); F.box(0.19, 0.895, 0.22, 0.21, 0.905, 0.224, "b");
  gb.set(S.PLASTIC, [0.62, 0.6, 0.54], 0); F.soft(-0.23, 0.76, 0.42, 0.21, 0.778, 0.58, 0.006);
  gb.set(S.PLASTIC, [0.86, 0.84, 0.77], 0);
  for (let j = 0; j < 4; j++) for (let k = 0; k < 11; k++) F.box(-0.214 + k * 0.037, 0.778, 0.434 + j * 0.033, -0.186 + k * 0.037, 0.785, 0.459 + j * 0.033, "d");
  F.box(-0.1, 0.778, 0.566, 0.08, 0.784, 0.576, "d");
  gb.set(S.PLASTIC, [0.72, 0.7, 0.62], 0); F.soft(0.3, 0.76, 0.46, 0.37, 0.792, 0.57, 0.016);
  gb.set(S.RUBBER, [0.08, 0.08, 0.08], 0); F.tube([0.335, 0.766, 0.46], [0.3, 0.766, 0.3], 0.004, 5); F.tube([0.3, 0.766, 0.3], [0.1, 0.766, 0.2], 0.004, 5);
  F.tube([0.335, 0.792, 0.49], [0.335, 0.796, 0.51], 0.005, 6);
  const top = 0.8 + ctx.rng.next() * 0.1;
  for (let k = 0, y = 0.76; y < top - 1e-3; k++) {
    const y1 = Math.min(top, y + 0.016), o = ((k * 7) % 5 - 2) * 0.006;
    gb.set(S.CARD, k % 3 === 2 ? [0.85, 0.74, 0.5] : [0.92, 0.91, 0.86], 0); F.box(-0.62 + o, y, 0.2 - o, -0.38 + o, y1, 0.52 - o, "d"); y = y1;
  }
}
function workstations(ctx: Ctx, r: Room, n: number) {
  for (let k = 0; k < n; k++) {
    const rc = tryFloor(ctx, r, 1.6, 1.6, 0.7, 20); if (!rc) continue;
    const s = ctx.rng.int(0, 3), cx = (rc.x0 + rc.x1) / 2, cz = (rc.z0 + rc.z1) / 2;
    const F = new Frame(ctx.gb, cx - SN[s][0] * 0.7, cz - SN[s][1] * 0.7, ST[s][0], ST[s][1], SN[s][0], SN[s][1]);
    desk(ctx, r, s, F, rectOf(F, -0.7, 0, 0.7, 0.72)); computer(ctx, F); if (ctx.rng.chance(CHAIRS)) chair(ctx, r, F, false);
  }
}
function cabinets(ctx: Ctx, r: Room, side: number) {
  const q = tryWall(ctx, r, side, 2.4, 0.6, 0.4, 14, 0.15); if (!q) return;
  const gb = ctx.gb, F = q.F;
  for (let n = 0; n < 4; n++) {
    const u = -1.2 + n * 0.6;
    gb.set(S.METAL, [0.48, 0.5, 0.46], 0); F.box(u + 0.01, 0.06, 0, u + 0.59, 1.42, 0.545, "b"); F.soft(u + 0.008, 1.42, 0, u + 0.592, 1.45, 0.565, 0.008);
    gb.set(S.DARK, [0.14, 0.14, 0.15], 0); F.box(u + 0.04, 0, 0.02, u + 0.56, 0.06, 0.52, "dt");
    for (let k = 0; k < 4; k++) {
      const y = 0.08 + k * 0.335;
      gb.set(S.METAL, [0.54, 0.56, 0.52], 0); F.soft(u + 0.03, y, 0.545, u + 0.57, y + 0.315, 0.565, 0.007);
      gb.set(S.METAL, [0.78, 0.79, 0.8], 0); F.tube([u + 0.22, y + 0.21, 0.59], [u + 0.38, y + 0.21, 0.59], 0.01); for (const e of [0.23, 0.37]) F.tube([u + e, y + 0.21, 0.565], [u + e, y + 0.21, 0.59], 0.007, 6);
      F.box(u + 0.23, y + 0.245, 0.565, u + 0.37, y + 0.3, 0.57, "b"); gb.set(S.CARD, [0.92, 0.9, 0.82], 0); F.box(u + 0.24, y + 0.253, 0.57, u + 0.36, y + 0.292, 0.572, "b");
    }
    gb.set(S.METAL, [0.7, 0.62, 0.35], 0); F.tube([u + 0.52, 1.36, 0.565], [u + 0.52, 1.36, 0.574], 0.012, 8);
  }
  addFloor(ctx, r, q.rc, 1.45, "cabinet");
}
function meetingSet(ctx: Ctx, r: Room) {
  const rc = tryFloor(ctx, r, 2.8, 1.1, 1.1, 20); if (!rc) return;
  table(ctx, r, rc);
  if (!ctx.rng.chance(CHAIRS)) return;
  const alongX = rc.x1 - rc.x0 > rc.z1 - rc.z0, cx = (rc.x0 + rc.x1) / 2, cz = (rc.z0 + rc.z1) / 2;
  for (const s of alongX ? [1, 3] : [0, 2]) for (const o of [-0.8, 0, 0.8]) {
    const F = new Frame(ctx.gb, cx + (alongX ? o : 0) - SN[s][0] * 0.18, cz + (alongX ? 0 : o) - SN[s][1] * 0.18, ST[s][0], ST[s][1], SN[s][0], SN[s][1]);
    chair(ctx, r, F, false);
  }
}
function copier(ctx: Ctx, r: Room, side: number, t: number) {
  const F = frame(ctx, r, side, t), gb = ctx.gb;
  gb.set(S.PLASTIC, [0.82, 0.83, 0.8], 0); F.soft(-0.6, 0, 0, 0.6, 0.95, 0.75, 0.025);
  for (let k = 0; k < 3; k++) { const y = 0.08 + k * 0.2; gb.set(S.PLASTIC, [0.72, 0.74, 0.72], 0); F.soft(-0.52, y, 0.75, 0.22, y + 0.17, 0.766, 0.007); gb.set(S.DARK, [0.14, 0.15, 0.16], 0); F.box(-0.25, y + 0.11, 0.766, -0.05, y + 0.14, 0.769, "b"); }
  gb.set(S.DARK, [0.08, 0.09, 0.1], 0); F.box(-0.5, 0.74, 0.75, 0.2, 0.86, 0.753, "b");
  gb.set(S.CARD, [0.94, 0.94, 0.9], 0); F.box(-0.4, 0.74, 0.753, 0.08, 0.748, 0.86, "");
  gb.set(S.PLASTIC, [0.7, 0.72, 0.7], 0); F.soft(-0.6, 0.95, 0.0, 0.14, 1.06, 0.75, 0.02); F.soft(-0.56, 1.06, 0.04, 0.1, 1.1, 0.6, 0.012);
  F.soft(0.14, 0.95, 0.0, 0.6, 1.0, 0.75, 0.012); gb.set(S.DARK, [0.1, 0.12, 0.14], 0); F.box(0.2, 1.0, 0.48, 0.52, 1.008, 0.7, "d");
  for (let k = 0; k < 5; k++) { gb.set(S.PLASTIC, k === 4 ? [0.2, 0.65, 0.3] : [0.85, 0.85, 0.82], 0); F.soft(0.22 + k * 0.06, 1.008, 0.64, 0.26 + k * 0.06, 1.018, 0.68, 0.004); }
  gb.set(S.GLOW, [0.5, 0.9, 0.6], 0); F.box(0.24, 1.008, 0.52, 0.42, 1.012, 0.6, "d");
  addFloor(ctx, r, rectOf(F, -0.6, 0, 0.6, 0.75), 1.1, "copier");
}
function partition(ctx: Ctx, r: Room, x0: number, z0: number, x1: number, z1: number) {
  const gb = ctx.gb;
  gb.set(S.FABRIC, [0.42, 0.46, 0.5], 0); gb.box(x0, 0.04, z0, x1, 1.5, z1, 63);
  gb.set(S.METAL, [0.5, 0.5, 0.52], 0); gb.box(x0 - 0.0, 0, z0, x1, 0.04, z1, 63 & ~8);
  const alongX = x1 - x0 > z1 - z0;
  if (alongX) { gb.soft(x0, 1.5, z0 - 0.008, x1, 1.525, z1 + 0.008, 0.008); for (const x of [x0 + 0.015, x1 - 0.015]) gb.tube([x, 0.043, z1 + 0.012], [x, 1.497, z1 + 0.012], 0.012, 6); }
  else { gb.soft(x0 - 0.008, 1.5, z0, x1 + 0.008, 1.525, z1, 0.008); for (const z of [z0 + 0.015, z1 - 0.015]) gb.tube([x1 + 0.012, 0.043, z], [x1 + 0.012, 1.497, z], 0.012, 6); }
  const rc = { x0, z0, x1, z1 };
  ctx.out.cols.push({ ...rc, h: 1.5 }); occOf(ctx, r).push(rc);
  ctx.out.props.push({ name: "partition", b: [x0, 0, z0, x1, 1.5, z1], sup: "floor" });
}
function cubicles(ctx: Ctx, r: Room) {
  const pitchX = 2.4, pitchZ = 3.0;
  for (let z = r.Z0 + 1.3; z < r.Z1 - 1.3; z += pitchZ) for (let x = r.X0 + 1.3; x < r.X1 - 3.0; x += pitchX) {
    const px = Math.round(x / 0.6) * 0.6, pz = Math.round(z / 0.6) * 0.6;
    const A = { x0: px, x1: px + 1.8, z0: pz - 0.03, z1: pz + 0.03 }, B = { x0: px, x1: px + 0.06, z0: pz + 0.03, z1: pz + 1.8 };
    const area = { x0: px - 0.1, x1: px + 1.9, z0: pz - 0.1, z1: pz + 1.9 };
    if (!freeRect(ctx, r, area, 0.15, 0.9)) continue;
    if (r.sub === 2 || ctx.rng.chance(0.55)) {
      partition(ctx, r, A.x0, A.z0, A.x1, A.z1); partition(ctx, r, B.x0, B.z0, B.x1, B.z1);
      if (r.kind === "base" || ctx.rng.chance(0.45)) {
        const F = new Frame(ctx.gb, px + 0.98, pz + 0.04, ST[3][0], ST[3][1], SN[3][0], SN[3][1]);
        desk(ctx, r, 3, F, rectOf(F, -0.7, 0, 0.7, 0.72)); if (r.kind === "base") computer(ctx, F); if (ctx.rng.chance(CHAIRS)) chair(ctx, r, F, false);
      }
    }
    else { occOf(ctx, r).push(area); dent(ctx, r, px + 0.1, pz + 0.1, px + 0.45, pz + 0.45); dent(ctx, r, px + 1.2, pz + 1.0, px + 1.55, pz + 1.35); }
  }
}
function ghostDesk(ctx: Ctx, r: Room) {
  const rc = tryFloor(ctx, r, 1.5, 0.8, 1.0, 10);
  if (!rc) return;
  occOf(ctx, r).push(rc);
  const s = 0.09;
  for (const [x, z] of [[rc.x0 + 0.05, rc.z0 + 0.05], [rc.x1 - 0.05 - s, rc.z0 + 0.05], [rc.x0 + 0.05, rc.z1 - 0.05 - s], [rc.x1 - 0.05 - s, rc.z1 - 0.05 - s]]) dent(ctx, r, x, z, x + s, z + s);
}
function table(ctx: Ctx, r: Room, rc: R4) {
  const gb = ctx.gb;
  gb.set(S.WOOD, [0.5, 0.38, 0.28], 1); gb.soft(rc.x0, 0.72, rc.z0, rc.x1, 0.76, rc.z1, 0.012);
  gb.set(S.WOOD, [0.4, 0.3, 0.22], 1);
  for (const z of [rc.z0 + 0.07, rc.z1 - 0.09]) gb.box(rc.x0 + 0.1, 0.65, z, rc.x1 - 0.1, 0.72, z + 0.02, 63 & ~4);
  for (const x of [rc.x0 + 0.07, rc.x1 - 0.09]) gb.box(x, 0.65, rc.z0 + 0.1, x + 0.02, 0.72, rc.z1 - 0.1, 63 & ~4);
  gb.set(S.METAL, [0.5, 0.5, 0.52], 0);
  for (const [x, z] of [[rc.x0 + 0.08, rc.z0 + 0.08], [rc.x1 - 0.08, rc.z0 + 0.08], [rc.x0 + 0.08, rc.z1 - 0.08], [rc.x1 - 0.08, rc.z1 - 0.08]]) gb.lathe(x, z, [[0.022, 0], [0.028, 0.015], [0.018, 0.03], [0.026, 0.65], [0.036, 0.66], [0.036, 0.72]], 8);
  addFloor(ctx, r, rc, 0.76, "table");
}
function counter(ctx: Ctx, r: Room, side: number, t: number, len: number) {
  const F = frame(ctx, r, side, t), gb = ctx.gb;
  gb.set(S.WOOD, [0.78, 0.76, 0.7], 2); F.box(-len / 2, 0.08, 0, len / 2, 0.86, 0.57, "b");
  gb.set(S.DARK, [0.14, 0.14, 0.15], 0); F.box(-len / 2 + 0.02, 0, 0.02, len / 2 - 0.02, 0.08, 0.52, "dt");
  const dw = len / 4;
  for (let k = 0; k < 4; k++) {
    const u = -len / 2 + k * dw;
    gb.set(S.WOOD, [0.84, 0.82, 0.76], 2); F.soft(u + 0.012, 0.1, 0.57, u + dw - 0.012, 0.66, 0.595, 0.008); F.soft(u + 0.012, 0.68, 0.57, u + dw - 0.012, 0.84, 0.595, 0.008);
    gb.set(S.METAL, [0.75, 0.76, 0.78], 0); const hu = k % 2 ? u + 0.06 : u + dw - 0.06;
    F.tube([hu, 0.46, 0.61], [hu, 0.6, 0.61], 0.008, 6); F.tube([u + dw / 2 - 0.07, 0.76, 0.61], [u + dw / 2 + 0.07, 0.76, 0.61], 0.008, 6);
  }
  gb.set(S.METAL, [0.7, 0.7, 0.72], 0); F.soft(-len / 2, 0.86, 0, len / 2, 0.9, 0.62, 0.01);
  gb.set(S.DARK, [0.25, 0.26, 0.28], 0); F.box(-0.3, 0.9, 0.1, 0.3, 0.905, 0.5, "d");
  gb.set(S.METAL, [0.82, 0.83, 0.85], 0); for (const [u0, v0, u1, v1] of [[-0.32, 0.08, 0.32, 0.1], [-0.32, 0.5, 0.32, 0.52], [-0.32, 0.1, -0.3, 0.5], [0.3, 0.1, 0.32, 0.5]]) F.box(u0, 0.9, v0, u1, 0.914, v1, "d");
  F.tube([0, 0.9, 0.07], [0, 1.1, 0.07], 0.014); F.tube([0, 1.1, 0.07], [0, 1.13, 0.13], 0.012); F.tube([0, 1.13, 0.13], [0, 1.09, 0.2], 0.012);
  for (const u of [-0.09, 0.09]) { F.tube([u, 0.9, 0.06], [u, 0.945, 0.06], 0.012); F.tube([u - 0.025, 0.945, 0.06], [u + 0.025, 0.945, 0.06], 0.008, 6); }
  addFloor(ctx, r, rectOf(F, -len / 2, 0, len / 2, 0.62), 0.9, "counter");
  return F;
}
function fridge(ctx: Ctx, r: Room, side: number, t: number) {
  const F = frame(ctx, r, side, t), gb = ctx.gb;
  gb.set(S.PLASTIC, [0.82, 0.82, 0.8], 0); F.box(-0.38, 0.07, 0, 0.38, 1.75, 0.66, "b");
  gb.set(S.DARK, [0.12, 0.12, 0.13], 0); F.box(-0.34, 0, 0.04, 0.34, 0.07, 0.64, "dt"); F.box(-0.36, 0.09, 0.66, 0.36, 1.73, 0.668, "b");
  for (let k = 0; k < 9; k++) F.box(-0.3 + k * 0.07, 0.015, 0.64, -0.27 + k * 0.07, 0.06, 0.645, "bd");
  gb.set(S.PLASTIC, [0.9, 0.9, 0.88], 0); F.soft(-0.38, 0.08, 0.668, 0.38, 0.8, 0.71, 0.018); F.soft(-0.38, 0.82, 0.668, 0.38, 1.75, 0.71, 0.018);
  gb.set(S.METAL, [0.6, 0.6, 0.62], 0);
  for (const [y0, y1] of [[0.9, 1.5], [0.3, 0.7]]) { F.tube([0.3, y0, 0.735], [0.3, y1, 0.735], 0.012); for (const y of [y0 + 0.03, y1 - 0.03]) F.tube([0.3, y, 0.71], [0.3, y, 0.735], 0.008, 6); }
  for (const [u, y, c] of [[-0.2, 1.45, 0], [-0.08, 1.25, 1], [0.1, 1.52, 2]]) {
    gb.set(S.CARD, [[0.95, 0.9, 0.55], [0.92, 0.92, 0.9], [0.7, 0.82, 0.9]][c] as V3, 0); F.box(u, y, 0.71, u + 0.11, y + 0.14, 0.712, "b");
    gb.set(S.PAINT, [0.7, 0.12, 0.1], 0); F.tube([u + 0.055, y + 0.12, 0.712], [u + 0.055, y + 0.12, 0.722], 0.012, 8);
  }
  addFloor(ctx, r, rectOf(F, -0.38, 0, 0.38, 0.74), 1.75, "fridge");
}
function stalls(ctx: Ctx, r: Room) {
  const sides = [0, 1, 2, 3].sort((a, b) => ext(r, b)[1] - ext(r, b)[0] - (ext(r, a)[1] - ext(r, a)[0]));
  for (const side of sides) {
    const q = tryWall(ctx, r, side, 2.7, 1.55, 0.4, 8, 0.1);
    if (!q) continue;
    const F = q.F, gb = ctx.gb;
    for (let k = 0; k < 3; k++) {
      const u0 = -1.35 + k * 0.9;
      const c = u0 + 0.45;
      gb.set(S.CERAMIC, [0.92, 0.92, 0.9], 0); F.lathe(c, 0.34, [[0.13, 0], [0.12, 0.05], [0.09, 0.12], [0.1, 0.24], [0.17, 0.33], [0.185, 0.397]], 16);
      F.soft(c - 0.16, 0.4, 0, c + 0.16, 0.74, 0.17, 0.025); F.soft(c - 0.17, 0.74, 0, c + 0.17, 0.775, 0.185, 0.01); F.soft(c - 0.09, 0, 0, c + 0.09, 0.39, 0.2, 0.02);
      gb.set(S.PLASTIC, [0.86, 0.86, 0.84], 0); F.lathe(c, 0.34, [[0.19, 0.4], [0.195, 0.415], [0.18, 0.43], [0.13, 0.43], [0.12, 0.406]], 16, false);
      gb.set(S.DARK, [0.25, 0.3, 0.32], 0); F.lathe(c, 0.34, [[0.12, 0.406], [0.02, 0.408]], 16);
      gb.set(S.METAL, [0.8, 0.8, 0.82], 0); F.tube([c, 0.775, 0.09], [c, 0.79, 0.09], 0.022, 10);
      F.tube([u0 + 0.03, 0.62, 0.62], [u0 + 0.12, 0.62, 0.62], 0.008, 6); gb.set(S.CARD, [0.95, 0.95, 0.93], 0); F.tube([u0 + 0.05, 0.62, 0.62], [u0 + 0.14, 0.62, 0.62], 0.055, 12);
      gb.set(S.METAL, [0.75, 0.76, 0.78], 0); F.tube([u0 + 0.015, 1.8, 0.02], [u0 + 0.015, 1.8, 1.49], 0.02, 8); F.tube([u0 + 0.015, 0, 1.485], [u0 + 0.015, 0.15, 1.485], 0.022);
      gb.set(S.PLASTIC, [0.62, 0.68, 0.7], 0);
      F.box(u0 + (k === 0 ? 0 : 0), 0.15, 0.0, u0 + 0.03, 1.8, 1.5, "b");
    }
    F.box(1.32, 0.15, 0, 1.35, 1.8, 1.5, "b"); gb.set(S.METAL, [0.75, 0.76, 0.78], 0); F.tube([1.335, 1.8, 0.02], [1.335, 1.8, 1.49], 0.02, 8); F.tube([1.335, 0, 1.485], [1.335, 0.15, 1.485], 0.022);
    addFloor(ctx, r, q.rc, 1.8, "stalls", true);
    ctx.out.cols.pop(); const rc = q.rc; ctx.out.cols.push({ ...rc, h: 1.8 });
    const op = (side + 2) % 4, q2 = tryWall(ctx, r, op, 1.6, 0.55, 0.4, 10, 0.1);
    if (q2) {
      const G = q2.F;
      gb.set(S.CERAMIC, [0.9, 0.9, 0.88], 0); G.soft(-0.8, 0.82, 0, 0.8, 0.88, 0.5, 0.018);
      gb.set(S.PLASTIC, [0.7, 0.72, 0.72], 0); G.box(-0.78, 0.2, 0.02, 0.78, 0.82, 0.45, "bt");
      for (let k = 0; k < 4; k++) { const u = -0.77 + k * 0.39; gb.set(S.PLASTIC, [0.76, 0.78, 0.78], 0); G.soft(u, 0.23, 0.45, u + 0.37, 0.79, 0.47, 0.007); gb.set(S.METAL, [0.75, 0.76, 0.78], 0); const hu = k % 2 ? u + 0.05 : u + 0.32; G.tube([hu, 0.55, 0.482], [hu, 0.7, 0.482], 0.007, 6); }
      for (const u of [-0.35, 0.35]) {
        gb.set(S.DARK, [0.2, 0.22, 0.24], 0); G.lathe(u, 0.27, [[0.15, 0.88], [0.15, 0.884]], 16);
        gb.set(S.CERAMIC, [0.94, 0.94, 0.92], 0); G.lathe(u, 0.27, [[0.172, 0.88], [0.165, 0.9], [0.15, 0.884]], 16, false);
        gb.set(S.METAL, [0.82, 0.83, 0.85], 0); G.tube([u, 0.88, 0.07], [u, 0.99, 0.07], 0.014); G.tube([u, 0.985, 0.07], [u, 0.965, 0.16], 0.011); G.tube([u, 0.99, 0.07], [u, 1.02, 0.05], 0.006, 6);
        G.soft(u + 0.2, 0.88, 0.04, u + 0.27, 1.0, 0.1, 0.02);
      }
      gb.set(S.METAL, [0.85, 0.86, 0.88], 3); G.box(-0.7, 1.05, 0, 0.7, 1.9, 0.008, "b");
      gb.set(S.METAL, [0.55, 0.56, 0.58], 0); for (const [u0, y0, u1, y1] of [[-0.72, 1.03, 0.72, 1.05], [-0.72, 1.9, 0.72, 1.92], [-0.72, 1.05, -0.7, 1.9], [0.7, 1.05, 0.72, 1.9]]) G.box(u0, y0, 0, u1, y1, 0.02, "b");
      addFloor(ctx, r, q2.rc, 0.9, "sinks"); ctx.out.props.pop();
      ctx.out.props.push({ name: "sinks", b: [q2.rc.x0, 0.2, q2.rc.z0, q2.rc.x1, 0.9, q2.rc.z1], sup: "wall", plane: planeOf(r, op), axis: op === 0 || op === 2 ? 0 : 1 });
      ctx.out.props.push({ name: "mirror", b: ((): PropRec["b"] => { const m = G.rect(-0.7, 0, 0.7, 0.008); return [m[0], 1.05, m[1], m[2], 1.9, m[3]]; })(), sup: "wall", plane: planeOf(r, op), axis: op === 0 || op === 2 ? 0 : 1 });
    }
    return;
  }
}

function shelf(ctx: Ctx, r: Room, side: number, t: number, supplies: boolean) {
  const F = frame(ctx, r, side, t), gb = ctx.gb;
  gb.set(S.METAL, [0.45, 0.48, 0.5], 0);
  for (const u of [-0.58, 0.58]) for (const v of [0.02, 0.4]) { F.box(u - 0.02, 0, v - 0.02, u + 0.02, 1.8, v + 0.02, v < 0.1 ? "db" : "d"); F.soft(u - 0.025, 1.8, v - 0.02, u + 0.025, 1.815, v + 0.025, 0.005); }
  F.tube([-0.56, 0.27, 0.012], [0.56, 1.6, 0.012], 0.007, 5); F.tube([0.56, 0.27, 0.028], [-0.56, 1.6, 0.028], 0.007, 5);
  const levels = [0.25, 0.7, 1.15, 1.6];
  for (const y of levels) { F.box(-0.58, y, 0, 0.58, y + 0.025, 0.4, "b"); F.box(-0.56, y - 0.018, 0.4, 0.56, y + 0.012, 0.41, "b"); const q0 = F.rect(-0.58, 0, 0.58, 0.4); ctx.out.props.push({ name: "shelfboard", b: [q0[0], y, q0[1], q0[2], y + 0.025, q0[3]], sup: "part" }); }
  const rc = rectOf(F, -0.6, 0, 0.6, 0.42);
  addFloor(ctx, r, rc, 1.8, "shelf");
  levels.forEach((y, li) => {
    gb.set(S.CARD, [0.62, 0.5, 0.34], 0);
    const nb = ctx.rng.int(1, 2);
    for (let k = 0; k < nb; k++) {
      const u0 = -0.5 + k * 0.55 + ctx.rng.next() * 0.1, h = y + 0.025 + 0.18 + ctx.rng.next() * 0.1;
      gb.set(S.CARD, [0.62, 0.5, 0.34], 0); F.soft(u0, y + 0.025, 0.06, u0 + 0.38, h, 0.36, 0.008);
      gb.set(S.CARD, [0.8, 0.7, 0.45], 0); F.box(u0 + 0.16, h, 0.075, u0 + 0.22, h + 0.002, 0.345, "d"); F.box(u0 + 0.16, h - 0.06, 0.36, u0 + 0.22, h - 0.012, 0.362, "b");
      gb.set(S.CARD, [0.93, 0.92, 0.86], 0); F.box(u0 + 0.05, y + 0.07, 0.36, u0 + 0.13, y + 0.12, 0.362, "b");
      const q = F.rect(u0, 0.06, u0 + 0.38, 0.36); ctx.out.props.push({ name: "box", b: [q[0], y + 0.025, q[1], q[2], y + 0.2, q[3]], sup: "top", top: y + 0.025 });
    }
    if (supplies && li > 0 && ctx.rng.chance(0.7)) {
      const u = 0.1 + ctx.rng.next() * 0.35, w = F.w(u, 0.3);
      addItem(ctx, ctx.rng.chance(0.5) ? "ration" : "almond", w[0], y + 0.025, w[1], y + 0.025);
    }
  });
}
function cot(ctx: Ctx, r: Room, rc: R4, alongX: boolean) {
  const gb = ctx.gb;
  const [x0, x1, z0, z1] = [rc.x0, rc.x1, rc.z0, rc.z1];
  gb.set(S.METAL, [0.4, 0.42, 0.38], 0);
  for (const [x, z] of [[x0 + 0.03, z0 + 0.03], [x1 - 0.03, z0 + 0.03], [x0 + 0.03, z1 - 0.03], [x1 - 0.03, z1 - 0.03]]) gb.lathe(x, z, [[0.026, 0], [0.026, 0.012], [0.018, 0.02], [0.018, 0.3]], 8);
  for (const x of [x0 + 0.03, x1 - 0.03]) gb.tube([x, 0.3, z0 + 0.03], [x, 0.3, z1 - 0.03], 0.02);
  for (const z of [z0 + 0.03, z1 - 0.03]) { gb.tube([x0 + 0.03, 0.3, z], [x1 - 0.03, 0.3, z], 0.02); gb.tube([x0 + 0.03, 0.1, z], [x1 - 0.03, 0.1, z], 0.01, 6); }
  gb.set(S.FABRIC, [0.38, 0.42, 0.3], 0); gb.soft(x0 + 0.02, 0.3, z0 + 0.02, x1 - 0.02, 0.37, z1 - 0.02, 0.025);
  const pad = (a0: number, a1: number, y0: number, y1: number, inset: number) => {
    if (alongX) gb.soft(x0 + a0, y0, z0 + inset, x0 + a1, y1, z1 - inset, 0.022); else gb.soft(x0 + inset, y0, z0 + a0, x1 - inset, y1, z0 + a1, 0.022);
  };
  const len = alongX ? x1 - x0 : z1 - z0;
  gb.set(S.FABRIC, [0.7, 0.68, 0.6], 0); pad(0.08, 0.46, 0.37, 0.44, 0.1);
  gb.set(S.FABRIC, [0.55, 0.5, 0.42], 0); pad(len * 0.34, len - 0.06, 0.36, 0.4, 0.005);
  gb.set(S.FABRIC, [0.72, 0.68, 0.58], 0); pad(len * 0.34, len * 0.34 + 0.16, 0.385, 0.42, 0.004);
  addFloor(ctx, r, rc, 0.42, "cot");
}
function cultRoom(ctx: Ctx, r: Room) {
  const gb = ctx.gb;
  for (let k = 0; k < 3; k++) {
    const rc = tryFloor(ctx, r, 1.3, 0.55, 0.8, 12);
    if (!rc) continue;
    gb.set(S.WOOD, [0.4, 0.3, 0.2], 1); gb.soft(rc.x0, 0.46, rc.z0, rc.x1, 0.5, rc.z1, 0.01);
    for (const x of [rc.x0 + 0.07, rc.x1 - 0.07]) { for (const z of [rc.z0 + 0.07, rc.z1 - 0.07]) gb.tube([x, 0, z], [x, 0.46, z], 0.022); gb.tube([x, 0.14, rc.z0 + 0.07], [x, 0.14, rc.z1 - 0.07], 0.012, 6); }
    gb.set(S.MOULD, [0.35, 0.45, 0.2], k); gb.box(rc.x0 + 0.1, 0.5, rc.z0 + 0.08, rc.x1 - 0.1, 0.56, rc.z1 - 0.08, 63 & ~8);
    gb.set(S.MOULD, [0.5, 0.55, 0.3], k + 3); gb.box(rc.x0 + 0.2, 0.56, rc.z0 + 0.15, rc.x1 - 0.5, 0.6, rc.z1 - 0.15, 63 & ~8);
    addFloor(ctx, r, rc, 0.6, "tray-table", true, 0.5);
    ctx.out.props.push({ name: "tray", b: [rc.x0 + 0.1, 0.5, rc.z0 + 0.08, rc.x1 - 0.1, 0.56, rc.z1 - 0.08], sup: "top", top: 0.5 });
  }
  for (let k = 0; k < 4; k++) {
    const side = ctx.rng.int(0, 3), q = tryWall(ctx, r, side, 0.9, 0.007, 0.5, 8, 0);
    if (!q) continue;
    gb.set(S.MOULD, [0.25, 0.32, 0.15], 7 + k); q.F.box(-0.45, 0.2 + ctx.rng.next() * 0.9, 0, 0.45, 0.9 + ctx.rng.next() * 0.9, 0.007, "b");
    const y0 = ctx.out.gb.pos[ctx.out.gb.pos.length - 2]; void y0;
    addWall(ctx, r, side, q.F, q.rc, "mould", 0.2, 1.8, 0, false, true);
    const last = ctx.out.props[ctx.out.props.length - 1]; last.b[1] = 0.2; last.b[4] = 1.8;
  }
  wallSign(ctx, r, ctx.rng.int(0, 3), 0.8, 1.5, 0.6, 0.3, ctx.rng.chance(0.5) ? SIGN.CULT1 : SIGN.CULT2, [0.8, 0.78, 0.7]);
}
function tbdRoom(ctx: Ctx, r: Room) {
  const gb = ctx.gb;
  const objs: ((rc: R4) => void)[] = [
    (rc) => { const x = (rc.x0 + rc.x1) / 2, z = (rc.z0 + rc.z1) / 2;
      gb.set(S.RUBBER, [0.1, 0.1, 0.1], 0); gb.soft(rc.x0, 0, rc.z0, rc.x1, 0.035, rc.z1, 0.012);
      gb.set(S.PAINT, [0.9, 0.4, 0.08], 0); gb.lathe(x, z, [[0.15, 0.035], [0.14, 0.06], [0.03, 0.6]], 14);
      gb.set(S.PAINT, [0.95, 0.95, 0.92], 0); for (const [a, b] of [[0.2, 0.28], [0.37, 0.42]]) { const at = (y: number) => 0.14 - ((y - 0.06) / 0.54) * 0.11 + 0.002; gb.lathe(x, z, [[at(a), a], [at(b), b]], 14, false); } },
    (rc) => { const x = (rc.x0 + rc.x1) / 2, z = (rc.z0 + rc.z1) / 2;
      gb.set(S.METAL, [0.5, 0.52, 0.55], 0); gb.lathe(x, z, [[0.17, 0], [0.2, 0.3], [0.212, 0.31], [0.19, 0.3], [0.163, 0.02]], 14, false); gb.lathe(x, z, [[0.163, 0.02], [0.01, 0.021]], 14, false);
      for (const sx of [-1, 1]) gb.tube([x + sx * 0.2, 0.28, z], [x + sx * 0.13, 0.42, z], 0.006, 5); gb.tube([x - 0.13, 0.42, z], [x + 0.13, 0.42, z], 0.006, 5); },
    (rc) => {
      for (const [y0, y1, i] of [[0, 0.35, 0], [0.35, 0.62, 0.05]]) {
        gb.set(S.CARD, [0.6, 0.48, 0.3], 0); gb.soft(rc.x0 + i, y0, rc.z0 + i, rc.x1 - i, y1, rc.z1 - i, 0.012);
        const x = (rc.x0 + rc.x1) / 2; gb.set(S.CARD, [0.8, 0.7, 0.45], 0); gb.box(x - 0.03, y1 - 0.09, rc.z1 - i, x + 0.03, y1 - 0.015, rc.z1 - i + 0.002);
        if (i) gb.box(x - 0.03, y1, rc.z0 + i + 0.015, x + 0.03, y1 + 0.002, rc.z1 - i - 0.015, 63 & ~8);
      } },
    (rc) => { const x = (rc.x0 + rc.x1) / 2, z = (rc.z0 + rc.z1) / 2;
      gb.set(S.METAL, [0.7, 0.6, 0.2], 0); gb.lathe(x, z, [[0.2, 0], [0.19, 0.025], [0.05, 0.045], [0.028, 0.09], [0.025, 0.84], [0.04, 0.85], [0.04, 0.88], [0.015, 0.9]], 12); },
  ];
  for (let k = 0; k < 7; k++) {
    const rc = tryFloor(ctx, r, 0.4, 0.4, 0.8, 12);
    if (!rc) continue;
    const i = ctx.rng.int(0, objs.length - 1); objs[i](rc);
    const h = [0.6, 0.3, 0.62, 0.9][i];
    addFloor(ctx, r, rc, h, "hoard", true);
    if (i === 0) ctx.out.props[ctx.out.props.length - 1].b[4] = 0.6;
    if (i === 3) { ctx.out.cols.pop(); ctx.out.cols.push({ x0: (rc.x0 + rc.x1) / 2 - 0.2, x1: (rc.x0 + rc.x1) / 2 + 0.2, z0: (rc.z0 + rc.z1) / 2 - 0.2, z1: (rc.z0 + rc.z1) / 2 + 0.2, h: 0.9 }); }
  }
  wallSign(ctx, r, ctx.rng.int(0, 3), 0.8, 1.5, 0.6, 0.3, ctx.rng.chance(0.5) ? SIGN.TBD1 : SIGN.TBD2);
}

export function furnishRoom(ctx: Ctx, r: Room) {
  const { rng } = ctx, dens = r.wing.dens;
  outlets(ctx, r);
  if (r.kind !== "stair" && rng.chance(0.25)) extinguisher(ctx, r);
  borderSigns(ctx, r);
  switch (r.kind) {
    case "open": case "cubicle": {
      if (r.kind === "cubicle") cubicles(ctx, r);
      const nd = Math.round(dens * 2.5 * (r.area / 60));
      for (let k = 0; k < Math.min(nd, 4); k++) {
        const q = tryWall(ctx, r, rng.int(0, 3), 1.4, 0.72, 0.6, 8, 0.5);
        if (!q) continue;
        desk(ctx, r, q.side, q.F, q.rc); if (rng.chance(CHAIRS)) chair(ctx, r, q.F);
        if (rng.chance(0.14)) { const p = q.F.w(rng.range(-0.5, 0.5), 0.35); addItem(ctx, "battery", p[0], 0.76, p[1], 0.76); }
      }
      for (let k = 0; k < 2; k++) ghostDesk(ctx, r);
      if (r.kind === "open" && rng.chance(0.5)) wallSign(ctx, r, rng.int(0, 3), 0.8, 1.7, 0.5, 0.25, SIGN.EXIT, [0.2, 0.55, 0.3]);
      break;
    }
    case "private": {
      if (rng.chance(dens * 0.9)) { const q = tryWall(ctx, r, rng.int(0, 3), 1.4, 0.72, 0.5, 10, 0.4); if (q) { desk(ctx, r, q.side, q.F, q.rc); if (rng.chance(CHAIRS)) chair(ctx, r, q.F); if (rng.chance(0.18)) { const p = q.F.w(0.2, 0.35); addItem(ctx, "battery", p[0], 0.76, p[1], 0.76); } } }
      else ghostDesk(ctx, r);
      break;
    }
    case "meeting": {
      meetingSet(ctx, r);
      const w = tryWall(ctx, r, rng.int(0, 3), 1.6, 0.012, 0.5, 8, 0);
      if (w) { ctx.gb.set(S.PAINT, [0.93, 0.94, 0.94], 1); w.F.box(-0.8, 0.9, 0, 0.8, 1.8, 0.012, "b");
        ctx.gb.set(S.METAL, [0.62, 0.63, 0.66], 0); for (const [u0, y0, u1, y1] of [[-0.82, 0.88, 0.82, 0.9], [-0.82, 1.8, 0.82, 1.82], [-0.82, 0.9, -0.8, 1.8], [0.8, 0.9, 0.82, 1.8]]) w.F.box(u0, y0, 0, u1, y1, 0.022, "b");
        w.F.box(-0.5, 0.865, 0, 0.5, 0.88, 0.055, "b");
        ([[0.1, 0.1, 0.1], [0.7, 0.1, 0.1], [0.1, 0.25, 0.7]] as V3[]).forEach((c, i) => { ctx.gb.set(S.PLASTIC, c, 0); w.F.tube([-0.3 + i * 0.16, 0.89, 0.035], [-0.18 + i * 0.16, 0.89, 0.035], 0.01, 8); });
        addWall(ctx, r, w.side, w.F, w.rc, "whiteboard", 0.9, 1.8, 0, false, true); }
      break;
    }
    case "copy": {
      const q = tryWall(ctx, r, rng.int(0, 3), 1.2, 0.75, 0.5, 10, 0.3); if (q) copier(ctx, r, q.side, q.t);
      const b = tryWall(ctx, r, rng.int(0, 3), 0.8, 0.5, 0.5, 8, 0.2);
      if (b) { for (const y of [0, 0.3]) {
          ctx.gb.set(S.CARD, [0.85, 0.85, 0.82], 0); b.F.soft(-0.29, y, 0.06, 0.29, y + 0.25, 0.44, 0.008);
          ctx.gb.set(S.CARD, [0.3, 0.4, 0.6], 0); b.F.soft(-0.3, y + 0.25, 0.05, 0.3, y + 0.3, 0.45, 0.008); b.F.box(-0.14, y + 0.08, 0.44, 0.14, y + 0.17, 0.442, "b");
        }
        addFloor(ctx, r, rectOf(b.F, -0.3, 0.05, 0.3, 0.45), 0.6, "paper"); }
      break;
    }
    case "break": {
      const c = tryWall(ctx, r, rng.int(0, 3), 2.0, 0.62, 0.5, 10, 0.3); if (c) counter(ctx, r, c.side, c.t, 2.0);
      const f = tryWall(ctx, r, rng.int(0, 3), 0.76, 0.74, 0.5, 10, 0.3); if (f) fridge(ctx, r, f.side, f.t);
      if (rng.chance(0.6)) { const v = tryWall(ctx, r, rng.int(0, 3), 0.9, 0.85, 0.5, 10, 0.3); if (v) vending(ctx, r, v.side, v.t); }
      if (rng.chance(0.5)) { const v = tryWall(ctx, r, rng.int(0, 3), 1.0, 0.4, 0.5, 10, 0.3); if (v) cooler(ctx, r, v.side, v.t); }
      const tb = tryFloor(ctx, r, 1.2, 0.8, 0.9, 8); if (tb && rng.chance(dens + 0.2)) table(ctx, r, tb);
      wallSign(ctx, r, rng.int(0, 3), 0.6, 1.8, 0.5, 0.25, SIGN.BREAK);
      break;
    }
    case "restroom": stalls(ctx, r); wallSign(ctx, r, rng.int(0, 3), 0.6, 1.8, 0.4, 0.2, SIGN.REST); break;
    case "cooler": {
      for (let k = 0; k < 20; k++) { const q = tryWall(ctx, r, rng.int(0, 3), 1.0, 0.4, 0.5, 2, 0.2); if (q) { cooler(ctx, r, q.side, q.t); break; } }
      const f = tryWall(ctx, r, rng.int(0, 3), 0.44, 0.42, 0.5, 14, 0.2); if (f) fountain(ctx, r, f.side, f.t);
      wallSign(ctx, r, rng.int(0, 3), 0.6, 1.8, 0.5, 0.25, SIGN.WATER);
      break;
    }
    case "vending": {
      for (let k = 0; k < 2; k++) { const v = tryWall(ctx, r, rng.int(0, 3), 0.9, 0.85, 0.5, 14, 0.2); if (v) vending(ctx, r, v.side, v.t); }
      if (rng.chance(0.5)) { const v = tryWall(ctx, r, rng.int(0, 3), 1.0, 0.4, 0.5, 10, 0.2); if (v) cooler(ctx, r, v.side, v.t); }
      wallSign(ctx, r, rng.int(0, 3), 0.6, 1.8, 0.5, 0.25, SIGN.VEND);
      break;
    }
    case "lobby": {
      r.open[3].forEach((o) => { if (o.kind !== "elev") return; const c = (o.a + o.b) / 2; plateAt(ctx, r, 3, o.b + 0.35, 1.05, 0.1, 0.2, [0.7, 0.72, 0.74], "callplate", S.METAL); plateAt(ctx, r, 3, c, 2.2, 0.3, 0.1, [0.9, 0.8, 0.5], "indicator", S.GLOW); });
      wallSign(ctx, r, 3, 0.7, 2.25, 0.6, 0.3, SIGN.ELEV, [0.85, 0.85, 0.85]);
      const b = tryWall(ctx, r, rng.pick([1, 0, 2]), 1.5, 0.5, 0.6, 8, 0.2);
      if (b) { ctx.gb.set(S.WOOD, [0.45, 0.34, 0.25], 1); for (let k = 0; k < 4; k++) b.F.soft(-0.75, 0.44, 0.05 + k * 0.103, 0.75, 0.48, 0.14 + k * 0.103, 0.012);
        ctx.gb.set(S.METAL, [0.3, 0.3, 0.32], 0); for (const u of [-0.66, 0.66]) { b.F.tube([u, 0.43, 0.07], [u, 0.43, 0.43], 0.018); for (const v of [0.1, 0.4]) b.F.tube([u, 0, v], [u, 0.43, v], 0.022); }
        b.F.tube([-0.66, 0.15, 0.25], [0.66, 0.15, 0.25], 0.012, 6); for (const u of [-0.66, 0.66]) b.F.tube([u, 0.153, 0.1], [u, 0.153, 0.4], 0.012, 6);
        addFloor(ctx, r, rectOf(b.F, -0.75, 0.05, 0.75, 0.45), 0.48, "bench"); }
      break;
    }
    case "stair": {
      const door = r.open.flatMap((o, side) => o.filter((p) => p.kind === "door").map((p) => ({ side, p })))[0];
      if (door) {
        const c = (door.p.a + door.p.b) / 2;
        plateAt(ctx, r, door.side, c, 2.2, 0.5, 0.25, [0.15, 0.5, 0.25], "exit", S.GLOW);
        const [t0, t1] = ext(r, door.side), tt = Math.min(t1 - 0.5, Math.max(t0 + 0.5, c + 1.2));
        if (!overlapsOpening(r, door.side, tt - 0.3, tt + 0.3)) signPlate(ctx, r, door.side, tt, 1.7, 0.5, 0.25, SIGN.STAIRS);
      }
      wallSign(ctx, r, 1, 0.6, 1.7, 0.5, 0.25, r.sub === 2 ? SIGN.STAIRB : SIGN.STAIRS);
      extinguisher(ctx, r);
      break;
    }
    case "base": baseRoom(ctx, r); break;
    case "cult": cultRoom(ctx, r); break;
    case "tbd": tbdRoom(ctx, r); break;
  }
  if (rng.chance(0.012) || (ctx.plan.bi + ctx.plan.bj) % 7 === 3 && r.kind === "open" && rng.chance(0.15)) wallSign(ctx, r, rng.int(0, 3), 0.7, 1.6, 0.5, 0.25, rng.chance(0.5) ? SIGN.WARN1 : SIGN.WARN2, [0.9, 0.88, 0.8]);
  const [ob, oj] = ctx.world.baseB, near = Math.max(Math.abs(ctx.plan.bi - ob + 0.5) - 0.5, Math.abs(ctx.plan.bj - oj));
  if (!ctx.plan.base && near <= 2 && r.kind !== "stair" && r.kind !== "shaft" && rng.chance(near <= 1 ? 0.22 : 0.1)) {
    const side = rng.int(0, 3), right = [[0, 1], [-1, 0], [0, -1], [1, 0]][side];
    const toward = right[0] * (ob * BM - (r.X0 + r.X1) / 2) + right[1] * ((oj + 0.5) * BM - (r.Z0 + r.Z1) / 2);
    const cellNo = rng.chance(0.65) ? (toward < 0 ? SIGN.MEG_L : SIGN.MEG_R) : near <= 1 && rng.chance(0.5) ? SIGN.MEG_CLOSE : SIGN.MEG_LOST;
    wallSign(ctx, r, side, 0.8, 1.45, 0.6, 0.3, cellNo, [0.85, 0.84, 0.78]);
  }
  if (r.area > 25) ctx.out.spots.push({ x: (r.X0 + r.X1) / 2, z: (r.Z0 + r.Z1) / 2 });
  void CEIL; void HW; void hash01;
}

function rows(ctx: Ctx, r: Room, w: number, d: number, gx: number, gz: number, h: number, name: string, draw: (rc: R4, i: number) => void) {
  let i = 0;
  for (let x = r.X0 + 1.3; x + w <= r.X1 - 1.3; x += w + gx) for (let z = r.Z0 + 1.3; z + d <= r.Z1 - 1.3; z += d + gz) {
    const rc = { x0: x, x1: x + w, z0: z, z1: z + d };
    if (!freeRect(ctx, r, rc, 0.5, 1.2)) continue;
    draw(rc, i++); addFloor(ctx, r, rc, h, name); ctx.out.cols.push({ ...rc, h });
  }
}
function stack(ctx: Ctx, { x0, x1, z0, z1 }: R4) {
  const { gb, rng } = ctx;
  gb.set(S.WOOD, [0.36, 0.25, 0.16], 1);
  for (const x of [x0, x1 - 0.05]) gb.box(x, 0, z0, x + 0.05, 2.4, z1);
  gb.soft(x0 - 0.02, 2.4, z0 - 0.02, x1 + 0.02, 2.455, z1 + 0.02, 0.015);
  for (let y = 0.06; y < 2.3; y += 0.46) { gb.set(S.WOOD, [0.45, 0.32, 0.2], 1); gb.box(x0, y, z0, x1, y + 0.04, z1); }
  for (let y = 0.1; y < 2.2; y += 0.46) for (let x = x0 + 0.08; x < x1 - 0.3; x += 0.27) {
    gb.set(S.CARD, rng.pick([[0.62, 0.5, 0.32], [0.3, 0.36, 0.5], [0.5, 0.22, 0.18], [0.7, 0.68, 0.6], [0.28, 0.4, 0.3]]) as V3, 4);
      const top = y + 0.24 + rng.next() * 0.12;
      gb.soft(x, y, z0 + 0.05, x + 0.22, top, z1 - 0.05, 0.012);
      for (const [a, b] of [[z0 + 0.045, z0 + 0.05], [z1 - 0.05, z1 - 0.045]]) {
        gb.set(S.CARD, [0.92, 0.9, 0.82], 0); gb.box(x + 0.05, y + 0.11, a, x + 0.17, y + 0.18, b);
        gb.set(S.DARK, [0.1, 0.1, 0.1], 0); gb.box(x + 0.09, y + 0.05, a, x + 0.13, y + 0.08, b);
      }
  }
}

function stock(ctx: Ctx, { x0, x1, z0, z1 }: R4, i: number) {
  const { gb, rng } = ctx;
  gb.set(S.METAL, [0.45, 0.48, 0.5], 0);
  for (const x of [x0, x1 - 0.05]) for (const z of [z0, z1 - 0.05]) { gb.box(x, 0, z, x + 0.05, 1.9, z + 0.05); gb.soft(x - 0.006, 1.9, z - 0.006, x + 0.056, 1.918, z + 0.056, 0.006); }
  for (const x of [x0 + 0.025, x1 - 0.025]) { gb.tube([x, 0.14, z0 + 0.04], [x, 1.3, z1 - 0.04], 0.009, 5); gb.tube([x + 0.012, 1.3, z0 + 0.04], [x + 0.012, 0.14, z1 - 0.04], 0.009, 5); }
  for (const y of [0.1, 0.7, 1.3]) {
    gb.set(S.METAL, [0.4, 0.42, 0.44], 0); gb.box(x0, y, z0, x1, y + 0.04, z1);
    for (let x = x0 + 0.08; x < x1 - 0.45; x += 0.47) {
      const water = (i + Math.round(y * 5)) % 3 === 0;
      const top = y + 0.3 + rng.next() * 0.22;
      if (water) for (const [dx, z] of [[0.1, z0 + 0.2], [0.3, z0 + 0.2], [0.1, z1 - 0.2], [0.3, z1 - 0.2]]) {
        const h = top - y - 0.04;
        gb.set(S.PLASTIC, [0.75, 0.68, 0.5], 0); gb.lathe(x + dx, z, [[0.085, y + 0.04], [0.095, y + 0.06], [0.095, y + 0.04 + h * 0.68], [0.035, y + 0.04 + h * 0.86], [0.03, top - 0.025]], 10);
        gb.set(S.PLASTIC, [0.2, 0.4, 0.75], 0); gb.lathe(x + dx, z, [[0.038, top - 0.025], [0.038, top]], 8);
      } else {
        gb.set(S.CARD, [0.6, 0.47, 0.3], 4); gb.soft(x, y + 0.04, z0 + 0.08, x + 0.4, top, z1 - 0.08, 0.012);
        gb.set(S.CARD, [0.8, 0.7, 0.45], 0); gb.box(x + 0.17, top, z0 + 0.095, x + 0.23, top + 0.002, z1 - 0.095, 63 & ~8);
        gb.set(S.CARD, [0.93, 0.92, 0.86], 0); for (const [a, b] of [[z0 + 0.078, z0 + 0.08], [z1 - 0.08, z1 - 0.078]]) gb.box(x + 0.1, y + 0.1, a, x + 0.3, y + 0.19, b);
      }
    }
  }
}

function baseRoom(ctx: Ctx, r: Room) {
  const { rng } = ctx;
  const sub = r.sub;
  if (sub === 0) {
    for (let k = 0; k < 4; k++) { const rc = tryFloor(ctx, r, 0.72, 1.9, 0.7, 14); if (rc) cot(ctx, r, rc, false); }
    wallSign(ctx, r, rng.int(0, 3), 0.8, 1.7, 0.6, 0.3, SIGN.B_SLEEP, [0.85, 0.84, 0.78]);
  } else if (sub === 1) {
    rows(ctx, r, 2.0, 0.7, 0.5, 1.2, 1.9, "stock", (rc, i) => stock(ctx, rc, i));
    for (let k = 0; k < 10; k++) { const q = tryWall(ctx, r, k % 4, 1.2, 0.42, 0.5, 12, 0.25); if (q) shelf(ctx, r, q.side, q.t, true); }
    wallSign(ctx, r, rng.int(0, 3), 0.8, 1.7, 0.6, 0.3, rng.chance(0.5) ? SIGN.B_SUPPLY : SIGN.B_ALMOND, [0.85, 0.84, 0.78]);
  } else if (sub === 8) {
    const q = tryWall(ctx, r, rng.int(0, 3), 2.8, 0.7, 1.1, 30, 0.2);
    if (q) {
      const F = q.F, gb = ctx.gb;
      gb.set(S.METAL, [0.55, 0.57, 0.58], 0); F.box(-1.4, 0.08, 0, 1.4, 0.91, 0.66, "b"); F.soft(-1.4, 0.91, 0, 1.4, 0.95, 0.7, 0.012);
      gb.set(S.DARK, [0.14, 0.14, 0.15], 0); F.box(-1.36, 0, 0.03, 1.36, 0.08, 0.6, "dt");
      for (let k = 0; k < 5; k++) { const u = -1.38 + k * 0.553; gb.set(S.METAL, [0.62, 0.64, 0.65], 0); F.soft(u, 0.12, 0.66, u + 0.53, 0.86, 0.68, 0.008); gb.set(S.METAL, [0.8, 0.81, 0.83], 0); F.tube([u + 0.17, 0.76, 0.695], [u + 0.36, 0.76, 0.695], 0.008, 6); }
      for (const u of [-0.675, 0.025, 0.725]) {
        gb.set(S.METAL, [0.3, 0.31, 0.33], 0); F.lathe(u, 0.35, [[0.19, 0.95], [0.2, 0.97], [0.2, 1.17], [0.215, 1.19]], 16);
        gb.set(S.METAL, [0.62, 0.63, 0.66], 0); F.lathe(u, 0.35, [[0.215, 1.19], [0.19, 1.21], [0.06, 1.235], [0.025, 1.24], [0.03, 1.27], [0.012, 1.28]], 16);
        for (const s of [-1, 1]) F.tube([u + s * 0.2, 1.13, 0.31], [u + s * 0.2, 1.13, 0.39], 0.012, 6);
      }
      addFloor(ctx, r, q.rc, 0.95, "serving counter");
    }
    rows(ctx, r, 2.2, 1.7, 0.9, 1.0, 0.76, "mess table", ({ x0, x1, z0, z1 }) => {
      const gb = ctx.gb;
      table(ctx, r, { x0, x1, z0: z0 + 0.45, z1: z1 - 0.45 });
      for (const z of [z0, z1 - 0.3]) {
        gb.set(S.WOOD, [0.42, 0.3, 0.18], 1); gb.soft(x0 + 0.1, 0.42, z, x1 - 0.1, 0.47, z + 0.3, 0.014);
        gb.set(S.METAL, [0.2, 0.2, 0.21], 0); for (const x of [x0 + 0.23, x1 - 0.23]) { gb.tube([x, 0, z + 0.04], [x, 0.42, z + 0.13], 0.02); gb.tube([x, 0, z + 0.26], [x, 0.42, z + 0.17], 0.02); gb.tube([x, 0.41, z + 0.04], [x, 0.41, z + 0.26], 0.016, 6); }
        gb.tube([x0 + 0.23, 0.2, z + 0.15], [x1 - 0.23, 0.2, z + 0.15], 0.012, 6);
      }
      for (let x = x0 + 0.3; x < x1 - 0.3; x += 0.55) {
        const cx = x + 0.1, cz = z0 + 0.7;
        gb.set(S.CERAMIC, [0.85, 0.83, 0.76], 0); gb.lathe(cx, cz, [[0.05, 0.76], [0.095, 0.8], [0.1, 0.825], [0.088, 0.82]], 12);
        gb.set(S.PAINT, [0.45, 0.24, 0.1], 0); gb.lathe(cx, cz, [[0.088, 0.812], [0.01, 0.815]], 12);
        gb.set(S.METAL, [0.7, 0.7, 0.72], 0); gb.lathe(cx + 0.17, cz - 0.04, [[0.03, 0.76], [0.038, 0.85]], 10); gb.tube([cx - 0.13, 0.765, cz - 0.07], [cx - 0.13, 0.765, cz + 0.08], 0.007, 5);
      }
    });
    for (let k = 0; k < 3; k++) { const p = tryWall(ctx, r, k, 1.2, 0.42, 0.5, 10, 0.25); if (p) shelf(ctx, r, p.side, p.t, true); }
  } else if (sub === 3) {
    cubicles(ctx, r); workstations(ctx, r, 8);
  } else if (sub === 4) {
    rows(ctx, r, 2.4, 0.6, 1.3, 1.4, 2.4, "stack", (rc) => stack(ctx, rc));
    for (let k = 0; k < 4; k++) cabinets(ctx, r, k);
  } else if (sub === 5) {
    rows(ctx, r, 0.7, 1.0, 0.25, 1.4, 2.1, "rack", ({ x0, x1, z0, z1 }, i) => {
      ctx.gb.set(S.METAL, [0.12, 0.13, 0.15], 0); ctx.gb.box(x0, 0.06, z0, x1, 2.1, z1);
      ctx.gb.set(S.DARK, [0.07, 0.07, 0.08], 0); ctx.gb.box(x0 + 0.04, 0, z0 + 0.04, x1 - 0.04, 0.06, z1 - 0.04, 63 & ~4 & ~8);
      for (let y = 0.3; y < 1.9; y += 0.22) {
        ctx.gb.set(S.METAL, [0.22, 0.23, 0.26], 0); ctx.gb.box(x0 + 0.05, y - 0.07, z1, x1 - 0.05, y + 0.1, z1 + 0.006);
        ctx.gb.set(S.DARK, [0.05, 0.05, 0.06], 0); for (let k = 0; k < 8; k++) ctx.gb.box(x0 + 0.27 + k * 0.035, y - 0.045, z1 + 0.006, x0 + 0.285 + k * 0.035, y + 0.07, z1 + 0.008);
        ctx.gb.set(S.METAL, [0.55, 0.56, 0.6], 0); ctx.gb.tube([x1 - 0.1, y - 0.04, z1 + 0.018], [x1 - 0.1, y + 0.07, z1 + 0.018], 0.007, 5);
      }
      ctx.gb.set(S.RUBBER, [0.05, 0.05, 0.06], 0); for (const k of [0.18, 0.34, 0.5]) ctx.gb.tube([x0 + k, 2.11, z0 + 0.05], [x0 + k, 2.11, z1 - 0.1], 0.012, 6);
      for (let y = 0.3; y < 1.9; y += 0.22) { ctx.gb.set(S.GLOW, (i + Math.round(y * 9)) % 3 ? [0.1, 0.8, 0.35] : [0.9, 0.6, 0.1], 0); ctx.gb.box(x0 + 0.1, y, z1 + 0.006, x0 + 0.2, y + 0.025, z1 + 0.012); }
    });
    workstations(ctx, r, 3);
  } else if (sub === 6) {
    meetingSet(ctx, r); cabinets(ctx, r, rng.int(0, 3));
  } else if (sub === 7) {
    workstations(ctx, r, Math.min(16, Math.floor(r.area / 14))); cabinets(ctx, r, rng.int(0, 3));
  } else {
    rows(ctx, r, 3.2, 0.7, 3, 3.6, 1.05, "counter", ({ x0, x1, z0, z1 }) => {
      const gb = ctx.gb;
      gb.set(S.WOOD, [0.3, 0.22, 0.16], 1); gb.box(x0 + 0.03, 0, z0 + 0.03, x1 - 0.03, 1.0, z1 - 0.03);
      gb.set(S.WOOD, [0.4, 0.3, 0.2], 1); for (let k = 0; k < 4; k++) for (const [a, b] of [[z0 + 0.012, z0 + 0.03], [z1 - 0.03, z1 - 0.012]]) gb.box(x0 + 0.12 + k * 0.76, 0.16, a, x0 + 0.78 + k * 0.76, 0.86, b);
      gb.set(S.WOOD, [0.55, 0.42, 0.26], 1); gb.soft(x0, 1.0, z0, x1, 1.06, z1, 0.015);
      gb.set(S.CARD, [0.85, 0.85, 0.8], 0); gb.box(x0 + 0.3, 1.06, z0 + 0.2, x0 + 0.7, 1.075, z0 + 0.5, 63 & ~8); gb.set(S.PAINT, [0.5, 0.12, 0.1], 0); gb.tube([x0 + 0.34, 1.082, z0 + 0.3], [x0 + 0.52, 1.082, z0 + 0.38], 0.007, 6);
      gb.set(S.PLASTIC, [0.85, 0.85, 0.8], 0); gb.soft(x1 - 0.9, 1.1, z0 + 0.15, x1 - 0.5, 1.4, z0 + 0.2, 0.012); gb.soft(x1 - 0.8, 1.06, z0 + 0.12, x1 - 0.6, 1.075, z0 + 0.24, 0.006); gb.tube([x1 - 0.7, 1.07, z0 + 0.18], [x1 - 0.7, 1.12, z0 + 0.18], 0.015);
      gb.set(S.GLOW, [0.35, 0.6, 0.7], 0); gb.box(x1 - 0.87, 1.13, z0 + 0.2, x1 - 0.53, 1.37, z0 + 0.204);
      gb.set(S.METAL, [0.7, 0.62, 0.35], 0); gb.lathe((x0 + x1) / 2, (z0 + z1) / 2, [[0.055, 1.06], [0.05, 1.085], [0.02, 1.105], [0.006, 1.11], [0.008, 1.125]], 12);
    });
    meetingSet(ctx, r);
    const q = tryWall(ctx, r, rng.int(0, 3), 1.2, 0.42, 0.5, 10, 0.25); if (q) shelf(ctx, r, q.side, q.t, rng.chance(0.5));
    wallSign(ctx, r, rng.int(0, 3), 0.8, 1.7, 0.6, 0.3, rng.pick([SIGN.B_CHECK, SIGN.B_QUIET, SIGN.B_MEDIC, SIGN.B_OMEGA]), [0.85, 0.84, 0.78]);
  }
  wallSign(ctx, r, rng.int(0, 3), 0.8, 1.7, 0.6, 0.3, SIGN.B_NOWIN, [0.85, 0.84, 0.78]);
  if (rng.chance(0.5)) { const q = tryWall(ctx, r, rng.int(0, 3), 1.4, 0.45, 0.5, 10, 0.2); if (q) { ctx.gb.set(S.WOOD, [0.55, 0.45, 0.33], 1); q.F.box(-0.7, 0, 0, 0.7, 1.1, 0.04, "bd"); q.F.box(-0.7, 0.0, 0.04, -0.66, 1.1, 0.45, "bd"); q.F.box(0.66, 0.0, 0.04, 0.7, 1.1, 0.45, "bd"); ctx.gb.set(S.METAL, [0.5, 0.5, 0.52], 0); for (const u of [-0.6, 0.6]) for (const y of [0.1, 1.0]) q.F.tube([u, y, 0.04], [u, y, 0.45], 0.022); ctx.gb.set(S.METAL, [0.75, 0.76, 0.78], 0); for (const y of [0.3, 0.65]) q.F.tube([-0.1, y, 0.052], [0.1, y, 0.052], 0.009, 6); addFloor(ctx, r, rectOf(q.F, -0.7, 0, 0.7, 0.45), 1.1, "barricade"); } }
}
