import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
// Worshippers of The Thing (Fort Surrender). Same build as the main game's person() (level-001/game/people.ts):
// capsule limbs, ball head and hands, jointed knees, one merged vertex-coloured mesh per joint. Feet at y = 0, faces +z.

export type Rank = "priest" | "guard" | "worshipper";
export interface CultPose { t: number; phase: number; walk: number; kneel: number; bow: number; raise: number; strike: number; look: number }
export interface CultRig { root: THREE.Group; pose(p: CultPose): void }

const SKIN = [0xc99274, 0x8a5a3e, 0xe0b494, 0x6b4530];
const ROBE: Record<Rank, number> = { priest: 0x3a1410, guard: 0x1c2224, worshipper: 0x2a2420 };
const TAR = 0x08080a, ROPE = 0x6e5a38, BONE = 0xb9ad8c, WOOD = 0x3d2a18, IRON = 0x4a4038;

type Part = [THREE.BufferGeometry, number];
const cap = (r: number, len: number, x: number, y: number, z = 0) => new THREE.CapsuleGeometry(r, len, 3, 8).translate(x, y, z);
const ball = (r: number, x: number, y: number, z: number) => new THREE.SphereGeometry(r, 10, 8).translate(x, y, z);
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const rod = (r0: number, r1: number, h: number, x: number, y: number, z: number) => new THREE.CylinderGeometry(r1, r0, h, 8).translate(x, y, z);
const lathe = (pts: [number, number][], from = 0, len = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 16, from, len);

const lining = (g: THREE.BufferGeometry) => {
  const b = g.clone().scale(0.97, 0.97, 0.97), ix = b.index!, n = b.getAttribute("normal");
  for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return b;
};
const hoodShell = () => new THREE.SphereGeometry(0.155, 16, 10, Math.PI * 0.8, Math.PI * 1.4, 0, Math.PI * 0.74).scale(0.98, 1.1, 1.08).translate(0, 0.012, -0.008);

export function cultist(n: number, rank: Rank, mat: THREE.Material, geos: THREE.BufferGeometry[]): CultRig {
  const skin = SKIN[n % 4], robe = ROBE[rank], trim = rank === "priest" ? 0x8a6a28 : ROPE;
  const mesh = (parts: Part[]) => {
    const list = parts.map(([g, hex]) => {
      const c = new THREE.Color(hex).convertLinearToSRGB(), col = new Float32Array(g.getAttribute("position").count * 3);
      for (let i = 0; i < col.length; i += 3) { col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; }
      g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.deleteAttribute("uv"); return g;
    });
    const m = mergeGeometries(list); list.forEach((g) => g.dispose()); geos.push(m); return new THREE.Mesh(m, mat);
  };
  const joint = (parent: THREE.Object3D, x: number, y: number, z: number, parts?: Part[]) => { const g = new THREE.Group(); g.position.set(x, y, z); if (parts) g.add(mesh(parts)); parent.add(g); return g; };
  const root = new THREE.Group(), hips = joint(root, 0, 0.92, 0);
  const skirt = joint(hips, 0, 0.05, 0, [
    [lathe([[0.37, -0.83], [0.29, -0.6], [0.21, -0.3], [0.17, 0]]), robe], [lathe([[0.378, -0.84], [0.355, -0.77]]), TAR],
    [box(0.045, 0.42, 0.025, 0.07, -0.22, 0.2), trim], [ball(0.172, 0, 0, 0).scale(1, 0.75, 0.82), robe],
  ]);
  const torso = joint(hips, 0, 0, 0, [
    [cap(0.17, 0.32, 0, 0.3).scale(1, 1, 0.72), robe], [rod(0.175, 0.175, 0.06, 0, 0.07, 0).scale(1, 1, 0.76), trim],
    [lathe([[0.3, 0.33], [0.25, 0.47], [0.1, 0.6]]).scale(1, 1, 0.8), robe], [cap(0.05, 0.06, 0, 0.6), skin],
    [ball(0.07, 0.08, 0.36, 0.11).scale(1, 1.4, 0.35), TAR], [ball(0.04, -0.05, 0.22, 0.12).scale(1, 2, 0.35), TAR],
  ]);
  const head = joint(torso, 0, 0.76, 0, [
    [ball(0.11, 0, 0, 0).scale(0.9, 1.1, 0.95), skin], [ball(0.013, -0.04, 0.01, 0.1), 0x060404], [ball(0.013, 0.04, 0.01, 0.1), 0x060404],
    [new THREE.SphereGeometry(0.113, 16, 3, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.41, Math.PI * 0.13).scale(0.9, 1.1, 0.95), TAR],
    [hoodShell(), robe], [lining(hoodShell()), TAR],
    [new THREE.SphereGeometry(0.156, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.27).scale(0.98, 1.12, 1.1).translate(0, 0.014, -0.006), robe],
    [new THREE.ConeGeometry(0.08, 0.2, 8).rotateX(-2.2).translate(0, 0.09, -0.19), robe],
    ...(rank === "priest" ? ([
      [ball(0.095, 0, -0.01, 0.075).scale(0.95, 1.2, 0.55), BONE], [ball(0.022, -0.035, 0.02, 0.128), TAR], [ball(0.022, 0.035, 0.02, 0.128), TAR],
      ...[-2, -1, 0, 1, 2].map((i): Part => [new THREE.ConeGeometry(0.011, 0.055, 5).rotateX(Math.PI).translate(i * 0.025, -0.11, 0.115), BONE]),
      ...[-1, 1].map((s): Part => [new THREE.ConeGeometry(0.028, 0.3, 6).rotateZ(-s * 0.7).translate(s * 0.19, 0.22, 0), BONE]),
    ] as Part[]) : []),
  ]);
  const arms = [-1, 1].map((s) => {
    const sh = joint(torso, s * 0.23, 0.48, 0, [[cap(0.06, 0.2, 0, -0.14), robe]]);
    const held: Part[] = s > 0 ? [] : rank === "guard" ? [
      [rod(0.019, 0.019, 1.9, 0, -0.29, 0.03), WOOD], [new THREE.TorusGeometry(0.09, 0.016, 6, 10, Math.PI * 1.25).rotateY(Math.PI / 2).translate(0, 0.66, 0.12), IRON],
    ] : rank === "priest" ? [
      [rod(0.022, 0.022, 1.9, 0, -0.29, 0.03), WOOD], [new THREE.TorusGeometry(0.12, 0.026, 6, 12, Math.PI).rotateZ(Math.PI).translate(0, 0.78, 0.03), BONE],
      ...[-2, -1, 1, 2].map((i): Part => [new THREE.ConeGeometry(0.012, 0.06, 5).translate(i * 0.04, 0.7 + Math.abs(i) * 0.022, 0.03), BONE]),
    ] : [];
    const el = joint(sh, 0, -0.29, 0, [
      [rod(0.082, 0.05, 0.22, 0, -0.1, 0), robe], [cap(0.036, 0.1, 0, -0.22), skin], [ball(0.047, 0, -0.31, 0), skin],
    ]);
    const hand = joint(el, 0, -0.31, 0, held.length ? held : undefined);
    return { sh, el, hand, s, armed: held.length > 0 };
  });
  const legs = [-0.095, 0.095].map((x) => {
    const th = joint(hips, x, 0, 0, [[cap(0.07, 0.29, 0, -0.21), 0x17140f]]);
    const kn = joint(th, 0, -0.43, 0, [[cap(0.058, 0.3, 0, -0.2), 0x17140f], [cap(0.058, 0.1, 0, 0, 0).rotateX(Math.PI / 2).translate(0, -0.432, 0.05), skin]]);
    return { th, kn };
  });
  const size = (rank === "priest" ? 1.12 : rank === "guard" ? 1.04 : 0.95) + (n % 3) * 0.025;
  root.scale.setScalar(size);
  const mix = THREE.MathUtils.lerp;
  const pose = (p: CultPose) => {
    const k = p.kneel, w = p.walk * (1 - k);
    hips.position.y = mix(0.92, 0.5, k) + Math.abs(Math.cos(p.phase)) * 0.03 * w;
    skirt.scale.set(1 + 0.06 * k, mix(1, 0.6, k), 1 + 0.12 * k);
    torso.rotation.x = p.bow * 0.95 + 0.14 * w + p.strike * 0.3 + Math.sin(p.t * 1.1 + n) * 0.012;
    head.rotation.x = p.bow * 0.3 - p.raise * 0.25 - 0.1 * w;
    head.rotation.y = p.look * Math.sin(p.t * 0.6 + n * 2) * 0.6;
    legs.forEach((l, i) => {
      const s = Math.sin(p.phase + i * Math.PI);
      l.th.rotation.x = -s * 0.5 * w;
      l.kn.rotation.x = mix(Math.max(0, Math.cos(p.phase + i * Math.PI)) * 0.8 * w, Math.PI / 2, k);
    });
    arms.forEach((a, i) => {
      const swing = Math.sin(p.phase + i * Math.PI) * 0.45 * w;
      let sx = swing, ex = -0.2 - 0.2 * w, sz = a.s * 0.1;
      if (a.armed) { sx = swing * 0.25 - 0.25; ex = -0.75; }
      sx = mix(sx, -0.7, k); ex = mix(ex, -0.6, k);
      sx = mix(sx, a.armed && rank === "guard" ? -0.9 : -2.6, p.raise); ex = mix(ex, -0.3, p.raise); sz = mix(sz, a.s * 0.35, p.raise);
      sx = mix(sx, -1.5, p.strike); ex = mix(ex, -0.05, p.strike);
      a.sh.rotation.set(sx, 0, sz); a.el.rotation.x = ex;
      if (a.armed) a.hand.rotation.x = -(sx + ex) * (1 - p.strike) + (rank === "guard" ? p.raise * 0.9 + p.strike * 2.9 : 0);
    });
  };
  pose({ t: 0, phase: 0, walk: 0, kneel: 0, bow: 0, raise: 0, strike: 0, look: 0 });
  return { root, pose };
}
