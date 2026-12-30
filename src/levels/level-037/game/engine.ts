import { HeadMotion } from "../../../shared/player/head";
import { tune } from "../../../shared/system/quality";
import { bakeSpots } from "./spots";
import * as THREE from "three";
import { bag, hudItems } from "../../../shared/player/inventory";
import { loadCharge, keepCharge } from "../../../shared/player/inventory";
import { stepStamina, stepEye, takeJump, CROUCH_EYE, CROUCH_SPEED } from "../../../shared/player/move";
import { applyZoom, resetZoom } from "../../../shared/player/zoom";
import { NoClip } from "./fly";
import { Droplets } from "./droplets";
import { Foam } from "./foam";
import { trackCamera } from "../../../shared/system/dev-camera";
import { ExitSense } from "../../../shared/system/exit-sense";
import { breathe, warmUp, type Report } from "../../../shared/system/load-step";
import { isLow } from "../../../shared/system/quality";
import info from "../info";
import { BAND, CELL, CLIMB, EYE, PR, SWIM_DEPTH, clamp, type V3 } from "./core";
import { Gen, HALL } from "./gen";
import { buildPiece, disposePiece, defOf, type Piece } from "./build";
import { makeCommon } from "./material";
import { Water } from "./water";
import { Sound } from "./audio";
import { Kit, type Seg } from "./kit";
import { ROOMS } from "./rooms";
import hall from "./hall";
import { doorPos } from "./room";

export interface HudState { stamina: number; sanity: number; torch: number; breath: number; under: boolean; msg: string; prompt: string; items: { id: string; name: string; n: number }[]; dev: boolean; devLines: string; fade: number }
export interface Callbacks { onHud(h: HudState): void; onLock(l: boolean): void; onExit(to: number): void }

const R = 2, DROPS = 3600;
const EYE_SWIM = 1.45;

export class Engine {
  private head = new HeadMotion();
  private untune: () => void = () => {};
  devMode = false; private crouched = false;
  gen: Gen;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera: THREE.PerspectiveCamera;
  private common = makeCommon(); private water: Water;
  private rt: THREE.WebGLRenderTarget | null = null;
  private copyScene = new THREE.Scene(); private copyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private copyMat: THREE.ShaderMaterial;
  pieces = new Map<string, Piece>();
  private job: { key: string; it: Generator<void, Piece> } | null = null;
  private raf = 0; private disposed = false; private last = performance.now(); private t = 0;
  private keys = new Set<string>(); private paused = true; private ignoreMouse = 0;
  manual = false;
  px = 0; py = -0.35; pz = 0; yaw = 0; pitch = 0;
  private vx = 0; private vz = 0; private vy = 0; private eyeH = EYE; private camY = EYE - 0.35;
  private swimming = false; private under = false; private breath = 1; private warned = 0; private lastAir: V3 = [0, 0, 0];
  private stamina = 1; private tired = false; private sanity = 1; private torch = loadCharge(); private torchOn = false;
  private stride = 0; private bob = 0; private rippleT = 0;
  private items = bag();
  private msg = ""; private msgT = 0; private prompt = ""; private hudT = 0;
  private fade = 1; private leaving: number | null = null; private leaveT = 0;
  private exitSense = new ExitSense(info.nearExit.any);
  private sound = new Sound();
  private noclip = new NoClip();
  private lens = new Droplets(); private foam = new Foam(); private wakeT = 0; private wasUnder = false;
  private drops: { p: Float32Array; v: Float32Array; life: Float32Array; next: number }; private dropGeo = new THREE.BufferGeometry(); private dropMat: THREE.ShaderMaterial; private dripT = 0;
  private devSel = 0; private here = "";

  constructor(private host: HTMLElement, public seed: number, private cb: Callbacks) {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight), low = isLow();
    this.gen = new Gen(seed, hall);
    this.renderer = new THREE.WebGLRenderer({ antialias: !low, powerPreference: "high-performance" });
    this.untune = tune(this.renderer);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h); this.renderer.setClearColor(0x0b1716);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    host.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(74, w / h, 0.07, 160); this.camera.rotation.order = "YXZ";
    this.water = new Water(this.common); this.water.high = !low;
    this.water.uniforms.uHigh.value = low ? 0 : 1;
    this.copyMat = new THREE.ShaderMaterial({
      uniforms: { tC: { value: null }, tD: { value: null } }, depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true,
      vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy,0.0,1.0); }",
      fragmentShader: "uniform sampler2D tC, tD; varying vec2 v; void main(){ gl_FragColor = texture2D(tC, v); gl_FragDepth = texture2D(tD, v).x; }",
    });
    this.copyScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.copyMat));
    this.makeTargets();
    this.drops = { p: new Float32Array(DROPS * 3).fill(-99), v: new Float32Array(DROPS * 3), life: new Float32Array(DROPS), next: 0 };
    this.dropGeo.setAttribute("position", new THREE.BufferAttribute(this.drops.p, 3));
    this.dropMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: "void main(){ vec4 m = viewMatrix*vec4(position,1.0); gl_PointSize = clamp(52.0/-m.z, 1.5, 11.0); gl_Position = projectionMatrix*m; }",
      fragmentShader: "void main(){ vec2 d = (gl_PointCoord-0.5)*vec2(2.4,1.0); float a = 1.0-smoothstep(0.25,0.5,length(d)); gl_FragColor = vec4(0.82,0.93,0.91,a*0.7); }",
    });
    const pts = new THREE.Points(this.dropGeo, this.dropMat); pts.frustumCulled = false; pts.layers.set(1); this.scene.add(pts);
    resetZoom();
    this.foam.clear();
    trackCamera(this.camera);
    this.spawn();
    this.bind();
    (window as unknown as { __l37?: Engine }).__l37 = this;
  }

  private spawn() {
    const n = this.gen.node(0, 0), doors = this.gen.doors(n), def = defOf(this.gen, n);
    if (doors.length) {
      const p = doorPos({ hw: def.w / 2, hd: def.d / 2 }, doors[0]);
      this.px = n.cx + p.x + p.ix * 1.3; this.pz = n.cz + p.z + p.iz * 1.3; this.yaw = Math.atan2(-p.ix, -p.iz);
    } else { this.px = n.cx; this.pz = n.cz; }
    this.py = -0.35; this.camY = this.py + EYE; this.lastAir = [this.px, this.py, this.pz];
  }
  private makeTargets() {
    this.rt?.dispose(); this.rt = null;
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.water.uniforms.uRes.value.copy(s);
    if (!this.water.high) return;
    this.rt = new THREE.WebGLRenderTarget(s.x, s.y, { samples: 4, depthTexture: new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType) });
    this.water.reflRT.setSize(Math.max(2, s.x >> 2), Math.max(2, s.y >> 2));
    this.water.uniforms.tScene.value = this.rt.texture; this.water.uniforms.tDepth.value = this.rt.depthTexture;
    this.copyMat.uniforms.tC.value = this.rt.texture; this.copyMat.uniforms.tD.value = this.rt.depthTexture;
  }

  async load(report: Report) {
    const want = this.wanted(R);
    for (let n = 0; n < want.length; n++) {
      while (!this.pieces.has(want[n])) { this.stream(40); report((n / want.length) * 0.95); await breathe(); if (this.disposed) return; }
    }
    await warmUp(this.renderer, this.scene, this.camera);
    if (this.disposed) return;
    report(1); this.cb.onHud(this.hud()); this.loop();
  }

  private wanted(r = R): string[] {
    const ci = Math.floor(this.px / CELL), cj = Math.floor(this.pz / CELL), out = new Map<string, number>();
    const add = (k: string, i: number, j: number) => { const d = Math.hypot((i + 0.5) * CELL - this.px, (j + 0.5) * CELL - this.pz); if (!out.has(k) || d < out.get(k)!) out.set(k, d); };
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
      const n = this.gen.node(i, j);
      add(`r:${n.i}:${n.j}`, i, j);
      if (this.gen.open(i, j, 0)) add(`e:${i}:${j}:0`, i + 0.5, j);
      if (this.gen.open(i, j, 1)) add(`e:${i}:${j}:1`, i, j + 0.5);
      if (this.gen.open(i - 1, j, 0)) add(`e:${i - 1}:${j}:0`, i - 0.5, j);
      if (this.gen.open(i, j - 1, 1)) add(`e:${i}:${j - 1}:1`, i, j - 0.5);
    }
    return [...out].sort((a, b) => a[1] - b[1]).map((e) => e[0]);
  }
  stream(ms: number) {
    const t0 = performance.now();
    do {
      if (!this.job) {
        const next = this.wanted().find((k) => !this.pieces.has(k));
        if (!next) return false;
        this.job = { key: next, it: buildPiece(this.gen, next, this.common, this.water) };
      }
      const s = this.job.it.next();
      if (s.done) { this.pieces.set(this.job.key, s.value); this.scene.add(s.value.group); this.job = null; }
    } while (performance.now() - t0 < ms);
    return true;
  }
  private prune() {
    const keep = new Set(this.wanted(R + 1));
    for (const [k, p] of this.pieces) if (!keep.has(k)) { disposePiece(p); this.pieces.delete(k); }
  }

  private near(x: number, z: number, m = 2.5) { const out: Piece[] = []; for (const p of this.pieces.values()) if (x > p.x0 - m && x < p.x1 + m && z > p.z0 - m && z < p.z1 + m) out.push(p); return out; }
  floorAt(x: number, z: number, limit: number) { let y = -1e9; for (const p of this.near(x, z, 0.1)) y = Math.max(y, p.kit.floorUnder(x, z, limit)); return y; }
  waterAt(x: number, z: number, feet = this.py): number | null { let y: number | null = null; for (const p of this.near(x, z, 0.1)) { const w = p.kit.waterAt(x, z, feet); if (w !== null && (y === null || w > y)) y = w; } return y; }
  ceilAt(x: number, z: number, above: number) {
    let y = 1e9;
    for (const p of this.near(x, z, 0.1)) for (const c of p.kit.ceils) if (Kit.inPatch(c, x, z)) { const v = typeof c.y === "number" ? c.y : c.y(x, z); if (v > above && v < y) y = v; }
    return y;
  }
  private walls(x: number, z: number, lo: number, hi: number, r: number): Seg[] {
    const out: Seg[] = [];
    for (const p of this.near(x, z, r)) for (const s of p.kit.segs) if (s.y0 < hi && s.y1 > lo && Math.min(s.ax, s.bx) < x + r && Math.max(s.ax, s.bx) > x - r && Math.min(s.az, s.bz) < z + r && Math.max(s.az, s.bz) > z - r) out.push(s);
    return out;
  }
  private resolve(x: number, z: number, lo: number, hi: number): [number, number] {
    const segs = this.walls(x, z, lo, hi, 1.2), pieces = this.near(x, z, 1);
    for (let it = 0; it < 4; it++) {
      let moved = false;
      for (const s of segs) {
        const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
        if (l2 < 1e-8) continue;
        const k = clamp(((x - s.ax) * dx + (z - s.az) * dz) / l2, 0, 1), qx = s.ax + dx * k, qz = s.az + dz * k, d = Math.hypot(x - qx, z - qz);
        if (d < PR - 1e-4 && d > 1e-6) { x = qx + ((x - qx) / d) * PR; z = qz + ((z - qz) / d) * PR; moved = true; }
      }
      for (const p of pieces) for (const c of p.kit.circles) {
        if (!(c.y0 < hi && c.y1 > lo)) continue;
        const d = Math.hypot(x - c.x, z - c.z);
        if (d < c.r + PR && d > 1e-6) { x = c.x + ((x - c.x) / d) * (c.r + PR); z = c.z + ((z - c.z) / d) * (c.r + PR); moved = true; }
      }
      if (!moved) break;
    }
    return [x, z];
  }

  private move(dt: number) {
    const k = this.keys, f = (k.has("KeyW") ? 1 : 0) - (k.has("KeyS") ? 1 : 0), s = (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0);
    const moving = f !== 0 || s !== 0;
    if (this.noclip.on) { this.noclip.step(this, k, dt); this.camY = this.py + EYE; return; }
    let wl = this.waterAt(this.px, this.pz);
    let floor = this.floorAt(this.px, this.pz, this.py + CLIMB);
    if (floor < -1e8) floor = this.py;
    const depth = wl === null ? 0 : wl - floor;
    const wade = wl === null ? 0 : Math.max(0, wl - this.py);
    this.swimming = depth > SWIM_DEPTH && this.py < (wl ?? 0) - 0.6;
    const low = this.crouched && this.ceilAt(this.px, this.pz, this.py + 0.6) < this.py + 1.75;
    const crouch = !this.swimming && (k.has("KeyC") || low); this.crouched = crouch;
    const st = stepStamina(this.stamina, this.tired, !crouch && (k.has("ShiftLeft") || k.has("ShiftRight")), moving, dt);
    this.stamina = st.stamina; this.tired = st.tired;
    let speed = this.swimming ? (st.run ? 3.6 : 2.3) * (this.tired ? 0.72 : 1) : crouch ? CROUCH_SPEED : st.run ? 4.6 : 2.7;
    if (!this.swimming && wade > 0.6) speed *= 0.66;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let wx = -sin * f + cos * s, wz = -cos * f - sin * s;
    const l = Math.hypot(wx, wz); if (l > 0) { wx *= speed / l; wz *= speed / l; }
    const acc = Math.min(1, dt * (this.swimming ? 3.5 : 10));
    this.vx += (wx - this.vx) * acc; this.vz += (wz - this.vz) * acc;

    const head = () => (this.swimming ? EYE_SWIM + 0.1 : crouch ? 1.2 : 1.7);
    const dist = Math.hypot(this.vx, this.vz) * dt, steps = Math.max(1, Math.ceil(dist / 0.1));
    for (let i = 0; i < steps; i++) {
      const stepTo = this.swimming && wl !== null ? Math.max(this.py, wl) + CLIMB : this.py + CLIMB;
      const [nx, nz] = this.resolve(this.px + (this.vx * dt) / steps, this.pz + (this.vz * dt) / steps, stepTo + 0.01, this.py + head());
      const nf = this.floorAt(nx, nz, stepTo);
      if (nf < -1e8) break;
      const nc = this.ceilAt(nx, nz, Math.max(nf, this.py) + 0.3);
      if (nc < Math.max(nf, this.py) + head() - 0.02 && nc < this.ceilAt(this.px, this.pz, this.py + 0.3)) break;
      this.px = nx; this.pz = nz;
    }

    wl = this.waterAt(this.px, this.pz);
    floor = this.floorAt(this.px, this.pz, (this.swimming && wl !== null ? Math.max(this.py, wl) : this.py) + CLIMB);
    if (floor < -1e8) floor = this.py;
    const before = this.py;
    if (this.swimming && wl !== null) {
      const float = wl + 0.18 - EYE_SWIM;
      let want = this.under ? 0.12 : clamp((float - this.py) * 2.2, -1, 1);
      if (k.has("Space")) want = 1.6;
      if (k.has("KeyC")) want = -1.6;
      if (f !== 0 && !k.has("Space") && !k.has("KeyC") && Math.abs(this.pitch) > 0.35) want = Math.sin(this.pitch) * f * speed;
      if (this.breath <= 0) want = 1.4;
      this.vy += (want - this.vy) * Math.min(1, dt * 5);
      this.py = Math.min(this.py + this.vy * dt, Math.max(float, floor));
      this.py = Math.max(this.py, floor);
      const ceil = this.ceilAt(this.px, this.pz, this.py + 0.6);
      if (this.py + EYE_SWIM + 0.1 > ceil && ceil - EYE_SWIM - 0.1 > floor) this.py = Math.max(floor, Math.min(this.py, ceil - EYE_SWIM - 0.1));
    } else if (k.has("Space") && this.py <= floor + 0.05 && this.vy <= 0 && !crouch && takeJump()) {
      this.vy = 5.2; this.py = Math.max(this.py, floor) + this.vy * dt;
    } else if (floor >= this.py && this.vy <= 0) {
      this.py = Math.min(floor, this.py + dt * 2.6); this.vy = 0;
    } else {
      const inWater = wl !== null && this.py < wl;
      const top = this.ceilAt(this.px, this.pz, this.py + 0.6) - 1.85;
      if (this.vy > 0 && this.py > top) this.vy = 0;
      this.vy = inWater && this.vy <= 0 ? Math.max(-2, this.vy - 6 * dt) : this.vy - 17 * dt;
      this.py = Math.max(floor, this.py + this.vy * dt);
      if (wl !== null && before > wl && this.py <= wl && this.vy < -1.5) this.splash(this.px, this.pz, wl, Math.min(1, -this.vy / 7));
      if (this.py === floor) { if (this.vy < -3) this.sound.step(wl === null ? 0 : Math.max(0, wl - floor), false); this.vy = 0; }
    }

    const sp = Math.hypot(this.vx, this.vz);
    this.rippleT -= dt;
    if (wl !== null && this.py < wl && this.py + 1.9 > wl && sp > 0.4 && this.rippleT <= 0) {
      this.rippleT = st.run ? 0.14 : 0.3;
      this.water.ripple(this.px, this.pz, this.t, st.run ? 0.11 : 0.06, this.walls(this.px, this.pz, wl - 0.05, wl + 0.05, 2.2));
    }
    this.stride += sp * dt;
    if (moving && this.stride > (this.swimming ? 1.9 : st.run ? 1.7 : 1.25)) {
      this.stride = 0;
      const grounded = !this.swimming && this.py <= floor + 0.08;
      if (grounded) this.sound.step(wade, st.run); else if (this.swimming || (wl !== null && this.py < wl && wl - floor > SWIM_DEPTH)) this.sound.stroke();
      if (grounded && wade > 0.03 && wade < 0.7 && wl !== null) this.spray(this.px, wl, this.pz, st.run ? 10 : 3, st.run ? 1.6 : 0.8);
    }
    this.bob += sp * dt * 3.6;

    this.eyeH = this.swimming ? stepEye(this.eyeH, EYE_SWIM, dt * 0.5) : stepEye(this.eyeH, crouch ? CROUCH_EYE : EYE, dt);
    let eye = this.py + this.eyeH;
    const ceil = this.ceilAt(this.px, this.pz, this.py + 0.6);
    eye = Math.min(eye, ceil - 0.1);
    this.camY += (eye - this.camY) * Math.min(1, dt * 16);
    if (wl !== null && Math.abs(this.camY - wl) < BAND) this.camY = eye >= wl - 0.05 ? wl + BAND : wl - BAND;

    const was = this.under;
    this.under = wl !== null && this.camY < wl && this.floorAt(this.px, this.pz, wl) < wl;
    if (this.under) {
      this.breath -= dt / 28;
      if (this.breath < 0.5 && this.warned < 1) { this.warned = 1; this.say("Half your breath is gone."); }
      if (this.breath < 0.18 && this.warned < 2) { this.warned = 2; this.say("Your lungs burn. Get to air."); }
      if (this.breath <= -0.25) { this.px = this.lastAir[0]; this.py = this.lastAir[1]; this.pz = this.lastAir[2]; this.camY = this.py + this.eyeH; this.breath = 0.4; this.sanity = Math.max(0, this.sanity - 0.15); this.say("You black out for a moment and surface where you dived."); this.fade = 1; }
    } else {
      if (was && this.breath < 0.6) this.sound.gasp();
      this.breath = Math.min(1, this.breath + dt * 0.6); if (this.breath > 0.8) this.warned = 0;
      this.lastAir = [this.px, this.py, this.pz];
    }
    const wet = wl !== null && this.py < wl - 0.05;
    this.sanity = clamp(this.sanity + dt * (wet ? 0.012 : -0.0012), 0, 1);
  }

  private say(m: string) { this.msg = m; this.msgT = 4; }
  private emitDrop(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number) {
    const d = this.drops, i = d.next; d.next = (i + 1) % DROPS;
    d.p.set([x, y, z], i * 3); d.v.set([vx, vy, vz], i * 3); d.life[i] = life;
  }
  private spray(x: number, y: number, z: number, n: number, v: number) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = Math.random() * v * 0.7; this.emitDrop(x + Math.cos(a) * 0.2, y + 0.02, z + Math.sin(a) * 0.2, Math.cos(a) * r, 0.6 + Math.random() * v, Math.sin(a) * r, 0.9); } }
  private splash(x: number, z: number, y: number, k: number) {
    this.foam.add(x, z, 0.6 + k, 0.7 + k * 0.5, 3, 2 + k * 2);
    this.spray(x, y, z, Math.round(20 + k * 90), 1 + k * 2.4);
    this.water.ripple(x, z, this.t, 0.1 + k * 0.12, this.walls(x, z, y - 0.05, y + 0.05, 2.2));
    this.sound.splash(k);
  }
  private surfaceFx(dt: number) {
    const w = this.waterAt(this.px, this.pz), v = Math.hypot(this.vx, this.vz);
    this.wakeT -= dt;
    if (w !== null && this.swimming && Math.abs(this.camY - w) < 0.7 && v > 0.4 && this.wakeT <= 0) {
      this.wakeT = 0.12;
      this.foam.add(this.px, this.pz, 0.45 + v * 0.1, 0.3 + v * 0.1, 2.2 + v * 0.4, 1.8);
      if (v > 2.6) this.spray(this.px, w, this.pz, 3, 0.9);
    }
    if (w !== null && this.under !== this.wasUnder) {
      this.foam.add(this.px, this.pz, 1, 0.8, 3, 2.2);
      if (!this.under) { this.lens.amount = 1; this.spray(this.px, w, this.pz, 12, 1.2); this.sound.splash(0.15); }
    }
    this.wasUnder = this.under;
    for (const p of this.near(this.px, this.pz, 1)) for (const f of p.kit.falls) {
      const ax = f.a[0] + p.kit.ox, az = f.a[1] + p.kit.oz, ex = f.b[0] - f.a[0], ez = f.b[1] - f.a[1];
      const t = clamp(((this.px - ax) * ex + (this.pz - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
      if (Math.hypot(this.px - ax - ex * t, this.pz - az - ez * t) < 0.35) this.lens.amount = 1;
    }
    this.lens.amount = Math.max(0, this.lens.amount - dt / 4.5);
    this.foam.step(dt);
  }
  private ambient(dt: number) {
    let fallNear = 0;
    this.dripT -= dt;
    const drip = this.dripT <= 0; if (drip) this.dripT = 0.5 + Math.random() * 1.4;
    for (const p of this.near(this.px, this.pz, 18)) {
      if (drip && p.kit.drips.length && Math.random() < 0.6) { const d = p.kit.drips[Math.floor(Math.random() * p.kit.drips.length)]; this.emitDrop(d[0], d[1], d[2], 0, -0.1, 0, 4); }
      for (const f of p.kit.falls) {
        const ax = f.a[0] + p.kit.ox, az = f.a[1] + p.kit.oz, bx = f.b[0] + p.kit.ox, bz = f.b[1] + p.kit.oz;
        const d = Math.hypot((ax + bx) / 2 - this.px, (az + bz) / 2 - this.pz);
        fallNear = Math.max(fallNear, 1 - d / 14);
        const len = Math.hypot(bx - ax, bz - az), count = Math.min(8, Math.ceil(len * (f.top - f.bot + 0.4) * 4 * dt));
        for (let i = 0; i < count; i++) { const u = Math.random(); this.emitDrop(ax + (bx - ax) * u, f.top - Math.random() * 0.3, az + (bz - az) * u, 0, -0.6 - Math.random() * 2, 0, 1.6); }
        for (let i = 0; i < 4; i++) { const u = Math.random(); this.emitDrop(ax + (bx - ax) * u, f.bot + 0.03, az + (bz - az) * u + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.7, 0.4 + Math.random() * 0.7, (Math.random() - 0.5) * 0.7, 0.45); }
        if (Math.random() < dt * 14) { const u = Math.random(); this.water.ripple(ax + (bx - ax) * u, az + (bz - az) * u, this.t, 0.04); }
      }
    }
    const d = this.drops;
    for (let i = 0; i < DROPS; i++) {
      if (d.life[i] <= 0) continue;
      d.life[i] -= dt; d.v[i * 3 + 1] -= 9 * dt;
      for (let a = 0; a < 3; a++) d.p[i * 3 + a] += d.v[i * 3 + a] * dt;
      if (d.v[i * 3 + 1] < 0) {
        const x = d.p[i * 3], y = d.p[i * 3 + 1], z = d.p[i * 3 + 2], w = y < 1.2 ? this.waterAt(x, z) : null;
        if (w !== null && y < w) { if (d.life[i] > 1.5 && Math.hypot(x - this.px, z - this.pz) < 25) { this.water.ripple(x, z, this.t, 0.045); this.sound.drip(Math.hypot(x - this.px, z - this.pz), 0); } d.life[i] = 0; }
        if (y < -3) d.life[i] = 0;
      }
      if (d.life[i] <= 0) d.p[i * 3 + 1] = -99;
    }
    this.dropGeo.attributes.position.needsUpdate = true;
    return Math.max(0, fallNear);
  }

  private interact(dt: number) {
    this.hintT -= dt;
    if (this.hintT <= 0 && this.msgT <= 0) { this.hintT = 70 + Math.random() * 60; this.say(info.hints[Math.floor(Math.random() * info.hints.length)]); }
    this.prompt = "";
    if (this.leaving === null) for (const p of this.near(this.px, this.pz, 1)) {
      const e = p.kit.exit;
      if (e && Math.hypot(e.x - this.px, e.z - this.pz) < e.r && (!e.under || (this.under && this.camY < -1.1))) {
        this.leaving = e.to; this.leaveT = 2.5;
        this.say(e.to === 130 ? "You sink into the bright water, and it does not end." : e.to === 43 ? "The tunnel closes round you in the dark." : "The corridor carries on, and is somewhere else.");
        this.msgT = 6;
      }
    }
    if (this.leaving !== null) { this.leaveT -= dt; this.fade = Math.max(this.fade, clamp(1 - this.leaveT / 2, 0, 1)); if (this.leaveT <= 0) { const to = this.leaving; this.leaving = -1; this.leaveT = 1e9; document.exitPointerLock?.(); this.cb.onExit(to); } }
    let best = 1e9;
    for (const e of this.gen.exits) best = Math.min(best, Math.hypot(e.x - this.px, e.z - this.pz));
    const line = this.exitSense.check(best, this.t, this.msgT > 0);
    if (line) this.say(line);
  }

  private update(dt: number) {
    this.move(dt);
    this.msgT -= dt;
    keepCharge(this.torch);
    if (this.torchOn) { this.torch = Math.max(0, this.torch - dt / 420); if (!this.torch) { this.torchOn = false; this.say("The torch is dead."); } }
    if (this.leaving === null) this.fade = Math.max(0, this.fade - dt * 1.2);
    this.interact(dt);
    const fall = this.ambient(dt);
    this.surfaceFx(dt);
    this.sound.update(dt, this.under, fall);
  }
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    if (this.manual) return;
    this.stream(5);
    if (!this.paused) { this.t += dt; this.update(dt); this.prune(); }
    else this.t += dt;
    this.render(dt);
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.1; this.cb.onHud(this.hud()); }
  };
  render(dt: number) {
    const cam = this.camera, u = this.common;
    cam.position.set(this.px, this.camY, this.pz); cam.rotation.set(this.pitch, this.yaw, 0);
    this.head.scale = this.swimming ? 0 : 1; this.head.apply(cam, false, 0);
    applyZoom(cam); cam.updateMatrixWorld();
    let mood = null as null | Piece;
    for (const p of this.near(this.px, this.pz, -0.01)) if (!mood || p.node) mood = p;
    if (mood) {
      const m = mood.kit.mood, k = this.manual ? 1 : Math.min(1, dt * 1.5);
      if (mood.node) { u.uFog.value.lerp(new THREE.Color().setRGB(...m.fog, THREE.LinearSRGBColorSpace), k); u.uDens.value += (m.dens - u.uDens.value) * k; }
      this.here = mood.node ? `${mood.name} v${mood.node.variant + 1}` : mood.name;
    }
    const w = this.waterAt(this.px, this.pz);
    this.under = w !== null && this.camY < w;
    u.uTime.value = this.t; u.uUnder.value = this.under ? 1 : 0; u.uTorch.value = this.torchOn ? 1 : 0;
    cam.getWorldDirection(u.uTorchDir.value);
    this.renderer.setClearColor(this.under ? u.uFog.value : 0x000000);
    bakeSpots(this.renderer, this.scene);
    if (this.rt) {
      const refl = w ?? 0;
      this.water.uniforms.uReflOn.value = 0;
      if (cam.position.y > refl) { cam.layers.set(0); this.water.reflect(this.renderer, this.scene, cam, refl); this.water.uniforms.uReflOn.value = 1; this.water.uniforms.uReflY.value = refl; }
      cam.layers.set(0); this.renderer.setRenderTarget(this.rt); this.renderer.clear(); this.renderer.render(this.scene, cam);
      this.renderer.setRenderTarget(null); this.renderer.clear(); this.renderer.autoClear = false;
      this.renderer.render(this.copyScene, this.copyCam);
      cam.layers.set(1); this.renderer.render(this.scene, cam);
      this.renderer.autoClear = true; cam.layers.set(0);
    } else { cam.layers.enableAll(); this.renderer.render(this.scene, cam); }
    this.lens.render(this.renderer, this.t, this.under);
  }
  private hud(): HudState {
    const type = this.devSel < ROOMS.length ? ROOMS[this.devSel].name : this.devSel === ROOMS.length ? hall.name : "Exit " + this.gen.exits[this.devSel - ROOMS.length - 1]?.dir;
    return {
      stamina: this.stamina, sanity: this.sanity, torch: this.torchOn ? this.torch : -1, breath: clamp(this.breath, 0, 1), under: this.under,
      msg: this.msgT > 0 ? this.msg : "", prompt: this.prompt, items: hudItems(this.items), dev: this.devMode, fade: this.fade,
      devLines: `[ ] pick room · G jump · 1-4 exits · H hall\nN noclip · B bottle · V swell\n> ${this.devSel + 1}/${ROOMS.length + 5} ${type}\nhere: ${this.here}\n${this.px.toFixed(1)}, ${this.py.toFixed(2)}, ${this.pz.toFixed(1)} · seed ${this.seed}`,
    };
  }

  find(type: number): [number, number] | null {
    const ci = Math.floor(this.px / CELL), cj = Math.floor(this.pz / CELL);
    for (let r = 0; r < 60; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      if (this.gen.node(ci + i, cj + j).type === type) return [ci + i, cj + j];
    }
    return null;
  }
  teleport(x: number, z: number, y = -0.35, yaw = this.yaw) {
    this.px = x; this.pz = z; this.py = y; this.yaw = yaw; this.pitch = 0; this.camY = y + EYE; this.vx = this.vz = this.vy = 0; this.lastAir = [x, y, z];
    this.job = null; this.prune();
  }
  goCell(i: number, j: number) {
    const n = this.gen.node(i, j), def = defOf(this.gen, n), d = this.gen.doors(n)[0];
    const p = d ? doorPos({ hw: def.w / 2, hd: def.d / 2 }, d) : { x: 0, z: 0, ix: 1, iz: 0 };
    this.teleport(n.cx + p.x + p.ix * 0.7, n.cz + p.z + p.iz * 0.7, -0.35, Math.atan2(-p.ix, -p.iz));
    let guard = 0; while (!this.pieces.has(`r:${n.i}:${n.j}`) && guard++ < 4000) this.stream(20);
  }
  private jump(sel: number) {
    let at: [number, number] | null = null;
    if (sel < ROOMS.length) at = this.find(sel);
    else if (sel === ROOMS.length) at = this.find(HALL);
    else { const e = this.gen.exits[sel - ROOMS.length - 1]; if (e) at = [e.i, e.j]; }
    if (at) this.goCell(at[0], at[1]); else this.say("None nearby.");
  }
  settle() { let n = 0; while (this.stream(100) && n++ < 2000); this.prune(); }

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.code === "Space") e.preventDefault();
    if (e.repeat) return;
    if (e.code === "Backquote") { this.devMode = !this.devMode; if (!this.devMode) this.noclip.on = false; return; }
    if (this.paused) return;
    if (e.code === "KeyF") { if (this.torch > 0) this.torchOn = !this.torchOn; }
    if (e.code === "Digit1" && !this.devMode && (this.items.almond ?? 0) > 0) { this.items.almond--; this.sanity = Math.min(1, this.sanity + 0.35); this.stamina = 1; this.sound.drink(); this.say("It tastes faintly of almonds."); }
    if (!this.devMode) {
      const id = ({ Digit2: "food", Digit3: "flash", Digit4: "battery", Digit5: "bandage", Digit6: "bottle" } as Record<string, string>)[e.code];
      if (id && (this.items[id] ?? 0) > 0) {
        if (id === "food") { this.items.food--; this.stamina = 1; this.tired = false; this.say("You eat a ration."); }
        else this.say("Nothing here needs it.");
      }
      return;
    }
    const n = ROOMS.length + 5;
    if (e.code === "BracketRight") this.devSel = (this.devSel + 1) % n;
    if (e.code === "BracketLeft") this.devSel = (this.devSel + n - 1) % n;
    if (e.code === "KeyG") this.jump(this.devSel);
    if (e.code === "KeyH") this.jump(ROOMS.length);
    if (e.code === "KeyN") this.noclip.on = !this.noclip.on;
    const d = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(e.code);
    if (d >= 0) this.jump(ROOMS.length + 1 + d);
  };
  private hintT = 45;
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onMouse = (e: MouseEvent) => {
    if (this.paused || this.ignoreMouse-- > 0) return;
    if (this.drag && !(e.buttons & 1)) return;
    this.yaw -= e.movementX * 0.0022; this.pitch = clamp(this.pitch - e.movementY * 0.0022, -1.5, 1.5);
  };
  private onPointer = () => {
    if (document.pointerLockElement) this.drag = false;
    this.paused = document.pointerLockElement !== this.renderer.domElement;
    this.ignoreMouse = 2; this.keys.clear(); this.cb.onLock(!this.paused);
    if (this.paused) void this.sound.ctx?.suspend(); else this.sound.resume();
  };
  private onResize = () => {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.renderer.setSize(w, h); this.water.quality(!isLow()); this.makeTargets();
  };
  private bind() {
    window.addEventListener("keydown", this.onKeyDown); window.addEventListener("keydown", this.onDragEsc); window.addEventListener("keyup", this.onKeyUp); window.addEventListener("resize", this.onResize);
    document.addEventListener("mousemove", this.onMouse); document.addEventListener("pointerlockchange", this.onPointer);
  }
  private drag = false;
  private startDrag() {
    if (this.disposed || document.pointerLockElement) return;
    this.drag = true; this.paused = false; this.keys.clear(); this.sound.resume(); this.cb.onLock(true);
  }
  lock() {
    this.sound.resume();
    try { void (this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined)?.catch(() => {}); } catch { }
    setTimeout(() => this.startDrag(), 350);
  }
  private onDragEsc = (e: KeyboardEvent) => {
    if (!this.drag || e.code !== "Escape") return;
    this.drag = false; this.paused = true; this.keys.clear(); this.cb.onLock(false); void this.sound.ctx?.suspend();
  };
  info() { return { pieces: this.pieces.size, geos: this.renderer.info.memory.geometries, tex: this.renderer.info.memory.textures, tris: this.renderer.info.render.triangles }; }
  dispose() {
    this.disposed = true; cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown); window.removeEventListener("keydown", this.onDragEsc); window.removeEventListener("keyup", this.onKeyUp); window.removeEventListener("resize", this.onResize);
    document.removeEventListener("mousemove", this.onMouse); document.removeEventListener("pointerlockchange", this.onPointer);
    this.lens.dispose(); this.foam.clear(); this.untune();
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    for (const p of this.pieces.values()) disposePiece(p);
    this.pieces.clear(); this.dropGeo.dispose(); this.dropMat.dispose(); this.copyMat.dispose();
    (this.copyScene.children[0] as THREE.Mesh).geometry.dispose();
    this.rt?.dispose(); this.water.dispose(); this.sound.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove();
    delete (window as unknown as { __l37?: Engine }).__l37;
  }
}
export type { Exit } from "./gen";
