/** A slight scroll-wheel zoom, shared by every level. */
const MAX = 1.6;
let target = 1;
export const resetZoom = () => { target = 1; };
window.addEventListener("wheel", (e) => {
  if (!document.pointerLockElement || !e.deltaY) return;
  target = Math.min(MAX, Math.max(1, target - Math.sign(e.deltaY) * 0.1));
}, { passive: true });
export function applyZoom(cam: { zoom: number; updateProjectionMatrix(): void }) {
  if (cam.zoom === target) return;
  cam.zoom = Math.abs(target - cam.zoom) < 0.002 ? target : cam.zoom + (target - cam.zoom) * 0.2;
  cam.updateProjectionMatrix();
}
