// Level 3 info for the menus, database and exit list.
import type { LevelInfo } from "../types";
import { CREDIT, LEVEL3 } from "./archive";

const info: LevelInfo = {
  number: 3,
  name: "Electrical Station",
  controls: ["WASD move", "Shift run", "Mouse look", "Space jump", "C crouch", "E use", "F torch", "1–6 items", "Esc pause"],
  credit: CREDIT,
  hints: ["The hum is inside my teeth.", "Something moved behind the bars.", "The air smells of hot dust."],
  nearExit: {
    any: [
      { d: 90, lines: ["A motor started somewhere far off, then stopped. A lift?"] },
      { d: 45, lines: ["Cables are creaking inside the walls. Something hauls up and down nearby."] },
      { d: 18, lines: ["Cold air along the floor. There's a lift shaft close by."] },
    ],
  },
  exits: [
    { to: 16, how: "orange gallium patch in a Boiler Room", door: true },
    { to: 4, how: "lift", door: true },
    { to: 5, how: "lift (rare)", door: true },
    { to: 11, how: "door in Base Gamma", door: false },
  ],
  archive: { sd: "4", title: "Level 3 — “Electrical Station”", danger: ["Extremely dangerous"],
    sections: LEVEL3.map((s): [string, string[]] => [s.heading, [...s.canon, ...(s.design ?? []).map((d) => "In this game: " + d)]]) },
};
export default info;
