// npm run exits : what every exit leads to, and what is still missing.
import { readFileSync, readdirSync } from "node:fs";
const dir = new URL("../src/levels/", import.meta.url);
const folders = readdirSync(dir).filter((f) => /^level-\d+$/.test(f)).sort();
const built = new Set(folders.map((f) => Number(f.slice(6))));
for (const folder of folders) {
  const info = readFileSync(new URL(folder + "/info.ts", dir), "utf8");
  for (const [, to, how, door] of info.matchAll(/\{ to: (\d+), how: "([^"]*)", door: (true|false) \}/g)) {
    const state = door === "false" ? "NO DOOR BUILT" : built.has(Number(to)) ? "works" : "placeholder";
    const flag = door === "false" && built.has(Number(to)) ? "  <-- level exists, add the door" : "";
    console.log(`Level ${Number(folder.slice(6))} -> Level ${to}`.padEnd(24), state.padEnd(15), how, flag);
  }
}
