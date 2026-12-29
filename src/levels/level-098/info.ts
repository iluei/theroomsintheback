import type { LevelInfo } from "../types";
import archive from "./archive";

const info: LevelInfo = {
  number: 98,
  name: "Downtown Diner",
  controls: ["WASD move · Shift run · C crouch · mouse look", "Space jump", "E use / sit / stand / talk", "F torch", "1–6 items", "T focus", "Esc pause"],
  tip: "Survival difficulty 1. Warmth first. Then look at the street again.",
  credit: 'Level 98 “Downtown Diner” is by PandaShark71004 (citation box: RowanLater), Backrooms Wiki, CC BY-SA 3.0. https://backrooms-wiki.wikidot.com/level-98',
  hints: [
    "The metal door only stays open for about a minute.",
    "The diner is the only warm light on the street. Walk toward the sign.",
    "Sit in a booth for a while. Then stand up and walk toward whoever has joined you.",
    "The patrons are friendly, and they talk when you speak to them.",
    "Count the street. It may be shorter than it looks.",
  ],
  nearExit: {
    "6": [
      { d: 30, lines: ["The street thins out ahead. Somewhere down it, the brick stops being tidy.", "A cold draught comes from further along the street."] },
      { d: 15, lines: ["The buildings close in. One of the gaps is narrower than the rest.", "Something here smells of wet stone rather than breakfast."] },
      { d: 6, lines: ["The alley is only two arms wide, and it does not seem to have a far end.", "Wind slips out of the gap between the buildings. It is walking out, not in."] },
    ],
    "103": [
      { d: 30, lines: ["The music is clearer here. So is the sound of a tap running somewhere.", "The smell of breakfast fades slightly toward the back of the building."] },
      { d: 15, lines: ["A tap drips beyond the corridor. The floor tile is cooler back there.", "The restrooms hum, faintly, in a different key from the radio."] },
      { d: 6, lines: ["The bathroom light flickers, then steadies. The tile is a slightly wrong colour.", "The door sign is clean. Everything behind it is too clean."] },
    ],
    "5": [
      { d: 30, lines: ["A cold, flat, familiar smell, like a hallway you walked out of.", "Your footsteps remember the door."] },
      { d: 15, lines: ["The metal door is still there, in its recess. Its paint matches nothing else on the street.", "The hinge ticks, metal cooling or warming."] },
      { d: 6, lines: ["The door has no handle on this side. It is still open, for now.", "Fluorescent light, thin as paper, leaks through the gap."] },
    ],
    any: [
      { d: 30, lines: ["The street seems to lean toward something."] },
      { d: 15, lines: ["The air changes a little."] },
      { d: 6, lines: ["You are very close to a way out."] },
    ],
  },
  exits: [
    { to: 6, how: "Walk into the 2 m wide alley at the far end of the street and keep going to the end.", door: true },
    { to: 103, how: "Walk into either bathroom, at the end of the diner's back corridor.", door: true },
    { to: 5, how: "The metal door you came in by, before it closes (about 60 seconds after you arrive). Once shut it stays shut.", door: true },
  ],
  archive,
};
export default info;
