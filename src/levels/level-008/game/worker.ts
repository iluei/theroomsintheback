// Meshing off the main thread. The worker rebuilds the same world from the same seed.
import { World } from "./world";
import { meshChunk } from "./mesher";
import { makeShader, type Shader } from "./light";

let world: World | null = null, shade: Shader | null = null;
self.onmessage = (ev: MessageEvent) => {
  const m = ev.data;
  if (m.seed !== undefined) { world = new World(m.seed); shade = makeShader(world); return; }
  if (!world || !shade) return;
  const data = meshChunk(world, shade, m.cx, m.cy, m.cz, m.lod);
  const transfer = data ? [data.pos.buffer, data.nrm.buffer, data.col.buffer, data.lit.buffer, data.ext.buffer, data.idx.buffer, data.roots.buffer, data.drips.buffer] : [];
  (self as unknown as Worker).postMessage({ key: m.key, data }, transfer);
};
