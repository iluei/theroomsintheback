// The playable component of every level, found the same way as registry.ts.
import type { LevelId, LevelView } from "./types";

const found = import.meta.glob<LevelView>("./level-*/index.tsx", { eager: true, import: "default" });
export const VIEWS: Record<LevelId, LevelView> = Object.fromEntries(
  Object.entries(found).map(([path, view]) => [`l${Number(/level-(\d+)/.exec(path)![1])}`, view]),
);
