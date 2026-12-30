import type { LevelInfo } from "../types";
import { CREDIT, SECTIONS } from "./archive";

const info: LevelInfo = {
  number: 9,
  name: "The Suburbs",
  controls: ["WASD move", "Shift run", "Mouse look", "Space jump", "C crouch", "E / click use", "F torch", "T focus (noclip)", "1 2 4 5 items", "Esc pause"],
  tip: "They cannot hear you. They only need to see you.",
  credit: CREDIT,
  hints: [
    "The crickets are very far away. It is good to hear them.",
    "Every window is dark. You keep checking anyway.",
    "Water drips from the leaves long after the rain.",
    "The sky is completely empty. You look at it for longer than you meant to.",
    "These houses look lived in. Where is everyone?",
  ],
  nearExit: {
    any: [
      { d: 130, lines: ["The street feels like it is leading somewhere.", "A draught from no particular direction smells of somewhere else."] },
      { d: 65, lines: ["Something about this stretch does not belong to the suburb.", "The night sounds thinner here, as if part of it were missing."] },
      { d: 28, lines: ["Very close now, something is not the same as the rest. Look around you.", "The hairs on your arms lift. There is a way out within a stone\u2019s throw."] },
    ],
  },
  exits: [
    { to: 10, how: "walk off the end of a walkway into the fields", door: true },
    { to: 9.1, how: "some walkways into grass fields", door: false },
    { to: 11, how: "follow the arrow street signs", door: true },
    { to: 36, how: "airport along the road to Level 11", door: false },
    { to: 113, how: "follow the power lines (chance)", door: true },
    { to: 53, how: "some house doors (random)", door: true },
    { to: 60, how: "noclip through a thin patch of street", door: true },
    { to: 283, how: "crawl into a playground tube with glowing white windows", door: true },
  ],
  archive: { sd: "5", title: "Level 9 \u2014 \u201CThe Suburbs\u201D", danger: ["Survival class 5"],
    sections: SECTIONS.map((s): [string, string[]] => [s.heading, [...s.canon, ...(s.design ?? []).map((d) => "In this game: " + d)]]) },
};
export default info;
