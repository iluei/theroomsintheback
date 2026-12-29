// The running level's camera, so the dev panel can show X Y Z the same way everywhere.
import type { Camera } from "three";
export let devCamera: Camera | null = null;
export function trackCamera(c: Camera) { devCamera = c; }
