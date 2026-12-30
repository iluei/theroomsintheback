import { CEIL, CH, DOOR_H, FLOOR, RNG, STOREY, WT, hash32, type Item } from "./core";
import { S, T, bend, fx, fz, sub, toLocal, type ChunkData, type Frame, type House, type Lot, type World, type Furn } from "./world";
import { PROPS, type PropKit, type PropMat } from "../../../shared/objects/suburb-props";

export type V3 = [number, number, number];
export interface Arr { pos: number[]; nor: number[]; uv: number[]; col: number[]; aux: number[] }
export interface Solid { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; soft?: boolean }
export interface Walk { x0: number; z0: number; x1: number; z1: number; y: number; wood: boolean }
export interface Door { id: string; lot: string; hx: number; hz: number; y: number; ax: number; az: number; ix: number; iz: number; w: number; to53: boolean }
export interface ABox extends Solid { obj: number; kind: "struct" | "prop" | "ground" | "decal"; name: string; group: string }
export interface Spot { x: number; y: number; z: number; from: string }
export interface ChunkMesh {
  layers: Map<string, Map<string, Arr>>; solids: Solid[]; walks: Walk[]; items: Item[]; doors: Door[]; audit: ABox[];
  tubs: Spot[]; tube: { frame: Frame } | null; swing: { x: number; y: number; z: number; ax: number; az: number }[];
}

const UV: Record<string, number> = { asphalt: 3.2, gutter: 1.6, stone: 1.3, grass: 3.5, gravel: 1.8, clap: 1.2, shingle: 1.3, brick: 1.2, roof: 1.8, wood: 1.5, floor: 1.6, plaster: 2.4, fabric: 0.55, paint: 1.1, metal: 0.8, enamel: 1, screen: 1, glass: 1, water: 1, glow: 1, leaf: 0.7, tile: 1.2, chain: 0.5, bark: 1 };
const linear = Array.from({ length: 256 }, (_, v) => Math.pow(v / 255, 2.2)), colours = new Map<number, V3>();
const rgb = (c: number): V3 => colours.get(c) ?? colours.set(c, [linear[(c >> 16) & 255], linear[(c >> 8) & 255], linear[c & 255]]).get(c)!;

type Face = { m: string; c: number; layer: string; indoor: number } | null;

export interface AQuad { ax: number; sg: number; c: number; lo: [number, number]; hi: [number, number]; obj: number; m: string; g: string; layer: string }
export const audit: { quads: AQuad[] | null } = { quads: null };

export class Builder {
  out: ChunkMesh = { layers: new Map(), solids: [], walks: [], items: [], doors: [], audit: [], tubs: [], tube: null, swing: [] };
  layer = "shell"; indoor = 0; obj = 0; group = "";
  constructor(private base = 0) {}
  next() { return (this.obj = ++this.base); }

  arr(m: string, layer = this.layer): Arr {
    let l = this.out.layers.get(layer);
    if (!l) this.out.layers.set(layer, (l = new Map()));
    let a = l.get(m);
    if (!a) l.set(m, (a = { pos: [], nor: [], uv: [], col: [], aux: [] }));
    return a;
  }
  quad(m: string, a: V3, b: V3, c: V3, d: V3, n: V3, color: number, layer = this.layer, indoor = this.indoor, uvs?: [number, number][]) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const flip = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0;
    const t = this.arr(m, layer), col = rgb(color), s = UV[m] ?? 1;
    const len = Math.hypot(...n) || 1;
    const vs = [a, b, c, d];
    if (audit.quads && d !== c) for (let ax = 0; ax < 3; ax++) {
      if (Math.abs(n[ax]) / len < 0.999 || vs.some((p) => Math.abs(p[ax] - a[ax]) > 1e-4)) continue;
      const i = (ax + 1) % 3, j = (ax + 2) % 3, I = vs.map((p) => p[i]), J = vs.map((p) => p[j]);
      const lo: [number, number] = [Math.min(...I), Math.min(...J)], hi: [number, number] = [Math.max(...I), Math.max(...J)];
      if (vs.every((p) => (Math.abs(p[i] - lo[0]) < 1e-3 || Math.abs(p[i] - hi[0]) < 1e-3) && (Math.abs(p[j] - lo[1]) < 1e-3 || Math.abs(p[j] - hi[1]) < 1e-3)))
        audit.quads.push({ ax, sg: Math.sign(n[ax]), c: a[ax], lo, hi, obj: this.obj, m, g: this.group, layer });
    }
    const uv = uvs ?? vs.map((p): [number, number] => Math.abs(n[1]) > Math.max(Math.abs(n[0]), Math.abs(n[2])) ? [p[0] / s, p[2] / s] : Math.abs(n[0]) > Math.abs(n[2]) ? [p[2] / s, p[1] / s] : [p[0] / s, p[1] / s]);
    for (const i of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
      const p = vs[i], q = uv[i];
      t.pos.push(p[0], p[1], p[2]); t.nor.push(n[0] / len, n[1] / len, n[2] / len); t.uv.push(q[0], q[1]); t.col.push(col[0], col[1], col[2]); t.aux.push(indoor, 0);
    }
  }
  tri(m: string, a: V3, b: V3, c: V3, n: V3, color: number, layer = this.layer) { this.quad(m, a, b, c, c, n, color, layer); }

  box(m: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number, opt: { faces?: (Face | undefined)[]; solid?: boolean; kind?: ABox["kind"]; name?: string } = {}) {
    if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return;
    const F: [V3, V3, V3, V3, V3][] = [
      [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]],
      [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], [-1, 0, 0]],
      [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0]],
      [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [0, -1, 0]],
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]],
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
    ];
    for (let i = 0; i < 6; i++) {
      const f = opt.faces?.[i];
      if (f === null || (i === 3 && y0 <= 0.001 && !f)) continue;
      const [a, b, c, d, n] = F[i];
      this.quad(f?.m ?? m, a, b, c, d, n, f?.c ?? color, f?.layer ?? this.layer, f?.indoor ?? this.indoor);
    }
    if (opt.solid) this.out.solids.push({ x0, y0, z0, x1, y1, z1 });
    this.out.audit.push({ x0, y0, z0, x1, y1, z1, obj: this.obj, kind: opt.kind ?? "struct", name: opt.name ?? m, group: this.group });
  }
  lbox(f: Frame, m: string, a: number, y0: number, b: number, c: number, y1: number, d: number, color: number, opt: Parameters<Builder["box"]>[8] = {}) {
    const x = [fx(f, a, b), fx(f, c, d)], z = [fz(f, a, b), fz(f, c, d)];
    this.box(m, Math.min(...x), f.y + y0, Math.min(...z), Math.max(...x), f.y + y1, Math.max(...z), color, opt);
  }
  cyl(m: string, axis: "x" | "y" | "z", cx: number, cy: number, cz: number, r: number, len: number, color: number, r2 = r, seg = 10, kind: ABox["kind"] = "struct") {
    const P = (a: number, rad: number, h: number): V3 => {
      const p = Math.cos(a) * rad, q = Math.sin(a) * rad;
      return axis === "y" ? [cx + p, cy + h, cz + q] : axis === "x" ? [cx + h, cy + p, cz + q] : [cx + p, cy + q, cz + h];
    };
    const ax = (h: number): V3 => (axis === "y" ? [cx, cy + h, cz] : axis === "x" ? [cx + h, cy, cz] : [cx, cy, cz + h]);
    const h = len / 2;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2, mid = P((a + b) / 2, 1, 0);
      const n: V3 = [mid[0] - cx, mid[1] - cy, mid[2] - cz];
      n[axis === "x" ? 0 : axis === "y" ? 1 : 2] = (r - r2) / Math.max(len, 0.001);
      this.quad(m, P(a, r, -h), P(b, r, -h), P(b, r2, h), P(a, r2, h), n, color);
      const up: V3 = axis === "y" ? [0, 1, 0] : axis === "x" ? [1, 0, 0] : [0, 0, 1];
      this.tri(m, ax(h), P(a, r2, h), P(b, r2, h), up, color);
      this.tri(m, ax(-h), P(a, r, -h), P(b, r, -h), [-up[0], -up[1], -up[2]], color);
    }
    const R = Math.max(r, r2), e: V3 = axis === "y" ? [R, h, R] : axis === "x" ? [h, R, R] : [R, R, h];
    this.out.audit.push({ x0: cx - e[0], y0: cy - e[1], z0: cz - e[2], x1: cx + e[0], y1: cy + e[1], z1: cz + e[2], obj: this.obj, kind, name: m + " round", group: this.group });
  }

  prop(name: string, f: Frame, seed: number, solid: boolean, from: string) {
    const def = PROPS[name], rnd = new RNG(seed), spots: Spot[] = [];
    this.next();
    const kit: PropKit = {
      box: (m: PropMat, x0, y0, z0, x1, y1, z1, c) => this.lbox(f, m, x0, y0, z0, x1, y1, z1, c, { kind: "prop", name }),
      cyl: (m, axis, cx, cy, cz, r, len, c, r2) => {
        const wa = axis === "y" ? "y" : (axis === "x") === (Math.abs(f.xx) > 0.5) ? "x" : "z";
        const flip = axis === "x" ? f.xx + f.xz < 0 : axis === "z" ? f.zx + f.zz < 0 : false;
        this.cyl(m, wa, fx(f, cx, cz), f.y + cy, fz(f, cx, cz), flip && r2 !== undefined ? r2 : r, len, c, flip && r2 !== undefined ? r : r2 ?? r, 10, "prop");
      },
      panel: (m, pts, from, c) => {
        const W = (p: V3): V3 => [fx(f, p[0], p[2]), f.y + p[1], fz(f, p[0], p[2])];
        const [a, b, cc, d] = pts.map(W), o = W(from);
        const u = [cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
        const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const len = Math.hypot(...n);
        if (len < 1e-7) return;
        const away = n[0] * ((a[0] + cc[0]) / 2 - o[0]) + n[1] * ((a[1] + cc[1]) / 2 - o[1]) + n[2] * ((a[2] + cc[2]) / 2 - o[2]) < 0 ? -1 : 1;
        this.quad(m, a, b, cc, d, [(n[0] / len) * away, (n[1] / len) * away, (n[2] / len) * away], c);
        const q = [a, b, cc, d], lo = [0, 1, 2].map((i) => Math.min(...q.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...q.map((p) => p[i])));
        this.out.audit.push({ x0: lo[0], y0: lo[1], z0: lo[2], x1: hi[0], y1: hi[1], z1: hi[2], obj: this.obj, kind: "prop", name, group: this.group });
      },
      spot: (x, y, z) => spots.push({ x: fx(f, x, z), y: f.y + y, z: fz(f, x, z), from }),
      rnd: () => rnd.next(),
    };
    def.build(kit);
    if (solid && def.solid) {
      const x = [fx(f, 0, 0), fx(f, def.w, def.d)], z = [fz(f, 0, 0), fz(f, def.w, def.d)];
      this.out.solids.push({ x0: Math.min(...x), y0: f.y, z0: Math.min(...z), x1: Math.max(...x), y1: f.y + Math.max(def.h, 0.65), z1: Math.max(...z), soft: true });
    }
    return spots;
  }
}

type Span = [number, number];
function merge(list: Span[]): Span[] {
  const s = list.sort((a, b) => a[0] - b[0]), out: Span[] = [];
  for (const [a, b] of s) { const l = out[out.length - 1]; if (l && a <= l[1] + 0.01) l[1] = Math.max(l[1], b); else out.push([a, b]); }
  return out;
}
function minus(list: Span[], cut: Span): Span[] {
  return list.flatMap(([a, b]): Span[] => (cut[1] <= a || cut[0] >= b ? [[a, b]] : ([[a, cut[0]], [cut[1], b]] as Span[]).filter(([p, q]) => q - p > 0.01)));
}
const PAINTS = [0xb9b09c, 0x9aa49a, 0xa89a90, 0x8d98a4, 0xb0a27e, 0xa7a7a0];

function buildHouse(b: Builder, h: House, lotKey: string, clippedShell = false) {
  const P = h.plan, f = h.frame, rnd = new RNG(h.seed ^ 0x77);
  const int = "int:" + lotKey, blind = "blind:" + lotKey;
  const outerM = h.siding, trim = h.trim;
  b.next(); b.layer = "shell"; b.indoor = 0; b.group = "h:" + lotKey;
  const obj = b.obj;
  const dir = (du: number, dv: number) => { const x = f.xx * du + f.zx * dv, z = f.xz * du + f.zz * dv; return x > 0.5 ? 0 : x < -0.5 ? 1 : z > 0.5 ? 4 : 5; };
  const N = (du: number, dv: number): V3 => [f.xx * du + f.zx * dv, 0, f.xz * du + f.zz * dv];
  const W3 = (u: number, y: number, v: number): V3 => [fx(f, u, v), f.y + y, fz(f, u, v)];
  const roomAt = (fl: number, u: number, v: number) => P.rooms.findIndex((r) => r.f === fl && u > r.u0 && u < r.u1 && v > r.v0 && v < r.v1);
  const paint = (ri: number) => {
    const k = P.rooms[ri]?.k;
    if (k === "bath") return { m: "tile", c: 0xaebcb8 };
    if (k === "garage") return { m: "brick", c: 0x8a857c };
    return { m: "plaster", c: PAINTS[hash32(h.seed, ri) % PAINTS.length] };
  };

  for (let fl = 0; fl < P.storeys; fl++) {
    const yb = FLOOR + fl * STOREY;
    const rooms = P.rooms.filter((r) => r.f === fl);
    const hs = new Map<number, Span[]>(), vs = new Map<number, Span[]>();
    for (const r of rooms) {
      for (const c of [r.v0, r.v1]) (hs.get(c) ?? hs.set(c, []).get(c)!).push([r.u0, r.u1]);
      for (const c of [r.u0, r.u1]) (vs.get(c) ?? vs.set(c, []).get(c)!).push([r.v0, r.v1]);
    }
    const hw = new Map<number, Span[]>();
    for (const [c, l] of hs) hw.set(c, merge(l).map(([a, z]): Span => [a - WT / 2, z + WT / 2]));
    const vw = new Map<number, Span[]>();
    for (const [c, l] of vs) {
      let spans = merge(l).map(([a, z]): Span => [a - WT / 2, z + WT / 2]);
      for (const [hc, hl] of hw) if (hl.some(([a, z]) => c > a && c < z)) spans = minus(spans, [hc - WT / 2, hc + WT / 2]);
      vw.set(c, spans);
    }
    const emit = (axis: "u" | "v", c: number, spans: Span[]) => {
      const lim = axis === "v" ? P.D : P.W, along = axis === "v" ? P.W : P.D;
      const outside = c < 0.01 ? -1 : c > lim - 0.01 ? 1 : 0;
      const holes = [
        ...P.doors.filter((d) => d.f === fl && d.axis === axis && Math.abs(d.c - c) < 0.01).map((d) => ({ a: d.at - d.w / 2, z: d.at + d.w / 2, y0: 0, y1: d.kind === "garage" ? 2.2 : DOOR_H })),
        ...h.windows.filter((w) => w.f === fl && w.axis === axis && Math.abs(w.c - c) < 0.01).map((w) => ({ a: w.at - w.w / 2, z: w.at + w.w / 2, y0: w.sill, y1: w.sill + w.h })),
      ];
      const cuts = new Set<number>();
      for (const r of rooms) { cuts.add(axis === "v" ? r.u0 : r.v0); cuts.add(axis === "v" ? r.u1 : r.v1); }
      for (const o of holes) { cuts.add(o.a); cuts.add(o.z); }
      for (const [s0, s1] of spans) {
        const pts = [s0, ...[...cuts].filter((x) => x > s0 + 0.1 && x < s1 - 0.1).sort((p, q) => p - q), s1];
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], z = pts[i + 1], mid = (a + z) / 2;
          const hole = holes.find((o) => mid > o.a && mid < o.z);
          const side = (sg: number): Face => {
            if (outside === sg) return { m: outerM, c: h.wall, layer: "shell", indoor: 0 };
            const ri = axis === "v" ? roomAt(fl, mid, c + sg * 0.3) : roomAt(fl, c + sg * 0.3, mid);
            return { ...paint(ri), layer: int, indoor: 1 };
          };
          const cap = (e: number): Face => {
            if (e < -0.01 || e > along + 0.01) return { m: outerM, c: h.wall, layer: "shell", indoor: 0 };
            return { m: "wood", c: trim, layer: outside ? "shell" : int, indoor: outside ? 0 : 1 };
          };
          const faces: (Face | undefined)[] = [undefined, undefined, undefined, undefined, undefined, undefined];
          faces[axis === "v" ? dir(0, -1) : dir(-1, 0)] = side(-1);
          faces[axis === "v" ? dir(0, 1) : dir(1, 0)] = side(1);
          faces[axis === "v" ? dir(-1, 0) : dir(0, -1)] = cap(a);
          faces[axis === "v" ? dir(1, 0) : dir(0, 1)] = cap(z);
          const reveal: Face = { m: "wood", c: trim, layer: outside ? "shell" : int, indoor: outside ? 0 : 1 };
          const put = (y0: number, y1: number, under: boolean, over: boolean) => {
            const fs = faces.slice();
            fs[2] = over ? reveal : null; fs[3] = under ? reveal : null;
            const box = axis === "v" ? [a, c - WT / 2, z, c + WT / 2] : [c - WT / 2, a, c + WT / 2, z];
            b.obj = obj;
            b.lbox(f, "plaster", box[0], yb + y0, box[1], box[2], yb + y1, box[3], 0x888888, { faces: fs, solid: true, name: "wall" });
          };
          if (!hole) put(0, STOREY, false, false);
          else {
            if (hole.y0 > 0) put(0, hole.y0, false, true);
            put(hole.y1, STOREY, true, false);
          }
          if (fl === 0 && outside) {
            const box = axis === "v" ? [a, c - WT / 2, z, c + WT / 2] : [c - WT / 2, a, c + WT / 2, z];
            b.lbox(f, "stone", box[0], -0.05, box[1], box[2], FLOOR, box[3], 0x77746c, { name: "foundation" });
          }
        }
      }
    };
    for (const [c, l] of hw) emit("v", c, l);
    for (const [c, l] of vw) emit("u", c, l);

    const holes = P.stair ? [P.stair] : [];
    const tiles = (r: [number, number, number, number], cut: boolean, fn: (u0: number, v0: number, u1: number, v1: number) => void) => {
      const hole = cut ? holes[0] : undefined;
      if (!hole || hole[0] >= r[2] || hole[2] <= r[0] || hole[1] >= r[3] || hole[3] <= r[1]) return fn(...r);
      const [u0, v0, u1, v1] = r, [a, c, d, e] = [Math.max(u0, hole[0]), Math.max(v0, hole[1]), Math.min(u1, hole[2]), Math.min(v1, hole[3])];
      if (c > v0) fn(u0, v0, u1, c);
      if (e < v1) fn(u0, e, u1, v1);
      if (a > u0 + 0.01) fn(u0, c, a, e);
      if (d < u1 - 0.01) fn(d, c, u1, e);
    };
    const flat = (u0: number, v0: number, u1: number, v1: number, y: number, m: string, color: number, up: boolean) =>
      b.quad(m, W3(u0, y, v0), W3(u1, y, v0), W3(u1, y, v1), W3(u0, y, v1), [0, up ? 1 : -1, 0], color, int, 1);
    P.rooms.forEach((r, ri) => {
      if (r.f !== fl) return;
      const inner: [number, number, number, number] = [r.u0 + WT / 2, r.v0 + WT / 2, r.u1 - WT / 2, r.v1 - WT / 2];
      const [m, c] = r.k === "bath" || r.k === "kitchen" ? ["tile", 0x8c8a7e] : r.k === "garage" ? ["stone", 0x6a6862] : r.k === "bed" ? ["fabric", [0x6a5a48, 0x4a5458, 0x5e4a46][hash32(h.seed, ri) % 3]] : ["floor", 0x8a6844];
      tiles(inner, fl > 0, (u0, v0, u1, v1) => flat(u0, v0, u1, v1, yb + 0.0005, m as string, c as number, true));
      tiles(inner, fl < P.storeys - 1, (u0, v0, u1, v1) => flat(u0, v0, u1, v1, yb + CEIL, "plaster", 0xb4b2a8, false));
    });
    for (const d of P.doors) if (d.f === fl && d.kind === "inner") {
      const r: [number, number, number, number] = d.axis === "u" ? [d.c - WT / 2, d.at - d.w / 2, d.c + WT / 2, d.at + d.w / 2] : [d.at - d.w / 2, d.c - WT / 2, d.at + d.w / 2, d.c + WT / 2];
      flat(r[0], r[1], r[2], r[3], yb + 0.0005, "floor", 0x5a4430, true);
    }
    tiles([-WT / 2, -WT / 2, P.W + WT / 2, P.D + WT / 2], fl > 0, (u0, v0, u1, v1) => {
      const x = [fx(f, u0, v0), fx(f, u1, v1)], z = [fz(f, u0, v0), fz(f, u1, v1)];
      b.out.walks.push({ x0: Math.min(...x), z0: Math.min(...z), x1: Math.max(...x), z1: Math.max(...z), y: f.y + yb, wood: true });
      b.out.audit.push({ x0: Math.min(...x), y0: fl ? f.y + FLOOR + CEIL : f.y - 0.05, z0: Math.min(...z), x1: Math.max(...x), y1: f.y + yb, z1: Math.max(...z), obj, kind: "struct", name: "slab", group: b.group });
    });
  }

  { const x = [fx(f, 0, 0), fx(f, P.W, P.D)], z = [fz(f, 0, 0), fz(f, P.W, P.D)], y = f.y + FLOOR + P.storeys * STOREY;
    b.out.audit.push({ x0: Math.min(...x), y0: y - 0.15, z0: Math.min(...z), x1: Math.max(...x), y1: y, z1: Math.max(...z), obj, kind: "struct", name: "attic floor", group: b.group }); }

  if (P.stair) {
    const [su0, sv0, su1, sv1] = P.stair, n = 15, run = (sv1 - sv0) / n, rise = STOREY / n;
    b.next(); b.layer = int; b.indoor = 1;
    for (let i = 0; i < n; i++) {
      const v = sv0 + i * run, y = FLOOR + (i + 1) * rise;
      b.lbox(f, "floor", su0, FLOOR, v, su1, y - 0.035, v + run, 0x6a5038, { solid: true, name: "stair" });
      b.lbox(f, "floor", su0, y - 0.035, v - 0.02, su1, y, v + run - 0.02, 0x8a6844, { name: "stair" });
      const x = [fx(f, su0, v), fx(f, su1, v + run)], z = [fz(f, su0, v), fz(f, su1, v + run)];
      b.out.walks.push({ x0: Math.min(...x), z0: Math.min(...z), x1: Math.max(...x), z1: Math.max(...z), y: f.y + y, wood: true });
    }
    const open = su0 < 0.2 || Math.abs(su0 - 4.075) < 0.01 ? su1 : su0 - 0.06, up = FLOOR + STOREY;
    b.next();
    b.lbox(f, "wood", open, up + 0.9, sv0, open + 0.06, up + 0.96, sv1 - 0.1, trim, { name: "rail" });
    for (let v = sv0; v < sv1 - 0.14; v += 0.42) b.lbox(f, "wood", open + 0.012, up, v, open + 0.048, up + 0.9, v + 0.036, trim, { name: "rail" });
    b.lbox(f, "wood", su0, up + 0.9, sv0 - 0.06, su1, up + 0.96, sv0, trim, { name: "rail" });
    for (let u = su0 + 0.05; u < su1 - 0.05; u += 0.3) b.lbox(f, "wood", u, up, sv0 - 0.048, u + 0.036, up + 0.9, sv0 - 0.012, trim, { name: "rail" });
    for (const r of [[open, sv0, open + 0.06, sv1 - 0.1], [su0, sv0 - 0.07, su1 + 0.06, sv0]]) {
      const x = [fx(f, r[0], r[1]), fx(f, r[2], r[3])], z = [fz(f, r[0], r[1]), fz(f, r[2], r[3])];
      b.out.solids.push({ x0: Math.min(...x), y0: f.y + up, z0: Math.min(...z), x1: Math.max(...x), y1: f.y + up + 1, z1: Math.max(...z) });
    }
    const y0 = FLOOR + CEIL, y1 = FLOOR + STOREY;
    const flush = (u: number) => [WT / 2, P.W - WT / 2, 4 + WT / 2].some((v) => Math.abs(u - v) < 0.01);
    for (const [p, q, n2] of [[[su0, sv0], [su1, sv0], [0, 1]], [[su0, sv1], [su1, sv1], [0, -1]], [[su0, sv0], [su0, sv1], [1, 0]], [[su1, sv0], [su1, sv1], [-1, 0]]] as const)
      if (p[0] !== q[0] || !flush(p[0])) b.quad("plaster", W3(p[0], y0, p[1]), W3(q[0], y0, q[1]), W3(q[0], y1, q[1]), W3(p[0], y1, p[1]), N(n2[0], n2[1]), 0x9a988e, int, 1);
  }

  b.layer = "shell"; b.indoor = 0;
  const shutters = rnd.chance(0.45), shutterC = rnd.pick([0x24302a, 0x2a2430, 0x4a2a24, 0x1c2c3a]);
  for (const w of h.windows) {
    const y0 = FLOOR + w.f * STOREY + w.sill, y1 = y0 + w.h, a = w.at - w.w / 2, z = w.at + w.w / 2;
    const out = w.c < 0.01 ? -1 : 1;
    const wf = w.axis === "v" ? sub(f, 0, w.c, 1, 0, 0, out) : sub(f, w.c, 0, 0, 1, out, 0);
    const d = WT / 2 + 0.022;
    b.next();
    const bx = (m: string, p: number, q: number, r: number, s: number, t: number, u: number, c: number, name = "window") => b.lbox(wf, m, p, q, r, s, t, u, c, { name });
    bx("wood", a, y1 - 0.065, -d, z, y1, d, trim);
    bx("wood", a, y0 + 0.012, -d, z, y0 + 0.07, d, trim);
    bx("wood", a, y0 + 0.07, -d, a + 0.06, y1 - 0.065, d, trim);
    bx("wood", z - 0.06, y0 + 0.07, -d, z, y1 - 0.065, d, trim);
    bx("wood", a - 0.07, y0 - 0.05, WT / 2 - 0.02, z + 0.07, y0 + 0.012, WT / 2 + 0.09, trim);
    bx("wood", a - 0.04, y1, WT / 2, z + 0.04, y1 + 0.09, WT / 2 + 0.045, trim);
    bx("wood", w.at - 0.018, y0 + 0.07, -0.022, w.at + 0.018, y1 - 0.065, 0.022, trim);
    const my = (y0 + y1) / 2;
    bx("wood", a + 0.06, my - 0.017, -0.019, w.at - 0.018, my + 0.017, 0.019, trim);
    bx("wood", w.at + 0.018, my - 0.017, -0.019, z - 0.06, my + 0.017, 0.019, trim);
    const GQ = (v: number, n: number, layer: string, m: string, c: number) => b.quad(m, [fx(wf, a + 0.06, v), wf.y + y0 + 0.07, fz(wf, a + 0.06, v)], [fx(wf, z - 0.06, v), wf.y + y0 + 0.07, fz(wf, z - 0.06, v)],
      [fx(wf, z - 0.06, v), wf.y + y1 - 0.065, fz(wf, z - 0.06, v)], [fx(wf, a + 0.06, v), wf.y + y1 - 0.065, fz(wf, a + 0.06, v)], [wf.zx * n, 0, wf.zz * n], c, layer, 0);
    GQ(0.004, 1, "shell", "glass", 0x6a8890);
    GQ(-0.004, -1, "shell", "glass", 0x6a8890);
    GQ(-0.04, 1, blind, "plain", 0x06080a);
    if (shutters && w.w < 1.3 && w.axis === "v" && w.c < 0.01) for (const [p, q] of [[a - 0.5, a - 0.09], [z + 0.09, z + 0.5]]) {
      if (p < 0.1 || q > P.W - 0.1 || h.windows.some((o) => o !== w && o.f === w.f && o.axis === w.axis && o.c === w.c && p < o.at + o.w / 2 + 0.1 && q > o.at - o.w / 2 - 0.1) || P.doors.some((o) => o.f === w.f && o.axis === "v" && o.c === 0 && p < o.at + o.w / 2 + 0.15 && q > o.at - o.w / 2 - 0.15)) continue;
      bx("wood", p, y0, WT / 2, q, y1, WT / 2 + 0.035, shutterC, "shutter");
      for (let y = y0 + 0.08; y < y1 - 0.1; y += 0.11) bx("wood", p + 0.04, y, WT / 2 + 0.035, q - 0.04, y + 0.06, WT / 2 + 0.047, shutterC + 0x080808, "shutter");
    }
    if (h.type !== "empty" && !clippedShell && rnd.chance(0.65)) {
      b.layer = int; b.indoor = 1;
      const cc = rnd.pick([0x8a7a62, 0x5a6a78, 0x7a4a44, 0xa8a494]);
      for (const p of [a - 0.06, z - 0.17]) for (let i = 0; i < 4; i++) bx("fabric", p + i * 0.0575, y0 + 0.11, -(WT / 2 + 0.032 + (i % 2) * 0.002), p + (i + 1) * 0.0575, y1 + 0.08, -(WT / 2 + 0.026), cc, "curtain");
      bx("metal", a - 0.06, y1 + 0.08, -(WT / 2 + 0.034), z + 0.06, y1 + 0.105, -(WT / 2 + 0.026), 0x6a6458, "curtain");
      b.layer = "shell"; b.indoor = 0;
    }
  }

  for (const d of P.doors) {
    if (d.kind === "inner") continue;
    const out = d.c < 0.01 ? -1 : 1, wf = sub(f, 0, d.c, 1, 0, 0, out);
    const a = d.at - d.w / 2, z = d.at + d.w / 2, head = FLOOR + (d.kind === "garage" ? 2.2 : DOOR_H);
    b.next();
    for (const [p, q] of [[a - 0.09, a], [z, z + 0.09]]) b.lbox(wf, "wood", p, FLOOR, WT / 2, q, head, WT / 2 + 0.03, trim, { name: "casing" });
    b.lbox(wf, "wood", a - 0.11, head, WT / 2, z + 0.11, head + 0.11, WT / 2 + 0.04, trim, { name: "casing" });
    if (d.kind === "garage") {
      for (let i = 0; i < 3; i++) b.lbox(wf, "paint", a + 0.01, head - 0.075 * (i + 1) + 0.004, -0.03, z - 0.01, head - 0.075 * i - 0.004, 0.03, 0x9a9a92, { name: "rolldoor" });
      b.lbox(wf, "stone", a, -0.05, WT / 2, z, FLOOR / 2, WT / 2 + 0.45, 0x6a6a64, { solid: true, name: "step" });
      const x = [fx(wf, a, WT / 2), fx(wf, z, WT / 2 + 0.45)], zz = [fz(wf, a, WT / 2), fz(wf, z, WT / 2 + 0.45)];
      b.out.walks.push({ x0: Math.min(...x), z0: Math.min(...zz), x1: Math.max(...x), z1: Math.max(...zz), y: f.y + FLOOR / 2, wood: false });
    } else {
      b.out.doors.push({ id: lotKey + ":" + d.kind, lot: lotKey, hx: fx(f, a, d.c), hz: fz(f, a, d.c), y: f.y + FLOOR, ax: f.xx, az: f.xz, ix: -f.zx * out, iz: -f.zz * out, w: d.w, to53: h.type === "door53" && d.kind === "front" });
    }
  }

  b.next(); b.layer = "shell"; b.indoor = 0;
  const top = FLOOR + P.storeys * STOREY, along = P.W >= P.D;
  const L = along ? P.W : P.D, Sp = along ? P.D : P.W, pitch = P.pitch, over = 0.45;
  const RP = (s: number, t: number, y: number): V3 => (along ? W3(s, y, t) : W3(t, y, s));
  const RN = (s: number, t: number, y: number): V3 => { const v = along ? N(s, t) : N(t, s); return [v[0], y, v[2]]; };
  const yAt = (t: number) => top + 0.06 + pitch * Math.min(t, Sp - t);
  const slab = (pts: V3[], n: V3, color: number) => {
    const low = pts.map((p): V3 => [p[0], p[1] - 0.1, p[2]]);
    b.quad("roof", pts[0], pts[1], pts[2], pts[3], n, color);
    b.quad("wood", low[0], low[1], low[2], low[3], [-n[0], -n[1], -n[2]], 0x8a887c);
    const c = [0, 1, 2].map((i) => (pts[0][i] + pts[1][i] + pts[2][i] + pts[3][i]) / 4);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, m = [(pts[i][0] + pts[j][0]) / 2 - c[0], (pts[i][2] + pts[j][2]) / 2 - c[2]];
      b.quad("wood", pts[i], pts[j], low[j], low[i], [m[0], 0, m[1]], trim);
    }
  };
  for (const s of [-1, 1]) {
    const eave = s < 0 ? -over : Sp + over;
    slab([RP(-0.35, eave, yAt(eave)), RP(L + 0.35, eave, yAt(eave)), RP(L + 0.35, Sp / 2, yAt(Sp / 2)), RP(-0.35, Sp / 2, yAt(Sp / 2))], RN(0, s * pitch, 1), h.roof);
    const gy = yAt(eave) - 0.16;
    const t0 = s < 0 ? eave - 0.1 : eave, t1 = s < 0 ? eave : eave + 0.1;
    const gb = (m: string, s0: number, y0: number, ta: number, s1: number, y1: number, tb: number) => (along ? b.lbox(f, m, s0, y0, ta, s1, y1, tb, 0x6a6e70, { name: "gutter" }) : b.lbox(f, m, ta, y0, s0, tb, y1, s1, 0x6a6e70, { name: "gutter" }));
    gb("metal", -0.35, gy, t0, L + 0.35, gy + 0.09, t1);
    const wt = s < 0 ? -WT / 2 - 0.085 : Sp + WT / 2 + 0.015;
    gb("metal", 0.12, -0.02, wt, 0.19, gy - 0.02, wt + 0.07);
    gb("metal", 0.121, gy - 0.02, Math.min(wt, t0), 0.189, gy + 0.001, Math.max(wt + 0.07, t1));
  }
  for (const s of [0, L]) {
    const o = s === 0 ? -WT / 2 : L + WT / 2;
    b.tri(outerM, RP(o, 0, top), RP(o, Sp, top), RP(o, Sp / 2, top + (pitch * Sp) / 2 - 0.02), RN(s === 0 ? -1 : 1, 0, 0), h.wall);
    const g0 = RP(o - 0.001, 0, top), g1 = RP(o + 0.001, Sp, top + (pitch * Sp) / 2);
    b.out.audit.push({ x0: Math.min(g0[0], g1[0]), y0: g0[1], z0: Math.min(g0[2], g1[2]), x1: Math.max(g0[0], g1[0]), y1: g1[1], z1: Math.max(g0[2], g1[2]), obj: b.obj, kind: "struct", name: "gable", group: b.group });
    if (pitch * Sp / 2 > 1.5) {
      const t = Sp / 2, y = top + 0.35, q = s === 0 ? -1 : 1, u0 = Math.min(o, o + q * 0.04), u1 = Math.max(o, o + q * 0.04);
      const ab = (m: string, a: number, y0: number, t0: number, c: number, y1: number, t1: number, col: number) => (along ? b.lbox(f, m, a, y0, t0, c, y1, t1, col, { name: "attic window" }) : b.lbox(f, m, t0, y0, a, t1, y1, c, col, { name: "attic window" }));
      ab("wood", u0, y, t - 0.42, u1, y + 0.75, t - 0.34, trim); ab("wood", u0, y, t + 0.34, u1, y + 0.75, t + 0.42, trim);
      ab("wood", u0, y - 0.06, t - 0.46, u1, y, t + 0.46, trim); ab("wood", u0, y + 0.75, t - 0.46, u1, y + 0.81, t + 0.46, trim);
      ab("screen", s === 0 ? o - 0.012 : o + 0.006, y + 0.006, t - 0.334, s === 0 ? o - 0.006 : o + 0.012, y + 0.743, t + 0.34, 0x0a1014);
      ab("wood", u0, y, t - 0.02, u1, y + 0.75, t + 0.02, trim);
    }
  }
  if (P.gable && along) {
    const gw = Math.min(3.6, P.W * 0.42), gc = P.doors.find((d) => d.kind === "front")!.at < P.W / 2 ? P.W - gw / 2 - 0.5 : gw / 2 + 0.5;
    const k = 0.85, yr = top + (gw / 2) * k + 0.05, back = Math.min(P.D / 2, (yr - top) / pitch), ue = gw / 2 + 0.3, ye = top + 0.05 - 0.3 * k;
    for (const s of [-1, 1]) slab([W3(gc + s * ue, ye, -0.42), W3(gc, yr, -0.42), W3(gc, yr, back), W3(gc + s * ue, ye + 0.012, -0.05)], [N(s * k, 0)[0], 1, N(s * k, 0)[2]], h.roof);
    b.tri(outerM, W3(gc - gw / 2, top - 0.02, -WT / 2 - 0.03), W3(gc + gw / 2, top - 0.02, -WT / 2 - 0.03), W3(gc, yr - 0.08, -WT / 2 - 0.03), N(0, -1), h.wall);
    const y = top + 0.18, gf = sub(f, 0, -WT / 2 - 0.03, 1, 0, 0, -1);
    const gx = [fx(f, gc - gw / 2, -WT / 2 - 0.03), fx(f, gc + gw / 2, -WT / 2)], gz = [fz(f, gc - gw / 2, -WT / 2 - 0.03), fz(f, gc + gw / 2, -WT / 2)];
    b.out.audit.push({ x0: Math.min(...gx), y0: f.y + top - 0.02, z0: Math.min(...gz), x1: Math.max(...gx), y1: f.y + yr, z1: Math.max(...gz), obj: b.obj, kind: "struct", name: "gable", group: b.group });
    b.lbox(gf, "screen", gc - 0.394, y + 0.006, 0.006, gc + 0.394, y + 0.693, 0.012, 0x0a1014, { name: "gable window" });
    for (const [p, q, y0, y1] of [[-0.48, -0.4, 0, 0.7], [0.4, 0.48, 0, 0.7], [-0.52, 0.52, -0.07, 0], [-0.52, 0.52, 0.7, 0.77], [-0.02, 0.02, 0, 0.7]]) b.lbox(gf, "wood", gc + p, y + y0, 0, gc + q, y + y1, 0.04, trim, { name: "gable window" });
  }
  if (rnd.chance(0.65)) {
    const s = L * 0.74, t = Sp * 0.62, hy = yAt(Sp / 2) + 0.55;
    const x = RP(s, t, 0);
    b.box("brick", x[0] - 0.28, f.y + top, x[2] - 0.28, x[0] + 0.28, f.y + hy, x[2] + 0.28, 0x8a4a38, { name: "chimney" });
    b.box("stone", x[0] - 0.34, f.y + hy, x[2] - 0.34, x[0] + 0.34, f.y + hy + 0.09, x[2] + 0.34, 0x77746c, { name: "chimney" });
    b.cyl("brick", "y", x[0], f.y + hy + 0.22, x[2], 0.11, 0.26, 0x7a3a2a);
  }

  const door = P.doors.find((d) => d.kind === "front")!;
  b.next();
  const walkRect = (u0: number, v0: number, u1: number, v1: number, y: number, wood: boolean) => {
    const x = [fx(f, u0, v0), fx(f, u1, v1)], z = [fz(f, u0, v0), fz(f, u1, v1)];
    b.out.walks.push({ x0: Math.min(...x), z0: Math.min(...z), x1: Math.max(...x), z1: Math.max(...z), y: f.y + y, wood });
  };
  const step = (u0: number, v0: number, u1: number, v1: number) => { b.lbox(f, "stone", u0, -0.05, v0, u1, FLOOR / 2, v1, 0x7a7a72, { solid: true, name: "step" }); walkRect(u0, v0, u1, v1, FLOOR / 2, false); };
  if (P.porch) {
    const gd = P.doors.find((d) => d.kind === "garage");
    const pu0 = Math.max(0, door.at - 2.1, gd && gd.at < door.at ? gd.at + gd.w / 2 + 0.16 : 0), pu1 = Math.min(P.W, door.at + 2.1), pv = -1.9;
    b.lbox(f, "floor", pu0, -0.05, pv, pu1, FLOOR, -WT / 2, 0x6a5844, { solid: true, name: "porch" });
    walkRect(pu0, pv, pu1, -WT / 2 + 0.01, FLOOR, true);
    step(door.at - 0.7, pv - 0.32, door.at + 0.7, pv);
    const under = (v: number) => 2.42 + (0.24 * (v + 2.15)) / (2.15 - WT / 2);
    slab([W3(pu0 - 0.15, under(-2.15) + 0.1, -2.15), W3(pu1 + 0.15, under(-2.15) + 0.1, -2.15), W3(pu1 + 0.15, under(-WT / 2) + 0.1, -WT / 2), W3(pu0 - 0.15, under(-WT / 2) + 0.1, -WT / 2)], [N(0, -0.1)[0], 1, N(0, -0.1)[2]], h.roof);
    const posts = [pu0 + 0.03, door.at - 0.85, door.at + 0.75, pu1 - 0.13].filter((u, i) => i === 0 || i === 3 || (u > pu0 + 0.3 && u < pu1 - 0.4));
    for (const u of posts) {
      b.lbox(f, "wood", u, FLOOR + 0.14, pv + 0.06, u + 0.1, under(pv + 0.11) + 0.005, pv + 0.16, trim, { solid: true, name: "post" });
      b.lbox(f, "wood", u - 0.02, FLOOR, pv + 0.04, u + 0.12, FLOOR + 0.14, pv + 0.18, trim, { name: "post base" });
    }
    for (const [u0, u1] of [[pu0 + 0.13, door.at - 0.85], [door.at + 0.85, pu1 - 0.13]]) {
      if (u1 - u0 < 0.3) continue;
      b.lbox(f, "wood", u0, FLOOR + 0.86, pv + 0.08, u1, FLOOR + 0.93, pv + 0.15, trim, { solid: true, name: "rail" });
      for (let u = u0 + 0.08; u < u1 - 0.05; u += 0.18) b.lbox(f, "wood", u, FLOOR, pv + 0.1, u + 0.035, FLOOR + 0.86, pv + 0.13, trim, { name: "rail" });
    }
    b.lbox(f, "fabric", door.at - 0.45, FLOOR, -0.7, door.at + 0.45, FLOOR + 0.012, -0.2, h.type === "door53" ? 0x6a2a22 : 0x4a3c28, { kind: "decal", name: "mat" });
  } else step(door.at - 0.65, -0.68, door.at + 0.65, -WT / 2);
}

function furnishHouse(b: Builder, h: House, lotKey: string) {
  const P = h.plan, int = "int:" + lotKey, spots: Spot[] = [];
  b.layer = int; b.indoor = 1; b.group = "h:" + lotKey;
  const local = (r: Furn["rect"]) => { const x = [fx(h.frame, r[0], r[1]), fx(h.frame, r[2], r[3])], z = [fz(h.frame, r[0], r[1]), fz(h.frame, r[2], r[3])]; return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)]; };
  const rnd = new RNG(h.seed ^ 0x99);
  for (const it of h.furn) {
    const y = h.frame.y + FLOOR + it.f * STOREY, r = local(it.rect);
    if (h.type === "empty") {
      b.quad("floor", [r[0], y + 0.006, r[1]], [r[2], y + 0.006, r[1]], [r[2], y + 0.006, r[3]], [r[0], y + 0.006, r[3]], [0, 1, 0], 0xc0a070);
      continue;
    }
    spots.push(...b.prop(it.prop, it.frame, it.seed, true, P.rooms[it.room].k));
    if (it.prop === "coffee" || it.prop.startsWith("dining")) {
      const c = rnd.pick([0x6a3a32, 0x32485a, 0x5a5238]);
      for (const [g, lift, col] of [[0.34, 0.007, c], [0.2, 0.012, c + 0x161616]] as const)
        b.quad("fabric", [r[0] - g, y + lift, r[1] - g], [r[2] + g, y + lift, r[1] - g], [r[2] + g, y + lift, r[3] + g], [r[0] - g, y + lift, r[3] + g], [0, 1, 0], col);
    }
    const [pu, pv] = toLocal(h.frame, fx(it.frame, PROPS[it.prop].w / 2, -0.02), fz(it.frame, PROPS[it.prop].w / 2, -0.02));
    const opening = [...h.windows, ...P.doors].some((o) => o.f === it.f && Math.abs((o.axis === "u" ? pu : pv) - o.c) < 0.2 && Math.abs((o.axis === "u" ? pv : pu) - o.at) < o.w / 2 + 0.6);
    if (!opening && (it.prop === "sofa" || it.prop.startsWith("bed") || it.prop === "hallTable")) {
      const d = PROPS[it.prop];
      b.next();
      const x0 = d.w / 2 - 0.42, x1 = d.w / 2 + 0.42;
      b.lbox(it.frame, "wood", x0, 1.38, -0.02, x1, 1.9, -0.001, 0x4a3420, { name: "picture" });
      b.lbox(it.frame, "paint", x0 + 0.05, 1.43, -0.001, x1 - 0.05, 1.85, 0.006, rnd.pick([0x6a7a80, 0x8a7a5a, 0x50684a]), { name: "picture" });
      b.lbox(it.frame, "paint", x0 + 0.2, 1.43, 0.006, x0 + 0.46, 1.62, 0.013, 0x34402c, { name: "picture" });
    }
    if (it.prop === "bathtub") b.out.tubs.push({ x: (r[0] + r[2]) / 2, y: y + 0.4, z: (r[1] + r[3]) / 2, from: lotKey });
  }
  return spots;
}

function addItems(b: Builder, all: Spot[], lot: Lot, world: World, from: number) {
  if (lot.type === "empty" || !all.length) return;
  const g = new Grid(), h = lot.house!;
  g.add("h", b.out.solids.slice(from), []);
  const floors = new Map<number, [number, number, number][]>();
  const standing = (ri: number) => {
    let out = floors.get(ri);
    if (out) return out;
    const r = h.plan.rooms[ri], fy = h.frame.y + FLOOR + r.f * STOREY, G = 0.14;
    const seen = new Set<string>(), stack: [number, number][] = [];
    out = [];
    const push = (u: number, v: number) => {
      if (u <= r.u0 || u >= r.u1 || v <= r.v0 || v >= r.v1) return;
      const key = Math.round(u / G) + "," + Math.round(v / G);
      if (seen.has(key) || g.blocked(fx(h.frame, u, v), fy, fz(h.frame, u, v), 1.75, 0.31)) return;
      seen.add(key); stack.push([u, v]);
    };
    for (const d of h.plan.doors) if (d.f === r.f && d.kind !== "garage") for (const k of [-0.45, 0.45]) push(d.axis === "u" ? d.c + k : d.at, d.axis === "u" ? d.at : d.c + k);
    while (stack.length) {
      const [u, v] = stack.pop()!;
      out.push([fx(h.frame, u, v), fy, fz(h.frame, u, v)]);
      push(u + G, v); push(u - G, v); push(u, v + G); push(u, v - G);
    }
    floors.set(ri, out);
    return out;
  };
  const spots = all.filter((s) => {
    const [u, v] = toLocal(h.frame, s.x, s.z), fl = Math.floor((s.y - h.frame.y - FLOOR + 0.05) / STOREY);
    const ri = h.plan.rooms.findIndex((q) => q.f === fl && u > q.u0 && u < q.u1 && v > q.v0 && v < q.v1);
    return ri >= 0 && standing(ri).some(([x, y, z]) => Math.hypot(x - s.x, z - s.z) < 1.4 && g.sight(x, y + 1.6, z, s.x, s.y + 0.08, s.z, true));
  });
  const rnd = new RNG(hash32(world.seed, lot.i, lot.k, lot.side, lot.axis === "ns" ? 95 : 96));
  const kindFor = (from: string): Item["kind"] => from === "bath" ? "bandage" : from === "kitchen" || from === "dining" ? (rnd.chance(0.55) ? "food" : "almond") : from === "garage" || from === "study" ? "battery" : rnd.chance(0.6) ? "battery" : "almond";
  const arrival = lot.i === 0 && lot.k === 1;
  let want = arrival ? 3 : rnd.chance(0.25) ? 0 : rnd.int(1, lot.type === "family" ? 3 : 2);
  const list = spots.slice();
  for (let n = 0; want > 0 && list.length; n++, want--) {
    const s = list.splice(rnd.int(0, list.length - 1), 1)[0];
    b.out.items.push({ id: `${lot.key}:${n}`, kind: arrival && n === 0 ? "battery" : kindFor(s.from), x: s.x, y: s.y, z: s.z });
  }
}

export const crown = (s: number) => 0.05 * (1 - Math.min(1, (s / 3.15) ** 2));
function playTunnel(b: Builder, f: Frame) {
  b.next();
  const L = 3.4, MID = 0.8, COL = [0x6e2e26, 0x7a6228, 0x2c4a62];
  const P = (x: number, z: number, y: number): V3 => [fx(f, x, z), f.y + y, fz(f, x, z)];
  const N = (x: number, z: number, y: number): V3 => [f.xx * x + f.zx * z, y, f.xz * x + f.zz * z];
  const arch = (half: number, top: number): [number, number][] => [[MID - half, -0.03], ...Array.from({ length: 13 }, (_, i): [number, number] => { const a = Math.PI - (i / 12) * Math.PI; return [MID + Math.cos(a) * half, 0.54 + Math.sin(a) * (top - 0.54)]; }), [MID + half, -0.03]];
  const skin = (x0: number, x1: number, half: number, top: number, col: number, face: number) => {
    const p = arch(half, top);
    for (let i = 0; i < p.length - 1; i++) {
      const [z0, y0] = p[i], [z1, y1] = p[i + 1];
      b.quad("paint", P(x0, z0, y0), P(x1, z0, y0), P(x1, z1, y1), P(x0, z1, y1), N(0, -(y1 - y0) * face, (z1 - z0) * face), col);
    }
  };
  const lip = (x: number, h0: number, t0: number, h1: number, t1: number, col: number, face: number) => {
    const p = arch(h0, t0), q = arch(h1, t1);
    for (let i = 0; i < p.length - 1; i++) b.quad("paint", P(x, p[i][0], p[i][1]), P(x, p[i + 1][0], p[i + 1][1]), P(x, q[i + 1][0], q[i + 1][1]), P(x, q[i][0], q[i][1]), N(face, 0, 0), col);
  };
  for (let k = 0; k < 5; k++) {
    const x0 = (L * k) / 5, x1 = (L * (k + 1)) / 5;
    skin(x0, x1, 0.8, 1.34, COL[k % 3], 1); skin(x0, x1, 0.68, 1.22, 0x2a201c, -1);
  }
  for (let k = 0; k <= 5; k++) {
    const x = Math.min(L - 0.04, Math.max(0.04, (L * k) / 5)), c = 0x3a3c3a;
    skin(x - 0.04, x + 0.04, 0.84, 1.38, c, 1); lip(x - 0.04, 0.8, 1.34, 0.84, 1.38, c, -1); lip(x + 0.04, 0.8, 1.34, 0.84, 1.38, c, 1);
  }
  lip(0, 0.68, 1.22, 0.84, 1.38, 0x3a3c3a, -1);
  for (const [x, face] of [[L - 0.1, -1], [L, 1]]) {
    const p = arch(face > 0 ? 0.8 : 0.68, face > 0 ? 1.34 : 1.22);
    for (let i = 0; i < p.length - 1; i++) b.tri("paint", P(x, MID, 0.5), P(x, p[i][0], p[i][1]), P(x, p[i + 1][0], p[i + 1][1]), N(face, 0, 0), 0x2c4a62);
    b.tri("paint", P(x, MID, 0.5), P(x, p[0][0], -0.03), P(x, p[p.length - 1][0], -0.03), N(face, 0, 0), 0x2c4a62);
  }
  b.quad("paint", P(0, 0.12, 0.06), P(L, 0.12, 0.06), P(L, 1.48, 0.06), P(0, 1.48, 0.06), [0, 1, 0], 0x302420);
  for (const x of [1.02, 2.38]) for (const [z, face] of [[-0.006, -1], [1.606, 1], [0.124, 1], [1.476, -1]]) {
    const ring = (r: number, i: number, out: number) => { const a = (i / 18) * 6.2832; return P(x + Math.cos(a) * r, z + out * face, 0.56 + Math.sin(a) * r); };
    for (let i = 0; i < 18; i++) {
      b.tri("glow", P(x, z, 0.56), ring(0.19, i, 0), ring(0.19, i + 1, 0), N(0, face, 0), 0x8a7c50);
      b.quad("metal", ring(0.19, i, 0.008), ring(0.19, i + 1, 0.008), ring(0.25, i + 1, 0.008), ring(0.25, i, 0.008), N(0, face, 0), 0x70746e);
    }
  }
  for (const [x0, y0, z0, x1, y1, z1] of [[0, 0, 0, L, 1.22, 0.12], [0, 0, 1.48, L, 1.22, 1.6], [0, 1.22, 0, L, 1.34, 1.6], [L, 0, 0, L + 0.12, 1.34, 1.6]]) {
    const xs = [fx(f, x0, z0), fx(f, x1, z1)], zs = [fz(f, x0, z0), fz(f, x1, z1)];
    b.out.solids.push({ x0: Math.min(...xs), y0: f.y + y0, z0: Math.min(...zs), x1: Math.max(...xs), y1: f.y + y1, z1: Math.max(...zs) });
  }
  b.out.tube = { frame: f };
}

function buildRoads(b: Builder, w: World, c: ChunkData) {
  const x0 = c.cx * CH, z0 = c.cz * CH;
  const STEP = 0.75, COL = 12;
  b.layer = "shell"; b.indoor = 0; b.next(); b.group = "road";
  const asphalt = (a: V3, bb: V3, cc: V3, d: V3, wear: number) => b.quad("asphalt", a, bb, cc, d, [0, 1, 0], wear);
  for (let i = Math.floor((x0 - 20) / S); i <= Math.ceil((x0 + CH + 20) / S); i++) {
    for (let n = 0; n < CH / STEP; n++) {
      const za = z0 + n * STEP, zb = za + STEP, zm = za + STEP / 2, xm = w.X(i, zm);
      if (xm < x0 || xm >= x0 + CH) continue;
      const xa = w.X(i, za), xb = w.X(i, zb);
      const P = (s: number, z: number, x: number, y: number): V3 => [x + s, y, z];
      for (let q = 0; q < COL; q++) {
        const s0 = -3.15 + (q * 6.3) / COL, s1 = s0 + 6.3 / COL;
        const Y = (s: number) => 0.006 + crown(s);
        asphalt(P(s0, za, xa, Y(s0)), P(s1, za, xa, Y(s1)), P(s1, zb, xb, Y(s1)), P(s0, zb, xb, Y(s0)), Math.abs(Math.abs(s0 + 0.26) - 1.3) < 0.6 ? 0xb8b8b8 : 0xbebebe);
      }
      for (const sg of [-1, 1]) {
        const j = Math.round((zm - 112) / T), seg = sg > 0 ? i : i - 1;
        if ((w.segment(seg, j) || (sg > 0 && w.cul(i, j))) && Math.abs(zm - w.Z(j, xm)) < 3.4) continue;
        const strip = (m: string, a: number, bb: number, y: number, col: number) => b.quad(m, P(sg * a, za, xa, y), P(sg * bb, za, xa, y), P(sg * bb, zb, xb, y), P(sg * a, zb, xb, y), [0, 1, 0], col);
        const riser = (s: number, y0: number, y1: number, face: number, col: number) => b.quad("stone", P(sg * s, za, xa, y0), P(sg * s, zb, xb, y0), P(sg * s, zb, xb, y1), P(sg * s, za, xa, y1), [face * sg, 0, 0], col);
        const gy = Math.floor(zm / 16) * 16 + 8, drain = Math.abs(zm - gy) < 0.4;
        strip(drain ? "screen" : "gutter", 3.15, 3.4, 0.004, drain ? 0x020303 : 0x9a9a96);
        if (drain) for (let k = 0; k < 4; k++) { const z = za + 0.06 + k * 0.18; b.quad("metal", [xm + sg * 3.16, 0.012, z], [xm + sg * 3.39, 0.012, z], [xm + sg * 3.39, 0.012, z + 0.06], [xm + sg * 3.16, 0.012, z + 0.06], [0, 1, 0], 0x5a5e5c); }
        riser(3.4, 0.004, 0.105, -1, 0x8a8a84);
        strip("stone", 3.4, 3.55, 0.105, 0x9a9a92);
        const flag = Math.floor(zm / 1.5);
        strip("stone", 3.55, 4.5, 0.09, zm - flag * 1.5 < STEP * 0.6 ? 0x6e706a : [0x8c8e86, 0x80827c, 0x86867e][hash32(flag, i, sg) % 3]);
        riser(3.55, 0.09, 0.105, 1, 0x7a7a74);
        riser(4.5, -0.04, 0.09, 1, 0x60605a);
      }
    }
  }
  for (let j = Math.floor((z0 - 130) / T); j <= Math.ceil((z0 + CH) / T); j++) {
    for (let i = Math.floor((x0 - S) / S); i <= Math.ceil((x0 + CH) / S); i++) {
      const seg = w.segment(i, j), cul = w.cul(i, j);
      if (!seg && !cul) continue;
      const cz = w.Z(j, i * S);
      const zc = (x: number) => (seg ? w.Z(j, x) : cz);
      const start = (z: number) => w.X(i, z) + 3.15;
      const end = (z: number) => (seg ? w.X(i + 1, z) - 3.15 : w.X(i, cz) + w.culLen);
      const lo = start(zc(i * S)), hi = end(zc((i + 1) * S));
      const count = Math.ceil((hi - lo) / STEP);
      for (let n = 0; n < count; n++) {
        const t0 = n / count, t1 = (n + 1) / count;
        const xm = lo + (hi - lo) * (t0 + t1) / 2, zm = zc(xm);
        if (zm < z0 || zm >= z0 + CH || xm < x0 || xm >= x0 + CH) continue;
        const P = (t: number, s: number, y: number): V3 => { const gx = lo + (hi - lo) * t, z = zc(gx) + s; const a = start(z), e = end(z); return [a + (e - a) * t, y, z]; };
        for (let q = 0; q < 8; q++) {
          const s0 = -3.15 + (q * 6.3) / 8, s1 = s0 + 6.3 / 8;
          asphalt(P(t0, s0, -0.006 + crown(s0)), P(t1, s0, -0.006 + crown(s0)), P(t1, s1, -0.006 + crown(s1)), P(t0, s1, -0.006 + crown(s1)), 0xc4c4c4);
        }
        if (xm < w.X(i, zm) + 4.55 || (seg && xm > w.X(i + 1, zm) - 4.55)) continue;
        for (const sg of [-1, 1]) {
          const strip = (m: string, a: number, bb: number, y: number, col: number) => b.quad(m, P(t0, sg * a, y), P(t1, sg * a, y), P(t1, sg * bb, y), P(t0, sg * bb, y), [0, 1, 0], col);
          const riser = (s: number, y0: number, y1: number, face: number, col: number) => b.quad("stone", P(t0, sg * s, y0), P(t1, sg * s, y0), P(t1, sg * s, y1), P(t0, sg * s, y1), [0, 0, face * sg], col);
          strip("gutter", 3.15, 3.4, -0.008, 0x9a9a96);
          riser(3.4, -0.008, 0.102, -1, 0x8a8a84); strip("stone", 3.4, 3.55, 0.102, 0x9a9a92); strip("stone", 3.55, 4.5, 0.087, n % 2 ? 0x84867e : 0x8a8a82); riser(3.55, 0.087, 0.102, 1, 0x7a7a74); riser(4.5, -0.04, 0.087, 1, 0x60605a);
        }
      }
      if (cul) {
        const ex = w.X(i, cz) + w.culLen, r = w.culRadius;
        if (ex >= x0 && ex < x0 + CH && cz >= z0 && cz < z0 + CH) {
          const a0 = Math.asin(3.15 / r);
          for (let k = 0; k < 28; k++) {
            const a = -Math.PI + a0 + ((2 * Math.PI - 2 * a0) * k) / 28, c2 = a + (2 * Math.PI - 2 * a0) / 28;
            const P = (ang: number, rad: number, y: number): V3 => [ex + Math.cos(ang) * rad + Math.sqrt(r * r - 9.9225) * 0.999, y, cz + Math.sin(ang) * rad];
            const centre: V3 = [ex + Math.sqrt(r * r - 9.9225), 0.02, cz];
            b.tri("asphalt", centre, P(a, r, -0.006), P(c2, r, -0.006), [0, 1, 0], 0xc4c4c4);
            b.quad("stone", P(a, r, -0.006), P(c2, r, -0.006), P(c2, r, 0.1), P(a, r, 0.1), [-Math.cos(a), 0, -Math.sin(a)], 0x84847e);
            b.quad("stone", P(a, r, 0.1), P(c2, r, 0.1), P(c2, r + 0.8, 0.1), P(a, r + 0.8, 0.1), [0, 1, 0], 0x86867e);
          }
          b.tri("asphalt", [ex + Math.sqrt(r * r - 9.9225), 0.02, cz], [ex, -0.006, cz - 3.15], [ex, -0.006, cz + 3.15], [0, 1, 0], 0xc4c4c4);
        }
      }
    }
  }
  for (const p of c.puddles) {
    const j = Math.round((p.z - 112) / T);
    if (Math.abs(p.z - w.Z(j, p.x)) < 5) continue;
    const col = p.thin ? 0x343c50 : 0x101416, K = 10, E = 1.3;
    const at = (u: number, v: number): V3 => {
      const x = p.x + u * p.rx, z = p.z + v * p.rz, s = x - w.X(Math.round(x / S), z);
      return [x, 0.0095 + crown(Math.min(3.15, Math.abs(s))), z];
    };
    for (let i = 0; i < K; i++) for (let k = 0; k < K; k++) {
      const u0 = -E + (2 * E * i) / K, u1 = -E + (2 * E * (i + 1)) / K, v0 = -E + (2 * E * k) / K, v1 = -E + (2 * E * (k + 1)) / K;
      b.quad("water", at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), [0, 1, 0], col, b.layer, 0, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    }
  }
}

function buildGround(b: Builder, w: World, c: ChunkData) {
  const x0 = c.cx * CH, z0 = c.cz * CH;
  let hilly = false;
  for (let i = 0; i <= 8 && !hilly; i++) for (let j = 0; j <= 8; j++) if (w.height(x0 + i * 6, z0 + j * 6) > 0) { hilly = true; break; }
  const G = hilly ? 1 : 3, n = CH / G;
  b.layer = "shell"; b.indoor = 0; b.group = "ground";
  const Y = (x: number, z: number) => (hilly ? w.height(x, z) : 0) - 0.03;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = x0 + i * G, z = z0 + j * G;
    const tint = [0x8a9a78, 0x7a8a68, 0x93a07c, 0x808a6a][hash32(w.seed, Math.floor(x / 7), Math.floor(z / 7)) % 4];
    const h = Y(x + G / 2, z + G / 2);
    b.quad("grass", [x, Y(x, z), z], [x + G, Y(x + G, z), z], [x + G, Y(x + G, z + G), z + G], [x, Y(x, z + G), z + G], [-(Y(x + G, z) - Y(x, z)) / G, 1, -(Y(x, z + G) - Y(x, z)) / G], h > 0.1 ? 0x80906c : tint);
  }
  b.out.audit.push({ x0, y0: -1, z0, x1: x0 + CH, y1: 0, z1: z0 + CH, obj: -1, kind: "ground", name: "earth", group: "" });
}

function buildScatter(b: Builder, w: World, c: ChunkData) {
  const x0 = c.cx * CH, z0 = c.cz * CH, rnd = new RNG(hash32(w.seed, c.cx, c.cz, 97));
  b.layer = "detail"; b.indoor = 0;
  const card = (m: string, x: number, y: number, z: number, r: number, a: number, col: number, tilt = 0) => {
    const dx = Math.cos(a) * r, dz = Math.sin(a) * r;
    b.quad(m, [x - dx, y, z - dz], [x + dz, y + tilt, z - dx], [x + dx, y + tilt * 0.5, z + dz], [x - dz, y, z + dx], [0, 1, 0], col, "detail", 0, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  };
  const tuft = (x: number, z: number, h: number, wdt: number, col: number, m = "tuft") => {
    const y = w.height(x, z) - 0.04, a = rnd.range(0, 3.14);
    for (const q of [a, a + 1.57]) {
      const dx = (Math.cos(q) * wdt) / 2, dz = (Math.sin(q) * wdt) / 2;
      b.quad(m, [x - dx, y, z - dz], [x + dx, y, z + dz], [x + dx, y + h, z + dz], [x - dx, y + h, z - dz], [0, 1, 0], col, "detail", 0, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
  };
  const LEAF = [0x8a5a20, 0x74481a, 0x9a7428, 0x5a3c1c, 0x6a5a20];
  for (let i = Math.floor((x0 - 8) / S); i <= Math.ceil((x0 + CH + 8) / S); i++) {
    for (let n = 0; n < 620; n++) {
      const z = z0 + rnd.next() * CH, drift = Math.sin(z * 0.23 + i) * Math.sin(z * 0.071), k = rnd.next();
      if (drift < -0.25 && k > 0.2) continue;
      const sg = rnd.chance(0.5) ? -1 : 1;
      const s = k < 0.45 ? sg * rnd.range(2.6, 3.38) : k < 0.62 ? sg * rnd.range(3.57, 4.5) : k < 0.9 ? sg * (4.55 + rnd.next() ** 2 * 2.6) : rnd.range(-3, 3);
      const x = w.X(i, z) + s;
      if (x < x0 || x >= x0 + CH) continue;
      const a = Math.abs(s), y = a < 3.15 ? 0.008 + crown(s) : a < 3.4 ? 0.008 : a < 3.55 ? 0.109 : a < 4.5 ? 0.094 : -0.022;
      card("litter", x, y + rnd.range(0, 0.006), z, rnd.range(0.045, 0.095), rnd.range(0, 6.3), rnd.pick(LEAF), rnd.range(0, 0.018));
    }
  }
  for (const t of c.trees) if (t.kind === 1) for (let n = 0; n < 90; n++) {
    const a = rnd.range(0, 6.3), r = Math.sqrt(rnd.next()) * 3.4, x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r;
    if (w.roadDist(x, z) < 4.6) continue;
    card("litter", x, w.height(x, z) - 0.02 + rnd.range(0, 0.008), z, rnd.range(0.05, 0.09), a * 7, rnd.pick(LEAF), 0.012);
  }
  for (let n = 0; n < 750; n++) {
    const x = x0 + rnd.next() * CH, z = z0 + rnd.next() * CH;
    const d = w.roadDist(x, z);
    if (d < 4.75) continue;
    if (c.paths.some((p) => x > p.x0 - 0.2 && x < p.x1 + 0.2 && z > p.z0 - 0.2 && z < p.z1 + 0.2) || inHouse(c, w, x, z)) continue;
    tuft(x, z, rnd.range(0.08, d > 20 ? 0.45 : 0.2), rnd.range(0.2, 0.5), rnd.pick([0x56703a, 0x66763c, 0x48602e, 0x7a7444]));
  }
  const e = w.exits.find((q) => q.to === 10)!;
  const xa = e.x - 15;
  if (x0 + CH > xa && x0 < xa + 46 && z0 + CH > e.z - 17 && z0 < e.z + 17)
    for (let x = xa; x < xa + 46; x += 0.85) for (let z = e.z - 16; z < e.z + 16; z += 0.85) {
      const px = x + rnd.range(-0.3, 0.3), pz = z + rnd.range(-0.3, 0.3);
      if (px < x0 || px >= x0 + CH || pz < z0 || pz >= z0 + CH || (px < xa + 7 && Math.abs(pz - e.z) < 1.3)) continue;
      tuft(px, pz, rnd.range(1.3, 2.2) * Math.min(1, 0.5 + (px - xa) / 14), 0.9, rnd.pick([0x8a8450, 0x74703e, 0x9a8c58]), "crop");
    }
}
export const BOUGH = { x: bend(9) + 2.3, y: 4.05, z: 9.6, r: 1.5 };
function buildBough(b: Builder, c: ChunkData) {
  if (Math.floor(BOUGH.x / CH) !== c.cx || Math.floor(BOUGH.z / CH) !== c.cz) return;
  const rnd = new RNG(515);
  b.layer = "shell"; b.indoor = 0; b.next(); b.group = "tree";
  const from: V3 = [bend(9) + 6, 2.55, 9], to: V3 = [BOUGH.x - 0.3, BOUGH.y + 0.05, BOUGH.z];
  const end = (p: V3, r: number): V3[] => [[p[0], p[1] - r, p[2] - r], [p[0], p[1] + r, p[2] - r], [p[0], p[1] + r, p[2] + r], [p[0], p[1] - r, p[2] + r]];
  const thick = end(from, 0.11), thin = end(to, 0.025), side: V3[] = [[0, 0, -1], [0, 1, 0], [0, 0, 1], [0, -1, 0]];
  for (let k = 0; k < 4; k++) b.quad("bark", thick[k], thick[(k + 1) % 4], thin[(k + 1) % 4], thin[k], side[k], 0x2a2018);
  for (let n = 0; n < 520; n++) {
    const along = n < 340 ? 0 : rnd.next();
    const x = BOUGH.x + (from[0] - 0.6 - BOUGH.x) * along + rnd.range(-1.1, 1.1), y = BOUGH.y + (3.6 - BOUGH.y) * along + rnd.range(-0.35, 0.45), z = BOUGH.z + (from[2] - BOUGH.z) * along + rnd.range(-1.0, 1.0), r = rnd.range(0.07, 0.13), a = rnd.range(0, 6.3), t = rnd.range(-0.09, 0.09);
    const dx = Math.cos(a) * r, dz = Math.sin(a) * r;
    b.quad("litter", [x - dx, y - t, z - dz], [x + dz, y + t, z - dx], [x + dx, y + t, z + dz], [x - dz, y - t, z + dx], [0, 1, 0], rnd.pick([0x8a5a20, 0x74581a, 0x6a6420, 0x5a3c1c]), "shell", 0, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
}
function inHouse(c: ChunkData, w: World, x: number, z: number) {
  for (const cc of [c, w.chunk(c.cx - 1, c.cz), w.chunk(c.cx + 1, c.cz), w.chunk(c.cx, c.cz - 1), w.chunk(c.cx, c.cz + 1)]) for (const l of cc.lots) {
    const h = l.house;
    if (!h) continue;
    const dx = x - h.frame.ox, dz = z - h.frame.oz, u = dx * h.frame.xx + dz * h.frame.xz, v = dx * h.frame.zx + dz * h.frame.zz;
    if (u > -0.5 && u < h.plan.W + 0.5 && v > -2.3 && v < h.plan.D + 0.5) return true;
  }
  return false;
}

function wire(b: Builder, a: V3, c: V3, sag: number) {
  const P = (t: number): V3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t];
  const d = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1, nx = -(c[2] - a[2]) / d * 0.011, nz = ((c[0] - a[0]) / d) * 0.011;
  for (let i = 0; i < 14; i++) {
    const p = P(i / 14), q = P((i + 1) / 14);
    for (const [ox, oy, oz] of [[nx, 0, nz], [0, 0.011, 0]]) {
      const n: V3 = oy ? [nx, 0, nz] : [0, 1, 0];
      for (const s of [1, -1]) b.quad("paint", [p[0] - ox, p[1] - oy, p[2] - oz], [p[0] + ox, p[1] + oy, p[2] + oz], [q[0] + ox, q[1] + oy, q[2] + oz], [q[0] - ox, q[1] - oy, q[2] - oz], [n[0] * s, n[1] * s, n[2] * s], 0x101214);
    }
  }
}

function buildStreetside(b: Builder, w: World, c: ChunkData) {
  b.layer = "shell"; b.indoor = 0; b.group = "street";
  for (const l of c.lamps) {
    b.next();
    const along = Math.abs(l.hx - l.x) < 0.01;
    const base = w.height(l.x, l.z);
    b.cyl("bark", "y", l.x, base + 4.2 - 0.03, l.z, 0.13, 8.46, 0x8a7a68, 0.085);
    b.out.solids.push({ x0: l.x - 0.13, y0: -1, z0: l.z - 0.13, x1: l.x + 0.13, y1: 8, z1: l.z + 0.13 });
    const arm = (m: string, a0: number, y0: number, a1: number, y1: number, half: number, col: number) => {
      if (!along) b.box(m, Math.min(a0, a1), y0, l.z - half, Math.max(a0, a1), y1, l.z + half, col);
      else b.box(m, l.x - half, y0, Math.min(a0, a1), l.x + half, y1, Math.max(a0, a1), col);
    };
    const from = along ? l.z : l.x, to = along ? l.hz : l.hx, sg = Math.sign(to - from);
    arm("metal", from + sg * 0.05, 6.09, to - sg * 0.2, 6.15, 0.028, 0x7a8284);
    arm("metal", to - sg * 0.22, 6.0, to + sg * 0.22, 6.16, 0.11, 0x5a6264);
    arm("metal", to - sg * 0.16, 5.95, to + sg * 0.16, 6.0, 0.085, 0x3a4042);
    if (!l.state) arm("screen", to - sg * 0.11, 5.89, to + sg * 0.11, 5.95, 0.065, 0x1a2224);
    const p: V3 = along ? [l.x, 5.45, l.z + sg * 0.08] : [l.x + sg * 0.08, 5.45, l.z], q: V3 = along ? [l.x, 6.1, l.z + sg * 0.62] : [l.x + sg * 0.62, 6.1, l.z];
    wire(b, p, q, 0);
    b.box("wood", l.x - 0.7, 7.62, l.z - 0.04 - 0.09, l.x + 0.7, 7.72, l.z + 0.04 - 0.09, 0x5a4432);
    for (const dx of [-0.6, -0.3, 0.3, 0.6]) b.cyl("enamel", "y", l.x + dx, 7.76, l.z - 0.09, 0.025, 0.08, 0x6a8a84);
    let next: [number, number] | null = null;
    if (l.key[0] === "a") next = l.phase === 15 ? [bend(38) + 3.9, 38] : l.phase === 38 ? [bend(68) + 3.9, 68] : null;
    else if (l.key[0] === "l") {
      const i = Number(l.key.slice(1).split(",")[0]), z = l.z + 54, side = Math.sign(l.x - w.X(i, l.z));
      if (!(i === 0 && z > -10 && z < 92)) next = [w.X(i, z) + side * 4.75, z];
    } else if (w.segment(Math.floor((l.x + 34) / S), Math.round((l.z - 112) / T))) next = [l.x + 34, l.z];
    if (next && l.key[0] !== "m") for (const dx of [-0.6, -0.3, 0.3, 0.6]) wire(b, [l.x + dx, 7.8, l.z - 0.09], [next[0] + dx, 7.8, next[1] - 0.09], 0.55 + Math.abs(dx) * 0.1);
  }

  for (const f of c.fences) {
    b.next(); b.group = "fence";
    const len = f.b - f.a;
    const frame: Frame = f.axis === "x" ? { ox: f.a, oz: f.c, y: f.y, xx: 1, xz: 0, zx: 0, zz: 1 } : { ox: f.c, oz: f.a, y: f.y, xx: 0, xz: 1, zx: 1, zz: 0 };
    const box = (m: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: number) => b.lbox(frame, m, x0, y0, z0, x1, y1, z1, col, { kind: "prop", name: "fence" });
    const posts = Math.max(1, Math.ceil(len / 2.2));
    if (f.kind === "hedge") {
      const rnd = new RNG(hash32(Math.floor(f.a), Math.floor(f.c), 5));
      const W = (x: number, y: number, z: number): V3 => [fx(frame, x, z), f.y + y, fz(frame, x, z)];
      const PROFILE = [[-0.2, 0.1], [-0.3, 0.38], [-0.31, 0.7], [-0.23, 0.95], [-0.08, 1.04], [0.1, 1.03], [0.24, 0.94], [0.31, 0.68], [0.29, 0.36], [0.2, 0.1]];
      const cuts = Math.max(2, Math.ceil(len / 0.3));
      const rings = Array.from({ length: cuts + 1 }, (_, i) => {
        const end = i === 0 || i === cuts ? 0.78 : 1;
        return PROFILE.map(([z, y]) => [(len * i) / cuts + (i > 0 && i < cuts ? rnd.range(-0.07, 0.07) : 0), y * (end < 1 ? 0.95 : 1) + rnd.range(-0.05, 0.05), z * end + rnd.range(-0.045, 0.045)]);
      });
      const skin = (a: number[], b: number[], c: number[], d: number[], out: V3) => b0(W(a[0], a[1], a[2]), W(b[0], b[1], b[2]), W(c[0], c[1], c[2]), W(d[0], d[1], d[2]), out);
      const b0 = (a: V3, bb: V3, c: V3, d: V3, n: V3) => b.quad("leaf", a, bb, c, d, n, rnd.pick([0x1f3018, 0x25381c, 0x2a3c1e]));
      const out = (z: number, y: number): V3 => { const l = Math.hypot(z, y - 0.55) || 1; return [(frame.zx * z) / l, (y - 0.55) / l, (frame.zz * z) / l]; };
      for (let i = 0; i < cuts; i++) for (let j = 0; j < PROFILE.length - 1; j++)
        skin(rings[i][j], rings[i + 1][j], rings[i + 1][j + 1], rings[i][j + 1], out((PROFILE[j][0] + PROFILE[j + 1][0]) / 2, (PROFILE[j][1] + PROFILE[j + 1][1]) / 2));
      for (const [i, s] of [[0, -1], [cuts, 1]]) for (let j = 0; j < 4; j++)
        skin(rings[i][j], rings[i][j + 1], rings[i][8 - j], rings[i][9 - j], [frame.xx * s, 0, frame.xz * s]);
      for (let x = 0.15; x < len; x += 0.34) box("wood", x, -0.04, -0.03, x + 0.045, 0.2, 0.02, 0x2a2018);
      const sprig = (x: number, y: number, z: number, n: V3) => {
        const r = rnd.range(0.07, 0.13), a = rnd.range(0, 6.3), p = W(x, y, z);
        const t: V3 = Math.abs(n[1]) > 0.8 ? [1, 0, 0] : [-n[2], 0, n[0]], s: V3 = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
        const lift = rnd.range(0.02, 0.09);
        const q = (u: number, v: number): V3 => {
          const i = u * Math.cos(a) - v * Math.sin(a), j = u * Math.sin(a) + v * Math.cos(a), h = u > 0 ? lift : 0;
          return [p[0] + (t[0] * i + s[0] * j) * r + n[0] * h, p[1] + (t[1] * i + s[1] * j) * r + n[1] * h, p[2] + (t[2] * i + s[2] * j) * r + n[2] * h];
        };
        b.quad("leaves", q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), n, rnd.pick([0x34502a, 0x426030, 0x2c4424, 0x506a32]), "detail", 0, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      };
      for (let k = 0; k < len * 150; k++) {
        const j = Math.floor(rnd.range(0, PROFILE.length - 1)), t = rnd.range(0, 1), [z0, y0] = PROFILE[j], [z1, y1] = PROFILE[j + 1];
        const z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t;
        sprig(rnd.range(0.02, len - 0.02), y, z * 1.04, out(z, y));
      }
      for (const [x, s] of [[0, -1], [len, 1]]) for (let k = 0; k < 40; k++) sprig(x, rnd.range(0.15, 0.95), rnd.range(-0.22, 0.22), [frame.xx * s, 0, frame.xz * s]);
    } else {
      for (let i = 0; i <= posts; i++) {
        const x = Math.min(len - 0.09, (len * i) / posts);
        box(f.kind === "chain" ? "metal" : "wood", x, -0.04, -0.045, x + 0.09, f.kind === "picket" ? 1.08 : 1.25, 0.045, f.kind === "picket" ? 0xa8a89c : f.kind === "chain" ? 0x6a7470 : 0x5a4a38);
      }
      if (f.kind === "picket") {
        for (const y of [0.25, 0.75]) box("wood", 0, y, -0.064, len, y + 0.07, -0.045, 0x74746a);
        for (let x = 0.11; x < len - 0.1; x += 0.16) if (hash32(Math.floor(x * 9), Math.floor(f.a), 3) % 23) box("wood", x, 0.05, -0.084, x + 0.075, 0.95 + (hash32(Math.floor(x * 9), 2) % 5) * 0.008, -0.064, 0x8c8c80);
      } else if (f.kind === "chain") {
        box("metal", 0, 1.15, -0.063, len, 1.19, -0.045, 0x7a847e);
        const P = (x: number, y: number): V3 => [fx(frame, x, -0.05), f.y + y, fz(frame, x, -0.05)];
        for (const s of [-1, 1]) b.quad("chain", P(0, 0.05), P(len, 0.05), P(len, 1.15), P(0, 1.15), [frame.zx * s, 0, frame.zz * s], 0x4a544e, "shell", 0, [[0, 0], [len / 0.5, 0], [len / 0.5, 2.2], [0, 2.2]]);
      } else for (const y of [0.3, 0.6, 0.9, 1.18]) box("metal", 0, y, 0.045, len, y + 0.012, 0.057, 0x8a8e8c);
    }
    const t = f.kind === "hedge" ? 0.28 : 0.08;
    b.out.solids.push(f.axis === "x" ? { x0: f.a, y0: -1, z0: f.c - t, x1: f.b, y1: 1.3, z1: f.c + t } : { x0: f.c - t, y0: -1, z0: f.a, x1: f.c + t, y1: 1.3, z1: f.b });
  }

  b.group = "path";
  for (const p of c.paths) {
    const alongX = p.x1 - p.x0 > p.z1 - p.z0;
    const len = alongX ? p.x1 - p.x0 : p.z1 - p.z0, wid = alongX ? p.z1 - p.z0 : p.x1 - p.x0;
    const st = p.kind === "stone" ? 0.62 : 1, n = Math.ceil(len / st);
    for (let i = 0; i < n; i++) {
      const a = (len * i) / n + (p.kind === "stone" ? 0.025 : 0), z = (len * (i + 1)) / n - (p.kind === "stone" ? 0.025 : 0);
      const lift = p.kind === "stone" ? 0.012 : p.hill ? 0.05 : 0.006;
      const P = (s: number, t: number): V3 => { const x = alongX ? p.x0 + s : p.x0 + t, zz = alongX ? p.z0 + t : p.z0 + s; return [x, w.height(x, zz) + lift, zz]; };
      b.quad(p.kind, P(a, 0), P(z, 0), P(z, wid), P(a, wid), [0, 1, 0], p.kind === "stone" ? [0x8a8c84, 0x7c7e78, 0x84827a][i % 3] : 0x9a948a);
    }
  }

  for (const s of c.signs) {
    b.next(); b.group = "sign";
    b.box("wood", s.x - 0.06, -0.04, s.z - 0.06, s.x + 0.06, 2.3, s.z + 0.06, 0x6a5238, { solid: true, kind: "prop", name: "sign" });
    const plate = (y: number, dir: number, spin: boolean) => {
      const [x0, x1, z0, z1] = spin ? [s.x - 0.09, s.x - 0.06, s.z - 0.42, s.z + 0.42] : [s.x - 0.42, s.x + 0.42, s.z + 0.06, s.z + 0.09];
      b.box("paint", x0, y, z0, x1, y + 0.36, z1, 0xb8b49a, { kind: "prop", name: "sign" });
      const n: V3 = spin ? [-1, 0, 0] : [0, 0, 1];
      const P = (a: number, h: number): V3 => (spin ? [s.x - 0.097, y + h, s.z - a] : [s.x + a, y + h, s.z + 0.097]);
      b.quad("arrow", P(-0.36, 0.04), P(0.36, 0.04), P(0.36, 0.32), P(-0.36, 0.32), n, 0x151515, "shell", 0, dir > 0 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[1, 0], [0, 0], [0, 1], [1, 1]]);
    };
    if (s.kind === "plate") {
      b.box("metal", s.x - 0.24, 1.62, s.z + 0.06, s.x + 0.24, 2.16, s.z + 0.08, 0x2a2e30, { kind: "prop", name: "sign" });
      b.box("metal", s.x - 0.2, 2.2, s.z + 0.06, s.x + 0.2, 2.6, s.z + 0.08, 0x2a2e30, { kind: "prop", name: "sign" });
      b.box("metal", s.x - 0.03, 2.3, s.z - 0.03, s.x + 0.03, 2.58, s.z + 0.06, 0x3a3e40, { kind: "prop", name: "sign" });
    } else if (s.kind === "end") { plate(1.95, 1, false); plate(1.5, -1, false); plate(1.73, 1, true); plate(1.27, -1, true); }
    else {
      const dx = s.dx ?? 0, dz = s.dz ?? -1, rx = -dz, rz = dx;
      const xs = [s.x + rx * 0.4 - dx * 0.06, s.x - rx * 0.4 - dx * 0.09], zs = [s.z + rz * 0.4 - dz * 0.06, s.z - rz * 0.4 - dz * 0.09];
      b.box("paint", Math.min(...xs), 1.62, Math.min(...zs), Math.max(...xs), 2.36, Math.max(...zs), 0xd9bc62, { kind: "prop", name: "sign" });
      const Q = (a: number, h: number): V3 => [s.x + rx * a - dx * 0.097, h, s.z + rz * a - dz * 0.097];
      const uv: [number, number][] = s.turn === 1 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : s.turn === -1 ? [[1, 0], [0, 0], [0, 1], [1, 1]] : [[0, 0], [0, 1], [1, 1], [1, 0]];
      b.quad("arrow", Q(-0.34, 1.65), Q(0.34, 1.65), Q(0.34, 2.33), Q(-0.34, 2.33), [-dx, 0, -dz], 0x101010, "shell", 0, uv);
    }
  }
  b.group = "road";
  for (const m of c.marks) {
    const s = m.x - w.X(Math.round(m.x / S), m.z), y = 0.014 + crown(s);
    const rx = -m.dz, rz = m.dx;
    const P = (a: number, q: number): V3 => [m.x + rx * a + m.dx * q, y, m.z + rz * a + m.dz * q];
    b.quad("scratch", P(-0.5, -0.8), P(0.5, -0.8), P(0.5, 0.8), P(-0.5, 0.8), [0, 1, 0], 0xd8d4c4, "shell", 0, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  for (const t of c.trees) if (t.kind !== 3) b.out.solids.push({ x0: t.x - 0.22 * t.s, y0: t.y - 1, z0: t.z - 0.22 * t.s, x1: t.x + 0.22 * t.s, y1: t.y + 4, z1: t.z + 0.22 * t.s });
}

function buildProps(b: Builder, c: ChunkData) {
  b.layer = "shell"; b.indoor = 0;
  for (const p of c.props) {
    b.group = "yard";
    if (p.prop === "tube") { playTunnel(b, p.frame); continue; }
    if (p.prop === "pylon") {
      const x = p.frame.ox, z = p.frame.oz;
      b.next();
      for (const dx of [-0.8, 0.68]) for (const dz of [-0.8, 0.68]) b.box("metal", x + dx, -0.04, z + dz, x + dx + 0.12, 9.9, z + dz + 0.12, 0xd0d8dc, { solid: true, kind: "prop", name: "pylon" });
      for (let y = 1.6; y < 10; y += 1.7) for (const q of [-0.77, 0.7]) {
        b.box("metal", x - 0.68, y, z + q, x + 0.68, y + 0.07, z + q + 0.06, 0xc0c8cc, { kind: "prop", name: "pylon" });
        b.box("metal", x + q, y + 0.09, z - 0.68, x + q + 0.06, y + 0.16, z + 0.68, 0xc0c8cc, { kind: "prop", name: "pylon" });
      }
      b.box("metal", x - 0.14, 10, z - 3.4, x + 0.14, 10.2, z + 3.4, 0x8a9498, { kind: "prop", name: "pylon" });
      b.box("metal", x - 0.8, 9.9, z - 0.8, x + 0.8, 10, z + 0.8, 0x6a7478, { kind: "prop", name: "pylon" });
      for (const dz of [-3.2, -1.7, 1.7, 3.2]) {
        b.cyl("enamel", "y", x, 9.8, z + dz, 0.05, 0.4, 0x8ab0a8);
        if (p.seed < 6) wire(b, [x, 9.6, z + dz], [x - 27, 9.6, z + dz], 0.9);
      }
      continue;
    }
    const spots = b.prop(p.prop, p.frame, p.seed, true, "yard");
    if (p.prop === "swing") b.out.swing.push({ x: fx(p.frame, 1.2, 0.7), y: p.frame.y + 2.12, z: fz(p.frame, 1.2, 0.7), ax: p.frame.xx, az: p.frame.xz });
    if (p.prop === "dust") for (const s of spots) b.out.items.push({ id: `dust:${Math.round(s.x)}:${Math.round(s.z)}`, kind: "almond", x: s.x, y: s.y, z: s.z });
  }
}

export function* buildLot(b: Builder, w: World, lot: Lot): Generator<void, void> {
  const h = lot.house;
  if (!h) return;
  const from = b.out.solids.length;
  buildHouse(b, h, lot.key);
  yield;
  const spots = furnishHouse(b, h, lot.key);
  yield;
  addItems(b, spots, lot, w, from);
  if (lot.type === "clipped") {
    const P = h.plan;
    b.next(); b.group = "clipped:" + lot.key; b.layer = "shell"; b.indoor = 0;
    const g = sub(h.frame, P.W - 2.43, 2.31, 1, 0, 0, 1, 0.43);
    const x = [fx(g, 0, 0), fx(g, 5.6, 4.4)], z = [fz(g, 0, 0), fz(g, 5.6, 4.4)];
    b.box("clap", Math.min(...x), g.y - 0.5, Math.min(...z), Math.max(...x), g.y + 3.4, Math.max(...z), 0x8a6a58, { solid: true, name: "clipped" });
    for (const [du, y, dv] of [[-0.03, 1.2, 0.9], [-0.03, 1.2, 2.7]]) {
      b.lbox(g, "screen", du + 0.006, y + 0.005, dv + 0.005, du + 0.014, y + 0.893, dv + 0.795, 0x0a1014, { name: "clipped window" });
      for (const [p, q, y0, y1] of [[-0.08, 0, 0, 0.9], [0.8, 0.88, 0, 0.9], [-0.08, 0.88, -0.08, 0], [-0.08, 0.88, 0.9, 0.98], [0.38, 0.42, 0, 0.9]]) b.lbox(g, "wood", du - 0.012, y + y0, dv + p, du + 0.02, y + y1, dv + q, h.trim, { name: "clipped window" });
    }
    const gy = g.y + 3.4;
    const R3 = (u: number, y: number, v: number): V3 => [fx(g, u, v), y, fz(g, u, v)];
    for (const [v0, v1] of [[-0.4, 2.2], [4.8, 2.2]]) for (const [dy, ny] of [[0, 1], [-0.1, -1]]) b.quad("roof", R3(-0.4, gy - 0.1 + dy, v0), R3(5.9, gy - 0.1 + dy, v0), R3(5.9, gy + 1.8 + dy, v1), R3(-0.4, gy + 1.8 + dy, v1), [0, ny, 0], 0x4a3026);
    for (const u of [0, 5.6]) b.tri("clap", R3(u, gy, 0), R3(u, gy, 4.4), R3(u, gy + 1.65, 2.2), [fx(g, u ? 1 : -1, 0) - g.ox, 0, fz(g, u ? 1 : -1, 0) - g.oz], 0x8a6a58);
    b.group = "h:" + lot.key; b.layer = "int:" + lot.key; b.indoor = 1;
    for (let i = 0; i < 4; i++) b.lbox(h.frame, "floor", P.W - 2.43 - 0.3 * (4 - i), FLOOR, 4.55, P.W - 2.43 - 0.3 * (3 - i), FLOOR + 0.19 * (i + 1), 5.45, 0x8a6844, { solid: true, name: "clipped" });
  }
}

export function* chunkSteps(w: World, cx: number, cz: number): Generator<void, ChunkMesh> {
  const S2 = 92;
  let n = 0;
  for (let i = Math.floor((cx * CH - 46) / S2); i <= Math.ceil(((cx + 1) * CH + 46) / S2); i++)
    for (let k = Math.floor((cz * CH - 14) / 25); k <= Math.ceil(((cz + 1) * CH) / 25); k++) for (const side of [-1, 1]) { w.lot(i, k, side); if (++n % 3 === 0) yield; }
  const c = w.chunk(cx, cz);
  for (const [a, d] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { yield; w.chunk(cx + a, cz + d); }
  yield;
  const b = new Builder();
  buildGround(b, w, c);
  yield;
  buildRoads(b, w, c);
  yield;
  buildStreetside(b, w, c); buildProps(b, c); buildBough(b, c);
  yield;
  buildScatter(b, w, c);
  for (const l of c.lots) { yield; yield* buildLot(b, w, l); }
  return b.out;
}
export function buildChunk(w: World, cx: number, cz: number): ChunkMesh {
  const it = chunkSteps(w, cx, cz);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

const CELL = 4;
export class Grid {
  private solids = new Map<string, Solid[]>(); private walks = new Map<string, Walk[]>();
  private owned = new Map<string, { s: [string, Solid][]; w: [string, Walk][] }>();
  private each(b: { x0: number; z0: number; x1: number; z1: number }, fn: (key: string) => void) {
    for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++) for (let j = Math.floor(b.z0 / CELL); j <= Math.floor(b.z1 / CELL); j++) fn(i + "," + j);
  }
  add(owner: string, solids: Solid[], walks: Walk[]) {
    const o = this.owned.get(owner) ?? { s: [], w: [] };
    this.owned.set(owner, o);
    for (const s of solids) this.each(s, (k) => { (this.solids.get(k) ?? this.solids.set(k, []).get(k)!).push(s); o.s.push([k, s]); });
    for (const w of walks) this.each(w, (k) => { (this.walks.get(k) ?? this.walks.set(k, []).get(k)!).push(w); o.w.push([k, w]); });
  }
  remove(owner: string) {
    const o = this.owned.get(owner);
    if (!o) return;
    for (const [map, list] of [[this.solids, o.s], [this.walks, o.w]] as const) {
      const byKey = new Map<string, Set<unknown>>();
      for (const [k, v] of list) (byKey.get(k) ?? byKey.set(k, new Set()).get(k)!).add(v);
      for (const [k, set] of byKey) {
        const rest = (map.get(k) as unknown[] | undefined)?.filter((v) => !set.has(v));
        if (rest?.length) (map as Map<string, unknown[]>).set(k, rest); else map.delete(k);
      }
    }
    this.owned.delete(owner);
  }
  private at<T>(map: Map<string, T[]>, x: number, z: number) { return map.get(Math.floor(x / CELL) + "," + Math.floor(z / CELL)); }
  floor(x: number, z: number, y: number, terrain: number): { y: number; wood: boolean | null } {
    let best = terrain, wood: boolean | null = null;
    for (const w of this.at(this.walks, x, z) ?? []) if (x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 && w.y <= y + 0.45 && w.y > best) { best = w.y; wood = w.wood; }
    return { y: best, wood };
  }
  blocked(x: number, y: number, z: number, h: number, r: number): boolean {
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++)
      for (const s of this.solids.get(i + "," + j) ?? []) {
        if (s.y1 <= y + 0.45 || s.y0 >= y + h) continue;
        const dx = x - Math.max(s.x0, Math.min(x, s.x1)), dz = z - Math.max(s.z0, Math.min(z, s.z1));
        if (dx * dx + dz * dz < r * r) return true;
      }
    return false;
  }
  sight(ax: number, ay: number, az: number, bx: number, by: number, bz: number, soft = false): boolean {
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dz);
    const seen = new Set<Solid>(), steps = Math.ceil(len / (CELL / 2)) + 1;
    for (let q = 0; q <= steps; q++) {
      const px = ax + (dx * q) / steps, pz = az + (dz * q) / steps;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of this.solids.get((Math.floor(px / CELL) + i) + "," + (Math.floor(pz / CELL) + j)) ?? []) {
        if (seen.has(s)) continue;
        seen.add(s);
        if (soft && s.soft) continue;
        let t0 = 0.001, t1 = 0.999, miss = false;
        for (const [o, d, lo, hi] of [[ax, dx, s.x0, s.x1], [ay, dy, s.y0, s.y1], [az, dz, s.z0, s.z1]]) {
          if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { miss = true; break; } continue; }
          let a = (lo - o) / d, b = (hi - o) / d;
          if (a > b) [a, b] = [b, a];
          t0 = Math.max(t0, a); t1 = Math.min(t1, b);
          if (t0 > t1) { miss = true; break; }
        }
        if (!miss) return false;
      }
    }
    return true;
  }
}
