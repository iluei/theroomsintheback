// Chunk streaming: near terrain (64 m chunks, 2 m cells), instanced vegetation with LODs, and far ground tiles with canopy impostors.
// All work is generator-based and run inside a per-frame time budget.
import * as THREE from "three";
import { CELL, CH, NV, smooth } from "./core";
import { World, type Circle, type Obj } from "./world";
import { buildBoulder, buildFern, buildHero, buildLeafPlant, buildLog, buildTree, instAttr, LANDMARK_TREE, MID_TREE } from "./geometry";

const NEAR_R = 3, FAR_TILE = 128, FAR_R = 5, FAR_CELL = 8;
const kc = (a: number, b: number) => a + "," + b;

interface Chunk {
  cx: number; cz: number; group: THREE.Group; terrain: THREE.Mesh | null; objs: THREE.InstancedMesh[]; lod: number; circles: Circle[]; ready: boolean; objLod: number; objData: Obj[];
}

export class Streamer {
  chunks = new Map<string, Chunk>();
  far = new Map<string, THREE.Mesh>();
  private queue: { key: string; prio: number; gen: Generator<void> }[] = [];
  private queued = new Set<string>();
  private geo = new Map<string, THREE.BufferGeometry>();
  private root = new THREE.Group();
  lastMs = 0;

  constructor(private scene: THREE.Scene, private world: World, private nearMat: THREE.Material, private farMat: THREE.Material, private vegMat: THREE.Material) {
    scene.add(this.root);
  }
  private G(key: string, make: () => THREE.BufferGeometry) { let g = this.geo.get(key); if (!g) { g = make(); this.geo.set(key, g); } return g; }

  update(px: number, pz: number, budgetMs: number, hold = false) {
    const pcx = Math.floor(px / CH), pcz = Math.floor(pz / CH);
    for (let dx = -NEAR_R; dx <= NEAR_R; dx++) for (let dz = -NEAR_R; dz <= NEAR_R; dz++) {
      const cx = pcx + dx, cz = pcz + dz, key = "n" + kc(cx, cz), ch = this.chunks.get(kc(cx, cz));
      const d = Math.max(Math.abs(dx), Math.abs(dz)), lod = d <= 1 ? 0 : 1;
      if (!ch && !this.queued.has(key)) { this.queued.add(key); this.queue.push({ key, prio: Math.hypot(dx, dz), gen: this.buildChunk(cx, cz, lod) }); }
      else if (ch && ch.ready && ch.objLod !== lod && !this.queued.has("o" + key)) { this.queued.add("o" + key); this.queue.push({ key: "o" + key, prio: Math.hypot(dx, dz) + 0.5, gen: this.rebuildObjs(ch, lod) }); }
    }
    const ftx = Math.floor(px / FAR_TILE), ftz = Math.floor(pz / FAR_TILE);
    for (let dx = -FAR_R; dx <= FAR_R; dx++) for (let dz = -FAR_R; dz <= FAR_R; dz++) {
      const k = kc(ftx + dx, ftz + dz), key = "f" + k;
      if (!this.far.has(k) && !this.queued.has(key)) { this.queued.add(key); this.queue.push({ key, prio: 5 + Math.hypot(dx, dz), gen: this.buildFar(ftx + dx, ftz + dz) }); }
    }
    for (const [k, c] of this.chunks) if (Math.max(Math.abs(c.cx - pcx), Math.abs(c.cz - pcz)) > NEAR_R + 1) { this.disposeChunk(c); this.chunks.delete(k); }
    for (const [k, m] of this.far) {
      const [a, b] = k.split(",").map(Number);
      if (Math.max(Math.abs(a - ftx), Math.abs(b - ftz)) > FAR_R + 1) { this.root.remove(m); m.geometry.dispose(); this.far.delete(k); }
    }
    const t0 = performance.now();
    this.queue.sort((a, b) => a.prio - b.prio);
    while (this.queue.length && (hold || performance.now() - t0 < budgetMs)) {
      const job = this.queue[0];
      let r: IteratorResult<void>;
      try { r = job.gen.next(); } catch (e) { console.error(e); this.queue.shift(); this.queued.delete(job.key); continue; }
      if (r.done) { this.queue.shift(); this.queued.delete(job.key); }
      else if (!hold) { if (performance.now() - t0 >= budgetMs) break; }
    }
    this.lastMs = performance.now() - t0;
  }
  pending() { return this.queue.length; }
  readyAround(px: number, pz: number, r = 1) {
    const pcx = Math.floor(px / CH), pcz = Math.floor(pz / CH);
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) { const c = this.chunks.get(kc(pcx + dx, pcz + dz)); if (!c || !c.ready) return false; }
    return true;
  }
  circlesNear(x: number, z: number): Circle[] {
    const out: Circle[] = [], cx = Math.floor(x / CH), cz = Math.floor(z / CH);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const c = this.chunks.get(kc(cx + dx, cz + dz)); if (c) for (const ci of c.circles) out.push(ci); }
    return out;
  }
  boulders(x: number, z: number, r: number) {
    const out: { x: number; z: number }[] = [];
    for (const c of this.chunks.values()) for (const o of c.objData) if (o.t === "boulder" && o.sc > 1.3 && Math.hypot(o.x - x, o.z - z) < r) out.push({ x: o.x, z: o.z });
    return out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  }
  stats() { let tris = 0; this.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry.index) tris += (m.geometry.index.count / 3) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1); }); return { chunks: this.chunks.size, far: this.far.size, tris, queue: this.queue.length }; }

  private *buildChunk(cx: number, cz: number, lod: number): Generator<void> {
    const w = this.world, N = NV + 2, x0 = cx * CH, z0 = cz * CH;
    const hb = new Float32Array(N * N), hu = new Float32Array(N * N);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = x0 + (i - 1) * CELL, z = z0 + (j - 1) * CELL;
        hb[j * N + i] = w.baseH(x, z); hu[j * N + i] = w.up(x, z);
      }
      if (j % 6 === 5) yield;
    }
    const nv = NV * NV, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), nup = new Float32Array(nv * 3), aA = new Float32Array(nv * 4), aB = new Float32Array(nv * 4);
    for (let j = 0; j < NV; j++) {
      for (let i = 0; i < NV; i++) {
        const k = j * NV + i, g = (j + 1) * N + (i + 1), x = x0 + i * CELL, z = z0 + j * CELL;
        pos[k * 3] = x; pos[k * 3 + 1] = hb[g]; pos[k * 3 + 2] = z;
        const sx = (hb[g - 1] - hb[g + 1]) / (2 * CELL), sz = (hb[g - N] - hb[g + N]) / (2 * CELL), l = Math.hypot(sx, 1, sz);
        nor[k * 3] = sx / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = sz / l;
        const fx = ((hb[g - 1] + hu[g - 1]) - (hb[g + 1] + hu[g + 1])) / (2 * CELL), fz = ((hb[g - N] + hu[g - N]) - (hb[g + N] + hu[g + N])) / (2 * CELL), l2 = Math.hypot(fx, 1, fz);
        nup[k * 3] = fx / l2; nup[k * 3 + 1] = 1 / l2; nup[k * 3 + 2] = fz / l2;
        const s = w.sOf(x, z), rd = w.riverDist(x, z);
        aA[k * 4] = hu[g]; aA[k * 4 + 1] = w.delay(x, z); aA[k * 4 + 2] = w.riverLevel(s) - 40 * smooth(4.3, 6.5, rd); aA[k * 4 + 3] = w.ridgeShape(x, z).rock;
        let tr = 0;
        if (hu[g] > 0.5) for (const st of w.sitesNear(x, z, 12)) tr = Math.max(tr, smooth(4.6, 1.2, Math.hypot(x - st.x, z - st.z)));
        aB[k * 4] = rd; aB[k * 4 + 1] = s; aB[k * 4 + 2] = tr;
      }
      if (j % 8 === 7) yield;
    }
    const idx = new Uint16Array((NV - 1) * (NV - 1) * 6); let q = 0;
    for (let j = 0; j < NV - 1; j++) for (let i = 0; i < NV - 1; i++) {
      const a = j * NV + i, b = a + 1, c = a + NV, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = d; idx[q++] = a; idx[q++] = d; idx[q++] = b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("aNUp", new THREE.BufferAttribute(nup, 3)); geo.setAttribute("aA", new THREE.BufferAttribute(aA, 4)); geo.setAttribute("aB", new THREE.BufferAttribute(aB, 4));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + CH / 2, 25, z0 + CH / 2), 110);
    const mesh = new THREE.Mesh(geo, this.nearMat); mesh.frustumCulled = true;
    const group = new THREE.Group(); group.add(mesh);
    const ch: Chunk = { cx, cz, group, terrain: mesh, objs: [], lod, circles: [], ready: false, objLod: -1, objData: [] };
    yield;
    const { objs, circles } = w.chunkObjects(cx, cz);
    ch.circles = circles; ch.objData = objs;
    this.makeObjs(ch, lod);
    this.root.add(group);
    this.chunks.set(kc(cx, cz), ch);
    ch.ready = true;
  }
  private *rebuildObjs(ch: Chunk, lod: number): Generator<void> {
    yield;
    if (!this.chunks.has(kc(ch.cx, ch.cz))) return;
    for (const m of ch.objs) { ch.group.remove(m); m.dispose(); }
    ch.objs = [];
    this.makeObjs(ch, lod);
  }
  private makeObjs(ch: Chunk, lod: number) {
    ch.objLod = lod;
    const groups = new Map<string, { geo: THREE.BufferGeometry; items: { m: THREE.Matrix4; a: number[] }[] }>();
    const put = (key: string, make: () => THREE.BufferGeometry, m: THREE.Matrix4, a: number[]) => {
      let g = groups.get(key); if (!g) { g = { geo: this.G(key, make), items: [] }; groups.set(key, g); } g.items.push({ m, a });
    };
    const q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), fx = new THREE.Vector3(0, 0, 1);
    for (const o of ch.objData) {
      const m = new THREE.Matrix4(); p.set(o.x, o.y, o.z); q.setFromAxisAngle(up, o.rot);
      const seed = (o.seed % 1000) / 1000;
      switch (o.t) {
        case "tree": {
          const v = o.seed % 2; s.setScalar(o.sc); m.compose(p, q, s);
          put(`tree${v}_${lod}`, () => buildTree({ ...MID_TREE, lod, seed: 11 + v * 37 }), m, [seed, 0, 26 * o.sc, 0]); break;
        }
        case "landmark": {
          s.setScalar(o.sc / 26); m.compose(p, q, s);
          put(`land_${lod}`, () => buildTree({ ...LANDMARK_TREE, lod, seed: 3 }), m, [seed, 1, 26, 0]); break;
        }
        case "hero": { s.setScalar(1.0); q.setFromAxisAngle(up, o.rot + 2.4); m.compose(p, q, s); put("hero", buildHero, m, [0.5, 1, 6, 0]); break; }
        case "fern": if (lod === 0) { this.rootPlant(o, p, q); s.setScalar(o.sc); m.compose(p, q, s); put("fern", () => buildFern(5), m, [seed, 0, 1.4 * o.sc, 0]); } break;
        case "leaf": if (lod === 0) { this.rootPlant(o, p, q); s.setScalar(o.sc); m.compose(p, q, s); put("leaf", () => buildLeafPlant(8), m, [seed, 0, 2.2 * o.sc, 0]); } break;
        case "boulder": { p.y = o.y + 0.72 * o.sc; s.setScalar(o.sc); m.compose(p, q, s); const v = o.seed % 3; put(`rock${v}`, () => buildBoulder(100 + v * 13), m, [seed, 1, 0, 0]); break; }
        case "log": {
          q.setFromAxisAngle(up, -o.rot).multiply(new THREE.Quaternion().setFromAxisAngle(fx, o.pitch ?? 0));
          s.set(o.len ?? 5, o.sc, o.sc); m.compose(p, q, s); put("log", () => buildLog(3), m, [seed, 0, o.sc * 2, 0]); break;
        }
      }
    }
    for (const [key, g] of groups) {
      const mesh = new THREE.InstancedMesh(g.geo, this.vegMat, g.items.length);
      const arr = new Float32Array(g.items.length * 4);
      g.items.forEach((it, i) => { mesh.setMatrixAt(i, it.m); arr.set(it.a, i * 4); });
      mesh.geometry = g.geo;
      const geo = g.geo.clone(); geo.setAttribute("aI", instAttr(arr));
      mesh.geometry = geo; mesh.userData.own = true;
      mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
      mesh.frustumCulled = true; mesh.name = key;
      ch.group.add(mesh); ch.objs.push(mesh);
    }
  }
  private rootPlant(o: Obj, p: THREE.Vector3, q: THREE.Quaternion) {
    const w = this.world, h = (x: number, z: number) => w.groundY(x, z, 0), d = 1.2 * o.sc;
    const n = new THREE.Vector3(h(o.x - d, o.z) - h(o.x + d, o.z), 2 * d, h(o.x, o.z - d) - h(o.x, o.z + d)).normalize();
    p.y = h(o.x, o.z) - 0.18 * o.sc;
    q.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n));
  }
  private disposeChunk(c: Chunk) {
    this.root.remove(c.group);
    c.terrain?.geometry.dispose();
    for (const m of c.objs) { m.geometry.dispose(); m.dispose(); }
  }

  private *buildFar(tx: number, tz: number): Generator<void> {
    const w = this.world, n = FAR_TILE / FAR_CELL + 1, x0 = tx * FAR_TILE, z0 = tz * FAR_TILE, nv = n * n;
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), aA = new Float32Array(nv * 4), aB = new Float32Array(nv * 4);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i, x = x0 + i * FAR_CELL, z = z0 + j * FAR_CELL, h = w.baseH(x, z);
        pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z; nor[k * 3 + 1] = 1;
        aA[k * 4] = w.up(x, z); aA[k * 4 + 1] = w.delay(x, z);
        let er = aA[k * 4]; for (const [ox, oz] of [[8, 0], [-8, 0], [0, 8], [0, -8], [6, 6], [-6, 6], [6, -6], [-6, -6]]) er = Math.min(er, w.up(x + ox, z + oz));
        aB[k * 4 + 1] = Math.max(0, er - 0.5); aA[k * 4 + 3] = w.ridgeShape(x, z).rock;
        aB[k * 4] = w.riverDist(x, z); aB[k * 4 + 3] = w.canopyH(x, z);
      }
      if (j % 6 === 5) yield;
    }
    const idx = new Uint16Array((n - 1) * (n - 1) * 6); let q = 0;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = d; idx[q++] = a; idx[q++] = d; idx[q++] = b; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("aNUp", new THREE.BufferAttribute(nor.slice(), 3)); geo.setAttribute("aA", new THREE.BufferAttribute(aA, 4)); geo.setAttribute("aB", new THREE.BufferAttribute(aB, 4));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + FAR_TILE / 2, 20, z0 + FAR_TILE / 2), 150);
    const mesh = new THREE.Mesh(geo, this.farMat);
    this.root.add(mesh); this.far.set(kc(tx, tz), mesh);
  }

  dispose() {
    for (const c of this.chunks.values()) this.disposeChunk(c);
    for (const m of this.far.values()) m.geometry.dispose();
    for (const g of this.geo.values()) g.dispose();
    this.scene.remove(this.root);
  }
}
