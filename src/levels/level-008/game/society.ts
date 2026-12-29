// The Harmouth Speleological Society: its members and their expeditions.
import { Cavers, type Caver, type CaverSpec } from "./cavers";
import type { World } from "./world";

const LINES = [
  ["Harmouth Society. Sir Reginald founded us, and we still do it properly.", "Suits are free at any of our camps. Hypothermia is not optional."],
  ["We helped the M.E.G. survey the 9th Road. They put up the signs; we found the way.", "Three points of contact. Always."],
  ["About a hundred of us, over base camp, the Nest and four field camps.", "If your lamp dies, sit still and shout. Someone will come."],
  ["The lab says that rock is older than it was on Tuesday.", "Don't lick the specimens. It has happened."],
];
export function populateSociety(w: World, cavers: Cavers) {
  let k = 0;
  const put = (x: number, z: number, from: number, o: Partial<CaverSpec>) => {
    const y = w.floorAt(x, z, from);
    return cavers.add({ x, y, z, yaw: k * 2.4, act: "wander", home: 7, lines: LINES[k++ % 4], ...o });
  };
  for (const s of w.spots) cavers.add({ lines: LINES[k++ % 4], role: s.act === "work" ? (s.z < w.N.base.z ? "scientist" : "cook") : "caver", ...s });
  const crowd = (id: string, n: number, r: number) => {
    const nd = w.N[id];
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, q = r * Math.sqrt((i + 0.6) / n), x = nd.x + Math.cos(a) * q, z = nd.z + Math.sin(a) * q;
      if (w.colliderAt(x, z, nd.y - 1, nd.y + 3, 0.6)) continue;
      const role = id === "base" && i % 9 === 4 ? "scientist" : id === "base" && i === 0 ? "leader" : "caver";
      put(x, z, nd.y + 2, { role, act: i % 5 === 1 ? "chat" : i % 7 === 3 ? "idle" : "wander", pack: role === "caver" && i % 3 === 0 });
    }
  };
  crowd("base", 34, 40); crowd("nest", 12, 22);
  for (const id of w.campIds) crowd(id, 7, 9);
}

const CALLS = {
  muster: ["Attention, base camp. Expedition {n}, muster at the Nest road.", "Expedition {n}, five-point check. Lamps, rope, food, water, each other.", "Expedition {n} leaves shortly. Say your goodbyes and check your knots."],
  out: ["Expedition {n} is moving out. Check your lamps.", "Expedition {n} departing by the Nest road. Good caving.", "There goes Expedition {n}. Time logged. Bring us back something odd."],
  gone: ["Expedition {n} has passed the last lamp. Radio watch begins.", "Expedition {n} is beyond the perimeter. Kettle watch, stand by.", "Expedition {n} last heard loud and clear. Carry on, everyone."],
  inbound: ["Lamps on the Nest road. Expedition {n} is on the way in.", "Radio contact. Expedition {n} is heading home, all four.", "Expedition {n} inbound. Cafeteria, four hot bowls, please."],
  home: ["Expedition {n} is back. All four accounted for.", "Welcome home, Expedition {n}. Wet kit to the gear yard, please.", "Expedition {n} has returned. Specimens go to the lab, not the soup."],
};
export const PA_IDLE = [
  "This is a reminder. Hypothermia is not optional. Wear the suit.",
  "Would whoever borrowed the blue rope please return it to the gear yard.",
  "Supper is soup. Yesterday was also soup.",
  "Laboratory notice. Please do not lick the specimens.",
  "Three points of contact. Always.",
  "Lamp batteries are on charge by the radio tent. Label yours.",
  "Sir Reginald's portrait is straight. Please leave it that way.",
  "Night shift, lights low by the sleeping tents. People are trying.",
  "If you hear grinding in the rock, find somewhere narrow and wait.",
  "Log out before you leave camp. Log in when you return. We do count.",
];
const call = (list: string[], n: number) => list[Math.floor(Math.random() * list.length)].replace("{n}", String(n));

const SPOTS = [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]];

export class Expeditions {
  private cavers: Cavers;
  private team: Caver[] = [];
  private timer = 40; private back = false; private n = 0; private mustered = false;
  private route: number[][]; private w: World;
  constructor(w: World, cavers: Cavers) {
    const e = w.edgeBetween("nest", "base"), toNest = e.a!.id === "base" ? e.pts : [...e.pts].reverse();
    this.route = toNest; this.cavers = cavers; this.w = w;
    const s = toNest[0];
    for (let i = 0; i < 4; i++) {
      const c = cavers.add({ x: s[0] + SPOTS[i][0], y: w.floorAt(s[0] + SPOTS[i][0], s[2] + SPOTS[i][1], s[1] + 2), z: s[2] + SPOTS[i][1], yaw: -1.57, act: "squad", pack: true, lines: ["Expedition kit check: rope, three lamps, food for two days.", "We go out as four and we come back as four."] });
      this.team.push(c);
    }
  }
  update(dt: number): string {
    const resting = this.timer > 0;
    if (resting) {
      if ((this.timer -= dt) > 0) {
        if (this.timer < 12 && !this.back && !this.mustered) { this.mustered = true; return call(CALLS.muster, this.n + 1); }
        return "";
      }
      this.mustered = false;
      for (const c of this.team) { c.gone = false; c.i = 0; }
      if (!this.back) this.n++;
      return call(this.back ? CALLS.inbound : CALLS.out, this.n);
    }
    let done = 0;
    const pts = this.back ? [...this.route].reverse() : this.route;
    this.team.forEach((c, i) => {
      if (c.i >= pts.length) { c.walking = false; done++; return; }
      if (c.gone) return;
      const q = pts[c.i + 1], end = !q, p = end ? [pts[c.i][0] + SPOTS[i][0], pts[c.i][1], pts[c.i][2] + SPOTS[i][1]] : pts[c.i], L = Math.hypot(p[0] - c.x, p[2] - c.z);
      if (L < 1 || (q && L < 3 && Math.hypot(q[0] - c.x, q[2] - c.z) < Math.hypot(q[0] - p[0], q[2] - p[2]))) { c.i++; c.best = 1e9; c.wait = 0; return; }
      c.act = "squad"; c.walking = true;
      this.cavers.walkTo(c, p[0], p[2], 1.5 - i * 0.07, dt, true);
      c.walking = c.moving;
    });
    this.spread();
    if (done === 4) {
      for (const c of this.team) { if (!this.back) c.gone = true; else c.act = "chat"; }
      if (this.back) {
        const mx = this.team.reduce((a, c) => a + c.x, 0) / 4, mz = this.team.reduce((a, c) => a + c.z, 0) / 4;
        for (const c of this.team) c.yaw = Math.atan2(mx - c.x, mz - c.z);
      }
      const news = call(this.back ? CALLS.home : CALLS.gone, this.n);
      this.timer = this.back ? 90 : 60; this.back = !this.back;
      return news;
    }
    return "";
  }
  private spread() {
    const t = this.team.filter((c) => !c.gone);
    for (let i = 0; i < t.length; i++) for (let k = i + 1; k < t.length; k++) {
      const a = t[i], b = t[k], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d >= 0.85) continue;
      const ux = d > 0.01 ? dx / d : 1, uz = d > 0.01 ? dz / d : 0, push = (0.85 - d) / 2;
      this.w.move(a, -ux * push, -uz * push, 1.75); this.w.move(b, ux * push, uz * push, 1.75);
    }
  }
}
