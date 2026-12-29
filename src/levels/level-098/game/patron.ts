// Diner patrons: the game's default human model, wrapped in the pose interface this level drives.
import * as THREE from "three";
import { person as human } from "../../level-001/game/people";
import type { Person } from "../../../shared/people/diner-people";

export function patron(seed: number, sitting: boolean): Person {
  const m = human("resident", sitting ? "sit" : "stand", 0, 0, 0, seed, false), root = new THREE.Group();
  root.add(m.g);
  return {
    root,
    pose(p) {
      if (p.sitY !== undefined) m.g.position.y = sitting ? p.sitY - 0.5 : 0;
      m.head.rotation.set((p.headPitch ?? 0) + (p.talk ?? 0) * Math.sin((p.t ?? 0) * 9) * 0.05, p.headYaw ?? 0, 0);
    },
    setBlur() {}, fade() {},
    dispose() { root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); },
  };
}
