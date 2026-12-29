import { talkReady } from "../../../shared/people/talk";
import { discover } from "../../../shared/outposts/outposts";
import { dodge } from "../../../shared/people/dodge";
import crowdUrl from "../../../shared/ambience/crowd-talk.mp3";
import { sign } from "../../../shared/objects/signs";
import { outskirts } from "../../../shared/outposts/outskirts";
// M.E.G. Base Omega: the people in it, its PA, the lookouts and the rare break-in.
// It is an office settlement, so movement goes door to door through the rooms, with a short A* inside each one.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BM } from "./core";
import type { Room, World } from "./world";
import { person, type Person } from "../../level-001/game/people";
import { makeNav } from "../../level-001/game/nav";
import { lamp, makeHound, HOUND_BITE } from "../../../shared/entities/creature-models";

export interface OmegaHost {
  growl: (x: number, z: number) => void;
  gunshot: (x: number, z: number) => void;
  voice: (x: number, z: number, who: object, text: string) => void;
  say(m: string, secs?: number): void;
  free(x: number, z: number, r: number): boolean;
  los(x0: number, z0: number, x1: number, z1: number): boolean;
  built(bi: number, bj: number): boolean;
}
type P2 = [number, number];
interface Link { a: string; b: string; ap: P2; bp: P2 }
interface Agent { p: Person; path: P2[]; wait: number; speed: number; home: P2; kind: "resident" | "post" | "patrol" | "squad"; cool: number; talk: number; goal?: P2; shots?: number; wait2?: number; kneel?: boolean; stuck?: number; extra?: boolean; scared?: boolean }

const PA = [
  "Morning shift, your desks are your desks. Please stop swapping chairs.", "Archive needs two more typists in the west rooms.", "Coolers are refilled. Two cups each, then make room.",
  "Database will be restarting. Save your work, then save it again.", "New arrivals, the hospitality desk has blankets and a seat.", "Whoever took the good stapler, records would like a word.",
  "Overseer meeting in ten minutes. Please hold questions until after.", "Sleeping areas are quiet areas. Take your conversations to the break room.", "Do not remove boards from windows. Not to check. Not once.",
  "Stairwell teams, sign out before you go and sign in when you're back.", "Level reports are due. Unreadable handwriting will be returned.", "Medical has plasters. Medical does not have coffee.",
];
const SEEN_CAM = ["Camera {n} has a wanderer. Somebody go and be friendly.", "Camera {n}, one person, looks lost. Hospitality, please stand by.", "We see you on camera {n}. It's all right. Come on in."];
const SEEN_GUARD = ["\"Hey. You're close. M.E.G. base, just through here.\"", "\"Wanderer! This is Base Omega. Walk in, hands where I can see them.\"", "\"You look like you've been walking a while. There's water inside.\""];
const WORKER = [
  "\"I've typed up Level 1 three times. The shelves keep moving in my notes.\"", "\"Don't ask me to look at the window. I moved my desk.\"", "\"The servers run warmer than they should. We stopped asking why.\"",
  "\"Hospitality's down the hall. Tell them you're new and they give you the soft chair.\"", "\"We're repainting the far rooms. Same beige. There is only beige.\"", "\"I file the trade notes. You would not believe what people want for one battery.\"",
  "\"If a door's painted, it's ours. Mostly.\"", "\"I used to work in an office. Then I fell into one.\"", "\"Meeting ran long. They always run long. Some things follow you.\"",
  "\"Keep your cup. Cups are the real shortage.\"", "\"Somebody swears a stairwell grew a floor. It's in my tray.\"", "\"Sit a while. Nobody here will rush you.\"",
];
const GUARD = [
  "\"Doors stay shut at night. Not that we agree on when night is.\"", "\"Quiet floor. I'd like it to stay that way.\"", "\"Four of us move together if something gets in. That's the rule.\"",
  "\"Don't wander off past the last painted sign.\"", "\"I watch the doors. Somebody else watches the cameras. Nobody watches the windows.\"", "\"Check in at the desk before you take a cot.\"",
];

const DEPTS = ["HOSPITALITY · REST", "STOCKROOM", "ADMINISTRATION", "OPERATIONS", "PAPER ARCHIVE", "DATABASE · SERVERS", "DIPLOMACY", "ARTICLE WRITING", "CAFETERIA"];
const OVERHEARD = ["\"Stew again?\" \"Be glad it's hot.\"", "\"Count the Almond Water twice, then write it down.\"", "\"Who took my chair?\"",
  "\"Stock's good this week. Don't get used to it.\"", "\"The tape on the east line came loose again.\"", "\"Save me a seat in the cafeteria.\"", "\"Did you file that report?\" \"Which one?\""];
const rnd = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export class Omega {
  private agents: Agent[] = [];
  private props = new THREE.Group();
  private links: Link[] = [];
  private rooms = new Map<string, Room>();
  private cams: P2[] = [];
  private nav: ReturnType<typeof makeNav>;
  private told = false; private t = 0; private pa = 18; private seenCool = 0; private alarm = 140 + Math.random() * 120; private flashT = 0;
  private hound: { g: THREE.Group; legs: THREE.Group[]; x: number; z: number; shots: number; down: number; age: number; room: string; path: P2[]; think: number; lunge: number; prey: Agent | null; stride: number } | null = null;
  private flash = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
  private audio: AudioContext | null = null;
  private ready = false;

  constructor(private scene: THREE.Scene, private world: World, private host: OmegaHost) {
    this.nav = makeNav((x, z, r) => (host.free(x, z, r) ? [x, z] : [x + 1, z]), 0.25, 9000);
    this.flash.visible = false; scene.add(this.props, this.flash);
  }

  get bodies() { return this.agents.map((a) => a.p); }
  private get blocks(): P2[] { const [bi, bj] = this.world.baseB; return [[bi, bj], [bi - 1, bj]]; }
  private dist(px: number, pz: number) {
    const [bi, bj] = this.world.baseB, x0 = (bi - 1) * BM, z0 = bj * BM;
    return Math.hypot(px - Math.max(x0, Math.min(x0 + 2 * BM, px)), pz - Math.max(z0, Math.min(z0 + BM, pz)));
  }
  private key(x: number, z: number): string | null {
    const r = this.world.roomAt(x, z);
    return r && r.kind === "base" ? r.bi + "," + r.bj + "," + r.id : null;
  }
  private spot(r: Room): P2 | null {
    for (let n = 0; n < 40; n++) {
      const x = r.X0 + 0.6 + Math.random() * Math.max(0.1, r.X1 - r.X0 - 1.2), z = r.Z0 + 0.6 + Math.random() * Math.max(0.1, r.Z1 - r.Z0 - 1.2);
      if (this.host.free(x, z, 0.35)) return [x, z];
    }
    return null;
  }

  private setup() {
    this.ready = true;
    const outer: { at: P2; out: P2 }[] = [];
    for (const [bi, bj] of this.blocks) {
      const plan = this.world.plan(bi, bj);
      for (const r of plan.rooms) if (r.kind === "base") this.rooms.set(bi + "," + bj + "," + r.id, r);
    }
    const [mx, mz] = this.world.baseB;
    for (const [bi, bj] of [...this.blocks, [mx + 1, mz], [mx, mz + 1], [mx - 1, mz + 1]] as P2[]) for (const d of this.world.plan(bi, bj).doors) {
      if (d.kind !== "door") continue;
      const side = (s: number): P2 => (d.axis === 1 ? [d.L + s * 0.7, d.c] : [d.c, d.L + s * 0.7]);
      const ap = side(-1), bp = side(1), a = this.key(...ap), b = this.key(...bp);
      if (a && b) this.links.push({ a, b, ap, bp });
      else if (a) outer.push({ at: ap, out: bp });
      else if (b) outer.push({ at: bp, out: ap });
    }
    let n = 0;
    const add = (role: "staff" | "resident" | "guard" | "heavy", kind: Agent["kind"], at: P2, yaw: number) => {
      const p = person(role, "stand", at[0], at[1], yaw, n++, role === "heavy");
      this.scene.add(p.g);
      const a: Agent = { p, path: [], wait: Math.random() * 8, speed: kind === "resident" ? 0.9 : 1.2, home: at, kind, cool: 0, talk: 0 };
      this.agents.push(a);
      return a;
    };
    const rooms = [...this.rooms.values()].sort((a, b) => b.area - a.area);
    for (let i = 0; i < 20 && rooms.length; i++) { const s = this.spot(rooms[i % rooms.length]); if (s) add(i % 2 ? "resident" : "staff", "resident", s, Math.random() * 6.28); }
    rooms.slice(0, 2).forEach((r) => { const s = this.spot(r); if (s) add("guard", "patrol", s, 0); });
    outer.forEach((e, i) => {
      const dx = e.out[0] - e.at[0], dz = e.out[1] - e.at[1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
      const post: P2 = [e.at[0] - uz * 0.9, e.at[1] + ux * 0.9];
      if (i < 3 && this.host.free(post[0], post[1], 0.3)) add("guard", "post", post, Math.atan2(ux, uz));
      this.cams.push([e.out[0] + ux * 0.2, e.out[1] + uz * 0.2]);
      this.entrance((e.at[0] + e.out[0]) / 2, (e.at[1] + e.out[1]) / 2, Math.atan2(ux, uz));
    });
    for (const r of this.rooms.values()) {
      const mx = (r.X0 + r.X1) / 2, mz = (r.Z0 + r.Z1) / 2, spots: [number, number, number, number, number][] = [];
      for (const k of [0, -1.4, 1.4, -2.8, 2.8]) spots.push([mx + k, r.Z0, 0, 1, 3], [mx + k, r.Z1, 0, -1, 1], [r.X0, mz + k, 1, 0, 2], [r.X1, mz + k, -1, 0, 0]);
      const HALF = 0.65;
      const hit = spots.find(([x, z, nx, nz, side]) => {
        const t = nz ? x : z, lo = nz ? r.X0 : r.Z0, hi = nz ? r.X1 : r.Z1;
        if (t - HALF - 0.1 < lo || t + HALF + 0.1 > hi) return false;
        if (r.open[side].some((o) => t + HALF + 1.05 > o.a && t - HALF - 1.05 < o.b)) return false;
        return [-HALF, 0, HALF].every((u) => this.host.free(x + nx * 0.4 + nz * u, z + nz * 0.4 + nx * u, 0.2)
          && !this.host.free(x - nx * 0.15 + nz * u, z - nz * 0.15 + nx * u, 0.1));
      });
      if (!hit) continue;
      const [x, z, nx, nz] = hit, m = sign([DEPTS[r.sub] ?? "RECORDS", "Base Omega"], 1.3, 0.4, "paper");
      m.position.set(x + nx * 0.02, 1.75, z + nz * 0.02); m.rotation.y = Math.atan2(nx, nz); this.props.add(m);
    }
    for (const e of outer.slice(0, 3)) {
      const dx = e.out[0] - e.at[0], dz = e.out[1] - e.at[1], l = Math.hypot(dx, dz);
      this.props.add(outskirts(e.out, [dx / l, dz / l], (x, z) => this.host.free(x, z, 0.3) && !this.key(x, z)));
    }
    this.batch();
  }

  private batch() {
    this.props.updateMatrixWorld(true);
    const groups = new Map<string, THREE.Mesh[]>();
    this.props.traverse((n) => {
      if (!(n instanceof THREE.Mesh) || !(n.material instanceof THREE.MeshBasicMaterial)) return;
      const m = n.material;
      if (m.transparent) return;
      const k = [m.map?.uuid ?? "", m.color.getHex(), m.side, m.vertexColors, !!n.geometry.index, Object.keys(n.geometry.attributes).sort()].join("|");
      const g = groups.get(k); if (g) g.push(n); else groups.set(k, [n]);
    });
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const geo = mergeGeometries(list.map((n) => n.geometry.clone().applyMatrix4(n.matrixWorld)));
      if (!geo) continue;
      for (const n of list) { n.removeFromParent(); n.geometry.dispose(); }
      this.props.add(new THREE.Mesh(geo, list[0].material));
    }
  }

  private entrance(x: number, z: number, yaw: number) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw;
    const mats = new Map<number, THREE.MeshBasicMaterial>();
    const box = (w: number, h: number, d: number, px: number, py: number, pz: number, color: number): THREE.Mesh<THREE.BufferGeometry> => {
      let m = mats.get(color); if (!m) mats.set(color, (m = new THREE.MeshBasicMaterial({ color })));
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(px, py, pz); g.add(b); return b;
    };
    const plate = sign(["BASE OMEGA", "M.E.G. Archive"], 1.5, 0.46, "stencil"); plate.position.set(0, 2.42, 0.13); g.add(plate);
    for (const s of [-1, 1]) {
      box(0.09, 2.15, 0.12, s * 0.57, 1.075, 0.14, 0x3a414c); box(0.05, 0.05, 0.02, s * 0.57, 1.9, 0.21, 0x30ff70); box(0.05, 0.05, 0.02, s * 0.57, 1.2, 0.21, 0x30ff70);
    }
    box(1.23, 0.08, 0.12, 0, 2.17, 0.14, 0x3a414c);
    for (let k = 0; k < 9; k++) box(0.14, 0.006, 0.22, -0.56 + k * 0.14, 0.004, 0.45, k % 2 ? 0x151515 : 0xd8b020);
    box(0.16, 0.18, 0.02, 0.95, 2.3, 0.1, 0x3a414c); box(0.05, 0.05, 0.12, 0.95, 2.3, 0.16, 0x2a2e34);
    box(0.17, 0.13, 0.26, 0.95, 2.31, 0.34, 0xd0d0c8); box(0.21, 0.02, 0.32, 0.95, 2.39, 0.36, 0x8a9098);
    const tube = (r: number, len: number, z: number, color: number) => { const m = box(1, 1, 1, 0.95, 2.31, z, color); m.geometry.dispose(); m.geometry = new THREE.CylinderGeometry(r, r, len, 16).rotateX(Math.PI / 2); };
    tube(0.055, 0.05, 0.495, 0x22262c); tube(0.042, 0.02, 0.53, 0x8a9098); tube(0.028, 0.012, 0.546, 0x1a4a70); tube(0.009, 0.006, 0.556, 0x9fe0ff);
    box(0.022, 0.022, 0.012, 1.015, 2.355, 0.476, 0xff3020);
    box(0.1, 0.1, 0.07, -0.95, 1.75, 0.11, 0xd8d8d0); box(0.03, 0.03, 0.02, -0.95, 1.75, 0.155, 0xff8020);
    this.props.add(g);
  }

  private route(from: P2, to: P2): P2[] | null {
    const s = this.key(...from), g = this.key(...to);
    if (!s || !g) return null;
    const came = new Map<string, { prev: string; via: P2[] } | null>([[s, null]]), queue = [s];
    while (queue.length) {
      const at = queue.shift()!;
      for (const l of this.links) {
        const next = l.a === at ? l.b : l.b === at ? l.a : null;
        if (!next || came.has(next)) continue;
        came.set(next, { prev: at, via: l.a === at ? [l.ap, l.bp] : [l.bp, l.ap] }); queue.push(next);
      }
    }
    if (!came.has(g)) return null;
    const out: P2[] = [to];
    for (let k = g; came.get(k); k = came.get(k)!.prev) out.unshift(...came.get(k)!.via);
    return out;
  }

  private move(a: Agent, dt: number): boolean {
    const goal = a.path[0];
    if (!goal) return false;
    const p = a.p;
    if (Math.hypot(goal[0] - p.x, goal[1] - p.z) < 0.25) { a.path.shift(); return a.path.length > 0; }
    const through = this.links.some((l) => (l.ap === goal || l.bp === goal) && Math.hypot(l.ap[0] - p.x, l.ap[1] - p.z) + Math.hypot(l.bp[0] - p.x, l.bp[1] - p.z) < 1.6);
    const [wx, wz] = through ? goal : this.nav(p, this.t, p.x, p.z, goal[0], goal[1], 0.22);
    const dx = wx - p.x, dz = wz - p.z, d = Math.hypot(dx, dz);
    if (d < 0.02) { a.path = []; return false; }
    const step = Math.min(d, a.speed * dt);
    const next = dodge(p, a.kind === "squad" || a.scared ? [] : this.agents.map((o) => o.p), dx, dz, step, (x, z) => (through || Math.abs((x - p.x) * dz - (z - p.z) * dx) < 1e-6 || this.host.free(x, z, 0.22) ? [x, z] : [p.x, p.z]));
    if (!next || (through && Math.abs((next[0] - p.x) * dz - (next[1] - p.z) * dx) > 0.001)) return true;
    p.g.rotation.y = Math.atan2(next[0] - p.x, next[1] - p.z);
    [p.x, p.z] = next; p.phase += dt * a.speed * 4.5;
    return true;
  }

  inside(x: number, z: number) { return !!this.key(x, z); }

  raid(px: number, pz: number, from?: P2): boolean {
    if (!this.ready || this.hound) return false;
    const rooms = [...this.rooms.values()].filter((r) => r.area > 20);
    const gap = (r: Room, [x, z]: P2) => Math.hypot((r.X0 + r.X1) / 2 - x, (r.Z0 + r.Z1) / 2 - z);
    rooms.sort((a, b) => (from ? gap(a, from) - gap(b, from) : gap(b, [px, pz]) - gap(a, [px, pz])));
    for (const r of rooms) {
      const at = this.spot(r);
      if (!at) continue;
      const starts = [...this.rooms.values()].filter((o) => o !== r).map((o) => this.spot(o)).filter((s): s is P2 => !!s && !!this.route(s, at));
      if (!starts.length) continue;
      starts.sort((a, b) => Math.hypot(a[0] - at[0], a[1] - at[1]) - Math.hypot(b[0] - at[0], b[1] - at[1]));
      const u = lamp(); u.value = 0.7;
      const m = makeHound(u); u.pos.set(at[0], 2.6, at[1]); m.g.position.set(at[0], 0, at[1]); this.scene.add(m.g);
      this.hound = { g: m.g, legs: m.legs, x: at[0], z: at[1], shots: 0, down: 0, age: 0, room: this.key(...at)!, path: [], think: 1, lunge: 0, prey: null, stride: 0 };
      const squad = this.agents.filter((a) => a.extra || a.kind === "patrol");
      for (let i = squad.length; i < 5; i++) {
        const s = starts[Math.min(starts.length - 1, 1 + i)], p = person(i % 2 ? "heavy" : "guard", "walk", s[0], s[1], 0, i, true);
        this.scene.add(p.g);
        const a: Agent = { p, path: [], wait: 0, speed: 3.4, home: s, kind: "squad", cool: 0, talk: 0, extra: true };
        this.agents.push(a); squad.push(a);
      }
      squad.forEach((a, i) => Object.assign(a, { kind: "squad", speed: 3.4, path: [], goal: undefined, shots: 0, cool: 0.6 + i * 0.25, wait2: 0, kneel: false, stuck: 0, talk: 0 }));
      for (const a of this.agents) if (a.kind === "resident") Object.assign(a, { path: [], goal: undefined, scared: false, talk: 0 });
      this.announce(from ? "A Hound followed our visitor in. Security, four to respond. Everyone else, shut your door and stay down." : "Something is inside. Security, four to respond. Everyone else, shut your door and stay down.");
      return true;
    }
    return false;
  }

  private shot(a: Agent) {
    const h = this.hound!, yaw = a.p.g.rotation.y;
    this.flash.position.set(a.p.x + Math.sin(yaw) * 0.9, a.kneel ? 1.0 : 1.36, a.p.z + Math.cos(yaw) * 0.9); this.flash.visible = true; this.flashT = 0.05;
    h.shots++;
    this.host.gunshot(a.p.x, a.p.z);
  }

  private byDoor(x: number, z: number) { return this.links.some((l) => Math.hypot(l.ap[0] - x, l.ap[1] - z) < 1.1 || Math.hypot(l.bp[0] - x, l.bp[1] - z) < 1.1); }

  private firingSpot(a: Agent): P2 | null {
    const h = this.hound!;
    for (let n = 0; n < 40; n++) {
      const ang = Math.random() * 6.283, rad = 2.6 + Math.random() * 3.6, x = h.x + Math.sin(ang) * rad, z = h.z + Math.cos(ang) * rad;
      if (this.key(x, z) !== h.room || !this.host.free(x, z, 0.3) || this.byDoor(x, z) || !this.host.los(x, z, h.x, h.z)) continue;
      if (this.agents.some((o) => o !== a && o.kind === "squad" && o.goal && Math.hypot(o.goal[0] - x, o.goal[1] - z) < 1.2)) continue;
      return [x, z];
    }
    const r = this.rooms.get(h.room);
    return r ? this.spot(r) : null;
  }

  private soldier(a: Agent, dt: number): boolean {
    const h = this.hound!, p = a.p, dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz);
    if (h.down) { a.kneel = false; return false; }
    const sees = d < 9 && this.host.los(p.x, p.z, h.x, h.z);
    a.wait2 = (a.wait2 ?? 0) - dt;
    const crowded = d < 2.2 && a.wait2 < 0;
    if (crowded || (!a.path.length && (!a.goal || a.shots! <= 0 || !sees) && a.wait2 < 0)) {
      const to = this.firingSpot(a), path = to && this.route([p.x, p.z], to);
      if (to && path) { a.goal = to; a.path = path; a.kneel = false; a.stuck = 0; a.shots = 1 + Math.floor(Math.random() * 3); a.wait2 = 0.8; }
    }
    let moving = false;
    if (a.path.length) {
      const x = p.x, z = p.z; moving = this.move(a, dt);
      for (const o of this.agents) {
        const sx = p.x - o.p.x, sz = p.z - o.p.z, s = Math.hypot(sx, sz);
        if (o !== a && o.kind === "squad" && s > 0.01 && s < 0.6 && this.host.free(p.x + (sx / s) * dt, p.z + (sz / s) * dt, 0.22)) { p.x += (sx / s) * dt; p.z += (sz / s) * dt; }
      }
      a.stuck = Math.hypot(p.x - x, p.z - z) < a.speed * dt * 0.3 ? (a.stuck ?? 0) + dt : 0;
      if (a.stuck! > 0.7) { a.path = []; a.goal = undefined; a.stuck = 0; a.wait2 = 0; }
      if (!a.path.length) { a.kneel = Math.random() < 0.35; a.cool = 0.25; a.wait2 = 0.3; }
    }
    if (sees && (!moving || d < 4)) p.g.rotation.y = Math.atan2(dx, dz);
    if (sees && !moving && (a.cool -= dt) < 0 && a.shots! > 0) {
      a.cool = 0.25 + Math.random() * 0.35; this.shot(a);
      if (--a.shots! <= 0) a.wait2 = 0.3 + Math.random() * 0.8;
    }
    return moving;
  }

  private hide(a: Agent, dt: number): boolean {
    const h = this.hound!, p = a.p, d = Math.hypot(h.x - p.x, h.z - p.z);
    a.wait2 = (a.wait2 ?? 0) - dt;
    if ((!a.scared || (d < 4 && !h.down)) && !a.path.length && a.wait2 < 0) {
      a.scared = true; a.wait2 = 1.5; a.speed = 2.8 + Math.random() * 0.6;
      if (d < 14) {
        const far = [...this.rooms.values()].map((r) => this.spot(r)).filter((s): s is P2 => !!s && Math.hypot(s[0] - h.x, s[1] - h.z) > Math.max(6, d + 1) && this.key(...s) !== h.room);
        far.sort((u, v) => Math.hypot(u[0] - p.x, u[1] - p.z) - Math.hypot(v[0] - p.x, v[1] - p.z));
        for (const s of far) {
          const path = this.route([p.x, p.z], s);
          if (path && !path.some((q) => Math.hypot(q[0] - h.x, q[1] - h.z) < 2.5)) { a.path = path; break; }
        }
      }
    }
    return a.path.length ? this.move(a, dt) : false;
  }

  private prowl(dt: number) {
    const h = this.hound!;
    if ((h.think -= dt) < 0) {
      const inRoom = this.agents.filter((a) => a.kind === "squad" && this.key(a.p.x, a.p.z) === h.room);
      const r = this.rooms.get(h.room);
      h.prey = inRoom.length && h.lunge <= 0 && Math.random() < 0.65 ? rnd(inRoom) : null;
      if (h.prey) { h.lunge = 1; h.think = 1.2 + Math.random(); h.path = []; this.host.growl(h.x, h.z); }
      else { const to = r && this.spot(r); h.path = to ? [to] : []; h.think = 1.5 + Math.random() * 1.5; h.lunge = 0; }
    }
    h.lunge -= dt;
    const goal: P2 | undefined = h.prey && h.lunge > 0 ? [h.prey.p.x, h.prey.p.z] : h.path[0];
    let moved = 0;
    if (goal) {
      const gap = Math.hypot(goal[0] - h.x, goal[1] - h.z), stop = h.prey && h.lunge > 0 ? HOUND_BITE + 0.3 : 0.3;
      if (gap > stop) {
        const [wx, wz] = this.nav(h, this.t, h.x, h.z, goal[0], goal[1], 0.3), dx = wx - h.x, dz = wz - h.z, l = Math.hypot(dx, dz) || 1, step = Math.min(l, dt * (h.lunge > 0 ? 4.6 : 2));
        const nx = h.x + (dx / l) * step, nz = h.z + (dz / l) * step;
        if (this.key(nx, nz) === h.room && this.host.free(nx, nz, 0.25)) { moved = Math.hypot(nx - h.x, nz - h.z); h.x = nx; h.z = nz; h.g.rotation.y = Math.atan2(dx, dz); }
        else h.think = Math.min(h.think, 0.1);
      } else { h.path = []; if (h.lunge <= 0 || !h.prey) h.think = Math.min(h.think, 0.3); else h.g.rotation.y = Math.atan2(goal[0] - h.x, goal[1] - h.z); }
    }
    h.stride += moved * 6;
    h.legs.forEach((l, i) => (l.rotation.x = moved > 1e-4 ? Math.sin(h.stride + (i === 1 || i === 2 ? Math.PI : 0)) * 0.55 : 0));
    h.g.position.set(h.x, 0, h.z);
  }

  private fight(dt: number) {
    const h = this.hound;
    if (!h) return;
    h.age += dt;
    if (!h.down) {
      this.prowl(dt);
      if ((h.shots >= 40 && h.age > 18) || h.age > 75) h.down = 0.001;
      return;
    }
    h.down += dt; h.g.rotation.z = Math.min(1.5, h.down * 4);
    if (h.down < 6) return;
    this.scene.remove(h.g); h.g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.hound = null; this.announce("All clear. It's down. Count your people and carry on.");
    for (const a of this.agents) {
      if (a.kind === "squad") Object.assign(a, { kind: "patrol", speed: 1.2, goal: undefined, kneel: false, wait: 8 + Math.random() * 8, path: this.route([a.p.x, a.p.z], a.home) ?? [] });
      else if (a.kind === "resident") Object.assign(a, { scared: false, speed: 0.9, wait: 2 + Math.random() * 6, path: this.route([a.p.x, a.p.z], a.home) ?? [] });
    }
  }

  private drop(a: Agent) {
    this.scene.remove(a.p.g); a.p.g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.agents.splice(this.agents.indexOf(a), 1);
  }

  private announce(line: string) {
    this.host.say("PA: " + line, 5);
    if (typeof speechSynthesis !== "undefined") { const u = new SpeechSynthesisUtterance(line); u.rate = 0.95; u.pitch = 1.05; u.volume = 0.45; speechSynthesis.speak(u); }
  }

  private crowd: GainNode | null = null; private overheard = 12;
  private ambience(dt: number, px: number, pz: number, away: number) {
    const level = Math.max(0, 1 - away / 15);
    if (level <= 0 && !this.crowd) return;
    const c = (this.audio ??= new AudioContext());
    if (!this.crowd) {
      const gain = c.createGain(); gain.gain.value = 0; gain.connect(c.destination); this.crowd = gain;
      void fetch(crowdUrl).then((r) => r.arrayBuffer()).then((a) => c.decodeAudioData(a)).then((buf) => {
        if (c.state === "closed") return;
        const src = c.createBufferSource(); src.buffer = buf; src.loop = true; src.loopStart = 0.05; src.loopEnd = buf.duration - 0.05; src.connect(gain); src.start();
      }).catch(() => {});
    }
    const g = this.crowd.gain, now = c.currentTime;
    g.cancelScheduledValues(now); g.setTargetAtTime(level * 0.25, now, 0.4); g.setTargetAtTime(0, now + 0.4, 0.2);
    if (!this.agents.some((a) => Math.hypot(a.p.x - px, a.p.z - pz) < 14)) return;
    if (this.inside(px, pz) && (this.overheard -= dt) < 0) { this.overheard = 18 + Math.random() * 20; this.host.say(rnd(OVERHEARD), 4); }
  }

  update(dt: number, px: number, pz: number) {
    const away = this.dist(px, pz);
    if (!this.ready) { if (away < BM * 1.5 && this.blocks.every(([a, b]) => this.host.built(a, b))) this.setup(); return; }
    this.t += dt; this.seenCool -= dt;
    if (!this.told && this.inside(px, pz)) { this.told = true; this.host.say("M.E.G. Base Omega. Archive and documentation. You're safe here.", 6); }
    if (this.inside(px, pz)) discover("base-omega");
    this.ambience(dt, px, pz, away);
    if ((this.flashT -= dt) < 0) this.flash.visible = false;
    for (const a of this.agents) {
      const d = Math.hypot(a.p.x - px, a.p.z - pz);
      a.p.g.visible = d < 40;
      a.talk -= dt;
      let moving = false;
      const h = this.hound;
      if (h && a.kind === "squad") moving = this.soldier(a, dt);
      else if (h && a.kind === "resident") moving = this.hide(a, dt);
      else if (h) a.p.g.rotation.y = Math.atan2(h.x - a.p.x, h.z - a.p.z);
      else if (a.talk > 0) a.p.g.rotation.y = Math.atan2(px - a.p.x, pz - a.p.z);
      else if (a.path.length) moving = this.move(a, dt);
      else if ((a.kind === "resident" || a.kind === "patrol") && (a.wait -= dt) < 0 && away < 40) {
        a.wait = a.kind === "patrol" ? 3 : 10 + Math.random() * 20;
        const rooms = [...this.rooms.values()], here = this.world.roomAt(a.p.x, a.p.z);
        const room = a.kind === "resident" ? here : rnd(rooms), to = room && this.spot(room);
        if (to) a.path = this.route([a.p.x, a.p.z], to) ?? [];
      }
      a.p.g.position.set(a.p.x, moving ? Math.abs(Math.cos(a.p.phase)) * 0.025 : 0, a.p.z);
      a.p.legs.forEach((l, i) => { l.rotation.x = moving ? Math.sin(a.p.phase + i * Math.PI) * 0.45 : 0; l.children[1].rotation.x = moving ? Math.max(0, -Math.cos(a.p.phase + i * Math.PI)) * 0.7 : 0; });
      a.p.arms.forEach((l, i) => (l.rotation.x = moving ? -Math.sin(a.p.phase + i * Math.PI) * 0.3 : 0));
      if (a.p.rig) a.p.rig.rotation.x = h && a.kind === "squad" && !moving ? 0 : 0.5;
      const cower = !!h && !!a.scared && !moving, down = cower || (!!h && a.kind === "squad" && !!a.kneel && !moving);
      if (down) {
        a.p.g.position.y = cower ? -0.45 : -0.36;
        a.p.legs.forEach((l, i) => { l.rotation.x = cower ? -1.4 : i ? -1.45 : 0.1; l.children[1].rotation.x = cower ? 2.2 : i ? 1.45 : 1.5; });
      }
      if (cower) a.p.arms.forEach((l) => (l.rotation.x = -2.7));
    }
    this.fight(dt);
    if (away > 1 && away < 30 && this.seenCool <= 0) {
      const seen = (x: number, z: number) => Math.hypot(x - px, z - pz) < 12 && this.host.los(x, z, px, pz);
      const cam = this.cams.findIndex(([x, z]) => seen(x, z)), guard = this.agents.find((a) => a.kind !== "resident" && seen(a.p.x, a.p.z));
      if (guard) { this.seenCool = 60; guard.talk = 4; const line = rnd(SEEN_GUARD); this.host.say("Guard: " + line, 5); this.host.voice(guard.p.x, guard.p.z, guard.p, line); }
      else if (cam >= 0) { this.seenCool = 60; this.announce(rnd(SEEN_CAM).replace("{n}", String(cam + 1))); }
    }
    if (away < 8 && (this.pa -= dt) < 0 && !this.hound) { this.pa = 35 + Math.random() * 35; this.announce(rnd(PA)); }
    if (away < 10 && (this.alarm -= dt) < 0) { this.alarm = 180 + Math.random() * 180; if (Math.random() < 0.2) this.raid(px, pz); }
  }

  private target(px: number, pz: number, yaw: number) {
    return this.agents.find((a) => {
      const dx = a.p.x - px, dz = a.p.z - pz, d = Math.hypot(dx, dz);
      return d < 2 && a.kind !== "squad" && dx * -Math.sin(yaw) + dz * -Math.cos(yaw) > d * 0.5 && this.host.los(px, pz, a.p.x, a.p.z);
    });
  }
  canTalk(px: number, pz: number, yaw: number) { return !!this.target(px, pz, yaw); }
  talk(px: number, pz: number, yaw: number) {
    const a = this.target(px, pz, yaw);
    if (!a) return false;
    if (!talkReady()) return true;
    a.talk = 4;
    const line = this.hound ? (a.kind === "resident" ? "Get down! Get down!" : "Guard: Stay back!") : rnd(a.kind === "resident" ? WORKER : GUARD);
    this.host.say(line, 5); this.host.voice(a.p.x, a.p.z, a.p, line);
    return true;
  }

  dispose() {
    for (const a of [...this.agents]) this.drop(a);
    this.scene.remove(this.props, this.flash); if (this.hound) this.scene.remove(this.hound.g);
    void this.audio?.close(); if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }
}
