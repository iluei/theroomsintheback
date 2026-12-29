import type { Archive } from "../types";
import badge from "./sd-badge.png";
// All text here is written for this game. The only source is the Level 404 page by etoisle (CC BY-SA 3.0).
export const archive: Archive = {
  sdImage: badge, title: "Level 404 — “My Dearly Fragmented”",
  danger: ["No hostile entities", "Catatonia", "Staying"],
  sections: [
    ["Description", [
      "A place where planes cross, cut and bend, the way a failing drive loses its grip on what it was asked to hold. The mesh stutters. The ground flickers. The land throws errors.",
      "It feels like home. It is empty, it is bright, and it is a lovely day outside. A wanderer here is entirely alone and finds it hard to hold a thought for long.",
      "Memories fog the mind. The geometry seems to whisper.",
    ]],
    ["The Girl", [
      "Some wanderers remember a girl from here, whose laugh came out in hexadecimal. She led them by the hand to the edge of the sky, and then she was forgotten. Only traces of her are ever found, and they are gone when approached.",
    ]],
    ["Bases, outposts, communities", ["You. Your memories. Your own mind."]],
    ["Entrances", ["The level is reached by entering catatonia.", "In this game: do nothing at all, for long enough."]],
    ["Exits", ["why would you ever want to leave paradise?"]],
    ["Exits · Noclipping", ["Not possible. Nothing here has another side."]],
  ],
};
