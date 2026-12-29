// Level 0 info for the menus, database and exit list.
import type { LevelInfo } from "../types";
import { archive } from "./archive";

const info: LevelInfo = {
  number: 0,
  name: "Threshold",
  controls: ["WASD move", "Shift run", "Mouse look", "Space jump", "C crouch", "V cover ears", "F torch", "T focus (noclip)", "Esc pause"],
  tip: "Find the wall that flickers.",
  credit: "Based on Level 0 (original 4chan concept; adapted by u/Deveyerr, rewritten by etoisle, blurb by akarine147), Backrooms Wiki (backrooms-wiki.wikidot.com/level-0), CC BY-SA 3.0.",
  hints: ["The hum changes pitch when I stop walking.", "I'm sure I passed this corner already.", "The carpet is wetter here.", "Something about that wall feels thin."],
  nearExit: {
    any: [
      { d: 100, lines: ["Was that a buzz? Not from the lights. Somewhere far off.", "Something under the hum just skipped."] },
      { d: 50, lines: ["That buzzing isn't coming from the ceiling.", "One sound keeps stuttering. It's closer now."] },
      { d: 15, lines: ["It's right here. One of these walls won't hold still.", "My teeth itch. A wall nearby is crackling."] },
    ],
  },
  exits: [
    { to: 1, how: "flickering wall", door: true },
  ],
  archive,
};
export default info;
