// Stand-in free flight for dev mode.
export class NoClip {
  on = false;
  step(p: { px: number; py: number; pz: number; yaw: number; pitch: number }, keys: Set<string>, dt: number) {
    const f = (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0), s = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
    const v = (keys.has("ShiftLeft") ? 14 : 6) * dt, c = Math.cos(p.pitch);
    p.px += (-Math.sin(p.yaw) * c * f + Math.cos(p.yaw) * s) * v;
    p.pz += (-Math.cos(p.yaw) * c * f - Math.sin(p.yaw) * s) * v;
    p.py += (Math.sin(p.pitch) * f + (keys.has("Space") ? 1 : 0) - (keys.has("KeyC") ? 1 : 0)) * v;
  }
}
