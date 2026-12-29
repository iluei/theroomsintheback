// The land of Level 16. Pure data and maths (no three.js) so the audit can run it in Node.
// One land, two states: A (rainforest) and B (arctic). The ground at any instant is
//   y = baseH + up * ease(u, delay)
// u is the shift progress (0 = rainforest, 1 = arctic). The terrain shader evaluates exactly this per vertex and
// groundY() evaluates it per triangle on the CPU, so what you see and what you stand on are the same thing.
import { CELL, CH, RNG, clamp, fbm, hash01, hash32, lerp, smooth, vnoise, type Surface } from "./core";

export interface Site {
  id: number; x: number; z: number; ang: number; La: number; Lb: number; H: number; treeH: number; trunkR: number;
  px: number; pz: number; hP: number;
}
export type ObjType = "landmark" | "tree" | "fern" | "leaf" | "boulder" | "log" | "hero";
export interface Obj {
  t: ObjType; x: number; y: number; z: number; rot: number; sc: number; seed: number; keep: boolean;
  pitch?: number; len?: number; site?: number;
}
export interface Circle { x: number; z: number; r: number; kind: "trunk" | "rock" | "log"; keep?: boolean; shape?: string; sc?: number; rot?: number }
export interface Supply { id: string; x: number; z: number }

const SC = 100;
const smoothstepD = (a: number, b: number, x: number) => smooth(a, b, x);

export class World {
  readonly ar: number; readonly cr: number; readonly sr: number;
  readonly ph1: number; readonly ph2: number; readonly ph3: number; readonly ph4: number; readonly fordPh: number;
  readonly ridgeT = 150; readonly ridgeH = 36;
  private siteCache = new Map<number, Site | null>();

  constructor(public seed: number) {
    const r = new RNG(hash32(seed, 4242));
    this.ar = r.range(0, Math.PI * 2); this.cr = Math.cos(this.ar); this.sr = Math.sin(this.ar);
    this.ph1 = r.range(0, 6.28); this.ph2 = r.range(0, 6.28); this.ph3 = r.range(0, 6.28); this.ph4 = r.range(0, 6.28); this.fordPh = r.range(0, 6.28);
  }

  tOf(x: number, z: number) { return x * this.cr + z * this.sr; }
  sOf(x: number, z: number) { return -x * this.sr + z * this.cr; }
  fromTS(t: number, s: number): [number, number] { return [t * this.cr - s * this.sr, t * this.sr + s * this.cr]; }

  riverT(s: number) { return -75 + 30 * Math.sin(s / 140 + this.ph1) + 12 * Math.sin(s / 53 + this.ph2); }
  riverDT(s: number) { return (30 / 140) * Math.cos(s / 140 + this.ph1) + (12 / 53) * Math.cos(s / 53 + this.ph2); }
  riverLevel(s: number) { return -3.2 + 3.5 * Math.sin(s / 190 + this.ph3); }
  riverDist(x: number, z: number) {
    const t = this.tOf(x, z), s = this.sOf(x, z), k = this.riverDT(s);
    return Math.abs(t - this.riverT(s)) / Math.sqrt(1 + k * k);
  }
  ford(s: number) { return smooth(0.3, 0.5, Math.sin(s / 45 + this.fordPh)); }
  side(x: number, z: number) { return this.tOf(x, z) > this.riverT(this.sOf(x, z)) ? 1 : -1; }

  ridgeShape(x: number, z: number) {
    const t = this.tOf(x, z), s = this.sOf(x, z);
    const tt = t - 25 * Math.sin(s / 70 + this.ph4);
    const lat = 1 - smooth(300, 480, Math.abs(s));
    const rise = this.ridgeH * smooth(30, 140, tt) + 2.2 * smooth(100, 150, tt) * vnoise(x / 9, z / 9, this.seed + 5);
    const fall = 50 * smooth(165, 240, tt);
    return { h: lat * (rise - fall), rock: lat * smooth(95, 135, tt) * (1 - smooth(185, 250, tt)), tt, s };
  }
  inCrest(x: number, z: number) { const r = this.ridgeShape(x, z); return r.tt > 118 && r.tt < 260 && Math.abs(r.s) < 480; }

  private rawH(x: number, z: number): number {
    const sd = this.seed;
    let h = 9 * fbm(x / 220, z / 220, sd + 1, 2) + 3.2 * vnoise(x / 75, z / 75, sd + 2) + 0.9 * vnoise(x / 26, z / 26, sd + 3);
    const t = this.tOf(x, z), s = this.sOf(x, z);
    const rt = this.riverT(s), rd = this.riverDist(x, z), rl = this.riverLevel(s);
    const V = 1 - smooth(25, 80, rd);
    h = lerp(h, rl + 1.2 + 0.5 * vnoise(x / 40, z / 40, sd + 4), V);
    h += this.ridgeShape(x, z).h;
    const r0 = Math.hypot(x, z);
    h = lerp(h, 0, 1 - smooth(12, 40, r0));
    const bed = rl - 0.55 + 0.05 * Math.pow(Math.max(0, rd - 1), 2);
    if (bed < h) h = bed;
    void t; void rt;
    return h;
  }
  baseH(x: number, z: number): number {
    let h = this.rawH(x, z);
    const ci = Math.floor(x / SC), cj = Math.floor(z / SC);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const s = this.siteIn(i, j);
      if (!s) continue;
      const d = Math.hypot(x - s.px, z - s.pz);
      if (d < 15) h = lerp(h, s.hP, 1 - smooth(7.5, 15, d));
    }
    return h;
  }

  siteIn(ci: number, cj: number): Site | null {
    const key = ci * 73856093 ^ cj * 19349663;
    const c = this.siteCache.get(key);
    if (c !== undefined) return c;
    let out: Site | null = null;
    const r = new RNG(hash32(this.seed, ci, cj, 9001));
    if (r.chance(0.8)) {
      const x = (ci + 0.15 + 0.7 * r.next()) * SC, z = (cj + 0.15 + 0.7 * r.next()) * SC;
      const ang = r.range(0, Math.PI), treeH = r.range(31, 40);
      const La = r.range(20, 27), Lb = r.range(9, 12);
      const flip = r.chance(0.5) ? 1 : -1;
      const ok = (px: number, pz: number) => this.riverDist(px, pz) > 26 && !this.inCrest(px, pz) && Math.hypot(px, pz) > 40;
      let pa = ang + Math.PI / 2, px = x + 28 * Math.cos(pa) * flip, pz = z + 28 * Math.sin(pa) * flip;
      if (!ok(px, pz)) { px = x - 28 * Math.cos(pa) * flip; pz = z - 28 * Math.sin(pa) * flip; pa += Math.PI; }
      if (ok(px, pz) && ok(x, z) && Math.hypot(x, z) > 55) {
        out = { id: hash32(this.seed, ci, cj), x, z, ang, La, Lb, H: treeH * 1.3 + r.range(8, 12), treeH, trunkR: r.range(1.7, 2.3), px, pz, hP: 0 };
        out.hP = this.rawH(px, pz);
      }
    }
    this.siteCache.set(key, out);
    return out;
  }
  sitesNear(x: number, z: number, rad: number): Site[] {
    const res: Site[] = [];
    const i0 = Math.floor((x - rad) / SC), i1 = Math.floor((x + rad) / SC), j0 = Math.floor((z - rad) / SC), j1 = Math.floor((z + rad) / SC);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const s = this.siteIn(i, j); if (s && Math.hypot(s.x - x, s.z - z) <= rad) res.push(s); }
    return res;
  }
  blade(x: number, z: number): { up: number; out: number; site: Site | null } {
    let up = 0, out = 1e9, best: Site | null = null;
    const ci = Math.floor(x / SC), cj = Math.floor(z / SC);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const s = this.siteIn(i, j);
      if (!s) continue;
      const dx = x - s.x, dz = z - s.z, ca = Math.cos(s.ang), sa = Math.sin(s.ang);
      const a = dx * ca + dz * sa, b = -dx * sa + dz * ca;
      const r = Math.sqrt((a / s.La) ** 2 + (b / s.Lb) ** 2);
      const o = (r - 1) * Math.min(s.La, s.Lb) * 0.8;
      if (o < out) { out = o; best = s; }
      if (r < 1) {
        const f = smooth(0, 1, clamp((1 - r) / 0.3, 0, 1));
        const crest = s.H * (1 - 0.35 * (a / s.La) ** 2) * (1 + 0.09 * vnoise(a * 0.35, b * 0.35, this.seed + 11));
        const h = (s.id >>> 0) % 97, n = 1.3 + (h % 5) * 0.55, t = Math.abs((((a / s.La) * n + h * 0.13) % 1 + 1) % 1 - 0.5) * 2;
        const lean = 1 + ((h % 3) - 1) * 0.3 * (a / s.La);
        up = Math.max(up, f * crest * lean * (0.62 + 0.5 * t) * (0.75 + (h % 7) * 0.07));
      }
    }
    return { up, out, site: best };
  }
  up(x: number, z: number) { return this.blade(x, z).up; }

  delay(x: number, z: number) { return 0.04 + 0.3 * (0.5 + 0.5 * Math.sin(x * 0.021) * Math.sin(z * 0.017 + 0.7)); }
  ease(u: number, d: number) { return smooth(d, d + 0.35, u); }
  frostThreshold(x: number, z: number, ex: number, ez: number) {
    return Math.hypot(x - ex, z - ez) / 900 * 0.55 + 0.15 * (0.5 + 0.5 * Math.sin(x * 0.011 + z * 0.007 + 1.3) * Math.sin(z * 0.013 - x * 0.005));
  }
  frost(x: number, z: number, u: number, ex: number, ez: number) { return clamp((u * 1.5 - 0.1 - this.frostThreshold(x, z, ex, ez)) / 0.3, 0, 1); }
  sink(F: number) { return smooth(0.7, 1, F); }

  groundY(x: number, z: number, u: number): number {
    const gx = x / CELL, gz = z / CELL, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
    const v = (a: number, b: number) => {
      const px = a * CELL, pz = b * CELL, up = u > 0 ? this.up(px, pz) : 0;
      return this.baseH(px, pz) + (up > 0 ? up * this.ease(u, this.delay(px, pz)) : 0);
    };
    const h00 = v(i, j), h11 = v(i + 1, j + 1);
    if (fx >= fz) { const h10 = v(i + 1, j); return h00 + (h10 - h00) * fx + (h11 - h10) * fz; }
    const h01 = v(i, j + 1); return h00 + (h11 - h01) * fx + (h01 - h00) * fz;
  }
  slopeAt(x: number, z: number, u = 0) {
    const e = 1.5;
    const gx = (this.groundY(x + e, z, u) - this.groundY(x - e, z, u)) / (2 * e), gz = (this.groundY(x, z + e, u) - this.groundY(x, z - e, u)) / (2 * e);
    return Math.hypot(gx, gz);
  }
  canopyH(x: number, z: number) {
    const rd = this.riverDist(x, z);
    return (11 + 13 * (0.5 + 0.5 * fbm(x / 60, z / 60, this.seed + 21, 3))) * (0.55 + 0.45 * smooth(6, 30, rd)) * (1 - 0.7 * this.ridgeShape(x, z).rock);
  }
  blocked(x: number, z: number, F: number) {
    if (F < 0.85) return false;
    const rd = this.riverDist(x, z);
    return rd < 4.4 && this.ford(this.sOf(x, z)) < 0.5;
  }
  sheltered(x: number, z: number) {
    const b = this.blade(x, z);
    if (b.out < 7 && b.out > -1) return true;
    const h = this.baseH(x, z);
    const avg = (this.baseH(x + 6, z) + this.baseH(x - 6, z) + this.baseH(x, z + 6) + this.baseH(x, z - 6)) / 4;
    return avg - h > 0.9;
  }
  surface(x: number, z: number, F: number): Surface {
    const rd = this.riverDist(x, z);
    const pad = this.padAt(x, z, 7.2);
    if (pad) return F > 0.5 ? "sand" : "moss";
    if (F > 0.5) {
      if (rd < 7) return this.ford(this.sOf(x, z)) > 0.5 ? "ice" : "floe";
      const b = this.blade(x, z);
      if (b.out < 6 || this.slopeAt(x, z, 1) > 0.55) return "ice";
      return "snow";
    }
    if (rd < 4.2) return "water";
    if (rd < 8) return "mud";
    if (this.ridgeShape(x, z).rock > 0.5 || this.slopeAt(x, z) > 0.75) return "rock";
    return "litter";
  }
  padAt(x: number, z: number, rad: number): Site | null {
    for (const s of this.sitesNear(x, z, 120)) if (Math.hypot(x - s.px, z - s.pz) < rad) return s;
    return null;
  }

  vista() {
    if (!this._vista) {
      let bt = this.ridgeT, bs = 0, best = -1e9;
      for (let t = 118; t <= 200; t += 2) for (let s = -60; s <= 60; s += 10) {
        const [x, z] = this.fromTS(t, s), h0 = this.baseH(x, z);
        let ahead = -1e9; for (const d of [6, 12, 20, 30, 45, 65]) { const [ax, az] = this.fromTS(t + d, s); ahead = Math.max(ahead, this.baseH(ax, az)); }
        const score = Math.min(0, h0 + 1.0 - ahead) * 4 + h0 * 0.15 - Math.abs(s) * 0.02;
        if (score > best) { best = score; bt = t; bs = s; }
      }
      const [cx, cz] = this.fromTS(bt, bs), [tx, tz] = this.fromTS(bt + 5.5, bs - 5);
      this._vista = { x: cx, z: cz, tx, tz };
    }
    return this._vista;
  }
  private _vista: { x: number; z: number; tx: number; tz: number } | null = null;
  yawToward(dx: number, dz: number) { return Math.atan2(-dx, -dz); }

  supplies(ci: number, cj: number): Supply[] {
    const r = new RNG(hash32(this.seed, ci, cj, 31337)), out: Supply[] = [];
    if (r.chance(0.55)) {
      const x = (ci + 0.1 + 0.8 * r.next()) * 150, z = (cj + 0.1 + 0.8 * r.next()) * 150;
      const bl = this.blade(x, z);
      if (this.riverDist(x, z) > 12 && bl.out > 12 && !this.padAt(x, z, 16) && Math.hypot(x, z) > 25 && this.slopeAt(x, z, 0) < 0.4 && !this.inCrest(x, z)) out.push({ id: `s${ci}_${cj}`, x, z });
    }
    return out;
  }
  suppliesNear(x: number, z: number, rad: number): Supply[] {
    const out: Supply[] = [], S = 150;
    for (let i = Math.floor((x - rad) / S); i <= Math.floor((x + rad) / S); i++) for (let j = Math.floor((z - rad) / S); j <= Math.floor((z + rad) / S); j++)
      for (const s of this.supplies(i, j)) if (Math.hypot(s.x - x, s.z - z) <= rad) out.push(s);
    return out;
  }

  chunkObjects(cx: number, cz: number): { objs: Obj[]; circles: Circle[] } {
    const objs: Obj[] = [], circles: Circle[] = [];
    const r = new RNG(hash32(this.seed, cx, cz, 777));
    const x0 = cx * CH, z0 = cz * CH;
    const free = (x: number, z: number, rdMin: number, slopeMax: number, bladeMargin = 9) => {
      if (this.riverDist(x, z) < rdMin) return false;
      if (this.padAt(x, z, 13)) return false;
      if (this.blade(x, z).out < bladeMargin) return false;
      if (Math.hypot(x, z) < 6) return false;
      return this.slopeAt(x, z) < slopeMax;
    };
    for (const s of this.sitesNear(x0 + CH / 2, z0 + CH / 2, 120)) {
      if (s.x >= x0 && s.x < x0 + CH && s.z >= z0 && s.z < z0 + CH) {
        const y = this.baseH(s.x, s.z);
        objs.push({ t: "landmark", x: s.x, y, z: s.z, rot: s.ang, sc: s.treeH, seed: s.id, keep: true, site: s.id });
        circles.push({ x: s.x, z: s.z, r: s.trunkR * 1.3, kind: "trunk", keep: true, shape: "land:0", sc: s.treeH / 26, rot: s.ang });
      }
    }
    const v = this.vista();
    if (v.tx >= x0 && v.tx < x0 + CH && v.tz >= z0 && v.tz < z0 + CH) {
      objs.push({ t: "hero", x: v.tx, y: this.baseH(v.tx, v.tz), z: v.tz, rot: this.ar, sc: 1, seed: 5, keep: true });
      circles.push({ x: v.tx, z: v.tz, r: 0.3, kind: "trunk", keep: true });
    }
    const rock = this.ridgeShape(x0 + CH / 2, z0 + CH / 2).rock;
    const nT = Math.round(26 * (1 - 0.7 * rock));
    for (let i = 0; i < nT; i++) {
      const x = x0 + r.next() * CH, z = z0 + r.next() * CH, sc = r.range(0.7, 1.15), seed = r.int(0, 1e9), rot = r.range(0, 6.28);
      if (!free(x, z, 8, 0.6) || this.ridgeShape(x, z).rock > 0.7) continue;
      if (objs.some((o) => (o.t === "tree" || o.t === "landmark" || o.t === "hero") && Math.hypot(o.x - x, o.z - z) < 4.2)) continue;
      objs.push({ t: "tree", x, y: this.baseH(x, z), z, rot, sc, seed, keep: false });
      circles.push({ x, z, r: 0.8 * sc, kind: "trunk", shape: `tree:${seed % 2}`, sc, rot });
    }
    const nU = Math.round(510 * (1 - 0.8 * rock));
    for (let i = 0; i < nU; i++) {
      const x = x0 + r.next() * CH, z = z0 + r.next() * CH, kind = r.next() < 0.6 ? "fern" : "leaf", sc = r.range(0.7, 1.3), seed = r.int(0, 1e9), rot = r.range(0, 6.28);
      if (!free(x, z, 5.2, 0.8, 6)) continue;
      objs.push({ t: kind, x, y: this.baseH(x, z), z, rot, sc, seed, keep: false });
    }
    const nB = Math.round(4 + 12 * rock + 2 * r.next());
    for (let i = 0; i < nB; i++) {
      const x = x0 + r.next() * CH, z = z0 + r.next() * CH, sc = r.range(0.8, 3.4) * (r.chance(0.12) ? 1.8 : 1), seed = r.int(0, 1e9), rot = r.range(0, 6.28);
      if (!free(x, z, sc + 5, 0.7, 8 + sc)) continue;
      { const v = this.vista(); if (Math.hypot(x - v.x, z - v.z) < 26) continue; }
      const rr = 0.9 * sc;
      const y = Math.min(this.baseH(x, z), this.baseH(x + rr, z), this.baseH(x - rr, z), this.baseH(x, z + rr), this.baseH(x, z - rr)) - 0.12 * sc;
      objs.push({ t: "boulder", x, y, z, rot, sc, seed, keep: true });
      circles.push({ x, z, r: 0.92 * sc, kind: "rock", keep: true, shape: `rock:${seed % 3}`, sc, rot });
    }
    const nL = r.chance(0.7) ? 1 + (r.chance(0.5) ? 1 : 0) : 0;
    for (let i = 0; i < nL; i++) {
      const x = x0 + 4 + r.next() * (CH - 8), z = z0 + 4 + r.next() * (CH - 8), rot = r.range(0, 6.28), len = r.range(4.5, 8), seed = r.int(0, 1e9);
      if (!free(x, z, 9, 0.35, 9)) continue;
      const dx = Math.cos(rot) * len / 2, dz = Math.sin(rot) * len / 2;
      const ha = this.baseH(x - dx, z - dz), hb = this.baseH(x + dx, z + dz), hm = this.baseH(x, z);
      const rad = 0.38 + 0.2 * ((seed % 100) / 100);
      const pitch = Math.atan2(hb - ha, len);
      const y = Math.min((ha + hb) / 2, hm) + rad * 0.55;
      if (Math.abs(hm - (ha + hb) / 2) > 0.25) continue;
      objs.push({ t: "log", x, y, z, rot, sc: rad, seed, keep: false, pitch, len });
      for (let k = -2; k <= 2; k++) circles.push({ x: x + dx * k / 2.4, z: z + dz * k / 2.4, r: rad * 0.95, kind: "log" });
    }
    return { objs, circles };
  }

  tag() { return hash01(this.seed, 1); }
}
export { smoothstepD };
