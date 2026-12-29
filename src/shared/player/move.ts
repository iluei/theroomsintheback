// Stamina and jumping, shared so every level feels the same.
const DRAIN = 0.058, REGEN_MOVING = 0.12, REGEN_STILL = 0.2, RECOVER = 0.25;

export const JUMP_COOLDOWN = 1, JUMP_COST = 0.08;
let jumpedAt = -Infinity, owed = 0, fit = true;
export function takeJump() {
  const now = performance.now();
  if (!fit || now - jumpedAt < JUMP_COOLDOWN * 1000) return false;
  jumpedAt = now; owed = JUMP_COST; return true;
}

export function stepStamina(stamina: number, tired: boolean, wantRun: boolean, moving: boolean, dt: number) {
  const run = wantRun && moving && !tired && stamina > 0;
  if (owed) stamina = Math.max(0, stamina - owed);
  owed = 0;
  stamina = run ? Math.max(0, stamina - DRAIN * dt) : Math.min(1, stamina + (moving ? REGEN_MOVING : REGEN_STILL) * dt);
  if (stamina <= 0) tired = true; else if (stamina > RECOVER) tired = false;
  fit = !tired && stamina >= JUMP_COST;
  return { stamina, tired, run: run && !tired };
}

export const DEFAULT_GRAVITY = 17;

export class Jump {
  y = 0; private v = 0;
  constructor(public gravity: number = DEFAULT_GRAVITY) { jumpedAt = -Infinity; owed = 0; fit = true; }
  get airborne() { return this.y > 0 || this.v !== 0; }
  get speed() { return this.v; }
  step(want: boolean, dt: number, room = Infinity) {
    if (want && this.y === 0 && room > 0.1 && takeJump()) this.v = 4.2;
    if (this.y === 0 && this.v === 0) return;
    this.v -= this.gravity * dt; this.y += this.v * dt;
    if (this.y > room) { this.y = Math.max(0, room); this.v = Math.min(this.v, 0); }
    if (this.y <= 0) { this.y = 0; this.v = 0; }
  }
}

export const CROUCH_EYE = 1.1, CROUCH_SPEED = 1.5;
export const stepEye = (eye: number, target: number, dt: number) => eye + (target - eye) * Math.min(1, dt * 10);
