import type { Camera } from "three";
export let devCamera: Camera | null = null;
export function trackCamera(c: Camera) { devCamera = c; }
