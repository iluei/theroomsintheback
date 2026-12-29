import type { LevelInfo } from "../types";
import archive from "./archive";

const info: LevelInfo = {
  number: 46,
  name: "Arabian Desert",
  controls: ["WASD  move", "Shift  run", "Mouse  look (or drag)", "Space  jump", "C  crouch", "E  use / take", "F  torch", "T  focus (noclip)", "1-6  items", "Esc  pause"],
  tip: "Dawn is the safe time to explore. Ruins keep out both the heat and the cold.",
  credit: "Level 46 “Arabian Desert” — Backrooms Wiki (CC BY-SA 3.0). Original idea by an anonymous Fandom user, rewritten by VivamusLudio; credit: Stretchsterz.",
  hints: [
    "Heat and cold build up slowly outside. Inside a ruin they stop and fade.",
    "A wall of sand means a storm. Get under cover, or stand by an oasis.",
    "Sand Spirits are weak to liquid. Almond Water works, if you face them.",
    "A flag with the M.E.G. mark stands over Base Desert Rose. It gives water and shelter.",
    "At Desert Rose the spring fills the troughs. In a storm the whole base fights with buckets.",
    "Oases are rare. They hold Almond Water in every state.",
  ],
  nearExit: {
    "149": [
      { d: 130, lines: ["The sand grains drift a little too slowly.", "Something about the air up ahead feels light."] },
      { d: 65, lines: ["Your footsteps are getting longer.", "Dust hangs in the air, falling slower than it should."] },
      { d: 28, lines: ["Gravity is thin here. A hop carries you far.", "Slabs of sand drift above, like stepping stones."] },
    ],
    "588": [
      { d: 130, lines: ["A faint pink glint, somewhere out in the sand.", "Light flashes once on the horizon, the wrong colour for this sky."] },
      { d: 65, lines: ["Something upright catches the light ahead.", "The glint is closer. It looks like glass."] },
      { d: 28, lines: ["A broken mirror stands in the sand.", "The mirror shows a sky that is not this one."] },
    ],
  },
  exits: [
    { to: 149, how: "Walk into a low-gravity field and climb the drifting sand slabs to the floating sand isle.", door: true },
    { to: 588, how: "Noclip into a mirror set in the sand: T for focus, touch the glass from any side, press C and keep moving.", door: true },
  ],
  archive,
};
export default info;
