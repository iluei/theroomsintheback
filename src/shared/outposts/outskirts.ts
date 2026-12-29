import * as THREE from "three";
type P = [number, number];
export function outskirts(door: P, out: P, free: (x: number, z: number) => boolean, reach = 28) {
  const S = 0.5, start = "0,0", came = new Map<string, string>([[start, ""]]), q: P[] = [[0, 0]];
  const at = (i: number, j: number): P => [door[0] + i * S, door[1] + j * S];
  let best = start, far = 0;
  for (let n = 0; n < q.length && n < 9000; n++) {
    const [i, j] = q[n];
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = i + a, y = j + b, k = x + "," + y, d = Math.hypot(x, y) * S;
      if (came.has(k) || d > reach || (x * out[0] + y * out[1]) * S < -1 || !free(...at(x, y))) continue;
      came.set(k, i + "," + j); q.push([x, y]);
      if (d > far) { far = d; best = k; }
    }
  }
  const path: P[] = [];
  for (let k = best; k; k = came.get(k)!) { const [i, j] = k.split(",").map(Number); path.unshift(at(i, j)); }
  const pts = path.filter((_, i) => i % 3 === 0 || i === path.length - 1), g = new THREE.Group();
  const mats = new Map<number, THREE.MeshBasicMaterial>();
  const box = (to: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, color: number) => {
    let m = mats.get(color); if (!m) mats.set(color, (m = new THREE.MeshBasicMaterial({ color })));
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); to.add(b); return b;
  };
  const prop = (x: number, z: number, yaw: number) => { const p = new THREE.Group(); p.position.set(x, 0, z); p.rotation.y = yaw; g.add(p); return p; };
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    const s = prop((ax + bx) / 2, (az + bz) / 2, yaw);
    box(s, 0.06, 0.006, len + 0.06, 0, 0.012, 0, 0xd9c22e);
    box(s, 0.025, 0.025, len + 0.1, 0.22 + (i % 3) * 0.04, 0.02, 0, 0x141414);
    box(s, 0.018, 0.018, len + 0.1, 0.3 - (i % 2) * 0.05, 0.016, 0, 0x2a2a30);
    if (i % 4 === 2) for (const t of [-1, 1]) box(s, 0.05, 0.007, 0.24, t * 0.07, 0.014, 0, 0xd9c22e).rotation.y = -t * 0.7;
    if (i % 6 === 3 && free(bx - Math.cos(yaw) * 0.7, bz + Math.sin(yaw) * 0.7)) {
      const t = prop(bx - Math.cos(yaw) * 0.7, bz + Math.sin(yaw) * 0.7, yaw);
      for (const k of [-1, 0, 1]) box(t, 0.025, 1.15, 0.025, k * 0.12, 0.55, k ? 0 : 0.14, 0x202020).rotation.set(k ? 0 : -0.24, 0, k * 0.21);
      box(t, 0.18, 0.14, 0.3, 0, 1.18, 0, 0x55584c); box(t, 0.03, 0.03, 0.02, 0.05, 1.22, -0.16, 0xff2a1a);
    }
  }
  let spot: [number, number, number] | null = null;
  for (let i = pts.length - 1; i > 2 && !spot; i--) {
    const [x, z] = pts[i], [px, pz] = pts[i - 1], ahead = Math.atan2(x - px, z - pz);
    for (const turn of [0, Math.PI / 2, -Math.PI / 2]) {
      const yaw = ahead + turn, c = Math.cos(yaw), n = Math.sin(yaw);
      let ok = true;
      for (let u = -0.8; u <= 1.21 && ok; u += 0.25) for (let v = 0.2; v <= 1.81 && ok; v += 0.2) ok = free(x + u * c + v * n, z - u * n + v * c);
      if (ok) { spot = [x + 1.3 * n, z + 1.3 * c, yaw]; break; }
    }
  }
  if (spot) {
    const t = prop(spot[0], spot[1], spot[2]);
    box(t, 1.3, 0.05, 0.6, 0, 0.74, 0, 0xbdbab0);
    for (const k of [-0.6, 0.6]) box(t, 0.04, 0.72, 0.5, k, 0.36, 0, 0x3a3a3a);
    for (const k of [-0.32, 0.22]) { box(t, 0.42, 0.34, 0.3, k, 0.94, 0.05, 0xb9b3a0); box(t, 0.34, 0.25, 0.01, k, 0.95, -0.105, 0x8fb8a0); }
    box(t, 0.44, 0.05, 0.42, 0, 0.45, -0.65, 0x55534c); box(t, 0.44, 0.45, 0.05, 0, 0.72, -0.86, 0x55534c);
    for (const x of [-0.18, 0.18]) for (const z of [-0.83, -0.47]) box(t, 0.04, 0.43, 0.04, x, 0.215, z, 0x222222);
    box(t, 0.3, 0.03, 0.3, 0.95, 0.015, 0, 0x222222);
    box(t, 0.05, 1.7, 0.05, 0.95, 0.85, 0, 0x222222); box(t, 0.36, 0.22, 0.1, 0.95, 1.75, 0, 0xfff3c4);
  }
  return g;
}
