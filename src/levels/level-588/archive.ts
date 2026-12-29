// Archive entry for Level 588. Anything marked [game] is an invention of this build, not canon.
import type { SdArchive } from "../types";
export interface ArchiveEntry extends SdArchive { id: string; title: string; danger: string[]; sections: [string, string[]][] }

export const archive588: ArchiveEntry = {
  id: "l588",
  sd: "0", sdColors: { fill: "#d95070", frame: "#5f4a8b" }, title: 'Level 588 — “Obsession”',
  danger: ["Survival difficulty: 0", "Entities: none observed", "Hazards: none observed", "Long stays: psychological pressure from the silence"],
  sections: [
    ["Information", [
      "An extremely large stretch of immaculate land under a sky that is always pink-violet, with the sun angle and tint of a Frontrooms sunset.",
      "No wanderer ever meets another wanderer or an entity here. The level is utterly quiet: the only sounds are the ones you make.",
      "Sounds of objects striking the ground are widely reported to feel comfortable and pleasant. The reason is unknown.",
      "Not suitable for long stays. Dogs, cats and dunks are said to make good companions.",
    ]],
    ["Architecture", [
      "The land is flat to within a metre, smooth and clean, with no visible defect. Marks cannot be left on it. It matches no known Frontrooms material.",
      "Structs (houses and stranger buildings) are made of the same material and are fused to the ground. Their walls are pierced by holes of many sizes; some act as windows, others as porches linking rooms in a staggered way.",
      "Light bends inside structs so that every room is bathed in sunset.",
      "Furniture (cradles, deck chairs, carpets) is of mixed sizes and feels unnaturally light. The largest piece seen is larger than a room, stuck in a wall in a glitched state.",
      "Pools: tiled, almost impure-free water, always body temperature, usually just over head height. Silk curtains, tall and slow, hang in many structs.",
      "A pyramid-like struct tens of metres tall stands in the distance. A pink bed lies on top; gas gathers above it. Unexplored.",
    ]],
    ["Phenomena", [
      "Ankle-high plants of great variety grow in patches. All are lavender; all are indestructible.",
      "One or two tall pink-violet trees often stand beside structs.",
      "Entering a pool brings feelings of loneliness, stillness and feebleness, thought to come from the contrast of the loud splash with the silence.",
      "The land is surrounded by a sea. The further out you go, the dimmer the sky. The seafloor continues the land seamlessly.",
      "[game] The sea turns wanderers gently back. Sunlight restores sanity; a very long stay in the silence slowly drains it.",
    ]],
    ["Entities", ["None have been encountered. Wanderers are isolated here."]],
    ["Items", [
      "The article says resources are poor and no settlement is possible.",
      "[game] A few supplies lie on tables, chests, shelves and beds inside structs: Almond Water, Royal Rations, batteries and bandages. Deeper, harder-to-reach structs hold more. Carry limits apply.",
    ]],
    ["Entrances", [
      "A mirror stuck in the ground of a desert level (such as Levels 46, 169 and 440) that reflects a pink sunset. No-clip into it, mind the broken glass.",
      "Voyaging steadily one way in ocean or pool levels (such as Levels 180, 422 and 130), as the sun turns to sunset, leads to the land or to a water-filled corridor.",
      "Meditating in Level 371 until all outside sound is isolated lands you on a bed on the coast.",
    ]],
    ["Exits", [
      "Bathing in a pool for too long leads to Level 37 once your sight leaves the coast. [game] Hold C to dive and stay under for three seconds.",
      "Travelling far enough may reveal a volcano; approaching it leads to Level 42.",
      "Long travel at sea may no-clip you out of the level; the destination is unknown.",
    ]],
    ["Exits · Noclipping", [
      "Possible. Structs lead to Level 48.",
    ]],
  ],
};
export const WIKI_CREDIT = 'Level 588 “Obsession” by Be the worthy, translated by iccaarus. backrooms-wiki.wikidot.com/level-588 — CC BY-SA 3.0';
