import type { Camera, Scene, WebGLRenderer } from "three";
export type Report = (p: number) => void;
export const breathe = () => new Promise<void>((r) => setTimeout(r, 16));

export async function warmUp(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
  await breathe();
  try { await Promise.race([renderer.compileAsync(scene, camera), new Promise((r) => setTimeout(r, 30000))]); }
  catch { }
}
