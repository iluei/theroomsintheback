// Outpost files for the MEG Database. Campaign: a file opens once the player has been inside that outpost.
// Lines starting "In this game:" are not wiki canon. A new outpost needs an entry here and a discover() call in its level.
import type { Entry } from "../system/catalog";

const last: Record<string, number> = {};
export function discover(id: string) {
  const now = Date.now();
  if (now - (last[id] ?? 0) < 1000) return;
  last[id] = now;
  window.dispatchEvent(new CustomEvent("outpost", { detail: id }));
}

type Facts = Record<"Location" | "Information" | "Significance" | "Purpose" | "Population" | "Architecture" | "Design", string[]>;
const post = (id: string, title: string, level: number, group: string, facts: Facts): Entry => ({
  id: `post:${id}`, title, levels: [level], tags: [["Group", group], ["Level", String(level)]], sections: Object.entries(facts),
});

export const OUTPOSTS: Entry[] = [
  post("hollow-nest", "M.E.G. Outpost \"Hollow Nest\"", 8, "Major Explorer Group", {
    Location: ["Level 8, on the 9th Road."],
    Information: ["Established in early 2016 and first called \"Cave Raiders\"."],
    Significance: ["The M.E.G.'s foothold in the cave systems."],
    Purpose: ["Keeping the 9th Road marked and sheltering wanderers."],
    Population: ["20 permanent staff and about 24 rotating operatives."],
    Architecture: ["In this game: a camp inside a large cavern."],
    Design: ["In this game: a signed gate, supplies and staff."],
  }),
  post("harmouth-base", "Harmouth Base Camp", 8, "Harmouth Speleological Society", {
    Location: ["Level 8, near Hollow Nest."],
    Information: ["Founded by Sir Reginald Harmouth III, with about 100 cavers."],
    Significance: ["The main body of cave research on Level 8."],
    Purpose: ["Surveying, research and supplying caving suits."],
    Population: ["About 100 cavers across the base and four campsites."],
    Architecture: ["In this game: field tents and a cafeteria."],
    Design: ["In this game: laboratories and expedition teams."],
  }),
  post("l98-patrons", "The Diner Patrons", 98, "Wanderers", {
    Location: ["Level 98, inside the Downtown Diner."],
    Information: ["Several wanderers who have chosen not to leave the diner."],
    Significance: ["They are friendly and welcome anybody who enters."],
    Purpose: ["In this game: company, and a word about the street and the way out."],
    Population: ["The number varies, as some decide to leave eventually.", "In this game: three to five."],
    Architecture: ["A diner with a lit yellow sign, the only source of light on the street besides the moon."],
    Design: ["In this game: booths, a counter with stools and a kitchen nobody works in."],
  }),
  post("base-alpha", "M.E.G. Base Alpha", 1, "Major Explorer Group", {
    Location: ["Level 1, among its office-like corridors and many rooms.", "In this game: rare large halls of Level 1."],
    Information: ["The oldest base of the M.E.G., opened in early 2012."],
    Significance: ["The second largest M.E.G. base, after Base Beta on Level 11, and the one that takes in the most newly arrived wanderers."],
    Purpose: ["Training new members, sending out exploration teams and sheltering newcomers. It also keeps archives and handles trade."],
    Population: ["No headcount is given."],
    Architecture: ["Corridors layered with wood and painted to feel more like home.", "In this game: a square compound 90 m across."],
    Design: ["Exploration, Research, Archive and Administration wings near the main entrance, with five citizen sectors further in: Anemoia, Crimson, River, Epiphany and Zephyr.", "Barricades, fire exits and a few guarded no-clipping points for evacuation."],
  }),
  post("base-omega", "M.E.G. Base Omega", 4, "Major Explorer Group", {
    Location: ["Level 4, near a way into Levels 5 and 6."],
    Information: ["The second main base of the M.E.G. It is heavily guarded."],
    Significance: ["One of the major bases that shelter civilians, who are fed and protected in exchange for work."],
    Purpose: ["Houses the half of the group's teams that are not at Base Alpha.", "In this game: it handles the archive and documentation."],
    Population: ["No headcount is given."],
    Architecture: ["In this game: a settlement built into the empty offices, room to room."],
    Design: ["In this game: a supply desk, water coolers, lookouts, patrols and a public address system."],
  }),
  post("house-keeping", "M.E.G. Outpost 'House Keeping'", 5, "Major Explorer Group", {
    Location: ["Level 5, the Terror Hotel."],
    Information: ["The M.E.G.'s outpost in the hotel. A research team, Team Coolguy, is permanently assigned to it."],
    Significance: ["Guides wanderers through the Boiler Room."],
    Purpose: ["Studying the level, especially its spaces that do not shift, and protecting other groups from entities."],
    Population: ["No headcount is given."],
    Architecture: ["In this game: a wide hall of the hotel taken over as a working post."],
    Design: ["In this game: desks, shelving and lamps, with M.E.G. signs hung in every opening."],
  }),
  post("desert-rose", "M.E.G. Base “Desert Rose”", 46, "Major Explorer Group", {
    Location: ["Level 46, the Arabian Desert. It can be seen in the distance from every entrance."],
    Information: ["A base that gives wanderers water and shelter."],
    Significance: ["One of the places in the level with a natural supply of Almond Water."],
    Purpose: ["Exploring Level 46 and uncovering the secrets of the Ancient Ones."],
    Population: ["Around 20 people."],
    Architecture: ["In this game: set in one of the Ancient Ones' temple ruins."],
    Design: ["In this game: a spring with pumps, a roofed research room, supplies, a watch tower and guarded gates where a bucket line holds off Sand Spirits."],
  }),
];
