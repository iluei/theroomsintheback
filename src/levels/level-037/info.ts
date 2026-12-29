import type { LevelInfo } from "../types";
import archive from "./archive";

const info: LevelInfo = {
  number: 37,
  name: "Sublimity (Poolrooms)",
  controls: ["WASD move", "Shift run", "Mouse look", "Space jump / swim up", "C crouch / dive", "F torch", "Esc pause"],
  tip: "The water is warm. Stay in it a while.",
  credit: "Level 37 by egglord, backrooms-wiki.wikidot.com, CC BY-SA 3.0",
  hints: ["The water eases your mind.", "Deep water always has a way back to the air.", "Not every corridor is like the others."],
  nearExit: {
    any: [
      { d: 110, lines: ["The water is moving a little differently here.", "You notice the ripples have a rhythm."] },
      { d: 60, lines: ["Something about this water is pulling, very gently.", "The air smells faintly of somewhere else."] },
      { d: 26, lines: ["One place nearby is not like the rest.", "The quiet has a gap in it, close by."] },
    ],
  },
  exits: [
    { to: 130, how: "Immerse yourself completely in a particular deep, bright pool.", door: true },
    { to: 43, how: "Walk into a particular enclosed, dark tunnel.", door: true },
    { to: 233, how: "Follow a particular corridor until it becomes another.", door: true },
  ],
  archive,
};
export default info;
