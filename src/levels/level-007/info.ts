import type { LevelInfo } from "../types";
import bathymetry from "./level8-bathymetry.webp";

const info: LevelInfo = {
  number: 7, name: "Thalassophobia",
  controls: ["WASD walk / swim where you look", "Shift run (stamina) · Space swim up · C crouch / dive", "Mouse look · E use / take / read · F torch · Esc pause", "1 Almond Water · 2 Ration · 3 Flash · 4 Battery · 5 Bandages"],
  tip: "A furnished room is home. Outside is bright, open and nearly lifeless, and it gets worse the deeper you go.",
  credit: "Level 7 “Thalassophobia”: original authors u/Bart0nius and u/M654z, rewrite by Bart0nius (CC BY-SA 3.0, backrooms-wiki.wikidot.com/level-7). Game design, art and sound for this build are original.",
  hints: [
    "The rope ladder by the door is the only way back up. Let it down before you step out.",
    "The air above the water lets you hold your breath far longer. Refill it often.",
    "Islands are far, but they are the only dry ground. Not all of them are empty.",
    "Below the light, the torch matters. Batteries are scarce.",
    "The Thing hates light. Face it with the torch and hold the beam steady.",
  ],
  nearExit: {
    "9": [
      { d: 130, lines: ["The water here is crossed by shapes that are too regular.", "Something made, a long way down, has been standing for a very long time."] },
      { d: 65, lines: ["Pipes. Massive, old, and capped. The stone around them is cut.", "Bones lie in the open, loose, and they are not all the same kind."] },
      { d: 28, lines: ["A ring of pillars and pipes around a stone floor. A wooden door lies flat in the middle of it.", "The door is shut, and nobody here has closed it."] },
    ],
    "8": [
      { d: 130, lines: ["The wall you have been following is very tall, and very old.", "It feels as if something under here is breathing out."] },
      { d: 65, lines: ["The dark has an edge. The mountain has a mouth.", "The rock is smoother here, as though water has been going in and out of it for a long time."] },
      { d: 28, lines: ["A tunnel into the rock. A pale light is at the far end, steady, and too clean for this place.", "The water in the cave is thinner and the cold does not follow you in."] },
    ],
  },
  exits: [
    { to: 9, how: "A wooden door lying flat inside a ring of massive pipes, on a saddle of rock about 170 m down, between the trench and the nearest island.", door: true },
    { to: 8, how: "An underwater cave in the wall of the trench under the room, about 500 m down.", door: true },
    { to: 83, how: "Sinking below 640 m in the trench, or losing consciousness in the Abyss.", door: false },
  ],
  archive: {
    sd: "4", title: "Level 7 — “Thalassophobia”",
    danger: ["Survival difficulty 4. Open water, very cold, almost no life, and a predator that hunts in the dark.", "Never leave the room without letting the ladder down.", "Do not stay in the Abyss. The longest recorded exploration lasted just under two minutes."],
    sections: [
      ["Description (canon)", ["An impossibly large ocean that seems endless, with a high concrete ceiling above it. There are no fixed light sources, yet a dim natural light is present. Almost no life.", "Water near the entrance is barren. Far across the surface are islands of unknown rock, mostly uninhabited."]],
      ["Entrance room (canon)", ["At the bottom of the stairs from Level 6: a bookcase against the left wall with books of unknown origin, a small coffee table, one chair, a fluorescent ceiling lamp, carpet under a puddle-shallow layer of water. The doorway to the ocean is opposite the stairs.", "The room has its own gravity. It is built sideways into the ceiling, and its door opens directly above the water, roughly 4.5 m up. Anything right in front of the doorway takes on the ocean's gravity and falls.", "A rope or ladder from the doorway is the only known way back up."]],
      ["Zones (canon, by light)", ["Daylight: the best lit and the most barren.", "Twilight: darker and colder; loose bones, rusted scrap, humanoid skeletons with large sharp-toothed jaws and flipper-like legs, bitten fish skeletons.", "Midnight: completely dark; many skeletons, enormous fish skeletons that cannot be understood.", "Abyss (below 7 km in the wiki): mountains of tar and rock, a steady bubbling from an unknown source, eroded skeletons. Pressure never crushes a human skeleton. Synthetic fibres suggest the floor is carpeted.", "Water is very cold but only lethal after extremely long exposure. The air above lets people hold their breath for almost 30 minutes."]],
      ["How this game measures it (design, not canon)", ["Depths are compressed: Daylight 0–200 m, Twilight 200–350 m, Midnight 350–550 m, Abyss below 550 m. Breath lasts about 8 minutes. The Abyss time limit is two minutes.", "The daytime brightness of the surface is an art choice, brighter than the wiki's “dim”.", "The seven islands, the ladder rule, and the island layouts are invented for this build; so are the research camp and its notes."]],
      ["Entities", ["The Thing On Level 7 (canon): a predator living in the Midnight Zone and upper Abyss. Its size and shape are not recorded. Its eyes are very sensitive to light.", "Tell (design): a pressure groan, then a surge in the current, then something blocking your torch beam. Counter: light."]],
      ["Fort Surrender (canon)", ["On the closest recorded island: a haphazard shelter of broken furniture held together with tar. Its inhabitants are rumoured to worship The Thing, and to be hostile. Between 4 and 9 of them are said to live there."]],
      ["Entrances", ["Level 6: the staircase down into the room.", "Rumour: a puddle on the floor of Level 8."]],
      ["Exits", ["Level 9: a wooden door lying flat inside a ring of massive pipes, about 170 m down, between the trench and the nearest island.", "Level 8 (canon): an underwater cave on the side of a very tall mountain near the bottom of the Midnight Zone, almost directly under the room.", "Level 83 (canon): going unconscious in the Abyss."]],
      ["Reaching Level 8", [
        "1. From the entrance room, find the islet of Fort Surrender, the closest island. Turn to face it and swim straight toward it. You do not need to land, and its residents may be hostile.",
        "2. On the way you will meet an underwater mountain. Its summit is less than 100 m below the surface, at roughly 90 m.",
        "3. Find the middle of the mountain and follow it down, on the slope that leads back toward the room. Keep to the centre line so you do not drift off into open water.",
        "4. Keep descending to the cave in the rock, about 500 m down. It is very dark there, so bring your torch and spare batteries, and refill your breath before you start the dive.",
        "Warning: something lives down there. The Thing hunts in the dark and hates light. If the water groans or surges, face it and hold your torch beam steady.",
      ]],
      ["Exits · Noclipping", ["No noclip route is known. The room's walls are thick and the ocean has no walls to pass through. Past the doorway, gravity decides."]],
    ],
    figures: { "Reaching Level 8": { src: bathymetry, alt: "Sonar map showing the peak at Fort Surrender Islet and the Level 8 entrance on the slope below it" } },
  },
};
export default info;
