// @ts-nocheck (came from the old trench build, hence the short untyped names)
// Level 7: The game loop: controls, interaction, The Thing, HUD.
import { WebGLRenderer as k_, PerspectiveCamera as zi, Vector3 as $, Quaternion as xi, Vector2 as De } from "three";
import { takenFrom as __taken } from "../../../shared/player/inventory";
import { loadCharge, keepCharge } from "../../../shared/player/inventory";
import { bag as __bag } from "../../../shared/player/inventory";
import { Dp, G3, dA } from "./world";
import { RA } from "./player";
import { Z3, go, ow } from "./scene";
import { Bu, Es, K_, Nn, O3, Oa, Pu, ia, si, za } from "./core";
import { __HAUNT, __WHISPERS, _x } from "./audio";

// lines that play as the player gets close to a way out
const Gd = {
  nearExit: {
    9: [
      {
        d: 130,
        lines: [
          "The water here is crossed by shapes that are too regular.",
          "Something made, a long way down, has been standing for a very long time.",
        ],
      },
      {
        d: 65,
        lines: [
          "Pipes. Massive, old, and rusted at the joints.",
          "Bones lie in the open, loose, and they are not all the same kind.",
        ],
      },
      {
        d: 28,
        lines: [
          "A ring of old pipes around a stone slab. A wooden door lies flat in the middle of it.",
          "The door is shut, and nobody here has closed it.",
        ],
      },
    ],
    8: [
      {
        d: 130,
        lines: [
          "The wall you have been following is very tall, and very old.",
          "It feels as if something under here is breathing out.",
        ],
      },
      {
        d: 65,
        lines: [
          "The dark has an edge. The mountain has a mouth.",
          "The rock is smoother here, as though water has been going in and out of it for a long time.",
        ],
      },
      {
        d: 28,
        lines: [
          "A tunnel into the rock. A pale light is at the far end, steady, and too clean for this place.",
          "The water in the cave is thinner and the cold does not follow you in.",
        ],
      },
    ],
  },
};

const k3 = 1.6;

let mo = 1;

typeof window < "u" &&
  window.addEventListener(
    "wheel",
    (r) => {
      !document.pointerLockElement ||
        !r.deltaY ||
        (mo = Math.min(k3, Math.max(1, mo - Math.sign(r.deltaY) * 0.1)));
    },
    { passive: !0 },
  );

function X3(r) {
  r.zoom !== mo &&
    ((r.zoom =
      Math.abs(mo - r.zoom) < 0.002 ? mo : r.zoom + (mo - r.zoom) * 0.2),
    r.updateProjectionMatrix());
}

const q3 = 25,
  W3 = 90,
  Y3 = 45;

class ox {
  constructor(t) {
    this.rings = t;
  }
  rings;
  level = 0;
  at = -1e9;
  talked = -1e9;
  check(t, n, a) {
    if ((a && (this.talked = n), t > this.rings[0].d * 1.8))
      return (this.level = 0), null;
    let o = 0;
    for (const f of this.rings) t <= f.d && o++;
    const c = o === this.rings.length ? Y3 : W3;
    if (o <= this.level || n - this.talked < q3 || n - this.at < c) return null;
    (this.level = o), (this.at = n);
    const u = this.rings[o - 1].lines;
    return u[Math.floor(Math.random() * u.length)];
  }
  reset() {
    this.level = 0;
  }
}

class j3 {
  constructor(t = 30) {
    this.gap = t;
  }
  gap;
  seen = new Map();
  ok(t, n) {
    const a = this.seen.get(t);
    return a !== void 0 && n - a < this.gap ? !1 : (this.seen.set(t, n), !0);
  }
}

const Hd = 6,
  xx = ["almond", "food", "flash", "battery", "bandage", "bottle"],
  lw = 6e3;

export class Engine {
  constructor(t, n, a, o = {}) {
    (this.container = t),
      (this.seed = n),
      (this.cb = a),
      (this.opts = o),
      (this.taken = __taken(n)),
      (this.lowDetail = !!o.low),
      (this.tw = 20 + (n % 997)),
      (this.world = dA(n, this.lowDetail)),
      (this.sim = new RA(this.world));
    const c = Math.max(1, t.clientWidth),
      u = Math.max(1, t.clientHeight);
    try {
      this.renderer = new k_({
        antialias: !1,
        powerPreference: "high-performance",
        preserveDrawingBuffer: !!o.debug,
      });
    } catch {
      this.renderer = new k_({
        antialias: !1,
        precision: "mediump",
        preserveDrawingBuffer: !!o.debug,
      });
    }
    this.renderer.setPixelRatio(this.ratio()),
      this.renderer.setSize(c, u),
      this.renderer.setClearColor(0),
      (this.renderer.domElement.style.cssText =
        "display:block;width:100%;height:100%;touch-action:none"),
      t.appendChild(this.renderer.domElement),
      (this.camera = new zi(74, c / u, 0.06, lw)),
      (this.th = {
        mode: "away",
        t: 35,
        a: 0,
        dist: 85,
        dy: 0,
        tell1: !1,
        tell2: !1,
        dazzle: 0,
        bites: 0,
        lastBite: -999,
        pos: new $(),
        heading: new $(0, 0, 1),
        surge: 0,
        hinted: !1,
      }),
      (this.sense = { 9: new ox(Gd.nearExit[9]), 8: new ox(Gd.nearExit[8]) }),
      this.bind(),
      (window.__l7 = this);
  }
  container;
  seed;
  cb;
  opts;
  devMode = !1;
  world;
  sim;
  scene3 = null;
  sound = null;
  renderer;
  camera;
  raf = 0;
  disposed = !1;
  last = performance.now();
  paused = !0;
  ready = !1;
  keys = new Set();
  ignoreMouse = 0;
  tw;
  tGame = 0;
  fps = 60;
  fpsAcc = 0;
  fpsN = 0;
  slowT = 0;
  slowAsked = !1;
  hudT = 0;
  items = __bag();
  taken;
  torchOn = !1;
  torch = loadCharge();
  sanity = 1;
  msg = "";
  msgT = 0;
  warn = "";
  warnT = 0;
  banner = "";
  bannerT = 0;
  prompt = "";
  seen = new Set();
  exposure = 1;
  drops = 0;
  under = 0;
  aRoom = 1;
  flash = 0;
  dark = 0;
  ending = !1;
  dead = !1;
  lowDetail;
  noRepeat = new j3(40);
  sense;
  touch = { fwd: 0, side: 0, up: 0, sprint: !1 };
  touchMode = !1;
  wakeT = 0;
  shoreT = 0;
  ladderT = 0;
  bubT = 0;
  warned = { b50: !1, b15: !1, c1: !1, c2: !1, ab: [!1, !1, !1, !1] };
  th;
  cult = [];
  alerted = !1;
  tmpV = new $();
  tmpQ = new xi();
  camFwd = new $(0, 0, -1);
  eyeP = new $();
  tmpV2 = new $();
  camUp = new $();
  noteSeen = new Set();
  ratio() {
    const t = Math.min(window.devicePixelRatio || 1, 1.5);
    return this.lowDetail ? Math.min(t, 1) * 0.7 : t;
  }
  async load(t) {
    if (
      ((this.scene3 = new ow(this.renderer, this.world, this.lowDetail)),
      await this.scene3.build((n) => t(n * 0.9)),
      await go(),
      !this.disposed)
    ) {
      for (const n of this.scene3.noteMeshes) n.visible = !0;
      this.world.items.forEach((n) => {
        if (this.taken.has(n.key)) {
          const a = this.scene3.itemMeshes.get(n.key);
          a && (a.visible = !1);
        }
      }),
        this.world.cultists.forEach((n) =>
          this.cult.push({ state: 0, x: n.x, z: n.z, cd: 0 }),
        ),
        this.onResize(),
        this.sim.eye(this.eyeP),
        this.updateCamera(0.016),
        this.scene3.settleProps(this.eyeP),
        t(0.93),
        this.scene3.U.uCam.value.copy(this.camera.position),
        await Z3(this.renderer, this.scene3.scene, this.camera);
      try {
        this.renderer.compile(this.scene3.post.scene, this.scene3.post.cam);
      } catch {}
      this.disposed ||
        ((this.ready = !0),
        t(1),
        this.cb.onHud(this.hud()),
        (this.last = performance.now()),
        this.opts.debug ? (this.paused = !1) : this.loop());
    }
  }
  bind() {
    const t = this.renderer.domElement;
    window.addEventListener("keydown", this.onKeyDown),
      window.addEventListener("keyup", this.onKeyUp),
      window.addEventListener("blur", this.onBlur),
      window.addEventListener("resize", this.onResize),
      document.addEventListener("pointerlockchange", this.onLockChange),
      document.addEventListener("mousemove", this.onMouse),
      document.addEventListener("visibilitychange", this.onBlur),
      t.addEventListener("mousedown", this.onClick),
      document.addEventListener("contextmenu", this.onContextMenu);
  }
  onKeyDown = (t) => {
    if (t.repeat) return;
    this.sound?.resume();
    const n = t.code;
    this.keys.add(n);
    if (n === "Backquote") {
      (this.devMode = !this.devMode), t.preventDefault();
      return;
    }
    if (this.paused || this.dead || this.ending) return;
    if (this.devMode && n === "KeyX" && this.scene3) {
      const o = this.scene3.U.uXray;
      (o.value = o.value > 0.5 ? 0 : 1),
        this.say("X-ray " + (o.value ? "on" : "off"), 2);
      return;
    }
    if (
      this.devMode &&
      /^(Digit[0-9]|Minus|Equal|BracketLeft|BracketRight)$/.test(n)
    ) {
      this.devGoto(n);
      return;
    }
    n === "KeyE" && this.interact(), n === "KeyF" && this.toggleTorch();
    const a = [
      "Digit1",
      "Digit2",
      "Digit3",
      "Digit4",
      "Digit5",
      "Digit6",
    ].indexOf(n);
    a >= 0 && !this.devMode && this.useItem(xx[a]),
      (n === "Space" || n.startsWith("Arrow")) && t.preventDefault();
  };
  onKeyUp = (t) => {
    this.keys.delete(t.code);
  };
  onBlur = () => {
    this.keys.clear(),
      (this.touch.fwd = this.touch.side = this.touch.up = 0),
      (this.touch.sprint = !1);
  };
  onResize = () => {
    const t = Math.max(1, this.container.clientWidth),
      n = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(this.ratio()),
      this.renderer.setSize(t, n),
      (this.camera.aspect = t / n),
      this.camera.updateProjectionMatrix();
    const a = new De();
    this.renderer.getDrawingBufferSize(a), this.scene3?.resize(a.x, a.y);
  };
  onContextMenu = (t) => t.preventDefault();
  onClick = () => {
    !this.paused &&
      !this.dead &&
      !this.ending &&
      !this.touchMode &&
      this.interact();
  };
  onLockChange = () => {
    const t = document.pointerLockElement === this.renderer.domElement;
    (this.paused = !t && !this.touchMode),
      (this.ignoreMouse = 4),
      this.keys.clear(),
      this.cb.onLock(t || this.touchMode);
  };
  onMouse = (t) => {
    if (
      this.paused ||
      document.pointerLockElement !== this.renderer.domElement
    )
      return;
    if (this.ignoreMouse > 0) {
      this.ignoreMouse--;
      return;
    }
    let n = t.movementX,
      a = t.movementY;
    !isFinite(n) ||
      !isFinite(a) ||
      Math.abs(n) > 180 ||
      Math.abs(a) > 180 ||
      ((n = Nn(n, -90, 90)),
      (a = Nn(a, -90, 90)),
      this.look(n * 0.0021, a * 0.0021));
  };
  look(t, n) {
    this.sim.mode === "enter" ||
      this.sim.mode === "climb" ||
      ((this.sim.yaw -= t),
      (this.sim.pitch = Nn(this.sim.pitch - n, -1.5, 1.5)));
  }
  setTouch(t) {
    Object.assign(this.touch, t);
  }
  pressKey(t) {
    t === "KeyE"
      ? this.interact()
      : t === "KeyF"
        ? this.toggleTorch()
        : t.startsWith("Digit") && this.useItem(xx[Number(t.slice(5)) - 1]);
  }
  lock() {
    const t = this.renderer.domElement;
    (this.sound ??= new _x()), this.sound.resume();
    const n = t.requestPointerLock;
    try {
      const a = n.call(t, { unadjustedMovement: !0 });
      a &&
        typeof a.catch == "function" &&
        a.catch(() => {
          try {
            Promise.resolve(t.requestPointerLock()).catch(() => {});
          } catch {
          }
        });
    } catch {
      try {
        t.requestPointerLock();
      } catch {
      }
    }
  }
  pause() {
    (this.paused = !0), (this.touchMode = !1), this.cb.onLock(!1);
  }
  setTorch(t) {
    this.torchOn = t && this.torch > 0.02;
  }
  setLow(t) {
    t !== this.lowDetail &&
      ((this.lowDetail = t),
      this.scene3?.setLow(t),
      (this.slowAsked = !1),
      (this.slowT = 0),
      this.onResize());
  }
  get low() {
    return this.lowDetail;
  }
  toggleTorch() {
    if (this.torch <= 0.02 && !this.torchOn) {
      this.say("The torch is dead. A battery pack (4) would bring it back.");
      return;
    }
    (this.torchOn = !this.torchOn), this.sound?.click();
  }
  say(t, n = 4.5) {
    (this.msg = t), (this.msgT = n);
  }
  loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const t = performance.now(),
      n = Math.min(0.05, (t - this.last) / 1e3);
    (this.last = t),
      (this.fpsAcc += n),
      this.fpsN++,
      this.fpsAcc > 0.5 &&
        ((this.fps = Math.round(this.fpsN / this.fpsAcc)),
        (this.fpsAcc = 0),
        (this.fpsN = 0)),
      this.paused ||
        (this.fps <= 19 && !this.slowAsked
          ? ((this.slowT += n),
            this.slowT > 5 && ((this.slowAsked = !0), this.cb.onSlow?.()))
          : this.fps > 19 && (this.slowT = 0)),
      this.frame(n);
  };
  frame(t) {
    !this.ready ||
      !this.scene3 ||
      ((this.tw += t),
      (this.scene3.U.uTime.value = this.tw),
      this.paused || this.update(t),
      this.updateCamera(t),
      this.updateUniforms(t),
      this.scene3.streamProps(this.camera.position, 3),
      this.scene3.updateParticles(t, this.tw),
      X3(this.camera),
      this.scene3.render(this.camera),
      (this.hudT -= t),
      this.hudT <= 0 && ((this.hudT = 0.1), this.cb.onHud(this.hud())));
  }
  kd(t) {
    return this.keys.has(t);
  }
  input() {
    const t = this.touch,
      n = (a) => this.kd(a);
    return {
      inp: {
        fwd: Nn(
          (n("KeyW") || n("ArrowUp") ? 1 : 0) -
            (n("KeyS") || n("ArrowDown") ? 1 : 0) +
            t.fwd,
          -1,
          1,
        ),
        side: Nn(
          (n("KeyD") || n("ArrowRight") ? 1 : 0) -
            (n("KeyA") || n("ArrowLeft") ? 1 : 0) +
            t.side,
          -1,
          1,
        ),
        up: Nn((n("Space") ? 1 : 0) - (n("KeyC") ? 1 : 0) + t.up, -1, 1),
        sprint: n("ShiftLeft") || n("ShiftRight") || t.sprint,
      },
      down: n("KeyC") || t.up < 0,
    };
  }
  update(t) {
    const n = this.sim,
      a = this.scene3;
    if (
      ((this.tGame += t),
      (this.msgT -= t),
      (this.warnT -= t),
      (this.bannerT -= t),
      !this.ending && !this.dead)
    ) {
      const { inp: p, down: m } = this.input();
      n.step(t, p, m, this.tw, a.room.boxes);
    }
    n.eye(this.eyeP);
    const o = this.eyeP,
      c = Oa(o.x, o.z, this.tw);
    for (const p of n.ev.splice(0))
      if (p.t === "splash")
        a.splashAt(p.x, p.z, p.p, this.tw),
          this.sound?.splash(p.p),
          (this.drops = 0);
      else if (p.t === "dive") {
        this.sound?.dive(), a.addStamp(p.x, p.z, 1.2, 0.8, 3, 2);
        for (let m = 0; m < 14; m++)
          a.emit(
            p.x + (Math.random() - 0.5) * 0.6,
            Oa(p.x, p.z, this.tw) - 0.3,
            p.z + (Math.random() - 0.5) * 0.6,
            0,
            0.5 + Math.random(),
            0,
            0.05 + Math.random() * 0.06,
            2 + Math.random() * 2,
            1,
          );
      } else if (p.t === "surface") {
        (this.drops = 1),
          this.sound?.surfacing(),
          a.addStamp(p.x, p.z, 1, 0.8, 3, 2.2);
        for (let m = 0; m < 12; m++)
          a.emit(
            p.x,
            c + 0.1,
            p.z,
            (Math.random() - 0.5) * 1.5,
            1 + Math.random() * 1.5,
            (Math.random() - 0.5) * 1.5,
            0.04 + Math.random() * 0.06,
            0.6 + Math.random() * 0.5,
            0,
          );
      } else
        p.t === "say"
          ? this.noRepeat.ok(p.s, this.tGame) && this.say(p.s, 6)
          : p.t === "enter"
            ? (this.say("The floor tilts away beneath you.", 3),
              this.sound?.thud())
            : p.t === "back"
              ? (this.say(
                  "You haul yourself over the sill. The room's gravity takes hold of you again.",
                  5,
                ),
                this.sound?.thud())
              : p.t === "thud" && this.sound?.thud();
    const u = n.mode === "ocean",
      f = u && Math.abs(o.y - c) < 0.7,
      h = n.speedNow;
    if (
      ((this.wakeT -= t),
      f &&
        this.wakeT <= 0 &&
        ((this.wakeT = 0.12),
        a.addStamp(
          o.x,
          o.z,
          0.6 + h * 0.1,
          0.16 + h * 0.04,
          2.2 + h * 0.4,
          2.2,
        ),
        h > 4.5))
    )
      for (let p = 0; p < 3; p++)
        a.emit(
          o.x + (Math.random() - 0.5),
          c + 0.1,
          o.z + (Math.random() - 0.5),
          (Math.random() - 0.5) * 2,
          1 + Math.random() * 1.5,
          (Math.random() - 0.5) * 2,
          0.05 + Math.random() * 0.07,
          0.6 + Math.random() * 0.4,
          0,
        );
    (this.bubT -= t),
      u &&
        o.y < c - 0.4 &&
        this.bubT <= 0 &&
        ((this.bubT = 0.9 + (Math.random() * 1.6) / (0.5 + h * 0.4)),
        a.emit(
          o.x + (Math.random() - 0.5) * 0.3,
          o.y + 0.1,
          o.z + (Math.random() - 0.5) * 0.3,
          0,
          0.6,
          0,
          0.04 + Math.random() * 0.05,
          4,
          1,
        )),
      (this.ladderT -= t),
      this.ladderT <= 0 &&
        n.ladderDown &&
        ((this.ladderT = 3), a.addStamp(za, ia, 0.6, 0.55, 3.6, 1.6)),
      (this.shoreT -= t),
      this.shoreT <= 0 && ((this.shoreT = 0.25), this.shoreSpray(o)),
      (this.drops = Math.max(0, this.drops - t / 4.5)),
      (this.flash = Math.max(0, this.flash - t * 2)),
      this.zones(o, c),
      this.survival(t, o, c),
      this.thingUpdate(t, o),
      this.cultistUpdate(t, o),
      this.interactPrompt(o),
      this.exits(o, t),
      keepCharge(this.torch),
      this.torchOn &&
        ((this.torch = Math.max(0, this.torch - t / 1100)),
        this.torch <= 0.01 &&
          ((this.torchOn = !1), this.say("The torch gives out."))),
      this.sanity < 1 && (this.sanity = Math.min(1, this.sanity + t * 0.004)),
      this.ending && (this.dark = Math.min(1, this.dark + t / 2.6)),
      this.audio(t, o, c);
  }
  shoreSpray(t) {
    const n = this.scene3;
    for (const a of this.world.islands) {
      if (Math.hypot(a.cx - t.x, a.cz - t.z) > a.r + 160) continue;
      const c = Math.floor(Math.random() * 16),
        u = (c / 16) * 6.283,
        f = a.shore[c] + 0.3,
        h = a.cx + Math.cos(u) * f,
        p = a.cz + Math.sin(u) * f,
        m = Oa(h, p, this.tw);
      if (m > 0.18 + 0.2 * Math.random()) {
        for (let v = 0; v < 5; v++)
          n.emit(
            h,
            m,
            p,
            Math.cos(u) * (-0.4 + Math.random() * 0.8),
            1.5 + Math.random() * 2,
            Math.sin(u) * (-0.4 + Math.random() * 0.8),
            0.07 + Math.random() * 0.09,
            0.7 + Math.random() * 0.7,
            0,
          );
        n.addStamp(h, p, 2.5, 0.7, 2.5, 1.4);
      }
    }
  }
  zones(t, n) {
    if (this.sim.mode !== "ocean" || t.y > n - 0.5) return;
    const a = Bu(-t.y);
    if (!this.seen.has(a)) {
      this.seen.add(a), (this.banner = K_[a]), (this.bannerT = 4.5);
      const o = [
        "",
        "The light has started to leave it. Your torch will matter from here. (F)",
        "No light reaches this far. Keep the torch pointing at the dark, and listen for the water to move.",
        "Below 550 metres. You can feel how little time you have here: two minutes.",
      ];
      o[a] && this.say(o[a], 8);
    }
  }
  survival(t, n, a) {
    const o = this.sim;
    if (o.mode === "ocean") {
      if (
        (o.breath < 0.5 &&
          !this.warned.b50 &&
          ((this.warned.b50 = !0), this.say("Half your breath is gone.")),
        o.breath < 0.15 &&
          !this.warned.b15 &&
          ((this.warned.b15 = !0), this.say("Your chest burns. Go up now.", 6)),
        o.breath > 0.6 && (this.warned.b50 = this.warned.b15 = !1),
        o.cold > 0.45 &&
          !this.warned.c1 &&
          ((this.warned.c1 = !0),
          this.say("Your hands are slow. The cold is winning, slowly.")),
        o.cold > 0.8 &&
          !this.warned.c2 &&
          ((this.warned.c2 = !0),
          this.say("The cold is in your bones. Get out of the water.", 6)),
        o.cold < 0.25 && (this.warned.c1 = this.warned.c2 = !1),
        o.cold >= 1)
      )
        return this.die("The cold finally stopped your heart.");
      const c = -n.y > 538 && n.y < a - 0.2;
      if (o.breath <= 0 && n.y < a - 0.2)
        return -n.y > 540
          ? this.leave(
              83,
              "Your breath is gone. The dark closes over you, and you let go. Level 83.",
            )
          : this.die("You ran out of breath.");
      const u = o.abyssLeft;
      if (
        ((this.warn = ""),
        (c || u < 119) &&
          (u < 119 &&
            (u < 90 && (this.warn = "The pressure is a hand on your chest."),
            u < 60 && (this.warn = "Your ears are bleeding. Go up."),
            u < 30 && (this.warn = "Your sight narrows. Go up. Go up."),
            u < 10 && (this.warn = "Your thoughts come apart."),
            (this.warnT = 1)),
          u <= 0))
      )
        return this.leave(
          83,
          "You can no longer hold on. The pressure takes your consciousness. Level 83.",
        );
    }
  }
  die(t) {
    this.dead ||
      this.ending ||
      ((this.dead = !0),
      this.say(t, 8),
      (this.ending = !0),
      setTimeout(() => {
        this.disposed || this.cb.onDeath(t);
      }, 2800));
  }
  leave(t, n) {
    this.ending ||
      this.dead ||
      ((this.ending = !0),
      this.say(n, 9),
      setTimeout(() => {
        this.disposed || this.cb.onExit(t);
      }, 3e3));
  }
  thingTurn(h, w, m) {
    const g = h.angleTo(w);
    if (g < 1e-4) return;
    if (g > 3.05) {
      const c = Math.cos(m),
        k = Math.sin(m),
        x = h.x,
        z = h.z;
      (h.x = x * c - z * k), (h.z = x * k + z * c), h.normalize();
      return;
    }
    const a = Math.min(m, g),
      p = w.clone().addScaledVector(h, -h.dot(w)).normalize();
    h.multiplyScalar(Math.cos(a)).addScaledVector(p, Math.sin(a)).normalize();
  }
  thingClear(q, r) {
    const W = this.world;
    W.resolve(q, r);
    let y = W.height(q.x, q.z);
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      y = Math.max(y, W.height(q.x + x * r, q.z + z * r));
    q.y < y + r && (q.y = y + r);
  }
  thingPose(t, n) {
    const a = this.th,
      r = this.scene3.thing.rig,
      h = r.head,
      v = this.tmpV,
      T = r.trail;
    r.w += t * (a.mode === "charge" ? 7 : 3);
    if (a.mode !== "eat")
      for (let I = 0; I < 3; I++)
        for (const [o, R] of [
          [0, 3.5],
          [4.5, 2.5],
          [9, 1.5],
        ]) {
          const q = a.pos.clone().addScaledVector(a.heading, o),
            b = q.clone();
          this.thingClear(q, R), a.pos.add(q.sub(b));
        }
    h.position.copy(a.pos);
    v.copy(a.heading);
    h.lookAt(v.add(a.pos));
    (!T.length || T[0].distanceTo(a.pos) > 30) &&
      ((T.length = 0), T.push(a.pos.clone().addScaledVector(a.heading, -50)));
    T[0].distanceTo(a.pos) > 0.5 && T.unshift(a.pos.clone());
    T.length > 160 && (T.length = 160);
    let i = 0,
      done = 0,
      prev = a.pos,
      last = a.pos.clone();
    r.segs.forEach((S, k) => {
      const want = 2.2 + k * 2.1;
      while (i < T.length - 1 && done + prev.distanceTo(T[i]) < want) {
        done += prev.distanceTo(T[i]);
        prev = T[i];
        i++;
      }
      const d = prev.distanceTo(T[i]) || 1,
        p = prev.clone().lerp(T[i], Math.min(1, (want - done) / d));
      const s = Math.sin(r.w - k * 0.55) * (0.25 + k * 0.11),
        dx = last.x - p.x,
        dz = last.z - p.z,
        l = Math.hypot(dx, dz) || 1,
        q = p.clone();
      q.x += (dz / l) * s;
      q.z -= (dx / l) * s;
      this.thingClear(q, Math.max(0.8, 3.2 * (1 - k / 19)));
      S.position.copy(q);
      S.lookAt(last);
      last = q;
    });
    r.J.rotation.x =
      a.mode === "charge"
        ? 0.6 + Math.sin(r.w * 1.3) * 0.12
        : a.mode === "eat"
          ? 0.95 * Math.max(0, 1 - Math.max(0, a.t - 0.35) / 0.3)
          : 0.16 + Math.sin(r.w * 0.5) * 0.12;
    r.cry -= t;
    if (r.cry <= 0 && a.mode !== "eat" && a.mode !== "flinch") {
      const d = a.pos.distanceTo(n),
        x = this.tmpV2.set(1, 0, 0).applyQuaternion(this.camera.quaternion),
        pan =
          (x.x * (a.pos.x - n.x) +
            x.y * (a.pos.y - n.y) +
            x.z * (a.pos.z - n.z)) /
          (d || 1),
        near = a.mode === "charge";
      this.sound?.roar(near ? 1 : Math.max(0.15, 1 - d / 130), pan * 0.8, near);
      r.cry = near ? 1 : 9 + d / 18;
    }
  }
  eatUpdate(t, n) {
    const a = this.th,
      o = this.sim;
    a.t += t;
    o.v.set(0, 0, 0);
    o.p.copy(a.hold);
    a.pos.lerp(this.tmpV.copy(a.mouth), Math.min(1, t * 14));
    this.thingPose(t, n);
    a.t > 0.65 &&
      !this.dead &&
      !this.ending &&
      (() => {
        const d = document.createElement("div");
        d.style.cssText =
          "position:fixed;inset:0;background:#000;z-index:15;pointer-events:none";
        document.body.appendChild(d);
        setTimeout(() => d.remove(), 2900);
        this.die("The Thing swallowed you whole.");
      })();
  }
  thingUpdate(t, n) {
    const a = this.th,
      o = this.sim,
      c = this.scene3,
      u = -n.y;
    if (!(o.mode === "ocean" && u > 345 && u < 790 && !this.ending)) {
      a.mode !== "away" && ((a.mode = "away"), (c.thing.visible = !1)),
        (a.t = Math.max(a.t, 30)),
        (a.dazzle = 0);
      return;
    }
    const h = c.thing;
    if (a.mode === "away") {
      (a.t -= t),
        a.t <= 0 &&
          ((a.mode = "stalk"),
          (a.t = 20 + Math.random() * 12),
          (a.a = Math.random() * 6.283),
          (a.dist = 80 + Math.random() * 20),
          (a.dy = (Math.random() - 0.5) * 30),
          (a.tell1 = a.tell2 = !1),
          (a.hinted = !1),
          (h.visible = !0));
      return;
    }
    if (a.mode === "eat") {
      this.eatUpdate(t, n);
      return;
    }
    const p = this.tmpV;
    if (a.mode === "stalk") {
      (a.a += t * 0.1), (a.t -= t);
      const m = a.dist + Math.sin(this.tGame * 0.2) * 8;
      a.pos.set(n.x + Math.cos(a.a) * m, n.y + a.dy, n.z + Math.sin(a.a) * m),
        a.heading.set(-Math.sin(a.a), 0, Math.cos(a.a)),
        a.t < 10 &&
          !a.tell1 &&
          ((a.tell1 = !0),
          this.sound?.groan(1.4),
          this.say(
            "The water groans around you. Something enormous is turning.",
            6,
          )),
        a.t < 4.2 &&
          !a.tell2 &&
          ((a.tell2 = !0),
          this.sound?.surge(),
          (a.surge = 2.8),
          this.torchOn
            ? this.say("The current surges. Face it with the light.", 5)
            : this.say(
                "Light hurts it. Switch the torch on (F) and keep it pointed at the dark.",
                5,
              )),
        a.t <= 0 &&
          ((a.mode = "charge"),
          (a.t = 0),
          (a.dazzle = 0),
          this.sound?.roar(1.2, 0, !0),
          (this.scene3.thing.rig.cry = 1));
    } else if (a.mode === "charge") {
      p.set(n.x - a.pos.x, n.y - a.pos.y, n.z - a.pos.z);
      const m = p.length();
      p.divideScalar(m || 1),
        this.thingTurn(a.heading, p, t * (m > 30 ? 1.8 : 1.4)),
        a.pos.addScaledVector(a.heading, 21 * t),
        (a.t += t),
        this.camFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const v = this.camFwd.dot(
        this.tmpV2.set(a.pos.x - n.x, a.pos.y - n.y, a.pos.z - n.z).normalize(),
      );
      this.torchOn && v > 0.94 && m < 30
        ? (a.dazzle += t * 2.2)
        : (a.dazzle = Math.max(0, a.dazzle - t * 0.4)),
        a.dazzle >= 1
          ? ((a.mode = "flinch"),
            (a.t = 6),
            this.sound?.groan(1.6),
            this.say("The Thing recoils from the light.", 5),
            (a.bites = Math.max(0, a.bites)))
          : u < 332
            ? ((a.mode = "flinch"),
              (a.t = 3),
              this.say("It will not follow you above the dark.", 4))
            : m < 10 &&
              ((a.mode = "eat"),
              (a.t = 0),
              (a.hold = o.p.clone()),
              (a.mouth = a.heading.clone().multiplyScalar(-6).add(n)),
              this.sound?.roar(1.2, 0, !0));
    } else if (
      a.mode === "flinch" &&
      ((a.t -= t),
      p.set(a.pos.x - n.x, 0, a.pos.z - n.z).normalize(),
      (p.y = -0.25),
      p.normalize(),
      this.thingTurn(a.heading, p, t * 1.15),
      a.pos.addScaledVector(a.heading, 15 * t),
      a.t <= 0)
    ) {
      (a.mode = "away"), (a.t = 55 + Math.random() * 25), (h.visible = !1);
      return;
    }
    if ((this.thingPose(t, n), a.surge > 0)) {
      a.surge -= t;
      const m = Math.min(1, a.surge) * 2.2;
      (o.v.x += ((a.pos.x - n.x) / Math.max(40, a.dist)) * m * t * 3),
        (o.v.z += ((a.pos.z - n.z) / Math.max(40, a.dist)) * m * t * 3);
    }
  }
  bite(t) {
    const n = this.th,
      a = this.sim;
    if (
      ((n.bites = this.tGame - n.lastBite < 140 ? n.bites + 1 : 1),
      (n.lastBite = this.tGame),
      this.sound?.thingBreath(),
      (this.flash = 0),
      (a.breath = Math.max(0, a.breath - 0.28)),
      (a.stamina = 0),
      
      n.bites >= 2)
    )
      return this.die("The Thing closed its jaws a second time.");
    this.say(
      "Something vast closes around you, and lets go. The water throws you upward.",
      7,
    ),
      a.v.set(0, 14, 0),
      (a.p.y += 20),
      (n.mode = "away"),
      (n.t = 70),
      (this.scene3.thing.visible = !1);
  }
  cultistUpdate(t, eye) {
    const W = this.world, sc = this.scene3;
    if (!W.cultists.length) return;
    const fc = W.fortCenter, far = Math.hypot(eye.x - fc[0], eye.z - fc[1]), isl = W.islands[0];
    const was = this.alerted;
    this.alerted = (far < 36 && this.sim.mode === "ocean" && eye.y > 0.6) || (was && far < 46 && eye.y > -0.5);
    if (this.alerted && !was) { this.say("The chanting stops. Hooded figures turn toward you.", 6); this.sound?.shout(fc[0], fc[1], eye.x, eye.z); }
    this.amb = (this.amb ?? 8) - t;
    if (this.amb <= 0 && this.sound) {
      this.amb = 9 + Math.random() * 12;
      const clip = far < 90 && eye.y > -3 ? __WHISPERS[Math.random() < 0.5 ? 0 : 1] : -eye.y > 230 && this.th.mode !== "away" ? __HAUNT : null;
      if (clip) { const a = new Audio(clip); a.volume = 0.4; a.play().catch(() => {}); }
    }
    const go = (v, to, rate) => v + Math.max(-rate * t, Math.min(rate * t, to - v));
    this.crew ||= W.cultists.map((c, i) => ({ x: c.x, z: c.z, yaw: c.yaw, cd: 0, kneel: i > 2 ? 1 : 0, raise: 0, phase: i, notice: 0, strike: 0 }));
    W.cultists.forEach((c, i) => {
      const st = this.crew[i], rig = sc.cultMeshes[i], rank = i === 0 ? "priest" : i < 3 ? "guard" : "worshipper";
      st.cd -= t; st.strike = Math.max(0, st.strike - t * 1.8);
      st.notice = this.alerted ? st.notice + t : 0;
      const roused = st.notice > (rank === "guard" ? 0.2 : rank === "priest" ? 0.6 : 0.8 + (i % 3) * 0.35);
      const home = Math.hypot(c.x - st.x, c.z - st.z) < 0.15;
      st.kneel = go(st.kneel, rank === "worshipper" && !this.alerted && home ? 1 : 0, 1.6);
      let tx = c.x, tz = c.z, stop = 0.15, speed = 1.2;
      if (roused && rank !== "priest") {
        const g = (i / W.cultists.length) * Math.PI * 2;
        tx = eye.x + Math.cos(g) * 1.2; tz = eye.z + Math.sin(g) * 1.2; stop = 0.2; speed = rank === "guard" ? 2.6 : 2;
      }
      const dx = tx - st.x, dz = tz - st.z, d = Math.hypot(dx, dz);
      let moving = false;
      if (d > stop && st.kneel < 0.2 && (roused || !this.alerted)) {
        const step = Math.min(d, speed * t), nx = st.x + (dx / d) * step, nz = st.z + (dz / d) * step, g = W.ground(nx, nz, isl.bodies);
        if (g !== null && g > 0.5) { st.x = nx; st.z = nz; st.phase += step * 3.4; moving = true; }
      }
      const y = W.ground(st.x, st.z, isl.bodies) ?? c.y, ex = eye.x - st.x, ez = eye.z - st.z;
      const face = roused ? Math.atan2(ex, ez) : moving ? Math.atan2(dx, dz) : c.yaw;
      st.yaw += Math.atan2(Math.sin(face - st.yaw), Math.cos(face - st.yaw)) * Math.min(1, t * 6);
      st.raise = go(st.raise, roused && (rank !== "worshipper" || !moving) ? 1 : 0, 2.5);
      rig.root.position.set(st.x, y, st.z); rig.root.rotation.y = st.yaw;
      const beat = Math.max(0, Math.sin(this.tw * 0.9)), rite = !this.alerted && home;
      rig.pose({ t: this.tw, phase: st.phase, walk: moving ? 1 : 0, kneel: st.kneel, bow: rank === "worshipper" ? st.kneel * beat : 0,
        raise: rite && rank === "priest" ? 1 - beat : st.raise, strike: Math.min(1, st.strike), look: rank === "guard" && rite ? 1 : 0 });
      if (roused && rank !== "priest" && Math.hypot(ex, ez) < 1.5 && st.cd <= 0 && eye.y < y + 3) {
        st.cd = 4; st.strike = 1.4; const k = this.tmpV.set(ex, 0, ez).normalize();
        this.sim.v.x = k.x * 7; this.sim.v.z = k.z * 7; this.sim.v.y = 2; this.sim.stamina = Math.max(0, this.sim.stamina - 0.3);
        this.say("They drive you back toward the water.", 4); this.sound?.thud();
      }
    });
  }
  interactPrompt(t) {
    this.prompt = "";
    const n = this.sim,
      a = this.world;
    if (n.mode === "room") {
      !n.ladderDown && Math.hypot(n.rx - 3.2, n.rz - 4.45) < 1.7
        ? (this.prompt = "E  Let the rope ladder down")
        : n.rz < -2 &&
          (this.prompt =
            "The door at the top is shut. Level 6 is on the other side.");
      return;
    }
    if (n.mode !== "ocean") return;
    this.camFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const o = this.nearestItem(t);
    if (o) {
      this.prompt =
        this.carried() >= Hd
          ? "Hands full (" + Hd + ")"
          : "E  Take " + Dp[o.id];
      return;
    }
    if (this.nearestNote(t)) {
      this.prompt = "E  Read the note";
      return;
    }
    const u = a.exits[1];
    u &&
      Math.hypot(t.x - u.x, t.z - u.z) < u.r &&
      Math.abs(t.y - u.y) < 3 &&
      (this.prompt = "E  Open the wooden door in the floor");
  }
  carried() {
    return Object.values(this.items).reduce((t, n) => t + n, 0);
  }
  nearestItem(t) {
    let n = null;
    for (const a of this.world.items) {
      if (this.taken.has(a.key)) continue;
      const o = Math.hypot(a.x - t.x, a.y + 0.2 - t.y, a.z - t.z);
      o < 2.6 &&
        Math.abs(a.y + 1 - t.y) < 2.6 &&
        (this.tmpV.set(a.x - t.x, a.y - t.y, a.z - t.z).normalize(),
        (this.camFwd.dot(this.tmpV) > 0.2 || o < 1.2) &&
          (!n || o < n.d) &&
          (n = { id: a.id, key: a.key, d: o }));
    }
    return n;
  }
  nearestNote(t) {
    for (const n of this.world.notes)
      if (
        Math.hypot(n.x - t.x, n.z - t.z) < 2.2 &&
        Math.abs(n.y + 1 - t.y) < 2.4
      )
        return n;
    return null;
  }
  interact() {
    const t = this.sim,
      n = this.scene3,
      a = this.eyeP;
    if (t.mode === "room") {
      !t.ladderDown &&
        Math.hypot(t.rx - 3.2, t.rz - 4.45) < 1.7 &&
        ((t.ladderDown = !0),
        (n.ladder.visible = !0),
        (n.coil.visible = !1),
        this.sound?.ladder(),
        this.say(
          "The rope ladder unrolls through the doorway. Its end dips into the water far below.",
          6,
        ));
      return;
    }
    if (t.mode !== "ocean") return;
    this.camFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const o = this.nearestItem(a);
    if (o) {
      if (this.carried() >= Hd) {
        this.say("Hands full. Use something first.");
        return;
      }
      (this.items[o.id] = (this.items[o.id] ?? 0) + 1), this.taken.add(o.key);
      const f = n.itemMeshes.get(o.key);
      f && (f.visible = !1),
        this.sound?.pickup(),
        this.say("Took " + Dp[o.id] + ".", 2.5);
      return;
    }
    const c = this.nearestNote(a);
    if (c) {
      this.noteSeen.add(c.key), this.say(c.text, 14), this.sound?.pickup();
      return;
    }
    const u = this.world.exits[1];
    u &&
      Math.hypot(a.x - u.x, a.z - u.z) < u.r &&
      Math.abs(a.y - u.y) < 3 &&
      this.leave(
        9,
        "The wooden door opens onto a drop and the water goes through it. You go with it.",
      );
  }
  useItem(t) {
    if (!(this.items[t] > 0)) return;
    const n = this.sim,
      a = () => {
        this.items[t]--, this.items[t] <= 0 && delete this.items[t];
      };
    t === "almond"
      ? (a(),
        (n.stamina = Math.min(1, n.stamina + 0.6)),
        (n.tired = !1),
        (n.cold = Math.max(0, n.cold - 0.15)),
        (this.sanity = Math.min(1, this.sanity + 0.1)),
        this.sound?.drink(),
        this.say("Almond Water. Cold, and faintly sweet."))
      : t === "battery"
        ? (a(),
          (this.torch = Math.min(1, this.torch + 0.65)),
          this.sound?.click(),
          this.say("A fresh battery pack goes into the torch."))
        : t === "food"
          ? (a(),
            (n.stamina = Math.min(1, n.stamina + 0.3)),
            this.sound?.drink(),
            this.say("You eat. It helps more than it should."))
          : t === "bandage"
            ? (a(),
              (this.sanity = Math.min(1, this.sanity + 0.05)),
              this.say("You wrap your hands. They hurt less."))
            : t === "flash" &&
              (a(),
              (this.flash = 1),
              this.say("The flash goes off. Everything flinches."),
              this.th.mode === "charge" && (this.th.dazzle = 1));
  }
  exits(t, n) {
    if (this.ending || this.sim.mode !== "ocean") return;
    const a = this.world;
    let o = 1e9,
      c = 8;
    if (t.y < O3) {
      this.leave(
        83,
        "You sink past the last of the rock you can see. The water stops being water. Level 83.",
      );
      return;
    }
    for (const h of a.exits) {
      const p = Math.hypot(h.x - t.x, h.y - t.y, h.z - t.z);
      p < o && ((o = p), (c = h.to));
    }
    const u = this.sense[c].check(o, this.tGame, this.msgT > 0 || this.ending);
    u && this.say(u, 5);
    const k = a.cave,
      w = (t.x - k.sx) * k.dx + (t.z - k.sz) * k.dz,
      h = (t.z - k.sz) * k.dx - (t.x - k.sx) * k.dz;
    w > k.len * 0.5 && w < k.len + 4 && Math.abs(h) < 26 && Math.abs(t.y - k.sy) < 26 &&
      this.leave(
        8,
        "The water thins to a pale light at the end of the tunnel. You swim into it.",
      );
  }
  updateCamera(t) {
    const n = this.sim;
    if (
      (n.eye(this.eyeP),
      n.quat(this.tmpQ),
      this.camera.position.copy(this.eyeP),
      this.camera.quaternion.copy(this.tmpQ),
      n.mode === "room")
    ) {
      const a = Math.sin(n.bob) * 0.02 * (n.speedNow > 0 ? 1 : 0),
        o = Pu(n.rx, n.floorY() + n.eyeRoomY + a, n.rz);
      this.camera.position.set(o[0], o[1], o[2]);
    }
    const low = this.keys.has("KeyC") && (n.mode === "room" || (n.mode === "ocean" && n.grounded && !n.underwater));
    this.duck = (this.duck || 0) + ((low ? 0.55 : 0) - (this.duck || 0)) * 0.2;
    this.camera.position[n.mode === "room" ? "x" : "y"] -= this.duck;
    if (n.mode !== "room") {
      const c = this.camera.position, gap = c.y - Oa(c.x, c.z, this.tw);
      if (Math.abs(gap) < 0.08) c.y += (gap < 0 ? -0.08 : 0.08) - gap;
    }
    this.camera.updateMatrixWorld();
  }
  updateUniforms(t) {
    const n = this.scene3,
      a = n.U,
      o = this.sim,
      c = this.camera.position,
      u = Oa(c.x, c.z, this.tw),
      sunk = c.y < u && o.mode !== "room";
    a.uCam.value.copy(c),
      (a.uUnderW.value = sunk ? 1 : 0),
      (a.uLevel.value = sunk ? u : 0),
      this.camFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const f = this.tmpV.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    a.uTorchOn.value +=
      ((this.torchOn
        ? this.torch < 0.15
          ? 0.5 + 0.5 * Math.sin(this.tw * 17) * (Math.random() < 0.15 ? 0 : 1)
          : 1
        : 0) -
        a.uTorchOn.value) *
      Math.min(1, t * 18);
    const h = this.camUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    a.uTorchPos.value
      .copy(c)
      .addScaledVector(f, 0.16)
      .addScaledVector(h, -0.14),
      a.uTorchDir.value.lerp(this.camFwd, Math.min(1, t * 14)).normalize(),
      n.waterMat.uniforms.uCenter.value.set(c.x, c.z);
    const p = sunk ? 1 : 0;
    n.sky.mat.uniforms.uUnder.value = p;
    const m = Math.max(0, -c.y),
      v = Math.exp(-Math.pow(m / 230, 1.25)),
      _ = p || (o.mode === "ocean" && c.y < 0) ? 1 + 1.7 * si(0.6, 0.02, v) : 1;
    (this.exposure +=
      (Math.min(_, 1.1) - this.exposure) * (1 - Math.exp(-t / 3.2))),
      (this.under += (p - this.under) * Math.min(1, t * 6));
    const y = n.post.mat.uniforms;
    (y.uExposure.value = this.exposure * (this.sim.mode === "room" ? 0.95 : 1)),
      (y.uWaterH.value = u),
      (y.uDrops.value = this.drops * (1 - this.under)),
      (y.uCold.value = o.cold),
      (y.uFlash.value = this.flash * 0.8),
      (y.uDark.value = this.dark),
      (y.uShafts.value = this.lowDetail ? 0 : 1);
    for (const b of n.doorMats) {
      const M = b.uniforms.uDoorI;
      M && (M.value = 1 + 0.2 * Math.sin(this.tw * 0.9));
    }
    const S = n.motes.mat.uniforms;
    (S.uAmt.value =
      this.under *
      (0.25 + 0.75 * Math.min(1, v * 2)) *
      (this.lowDetail ? 0.8 : 1)),
      (S.uRange.value = m < 200 ? 36 : 26);
  }
  audio(t, n, a) {
    if (!this.sound) return;
    this.sound.broken &&
      (this.sound.dispose(), (this.sound = new _x()), this.sound.resume());
    const o = this.sim,
      c = this.world,
      u =
        o.mode === "room" ||
        (o.mode === "enter" && o.frame < 0.5) ||
        (o.mode === "climb" && o.frame > 0.5)
          ? 1
          : 0;
    this.aRoom += (u - this.aRoom) * Math.min(1, t * 5);
    const f = c.fortCenter,
      h = Math.max(0, -n.y),
      p = this.camFwd;
    this.sound.update(t, {
      under: this.under,
      inRoom: this.aRoom,
      depth: h,
      zone: Bu(h),
      doorDist: Math.hypot(n.x, n.y - Es, n.z),
      speed: o.speedNow,
      sprint: o.stamina < 0.99 && o.speedNow > 4.5,
      cold: o.cold,
      breath: o.breath,
      abyss: si(540, 700, h),
      px: n.x,
      py: n.y,
      pz: n.z,
      fx: p.x,
      fy: p.y,
      fz: p.z,
      waveAmp: 0.5 + 0.9 * si(40, 330, Math.hypot(n.x, n.z)),
      fortDist: this.alerted ? 1e5 : Math.hypot(n.x - f[0], n.z - f[1]),
      fortX: f[0],
      fortZ: f[1],
      thingNear: 0,
    }),
      o.mode === "room" &&
        o.speedNow > 0.1 &&
        ((this.footT -= t),
        this.footT <= 0 &&
          ((this.footT = o.speedNow > 3 ? 0.3 : 0.46),
          this.sound.footstep(!0, o.speedNow > 3)));
  }
  footT = 0;
  hud() {
    const t = this.sim,
      n = this.eyeP,
      a = Oa(n.x, n.z, this.tw),
      o = -n.y,
      c = t.mode === "room",
      u = n.y > a - 0.1,
      f =
        t.abyssLeft < 119
          ? `${Math.floor(t.abyssLeft / 60)}:${String(Math.floor(t.abyssLeft % 60)).padStart(2, "0")}`
          : "",
      h = Bu(Math.max(0, o));
    return {
      stamina: t.stamina,
      sanity: this.sanity,
      torch: this.torch,
      msg: this.msgT > 0 ? this.msg : "",
      prompt: this.prompt,
      items: G3(this.items),
      depth: c
        ? ""
        : u
          ? n.y - a > 1
            ? `+${(n.y - a).toFixed(1)} m`
            : "Surface"
          : `${Math.round(o)} m`,
      zone: c
        ? "Entrance room"
        : u
          ? n.y - a > 1
            ? "Above the water"
            : "The open sea"
          : K_[h],
      breath: t.breath,
      cold: t.cold,
      timer: f,
      warn: this.warnT > 0 ? this.warn : "",
      banner: this.bannerT > 0 ? this.banner : "",
      hasTorch: !0,
      fps: this.fps,
      dev: this.devMode
        ? `DEV  1 room · 2 door sea · 3-9 islands 1-7
- Level 8 cave · 0 Level 9 door
[ ] depth -/+ 100 m · seed ${this.seed}
${n.x.toFixed(0)}, ${n.y.toFixed(0)}, ${n.z.toFixed(0)}  ${t.mode}`
        : "",
      dead: this.dead ? "dead" : "",
    };
  }
  devGoto(t) {
    const n = this.world,
      a = this.sim;
    if ((this.eyeP.copy(this.camera.position), t === "Digit1")) a.toRoom();
    else if (t === "Digit2") a.toOcean(0.5, 1.2, 0, Math.PI / 2, 0);
    else if (/^Digit[3-9]$/.test(t)) {
      const o = Number(t.slice(5)) - 3,
        c = n.islands[o];
      this.teleport(
        c.landing[0],
        2,
        c.landing[1],
        Math.atan2(c.cx - c.landing[0], c.cz - c.landing[1]) + Math.PI,
      );
    } else if (t === "Digit0") {
      const o = n.exits[1];
      o && this.teleport(o.x - 11, o.y + 7, o.z, -Math.PI / 2);
    } else if (t === "Minus") {
      const o = n.cave;
      this.teleport(
        o.sx - o.dx * 12,
        o.sy,
        o.sz - o.dz * 12,
        Math.atan2(o.dx, o.dz) + Math.PI,
      );
    } else
      t === "BracketLeft"
        ? (a.p.y += 100)
        : t === "BracketRight" && (a.p.y -= 100);
  }
  teleport(t, n, a, o = 0, c = 0) {
    this.sim.toOcean(t, n, a, o, c),
      (this.sim.ladderDown = this.sim.ladderDown),
      this.scene3 && this.scene3.settleProps(this.sim.p);
  }
  setLook(t, n = 0) {
    (this.sim.yaw = t), (this.sim.pitch = n);
  }
  dropLadder() {
    (this.sim.ladderDown = !0),
      this.scene3 &&
        ((this.scene3.ladder.visible = !0), (this.scene3.coil.visible = !1));
  }
  setAbyssTimer(t) {
    this.sim.abyssLeft = t;
  }
  info() {
    const t = this.renderer.info;
    return {
      mode: this.sim.mode,
      p: this.sim.p.toArray(),
      tris: t.render.triangles,
      calls: t.render.calls,
      geos: t.memory.geometries,
      tex: t.memory.textures,
      fps: this.fps,
      props: this.scene3?.propsLoaded ?? 0,
      thing: this.th.mode,
    };
  }
  skipPause() {
    this.paused = !1;
  }
  getSim() {
    return this.sim;
  }
  getTime() {
    return this.tw;
  }
  dispose() {
    (this.disposed = !0),
      cancelAnimationFrame(this.raf),
      window.removeEventListener("keydown", this.onKeyDown),
      window.removeEventListener("keyup", this.onKeyUp),
      window.removeEventListener("blur", this.onBlur),
      window.removeEventListener("resize", this.onResize),
      document.removeEventListener("pointerlockchange", this.onLockChange),
      document.removeEventListener("mousemove", this.onMouse),
      document.removeEventListener("visibilitychange", this.onBlur),
      this.renderer.domElement.removeEventListener("mousedown", this.onClick),
      document.removeEventListener("contextmenu", this.onContextMenu),
      document.pointerLockElement === this.renderer.domElement &&
        document.exitPointerLock(),
      this.scene3?.dispose(),
      this.sound?.dispose(),
      this.renderer.dispose(),
      this.renderer.forceContextLoss(),
      this.renderer.domElement.remove(),
      window.__l7 === this && delete window.__l7;
  }
}
