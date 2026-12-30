// Entity and item files. A file is recovered once any level in `levels` has a campaign record.
// Lines starting "In this game:" are not wiki canon. Add a level number when a level gains the thing.
import type { LevelId } from "../../levels/types";

export interface Entry { id: string; title: string; levels: number[]; tags: [string, string][]; sections: [string, string[]][]; credit?: string }

const entity = (id: string, title: string, levels: number[], behaviour: string, danger: string, looks: string, dangers: string, weak: string, game: string): Entry => ({
  id, title, levels, tags: [["Behaviour", behaviour], ["Danger", danger]],
  sections: [["Appearance", [looks]], ["Dangers", [dangers]], ["Weaknesses and survival", [weak]], ["Field notes", ["In this game: " + game]]],
});
const item = (id: string, title: string, levels: number[], abundance: string, looks: string, info: string, use: string): Entry => ({
  id, title, levels, tags: [["Abundance", abundance]],
  sections: [["Appearance", [looks]], ["Information", [info]], ["Usefulness", [use]]],
});

export const ENTITIES: Entry[] = [
  entity("neighborhood-watch", "The Neighborhood Watch", [9], "Aggressive", "High",
    "Eye-like beings: huge floating Watchers, Striders on long limbs of nerve and vein, and dog-sized Swimmers with eight optic nerves.",
    "Keen sight and touch, no hearing. Watchers kill with a beam, Striders reach into buildings, and Swimmers drown prey from puddles.",
    "Break line of sight, go deep indoors or into a wardrobe, and keep your torch off.",
    "Striders mostly patrol the streets. See one coming and hide before it rears up."),
  entity("mangled", "The Mangled", [9], "Aggressive", "Extreme",
    "A house-sized mass hidden in a cloud so large it makes its own weather.",
    "Lifts people into the sky with a tendril.",
    "Get indoors when the air turns cold and stay there until the fog lifts.",
    "it does not come in the first eight minutes."),
  entity("hound", "Hound", [1, 2, 3, 4], "Aggressive", "High",
    "A naked, human-shaped thing that moves on all fours, with long black hair and a wide mouth of sharp teeth.",
    "Hunts wanderers. Running or turning away invites a chase.",
    "Can be intimidated. Face it, hold eye contact and stand your ground.",
    "holding your gaze drives it back in the halls. In Level 3 packs hide, bark and herd, and hesitate under torchlight. In Level 4 it warns before charging; three bites are fatal."),
  entity("smiler", "Smiler", [1, 2, 3], "Aggressive", "High",
    "Glowing eyes and a wide, toothy grin in the dark. No body has been clearly seen.",
    "Lives in unlit places and is drawn to people who stray into them.",
    "Stay in lit areas. Sources disagree about whether to keep a torch on, so judge by the level.",
    "a torch draws its attention in Level 1. In Level 3 flashing light repels it and it creeps closer while unseen."),
  entity("clump", "Clump", [2, 3], "Aggressive", "High",
    "A knot of human limbs of different lengths, reaching out in every direction.",
    "A fast ambush hunter that waits in tight spaces and junctions.",
    "Keep your distance and back away. It is large, so narrow gaps can shake it off.",
    "it lies in wait at Level 2 junctions and lunges up close. In Level 3 it cannot fit through slots."),
  entity("deathmoth", "Deathmoth", [2, 3, 8], "Varies", "Low to high",
    "A giant moth. Size and temper differ from level to level.",
    "The larger ones can spit acid. They are deadliest near their hive.",
    "Keep away from nests and do not provoke them. They are attracted to light.",
    "the small ones in Level 2 are harmless. Level 3 swarms go for light, so dim yours. In Level 8 the females in New Movile guard their ground."),
  entity("duller", "Duller", [4], "Skittish thief", "Low here",
    "A tall, dark grey figure with long arms and no face, ears or nose.",
    "Can pass through solid surfaces and may reach through a wall to grab someone on the other side.",
    "Usually flees when approached. It dislikes Almond Water.",
    "it is never lethal. After a clear warning it takes one carried item."),
  entity("window", "Window", [4], "Deceptive", "High",
    "Looks like an ordinary window. A shadowy figure or hand may wait behind the glass.",
    "Lures or drags people through.",
    "Never trust a window with a figure behind it, and do not follow when invited.",
    "keep back from the glass. Once the hand pulls you through, the run is over."),
  entity("wrangler", "Wrangler", [8], "Predatory", "Extreme",
    "A serpent often over a mile long, with slimy grey skin, a humanoid head and white glowing eyes. Males wear a constant broad smile. Females have pincers.",
    "Males hunt to eat. Both drill through rock, loudly, and their movement can hypnotise.",
    "Rumbling means leave. Do not stare.",
    "get out of the chamber into a narrow passage."),
  entity("arachnid", "Cave arachnids", [8], "Territorial", "High",
    "Spiders, scorpions, ticks and mites, many of them in huge single-species nests.",
    "Often venomous, and they give chase.",
    "Most cannot swim. Never enter a nest marked with glowing glyphs; record the glyph and report it.",
    "the marked nests of Level 8 are best left alone."),
  entity("camo-crawler", "Camo crawler", [8], "Ambush hunter", "High",
    "A blind, four-armed thing the colour of the rock around it.",
    "Hunts by sound.",
    "Crouch and keep still.",
    "they are met in Level 8."),
  entity("hands-of-tar", "Hands of Tar", [8], "Grabbing", "High",
    "Viscous black pools with hands reaching out of them. They can reach 95 \u00B0C.",
    "They drag victims under, to Level 41 or Level 91.",
    "Stay clear of the pools.",
    "being dragged in leaves Level 8."),
  { id: "light-guides", title: "Light Guides", levels: [8, 16], tags: [["Behaviour", "Docile"], ["Danger", "None"]], sections: [
    ["Appearance", ["Orbs of pure light, 5 to 15 cm across, shifting colour as they drift."]],
    ["Dangers", ["None. They pass through solid ground and keep clear of you."]],
    ["Weaknesses and survival", ["Follow them when they gather and move with purpose. Do not attack them."]],
    ["Field notes", ["In this game: they gather before a shift in Level 16, and lead toward Almond Water or the sand clearing in the arctic state. In Level 8 they are native to Hyperspace Lane."]] ] },
  entity("sand-spirit", "Sand Spirit", [46], "Aggressive", "High",
    "In this game: a human-sized swirl of sand with a head, shoulders, trailing arms and a skirt of spiralling grains.",
    "Active during sandstorms in Level 46. Attacks on sight.",
    "Liquid is its only weakness. With no water, take cover.",
    "throw Almond Water while facing it. Its claws drain stamina and sanity, and in storms spirits also rise around Desert Rose."),
  { id: "worker", title: "Unidentified figures", levels: [1], tags: [["Behaviour", "Passive"], ["Danger", "Unknown"]], sections: [
    ["Appearance", ["Shadowy creatures in overalls, seen in the Ouroboros sector.", "In this game: human-shaped figures, turned away from you."]],
    ["Behaviour", ["They repair the structure and ignore people. Their purpose is unknown."]],
    ["Field notes", ["In this game: their tapping stops when you come close."]] ] },
];

const wiki = (title: string, by: string, page: number) => `${title} ${by}. The Backrooms Wiki (backrooms-wiki.wikidot.com/entity-${page}), CC BY-SA 3.0.`;
const BY: Record<string, string> = {
  "neighborhood-watch": wiki("Entity 96 \u201CThe Neighborhood Watch\u201D", "by Ruebekit, original by yummer_1", 96),
  mangled: wiki("Entity 63 \u201CThe Mangled\u201D", "by Spectre48 and Nikuchan", 63),
  hound: wiki("Entity 8 \u201CHound\u201D", "by Palico22, rewritten by 1000dumplings", 8),
  smiler: wiki("Entity 3 \u201CSmilers\u201D", "by Palico22, rewritten by Stretchsterz", 3),
  clump: wiki("Entity 5 \u201CClump\u201D", "by Kekcroc, rewritten by TrailmixNCocoa", 5),
  deathmoth: wiki("Entity 4 \u201CDeathmoths\u201D", "by Kekcroc, rewritten by DrAkimoto", 4),
  duller: wiki("Entity 6 \u201CDullers\u201D", "rewritten by Stretchsterz", 6),
  window: wiki("Entity 2 \u201CThe Windows\u201D", "rewritten by DrAkimoto", 2),
  "light-guides": wiki("Entity 35 \u201CLight Guides\u201D", "by DrBobtail", 35),
  "sand-spirit": "Level 46 \u201CArabian Desert\u201D by Stretchsterz, rewritten by VivamusLudio. The Backrooms Wiki (backrooms-wiki.wikidot.com/level-46), CC BY-SA 3.0.",
  wrangler: "Entity 75 \u201CWranglers\u201D by Stretchsterz. The Backrooms Wiki (backrooms-wiki.wikidot.com/entity-75), CC BY-SA 3.0.",
  arachnid: "Level 8 \u201CCave Systems\u201D by C-Graph and kai4C. The Backrooms Wiki (backrooms-wiki.wikidot.com/level-8), CC BY-SA 3.0.",
  "camo-crawler": "Level 8 \u201CCave Systems\u201D by C-Graph and kai4C. The Backrooms Wiki (backrooms-wiki.wikidot.com/level-8), CC BY-SA 3.0.",
  "hands-of-tar": "Level 8 \u201CCave Systems\u201D by C-Graph and kai4C. The Backrooms Wiki (backrooms-wiki.wikidot.com/level-8), CC BY-SA 3.0.",
  worker: "Level 1 by Praetor3005 and DivineAtlas. The Backrooms Wiki (backrooms-wiki.wikidot.com/level-1), CC BY-SA 3.0.",
};
for (const e of ENTITIES) e.credit = BY[e.id];

export const ITEMS: Entry[] = [
  item("almond", "Almond Water", [1, 2, 3, 4, 16, 588, 8], "Common",
    "A bottle or cup of clear water with a faint almond smell and sweet taste.",
    "The best known drink of the Backrooms. Found in crates, barrels, coolers and vending machines.",
    "Restores you and steadies the mind. Dullers dislike it."),
  item("ration", "Royal Ration", [1, 2, 3, 4, 588, 8], "Uncommon",
    "A sealed ration tin.", "Packed food found in crates, structs and vending machines.",
    "Restores energy and calms you."),
  item("battery", "Battery Pack", [2, 3, 4, 588, 8], "Uncommon",
    "A small pack of cells.", "Old packs still hold a charge.",
    "Recharges the torch. Nothing needs it in Level 588."),
  item("bandage", "Bandages", [3, 588, 8], "Uncommon",
    "A roll of clean cloth dressing.", "Basic medical supply.",
    "Dresses burns and bites."),
  item("flash", "Flash Device", [3], "Rare",
    "A handheld unit that throws a hard burst of light.", "One of the M.E.G.'s rarer finds in Level 3.",
    "Makes nearby entities flinch, giving you time to leave."),
  item("lockpick", "Lockpick", [3], "Rare",
    "A thin metal pick.", "Found where the risk is.",
    "Opens old locks. Working one makes noise."),
  item("bottle", "Empty Bottle", [4, 8], "Uncommon",
    "A plain, empty drinking bottle.", "Can be filled at a water cooler.",
    "Lets you carry Almond Water away with you."),
];

export const unlocked = (e: Entry, found: string[]) => e.levels.some((n) => found.includes(`l${n}` as LevelId));

const WHERE: Record<string, string> = {"neighborhood-watch": "Level 9: the streets, and puddles and drains.", "mangled": "Level 9, out of the fog.", "hound": "Common in dim corridors and office floors, for example Level 1 and Level 4.", "smiler": "Waits in unlit patches, for example during a Level 1 flickering.", "clump": "Uncommon. Tight junctions, for example in Level 2.", "deathmoth": "Common near nests, for example in the Level 3 tunnels.", "duller": "Uncommon. Quiet offices, for example in Level 4.", "window": "Scattered along office walls, for example in Level 4.", "sand-spirit": "Level 46, during sandstorms.", "worker": "Rare. Around Ouroboros in Level 1.", "almond": "Plentiful. Crates, barrels, water coolers and vending machines.", "ration": "Now and then in crates, structs and vending machines.", "battery": "Now and then in crates and on shelves.", "bandage": "Now and then in supply crates and shelves.", "flash": "Scarce. M.E.G. stores, for example in Level 3.", "lockpick": "Scarce. Riskier rooms, for example in Level 3.", "bottle": "Now and then around offices, for example near Level 4 water coolers."};
for (const e of [...ENTITIES, ...ITEMS]) e.sections.push(["Where to find", [WHERE[e.id]]]);

const RULES: Record<string, [string, string]> = {
  "neighborhood-watch": ["Hide out of sight and keep the torch off.", "Don\u2019t try to outrun a Strider."],
  mangled: ["Get indoors and wait for the fog to lift.", "Don\u2019t stay on the street when the crickets stop."],
  hound: ["Face it, hold its gaze and stand your ground. Keep your torch on it in the dark tunnels.", "Don\u2019t turn your back or run while it is watching you. Don\u2019t ignore its warning."],
  smiler: ["Get into the light. In the unlit tunnels, point your torch straight at it, or look away and keep your distance in Level 3.", "Don\u2019t stand in the dark and let it close in."],
  clump: ["Back away early and use gaps it cannot fit through.", "Don\u2019t walk close to junctions or tight corners without looking."],
  deathmoth: ["Dim your torch near swarms and give nests a wide berth.", "Don\u2019t provoke them or disturb a female\u2019s ground."],
  duller: ["Walk toward it to send it off, and keep hold of what matters.", "Don\u2019t linger by walls when it has warned you."],
  window: ["Keep well back from the glass.", "Don\u2019t approach a figure or accept its invitation."],
  wrangler: ["Leave the chamber for a narrow passage as soon as the rock rumbles. Look away.", "Don\u2019t stare at it or wait in the open."],
  arachnid: ["Note glowing glyphs, report them and go round.", "Don\u2019t enter a marked nest."],
  "camo-crawler": ["Crouch and keep still.", "Don\u2019t run or make noise near one."],
  "hands-of-tar": ["Stay clear of the black pools and back off at once if hands rise.", "Don\u2019t stand at the edge."],
  "light-guides": ["Follow them when they move with purpose.", "Don\u2019t attack them."],
  "sand-spirit": ["Face it and throw Almond Water. With none, take cover.", "Don\u2019t stay out in a sandstorm without liquid."],
  worker: ["Watch from a distance and leave them to their work.", "Don\u2019t interfere with them."],
};
for (const e of ENTITIES) e.sections.push(["Do\u2019s and Don\u2019ts", [`DO: ${RULES[e.id][0]}`, `DON\u2019T: ${RULES[e.id][1]}`]]);
