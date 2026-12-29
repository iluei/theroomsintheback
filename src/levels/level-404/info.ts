import type { LevelInfo } from "../types";
import { archive } from "./archive";
const info: LevelInfo = {
  number: 404, name: "My Dearly Fragmented",
  controls: ["WASD move · Shift run · Space hop · C crouch", "Mouse look · E use · F torch (useless here) · T focus · G calm the glitches", "1-6 items · Esc pause · scroll to zoom a little"],
  tip: "Nothing here hurts you. The glitches follow rules; watch what they do when you look, stand still, or turn away.",
  credit: "Based on “Level 404” by etoisle, CC BY-SA 3.0 (backrooms-wiki.wikidot.com/level-404). Text and design in this game are original.",
  hints: ["Colour leaves things as you come close.", "Some places only make sense from one exact spot.", "Real ground keeps its grain drifting one way."],
  nearExit: {},
  exits: [],
  archive,
};
export default info;
