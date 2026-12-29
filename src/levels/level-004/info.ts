// Level 4 info for the menus, database and exit list.
import type { LevelInfo } from "../types";
import { CREDIT, LEVEL4 } from "./archive";

const info: LevelInfo = {
  number: 4,
  name: "Abandoned Office",
  controls: ["WASD move", "Shift run", "Mouse look", "Space jump", "C crouch", "E use", "F torch", "1 drink", "2 eat", "4 battery", "Esc pause"],
  tip: "The office is safe. The windows are not: a window that is not blacked out is a trap. If one is showing daylight, turn away and say that you are here.",
  credit: CREDIT,
  hints: [
  "Quiet. Clean carpet, dry air. For once nothing here smells of damp.",
  "The light is even and steady. Somebody is still paying for it.",
  "The desks are gone, but the carpet remembers where they stood.",
  "Every window so far has been painted over. Whoever did it was careful.",
  "You haven't heard another footstep in a while. Where do all the wanderers sleep?",
  "The ventilation never changes pitch. You catch yourself waiting for it to.",
  "A wing number on the wall. It doesn't say where you are, only that the building had a plan.",
  "It is calm enough to sit down. That's the part that bothers you.",
  "No one has written anything on these walls. Not a name, not a date.",
  "You could rest here. Nothing seems to mind.",
],
  nearExit: {
    any: [
  { d: 62, lines: ["The air thins out in one direction, as if there were a stairwell open somewhere."] },
  { d: 34, lines: ["A cooler draught along the floor. Stairs, or a lift shaft, close by."] },
  { d: 15, lines: ["The carpet gives way to hard floor somewhere ahead. Footsteps echo differently there."] },
],
  },
  exits: [
    { to: 3, how: "lift", door: true },
    { to: 5, how: "stairs down", door: true },
    { to: 6, how: "stairs down, colder landing", door: true },
    { to: 71, how: "basement stairs (rare)", door: true },
  ],
  archive: { sd: "1", title: "Level 4 — “Abandoned Office”", danger: ["Class 1 (safe level, resting and supply hub)"],
    sections: Object.entries(LEVEL4).map(([h, t]): [string, string[]] => [h, [t]]) },
};
export default info;
