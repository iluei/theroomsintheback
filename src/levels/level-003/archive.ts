// Archive entry for Level 3. Canon (from the wiki entry) and game design are labelled separately.
export interface ArchiveSection { heading: string; canon: string[]; design?: string[] }
export const CREDIT = "Level 3 \u201CElectrical Station\u201D: original entry by Reddit user u/M654z, rewritten by Natedagreat563. The Backrooms Wiki (backrooms-wiki.wikidot.com/level-3), CC BY-SA 3.0.";
export const LEVEL3: ArchiveSection[] = [
  { heading: "Information", canon: [
    "Level 3, the Electrical Station, is an extremely dangerous old electrical facility with some of the Backrooms' most valuable resources and hyper-intelligent hostile entities. Survival difficulty 4.",
    "Typical temperatures run from about 18 to 33 degrees Celsius, and the air is stuffy. A hum like Level 0's is present, much fainter.",
  ], design: ["In this game the level is endless and fully determined by a random session seed. ?seed=NUMBER in the address replays one." ] },
  { heading: "Architecture", canon: [
    "Brick hallways whose colour is inconsistent, dusty concrete floors and dim fluorescent lights. Walls crowded with wiring, cables, electrical boxes and antiquated machinery that runs by itself.",
    "Dimensions are very irregular: halls so low or narrow that you stoop, crawl or edge sideways, beside areas as large as a mall food court.",
    "Indestructible metal bars block many halls and rooms. A few have gates whose locks can be picked. Behind the bars: distant running shadows, faint crying, the feeling of being watched.",
    "Four special room types: Generator Rooms, Assembly Lines, Boiler Rooms and Sanctums.",
  ], design: [
    "Districts of 60 to 120 metres each have their own brick colour, lamp type and sound. Standard halls, service crawls, a 0.36 m squeeze, arched cable galleries, low vaulted runs and wide machine corridors are all built from real brick courses, arches and bars.",
    "Coloured, banded pipe runs tend to lead toward boiler rooms, cable bundles thicken near generators, and chalk arrows point roughly toward a lift. These are game design, not canon.",
  ] },
  { heading: "Phenomena", canon: [
    "Pipes on the walls carry a scalding, toxic black liquid that can be heard rushing.",
    "Hazards: fallen wires, warm sparking outlets, flickering lights that can shatter, exploding generators.",
    "Dark, narrow stretches are paranoia hotspots with auditory hallucinations. Rare purple 'purpified' bricks appear where something was caught in the wall. Unexplained paintings on white canvas appear, often behind bars.",
  ], design: ["A wire spits before it arcs; a generator strains for eight seconds before it blows; a hot pipe hisses. Heat drains stamina, Almond Water restores it. Sanity falls in dark narrow halls and recovers in a Sanctum."] },
  { heading: "Entities", canon: [
    "The level's entities are unusually intelligent and coordinate to herd wanderers into dead ends: Hounds, Facelings, Wretches, Deathmoths, Skin-Stealers, Smilers, Clumps and Death Rats. Sanctums are rooms they will not enter.",
  ], design: [
    "Built here: Hounds (hide, bark to one another, herd; hesitate if you hold a torch on them), Clumps (large, fast, cannot fit a slot), Smilers (a faint grin of points in the dark; drift closer when unseen; repelled by flashing light) and Deathmoth swarms (drawn to the torch). Facelings, Wretches, Skin-Stealers and Death Rats are not built.",
  ] },
  { heading: "Items", canon: [
    "Supplies are very abundant, especially in Assembly Lines; Almond Water and Firesalt turn up in Generator Rooms. Most of the M.E.G.'s rare items come from this level.",
  ], design: ["Food, batteries, bandages, a flash device and a lockpick are placed where the risk is. You can carry six things."] },
  { heading: "Entrances", canon: [
    "Numerous doors on Level 2 lead here, though most are barricaded and covered in warnings. Elevators that are not Entity 81 lead here from Levels 4 and 5. Brick-interior buildings on Level 11 lead here.",
  ] },
  { heading: "Exits", canon: [
    "Elevators lead to Level 4 or Level 5 at random. A door in Base Gamma leads to Level 11. Occasionally a room with a car appears; entering it leads to Level 69.",
  ], design: ["The lifts lead to Level 4, and rarely Level 5. Orange gallium pooling in a Boiler Room leads to Level 16. Base Gamma is out of scope; M.E.G. signs may point toward it."] },
  { heading: "Exits · Noclipping", canon: [
    "Impossible on this level.",
  ] },
];
