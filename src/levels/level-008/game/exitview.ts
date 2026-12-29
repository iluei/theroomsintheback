// The way out of Level 8: a real night street (Level 9) rendered through the mouth of the cut tunnel,
// and a tunnel floor that turns from rock into wet asphalt on the way to it.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { World } from "./world";
import { canvas, type Shared } from "./visuals";

export function buildExitView(world: World, shared: Shared) {
  const out = world.N.exit, root = new THREE.Group(), street = new THREE.Scene(), owned: { dispose(): void }[] = [];
  let seed = 9;
  const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const keep = <T extends { dispose(): void }>(x: T) => (owned.push(x), x);
  const tex = (s: number, draw: (g: CanvasRenderingContext2D) => void, rx = 1, ry = 1) => {
    const t = keep(new THREE.CanvasTexture(canvas(s, s, draw)));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  };
  const speckle = (base: string, a: string, b: string, n = 9000) => (g: CanvasRenderingContext2D) => {
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(rnd(0, 256), rnd(0, 256), rnd(1, 3), rnd(1, 3)); }
  };
  const mat = (p: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial({ roughness: 0.9, ...p }));
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(keep(g), m); o.position.set(x, y, z); street.add(o); return o;
  };

  street.background = new THREE.Color(0x000000);
  street.fog = new THREE.FogExp2(0x000000, 0.022);
  street.add(new THREE.HemisphereLight(0x1d4a45, 0x010201, 0.09));
  const bend = (z: number) => 0.8 - Math.max(0, z - 10) ** 2 * 0.0028;
  const d = new THREE.Object3D();
  const ribbon = (from: number, to: number, y: number, m: THREE.Material) => {
    const g = new THREE.PlaneGeometry(1, 1, 1, 90), p = g.getAttribute("position"), uv = g.getAttribute("uv");
    for (let i = 0; i < p.count; i++) {
      const z = -2 + uv.getY(i) * 92, x = bend(z) + (uv.getX(i) ? from : to);
      p.setXYZ(i, x, y, z); uv.setXY(i, x / 3, z / 3);
    }
    g.computeVertexNormals(); add(g, m).material.side = THREE.DoubleSide;
  };
  const wet = tex(256, (g) => { speckle("#8a8a8a", "#c4c4c4", "#3a3a3a", 7000)(g); for (let i = 0; i < 60; i++) { g.fillStyle = "rgba(20,20,20,.35)"; g.beginPath(); g.ellipse(rnd(0, 256), rnd(0, 256), rnd(5, 30), rnd(3, 12), rnd(0, 6), 0, 7); g.fill(); } });
  wet.colorSpace = THREE.NoColorSpace;
  const tar = tex(256, speckle("#222a29", "#38423f", "#101514", 12000));
  ribbon(-3.1, 3.2, 0, mat({ map: tar, roughnessMap: wet, bumpMap: wet, bumpScale: 0.6, roughness: 0.62, metalness: 0.3 }));
  const concrete = mat({ map: tex(256, speckle("#4a524f", "#5d6662", "#343a38")), roughness: 0.55 });
  ribbon(-3.5, -3.1, -0.02, mat({ color: 0x070908, roughness: 0.25, metalness: 0.4 }));
  ribbon(-3.65, -3.5, 0.09, concrete); ribbon(-4.5, -3.65, 0.08, concrete); ribbon(3.2, 3.4, 0.07, concrete);
  add(new THREE.PlaneGeometry(160, 120).rotateX(-Math.PI / 2), keep(new THREE.MeshLambertMaterial({ map: tex(256, speckle("#081406", "#102509", "#030803"), 40, 30) })), 0, -0.04, 55);

  const leafTex = tex(128, (g) => {
    for (let i = 0; i < 80; i++) { g.fillStyle = "hsl(0,0%," + rnd(55, 100) + "%)"; g.beginPath(); g.ellipse(64 + rnd(-52, 52), 64 + rnd(-52, 52), rnd(5, 10), rnd(2, 5), rnd(0, 6), 0, 7); g.fill(); }
  });
  const green: THREE.Matrix4[] = [], autumn: THREE.Matrix4[] = [], litter: THREE.Matrix4[] = [];
  const clump = (list: THREE.Matrix4[], x: number, y: number, z: number, r: number, n: number, size: number) => {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(Math.cbrt(rnd(0.1, 1)) * r);
      d.position.set(x + v.x, y + v.y * 0.7, z + v.z); d.rotation.set(rnd(-1.5, 1.5), rnd(0, 6), rnd(-1.5, 1.5)); d.scale.setScalar(size * rnd(0.6, 1.4)); d.updateMatrix(); list.push(d.matrix.clone());
    }
  };
  for (let i = 0; i < 1800; i++) {
    const z = rnd(1, 30), k = rnd();
    d.position.set(bend(z) + (k < 0.55 ? -3.3 + rnd(-0.35, 0.35) : k < 0.85 ? 3.4 + rnd() ** 2 * 3 : rnd(-3, 3)), k < 0.85 ? 0.1 : 0.012, z);
    d.rotation.set(-Math.PI / 2 + rnd(-0.3, 0.3), 0, rnd(0, 6)); d.scale.setScalar(rnd(0.06, 0.13)); d.updateMatrix(); litter.push(d.matrix.clone());
  }
  for (let i = 0; i < 3000; i++) {
    const z = rnd(0, 35), s = rnd() < 0.5 ? -4.6 : 3.45;
    clump(green, bend(z) + s + (s < 0 ? -1 : 1) * rnd() ** 2 * 6, 0.05, z, 0.05, 1, 0.14);
  }
  const bark = mat({ color: 0x1a1712, roughness: 1 }), pale = mat({ color: 0x77806c, roughness: 1, emissive: 0x0b100b });
  const wood = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const branch = (a: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number, m: THREE.Material, leaves: THREE.Matrix4[] | null) => {
    const e = a.clone().addScaledVector(dir, len), mid = a.clone().add(e).multiplyScalar(0.5);
    const g = new THREE.CylinderGeometry(r * 0.6, r, len, 5);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)).translate(mid.x, mid.y, mid.z);
    wood.get(m)?.push(g) ?? wood.set(m, [g]);
    if (!depth) { if (leaves) clump(leaves, e.x, e.y, e.z, 1.35, 140, 0.6); return; }
    for (let i = 0; i < 3; i++) {
      const n = dir.clone().add(new THREE.Vector3(rnd(-0.8, 0.8), rnd(-0.1, 0.7), rnd(-0.8, 0.8))).normalize();
      branch(i ? e : a.clone().lerp(e, 0.7), n, len * 0.72, r * 0.55, depth - 1, m, leaves);
    }
  };
  const tree = (x: number, z: number, h: number, leaves: THREE.Matrix4[] | null, m: THREE.Material = bark) => branch(new THREE.Vector3(x, 0, z), new THREE.Vector3(0, 1, 0), h, h * 0.075, 3, m, leaves);
  tree(bend(9) + 6, 9, 2.6, autumn);
  tree(bend(13) - 5.2, 13, 2.9, autumn);
  tree(bend(23) + 5.5, 23, 2.3, null, pale);
  for (const [s, z, h] of [[9, 20, 2.8], [-7, 27, 3], [8, 36, 3], [-6, 42, 3.2], [7, 52, 3.4], [-8, 60, 3.4]]) tree(bend(z) + s, z, h, green);
  for (let z = 4; z < 30; z += 2.5) clump(green, bend(z) + 7.5 + rnd(0, 2), 0.6, z, 1.1, 220, 0.25);

  for (const [m, list] of wood) { add(mergeGeometries(list), m); list.forEach((g) => g.dispose()); }

  const silhouette = (kind: number) => tex(256, (g) => {
    g.clearRect(0, 0, 256, 256); g.strokeStyle = g.fillStyle = "#fff";
    const twig = (x: number, y: number, a: number, len: number, w: number, n: number) => {
      const ex = x + Math.sin(a) * len, ey = y - Math.cos(a) * len;
      g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
      if (n) for (let i = 0; i < 3; i++) twig(ex, ey, a + rnd(-0.9, 0.9), len * 0.74, w * 0.6, n - 1);
      else if (kind) for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(ex + rnd(-20, 20), ey + rnd(-16, 16), rnd(3, 7), rnd(2, 4), rnd(0, 6), 0, 7); g.fill(); }
    };
    if (kind === 2) for (let y = 30; y < 236; y += 5) { const w = (y - 20) * 0.34; for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(128 + rnd(-w, w), y + rnd(-5, 5), rnd(4, 11), rnd(2, 4), rnd(-0.5, 0.5), 0, 7); g.fill(); } }
    else twig(128, 256, 0, 72, 11, 4);
    if (kind === 2) g.fillRect(124, 225, 8, 31);
  });
  const shapes = [silhouette(0), silhouette(1), silhouette(2)];
  const upright = keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
  for (const [near, far, color, n] of [[18, 40, 0.00015, 90], [40, 75, 0.00004, 220], [75, 130, 0, 420]]) for (let k = 0; k < 3; k++) {
    const mesh = new THREE.InstancedMesh(upright, keep(new THREE.MeshBasicMaterial({ map: shapes[k], color: new THREE.Color(color, color, color), alphaTest: 0.5, side: THREE.DoubleSide, fog: false })), Math.floor(n / 3));
    for (let i = 0; i < mesh.count; i++) {
      const z = rnd(near, far), side = rnd() < 0.5 ? -1 : 1, x = bend(z) + side * (z > 70 ? rnd(0, 110) : 9 + rnd() * (20 + z));
      const h = rnd(6, 13); d.position.set(x, -0.3, z); d.rotation.set(0, rnd(-0.3, 0.3), 0); d.scale.set(h * rnd(0.7, 1), h, 1); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
    }
    street.add(mesh); owned.push(mesh);
  }
  const brush = new THREE.InstancedMesh(upright, keep(new THREE.MeshBasicMaterial({ map: shapes[1], color: new THREE.Color(0.00015, 0.00015, 0.00015), alphaTest: 0.5, side: THREE.DoubleSide, fog: false })), 500);
  for (let i = 0; i < brush.count; i++) {
    const z = rnd(2, 55), x = bend(z) + (rnd() < 0.5 ? -1 : 1) * rnd(6, 28), h = rnd(0.7, 2.6);
    d.position.set(x, -0.25, z); d.rotation.set(0, rnd(-1, 1), 0); d.scale.set(h * 1.3, h, 1); d.updateMatrix(); brush.setMatrixAt(i, d.matrix);
  }
  street.add(brush); owned.push(brush);

  const hx = bend(48) + 7;
  add(new THREE.BoxGeometry(6, 4, 5), mat({ color: 0x161616 }), hx, 2, 48);
  add(new THREE.ConeGeometry(4.6, 2, 4).rotateY(Math.PI / 4), mat({ color: 0x141414 }), hx, 5, 48);
  add(new THREE.PlaneGeometry(0.8, 0.9).rotateY(Math.PI), keep(new THREE.MeshBasicMaterial({ color: 0x6a4a22, fog: false })), hx - 1.5, 1.8, 45.45);

  const iron = mat({ color: 0x46524e, metalness: 0.6, roughness: 0.5 });
  const halo = keep(new THREE.SpriteMaterial({ map: tex(64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(200,255,235,1)"); r.addColorStop(0.15, "rgba(150,230,205,.35)"); r.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  for (const [z, s, power, glow] of [[15, 4.3, 120, 2.2], [38, 3.9, 75, 2], [68, 3.9, 40, 1.8]]) {
    const x = bend(z) + s;
    add(new THREE.CylinderGeometry(0.06, 0.1, 6, 8), iron, x, 3, z);
    add(new THREE.BoxGeometry(1.1, 0.07, 0.07), iron, x - 0.55, 6, z);
    add(new THREE.SphereGeometry(0.14, 10, 8), keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 10, 9), fog: false })), x - 1.1, 5.95, z);
    const lamp = new THREE.PointLight(0xa8f0da, power, 45, 1.8); lamp.position.set(x - 1.3, 5.6, z); street.add(lamp);
    const h = new THREE.Sprite(halo); h.position.set(x - 1.1, 5.95, z - 0.2); h.scale.setScalar(glow); street.add(h);
  }
  const shade = tex(256, (g) => { g.clearRect(0, 0, 256, 256); g.filter = "blur(3px)"; for (let i = 0; i < 260; i++) { const a = rnd(0, 6.28), r = rnd() ** 0.7 * 100; g.fillStyle = "rgba(0,0,0,.6)"; g.beginPath(); g.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r * 0.6, rnd(6, 18), rnd(4, 9), rnd(0, 6), 0, 7); g.fill(); } });
  add(new THREE.PlaneGeometry(6, 8).rotateX(-Math.PI / 2), keep(new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false })), bend(8) + 1.6, 0.02, 8);

  const card = keep(new THREE.PlaneGeometry(1, 1));
  for (const [list, color] of [[green, 0x1c3a10], [autumn, 0x4a2408], [litter, 0x4a3a18]] as const) {
    const mesh = new THREE.InstancedMesh(card, keep(new THREE.MeshLambertMaterial({ map: leafTex, color, alphaTest: 0.5, side: THREE.DoubleSide })), list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m)); street.add(mesh); owned.push(mesh);
  }

  const rt = keep(new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }));
  const size = new THREE.Vector2(), cam = new THREE.PerspectiveCamera(), origin = new THREE.Vector3(out.x, out.y, out.z + 1.5);
  const portal = new THREE.Mesh(keep(new THREE.PlaneGeometry(16, 14)), keep(new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { map: { value: rt.texture }, res: { value: size } },
    vertexShader: "void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: "uniform sampler2D map; uniform vec2 res; void main(){ vec3 c = texture2D(map, gl_FragCoord.xy / res).rgb; c = c / (1.0 + c * 0.42); gl_FragColor = vec4(pow(c, vec3(1.0/2.2)), 1.0); }",
  })));
  portal.position.set(origin.x, origin.y + 4, origin.z);
  portal.onBeforeRender = (renderer, _s, camera) => {
    const main = camera as THREE.PerspectiveCamera;
    if (main.position.distanceTo(origin) > 90) return;
    const prev = renderer.getRenderTarget();
    if (prev) return;
    renderer.getDrawingBufferSize(size);
    const rw = Math.round(size.x * 0.75), rh = Math.round(size.y * 0.75);
    if (rt.width !== rw || rt.height !== rh) rt.setSize(rw, rh);
    cam.copy(main); cam.position.sub(origin); cam.updateMatrixWorld();
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(street, cam); renderer.setRenderTarget(prev);
  };
  root.add(portal);
  (shared.uExit.value as THREE.Vector3).copy(origin);

  const g = new THREE.PlaneGeometry(1, 1, 8, 52), p = g.getAttribute("position"), uv = g.getAttribute("uv"), edge = world.edgeBetween("pre", "exit");
  for (let i = 0; i < p.count; i++) {
    const back = (1 - uv.getY(i)) * 26, q = world.onEdge(edge, Math.max(0, 1 - back / edge.len)), x = q.x + (uv.getX(i) - 0.5) * 10, z = back < 0.5 ? origin.z : q.z;
    p.setXYZ(i, x, Math.min(q.y + 0.15, world.floorAt(x, z, q.y + 1)) + 0.04, z);
  }
  const road = new THREE.Mesh(keep(g), keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, map: { value: tex(256, speckle("#3a3d40", "#55595c", "#222426")) } },
    vertexShader: "varying vec2 v; varying vec3 w; void main(){ v = uv; w = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); }",
    fragmentShader: `uniform sampler2D map; uniform vec3 uTorchPos; uniform float uTorch; varying vec2 v; varying vec3 w;
      void main(){ vec3 c = texture2D(map, w.xz / 3.0).rgb; float t = uTorch / (1.0 + dot(w-uTorchPos, w-uTorchPos) * 0.03);
        float spill = pow(v.y, 3.0) * 0.45; float patchy = (c.g - 0.3) * 1.6;
        float a = smoothstep(0.05, 0.7, v.y + patchy * (1.0 - v.y)) * (1.0 - smoothstep(0.3, 0.5, abs(v.x - 0.5) + (c.g - 0.3) * 0.9));
        gl_FragColor = vec4(c * (0.04 + t * 1.0 + spill * vec3(0.35, 0.8, 0.7)), a); }`,
  })));
  root.add(road);
  const warm = (renderer: THREE.WebGLRenderer) => {
    const first = new THREE.PerspectiveCamera(110, 1.6, 0.1, 400); first.position.set(0, 1.6, -1); first.lookAt(0, 1.6, 10);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rt); renderer.render(street, first); renderer.setRenderTarget(prev);
  };
  return { root, warm, dispose: () => owned.forEach((o) => o.dispose()) };
}
