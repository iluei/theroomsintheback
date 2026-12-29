import type { Mood } from "./kit";
/** the six lighting families */
export const sky = (): Mood => ({ amb: [0.46, 0.49, 0.46], fog: [0.33, 0.43, 0.4], dens: 0.011, caustic: 1, sun: [1, 0.84, 0.6] });
export const green = (): Mood => ({ amb: [0.23, 0.34, 0.28], fog: [0.1, 0.2, 0.16], dens: 0.016, caustic: 1, sun: [1, 0.84, 0.6] });
export const shafty = (): Mood => ({ amb: [0.24, 0.29, 0.27], fog: [0.13, 0.2, 0.18], dens: 0.012, caustic: 1, sun: [1, 0.84, 0.6] });
export const glowy = (): Mood => ({ amb: [0.085, 0.14, 0.14], fog: [0.02, 0.08, 0.085], dens: 0.016, caustic: 1.4, sun: [1, 0.84, 0.6] });
export const dim = (): Mood => ({ amb: [0.12, 0.16, 0.155], fog: [0.02, 0.04, 0.04], dens: 0.022, caustic: 0.6, sun: [1, 0.84, 0.6], water: [0.02, 0.14, 0.12] });
export const warm = (): Mood => ({ amb: [0.5, 0.37, 0.21], fog: [0.2, 0.13, 0.07], dens: 0.014, caustic: 0.9, sun: [1, 0.84, 0.6], water: [0.12, 0.2, 0.13] });
