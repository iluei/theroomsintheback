// Level 16 info for the menus, database and exit list.
import type { LevelInfo } from "../types";
import { CREDIT, LEVEL16 } from "./archive";

const info: LevelInfo = {
  number: 16,
  name: "Altered Topography",
  controls: ["WASD move", "Shift run", "Mouse look", "Space jump", "C crouch", "E use / climb", "1 drink Almond Water", "Esc pause"],
  tip: "Nothing here hunts you. The land is the threat: when the insects stop and your breath shows, walk away from the cracks and find the foot of something solid.",
  credit: CREDIT,
  hints: [
    "The fog moves, but never away from you. Somewhere a leaf lets go and takes its time reaching the ground.",
    "Every sound arrives a little late and a little blue.",
    "It is always dawn. You check the sky for a sun out of habit.",
    "A droplet of water falls past your face slowly enough to follow with your eyes.",
    "Moss on the north side of everything. Then you remember there is no north here.",
    "You stood on that ridge, or you will. The thought is oddly specific.",
    "Twenty-one degrees, in the shade, in the fog. It is hard to be afraid of a place this gentle.",
    "Somebody wrote “we've been here already” and was not wrong about anything else.",
  ],
  nearExit: {
    "46": [
      { d: 130, lines: ["Somewhere out there, one patch of the world is the wrong colour. Warm. It will be easy to know it when you see it."] },
      { d: 65, lines: ["A smell of dry dust in a place that has never been dry. Sand."] },
      { d: 28, lines: ["There it is: tan against all that blue and white. Nothing else here is that colour."] },
    ],
    any: [{ d: 100, lines: ["Something out there is warm."] }],
  },
  exits: [{ to: 46, how: "a sand-covered tree (rainforest) or a sheet of ice covered in sand (arctic)", door: true }],
  archive: { sdAreas: [{ section: "File 1 · rainforest", sd: "0", bullets: [] }, { section: "File 2 · arctic", sd: "undetermined", bullets: [] }], title: "Level 16 — “Altered Topography”", danger: ["Rainforest: Class 0", "Snow: Undetermined"], sections: Object.entries(LEVEL16).map(([h, t]): [string, string[]] => [h, [t]]) },
};
export default info;
