// Light and sky per state. The main game owns the look of the UI; this level's sun, sky, fog and storm tint live here.
import { clamp, lerp, smooth, type State } from "./core";

type V = [number, number, number];
export interface Env {
  sunEl: number; sunCol: V; sunI: number; hemiSky: V; hemiGnd: V; hemiI: number; zenith: V; horizon: V; fog: V; fogNear: number; fogFar: number; exposure: number; stars: number; moon: number;
}
export const ENVS: Record<State, Env> = {
  dawn: { sunEl: 0.2, sunCol: [1, 0.66, 0.42], sunI: 3.0, hemiSky: [0.55, 0.6, 0.85], hemiGnd: [0.62, 0.44, 0.34], hemiI: 1.9, zenith: [0.16, 0.3, 0.62], horizon: [0.97, 0.7, 0.52], fog: [0.88, 0.64, 0.5], fogNear: 30, fogFar: 300, exposure: 1.0, stars: 0.12, moon: 0 },
  day: { sunEl: 1.12, sunCol: [1, 0.96, 0.88], sunI: 4.0, hemiSky: [0.6, 0.75, 1.0], hemiGnd: [0.78, 0.62, 0.44], hemiI: 2.0, zenith: [0.06, 0.22, 0.62], horizon: [0.8, 0.82, 0.8], fog: [0.8, 0.79, 0.74], fogNear: 45, fogFar: 320, exposure: 1.0, stars: 0, moon: 0 },
  night: { sunEl: 0.78, sunCol: [0.5, 0.62, 0.98], sunI: 0.62, hemiSky: [0.3, 0.38, 0.7], hemiGnd: [0.16, 0.16, 0.22], hemiI: 0.45, zenith: [0.005, 0.01, 0.05], horizon: [0.05, 0.07, 0.15], fog: [0.06, 0.08, 0.16], fogNear: 25, fogFar: 300, exposure: 1.3, stars: 1, moon: 1 },
};
const mix3 = (a: V, b: V, t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export function blendEnv(a: Env, b: Env, t: number): Env {
  return {
    sunEl: lerp(a.sunEl, b.sunEl, t), sunCol: mix3(a.sunCol, b.sunCol, t), sunI: lerp(a.sunI, b.sunI, t), hemiSky: mix3(a.hemiSky, b.hemiSky, t), hemiGnd: mix3(a.hemiGnd, b.hemiGnd, t),
    hemiI: lerp(a.hemiI, b.hemiI, t), zenith: mix3(a.zenith, b.zenith, t), horizon: mix3(a.horizon, b.horizon, t), fog: mix3(a.fog, b.fog, t), fogNear: lerp(a.fogNear, b.fogNear, t),
    fogFar: lerp(a.fogFar, b.fogFar, t), exposure: lerp(a.exposure, b.exposure, t), stars: lerp(a.stars, b.stars, t), moon: lerp(a.moon, b.moon, t),
  };
}
export function envAt(state: State, prev: State | null, next: State, warn: number, since: number): Env {
  if (prev && since < 25) return blendEnv(ENVS[prev], ENVS[state], 0.55 + 0.45 * smooth(0, 25, since));
  return warn > 0 ? blendEnv(ENVS[state], ENVS[next], 0.55 * warn) : ENVS[state];
}
export function withStorm(e: Env, k: number): Env {
  if (k <= 0.001) return e;
  const lum = clamp(0.2126 * e.fog[0] + 0.7152 * e.fog[1] + 0.0722 * e.fog[2], 0.03, 1), dust: V = [0.78 * lum * 1.1, 0.52 * lum * 1.1, 0.3 * lum * 1.1];
  const f = Math.min(1, k * 1.15);
  return {
    ...e, sunI: e.sunI * (1 - 0.6 * f), hemiI: e.hemiI * (1 - 0.1 * f), zenith: mix3(e.zenith, dust, 0.85 * f), horizon: mix3(e.horizon, dust, f), fog: mix3(e.fog, dust, f),
    fogNear: lerp(e.fogNear, 2, f), fogFar: lerp(e.fogFar, 62, f), stars: e.stars * (1 - f), exposure: e.exposure,
  };
}
export function sunDir(el: number, az: number): [number, number, number] { return [Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)]; }
