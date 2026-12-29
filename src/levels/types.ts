import type { ComponentType } from "react";
import type { Ring } from "../shared/system/exit-sense";
import type { EndingId } from "../ENDINGS";
import type { MenuActions } from "../ui/LevelMenu";

export type LevelId = `l${number}`;
export type SurvivalClass = "0" | "1" | "2" | "3" | "4" | "5" | "pending" | "undetermined";
export interface SdArchive {
  sd?: SurvivalClass;
  bullets?: string[];
  sdColors?: { fill: string; frame: string };
  sdImage?: string;
  sdAreas?: { section: string; sd: SurvivalClass; bullets?: string[] }[];
}
export type Figures = Record<string, { src: string; alt: string }>;
export interface Archive extends SdArchive { title: string; danger: string[]; sections: [string, string[]][]; figures?: Figures }
export interface LevelInfo {
  number: number; name: string; controls: string[]; tip?: string; credit: string;
  hints: string[];
  nearExit: Record<string, Ring[]>;
  exits: { to: number; how: string; door: boolean }[];
  archive: Archive;
}
export interface LevelProps {
  seedText: string;
  run: number;
  from?: number;
  menu: MenuActions;
  onTravel: (to: number) => void;
  onLoaded: () => void;
  onEnding: (id: EndingId) => void;
}
export type LevelView = ComponentType<LevelProps>;
