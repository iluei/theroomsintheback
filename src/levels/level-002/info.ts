// Level 2 info for the menus, database and exit list.
import type { LevelInfo } from "../types";
import { archive } from "./archive";

const info: LevelInfo = {
  number: 2,
  name: "Abandoned Utility Halls",
  controls: ["WASD move", "Shift run", "Mouse look", "Space jump", "C crouch", "E use", "F torch", "1–6 items", "Esc pause"],
  credit: "Based on Level 2 by Boring Talking, Backrooms Wiki (backrooms-wiki.wikidot.com/level-2), CC BY-SA 3.0.",
  hints: ["The pipes tick like something cooling.", "I hear one footstep too many.", "The heat presses on the back of my neck.", "I shouldn't stay still for long."],
  nearExit: {
    "1": [{ d: 30, lines: ["A cooler draft. It smells of wet concrete."] }, { d: 11, lines: ["There's a numbered door along here. A way back, maybe."] }],
    "3": [{ d: 30, lines: ["The floor is humming, like big machines somewhere close."] }, { d: 11, lines: ["A red door somewhere along here. The humming is behind it."] }],
    "4": [{ d: 30, lines: ["The air smells like an empty office. Out of place down here."] }, { d: 11, lines: ["A blue steel door. I can't hear anything behind it."] }],
  },
  exits: [
    { to: 16, how: "orange gallium patch in the tunnels", door: true },
    { to: 1, how: "door marked 1", door: true },
    { to: 3, how: "red door marked 3", door: true },
    { to: 4, how: "blue door marked 4", door: true },
  ],
  archive,
};
export default info;
