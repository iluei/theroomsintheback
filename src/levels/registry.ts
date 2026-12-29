// Finds every levels/level-*/info.ts by itself. Adding a level needs no edit here.
import type { LevelId, LevelInfo } from "./types";

const found = import.meta.glob<LevelInfo>("./level-*/info.ts", { eager: true, import: "default" });
export const LEVELS = Object.values(found).sort((a, b) => a.number - b.number).map((l) => ({ ...l, id: `l${l.number}` as LevelId }));
export const levelByNumber = (n: number) => LEVELS.find((l) => l.number === n);
export const levelInfo = (id: LevelId) => LEVELS.find((l) => l.id === id)!;
