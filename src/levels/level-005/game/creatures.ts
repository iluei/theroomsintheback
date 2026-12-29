// Deathmoths (drawn to the torch), the distant Beast of Level 5, and the outpost people.
import * as THREE from "three";
import { beastTexture, makeBeast } from "../../../shared/entities/beast";
import { lamp, makeMoth } from "../../../shared/entities/creature-models";
import { Builder, Part } from "./gfx";
import { emptyLayout, hash01, type NpcSpec } from "./core";

export interface CreatureCtx {
  px: number; pz: number; py: number; dt: number; t: number; torchOn: boolean; yaw: number; zone: "hotel" | "boiler";
  free: (x: number, z: number, r: number) => boolean; los: (x0: number, z0: number, x1: number, z1: number) => boolean;
  light: (x: number, y: number, z: number) => number; nests: { x: number; y: number; z: number }[]; npcs: NpcSpec[];
  hit: (kind: "moth", amt: number) => void; flutter: () => void; say: (m: string) => void; seed: number;
}
interface Moth { s: ReturnType<typeof makeMoth>; x: number; y: number; z: number; ph: number }
interface Swarm { key: string; nx: number; ny: number; nz: number; moths: Moth[]; hunt: number; bite: number }
interface Person { spec: NpcSpec; mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; x: number; z: number; tx: number; tz: number; wait: number; ph: number; yaw: number }

function figure(hue: number): THREE.BufferGeometry {
  const b = new Builder(false, emptyLayout()), p = new Part(0, 0, 3); b.begin(p); b.frame(0, 0, 0);
  const coat: [number, number, number] = hue > 0.4 ? [0.18, 0.26, 0.42] : [0.38, 0.17, 0.12];
  b.m("flat", [0.1, 0.09, 0.09]); b.tube([-0.09, 0, 0], [-0.09, 0.85, 0], 0.07, 6); b.tube([0.09, 0, 0], [0.09, 0.85, 0], 0.07, 6);
  b.m("flat", coat); b.lathe(0, 0, [[0.22, 0.7], [0.2, 1.0], [0.22, 1.3], [0.17, 1.5], [0.07, 1.58]], 10);
  b.tube([-0.22, 1.4, 0], [-0.26, 0.85, 0.05], 0.05, 6); b.tube([0.22, 1.4, 0], [0.26, 0.85, 0.05], 0.05, 6);
  b.m("flat", [0.72, 0.55, 0.44]); b.lathe(0, 0, [[0.0, 1.55], [0.09, 1.58], [0.1, 1.68], [0.08, 1.76], [0, 1.79]], 8);
  b.m("flat", [0.1, 0.08, 0.07]); b.lathe(0, 0, [[0.0, 1.7], [0.105, 1.7], [0.1, 1.79], [0, 1.82]], 8);
  const bk = p.buckets.get("flat")!, g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(bk.pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(bk.tint, 3));
  g.setIndex(bk.idx); return g;
}
export class Creatures {
  group = new THREE.Group();
  private swarms = new Map<string, Swarm>(); private mu = lamp(); private beastTex = beastTexture();
  private people = new Map<string, Person>(); private figs = new Map<number, THREE.BufferGeometry>();
  private beast: THREE.Sprite | null = null; private beastT = 90; private beastLife = 0; private beastX = 0; private beastZ = 0;
  constructor() {}
  update(c: CreatureCtx) {
    this.moths(c); this.folk(c); this.beastStep(c);
  }
  private moths(c: CreatureCtx) {
    const live = new Set<string>();
    for (const n of c.nests) {
      const d = Math.hypot(n.x - c.px, n.z - c.pz); if (d > 60) continue;
      const key = Math.round(n.x) + "," + Math.round(n.z); live.add(key);
      let s = this.swarms.get(key);
      if (!s) {
        s = { key, nx: n.x, ny: n.y, nz: n.z, moths: [], hunt: 0, bite: 0 };
        for (let i = 0; i < 6; i++) { const sp = makeMoth(this.mu); this.group.add(sp.g); s.moths.push({ s: sp, x: n.x, y: n.y - 0.3, z: n.z, ph: i * 1.7 }); }
        this.swarms.set(key, s);
      }
      const torchLure = c.torchOn && d < 24 && c.los(c.px, c.pz, s.nx, s.nz), near = d < 5.5;
      s.hunt = Math.max(0, Math.min(1, s.hunt + c.dt * (torchLure || near ? 0.6 : -0.25)));
      s.bite -= c.dt;
      for (const m of s.moths) {
        const home = s.hunt < 0.15;
        const tx = home ? s.nx + Math.cos(c.t * 0.7 + m.ph) * 1.2 : c.px + Math.cos(c.t * 3 + m.ph) * 0.5, tz = home ? s.nz + Math.sin(c.t * 0.6 + m.ph * 1.3) * 1.2 : c.pz + Math.sin(c.t * 2.6 + m.ph) * 0.5;
        const ty = home ? s.ny - 0.4 + Math.sin(c.t * 1.3 + m.ph) * 0.4 : c.py + 1.5 + Math.sin(c.t * 4 + m.ph) * 0.3;
        const sp = home ? 0.8 : 2.1; let dx = tx - m.x, dz = tz - m.z; const dl = Math.hypot(dx, dz) || 1; dx = (dx / dl) * Math.min(sp * c.dt, dl); dz = (dz / dl) * Math.min(sp * c.dt, dl);
        if (c.free(m.x + dx, m.z, 0.1)) m.x += dx; else m.ph += 0.3; if (c.free(m.x, m.z + dz, 0.1)) m.z += dz; else m.ph += 0.3;
        m.y += (ty - m.y) * Math.min(1, c.dt * 2);
        m.s.g.position.set(m.x, m.y, m.z); m.s.g.rotation.y = c.t * 2 + m.ph; m.s.wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * Math.sin(c.t * 38 + m.ph) * 0.9));
        this.mu.pos.set(c.px, c.py + 2, c.pz); this.mu.value = Math.min(1, 0.3 + c.light(m.x, m.y, m.z) * 0.7);
        if (!home && Math.hypot(m.x - c.px, m.z - c.pz) < 0.6 && Math.abs(m.y - (c.py + 1.4)) < 0.9 && s.bite <= 0) { s.bite = 0.6; c.hit("moth", 0.035); c.flutter(); }
      }
    }
    for (const [k, s] of [...this.swarms]) if (!live.has(k)) { for (const m of s.moths) this.drop(m); this.swarms.delete(k); }
  }
  private drop(m: Moth) { this.group.remove(m.s.g); m.s.g.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); }
  private folk(c: CreatureCtx) {
    const live = new Set<string>();
    for (const sp of c.npcs) {
      if (sp.role || Math.hypot(sp.x - c.px, sp.z - c.pz) > 45) continue; live.add(sp.id);
      let p = this.people.get(sp.id);
      if (!p) {
        const key = Math.round(sp.hue * 10); let g = this.figs.get(key); if (!g) { g = figure(sp.hue); this.figs.set(key, g); }
        const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), mesh = new THREE.Mesh(g, mat); this.group.add(mesh);
        p = { spec: sp, mesh, mat, x: sp.x, z: sp.z, tx: sp.x, tz: sp.z, wait: 1 + hash01(c.seed, sp.x, sp.z) * 4, ph: sp.x, yaw: Math.PI }; this.people.set(sp.id, p);
      }
      const near = Math.hypot(p.x - c.px, p.z - c.pz) < 3.2;
      if (sp.walk && !near) {
        if (Math.hypot(p.tx - p.x, p.tz - p.z) < 0.15) {
          p.wait -= c.dt;
          if (p.wait <= 0) {
            for (let k = 0; k < 8; k++) {
              const h = sp.home, nx = h.x0 + Math.random() * (h.x1 - h.x0), nz = h.z0 + Math.random() * (h.z1 - h.z0);
              let ok = c.free(nx, nz, 0.32); for (let s = 1; s < 8 && ok; s++) ok = c.free(p.x + ((nx - p.x) * s) / 8, p.z + ((nz - p.z) * s) / 8, 0.32);
              if (ok) { p.tx = nx; p.tz = nz; break; }
            }
            p.wait = 2 + Math.random() * 5;
          }
        } else {
          const dx = p.tx - p.x, dz = p.tz - p.z, l = Math.hypot(dx, dz), st = Math.min(l, 0.85 * c.dt), nx = p.x + (dx / l) * st, nz = p.z + (dz / l) * st;
          if (c.free(nx, nz, 0.3)) { p.x = nx; p.z = nz; p.yaw = Math.atan2(dx, dz); } else { p.tx = p.x; p.tz = p.z; }
        }
      }
      if (near) p.yaw = Math.atan2(c.px - p.x, c.pz - p.z);
      p.mesh.position.set(p.x, 0, p.z); p.mesh.rotation.y = p.yaw;
      const lv = Math.min(1.1, 0.12 + c.light(p.x, 1.2, p.z) * 0.9 + (c.torchOn ? 0.05 : 0)); p.mat.color.setScalar(lv);
    }
    for (const [k, p] of [...this.people]) if (!live.has(k)) { this.group.remove(p.mesh); p.mat.dispose(); this.people.delete(k); }
  }
  awake(): { x: number; z: number }[] { return [...this.people.values()]; }
  talk(px: number, pz: number): { name: string; line: string; who: Person } | null {
    let best: Person | null = null, bd = 2.6;
    for (const p of this.people.values()) { const d = Math.hypot(p.x - px, p.z - pz); if (d < bd) { bd = d; best = p; } }
    if (!best) return null; const L = best.spec.lines; const line = L[Math.floor(Math.random() * L.length)]; return { name: best.spec.name, line, who: best };
  }
  nearPerson(px: number, pz: number): string | null { for (const p of this.people.values()) if (Math.hypot(p.x - px, p.z - pz) < 2.6) return p.spec.name; return null; }
  private beastStep(c: CreatureCtx) {
    this.beastT -= c.dt;
    if (this.beast) {
      this.beastLife -= c.dt; const d = Math.hypot(this.beastX - c.px, this.beastZ - c.pz);
      const m = this.beast.material as THREE.SpriteMaterial; m.opacity = Math.max(0, Math.min(0.9, Math.min(this.beastLife, 1.5) * 0.6, (d - 22) / 6));
      if (this.beastLife <= 0 || d < 24) { this.group.remove(this.beast); m.dispose(); this.beast = null; this.beastT = 150 + Math.random() * 150; }
      return;
    }
    if (this.beastT > 0 || c.zone !== "hotel") return;
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    for (const dist of [48, 40, 34]) {
      const x = c.px + fx * dist, z = c.pz + fz * dist;
      if (c.free(x, z, 0.5) && c.los(c.px, c.pz, x, z)) {
        this.beast = makeBeast(this.beastTex); this.beast.position.set(x, 1.15, z);
        this.beastX = x; this.beastZ = z; this.beastLife = 6; this.group.add(this.beast); return;
      }
    }
    this.beastT = 10;
  }
  dispose() {
    for (const s of this.swarms.values()) for (const m of s.moths) this.drop(m);
    for (const p of this.people.values()) p.mat.dispose();
    for (const g of this.figs.values()) g.dispose();
    if (this.beast) (this.beast.material as THREE.Material).dispose();
    this.beastTex.dispose(); this.swarms.clear(); this.people.clear();
  }
}
