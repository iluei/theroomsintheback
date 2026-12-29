// Window spotlights with real shadow maps. Geometry is static, so each map is rendered once.
import * as THREE from "three";
export interface Spot { p: [number, number, number]; d: [number, number, number]; k: number }
export const SPOTS = 4;

export function spotUniforms() {
  const u: Record<string, THREE.IUniform> = {};
  for (let i = 0; i < SPOTS; i++) { u["uSpotT" + i] = { value: null }; u["uSpotM" + i] = { value: new THREE.Matrix4() }; u["uSpotP" + i] = { value: new THREE.Vector4() }; }
  return u;
}

const depthMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });

export function bakeSpots(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  let mesh: THREE.Mesh | undefined;
  scene.traverse((o) => { if (!mesh && o.userData.spots) mesh = o as THREE.Mesh; });
  if (!mesh) return;
  const spots = mesh.userData.spots as Spot[], u = (mesh.material as THREE.ShaderMaterial).uniforms;
  delete mesh.userData.spots;
  mesh.updateWorldMatrix(true, false);
  const tmp = new THREE.Scene(), copy = new THREE.Mesh(mesh.geometry, depthMat);
  copy.applyMatrix4(mesh.matrixWorld); copy.frustumCulled = false; tmp.add(copy);
  const old = renderer.getRenderTarget(), maps: THREE.WebGLRenderTarget[] = [];
  spots.forEach((s, i) => {
    const cam = new THREE.PerspectiveCamera(110, 1, 0.3, 20);
    cam.position.set(...s.p); cam.lookAt(s.p[0] + s.d[0], s.p[1] + s.d[1], s.p[2] + s.d[2]); cam.updateMatrixWorld();
    const rt = new THREE.WebGLRenderTarget(1024, 1024, { depthTexture: new THREE.DepthTexture(1024, 1024) });
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(tmp, cam); maps.push(rt);
    u["uSpotT" + i].value = rt.depthTexture;
    (u["uSpotM" + i].value as THREE.Matrix4).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    (u["uSpotP" + i].value as THREE.Vector4).set(...s.p, s.k);
  });
  renderer.setRenderTarget(old);
  mesh.geometry.addEventListener("dispose", () => maps.forEach((m) => { m.depthTexture?.dispose(); m.dispose(); }));
}
