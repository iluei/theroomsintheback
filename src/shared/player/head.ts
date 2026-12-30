type Cam = {
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  rotateX(a: number): unknown;
  rotateZ(a: number): unknown;
  matrixWorld: { elements: ArrayLike<number> };
  updateMatrixWorld(): void;
};

const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * Math.min(1, dt * rate);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export class HeadMotion {
  scale = 1;
  private last = 0; private x = 0; private z = 0; private h = 0; private vh = 0; private air = false;
  private speed = 0; private phase = 0; private breath = 0;
  private y = 0; private vy = 0; private p = 0; private vp = 0;
  private z0 = 0; private z1 = NaN;

  apply(cam: Cam, air: boolean, height: number) {
    if (cam.rotation.z === this.z1) cam.rotation.z = this.z0;
    const now = performance.now(), gap = (now - this.last) / 1000, dt = Math.min(0.05, gap);
    this.last = now;
    const moved = Math.hypot(cam.position.x - this.x, cam.position.z - this.z);
    this.x = cam.position.x; this.z = cam.position.z;
    if (!(gap > 0) || gap > 0.25) { this.speed = 0; this.y = this.vy = this.p = this.vp = 0; this.air = air; this.h = height; this.vh = 0; return; }
    const raw = moved / dt;
    this.speed = ease(this.speed, raw > 14 || air ? 0 : raw, 9, dt);

    if (air) { this.vh = ease(this.vh, (height - this.h) / dt, 30, dt); }
    if (air && !this.air) { this.vy -= 0.35; this.vp += 0.22; }
    if (!air && this.air) {
      const hit = Math.min(6, Math.abs(this.vh));
      this.vy -= 0.45 + hit * 0.22; this.vp -= 0.12 + hit * 0.06; this.vh = 0;
    }
    this.air = air; this.h = height;

    for (let i = 0; i < 3; i++) {
      const s = dt / 3;
      this.vy += (-130 * this.y - 15 * this.vy) * s; this.y += this.vy * s;
      this.vp += (-110 * this.p - 14 * this.vp) * s; this.p += this.vp * s;
    }

    const move = Math.min(1, this.speed / 1.8), run = Math.min(1, Math.max(0, (this.speed - 3.1) / 1.2));
    if (this.speed > 0.15) this.phase += dt * Math.PI * Math.min(2.9, 1.05 + this.speed * 0.36);
    this.breath += dt;
    const k = move * this.scale, step = Math.abs(Math.sin(this.phase));
    const up = (step - 0.64) * mix(0.045, 0.095, run) * k + Math.sin(this.breath * 1.5) * 0.003 * (1 - move) * this.scale + this.y * this.scale;
    const side = Math.cos(this.phase) * mix(0.016, 0.03, run) * k;
    const roll = Math.cos(this.phase) * mix(0.0028, 0.007, run) * k;
    const pitch = (step - 0.64) * mix(0.003, 0.011, run) * k - run * 0.008 * k + this.p * this.scale;

    const e = cam.matrixWorld.elements, len = Math.hypot(e[0], e[2]) || 1;
    cam.position.x += (e[0] / len) * side;
    cam.position.z += (e[2] / len) * side;
    cam.position.y += up;
    this.z0 = cam.rotation.z;
    cam.rotateX(pitch);
    cam.rotateZ(roll);
    this.z1 = cam.rotation.z;
    cam.updateMatrixWorld();
  }
}
