// Dev teleport list for the side caves: you arrive at a way in, looking into the cave.
import { CROUCH_H, STAND_H, type World } from "./world";

export const SIDE_CAVES: [id: string, name: string][] = [
  ["gallery", "Dripstone gallery"], ["fac", "B.N.T.G. Facility 3"], ["tar", "Tar pit"], ["inst", "Instrument chamber"],
  ["shaft", "The shaft"], ["slum", "Slum"], ["veil", "Veil"], ["silver", "Silver passage"],
  ["camp4", "Camp 4"], ["cerb", "Cerb camp"], ["kav", "Kav camp"],
];

export function sideCaveSpot(w: World, id: string) {
  const nd = w.N[id];
  const nest = id === "tar" ? { x: nd.x - 5, z: nd.z - 5 } : null;
  const height = nest ? CROUCH_H : STAND_H, want = Math.max(3, Math.min(nd.rx, nd.rz) * 0.85);
  let best = { x: nd.x, y: nd.y, z: nd.z }, score = Infinity;
  for (const e of nd.edges) {
    if (e.kind === "crawl" && nd.edges.some((o) => o.kind !== "crawl")) continue;
    for (let t = 0; t <= 1; t += 0.5 / e.len) {
      const p = w.onEdge(e, t), d = Math.hypot(p.x - nd.x, p.z - nd.z);
      if (w.stand(p.x, p.y, p.z, height) === null) continue;
      const off = nest ? Math.abs(Math.hypot(p.x - nest.x, p.z - nest.z) - 22) : Math.abs(d - want);
      if (off < score) { score = off; best = p; }
    }
  }
  return { x: best.x, y: best.y, z: best.z, yaw: Math.atan2(best.x - nd.x, best.z - nd.z), crouch: !!nest };
}
