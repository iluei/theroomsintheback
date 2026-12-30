import * as THREE from "three";
import { U } from "./light";

export const WATER_LAYER = 1;
const PLANE_Y = 0.045;

export class Mirror {
  private target = new THREE.WebGLRenderTarget(2, 2);
  private cam = new THREE.PerspectiveCamera();
  private size = new THREE.Vector2();

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    renderer.getDrawingBufferSize(this.size).multiplyScalar(0.5).floor();
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.target.setSize(this.size.x, this.size.y);
    camera.updateMatrixWorld();
    const cam = this.cam, eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const turn = new THREE.Quaternion().setFromRotationMatrix(camera.matrixWorld);
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(turn), up = new THREE.Vector3(0, 1, 0).applyQuaternion(turn);
    ahead.y *= -1; up.y *= -1;
    cam.position.set(eye.x, 2 * PLANE_Y - eye.y, eye.z);
    cam.up.copy(up);
    cam.lookAt(ahead.add(cam.position));
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    U.uReflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -PLANE_Y).applyMatrix4(cam.matrixWorldInverse);
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), e = cam.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;

    const before = renderer.getRenderTarget();
    U.uRefl.value = null;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(before);
    U.uRefl.value = this.target.texture;
  }

  dispose() { this.target.dispose(); U.uRefl.value = null; }
}
