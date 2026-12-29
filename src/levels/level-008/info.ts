// Level 8 info for the menus, database and exit list.
import type { LevelInfo } from "../types";
import type { Ring } from "../../shared/system/exit-sense";
import { CREDIT, SECTIONS } from "./archive";
import survey from "./cave-survey.webp";

export const INFO_HINTS = [
  "The echo of your step came back a beat too late.",
  "Somewhere very far off, someone screamed. Or water did.",
  "You could swear you have passed that rock before. The one like a face.",
  "Your lamp seems smaller than it should be.",
  "Something with too many legs crossed your boot.",
  "The whole weight of the earth is above you.",
  "A click. Then another, from the other side.",
];

export const NEAR_EXIT: Ring[] = [
  { d: 130, lines: ["The air moved. It smelled of somewhere else.", "A draught, very faint, where there should be none."] },
  { d: 65, lines: ["The drips here keep time with something that isn't water.", "Old scratches on the rock. People have come this way, and not come back."] },
  { d: 28, lines: ["The stone underfoot sounds hollow. Something here goes through.", "Warmth, or light, or a hum — the cave is not the only thing here."] },
];

const info: LevelInfo = {
  number: 8,
  name: "Cave Systems",
  controls: ["WASD move", "Shift run", "Mouse look", "Space jump", "C crouch", "E / click use", "F torch", "T focus (noclip)", "1–6 items", "Esc pause"],
  tip: "Follow the numbered M.E.G. markers. Stay dry, stay awake, and keep a battery pack back.",
  credit: CREDIT,
  hints: INFO_HINTS,
  nearExit: { any: NEAR_EXIT },
  exits: [
    { to: 9, how: "the end of the 9th Road", door: true },
    { to: 2, how: "a vent in the Rottnest ceiling, through the rats (advised against)", door: true },
    { to: 203, how: "a door in a cave near Harmouth Camp 4", door: true },
    { to: 41, how: "dragged into a tar pool", door: true },
    { to: 91, how: "dragged into a tar pool", door: true },
    { to: 75, how: "a rare, tight passage coated in a silvery substance", door: true },
    { to: 93, how: "no-clipping through certain cave walls", door: true },
    { to: 205, how: "no-clipping through the ceiling", door: false },
    { to: 69, how: "falling through the floor", door: false },
  ],
  archive: {
    sd: "4",
    bullets: ["Extreme environmental risk", "Very difficult to exit", "Extreme hostile presence"],
    title: "Level 8 — “Cave Systems”",
    danger: ["Survival Difficulty Class 4", "Extreme environmental risk. Very difficult to exit. Extreme hostile presence."],
    figures: { "Cave Survey": { src: survey, alt: "Observable map of the Level 8 cave system" } },
    sections: SECTIONS.map((s): [string, string[]] => [s.heading, [...s.canon, ...(s.design ?? []).map((d) => "In this game (invention): " + d)]]),
  },
};
export default info;
