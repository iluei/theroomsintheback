// Turns a chunk's solids, decorations and terrain into plain typed arrays (no GL objects here, so the audit can run it in node).
import { CH, VOID_Y } from "./core";
import { S, topAt, type ChunkData, type Deco, type Solid, type World } from "./world";

export class Buf {
  pos: number[] = []; nor: number[] = []; col: number[] = []; aux: number[] = []; uv: number[] = []; alt: number[] = []; idx: number[] = [];
  get n() { return this.pos.length / 3; }
  vert(p: number[], n: number[], c: number[], a: number[], uv: number[] = [0, 0], alt?: number[]) {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.col.push(c[0], c[1], c[2]); this.aux.push(a[0], a[1], a[2], a[3]); this.uv.push(uv[0], uv[1]);
    this.alt.push(...(alt ?? p));
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
}
export interface Built { terrain: { pos: Float32Array; nor: Float32Array; aux: Float32Array; idx: Uint32Array } | null; main: Buf; parts: Map<string, Buf>; casters: ChunkData["casters"] }

const rnd = (a: number, b: number) => { let h = (Math.imul(Math.floor(a * 977) | 0, 374761393) + Math.imul(Math.floor(b * 131) | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

type V = [number, number, number];
function quad(b: Buf, p: [V, V, V, V], n: V, col: V, aux: number[], uv?: number[][], alt?: [V, V, V, V]) {
  const i = b.n;
  for (let k = 0; k < 4; k++) b.vert(p[k], n, col, aux, uv ? uv[k] : [0, 0], alt ? alt[k] : undefined);
  b.tri(i, i + 1, i + 2); b.tri(i, i + 2, i + 3);
}
function boxFaces(b: Buf, s: Solid, aux0: number, asmFlag: number, hide = 0) {
  const { x0, y0, z0, x1, y1, z1 } = s, c = s.col;
  const face = (kind: number, k: number, p: [V, V, V, V], n: V, ao: [number, number, number, number]) => {
    if (hide & (1 << k)) return;
    const col: V = [c[0], c[1], c[2]];
    const i = b.n;
    for (let q = 0; q < 4; q++) b.vert(p[q], n, [col[0] * ao[q], col[1] * ao[q], col[2] * ao[q]], [kind, s.flow ?? 99, asmFlag, rnd(k + x0 * 3.1, z0 * 2.3 + y1)]);
    b.tri(i, i + 1, i + 2); b.tri(i, i + 2, i + 3);
  };
  const a0 = aux0, low = 0.78;
  face(a0, 1, [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [0, 1, 0], [1, 1, 1, 1]);
  if (!s.sit) face(a0, 2, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], [low, low, low, low]);
  face(a0, 3, [[x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1]], [0, 0, 1], [1, low, low, 1]);
  face(a0, 4, [[x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0]], [0, 0, -1], [1, low, low, 1]);
  face(s.cutPX ? S.CUT : a0, 5, [[x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0]], [1, 0, 0], [1, low, low, 1]);
  face(s.cutNX ? S.CUT : a0, 6, [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], [-1, 0, 0], [1, low, low, 1]);
}
function cylFaces(b: Buf, s: Solid, aux0: number, asmFlag: number) {
  const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, r = (s.x1 - s.x0) / 2, N = 14, c = s.col;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, am = (a0 + a1) / 2;
    const n: V = [Math.cos(am), 0, Math.sin(am)], P = (a: number, y: number): V => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    const aux = [aux0, s.flow ?? 99, asmFlag, rnd(i, cx)], k = b.n;
    for (const [a, y, ao] of [[a0, s.y1, 1], [a0, s.y0, 0.78], [a1, s.y0, 0.78], [a1, s.y1, 1]] as const) { const nn: V = [Math.cos(a), 0, Math.sin(a)]; b.vert(P(a, y), nn, [c[0] * ao, c[1] * ao, c[2] * ao], aux); }
    void n; b.tri(k, k + 2, k + 1); b.tri(k, k + 3, k + 2);
    const t = b.n;
    for (const a of [a0, a1]) b.vert([cx + Math.cos(a) * r, s.y1, cz + Math.sin(a) * r], [0, 1, 0], c, aux);
    b.vert([cx, s.y1, cz], [0, 1, 0], c, aux); b.tri(t + 2, t + 1, t);
  }
}
function rampFaces(b: Buf, s: Solid, asmFlag: number) {
  const r = s.ramp!, N = 30, c = s.col, along = r.axis === 0, a0 = along ? s.x0 : s.z0, a1 = along ? s.x1 : s.z1, w0 = along ? s.z0 : s.x0, w1 = along ? s.z1 : s.x1;
  const aux = [S.STRIPE, s.flow ?? 99, asmFlag, 0.3];
  const P = (a: number, w: number, y: number): V => along ? [a, y, w] : [w, y, a];
  const ys = (k: number) => s.y0 + r.H * Math.pow(r.dir > 0 ? k / N : 1 - k / N, r.p);
  for (let k = 0; k < N; k++) {
    const aa = a0 + ((a1 - a0) * k) / N, bb = a0 + ((a1 - a0) * (k + 1)) / N, ya = ys(k), yb = ys(k + 1);
    const slope = (yb - ya) / (bb - aa); const nrm: V = along ? [-slope, 1, 0] : [0, 1, -slope]; const l = Math.hypot(nrm[0], nrm[1], nrm[2]); const n: V = [nrm[0] / l, nrm[1] / l, nrm[2] / l];
    const top0 = Math.min(ya, yb);
    quad(b, along ? [P(aa, w0, ya), P(aa, w1, ya), P(bb, w1, yb), P(bb, w0, yb)] : [P(aa, w1, ya), P(aa, w0, ya), P(bb, w0, yb), P(bb, w1, yb)], n, c, aux);
    const mk = (w: number, flip: boolean) => {
      const nn: V = along ? [0, 0, flip ? -1 : 1] : [flip ? -1 : 1, 0, 0];
      const q: [V, V, V, V] = [P(aa, w, ya), P(aa, w, s.y0), P(bb, w, s.y0), P(bb, w, yb)];
      quad(b, (flip ? -1 : 1) !== (along ? 1 : -1) ? [q[3], q[2], q[1], q[0]] : q, nn, [c[0] * 0.85, c[1] * 0.85, c[2] * 0.85], aux);
    };
    if (top0 > s.y0 + 0.001) { mk(w0, true); mk(w1, false); }
  }
}
function domeFaces(b: Buf, s: Solid) {
  const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, R = s.dome!.R, RN = 10, N = 28;
  const pt = (i: number, j: number) => { const rho = i / RN, a = (j / N) * Math.PI * 2, x = cx + Math.cos(a) * rho * R, z = cz + Math.sin(a) * rho * R; return { p: [x, topAt(s, x, z), z] as V, c: [rho, j / N, 0] as V }; };
  const nrm = (i: number, j: number): V => { const { p } = pt(i, j), e = 0.02; const dx = topAt(s, p[0] + e, p[2]) - topAt(s, p[0] - e, p[2]), dz = topAt(s, p[0], p[2] + e) - topAt(s, p[0], p[2] - e); const l = Math.hypot(dx, 2 * e, dz); return [-dx / l, (2 * e) / l, -dz / l]; };
  for (let i = 0; i < RN; i++) for (let j = 0; j < N; j++) {
    const A = pt(i, j), B = pt(i + 1, j), C = pt(i + 1, j + 1), D = pt(i, j + 1), k = b.n;
    for (const [q, ii, jj] of [[A, i, j], [B, i + 1, j], [C, i + 1, j + 1], [D, i, j + 1]] as const) b.vert(q.p, nrm(ii, jj % N), q.c, [S.MINI, 99, 0, 0]);
    b.tri(k, k + 2, k + 1); b.tri(k, k + 3, k + 2);
  }
}
function coveredFaces(solids: Solid[]): Map<Solid, number> {
  const E = 1e-4, hid = new Map<Solid, number>(), bx = solids.filter((s) => s.shape === "box" && !s.invisible && s.tag !== "ghost" && s.tag !== "mirror");
  const mark = (s: Solid, k: number) => hid.set(s, (hid.get(s) ?? 0) | (1 << k));
  const cov = (a0: number, a1: number, b0: number, b1: number, c0: number, c1: number, d0: number, d1: number) => Math.min(a1, c1) - Math.max(a0, c0) > E && Math.min(b1, d1) - Math.max(b0, d0) > E && c0 <= a0 + E && c1 >= a1 - E && d0 <= b0 + E && d1 >= b1 - E;
  for (let i = 0; i < bx.length; i++) for (let j = 0; j < bx.length; j++) {
    if (i === j) continue;
    const a = bx[i], b = bx[j];
    if (Math.abs(a.x1 - b.x0) < E && cov(a.y0, a.y1, a.z0, a.z1, b.y0, b.y1, b.z0, b.z1)) mark(a, 5);
    if (Math.abs(a.x0 - b.x1) < E && cov(a.y0, a.y1, a.z0, a.z1, b.y0, b.y1, b.z0, b.z1)) mark(a, 6);
    if (Math.abs(a.z1 - b.z0) < E && cov(a.x0, a.x1, a.y0, a.y1, b.x0, b.x1, b.y0, b.y1)) mark(a, 3);
    if (Math.abs(a.z0 - b.z1) < E && cov(a.x0, a.x1, a.y0, a.y1, b.x0, b.x1, b.y0, b.y1)) mark(a, 4);
    if (Math.abs(a.y1 - b.y0) < E && cov(a.x0, a.x1, a.z0, a.z1, b.x0, b.x1, b.z0, b.z1)) mark(a, 1);
    if (Math.abs(a.y0 - b.y1) < E && cov(a.x0, a.x1, a.z0, a.z1, b.x0, b.x1, b.z0, b.z1)) mark(a, 2);
  }
  return hid;
}
function rotM(rx: number, ry: number, rz: number): number[] {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  return [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx];
}
function obFaces(b: Buf, o: Extract<Deco, { type: "ob" }>) {
  const M = rotM(o.rx, o.ry, o.rz), h: V = [o.sx / 2, o.sy / 2, o.sz / 2];
  const T = (v: V): V => [o.cx + M[0] * v[0] + M[1] * v[1] + M[2] * v[2], o.cy + M[3] * v[0] + M[4] * v[1] + M[5] * v[2], o.cz + M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  const N = (v: V): V => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  const faces: [V, V, V, V, V][] = [
    [[-h[0], h[1], -h[2]], [-h[0], h[1], h[2]], [h[0], h[1], h[2]], [h[0], h[1], -h[2]], [0, 1, 0]],
    [[-h[0], -h[1], -h[2]], [h[0], -h[1], -h[2]], [h[0], -h[1], h[2]], [-h[0], -h[1], h[2]], [0, -1, 0]],
    [[-h[0], h[1], h[2]], [-h[0], -h[1], h[2]], [h[0], -h[1], h[2]], [h[0], h[1], h[2]], [0, 0, 1]],
    [[h[0], h[1], -h[2]], [h[0], -h[1], -h[2]], [-h[0], -h[1], -h[2]], [-h[0], h[1], -h[2]], [0, 0, -1]],
    [[h[0], h[1], h[2]], [h[0], -h[1], h[2]], [h[0], -h[1], -h[2]], [h[0], h[1], -h[2]], [1, 0, 0]],
    [[-h[0], h[1], -h[2]], [-h[0], -h[1], -h[2]], [-h[0], -h[1], h[2]], [-h[0], h[1], h[2]], [-1, 0, 0]],
  ];
  const id = rnd(o.cx, o.cz);
  faces.forEach((f, k) => quad(b, [T(f[0]), T(f[1]), T(f[2]), T(f[3])], N(f[4]), o.col, [o.surf, 99, o.asm ? 1 + id : 0, rnd(k, id)]));
}
function sphFaces(b: Buf, o: Extract<Deco, { type: "sph" }>) {
  const A = 10, B = 14, k0 = b.n;
  for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) {
    const th = (i / A) * Math.PI, ph = (j / B) * Math.PI * 2, n: V = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
    b.vert([o.cx + n[0] * o.r, o.cy + n[1] * o.r, o.cz + n[2] * o.r], n, o.col, [o.surf, 99, 0, o.id / 997]);
  }
  for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const a = k0 + i * (B + 1) + j, c = a + B + 1; b.tri(a, a + 1, c); b.tri(a + 1, c + 1, c); }
}
function decoQuad(b: Buf, o: Extract<Deco, { type: "quad" }>) {
  const p = o.p, e1: V = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2: V = [p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]];
  let n: V = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
  const u = o.uv ?? [0, 0, 1, 1];
  quad(b, p, n, o.col, [o.surf, 99, o.asm ? 1 : 0, 0], [[u[0], u[1]], [u[2], u[1]], [u[2], u[3]], [u[0], u[3]]], o.alt);
}

export function buildChunk(w: World, cx: number, cz: number): Built {
  const cd = w.chunk(cx, cz), main = new Buf(), parts = new Map<string, Buf>();
  const get = (name?: string) => { if (!name) return main; let p = parts.get(name); if (!p) { p = new Buf(); parts.set(name, p); } return p; };
  const hid = coveredFaces(cd.solids);
  for (const s of cd.solids) {
    if (s.invisible || s.tag === "ghost") continue;
    const b = get(s.part), asm = s.asm ? 1 + rnd(s.x0, s.z0) : 0;
    if (s.shape === "cyl") cylFaces(b, s, s.surf, asm);
    else if (s.shape === "ramp") rampFaces(b, s, asm);
    else if (s.shape === "dome") domeFaces(b, s);
    else boxFaces(b, s, s.surf, asm, hid.get(s) ?? 0);
  }
  for (const d of cd.decos) {
    const b = get(d.part);
    if (d.type === "ob") obFaces(b, d); else if (d.type === "sph") sphFaces(b, d); else decoQuad(b, d);
  }
  return { terrain: buildTerrain(w, cx, cz), main, parts, casters: cd.casters };
}

function buildTerrain(w: World, cx: number, cz: number) {
  const N = CH, V1 = N + 1, x0 = cx * CH, z0 = cz * CH, pos = new Float32Array(V1 * V1 * 3), nor = new Float32Array(V1 * V1 * 3), aux = new Float32Array(V1 * V1 * 2), solid = new Uint8Array(V1 * V1);
  let any = false;
  for (let j = 0; j < V1; j++) for (let i = 0; i < V1; i++) {
    const x = x0 + i, z = z0 + j, y = w.terrainY(x, z), k = j * V1 + i;
    pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
    if (y > VOID_Y + 1) { any = true; solid[k] = 1; }
    const e = 0.5, hx = w.terrainY(x + e, z) - w.terrainY(x - e, z), hz = w.terrainY(x, z + e) - w.terrainY(x, z - e);
    const cl = (v: number) => Math.max(-3, Math.min(3, v)), nx = -cl(hx), nz = -cl(hz), l = Math.hypot(nx, 2 * e, nz);
    nor[k * 3] = nx / l; nor[k * 3 + 1] = (2 * e) / l; nor[k * 3 + 2] = nz / l;
    const [mt, mw] = w.memAt(x, z); aux[k * 2] = mt; aux[k * 2 + 1] = mw;
  }
  if (!any) return null;
  const idx: number[] = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * V1 + i, b = a + 1, c = a + V1, d = c + 1;
    if (!solid[a] && !solid[b] && !solid[c] && !solid[d]) continue;
    if (w.isHole(x0 + i, z0 + j)) continue;
    idx.push(a, c, b, b, c, d);
  }
  return { pos, nor, aux, idx: new Uint32Array(idx) };
}
