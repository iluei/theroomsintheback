// Level 1 info for the menus, database and exit list.
import type { LevelInfo } from "../types";
import { archive } from "./archive";

const info: LevelInfo = {
  number: 1,
  name: "The Habitable Zone",
  controls: ["WASD move", "Shift run", "Mouse look", "Space jump", "C crouch", "E open crate", "F torch", "1–6 items", "T focus (noclip)", "Esc pause"],
  tip: "If the lights fail, walk. Find a push-bar door.",
  credit: "Based on Level 1 by Praetor3005 and DivineAtlas, Backrooms Wiki (backrooms-wiki.wikidot.com/level-1), CC BY-SA 3.0.",
  hints: ["I feel counted.", "Was that crate there a moment ago?", "I should walk quietly.", "The dark between the pillars looks occupied."],
  nearExit: {
    any: [
      { d: 80, lines: ["I can hear water knocking through pipes. Somewhere over that way, or behind me.", "The air smells faintly of hot metal."] },
      { d: 25, lines: ["Rust. I can smell it from here.", "Something nearby is warm, like a boiler behind a wall."] },
    ],
  },
  exits: [
    { to: 2, how: "walk far from arrival", door: true },
  ],
  archive,
};
export default info;
