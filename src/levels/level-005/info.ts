// Level 5 info for the menus, database and exit list.
import type { LevelInfo } from "../types";
import { CREDIT, LEVEL5 } from "./archive";

const info: LevelInfo = {
  number: 5,
  name: "Terror Hotel",
  controls: ["WASD move", "Shift run", "Mouse look", "Space jump", "C crouch", "E use", "F torch", "1 drink Almond Water", "4 battery", "Esc pause"],
  credit: CREDIT,
  hints: ["The paintings were facing the other way.", "Someone laughed behind the wall.", "The carpet swallows your footsteps."],
  nearExit: {
    any: [
      { d: 110, lines: ["Somewhere far off a cable hums, then stops."] },
      { d: 60, lines: ["The music thins out. Something else is close.", "A draught moves along the carpet, from a door that should be shut."] },
      { d: 28, lines: ["The air changes here. A way out is very near."] },
    ],
  },
  exits: [
    { to: 16, how: "orange gallium patch in the Boiler Room", door: true },
    { to: 4, how: "stairs", door: true },
    { to: 3, how: "elevator", door: true },
    { to: 6, how: "Boiler Room hatch", door: true },
    { to: 9, how: "dark wooden door", door: true },
    { to: 98, how: "metal door in the Main Hall", door: true },
    { to: 171, how: "M.E.G. secured wing", door: true },
  ],
  archive: { sd: "2", title: "Level 5 — “Terror Hotel”", danger: ["Unsafe"], sections: LEVEL5 },
};
export default info;
