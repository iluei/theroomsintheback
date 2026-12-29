// Tunnel types. Each one changes the silhouette: width, height, wall material, structure and pipe placement.
// Types are assigned per 3x3 cell block (15 m), so the look changes every few modules while walking.
import { D, fdiv, hash32, mod } from "./core";

export const T = { LAGGED: 0, WHITE: 1, JOIST: 2, RISER: 3, CABLE: 4, DUCT: 5, SQUEEZE: 6, WORKS: 7, HALL: 8 } as const;
export const WALL = { CONC: 0, BRICK: 1, BLOCK: 2 } as const;
export const FORM = { PIPE: 0, CONDUIT: 1, TRAY: 2 } as const;
export const LAMP = { TUBE: 0, BULB: 1, WALL: 2 } as const;

export interface LaneDef { y: number; r: number; d: number; mat: number; form?: number }
export interface CeilDef { o: number; r: number; mat: number; kind: number; drop?: number }
export interface Layout { a: LaneDef[]; b: LaneDef[]; ceil: CeilDef[] }
export interface TunnelType {
  name: string; hw: number; H: number; wallA: number; wallB: number; layouts: Layout[];
  lamp: number; sodium: number; plate?: boolean; beams?: boolean; duct?: boolean; portal?: boolean;
  ledge?: boolean; risers?: boolean; pillars?: boolean; decor: number; drain?: boolean; props: number; equip: number; door: number;
}

const p = (y: number, r: number, mat: number, d = r + 0.05): LaneDef => ({ y, r, d, mat });
const con = (y: number, r = 0.035, mat = 7): LaneDef => ({ y, r, d: 0.07, mat, form: FORM.CONDUIT });
const tray = (y: number): LaneDef => ({ y, r: 0.05, d: 0.18, mat: 1, form: FORM.TRAY });
const c = (o: number, r: number, mat: number, kind = 1, drop = 0): CeilDef => ({ o, r, mat, kind, drop });

export const TYPES: TunnelType[] = [
  {
    name: "Lagged Mains", hw: 1.02, H: 2.45, wallA: WALL.CONC, wallB: WALL.CONC, lamp: LAMP.BULB, sodium: 0.8, decor: 0, drain: false, props: 0.12, equip: 0, door: 0.14,
    layouts: [
      { a: [p(2.2, 0.07, 2), p(1.92, 0.12, 0), p(1.6, 0.07, 6), p(1.3, 0.13, 8), p(0.98, 0.08, 1), p(0.7, 0.1, 9), p(0.38, 0.08, 2)], b: [], ceil: [c(-0.35, 0.05, 2), c(0.4, 0.1, 0, 0)] },
      { a: [p(1.62, 0.23, 8), p(1.06, 0.21, 9), p(0.3, 0.07, 2)], b: [con(2.2)], ceil: [c(-0.45, 0.07, 1), c(0.5, 0.12, 0, 0)] },
      { a: [p(1.45, 0.26, 8, 0.33), p(0.55, 0.16, 0)], b: [p(2.1, 0.07, 2)], ceil: [c(-0.6, 0.1, 0, 0)] },
      { a: [p(1.9, 0.17, 0), p(1.45, 0.17, 0), p(1.0, 0.17, 9), p(0.55, 0.11, 8)], b: [], ceil: [c(-0.4, 0.05, 4), c(-0.25, 0.05, 2)] },
    ],
  },
  {
    name: "White Block Passage", hw: 0.92, H: 2.55, wallA: WALL.BLOCK, wallB: WALL.BLOCK, lamp: LAMP.BULB, sodium: 0.55, decor: 0.12, props: 0.1, equip: 0, door: 0.2,
    layouts: [
      { a: [p(2.3, 0.06, 1)], b: [con(2.34, 0.03, 1)], ceil: [c(0.55, 0.1, 0, 0)] },
      { a: [p(2.32, 0.045, 4), p(2.16, 0.045, 1)], b: [], ceil: [c(-0.5, 0.06, 1), c(0.45, 0.05, 2), c(0.64, 0.05, 1)] },
      { a: [], b: [con(2.3)], ceil: [c(0.0, 0.14, 0, 0, 0.02)] },
    ],
  },
  {
    name: "Joist Crawlway", hw: 0.95, H: 2.4, wallA: WALL.CONC, wallB: WALL.BLOCK, lamp: LAMP.BULB, sodium: 0.15, plate: true, beams: true, decor: 0.2, props: 0.1, equip: 0, door: 0.1,
    layouts: [
      { a: [con(1.28, 0.028), con(1.06, 0.028, 1), con(0.86, 0.028), p(0.5, 0.06, 1)], b: [p(2.08, 0.05, 2)], ceil: [c(-0.55, 0.08, 1, 1, 0.08), c(-0.3, 0.05, 2, 1, 0.1), c(0.3, 0.05, 4, 1, 0.1), c(0.58, 0.07, 6, 1, 0.08)] },
      { a: [p(1.1, 0.05, 1), p(0.95, 0.05, 2), p(0.8, 0.05, 1), p(0.65, 0.05, 5)], b: [con(1.9)], ceil: [c(-0.45, 0.11, 0, 0, 0.08), c(0.45, 0.04, 1, 1, 0.1)] },
    ],
  },
  {
    name: "Riser Alley", hw: 0.96, H: 2.75, wallA: WALL.BRICK, wallB: WALL.BRICK, lamp: LAMP.BULB, sodium: 0.85, ledge: true, risers: true, decor: 0, props: 0.05, equip: 0, door: 0.08,
    layouts: [
      { a: [p(2.35, 0.08, 2)], b: [p(0.3, 0.06, 1), p(2.45, 0.05, 1)], ceil: [c(-0.4, 0.07, 2), c(0.35, 0.05, 1)] },
      { a: [], b: [p(2.25, 0.1, 9)], ceil: [c(0.0, 0.09, 2, 1, 0.04)] },
    ],
  },
  {
    name: "Cable Gallery", hw: 1.0, H: 2.4, wallA: WALL.CONC, wallB: WALL.CONC, lamp: LAMP.TUBE, sodium: 0.15, decor: 0.15, props: 0.2, equip: 0, door: 0.14,
    layouts: [
      { a: [tray(2.05), tray(1.68), tray(1.31), tray(0.94)], b: [tray(2.0), con(1.2)], ceil: [c(-0.35, 0.05, 7, 2), c(0.4, 0.035, 7)] },
      { a: [tray(1.9), con(1.45), con(1.25, 0.035, 1), con(0.4)], b: [tray(1.9), tray(1.5)], ceil: [c(0.0, 0.05, 7, 2)] },
    ],
  },
  {
    name: "Duct Run", hw: 1.14, H: 2.8, wallA: WALL.CONC, wallB: WALL.CONC, lamp: LAMP.TUBE, sodium: 0.25, duct: true, portal: true, drain: true, decor: 0.1, props: 0.2, equip: 0.14, door: 0.14,
    layouts: [
      { a: [p(0.45, 0.13, 6), p(0.85, 0.07, 2)], b: [con(2.1)], ceil: [c(-0.75, 0.08, 1)] },
      { a: [p(2.3, 0.07, 3)], b: [p(0.3, 0.09, 4)], ceil: [c(-0.8, 0.12, 0, 0)] },
    ],
  },
  {
    name: "Service Squeeze", hw: 0.72, H: 2.25, wallA: WALL.BRICK, wallB: WALL.CONC, lamp: LAMP.BULB, sodium: 0.7, portal: true, ledge: true, decor: 0, props: 0, equip: 0, door: 0.06,
    layouts: [
      { a: [p(2.02, 0.05, 2)], b: [con(2.05)], ceil: [c(-0.25, 0.06, 1)] },
      { a: [p(2.05, 0.045, 1), p(0.18, 0.05, 2)], b: [], ceil: [c(0.3, 0.09, 0, 0)] },
    ],
  },
  {
    name: "Pipe Works", hw: 1.22, H: 2.55, wallA: WALL.CONC, wallB: WALL.CONC, lamp: LAMP.TUBE, sodium: 0.3, drain: true, decor: 0, props: 0.18, equip: 0.16, door: 0.12,
    layouts: [
      { a: [p(2.2, 0.07, 2), p(1.92, 0.12, 0), p(1.6, 0.07, 6), p(1.3, 0.13, 8), p(0.98, 0.08, 1), p(0.7, 0.1, 9), p(0.38, 0.08, 2)], b: [], ceil: [c(-0.35, 0.05, 2), c(0.4, 0.1, 0, 0)] },
      { a: [p(2.05, 0.1, 5), p(1.72, 0.1, 2), p(1.36, 0.13, 1), p(0.92, 0.09, 3), p(0.55, 0.11, 4), p(0.2, 0.07, 6)], b: [p(1.5, 0.08, 2), p(0.4, 0.14, 0)], ceil: [c(-0.8, 0.11, 0, 0), c(-0.45, 0.07, 2), c(0.45, 0.06, 5), c(0.8, 0.09, 1)] },
      { a: [p(1.75, 0.19, 0), p(0.45, 0.19, 0), p(1.12, 0.05, 2)], b: [p(2.0, 0.09, 4), p(1.7, 0.09, 6), p(0.3, 0.09, 5)], ceil: [c(-0.5, 0.14, 0, 0), c(0.5, 0.14, 0, 0)] },
      { a: [p(0.3, 0.16, 6), p(0.75, 0.16, 6), p(2.15, 0.12, 9)], b: [con(1.4), p(0.9, 0.06, 3)], ceil: [c(-0.25, 0.05, 2), c(0.0, 0.05, 1), c(0.25, 0.05, 4), c(0.75, 0.1, 0, 0)] },
    ],
  },
  {
    name: "Pump Hall", hw: 1.9, H: 3.05, wallA: WALL.CONC, wallB: WALL.BRICK, lamp: LAMP.TUBE, sodium: 0.2, pillars: true, beams: true, drain: true, decor: 0, props: 0.35, equip: 0.55, door: 0,
    layouts: [
      { a: [p(2.3, 0.2, 0), p(1.85, 0.12, 1)], b: [p(2.4, 0.14, 2), p(2.05, 0.08, 4)], ceil: [c(-0.7, 0.12, 0, 0, 0.1), c(0.7, 0.12, 1, 1, 0.1)] },
    ],
  },
];

const POOL: number[][] = [
  [T.LAGGED, T.WHITE, T.WORKS, T.JOIST, T.RISER, T.SQUEEZE],
  [T.WORKS, T.DUCT, T.HALL, T.CABLE, T.LAGGED, T.RISER],
  [T.RISER, T.SQUEEZE, T.JOIST, T.LAGGED, T.WHITE],
  [T.CABLE, T.JOIST, T.DUCT, T.WHITE, T.SQUEEZE],
  [T.WHITE, T.LAGGED, T.SQUEEZE, T.DUCT, T.JOIST, T.RISER],
];
export const blockOf = (i: number) => fdiv(i + 1, 3);
export function typeAt(seed: number, i: number, j: number, dist: number): number {
  const a = blockOf(i), b = blockOf(j);
  if (a === 0 && b === 0) return T.LAGGED;
  const pool = POOL[dist] ?? POOL[D.PIPE];
  return pool[mod(a + 2 * b + (hash32(seed, 93, fdiv(a, 5), fdiv(b, 5)) % pool.length), pool.length)];
}
