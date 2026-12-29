import { RNG, hash32 } from "./core";
import type { Site, World } from "./world";

const NEAR = 150, FAR = 350, APART = 180;

export function spreadExits(world: World, seed: number, sand: boolean): Site[] {
  const x = (s: Site) => (sand ? s.px : s.x), z = (s: Site) => (sand ? s.pz : s.z), rng = new RNG(hash32(seed, 555, sand ? 1 : 0));
  const home = world.side(0, 0), all = world.sitesNear(0, 0, 900), out: Site[] = [];
  const fits = (s: Site) => out.every((o) => o.id !== s.id && Math.hypot(x(s) - x(o), z(s) - z(o)) >= APART);
  for (let q = 0; q < 4; q++) {
    for (const [far, sameSide] of [[FAR, true], [500, true], [FAR, false], [700, false]] as const) {
      const c = all.filter((s) => {
        const d = Math.hypot(x(s), z(s)), turn = (Math.atan2(z(s), x(s)) + Math.PI * 2) % (Math.PI * 2);
        return d >= NEAR && d <= far && Math.floor(turn / (Math.PI / 2)) === q && (!sameSide || world.side(x(s), z(s)) === home) && fits(s);
      });
      if (c.length) { out.push(c[rng.int(0, c.length - 1)]); break; }
    }
  }
  return out.length ? out : [all.sort((a, b) => Math.abs(Math.hypot(x(a), z(a)) - FAR) - Math.abs(Math.hypot(x(b), z(b)) - FAR))[0]];
}
