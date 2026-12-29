// M.E.G. Outpost "House Keeping": research, protection, guidance and support. The layout is game design, not canon.
import type { Builder } from "./gfx";
import type { V3 } from "./core";
import type { HubSpec } from "./hubs";
import { C, chair, chandelier, column } from "./props";

const BLUE: V3 = [0.2, 0.3, 0.5], PAPER: V3 = [0.86, 0.82, 0.68], WOOD: V3 = [0.52, 0.39, 0.27], CANVAS: V3 = [0.42, 0.45, 0.3], STEEL: V3 = [0.32, 0.34, 0.36];
type Who = { role: "staff" | "guard" | "heavy" | "explorer" | "resident" | "cook"; pose: "stand" | "sit" | "lie" | "walk"; name: string; u: number; v: number; yaw?: number; lines: string[] };

export function housekeeping(b: Builder, s: HubSpec) {
  const box = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number) => b.box(Math.min(u0, u1), y0, Math.min(v0, v1), Math.max(u0, u1), y1, Math.max(v0, v1), 0.8);
  const desk = (u: number, v: number, w: number, d: number) => {
    b.solid(u - w / 2, v - d / 2, u + w / 2, v + d / 2, true); b.m("wood", WOOD); box(u - w / 2, 0.72, v - d / 2, u + w / 2, 0.78, v + d / 2);
    for (const x of [-1, 1]) for (const z of [-1, 1]) box(u + x * (w / 2 - 0.1), 0, v + z * (d / 2 - 0.1), u + x * (w / 2 - 0.03), 0.72, v + z * (d / 2 - 0.03));
  };
  const sheet = (u: number, v: number, w = 0.28, d = 0.2, col: V3 = PAPER) => { b.m("flat", col); box(u - w / 2, 0.781, v - d / 2, u + w / 2, 0.786, v + d / 2); };
  const jar = (u: number, v: number) => { b.m("flat", [0.45, 0.55, 0.5]); b.lathe(u, v, [[0, 0], [0.07, 0], [0.07, 0.18], [0.05, 0.2], [0, 0.2]], 10, 0.78); b.m("flat", C.brass); b.lathe(u, v, [[0, 0.2], [0.055, 0.2], [0.055, 0.23], [0, 0.23]], 10, 0.78); };
  const lamp = (u: number, v: number) => { b.m("flat", [1, 0.72, 0.38], 1.4); b.lathe(u, v, [[0, 0], [0.05, 0], [0.09, 0.12], [0.07, 0.2], [0, 0.2]], 8, 0.78); b.light(u, 1.35, v, 7, 2.4, [1, 0.74, 0.45], 6); };
  const seat = (u: number, v: number, yaw: number) => chair(b, u, v, Math.atan2(Math.cos(yaw), Math.sin(yaw)), false, BLUE);

  const solid = (u: number, v: number, w: number, d: number, low = true) => b.solid(u - w / 2, v - d / 2, u + w / 2, v + d / 2, low);
  const block = (u: number, v: number, w: number, h: number, d: number, col: V3, y = 0) => { b.m("flat", col); box(u - w / 2, y, v - d / 2, u + w / 2, y + h, v + d / 2); };
  const rack = (u: number, v: number, books: boolean) => {
    solid(u, v, 2.4, 0.6, false);
    for (const x of [-1.17, 1.17]) block(u + x, v, 0.06, 2.0, 0.6, STEEL);
    for (let k = 0; k < 4; k++) {
      const y = 0.15 + k * 0.55; block(u, v, 2.28, 0.04, 0.6, STEEL, y);
      if (k < 3) for (let j = 0; j < 7; j++) block(u - 0.93 + j * 0.31, v, 0.24, books ? 0.34 + ((j + k) % 3) * 0.04 : 0.24, 0.42, books ? ([[0.45, 0.16, 0.12], [0.16, 0.26, 0.4], [0.5, 0.42, 0.24]][(j * 2 + k) % 3] as V3) : [0.5, 0.4, 0.28], y + 0.045);
    }
  };
  const quad = (p: V3[], m: V3) => { b.quad(p[0], p[1], p[2], p[3], m); const q = p.map(([x, y, z]) => [x - m[0] * 0.012, y - m[1] * 0.012, z - m[2] * 0.012] as V3); b.quad(q[0], q[1], q[2], q[3], [-m[0], -m[1], -m[2]]); };
  const bunk = (u: number, v: number) => {
    for (const x of [-0.45, 0.45]) for (const z of [-1, 1]) block(u + x, v + z, 0.08, 1.3, 0.08, WOOD);
    for (const y of [0.22, 0.9]) {
      for (const x of [-0.45, 0.45]) block(u + x, v, 0.06, 0.12, 2.0, WOOD, y);
      for (const z of [-1, 1]) block(u, v + z, 0.82, 0.12, 0.05, WOOD, y);
      block(u, v, 0.84, 0.12, 1.94, PAPER, y + 0.1);
      block(u, v - 0.26, 0.87, 0.04, 1.36, BLUE, y + 0.21); block(u, v + 0.46, 0.87, 0.05, 0.16, [0.3, 0.42, 0.62], y + 0.215);
      block(u, v + 0.76, 0.56, 0.09, 0.3, [0.93, 0.91, 0.84], y + 0.22);
    }
    b.m("flat", STEEL);
    for (const z of [-0.75, -0.45]) b.tube([u - 0.52, 0, v + z], [u - 0.52, 1.22, v + z], 0.018, 6);
    for (let y = 0.3; y < 1.1; y += 0.28) b.tube([u - 0.52, y, v - 0.75], [u - 0.52, y, v - 0.45], 0.015, 6);
  };
  const tent = (u: number, v: number) => {
    const w = 1.3, h = 2.1, v0 = v - 1.35, v1 = v + 1.35, l = Math.hypot(w, h);
    block(u, v, 2.5, 0.012, 2.66, [0.2, 0.22, 0.17]);
    for (const x of [-1, 1]) {
      const nx = (x * h) / l, ny = w / l;
      b.m("flat", CANVAS); quad([[u + x * w, 0.02, v0], [u, h, v0], [u, h, v1], [u + x * w, 0.02, v1]], [nx, ny, 0]);
      for (const [a, c, col] of [[0.55, 0.67, BLUE], [0.03, 0.08, WOOD]] as [number, number, V3][]) {
        const at = (k: number, z: number): V3 => [u + x * w * (1 - k) + nx * 0.008, h * k + ny * 0.008, z];
        b.m("flat", col); b.quad(at(a, v0), at(c, v0), at(c, v1), at(a, v1), [nx, ny, 0]);
      }
      b.m("flat", [0.5, 0.53, 0.37]);
      for (const f of [-1, 1]) b.tri([u + x * (w - 0.02), 0.03, v0 - 0.01], [u + x * 0.05, h - 0.08, v0 - 0.01], [u + x * 0.78, 0.55, v0 - 0.05], [0, 0, f]);
      b.m("flat", PAPER);
      for (const z of [v0, v1]) { const out = z < v ? -0.3 : 0.3; b.tube([u, h, z], [u + x * 0.2, 0.05, z + out], 0.006, 4); block(u + x * 0.2, z + out, 0.04, 0.09, 0.04, STEEL); }
    }
    b.m("flat", [0.36, 0.39, 0.26]);
    b.tri([u - w, 0.02, v1], [u + w, 0.02, v1], [u, h, v1], [0, 0, 1]); b.tri([u - w, 0.02, v1 - 0.012], [u + w, 0.02, v1 - 0.012], [u, h - 0.012, v1 - 0.012], [0, 0, -1]);
    b.m("flat", C.brass); b.tube([u, h + 0.02, v0 - 0.08], [u, h + 0.02, v1 + 0.08], 0.025, 6, 0.025, true);
    for (const z of [v0 + 0.02, v1 - 0.04]) b.tube([u, 0, z], [u, h, z], 0.022, 6);
    bunk(u, v + 0.2);
    for (const x of [-1, 1]) b.solid(u + x * 0.9 - 0.4, v0, u + x * 0.9 + 0.4, v1, false);
    b.solid(u - 0.5, v - 0.85, u + 0.5, v1 + 0.05, false);
  };
  let n = 0;
  const add = (w: Who) => b.npc({ id: `n${s.i},${s.j},${n++}`, u: w.u, v: w.v, name: w.name, hue: 0.6, walk: w.pose === "walk", role: w.role, pose: w.pose, yaw: w.yaw ?? 0, lines: w.lines, hu0: -9, hv0: -9, hu1: 9, hv1: 9 });
  const sitter = (role: Who["role"], name: string, u: number, v: number, yaw: number, lines: string[]) => { seat(u, v, yaw); add({ role, pose: "sit", name, u, v, yaw, lines }); };

  for (const x of [-1, 1]) for (const z of [-1, 1]) column(b, x * 2.9, z * 2.9, 5.25, 0.62);
  chandelier(b, 0, 3.7, 0, 5.6, 10, 0.62, 1, 6, 12, true);
  for (const x of [-6.5, 6.5]) for (const z of [-6.5, 6.5]) chandelier(b, x, 3.7, z, 5.6, 8, 0.62, 1, 6, 10, true);

  const RESEARCH = [["Most of this hotel moves. Some rooms never do. We're tracking how those change."], ["Deathmoth wing dust, jar four. Please don't breathe on it."], ["I'm transcribing a team's tape. Under the jazz you can hear a second record."], ["The pipe samples are clean. Almond Water, somehow."]];
  let r = 0;
  for (const u of [-8, -5.8]) for (const v of [-8, -5]) {
    desk(u, v, 1.6, 0.8); sheet(u - 0.35, v); sheet(u + 0.05, v + 0.08, 0.34, 0.26); if (r % 2) jar(u + 0.55, v - 0.15); else lamp(u + 0.55, v + 0.18);
    sitter("staff", "M.E.G. researcher", u, v + 0.72, Math.PI, RESEARCH[r++]);
  }
  desk(-3.5, -8.1, 1.7, 1.2); sheet(-3.5, -8.1, 1.45, 0.95); for (let k = -2; k <= 2; k++) sheet(-3.5 + k * 0.25, -8.1, 0.015, 0.85, [0.3, 0.24, 0.2]);
  add({ role: "staff", pose: "stand", name: "M.E.G. guide", u: -3.5, v: -6.9, yaw: Math.PI, lines: ["Going down to the Boiler Room? Follow the leaking pipes and remember your turns.", "It gets hotter the deeper you go. Turn back before you stop noticing."] });
  desk(-3.8, -5, 1, 0.7); block(-3.8, -5, 0.6, 0.32, 0.34, [0.22, 0.25, 0.2], 0.78); b.emitter(-3.8, 0.95, -5, "buzz");
  sitter("staff", "M.E.G. radio operator", -3.8, -4.3, Math.PI, ["Team two, say again? ...No, you already reported that. Tomorrow.", "If it sounds like me calling, ask it for the password."]);

  solid(5.8, -8, 4.4, 0.8); block(5.8, -8, 4.4, 0.94, 0.8, [0.34, 0.23, 0.15]); block(5.8, -8, 4.5, 0.05, 0.9, [0.62, 0.6, 0.55], 0.94);
  for (const u of [4.4, 5.6]) { b.m("flat", STEEL); b.lathe(u, -8, [[0, 0], [0.24, 0], [0.26, 0.28], [0, 0.31]], 12, 0.99); }
  for (let k = 0; k < 5; k++) block(6.4 + k * 0.28, -8, 0.1, 0.13, 0.1, PAPER, 0.99);
  add({ role: "cook", pose: "stand", name: "M.E.G. cook", u: 6, v: -9, lines: ["One cup each. It's Almond Water, not a buffet.", "Tonight it's Royal Rations. Last night was also Royal Rations.", "Eat something before you go out there."] });
  const TALK = [["Heard the jazz change sides by itself again.", "I'm not saying the soup is bad. I'm saying it's beige."], ["Team three owes me a battery."], ["You new? Sit, nobody bites in here."], ["My shift starts when this cup is empty. So it's a slow cup."]];
  let q = 0;
  for (const u of [4.6, 7.8]) {
    desk(u, -4.9, 1.8, 0.9); for (const x of [-0.4, 0.45]) block(u + x, -4.9, 0.09, 0.1, 0.09, PAPER, 0.78);
    sitter("resident", "Off-shift wanderer", u - 0.4, -5.68, 0, TALK[q++]); sitter("explorer", "Explorer on a break", u + 0.4, -4.12, Math.PI, TALK[q++]);
    seat(u + 0.45, -5.68, 0); seat(u - 0.45, -4.12, Math.PI);
  }

  const back = s.fd === 1 ? 0.4 : 0;
  for (const u of [5, 8]) for (const v of [4.6, 7.9]) tent(u, v - back);
  add({ role: "resident", pose: "lie", name: "Off-shift researcher", u: 5, v: 4.8 - back, lines: ["Mm. Ten more minutes.", "Is it my shift? The clocks here are no help."] });
  add({ role: "explorer", pose: "lie", name: "Resting explorer", u: 8, v: 8.1 - back, lines: ["Two days out. Let me have the floor for one night."] });

  for (const u of [-7.8, -4.8]) rack(u, 8.9, false);
  for (const [u, v] of [[-8.8, 4], [-7.9, 4]]) { solid(u, v, 0.8, 0.8); block(u, v, 0.8, 0.56, 0.8, WOOD); block(u, v, 0.81, 0.1, 0.81, BLUE, 0.24); }
  add({ role: "explorer", pose: "stand", name: "M.E.G. quartermaster", u: -6.4, v: 7.8, yaw: Math.PI, lines: ["Those crates are spare stores. Guests of the hotel get what we can give.", "Sign for anything you take. Yes, even string."] });
  rack(-7.8, 6.4, true);
  desk(-4.8, 4.6, 1.8, 0.9); for (let k = 0; k < 4; k++) block(-5.4, 4.6, 0.34, 0.05, 0.26, k % 2 ? BLUE : [0.45, 0.16, 0.12], 0.781 + k * 0.052); sheet(-4.6, 4.6, 0.5, 0.34); lamp(-4.1, 4.4);
  sitter("staff", "M.E.G. archivist", -4.8, 5.35, Math.PI, ["One team went out after a lost wanderer and came back having found Level 5.5.", "Every map gets a date. Old ones are still true, just not now.", "About a hundred of us are posted to House Keeping. I have the list. It's usually right."]);

  for (const [u, v, yaw] of [[-2.1, -9.2, 0], [2.1, 9.2, Math.PI], [-9.2, 2.1, Math.PI / 2], [9.2, -2.1, -Math.PI / 2]] as const) add({ role: u < -3 || v > 3 ? "heavy" : "guard", pose: "stand", name: "M.E.G. guard", u, v, yaw, lines: ["Welcome to House Keeping.", "Keep the torch low near dark doorways. Moths.", "Teams sign out here. So we know to look."] });
  const WALK: [Who["role"], string, number, number, string][] = [
    ["staff", "M.E.G. keeper", 1, 3, "House Keeping. Research first, but we guide and protect whoever comes through."],
    ["staff", "M.E.G. field researcher", -5, 0, "Counting steps between doors. Don't talk, I'll lose it. ...Lost it."],
    ["explorer", "M.E.G. scout", 0, -6, "Just back from the corridors. Two doors weren't there yesterday."],
    ["resident", "Wanderer", 5, 0, "They let me stay the night. I might stay two."],
    ["staff", "M.E.G. medic", 0, 6, "Scalds, mostly. Stay back from the leaking pipes."],
  ];
  for (const [role, name, u, v, line] of WALK) add({ role, pose: "walk", name, u, v, lines: [line, "Almond Water leaks from the Boiler Room pipes. Fill up down there."] });
}
