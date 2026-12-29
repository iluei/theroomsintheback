// @ts-nocheck
// Boiler room ported from the reference build: same layout and machines, drawn through this project's Builder.
import { hash01, hash32 } from "./core";
const T = 27, BH = 5.2, PROUD = 0.016, O = 13.5, BULB = [1, 0.8, 0.56], FURN = [1, 0.45, 0.15];
const M = {}; "BRICK CONCRETE PAINT_GREEN STEEL LAGGING RUSTPIPE COPPER FIRE HAZARD LAMP CABLE FAB_RED WET HOTPIPE GRATE BRASS SIGN".split(" ").forEach((k) => (M[k] = k));
const LOOK = { BRICK: ["brick", [0.62, 0.6, 0.62]], CONCRETE: ["concrete", [0.6, 0.57, 0.52]], PAINT_GREEN: ["bpaint", [0.3, 0.5, 0.38]], STEEL: ["bpaint", [0.34, 0.36, 0.37]], LAGGING: ["lagged", [1.2, 1.15, 1]], RUSTPIPE: ["bpaint", [0.7, 0.3, 0.14]], COPPER: ["bpaint", [1, 0.55, 0.28]], FIRE: ["flat", [1, 0.35, 0.08], 2.6], HAZARD: ["flat", [0.75, 0.52, 0.08]], LAMP: ["flat", [1, 0.78, 0.45], 2.2], CABLE: ["flat", [0.05, 0.05, 0.05]], FAB_RED: ["flat", [0.62, 0.08, 0.06]], WET: ["flat", [0.03, 0.04, 0.05]], HOTPIPE: ["flat", [0.45, 0.1, 0.05], 0.6], GRATE: ["grate", [1, 1, 1]], BRASS: ["flat", [0.55, 0.42, 0.18]], SIGN: ["flat", [0.75, 0.52, 0.08]] };
const P = { SK: { NY: "-y", PY: "+y", NZ: "", NX: "" } };
const NANG = (nx, nz) => (nz > 0 ? 0 : nz < 0 ? Math.PI : nx > 0 ? Math.PI / 2 : -Math.PI / 2);
class RNG { constructor(s) { this.s = s >>> 0; this.n = 0; } next() { return hash01(this.s, ++this.n); } range(a, b) { return a + this.next() * (b - a); } int(a, b) { return Math.floor(this.range(a, b + 1)); } chance(p) { return this.next() < p; } pick(l) { return l[Math.floor(this.next() * l.length)]; } }
function adapter(b, seed, i, j) {
  const st = [[0, 0, 0]];
  const W = (x, z) => { const [ox, oz, a] = st[st.length - 1], co = Math.cos(a), si = Math.sin(a); return [ox + x * co + z * si - O, oz - x * si + z * co - O]; };
  const V = (p) => { const [x, z] = W(p[0], p[2]); return [x, p[1], z]; };
  const use = (m) => b.m(...LOOK[m]);
  const g = {
    begin() {}, end() {}, push(x, z, a = 0) { const [wx, wz] = W(x, z); st.push([wx + O, wz + O, st[st.length - 1][2] + a]); }, pop() { st.pop(); },
    box(m, x0, y0, z0, x1, y1, z1, skip) { const p = W(x0, z0), q = W(x1, z1); use(m); b.box(Math.min(p[0], q[0]), y0, Math.min(p[1], q[1]), Math.max(p[0], q[0]), y1, Math.max(p[1], q[1]), 0.8, skip || ""); },
    tube(m, p, q, r, seg = 10, caps = true) { use(m); b.tube(V(p), V(q), r, seg, r, caps); },
    lathe(m, cx, cz, prof, seg = 16) { const [x, z] = W(cx, cz); use(m); b.lathe(x, z, prof, seg, 0); },
    rect(m, axis, sign, pl, a0, a1, b0, b1) {
      const pt = (u, v) => V(axis === 0 ? [pl, v, u] : axis === 1 ? [u, pl, v] : [u, v, pl]);
      const o = pt(a0, b0), U = pt(a1, b0), Q = pt(a0, b1), d = (p) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
      const nn = V(axis === 0 ? [sign, 0, 0] : axis === 1 ? [0, sign, 0] : [0, 0, sign]), z = V([0, 0, 0]);
      use(m); b.grid(o, d(U), d(Q), [nn[0] - z[0], nn[1], nn[2] - z[2]], 1.0);
    },
  };
  return {
    gb: g, w: { seed }, I: i, J: j, ox: 0, oz: 0, plan: { vents: [], emits: [], inter: [] },
    wpos: (x, z) => W(x, z),
    solid(x0, z0, x1, z1, y0 = 0, y1 = 3, o = {}) { if (o.nocl || y0 > 1.2) return; const p = W(x0, z0), q = W(x1, z1); b.solid(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])); },
    lamp(x, y, z, R, I, col) { const [u, v] = W(x, z); b.light(u, y, v, R, I * 3.2, col, 6); },
    emit(kind, x, y, z) { if (kind === "lamp") return; const [u, v] = W(x, z); b.emitter(u, y, v, kind); },
    inter() {},
  };
}
export function refBoilerRoom(b, seed, i, j) {
  const c = adapter(b, seed, i, j), g = c.gb, I = i, J = j;
  const arms = [false, false, false, false], nb = [], deepFace = -1;
  const R = new RNG(hash32(seed, 8300, I, J));
  const quads: Rect[] = [{ x0: 0, z0: 0, x1: 12, z1: 12 }, { x0: 15, z0: 0, x1: 27, z1: 12 }, { x0: 15, z0: 15, x1: 27, z1: 27 }, { x0: 0, z0: 15, x1: 12, z1: 27 }];
  const blocks: { r: Rect; q: number; i: number; j: number }[] = [];
  quads.forEach((qr, q) => {
    const a = R.range(4.2, 6.4), gx = R.range(1.2, 2.0), a2 = R.range(4.2, 6.4), gz = R.range(1.2, 2.0);
    const xs: [number, number][] = [], zs: [number, number][] = [];
    const east = qr.x0 > 5, south = qr.z0 > 5;
    const X0 = east ? qr.x0 : qr.x0 + 0.1, X1 = east ? qr.x1 - 0.1 : qr.x1, Z0 = south ? qr.z0 : qr.z0 + 0.1, Z1 = south ? qr.z1 - 0.1 : qr.z1;
    if (east) { xs.push([X0, X0 + a]); xs.push([X0 + a + gx, X1]); } else { xs.push([X1 - a, X1]); xs.push([X0, X1 - a - gx]); }
    if (south) { zs.push([Z0, Z0 + a2]); zs.push([Z0 + a2 + gz, Z1]); } else { zs.push([Z1 - a2, Z1]); zs.push([Z0, Z1 - a2 - gz]); }
    xs.forEach((xr, i) => zs.forEach((zr, j) => blocks.push({ r: { x0: xr[0], x1: xr[1], z0: zr[0], z1: zr[1] }, q, i, j })));
  });
  const holeWall = [0, 1, 2, 3].map((d) => arms[d] && !(nb[d] === "boiler" || nb[d] === "furnace"));
  for (const b of blocks) {
    const r = b.r;
    if (holeWall[0] && r.z0 < 0.6) { if (r.x1 > 11.8 && r.x1 <= 12) r.x1 = 11.88; if (r.x0 >= 15 && r.x0 < 15.2) r.x0 = 15.12; }
    if (holeWall[2] && r.z1 > T - 0.6) { if (r.x1 > 11.8 && r.x1 <= 12) r.x1 = 11.88; if (r.x0 >= 15 && r.x0 < 15.2) r.x0 = 15.12; }
    if (holeWall[3] && r.x0 < 0.6) { if (r.z1 > 11.8 && r.z1 <= 12) r.z1 = 11.88; if (r.z0 >= 15 && r.z0 < 15.2) r.z0 = 15.12; }
    if (holeWall[1] && r.x1 > T - 0.6) { if (r.z1 > 11.8 && r.z1 <= 12) r.z1 = 11.88; if (r.z0 >= 15 && r.z0 < 15.2) r.z0 = 15.12; }
    const near = b.i === 0 && b.j === 0, wBlock = b.r.x1 - b.r.x0, dBlock = b.r.z1 - b.r.z0;
    let t: MType = R.pick<MType>(["boiler", "boiler", "boiler", "tank", "tank", "furnace", "furnace", "pumps", "pumps", "panel", "manifold"]);
    if (wBlock < 3.0 || dBlock < 3.0) t = "pumps";
    machine(c, t, b.r, R, b.q, deepFace);
    if (t === "furnace") faceDetail(c, b.r, R, near);
  }
  const rg = new RNG(hash32(seed, 8310, I, J));
  for (let d = 0; d < 4; d++) {
    g.push(13.5, 13.5, [Math.PI / 2, 0, -Math.PI / 2, Math.PI][d]);
    if (rg.chance(0.55)) { g.begin("grate", "floor", 0, true); const x = rg.range(3, 9); g.rect(M.GRATE, 1, 1, PROUD, x, x + 2.4, -1.1, 1.1); g.end(); }
    g.begin("cagelamp", "ceil", BH, true);
    for (const x of [5.2, 11.2]) { g.tube(M.CABLE, [x, BH - 0.8, 0], [x, BH, 0], 0.012, 4, false); g.lathe(M.LAMP, x, 0, [[0.001, BH - 1.0], [0.07, BH - 0.95], [0.07, BH - 0.85], [0.001, BH - 0.8]], 8); g.lathe(M.BRASS, x, 0, [[0.11, BH - 1.02], [0.11, BH - 0.78]], 6); }
    g.end();
    c.lamp(5.2, BH - 0.95, 0, 11, 1.0, BULB, { flick: hash01(seed, 8311, I, J, d) < 0.4 }); c.lamp(11.2, BH - 0.95, 0, 11, 0.9, BULB);
    c.emit("lamp", 5.2, BH - 0.95, 0, 6, 1);
    g.pop();
  }
  c.lamp(13.5, BH - 1.0, 13.5, 12, 0.8, BULB);
  const nv = rg.int(1, 2);
  for (let k = 0; k < nv; k++) {
    const along = rg.range(3.5, 10.5) * (rg.chance(0.5) ? -1 : 1), dd = rg.int(0, 1);
    const x = dd ? 13.5 + along : 13.5, z = dd ? 13.5 : 13.5 + along;
    g.begin("vent", "floor", 0); g.box(M.STEEL, x - 0.3, 0, z - 0.3, x + 0.3, 0.03, z + 0.3, P.SK.NY); g.rect(M.HAZARD, 1, 1, 0.03 + PROUD, x - 0.25, x + 0.25, z - 0.25, z + 0.25); g.end();
    const [wx, wz] = c.wpos(x, z); c.plan.vents.push({ x: wx, z: wz, id: k }); c.emit("steam", x, 0.1, z, 10, k);
  }
  pipeRuns(c, rg, arms);
}
function quadAdj(q: number, d: number) { return d === q || (d + 1) % 4 === q; }

function pipeRuns(c: Ctx, rg: RNG, arms: boolean[]) {
  const g = c.gb; g.begin("pipes", "free", 0, true);
  const mats = [M.LAGGING, M.RUSTPIPE, M.COPPER, M.LAGGING, M.STEEL];
  const lanes = [2.6, 6.8, 11.6, 15.4, 20.2, 24.4];
  for (let k = 0; k < 6; k++) {
    const m = rg.pick(mats), r = rg.range(0.1, 0.18), horiz = k % 2 === 0, p = lanes[k], h = horiz ? 4.25 : 4.62;
    const pt = (t, y = h) => (horiz ? [t, y, p] : [p, y, t]);
    g.tube(m, pt(-2.55), pt(29.55), r, 12, true);
    for (const t of [-2.5, 29.4]) g.tube(M.STEEL, pt(t), pt(t + 0.1), r + 0.07, 14, true);
    for (let t = 1; t < 27; t += 5) { g.tube(M.STEEL, pt(t), pt(t + 0.12), r + 0.03, 12, true); g.tube(M.STEEL, pt(t + 0.06), pt(t + 0.06, BH), 0.018, 5, false); }
  }
  void arms; g.end();
}

function machine(c: Ctx, t: MType, r: Rect, R: RNG, q: number, deepFace: number) {
  const g = c.gb, w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
  const longX = w >= d;
  const col = () => c.solid(r.x0, r.z0, r.x1, r.z1, 0, 3.4);
  g.begin("machine-" + t, "floor", 0);
  if (t === "boiler") {
    g.box(M.BRICK, r.x0, 0, r.z0, r.x1, 0.7, r.z1, P.SK.NY);
    const rad = Math.min(Math.min(w, d) * 0.4, 1.5), L = (longX ? w : d) - 0.4, yc = 0.58 + rad;
    const a: [number, number, number] = longX ? [cx - L / 2, yc, cz] : [cx, yc, cz - L / 2], b: [number, number, number] = longX ? [cx + L / 2, yc, cz] : [cx, yc, cz + L / 2];
    g.tube(M.PAINT_GREEN, a, b, rad, 18, true);
    for (const f of [0.2, 0.5, 0.8]) { const p: [number, number, number] = [a[0] + (b[0] - a[0]) * f, yc, a[2] + (b[2] - a[2]) * f], p2: [number, number, number] = [p[0] + (longX ? 0.12 : 0), yc, p[2] + (longX ? 0 : 0.12)]; g.tube(M.STEEL, p, p2, rad + 0.04, 18, true); }
    for (const s2 of [-1, 1]) {
      const end = (o, y, v) => (longX ? [cx + s2 * (L / 2 + o), y, cz + v] : [cx + v, y, cz + s2 * (L / 2 + o)]);
      g.tube(M.STEEL, end(-0.05, yc, 0), end(0.08, yc, 0), rad + 0.05, 28, true); g.tube(M.RUSTPIPE, end(0.04, yc, 0), end(0.13, yc, 0), rad * 0.78, 28, true);
      for (let k = 0; k < 16; k++) { const a = k * 0.3927, y = yc + Math.sin(a) * rad * 0.88, v = Math.cos(a) * rad * 0.88; g.tube(M.BRASS, end(0.06, y, v), end(0.11, y, v), 0.04, 6, true); }
    }
    const e = longX ? [b[0], cz] : [cx, b[2]];
    if (longX) { g.box(M.STEEL, e[0], yc - 0.5, cz - 0.55, e[0] + 0.16, yc + 0.5, cz + 0.55, P.SK.NX); g.rect(M.FIRE, 0, 1, e[0] + 0.16 + PROUD, cz - 0.3, cz + 0.3, yc - 0.12, yc + 0.06); }
    else { g.box(M.STEEL, cx - 0.55, yc - 0.5, e[1], cx + 0.55, yc + 0.5, e[1] + 0.16, P.SK.NZ); g.rect(M.FIRE, 2, 1, e[1] + 0.16 + PROUD, cx - 0.3, cx + 0.3, yc - 0.12, yc + 0.06); }
    riser(g, M.LAGGING, [cx, yc + rad - 0.15, cz], 0.2);
    for (const f of [0.2, 0.5, 0.8]) for (let k = -5; k <= 5; k++) { const an = k * 0.26, u = (f - 0.5) * L, pt = (rr) => (longX ? [cx + u + 0.06, yc + Math.cos(an) * rr, cz + Math.sin(an) * rr] : [cx + Math.sin(an) * rr, yc + Math.cos(an) * rr, cz + u + 0.06]); g.tube(M.STEEL, pt(rad + 0.02), pt(rad + 0.085), 0.03, 6, true); }
    const top = (u, y) => (longX ? [cx + u, y, cz] : [cx, y, cz + u]);
    g.tube(M.BRASS, top(L * 0.22, yc + rad - 0.05), top(L * 0.22, yc + rad + 0.3), 0.08, 12, true); g.tube(M.BRASS, top(L * 0.22, yc + rad + 0.3), top(L * 0.22, yc + rad + 0.36), 0.15, 14, true);
    g.tube(M.STEEL, top(-L * 0.25, yc + rad - 0.05), top(-L * 0.25, yc + rad + 0.12), 0.34, 18, true); wheel(g, top(-L * 0.25, yc + rad + 0.2), longX);
    g.tube(M.STEEL, [cx, yc + rad - 0.02, cz], [cx, yc + rad + 0.1, cz], 0.3, 16, true);
    const fp = (o, y, v) => (longX ? [e[0] + o, y, cz + v] : [cx + v, y, e[1] + o]);
    g.tube(M.COPPER, fp(-0.05, yc + rad * 0.55, 0), fp(0.1, yc + rad * 0.55, 0), 0.17, 16, true); g.tube(M.LAGGING, fp(0.1, yc + rad * 0.55, 0), fp(0.12, yc + rad * 0.55, 0), 0.13, 16, true);
    wheel(g, fp(0.22, yc + 0.72, 0), longX); g.tube(M.STEEL, fp(-0.05, yc + 0.72, 0), fp(0.22, yc + 0.72, 0), 0.03, 6, true);
    for (const s2 of [-1, 1]) riser(g, M.RUSTPIPE, [longX ? cx + s2 * L * 0.3 : cx + rad * 0.5, yc + rad * 0.8, longX ? cz + rad * 0.5 : cz + s2 * L * 0.3], 0.1);
    col();
    c.lamp(longX ? e[0] + 0.9 : cx, yc, longX ? cz : e[1] + 0.9, 7, 0.9, FURN, { flick: true }); c.emit("furnace", cx, 1.2, cz, 16, R.int(0, 99));
  } else if (t === "tank") {
    const rad = Math.min(w, d) * 0.42;
    g.lathe(M.PAINT_GREEN, cx, cz, [[0.001, 0], [rad, 0], [rad, 0.25], [rad + 0.05, 0.3], [rad + 0.05, 3.9], [rad, 3.95], [rad * 0.7, 4.2], [0.001, 4.3]], 20);
    g.lathe(M.STEEL, cx, cz, [[rad + 0.07, 1.0], [rad + 0.07, 1.1]], 20); g.lathe(M.STEEL, cx, cz, [[rad + 0.07, 2.4], [rad + 0.07, 2.5]], 20);
    for (let y = 0.3; y < 3.8; y += 0.3) g.box(M.STEEL, cx + rad - 0.03, y, cz - 0.17, cx + rad + 0.12, y + 0.03, cz + 0.17, 0);
    g.box(M.STEEL, cx + rad - 0.03, 0.2, cz - 0.2, cx + rad + 0.08, 3.9, cz - 0.17, 0); g.box(M.STEEL, cx + rad - 0.03, 0.2, cz + 0.17, cx + rad + 0.08, 3.9, cz + 0.2, 0);
    riser(g, M.COPPER, [cx, 4.15, cz], 0.12); bend(g, M.RUSTPIPE, [[cx - rad + 0.1, 0.9, cz], [cx - rad - 0.45, 0.9, cz], [cx - rad - 0.45, -0.05, cz]], 0.11);
    c.solid(cx - rad - 0.15, cz - rad - 0.15, cx + rad + 0.15, cz + rad + 0.15, 0, 4.3);
    c.solid(r.x0, r.z0, r.x1, r.z1, 0, 0.5, { nocl: true });
  } else if (t === "furnace") {
    g.box(M.BRICK, r.x0, 0, r.z0, r.x1, 3.3, r.z1, P.SK.NY);
    g.box(M.STEEL, r.x0 - 0.0, 3.3, r.z0, r.x1, 3.45, r.z1, P.SK.NY);
    g.tube(M.BRICK, [cx, 3.45, cz], [cx, BH, cz], 0.55, 14, false);
    for (const f of [0, 1, 2, 3]) {
      if (f === (longX ? 0 : 2) && false) continue;
      const nx = f === 0 ? 1 : f === 1 ? -1 : 0, nz = f === 2 ? 1 : f === 3 ? -1 : 0;
      const fx = nx > 0 ? r.x1 : nx < 0 ? r.x0 : cx, fz = nz > 0 ? r.z1 : nz < 0 ? r.z0 : cz;
      if (fx < 0.4 || fx > T - 0.4 || fz < 0.4 || fz > T - 0.4) continue;
      if (!(f % 2 === (longX ? 0 : 1)) && R.chance(0.5)) continue;
      g.push(fx, fz, NANG(nx, nz));
      const gw = 1.1, gh = 0.9, y0 = 0.45;
      g.box(M.STEEL, -gw / 2 - 0.12, y0 - 0.12, 0.0, gw / 2 + 0.12, y0 + gh + 0.12, 0.08, P.SK.NZ);
      g.rect(M.FIRE, 2, 1, 0.08 + PROUD, -gw / 2, gw / 2, y0, y0 + gh);
      for (let x = -gw / 2 + 0.14; x < gw / 2 - 0.05; x += 0.2) g.tube(M.CABLE, [x, y0 - 0.05, 0.14], [x, y0 + gh + 0.05, 0.14], 0.025, 8, true);
      for (const y of [y0 - 0.06, y0 + gh * 0.5, y0 + gh + 0.06]) g.tube(M.STEEL, [-gw / 2 - 0.08, y, 0.16], [gw / 2 + 0.08, y, 0.16], 0.035, 8, true);
      for (const y of [y0 + 0.15, y0 + gh - 0.15]) g.tube(M.STEEL, [-gw / 2 - 0.16, y - 0.09, 0.11], [-gw / 2 - 0.16, y + 0.09, 0.11], 0.05, 8, true);
      g.box(M.STEEL, -gw / 2 - 0.2, y0 - 0.32, -0.02, gw / 2 + 0.2, y0 - 0.14, 0.22);
      c.lamp(0, y0 + gh * 0.5, 0.9, 10, 1.3, FURN, { flick: true });
      g.pop();
    }
    c.solid(r.x0, r.z0, r.x1, r.z1, 0, 3.4);
    c.emit("furnace", cx, 1.2, cz, 18, R.int(0, 99));
  } else if (t === "pumps") {
    g.box(M.CONCRETE, r.x0, 0, r.z0, r.x1, 0.25, r.z1, P.SK.NY);
    const n = Math.max(2, Math.floor((longX ? w : d) / 1.5));
    for (let k = 0; k < n; k++) {
      const px = longX ? r.x0 + 0.8 + k * ((w - 1.6) / Math.max(1, n - 1)) : cx, pz = longX ? cz : r.z0 + 0.8 + k * ((d - 1.6) / Math.max(1, n - 1));
      g.tube(M.STEEL, [px - 0.5, 0.75, pz], [px + 0.5, 0.75, pz], 0.3, 14, true); g.box(M.PAINT_GREEN, px - 0.35, 0.25, pz - 0.4, px + 0.35, 0.55, pz + 0.4, P.SK.NY); g.lathe(M.COPPER, px + 0.9, pz, [[0.001, 0.25], [0.36, 0.25], [0.36, 1.2], [0.001, 1.25]], 12);
      g.tube(M.RUSTPIPE, [px + 0.4, 0.75, pz], [px + 0.9, 0.75, pz], 0.13, 10, false); g.tube(M.STEEL, [px + 0.5, 0.75, pz], [px + 0.58, 0.75, pz], 0.2, 14, true); riser(g, M.LAGGING, [px + 0.9, 1.2, pz], 0.1); bend(g, M.RUSTPIPE, [[px - 0.4, 0.75, pz], [px - 0.62, 0.75, pz], [px - 0.62, 0.2, pz]], 0.09);
    }
    c.solid(r.x0, r.z0, r.x1, r.z1, 0, 1.5); c.solid(r.x0, r.z0, r.x1, r.z1, 1.5, 1.7, { nocl: true });
    c.emit("boiler", cx, 1.0, cz, 14, 1);
  } else if (t === "panel") {
    g.box(M.CONCRETE, r.x0, 0, r.z0, r.x1, 0.2, r.z1, P.SK.NY);
    const n = Math.max(2, Math.floor((longX ? w : d) / 1.0));
    for (let k = 0; k < n; k++) {
      const px = longX ? r.x0 + 0.6 + k * ((w - 1.2) / Math.max(1, n - 1)) : cx, pz = longX ? cz : r.z0 + 0.6 + k * ((d - 1.2) / Math.max(1, n - 1));
      g.box(M.PAINT_GREEN, px - 0.4, 0.2, pz - 0.35, px + 0.4, 2.3, pz + 0.35, P.SK.NY);
      for (const f of [-1, 1]) {
        const at = (u, y, o) => [px + u, y, pz + f * (0.35 + o)];
        g.box(M.STEEL, px - 0.32, 0.4, pz + f * 0.34, px + 0.32, 1.45, pz + f * 0.37);
        g.tube(M.COPPER, at(0.22, 0.85, 0), at(0.22, 1.05, 0.06), 0.022, 6, true);
        for (const u of [-0.18, 0.18]) { g.tube(M.BRASS, at(u, 1.95, -0.02), at(u, 1.95, 0.05), 0.13, 16, true); g.tube(M.LAGGING, at(u, 1.95, 0.04), at(u, 1.95, 0.065), 0.1, 16, true); g.tube(M.CABLE, at(u, 1.95, 0.07), at(u + 0.05, 2.01, 0.07), 0.008, 4, true); }
        for (let j = 0; j < 4; j++) g.tube(j === k % 4 ? M.LAMP : M.FAB_RED, at(-0.24 + j * 0.16, 1.66, -0.01), at(-0.24 + j * 0.16, 1.66, 0.05), 0.035, 8, true);
      }
      g.tube(M.CABLE, [px, 2.25, pz], [px, BH, pz], 0.045, 8, false);
    }
    col();
  } else {
    g.box(M.CONCRETE, r.x0, 0, r.z0, r.x1, 0.2, r.z1, P.SK.NY);
    for (let k = 0; k < 6; k++) {
      const px = r.x0 + 0.5 + R.next() * (w - 1), pz = r.z0 + 0.5 + R.next() * (d - 1), m = R.pick([M.COPPER, M.LAGGING, M.RUSTPIPE]), rad = R.range(0.12, 0.3);
      riser(g, m, [px, 0.2, pz], Math.min(rad, 0.2)); g.tube(M.STEEL, [px - 0.3, 1.4 + k * 0.2, pz], [px + 0.3, 1.4 + k * 0.2, pz], rad + 0.05, 10, true);
    }
    col();
  }
  g.end();
}

function faceDetail(c: Ctx, r: Rect, R: RNG, near: boolean) {
  const g = c.gb;
  const faces: [number, number, number, number, number][] = [[r.x1, (r.z0 + r.z1) / 2, 1, 0, r.z1 - r.z0], [r.x0, (r.z0 + r.z1) / 2, -1, 0, r.z1 - r.z0], [(r.x0 + r.x1) / 2, r.z1, 0, 1, r.x1 - r.x0], [(r.x0 + r.x1) / 2, r.z0, 0, -1, r.x1 - r.x0]];
  for (const [fx, fz, nx, nz, len] of faces) {
    if (fx < 0.5 || fx > T - 0.5 || fz < 0.5 || fz > T - 0.5) continue;
    const roll = R.next(); if (roll > (near ? 0.55 : 0.4)) continue;
    g.push(fx, fz, NANG(nx, nz));
    if (false) {
      const L = len - 1.0;
      g.begin("hotpipe", "free", 0, true);
      g.tube(M.HOTPIPE, [-L / 2, 1.15, 0.17], [L / 2, 1.15, 0.17], 0.085, 10, true);
      for (const x of [-L / 2, L / 2]) { g.tube(M.HOTPIPE, [x, 1.15, -0.1], [x, 1.15, 0.17], 0.085, 10, true); g.tube(M.STEEL, [x, 1.15, 0], [x, 1.15, 0.05], 0.13, 12, true); }
      for (let x = -L / 2 + 0.3; x < L / 2; x += 1.4) g.box(M.STEEL, x - 0.02, 1.0, 0.0, x + 0.02, 1.3, 0.17, P.SK.NZ);
      g.end();
      c.solid(-L / 2 - 0.05, 0.0, L / 2 + 0.05, 0.265, 0.95, 1.35, { hot: true, occl: false });
      const [ex, ez] = c.wpos(0, 0.5); c.plan.emits.push({ kind: "hotpipe", x: ex, y: 1.15, z: ez, r: 6, id: 0 });
    } else if (len > 2.4) {
      const off = (R.next() < 0.5 ? -1 : 1) * (len / 2 - 0.45);
      g.begin("valve", "free", 0, true);
      g.tube(M.RUSTPIPE, [off, 0, 0.14], [off, 2.8, 0.14], 0.07, 10, true); g.tube(M.RUSTPIPE, [off, 2.8, 0.14], [off, 2.8, -0.1], 0.07, 10, true); for (const y of [0.03, 2.4]) g.tube(M.STEEL, [off, y, 0.14], [off, y + 0.07, 0.14], 0.11, 12, true);
      g.box(M.FAB_RED, off - 0.2, 1.18, 0.2, off - 0.02, 1.22, 0.23, 0); g.box(M.FAB_RED, off + 0.02, 1.18, 0.2, off + 0.2, 1.22, 0.23, 0); g.box(M.FAB_RED, off - 0.02, 1.0, 0.2, off + 0.02, 1.4, 0.235, 0);
      g.tube(M.STEEL, [off, 1.2, 0.14], [off, 1.2, 0.21], 0.03, 6, true);
      g.end();
      g.begin("puddle", "floor", 0, true); g.rect(M.WET, 1, 1, PROUD * (1.25 + R.next() * 0.75), off - 0.5, off + 0.5, 0.15, 1.1); g.end();
      c.solid(off - 0.12, 0, off + 0.12, 0.3, 0, 2.8, { nocl: true });
      const [vx, vz] = c.wpos(off, 0.6);
      c.plan.emits.push({ kind: "valve", x: vx, y: 1.2, z: vz, r: 8, id: 0 }); c.plan.emits.push({ kind: "drip", x: vx, y: 0.1, z: vz, r: 10, id: 0 });
      const [ix, iz] = c.wpos(off, 0.8);
      c.plan.inter.push({ kind: "valve", id: `valve:${Math.round(ix)},${Math.round(iz)}`, x: ix, y: 1.2, z: iz, r: 1.5, text: "E  Fill a bottle with Almond Water", data: "wild" });
    }
    g.pop();
  }
}

function wheel(g, p, longX) {
  const q = (a) => (longX ? [p[0], p[1] + Math.sin(a) * 0.2, p[2] + Math.cos(a) * 0.2] : [p[0] + Math.cos(a) * 0.2, p[1] + Math.sin(a) * 0.2, p[2]]);
  for (let k = 0; k < 12; k++) g.tube(M.FAB_RED, q(k * 0.5236), q((k + 1) * 0.5236), 0.022, 6, true);
  for (let k = 0; k < 4; k++) g.tube(M.FAB_RED, p, q(k * 1.5708), 0.014, 5, false);
}

function bend(g, m, pts, r) {
  const path = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const A = pts[i - 1], C = pts[i], B = pts[i + 1], d = (p) => Math.hypot(p[0] - C[0], p[1] - C[1], p[2] - C[2]), k = Math.min(Math.max(0.3, r * 2.5), d(A) * 0.5, d(B) * 0.5);
    const toward = (p) => C.map((v, j) => v + ((p[j] - v) * k) / (d(p) || 1)), P = toward(A), Q = toward(B);
    for (let n = 0; n <= 6; n++) { const t = n / 6; path.push(C.map((v, j) => (1 - t) * (1 - t) * P[j] + 2 * t * (1 - t) * v + t * t * Q[j])); }
  }
  path.push(pts[pts.length - 1]);
  for (let i = 0; i < path.length - 1; i++) if (Math.hypot(...path[i].map((v, j) => path[i + 1][j] - v)) > 0.001) g.tube(m, path[i], path[i + 1], r, 12, false);
  for (const e of [pts[0], pts[pts.length - 1]]) g.tube(M.STEEL, [e[0], e[1] - 0.04, e[2]], [e[0], e[1] + 0.04, e[2]], r * 1.35, 12, true);
}
function riser(g, m, from, r) {
  const lane = [2.6, 11.6, 20.2].reduce((a, b) => (Math.abs(b - from[2]) < Math.abs(a - from[2]) ? b : a));
  if (Math.abs(lane - from[2]) < 0.05) g.tube(m, from, [from[0], 4.25, from[2]], r, 12, false);
  else bend(g, m, [from, [from[0], 4.25, from[2]], [from[0], 4.25, lane]], r);
}
