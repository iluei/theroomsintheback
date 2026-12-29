import type { LevelInfo } from "../types";
import archive from "./archive";

const info: LevelInfo = {
  number: 6,
  name: "Lights Out",
  controls: ["WASD move · Shift run · mouse look", "C crouch · Space jump · E use", "Q hold to feel walls · F torch · Esc pause", "` dev mode (map, teleports)"],
  tip: "You cannot see here. Red along the edge of the screen is touch. White along the edge is sound, on the side it comes from.",
  credit: "Level 6 “Lights Out” after the Backrooms Wiki article by Bart0nius (CC BY-SA 3.0).",
  hints: [
    "Walls show red where you touch them. Top is ahead, bottom is behind.",
    "Hold Q to reach out. Red means a wall within reach; a dark side is a way through.",
    "White glows are sounds. Top is ahead of you. They point to the opening the sound comes through, not through the walls.",
    "Every so often something knocks on a pipe, far off, toward the way down. Follow it.",
    "Faint waves are said to mean a stairwell down.",
    "Some voices here only copy. Walk away from them.",
    "If someone begs you to flip a switch, you do not have to.",
  ],
  nearExit: {
    "7": [
      { d: 130, lines: ["Far off, something long and soft rises and falls.", "A slow sound, now and then. Like breathing, but larger."] },
      { d: 65, lines: ["Waves. You are almost sure of it.", "The sound again. It has a shore in it."] },
      { d: 28, lines: ["The air has changed. The sound is close.", "Cooler. Damp. The waves are right there."] },
    ],
  },
  exits: [
    { to: 7, how: "A stairwell at the end of a dead end, found by listening for faint waves.", door: true },
    { to: 129, how: "A rare, large metal door that feels extremely cold, at the end of a dead end.", door: true },
    { to: 610, how: "Flip the switch for the person in the World's Quietest Room. Not always. Not advised.", door: false },
  ],
  archive,
};
export default info;
