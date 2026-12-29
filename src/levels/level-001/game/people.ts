import { talkReady } from "../../../shared/people/talk";
import { crowded, dodge } from "../../../shared/people/dodge";
// Residents and background sound for Base Alpha. People keep to their own business;
// they only look at you for a moment when you speak to them.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { C, hash01 } from "./core";
import { furniture, quadKind, type Site } from "./base";
import type { Sound } from "./audio";
import { makeNav } from "./nav";
import { buildHound, type Creature } from "./creatures";

type Pose = "stand" | "sit" | "lie" | "walk";
type Role = "heavy" | "guard" | "cook" | "staff" | "resident" | "explorer";
export interface Person { g: THREE.Group; head: THREE.Group; legs: THREE.Group[]; arms: THREE.Group[]; role: Role; pose: Pose; x: number; z: number; yaw: number; axis: 0 | 1; min: number; max: number; dir: number; phase: number; look: number; rig?: THREE.Group; leaving?: boolean; roam?: Roam; helping?: boolean }
interface Spot { x: number; z: number; stay?: number; out?: boolean }
const TOUR = { explorer: ["admin", "admin", "admin", "canteen", "bunks"], soldier: ["admin", "admin", "gym", "bunks"] };
interface Roam { i: number; j: number; pi: number; pj: number; path: Spot[]; wait: number; stuck: number; home?: Spot; tour?: string[]; aim?: { i: number; j: number; q: number } }
export interface LifeHost {
  say(m: string, secs: number): void; give(id: "almond" | "food"): boolean; sound: Sound | null;
  taken: Set<string>;
  collide(x: number, z: number, r: number): [number, number];
  los(x0: number, z0: number, x1: number, z1: number): boolean;
}

const SKIN = [0xc99274, 0x8a5a3e, 0xe0b494, 0x6b4530], HAIR = [0x1c1612, 0x4a3020, 0x8a6a40, 0x777470], SHIRT = [0x55606e, 0x6e4c42, 0x4d6450, 0x8c8272];
const LINES: Record<Role, string[]> = {
  explorer: [
    "\"Exit? Walk far enough from where you arrived and the place turns to utility halls. That's Level 2.\"",
    "\"In the pipe halls, look for the numbered doors. The one marked 1 brings you back here.\"",
    "\"Red door marked 3, down in the pipes. It goes to somewhere loud and hot. Pack water.\"",
    "\"Blue door marked 4. Offices, carpet, quiet. Too quiet. Don't go near the windows there.\"",
    "\"A man from team two rode a lift out of the machine floors and stepped into an office.\"",
    "\"We found a stairwell in the offices going down. The second landing was cold. We didn't go on.\"",
    "\"We met a tall grey thing in the offices. It took a ration tin right off my belt and ran.\"",
    "\"In the pipe halls a knot of arms and legs sat at a junction. We backed off the long way.\"",
    "\"Saw a grin in a dead bay. We kept our lamps on each other and walked out sideways.\"",
    "\"A Hound followed us most of a day. Ana walked backwards the whole time, staring at it.\"",
    "\"We marked a pillar with chalk. An hour later the chalk was there and the pillar was new.\"",
    "\"Found a crate with yarn and a dry pen. Someone out there had plans.\"",
    "\"There's a bay where the concrete turns to old stone arches. The echo answers late.\"",
    "\"One stretch has grass underfoot and no sun. My fingers went stiff. We didn't stay.\"",
    "\"The corridor home took twice as long as the way out. Same number of steps. I counted.\"",
  ],
  heavy: [
    "\"Stay behind me if the siren goes.\"", "\"Checked the rifle twice. Still nervous.\"", "\"We don't chase them past the floodlights. Ever.\"",
    "\"Last one took half a magazine and walked away.\"", "\"Spread out, never bunch up. That's the drill.\"", "\"My shoulder's still sore from the last shift.\"",
    "\"If you hear claws on concrete, get inside.\"", "\"Ammo's counted. Every round.\"",
  ],
  guard: [
    "\"Keep your torch low near the gates.\"", "\"If a Hound follows you in, face it. Don't run.\"", "\"Quiet shift. I like quiet.\"",
    "\"No weapons drawn inside. You're fine, you haven't got one.\"", "\"The sandbags are more for morale.\"", "\"Lights went out twice this week. Stick near a door.\"",
    "\"If someone calls you from the dark, check their face first.\"", "\"Sign the book if you're heading out. So we know to look.\"", "\"Camera on the left is dead. Don't tell anyone.\"",
  ],
  cook: ["\"Come back later.\"", "\"Pot's still cooling. Give it a while.\"", "\"One cup each. Don't give me that look.\"", "\"If it tastes like anything but almonds, spit it out.\""],
  staff: [
    "\"Smilers like the dark halls. Stay under the lamps.\"", "\"I'm behind on these reports.\"", "\"Crates out there still turn up rations.\"",
    "\"I've mapped that east hall three times. It's never the same.\"", "\"If you see something new, write it down before you sleep.\"", "\"The radio picked up our own call from yesterday.\"",
    "\"Heard pipes knocking a long walk from here. Don't follow them alone.\"", "\"Crates move when nobody's watching. We've stopped arguing about it.\"", "\"Ink's running low. Again.\"",
  ],
  resident: [
    "\"You're new? Take what you need from the shelves.\"", "\"I almost slept through the last siren.\"", "\"Some days it nearly feels normal here.\"",
    "\"I count the days by canteen meals. It's not accurate.\"", "\"There was a window at home over my desk. I miss that.\"", "\"The top bunk by the wall is free, if you snore quietly.\"",
    "\"We grew something in the farm room. We think it's lettuce.\"", "\"My friend went out for crates. Should be back soon. Should be.\"", "\"The hum is softer in here. You stop noticing.\"",
  ],
};
const PA = [
  "Canteen is serving until the next lamp cycle.", "Exploration team three, report to the north gate.", "Lost property is held at Administration.", "Please keep the cross lanes clear.",
  "New arrivals, please report to Administration for registration.", "Lamp check in the bunk rooms. Report any flicker to maintenance.", "Do not leave the walls without a partner and a torch.",
  "Water ration collection is now open at the canteen.", "Exploration team one has returned. Medics to the south gate.", "Reminder. Unsealed food from outside crates goes to inspection first.",
  "The gymnasium is open. Please put the weights back.", "Volunteers are needed in the farm room.", "Quiet hours have begun in the bunk rooms.", "If the hall lights fail, walk. Do not run.",
  "Archive requests a volunteer who can read small handwriting.", "Gate crews, change of watch.",
];
const PA_DARK = [
  "Flickering in progress. All wanderers, get inside the walls.", "Lights are failing. Gate crews, stand to.",
  "Blackout. Stay where you are and keep your torch close.", "Flickering. Expect movement at the gates.",
];
const PA_SIGHT = ["Expedition team on the outskirts. Gate crews, hold your fire.", "Lamps sighted past the floodlights. That's one of ours.", "Returning team approaching. Medics, stand by."];
const PA_HOME = ["The expedition team is inside. Go say hello.", "Team is back. Debrief when you've had water.", "Welcome home. Please hand your maps to the archive."];
const PA_OUT = ["Expedition team heading out. Clear the gate.", "Team departing. Sign the book before you go.", "Outbound team, check your lamps and water."];
const PA_GONE = ["Expedition team is past the floodlights. Good luck out there.", "Team is away. Gate crews, keep watch for their lamps."];
const LEAVING = [
  "\"Heading out. We're following the hot pipe smell, if we can find it.\"", "\"Walk far enough and it turns to pipes. We'll go that way and chalk the turns.\"",
  "\"Two days out, two back. If it's four, don't wait up.\"", "\"Looking for crates on the far side. We're low on tins.\"",
  "\"Last map stops at a dead bay. Time to draw past it.\"", "\"If the lights go, we sit back to back and wait.\"",
  "\"Keep my bunk for me, will you?\"", "\"Can't stop long. We want distance before the next Flickering.\"",
];
const SPOT = [
  ["Guard: \"Hold on. Past the floodlights. You see that?\"", "Guard: \"See what? It's just pillars.\"", "Guard: \"Pillars don't walk on all fours.\""],
  ["Guard: \"Movement, far side of the lot.\"", "Guard: \"One of the expedition lot?\"", "Guard: \"No lamp. That's not one of ours.\""],
  ["Guard: \"Quiet. Listen. Claws.\"", "Guard: \"Where?\"", "Guard: \"Straight ahead, and it's coming this way.\""],
  ["Guard: \"Something's low by that pillar.\"", "Guard: \"Crate?\"", "Guard: \"Crates don't breathe. Hound!\""],
];
const SPOT_RUSH = [
  ["Guard: \"Someone's running in, and something's behind them!\"", "Guard: \"Hound! Right on their heels!\"", "Guard: \"Get inside, keep going!\""],
];
const MUSTER = [
  ["Sergeant: \"On me. Rifles up, safeties on till we're past the gate.\"", "Guard: \"How many?\"", "Sergeant: \"One that we can see. Surround it. Go!\""],
  ["Sergeant: \"Form up! Two files through the gate.\"", "Guard: \"Ready.\"", "Sergeant: \"Spread out once you're clear. Move!\""],
  ["Sergeant: \"You know the drill. Don't bunch, don't turn your backs.\"", "Guard: \"And if it rushes?\"", "Sergeant: \"Then you back off and the rest of us shoot. Out!\""],
];
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const CALLS = ["Guard: \"Circle it! Don't bunch up!\"", "Guard: \"Flanking left!\"", "Guard: \"Moving! Cover me!\"", "Guard: \"It's turning, get back!\"", "Guard: \"Keep it off the gate!\"", "Guard: \"Eyes on it. Take the shot!\"", "Guard: \"Behind it! Go, go!\""];
const recent: string[] = [];
function fresh(list: string[]) {
  const open = list.filter((l) => !recent.includes(l)), from = open.length ? open : list;
  const line = from[Math.floor(Math.random() * from.length)];
  recent.push(line); if (recent.length > 8) recent.shift();
  return line;
}

const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
function mesh(parts: [THREE.BufferGeometry, number][]): THREE.Mesh {
  const geos = parts.map(([geo, hex]) => {
    const n = geo.getAttribute("normal"), c = new THREE.Color(hex), col: number[] = [];
    for (let i = 0; i < n.count; i++) { const s = 0.4 + 0.22 * (n.getY(i) + 1) + 0.08 * n.getZ(i); col.push(c.r * s, c.g * s, c.b * s); }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    return geo;
  });
  return new THREE.Mesh(mergeGeometries(geos), mat);
}
const cap = (r: number, len: number, x: number, y: number, z = 0) => new THREE.CapsuleGeometry(r, len, 3, 8).translate(x, y, z);
const ball = (r: number, x: number, y: number, z: number) => new THREE.SphereGeometry(r, 10, 8).translate(x, y, z);

const box = (w: number, h: number, d: number, x: number, y: number, z: number, pitch = 0) => new THREE.BoxGeometry(w, h, d).rotateX(pitch).translate(x, y, z);
function bone(r: number, a: number[], b: number[]) {
  const from = new THREE.Vector3(...(a as [number, number, number])), dir = new THREE.Vector3(...(b as [number, number, number])).sub(from), len = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return new THREE.CapsuleGeometry(r, len, 3, 8).applyQuaternion(q).translate(from.x + (dir.x * len) / 2, from.y + (dir.y * len) / 2, from.z + (dir.z * len) / 2);
}
const MUZZLE = new THREE.Vector3(-0.1, -0.06, 1.0);
function rifleRig(shirt: number, skin: number) {
  const rig = new THREE.Group(); rig.position.y = 1.42;
  const BLACK = 0x17181a, METAL = 0x35383d, FURN = 0x4a4636, x = MUZZLE.x;
  rig.add(mesh([
    [box(0.045, 0.11, 0.035, x, -0.1, 0.17), BLACK],
    [box(0.04, 0.075, 0.14, x, -0.085, 0.255), FURN],
    [box(0.06, 0.095, 0.24, x, -0.07, 0.44), METAL],
    [box(0.035, 0.1, 0.05, x, -0.155, 0.36, 0.3), BLACK],
    [box(0.038, 0.17, 0.07, x, -0.185, 0.49, -0.22), BLACK],
    [box(0.058, 0.062, 0.22, x, -0.065, 0.67), FURN],
    [new THREE.CylinderGeometry(0.013, 0.013, 0.2, 8).rotateX(Math.PI / 2).translate(x, -0.06, 0.88), METAL],
    [new THREE.CylinderGeometry(0.02, 0.02, 0.05, 8).rotateX(Math.PI / 2).translate(x, -0.06, 0.975), BLACK],
    [box(0.012, 0.04, 0.012, x, -0.02, 0.76), BLACK],
    [box(0.035, 0.04, 0.1, x, 0.0, 0.43), BLACK],
  ]));
  const R = [-0.235, 0, 0], RE = [-0.31, -0.23, 0.1], RH = [x - 0.01, -0.16, 0.355], L = [0.235, 0, 0], LE = [0.16, -0.22, 0.27], LH = [x + 0.02, -0.11, 0.63];
  rig.add(mesh([
    [bone(0.055, R, RE), shirt], [bone(0.043, RE, RH), shirt], [ball(0.046, RH[0], RH[1], RH[2]), skin],
    [bone(0.055, L, LE), shirt], [bone(0.043, LE, LH), shirt], [ball(0.046, LH[0], LH[1], LH[2]), skin],
  ]));
  return rig;
}

export function person(role: Role, pose: Pose, x: number, z: number, yaw: number, n: number, armed = role === "heavy"): Person {
  const skin = SKIN[n % 4], hair = HAIR[(n * 3 + 1) % 4], shirt = role === "heavy" ? 0x2b3328 : role === "guard" ? 0x1f2a44 : role === "cook" ? 0xd8d4c8 : role === "staff" ? 0x3c4a66 : role === "explorer" ? 0x6b5a3a : SHIRT[n % 4];
  const g = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  body.add(mesh([[cap(0.17, 0.34, 0, 1.22).scale(1, 1, 0.7), shirt], [cap(0.14, 0.08, 0, 0.95).scale(1, 1, 0.75), 0x2a2a30], [cap(0.05, 0.06, 0, 1.52), skin]]));
  head.position.y = 1.68;
  head.add(mesh([[ball(0.115, 0, 0, 0).scale(0.9, 1.1, 0.95), skin], [ball(0.122, 0, 0.035, -0.022).scale(0.95, 1.02, 0.98), hair], [ball(0.012, -0.04, 0.005, 0.105), 0x141010], [ball(0.012, 0.04, 0.005, 0.105), 0x141010], [ball(0.018, 0, -0.03, 0.11), skin]]));
  body.add(head);
  const limb = (px: number, py: number, parts: [THREE.BufferGeometry, number][]) => { const l = new THREE.Group(); l.position.set(px, py, 0); l.add(mesh(parts)); body.add(l); return l; };
  const legs = [-0.095, 0.095].map((s) => limb(s, 0.92, [[cap(0.075, 0.27, 0, -0.21), 0x2c2f38]]));
  for (const l of legs) {
    const shin = new THREE.Group(); shin.position.y = -0.43; shin.add(mesh([[cap(0.062, 0.3, 0, -0.2), 0x2c2f38], [cap(0.06, 0.1, 0, 0, 0).rotateX(Math.PI / 2).translate(0, -0.42, 0.05), 0x17130f]])); l.add(shin);
    if (pose === "sit") { l.rotation.x = -1.5; shin.rotation.x = 1.5; }
  }
  const rig = armed ? rifleRig(shirt, skin) : undefined;
  if (rig) { rig.rotation.x = 0.5; body.add(rig); }
  const arms = rig ? [] : [-0.235, 0.235].map((s) => limb(s, 1.42, [[cap(0.052, 0.22, 0, -0.15), shirt], [cap(0.042, 0.22, 0, -0.43), skin], [ball(0.047, 0, -0.6, 0), skin]]));
  if (pose === "sit") arms.forEach((a) => (a.rotation.x = -0.65));
  if (role === "guard") { head.add(mesh([[new THREE.CylinderGeometry(0.12, 0.125, 0.07, 12).translate(0, 0.13, 0), 0x141b30], [new THREE.BoxGeometry(0.15, 0.015, 0.09).translate(0, 0.1, 0.13), 0x141b30]]));
    body.add(mesh([[new THREE.BoxGeometry(0.3, 0.3, 0.27).translate(0, 1.27, 0), 0x22252c]])); body.add(mesh([[box(0.06, 0.17, 0.09, 0.19, 0.86, 0.02), 0x0e0e10], [box(0.045, 0.07, 0.055, 0.19, 0.97, 0), 0x17181a]])); }
  if (role === "heavy") { head.add(mesh([[ball(0.145, 0, 0.06, -0.015).scale(1, 0.85, 1.05), 0x39422e], [new THREE.BoxGeometry(0.2, 0.05, 0.03).translate(0, 0.02, 0.125), 0x101418]]));
    body.add(mesh([[new THREE.BoxGeometry(0.4, 0.42, 0.31).translate(0, 1.22, 0), 0x3b4230], [new THREE.BoxGeometry(0.3, 0.1, 0.36).translate(0, 1.07, 0), 0x23271c], [cap(0.09, 0.02, -0.23, 1.42), 0x3b4230], [cap(0.09, 0.02, 0.23, 1.42), 0x3b4230]])); }
  if (role === "explorer") {
    body.add(mesh([[box(0.3, 0.38, 0.17, 0, 1.22, -0.21), 0x4d5233], [new THREE.CylinderGeometry(0.07, 0.07, 0.34, 10).rotateZ(Math.PI / 2).translate(0, 1.47, -0.21), 0x7a4a34]]));
    head.add(mesh([[box(0.25, 0.025, 0.25, 0, 0.075, 0), 0x2a2a2e], [box(0.05, 0.04, 0.03, 0, 0.085, 0.13), 0xfff2b0]]));
  }
  g.add(body);
  if (pose === "sit") body.position.y = -0.36;
  if (pose === "lie") { body.rotation.x = -Math.PI / 2; body.position.set(0, 0.62, 0.85); }
  g.position.set(x, 0, z); g.rotation.y = yaw; g.scale.setScalar(0.96 + (n % 5) * 0.02);
  return { g, head, legs, arms, role, pose, x, z, yaw, axis: 0, min: 0, max: 0, dir: n % 2 ? 1 : -1, phase: n * 1.7, look: 0, rig };
}

function populate(b: Site): Person[] {
  const out: Person[] = [], X = b.gi * C, Z = b.gj * C;
  let n = 0;
  const add = (role: Role, pose: Pose, x: number, z: number, yaw: number) => { const p = person(role, pose, X + x, Z + z, yaw, n++); out.push(p); return p; };
  for (let id = 0; id < 9; id++) for (let q = 0; q < 4; q++) {
    const x = (id % 3) * 30 + (q % 2 ? 16.7 : 1.7), z = Math.floor(id / 3) * 30 + (q > 1 ? 16.7 : 1.7), k = quadKind(b, id, q), role: Role = id < 3 || id === 4 ? "staff" : "resident";
    if (k === "admin") for (const u of [3.8, 7.8]) add("staff", "sit", x + u, z + 5.2, 0);
    else if (k === "office") for (const [u, v] of [[2, 1.8], [9.6, 5.2], [5.8, 8.6]]) add("staff", "sit", x + u, z + v + 0.75, Math.PI);
    else if (k === "canteen") { add("cook", "stand", x + 5.8, z + 11.3, Math.PI); add(role, "sit", x + 3, z + 2.6, 0); add(role, "sit", x + 4, z + 4.2, Math.PI); add(role, "sit", x + 8.6, z + 6.8, 0); }
    else if (k === "bunks") { add("resident", "lie", x + 4, z + 2, 0); add("resident", "lie", x + 9.6, z + 9.6, 0); }
    else if (k === "lounge") { add(role, "sit", x + 3, z + 1.85, 0); add(role, "sit", x + 3.5, z + 4.15, Math.PI); }
    else add(role, "stand", x + 3.9, z + (k === "farm" ? 2.65 : 6.2), hash01(b.gi, q, id) * 6.28);
  }
  for (const p of out) if (p.pose === "stand" && p.role !== "cook") p.roam = { i: 0, j: 0, pi: 0, pj: 0, path: [], wait: Math.random() * 8, stuck: 0, home: { x: p.x, z: p.z } };
  for (let side = 0; side < 4; side++) for (const s of [-1, 1]) {
    const u = 45 + s * 3, v = -2.3;
    const flip = side % 2 ? 90 - v : v;
    add(s > 0 ? "heavy" : "guard", "stand", side < 2 ? u : flip, side < 2 ? flip : u, [Math.PI, 0, -Math.PI / 2, Math.PI / 2][side]);
  }
  const walk = (role: Role, axis: 0 | 1, x: number, z: number, from: number, len: number) => { const p = add(role, "walk", x, z, 0); p.axis = axis; p.min = (axis ? Z : X) + from; p.max = p.min + len; return p; };
  for (let k = 0; k < 4; k++) walk(k % 2 ? "heavy" : "guard", (k < 2 ? 0 : 1) as 0 | 1, k < 2 ? 10 + k * 40 : k === 2 ? -11.5 : 101.5, k < 2 ? (k ? 101.5 : -11.5) : 20 + k * 10, 0, 90);
  for (const [id, role] of [[0, "resident"], [2, "staff"], [6, "resident"]] as [number, Role][]) {
    const ox = (id % 3) * 30, oz = Math.floor(id / 3) * 30;
    for (let i = 0; i < 4; i++) { const p = walk(i ? role : "staff", 1, ox + 15.7, oz + 8 - i * 1.3, oz + 8 - i * 1.3 - Z * 0, 18); p.min = Z + oz + 6 - i * 1.3; p.max = p.min + 18; p.dir = 1; p.z = p.min + 2; }
  }
  for (let id = 0; id < 9; id++) {
    const i = id % 3, j = Math.floor(id / 3);
    const p = add(id < 3 ? "staff" : "resident", "walk", 15 + i * 30, 15 + j * 30, 0);
    p.roam = { i, j, pi: i, pj: j, path: [], wait: hash01(b.gi, 0x55, id) * 4, stuck: 0 };
  }
  return out;
}

interface Fighter { p: Person; ang: number; rad: number; spin: number; shots: number; cool: number; wait: number; kneel: boolean; out: boolean; flee?: number }
interface Fight { phase: "approach" | "alert" | "fight"; clock: number; rush: boolean; script: [number, () => void][]; c: Creature; x: number; z: number; ox: number; oz: number; men: Fighter[]; t: number; shots: number; end: number; dies: boolean; prey: number; think: number; lunge: number; talk: number }

interface Walker { p: Person; path: [number, number][]; speed: number; stuck: number; delay?: number; best?: number; since?: number; push?: number; gone?: boolean }

export class Life {
  private walkers: (Walker & { key: string; team: boolean })[] = [];
  private posted: Person[] = [];
  private team: Person[] = [];
  private door: [number, number] = [0, -1];
  private trip = 90;
  private bases = new Map<string, Person[]>();
  private near: Person[] = [];
  private t = 0; private chatter = 2; private pa = 12; private call = 4; private alarm = 14; private lastRaid = -999; private cookAt = -99;
  private fight: Fight | null = null;
  private flash = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffe08a }));

  open(x: number, z: number) { return this.host.collide(x, z, 0.3); }

  raid(b: Site, px: number, pz: number, rush = false) {
    if (this.fight) return;
    this.lastRaid = this.t; this.alarm = this.blackout ? 30 + Math.random() * 15 : 180 + Math.random() * 120;
    const cx = (b.gi + 30) * C, cz = (b.gj + 30) * C;
    const ax = Math.abs(px - cx) > Math.abs(pz - cz);
    const ox = ax ? Math.sign(px - cx) : 0, oz = ax ? 0 : Math.sign(pz - cz) || -1;
    const far = rush ? 78 : 94, [x, z] = this.host.collide(cx + ox * far, cz + oz * far, 1), c = buildHound(1);
    c.group.position.set(x, 0, z); c.group.rotation.y = Math.atan2(-ox, -oz); this.scene.add(c.group, this.flash); this.flash.visible = false;
    this.fight = { phase: "approach", clock: 0, rush, script: [], c, x, z, ox, oz, men: [], t: 0, shots: 0, end: 0, dies: Math.random() < 0.2, prey: 0, think: 2.5, lunge: 0, talk: 3 };
  }

  private hound(f: Fight, tx: number, tz: number, step: number, r: number) {
    const [wx, wz] = this.route(f.c, this.t, f.x, f.z, tx, tz, r), dx = wx - f.x, dz = wz - f.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    [f.x, f.z] = this.host.collide(f.x + (dx / d) * Math.min(d, step), f.z + (dz / d) * Math.min(d, step), r);
    f.c.group.rotation.y = Math.atan2(dx, dz);
  }

  private intro(dt: number, b: Site, f: Fight) {
    const cx = (b.gi + 30) * C, cz = (b.gj + 30) * C;
    f.clock += dt;
    const out = (f.x - cx) * f.ox + (f.z - cz) * f.oz;
    if (out > 62) {
      const speed = f.rush ? 4.2 : f.phase === "approach" ? 2.4 : 0.9;
      this.hound(f, f.x - f.ox * (out - 61), f.z - f.oz * (out - 61), speed * dt, 0.6);
      f.c.limbs.forEach((l, i) => (l.rotation.x = Math.sin(this.t * speed * 3 + i * Math.PI) * 0.4));
    }
    f.c.group.position.set(f.x, 0, f.z); f.c.light?.(f.x, f.z);

    if (f.phase === "approach" && (out < 75 || f.clock > 12)) {
      f.phase = "alert"; f.clock = 0;
      const spot = pick(f.rush ? SPOT_RUSH : SPOT), drill = pick(MUSTER), gap = f.rush ? 1.5 : 2.4;
      const say = (line: string) => () => this.host.say(line, gap + 0.3);
      const alarm = gap * 3, form = alarm + 3.5;
      f.script = [
        ...spot.map((l, i): [number, () => void] => [i * gap, say(l)]),
        [alarm, () => {
          const where = f.oz < 0 ? "north" : f.oz > 0 ? "south" : f.ox < 0 ? "west" : "east";
          this.host.sound?.siren([cx + f.ox * 45, 3, cz + f.oz * 45]);
          this.announce("Entity at the " + where + " gate. Security, assemble and respond.");
          this.muster(b, f);
        }],
        ...drill.map((l, i): [number, () => void] => [form + i * gap, say(l)]),
        [form + drill.length * gap, () => { f.phase = "fight"; }],
      ];
    }
    while (f.script.length && f.clock >= f.script[0][0]) f.script.shift()![1]();

    f.men.forEach(({ p }, i) => {
      const side = i % 2 ? 1 : -1, v = 41 - Math.floor(i / 2) * 1.5, lane = side * 0.7;
      const gx = cx + f.ox * v + f.oz * lane, gz = cz + f.oz * v + f.ox * lane, dx = gx - p.x, dz = gz - p.z, d = Math.hypot(dx, dz), moving = d > 0.3;
      let face = Math.atan2(dx, dz);
      if (moving) {
        const [wx, wz] = this.route(p, this.t, p.x, p.z, gx, gz, 0.25), hx = wx - p.x, hz = wz - p.z, hd = Math.hypot(hx, hz) || 1, step = Math.min(hd, dt * 3.4);
        [p.x, p.z] = dodge(p, this.crowd, hx, hz, step, (x, z) => this.host.collide(x, z, 0.25)) ?? [p.x, p.z]; p.phase += dt * 11; face = Math.atan2(hx, hz);
      }
      p.g.position.set(p.x, 0, p.z); p.g.rotation.y = moving ? face : Math.atan2(f.ox, f.oz);
      p.legs.forEach((l, j) => { l.rotation.x = moving ? Math.sin(p.phase + j * Math.PI) * 0.7 : 0; l.children[1].rotation.x = moving ? Math.max(0, -Math.cos(p.phase + j * Math.PI)) : 0; });
    });
  }

  private helpers: { p: Person; hx: number; hz: number; yaw: number; to: [number, number] }[] = [];
  private helpTalk = 0;
  private owed = false;

  private support(dt: number, b: Site, px: number, pz: number) {
    const f = this.fight, on = !!f && f.phase !== "approach" && !f.end;
    const cx = (b.gi + 30) * C, cz = (b.gj + 30) * C;
    if (on && !this.helpers.length) {
      const lanes = [2.6, -2.6, 4, -4, 5.4, -5.4];
      const free = (this.bases.get(b.gi + "," + b.gj) ?? []).filter((p) => (p.role === "guard" || p.role === "heavy") && !this.posted.includes(p) && (p.x - cx) * f!.ox + (p.z - cz) * f!.oz > 30);
      this.helpers = free.slice(0, lanes.length).map((p, i) => {
        p.helping = true;
        const v = 40 - Math.floor(i / 2) * 0.9, u = lanes[i];
        return { p, hx: p.x, hz: p.z, yaw: p.g.rotation.y, to: [cx + f!.ox * v + f!.oz * u, cz + f!.oz * v + f!.ox * u] as [number, number] };
      });
      this.helpTalk = 2; this.owed = this.helpers.length > 0;
    }
    if (on && (this.helpTalk -= dt) < 0) {
      this.helpTalk = 7 + Math.random() * 3;
      this.host.say(fresh([
        "Guard: \"Inside! Everyone behind the line!\"", "Guard: \"Wanderer, stay back. We've got the gate.\"",
        "Guard: \"Spare magazines here! Call if you're dry!\"", "Guard: \"Clear the lane, let the squad through!\"",
        "Guard: \"I've got eyes on it. Not firing, you're covered.\"", "Guard: \"Medic kit's by me if anyone's hit!\"",
      ]), 3);
    }
    for (const h of [...this.helpers]) {
      const p = h.p, gx = on ? h.to[0] : h.hx, gz = on ? h.to[1] : h.hz, d = Math.hypot(gx - p.x, gz - p.z);
      let moving = false;
      if (d > 0.35) {
        const [wx, wz] = this.route(p, this.t, p.x, p.z, gx, gz, 0.25), dx = wx - p.x, dz = wz - p.z;
        const next = dodge(p, this.crowd, dx, dz, Math.min(d, dt * (on ? 3 : 1.3)), (x, z) => this.host.collide(x, z, 0.25));
        if (next) { moving = true; p.g.rotation.y = Math.atan2(next[0] - p.x, next[1] - p.z); [p.x, p.z] = next; p.phase += dt * (on ? 10 : 5); }
      } else if (on) p.g.rotation.y = Math.atan2(f!.ox, f!.oz);
      p.g.position.set(p.x, 0, p.z);
      p.legs.forEach((l, i) => { l.rotation.x = moving ? Math.sin(p.phase + i * Math.PI) * 0.6 : 0; l.children[1].rotation.x = moving ? Math.max(0, -Math.cos(p.phase + i * Math.PI)) * 0.8 : 0; });
      const i = this.helpers.indexOf(h);
      if (p.role !== "heavy") p.arms.forEach((a, k) => (a.rotation.x = !on || moving ? 0 : i < 2 ? (k ? -2.4 + Math.sin(this.t * 6) * 0.5 : 0) : -0.8 + Math.sin(this.t * 4 + k * 2) * 0.25));
      if (!on && d <= 0.35) { p.g.rotation.y = h.yaw; p.helping = false; this.helpers.splice(i, 1); }
    }
    if (this.owed && !on) {
      const near = this.helpers.find((h) => Math.hypot(h.p.x - px, h.p.z - pz) < 8);
      if (near && this.host.give("almond")) { this.owed = false; this.host.say("Guard: \"All clear. Here, you look like you need this.\" (Almond Water)", 5); }
    }
  }

  private muster(b: Site, f: Fight) {
    this.remove(this.posted); this.posted = [];
    const cx = (b.gi + 30) * C, cz = (b.gj + 30) * C, count = 4 + Math.floor(Math.random() * 3);
    const home = Math.atan2(-f.ox, -f.oz);
    for (let i = 0; i < count; i++) {
      const lane = (i % 2 ? 1 : -1) * 0.7, back = 33 - Math.floor(i / 2) * 1.6;
      const p = person(i % 3 ? "heavy" : "guard", "walk", cx + f.ox * back + f.oz * lane, cz + f.oz * back + f.ox * lane, 0, i, true);
      this.scene.add(p.g);
      f.men.push({ p, ang: home + (i / count) * Math.PI * 2, rad: 5.5 + (i % 3), spin: i % 2 ? 1 : -1, shots: 0, cool: 0, wait: 0, kneel: false, out: false });
    }
  }

  private battle(dt: number, b: Site) {
    const f = this.fight;
    if (!f) return;
    this.flash.visible = false; f.t += dt;
    if (f.phase !== "fight") { this.intro(dt, b, f); return; }
    const cx = (b.gi + 30) * C, cz = (b.gj + 30) * C;
    if (!f.end) this.prowl(dt, f, cx, cz);
    if (!f.end && (f.talk -= dt) < 0) { f.talk = 3 + Math.random() * 2.5; this.host.say(fresh(CALLS), 2.5); }
    for (const m of f.men) this.soldier(dt, f, m, cx, cz);
    if (!f.end) {
      f.c.limbs.forEach((l, i) => (l.rotation.x = Math.sin(this.t * (f.lunge > 0 ? 16 : 5) + i * 1.7) * (f.lunge > 0 ? 0.6 : 0.2)));
      if ((f.shots >= 45 && f.t > 30) || f.t > 75) f.end = this.t;
    } else if (f.dies) f.c.group.rotation.z = Math.min(1.5, (this.t - f.end) * 4);
    else {
      const gone = 100 - ((f.x - cx) * f.ox + (f.z - cz) * f.oz);
      this.hound(f, f.x + f.ox * Math.max(1, gone), f.z + f.oz * Math.max(1, gone), dt * 6, 0.6);
      f.c.group.position.set(f.x, 0, f.z);
      f.c.limbs.forEach((l, i) => (l.rotation.x = Math.sin(this.t * 16 + i * Math.PI) * 0.6));
      if (this.t - f.end > 3) f.c.group.visible = false;
    }
    f.c.light?.(f.x, f.z);
    if (f.end && this.t - f.end > 8) {
      this.host.say(f.dies ? "PA: Threat is down. Stand easy." : "PA: It ran off. Stand easy.", 5);
      this.endFight(b);
    }
  }

  private prowl(dt: number, f: Fight, cx: number, cz: number) {
    if ((f.think -= dt) < 0) { f.think = 2.5 + Math.random() * 2; f.prey = Math.floor(Math.random() * f.men.length); f.lunge = 0.7; }
    const prey = f.men[f.prey].p, dx = prey.x - f.x, dz = prey.z - f.z, d = Math.hypot(dx, dz) || 1;
    if (f.lunge > 0) {
      f.lunge -= dt;
      if (d > 2.2) {
        this.hound(f, prey.x, prey.z, dt * 4.5, 0.6);
        let nx = f.x, nz = f.z;
        const out = (nx - cx) * f.ox + (nz - cz) * f.oz;
        const fix = Math.max(56, Math.min(68, out)) - out;
        nx += f.ox * fix; nz += f.oz * fix; f.x = nx; f.z = nz;
      }
    }
    f.c.group.position.set(f.x, 0, f.z); if (f.lunge <= 0) f.c.group.rotation.y = Math.atan2(dx, dz);
  }

  private soldier(dt: number, f: Fight, m: Fighter, cx: number, cz: number) {
    const p = m.p;
    const outward = (p.x - cx) * f.ox + (p.z - cz) * f.oz;
    if (outward > 49.5) m.out = true;
    const toX = f.x - p.x, toZ = f.z - p.z, dist = Math.hypot(toX, toZ);
    let gx = f.x + Math.sin(m.ang) * m.rad, gz = f.z + Math.cos(m.ang) * m.rad;
    if (!m.out) { const lane = (p.x - cx) * f.oz + (p.z - cz) * f.ox; gx = cx + f.ox * 51 + f.oz * lane; gz = cz + f.oz * 51 + f.ox * lane; }
    else {
      const here = Math.atan2(p.x - f.x, p.z - f.z), turn = Math.atan2(Math.sin(m.ang - here), Math.cos(m.ang - here));
      if (Math.abs(turn) > 0.6) { const a = here + Math.sign(turn) * 0.5; gx = f.x + Math.sin(a) * m.rad; gz = f.z + Math.cos(a) * m.rad; }
    }
    if (dist < 3.5 && m.out) m.flee = 0.9;
    const fleeing = (m.flee = Math.max(0, (m.flee ?? 0) - dt)) > 0;
    if (fleeing) {
      gx = p.x - (toX / (dist || 1)) * 3; gz = p.z - (toZ / (dist || 1)) * 3; m.wait = 0;
      const behind = 50.5 - ((gx - cx) * f.ox + (gz - cz) * f.oz);
      if (behind > 0) { gx += f.ox * behind; gz += f.oz * behind; }
    }
    const dx = gx - p.x, dz = gz - p.z, d = Math.hypot(dx, dz);
    const moving = d > 0.35 && m.wait <= 0;
    let heading = Math.atan2(dx, dz);
    if (moving) {
      const [wx, wz] = this.route(p, this.t, p.x, p.z, gx, gz, 0.3), hx = wx - p.x, hz = wz - p.z, hd = Math.hypot(hx, hz) || 1;
      const step = Math.min(hd, dt * 3.8);
      heading = Math.atan2(hx, hz);
      let [nx, nz] = this.host.collide(p.x + (hx / hd) * step, p.z + (hz / hd) * step, 0.3);
      for (const o of f.men) {
        const sx = nx - o.p.x, sz = nz - o.p.z, s = Math.hypot(sx, sz);
        if (o !== m && s > 0.01 && s < 0.9) { nx += (sx / s) * dt * 1.5; nz += (sz / s) * dt * 1.5; }
      }
      if (m.out && Math.hypot(nx - p.x, nz - p.z) < step * 0.3) { m.spin *= -1; m.ang += m.spin * 1.2; }
      p.x = nx; p.z = nz; p.phase += dt * 11;
    } else if (m.out) {
      if (m.wait <= 0) { m.wait = 1.4 + Math.random() * 1.6; m.shots = 1 + Math.floor(Math.random() * 3); m.cool = 0.35; m.kneel = Math.random() < 0.35; }
      m.wait -= dt;
      if (!f.end && m.shots > 0 && (m.cool -= dt) < 0 && this.host.los(p.x, p.z, f.x, f.z)) { this.fire(p); m.shots--; f.shots++; m.cool = 0.22 + Math.random() * 0.3; }
      if (m.wait <= 0) { m.ang += m.spin * (0.9 + Math.random() * 1.4); m.rad = 4.5 + Math.random() * 3.5; m.kneel = false; }
    }
    const kneel = !moving && m.kneel;
    p.g.position.set(p.x, kneel ? -0.36 : 0, p.z);
    const face = moving && !fleeing ? heading : Math.atan2(toX, toZ);
    p.g.rotation.y += Math.atan2(Math.sin(face - p.g.rotation.y), Math.cos(face - p.g.rotation.y)) * Math.min(1, dt * 10);
    p.legs.forEach((l, i) => {
      const s = Math.sin(p.phase + i * Math.PI);
      l.rotation.x = moving ? s * 0.75 : kneel ? (i ? -1.45 : 0.1) : (i ? -0.18 : 0.18);
      l.children[1].rotation.x = moving ? Math.max(0, -Math.cos(p.phase + i * Math.PI)) * 1.2 : kneel ? (i ? 1.45 : 1.5) : 0;
    });
    if (p.rig) p.rig.rotation.x += ((moving ? 0.5 : 0) - p.rig.rotation.x) * Math.min(1, dt * 10);
  }

  private fire(p: Person) {
    p.g.updateMatrixWorld(true);
    p.rig!.localToWorld(this.flash.position.copy(MUZZLE)); this.flash.visible = true;
    this.host.sound?.gunshot([p.x, 1.4, p.z]);
  }

  private endFight(b: Site) {
    const f = this.fight!;
    this.scene.remove(f.c.group, this.flash); f.c.dispose();
    const cx = (b.gi + 30) * C, cz = (b.gj + 30) * C;
    const at = (v: number, u: number): [number, number] => [cx + f.ox * v + f.oz * u, cz + f.oz * v + f.ox * u];
    const out = (p: Person) => (p.x - cx) * f.ox + (p.z - cz) * f.oz, along = (p: Person) => (p.x - cx) * f.oz + (p.z - cz) * f.ox;
    const men = f.men.map((m) => m.p).sort((a, b) => out(a) + Math.abs(along(a)) - (out(b) + Math.abs(along(b))));
    const left = new Set([...men].sort((a, b) => along(a) - along(b)).slice(0, Math.floor(men.length / 2)));
    men.forEach((p, i) => {
      const side = left.has(p) ? -1 : 1, lane = side * 0.9;
      p.role = "heavy";
      const line = Math.max(46.5, Math.min(52, out(p) - 1));
      this.walkers.push({ p, key: b.gi + "," + b.gj, team: false, speed: 1.7, stuck: 0, delay: i * 0.6, path: [at(line, lane), at(43, lane), at(40 - Math.floor(i / 2) * 1.3, side * 1.1)] });
      this.posted.push(p);
    });
    this.fight = null;
  }

  private remove(people: Person[]) {
    for (const p of people) {
      this.scene.remove(p.g); p.g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      for (const list of this.bases.values()) { const i = list.indexOf(p); if (i >= 0) list.splice(i, 1); }
    }
    this.walkers = this.walkers.filter((w) => !people.includes(w.p));
  }

  expedition(b: Site) {
    if (this.fight || this.walkers.some((w) => w.team)) return;
    if (this.team.length && !this.team[0].leaving && this.bases.get(b.gi + "," + b.gj)?.includes(this.team[0])) { this.depart(b); return; }
    this.remove(this.team); this.team = [];
    const cx = (b.gi + 30) * C, cz = (b.gj + 30) * C, side = Math.floor(Math.random() * 4);
    const ox = [0, 0, -1, 1][side], oz = [-1, 1, 0, 0][side];
    const at = (v: number, u: number): [number, number] => [cx + ox * v + oz * u, cz + oz * v + ox * u];
    this.door = [ox, oz];
    const count = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const lane = i % 2 ? 0.6 : -0.6, start = this.host.collide(...at(72 + i * 1.4, lane), 0.3);
      const p = person("explorer", "walk", start[0], start[1], Math.atan2(-ox, -oz), i + Math.floor(Math.random() * 4));
      this.scene.add(p.g); this.team.push(p);
      this.walkers.push({ p, key: b.gi + "," + b.gj, team: true, speed: 1.5, stuck: 0, path: [at(52 + i * 1.2, lane), at(43, lane), at(39 - Math.floor(i / 2) * 1.6, (i % 2 ? 1 : -1) * 0.9)] });
    }
    this.announce(fresh(PA_SIGHT));
  }

  private depart(b: Site) {
    const key = b.gi + "," + b.gj, [ox, oz] = this.door, cx = (b.gi + 30) * C, cz = (b.gj + 30) * C;
    const at = (v: number, u: number): [number, number] => [cx + ox * v + oz * u, cz + oz * v + ox * u];
    const list = this.bases.get(key)!;
    this.team.forEach((p, i) => {
      const lane = i % 2 ? 0.6 : -0.6;
      list.splice(list.indexOf(p), 1);
      const out = this.wayOut(b, p, 1 + ox, 1 + oz);
      p.pose = "walk"; p.leaving = true; p.look = 0; p.roam = undefined;
      this.walkers.push({ p, key, team: true, gone: true, speed: 1.4 - i * 0.05, stuck: 0, delay: i * 0.8, path: [...out, at(41, lane), at(52, lane), at(68, lane), at(88 + i, lane)] });
    });
    this.announce(fresh(PA_OUT));
  }

  private startRounds(key: string, p: Person, tour: string[]) {
    const [gi, gj] = key.split(",").map(Number), near = (v: number) => Math.max(0, Math.min(2, Math.round((v - 15) / 30)));
    const i = near(p.x - gi * C), j = near(p.z - gj * C);
    p.roam = { i, j, pi: i, pj: j, wait: Math.random() * 3, stuck: 0, tour, path: [{ x: gi * C + 15 + i * 30, z: gj * C + 15 + j * 30 }] };
  }

  private wayOut(b: Site, p: Person, gi: number, gj: number): [number, number][] {
    const r = p.roam, at = (i: number, j: number): [number, number] => [b.gi * C + 15 + i * 30, b.gj * C + 15 + j * 30];
    if (!r) return [];
    let way = r.path.filter((s) => s.out);
    if (way.length === 3 && r.path.length > 3 && r.path[0].x === way[1].x && r.path[0].z === way[1].z) way = [];
    const path: [number, number][] = way.map((s) => [s.x, s.z]);
    let i = r.i, j = r.j;
    path.push(at(i, j));
    while (i !== gi) path.push(at((i += Math.sign(gi - i)), j));
    while (j !== gj) path.push(at(i, (j += Math.sign(gj - j))));
    return path;
  }

  private walk(dt: number) {
    for (const w of [...this.walkers]) {
      const p = w.p, [gx, gz] = w.path[0], dx = gx - p.x, dz = gz - p.z, d = Math.hypot(dx, dz);
      if (d < 0.3) {
        w.path.shift(); w.stuck = 0; w.best = undefined;
        if (w.path.length) continue;
        if (w.gone) {
          this.remove([p]); this.team = this.team.filter((o) => o !== p);
          if (!this.team.length) this.announce(fresh(PA_GONE));
          continue;
        }
        p.pose = "stand"; p.g.position.y = 0;
        p.legs.forEach((l) => { l.rotation.x = 0; l.children[1].rotation.x = 0; });
        this.walkers.splice(this.walkers.indexOf(w), 1);
        this.bases.get(w.key)?.push(p);
        if (w.team || this.posted.includes(p)) this.startRounds(w.key, p, w.team ? TOUR.explorer : TOUR.soldier);
        if (w.team && !this.walkers.some((o) => o.team)) this.announce(fresh(PA_HOME));
        continue;
      }
      this.near.push(p);
      if ((w.delay ?? 0) > 0) { w.delay! -= dt; continue; }
      if (p.look > 0) { p.look -= dt; continue; }
      const [wx, wz] = this.route(p, this.t, p.x, p.z, gx, gz, 0.25), hx0 = wx - p.x, hz0 = wz - p.z, hd = Math.hypot(hx0, hz0) || 1;
      const step = Math.min(hd, dt * w.speed);
      const slip = w.stuck >= 1.5;
      if (w.best === undefined || d < w.best - 0.25) { w.best = d; w.since = 0; } else w.since = (w.since ?? 0) + dt;
      if (w.since! > 1) {
        w.since = 0;
        if (d < 1.4 && w.path.length === 1) { w.path[0] = [p.x, p.z]; continue; }
        w.push = 1.5;
      }
      const push = (w.push = Math.max(0, (w.push ?? 0) - dt)) > 0;
      const free = (x: number, z: number): [number, number] => (slip ? [x, z] : this.host.collide(x, z, 0.25));
      const next = push ? free(p.x + (hx0 / hd) * step, p.z + (hz0 / hd) * step) : dodge(p, this.crowd, hx0, hz0, step, free);
      if (!next || Math.hypot(next[0] - p.x, next[1] - p.z) < step * 0.4) w.stuck += dt;
      if (w.stuck > 2.5) w.stuck = 0;
      if (!next) { if (d < 0.9) w.path[0] = [p.x, p.z]; continue; }
      const [nx, nz] = next;
      p.x = nx; p.z = nz; p.phase += dt * w.speed * 4.5;
      p.g.position.set(nx, Math.abs(Math.cos(p.phase)) * 0.025, nz);
      const turn = Math.atan2(hx0, hz0) - p.g.rotation.y;
      p.g.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 7);
      p.legs.forEach((l, i) => { l.rotation.x = Math.sin(p.phase + i * Math.PI) * 0.45; l.children[1].rotation.x = Math.max(0, -Math.cos(p.phase + i * Math.PI)) * 0.7; });
      p.arms.forEach((a, i) => (a.rotation.x = -Math.sin(p.phase + i * Math.PI) * 0.3));
      if (p.rig) p.rig.rotation.x = 0.5;
    }
  }

  private route: ReturnType<typeof makeNav>;
  constructor(private scene: THREE.Scene, private host: LifeHost) { this.route = makeNav((x, z, r) => host.collide(x, z, r)); if (host.taken.has("cook")) this.cookAt = 0; }

  private hall: Person[] = [];
  private hail = 0;
  halls(dt: number, b: Site | null, px: number, pz: number, yaw: number) {
    const inHall = !!b;
    this.hail -= dt;
    if (!this.hall.length) { if (!inHall) return; this.hall = [0, 1].map((i) => { const p = person(i ? "heavy" : "guard", "walk", 1e6, 0, 0, i + 2); this.scene.add(p.g); return p; }); }
    const lane = (v: number) => { const k = Math.floor(v / 45) * 45; return [1, 15, 29].map((l) => k + l * C).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0]; };
    const who = b && this.hail <= 0 ? this.hall.find((p) => p.g.visible && Math.hypot(p.x - px, p.z - pz) < 14 && this.host.los(p.x, p.z, px, pz)) : undefined;
    if (b && who) {
      const dx = (b.gi + 30) * C - px, dz = (b.gj + 30) * C - pz;
      const ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw), right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      if (Math.max(Math.abs(dx), Math.abs(dz)) > 50) {
        const way = Math.abs(ahead) > Math.abs(right) ? (ahead > 0 ? "straight ahead" : "behind you") : right > 0 ? "off to your right" : "off to your left";
        const m = Math.max(10, Math.round(Math.hypot(dx, dz) / 10) * 10);
        this.hail = 45; this.host.sound?.murmur([who.x, 1.6, who.z], who);
        this.host.say("Patrol: \"" + fresh([
          `Hey, wanderer! M.E.G. base ${way}, about ${m} metres!`,
          `You there! There's a base ${way}. Roughly ${m} metres. Get moving!`,
          `Lost? Base Alpha's ${way}, ${m} metres or so. Look for the floodlights.`,
          `Don't linger out here! Safety's ${way}, around ${m} metres.`,
        ]) + "\"", 6);
      }
    }
    this.hall.forEach((p, i) => {
      if (inHall && Math.hypot(p.x - px, p.z - pz) > 40) {
        const axis = Math.abs(lane(px) - px) < Math.abs(lane(pz) - pz) ? 1 : 0;
        p.axis = axis as 0 | 1; p.dir = -1; p.x = axis ? lane(px) : px + 20 + i * 1.5; p.z = axis ? pz + 20 + i * 1.5 : lane(pz);
      }
      p.g.visible = Math.hypot(p.x - px, p.z - pz) < 40;
      const move = Math.hypot(p.x - px, p.z - pz) > 1;
      if (move) {
        const next = dodge(p, this.hall, p.axis ? 0 : p.dir, p.axis ? p.dir : 0, dt * 1.1, (x, z) => this.host.collide(x, z, 0.25));
        if (next) { [p.x, p.z] = next; p.phase += dt * 5.4; }
      }
      p.g.position.set(p.x, 0, p.z); p.g.rotation.y = p.axis ? (p.dir > 0 ? 0 : Math.PI) : (p.dir * Math.PI) / 2;
      p.legs.forEach((l, j) => (l.rotation.x = move ? Math.sin(p.phase + j * Math.PI) * 0.45 : 0));
      if (move && p.g.visible && Math.sin(p.phase) * Math.sin(p.phase - dt * 5.4) < 0) this.host.sound?.footstep(false, false, [p.x, 0.1, p.z], 1.6);
    });
  }

  private plan(b: Site, r: Roam) {
    if (r.home) {
      for (let n = 0; n < 12; n++) {
        const x = r.home.x + (Math.random() - 0.5) * 7, z = r.home.z + (Math.random() - 0.5) * 7;
        const [hx, hz] = this.host.collide(x, z, 0.35);
        if (Math.hypot(hx - x, hz - z) < 0.01 && this.host.los(r.home.x, r.home.z, x, z)) { r.path = [{ x, z, stay: 6 + Math.random() * 14 }]; return; }
      }
      r.wait = 5; return;
    }
    const X = b.gi * C, Z = b.gj * C, cx = 15 + r.i * 30, cz = 15 + r.j * 30;
    const to = (x: number, z: number, stay?: number): Spot => ({ x: X + x, z: Z + z, stay });
    const danger = this.fight;
    if (r.tour && !r.aim) {
      const kind = r.tour[Math.floor(Math.random() * r.tour.length)], all: { i: number; j: number; q: number }[] = [];
      for (let id = 0; id < 9; id++) for (let q = 0; q < 4; q++) if (quadKind(b, id, q) === kind) all.push({ i: id % 3, j: Math.floor(id / 3), q });
      r.aim = all[Math.floor(Math.random() * all.length)];
    }
    const arrived = !!r.aim && r.aim.i === r.i && r.aim.j === r.j;
    if (!danger && (r.tour ? arrived || !r.aim : Math.random() < 0.4)) {
      const q = r.aim?.q ?? Math.floor(Math.random() * 4), id = r.j * 3 + r.i, side = q % 2 ? 1 : -1;
      const top = r.j * 30 + (q > 1 ? 16.7 : 1.7), line = r.i * 30 + (q % 2 ? 16.6 : 13.4);
      const door = top + 3.1 + hash01(b.gi, 0x32, b.gj, id, q * 2 + 1) * 6;
      const spots: Spot[] = [];
      for (let n = 0; n < 40 && spots.length < (r.tour ? 3 : 1); n++) {
        const t = to(line + side * (2 + Math.random() * 8), top + 1.5 + Math.random() * 8.5, 5 + Math.random() * 8);
        const [hx, hz] = this.host.collide(t.x, t.z, 0.35);
        if (Math.hypot(hx - t.x, hz - t.z) < 0.01) spots.push(t);
      }
      const inside = to(line + side * 1.2, door), back = (s: Spot): Spot => ({ ...s, out: true });
      r.aim = undefined;
      r.path = [to(cx, door), inside, ...spots, back(inside), back(to(cx, door)), back(to(cx, cz))];
      return;
    }
    const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([u, v]) => [r.i + u, r.j + v]).filter(([i, j]) => i >= 0 && i < 3 && j >= 0 && j < 3);
    const onward = open.filter(([i, j]) => i !== r.pi || j !== r.pj);
    const ahead = onward.find(([i, j]) => i === 2 * r.i - r.pi && j === 2 * r.j - r.pj);
    const aim = r.aim, nearer = aim && open.find(([i, j]) => Math.abs(aim.i - i) + Math.abs(aim.j - j) < Math.abs(aim.i - r.i) + Math.abs(aim.j - r.j));
    const [ni, nj] = nearer ? nearer : ahead && Math.random() < 0.6 ? ahead : onward[Math.floor(Math.random() * onward.length)] ?? open[0];
    if (danger) {
      const far = (i: number, j: number) => -(i * danger.ox + j * danger.oz);
      const [fi, fj] = [[r.i, r.j], ...open].reduce((a, c) => (far(c[0], c[1]) > far(a[0], a[1]) ? c : a));
      if (fi === r.i && fj === r.j) { r.wait = 3; return; }
      r.pi = r.i; r.pj = r.j; r.i = fi; r.j = fj; r.path = [to(15 + fi * 30, 15 + fj * 30)];
      return;
    }
    r.pi = r.i; r.pj = r.j; r.i = ni; r.j = nj;
    r.path = [to(15 + ni * 30, 15 + nj * 30, Math.random() < 0.2 ? 1.5 + Math.random() * 2 : 0)];
  }

  private roam(dt: number, b: Site, p: Person, d: number) {
    const r = p.roam!, rest = (k: number) => { p.legs.forEach((l) => { l.rotation.x *= k; l.children[1].rotation.x *= k; }); p.g.position.set(p.x, 0, p.z); };
    if (p.look > 0 || d < 0.9) { rest(Math.max(0, 1 - dt * 8)); return; }
    if (r.wait > 0) {
      r.wait -= dt; rest(Math.max(0, 1 - dt * 8));
      const busy = Math.sin(this.t * 0.6 + p.phase) > 0;
      if (p.role !== "heavy") p.arms.forEach((a, i) => (a.rotation.x = busy ? -0.8 + Math.sin(this.t * 5 + i * 2) * 0.2 : 0));
      return;
    }
    if (!r.path.length) this.plan(b, r);
    const goal = r.path[0];
    if (!goal) return;
    const left = Math.hypot(goal.x - p.x, goal.z - p.z);
    if (left < 0.35 || (left < 0.9 && crowded(p, this.crowd, goal.x, goal.z))) {
      r.path.shift(); r.wait = goal.stay ?? 0; r.stuck = 0; return;
    }
    const [wx, wz] = this.route(p, this.t, p.x, p.z, goal.x, goal.z, 0.25), hx = wx - p.x, hz = wz - p.z, hd = Math.hypot(hx, hz);
    if (hd < 0.01) return;
    const step = Math.min(hd, dt * 1.05);
    let nx = p.x + (hx / hd) * step, nz = p.z + (hz / hd) * step;
    const slip = r.stuck >= 2;
    const next = dodge(p, this.crowd, hx, hz, step, (x, z) => (slip ? [x, z] : this.host.collide(x, z, 0.25)));
    if (!next || Math.hypot(next[0] - p.x, next[1] - p.z) < step * 0.4) r.stuck += dt;
    if (r.stuck > 4) { r.stuck = 0; if (goal.stay) r.path.shift(); }
    if (!next) { rest(Math.max(0, 1 - dt * 8)); return; }
    [nx, nz] = next;
    const was = [p.x, p.z];
    p.x = nx; p.z = nz; p.phase += dt * 5.2;
    const turn = Math.atan2(nx - was[0], nz - was[1]) - p.g.rotation.y;
    p.g.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 7);
    p.g.position.set(nx, Math.abs(Math.cos(p.phase)) * 0.025, nz);
    p.legs.forEach((l, i) => { l.rotation.x = Math.sin(p.phase + i * Math.PI) * 0.45; l.children[1].rotation.x = Math.max(0, -Math.cos(p.phase + i * Math.PI)) * 0.7; });
    if (p.role !== "heavy") p.arms.forEach((a, i) => (a.rotation.x = -Math.sin(p.phase + i * Math.PI) * 0.3));
  }

  private crowd: Person[] = [];
  private blackout = false;
  update(dt: number, b: Site | null, px: number, pz: number, lightsOut: boolean) {
    this.t += dt; this.near = [];
    const key = b ? b.gi + "," + b.gj : "";
    if (b && !this.bases.has(key)) { const people = populate(b); people.forEach((p) => this.scene.add(p.g)); this.bases.set(key, people); }
    this.crowd = [...(this.bases.get(key) ?? []).filter((p) => p.pose !== "lie"), ...this.walkers.map((w) => w.p), ...(this.fight?.men.map((m) => m.p) ?? [])];
    for (const [k, people] of this.bases) for (const p of people) {
      const d = Math.hypot(p.x - px, p.z - pz);
      p.g.visible = k === key && d < 36;
      if (!p.g.visible) continue;
      this.near.push(p);
      p.look = Math.max(0, p.look - dt);
      const want = p.look > 0 ? Math.max(-1, Math.min(1, Math.atan2(Math.sin(Math.atan2(px - p.x, pz - p.z) - p.g.rotation.y), Math.cos(Math.atan2(px - p.x, pz - p.z) - p.g.rotation.y)))) : Math.sin(this.t * 0.23 + p.phase) * 0.25;
      if (p.pose !== "lie") p.head.rotation.y += (want - p.head.rotation.y) * Math.min(1, dt * 3);
      if (p.helping) continue;
      if (p.roam) this.roam(dt, b!, p, d);
      else if (p.pose === "walk" && d > 0.9 && p.look === 0) {
        let at = p.axis ? p.z : p.x;
        at += p.dir * dt * 1.05;
        if (at > p.max || at < p.min) p.dir *= -1;
        const next = dodge(p, this.crowd, p.axis ? 0 : p.dir, p.axis ? p.dir : 0, dt * 1.05, (x, z) => this.host.collide(x, z, 0.25));
        if (next) [p.x, p.z] = next;
        const before = Math.sin(p.phase);
        p.phase += dt * 5.2;
        p.g.position.set(p.x, Math.abs(Math.cos(p.phase)) * 0.025, p.z);
        p.g.rotation.y = p.axis ? (p.dir > 0 ? 0 : Math.PI) : (p.dir * Math.PI) / 2;
        p.legs.forEach((l, i) => { const s = Math.sin(p.phase + i * Math.PI); l.rotation.x = s * 0.45; l.children[1].rotation.x = Math.max(0, -Math.cos(p.phase + i * Math.PI)) * 0.7; });
        if (p.role !== "heavy") p.arms.forEach((a, i) => (a.rotation.x = -Math.sin(p.phase + i * Math.PI) * 0.3));
        if (d < 14 && before * Math.sin(p.phase) < 0) this.host.sound?.footstep(false, false, [p.x, 0.1, p.z], 1.8);
      } else if (p.pose === "walk") { [...p.legs, ...p.legs.map((l) => l.children[1]), ...(p.role === "heavy" ? [] : p.arms)].forEach((l) => (l.rotation.x *= Math.max(0, 1 - dt * 8))); p.g.position.y = 0; }
      else if (p.pose === "stand" && p.role !== "heavy") p.arms.forEach((a, i) => (a.rotation.x = Math.sin(this.t * 0.7 + p.phase + i) * 0.05));
      else if (p.pose === "sit" && p.role === "staff") p.arms.forEach((a, i) => (a.rotation.x = -0.75 + Math.sin(this.t * 7 + i * 2 + p.phase) * 0.04));
    }
    const s = this.host.sound;
    if (!b) { s?.babble(0); return; }
    const bx = (b.gi + 30) * C, bz = (b.gj + 30) * C, off = Math.max(Math.abs(px - bx), Math.abs(pz - bz)) - 45;
    s?.babble(Math.max(0, Math.min(1, 1 - off / 15)));
    if ((this.chatter -= dt) < 0) {
      this.chatter = 0.6 + Math.random() * 1.8;
      const who = this.near.filter((p) => p.pose !== "lie" && Math.hypot(p.x - px, p.z - pz) < 14);
      if (who.length) { const p = who[Math.floor(Math.random() * who.length)]; s?.murmur([p.x, 1.6, p.z], p); }
    }
    if (off < 30 && lightsOut !== this.blackout) {
      this.blackout = lightsOut; this.pa = 25 + Math.random() * 30;
      if (lightsOut) { this.alarm = Math.min(this.alarm, 8 + Math.random() * 6); this.announce(fresh(PA_DARK)); }
      else { this.alarm = 180 + Math.random() * 120; this.announce("Power is back. Check on your bunkmates and report anything missing."); }
    }
    if ((this.pa -= dt) < 0 && !this.fight) { this.pa = 25 + Math.random() * 30; this.announce(fresh(this.blackout ? PA_DARK : PA)); }
    if ((this.call -= dt) < 0 && off > 1 && off < 30 && !this.fight) {
      const g = this.near.find((p) => p.role === "guard" || p.role === "heavy");
      if (g) { this.call = 45; g.look = 4; s?.murmur([g.x, 1.6, g.z], g); this.host.say(fresh(["Guard: \"Hey! Wanderer! Over here, it's safe inside!\"", "Guard: \"You, by the pillars! Come in before the lights go!\"", "Guard: \"Walk, don't run. We've got you covered.\"", "Guard: \"Gate's open. Come and get something to drink.\""]), 5); }
    }
    if (off < (this.lastRaid < 0 && !this.blackout ? 0 : 30) && !this.fight && (this.alarm -= dt) < 0) { this.raid(b, px, pz); }
    this.battle(dt, b);
    this.support(dt, b, px, pz);
    this.walk(dt);
    if ((this.trip -= dt) < 0 && off < 30 && !this.fight && !this.blackout) {
      this.expedition(b);
      this.trip = this.team[0] && !this.team[0].leaving ? 100 + Math.random() * 60 : 180 + Math.random() * 120;
    }
  }

  private announce(line: string) {
    this.host.sound?.chime(); this.host.say("PA: " + line, 5);
    if (typeof speechSynthesis !== "undefined" && this.host.sound) { const u = new SpeechSynthesisUtterance(line); u.rate = 0.9; u.pitch = 0.8; u.volume = 0.5; speechSynthesis.speak(u); }
  }

  private target(b: Site | null, px: number, pz: number, yaw: number) {
    if (!b) return null;
    const ahead = (x: number, z: number, r: number) => { const d = Math.hypot(x - px, z - pz); return d < r && ((x - px) * -Math.sin(yaw) + (z - pz) * -Math.cos(yaw)) > d * 0.4; };
    const p = this.near.find((q) => q.pose !== "lie" && ahead(q.x, q.z, 2.2));
    if (p) return { p };
    const cx = Math.floor(px / 45), cz = Math.floor(pz / 45);
    const shelf = furniture(b, cx, cz).find((f) => f.take && ahead((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, 2.2) && !this.host.taken.has(f.x0 + "," + f.z0));
    return shelf ? { shelf } : null;
  }
  canUse(b: Site | null, px: number, pz: number, yaw: number) { return !!this.target(b, px, pz, yaw); }

  use(b: Site | null, px: number, pz: number, yaw: number) {
    const t = this.target(b, px, pz, yaw);
    if (!t) return false;
    if (t.p) {
      if (!talkReady()) return true;
      t.p.look = 3;
      if (t.p.role === "cook" && this.t - this.cookAt > 90 && this.host.give("almond")) { this.cookAt = this.t; this.host.taken.add("cook"); this.host.say("\"Here. Drink it slow.\" (Almond Water)", 4); this.host.sound?.murmur([t.p.x, 1.6, t.p.z], t.p, "Here. Drink it slow."); }
      else { const line = fresh(t.p.leaving ? LEAVING : LINES[t.p.role]); this.host.say(line, t.p.role === "explorer" ? 7 : 4); this.host.sound?.murmur([t.p.x, 1.6, t.p.z], t.p, line); }
    } else {
      const id = t.shelf.take!;
      if (!this.host.give(id)) this.host.say("I can't carry any more.", 3);
      else { this.host.taken.add(t.shelf.x0 + "," + t.shelf.z0); this.host.say(id === "almond" ? "Almond Water, off the shelf." : "A tin of Royal Rations.", 3); }
    }
    return true;
  }
  dispose() { for (const { p } of this.walkers) this.scene.remove(p.g); for (const people of this.bases.values()) for (const p of people) { this.scene.remove(p.g); p.g.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); } if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); }
}
