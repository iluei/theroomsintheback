// Bedrooms and other rooms behind the doors. Each door opens onto its own small world, seeded by where the door stands.
import { Part, Builder } from "./gfx";
import { RNG, emptyLayout, type V3 } from "./core";
import { World, type Unit } from "./world";
import { wallHoles, ceilFrame, type PartFn } from "./hotel";
import { C, armchair, candelabra, chair, chandelier, door, gramophone, goblet, painting, palm, sconce, table, vase } from "./props";
import { at, bathtub, bed, bench, bookcase, clock, clothTable, darkWindow, desk, nightstand, suitcases, trolley, wardrobe, washstand } from "./furniture";

export const ROOM_TYPES = ["Double room", "Twin room", "Suite", "Study", "Parlour", "Box room", "Bathroom suite", "Window room", "Card room", "Waiting room"] as const;
const WALLS: V3[] = [[1, 0.93, 0.78], [0.68, 0.82, 0.7], [0.7, 0.76, 0.92], [0.98, 0.72, 0.66], [0.92, 0.82, 0.55], [0.82, 0.7, 0.84]];
const DYES: V3[] = [[0.75, 0.12, 0.12], [0.14, 0.42, 0.28], [0.16, 0.24, 0.55], [0.7, 0.48, 0.14], [0.42, 0.14, 0.36], [0.4, 0.28, 0.18]];

function roomParts(seed: number, num: number, door0?: number): { parts: PartFn[]; type: number; hx: number; hz: number; doorX: number } {
  const r = new RNG(seed), type = r.int(0, ROOM_TYPES.length - 1);
  const big = type === 2, small = type === 5;
  const hx = big ? r.pick([5, 5.5]) : small ? 2.5 : r.pick([3, 3.5, 4]), hz = big ? 4.5 : small ? 2.75 : r.pick([3, 3.5, 4]), H = big ? 3.8 : r.pick([3, 3.2]);
  const wall = r.pick(WALLS), dye = r.pick(DYES), dye2 = r.pick(DYES), pickX = r.pick([-1, 0, 1]) * (hx - 1.1), doorX = door0 ?? pickX;
  const mir = r.chance(0.5) ? 1 : -1;
  const shell: PartFn = (b) => {
    const r = new RNG(seed ^ 0x51ed);
    b.frame(0, 0, 0);
    if (type === 6) { b.m("stone", [1.0, 1.0, 1.0]); b.grid([-hx, 0, -hz], [2 * hx, 0, 0], [0, 0, 2 * hz], [0, 1, 0], 0.5); }
    else { b.m("carpetN", [dye[0] * 0.85, dye[1] * 0.85, dye[2] * 0.85]); b.grid([-hx, 0, -hz], [2 * hx, 0, 0], [0, 0, 2 * hz], [0, 1, 0], 0.5); }
    ceilFrame(b, -hx + 0.1, -hz + 0.1, hx - 0.1, hz - 0.1, H, 2, 0.35, 0.09, { tex: "plaster", tint: [0.8, 0.72, 0.58] }, { tex: "plaster", tint: [0.7, 0.64, 0.52] }, 0.8);
    const wainscot = r.chance(0.5);
    for (let d = 0; d < 4; d++) {
      const a = d % 2 === 0 ? hx : hz, w = d % 2 === 0 ? hz : hx;
      b.frame(0, 0, d); b.push(a, 0, 2);
      if (type === 6) { b.m("stone", [1.1, 1.12, 1.1]); wallHoles(b, -w, w, 0, H, [], 0.6); }
      else { b.m("plaster", wall); wallHoles(b, -w, w, 0, H, [], 0.6); }
      b.solid(-0.6, -w, 0, w);
      if (wainscot && type !== 6 && d !== 1) { b.m("wood", [0.42, 0.29, 0.19]); b.box(0, 0, -w, 0.03, 0.95, w, 0, "-u -y"); b.m("flat", C.gilt); b.box(0, 0.95, -w, 0.045, 0.98, w, 0, "-u"); }
      else { b.m("wood", [0.45, 0.32, 0.22]); b.box(0, 0, -w, 0.05, 0.2, w, 0, "-u -y"); }
      b.m("plaster", [0.95, 0.88, 0.72]); b.box(0, H - 0.18, -w, 0.12, H, w, 0, "-u +y");
      b.pop();
    }
  };
  const fit: PartFn = (b) => {
    const r = new RNG(seed ^ 0x2b7a), g = () => 1 + r.int(0, 3);
    b.frame(0, 0, 0);
    at(b, doorX, hz, 3, () => { door(b, 1.0, 2.2, 0, num, false, [0.42, 0.28, 0.2]); b.exit(0.6, 0, 1.15, "Back to the corridor", "hotel", 0); });
    const far = (x: number, f: () => void) => at(b, x, -hz, 1, f), west = (z: number, f: () => void) => at(b, -hx * mir, z, mir > 0 ? 0 : 2, f), east = (z: number, f: () => void) => at(b, hx * mir, z, mir > 0 ? 2 : 0, f);
    const lamp = () => chandelier(b, 0, H - 1.05, 0, H + 0.18, 6, 0.3, g(), 3.4, 8, false);
    const pic = (z: number) => west(z, () => painting(b, 0.6, 0.75, 1.35));
    for (const s of [-1, 1]) at(b, -hx * s, 0, s > 0 ? 0 : 2, () => sconce(b, 2.05, g(), false, r.chance(0.12)));
    if (type === 0) {
      west(-0.4, () => bed(b, 1.7, dye2, r.chance(0.6))); west(-1.65, () => nightstand(b, g())); west(0.85, () => nightstand(b, g(), r.chance(0.5)));
      east(-hz + 1.0, () => wardrobe(b, r.chance(0.35))); far(mir * hx * 0.35, () => darkWindow(b, 1.3, dye2)); east(0.9, () => desk(b, g())); lamp(); suitcases(b, mir * (hx - 0.6), hz - 0.6, r.int(1, 3), seed % 97);
    } else if (type === 1) {
      for (const z of [-1.25, 1.0]) west(z, () => bed(b, 1.0, dye2, r.chance(0.5)));
      west(-0.12, () => nightstand(b, g())); east(-hz + 1.0, () => wardrobe(b, r.chance(0.35))); far(0, () => darkWindow(b, 1.2, dye2, r.chance(0.7))); east(0.8, () => clock(b)); lamp();
    } else if (type === 2) {
      west(-1.6, () => bed(b, 2.0, dye2)); west(-3.0, () => nightstand(b, g())); west(-0.2, () => nightstand(b, g()));
      for (const x of [-1.6, 1.6]) far(x, () => darkWindow(b, 1.4, dye2, true, 0.6, 2.9));
      table(b, mir * 2.2, 1.2, 0.6, 0.55); vase(b, mir * 2.2, 0.55, 1.2, true, seed % 50); armchair(b, mir * 2.2, -0.1, Math.PI / 2); armchair(b, mir * 3.6, 1.2, Math.PI); armchair(b, mir * 2.2, 2.6, -Math.PI / 2);
      east(-2.6, () => wardrobe(b)); west(2.8, () => desk(b, g())); chandelier(b, 0, 2.4, 0, H + 0.18, 10, 0.55, g(), 5.5, 11, false); palm(b, mir * (hx - 0.6), -hz + 0.7, 1.0, seed % 33);
    } else if (type === 3) {
      for (const x of [-1.3, 0.4]) if (Math.abs(x) + 0.8 < hx) far(x, () => bookcase(b, 1.5, 2.4, seed + x * 9));
      west(-0.5, () => desk(b, g())); east(-1.0, () => bookcase(b, 1.6, 2.4, seed + 3)); armchair(b, mir * (hx - 1.0), 1.1, mir > 0 ? Math.PI : 0); west(1.5, () => clock(b)); lamp();
    } else if (type === 4) {
      table(b, 0, -0.3, 0.55, 0.6); goblet(b, 0.2, 0.6, -0.15); goblet(b, -0.25, 0.6, -0.4, r.chance(0.5)); candelabra(b, 0, 0.6, -0.3, 3, g());
      armchair(b, -1.35, -0.3, 0); armchair(b, 1.35, -0.3, Math.PI); table(b, mir * (hx - 0.7), -hz + 0.8, 0.38, 0.7); gramophone(b, mir * (hx - 0.7), 0.7, -hz + 0.8);
      far(0, () => darkWindow(b, 1.6, dye2)); pic(-1.2); pic(1.0); east(0.6, () => bench(b, 1.5, dye)); lamp();
    } else if (type === 5) {
      for (let k = 0; k < 4; k++) suitcases(b, -hx + 0.55 + k * 0.82, -hz + 0.45, r.int(1, 5), seed % 89 + k);
      west(0.1, () => bookcase(b, 1.5, 2.2, seed)); trolley(b, mir * (hx - 0.65), 0.2);
      for (let k = 0; k < 3; k++) chair(b, mir * (hx - 0.5), -1.2 - k * 0.001 + k * 0.02, 1.3 * k);
      at(b, 0, 0, 0, () => sconce(b, 2.3, g(), true));
    } else if (type === 6) {
      far(-mir * 0.6, () => bathtub(b)); west(-0.2, () => washstand(b)); east(-0.9, () => washstand(b)); east(1.0, () => bench(b, 1.0, [0.8, 0.76, 0.66]));
      lamp(); table(b, mir * (hx - 0.6), -hz + 0.6, 0.25, 0.65); candelabra(b, mir * (hx - 0.6), 0.65, -hz + 0.6, 3, g());
    } else if (type === 7) {
      const n = hx > 3.2 ? 3 : 2;
      for (let k = 0; k < n; k++) far((k - (n - 1) / 2) * 1.9, () => darkWindow(b, 1.35, dye2, k % 2 === 0 || r.chance(0.5), 0.35, 2.7));
      for (const z of [-1.3, 0.8]) west(z, () => darkWindow(b, 1.2, dye2, r.chance(0.5), 0.6, 2.6));
      chair(b, 0, -hz + 1.6, Math.PI / 2, true); at(b, hx * mir, 0.5, mir > 0 ? 2 : 0, () => sconce(b, 1.9, g(), false));
      chandelier(b, 0, H - 1.0, 0.8, H + 0.18, 4, 0.25, g(), 1.6, 7, false);
    } else if (type === 8) {
      table(b, 0, -0.2, 0.8, 0.74); b.m("flat", [0.08, 0.3, 0.18]); b.lathe(0, -0.2, [[0, 0.745], [0.76, 0.745], [0.76, 0.75], [0, 0.75]], 20);
      b.m("flat", [0.9, 0.87, 0.78]); for (let k = 0; k < 14; k++) { b.spin(k * 1.7, 0, -0.2); b.box(0.2 + (k % 4) * 0.1, 0.752 + k * 0.0004, -0.24, 0.29 + (k % 4) * 0.1, 0.753 + k * 0.0004, -0.11); b.unspin(); }
      for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + 0.3; chair(b, Math.cos(a) * 1.3, -0.2 + Math.sin(a) * 1.3, a + Math.PI + (k === 3 ? 0.9 : 0)); }
      chandelier(b, 0, 2.0, -0.2, H + 0.18, 6, 0.35, g(), 4.0, 8); pic(-0.8); pic(0.9); east(-1.0, () => clock(b)); far(mir * 1.0, () => bookcase(b, 1.4, 1.5, seed));
    } else {
      for (let k = 0; k < 4; k++) { const x = -hx + 0.7 + k * ((2 * hx - 1.4) / 3); chair(b, x, -hz + 0.6, -Math.PI / 2); }
      for (let k = 0; k < 3; k++) { chair(b, mir * (-hx + 0.6), -1.4 + k * 1.0, mir > 0 ? 0 : Math.PI); }
      east(0, () => clock(b)); clothTable(b, 0, -0.2, 0, seed % 40, true); far(0, () => painting(b, 1.6, 1.0, 1.3)); lamp(); palm(b, mir * (hx - 0.6), -hz + 1.5, 0.9, seed % 21);
    }
  };
  return { parts: [shell, fit], type, hx, hz, doorX };
}

export class RoomWorld extends World {
  private spec: ReturnType<typeof roomParts>; private u: Unit;
  constructor(seed: number, roomSeed: number, readonly num: number) {
    super(seed, "room");
    this.spec = roomParts(roomSeed, num);
    const { hx: w } = this.spec, tries = [this.spec.doorX, 0, w - 1.1, 1.1 - w];
    for (let x = -w + 0.9; x <= w - 0.9; x += 0.4) tries.push(x);
    for (const x of tries) { this.spec = roomParts(roomSeed, num, x); if (!blocked(this.spec)) break; }
    const { hx, hz } = this.spec;
    this.u = { key: "r", kind: "hub", i: 0, j: 0, d: 0, bounds: [-hx - 0.6, -hz - 0.6, hx + 0.6, hz + 0.6], parts: this.spec.parts };
  }
  get title() { return `${ROOM_TYPES[this.spec.type]} ${this.num}`; }
  check() { return blocked(this.spec); }
  unit(): Unit { return this.u; }
  needed() { return ["r"]; }
  near() { return ["r"]; }
  prune() { }
  spawn() { return { x: this.spec.doorX, z: this.spec.hz - 1.25, yaw: 0 }; }
  placeAt() { return this.title; }
}
function blocked(spec: ReturnType<typeof roomParts>): string | null {
  const l = emptyLayout(), b = new Builder(true, l); b.begin(new Part(0, 0, 0));
  for (const f of spec.parts) f(b);
  const e = l.exits[0], free = (x: number, z: number) => !l.rects.some((q) => x > q.x0 - 0.34 && x < q.x1 + 0.34 && z > q.z0 - 0.34 && z < q.z1 + 0.34);
  if (!e) return "no door";
  if (!free(spec.doorX, spec.hz - 1.25)) return "arrival point blocked";
  return free(e.x, e.z) ? null : "door blocked";
}
export function auditRoom(seed: number, roomSeed: number): string | null {
  const w = new RoomWorld(seed, roomSeed, 100), bad = w.check();
  return bad ? `${w.title}: ${bad}` : null;
}
