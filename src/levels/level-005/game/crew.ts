// House Keeping's people, the expedition teams and what happens at the camp.
import * as THREE from "three";
import { person, type Person } from "../../level-001/game/people";
import { dodge } from "../../../shared/people/dodge";
import { lamp, makeMoth } from "../../../shared/entities/creature-models";
import type { NpcSpec } from "./core";

export interface Post { key: string; ox: number; oz: number; arms: number[] }
export interface CrewCtx {
  px: number; pz: number; dt: number; t: number; torchOn: boolean; post: Post | null; npcs: NpcSpec[];
  free: (x: number, z: number, r: number) => boolean; light: (x: number, y: number, z: number) => number; say: (m: string) => void;
  chime: () => void; flutter: () => void;
}
type P = [number, number];
interface Member { spec: NpcSpec; body: Person; mat: THREE.MeshBasicMaterial; x: number; z: number; path: P[]; wait: number; look: number; speed: number; temp: boolean; done?: (m: Member) => void }

const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1], SIDE = ["east", "south", "west", "north"];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const team = () => 1 + Math.floor(Math.random() * 6);
const OUT = ["Heading out. Keep my cot.", "If we're not back by the next meal, save us one anyway.", "Chalk, rope, water. Good."];
const BACK = ["We found a corridor with no doors. None. We left fast.", "Counted a hundred and six rooms. There were ninety this morning.", "Heard a party through the wall. Nobody knocked, don't worry.", "Something big at the far end of a long hall. We didn't go and look.", "Boiler Room's running hot. Bring extra water."];
const GRID = 0.5, HALF = 18, N = (HALF * 2) / GRID;

export class Crew {
  group = new THREE.Group();
  private list = new Map<string, Member>(); private post: Post | null = null; private grid = new Int8Array(N * N);
  private next = 12; private turn = 0; private script: [number, () => void][] = []; private clock = 0; private serial = 0; private gift = false;
  private moths: ReturnType<typeof makeMoth>[] = []; private mothAt: P = [0, 0]; private mu = lamp();

  private spawn(spec: NpcSpec, temp = false): Member {
    const body = person(spec.role!, spec.pose ?? "stand", spec.x, spec.z, spec.yaw ?? 0, this.serial++, spec.role === "heavy");
    let mat: THREE.MeshBasicMaterial | null = null;
    body.g.traverse((o) => { if (o instanceof THREE.Mesh) { mat ??= (o.material as THREE.MeshBasicMaterial).clone(); o.material = mat; } });
    this.group.add(body.g);
    const m: Member = { spec, body, mat: mat!, x: spec.x, z: spec.z, path: [], wait: Math.random() * 4, look: 0, speed: 1.05, temp };
    this.list.set(spec.id, m); return m;
  }
  private remove(m: Member) { this.group.remove(m.body.g); m.body.g.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); m.mat.dispose(); this.list.delete(m.spec.id); }
  private clear() { for (const m of [...this.list.values()]) this.remove(m); this.script = []; this.endMoths(); this.grid.fill(0); }

  private open(c: CrewCtx, i: number, j: number) {
    if (i < 0 || j < 0 || i >= N || j >= N) return false;
    const k = j * N + i;
    if (!this.grid[k]) this.grid[k] = c.free(this.post!.ox - HALF + (i + 0.5) * GRID, this.post!.oz - HALF + (j + 0.5) * GRID, 0.3) ? 1 : -1;
    return this.grid[k] === 1;
  }
  private send(c: CrewCtx, m: Member, to: P, done?: (m: Member) => void) {
    const o = this.post!, cell = (v: number, mid: number) => Math.floor((v - mid + HALF) / GRID);
    const start = cell(m.z, o.oz) * N + cell(m.x, o.ox), bi = cell(to[0], o.ox), bj = cell(to[1], o.oz), goal = bj * N + bi;
    const par = new Int32Array(N * N).fill(-1), q = [start]; par[start] = start;
    if (this.open(c, bi, bj)) for (let h = 0; h < q.length && par[goal] < 0; h++) {
      const i = q[h] % N, j = (q[h] / N) | 0;
      for (let d = 0; d < 4; d++) { const a = i + DX[d], b = j + DZ[d], k = b * N + a; if (this.open(c, a, b) && par[k] < 0) { par[k] = q[h]; q.push(k); } }
    }
    m.path = [];
    if (par[goal] >= 0) for (let k = goal; k !== start; k = par[k]) m.path.unshift([o.ox - HALF + ((k % N) + 0.5) * GRID, o.oz - HALF + (((k / N) | 0) + 0.5) * GRID]);
    m.done = done; if (!m.path.length) done?.(m);
  }
  private at(u: number, v: number): P { return [this.post!.ox + u, this.post!.oz + v]; }
  private gate(d: number, side = 0, dist = 15): P { return this.at(DX[d] * dist + DZ[d] * side, DZ[d] * dist + DX[d] * side); }

  private after(s: number, f: () => void) { this.script.push([this.clock + s, f]); }
  private pa(c: CrewCtx, line: string) {
    c.chime(); c.say("PA: " + line);
    if (typeof speechSynthesis !== "undefined") { const u = new SpeechSynthesisUtterance(line); u.rate = 0.9; u.pitch = 0.8; u.volume = 0.5; speechSynthesis.speak(u); }
  }
  private visitor(role: "explorer" | "resident", name: string, at: P, lines: string[]) {
    const m = this.spawn({ id: `t${this.serial}`, x: at[0], z: at[1], name, lines, hue: 0.6, walk: true, role, pose: "walk", home: { x0: 0, z0: 0, x1: 0, z1: 0 } }, true);
    m.speed = 1.3; return m;
  }
  private depart(c: CrewCtx) {
    const d = pick(this.post!.arms), no = team();
    this.pa(c, `Expedition team ${no} heading out by the ${SIDE[d]} hall.`);
    for (let k = 0; k < 3; k++) this.after(1 + k * 1.3, () => this.send(c, this.visitor("explorer", `Team ${no} explorer`, this.at(k - 1, 1), OUT), this.gate(d, (k % 2) - 0.5), (x) => this.remove(x)));
    this.after(5, () => c.say(`Team ${no}: "${pick(OUT)}"`));
  }
  private arrive(c: CrewCtx, found = false) {
    const d = pick(this.post!.arms), no = team(), lines = found ? ["A whole subsection we'd lost track of. Level 5.5. It's real."] : BACK;
    this.pa(c, found ? "Search and recovery team returning. Archive, please stand by." : `Expedition team ${no} returning by the ${SIDE[d]} hall.`);
    for (let k = 0; k < 3; k++) this.after(2 + k * 1.4, () => this.send(c, this.visitor("explorer", `Team ${no} explorer`, this.gate(d, (k % 2) - 0.5), lines), this.at(-1.6 + k * 0.4, 4 + k), (x) => {
      if (k === 0) c.say(`${x.spec.name}: "${pick(lines)}"`);
      this.after(22 + k * 2, () => this.send(c, x, this.at(1.6, 1 + k), (y) => this.after(8, () => this.remove(y))));
    }));
  }
  private radio(c: CrewCtx) {
    const no = team(), a = pick([[`Team ${no}, checking in. We're at a door marked with our own names.`, "Don't open it. Chalk it and come home."], [`Team ${no}. It's very hot down here. Valve wheels everywhere.`, "Drink, then turn round. That's an order."], [`Team ${no}. The music stopped.`, "...Walk. Don't run. Call again in five."]]);
    c.say(`Radio: "${a[0]}"`); this.after(4.5, () => c.say(`Operator: "${a[1]}"`));
  }
  private meal(c: CrewCtx) {
    this.pa(c, "Cafeteria is serving. Wash your hands, then queue.");
    [...this.list.values()].filter((m) => m.spec.walk && !m.temp).slice(0, 4).forEach((m, k) => this.send(c, m, this.at(3.6 + k * 1.1, -6.8), (x) => { x.wait = 15; }));
    this.after(9, () => c.say('Cook: "One cup each. I can count."'));
  }
  private supplyRun(c: CrewCtx) {
    const d = pick(this.post!.arms);
    this.pa(c, "Supply run is leaving from stores.");
    for (let k = 0; k < 2; k++) this.after(1 + k * 1.5, () => this.send(c, this.visitor("explorer", "Supply runner", this.at(-5 - k, 7.6), ["Sheets and ration tins for a party down the hall."]), this.gate(d, k - 0.5), (x) => this.remove(x)));
  }
  private drop(c: CrewCtx, name: string, role: "explorer" | "resident", line: string, to: P, speed: number, there: () => void) {
    const d = pick(this.post!.arms), m = this.visitor(role, name, this.gate(d), [line]); m.speed = speed;
    this.send(c, m, to, (x) => { there(); this.after(20, () => this.send(c, x, this.gate(d), (y) => this.remove(y))); });
  }
  private newcomer(c: CrewCtx) {
    this.pa(c, "New wanderer arriving. Someone go and greet them.");
    this.drop(c, "New arrival", "resident", "The lift just opened and it was hallway. Is this safe?", this.at(-2, 3), 0.9, () => c.say('Archivist: "Name first, then where you came in. Then you can sit."'));
  }
  private injured(c: CrewCtx) {
    this.pa(c, "Medic to the tents. One walking wounded coming in.");
    this.drop(c, "Scalded explorer", "explorer", "Steam pipe. I'm fine. It's only most of my arm.", this.at(2, 6), 0.75, () => c.say('Medic: "Sit. Cold water first, then you can be brave."'));
    const medic = [...this.list.values()].find((o) => o.spec.name === "M.E.G. medic"); if (medic) this.send(c, medic, this.at(2, 4.8), (x) => { x.wait = 25; });
  }
  private water(c: CrewCtx) {
    this.pa(c, "Boiler Room detail is back with water.");
    this.drop(c, "Boiler detail", "explorer", "Filled every bottle we had. The pipes don't run dry.", this.at(2.6, -7), 1.3, () => { this.gift = true; c.say('Cook: "Fresh batch. Come here if you want one."'); });
  }
  private moth(c: CrewCtx) {
    const d = pick(this.post!.arms);
    this.pa(c, `Deathmoths at the ${SIDE[d]} hall. Guards, respond. Everyone else, torches off.`);
    this.mothAt = this.gate(d, 0, 9.5);
    for (let k = 0; k < 4; k++) { const s = makeMoth(this.mu); this.group.add(s.g); this.moths.push(s); }
    this.after(5, () => c.say('Guard: "Flash in three. Look away!"'));
    this.after(12, () => { this.endMoths(); this.pa(c, "Hall is clear. Stand easy."); });
  }
  private endMoths() {
    for (const { g } of this.moths) { this.group.remove(g); g.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); }
    this.moths = [];
  }
  event(c: CrewCtx) {
    const all = [() => this.depart(c), () => this.arrive(c), () => this.radio(c), () => this.meal(c), () => this.supplyRun(c), () => this.newcomer(c), () => this.water(c), () => this.moth(c), () => this.injured(c), () => this.arrive(c, true)];
    all[this.turn++ % all.length]();
  }

  update(c: CrewCtx) {
    const near = c.post && Math.hypot(c.post.ox - c.px, c.post.oz - c.pz) < 40 ? c.post : null;
    if (near?.key !== this.post?.key) { this.clear(); this.post = near; this.next = 12; this.turn = 0; }
    if (!this.post) return;
    for (const sp of c.npcs) if (sp.role && sp.id.startsWith(`n${this.post.key},`) && !this.list.has(sp.id)) this.spawn(sp);
    this.clock += c.dt;
    const inside = Math.max(Math.abs(c.px - this.post.ox), Math.abs(c.pz - this.post.oz)) < 14;
    if (inside && this.post.arms.length && (this.next -= c.dt) <= 0) { this.next = 30 + Math.random() * 20; this.event(c); }
    const due = this.script.filter((s) => s[0] <= this.clock); this.script = this.script.filter((s) => s[0] > this.clock); for (const s of due) s[1]();
    this.moths.forEach((s, i) => { s.g.position.set(this.mothAt[0] + Math.cos(c.t * 2 + i * 1.7) * 1.4, 2.2 + Math.sin(c.t * 3 + i) * 0.5, this.mothAt[1] + Math.sin(c.t * 2.4 + i * 2) * 1.4); s.wings.forEach((w, k) => (w.rotation.z = (k ? -1 : 1) * Math.sin(c.t * 38 + i) * 0.9)); });
    if (this.moths.length) { this.mu.pos.set(c.px, 2, c.pz); this.mu.value = 0.8; if (Math.random() < c.dt) c.flutter(); }
    const crowd = [...this.list.values()].filter((m) => m.spec.pose !== "lie" && m.spec.pose !== "sit");
    for (const m of [...this.list.values()]) this.step(c, m, crowd);
  }
  private step(c: CrewCtx, m: Member, crowd: Member[]) {
    const { body: p, spec } = m, d = Math.hypot(m.x - c.px, m.z - c.pz), t = c.t + p.phase;
    m.look = Math.max(0, m.look - c.dt);
    let moving = false;
    if (spec.walk && m.look === 0 && d > 0.9) {
      if (m.path.length) {
        const dx = m.path[0][0] - m.x, dz = m.path[0][1] - m.z, l = Math.hypot(dx, dz), st = Math.min(l, m.speed * c.dt);
        if (l < 0.15) { m.path.shift(); moving = true; if (!m.path.length) { const f = m.done; m.done = undefined; f?.(m); if (!this.list.has(spec.id)) return; } }
        else {
          let next = dodge(m, crowd, dx, dz, st, (x, z) => (c.free(x, z, 0.25) ? [x, z] : [m.x, m.z]));
          if (!next || Math.hypot(next[0] - m.x, next[1] - m.z) < 0.002) { if ((m.wait += c.dt) > 1.2) next = [m.x + (dx / l) * st, m.z + (dz / l) * st]; } else m.wait = 0;
          if (next) {
            const turn = Math.atan2(dx, dz) - p.g.rotation.y;
            p.g.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, c.dt * 7);
            m.x = next[0]; m.z = next[1]; moving = true;
          }
        }
      } else if (!m.temp && (m.wait -= c.dt) <= 0) { this.send(c, m, this.at((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18)); m.wait = 2 + Math.random() * 5; }
    }
    if (moving) p.phase += c.dt * 5.2 * (m.speed / 1.05);
      if (spec.pose !== "lie") {
        const to = Math.atan2(c.px - m.x, c.pz - m.z) - p.g.rotation.y;
        const want = m.look > 0 ? Math.max(-1, Math.min(1, Math.atan2(Math.sin(to), Math.cos(to)))) : Math.sin(c.t * 0.23 + p.phase) * 0.25;
        p.head.rotation.y += (want - p.head.rotation.y) * Math.min(1, c.dt * 3);
      }
      if (spec.walk) {
        p.g.position.set(m.x, moving ? Math.abs(Math.cos(p.phase)) * 0.025 : 0, m.z);
        p.legs.forEach((l, i) => { l.rotation.x = moving ? Math.sin(p.phase + i * Math.PI) * 0.45 : 0; l.children[1].rotation.x = moving ? Math.max(0, -Math.cos(p.phase + i * Math.PI)) * 0.7 : 0; });
        p.arms.forEach((a, i) => (a.rotation.x = moving ? -Math.sin(p.phase + i * Math.PI) * 0.3 : 0));
      } else if (spec.pose === "sit") p.arms.forEach((a, i) => (a.rotation.x = -0.75 + Math.sin(t * (spec.role === "staff" ? 7 : 1.3) + i * 2) * (spec.role === "staff" ? 0.04 : 0.15)));
      else if (spec.pose === "stand") p.arms.forEach((a, i) => (a.rotation.x = Math.sin(t * 0.7 + i) * 0.05));
      m.mat.color.setScalar(Math.min(1.1, 0.2 + c.light(m.x, 1.2, m.z) * 0.9 + (c.torchOn ? 0.05 : 0)));
  }
  private nearest(px: number, pz: number): Member | null {
    let best: Member | null = null, bd = 2.4;
    for (const m of this.list.values()) { const d = Math.hypot(m.x - px, m.z - pz); if (d < bd) { bd = d; best = m; } }
    return best;
  }
  near(px: number, pz: number) { return this.nearest(px, pz)?.spec.name ?? null; }
  chatter(px: number, pz: number) {
    let d = 99; for (const m of this.list.values()) if (m.spec.pose !== "lie") d = Math.min(d, Math.hypot(m.x - px, m.z - pz));
    return Math.max(0, Math.min(1, (10 - d) / 6));
  }
  awake(): { x: number; z: number }[] { return [...this.list.values()].filter((m) => m.spec.pose !== "lie"); }
  talk(px: number, pz: number, give: () => boolean): { name: string; line: string; who: Member } | null {
    const m = this.nearest(px, pz); if (!m) return null;
    m.look = 4;
    if (m.spec.role === "cook" && this.gift && give()) { this.gift = false; return { name: m.spec.name, line: "Here. Drink it slow. (Almond Water)", who: m }; }
    return { name: m.spec.name, line: pick(m.spec.lines), who: m };
  }
  get size() { return this.list.size; }
  dispose() { this.clear(); if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); }
}
