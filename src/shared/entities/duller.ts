// Dullers (wiki "Entity 6", read for this level): tall dark-grey humanoids with no face, frail but strong, noclip through the floor when
// approached, dislike Almond Water, and hunt by pushing an arm through the wall to grab someone standing on the other side.
// Has its own model, behaviour and voice. Never lethal here: at worst one carried object is taken, after a clear warning.
import * as THREE from "three";
/** the part of a level's audio engine this entity needs */
export interface Sound { ctx: AudioContext; noise: AudioBuffer; dry: AudioNode; wet: AudioNode; panner(): PannerNode }

export interface DullerCtx {
  px: number; pz: number; dt: number; t: number; sound: Sound | null; hasAlmond: boolean; otherItems: number; crouch: boolean; moving: boolean;
  los(x0: number, z0: number, x1: number, z1: number): boolean;
  collide(x: number, z: number, nx: number, nz: number, r: number): [number, number];
  wallNear(x: number, z: number): { x: number; z: number; nx: number; nz: number } | null;
  say(m: string, t?: number): void;
  steal(): string | null;
}
const GREY = 0x34343a;
const BONES: number[][] = [[-0.09,1.04,0,0.062,-0.13,0.78,0.02,0.038],[-0.13,0.78,0.02,0.038,-0.145,0.56,0.05,0.048],[-0.145,0.56,0.05,0.048,-0.16,0.32,0.01,0.024],[-0.16,0.32,0.01,0.024,-0.175,0.07,0,0.03],[-0.175,0.07,0,0.026,-0.15,0.025,0.1,0.016],[-0.15,0.025,0.1,0.016,-0.125,0.008,0.2,0.004],[-0.175,0.07,0,0.026,-0.175,0.025,0.115,0.016],[-0.175,0.025,0.115,0.016,-0.175,0.008,0.23,0.004],[-0.175,0.07,0,0.026,-0.202,0.025,0.095,0.016],[-0.202,0.025,0.095,0.016,-0.23,0.008,0.19,0.004],[-0.21,1.72,-0.01,0.05,-0.3,1.36,-0.02,0.022],[-0.3,1.36,-0.02,0.022,-0.33,1.12,0,0.033],[-0.33,1.12,0,0.033,-0.36,0.8,0.03,0.017],[-0.36,0.8,0.03,0.017,-0.38,0.52,0.05,0.028],[-0.38,0.52,0.05,0.017,-0.34,0.383,0.07,0.011],[-0.34,0.383,0.07,0.011,-0.33,0.27,0.06,0.003],[-0.38,0.52,0.05,0.017,-0.368,0.333,0.07,0.011],[-0.368,0.333,0.07,0.011,-0.365,0.18,0.06,0.003],[-0.38,0.52,0.05,0.017,-0.4,0.344,0.07,0.011],[-0.4,0.344,0.07,0.011,-0.405,0.2,0.06,0.003],[-0.38,0.52,0.05,0.017,-0.428,0.399,0.07,0.011],[-0.428,0.399,0.07,0.011,-0.44,0.3,0.06,0.003],[0,1.76,0.02,0.022,-0.21,1.72,-0.01,0.05],[0,1.68,-0.07,0.016,-0.104,1.66,-0.055,0.015],[-0.104,1.66,-0.055,0.015,-0.13,1.635,0.02,0.015],[-0.13,1.635,0.02,0.015,-0.085,1.605,0.085,0.013],[-0.085,1.605,0.085,0.013,-0.02,1.615,0.095,0.011],[0,1.615,-0.07,0.016,-0.124,1.595,-0.055,0.015],[-0.124,1.595,-0.055,0.015,-0.155,1.57,0.02,0.015],[-0.155,1.57,0.02,0.015,-0.101,1.54,0.085,0.013],[-0.101,1.54,0.085,0.013,-0.02,1.55,0.095,0.011],[0,1.55,-0.07,0.016,-0.132,1.53,-0.055,0.015],[-0.132,1.53,-0.055,0.015,-0.165,1.505,0.02,0.015],[-0.165,1.505,0.02,0.015,-0.107,1.475,0.085,0.013],[-0.107,1.475,0.085,0.013,-0.02,1.485,0.095,0.011],[0,1.485,-0.07,0.016,-0.128,1.465,-0.055,0.015],[-0.128,1.465,-0.055,0.015,-0.16,1.44,0.02,0.015],[-0.16,1.44,0.02,0.015,-0.104,1.41,0.085,0.013],[-0.104,1.41,0.085,0.013,-0.02,1.42,0.095,0.011],[0,1.42,-0.07,0.016,-0.12,1.4,-0.055,0.015],[-0.12,1.4,-0.055,0.015,-0.15,1.375,0.02,0.015],[-0.15,1.375,0.02,0.015,-0.098,1.345,0.085,0.013],[-0.098,1.345,0.085,0.013,-0.02,1.355,0.095,0.011],[0,1.355,-0.07,0.016,-0.104,1.335,-0.055,0.015],[-0.104,1.335,-0.055,0.015,-0.13,1.31,0.02,0.015],[-0.13,1.31,0.02,0.015,-0.085,1.28,0.085,0.013],[-0.085,1.28,0.085,0.013,-0.02,1.29,0.095,0.011],[0,1.29,-0.07,0.016,-0.084,1.27,-0.055,0.015],[-0.084,1.27,-0.055,0.015,-0.105,1.245,0.02,0.015],[-0.105,1.245,0.02,0.015,-0.068,1.215,0.085,0.013],[-0.068,1.215,0.085,0.013,-0.02,1.225,0.095,0.011],[0,1.06,-0.02,0.035,-0.11,1.11,0,0.045],[-0.11,1.11,0,0.045,-0.08,1.0,0.03,0.03],[0.09,1.04,0,0.062,0.13,0.78,0.02,0.038],[0.13,0.78,0.02,0.038,0.145,0.56,0.05,0.048],[0.145,0.56,0.05,0.048,0.16,0.32,0.01,0.024],[0.16,0.32,0.01,0.024,0.175,0.07,0,0.03],[0.175,0.07,0,0.026,0.15,0.025,0.1,0.016],[0.15,0.025,0.1,0.016,0.125,0.008,0.2,0.004],[0.175,0.07,0,0.026,0.175,0.025,0.115,0.016],[0.175,0.025,0.115,0.016,0.175,0.008,0.23,0.004],[0.175,0.07,0,0.026,0.202,0.025,0.095,0.016],[0.202,0.025,0.095,0.016,0.23,0.008,0.19,0.004],[0.21,1.72,-0.01,0.05,0.3,1.36,-0.02,0.022],[0.3,1.36,-0.02,0.022,0.33,1.12,0,0.033],[0.33,1.12,0,0.033,0.36,0.8,0.03,0.017],[0.36,0.8,0.03,0.017,0.38,0.52,0.05,0.028],[0.38,0.52,0.05,0.017,0.34,0.383,0.07,0.011],[0.34,0.383,0.07,0.011,0.33,0.27,0.06,0.003],[0.38,0.52,0.05,0.017,0.368,0.333,0.07,0.011],[0.368,0.333,0.07,0.011,0.365,0.18,0.06,0.003],[0.38,0.52,0.05,0.017,0.4,0.344,0.07,0.011],[0.4,0.344,0.07,0.011,0.405,0.2,0.06,0.003],[0.38,0.52,0.05,0.017,0.428,0.399,0.07,0.011],[0.428,0.399,0.07,0.011,0.44,0.3,0.06,0.003],[0,1.76,0.02,0.022,0.21,1.72,-0.01,0.05],[0,1.68,-0.07,0.016,0.104,1.66,-0.055,0.015],[0.104,1.66,-0.055,0.015,0.13,1.635,0.02,0.015],[0.13,1.635,0.02,0.015,0.085,1.605,0.085,0.013],[0.085,1.605,0.085,0.013,0.02,1.615,0.095,0.011],[0,1.615,-0.07,0.016,0.124,1.595,-0.055,0.015],[0.124,1.595,-0.055,0.015,0.155,1.57,0.02,0.015],[0.155,1.57,0.02,0.015,0.101,1.54,0.085,0.013],[0.101,1.54,0.085,0.013,0.02,1.55,0.095,0.011],[0,1.55,-0.07,0.016,0.132,1.53,-0.055,0.015],[0.132,1.53,-0.055,0.015,0.165,1.505,0.02,0.015],[0.165,1.505,0.02,0.015,0.107,1.475,0.085,0.013],[0.107,1.475,0.085,0.013,0.02,1.485,0.095,0.011],[0,1.485,-0.07,0.016,0.128,1.465,-0.055,0.015],[0.128,1.465,-0.055,0.015,0.16,1.44,0.02,0.015],[0.16,1.44,0.02,0.015,0.104,1.41,0.085,0.013],[0.104,1.41,0.085,0.013,0.02,1.42,0.095,0.011],[0,1.42,-0.07,0.016,0.12,1.4,-0.055,0.015],[0.12,1.4,-0.055,0.015,0.15,1.375,0.02,0.015],[0.15,1.375,0.02,0.015,0.098,1.345,0.085,0.013],[0.098,1.345,0.085,0.013,0.02,1.355,0.095,0.011],[0,1.355,-0.07,0.016,0.104,1.335,-0.055,0.015],[0.104,1.335,-0.055,0.015,0.13,1.31,0.02,0.015],[0.13,1.31,0.02,0.015,0.085,1.28,0.085,0.013],[0.085,1.28,0.085,0.013,0.02,1.29,0.095,0.011],[0,1.29,-0.07,0.016,0.084,1.27,-0.055,0.015],[0.084,1.27,-0.055,0.015,0.105,1.245,0.02,0.015],[0.105,1.245,0.02,0.015,0.068,1.215,0.085,0.013],[0.068,1.215,0.085,0.013,0.02,1.225,0.095,0.011],[0,1.06,-0.02,0.035,0.11,1.11,0,0.045],[0.11,1.11,0,0.045,0.08,1.0,0.03,0.03],[0,1.04,-0.02,0.055,0,1.16,-0.05,0.034],[0,1.16,-0.05,0.034,0,1.3,-0.07,0.038],[0,1.3,-0.07,0.038,0,1.5,-0.085,0.036],[0,1.5,-0.085,0.036,0,1.72,-0.06,0.042],[0,1.72,-0.06,0.042,0,1.86,-0.01,0.035],[0,1.86,-0.01,0.035,0,1.95,0.03,0.05],[0,1.1,-0.085,0.022,0,1.112,-0.11,0.014],[0,1.165,-0.085,0.022,0,1.177,-0.11,0.014],[0,1.23,-0.085,0.022,0,1.242,-0.11,0.014],[0,1.295,-0.085,0.022,0,1.307,-0.11,0.014],[0,1.36,-0.085,0.022,0,1.372,-0.11,0.014],[0,1.425,-0.085,0.022,0,1.437,-0.11,0.014],[0,1.49,-0.085,0.022,0,1.502,-0.11,0.014],[0,1.555,-0.085,0.022,0,1.567,-0.11,0.014],[0,1.62,-0.085,0.022,0,1.632,-0.11,0.014],[0,1.685,-0.085,0.022,0,1.697,-0.11,0.014],[0,1.68,0.08,0.022,0,1.34,0.09,0.014],[0,1.22,-0.02,0.05,0,1.42,-0.01,0.075],[0,1.42,-0.01,0.075,0,1.64,-0.01,0.09],[0,1.95,0.04,0.058,0,2.06,0.055,0.082],[0,2.06,0.055,0.082,0,2.2,0.03,0.05],[0,2.2,0.03,0.05,0,2.29,0.0,0.018]];
function bones(list: number[][]): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], up = new THREE.Vector3(0, 1, 0), base = new THREE.Color(GREY), light = new THREE.Vector3(0.4, 0.7, 0.6).normalize();
  const add = (geo: THREE.BufferGeometry) => {
    const g = geo.toNonIndexed(), p = g.getAttribute("position"), n = g.getAttribute("normal");
    for (let i = 0; i < p.count; i++) {
      const k = 0.35 + 0.9 * Math.max(0, n.getX(i) * light.x + n.getY(i) * light.y + n.getZ(i) * light.z);
      pos.push(p.getX(i), p.getY(i), p.getZ(i)); col.push(base.r * k, base.g * k, base.b * k);
    }
    g.dispose(); geo.dispose();
  };
  for (const [x0, y0, z0, r0, x1, y1, z1, r1] of list) {
    const d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0), len = d.length();
    add(new THREE.CylinderGeometry(r1, r0, len, 7, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
    add(new THREE.SphereGeometry(r0, 7, 5).translate(x0, y0, z0)); add(new THREE.SphereGeometry(r1, 7, 5).translate(x1, y1, z1));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return out;
}
function figure(): THREE.Group {
  const g = new THREE.Group(); g.add(new THREE.Mesh(bones(BONES), new THREE.MeshBasicMaterial({ vertexColors: true })));
  return g;
}
const ARM: number[][] = [[0,0,-0.5,0.035,0,0,-0.1,0.02],[0,0,-0.1,0.03,0,0,0.25,0.016],[0,0,0.25,0.028,-0.07,0.02,0.5,0.004],[0,0,0.25,0.02,-0.02,0.03,0.55,0.004],[0,0,0.25,0.02,0.03,0.02,0.53,0.004],[0,0,0.25,0.02,0.07,-0.02,0.46,0.004]];
function scratch(snd: Sound | null, x: number, z: number, n = 5) {
  if (!snd || snd.ctx.state !== "running") return;
  const c = snd.ctx;
  for (let i = 0; i < n; i++) {
    const t = c.currentTime + i * (0.2 + Math.random() * 0.25), s = c.createBufferSource(); s.buffer = snd.noise; s.playbackRate.value = 1.4;
    const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 2400 + Math.random() * 1800; f.Q.value = 2.5;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    const p = snd.panner(); p.positionX.value = x; p.positionY.value = 1.2; p.positionZ.value = z;
    s.connect(f); f.connect(g); g.connect(p); p.connect(snd.dry); s.start(t, Math.random() * 4, 0.2);
    setTimeout(() => { try { p.disconnect(); } catch { } }, 4000);
  }
}

export class Duller {
  group = figure(); x: number; z: number; yaw = 0; done = false; private sink = -1;
  constructor(x: number, z: number) { this.x = x; this.z = z; this.group.position.set(x, 0, z); }
  lurk(x: number, z: number, yaw: number) { this.x = x; this.z = z; this.yaw = yaw; this.sink = -1; this.group.position.set(x, 0, z); this.group.rotation.set(0, yaw, 0); }
  update(c: DullerCtx) {
    const dx = c.px - this.x, dz = c.pz - this.z, d = Math.hypot(dx, dz);
    if (this.sink < 0) {
      this.yaw = Math.atan2(dx, dz);
      if (d < (c.hasAlmond ? 18 : 9) && c.los(this.x, this.z, c.px, c.pz)) { this.sink = 0; scratch(c.sound, this.x, this.z, 3); }
    } else {
      this.sink += c.dt;
      if (this.sink > 1.4) this.done = true;
    }
    const k = Math.max(0, this.sink);
    this.group.position.set(this.x + (k ? (Math.random() - 0.5) * 0.04 : 0), -1.3 * k * k, this.z);
    this.group.rotation.y = this.yaw;
  }
  dispose() { this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
}

export class WallReach {
  group = new THREE.Group(); private arm: THREE.Mesh; private t = 0; private cool = 90; private wallT = 0; private active: { x: number; z: number; nx: number; nz: number } | null = null;
  constructor() {
    this.arm = new THREE.Mesh(bones(ARM), new THREE.MeshBasicMaterial({ vertexColors: true })); this.arm.visible = false; this.group.add(this.arm);
  }
  update(c: DullerCtx, dullers: Iterable<Duller>, solid: (x: number, z: number) => boolean) {
    this.cool -= c.dt;
    if (this.active) {
      this.t += c.dt;
      const a = this.active, away = Math.hypot(c.px - a.x, c.pz - a.z) > 1.5;
      const e = Math.min(1, this.t / 2), len = 0.1 + e * 0.8;
      this.arm.visible = this.t > 0.6; this.arm.scale.z = len;
      this.arm.position.set(a.x + a.nx * (len / 2 - 0.12), 1.15, a.z + a.nz * (len / 2 - 0.12)); this.arm.lookAt(a.x + a.nx * 5, 1.15, a.z + a.nz * 5);
      if (away) { this.active = null; this.arm.visible = false; this.cool = 120; c.say("The scratching stops. Something on the other side of the wall draws its arm back.", 5); }
      else if (this.t >= 2) { const what = c.steal(); this.active = null; this.arm.visible = false; this.cool = 150; c.say(what ? `A long grey hand closes through the wall and takes your ${what}. Then it is gone.` : "A hand brushes your sleeve through the wall and lets go.", 6); }
      return;
    }
    const w = c.wallNear(c.px, c.pz);
    this.wallT = w && !c.moving ? this.wallT + c.dt : 0;
    if (w && this.wallT > 4 && this.cool <= 0 && !c.hasAlmond && c.otherItems > 0) {
      const bx = w.x - w.nx * 0.5, bz = w.z - w.nz * 0.5;
      if (solid(bx, bz)) return;
      const owner = [...dullers].find((d) => Math.hypot(d.x - c.px, d.z - c.pz) < 16 && !c.los(d.x, d.z, c.px, c.pz));
      if (!owner) return;
      owner.lurk(bx, bz, Math.atan2(w.nx, w.nz));
      this.active = w; this.t = 0; scratch(c.sound, w.x - w.nx * 0.3, w.z - w.nz * 0.3, 9);
      c.say("Scratching inside the wall, right behind you. Step away from it.", 4);
    }
  }
  dispose() { this.arm.geometry.dispose(); (this.arm.material as THREE.Material).dispose(); }
}
