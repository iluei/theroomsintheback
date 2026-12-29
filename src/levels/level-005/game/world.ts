// Endless seeded node graph. Units = hubs (one per node) and arms (one per edge). Every node connects to the origin, so every exit is reachable.
import { Builder, Part } from "./gfx";
import { DX, DZ, P, emptyLayout, hash32, hash01, type Layout, type V3 } from "./core";
import { armParts, ARM_NAMES, WIDE, NARROW, type ArmKind, type ArmSpec, type PartFn } from "./hotel";
import { hubParts, type Feature, type HubSpec } from "./hubs";
import { HALL_THEMES, GRAND_THEMES } from "./halls";
import { boilerArmParts, boilerHubParts, type BoilerArm, type BoilerHub } from "./boiler";

export interface Unit { key: string; kind: "hub" | "arm"; i: number; j: number; d: number; bounds: [number, number, number, number]; parts: PartFn[] }
export interface WorldLook { fog: V3; fogD: number; amb: V3; exp: number }
const fdiv = (a: number, b: number) => Math.floor(a / b);
const a0 = (i: number, j: number) => i === 0 && j === 0;
const HUB_SIZE: Record<HubSpec["kind"], [number, number, number]> = { lobby: [12, 12, 7.4], beverly: [12, 16, 4.6], hall: [8, 8, 5.6], outpost: [8, 8, 5.6], grand: [16, 16, 9.5] };
const WALL_TINTS: V3[] = [[1, 0.93, 0.78], [0.76, 0.86, 0.72], [0.74, 0.8, 0.95], [1, 0.76, 0.68], [0.96, 0.85, 0.56], [0.86, 0.74, 0.86]];
const CARPETS: (V3 | null)[] = [null, [0.14, 0.4, 0.26], [0.16, 0.24, 0.55], null, [0.55, 0.36, 0.12], [0.38, 0.1, 0.34]];

export class World {
  private layouts = new Map<string, Layout>();
  private units = new Map<string, Unit>();
  readonly look: WorldLook;
  constructor(public seed: number, public zone: "hotel" | "boiler" | "room") {
    this.look = zone !== "boiler" ? { fog: [0.07, 0.04, 0.018], fogD: 0.0118, amb: [0.13, 0.1, 0.07], exp: 1.7 } : { fog: [0.05, 0.035, 0.022], fogD: 0.018, amb: [0.14, 0.135, 0.125], exp: 1.75 };
  }
  private h(...a: number[]) { return hash32(this.seed, ...a); }
  private treeAxis(i: number, j: number): number { if (j === 0) return 0; if (i === 0) return 1; return this.h(1, i, j) & 1; }
  private treeNeighbour(i: number, j: number): [number, number] | null {
    if (i === 0 && j === 0) return null;
    return this.treeAxis(i, j) === 0 ? [i - Math.sign(i), j] : [i, j - Math.sign(j)];
  }
  edgeOpen(i: number, j: number, d: number): boolean {
    const a: [number, number] = [i, j], c: [number, number] = [i + (d === 0 ? 1 : 0), j + (d === 1 ? 1 : 0)];
    const ta = this.treeNeighbour(a[0], a[1]), tc = this.treeNeighbour(c[0], c[1]);
    if ((ta && ta[0] === c[0] && ta[1] === c[1]) || (tc && tc[0] === a[0] && tc[1] === a[1])) return true;
    return hash01(this.seed, 2, i, j, d) < (this.zone === "hotel" ? 0.42 : 0.3);
  }
  private blockPick(tag: number, S: number, off: number, bx: number, bz: number, avoid: (i: number, j: number) => boolean): [number, number] {
    for (let k = 0; k < 12; k++) {
      const i = bx * S + off + (this.h(tag, bx, bz, k, 1) % S), j = bz * S + off + (this.h(tag, bx, bz, k, 2) % S);
      if (!avoid(i, j)) return [i, j];
    }
    return [bx * S + 3, bz * S + 3];
  }
  private bevAt(i: number, j: number): boolean { const p = this.blockPick(10, 4, 0, fdiv(i, 4), fdiv(j, 4), (a, b) => a === 0 && (b === 0 || b === -1)); return p[0] === i && p[1] === j; }
  private outAt(i: number, j: number): boolean { const p = this.blockPick(11, 5, -2, fdiv(i + 2, 5), fdiv(j + 2, 5), (a, b) => (a === 0 && (b === 0 || b === -1)) || this.bevAt(a, b)); return p[0] === i && p[1] === j; }
  private grandAt(i: number, j: number): boolean {
    if (i === 0 && j === -1) return true;
    const p = this.blockPick(12, 3, 1, fdiv(i - 1, 3), fdiv(j - 1, 3), (a, b) => (a === 0 && b === 0) || this.bevAt(a, b) || this.outAt(a, b));
    return p[0] === i && p[1] === j && !a0(i, j) && !this.bevAt(i, j) && !this.outAt(i, j);
  }
  private static FEATS: { f: Feature; S: number; off: number }[] = [{ f: "stairs", S: 5, off: 0 }, { f: "elevator", S: 5, off: 1 }, { f: "door9", S: 6, off: -1 }, { f: "metal98", S: 6, off: 2 }];
  private featPick(n: number, bx: number, bz: number): [number, number] {
    const F = World.FEATS[n];
    return this.blockPick(20 + n, F.S, F.off, bx, bz, (a, b) => (a === 0 && b === 0) || this.bevAt(a, b) || this.outAt(a, b) || this.grandAt(a, b) || this.featAtUpTo(a, b, n));
  }
  private featAtUpTo(i: number, j: number, n: number): boolean {
    for (let k = 0; k < n; k++) { const F = World.FEATS[k], p = this.featPick(k, fdiv(i - F.off, F.S), fdiv(j - F.off, F.S)); if (p[0] === i && p[1] === j) return true; }
    return false;
  }
  featureAt(i: number, j: number): Feature {
    for (let k = 0; k < World.FEATS.length; k++) { const F = World.FEATS[k], p = this.featPick(k, fdiv(i - F.off, F.S), fdiv(j - F.off, F.S)); if (p[0] === i && p[1] === j) return F.f; }
    return null;
  }
  hubKind(i: number, j: number): HubSpec["kind"] {
    if (i === 0 && j === 0) return "lobby";
    if (this.bevAt(i, j)) return "beverly";
    if (this.outAt(i, j) && this.subAt(i, j) === "meg") return "outpost";
    if (this.grandAt(i, j)) return "grand";
    return "hall";
  }
  private armKind(i: number, j: number, d: number): ArmKind | null {
    if (!this.edgeOpen(i, j, d)) return null;
    const k0 = this.hubKind(i, j), k1 = this.hubKind(i + (d === 0 ? 1 : 0), j + (d === 1 ? 1 : 0));
    if (k0 === "beverly" || k1 === "beverly" || k0 === "outpost" || k1 === "outpost") return "guest";
    const pick = this.h(3, i, j, d);
    if (k0 === "lobby" || k1 === "lobby") return d === 1 && i === 0 && j === -1 ? "gallery" : WIDE[pick % WIDE.length];
    if (k0 === "grand" || k1 === "grand") return WIDE[pick % WIDE.length];
    return pick & 16 ? WIDE[pick % WIDE.length] : NARROW[pick % NARROW.length];
  }
  private subAt(i: number, j: number): "meg" | "none" { return (Math.floor((i + 2) / 5) === 0 && Math.floor((j + 2) / 5) === 0) || this.h(5, i, j) % 10 < 6 ? "meg" : "none"; }
  private sizeAt(i: number, j: number): [number, number, number] { const k = this.hubKind(i, j); return k === "outpost" && this.subAt(i, j) === "meg" ? [11, 11, 5.6] : HUB_SIZE[k]; }
  armOf(i: number, j: number, dir: number): ArmKind | null {
    if (dir === 0) return this.armKind(i, j, 0); if (dir === 1) return this.armKind(i, j, 1);
    if (dir === 2) return this.armKind(i - 1, j, 0); return this.armKind(i, j - 1, 1);
  }
  hubSpec(i: number, j: number): HubSpec {
    const kind = this.hubKind(i, j), size = this.sizeAt(i, j);
    let feature: Feature = kind === "hall" ? this.featureAt(i, j) : null;
    const sub = this.subAt(i, j);
    if (kind === "outpost" && sub === "meg") feature = "hk";
    const arms = [0, 1, 2, 3].map((d) => this.armOf(i, j, d));
    const bw = this.h(6, i, j) % 4, bd = [1.0, 0, 0, 0]; void bd;
    const slots = (bw % 2 === 0 ? 16 : 12); const choices: number[] = []; for (let t = -slots + 2; t < slots - 0.1; t += 4) if (!(arms[bw] && Math.abs(t) < 2.1)) choices.push(t);
    const bevDoor = bw * 100 + choices[this.h(7, i, j) % choices.length];
    const theme = kind === "hall" ? (feature ? 0 : this.h(50, i, j) % HALL_THEMES.length) : kind === "grand" ? (i === 0 && j === -1 ? 0 : this.h(51, i, j) % GRAND_THEMES.length) : 0;
    const pal = kind === "hall" || kind === "grand" ? this.h(52, i, j) % WALL_TINTS.length : 0;
    return { theme, wall: WALL_TINTS[pal], carpet: kind === "grand" && theme === 0 ? [0.5, 0.08, 0.14] : CARPETS[pal], kind, hx: size[0], hz: size[1], H: size[2], arms, ox: i * P, oz: j * P, i, j, seed: this.h(8, i, j), feature, fd: this.h(9, i, j) % 4, sub, bevDoor };
  }
  private bHub(i: number, j: number): BoilerHub {
    const far = Math.max(Math.abs(i), Math.abs(j)), fx = this.h(40) % 4, forced = [[6, 0], [0, 6], [-6, 0], [0, -6]][fx];
    const deep = (i === forced[0] && j === forced[1]) || (far >= 7 && hash01(this.seed, 41, i, j) < 0.12);
    return { i, j, ox: i * P, oz: j * P, arms: [0, 1, 2, 3].map((d) => (d === 0 ? this.edgeOpen(i, j, 0) : d === 1 ? this.edgeOpen(i, j, 1) : d === 2 ? this.edgeOpen(i - 1, j, 0) : this.edgeOpen(i, j - 1, 1))), seed: this.h(42, i, j), kind: i === 0 && j === 0 ? "start" : deep ? "deep" : "basement" };
  }
  hubKey(i: number, j: number) { return `h,${i},${j}`; }
  armKey(i: number, j: number, d: number) { return `a,${i},${j},${d}`; }
  unit(key: string): Unit {
    let u = this.units.get(key); if (u) return u;
    const [t, si, sj, sd] = key.split(","), i = +si, j = +sj, d = +(sd ?? 0);
    if (t === "h") {
      if (this.zone === "boiler") { const h = this.bHub(i, j); u = { key, kind: "hub", i, j, d: 0, bounds: [h.ox - 16, h.oz - 16, h.ox + 16, h.oz + 16], parts: boilerHubParts(h) }; }
      else { const s = this.hubSpec(i, j); u = { key, kind: "hub", i, j, d: 0, bounds: [s.ox - s.hx - (s.hx === 8 || s.hx === 11 ? 7 : 0), s.oz - s.hz - (s.hx === 8 || s.hx === 11 ? 7 : 0), s.ox + s.hx + (s.hx === 8 || s.hx === 11 ? 7 : 0), s.oz + s.hz + (s.hx === 8 || s.hx === 11 ? 7 : 0)], parts: hubParts(s) }; }
    } else {
      const half = (ii: number, jj: number) => (this.zone === "boiler" ? 16 : this.sizeAt(ii, jj)[d === 0 ? 0 : 1]);
      const a0 = half(i, j), a1 = half(i + (d === 0 ? 1 : 0), j + (d === 1 ? 1 : 0)), ox = i * P, oz = j * P;
      const bounds: [number, number, number, number] = d === 0 ? [ox + a0, oz - 4, ox + P - a1, oz + 4] : [ox - 4, oz + a0, ox + 4, oz + P - a1];
      if (this.zone === "boiler") { const arm: BoilerArm = { i, j, d: d as 0 | 1, a0, a1, seed: this.h(43, i, j, d), ox, oz }; u = { key, kind: "arm", i, j, d, bounds, parts: boilerArmParts(arm) }; }
      else { const spec: ArmSpec = { kind: this.armKind(i, j, d)!, i, j, d: d as 0 | 1, a0, a1, seed: this.h(44, i, j, d), ox, oz }; u = { key, kind: "arm", i, j, d, bounds, parts: armParts(spec) }; }
    }
    this.units.set(key, u); return u;
  }
  layout(key: string): Layout {
    let l = this.layouts.get(key); if (l) return l;
    l = emptyLayout(); const u = this.unit(key), b = new Builder(true, l); b.begin(new Part(0, 0, 0));
    for (const f of u.parts) f(b);
    this.layouts.set(key, l); return l;
  }
  private edgeKeys(i: number, j: number): string[] {
    const o: string[] = [];
    if (this.edgeOpen(i, j, 0)) o.push(this.armKey(i, j, 0)); if (this.edgeOpen(i, j, 1)) o.push(this.armKey(i, j, 1));
    if (this.edgeOpen(i - 1, j, 0)) o.push(this.armKey(i - 1, j, 0)); if (this.edgeOpen(i, j - 1, 1)) o.push(this.armKey(i, j - 1, 1));
    return o;
  }
  needed(x: number, z: number, R = 1): string[] {
    const ci = Math.round(x / P), cj = Math.round(z / P), out = new Set<string>(), score = new Map<string, number>();
    for (let a = -R; a <= R; a++) for (let c = -R; c <= R; c++) {
      const i = ci + a, j = cj + c; out.add(this.hubKey(i, j)); for (const k of this.edgeKeys(i, j)) out.add(k);
    }
    for (const k of out) { const b = this.unit(k).bounds; score.set(k, Math.hypot((b[0] + b[2]) / 2 - x, (b[1] + b[3]) / 2 - z)); }
    return [...out].sort((p, q) => score.get(p)! - score.get(q)!);
  }
  near(x0: number, z0: number, x1: number, z1: number): string[] {
    const out: string[] = [];
    for (let i = fdiv(x0, P) - 1; i <= fdiv(x1, P) + 1; i++) for (let j = fdiv(z0, P) - 1; j <= fdiv(z1, P) + 1; j++) {
      for (const k of [this.hubKey(i, j), ...this.edgeKeys(i, j)]) { const b = this.unit(k).bounds; if (b[2] >= x0 && b[0] <= x1 && b[3] >= z0 && b[1] <= z1 && !out.includes(k)) out.push(k); }
    }
    return out;
  }
  spawn(): { x: number; z: number; yaw: number } { return this.zone === "hotel" ? { x: 0, z: 9, yaw: 0 } : { x: 0, z: 10.5, yaw: Math.PI }; }
  prune(px: number, pz: number) {
    const keep = new Set(this.needed(px, pz, 2));
    for (const k of [...this.layouts.keys()]) if (!keep.has(k)) this.layouts.delete(k);
    for (const k of [...this.units.keys()]) if (!keep.has(k) && this.units.size > 200) this.units.delete(k);
  }
  placeAt(x: number, z: number): string {
    const i = Math.round(x / P), j = Math.round(z / P);
    if (this.zone === "boiler") { const hx = Math.abs(x - i * P) < 16 && Math.abs(z - j * P) < 16; return hx ? "Boiler Room  -  boiler cellar" : "Boiler Room  -  engine aisle"; }
    const s = this.hubSpec(i, j);
    if (Math.abs(x - s.ox) <= s.hx && Math.abs(z - s.oz) <= s.hz) return s.kind === "lobby" ? "Grand Lobby" : s.kind === "grand" ? GRAND_THEMES[s.theme] : s.kind === "beverly" ? "The Beverly Room" : s.kind === "outpost" ? "M.E.G. Outpost 'House Keeping'" : HALL_THEMES[s.theme];
    const d = Math.abs(x - s.ox) > Math.abs(z - s.oz) ? (x > s.ox ? 0 : 2) : z > s.oz ? 1 : 3; const k = s.arms[d];
    return k ? ARM_NAMES[k] : "Guest corridor";
  }
  find(kind: string, fromI = 0, fromJ = 0): { x: number; z: number; yaw: number } | null {
    for (let r = 0; r < 40; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) {
      if (Math.max(Math.abs(a), Math.abs(c)) !== r) continue; const i = fromI + a, j = fromJ + c;
      if (this.zone === "boiler") { const h = this.bHub(i, j); if (h.kind === kind) return { x: h.ox, z: h.oz + 10, yaw: 0 }; continue; }
      const s = this.hubSpec(i, j);
      const ok = kind === "stairs" || kind === "elevator" || kind === "door9" || kind === "metal98" ? s.feature === kind : kind === "hk" ? s.feature === "hk" : s.kind === kind;
      if (ok) return { x: s.ox, z: s.oz + (s.kind === "beverly" ? 12 : s.kind === "lobby" ? 9 : s.kind === "grand" ? 11 : 6.5), yaw: 0 };
    }
    return null;
  }
  featureSpot(i: number, j: number): { x: number; z: number; yaw: number } | null {
    const s = this.hubSpec(i, j); if (!s.feature) return null;
    const d = s.fd, nx = -DX[d], nz = -DZ[d], px = DZ[d] === 0 ? 0 : 1; void px;
    return { x: s.ox + DX[d] * (s.hx - 3) + nx * 0, z: s.oz + DZ[d] * (s.hz - 3), yaw: Math.atan2(DX[d], DZ[d]) + Math.PI + 0 * nz };
  }
}
