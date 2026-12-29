import type { Archive } from "../types";

const archive: Archive = {
  sd: "1", bullets: ["Safe", "Secure", "Medium Entity Count"], title: 'Level 98 — “Downtown Diner”',
  danger: ["Survival difficulty: 1", "No hostile entities. No damage.", "The only real hazard is losing track of how many streets you have walked."],
  sections: [
    ["Description", [
      "A short, straight, repeating section of a building-lined street with a brick road. The level loops, and the wanderer appears to loop with it: stand in the middle of the road and look along it, and you will see many copies of yourself, moving when you move.",
      "Almost none of the buildings can be opened, except the building you came out of and a single diner in the middle of the section. The diner is the only source of light on the street besides what appears to be the moon.",
      'On the outside of the diner a large, yellow, lit sign reads “Downtown Diner” in black text.',
    ]],
    ["Inside the diner", [
      "Slightly familiar music plays. The smell of breakfast food drifts from the kitchen, and pots, pans and silverware clank in it, though the sound fades as you get nearer and see that nobody is there.",
      "Sitting down in one of the diner's seats has a chance of summoning a few entities. They look like people familiar to you, but their faces are out of focus, like a camera's, and their words are garbled, as if far away or talked over. Stand and move toward them and the lights blink off; when they return, the people are gone.",
    ]],
    ["Diner patrons (outpost)", [
      "Several wanderers have chosen not to leave the diner. They are friendly, welcome anybody who enters, and all seem to be close friends. The number varies, as some decide to leave eventually.",
      "In this game: three to five patrons, the count depending on the seed and on how many times you have visited. They speak clearly, unlike the familiar people.",
    ]],
    ["Entrances", [
      "A metal door matching the door you left the previous level by, from Level 5 or Level 11. The door locks behind you. The Hub also leads out of that same door.",
      "Or wander Level 6 long enough and you will eventually walk out of an alley farther down the street.",
      "In this game: only Level 5's metal door is implemented. Level 6, Level 11 and The Hub are not in the game yet.",
    ]],
    ["Exits", [
      "Level 6: an alley at the far end of the street.",
      "Level 103: walk into the bathrooms in the diner.",
      "The door you came in by (Level 5), before it closes.",
      "In this game: the door stays open for about a minute, warns once, then swings shut with creaks and stays shut. Level 6 and Level 103 show a placeholder until they exist.",
    ]],
    ["Exits · Noclipping", [
      "Noclipping is not documented for this level. In this game there is no noclipping.",
    ]],
    ["In this game: the street", [
      "In this game: one 60 m segment of road, 8 m between kerbs, 2.5 m raised pavements and facades of brick, painted timber and plaster two to three storeys high, drawn again and again along the street. When you cross a segment boundary you are moved back by exactly one segment, where the view is identical on both sides. Small things change from pass to pass: a blind, a chair, a cup. The layout never does.",
      "In this game: the copies of you are four figures one segment-length apart, mirroring your walking, turning, crouching and sitting. They cannot be reached.",
    ]],
    ["Notes on the source", [
      "The source page is marked outdated and awaiting a rewrite. Sizes, materials, temperature, hazards and items are not stated, so none are listed. Nothing here is placed as a supply.",
      "Source: Backrooms Wiki, Level 98, by PandaShark71004 (citation box: RowanLater), CC BY-SA 3.0.",
    ]],
  ],
};
export default archive;
