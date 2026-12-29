// Level 588 info for the menus, database and exit list.
import type { LevelInfo } from "../types";
import { archive588, WIKI_CREDIT } from "./archive";

const info: LevelInfo = {
  number: 588,
  name: "Obsession",
  controls: ["WASD move", "Shift run", "Mouse look", "Space jump", "C crouch / dive", "E use", "F torch", "Q set down", "1–6 items", "T focus (noclip)", "Esc pause"],
  credit: WIKI_CREDIT + ".",
  hints: ["It's so quiet I can hear myself blink.", "The sunset hasn't moved.", "I could stay here. I probably shouldn't."],
  nearExit: {
    any: [
      { d: 22, lines: ["That pool is very still at the far end. It looks deeper than it should."] },
      { d: 3, lines: ["I can't see the bottom properly. Something about it pulls."] },
    ],
  },
  exits: [
    { to: 37, how: "dive in a pool", door: true },
    { to: 42, how: "volcano", door: false },
    { to: 48, how: "noclip into a struct", door: false },
  ],
  archive: archive588,
};
export default info;
