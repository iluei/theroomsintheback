// Every ending: levels you are stuck in, or "escape" for good. Endings count in campaign and freeplay.
import type { LevelId } from "../levels/types";
export const ENDINGS = {
  paradise: { level: "l404" as LevelId, title: "why would you ever want to leave paradise?" },
};
export type EndingId = keyof typeof ENDINGS;
